/**
 * Cursor Claw — NanoClaw-style assistant powered by Cursor CLI.
 *
 * Flow: Channels → enqueue per group → load history from DB → run agent -p --force --trust --workspace → save reply → send to channel.
 */

import { join } from "path";
import { existsSync, mkdirSync } from "fs";
import {
  ensureGroup,
  ensureChannel,
  insertMessage,
  getRecentMessages,
  getGroup,
  getDataPath,
} from "./db.js";
import { runAgent } from "./agent-runner.js";
import { buildContextForAgent, normalizeIncomingMessage, formatReplyForChannel } from "./router.js";
import { initDefaultChannels, getChannels } from "./channels/registry.js";
import { enqueue } from "./group-queue.js";

const DEFAULT_GROUP_ID = "default";
const ROOT = process.cwd();
const DEFAULT_WORKSPACE = join(ROOT, "groups", DEFAULT_GROUP_ID);

function ensureDefaultGroup(): void {
  if (!existsSync(DEFAULT_WORKSPACE)) {
    mkdirSync(DEFAULT_WORKSPACE, { recursive: true });
  }
  ensureGroup(DEFAULT_GROUP_ID, "Default", DEFAULT_WORKSPACE, process.env.CURSOR_CLAW_TRIGGER ?? "@Claw");
}

function handleIncoming(msg: { channelId: string; groupId: string; content: string }): void {
  const group = getGroup(msg.groupId);
  if (!group) {
    console.error(`[cursor-claw] unknown group: ${msg.groupId}`);
    return;
  }

  const normalized = normalizeIncomingMessage(msg.content, group.trigger_word);
  if (!normalized) return;

  enqueue(msg.groupId, async () => {
    const channelId = msg.channelId;
    const groupId = msg.groupId;

    insertMessage(channelId, groupId, "user", normalized);

    const recent = getRecentMessages(groupId, 21);
    const context = buildContextForAgent(recent.slice(1), group.trigger_word);

    const result = await runAgent({
      group,
      userMessage: normalized,
      context: context || undefined,
      timeoutMs: Number(process.env.CURSOR_CLAW_AGENT_TIMEOUT_MS) || 300_000,
    });

    let reply = result.stdout;
    if (result.timedOut) reply = reply || "请求超时，请重试。";
    else if (result.exitCode !== 0 && !reply) reply = `Agent 执行异常 (exit ${result.exitCode})。\n${result.stderr.slice(0, 500)}`;

    if (reply) {
      insertMessage(channelId, groupId, "assistant", reply);
      const channel = getChannels().find((c) => c.id === channelId);
      if (channel) {
        await channel.send(groupId, formatReplyForChannel(reply));
      }
    }
  });
}

async function main(): Promise<void> {
  getDataPath();
  ensureDefaultGroup();
  initDefaultChannels();

  const channels = getChannels();
  if (channels.length === 0) {
    console.error("[cursor-claw] No channels enabled. Set CURSOR_CLAW_CHANNELS=cli or add channels.");
    process.exit(1);
  }

  for (const ch of channels) {
    ensureChannel(ch.id, ch.kind, ch.groupId);
  }

  console.error("[cursor-claw] Starting. Channels:", channels.map((c) => c.id).join(", "));
  console.error("[cursor-claw] Default group workspace:", DEFAULT_WORKSPACE);

  for (const ch of channels) {
    ch.start(handleIncoming);
  }
}

main().catch((err) => {
  console.error("[cursor-claw] Fatal:", err);
  process.exit(1);
});
