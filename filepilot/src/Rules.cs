using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;

namespace FilePilot
{
    public enum Mode { Sort, Rename, Duplicates, Large, History }
    public enum Layout { Kind, KindMonth, Month, MonthKind }

    public sealed class Options
    {
        public Mode Mode;
        public Layout Layout;
        public string Rules = Categories.Default;
        public bool KeepUnknown = true;
        public string Prefix = "", Suffix = "", Find = "", Replace = "";
        public bool Sequence = true, RetainName = true, Recursive = false;
        public int Start = 1, Digits = 3;
        public long Threshold = 100L * 1024 * 1024;

        public void Validate()
        {
            if (Mode == Mode.Rename)
            {
                if (Start < 0 || Start > 99999999 || Digits < 1 || Digits > 8)
                    throw new ArgumentException("起始编号请填 0 至 99999999，位数请填 1 至 8。");
                if (!RetainName && !Sequence)
                    throw new ArgumentException("去掉原文件名时请开启编号，以区分不同文件。");
                if (new[] { Prefix, Suffix, Find, Replace }.Any(Names.UnsafeCharacters))
                    throw new ArgumentException("重命名内容不能包含路径分隔符或 Windows 文件名禁用字符。");
                if (RetainName && Find.Length == 0 && Replace.Length > 0)
                    throw new ArgumentException("请先输入要查找的文字。");
            }
            if (Mode == Mode.Large && Threshold < 0)
                throw new ArgumentException("大小不能为负数。");
        }

        public string NewName(string name, int offset)
        {
            string ext = Path.GetExtension(name);
            string stem = RetainName ? Path.GetFileNameWithoutExtension(name) : "";
            if (Find.Length > 0) stem = stem.Replace(Find, Replace);
            string serial = Sequence ? (Start + offset).ToString("D" + Digits, CultureInfo.InvariantCulture) : "";
            string body = Prefix + serial + (serial != "" && stem != "" ? "_" : "") + stem + Suffix;
            if (String.IsNullOrWhiteSpace(body)) throw new ArgumentException("新文件名为空");
            return Names.Component(body + ext);
        }
    }

    public static class Names
    {
        private static readonly Regex Devices = new Regex(
            @"^(CON|AUX|PRN|NUL|CONIN\$|CONOUT\$|COM[0-9¹²³]|LPT[0-9¹²³])$",
            RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);

        public static bool UnsafeCharacters(string name)
        {
            return name == null || name.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0
                || name.Any(c => (c >= '\u202a' && c <= '\u202e') || (c >= '\u2066' && c <= '\u2069'));
        }

        public static string Component(string name)
        {
            if (String.IsNullOrWhiteSpace(name) || UnsafeCharacters(name) ||
                name.Length > 255 || name.EndsWith(".") || name.EndsWith(" ") ||
                name.StartsWith(" ") || Devices.IsMatch(name.Split('.')[0].Trim()))
                throw new ArgumentException("名称无效或为 Windows 保留名");
            return name;
        }

        public static string Bytes(long n)
        {
            double value = n;
            string[] units = { "B", "KB", "MB", "GB", "TB", "PB" };
            int i = 0;
            while (value >= 1024 && i < units.Length - 1) { value /= 1024; ++i; }
            return value.ToString(i == 0 ? "0" : "0.#", CultureInfo.InvariantCulture) + " " + units[i];
        }
    }

