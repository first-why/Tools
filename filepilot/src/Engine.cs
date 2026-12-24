using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Threading;

namespace FilePilot
{
    public sealed class Entry : INotifyPropertyChanged
    {
        public string Source { get; set; }
        public string Target { get; set; }
        public string Status { get; set; }
        public long Size { get; set; }
        public DateTime Modified { get; set; }
        public string SizeText { get { return Names.Bytes(Size); } }
        public string DateText { get { return Modified.ToString("yyyy-MM-dd HH:mm"); } }
        public string Extension
        {
            get
            {
                string ext = Path.GetExtension(Source).TrimStart('.').ToUpperInvariant();
                return ext.Length == 0 ? "文件" : ext.Length > 5 ? ext.Substring(0, 4) + "…" : ext;
            }
        }
        public string Accent
        {
            get
            {
                switch (Extension)
                {
                    case "PNG": case "JPG": case "GIF": case "WEBP": case "JPEG": return "#6743B8";
                    case "PDF": case "PPTX": case "PPT": return "#C54531";
                    case "XLS": case "XLSX": case "CSV": case "MP3": return "#09745B";
                    case "ZIP": case "RAR": case "7Z": return "#A06012";
                    default: return "#3163AB";
                }
            }
        }

        public bool CanApply { get; set; }
        public Stamp Stamp;
        public int JournalId;
        private bool selected;
        public bool Selected
        {
            get { return selected; }
            set
            {
                if (selected == value || (!CanApply && value)) return;
                selected = value;
                var h = PropertyChanged;
                if (h != null) h(this, new PropertyChangedEventArgs("Selected"));
            }
        }
        public event PropertyChangedEventHandler PropertyChanged;
    }

    public sealed class Preview
    {
        public string Root;
        public Mode Mode;
        public string Journal;
        public int Count, Skipped, Groups;
        public long Total, Matched;
        public List<Entry> Rows = new List<Entry>();
        public bool IsReport { get { return Mode == Mode.Duplicates || Mode == Mode.Large; } }
    }

    public static class Engine
    {
        private static IEnumerable<FileInfo> Walk(string root, bool recursive, Preview result,
                                                  CancellationToken token, Action<string> report)
        {
            var folders = new Stack<DirectoryInfo>();
            folders.Push(new DirectoryInfo(root));
            while (folders.Count != 0)
            {
                token.ThrowIfCancellationRequested();
                var folder = folders.Pop();
                FileSystemInfo[] items;
                try
                {
                    Safety.CheckAncestors(folder.FullName);
                    items = folder.GetFileSystemInfos();
                }
                catch (Exception e)
                {
                    if (Safety.Paths.Equals(root, folder.FullName)) throw;
                    if (!(e is UnauthorizedAccessException) && !(e is IOException)) throw;
                    result.Skipped++;
                    continue;
                }
                foreach (var item in items)
                {
                    token.ThrowIfCancellationRequested();
                    var child = item as DirectoryInfo;
                    if (child != null)
                    {
                        if (recursive && !Safety.Skip(child.Attributes) && !child.Name.StartsWith("."))
                            folders.Push(child);
                        continue;
                    }
                    var file = (FileInfo)item;
                    try
                    {
                        if (Safety.Skip(file.Attributes) || Safety.SkipFile(file.Name) ||
                            Safety.Paths.Equals(file.FullName, System.Reflection.Assembly.GetExecutingAssembly().Location))
                        { result.Skipped++; continue; }
                        Names.Component(file.Name);
                        result.Total += file.Length;
                        ++result.Count;
                        if (result.Count % 256 == 0) report("已扫描 " + result.Count + " 个文件");
                    }
                    catch (Exception e)
                    {
                        if (!(e is UnauthorizedAccessException) && !(e is IOException) && !(e is ArgumentException)) throw;
                        result.Skipped++;
                        continue;
                    }
                    yield return file;
                }
            }
        }

        private static Entry Row(string root, FileInfo f)
        {
            return new Entry
            {
                Source = f.FullName.Substring(root.Length + 1), Target = "—",
                Size = f.Length, Modified = f.LastWriteTime
            };
        }

        // Reserve names for the whole preview, even when a user later unchecks a row.
        // The exact paths the user saw are the only paths that can be executed.
        private static string Reserve(string root, string original, HashSet<string> planned, Dictionary<string, int> next)
        {
            Safety.Parents(root, original, false);
            string candidate = original;
            int n;
            if (!next.TryGetValue(original, out n)) n = 2;
            while (planned.Contains(candidate) || Safety.Present(Safety.Resolve(root, candidate, 3)))
            {
                string name = Path.GetFileNameWithoutExtension(original) + " (" + n++ + ")" + Path.GetExtension(original);
                candidate = Path.Combine(Path.GetDirectoryName(original) ?? "", name);
            }
            planned.Add(candidate);
            next[original] = n;
            return candidate;
        }

