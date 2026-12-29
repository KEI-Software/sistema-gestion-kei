/**
 * Prepara el proyecto en las sesiones de Claude Code en la nube, que arrancan de un clon limpio.
 * Lo llama el hook SessionStart de .claude/settings.json. Fuera de la nube no hace nada.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

if (process.env.CLAUDE_CODE_REMOTE !== "true") process.exit(0);

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);

function run(command) {
  // La salida del hook entra en el contexto de Claude: solo se muestra si algo falla.
  const r = spawnSync(command, { shell: true, encoding: "utf8", env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" } });
  if (r.status !== 0) {
    console.log(`Falló "${command}" al preparar la nube:\n${`${r.stdout ?? ""}${r.stderr ?? ""}`.slice(-3000)}`);
    process.exit(1);
  }
}

// Instala solo si cambió el lockfile, para que retomar una sesión sea rápido.
const lock = createHash("sha256").update(readFileSync("package-lock.json")).digest("hex");
const mark = join("node_modules", ".cloud-setup");
if (!existsSync(mark) || readFileSync(mark, "utf8") !== lock) {
  run("npm ci --no-audit --no-fund");
  writeFileSync(mark, lock);
}

// Con una base definida en el entorno no se toca nada: podría ser la de producción.
if (process.env.DATABASE_URL || process.env.TURSO_DATABASE_URL) {
  console.log("Dependencias listas. Hay una base configurada en el entorno: no se crearon tablas ni usuarios. Confirmá con la persona antes de escribir en ella, puede ser producción.");
  process.exit(0);
}

run("npm run setup");
if (!existsSync("data/kei.db")) {
  run("npm run db:push");
  run("npm run db:seed");
}
console.log("Entorno de la nube listo: dependencias, .env.local y base local de prueba (sin datos reales, se pierde con el entorno). Antes de pushear: npm run verify. Un push a main despliega a producción.");
