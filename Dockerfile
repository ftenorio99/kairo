# Imagem do kairo para os ambientes no Hetzner (ADR 0007).
# O estágio `builder` roda na plataforma de quem gera a imagem ($BUILDPLATFORM);
# o `runner` só copia arquivos, então gerar para linux/arm64 numa máquina x86
# não precisa de emulação.

FROM --platform=$BUILDPLATFORM node:26-alpine AS builder
WORKDIR /app
RUN npm install -g corepack && corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
ENV NEXT_TELEMETRY_DISABLED=1 KAIRO_STANDALONE=1
RUN pnpm build

# Scripts de manutenção empacotados em JS puro: a imagem final não tem o
# node_modules completo nem o tsx.
RUN pnpm exec esbuild scripts/migrate.ts scripts/create-user.ts \
      --bundle --platform=node --format=esm --target=node26 \
      --outdir=tools --out-extension:.js=.mjs \
      --banner:js="import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);"

FROM node:26-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000

COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
# Manifesto, service worker e ícones do PWA: a saída standalone não copia o public/ (ADR 0009).
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/drizzle ./drizzle
COPY --from=builder --chown=node:node /app/tools ./tools

USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "server.js"]
