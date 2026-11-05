// Lê do stdin o `docker logs --timestamps` do app e imprime os erros agrupados.
// Uso: make homolog-logs [SINCE=24h] (o alvo passa o log por aqui).
import { formatGroups, groupErrors } from "@/lib/log/group-errors";

function readSince(argv: string[]): string {
  const index = argv.indexOf("--since");
  return index >= 0 && argv[index + 1] ? argv[index + 1] : "24h";
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

async function main() {
  const input = await readStdin();
  console.log(
    formatGroups(groupErrors(input.split("\n")), readSince(process.argv)),
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
