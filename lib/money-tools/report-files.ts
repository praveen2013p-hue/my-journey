/** Writes a ReportModel as an .xlsx or a PDF. */
import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { ColFormat, ReportModel } from "./report";

const NUM_FMT: Partial<Record<ColFormat, string>> = { inr: '#,##0;[Red]-#,##0', usd: '#,##0.00;[Red]-#,##0.00', pct: '0.0"%"', int: "#,##0" };

export async function reportToXlsx(model: ReportModel): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  for (const s of model.sections) {
    const ws = wb.addWorksheet(s.title.replace(/[\\/?*[\]:]/g, "").slice(0, 31));
    ws.columns = s.columns.map((c) => ({ header: c.header, width: Math.max(14, c.header.length + 3), style: NUM_FMT[c.format] ? { numFmt: NUM_FMT[c.format] } : {} }));
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: "frozen", ySplit: 1 }];
    for (const row of s.rows) ws.addRow(row);
    if (s.note) {
      ws.addRow([]);
      ws.addRow([s.note]);
    }
  }
  if (wb.worksheets.length === 0) wb.addWorksheet("Report").addRow(["Nothing to report yet."]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Standard PDF fonts only know Latin-1: swap the rupee sign and anything else unsupported. */
function clean(s: string): string {
  return s.replace(/₹/g, "Rs ").replace(/[−–—]/g, "-").replace(/[^\x20-\x7e\xa0-\xff]/g, "?");
}

function fmt(v: string | number | null, f: ColFormat): string {
  if (v === null || v === undefined || v === "") return "-";
  if (typeof v === "string") return clean(v);
  switch (f) {
    case "inr": return (v < 0 ? "-" : "") + "Rs " + Math.round(Math.abs(v)).toLocaleString("en-IN");
    case "usd": return (v < 0 ? "-" : "") + "$" + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    case "pct": return `${v.toFixed(1)}%`;
    default: return Math.round(v).toLocaleString("en-IN");
  }
}

const GOLD = rgb(0.72, 0.55, 0.2);
const INK = rgb(0.12, 0.12, 0.14);
const MUTED = rgb(0.42, 0.42, 0.46);

export async function reportToPdf(model: ReportModel): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 842; // A4 landscape
  const H = 595;
  const M = 36;
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;

  const newPage = () => {
    page = doc.addPage([W, H]);
    y = H - M;
  };
  const text = (t: string, x: number, size: number, f: PDFFont, color = INK, maxW?: number) => {
    let s = clean(t);
    if (maxW) while (s.length > 1 && f.widthOfTextAtSize(s, size) > maxW) s = s.slice(0, -2) + (s.endsWith("…") ? "" : "");
    page.drawText(s, { x, y, size, font: f, color });
  };

  text(clean(model.title), M, 20, bold, INK);
  y -= 16;
  text(`My Journey  |  made on ${model.generated}`, M, 9, font, MUTED);
  y -= 8;
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1.5, color: GOLD });
  y -= 22;

  if (model.sections.length === 0) text("Nothing to report yet.", M, 11, font, MUTED);

  for (const s of model.sections) {
    if (y < 120) newPage();
    text(s.title, M, 13, bold, INK);
    y -= 14;
    const colW = (W - 2 * M) / s.columns.length;
    const header = () => {
      page.drawRectangle({ x: M, y: y - 4, width: W - 2 * M, height: 15, color: rgb(0.95, 0.92, 0.85) });
      s.columns.forEach((c, i) => {
        const right = c.format === "inr" || c.format === "usd" || c.format === "pct" || c.format === "int";
        const t = clean(c.header);
        const x = right ? M + (i + 1) * colW - 4 - bold.widthOfTextAtSize(t, 8) : M + i * colW + 4;
        text(t, x, 8, bold, INK, colW - 8);
        if (!right) return;
      });
      y -= 16;
    };
    header();
    s.rows.forEach((row, ri) => {
      if (y < M + 20) {
        newPage();
        header();
      }
      if (ri % 2 === 1) page.drawRectangle({ x: M, y: y - 4, width: W - 2 * M, height: 14, color: rgb(0.975, 0.975, 0.98) });
      row.forEach((v, i) => {
        const c = s.columns[i];
        const t = fmt(v, c.format);
        const right = c.format === "inr" || c.format === "usd" || c.format === "pct" || c.format === "int";
        const neg = typeof v === "number" && v < 0 && (c.format === "inr" || c.format === "usd");
        const x = right ? M + (i + 1) * colW - 4 - font.widthOfTextAtSize(t, 8) : M + i * colW + 4;
        text(t, Math.max(M + i * colW + 2, x), 8, font, neg ? rgb(0.7, 0.15, 0.15) : INK, colW - 6);
      });
      y -= 14;
    });
    if (s.note) {
      y -= 4;
      text(s.note, M, 7.5, font, MUTED, W - 2 * M);
      y -= 10;
    }
    y -= 14;
  }
  return doc.save();
}
