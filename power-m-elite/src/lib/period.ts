import { addDays, addMonths, endOfMonth, fmtDate, fmtLong, fmtMonth, fmtShort, isDate, startOfMonth, startOfWeek } from "./dates";
export type PeriodKey = "day" | "week" | "month" | "quarter" | "year" | "custom";
export const PERIOD_LABEL: Record<PeriodKey, string> = { day: "Jour", week: "Semaine", month: "Mois", quarter: "Trimestre", year: "Année", custom: "Personnalisée" };
export type Period = { key: PeriodKey; from: string; to: string; label: string; prev: string; next: string };

/** `ref` est n'importe quel jour de la période ; `au` ne sert qu'à la période personnalisée. */
export function resolvePeriod(key: string | undefined, ref: string | undefined, au: string | undefined, today: string): Period {
  const d = isDate(ref) ? ref : today;
  const quarter = startOfMonth(`${d.slice(0, 5)}${String(Math.floor((Number(d.slice(5, 7)) - 1) / 3) * 3 + 1).padStart(2, "0")}-01`);
  switch (key) {
    case "day": return { key, from: d, to: d, label: fmtLong(d), prev: addDays(d, -1), next: addDays(d, 1) };
    case "week": { const a = startOfWeek(d); return { key, from: a, to: addDays(a, 6), label: `${fmtShort(a)} au ${fmtShort(addDays(a, 6))}`, prev: addDays(a, -7), next: addDays(a, 7) }; }
    case "quarter": return { key, from: quarter, to: endOfMonth(addMonths(quarter, 2)), label: `${Math.ceil(Number(quarter.slice(5, 7)) / 3)}${quarter.slice(5, 7) === "01" ? "er" : "e"} trimestre ${quarter.slice(0, 4)}`, prev: addMonths(quarter, -3), next: addMonths(quarter, 3) };
    case "year": { const a = `${d.slice(0, 4)}-01-01`; return { key, from: a, to: `${d.slice(0, 4)}-12-31`, label: d.slice(0, 4), prev: addMonths(a, -12), next: addMonths(a, 12) }; }
    case "custom": {
      let a = isDate(ref) ? ref : startOfMonth(today), b = isDate(au) ? au : today;
      if (a > b) [a, b] = [b, a];
      return { key, from: a, to: b, label: `${fmtDate(a)} au ${fmtDate(b)}`, prev: a, next: a };
    }
    default: { const a = startOfMonth(d); return { key: "month", from: a, to: endOfMonth(a), label: fmtMonth(a), prev: addMonths(a, -1), next: addMonths(a, 1) }; }
  }
}
