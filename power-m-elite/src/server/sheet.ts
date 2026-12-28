export type Column<T> = { header: string; value: (r: T) => string | number | null | undefined; money?: boolean; width?: number };

/** Neutralise les cellules qu'un tableur interpréterait comme une formule. */
const safe = (s: string) => (/^[=+\-@\t\r]/.test(s) && !/^[+-]?\d[\d\s.,]*$/.test(s) ? "'" + s : s);

export function toCsv<T>(cols: Column<T>[], rows: T[]) {
  const cell = (v: unknown) => {
    const s = typeof v === "number" ? String(v).replace(".", ",") : safe(String(v ?? ""));
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "\ufeff" + [cols.map((c) => cell(c.header)).join(";"), ...rows.map((r) => cols.map((c) => cell(c.value(r))).join(";"))].join("\r\n");
}

export async function toXlsx<T>(name: string, cols: Column<T>[], rows: T[]) {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(name.slice(0, 31), { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = cols.map((c) => ({ header: c.header, width: c.width ?? Math.max(12, c.header.length + 3), style: c.money ? { numFmt: "#,##0.000" } : {} }));
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE3C81A" } };
  for (const r of rows) ws.addRow(cols.map((c) => c.value(r) ?? ""));
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
