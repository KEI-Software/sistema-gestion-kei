# Requirements: Mantenimiento mensual (cobro recurrente)

**Status:** Approved
**Last updated:** 2026-12-18

## Summary

Hoy un proyecto solo se puede cobrar como un precio único (el presupuesto) que se divide en cuotas. Muchos sistemas, como el de Alfa, se cobran con un abono fijo por mes (por ejemplo $80.000 de mantenimiento). Esta funcionalidad agrega un **plan de mantenimiento mensual** por proyecto, que genera solo el cobro de cada mes, para que el equipo lo marque como cobrado igual que cualquier otro pago.

## Goals

- Cargar en un proyecto un abono mensual (monto, moneda del proyecto, día de cobro, desde qué mes) sin inventar un "precio total".
- Que cada mes aparezca solo el cobro pendiente de ese mes, sin cargarlo a mano y sin duplicarlo.
- Poder ajustar el monto (aumentos), pausar o dar de baja el mantenimiento sin perder el historial ya cobrado.
- Que un proyecto pueda tener las dos cosas a la vez: precio único en cuotas (el desarrollo) y mantenimiento mensual.
- Manejar todo esto también desde Claude por MCP.

## Non-goals

- Facturación, recordatorios o mensajes automáticos al cliente.
- Frecuencias distintas de la mensual (trimestral, anual). Se puede sumar después.
- Ajuste automático por inflación o índice: los aumentos se cargan a mano.
- Cobro automático (débito, link de pago).

## User stories

### US-1: Configurar el mantenimiento de un proyecto

Como integrante del equipo, quiero cargar en un proyecto un mantenimiento de X por mes, para no tener que inventar un precio total ni crear las cuotas a mano.

**Acceptance criteria:**

- WHEN se guarda un mantenimiento con monto mayor a 0, día de cobro (1 a 28) y mes de inicio THE SYSTEM SHALL guardarlo como activo en el proyecto, en la moneda del proyecto.
- THE SYSTEM SHALL permitir como máximo un mantenimiento por proyecto.
- WHERE se elijan participantes del reparto THE SYSTEM SHALL repartir cada cobro mensual en partes iguales entre ellos, como ya pasa con las cuotas.
- IF el monto es 0 o inválido, o el día no está entre 1 y 28 THEN THE SYSTEM SHALL mostrar el error y no guardar.

### US-2: Cobro mensual generado solo

Como integrante del equipo, quiero que cada mes aparezca el cobro del mantenimiento como pendiente, para marcarlo como cobrado cuando el cliente paga.

**Acceptance criteria:**

- WHILE un mantenimiento está activo THE SYSTEM SHALL tener un pago pendiente por cada mes, desde el mes de inicio hasta el mes actual inclusive, con concepto "Mantenimiento <mes> <año>" y fecha en el día de cobro.
- THE SYSTEM SHALL NOT crear dos cobros para el mismo mes del mismo proyecto, aunque se cargue la página varias veces o se configure el mantenimiento de nuevo.
- WHEN se marca como cobrado un pago de mantenimiento THE SYSTEM SHALL tratarlo igual que cualquier pago (cotización del dólar, reparto, totales).
- IF se borra a mano el cobro de un mes THEN THE SYSTEM SHALL NOT volver a crearlo (sirve para un mes bonificado).

### US-3: Cambiar el monto, pausar o dar de baja

Como integrante del equipo, quiero subir el abono o cortarlo, para reflejar aumentos o el fin del servicio.

**Acceptance criteria:**

- WHEN se cambia el monto THE SYSTEM SHALL usar el nuevo monto en los meses que todavía no se generaron y SHALL NOT tocar los cobros ya creados (cobrados o pendientes).
- WHEN se pausa o se da de baja el mantenimiento THE SYSTEM SHALL dejar de generar cobros nuevos y SHALL conservar los ya creados.
- WHEN se reactiva un mantenimiento pausado THE SYSTEM SHALL retomar desde el mes actual, sin crear los meses en que estuvo pausado.

### US-4: Ver el mantenimiento en el proyecto y en los totales

Como integrante del equipo, quiero ver el abono y su estado en el proyecto, para saber qué se cobra por mes y qué se debe.

**Acceptance criteria:**

- THE SYSTEM SHALL mostrar en la página del proyecto el mantenimiento (monto por mes, día de cobro, estado, desde cuándo) y permitir editarlo.
- THE SYSTEM SHALL NOT sumar los cobros de mantenimiento al "Saldo" del presupuesto: el saldo sigue siendo presupuesto menos lo cobrado por el desarrollo.
- THE SYSTEM SHALL sumar los cobros de mantenimiento en "Cobrado", "Pendiente agendado", el dashboard, los gastos/resultado del mes y el reparto por participante, como cualquier pago.
- THE SYSTEM SHALL mostrar en la lista de pagos qué pagos son de mantenimiento.

### US-5: Manejo por MCP

Como integrante del equipo que usa Claude, quiero configurar y consultar el mantenimiento desde Claude.

**Acceptance criteria:**

- THE SYSTEM SHALL exponer por MCP consultar, crear o editar, pausar o reactivar y dar de baja el mantenimiento de un proyecto (la baja pide `confirm: true`).
- WHEN se consulta un proyecto o sus pagos por MCP THE SYSTEM SHALL indicar si tiene mantenimiento y qué pagos son de mantenimiento.

## Constraints

- La lógica va en `src/server/services/`, y las tools MCP en `src/mcp/tools/` con su cobertura en `coverage.ts` (ver AGENTS.md).
- Los cambios de base tienen que ser aditivos, porque se aplican con `db:push` en el build.
- Montos en centavos y moneda del proyecto, igual que el resto de los pagos.
- Sin depender de un cron. Los cobros del mes se generan al usarse el sistema (por ejemplo al abrir el proyecto, el dashboard o la lista de pagos, o al consultarlos por MCP).

## Open questions

Resueltas (2026-12-18):
- El mantenimiento **no** cuenta en el "Saldo" del presupuesto y **sí** en "Cobrado", "Pendiente agendado", el dashboard y el reparto.
- El día de cobro de 1 a 28 alcanza.
