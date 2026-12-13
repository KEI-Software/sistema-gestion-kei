"use client";

import { useMemo, useState } from "react";
import type { FormState } from "@/lib/actions";
import { formatMoney, parseMoneyToCents, todayISO } from "@/lib/format";
import { ActionForm } from "./action-form";
import { Avatar } from "./avatar";
import { inputClass } from "./ui";

type Frequency = "mensual" | "quincenal" | "semanal";
const frequencyLabel: Record<Frequency, string> = { mensual: "Mensual", quincenal: "Cada 15 días", semanal: "Semanal" };

/** Suma días o meses a una fecha YYYY-MM-DD (los meses respetan fin de mes: 31/01 → 28/02). */
function addPeriod(iso: string, freq: Frequency, n: number) {
  const [y, m, d] = iso.split("-").map(Number);
  if (freq === "mensual") {
    const target = new Date(Date.UTC(y, m - 1 + n, 1));
    const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    target.setUTCDate(Math.min(d, lastDay));
    return target.toISOString().slice(0, 10);
  }
  const t = new Date(Date.UTC(y, m - 1, d + n * (freq === "quincenal" ? 15 : 7)));
  return t.toISOString().slice(0, 10);
}

const toInput = (cents: number) => (cents > 0 ? (cents / 100).toString() : "");

type Overrides = Record<number, { amount?: string; date?: string }>;

/** Divide el saldo exacto en c cuotas: todas iguales y la diferencia de centavos en la última. */
function evenPlan(remaining: number, c: number): { amount: string; overrides: Overrides } {
  if (remaining <= 0) return { amount: "", overrides: {} };
  const base = Math.floor(remaining / c);
  const last = remaining - base * (c - 1);
  return { amount: toInput(base), overrides: last !== base ? { [c - 1]: { amount: toInput(last) } } : {} };
}

/**
 * Plan de cuotas: cantidad, monto y fecha estimada de cada una, y entre quiénes se reparte.
 * Cada cuota se crea como un pago pendiente ("Cuota 1 de 3"), que después se marca cobrado.
 */
