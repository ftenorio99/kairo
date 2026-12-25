import { createServer } from "node:http";

// API da Claude simulada para o e2e (SPEC-74): o app aponta CLAUDE_BASE_URL para cá, e
// nenhum teste chama a API real nem gasta. As respostas são fixas, pela frase:
// - "<título> amanhã <h>h" → evento no dia seguinte a "Hoje", à hora <h>;
// - com "falha-simulada" → HTTP 500;
// - qualquer outra → tarefa sem data, com a própria frase como título (testes da F13).
// Os tokens são sempre 0, para os testes nunca chegarem ao teto.

const PORT = Number(process.env.CLAUDE_MOCK_PORT ?? 3101);
export const MOCK_API_KEY = "e2e";

type Message = { role: string; content: string };

function nextDay(date: string) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + 1);
  return value.toISOString().slice(0, 10);
}

function interpret(content: string) {
  const today = /Hoje: (\d{4}-\d{2}-\d{2})/.exec(content)?.[1] ?? "2099-01-01";
  const phrase = /Frase: ([\s\S]*)$/.exec(content)?.[1]?.trim() ?? "";
  if (phrase.includes("falha-simulada")) return null;

  const event = /^(.+) amanhã (\d{1,2})h$/i.exec(phrase);
  if (event) {
    const title = event[1].charAt(0).toUpperCase() + event[1].slice(1);
    return {
      kind: "event",
      title,
      date: nextDay(today),
      time: `${event[2].padStart(2, "0")}:00`,
    };
  }
  return { kind: "task", title: phrase, date: null, time: null };
}

const server = createServer((request, response) => {
  if (request.method !== "POST" || request.url !== "/v1/messages") {
    response.writeHead(404).end();
    return;
  }
  if (request.headers.authorization !== `Bearer ${MOCK_API_KEY}`) {
    response.writeHead(401).end();
    return;
  }

  let raw = "";
  request.on("data", (chunk) => (raw += chunk));
  request.on("end", () => {
    const body = JSON.parse(raw) as { messages: Message[] };
    const user = body.messages.find((message) => message.role === "user");
    const result = interpret(user?.content ?? "");
    if (!result) {
      response.writeHead(500, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: { message: "falha simulada" } }));
      return;
    }
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(
      JSON.stringify({
        type: "message",
        role: "assistant",
        content: [{ type: "text", text: JSON.stringify(result) }],
        stop_reason: "end_turn",
        usage: { input_tokens: 0, output_tokens: 0 },
      }),
    );
  });
});

server.listen(PORT);
