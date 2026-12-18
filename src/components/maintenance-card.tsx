"use client";

import { useState } from "react";
import type { FormState } from "@/lib/actions";
import { formatMoney, todayISO } from "@/lib/format";
import { ActionForm } from "./action-form";
import { Avatar } from "./avatar";
import { ConfirmAction } from "./confirm-action";
import { Badge, inputClass } from "./ui";

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const monthText = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
};

type Plan = {
  amountCents: number;
  dayOfMonth: number;
  startMonth: string;
  status: "activo" | "pausado";
  generatedThrough: string | null;
  splitUserIds: number[];
};

/**
 * Mantenimiento mensual del proyecto: abono fijo por mes que genera solo un pago pendiente
 * cada mes ("Mantenimiento dic 2026"). Se cobra igual que cualquier pago.
 */
export function MaintenanceCard({
  plan,
  currency,
  people,
  memberIds,
  save,
  pause,
  resume,
  remove,
}: {
  plan: Plan | null;
  currency: string;
  people: { id: number; name: string; color?: string | null }[];
  memberIds: number[];
  save: (state: FormState, formData: FormData) => Promise<FormState>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  remove: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [split, setSplit] = useState<number[]>(plan ? plan.splitUserIds : memberIds);
  const startLocked = !!plan && plan.generatedThrough !== null && plan.generatedThrough >= plan.startMonth;

  const form = (
    <ActionForm action={save} submitLabel={plan ? "Guardar cambios" : "Crear mantenimiento"}>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-muted">Monto por mes ({currency}) *</span>
          <input name="amount" inputMode="decimal" required defaultValue={plan ? String(plan.amountCents / 100) : ""} placeholder="Ej: 80000" className={`${inputClass} tabular-nums`} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-muted">Día de cobro *</span>
          <input name="dayOfMonth" type="number" min={1} max={28} required defaultValue={plan?.dayOfMonth ?? 10} className={inputClass} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-muted">Desde *</span>
          <input
            name="startMonth"
            type="month"
            required
            defaultValue={plan?.startMonth ?? todayISO().slice(0, 7)}
            readOnly={startLocked}
            title={startLocked ? "Ya hay cobros generados: el inicio no se puede cambiar" : undefined}
            className={`${inputClass} ${startLocked ? "opacity-60" : ""}`}
          />
        </label>
      </div>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">Repartir cada mes en partes iguales entre</legend>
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
          Cada mes se crea solo un pago pendiente con este monto. Los cambios valen desde el próximo mes que se genere; los cobros ya creados no se tocan.
        </span>
      </fieldset>
    </ActionForm>
  );

  if (!plan) {
    return (
      <details className="group overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-card">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-3.5">
          <span>
            <span className="block font-display text-[15px] font-bold text-ink">Mantenimiento mensual</span>
            <span className="text-xs text-muted">Abono fijo por mes, aparte del precio del desarrollo</span>
          </span>
          <span className="text-xs font-medium text-brand-strong group-open:hidden">Agregar mantenimiento</span>
          <span className="hidden text-xs font-medium text-muted group-open:inline">Cerrar</span>
        </summary>
        <div className="border-t border-line p-5">{form}</div>
      </details>
    );
  }

  const splitNames = people.filter((p) => plan.splitUserIds.includes(p.id)).map((p) => p.name);
  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className="font-display text-[15px] font-bold text-ink">Mantenimiento mensual</span>
            <Badge tone={plan.status === "activo" ? "bg-success/10 text-success ring-success/25" : "bg-warning/10 text-warning ring-warning/25"}>
              {plan.status === "activo" ? "Activo" : "Pausado"}
            </Badge>
          </span>
          <span className="block text-sm text-body">
            <span className="font-semibold tabular-nums text-ink">{formatMoney(plan.amountCents, currency)}</span> por mes · día {plan.dayOfMonth} · desde {monthText(plan.startMonth)}
            {splitNames.length > 0 && <span className="text-muted"> · se reparte entre {splitNames.join(", ")}</span>}
          </span>
        </span>
        <div className="flex flex-wrap items-center gap-1">
          <button type="button" onClick={() => setEditing((e) => !e)} className="rounded-full px-3 py-1.5 text-xs font-medium text-muted transition hover:bg-ice hover:text-ink">
            {editing ? "Cerrar" : "Editar"}
          </button>
          {plan.status === "activo" ? (
            <ConfirmAction action={pause} message="¿Pausar el mantenimiento? No se van a generar cobros nuevos hasta que lo reactives." variant="ghost" className="!px-3 !py-1.5 text-xs">
              Pausar
            </ConfirmAction>
          ) : (
            <ConfirmAction action={resume} message="¿Reactivar el mantenimiento? Se retoma desde este mes." variant="ghost" className="!px-3 !py-1.5 text-xs">
              Reactivar
            </ConfirmAction>
          )}
          <ConfirmAction
            action={remove}
            message="¿Dar de baja el mantenimiento? Los cobros ya generados quedan como pagos del proyecto."
            variant="ghost"
            className="!px-3 !py-1.5 text-xs hover:!text-danger"
          >
            Dar de baja
          </ConfirmAction>
        </div>
      </div>
      {editing && <div className="border-t border-line p-5">{form}</div>}
    </div>
  );
}