export function InstallmentPlanner({
  action,
  currency,
  budgetCents,
  alreadyPlannedCents,
  people,
  memberIds,
  startOpen,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  currency: string;
  budgetCents: number;
  /** Lo ya cobrado o agendado: se descuenta del precio para sugerir el monto de cada cuota. */
  alreadyPlannedCents: number;
  people: { id: number; name: string; color?: string | null }[];
  memberIds: number[];
  startOpen: boolean;
}) {
  const remaining = Math.max(budgetCents - alreadyPlannedCents, 0);
  const [count, setCount] = useState(3);
  const [amount, setAmount] = useState(() => evenPlan(remaining, 3).amount);
  const [firstDate, setFirstDate] = useState(todayISO());
  const [freq, setFreq] = useState<Frequency>("mensual");
  // Cambios a mano en una cuota puntual (monto o fecha), por índice.
  const [overrides, setOverrides] = useState<Overrides>(() => evenPlan(remaining, 3).overrides);
  const [split, setSplit] = useState<number[]>(memberIds);

  const rows = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        amount: overrides[i]?.amount ?? amount,
        date: overrides[i]?.date ?? addPeriod(firstDate, freq, i),
      })),
    [count, amount, firstDate, freq, overrides],
  );
  const totalCents = rows.reduce((s, r) => s + (parseMoneyToCents(r.amount) ?? 0), 0);
  const diff = budgetCents > 0 ? remaining - totalCents : 0;

  function changeCount(n: number) {
    const c = Math.min(Math.max(n || 1, 1), 36);
    setCount(c);
    // Se recalcula el monto sugerido para la nueva cantidad (las fechas siguen la frecuencia).
    const plan = evenPlan(remaining, c);
    setAmount(remaining > 0 ? plan.amount : amount);
    setOverrides(remaining > 0 ? plan.overrides : {});
  }

  function splitEvenly() {
    // Reparte el saldo exacto: los centavos que sobran van a la última cuota.
    if (remaining <= 0) return;
    const plan = evenPlan(remaining, count);
    setAmount(plan.amount);
    // Se mantienen las fechas cambiadas a mano.
    setOverrides(
      Object.fromEntries(
        Array.from({ length: count }, (_, i) => [i, { date: overrides[i]?.date, amount: plan.overrides[i]?.amount }]).filter(([, v]) => (v as { date?: string; amount?: string }).date || (v as { amount?: string }).amount),
      ),
    );
  }

  return (
    <details open={startOpen} className="group overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-card">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-3.5">
        <span>
          <span className="block font-display text-[15px] font-bold text-ink">Plan de cuotas</span>
          <span className="text-xs text-muted">
            {budgetCents > 0 ? `Precio ${formatMoney(budgetCents, currency)} · falta planificar ${formatMoney(remaining, currency)}` : "Cargá el precio en Editar para que sugiera los montos"}
          </span>
        </span>
        <span className="text-xs font-medium text-brand-strong group-open:hidden">Armar cuotas</span>
        <span className="hidden text-xs font-medium text-muted group-open:inline">Cerrar</span>
      </summary>

      <div className="border-t border-line p-5">
        <ActionForm action={action} submitLabel={`Crear ${count} ${count === 1 ? "cuota" : "cuotas"}`}>
          <div className="grid gap-3 sm:grid-cols-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium uppercase tracking-wide text-muted">Cuotas</span>
              <input type="number" min={1} max={36} value={count} onChange={(e) => changeCount(Number(e.target.value))} className={inputClass} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium uppercase tracking-wide text-muted">Monto c/u ({currency})</span>
              <input
                inputMode="decimal"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setOverrides((o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { date: v.date }])));
                }}
                placeholder="0"
                className={`${inputClass} tabular-nums`}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium uppercase tracking-wide text-muted">Primera cuota</span>
              <input type="date" value={firstDate} onChange={(e) => e.target.value && setFirstDate(e.target.value)} className={inputClass} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium uppercase tracking-wide text-muted">Frecuencia</span>
              <select value={freq} onChange={(e) => setFreq(e.target.value as Frequency)} className={inputClass}>
                {(Object.keys(frequencyLabel) as Frequency[]).map((f) => (
                  <option key={f} value={f}>{frequencyLabel[f]}</option>
                ))}
              </select>
            </label>
          </div>

          <input type="hidden" name="count" value={count} />
          <ol className="flex flex-col divide-y divide-line overflow-hidden rounded-xl border border-line">
            {rows.map((r, i) => (
              <li key={i} className="grid grid-cols-[5.5rem_1fr_8rem] items-center gap-2 px-3 py-2">
                <span className="text-sm text-muted">Cuota {i + 1}</span>
                <input
                  type="date"
                  name={`date_${i}`}
                  aria-label={`Fecha estimada de la cuota ${i + 1}`}
                  required
                  value={r.date}
                  onChange={(e) => setOverrides((o) => ({ ...o, [i]: { ...o[i], date: e.target.value } }))}
                  className={`${inputClass} !py-1.5 text-sm`}
                />
                <input
                  name={`amount_${i}`}
                  inputMode="decimal"
                  aria-label={`Monto de la cuota ${i + 1}`}
                  required
                  value={r.amount}
                  onChange={(e) => setOverrides((o) => ({ ...o, [i]: { ...o[i], amount: e.target.value } }))}
                  placeholder="0"
                  className={`${inputClass} !py-1.5 text-right text-sm tabular-nums`}
                />
              </li>
            ))}
          </ol>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-muted">
              Total: <span className="font-medium text-ink">{formatMoney(totalCents, currency)}</span>
              {budgetCents > 0 && diff !== 0 && (
                <span className={diff > 0 ? "text-warning" : "text-danger"}>
                  {" "}· {diff > 0 ? `faltan ${formatMoney(diff, currency)}` : `se pasa por ${formatMoney(-diff, currency)}`}
                </span>
              )}
              {budgetCents > 0 && diff === 0 && <span className="text-success"> · cubre el precio</span>}
            </span>
            {remaining > 0 && diff !== 0 && (
              <button type="button" onClick={splitEvenly} className="font-medium text-brand-strong hover:text-ink">
                Dividir el saldo en {count} partes
              </button>
            )}
          </div>

          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">Repartir cada cuota en partes iguales entre</legend>
            <div className="flex flex-wrap gap-2">
              {people.map((u) => (
                <label
                  key={u.id}
                  className="flex cursor-pointer items-center gap-2 rounded-full border border-line py-1 pl-1.5 pr-3.5 text-sm text-body transition hover:border-line-strong has-[:checked]:border-brand/50 has-[:checked]:bg-ice has-[:checked]:text-ink"
                >
                  <input
                    type="checkbox"
                    name="split"
                    value={u.id}
                    checked={split.includes(u.id)}
                    onChange={() => setSplit((s) => (s.includes(u.id) ? s.filter((x) => x !== u.id) : [...s, u.id]))}
                    className="h-3.5 w-3.5 accent-[var(--color-brand)]"
                  />
                  <Avatar name={u.name} color={u.color} size={24} />
                  {u.name}
                </label>
              ))}
            </div>
            <span className="text-[11px] text-muted">
              Las cuotas quedan como pagos pendientes. Cuando se cobran, cambiás el estado; y con Editar ajustás cuánto le toca a cada uno.
            </span>
          </fieldset>
        </ActionForm>
      </div>
    </details>
  );
}
