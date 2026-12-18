# Design: Mantenimiento mensual (cobro recurrente)

**Status:** Approved
**Last updated:** 2026-12-18
**Requirements:** [requirements.md](./requirements.md)

## Overview

Se agrega una tabla `maintenance_plans` (un plan por proyecto) y una columna `maintenance_month` en `payments` que marca qué pago corresponde a qué mes de mantenimiento. Cada cobro mensual es un **pago común** en estado pendiente, así que cobrarlo, la cotización, el reparto, los totales y el dashboard funcionan sin cambios.

Una función idempotente, `syncMaintenanceCharges()`, crea los pagos de los meses que faltan. Se ejecuta al cargar las páginas que muestran pagos (Resumen, Pagos y el proyecto) y antes de cada tool MCP, así que no hace falta un cron. El plan guarda hasta qué mes ya generó (`generatedThrough`). Por eso un mes borrado a mano no se vuelve a crear, y al reactivar un plan pausado no se recuperan los meses de la pausa.

## Architecture

```mermaid
graph LR
    L["Resumen, Pagos, Proyecto"] --> S[syncMaintenanceCharges]
    M["MCP runTool"] --> S
    UI[MaintenanceCard] --> A[actions.ts] --> SV[services/maintenance.ts]
    T[tools/maintenance.ts] --> SV
    S --> SV
    SV --> DB[(maintenance_plans + payments)]
    Q[queries.ts] --> DB
```

## Data model

```ts
// src/db/schema.ts
export const MAINTENANCE_STATUSES = ["activo", "pausado"] as const;

export const maintenancePlans = sqliteTable("maintenance_plans", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull().unique()
    .references(() => projects.id, { onDelete: "cascade" }),
  amountCents: integer("amount_cents").notNull(),          // monto por mes, moneda del proyecto
  dayOfMonth: integer("day_of_month").notNull(),           // 1..28
  startMonth: text("start_month").notNull(),               // YYYY-MM
  status: text("status", { enum: MAINTENANCE_STATUSES }).notNull().default("activo"),
  generatedThrough: text("generated_through"),             // YYYY-MM del último mes ya generado; null = ninguno
  splitUserIds: text("split_user_ids").notNull().default("[]"), // JSON number[]
  createdById: integer("created_by_id").references(() => users.id, { onDelete: "set null" }),
  ...timestamps,
});

// payments: columna nueva + índice único (los NULL no chocan entre sí en SQLite)
maintenanceMonth: text("maintenance_month"),               // YYYY-MM si es un cobro de mantenimiento
uniqueIndex("payments_project_maintenance_idx").on(t.projectId, t.maintenanceMonth)
```

Los dos cambios son aditivos y se aplican con `db:push`, como ya se hace en el build. El índice único es la garantía final contra duplicados, incluso si dos requests sincronizan al mismo tiempo.

## Interfaces / contracts

### `src/server/services/maintenance.ts`

| Función | Entrada | Resultado |
|---|---|---|
| `getMaintenance(projectId)` | — | plan o `null` |
| `saveMaintenance(actor, projectId, input)` | `{ amount, dayOfMonth, startMonth, splitUserIds? }` | `Result<{ id, created }>` |
| `setMaintenanceStatus(actor, projectId, status)` | `"activo" \| "pausado"` | `Result<{ status }>` |
| `deleteMaintenance(actor, projectId)` | — | `Result<{ projectId }>` |
| `syncMaintenanceCharges(today = todayISO())` | — | `{ created: number }` |
| `monthRange(from, to)` y `addMonthsYM(ym, n)` | helpers puros | `string[]` y `string` |

Reglas de `saveMaintenance`:
- Crear: `generatedThrough = startMonth − 1`. Después ejecuta `syncMaintenanceCharges`, para que los meses ya vencidos aparezcan enseguida.
- Editar: `amount`, `dayOfMonth` y `splitUserIds` valen solo para los meses que todavía no se generaron. `startMonth` se puede cambiar solo si todavía no se generó ningún mes. Si no, devuelve el error "El inicio no se puede cambiar: ya hay cobros generados".

Errores: monto ≤ 0 o inválido, día fuera de 1 a 28, mes que no tiene formato `YYYY-MM`, proyecto inexistente, participante inexistente. Todos se devuelven como `fail(...)` con un mensaje en castellano, igual que el resto de los servicios.

`setMaintenanceStatus("activo")` sobre un plan pausado: `generatedThrough = max(generatedThrough, mesActual − 1)`. Así no se crean los meses de la pausa y sí el mes actual.

`deleteMaintenance` borra solo el plan. Los pagos quedan y siguen marcados con `maintenanceMonth`.

### `syncMaintenanceCharges`

Para cada plan con `status = 'activo'` y `generatedThrough < mesActual` (o null), en una transacción:
1. Para cada mes desde `max(startMonth, generatedThrough + 1)` hasta el mes actual: inserta un pago con `status: "pendiente"`, `method: "transferencia"`, `concept: "Mantenimiento dic 2026"`, `date: YYYY-MM-<día>` y `maintenanceMonth`. Usa `onConflictDoNothing`. Si hay participantes, agrega el reparto en partes iguales (misma cuenta que en las cuotas).
2. `generatedThrough = mesActual`.

