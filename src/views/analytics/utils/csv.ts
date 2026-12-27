import { saveBlob } from "@/utils/download";

/** 双引号只解决字段边界，表格软件还可能将以公式字符开头的文本当成指令。 */
export function csvText(rows: unknown[][]) {
  const cell = (value: unknown) => {
    const raw = String(value ?? "");
    const text =
      typeof value === "string" && /^\s*[=+@-]/u.test(raw) ? "'" + raw : raw;
    return '"' + text.replace(/"/g, '""') + '"';
  };
  return "\uFEFF" + rows.map(row => row.map(cell).join(",")).join("\r\n");
}

export function downloadCsv(name: string, rows: unknown[][]) {
  const blob = new Blob([csvText(rows)], { type: "text/csv;charset=utf-8" });
  saveBlob(blob, name);
}
