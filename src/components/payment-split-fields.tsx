"use client";

import { useEffect, useRef, useState } from "react";
import { formatMoney, parseMoneyToCents } from "@/lib/format";
import { Field, inputClass } from "./ui";

type Person = { id: number; name: string };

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

/**
 * Monto del pago + a quién le corresponde parte y cuánto.
 * Envía: amount, share_<id> (tildado) y shareAmount_<id>.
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
  currency: string;
  /** Para editar: monto actual del pago. */
  initialAmountCents?: number;
  /** Para editar: reparto actual (si existe, se muestra tal cual, no en partes iguales). */
  initialShares?: { userId: number; amountCents: number }[];
}) {
  const hasInitialShares = !!initialShares && initialShares.length > 0;
  const initial = {
    amount: initialAmountCents ? (initialAmountCents / 100).toString() : "",
    checked: hasInitialShares ? initialShares!.map((s) => s.userId) : defaultIds,
    values: Object.fromEntries((initialShares ?? []).map((s) => [s.userId, (s.amountCents / 100).toString()])) as Record<number, string>,
  };
  const [amount, setAmount] = useState(initial.amount);
  const [checked, setChecked] = useState<number[]>(initial.checked);
  const [manual, setManual] = useState(hasInitialShares);
  const [values, setValues] = useState<Record<number, string>>(initial.values);
  const ref = useRef<HTMLDivElement>(null);

  const totalCents = parseMoneyToCents(amount) ?? 0;
  const ordered = people.filter((p) => checked.includes(p.id)).map((p) => p.id);
  const shown = manual ? values : equalSplit(totalCents, ordered);

  // Volver al estado inicial cuando el formulario se resetea (después de registrar el pago).
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const onReset = () => {
      setAmount(initial.amount);
      setChecked(initial.checked);
      setManual(hasInitialShares);
      setValues(initial.values);
    };
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultIds, initialAmountCents, initialShares]);

  const assigned = ordered.reduce((s, id) => s + (parseMoneyToCents(shown[id] ?? "") ?? 0), 0);
  const remaining = totalCents - assigned;

  function toggle(id: number) {
    setChecked((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
    if (manual) setValues((v) => ({ ...v, [id]: v[id] ?? "" }));
  }

  function editShare(id: number, value: string) {
    setValues({ ...(manual ? values : shown), [id]: value });
    setManual(true);
  }

  return (
    <div ref={ref} className="flex flex-col gap-4">
      <Field label="Monto *">
        <input name="amount" inputMode="decimal" required placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} />
      </Field>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wide text-muted">¿A quién le corresponde?</span>
          {manual && (
            <button type="button" onClick={() => setManual(false)} className="text-xs text-brand-strong hover:text-ink">
              Repartir en partes iguales
            </button>
          )}
        </div>
        {people.length === 0 ? (
          <p className="text-xs text-ink0">No hay usuarios todavía.</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {people.map((p) => {
              const on = checked.includes(p.id);
              return (
                <li key={p.id} className={`flex items-center gap-2 rounded-lg border py-1.5 pl-3 pr-1.5 transition ${on ? "border-brand/40 bg-ice" : "border-line"}`}>
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 whitespace-nowrap text-sm text-ink">
                    <input type="checkbox" name={`share_${p.id}`} checked={on} onChange={() => toggle(p.id)} className="h-4 w-4 accent-[var(--color-brand)]" />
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
                </li>
              );
            })}
          </ul>
        )}
        {totalCents > 0 && ordered.length > 0 && (
          <p className={`text-xs ${remaining < 0 ? "text-danger" : remaining > 0 ? "text-warning" : "text-ink0"}`}>
            {remaining < 0
              ? `El reparto se pasa por ${formatMoney(-remaining, currency)}`
              : remaining > 0
                ? `Quedan ${formatMoney(remaining, currency)} sin repartir`
                : "Repartido completo"}
          </p>
        )}
      </div>
    </div>
  );
}
