using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Data;
using System.Windows.Input;
using System.Windows.Markup;
using System.Windows.Media;

namespace FilePilot
{
    public sealed class MainView
    {
        private static readonly string[] Nav = { "SortPage", "RenamePage", "DupPage", "LargePage", "LogPage" };
        private static readonly string[] Titles = { "分类整理", "批量重命名", "重复文件", "大文件", "操作记录" };
        private static readonly string[] Lists = { "整理预览", "更名预览", "重复分组", "文件清单", "撤销预览" };
        private static readonly string[] Intro = {
            "按文件类型、关键词或修改月份，整理当前文件夹。",
            "为当前文件夹中的文件统一命名，保留原扩展名。",
            "先按大小分组，再用 SHA-256 比对文件内容。",
            "按文件大小降序排列，快速找到占用空间的文件。",
            "选择要恢复的操作，核对文件状态后再撤销。"
        };
        private static readonly string[] Notes = {
            "确认后才移动文件。重名自动避让，可在操作记录中撤销。",
            "编号按原文件名排序生成。取消勾选后，其余文件的编号维持不变。",
            "仅展示内容相同的文件，不会自动删除。硬链接也可能被归入同组。",
            "结果只读。双击一行可在资源管理器中定位。",
            "撤销不会覆盖已有文件，不会移除空文件夹。操作记录保存在本机。"
        };
        public Window Window { get; private set; }
        internal Preview Plan { get; private set; }
        private readonly Journal journal;
        private readonly string rulePath;
        private readonly DataGrid grid;
        private string rules = Categories.Default, root;
        private Mode mode;
        private bool busy, writing, changing, badRules;
        private CancellationTokenSource cancellation;
        private string lastResult;
        private T Get<T>(string name) where T : class { return (T)Window.FindName(name); }
        private TextBlock Label(string name) { return Get<TextBlock>(name); }
        private Button Btn(string name) { return Get<Button>(name); }
        private TextBox Box(string name) { return Get<TextBox>(name); }
        private bool Checked(string name) { return Get<CheckBox>(name).IsChecked == true; }
        private void Enabled(string name, bool value) { Get<UIElement>(name).IsEnabled = value; }
        private void Show(string name, bool value) { Get<UIElement>(name).Visibility = value ? Visibility.Visible : Visibility.Collapsed; }
        private bool Report { get { return mode == Mode.Duplicates || mode == Mode.Large; } }

