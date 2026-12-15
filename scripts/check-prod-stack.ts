// Confere a pilha de produção (deploy/prod/) contra as regras do stoa (ADR 0021).
// Lê do stdin o `docker compose config --format json` com o perfil deploy; o texto do
// compose.yaml e o app.conf vêm dos arquivos. Uso: make prod-stack-check.
import { readFileSync } from "node:fs";
import { checkProdStack } from "@/lib/deploy/prod-stack";

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

async function main() {
  const errors = checkProdStack({
    composeText: readFileSync("deploy/prod/compose.yaml", "utf8"),
    config: JSON.parse(await readStdin()),
    appConf: readFileSync("deploy/prod/app.conf", "utf8"),
  });
  if (errors.length > 0) {
    console.error("A pilha de produção quebra as regras do stoa:");
    for (const error of errors) console.error(`- ${error}`);
    process.exit(1);
  }
  console.log("Pilha de produção de acordo com as regras do stoa.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
