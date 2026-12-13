# Requirements: MCP de KEI Management Studio

**Status:** Approved
**Last updated:** 2026-12-13

## Summary

Un servidor MCP remoto, alojado dentro de la misma app (Next.js en Vercel), que le permite a cada integrante del equipo KEI (los 3 actuales y los que se sumen) consultar y editar clientes, proyectos, pagos, equipo y chat desde Claude, con la misma base de datos y las mismas reglas que la web.

## Goals

- Que cualquier integrante conecte Claude con **una sola URL + un token personal** (sin instalar nada local).
- Que todo lo que se puede hacer en la web sobre clientes, proyectos, pagos, cuotas, equipo y chat se pueda hacer por MCP.
- Que cada acción quede atribuida a la persona real (`createdById`, autor del chat) y registrada en un log de auditoría.
- Que el MCP **crezca con el sistema**: agregar una funcionalidad nueva debe implicar agregar sus tools en un único lugar, con una convención clara y un chequeo automático que avise si falta.
- Que la web y el MCP compartan la misma lógica de negocio (una sola implementación, no dos).

## Non-goals

- No reemplaza la web ni su login.
- No se exponen contraseñas, hashes, `AUTH_SECRET`, `REGISTRATION_CODE` ni se puede crear/borrar usuarios ni cambiar contraseñas por MCP.
- No se editan por MCP los **perfiles ni datos de las personas del equipo** (nombre, cargo, email, teléfono, bio, color, usuario): el equipo se consulta, pero se cambia solo desde la web.
- No hay multi-tenant ni roles distintos: todo el equipo tiene el mismo nivel de acceso, como en la web.
- OAuth (login de claude.ai con usuario/contraseña) queda fuera de v1; ver Open questions.

## User stories

### US-1: Conectarme desde Claude

As a integrante del equipo, I want generar un token personal y conectarlo a Claude con la URL del MCP, so that puedo operar el sistema sin abrir la web.

- WHEN el usuario logueado entra a "Mi cuenta" y crea un token THE SYSTEM SHALL mostrarlo una única vez y guardar solo su hash.
- WHEN el usuario revoca un token THE SYSTEM SHALL rechazarlo desde ese momento.
- IF una request al MCP no trae un token válido THEN THE SYSTEM SHALL responder 401 sin revelar datos.
- IF un token pertenece a un usuario que ya no existe THEN THE SYSTEM SHALL rechazarlo.
- THE SYSTEM SHALL limitar la tasa de intentos fallidos por IP.

### US-2: Consultar el negocio

As a integrante, I want preguntarle a Claude por clientes, proyectos, pagos, saldos y el resumen, so that obtengo respuestas sin navegar la web.

- WHEN se llama a una tool de lectura THE SYSTEM SHALL devolver datos con montos legibles (moneda + valor) y también `cents` crudos.
- WHEN se consulta el resumen THE SYSTEM SHALL devolver los mismos números que el Resumen de la web (cobrado del mes, saldo por cobrar por moneda, vencidos).
- THE SYSTEM SHALL permitir filtrar proyectos por estado/cliente y pagos por proyecto/estado/moneda.
- IF un id no existe THEN THE SYSTEM SHALL devolver un error claro, no una excepción.

### US-3: Editar clientes, proyectos y pagos

As a integrante, I want crear y modificar registros hablando con Claude, so that cargo datos más rápido.

- WHEN se crea/edita un cliente, proyecto o pago THE SYSTEM SHALL aplicar las mismas validaciones que la web (montos, fechas YYYY-MM-DD, estados, monedas, participantes).
- WHEN un pago pasa a *cobrado* THE SYSTEM SHALL guardar el dólar oficial del momento, igual que la web.
- WHEN se crean cuotas THE SYSTEM SHALL generarlas con la misma lógica que el planificador de cuotas.
- WHEN se reparte un pago entre participantes THE SYSTEM SHALL validar que las partes sumen el total.
- IF una tool recibe datos inválidos THEN THE SYSTEM SHALL devolver el mensaje de validación en español y no modificar nada.

### US-4: Protección de acciones destructivas

As a equipo, I want que borrar sea deliberado, so that un error de Claude no destruya datos de cobros.

