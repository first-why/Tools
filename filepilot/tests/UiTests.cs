using System;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;

namespace FilePilot.Tests
{
    internal sealed class UiTests
    {
        private MainView view;
        private T Get<T>(string name) where T : class { return (T)view.Window.FindName(name); }
        private void Click(string name)
        {
            var button = Get<Button>(name);
            CoreTests.Check(button.IsEnabled, name + " enabled");
            button.RaiseEvent(new RoutedEventArgs(ButtonBase.ClickEvent));
        }

        private static T Find<T>(DependencyObject parent) where T : class
        {
            if (parent == null) return null;
            if (parent is T) return parent as T;
            for (int i = 0; i < VisualTreeHelper.GetChildrenCount(parent); i++)
            {
                T found = Find<T>(VisualTreeHelper.GetChild(parent, i));
                if (found != null) return found;
            }
            return null;
        }

        private async Task Render(string path)
        {
            var window = view.Window;
            window.UpdateLayout();
            await window.Dispatcher.InvokeAsync(delegate { }, DispatcherPriority.ApplicationIdle);
            var element = (FrameworkElement)window.Content;
            int width = (int)Math.Ceiling(element.ActualWidth), height = (int)Math.Ceiling(element.ActualHeight);
            var bitmap = new RenderTargetBitmap(width, height, 96, 96, PixelFormats.Pbgra32);
            bitmap.Render(element);
            var png = new PngBitmapEncoder();
            png.Frames.Add(BitmapFrame.Create(bitmap));
            using (var file = File.Create(Path.Combine("test-results", path + ".png"))) png.Save(file);
        }

        private static string Demo()
        {
            string dir = CoreTests.Sub("演示");
            string[] names = { "01 产品原型.fig", "02 年度预算表.xlsx", "03 活动合照.jpg", "04 合作协议.pdf",
                "05 宣传片.mp4", "06 项目资料.zip", "07 访谈录音.mp3", "08 会议纪要.docx", "09 海报.png", "10 报名表.xlsx" };
            int[] lengths = { 1280000, 37376, 2456320, 896000, 7274496, 1829376, 4001792, 61440, 913408, 16384 };
            for (int i = 0; i < names.Length; ++i)
            {
                string path = Path.Combine(dir, names[i]);
                using (var stream = File.Create(path)) stream.SetLength(lengths[i]);
                File.SetLastWriteTime(path, new DateTime(2026, 12, 22 - i, 9 + i, 13 + 3*i, 0));
            }
            CoreTests.Put(dir, @"文档\04 合作协议.pdf", "existing copy");
            return dir;
        }

        private async Task Exercise()
        {
            string data = CoreTests.Sub("本地配置");
            Desktop.SaveRules(Path.Combine(data, "rules.txt"), "资料=docx");
            Desktop.SaveRules(Path.Combine(data, "rules.txt"), Categories.Default);
            view = new MainView(data);
            var window = view.Window;
            window.WindowStartupLocation = WindowStartupLocation.Manual;
            window.Left = -20000; window.Top = -20000; window.Width = 1190; window.Height = 790;
            window.ShowActivated = false; window.ShowInTaskbar = false;
            window.Show();
            var run = Get<Button>("Go");
            var grid = Get<DataGrid>("Results");
            CoreTests.Check(!run.IsEnabled && view.Plan == null, "initial screen has no action");
            await Render("welcome");
            string dir = Demo();
            await view.OpenFolder(dir);
            CoreTests.Check(grid.Items.Count == 10 && run.IsEnabled, "preview populates grid and enables confirmation");
            // Keep machine-specific workspace paths out of public screenshots.
            Get<TextBox>("PathBox").Text = @"D:\工作资料\待整理";
            await Render("home");
            var row = (DataGridRow)grid.ItemContainerGenerator.ContainerFromIndex(0);
            var check = Find<CheckBox>(row);
            CoreTests.Check(check != null && check.IsChecked == true, "preview checkbox visible");
            check.SetCurrentValue(ToggleButton.IsCheckedProperty, false);
            CoreTests.Check(!view.Plan.Rows.First().Selected, "checkbox binding updates plan");
            Get<TextBox>("Search").Text = "协议";
            CoreTests.Check(grid.Items.Count == 1 && Get<TextBlock>("Status").Text.Contains("筛选外"), "filter warns about hidden selections");
            Click("Select");
            CoreTests.Check(view.Plan.Rows.Count(r => r.Selected) == 1, "only select filter results");
            await view.ExecuteSelection();
            CoreTests.Check(File.Exists(Path.Combine(dir, @"文档\04 合作协议 (2).pdf")) && !run.IsEnabled, "selected item moved without overwriting");
            await view.ChangePage(Mode.History);
            CoreTests.Check(grid.Items.Count == 1 && run.IsEnabled, "load persisted undo preview");
            await view.ExecuteSelection();
            CoreTests.Check(File.Exists(Path.Combine(dir, "04 合作协议.pdf")), "undo from history");
            await view.ChangePage(Mode.Rename);
            Get<TextBox>("Prefix").Text = "项目_";
            CoreTests.Check(!run.IsEnabled && grid.Items.Count == 0, "edits invalidate stale preview");
            await view.Refresh();
            CoreTests.Check(view.Plan.Rows.First().Target.StartsWith("项目_001_"), "edited prefix in preview");
            Get<TextBox>("PathBox").Text = @"D:\工作资料\待整理";
            await Render("rename");
            Click("Clear");
            CoreTests.Check(!run.IsEnabled, "cannot apply empty selection");
            await view.ChangePage(Mode.Duplicates);
            await view.Refresh();
            CoreTests.Check(run.Visibility == Visibility.Collapsed && view.Plan.IsReport, "duplicates are read-only");
            await view.ChangePage(Mode.Large);
            Get<TextBox>("Threshold").Text = "1";
            await view.Refresh();
            CoreTests.Check(grid.Items.Count > 0 && view.Plan.IsReport && run.Visibility == Visibility.Collapsed, "size filter is read-only");
            window.Width = window.MinWidth; window.Height = window.MinHeight;
            await view.ChangePage(Mode.Rename);
            Get<TextBox>("PathBox").Text = @"D:\工作资料\待整理";
            await Render("compact");
            var point = run.TranslatePoint(new Point(run.ActualWidth, run.ActualHeight), window);
            CoreTests.Check(point.Y <= window.ActualHeight && point.X <= window.ActualWidth, "confirmation visible at compact window size");
            await view.OpenFolder(Path.Combine(dir, "does-not-exist"));
            CoreTests.Check(!run.IsEnabled && view.Plan == null, "invalid folder clears previous actionable plan");
            window.Close();
            Console.WriteLine("UI checks passed");
        }

        [STAThread]
        internal static int Main()
        {
            try
            {
                CoreTests.Run();
                var app = new Application { ShutdownMode = ShutdownMode.OnExplicitShutdown };
                app.Startup += async delegate
                {
                    try { await new UiTests().Exercise(); app.Shutdown(0); }
                    catch (Exception e) { Console.Error.WriteLine(e); app.Shutdown(1); }
                };
                return app.Run();
            }
            catch (Exception e) { Console.Error.WriteLine(e); return 1; }
        }
    }
}