Si un error tira abajo la sincronización, se registra en el log y la página o la tool sigue funcionando.

### Server actions (`src/lib/actions.ts`)

`saveMaintenance(projectId, state, formData)`, `setMaintenanceStatus(projectId, status)` y `deleteMaintenance(projectId)` delegan en el servicio y revalidan `/proyectos/[id]`.

### Queries (`src/lib/queries.ts`)

- Nuevos `devPaidSum` y `devPendingSum`, iguales a los actuales pero con `maintenance_month is null`.
- `getProject` devuelve además `devPaidCents`, `devPendingCents` y `maintenance`.
- El saldo (página del proyecto, lista de proyectos y "por cobrar" del dashboard) pasa a ser `budget − devPaid`. El planificador de cuotas usa `devPaid + devPending`.
- "Cobrado", "Pendiente agendado" y el cobrado del mes siguen contando todos los pagos.
- `listPayments` devuelve `maintenanceMonth`.

### MCP (`src/mcp/tools/maintenance.ts`)

| Tool | Tipo | Entrada |
|---|---|---|
| `maintenance_get` | read | `{ projectId }` → `{ projectId, projectName, maintenance \| null }` |
| `maintenance_save` | write | `{ projectId, amount, dayOfMonth, startMonth, splitUserIds? }` |
| `maintenance_set_status` | write | `{ projectId, status }` |
| `maintenance_delete` | destructive (`confirm: true`) | `{ projectId }` |

Además:
- `projects_get` incluye `maintenance`.
- `paymentOut` incluye `maintenanceMonth`.
- `runTool` ejecuta `syncMaintenanceCharges()` antes de cada tool.
- `coverage.ts` suma las tres acciones y la tabla `maintenance_plans`.
- `describe_system` menciona el mantenimiento.

### UI

- `src/components/maintenance-card.tsx` va en la página del proyecto, arriba del planificador de cuotas.
  - Sin plan: un botón "Agregar mantenimiento mensual" despliega un formulario con monto, día (1 a 28), mes de inicio (`<input type="month">`, por defecto el actual) y participantes (por defecto, los miembros del proyecto).
  - Con plan: muestra "$80.000 / mes · día 10 · desde sep 2026", el estado, y los botones Editar, Pausar/Reactivar y Dar de baja (con confirmación).
- `PaymentsTable` muestra una etiqueta "Mantenimiento" en los pagos que tienen `maintenanceMonth`.

## Key flows

```mermaid
sequenceDiagram
    participant U as Usuario / Claude
    participant P as Página o tool
    participant S as syncMaintenanceCharges
    participant DB as DB
    U->>P: abre el proyecto / payments_list
    P->>S: sync()
    S->>DB: planes activos con generatedThrough < mes actual
    loop cada mes faltante
        S->>DB: insert pago pendiente (onConflictDoNothing)
    end
    S->>DB: generatedThrough = mes actual
    P->>DB: lee pagos (ya incluye el mes)
```

## Trade-offs and alternatives considered

| Opción | Pros | Contras | ¿Elegida? |
|---|---|---|---|
| Generar al usarse el sistema (páginas con pagos + MCP) | Sin infraestructura extra; funciona igual en local; idempotente | Si nadie entra en un mes, el cobro aparece recién en la próxima visita (que es cuando se necesita) | Sí |
| Cron con Vercel Schedules | Genera aunque nadie entre | Configuración y endpoint protegido; no anda en local; agrega poco | No: alcanza con generar al usarse |
| Crear 12 meses por adelantado | Simple; se ven los pendientes futuros | Los aumentos obligan a editar muchos pagos; "Pendiente agendado" se infla; hay que renovar | No |
| Marcar los pagos con `maintenance_month` | Filtrado exacto para el saldo, anti-duplicado con un índice | Una columna más | Sí |
| Reconocerlos por el texto del concepto | Sin cambio de schema | Frágil: si alguien edita el concepto, se rompe | No |
| Guardar el reparto como JSON en el plan | Una sola tabla, se lee y se escribe junto con el plan | No hay FK a usuarios (se filtran los inexistentes al generar) | Sí |

## Cambios durante la implementación

- La sincronización no se llama en `(app)/layout.tsx` sino al principio de cada página que muestra pagos. En Next, el layout y la página se renderizan en paralelo, y la página podía leer los pagos antes de que se generara el mes.
- `maintenance_get` devuelve `{ maintenance: null }` en vez de `null`, porque `runTool` convierte un `null` en `{ ok: true }`.
- `projects_get` además devuelve `developmentPaid` y `balance`. En las listas de proyectos, la barra "cobrado / presupuesto" usa solo lo cobrado del desarrollo.

## Requirement traceability

| Requisito | Dónde |
|---|---|
| US-1 | `maintenance_plans`, `saveMaintenance`, `MaintenanceCard` |
| US-2 | `syncMaintenanceCharges`, índice único, `generatedThrough` |
| US-3 | reglas de edición y `setMaintenanceStatus` |
| US-4 | `devPaidSum`, `getProject`, etiqueta en `PaymentsTable` |
| US-5 | `tools/maintenance.ts`, `projects_get`, `paymentOut`, sync en `runTool` |
