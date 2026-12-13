import "./helpers/env";
import { describe, it } from "node:test";
import assert from "node:assert/strict";

describe("cobertura del MCP", () => {
  it("cada acción de la web y cada tabla tiene tool o exclusión explícita", async () => {
    const { checkCoverage } = await import("@/mcp/check");
    assert.deepEqual(checkCoverage(), []);
  });
  it("detecta una acción nueva sin tool", async () => {
    const { ACTION_COVERAGE } = await import("@/mcp/coverage");
    const { checkCoverage } = await import("@/mcp/check");
    const saved = ACTION_COVERAGE.saveClient;
    delete ACTION_COVERAGE.saveClient;
    try {
      assert.ok(checkCoverage().some((p) => p.includes("saveClient")));
    } finally {
      ACTION_COVERAGE.saveClient = saved;
    }
  });
});
