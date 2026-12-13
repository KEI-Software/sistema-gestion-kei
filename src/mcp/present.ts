import { formatMoney } from "@/lib/format";

/** Monto para mostrar: centavos crudos, valor en unidades y texto legible. */
export const money = (cents: number, currency: string) => ({ cents, amount: cents / 100, formatted: formatMoney(cents, currency) });

export const moneyByCurrency = (m: Partial<Record<string, number>>) =>
  Object.fromEntries(Object.entries(m).map(([cur, cents]) => [cur, money(cents ?? 0, cur)]));

/** Fecha de hoy en Buenos Aires (YYYY-MM-DD). */
export const todayAR = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" });

export const paymentOut = <T extends { amountCents: number; currency: string; usdRateCents: number | null }>(p: T) => ({
  ...p,
  amount: money(p.amountCents, p.currency),
  usdRate: p.usdRateCents ? money(p.usdRateCents, "ARS") : null,
});
