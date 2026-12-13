"use client";

import { useEffect, useRef, useState } from "react";
import { CURRENCIES, PAYMENT_METHODS, type Currency, type PaymentMethod } from "@/db/schema";
import { formatMoney, parseMoneyToCents, paymentMethodLabel } from "@/lib/format";
import { Avatar } from "./avatar";
import { Field, inputClass } from "./ui";

type Person = { id: number; name: string; color?: string | null };
type ShareDetail = { currency: string; date: string; method: string };
export type InitialShare = { userId: number; amountCents: number; currency?: Currency | null; date?: string | null; method?: PaymentMethod | null };

/** Reparte `total` centavos en partes iguales; los centavos que sobran van a los primeros. */
function equalSplit(total: number, ids: number[]) {
  const out: Record<number, string> = {};
  if (!ids.length || total <= 0) return out;
  const base = Math.floor(total / ids.length);
  let rest = total - base * ids.length;
  for (const id of ids) {
    const cents = base + (rest > 0 ? 1 : 0);
    if (rest > 0) rest--;
    out[id] = (cents / 100).toString();
  }
  return out;
}

const smallInput = `${inputClass} !px-2 !py-1 text-xs`;

/**
 * Monto del pago + a quién le corresponde parte, cuánto, y cómo se le pagó.
 * Envía: amount, share_<id> (tildado), shareAmount_<id>, shareCurrency_<id>, shareDate_<id>, shareMethod_<id>.
 * Fecha y medio vacíos = igual que el pago.
 */
