/**
 * Channel registry: which channels are enabled (from env or config).
 */

import type { Channel } from "./types.js";
import { createCliChannel } from "./cli-channel.js";

const channels: Channel[] = [];

export function registerChannel(ch: Channel): void {
  channels.push(ch);
}

export function getChannels(): Channel[] {
  return channels;
}

/** Initialize default channels. CLI is always available when no CURSOR_CLAW_CHANNELS or when it includes "cli". */
export function initDefaultChannels(): Channel[] {
  const envChannels = process.env.CURSOR_CLAW_CHANNELS?.toLowerCase().split(",").map((s) => s.trim()) ?? ["cli"];
  if (envChannels.includes("cli")) {
    registerChannel(createCliChannel());
  }
  return getChannels();
}
