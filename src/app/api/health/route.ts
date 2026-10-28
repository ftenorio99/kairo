import { connection } from "next/server";
import { checkDatabase } from "@/db/health";

export async function GET() {
  // Com cacheComponents, sem isto a rota seria pré-renderizada no build.
  await connection();

  const ok = await checkDatabase();
  return Response.json(
    ok
      ? { status: "ok", database: "ok" }
      : { status: "error", database: "unavailable" },
    {
      status: ok ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
