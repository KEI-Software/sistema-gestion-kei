# Tasks: MCP de KEI Management Studio

**Status:** In progress
**Last updated:** 2026-12-13
**Design:** [design.md](./design.md)

Ordenadas por dependencia. Se tildan al completarse.

## Base

- [x] **T1 — Dependencia y esquema**
  Satisfies: US-1, US-4
  Notes: `npm i @modelcontextprotocol/sdk`; agregar `apiTokens` y `auditLog` a `src/db/schema.ts`; `db:push` local. Verificar que el transport web-standard del SDK existe.

- [x] **T2 — Capa de servicios: tipos base**
  Satisfies: US-6
  Notes: `src/server/result.ts`, tipo `Actor`, zod schemas movidos desde `actions.ts`.

## Servicios (refactor sin cambio de comportamiento)

- [x] **T3 — Servicios de clientes y proyectos** (`saveClient`, `deleteClient`, `saveProject` con cliente nuevo y participantes, `setProjectStatus`, `deleteProject`); actions pasan a adaptadores.
  Satisfies: US-3, US-7
  Depends on: T2
- [x] **T4 — Servicios de pagos** (alta, edición con reparto y cotización, cuotas, estado, cobro, borrado; cotización Ámbito/manual).
  Satisfies: US-3, US-7
  Depends on: T2
- [x] **T5 — Servicios de chat, adjuntos y dashboard** (`postMessage`, `deleteMessage`, upload/delete/get de archivos con Blob, dashboard).
  Satisfies: US-5, US-7
  Depends on: T2
- [x] **T6 — Tests de servicios** con `node:test` + `tsx` sobre libSQL temporal: validaciones, cotización, reparto, cuotas, cascadas.
  Satisfies: US-3
  Depends on: T3, T4, T5
- [x] **T7 — Verificar la web en local** (build + recorrido de clientes, proyectos, pagos, cuotas, chat, adjuntos) para confirmar que el refactor no rompió nada.
  Depends on: T3–T5

## Autenticación

- [x] **T8 — Auth de tokens** (`src/mcp/auth.ts`: generar, hashear, verificar, revocar, `lastUsedAt`, límite 5, rate limit en memoria).
  Satisfies: US-1
  Depends on: T1
- [x] **T9 — UI "Tokens de API" en /cuenta** (crear con nombre, mostrar una vez, listar con prefijo y último uso, revocar, aviso de seguridad).
  Satisfies: US-1
  Depends on: T8

## Servidor MCP

- [x] **T10 — `defineTool` + auditoría + confirmación de borrados + `createMcpServer`**
  Satisfies: US-4, US-6
  Depends on: T1, T2
- [x] **T11 — Route `/mcp`** (POST stateless, 401/429/405) y exclusión en `proxy.ts`.
  Satisfies: US-1
  Depends on: T8, T10
- [x] **T12 — Tools de lectura y sistema** (`describe_system` generado desde schema, `get_dashboard`, `get_dollar_rate`, `*_list/get`, `team_list`, `chat_list`, `payments_totals_by_participant`, `project_files_list/get`).
  Satisfies: US-2, US-5, US-6
  Depends on: T10, T3–T5
- [x] **T13 — Tools de escritura**: clientes, proyectos (+participantes, estado), pagos (+reparto, cotización, estado, cuotas), chat, adjuntos; destructivas con `confirm`. **Sin tools de perfiles.**
  Satisfies: US-3, US-4, US-5, US-7
  Depends on: T12

## Crecimiento y verificación

- [x] **T14 — `coverage.ts` + `npm run mcp:check` + test de cobertura de actions** (cada función exportada de `actions.ts`/`file-actions.ts` y cada tabla tiene tool o exclusión justificada).
  Satisfies: US-6, US-7
  Depends on: T13
- [x] **T15 — Tests de MCP end-to-end**: cliente del SDK contra el handler (sin token → 401, token revocado, escritura queda en `audit_log`, borrado sin `confirm`, tools de perfil inexistentes).
  Satisfies: US-1, US-4, US-5
  Depends on: T13
- [x] **T16 — Documentación**: README (conectar Claude Code/Desktop, generar token), regla en `AGENTS.md` ("nueva funcionalidad ⇒ tools + `mcp:check`").
  Satisfies: US-6
  Depends on: T14

## Entrega (requiere tu OK explícito)

- [ ] **T17 — Prueba manual con Claude Code** apuntando a la base local.
  Depends on: T15
- [ ] **T18 — Deploy a producción** (`gestion-kei`): commit, migración aditiva en Turso, verificar `/mcp` en la URL real; entregar URL y pasos para que cada integrante genere su token.
  Depends on: T17
