using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using Forms = System.Windows.Forms;

[assembly: AssemblyTitle("FilePilot")]
[assembly: AssemblyDescription("智能文件整理助手")]
[assembly: AssemblyProduct("FilePilot")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

namespace FilePilot
{
    public static class Program
    {
        [STAThread]
        public static void Main()
        {
            try
            {
                var app = new Application();
                var view = new MainView(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "FilePilot"));
                app.Run(view.Window);
            }
            catch (Exception e) { MessageBox.Show("无法启动 FilePilot。\n" + e.Message, "FilePilot", MessageBoxButton.OK, MessageBoxImage.Error); }
        }
    }

    internal static class Desktop
    {
        // IFileDialog supports paths, Favorites and keyboard navigation on Windows.
        [ComImport, Guid("DC1C5A9C-E88A-4DDE-A5A1-60F82A20AEF7")]
        private class FileOpenDialog { }
        [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("42F85136-DB7E-439C-85F1-E4075D135FC8")]
        private interface IFileDialog
        {
            [PreserveSig] int Show(IntPtr owner);
            void SetFileTypes(uint count, IntPtr types);
            void SetFileTypeIndex(uint index);
            void GetFileTypeIndex(out uint index);
            void Advise(IntPtr events, out uint cookie);
            void Unadvise(uint cookie);
            void SetOptions(uint flags);
            void GetOptions(out uint flags);
            void SetDefaultFolder(IShellItem folder);
            void SetFolder(IShellItem folder);
            void GetFolder(out IShellItem folder);
            void GetCurrentSelection(out IShellItem selection);
            void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string name);
            void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string name);
            void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string title);
            void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string text);
            void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string label);
            void GetResult(out IShellItem result);
        }
        [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE")]
        private interface IShellItem
        {
            void BindToHandler(IntPtr context, ref Guid handler, ref Guid iid, out IntPtr result);
            void GetParent(out IShellItem parent);
            void GetDisplayName(uint type, [MarshalAs(UnmanagedType.LPWStr)] out string name);
        }

        public static string Choose(Window owner)
        {
            IFileDialog dialog = null;
            IShellItem item = null;
            try
            {
                dialog = (IFileDialog)new FileOpenDialog();
                uint flags;
                dialog.GetOptions(out flags);
                dialog.SetOptions(flags | 0x20u | 0x40u | 0x800u | 0x2000000u);
                dialog.SetTitle("选择要预览的本机文件夹");
                dialog.SetOkButtonLabel("选择文件夹");
                int code = dialog.Show(new WindowInteropHelper(owner).Handle);
                if (code == unchecked((int)0x800704C7)) return null;
                Marshal.ThrowExceptionForHR(code);
                dialog.GetResult(out item);
                string path;
                item.GetDisplayName(0x80058000, out path);
                return path;
            }
            catch (COMException)
            {
                using (var picker = new Forms.FolderBrowserDialog { Description = "选择本机文件夹", ShowNewFolderButton = false })
                    return picker.ShowDialog() == Forms.DialogResult.OK ? picker.SelectedPath : null;
            }
            finally
            {
                if (item != null) Marshal.FinalReleaseComObject(item);
                if (dialog != null) Marshal.FinalReleaseComObject(dialog);
            }
        }

        public static void Reveal(string root, string relative)
        {
            root = Safety.Root(root);
            string path = Safety.Resolve(root, relative, 64);
            Safety.Parents(root, relative, false);
            Safety.CheckFile(path);
            Process.Start(new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe"),
                "/select,\"" + path + "\"") { UseShellExecute = false });
        }

        public static string EditRules(Window owner, string current, string savePath)
        {
            var dialog = new Window { Title = "FilePilot  ·  编辑分类规则", Owner = owner, FontFamily = owner.FontFamily,
                Width = 685, Height = Math.Min(570, SystemParameters.WorkArea.Height), MinHeight = 430, MinWidth = 500,
                WindowStartupLocation = WindowStartupLocation.CenterOwner, Background = Brushes.White,
                Foreground = owner.Foreground, ShowInTaskbar = false };
            dialog.Resources.MergedDictionaries.Add(owner.Resources);
            var body = new DockPanel { Margin = new Thickness(22) };
            dialog.Content = body;
            var title = new TextBlock { Text = "分类规则", FontWeight = FontWeights.Bold, FontSize = 20 };
            DockPanel.SetDock(title, Dock.Top);
            body.Children.Add(title);
            var note = new TextBlock { Text = "每行一个分类，多个扩展名用逗号分隔。文件名关键词以 @ 开头，按规则出现的顺序优先匹配。# 开头的行不生效。",
                TextWrapping = TextWrapping.Wrap, FontSize = 13, Foreground = (Brush)owner.FindResource("Muted"),
                Margin = new Thickness(0, 9, 0, 14) };
            DockPanel.SetDock(note, Dock.Top);
            body.Children.Add(note);
            var actions = new DockPanel { Margin = new Thickness(0, 15, 0, 0) };
            DockPanel.SetDock(actions, Dock.Bottom);
            body.Children.Add(actions);
            var save = new Button { Content = "保存规则", Style = (Style)owner.FindResource("Primary") };
            var cancel = new Button { Content = "取消", IsCancel = true, Margin = new Thickness(0, 0, 9, 0) };
            var reset = new Button { Content = "恢复内置规则", HorizontalAlignment = HorizontalAlignment.Left };
            DockPanel.SetDock(save, Dock.Right);
            DockPanel.SetDock(cancel, Dock.Right);
            actions.Children.Add(save);
            actions.Children.Add(cancel);
            actions.Children.Add(reset);
            var input = new TextBox { Text = current, AcceptsReturn = true, TextWrapping = TextWrapping.Wrap, MaxLength = 32768,
                FontFamily = new FontFamily("Consolas, Microsoft YaHei UI"), FontSize = 15,
                VerticalAlignment = VerticalAlignment.Stretch, VerticalContentAlignment = VerticalAlignment.Top,
                VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Padding = new Thickness(10) };
            body.Children.Add(input);
            reset.Click += delegate { input.Text = Categories.Default; };
            save.Click += delegate
            {
                try
                {
                    SaveRules(savePath, input.Text);
                    dialog.DialogResult = true;
                }
                catch (Exception e) { MessageBox.Show(dialog, e.Message, "无法保存规则", MessageBoxButton.OK, MessageBoxImage.Warning); }
            };
            return dialog.ShowDialog() == true ? input.Text : null;
        }

        public static void SaveRules(string path, string text)
        {
            new Categories(text);
            string directory = Path.GetDirectoryName(path);
            Directory.CreateDirectory(directory);
            Safety.CheckAncestors(directory);
            string temp = Path.Combine(directory, Guid.NewGuid().ToString("N") + ".new");
            File.WriteAllText(temp, text, new UTF8Encoding(true));
            if (Safety.Present(path))
            {
                Safety.CheckFile(path);
                File.Replace(temp, path, null);
            }
            else File.Move(temp, path);
        }

        public static void Help(Window owner)
        {
            MessageBox.Show(owner,
                "1. 选择或拖入本机文件夹。整理与更名只处理当前层，先核对每行的目标位置。\n\n" +
                "2. 通过「编辑规则」调整分类。重命名按原文件名排序并编号，取消勾选会保留编号空位。修改设置后请刷新预览。\n\n" +
                "3. 可以筛选清单、只选筛选结果，再确认操作。碰到同名文件会在预览时加编号。预览后出现新冲突会跳过。\n\n" +
                "4. 选中同一文件夹，打开「操作记录」选择批次即可撤销。文件丢失、已修改或原位置被占用时不会覆盖，空文件夹会保留。\n\n" +
                "5. 重复文件与大文件页面只读。双击一行可在资源管理器中定位。隐藏、系统、临时文件、链接及离线占位文件会跳过。\n\n" +
                "所有操作在本机完成。历史记录与规则保存在 %LOCALAPPDATA%\\FilePilot，记录含明文路径。请先备份重要文件。按 F5 可刷新预览。",
                "FilePilot  ·  使用指南", MessageBoxButton.OK, MessageBoxImage.Information);
        }
    }
}
