/**
 * Format conversation for the agent prompt and format agent reply for channels.
 */

import type { Message } from "./db.js";

const TRIGGER_WORD = process.env.CURSOR_CLAW_TRIGGER ?? "@Claw";

/**
 * Turn recent messages (newest last in DB order) into a single context block for the agent.
 * We pass last N messages so the agent has conversation history.
 */
export function formatConversationContext(messages: Message[], triggerWord: string): string {
  const lines: string[] = ["Recent conversation (most recent last):"];
  for (const m of messages) {
    const who = m.role === "user" ? "User" : "Assistant";
    lines.push(`${who}: ${m.content}`);
  }
  return lines.join("\n");
}

/**
 * Build the context string we prepend to the latest user message when calling the agent.
 */
export function buildContextForAgent(recentMessages: Message[], triggerWord: string): string {
  const withoutLast = recentMessages.slice(0, -1);
  if (withoutLast.length === 0) return "";
  return formatConversationContext(withoutLast, triggerWord);
}

/**
 * Normalize incoming channel message (strip trigger word, trim).
 */
export function normalizeIncomingMessage(raw: string, triggerWord: string): string {
  let text = raw.trim();
  const tw = triggerWord.trim();
  if (tw && text.toLowerCase().startsWith(tw.toLowerCase())) {
    text = text.slice(tw.length).trim();
  }
  return text;
}

/**
 * Format assistant reply for sending back to a channel (e.g. truncate if channel has limits).
 */
export function formatReplyForChannel(reply: string, maxLength = 4000): string {
  if (reply.length <= maxLength) return reply;
  return reply.slice(0, maxLength - 20) + "\n\n[... 回复过长已截断]";
}
