import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { isDate } from "@/lib/dates";
import { UserError } from "./errors";

export const ocrEnabled = () => !!process.env.ANTHROPIC_API_KEY;

const Receipt = z.object({
  date: z.string().describe("Date du justificatif au format AAAA-MM-JJ, chaîne vide si illisible"),
  supplier: z.string().describe("Nom du fournisseur, chaîne vide si illisible"),
  total: z.number().describe("Montant total TTC payé, 0 si illisible"),
  label: z.string().describe("Objet de la dépense en quelques mots, en français"),
});

/** Lecture d'un justificatif. Le résultat pré-remplit le formulaire et reste à valider par l'utilisateur. */
export async function readReceipt(data: Buffer, mime: string) {
  if (!ocrEnabled()) throw new UserError("La lecture automatique n'est pas configurée sur ce serveur.");
  const b64 = data.toString("base64");
  const file: Anthropic.ContentBlockParam = mime === "application/pdf"
    ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: b64 } }
    : { type: "image", source: { type: "base64", media_type: mime as "image/jpeg", data: b64 } };
  try {
    const client = new Anthropic({ timeout: 60_000, maxRetries: 1 });
    const r = await client.messages.parse({
      model: process.env.OCR_MODEL || "claude-opus-5-6",
      max_tokens: 4000,
      output_config: { format: zodOutputFormat(Receipt), effort: "low" },
      messages: [{ role: "user", content: [file, { type: "text", text: "Extrais les informations de ce justificatif de dépense. En Tunisie, le séparateur décimal peut porter trois chiffres (12,500 DT = 12,5 dinars). N'invente rien : laisse vide ce qui est illisible." }] }],
    });
    const o = r.stop_reason === "end_turn" ? r.parsed_output : null;
    if (!o) throw new UserError("Le justificatif n'a pas pu être lu. Saisissez les informations à la main.");
    return { date: isDate(o.date) ? o.date : null, supplier: o.supplier.trim().slice(0, 120), amount: o.total > 0 ? Math.round(o.total * 1000) : null, label: o.label.trim().slice(0, 200) };
  } catch (e) {
    if (e instanceof UserError) throw e;
    console.error("OCR", e);
    if (e instanceof Anthropic.AuthenticationError) throw new UserError("La clé de lecture automatique est refusée. Vérifiez ANTHROPIC_API_KEY.");
    throw new UserError("La lecture automatique est indisponible. Saisissez les informations à la main.");
  }
}
