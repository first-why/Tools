using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

namespace FilePilot
{
    public sealed class Batch
    {
        public string Root { get; set; }
        public string When { get; set; }
        public string Kind { get; set; }
        [ScriptIgnore] public string Journal { get; set; }
        public override string ToString() { return When + "    ·    " + Kind; }
    }

    public sealed class Change
    {
        public int Id { get; set; }
        public string Before { get; set; }
        public string After { get; set; }
        public Stamp Stamp { get; set; }
        [ScriptIgnore] public bool Complete, Failed, Restored;
    }

    public sealed class Outcome
    {
        public Entry Row;
        public bool Done;
        public string Message;
    }

    public sealed class Journal
    {
        private readonly string folder;
        public Journal(string folder) { this.folder = Path.GetFullPath(folder); }
        private static readonly Encoding Utf8 = new UTF8Encoding(false);
        private static JavaScriptSerializer Json() { return new JavaScriptSerializer { MaxJsonLength = 32768 }; }

        private void Guard(string path)
        {
            if (!Safety.Paths.Equals(Path.GetDirectoryName(Path.GetFullPath(path)), folder) ||
                !path.EndsWith(".jsonl", StringComparison.OrdinalIgnoreCase))
                throw new IOException("无效的操作记录");
            Safety.CheckAncestors(folder);
            if (Safety.Present(path)) Safety.CheckFile(path);
        }

        private Batch Header(string path)
        {
            Guard(path);
            string line = File.ReadLines(path, Utf8).FirstOrDefault();
            if (String.IsNullOrEmpty(line)) throw new InvalidDataException("操作记录为空。");
            var batch = Json().Deserialize<Batch>(line);
            if (batch == null || (batch.Kind != "分类整理" && batch.Kind != "批量重命名"))
                throw new InvalidDataException("操作记录格式不正确。");
            batch.Journal = path;
            return batch;
        }

        public List<Batch> List(string root)
        {
            root = Safety.Root(root);
            var result = new List<Batch>();
            if (!Directory.Exists(folder)) return result;
            Safety.CheckAncestors(folder);
            foreach (var path in Directory.GetFiles(folder, "*.jsonl").OrderByDescending(p => p, Safety.Paths))
            {
                try
                {
                    var batch = Header(path);
                    if (Safety.Paths.Equals(batch.Root, root)) result.Add(batch);
                }
                catch (Exception e)
                {
                    if (!(e is IOException) && !(e is InvalidDataException) && !(e is ArgumentException)
                        && !(e is UnauthorizedAccessException) && !(e is InvalidOperationException)) throw;
                }
            }
            return result;
        }

