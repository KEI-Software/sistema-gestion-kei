# Gastos (spec mínimo)

Pestaña **Gastos** minimalista: todo en una sola página, sin pantallas de alta aparte. Pedido directo del equipo; spec corto a propósito.

## Alcance
- Registrar gastos: fecha, concepto, categoría, monto y moneda (USD/ARS). Quién lo cargó queda guardado.
- Categorías fijas: software, marketing, servicios, impuestos, otros.
- Vista por mes (`?mes=YYYY-MM`, por defecto el actual): por moneda, **Gastos**, **Cobrado** y **Resultado** (cobrado − gastos).
- Alta inline arriba de la lista y borrado por fila con confirmación.
- Sin conversión entre monedas, sin adjuntos, sin edición en la web (se borra y se vuelve a cargar).

## Criterios (EARS)
- WHEN se envía el alta con concepto, fecha y monto válidos THE SYSTEM SHALL guardar el gasto y mostrarlo en el mes de su fecha.
- IF falta el concepto o el monto es inválido o negativo THEN THE SYSTEM SHALL mostrar el error y no guardar.
- THE SYSTEM SHALL calcular el resultado por moneda sin mezclar USD con ARS.
- THE SYSTEM SHALL exponer por MCP todo lo que hace la web, más la edición: `expenses_list`, `expenses_save`, `expenses_delete` (esta pide `confirm: true`).

## Diseño
- Tabla `expenses` (aditiva, se crea con `db:push`).
- Lógica en `src/server/services/expenses.ts`; lectura en `src/lib/queries.ts`.
- Cobertura MCP declarada en `src/mcp/coverage.ts`.
