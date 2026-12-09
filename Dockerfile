FROM node:22-bookworm-slim AS base
ARG APT_MIRROR=
ENV TZ=Asia/Shanghai
RUN if [ -n "$APT_MIRROR" ]; then \
    for f in /etc/apt/sources.list.d/debian.sources /etc/apt/sources.list; do \
      if [ -f "$f" ]; then \
        sed -i -E "s|https?://(deb|security)[.]debian[.]org|${APT_MIRROR}|g" "$f"; \
      fi; \
    done; \
  fi \
  && apt-get update && apt-get install -y --no-install-recommends tzdata ca-certificates \
  && ln -snf /usr/share/zoneinfo/$TZ /etc/localtime && echo $TZ > /etc/timezone \
  && rm -rf /var/lib/apt/lists/*

FROM base AS deps
WORKDIR /app
ARG NPM_REGISTRY=
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json* ./
RUN if [ -n "$NPM_REGISTRY" ]; then npm config set registry "$NPM_REGISTRY"; fi \
  && npm ci \
  && rm -rf \
    node_modules/@tencent-ai/agent-sdk/cli/vendor/darwin-* \
    node_modules/@tencent-ai/agent-sdk/cli/vendor/*-darwin \
    node_modules/@tencent-ai/agent-sdk/cli/vendor/win32-* \
    node_modules/@tencent-ai/agent-sdk/cli/vendor/*-win32 \
    node_modules/@tencent-ai/agent-sdk/cli/vendor/linux-arm64 \
    node_modules/@tencent-ai/agent-sdk/cli/vendor/arm64-linux \
    node_modules/@tencent-ai/agent-sdk/cli/vendor/toybox-macos \
    node_modules/@tencent-ai/agent-sdk/cli/vendor/zsh-macos

FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
ENV SQLITE_DB_PATH=/app/data/bills.db
ENV CODEBUDDY_CODE_PATH=/app/node_modules/@tencent-ai/agent-sdk/cli/bin/codebuddy
ENV CODEBUDDY_INTERNET_ENVIRONMENT=internal

RUN mkdir -p /app/data

# 确保 @tencent-ai/agent-sdk 内置的 cli 二进制/脚本完整复制到运行镜像（前置以复用 deps 缓存层）
COPY --from=deps /app/node_modules/@tencent-ai ./node_modules/@tencent-ai
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static

EXPOSE 3000
CMD ["node", "server.js"]
