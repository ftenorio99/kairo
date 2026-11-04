import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Saída `standalone` só no build da imagem Docker (ADR 0007): o `make e2e`
  // continua com `next build` + `next start` (ADR 0005).
  ...(process.env.KAIRO_STANDALONE === "1" && { output: "standalone" }),
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
