# Design: Clientes y leads

**Status:** Approved
**Last updated:** 2026-12-18
**Requirements:** [requirements.md](./requirements.md)

## Overview

Los leads siguen en la tabla `clients`, con tres columnas nuevas: tipo, etapa del lead y origen. Así, un lead ya puede tener proyectos (propuestas), notas y adjuntos, y al pasar a cliente no se mueve nada.

Para clasificar los registros que ya existen no hace falta un paso de migración. Si el tipo está vacío (`null`), el tipo efectivo se calcula en SQL con la regla de US-1. Cuando alguien cambia el tipo a mano, o el sistema lo convierte, queda guardado explícitamente. Los registros nuevos siempre se guardan con tipo explícito.

## Data model

```ts
// src/db/schema.ts — en clients (aditivo, entra con db:push)
export const CLIENT_KINDS = ["cliente", "lead"] as const;
export const LEAD_STAGES = ["nuevo", "contactado", "demo_enviada", "propuesta_enviada", "perdido"] as const;

kind: text("kind", { enum: CLIENT_KINDS }),                  // null = derivar (registros anteriores)
leadStage: text("lead_stage", { enum: LEAD_STAGES }).notNull().default("nuevo"),
leadSource: text("lead_source"),                              // origen del lead, texto libre
```

Tipo efectivo, en `src/lib/queries.ts`:

```sql
coalesce(clients.kind,
  case when exists(select 1 from projects where client_id = clients.id and status in ('en_curso','pausado','terminado'))
         or exists(select 1 from payments p join projects pr on pr.id = p.project_id where pr.client_id = clients.id and p.status = 'cobrado')
       then 'cliente' else 'lead' end)
```

## Interfaces / contracts

### Servicio `src/server/services/clients.ts`

- `saveClient` acepta `kind`, `leadStage` y `leadSource`. Al crear, `kind` es obligatorio en la web (cada botón manda el suyo) y vale `cliente` por defecto en MCP, para no romper a quien ya usa `clients_save`.
- `setLeadStage(actor, id, stage)` cambia la etapa desde la tarjeta o la ficha (con `StatusMenu`).
- `convertToClient(actor, id)` guarda `kind = 'cliente'`, sin tocar los proyectos ni los pagos.
- En `projects.ts`: `setProjectStatus` y `saveProject`, cuando el proyecto queda `en_curso`, ejecutan `convertToClient` sobre el registro dueño si es lead (US-3).

### Queries

- `listClients({ kind?, stage? })` devuelve además `kind` (efectivo), `leadStage` y `leadSource`. Los leads salen ordenados por etapa, con `perdido` al final.
- `countClientsByKind()` alimenta las pestañas.
- `listClientOptions()` devuelve también `kind`. El selector del proyecto muestra "Nombre (lead)".

### Web

- `/clientes?tipo=leads` usa `FilterTabs`: **Clientes (n)** y **Leads (n)**. Por defecto muestra Clientes.
- Botón principal según la pestaña: "+ Nuevo cliente" o "+ Nuevo lead". El segundo lleva a `/clientes/nuevo?tipo=lead`, que precarga el tipo.
- Tarjeta de lead: la misma tarjeta, con la etapa como badge (`StatusMenu`) y el origen. Los perdidos salen atenuados.
- Ficha del lead: subtítulo "Lead · etapa", `StatusMenu` de etapa, origen y botón **Pasar a cliente**.
- Formulario de alta y edición: un selector de tipo y, si es lead, la etapa y el origen.
- Actions nuevas: `setLeadStage` y `convertToClient`. `saveClient` lee los campos nuevos.

### MCP

| Tool | Cambio |
|---|---|
| `clients_list` | filtros `kind` y `leadStage`; devuelve `kind`, `leadStage` y `leadSource` |
| `clients_get` | devuelve `kind` (efectivo), `leadStage` y `leadSource` |
| `clients_save` | acepta `kind`, `leadStage` y `leadSource`; pasar `kind: "cliente"` convierte un lead en cliente |

Las acciones nuevas quedan cubiertas en `coverage.ts` así: `setLeadStage` y `convertToClient` → `clients_save`. `describe_system` explica clientes vs leads.

## Trade-offs and alternatives considered

| Opción | Pros | Contras | ¿Elegida? |
|---|---|---|---|
| Columnas en `clients` y tipo efectivo con `coalesce` | Nada que migrar; un lead puede tener propuestas; convertir es cambiar un campo | La regla de US-1 vive en una expresión SQL | Sí |
| Tabla `leads` aparte | Separación total | Convertir obliga a copiar datos; los proyectos tendrían que apuntar a dos tablas | No |
| Script de migración que complete `kind` | Todos los registros quedan con tipo explícito | Necesita un paso en el build (el último se sacó a propósito, ver commit d4d4fad) o correrlo a mano en producción | No |
| Etapa "ganado" dentro de las etapas | Un solo control | Ganar ya es "pasar a cliente": serían dos maneras de hacer lo mismo | No: alcanza con el botón "Pasar a cliente" |

## Requirement traceability

| Requisito | Dónde |
|---|---|
| US-1 | `kind` + tipo efectivo, botones de alta, selector en el formulario |
| US-2 | `leadStage`, `leadSource`, `setLeadStage`, badge en la tarjeta y la ficha |
| US-3 | `convertToClient`, conversión desde `setProjectStatus` y `saveProject` |
| US-4 | pestañas en `/clientes`, ficha del lead, `listClientOptions` con leads |
| US-5 | `clients_list`, `clients_get`, `clients_save` |
