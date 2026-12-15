import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Issue #207 (CA13): o caminho de produção antigo saiu dos scripts de deploy e de instalação.
// Os dois recusam `prod` antes de qualquer SSH, root ou build, e apontam o app-publish do stoa.
const root = path.resolve(import.meta.dirname, "../../..");

function run(script: string) {
  return spawnSync("bash", [script, "prod"], { cwd: root, encoding: "utf8" });
}

describe("caminho de produção antigo (#207)", () => {
  it.each([
    ["scripts/deploy.sh", "app-publish kairo-prod deploy"],
    ["deploy/install.sh", "app-publish kairo-prod install"],
  ])("%s recusa prod e aponta o stoa", (script, hint) => {
    const result = run(script);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(hint);
  });
});
