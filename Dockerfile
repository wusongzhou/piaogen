FROM node:22-bookworm-slim AS base
ENV TZ=Asia/Shanghai
RUN apt-get update && apt-get install -y --no-install-recommends tzdata ca-certificates \
  && ln -snf /usr/share/zoneinfo/$TZ /etc/localtime && echo $TZ > /etc/timezone \
  && rm -rf /var/lib/apt/lists/*

FROM base AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json* ./
RUN npm ci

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

RUN mkdir -p /app/data

COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
# 确保 @tencent-ai/agent-sdk 内置的 cli 二进制/脚本完整复制到运行镜像
COPY --from=builder /app/node_modules/@tencent-ai ./node_modules/@tencent-ai

EXPOSE 3000
CMD ["node", "server.js"]