export function PaymentSplitFields({
  people,
  defaultIds,
  currency,
  initialAmountCents,
  initialShares,
}: {
  people: Person[];
  defaultIds: number[];
  /** Moneda del proyecto (la del pago). */
  currency: string;
  /** Para editar: monto actual del pago. */
  initialAmountCents?: number;
  /** Para editar: reparto actual (si existe, se muestra tal cual, no en partes iguales). */
  initialShares?: InitialShare[];
}) {
  const hasInitialShares = !!initialShares && initialShares.length > 0;
  const initial = {
    amount: initialAmountCents ? (initialAmountCents / 100).toString() : "",
    checked: hasInitialShares ? initialShares!.map((s) => s.userId) : defaultIds,
    values: Object.fromEntries((initialShares ?? []).map((s) => [s.userId, (s.amountCents / 100).toString()])) as Record<number, string>,
    details: Object.fromEntries(
      (initialShares ?? []).map((s) => [s.userId, { currency: s.currency ?? currency, date: s.date ?? "", method: s.method ?? "" }]),
    ) as Record<number, ShareDetail>,
  };
  const [amount, setAmount] = useState(initial.amount);
  const [checked, setChecked] = useState<number[]>(initial.checked);
  const [manual, setManual] = useState(hasInitialShares);
  const [values, setValues] = useState<Record<number, string>>(initial.values);
  const [details, setDetails] = useState<Record<number, ShareDetail>>(initial.details);
  const ref = useRef<HTMLDivElement>(null);

  const detailOf = (id: number): ShareDetail => details[id] ?? { currency, date: "", method: "" };
  const totalCents = parseMoneyToCents(amount) ?? 0;
  const ordered = people.filter((p) => checked.includes(p.id)).map((p) => p.id);
  // Solo las partes en la moneda del pago se reparten y se comparan contra el monto.
  const sameCurrencyIds = ordered.filter((id) => detailOf(id).currency === currency);
  const otherCurrencyIds = ordered.filter((id) => detailOf(id).currency !== currency);
  const shown = manual ? values : { ...values, ...equalSplit(totalCents, sameCurrencyIds) };

  // Volver al estado inicial cuando el formulario se resetea (después de registrar el pago).
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const onReset = () => {
      setAmount(initial.amount);
      setChecked(initial.checked);
      setManual(hasInitialShares);
      setValues(initial.values);
      setDetails(initial.details);
    };
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultIds, initialAmountCents, initialShares]);

  const assigned = sameCurrencyIds.reduce((s, id) => s + (parseMoneyToCents(shown[id] ?? "") ?? 0), 0);
  const remaining = totalCents - assigned;

  function toggle(id: number) {
    setChecked((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
    if (manual) setValues((v) => ({ ...v, [id]: v[id] ?? "" }));
  }

  function editShare(id: number, value: string) {
    setValues({ ...(manual ? values : shown), [id]: value });
    setManual(true);
  }

  function editDetail(id: number, patch: Partial<ShareDetail>) {
    if (patch.currency && patch.currency !== detailOf(id).currency) {
      // Al cambiar la moneda, el monto ya no es una parte del pago: se carga a mano.
      setValues({ ...shown, [id]: "" });
      setManual(true);
    }
    setDetails((d) => ({ ...d, [id]: { ...detailOf(id), ...patch } }));
  }

  return (
    <div ref={ref} className="flex flex-col gap-4">
      <Field label="Monto *">
        <input name="amount" inputMode="decimal" required placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} />
      </Field>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">¿A quién le corresponde?</span>
          {manual && (
            <button type="button" onClick={() => setManual(false)} className="text-xs text-brand-strong hover:text-ink">
              Repartir en partes iguales
            </button>
          )}
        </div>
        {people.length === 0 ? (
          <p className="text-xs text-muted">No hay usuarios todavía.</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {people.map((p) => {
              const on = checked.includes(p.id);
              const d = detailOf(p.id);
              return (
                <li key={p.id} className={`flex flex-col gap-1.5 rounded-xl border py-1.5 pl-3 pr-1.5 transition ${on ? "border-brand/40 bg-ice" : "border-line"}`}>
                  <div className="flex items-center gap-2">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 whitespace-nowrap text-sm text-ink">
                      <input type="checkbox" name={`share_${p.id}`} checked={on} onChange={() => toggle(p.id)} className="h-4 w-4 accent-[var(--color-brand)]" />
                      <Avatar name={p.name} color={p.color} size={24} />
                      {p.name}
                    </label>
                    {on && (
                      <input
                        name={`shareAmount_${p.id}`}
                        inputMode="decimal"
                        aria-label={`Monto para ${p.name}`}
                        value={shown[p.id] ?? ""}
                        onChange={(e) => editShare(p.id, e.target.value)}
                        placeholder="0"
                        className={`${inputClass} !w-24 shrink-0 !px-2 !py-1.5 text-right tabular-nums`}
                      />
                    )}
                  </div>
                  {on && (
                    <div className="grid grid-cols-[4.5rem_1fr_1fr] gap-1.5 pl-6">
                      <select
                        name={`shareCurrency_${p.id}`}
                        aria-label={`Moneda para ${p.name}`}
                        value={d.currency}
                        onChange={(e) => editDetail(p.id, { currency: e.target.value })}
                        className={smallInput}
                      >
                        {CURRENCIES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                      <input
                        type="date"
                        name={`shareDate_${p.id}`}
                        aria-label={`Fecha de pago a ${p.name}`}
                        title="Vacío = misma fecha que el pago"
                        value={d.date}
                        onChange={(e) => editDetail(p.id, { date: e.target.value })}
                        className={`${smallInput} ${d.date ? "" : "text-faint"}`}
                      />
                      <select
                        name={`shareMethod_${p.id}`}
                        aria-label={`Medio de pago a ${p.name}`}
                        value={d.method}
                        onChange={(e) => editDetail(p.id, { method: e.target.value })}
                        className={`${smallInput} ${d.method ? "" : "text-faint"}`}
                      >
                        <option value="">Medio del pago</option>
                        {PAYMENT_METHODS.map((m) => (
                          <option key={m} value={m}>{paymentMethodLabel[m]}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {totalCents > 0 && sameCurrencyIds.length > 0 && (
          <p className={`text-xs ${remaining < 0 ? "text-danger" : remaining > 0 ? "text-warning" : "text-muted"}`}>
            {remaining < 0
              ? `El reparto se pasa por ${formatMoney(-remaining, currency)}`
              : remaining > 0
                ? `Quedan ${formatMoney(remaining, currency)} sin repartir`
                : "Repartido completo"}
          </p>
        )}
        {otherCurrencyIds.length > 0 && (
          <p className="text-xs text-muted">Las partes en otra moneda no se suman al monto del pago.</p>
        )}
        <p className="text-[11px] text-faint">Fecha y medio vacíos = los mismos que el pago.</p>
      </div>
    </div>
  );
}