        public MainView(string data)
        {
            journal = new Journal(Path.Combine(data, "History"));
            rulePath = Path.Combine(data, "rules.txt");
            if (File.Exists(rulePath))
            {
                try
                {
                    Safety.CheckAncestors(data);
                    Safety.CheckFile(rulePath);
                    if (new FileInfo(rulePath).Length > 131072) throw new IOException();
                    var text = File.ReadAllText(rulePath);
                    new Categories(text);
                    rules = text;
                }
                catch { badRules = true; }
            }
            using (var input = Assembly.GetExecutingAssembly().GetManifestResourceStream("FilePilot.MainWindow.xaml"))
                Window = (Window)XamlReader.Load(input);
            Window.Height = Math.Max(Window.MinHeight, Math.Min(Window.Height, SystemParameters.WorkArea.Height - 25));
            Window.Width = Math.Max(Window.MinWidth, Math.Min(Window.Width, SystemParameters.WorkArea.Width - 20));
            // Keep the confirmation row reachable on high-DPI laptops with
            // less than 640 device-independent pixels of available height.
            var scale = new ScaleTransform();
            ((FrameworkElement)Window.Content).LayoutTransform = scale;
            Window.SizeChanged += delegate(object sender, SizeChangedEventArgs e)
            {
                double factor = Math.Min(1.0, Math.Min((e.NewSize.Width - 18) / 977.0, (e.NewSize.Height - 42) / 598.0));
                scale.ScaleX = scale.ScaleY = Math.Max(0.5, factor);
            };
            grid = Get<DataGrid>("Results");
            for (int i = 0; i < Nav.Length; ++i)
            {
                int page = i;
                Btn(Nav[i]).Click += async delegate { await ChangePage((Mode)page); };
            }
            Btn("Choose").Click += async delegate
            {
                try
                {
                    string path = Desktop.Choose(Window);
                    if (path != null) await OpenFolder(path);
                }
                catch (Exception e) { Error(e); }
            };
            Btn("Help").Click += delegate { Desktop.Help(Window); };
            Btn("Scan").Click += async delegate
            {
                if (busy) { if (!writing && cancellation != null) cancellation.Cancel(); }
                else await Refresh();
            };
            Btn("Go").Click += async delegate { await Confirm(); };
            Btn("Select").Click += delegate { Select(true); };
            Btn("Clear").Click += delegate { Select(false); };
            Btn("Reveal").Click += delegate { Reveal(); };
            Btn("Rules").Click += async delegate
            {
                string edit = Desktop.EditRules(Window, rules, rulePath);
                if (edit == null) return;
                rules = edit;
                badRules = false;
                if (root != null) await Refresh();
                else Status("已保存自定义规则。请选择文件夹。", false);
            };
            grid.SelectionChanged += delegate { Enabled("Reveal", !busy && grid.SelectedItem != null); };
            grid.MouseDoubleClick += delegate(object sender, MouseButtonEventArgs e)
            {
                DependencyObject obj = e.OriginalSource as DependencyObject;
                while (obj is Visual && obj != grid)
                {
                    if (obj is CheckBox) return;
                    if (obj is DataGridRow) { Reveal(); return; }
                    obj = VisualTreeHelper.GetParent(obj);
                }
            };
            Box("Search").TextChanged += delegate { if (!changing) Filter(); };
            foreach (string id in new[] { "Prefix", "Suffix", "Find", "Replace", "Start", "Digits", "Threshold" })
                Box(id).TextChanged += delegate { Invalidate(); };
            foreach (string id in new[] { "Sequence", "RetainName", "KeepUnknown", "Recursive" })
                Get<CheckBox>(id).Click += delegate { Invalidate(); };
            Get<ComboBox>("Layout").SelectionChanged += delegate { Invalidate(); };
            Get<ComboBox>("History").SelectionChanged += async delegate
            {
                if (!changing && !busy && mode == Mode.History) await Refresh(false);
            };
            Window.PreviewDragOver += delegate(object sender, DragEventArgs e)
            {
                if (!e.Data.GetDataPresent(DataFormats.FileDrop)) return;
                e.Effects = busy ? DragDropEffects.None : DragDropEffects.Copy;
                e.Handled = true;
            };
            Window.PreviewDrop += async delegate(object sender, DragEventArgs e)
            {
                if (busy || !e.Data.GetDataPresent(DataFormats.FileDrop)) return;
                e.Handled = true;
                string[] files = e.Data.GetData(DataFormats.FileDrop) as string[];
                if (files == null || files.Length != 1 || !Directory.Exists(files[0]))
                { root = null; Page(mode); Status("请拖入一个本机文件夹。", true); return; }
                await OpenFolder(files[0]);
            };
            Window.PreviewKeyDown += async delegate(object sender, KeyEventArgs e)
            {
                if (e.Key == Key.F5 && !busy) { e.Handled = true; await Refresh(); }
                if (e.Key == Key.Escape && busy && !writing && cancellation != null) cancellation.Cancel();
            };
            Window.Closing += delegate(object sender, System.ComponentModel.CancelEventArgs e)
            {
                if (writing) { e.Cancel = true; Status("正在处理文件，完成后即可退出。", true); }
                else if (cancellation != null) cancellation.Cancel();
            };
            Page(Mode.Sort);
        }

        private void Page(Mode page)
        {
            changing = true;
            mode = page;
            int i = (int)mode;
            for (int j = 0; j < Nav.Length; j++) Btn(Nav[j]).Tag = j == i ? "active" : "";
            Label("PageTitle").Text = Titles[i];
            Label("Intro").Text = Intro[i];
            Label("ListTitle").Text = Lists[i];
            Label("Footnote").Text = Notes[i];
            Show("SortOptions", mode == Mode.Sort);
            Show("RenameOptions", mode == Mode.Rename);
            Show("ReportOptions", Report);
            Show("ThresholdBox", mode == Mode.Large);
            Show("HistoryOptions", mode == Mode.History);
            Show("Go", !Report);
            Show("Selection", !Report);
            grid.Columns[0].Visibility = Report ? Visibility.Collapsed : Visibility.Visible;
            grid.Columns[1].Header = mode == Mode.History || Report ? "当前相对路径" : "文件名";
            grid.Columns[4].Header = new[] { "整理后的位置", "新文件名", "重复分组", "所在目录", "恢复到" }[i];
            Get<ComboBox>("History").ItemsSource = null;
            changing = false;
            Reset();
            SetBusy(false, false);
            UpdateInputs();
        }