    public sealed class Categories
    {
        public const string Default =
            "# 每行一个分类，扩展名用逗号分隔。以 @ 开头的关键词优先匹配文件名。\r\n" +
            "# 示例（删除行首的 # 即可启用）\r\n" +
            "# 财务 = @发票, @报销, @收据\r\n" +
            "图片 = jpg, jpeg, png, bmp, gif, tif, tiff, webp, svg, heic, heif, avif, ico, raw, dng\r\n" +
            "文档 = pdf, doc, docx, ppt, pptx, xls, xlsx, csv, txt, md, rtf, epub, odt, ods, pages, numbers, key, wps, et\r\n" +
            "视频 = mp4, mov, avi, mkv, m4v, flv, webm, mpeg, mpg, wmv, 3gp, m2ts\r\n" +
            "音频 = mp3, flac, wav, m4a, aac, wma, ogg, opus, aiff\r\n" +
            "压缩包 = zip, 7z, rar, tar, gz, bz2, xz, tgz, zst, cab\r\n" +
            "安装包 = exe, msi, msix, dmg, pkg, apk, deb, rpm, iso\r\n" +
            "设计 = psd, ai, fig, xd, sketch, blend, eps, cdr, dwg, afdesign\r\n" +
            "代码 = js, jsx, ts, tsx, html, css, py, java, c, cpp, h, cs, go, rs, php, sql, vue, json, xml, yaml, yml";

        private readonly Dictionary<string, string> extensions =
            new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        private readonly List<KeyValuePair<string, string>> keywords = new List<KeyValuePair<string, string>>();

        public Categories(string text)
        {
            if (String.IsNullOrWhiteSpace(text) || text.Length > 32768)
                throw new ArgumentException("请填写分类规则，最多 32768 字符。");
            int line = 0;
            foreach (string part in text.Split('\n'))
            {
                ++line;
                string row = part.Trim();
                if (row.Length == 0 || row.StartsWith("#")) continue;
                string message = "规则第 " + line + " 行";
                var pair = row.Split('=');
                if (pair.Length != 2) throw new ArgumentException(message + " 请使用 分类 = png, jpg 这样的格式。");
                string folder;
                try { folder = Names.Component(pair[0].Trim()); }
                catch (ArgumentException) { throw new ArgumentException(message + " 的文件夹名无效。"); }
                if (folder.StartsWith(".") || folder.Length > 64)
                    throw new ArgumentException(message + " 的文件夹名过长或以点开头。");
                foreach (string piece in pair[1].Split(',', '，', '、'))
                {
                    string item = piece.Trim();
                    bool keyword = item.StartsWith("@");
                    string token = keyword ? item.Substring(1).Trim() : item.TrimStart('.');
                    if (token == "" || token.Length > 100 || Names.UnsafeCharacters(token) ||
                        (!keyword && (token.Contains(".") || token.Any(Char.IsWhiteSpace))))
                        throw new ArgumentException(message + " 含无效的扩展名或关键词。");
                    if (keyword)
                    {
                        if (keywords.Any(k => String.Equals(k.Key, token, StringComparison.OrdinalIgnoreCase)))
                            throw new ArgumentException(message + " 重复指定了关键词 " + token + "。");
                        keywords.Add(new KeyValuePair<string, string>(token, folder));
                    }
                    else
                    {
                        if (extensions.ContainsKey(token))
                            throw new ArgumentException(message + " 重复指定了扩展名 " + token + "。");
                        extensions[token] = folder;
                    }
                }
            }
            if (extensions.Count + keywords.Count == 0) throw new ArgumentException("请至少启用一条分类规则。");
        }

        public string Match(string file)
        {
            string stem = Path.GetFileNameWithoutExtension(file);
            foreach (var keyword in keywords)
                if (stem.IndexOf(keyword.Key, StringComparison.OrdinalIgnoreCase) >= 0) return keyword.Value;
            string result;
            return extensions.TryGetValue(Path.GetExtension(file).TrimStart('.'), out result) ? result : null;
        }

        public string Folder(string file, DateTime modified, Layout layout, bool keepUnknown)
        {
            string month = modified.ToString("yyyy-MM", CultureInfo.InvariantCulture);
            if (layout == Layout.Month) return month;
            string kind = Match(file);
            if (kind == null && keepUnknown) return null;
            kind = kind ?? "其他";
            if (layout == Layout.KindMonth) return Path.Combine(kind, month);
            if (layout == Layout.MonthKind) return Path.Combine(month, kind);
            return kind;
        }
    }
}
