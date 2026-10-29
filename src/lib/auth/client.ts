import { createAuthClient } from "better-auth/react";

// Só em Client Components. O login passa por aqui (endpoint HTTP) para o
// rate limit do Better Auth valer.
export const authClient = createAuthClient();
