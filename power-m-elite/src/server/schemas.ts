import { z } from "zod";
import { isDate } from "@/lib/dates";

export const id = z.number().int().positive();
export const text = (max = 200) => z.string().trim().max(max, `Texte trop long (${max} caractères maximum).`).default("");
export const req = (label: string, max = 200) => z.string().trim().min(1, `${label} : champ obligatoire.`).max(max, `${label} : texte trop long.`);
export const date = z.string().refine(isDate, "Date invalide.");
export const dateOpt = z.union([date, z.literal(""), z.null()]).optional().transform((v) => v || null);
export const money = (label = "Montant") => z.number({ error: `${label} : saisissez un nombre.` }).int().min(0, `${label} : valeur négative.`).max(1e12, `${label} : valeur trop élevée.`);
export const int = (label: string, min: number, max: number) => z.number({ error: `${label} : saisissez un nombre.` }).int(`${label} : nombre entier attendu.`).min(min, `${label} : ${min} minimum.`).max(max, `${label} : ${max} maximum.`);
export const num = (label: string, min = 0, max = 100000) => z.number({ error: `${label} : saisissez un nombre.` }).min(min, `${label} : ${min} minimum.`).max(max, `${label} : ${max} maximum.`);
export const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Couleur : code hexadécimal attendu (#RRGGBB).");
export const email = z.string().trim().toLowerCase().pipe(z.email("Email invalide."));
export const emailOpt = z.string().trim().toLowerCase().default("").refine((v) => !v || z.email().safeParse(v).success, "Email invalide.");
export const password = z.string().min(8, "Le mot de passe doit contenir au moins 8 caractères.").max(200);
export const idOpt = id.nullish().transform((v) => v ?? null);
