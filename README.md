# KEI Management Studio

Sistema interno de KEI Software para gestionar **clientes** (con su contacto), **proyectos** y **pagos**.
Cada integrante del equipo crea su propia cuenta en `/registro` con el **código de acceso** del equipo.

## Stack

- Next.js 16 (App Router, Server Actions) + TypeScript + Tailwind CSS 4
- Drizzle ORM + SQLite/libSQL (archivo local en desarrollo, [Turso](https://turso.tech) en producción)
- Login propio: contraseñas con bcrypt, sesión en cookie httpOnly firmada (JWT con `jose`)

## Primeros pasos

```bash
npm install
npm run setup     # crea .env.local con AUTH_SECRET y 3 usuarios con contraseñas aleatorias
npm run db:push   # crea las tablas en data/kei.db
npm run db:seed   # crea los 3 usuarios definidos en KEI_USERS
npm run dev       # http://localhost:3000
```

### Cuentas

- **Crear cuenta**: desde el login → "Crear cuenta" (`/registro`). Pide nombre, usuario, contraseña
  y el código de acceso (`REGISTRATION_CODE`). Si ya te cargaron como participante (`npm run participant:add`), elegite en el selector
  "¿Quién sos?" para activar esa cuenta y conservar tus proyectos y pagos; así no se crean duplicados. Sin ese código nadie puede registrarse, porque la app es pública
  y muestra datos de clientes y pagos. Si `REGISTRATION_CODE` no está definido, el registro queda deshabilitado.
- Para cambiar el código, cambiá `REGISTRATION_CODE` (en `.env.local` o en Vercel) y volvé a desplegar.
  Las cuentas ya creadas siguen funcionando.
- `KEI_USERS` + `npm run db:seed` es opcional: crea usuarios iniciales de una vez (formato `usuario|Nombre|contraseña`).

`.env.local` **no se sube a git**.

## Funcionalidades

- **Resumen**: clientes, proyectos en curso, propuestas, cobrado del mes y saldo por cobrar (por moneda),
  pagos pendientes (vencidos en rojo) y últimos cobros.
- **Clientes**: datos de contacto (persona, email, teléfono con link a WhatsApp, web, ubicación, notas) y sus proyectos.
- **Proyectos**: estado (propuesta / en curso / pausado / terminado / cancelado), responsable, moneda (USD/ARS),
  presupuesto, fechas, alcance y avance de cobro.
- **Equipo**: los 3 perfiles de KEI (nombre, usuario, cargo, email, teléfono, "sobre mí" y color de avatar),
  editables por cualquiera del equipo, y un **canal de chat** interno (se actualiza solo cada pocos segundos).
  El equipo es fijo (`TEAM_SIZE = 3` en `src/db/schema.ts`): cuando ya hay 3 cuentas, `/registro` no crea más
  (sí deja activar a un participante cargado de antemano). Para cambiar el tamaño del equipo, tocá esa constante.
- **Dólar al cobrar**: cuando un pago pasa a *cobrado* (al registrarlo, al marcarlo o al editarlo) se guarda el **dólar
  oficial venta** de [Ámbito](https://www.ambito.com/contenidos/dolar.html) de ese momento, fijo en el pago, y se muestra
  el equivalente (USD ↔ ARS). En Editar se puede escribir la cotización a mano (si Ámbito no responde se usa dolarapi.com como respaldo, y si
  fallan las dos el cobro se registra igual y queda "Sin cotización"). Al volver a pendiente se borra. Código: `src/lib/dollar.ts`.
- **Pagos**: se registran desde cada proyecto, como *cobrado* o *pendiente* (cuotas a cobrar). Listado general con filtros.
- **Gastos**: pestaña única y minimalista, con alta inline y vista por mes: gastos, cobrado y resultado por moneda (sin mezclar USD y ARS).

## MCP: manejar el sistema desde Claude

El sistema expone un servidor MCP en `/mcp` (Streamable HTTP, sin sesión). Cada integrante se conecta con un **token personal**; todo lo que haga queda a su nombre.

1. Entrá a **Mi cuenta → Conectar Claude (MCP)** y creá un token (se muestra una sola vez; tratalo como una contraseña).
2. **Claude Code**: pegá el comando que te muestra la pantalla, o:
   ```bash
   claude mcp add --transport http kei https://<tu-dominio>/mcp --header "Authorization: Bearer kei_..."
   ```
   **Claude Desktop** u otros clientes: URL `https://<tu-dominio>/mcp` + header `Authorization: Bearer kei_...`
   (los conectores web de claude.ai piden OAuth, que todavía no está implementado).
3. Pedile a Claude que corra `describe_system`: explica el modelo, los valores válidos y las tools.

Qué se puede hacer: ver el resumen y el dólar; crear/editar/borrar clientes, proyectos (con participantes), pagos (con reparto y cotización), cuotas, gastos, adjuntos (hasta 2,5 MB) y mensajes propios del chat; consultar el equipo.
**No** se pueden editar perfiles ni datos de las personas del equipo, contraseñas ni tokens (solo desde la web).

Seguridad: los borrados piden `confirm: true` y explican qué se perdería; cada escritura queda en la tabla `audit_log` (quién, qué tool, argumentos sin secretos); los tokens se guardan hasheados y se revocan desde Mi cuenta.

### Cómo se mantiene al día (leer antes de tocar el sistema)

- La lógica de negocio vive en `src/server/services/`; las server actions (web) y las tools MCP (`src/mcp/tools/`) son adaptadores sobre los mismos servicios. **No pongas reglas de negocio en un action ni en una tool.**
- **Regla del equipo: nueva funcionalidad ⇒ nuevas tools + test.** Si agregás una acción en `src/lib/actions.ts`/`file-actions.ts` o una tabla en `src/db/schema.ts`, creá su tool en `src/mcp/tools/<dominio>.ts`, registrala en `src/mcp/tools/index.ts` y declarala en `src/mcp/coverage.ts` (o marcala como excluida con el motivo).
- `npm run mcp:check` falla si algo quedó sin cubrir (también lo hace `npm test`). `describe_system` se genera del schema, así que se actualiza solo.
- Specs de diseño: `specs/mcp-server/`.

## Scripts

| Script | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` / `start` | Build y servidor de producción |
| `npm run db:push` | Aplica el esquema (`src/db/schema.ts`) a la base |
| `npm run db:seed` | Crea los usuarios de `KEI_USERS` |
| `npm run user:merge -- <sobra> <queda> [--apply]` | Une dos usuarios duplicados (simula primero; con `--apply` ejecuta) |
| `npm test` | Tests de servicios y del MCP (base temporal) |
| `npm run mcp:check` | Verifica que todo el sistema tenga tools MCP |
| `npm run verify` | Lo mismo que corre el CI: tipos, lint, tests y cobertura del MCP |
| `npm run db:studio` | Abre Drizzle Studio para ver/editar la base |

## CI

Cada push y cada pull request corren `.github/workflows/ci.yml` en GitHub Actions: tipos, lint, tests (servicios, consultas y las 31 tools del MCP contra una base temporal), cobertura del MCP y `next build`. No usan servicios reales. Antes de pushear alcanza con correr `npm run verify`.

## Trabajar desde la nube (Claude Code)

En [claude.ai/code](https://claude.ai/code) elegí este repo y empezá una sesión. El hook de `.claude/settings.json` corre
`scripts/cloud-setup.mjs`, que instala dependencias, genera un `.env.local` y crea una base local con usuarios de prueba.
En tu compu ese script no hace nada.

- **No hace falta cargar claves.** La base de la nube arranca vacía y se pierde con el entorno; los datos reales siguen en Turso.
- **No cargues las variables de Turso** en el entorno, salvo que quieras trabajar sobre los datos de producción.
- Los cambios se conservan solo si se suben a una rama. Un push a `main` despliega a producción.

## Estructura

```
src/
  app/login/            pantalla de login
  app/(app)/            páginas protegidas (resumen, clientes, proyectos, pagos, gastos, equipo, cuenta)
  components/           UI compartida
  db/schema.ts          tablas: users, clients, projects, payments, team_messages, api_tokens, audit_log…
  lib/actions.ts        server actions (login, CRUD)
  lib/queries.ts        consultas
  server/services/      lógica de negocio compartida (web + MCP)
  mcp/                  servidor MCP: tools por dominio, auth por token, auditoría, cobertura
  app/mcp/route.ts      endpoint POST /mcp
  lib/auth.ts           sesión y requireUser()
  proxy.ts              redirige a /login si no hay sesión
scripts/                setup de .env.local y seed de usuarios
```

## Producción

Desplegado en Vercel (proyecto `gestion-kei`) con una base Turso creada desde el Vercel Marketplace.
La integración define `TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN` (el código también acepta
`DATABASE_URL` / `DATABASE_AUTH_TOKEN`). Además hay que tener `AUTH_SECRET` y `REGISTRATION_CODE` en Vercel.

Para cambiar el esquema en producción: bajar las variables con
`vercel env pull .vercel/.env.production.local --environment production` y correr
`npx tsx --env-file=.vercel/.env.production.local node_modules/drizzle-kit/bin.cjs push`.
Borrar ese archivo después.