        internal async Task ChangePage(Mode page)
        {
            if (busy) return;
            Page(page);
            if (root != null && page != Mode.Duplicates) await Refresh();
        }

        internal async Task OpenFolder(string path)
        {
            if (busy) return;
            try { root = Safety.Root(path); }
            catch (Exception e) { root = null; Page(mode); Error(e); return; }
            Page(mode);
            await Refresh();
        }

        private void UpdateInputs()
        {
            Enabled("KeepUnknown", Get<ComboBox>("Layout").SelectedIndex != (int)Layout.Month);
            Enabled("Find", Checked("RetainName"));
            Enabled("Replace", Checked("RetainName"));
            Enabled("Start", Checked("Sequence"));
            Enabled("Digits", Checked("Sequence"));
        }

        private void Invalidate()
        {
            if (busy || changing) return;
            UpdateInputs();
            if (root != null) Reset();
        }

        private void Reset()
        {
            changing = true;
            if (Plan != null)
                foreach (var row in Plan.Rows) row.PropertyChanged -= RowChanged;
            Plan = null;
            lastResult = null;
            grid.ItemsSource = null;
            Box("PathBox").Text = root ?? "尚未选择文件夹";
            Box("Search").Clear();
            Label("Stats").Text = "";
            Btn("Select").Content = "全选";
            Label("SearchHint").Visibility = Visibility.Visible;
            changing = false;
            Empty(root == null ? "将文件夹拖到这里" : Report ? "准备扫描" : "等待刷新预览",
                  root == null ? "也可以点击右上角「选择文件夹」，先查看预览。" :
                  Report ? "点击「开始扫描」查看分析结果。" : "设置已改变，请点击「刷新预览」重新生成清单。");
            Status(root == null ? "尚未选择文件夹" : Report ? "选择范围后开始扫描" : "尚未生成预览", false);
            if (badRules && mode == Mode.Sort) Status("未能读取自定义规则，请在「编辑规则」中检查并保存。", true);
            Actions();
        }

        private void Empty(string title, string note)
        {
            Show("EmptyPanel", true);
            Label("EmptyTitle").Text = title;
            Label("EmptyHint").Text = note;
        }

        private void Actions()
        {
            bool enabled = !busy && Plan != null;
            Enabled("Search", enabled);
            Enabled("Select", enabled);
            Enabled("Clear", enabled);
            Enabled("Reveal", enabled && grid.SelectedItem != null);
            int count = enabled && !Report ? Plan.Rows.Count(r => r.Selected && r.CanApply) : 0;
            Enabled("Go", count > 0);
            Btn("Go").Content = (mode == Mode.History ? "确认撤销" : mode == Mode.Rename ? "确认重命名" : "确认整理")
                + (count > 0 ? "  " + count + " 项" : "");
        }

        private void SetBusy(bool value, bool write)
        {
            busy = value; writing = value && write;
            foreach (string id in new[] { "Sidebar", "Choose", "OptionsPanel", "Results" }) Enabled(id, !busy);
            Enabled("Scan", !writing && root != null);
            Label("ScanLabel").Text = writing ? "处理中" : busy ? "停止扫描" : Report ? "开始扫描" : "刷新预览";
            Actions();
        }

        private void Status(string text, bool warn)
        {
            Label("Status").Text = text;
            Label("Status").ToolTip = text;
            Label("Status").Foreground = warn ? Brushes.Firebrick : (Brush)Window.FindResource("Ink");
        }

        private void Error(Exception e)
        {
            Status(Safety.Reason(e), true);
            if (Plan == null) Empty("无法生成预览", "请检查路径、访问权限及当前设置。");
        }

