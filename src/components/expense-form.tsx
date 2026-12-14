"use client";

import { saveExpense } from "@/lib/actions";
import { CURRENCIES, EXPENSE_CATEGORIES } from "@/db/schema";
import { expenseCategoryLabel } from "@/lib/format";
import { ActionForm } from "./action-form";
import { Field, Input, Select } from "./ui";

export function ExpenseForm({ today }: { today: string }) {
  return (
    <ActionForm action={saveExpense} submitLabel="Agregar gasto" resetOnSuccess>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        <Field label="Fecha">
          <Input name="date" type="date" defaultValue={today} required />
        </Field>
        <Field label="Concepto" className="lg:col-span-2">
          <Input name="concept" placeholder="Ej. Dominio, hosting, contador" required maxLength={200} />
        </Field>
        <Field label="Categoría">
          <Select name="category" defaultValue="otros" options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: expenseCategoryLabel[c] }))} />
        </Field>
        <Field label="Monto">
          <Input name="amount" inputMode="decimal" placeholder="0,00" required />
        </Field>
        <Field label="Moneda">
          <Select name="currency" defaultValue="ARS" options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
        </Field>
      </div>
    </ActionForm>
  );
}
