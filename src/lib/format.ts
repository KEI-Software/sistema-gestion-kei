import type { Currency, PaymentMethod, PaymentStatus, ProjectStatus } from "@/db/schema";

export function formatMoney(cents: number, currency: Currency | string) {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency,
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

/** "1.500,50" | "1500.50" | "1500" → centavos. null si no es un número válido. */
export function parseMoneyToCents(input: string): number | null {
  let s = input.trim().replace(/\s|\$|usd|ars/gi, "");
  if (!s) return null;
  if (s.includes(",") && s.includes(".")) {
    s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (s.includes(",")) {
    s = s.replace(",", ".");
  } else if ((s.match(/\./g) ?? []).length > 1 || /^\d{1,3}\.\d{3}$/.test(s)) {
    s = s.replace(/\./g, ""); // "1.500" o "1.500.000" = miles
  }
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

export function centsToInput(cents: number) {
  return (cents / 100).toString();
}

export function formatDate(iso: string | null | undefined) {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export function todayISO() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export const projectStatusLabel: Record<ProjectStatus, string> = {
  propuesta: "Propuesta",
  en_curso: "En curso",
  pausado: "Pausado",
  terminado: "Terminado",
  cancelado: "Cancelado",
};

export const projectStatusTone: Record<ProjectStatus, string> = {
  propuesta: "bg-sky-500/15 text-sky-300 ring-sky-500/30",
  en_curso: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
  pausado: "bg-amber-500/15 text-amber-300 ring-amber-500/30",
  terminado: "bg-zinc-500/15 text-zinc-300 ring-zinc-500/30",
  cancelado: "bg-rose-500/15 text-rose-300 ring-rose-500/30",
};

export const paymentMethodLabel: Record<PaymentMethod, string> = {
  transferencia: "Transferencia",
  efectivo: "Efectivo",
  mercado_pago: "Mercado Pago",
  cripto: "Cripto",
  paypal: "PayPal",
  otro: "Otro",
};

export const paymentStatusLabel: Record<PaymentStatus, string> = {
  cobrado: "Cobrado",
  pendiente: "Pendiente",
};

export const paymentStatusTone: Record<PaymentStatus, string> = {
  cobrado: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
  pendiente: "bg-amber-500/15 text-amber-300 ring-amber-500/30",
};
