import { eq } from "drizzle-orm";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { BODY_PATH, ELITE_PATH, M_PATH, POWER_PATH } from "@/components/logo-paths";
import type { Tx } from "@/db";
import { categories, files } from "@/db/schema";
import { fmtDate } from "@/lib/dates";
import { ACTIVITY_LABEL, type Activity } from "@/lib/domain";
import { formatMoney } from "@/lib/money";
import { fileBytes } from "./blob";
import type { FinanceSummary, InvoiceRow } from "./finance";
import type { Settings } from "./settings";

const INK = rgb(0.07, 0.09, 0.11), MUTE = rgb(0.42, 0.41, 0.4), LINE = rgb(0.86, 0.84, 0.82), YELLOW = rgb(0.89, 0.78, 0.1), STONE = rgb(0.72, 0.69, 0.67);

/** Les polices PDF standard ne couvrent que le latin occidental. */
function clean(font: PDFFont, s: string) {
  const set = new Set(font.getCharacterSet());
  return [...s.replace(/[\u202f\u00a0\t\r]/g, " ").replace(/\n/g, " ")].map((c) => (set.has(c.codePointAt(0)!) ? c : "?")).join("");
}

async function start(tx: Tx, cfg: Settings) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([595, 842]);
  const text = (p: PDFPage, s: string, x: number, y: number, o: { size?: number; b?: boolean; color?: ReturnType<typeof rgb>; right?: boolean; max?: number } = {}) => {
    const f = o.b ? bold : font, size = o.size ?? 10;
    let t = clean(f, s);
    if (o.max) while (t.length > 1 && f.widthOfTextAtSize(t, size) > o.max) t = t.slice(0, -2) + ".";
    p.drawText(t, { x: o.right ? x - f.widthOfTextAtSize(t, size) : x, y, size, font: f, color: o.color ?? INK });
  };
  const [logo] = cfg.logoFileId ? await tx.select().from(files).where(eq(files.id, cfg.logoFileId)) : [];
  if (logo) {
    const data = await fileBytes(logo.data);
    const img = logo.mime === "image/png" ? await doc.embedPng(data) : await doc.embedJpg(data);
    const k = Math.min(150 / img.width, 80 / img.height);
    page.drawImage(img, { x: 48, y: 794 - img.height * k, width: img.width * k, height: img.height * k });
  } else for (const [d, color] of [[BODY_PATH, STONE], [POWER_PATH, STONE], [M_PATH, INK], [ELITE_PATH, YELLOW]] as const) page.drawSvgPath(d, { x: 46, y: 800, scale: 0.07, color });
  let y = 786;
  text(page, cfg.gymName, 547, y, { b: true, size: 12, right: true });
  for (const l of [cfg.address, cfg.phone, cfg.email, cfg.taxId && `Matricule fiscal : ${cfg.taxId}`]) if (l) text(page, l, 547, (y -= 14), { size: 9, color: MUTE, right: true, max: 300 });
  return { doc, page, text };
}
const rule = (p: PDFPage, y: number, x1 = 48, x2 = 547) => p.drawLine({ start: { x: x1, y }, end: { x: x2, y }, thickness: 0.7, color: LINE });

