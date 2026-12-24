using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;

namespace FilePilot.Tests
{
    internal sealed class CoreTests
    {
        public static string Temp;
        private static int checks;
        private static readonly CancellationToken None = CancellationToken.None;
        private static readonly Action<string> Silent = delegate { };
        private static Journal journal;

        public static void Check(bool condition, string what)
        {
            if (!condition) throw new Exception("FAILED: " + what);
            ++checks;
            Console.WriteLine("  OK  " + what);
        }

        private static void Throws<T>(Action action, string what) where T : Exception
        {
            try { action(); }
            catch (T) { Check(true, what); return; }
            throw new Exception("FAILED: " + what + ", expected " + typeof(T).Name);
        }

        internal static string Sub(string folder) { return Directory.CreateDirectory(Path.Combine(Temp, folder)).FullName; }
        internal static void Put(string dir, string file, string body)
        {
            string path = Path.Combine(dir, file);
            Directory.CreateDirectory(Path.GetDirectoryName(path));
            File.WriteAllText(path, body, new UTF8Encoding(false));
        }

        private static Preview Scan(string dir, Options options) { return Engine.Scan(dir, options, None, Silent); }
        private static Preview Undo(Preview plan) { return journal.UndoPreview(plan.Root, plan.Journal, None); }
        private static List<Outcome> Apply(Preview plan) { return journal.Apply(plan, Silent); }

