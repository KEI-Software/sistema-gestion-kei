# Design: MCP de KEI Management Studio

**Status:** Approved
**Last updated:** 2026-12-13
**Requirements:** [requirements.md](./requirements.md) (aprobado, autenticación por tokens)

## Overview

Se agrega un endpoint `POST /mcp` (Streamable HTTP, stateless) en la misma app Next.js. Autentica con un token Bearer personal, y expone *tools* agrupadas por dominio. Para que la web y el MCP no dupliquen reglas de negocio, la lógica que hoy vive dentro de los server actions (`src/lib/actions.ts`) se extrae a una **capa de servicios** (`src/server/services/*`) que recibe datos ya tipados y un `actor`. Los server actions pasan a ser adaptadores finos (FormData → input → servicio → redirect/revalidate) y las tools MCP son otro adaptador (JSON → input → servicio).

## Architecture

```mermaid
graph LR
    C[Claude Code / Desktop] -- "POST /mcp + Bearer" --> R[route.ts]
    R --> A[auth: token → usuario]
    A --> S[MCP server stateless]
    S --> T[tools por dominio]
    T --> V[services]
    W[Páginas + server actions] --> V
    V --> D[(Turso / libSQL)]
    T --> L[audit_log]
```

Estructura de archivos nueva:

```
src/server/
  services/            clients.ts projects.ts payments.ts team.ts chat.ts dashboard.ts files.ts
  result.ts            tipo Result<T> = {ok:true,data} | {ok:false,error}
src/mcp/
  server.ts            createMcpServer(actor): registra todos los módulos
  auth.ts              verifica el token Bearer → actor
  audit.ts             envoltorio que registra cada tool de escritura
  tools/               clients.ts projects.ts payments.ts team.ts chat.ts system.ts
  coverage.ts          tabla → módulo de tools (o "excluida: motivo")
  define.ts            helper defineTool({name, description, input, kind:'read'|'write'|'destructive', run})
src/app/mcp/route.ts   handler POST/GET/DELETE
src/app/(app)/cuenta/  sección "Tokens de API" (crear / revocar)
scripts/mcp-check.ts   verifica coverage.ts contra schema.ts
tests/mcp/*.test.ts    node:test + tsx contra una base libSQL temporal
```

`src/proxy.ts`: se agrega `mcp` a las exclusiones del `matcher` (el endpoint maneja su propia auth y responde 401 JSON, no redirige a /login).

## Data model

```ts
export const apiTokens = sqliteTable("api_tokens", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),                 // "Notebook de Máximo"
  tokenHash: text("token_hash").notNull().unique(), // sha256 hex del token
  prefix: text("prefix").notNull(),             // primeros 8 caracteres para identificarlo en la UI
  lastUsedAt: integer("last_used_at", { mode: "timestamp" }),
  revokedAt: integer("revoked_at", { mode: "timestamp" }),
  ...timestamps,
});

export const auditLog = sqliteTable("audit_log", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
  tokenId: integer("token_id"),
  tool: text("tool").notNull(),
  args: text("args").notNull(),   // JSON, con campos sensibles removidos
  ok: integer("ok", { mode: "boolean" }).notNull(),
  error: text("error"),
  ...timestamps,
}, (t) => [index("audit_log_created_idx").on(t.createdAt)]);
```

Token: `kei_` + 32 bytes aleatorios en base64url (256 bits). Se guarda solo `sha256`; con esa entropía no hace falta bcrypt. Se muestra una vez al crearlo. Límite: 5 tokens activos por usuario.

## Interfaces / contracts

### Endpoint `POST /mcp`
- **Input:** JSON-RPC MCP; header `Authorization: Bearer kei_…`.
- **Output:** respuesta JSON del SDK (`enableJsonResponse`, sin sesión, sin SSE persistente). `GET`/`DELETE` → 405.
- **Errores:** sin/invalid token → `401 {"error":"unauthorized"}` + `WWW-Authenticate: Bearer`; demasiados fallos desde una IP → `429`.
- Rate limit: contador en memoria por instancia (ventana 10 min, 20 fallos). Es best-effort en serverless; la seguridad real es la entropía del token.

### Servicios
Firma común: `async function xxx(actor: Actor, input: TypedInput): Promise<Result<T>>`, con `Actor = {id, username, name}`. Los servicios **no** llaman a `redirect`, `revalidatePath` ni leen cookies. Validación con zod en el servicio (los esquemas de `actions.ts` se mueven ahí). Los errores de validación devuelven `{ok:false,error:"mensaje en español"}`.

### Tools (v1)

Convención de nombres: `<dominio>_<verbo>`. Kinds: `read` (readOnlyHint), `write`, `destructive` (destructiveHint + exige `confirm: true`).

| Dominio | Tools |
|---|---|
| system | `describe_system` (modelo, enums, convenciones, equipo), `get_dashboard` (mes opcional YYYY-MM), `get_dollar_rate` |
| clients | `clients_list`, `clients_get`, `clients_save` (id opcional = crear/editar), `clients_delete`* |
| projects | `projects_list` (estado, cliente), `projects_get` (con pagos, participantes, adjuntos), `projects_save`, `projects_set_status`, `projects_delete`* |
| payments | `payments_list` (proyecto, estado, moneda), `payments_get`, `payments_add`, `payments_update`, `payments_set_status`, `payments_create_installments`, `payments_totals_by_participant`, `payments_delete`* |
| team | `team_list` (solo lectura: los perfiles no se editan por MCP) |
| chat | `chat_list`, `chat_post`, `chat_delete_own`* |
| files | `project_files_list`, `project_files_upload` (base64, ≤2,5 MB, mismas reglas que la web), `project_files_get` (contenido base64 ≤2,5 MB), `project_files_delete`* |

