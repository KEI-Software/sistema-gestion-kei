<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## MCP (Claude) — mantenelo al día

Este sistema se maneja también desde Claude por MCP (`src/mcp/`, endpoint `/mcp`). Al agregar o cambiar una funcionalidad:

1. Poné la lógica en `src/server/services/` (no en el server action ni en la tool).
2. Creá/actualizá la tool en `src/mcp/tools/<dominio>.ts` y registrala en `src/mcp/tools/index.ts`.
3. Declarala en `src/mcp/coverage.ts` y corré `npm run mcp:check` y `npm test`.

Excepciones deliberadas: perfiles del equipo, contraseñas y tokens no se exponen por MCP. Detalle en README.md y `specs/mcp-server/`.