        private static void Plan(Preview result, List<FileInfo> files, Options options,
                                 CancellationToken token, Action<string> report)
        {
            var rules = new Categories(options.Layout == Layout.Month || options.Mode == Mode.Rename
                ? Categories.Default : options.Rules);
            var reserved = new HashSet<string>(Safety.Paths);
            var next = new Dictionary<string, int>(Safety.Paths);
            int index = 0;
            foreach (var f in files.OrderBy(file => file.Name, Safety.Paths))
            {
                token.ThrowIfCancellationRequested();
                var row = Row(result.Root, f);
                result.Rows.Add(row);
                int offset = index++;
                if (index % 100 == 0) report("正在生成预览  " + index + " / " + files.Count);
                try
                {
                    string proposed;
                    if (options.Mode == Mode.Sort)
                    {
                        string folder = rules.Folder(f.Name, f.LastWriteTime, options.Layout, options.KeepUnknown);
                        if (folder == null) { row.Status = "保留原位"; continue; }
                        proposed = Path.Combine(folder, f.Name);
                    }
                    else
                    {
                        proposed = options.NewName(f.Name, offset);
                        if (Safety.Paths.Equals(f.Name, proposed)) { row.Status = "无需更名"; continue; }
                        if (Safety.SkipFile(proposed)) throw new ArgumentException("名称属于保留或临时文件");
                    }
                    Safety.CheckFile(f.FullName);
                    row.Stamp = Stamp.Read(f.FullName);
                    if (row.Size != row.Stamp.Length || row.Stamp.Written != f.LastWriteTimeUtc.ToFileTimeUtc())
                        throw new IOException("扫描时文件已改变");
                    row.Target = Reserve(result.Root, proposed, reserved, next);
                    row.Status = proposed != row.Target ? "重名已避让" :
                        options.Mode == Mode.Sort ? "待整理" : "待重命名";
                    row.CanApply = true;
                    row.Selected = true;
                    result.Matched += row.Size;
                }
                catch (Exception e)
                {
                    if (!(e is UnauthorizedAccessException) && !(e is IOException) && !(e is ArgumentException)) throw;
                    row.Status = Safety.Reason(e);
                    result.Skipped++;
                }
            }
        }

        private static string Digest(FileInfo file, CancellationToken token)
        {
            Safety.CheckAncestors(file.DirectoryName);
            Safety.CheckFile(file.FullName);
            using (var stream = new FileStream(file.FullName, FileMode.Open, FileAccess.Read, FileShare.Read,
                65536, FileOptions.SequentialScan))
            using (var hash = SHA256.Create())
            {
                var before = Stamp.Inspect(stream);
                if (before.Length != file.Length || before.Written != file.LastWriteTimeUtc.ToFileTimeUtc())
                    throw new IOException("文件已改变");
                var buffer = new byte[65536];
                int length;
                while ((length = stream.Read(buffer, 0, buffer.Length)) > 0)
                {
                    token.ThrowIfCancellationRequested();
                    hash.TransformBlock(buffer, 0, length, buffer, 0);
                }
                hash.TransformFinalBlock(buffer, 0, 0);
                return Convert.ToBase64String(hash.Hash);
            }
        }

        private static void Duplicates(Preview result, List<FileInfo> files, CancellationToken token, Action<string> report)
        {
            var candidates = files.GroupBy(f => f.Length).Where(g => g.Count() >= 2)
                                  .OrderByDescending(g => g.Key).ToArray();
            int count = candidates.Sum(g => g.Count());
            int i = 0;
            foreach (var group in candidates)
            {
                var contents = new Dictionary<string, List<FileInfo>>();
                foreach (var file in group.OrderBy(f => f.FullName, Safety.Paths))
                {
                    token.ThrowIfCancellationRequested();
                    if (++i % 32 == 1 || i == count || file.Length > 10485760)
                        report("正在比对内容  " + i + " / " + count + "    " + file.Name);
                    try
                    {
                        string hash = Digest(file, token);
                        if (!contents.ContainsKey(hash)) contents[hash] = new List<FileInfo>();
                        contents[hash].Add(file);
                    }
                    catch (IOException) { result.Skipped++; }
                    catch (UnauthorizedAccessException) { result.Skipped++; }
                }
                foreach (var same in contents.Values.Where(g => g.Count > 1))
                {
                    ++result.Groups;
                    result.Matched += (same.Count - 1) * group.Key;
                    foreach (var file in same)
                    {
                        var row = Row(result.Root, file);
                        row.Target = "第 " + result.Groups.ToString("D2") + " 组  ·  共 " + same.Count + " 份";
                        row.Status = "内容相同";
                        result.Rows.Add(row);
                    }
                }
            }
        }

        public static Preview Scan(string folder, Options options, CancellationToken token, Action<string> report)
        {
            string root = Safety.Root(folder);
            options.Validate();
            var result = new Preview { Root = root, Mode = options.Mode };
            if (options.Mode == Mode.History) throw new ArgumentException("请从操作记录中选择一次操作。");
            var files = Walk(root, options.Recursive && result.IsReport, result, token, report).ToList();
            if (options.Mode == Mode.Duplicates) Duplicates(result, files, token, report);
            else if (options.Mode == Mode.Large)
            {
                foreach (var f in files.Where(f => f.Length >= options.Threshold).OrderByDescending(f => f.Length))
                {
                    token.ThrowIfCancellationRequested();
                    var row = Row(root, f);
                    row.Target = f.DirectoryName == root ? "当前文件夹" : Path.GetDirectoryName(row.Source);
                    row.Status = "只读查看";
                    result.Rows.Add(row);
                    result.Matched += f.Length;
                }
            }
            else Plan(result, files, options, token, report);
            return result;
        }
    }
}
