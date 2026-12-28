import ar from "./ar";
import en from "./en";

/**
 * Le texte français sert de clé. Pour activer une langue : compléter son dictionnaire puis passer `enabled` à true.
 * Une entrée absente s'affiche en français, l'écran ne casse donc jamais.
 */
export const LOCALES = {
  fr: { label: "Français", dir: "ltr", intl: "fr-FR", enabled: true, dict: {} as Record<string, string> },
  en: { label: "English", dir: "ltr", intl: "en-GB", enabled: false, dict: en },
  ar: { label: "العربية", dir: "rtl", intl: "ar-TN", enabled: false, dict: ar },
} as const;
export type Locale = keyof typeof LOCALES;
export const isLocale = (v: unknown): v is Locale => typeof v === "string" && Object.hasOwn(LOCALES, v) && LOCALES[v as Locale].enabled;
export const translate = (locale: Locale, text: string) => (LOCALES[locale].dict as Record<string, string>)[text] ?? text;
