/**
 * Genera .env.local con un AUTH_SECRET aleatorio y 3 usuarios con contraseñas aleatorias.
 * No pisa un .env.local existente.  Uso: npm run setup
 */
import { existsSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

const path = ".env.local";
if (existsSync(path)) {
  console.log(".env.local ya existe, no se modifica.");
  process.exit(0);
}

const pass = () => randomBytes(12).toString("base64url");
const users = [
  ["ramiro", "Ramiro"],
  ["socio2", "Socio 2"],
  ["socio3", "Socio 3"],
]
  .map(([u, n]) => `${u}|${n}|${pass()}`)
  .join(",");

writeFileSync(
  path,
  `# Base de datos (archivo local en desarrollo; en producción una URL libsql:// de Turso)
DATABASE_URL=file:./data/kei.db
# DATABASE_AUTH_TOKEN=

# Clave para firmar las sesiones. No la compartas.
AUTH_SECRET=${randomBytes(32).toString("base64url")}

# Código que hay que ingresar para crear una cuenta en /registro. Compartilo solo con el equipo.
REGISTRATION_CODE=KEI-${randomBytes(6).toString("base64url")}

# Usuarios iniciales: usuario|Nombre visible|contraseña, separados por coma.
# Solo se usan al correr "npm run db:seed" (crea los que no existan).
# Cada uno puede cambiar su contraseña después desde "Mi cuenta".
KEI_USERS=${users}
`,
);
console.log("Creado .env.local con 3 usuarios y contraseñas aleatorias.");