- WHEN una tool borra (cliente, proyecto, pago, mensaje, archivo) THE SYSTEM SHALL exigir `confirm: true` y describir en el error qué se borraría si falta.
- THE SYSTEM SHALL marcar las tools destructivas con la anotación MCP `destructiveHint` y las de solo lectura con `readOnlyHint`.
- WHEN se ejecuta cualquier tool de escritura THE SYSTEM SHALL registrar usuario, tool, argumentos (sin secretos), resultado y fecha en una tabla de auditoría.

### US-5: Equipo y chat

As a integrante, I want leer y publicar en el canal del equipo y editar perfiles, so that coordino desde Claude.

- WHEN se publica un mensaje THE SYSTEM SHALL asignarlo al usuario del token.
- THE SYSTEM SHALL permitir listar el equipo (solo lectura) y SHALL NOT exponer ninguna tool que modifique perfiles.

### US-7: Control total del resto del sistema

As a integrante, I want hacer por MCP todo lo que hago en la web salvo editar perfiles del equipo, so that manejo el sistema entero desde Claude.

- THE SYSTEM SHALL ofrecer tools de crear, leer, editar y borrar para clientes, proyectos (incluye participantes), pagos (incluye reparto y cotización manual), cuotas, adjuntos de proyecto y mensajes propios del chat.
- WHEN se sube un adjunto THE SYSTEM SHALL aceptarlo en base64 (máx. 2,5 MB, mismos tipos y reglas que la web) y guardarlo en Vercel Blob privado.
- WHEN se pide un adjunto THE SYSTEM SHALL devolver su contenido en base64 si pesa hasta 2,5 MB.
- THE SYSTEM SHALL tener un test que recorra las funciones exportadas de `actions.ts` y `file-actions.ts` y exija una tool equivalente, salvo las excluidas explícitamente (login, registro, logout, contraseña, perfiles).

### US-6: Crecer con el sistema

As a desarrollador del equipo, I want agregar tools sin tocar el núcleo del servidor, so that el MCP no quede desactualizado.

- THE SYSTEM SHALL organizar las tools por dominio (clients, projects, payments, team, …), cada módulo registra sus tools en un registro central.
- THE SYSTEM SHALL tener la lógica de negocio en una capa de servicios compartida entre server actions y MCP.
- THE SYSTEM SHALL incluir un script `npm run mcp:check` que falle si una tabla del schema no tiene tools asociadas ni está marcada explícitamente como excluida.
- THE SYSTEM SHALL documentar en `AGENTS.md`/README la regla: "nueva funcionalidad ⇒ nuevas tools + test".
- THE SYSTEM SHALL exponer un recurso/tool `describe_system` con el modelo de datos, enums y convenciones, así Claude entiende el dominio sin adivinar.

## Constraints

- Mismo repo, mismo despliegue Vercel (`gestion-kei`), misma base Turso; endpoint `POST /mcp` (Streamable HTTP, stateless, compatible con funciones serverless).
- SDK oficial `@modelcontextprotocol/sdk` + `zod` (ya en el proyecto).
- `src/proxy.ts` hoy redirige a /login todo lo que no tenga cookie: `/mcp` debe quedar excluido y manejar su propia autenticación Bearer.
- Una tabla nueva (`api_tokens`) y otra de auditoría (`audit_log`): migración vía `drizzle-kit push` (ya corre en el build).
- Los datos incluyen información financiera de clientes: el token equivale a una sesión completa; se comunica al equipo que debe tratarse como contraseña.
- Next.js 16 con cambios de API: consultar `node_modules/next/dist/docs/` antes de escribir route handlers.

## Open questions

1. **Autenticación en claude.ai web**: los conectores personalizados de claude.ai solo aceptan OAuth; con token Bearer funciona en **Claude Code** y **Claude Desktop** (vía `claude mcp add --header` / config), no como conector web. ¿Alcanza v1 con tokens (recomendado: rápido y simple) o querés OAuth ya (agrega ~1 fase: login con usuario/contraseña existente como pantalla de autorización)?
2. **Deploy**: ¿puedo desplegar a producción en Vercel (`gestion-kei`) cuando esté probado y aplicar la migración en la Turso de producción? Por defecto probaré todo local y desplegaré solo con tu OK.
3. Resuelto: todo editable salvo perfiles y datos del equipo.
