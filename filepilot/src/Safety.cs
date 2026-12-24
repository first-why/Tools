using System;
using System.ComponentModel;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;

namespace FilePilot
{
    // Keep a Windows file identity as well as metadata. A new file occupying
    // the old path must not silently become the subject of a move or undo.
    public sealed class Stamp
    {
        [StructLayout(LayoutKind.Sequential)]
        private struct NativeInfo
        {
            public uint Flags;
            public System.Runtime.InteropServices.ComTypes.FILETIME Created, Accessed, Written;
            public uint Volume, High, Low, Links, IdHigh, IdLow;
        }

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool GetFileInformationByHandle(SafeFileHandle file, out NativeInfo info);

        public long Created { get; set; }
        public long Written { get; set; }
        public long Length { get; set; }
        public string Identity { get; set; }

        private static long Ticks(System.Runtime.InteropServices.ComTypes.FILETIME v)
        {
            return ((long)v.dwHighDateTime << 32) | (uint)v.dwLowDateTime;
        }

        public static Stamp Inspect(FileStream stream)
        {
            NativeInfo info;
            if (!GetFileInformationByHandle(stream.SafeFileHandle, out info))
                throw new IOException("无法确认文件身份", new Win32Exception(Marshal.GetLastWin32Error()));
            if (Safety.Skip((FileAttributes)info.Flags) || ((FileAttributes)info.Flags & FileAttributes.Directory) != 0)
                throw new IOException("文件状态已改变");
            return new Stamp {
                Created = Ticks(info.Created), Written = Ticks(info.Written),
                Length = ((long)info.High << 32) | info.Low,
                Identity = info.Volume.ToString("X8") + info.IdHigh.ToString("X8") + info.IdLow.ToString("X8")
            };
        }

        public bool Same(Stamp other)
        {
            return other != null && Identity != null && other.Identity == Identity &&
                Written == other.Written && Length == other.Length && Created == other.Created;
        }

        public static Stamp Read(string path)
        {
            using (var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                return Inspect(stream);
        }
    }

    public static class Safety
    {
        public static readonly StringComparer Paths = StringComparer.OrdinalIgnoreCase;
        private const FileAttributes Unsupported = FileAttributes.ReparsePoint | FileAttributes.Offline |
            FileAttributes.Hidden | FileAttributes.System | FileAttributes.Temporary;
        private const int MaxPath = 259;

        public static bool Skip(FileAttributes flags) { return (flags & Unsupported) != 0; }

        public static bool SkipFile(string name)
        {
            return name.StartsWith(".") || name.StartsWith("~") ||
                new[] { ".tmp", ".part", ".partial", ".crdownload", ".download", ".filepart", ".aria2" }
                .Contains(Path.GetExtension(name), Paths);
        }

        public static bool Within(string folder, string path)
        {
            return Paths.Equals(folder, path) || path.StartsWith(folder + "\\", StringComparison.OrdinalIgnoreCase);
        }

        public static string Root(string path)
        {
            if (String.IsNullOrWhiteSpace(path) || !Path.IsPathRooted(path) || path.StartsWith(@"\\"))
                throw new ArgumentException("请选择本机磁盘上的普通文件夹。");
            string full = Path.GetFullPath(path);
            string drive = Path.GetPathRoot(full);
            if (String.IsNullOrEmpty(drive) || drive.Length != 3 || new DriveInfo(drive).DriveType == DriveType.Network)
                throw new ArgumentException("请选择本机磁盘上的文件夹。");
            full = full.TrimEnd('\\');
            if (full.Length < 4) throw new ArgumentException("请选择具体文件夹，不能整理整个盘符。");
            string[] blocked = {
                Environment.GetFolderPath(Environment.SpecialFolder.Windows),
                Environment.GetEnvironmentVariable("ProgramW6432"),
                Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
                Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "FilePilot")
            };
            if (blocked.Any(p => !String.IsNullOrEmpty(p) && Within(p.TrimEnd('\\'), full)))
                throw new ArgumentException("请选择个人文件夹，不支持系统、安装或本程序的数据目录。");
            if (!Directory.Exists(full)) throw new DirectoryNotFoundException("找不到该文件夹或没有访问权限。");
            CheckAncestors(full);
            return full;
        }

        public static void CheckAncestors(string path)
        {
            for (var d = new DirectoryInfo(path); d != null; d = d.Parent)
                if ((File.GetAttributes(d.FullName) & FileAttributes.ReparsePoint) != 0)
                    throw new IOException("不支持符号链接、联接点或云端占位目录。");
        }

        public static bool Present(string path)
        {
            try { File.GetAttributes(path); return true; }
            catch (FileNotFoundException) { return false; }
            catch (DirectoryNotFoundException) { return false; }
        }

        // Validate each segment before combining it. Never treat entries from
        // saved journals or custom rules as absolute paths.
        public static string Resolve(string root, string relative, int maxDepth)
        {
            if (String.IsNullOrWhiteSpace(relative)) throw new ArgumentException("路径为空");
            var parts = relative.Split('\\');
            if (parts.Length > maxDepth) throw new ArgumentException("路径层级过深");
            string path = root;
            foreach (string part in parts) path = Path.Combine(path, Names.Component(part));
            if (path.Length > MaxPath) throw new PathTooLongException("路径过长");
            string full = Path.GetFullPath(path);
            if (!Within(root, full) || !Paths.Equals(path, full) || Paths.Equals(root, full))
                throw new ArgumentException("相对路径不安全");
            return full;
        }

        public static void Parents(string root, string relative, bool create)
        {
            string path = root;
            var parts = relative.Split('\\');
            for (int i = 0; i + 1 < parts.Length; ++i)
            {
                path = Path.Combine(path, Names.Component(parts[i]));
                if (!Present(path))
                {
                    if (create) Directory.CreateDirectory(path);
                    else continue;
                }
                var flags = File.GetAttributes(path);
                if (Skip(flags) || (flags & FileAttributes.Directory) == 0)
                    throw new IOException("目标目录不可用或被其他文件占用");
            }
        }

        public static void CheckFile(string path)
        {
            var attributes = File.GetAttributes(path);
            if (Skip(attributes) || (attributes & FileAttributes.Directory) != 0 ||
                SkipFile(Path.GetFileName(path)) ||
                Paths.Equals(path, System.Reflection.Assembly.GetExecutingAssembly().Location))
                throw new IOException("已跳过系统、临时或特殊文件");
        }

        public static string Reason(Exception error)
        {
            if (error is UnauthorizedAccessException) return "没有访问权限";
            if (error is FileNotFoundException || error is DirectoryNotFoundException) return "找不到文件或目录";
            if (error is PathTooLongException) return "路径过长";
            if (error is IOException && (error.HResult & 65535) == 32) return "文件正在使用";
            return error.Message;
        }
    }
}
