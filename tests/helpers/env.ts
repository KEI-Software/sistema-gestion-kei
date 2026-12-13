// Importar PRIMERO en cada test: apunta la base a un archivo temporal antes de que se cargue "@/db".
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "kei-test-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replace(/\\/g, "/")}`;
delete process.env.DATABASE_AUTH_TOKEN;
delete process.env.TURSO_DATABASE_URL;
delete process.env.TURSO_AUTH_TOKEN;
process.env.AUTH_SECRET ??= "test-secret-test-secret-test-secret-123456";
// Sin red: la cotización de Ámbito se simula en los tests que la necesitan.