        private static void Rules()
        {
            var categories = new Categories("财务 = @发票, @收据\n文档=pdf，Doc, .xlsx\n图片 = png");
            Check(categories.Match("车票发票.PDF") == "财务", "keyword wins over extension");
            Check(categories.Match("A.PDF") == "文档", "case-insensitive extension");
            Check(categories.Folder("A.png", new DateTime(2024, 1, 1), Layout.MonthKind, true) == @"2024-01\图片",
                "month + category");
            Check(categories.Folder("X", DateTime.Now, Layout.Kind, true) == null, "unknowns kept by default");
            Check(categories.Folder("X", DateTime.Now, Layout.Kind, false) == "其他", "opt-in fallback");
            Throws<ArgumentException>(() => new Categories("a=txt\nb=TXT"), "duplicate extensions");
            Throws<ArgumentException>(() => new Categories("../escape=pdf"), "unsafe custom category");
            Throws<ArgumentException>(() => new Options { Prefix = @"..\" }.NewName("a.pdf", 1), "unsafe prefix");
            Throws<ArgumentException>(() => new Options { Mode = Mode.Rename, RetainName = false, Sequence = false }.Validate(), "invalid batch");
            foreach (var name in new[] { "CON", "CON .txt", "lpt1.exe", "NUL", "..", "file:stream", "file.", "bad ", "a/b", @"c:\test", "a\u202eb.txt" })
                Throws<ArgumentException>(() => Names.Component(name), "block reserved path");
            Throws<ArgumentException>(() => Safety.Resolve(Temp, @"..\outside", 3), "no parent traversal");
            Throws<ArgumentException>(() => Safety.Root(Path.GetPathRoot(Temp)), "no drive root");
            Throws<ArgumentException>(() => Safety.Root(Environment.GetFolderPath(Environment.SpecialFolder.Windows)), "no Windows directory");
            Throws<OperationCanceledException>(() => Engine.Scan(Temp, new Options(), new CancellationToken(true), Silent), "cancelable scan");
        }

        private static void RoundTrip()
        {
            string dir = Sub("分类");
            Put(dir, "first.pdf", "mine");
            Put(dir, @"文档\first.pdf", "existing");
            Put(dir, "图.PNG", "PNG");
            Put(dir, "别动.tmp", "abc");
            Put(dir, "下载.crdownload", "abc");
            Put(dir, "私人.txt", "hidden");
            Put(dir, "notes.unknown", "local");
            File.SetAttributes(Path.Combine(dir, "私人.txt"), FileAttributes.Hidden);
            var plan = Scan(dir, new Options { Recursive = true });
            Check(plan.Count == 3 && plan.Skipped == 3, "organizing only reads current level, skips hidden and temporary files");
            Check(!Directory.Exists(Path.Combine(dir, "图片")) && journal.List(dir).Count == 0, "preview does not change folders or write history");
            Check(plan.Rows.First(x => x.Source == "first.pdf").Target == @"文档\first (2).pdf", "avoid existing target");
            Check(plan.Rows.Count(x => x.Selected) == 2, "skip unknown extension");
            var moved = Apply(plan);
            Check(moved.Count == 2 && moved.All(o => o.Done), "apply selected moves");
            Check(File.ReadAllText(Path.Combine(dir, @"文档\first.pdf")) == "existing", "preserve existing content");
            Check(journal.List(dir).Single().Journal == plan.Journal, "history indexed by folder");
            Check(journal.List(Sub("其他目录")).Count == 0, "history not shared across folders");
            Throws<IOException>(() => journal.UndoPreview(Sub("其他目录"), plan.Journal, None), "reject wrong folder");
            var restore = Undo(plan);
            Check(restore.Rows.Count(x => x.CanApply) == 2, "preview undo");
            Check(Apply(restore).All(o => o.Done) && File.ReadAllText(Path.Combine(dir, "first.pdf")) == "mine", "undo with original bytes");
            Check(Undo(plan).Rows.All(x => !x.CanApply), "undo is not repeatable");
        }

        private static void Changes()
        {
            string dir = Sub("变更");
            foreach (var n in new[] { "1.txt", "2.txt", "3.txt", "4.txt" }) Put(dir, n, n);
            var preview = Scan(dir, new Options());
            Put(dir, "1.txt", "changed after preview");
            Put(dir, @"文档\2.txt", "new occupant");
            preview.Rows.Single(x => x.Source == "3.txt").Selected = false;
            using (var locked = new FileStream(Path.Combine(dir, "4.txt"), FileMode.Open, FileAccess.ReadWrite, FileShare.None))
            {
                var outcome = Apply(preview);
                Check(outcome.Count == 3 && outcome.All(x => !x.Done), "changed, occupied and locked items skipped");
            }
            Check(File.Exists(Path.Combine(dir, "3.txt")) && File.ReadAllText(Path.Combine(dir, @"文档\2.txt")) == "new occupant", "unselected and conflicting files untouched");
            Check(Undo(preview).Rows.All(x => !x.CanApply), "no undo after failed moves");
            var plan = Scan(dir, new Options());
            Check(Apply(plan).Count(x => x.Done) == 4, "refresh recalculates collision");
            Put(dir, "1.txt", "belongs to another file");
            Put(dir, @"文档\4.txt", "changed after move");
            var restore = Undo(plan);
            Check(restore.Rows.Count(x => x.CanApply) == 2, "skip undo after content change or occupied original");
            Put(dir, "3.txt", "created during undo preview");
            var undone = Apply(restore);
            Check(undone.Count(o => o.Done) == 1 && undone.Count == 2, "undo rechecks at execution");
            Check(File.ReadAllText(Path.Combine(dir, "3.txt")) == "created during undo preview", "do not overwrite at undo");
        }

        private static void Rename()
        {
            string dir = Sub("重命名");
            Put(dir, "old1.TXT", "abc");
            Put(dir, "old2.TXT", "def");
            var batch = Scan(dir, new Options { Mode = Mode.Rename, Prefix = "图", Start = 8, Digits = 2, Suffix = "版", Find = "old", Replace = "照片" });
            Check(batch.Rows.First().Target == "图08_照片1版.TXT", "rename with prefix, serial, replace and suffix");
            batch.Rows.Last().Selected = false;
            Check(Apply(batch).Single().Done && File.Exists(Path.Combine(dir, "old2.TXT")), "selection honored");
            var log = File.ReadAllLines(batch.Journal);
            File.WriteAllLines(batch.Journal, log.Take(2), new UTF8Encoding(false));
            Check(Undo(batch).Rows.Single().CanApply && Apply(Undo(batch)).Single().Done, "recover interruption after a successful move");
            var collapse = Scan(dir, new Options { Mode = Mode.Rename, Sequence = false, Find = "2", Replace = "1" });
            Check(collapse.Rows.Last().Target == "old1 (2).TXT" && !collapse.Rows.First().CanApply, "rename avoids unchanged files");
            var nested = Scan(dir, new Options { Layout = Layout.KindMonth });
            Check(Apply(nested).All(x => x.Done) && Apply(Undo(nested)).All(x => x.Done), "nested destinations undo safely");
        }

        private static void Recovery()
        {
            string dir = Sub("恢复校验");
            Put(dir, "original.txt", "1234");
            var plan = Scan(dir, new Options());
            Check(Apply(plan).Single().Done, "prepare identity mismatch check");
            string dest = Path.Combine(dir, @"文档\original.txt");
            string held = Path.Combine(dir, "held.txt");
            var created = File.GetCreationTimeUtc(dest);
            var modified = File.GetLastWriteTimeUtc(dest);
            File.Move(dest, held);
            Put(dir, @"文档\original.txt", "abcd");
            File.SetCreationTimeUtc(dest, created);
            File.SetLastWriteTimeUtc(dest, modified);
            Check(!Undo(plan).Rows.Single().CanApply, "replacement rejected even with identical size and timestamps");
            File.Move(dest, Path.Combine(dir, "replacement.txt"));
            File.Move(held, dest);
            File.AppendAllText(plan.Journal, "{\"bad");
            Check(Apply(Undo(plan)).Single().Done, "truncated trailing journal line does not prevent valid undo");
            Check(File.ReadAllText(Path.Combine(dir, "original.txt")) == "1234", "restored original identity");
            var name = new Options { Mode = Mode.Rename, Sequence = false, Find = "x", Replace = "k" };
            var names = Sub("竞争");
            Put(names, "xk.txt", "1");
            Put(names, "kx.txt", "2");
            var collisions = Scan(names, name);
            Check(collisions.Rows.Select(r => r.Target).Distinct(Safety.Paths).Count() == 2, "reserve names across one plan");
            Check(Apply(collisions).All(o => o.Done) && Apply(Undo(collisions)).All(o => o.Done), "reserved names round trip");
            var tampered = Scan(names, name);
            var first = tampered.Rows.First();
            first.Target = @"..\outside.txt";
            tampered.Rows.Last().Selected = false;
            Check(!Apply(tampered).Single().Done && !File.Exists(Path.Combine(Temp, "outside.txt")), "reject out-of-folder target on apply");
            var fileBlocksFolder = Sub("目录冲突");
            Put(fileBlocksFolder, "图片", "block");
            Put(fileBlocksFolder, "pic.jpg", "photo");
            Check(!Scan(fileBlocksFolder, new Options()).Rows.Any(r => r.CanApply), "file in place of output folder");
            var empty = Sub("空目录");
            Check(Apply(Scan(empty, new Options())).Count == 0 && journal.List(empty).Count == 0, "empty preview creates no journal");
        }

        private static void Reports()
        {
            string dir = Sub("查找");
            Put(dir, "1.jpg", "same");
            Put(dir, "2.txt", "diff");
            Put(dir, @"dir\3.txt", "same");
            Put(dir, "4.txt", "longer");
            var flat = Scan(dir, new Options { Mode = Mode.Duplicates });
            Check(flat.Groups == 0, "same length alone does not match");
            var dup = Scan(dir, new Options { Mode = Mode.Duplicates, Recursive = true });
            Check(dup.Groups == 1 && dup.Rows.Count == 2 && dup.Matched == 4, "recursive duplicates by content");
            Throws<InvalidOperationException>(() => Apply(dup), "duplicate reports cannot execute");
            var large = Scan(dir, new Options { Mode = Mode.Large, Recursive = true, Threshold = 4 });
            Check(large.Rows.First().Source == "4.txt" && large.Rows.Count == 4, "largest first, include threshold");
            Throws<InvalidOperationException>(() => Apply(large), "large report cannot execute");
            Check(journal.List(dir).Count == 0, "report leaves no move history");
        }

        internal static void Run()
        {
            Temp = Path.GetFullPath("test-results/run-" + Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(Temp);
            journal = new Journal(Sub("logs"));
            Rules();
            RoundTrip();
            Changes();
            Rename();
            Recovery();
            Reports();
            Console.WriteLine(checks + " checks passed");
        }
    }
}
