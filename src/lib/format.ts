import type { Currency, ExpenseCategory, LeadStage, PaymentMethod, PaymentStatus, ProjectStatus } from "@/db/schema";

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

/**
 * Equivalencia de un monto en la otra moneda según la cotización (pesos por dólar, en centavos).
 * Devuelve el monto en USD y en ARS, ambos en centavos.
 */
export function convertCents(amountCents: number, currency: Currency | string, rateCents: number) {
  return currency === "USD"
    ? { usd: amountCents, ars: Math.round((amountCents * rateCents) / 100) }
    : { usd: Math.round((amountCents * 100) / rateCents), ars: amountCents };
}

export function formatRate(rateCents: number) {
  return formatMoney(rateCents, "ARS");
}

/** Cotización guardada → texto para el campo de edición ("1654,49"). */
export function rateToInput(rateCents: number) {
  return (rateCents / 100).toFixed(2).replace(".", ",");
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
  propuesta: "bg-brand/10 text-info ring-brand/30",
  en_curso: "bg-success/10 text-success ring-success/25",
  pausado: "bg-warning/10 text-warning ring-warning/25",
  terminado: "bg-ice text-muted ring-line-strong",
  cancelado: "bg-danger/10 text-danger ring-danger/25",
};

export const leadStageLabel: Record<LeadStage, string> = {
  nuevo: "Nuevo",
  contactado: "Contactado",
  demo_enviada: "Demo enviada",
  propuesta_enviada: "Propuesta enviada",
  perdido: "Perdido",
};

export const leadStageTone: Record<LeadStage, string> = {
  nuevo: "bg-brand/10 text-info ring-brand/30",
  contactado: "bg-warning/10 text-warning ring-warning/25",
  demo_enviada: "bg-info/10 text-info ring-info/25",
  propuesta_enviada: "bg-success/10 text-success ring-success/25",
  perdido: "bg-ice text-muted ring-line-strong",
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
  cobrado: "bg-success/10 text-success ring-success/25",
  pendiente: "bg-warning/10 text-warning ring-warning/25",
};

export const expenseCategoryLabel: Record<ExpenseCategory, string> = {
  software: "Software y hosting",
  marketing: "Marketing",
  servicios: "Servicios",
  impuestos: "Impuestos",
  otros: "Otros",
};
