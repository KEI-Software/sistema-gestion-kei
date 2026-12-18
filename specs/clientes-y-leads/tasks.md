# Tasks: Clientes y leads

**Status:** Approved (2026-12-18, junto con el diseño)
**Design:** [design.md](./design.md)

- [x] 1. Schema: `clients.kind`, `lead_stage`, `lead_source` (US-1, US-2)
- [x] 2. Tipo efectivo `clientKindSql` en `src/server/client-kind.ts`, compartido por queries y servicios (US-1)
- [x] 3. Servicio: `saveClient` con tipo/etapa/origen, `setLeadStage`, `convertToClient`, `getClientKind` (US-1..3)
- [x] 4. Conversión automática desde `setProjectStatus` y `saveProject` cuando el proyecto queda en curso (US-3)
- [x] 5. Queries: `listClients({ kind, leadStage })`, `countClientsByKind`, `listClientOptions` y `getClient` con tipo (US-4)
- [x] 6. Web: pestañas Clientes/Leads, alta de lead, campos en el formulario, ficha del lead con etapa y "Pasar a cliente", "(lead)" en el selector de proyectos (US-4)
- [x] 7. MCP: `clients_list`/`clients_get`/`clients_save`, `coverage.ts`, `describe_system` (US-5)
- [x] 8a. Tests (`tests/leads.test.ts` + MCP) y `npm run verify`: 58 tests, mcp:check OK
- [ ] 8b. Prueba en el navegador
