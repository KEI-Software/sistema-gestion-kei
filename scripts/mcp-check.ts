import { checkCoverage } from "../src/mcp/check";
import { allTools } from "../src/mcp/tools";

const problems = checkCoverage();
if (problems.length) {
  console.error(`mcp:check — ${problems.length} problema(s):\n` + problems.map((p) => `  ✗ ${p}`).join("\n"));
  process.exit(1);
}
console.log(`mcp:check OK — ${allTools.length} tools cubren todas las acciones y tablas del sistema.`);
