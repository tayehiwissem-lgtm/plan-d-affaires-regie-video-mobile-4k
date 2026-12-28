/** Dates civiles "AAAA-MM-JJ" : toutes les opérations se font en UTC pour ignorer les fuseaux. */
const toDate = (d: string) => new Date(d + "T00:00:00Z");
const fromDate = (d: Date) => d.toISOString().slice(0, 10);

export const todayIn = (tz: string, now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
export const nowMinutesIn = (tz: string, now = new Date()) => {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(now).split(":");
  return (Number(h) % 24) * 60 + Number(m);
};
export function addDays(d: string, n: number) {
  const x = toDate(d);
  x.setUTCDate(x.getUTCDate() + n);
  return fromDate(x);
}
/** Ajoute des mois en se calant sur le dernier jour si besoin (31 janv. + 1 mois = 28/29 févr.). */
export function addMonths(d: string, n: number) {
  const [y, m, day] = d.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return fromDate(new Date(Date.UTC(y, m - 1 + n, Math.min(day, last))));
}
export const diffDays = (a: string, b: string) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86400000);
/** 1 = lundi … 7 = dimanche */
export const weekday = (d: string) => toDate(d).getUTCDay() || 7;
export const startOfWeek = (d: string) => addDays(d, 1 - weekday(d));
export const startOfMonth = (d: string) => d.slice(0, 8) + "01";
export const endOfMonth = (d: string) => addDays(addMonths(startOfMonth(d), 1), -1);
export const isDate = (d: unknown): d is string =>
  typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(toDate(d).getTime()) && fromDate(toDate(d)) === d;

export const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
export const fmtDate = (d: string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: "2-digit", month: "2-digit", year: "numeric" }, locale = "fr-FR") =>
  d ? new Intl.DateTimeFormat(locale, { ...opts, timeZone: "UTC" }).format(toDate(d)) : "";
export const fmtShort = (d: string) => fmtDate(d, { day: "numeric", month: "short" });
export const fmtLong = (d: string) => fmtDate(d, { weekday: "long", day: "numeric", month: "long" });
export const fmtMonth = (d: string) => fmtDate(d, { month: "long", year: "numeric" });
export const fmtTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const parseTime = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
export const age = (birth: string | null, today: string) => {
  if (!birth) return null;
  const a = Number(today.slice(0, 4)) - Number(birth.slice(0, 4));
  return today.slice(5) < birth.slice(5) ? a - 1 : a;
};
