# Cursor Claw

类似 [NanoClaw](https://github.com/qwibitai/nanoclaw) 的多通道 AI 助手，但用 **Cursor CLI**（`agent`）在 headless 模式下驱动，而不是 Claude Code。

- **多通道**：当前内置 CLI 通道（stdin → agent → stdout），可扩展 Telegram / Discord / Slack 等。
- **按组隔离**：每个组有独立工作区目录和对话历史（SQLite）。
- **单进程**：一个 Node 进程，轮询/回调收消息 → 按组排队 → 调用 `agent -p --force --trust --workspace <组目录>` → 把回复写回通道。

## 前置条件

- Node.js 20+
- 已安装并登录 [Cursor Agent CLI](https://cursor.com/docs/cli/overview)：

  ```bash
  curl https://cursor.com/install -fsSL | bash
  agent login
  ```

## 安装与运行

```bash
cd cursor-claw
npm install
npm run build
npm start
```

默认会启用 **CLI 通道**：从 stdin 读一行作为用户消息，调用 Cursor Agent 后把回复打到 stdout。例如：

```bash
echo "用一句话解释什么是 TypeScript" | npm start
```

或交互式多轮：

```bash
npm start
# 输入: 1+1 等于几
# 输入: 那乘 2 呢
```

## 环境变量（可选）

| 变量 | 说明 | 默认 |
|------|------|------|
| `CURSOR_CLAW_DATA` | 数据目录（SQLite、状态） | `./data` |
| `CURSOR_CLAW_TRIGGER` | 触发词 | `@Claw` |
| `CURSOR_CLAW_CHANNELS` | 启用通道，逗号分隔 | `cli` |
| `CURSOR_CLAW_AGENT_BIN` | `agent` 可执行文件路径 | `agent` |
| `CURSOR_CLAW_AGENT_TIMEOUT_MS` | 单次 agent 超时（毫秒） | `300000` |
| `CURSOR_API_KEY` | Cursor 认证（若需要） | - |

复制 `.env.example` 为 `.env` 后按需修改。

## 在容器中运行

镜像只包含 Node 与 cursor-claw，**不包含** Cursor Agent 二进制；需二选一：

1. **Linux 宿主机**：在宿主机安装 agent，再挂载进容器并传入 `CURSOR_API_KEY`。
2. **macOS 宿主机**：容器为 Linux，无法直接运行 Mac 版 agent，建议本机直接 `npm start`；若要在“容器里”跑，可用远程 Linux 服务器构建并运行镜像。

### 使用 Docker Compose（Linux 宿主机）

```bash
# 1. 宿主机安装 agent（若未装）
curl https://cursor.com/install -fsSL | bash

# 2. 确定 agent 路径并写入 .env
echo "AGENT_BIN_PATH=$(which agent)" >> .env
echo "CURSOR_API_KEY=你的密钥" >> .env

# 3. 构建并启动（保持前台，stdin 输入）
docker compose up --build
```

输入一行即作为用户消息，回复会打印到 stdout。数据持久化在 volume `claw-data`。

### 仅构建镜像

```bash
docker build -t cursor-claw .
docker run -it --rm \
  -e CURSOR_API_KEY=你的密钥 \
  -v "$(which agent):/usr/local/bin/agent:ro" \
  -v claw-data:/data \
  cursor-claw
```

## 目录结构

```
cursor-claw/
  src/
    index.ts          # 入口：初始化默认组、通道，处理入站消息
    db.ts             # SQLite：groups, messages, state
    agent-runner.ts   # 调用 agent -p --force --trust --workspace
    router.ts         # 拼上下文、归一化消息、格式化回复
    group-queue.ts    # 按组串行执行，避免同一工作区并发
    channels/
      types.ts        # Channel 接口
      cli-channel.ts  # 从 stdin 读、往 stdout 写
      registry.ts    # 通道注册与默认启用
  groups/
    default/          # 默认组工作区（agent --workspace 指向这里）
  data/               # 运行时生成：cursor-claw.db
```

## 与 NanoClaw 的对应关系

| NanoClaw | Cursor Claw |
|----------|-------------|
| Claude Code + Skills | Cursor Agent CLI（`agent -p --force --trust`） |
| 容器内跑 Agent | 子进程内跑 `agent`，`--workspace` 指向组目录 |
| 多通道 (WhatsApp, Telegram…) | 当前仅 CLI；通道接口可扩展 |
| 每组 `CLAUDE.md` 记忆 | 每组独立工作区 + SQLite 最近 N 条消息作为上下文 |
| `/setup` 等 Skills | 无内置 skill；可自己在组工作区放 `.cursor/rules` 等 |

## 扩展新通道

1. 在 `src/channels/` 下实现 `Channel` 接口（`start`, `send`）。
2. 在 `registry.ts` 里根据配置注册你的通道。
3. 在 `index.ts` 的 `handleIncoming` 里收到的 `channelId`/`groupId` 会对应到该通道，回复通过 `channel.send()` 回写。

## License

MIT