        private static IEnumerable<string> ReadChanges(string path)
        {
            using (var data = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
            using (var reader = new StreamReader(data, Utf8))
            {
                reader.ReadLine();
                string line;
                while ((line = reader.ReadLine()) != null) yield return line;
            }
        }

        private static Dictionary<int, Change> Entries(string path)
        {
            var records = new Dictionary<int, Change>();
            var json = Json();
            foreach (string line in ReadChanges(path))
            {
                if (line.Length == 0) continue;
                if (line[0] == '{')
                {
                    Change record;
                    try { record = json.Deserialize<Change>(line); }
                    catch (ArgumentException) { continue; }
                    catch (InvalidOperationException) { continue; }
                    if (record != null && record.Id > 0 && record.Stamp != null && !records.ContainsKey(record.Id))
                        records.Add(record.Id, record);
                }
                else
                {
                    int id;
                    Change record;
                    if (!Int32.TryParse(line.Substring(1), out id) || !records.TryGetValue(id, out record)) continue;
                    if (line[0] == '+') record.Complete = true;
                    if (line[0] == '!') record.Failed = true;
                    if (line[0] == '-') record.Restored = true;
                }
            }
            return records;
        }

        private static void ValidatePath(string root, Entry row, bool undo)
        {
            string source = Safety.Resolve(root, row.Source, undo ? 3 : 1);
            string destination = Safety.Resolve(root, row.Target, undo ? 1 : 3);
            if (Safety.Paths.Equals(source, destination) || row.Stamp == null ||
                Safety.SkipFile(Path.GetFileName(destination)))
                throw new IOException("操作路径无效");
            Safety.Parents(root, row.Source, false);
            Safety.Parents(root, row.Target, false);
            Safety.CheckFile(source);
            if (Safety.Present(destination)) throw new IOException(undo ? "原位置被占用" : "目标已存在");
        }

        public Preview UndoPreview(string root, string path, CancellationToken token)
        {
            root = Safety.Root(root);
            if (!Safety.Paths.Equals(Header(path).Root, root))
                throw new IOException("该记录属于其他文件夹。");
            var result = new Preview { Root = root, Mode = Mode.History, Journal = path };
            foreach (var change in Entries(path).Values.OrderByDescending(r => r.Id))
            {
                token.ThrowIfCancellationRequested();
                var row = new Entry { Source = change.After ?? "", Target = change.Before ?? "",
                    JournalId = change.Id, Size = change.Stamp.Length, Stamp = change.Stamp };
                try
                {
                    row.Modified = DateTime.FromFileTime(change.Stamp.Written);
                    if (change.Restored) row.Status = "已撤销";
                    else if (change.Failed) row.Status = "未执行";
                    else
                    {
                        ValidatePath(root, row, true);
                        string current = Safety.Resolve(root, row.Source, 3);
                        if (!row.Stamp.Same(Stamp.Read(current))) throw new IOException("已改变，跳过");
                        // A move may have succeeded just before an interruption.
                        row.Status = change.Complete ? "可撤销" : "中断后可恢复";
                        row.CanApply = true;
                        row.Selected = true;
                        result.Matched += row.Size;
                    }
                }
                catch (Exception e)
                {
                    if (!(e is ArgumentException) && !(e is IOException) && !(e is UnauthorizedAccessException)) throw;
                    row.Status = Safety.Reason(e);
                    result.Skipped++;
                }
                result.Rows.Add(row);
                ++result.Count;
                result.Total += row.Size;
            }
            return result;
        }

        private static void Write(FileStream journal, string line)
        {
            byte[] bytes = Utf8.GetBytes(line + "\n");
            journal.Write(bytes, 0, bytes.Length);
            journal.Flush(true);
        }

        private static void Move(string root, Entry row, bool undo)
        {
            Safety.CheckAncestors(root);
            ValidatePath(root, row, undo);
            string source = Safety.Resolve(root, row.Source, undo ? 3 : 1);
            string destination = Safety.Resolve(root, row.Target, undo ? 1 : 3);
            using (var hold = new FileStream(source, FileMode.Open, FileAccess.Read, FileShare.Delete | FileShare.Read))
            {
                if (!row.Stamp.Same(Stamp.Inspect(hold)))
                    throw new IOException("文件已改变，请刷新");
                Safety.Parents(root, row.Target, true);
                Safety.CheckAncestors(Path.GetDirectoryName(destination));
                // Never re-plan at execution time. File.Move also rejects a destination
                // created by another process after the last existence check.
                File.Move(source, destination);
            }
        }

        public List<Outcome> Apply(Preview plan, Action<string> report)
        {
            if (plan == null || plan.IsReport) throw new InvalidOperationException("此视图只读。");
            var selected = plan.Rows.Where(r => r.CanApply && r.Selected).ToList();
            var results = new List<Outcome>();
            if (selected.Count == 0) return results;
            string root = Safety.Root(plan.Root);
            bool undo = plan.Mode == Mode.History;
            string path = undo ? plan.Journal : Path.Combine(folder,
                DateTime.UtcNow.ToString("yyyyMMddHHmmssfffffff") + "_" + Guid.NewGuid().ToString("N") + ".jsonl");
            Directory.CreateDirectory(folder);
            Guard(path);
            if (undo && !Safety.Paths.Equals(Header(path).Root, root))
                throw new IOException("撤销记录与文件夹不符。");

            var json = Json();
            using (var log = new FileStream(path, undo ? FileMode.Append : FileMode.CreateNew, FileAccess.Write, FileShare.Read))
            {
                Dictionary<int, Change> history = null;
                if (!undo)
                {
                    var header = new Batch { Root = root, When = DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss"),
                        Kind = plan.Mode == Mode.Sort ? "分类整理" : "批量重命名" };
                    Write(log, json.Serialize(header));
                    plan.Journal = path;
                }
                else
                {
                    Write(log, ""); // terminate any partial line from a previous interruption
                    history = Entries(path);
                }
                int i = 0;
                foreach (var row in selected)
                {
                    ++i;
                    if (i == 1 || i % 25 == 0 || i == selected.Count) report("正在处理  " + i + " / " + selected.Count);
                    if (!undo)
                    {
                        // Persist the intended move first. A crash after File.Move can
                        // then be reconciled using the recorded file identity.
                        var change = new Change { Id = i, Before = row.Source, After = row.Target, Stamp = row.Stamp };
                        Write(log, json.Serialize(change));
                    }
                    var outcome = new Outcome { Row = row };
                    try
                    {
                        if (undo)
                        {
                            Change change;
                            if (!history.TryGetValue(row.JournalId, out change) || change.Restored || change.Failed ||
                                change.After != row.Source || change.Before != row.Target || !change.Stamp.Same(row.Stamp))
                                throw new IOException("记录已改变，请刷新");
                        }
                        Move(root, row, undo);
                        outcome.Done = true;
                        outcome.Message = undo ? "已撤销" : "已完成";
                    }
                    catch (Exception e)
                    {
                        if (!(e is ArgumentException) && !(e is IOException) && !(e is UnauthorizedAccessException)) throw;
                        outcome.Message = Safety.Reason(e);
                    }
                    if (!undo) Write(log, (outcome.Done ? "+" : "!") + i);
                    else if (outcome.Done) Write(log, "-" + row.JournalId);
                    results.Add(outcome);
                }
            }
            return results;
        }
    }
}