`*` = destructive. Montos: la entrada acepta `amount` como string o número en unidades ("1500.50", igual que la web, vía `parseMoneyToCents`); la salida incluye `amountCents` y `amountFormatted`. Fechas siempre `YYYY-MM-DD`.

Todas las tools devuelven `content: [{type:"text", text: JSON}]`; los errores usan `isError: true` con el mensaje en español.

### `defineTool` y auditoría
`defineTool` envuelve `run`: valida con zod, si `kind !== 'read'` registra en `audit_log` (usuario, tool, args sin campos `password`/`token`, ok/error). Si `kind === 'destructive'` y `confirm !== true`, devuelve error que describe qué se borraría (cuenta de pagos/proyectos asociados por cascada).

## Key flows

```mermaid
sequenceDiagram
    participant C as Claude
    participant R as /mcp route
    participant A as mcp/auth
    participant T as tool
    participant S as service
    participant D as DB
    C->>R: tools/call payments_add + Bearer
    R->>A: sha256(token) → api_tokens
    A->>D: select token + user, update lastUsedAt
    A-->>R: actor (o 401)
    R->>T: run(input, actor)
    T->>S: addPayment(actor, input)
    S->>D: insert pago + reparto (+ cotización Ámbito si cobrado)
    S-->>T: Result
    T->>D: audit_log
    T-->>C: resultado
```

Refactor de acciones existentes (sin cambio de comportamiento): `saveClient`, `deleteClient`, `saveProject`, `deleteProject`, `addPayment*`, `updatePayment`, `createInstallments`, `setProjectStatus`, `setPaymentStatus`, `markPaymentCollected`, `deletePayment`, `uploadProjectFile`, `deleteProjectFile`, `postMessage`, `deleteMessage` delegan en los servicios. Los parseadores de FormData (`parsePaymentForm`, etc.) quedan en `actions.ts` y producen el input tipado.

## Trade-offs and alternatives considered

| Option | Pros | Cons | Chosen? |
|---|---|---|---|
| Servicios compartidos + adaptadores (web y MCP) | Una sola lógica; el MCP no se desfasa de la web | Requiere refactor de `actions.ts` (riesgo de regresión en la web) | **Yes** — mitigado con tests sobre los servicios y verificación manual de la web |
| MCP arma `FormData` y llama a los actions actuales | Cero refactor | Los actions usan `requireUser` por cookie y `redirect`; acoplamiento frágil | No |
| MCP escribe SQL propio (duplicar reglas) | Rápido | Dos implementaciones que divergen (cotización, reparto, validaciones) | No |
| Servidor MCP separado (otro servicio/stdio local) | Aislado | Cada integrante instala/configura algo; credenciales de DB repartidas | No |
| Tokens personales con hash | Simple, revocable, atribuible | No sirve como conector web de claude.ai (necesita OAuth) | **Yes** (decisión aprobada) |
| OAuth 2.1 | Conector web sin tokens | Mucho más alcance | No — v2 |
| Sesiones MCP con estado | Soporta SSE/notificaciones | No funciona bien en serverless | No — stateless |
| `confirm:true` en borrados | Simple y explícito | Claude podría enviarlo sin preguntar | **Yes** + `destructiveHint` (el cliente pide aprobación) |

## Requirement traceability

- **US-1**: `api_tokens`, UI en /cuenta, `mcp/auth.ts`, 401/429 en route.
- **US-2**: tools `*_list/get`, `get_dashboard` reutiliza `getDashboard` de `queries.ts`; salida con `amountFormatted` + `amountCents`.
- **US-3**: servicios con las validaciones/cotización/reparto/cuotas extraídos de `actions.ts`.
- **US-4**: `kind` + `confirm` + `audit_log` en `defineTool`.
- **US-5**: `team_list` (solo lectura), `chat_*` (actor = usuario del token); sin tool de perfiles.
- **US-7**: catálogo completo + `tests/mcp/coverage.test.ts`, que lista las funciones exportadas de `actions.ts`/`file-actions.ts` y exige tool equivalente o exclusión explícita en `coverage.ts` (login, register, logout, changePassword, saveProfile).
- **US-6**: `src/mcp/tools/<dominio>.ts` + `coverage.ts` + `npm run mcp:check` + regla en `AGENTS.md` + `describe_system` generado desde `schema.ts` (enums) para no desactualizarse.

## Open questions / risks

- **Regresión en la web por el refactor**: se mitiga extrayendo sin cambiar comportamiento, probando servicios con DB temporal y recorriendo la web en local antes de desplegar.
- **Dependencia nueva** `@modelcontextprotocol/sdk` (1.x): verificar que el transport web-standard corre en el runtime Node de Vercel.
- **Rate limit en memoria** es best-effort; aceptable por la entropía del token.
- **Migración en producción**: dos tablas nuevas, solo aditivas (`drizzle-kit push` en el build). Se despliega solo con tu OK.
- Un token da acceso completo a datos financieros: se avisa en la UI de creación.
