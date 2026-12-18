# Logo de clientes y banner con su color (spec mínimo)

Pedido directo del equipo, un "chiche" visual: spec corto a propósito.

## Alcance
- Cada cliente o lead puede tener una **foto de perfil / logo** (PNG, JPEG o WebP, hasta 2 MB). Se muestra en el avatar de la tarjeta y de la ficha en lugar de las iniciales.
- El **banner** de la tarjeta y de la ficha deja de usar un color al azar: toma el **color principal del logo** y lo muestra difuminado (degradé del color más el logo ampliado y desenfocado detrás).
- El color se detecta solo al elegir la imagen (en el navegador, con un canvas), y se puede ajustar a mano con un selector de color antes de guardar.
- Sin logo ni color guardado, todo queda como hoy: iniciales y el color derivado del nombre.
- Se puede quitar el logo; el color elegido queda hasta que se cambie.

## Criterios (EARS)
- WHEN se sube una imagen válida THE SYSTEM SHALL guardarla en Blob privado, reemplazar la anterior y mostrarla en el avatar.
- WHEN se elige una imagen THE SYSTEM SHALL proponer como color del banner el color dominante del logo (ignorando transparencias, blancos, negros y grises).
- IF el archivo no es PNG/JPEG/WebP o pesa más de 2 MB THEN THE SYSTEM SHALL mostrar el error y no guardar.
- IF el color no es un hex `#rrggbb` THEN THE SYSTEM SHALL rechazarlo.
- THE SYSTEM SHALL servir el logo solo a usuarios con sesión (`/clientes/[id]/logo`).
- THE SYSTEM SHALL exponer por MCP: `clients_logo_upload` (base64 + color opcional), `clients_logo_delete` (pide `confirm: true`), y `brandColor` en `clients_save`/`clients_get`/`clients_list`.

## Diseño
- `clients`: columnas aditivas `logo_pathname`, `logo_content_type`, `brand_color`.
- Lógica en `src/server/services/clients.ts` (`uploadClientLogo`, `deleteClientLogo`, validación de `brandColor`).
- Detección del color: `src/lib/dominant-color.ts` (navegador). Por MCP no se detecta: se manda `color` o se queda el que había.
- Vista: `ClientBanner` (degradé + logo desenfocado) y `Avatar` con `src`.
- SVG no se acepta: servido desde el mismo dominio podría ejecutar scripts.
