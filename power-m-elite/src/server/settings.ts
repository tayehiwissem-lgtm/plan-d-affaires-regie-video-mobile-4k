import { eq, sql } from "drizzle-orm";
import { getDb, type Tx } from "@/db";
import { settings, type TimeRange } from "@/db/schema";
import { UserError } from "./errors";

export const DEFAULT_RANGES: TimeRange[] = [
  { key: "matin", label: "Matin", start: 360, end: 720 },
  { key: "midi", label: "Midi", start: 720, end: 840 },
  { key: "apres-midi", label: "Après-midi", start: 840, end: 1080 },
  { key: "soir", label: "Soir", start: 1080, end: 1320 },
];
export const DEFAULT_METHODS = ["Espèces", "Carte bancaire / TPE", "Virement bancaire", "Chèque"];

export type Settings = typeof settings.$inferSelect;
export async function getSettings(tx?: Tx): Promise<Settings> {
  const db = tx ?? (await getDb());
  const [row] = await db.select().from(settings).where(eq(settings.id, 1));
  if (row) return row;
  await db.insert(settings).values({ id: 1, timeRanges: DEFAULT_RANGES, paymentMethods: DEFAULT_METHODS, iceDurations: [10, 15, 20] }).onConflictDoNothing();
  return (await db.select().from(settings).where(eq(settings.id, 1)))[0];
}

/** Numérotation continue : l'UPDATE verrouille la ligne, deux ventes simultanées ne partagent jamais un numéro. */
export async function nextNumber(tx: Tx, type: "invoice" | "receipt", date: string) {
  const col = type === "invoice" ? settings.invoiceSeq : settings.receiptSeq;
  const [r] = await tx
    .update(settings)
    .set(type === "invoice" ? { invoiceSeq: sql`${col} + 1` } : { receiptSeq: sql`${col} + 1` })
    .where(eq(settings.id, 1))
    .returning({ n: col });
  if (!r) throw new UserError("Les paramètres de la salle ne sont pas initialisés.");
  return `${type === "invoice" ? "F" : "R"}-${date.slice(0, 4)}-${String(r.n).padStart(5, "0")}`;
}
