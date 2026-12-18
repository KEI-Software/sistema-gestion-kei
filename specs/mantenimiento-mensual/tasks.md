# Tasks: Mantenimiento mensual

**Status:** Approved (2026-12-18, junto con el diseño)
**Design:** [design.md](./design.md)

- [x] 1. Schema: tabla `maintenance_plans`, columna `payments.maintenance_month` + índice único (US-1, US-2)
- [x] 2. Servicio `src/server/services/maintenance.ts`: helpers de meses, get/save/setStatus/delete, `syncMaintenanceCharges` (US-1, US-2, US-3)
- [x] 3. Tests del servicio: generación, idempotencia, mes borrado, aumento, pausa/reactivación, validaciones (US-1..3)
- [x] 4. Queries: `devPaidSum`/`devPendingSum`, saldo sin mantenimiento, `maintenanceMonth` en `listPayments`, plan en `getProject` (US-4)
- [x] 5. Sync en las páginas con pagos (Resumen, Pagos, Proyecto) y en `runTool` (US-2) — ver design.md, "Cambios durante la implementación"
- [x] 6. Server actions + `MaintenanceCard` en el proyecto + etiqueta en `PaymentsTable` (US-1, US-3, US-4)
- [x] 7. MCP: `tools/maintenance.ts`, registro, `projects_get`, `describe_system`, `coverage.ts` (US-5)
- [x] 8a. `npm run verify` (typecheck, lint, 53 tests, mcp:check con 35 tools)
- [ ] 8b. Prueba en el navegador (pendiente: hace falta una sesión en la app local)
