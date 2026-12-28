export type Currency = { currencySymbol: string; currencyDecimals: number };
export function formatMoney(v: number, c: Currency, opts: { compact?: boolean } = {}) {
  const whole = v % 1000 === 0 || opts.compact;
  const n = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: whole ? 0 : c.currencyDecimals, maximumFractionDigits: whole ? 0 : c.currencyDecimals }).format(v / 1000);
  return `${n} ${c.currencySymbol}`;
}
/** "120,500" → 120500 ; renvoie NaN si la saisie n'est pas un nombre */
export function parseMoney(s: string | number) {
  const n = typeof s === "number" ? s : Number(s.replace(/[\s\u00a0\u202f]/g, "").replace(",", "."));
  return s === "" ? NaN : Math.round(n * 1000);
}
export const moneyInput = (v: number | null | undefined) => (v == null ? "" : String(v / 1000).replace(".", ","));
