import { toNextJsHandler } from "better-auth/next-js";

import { getAuth } from "@/lib/auth";

// A instância é criada na requisição, não na importação, para o build
// funcionar sem as variáveis de ambiente.
export const { GET, POST } = toNextJsHandler((request) =>
  getAuth().handler(request),
);
