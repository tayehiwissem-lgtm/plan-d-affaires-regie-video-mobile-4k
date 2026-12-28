import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { invoices } from "@/db/schema";
import { loadInvoices } from "@/server/finance";
import { invoicePdf } from "@/server/pdf";
import { fileResponse } from "@/server/route";
import { getSettings } from "@/server/settings";

/** Lien de partage d'une facture (WhatsApp, email) : le jeton aléatoire tient lieu d'autorisation. */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = await getDb();
  const [row] = await db.select({ id: invoices.id }).from(invoices).where(eq(invoices.shareToken, token.slice(0, 64)));
  if (!row) return new Response("Ce lien n'est plus valable.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const [inv] = await loadInvoices(db, { id: row.id });
  const r = fileResponse(await invoicePdf(db, await getSettings(), inv), "application/pdf", `${inv.number}.pdf`, "inline");
  r.headers.set("X-Robots-Tag", "noindex");
  return r;
}