        private Options ReadOptions()
        {
            int start = 1, digits = 3, threshold = 100;
            if (mode == Mode.Sort && badRules && Get<ComboBox>("Layout").SelectedIndex != (int)Layout.Month)
                throw new ArgumentException("请在「编辑规则」中检查并保存规则后重试。");
            if (mode == Mode.Rename && Checked("Sequence") &&
                (!Int32.TryParse(Box("Start").Text, out start) || !Int32.TryParse(Box("Digits").Text, out digits)))
                throw new ArgumentException("请填写有效的起始编号和位数。");
            if (mode == Mode.Large && (!Int32.TryParse(Box("Threshold").Text, out threshold) || threshold < 0))
                throw new ArgumentException("请输入非负整数，单位为 MB。");
            return new Options
            {
                Mode = mode, Layout = (Layout)Get<ComboBox>("Layout").SelectedIndex, Rules = rules,
                KeepUnknown = Checked("KeepUnknown"), Prefix = Box("Prefix").Text, Suffix = Box("Suffix").Text,
                Find = Box("Find").Text, Replace = Box("Replace").Text, Sequence = Checked("Sequence"),
                Start = start, Digits = digits, RetainName = Checked("RetainName"), Recursive = Checked("Recursive"),
                Threshold = threshold * 1024L * 1024
            };
        }

        private void Progress(string value)
        {
            Window.Dispatcher.BeginInvoke(new Action(delegate { if (busy) Status(value, false); }));
        }

        internal async Task Refresh(bool reload = true)
        {
            if (busy || root == null) return;
            Reset();
            SetBusy(true, false);
            cancellation = new CancellationTokenSource();
            CancellationToken token = cancellation.Token;
            try
            {
                Empty("正在扫描…", "此步骤只读取文件信息，可随时停止。");
                Status("读取文件信息…", false);
                Preview result;
                if (mode == Mode.History)
                {
                    var history = Get<ComboBox>("History");
                    if (reload)
                    {
                        var records = await Task.Run(() => journal.List(root), token);
                        history.ItemsSource = records;
                        if (records.Count > 0) history.SelectedIndex = 0;
                    }
                    var batch = history.SelectedItem as Batch;
                    if (batch == null)
                    {
                        Empty("暂无操作记录", "当前文件夹的整理和重命名记录会出现在这里。");
                        Status("未找到记录", false);
                        return;
                    }
                    result = await Task.Run(() => journal.UndoPreview(root, batch.Journal, token), token);
                }
                else
                {
                    var options = ReadOptions();
                    result = await Task.Run(() => Engine.Scan(root, options, token, Progress), token);
                }
                token.ThrowIfCancellationRequested();
                Plan = result;
                foreach (var row in Plan.Rows) row.PropertyChanged += RowChanged;
                grid.ItemsSource = Plan.Rows;
                Filter();
            }
            catch (OperationCanceledException) { Reset(); Status("已停止扫描，没有移动文件。", false); }
            catch (Exception e) { Error(e); }
            finally
            {
                cancellation.Dispose();
                cancellation = null;
                SetBusy(false, false);
            }
        }

        private void RowChanged(object sender, System.ComponentModel.PropertyChangedEventArgs args)
        {
            if (!changing && !busy) { Actions(); Summary(); }
        }

        private void Filter()
        {
            string keyword = Box("Search").Text.Trim();
            Show("SearchHint", Box("Search").Text.Length == 0);
            if (Plan == null) return;
            Btn("Select").Content = keyword == "" ? "全选" : "仅选结果";
            var view = CollectionViewSource.GetDefaultView(Plan.Rows);
            view.Filter = delegate(object value)
            {
                var r = (Entry)value;
                return keyword.Length == 0 || Matches(r, keyword);
            };
            Show("EmptyPanel", false);
            if (grid.Items.Count == 0)
            {
                if (keyword != "") Empty("没有匹配的文件", "请更换筛选条件。");
                else Empty(Report ? "未找到符合条件的文件" : "没有可以列出的文件",
                    Report ? "可以调整扫描条件后再试。" : "请检查所选目录，隐藏文件和临时文件会跳过。");
            }
            Summary();
        }

        private static bool Matches(Entry row, string keyword)
        {
            return (row.Source ?? "").IndexOf(keyword, StringComparison.OrdinalIgnoreCase) >= 0 ||
                (row.Target ?? "").IndexOf(keyword, StringComparison.OrdinalIgnoreCase) >= 0 ||
                (row.Status ?? "").IndexOf(keyword, StringComparison.OrdinalIgnoreCase) >= 0;
        }