/** Facture avec ses versements. `paymentId` produit le reçu d'un versement précis. */
export async function invoicePdf(tx: Tx, cfg: Settings, inv: InvoiceRow, paymentId?: number) {
  const { doc, page, text } = await start(tx, cfg);
  const pay = inv.payments.find((p) => p.id === paymentId);
  const m = (v: number) => formatMoney(v, cfg);
  text(page, pay ? `Reçu ${pay.number}` : `Facture ${inv.number}`, 48, 668, { b: true, size: 20 });
  text(page, pay ? `Versement du ${fmtDate(pay.date)} sur la facture ${inv.number}` : `Émise le ${fmtDate(inv.date)}`, 48, 650, { color: MUTE });
  doc.setTitle(pay ? `Reçu ${pay.number}` : `Facture ${inv.number}`);
  text(page, "Client", 48, 616, { size: 9, color: MUTE });
  text(page, inv.clientName || "Client comptoir", 48, 602, { b: true, size: 12 });
  if (inv.phone) text(page, inv.phone, 48, 588, { size: 9, color: MUTE });
  if (inv.cancelled) text(page, "ANNULÉE", 547, 668, { b: true, size: 20, right: true, color: rgb(0.75, 0.15, 0.15) });

  let y = 548;
  text(page, "Désignation", 48, y, { size: 9, color: MUTE });
  text(page, "Montant", 547, y, { size: 9, color: MUTE, right: true });
  rule(page, y - 8);
  text(page, inv.label, 48, (y -= 26), { size: 11, max: 360 });
  text(page, m(inv.amount), 547, y, { size: 11, right: true });
  text(page, ACTIVITY_LABEL[inv.activity] ?? "", 48, (y -= 14), { size: 9, color: MUTE });
  rule(page, (y -= 14));
  text(page, "Total", 380, (y -= 22), { b: true, size: 12 });
  text(page, m(inv.amount), 547, y, { b: true, size: 12, right: true });

  y -= 44;
  const list = pay ? inv.payments.filter((p) => p.id <= pay.id) : inv.payments;
  if (list.length) {
    text(page, pay ? "Versements à ce jour" : "Versements reçus", 48, y, { b: true, size: 11 });
    rule(page, y - 8);
    y -= 24;
    for (const p of list.slice(-14)) {
      const cur = p.id === pay?.id;
      if (cur) page.drawRectangle({ x: 44, y: y - 5, width: 507, height: 17, color: YELLOW, opacity: 0.25 });
      text(page, `${fmtDate(p.date)}   ${p.number}   ${p.method}${p.reference ? `, réf. ${p.reference}` : ""}`, 48, y, { size: 9.5, b: cur, max: 400 });
      text(page, m(p.amount), 547, y, { size: 9.5, b: cur, right: true });
      y -= 18;
    }
  }
  const rest = inv.amount - list.reduce((s, p) => s + p.amount, 0);
  rule(page, (y -= 2));
  text(page, "Reste à payer", 380, (y -= 20), { b: true });
  text(page, m(inv.cancelled ? 0 : rest), 547, y, { b: true, right: true });
  if (rest > 0 && !inv.cancelled) text(page, `Échéance : ${fmtDate(inv.dueDate)}`, 547, y - 15, { size: 9, color: MUTE, right: true });
  if (cfg.invoiceFooter) text(page, cfg.invoiceFooter, 48, 60, { size: 8.5, color: MUTE, max: 499 });
  return doc.save();
}

export async function reportPdf(tx: Tx, cfg: Settings, s: FinanceSummary, from: string, to: string) {
  const { doc, page: first, text } = await start(tx, cfg);
  const cats = new Map((await tx.select().from(categories)).map((c) => [String(c.id), c.name]));
  const m = (v: number) => formatMoney(v, cfg);
  doc.setTitle(`Rapport financier ${from} au ${to}`);
  let page = first, y = 668;
  text(page, "Rapport financier", 48, y, { b: true, size: 20 });
  text(page, `Du ${fmtDate(from)} au ${fmtDate(to)}`, 48, (y -= 18), { color: MUTE });
  const section = (title: string, rows: [string, number][], bars = false) => {
    if (!rows.length) return;
    if (y < 110) { page = doc.addPage([595, 842]); y = 810; }
    text(page, title, 48, (y -= 32), { b: true, size: 12 });
    rule(page, y - 7);
    y -= 6;
    const max = Math.max(...rows.map((r) => Math.abs(r[1])), 1);
    for (const [l, v] of rows) {
      if (y < 70) { page = doc.addPage([595, 842]); y = 810; }
      y -= 18;
      text(page, l, 48, y, { max: 200 });
      if (bars) page.drawRectangle({ x: 260, y: y - 1, width: (170 * Math.max(0, v)) / max, height: 8, color: YELLOW });
      text(page, m(v), 547, y, { right: true });
    }
  };
  section("Synthèse", [["Chiffre d'affaires facturé", s.invoiced], ["Chiffre d'affaires encaissé", s.collected], ["Dépenses engagées", s.spent], ["Intérêts d'emprunt", s.interest], ["Résultat net (facturé - dépenses - intérêts)", s.net], ["Trésorerie disponible en fin de période", s.treasury], ["Créances clients à ce jour", s.receivables], ["dont en retard", s.overdue]]);
  section("Encaissements par activité", s.byActivity.map((x) => [ACTIVITY_LABEL[x.key as Activity] ?? x.key, x.value]), true);
  section("Encaissements par catégorie d'adhérents", s.byCategory.map((x) => [cats.get(x.key) ?? "Hors adhérents", x.value]), true);
  section("Encaissements par mode de paiement", s.byMethod.map((x) => [x.key, x.value]), true);
  section("Dépenses par catégorie", s.byExpense.map((x) => [x.key, x.value]), true);
  return doc.save();
}
