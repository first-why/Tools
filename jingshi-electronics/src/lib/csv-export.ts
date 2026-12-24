export function toCsv(rows: string[][]) {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const value = String(cell ?? "");
          const s =
            /^[\s\u0000-\u001f]*[=+@-]/.test(value) &&
            !/^-?\d+(\.\d+)?$/.test(value)
              ? "'" + value
              : value;
          if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
          return s;
        })
        .join(","),
    )
    .join("\r\n");
}

export function csvResponse(filename: string, content: string) {
  const bom = "\uFEFF";
  return new Response(bom + content, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
    },
  });
}
