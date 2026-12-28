import { isDate } from "@/lib/dates";
import { UserError } from "@/server/errors";
import { fileBytes } from "./files";
import type { Sample } from "./types";

let sample: Sample | null = null;
export async function bindSample(s: Sample | null) { sample = s && (await s.limits().catch(() => null))?.images ? s : null; }
export const ocrEnabled = () => !!sample;
/** Lecture d'un justificatif par Claude, avec le compte de la personne. Le résultat reste à valider. */
export async function readReceipt(data: Uint8Array, mime: string) {
  if (!sample) throw new UserError("La lecture automatique n'est pas disponible ici.");
  if (mime === "application/pdf") throw new UserError("La lecture automatique demande une photo. Saisissez les informations du PDF à la main.");
  let o: { date?: unknown; supplier?: unknown; total?: unknown; label?: unknown };
  try {
    o = (await sample.json(`Extrais les informations de ce justificatif de dépense. En Tunisie, le séparateur décimal peut porter trois chiffres (12,500 DT = 12,5 dinars). N'invente rien : laisse vide ce qui est illisible.
Réponds uniquement par un objet JSON : {"date":"AAAA-MM-JJ ou vide","supplier":"nom du fournisseur ou vide","total":montant TTC en nombre ou 0,"label":"objet de la dépense en quelques mots, en français"}`, { images: [new Blob([(await fileBytes(data)) as BlobPart], { type: mime })] })) as typeof o;
  } catch (e) {
    const c = (e as { code?: string }).code;
    if (c === "not_granted" || c === "sampling_disabled") { sample = null; throw new UserError("Claude n'est pas autorisé à lire les justificatifs. Saisissez les informations à la main."); }
    throw new UserError("La lecture automatique est indisponible. Saisissez les informations à la main.");
  }
  const s = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : ""), total = Number(o?.total), d = s(o?.date, 10);
  return { date: isDate(d) ? d : null, supplier: s(o?.supplier, 120), amount: total > 0 ? Math.round(total * 1000) : null, label: s(o?.label, 200) };
}
