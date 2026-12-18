# Requirements: Clientes y leads

**Status:** Approved
**Last updated:** 2026-12-18

## Summary

Hoy la pestaña **Clientes** mezcla a quienes ya contrataron con contactos que todavía son oportunidades (por ejemplo Deutsch, con 0 proyectos, o los que solo tienen una propuesta). Esta funcionalidad separa **clientes** de **leads**: los leads se siguen hasta que cierran (y pasan a cliente) o se pierden.

## Goals

- Distinguir de un vistazo quién es cliente y quién es lead, en la web y por MCP.
- Seguir cada lead por etapa, para saber en qué está cada oportunidad.
- Pasar un lead a cliente sin volver a cargar sus datos (proyectos, notas y contacto se conservan).

## Non-goals

- Un CRM completo: recordatorios, historial de interacciones, mails automáticos o puntaje de leads.
- Importar leads desde formularios web, WhatsApp u otras fuentes.
- Cambiar cómo funcionan los proyectos y los pagos.

## User stories

### US-1: Marcar cada contacto como lead o cliente

Como integrante del equipo, quiero que cada registro diga si es lead o cliente, para no mezclar oportunidades con clientes reales.

**Acceptance criteria:**

- THE SYSTEM SHALL guardar en cada registro un tipo: `lead` o `cliente`.
- WHEN se da de alta un registro desde "+ Nuevo lead" THE SYSTEM SHALL crearlo como lead; WHEN se da de alta desde "+ Nuevo cliente" THE SYSTEM SHALL crearlo como cliente.
- WHEN se aplica el cambio por primera vez THE SYSTEM SHALL marcar como cliente a los registros que tengan al menos un proyecto en curso, pausado o terminado, o algún pago cobrado, y como lead a los demás.
- THE SYSTEM SHALL permitir cambiar el tipo a mano desde la ficha y desde la edición.

### US-2: Etapas del lead

Como integrante del equipo, quiero ver en qué etapa está cada lead, para priorizar el seguimiento.

**Acceptance criteria:**

- WHILE un registro es lead THE SYSTEM SHALL tener una etapa: `nuevo`, `contactado`, `propuesta enviada` o `perdido`.
- THE SYSTEM SHALL permitir cambiar la etapa desde la tarjeta y la ficha del lead, igual que el estado de un proyecto.
- THE SYSTEM SHALL guardar opcionalmente de dónde vino el lead (texto libre, por ejemplo "referido de Cela" o "Instagram").

### US-3: Lead que cierra pasa a cliente

Como integrante del equipo, quiero que un lead se convierta en cliente cuando cierra, sin perder nada.

**Acceptance criteria:**

- WHEN se marca un lead como "ganado" (o se cambia el tipo a cliente) THE SYSTEM SHALL convertirlo en cliente y conservar sus datos, proyectos, pagos y adjuntos.
- WHEN un proyecto de un lead pasa a "en curso" THE SYSTEM SHALL convertir ese lead en cliente automáticamente.

### US-4: Pantalla separada

Como integrante del equipo, quiero ver clientes y leads por separado, para que la lista de clientes muestre solo a quienes contrataron.

**Acceptance criteria:**

- THE SYSTEM SHALL mostrar en la pestaña Clientes dos vistas, **Clientes** y **Leads**, con su cantidad, y por defecto **Clientes**.
- THE SYSTEM SHALL mostrar en la vista Leads la etapa y el origen de cada lead, y SHALL dejar los leads `perdido` al final o atenuados.
- WHERE el registro es lead THE SYSTEM SHALL mostrar en su ficha la etapa, el origen y un botón "Pasar a cliente".
- THE SYSTEM SHALL permitir elegir un lead (no solo clientes) al crear un proyecto, para cargarle una propuesta.

### US-5: Manejo por MCP

Como integrante del equipo que usa Claude, quiero cargar y seguir leads desde Claude.

**Acceptance criteria:**

- THE SYSTEM SHALL aceptar en `clients_save` el tipo, la etapa y el origen, y SHALL filtrar `clients_list` por tipo y etapa.
- THE SYSTEM SHALL mostrar el tipo, la etapa y el origen en `clients_list` y `clients_get`.

## Constraints

- Mismo registro y misma tabla (`clients`), con columnas nuevas y aditivas; sin mover datos a otra tabla.
- La lógica va en `src/server/services/clients.ts` y lo de MCP en `src/mcp/tools/clients.ts` y `coverage.ts` (ver AGENTS.md).

## Open questions

Resueltas (2026-12-18, aprobado con las propuestas por defecto):
- Etapas: nuevo, contactado, propuesta enviada, perdido.
- Primera clasificación: cliente si tiene un proyecto en curso, pausado o terminado, o un pago cobrado; si no, lead.
- Sí a la conversión automática cuando un proyecto del lead pasa a "en curso".
