import { PAYMENT_METHODS, PAYMENT_STATUSES, type Payment } from "@/db/schema";
import { paymentMethodLabel, paymentStatusLabel, rateToInput, todayISO } from "@/lib/format";
import { Field, Input, Select } from "./ui";

/** Fecha, estado, medio y concepto de un pago (comunes a crear y editar). */
export function PaymentCommonFields({ payment }: { payment?: Pick<Payment, "date" | "status" | "method" | "concept" | "usdRateCents"> }) {
  return (
    <>
      <Field label="Fecha *">
        <Input name="date" type="date" required defaultValue={payment?.date ?? todayISO()} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Estado">
          <Select name="status" defaultValue={payment?.status ?? "cobrado"} options={PAYMENT_STATUSES.map((s) => ({ value: s, label: paymentStatusLabel[s] }))} />
        </Field>
        <Field label="Medio">
          <Select name="method" defaultValue={payment?.method ?? "transferencia"} options={PAYMENT_METHODS.map((m) => ({ value: m, label: paymentMethodLabel[m] }))} />
        </Field>
      </div>
      <Field label="Concepto">
        <Input name="concept" defaultValue={payment?.concept ?? ""} placeholder="Ej: Cuota 1 de 3" />
      </Field>
      <Field
        label="Dólar oficial venta ($)"
        hint="Solo si el pago está cobrado. Vacío = se toma la cotización actual de Ámbito. Se guarda fija en el pago."
      >
        <Input name="usdRate" inputMode="decimal" defaultValue={payment?.usdRateCents ? rateToInput(payment.usdRateCents) : ""} placeholder="Automática" />
      </Field>
    </>
  );
}
