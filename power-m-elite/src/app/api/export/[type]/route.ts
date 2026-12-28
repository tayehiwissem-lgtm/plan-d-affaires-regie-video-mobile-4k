import { categories } from "@/db/schema";
import { DAYS, fmtDate, isDate } from "@/lib/dates";
import { ACTIVITY_LABEL, COACHING_LABEL, PAY_LABEL, SERVICE_LABEL, STATUS_LABEL } from "@/lib/domain";
import { loadExpenses, loadInvoices, type ExpenseRow, type InvoiceRow } from "@/server/finance";
import { loadMembers, type MemberRow } from "@/server/members";
import { deny, fileResponse, routeCtx } from "@/server/route";
import { toCsv, toXlsx, type Column } from "@/server/sheet";

export async function GET(req: Request, { params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  const ctx = await routeCtx(type === "adherents" ? ["admin", "coach"] : ["admin"]);
  if (ctx instanceof Response) return ctx;
  const { db, cfg, user, today } = ctx;
  const q = new URL(req.url).searchParams;
  const cats = new Map((await db.select().from(categories)).map((c) => [c.id, c.name]));
  const out = async <T,>(name: string, cols: Column<T>[], rows: T[]) =>
    q.get("format") === "csv" ? fileResponse(toCsv(cols, rows), "text/csv; charset=utf-8", `${name}-${today}.csv`) : fileResponse(await toXlsx(name, cols, rows), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", `${name}-${today}.xlsx`);
  const cur = cfg.currencySymbol;

  if (type === "adherents") {
    const ids = q.has("ids") ? q.get("ids")!.split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0) : undefined;
    const all = await loadMembers(db, user, cfg, today, ids);
    const rows = ids ? ids.map((i) => all.find((m) => m.id === i)).filter((m): m is MemberRow => !!m) : all;
    const cols: Column<MemberRow>[] = [
      { header: "Nom", value: (m) => m.lastName, width: 18 }, { header: "Prénom", value: (m) => m.firstName, width: 18 }, { header: "Téléphone", value: (m) => m.phone, width: 18 }, { header: "Email", value: (m) => m.email, width: 28 },
      { header: "Catégorie", value: (m) => cats.get(m.categoryId), width: 18 }, { header: "Coaching", value: (m) => COACHING_LABEL[m.coachingType] },
      { header: "Plages horaires", value: (m) => m.timePrefs.map((k) => cfg.timeRanges.find((r) => r.key === k)?.label ?? k).join(", "), width: 20 }, { header: "Jours", value: (m) => m.dayPrefs.map((d) => DAYS[d - 1]).join(", "), width: 24 },
      { header: "Statut", value: (m) => STATUS_LABEL[m.status], width: 16 }, { header: "Pack", value: (m) => m.pack?.name, width: 26 }, { header: "Fin du pack", value: (m) => fmtDate(m.pack?.endDate) },
      { header: "Séances restantes", value: (m) => (m.pack ? m.pack.remaining ?? "Illimité" : "") }, { header: "Options", value: (m) => m.options.map((o) => SERVICE_LABEL[o]).join(", "), width: 30 }, { header: "Dernière présence", value: (m) => fmtDate(m.lastPresence) },
      ...(user.role === "admin" ? [{ header: "Paiement", value: (m: MemberRow) => PAY_LABEL[m.payStatus!], width: 16 }, { header: `Reste dû (${cur})`, value: (m: MemberRow) => (m.balance ?? 0) / 1000, money: true }] : []),
    ];
    return out("adherents", cols, rows);
  }
  const from = q.get("from") ?? undefined, to = q.get("to") ?? undefined;
  if ((from && !isDate(from)) || (to && !isDate(to))) return deny(400, "Période invalide.");
  if (type === "recettes") {
    const cols: Column<InvoiceRow>[] = [
      { header: "Facture", value: (i) => i.number, width: 16 }, { header: "Date", value: (i) => fmtDate(i.date) }, { header: "Client", value: (i) => i.clientName, width: 24 }, { header: "Catégorie", value: (i) => (i.categoryId ? cats.get(i.categoryId) : ""), width: 18 },
      { header: "Activité", value: (i) => ACTIVITY_LABEL[i.activity], width: 20 }, { header: "Libellé", value: (i) => i.label, width: 30 }, { header: `Montant (${cur})`, value: (i) => i.amount / 1000, money: true }, { header: `Encaissé (${cur})`, value: (i) => i.paid / 1000, money: true },
      { header: `Reste dû (${cur})`, value: (i) => i.rest / 1000, money: true }, { header: "Échéance", value: (i) => fmtDate(i.dueDate) }, { header: "Modes de paiement", value: (i) => [...new Set(i.payments.map((p) => p.method))].join(", "), width: 22 }, { header: "État", value: (i) => (i.cancelled ? "Annulée" : i.rest ? "À encaisser" : "Soldée") },
    ];
    return out("recettes", cols, await loadInvoices(db, { from, to }));
  }
  if (type === "depenses") {
    const cols: Column<ExpenseRow>[] = [
      { header: "Date", value: (e) => fmtDate(e.date) }, { header: "Libellé", value: (e) => e.label, width: 32 }, { header: "Catégorie", value: (e) => e.category, width: 28 }, { header: "Fournisseur", value: (e) => e.supplier, width: 22 }, { header: `Montant (${cur})`, value: (e) => e.amount / 1000, money: true },
      { header: "État", value: (e) => (e.paidOn ? "Payé" : "À payer") }, { header: "Payé le", value: (e) => fmtDate(e.paidOn) }, { header: "Mode", value: (e) => e.method, width: 20 }, { header: "Notes", value: (e) => e.notes, width: 30 },
    ];
    return out("depenses", cols, await loadExpenses(db, from, to));
  }
  return deny(404, "Export inconnu.");
}
