# Cursor Claw — 在容器中运行助手
# agent 需从宿主机挂载（见 README 与 docker-compose 注释），并传入 CURSOR_API_KEY

FROM node:20-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev 2>/dev/null || npm install --omit=dev

COPY tsconfig.json ./
COPY src ./src
RUN npm run build

COPY groups ./groups

ENV CURSOR_CLAW_DATA=/data
VOLUME /data

# 若挂载宿主机 agent，请挂载到 /usr/local/bin/agent
ENV CURSOR_CLAW_AGENT_BIN=agent

CMD ["node", "dist/index.js"]
