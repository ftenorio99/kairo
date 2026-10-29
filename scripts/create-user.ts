// Cria o usuário único do kairo ou redefine a senha dele.
// Uso: make user-create EMAIL=<e-mail> [NAME=<nome>]
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

import { createOrResetUser } from "@/lib/auth/create-user";

// Lê as linhas do terminal sem mostrar o que é digitado: a saída do readline
// fica muda e só as perguntas são escritas. O iterador guarda as linhas que
// chegam juntas (entrada por pipe), para nenhuma se perder.
function createHiddenPrompt() {
  const silent = new Writable({
    write: (_chunk, _encoding, callback) => callback(),
  });
  const rl = createInterface({
    input: process.stdin,
    output: silent,
    terminal: true,
  });
  const lines = rl[Symbol.asyncIterator]();

  return {
    async ask(question: string): Promise<string> {
      process.stdout.write(question);
      const { value, done } = await lines.next();
      process.stdout.write("\n");
      if (done) throw new Error("Entrada encerrada antes da senha.");
      return value;
    },
    close: () => rl.close(),
  };
}

async function main() {
  const email = process.env.EMAIL;
  if (!email)
    throw new Error("Informe o e-mail: make user-create EMAIL=<e-mail>");

  const prompt = createHiddenPrompt();
  const password = await prompt.ask("Senha: ");
  const confirmation = await prompt.ask("Repita a senha: ");
  prompt.close();
  if (password !== confirmation) throw new Error("As senhas não conferem.");

  const { created } = await createOrResetUser({
    email,
    name: process.env.NAME,
    password,
  });
  console.log(
    created
      ? `Usuário ${email} criado.`
      : `Senha de ${email} redefinida; as sessões abertas foram encerradas.`,
  );
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