        private void Summary()
        {
            if (Plan == null) return;
            string stats = Plan.Count + " 个文件  ·  " + Names.Bytes(Plan.Total);
            Label("Stats").Text = stats;
            Label("Stats").ToolTip = stats;
            string hint = Plan.Skipped == 0 ? "" : "    ·    跳过 " + Plan.Skipped + " 项";
            string filter = Box("Search").Text.Trim();
            string shown = filter == "" ? "" : "    ·    当前显示 " + grid.Items.Count + " 项";
            if (Report)
            {
                string count = mode == Mode.Duplicates ?
                    Plan.Groups + " 组重复  ·  " + Plan.Rows.Count + " 份文件  ·  重复部分 " :
                    "找到 " + Plan.Rows.Count + " 个大文件  ·  合计 ";
                Status(count + Names.Bytes(Plan.Matched) + shown + hint, false);
                return;
            }
            var selected = Plan.Rows.Where(r => r.CanApply && r.Selected).ToList();
            int hidden = filter == "" ? 0 : selected.Count(r => !Matches(r, filter));
            string extra = hidden > 0 ? "（含筛选外 " + hidden + " 项）" : "";
            string summary = "已选 " + selected.Count + " 项" + extra + "  ·  " + Names.Bytes(selected.Sum(r => r.Size));
            Status(lastResult != null && selected.Count == 0 ? lastResult : summary + shown + hint, hidden > 0);
        }

        private void Select(bool value)
        {
            if (busy || Plan == null || Report) return;
            changing = true;
            string match = Box("Search").Text.Trim();
            foreach (var r in Plan.Rows)
                r.Selected = value && r.CanApply && (match == "" || Matches(r, match));
            changing = false;
            Summary();
            Actions();
        }

        private void Reveal()
        {
            var row = grid.SelectedItem as Entry;
            if (row == null || Plan == null || busy) return;
            try
            {
                bool moved = row.Status == "已完成" || row.Status == "已撤销";
                Desktop.Reveal(root, moved ? row.Target : row.Source);
            }
            catch (Exception e) { Error(e); }
        }

        private async Task Confirm()
        {
            if (busy || Plan == null || Report) return;
            var selected = Plan.Rows.Where(r => r.Selected && r.CanApply).ToList();
            if (selected.Count == 0) return;
            string filter = Box("Search").Text.Trim();
            int hidden = filter == "" ? 0 : selected.Count(r => !Matches(r, filter));
            string action = mode == Mode.History ? "撤销" : mode == Mode.Rename ? "重命名" : "移动";
            string message = "要按预览" + action + " " + selected.Count + " 个文件吗？\n\n" + root + "\n\n" +
                (hidden > 0 ? "其中 " + hidden + " 项不在当前筛选结果内。如果只想处理显示的文件，请取消并点击「仅选结果」。\n\n" : "") +
                "已变化、被占用或存在冲突的文件会跳过。不会覆盖已有文件。" +
                (mode == Mode.History ? "" : "可在当前文件夹的「操作记录」中撤销。");
            if (MessageBox.Show(Window, message, "确认" + action, MessageBoxButton.YesNo,
                                MessageBoxImage.Question, MessageBoxResult.No) != MessageBoxResult.Yes) return;
            await ExecuteSelection();
        }

        internal async Task ExecuteSelection()
        {
            if (busy || Plan == null || Report) return;
            SetBusy(true, true);
            try
            {
                var results = await Task.Run(() => journal.Apply(Plan, Progress));
                foreach (var item in results)
                {
                    item.Row.Status = item.Message;
                    item.Row.Selected = false;
                    item.Row.CanApply = false;
                }
                int count = results.Count(r => r.Done);
                lastResult = "完成 " + count + " 项  ·  跳过 " + (results.Count - count) + " 项，" +
                    (mode == Mode.History ? "请核对恢复结果。" : "可在「操作记录」中查看。");
                changing = true;
                Box("Search").Clear();
                changing = false;
                grid.Items.Refresh();
                Filter();
            }
            catch (Exception e)
            {
                Reset();
                Status("已停止。请检查操作记录。" + Safety.Reason(e), true);
            }
            finally { SetBusy(false, false); }
        }
    }
}
