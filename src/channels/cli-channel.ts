/**
 * CLI channel: read prompts from stdin (one per line or one block), print replies to stdout.
 * Good for testing and scripting. Usage: echo "hello" | node dist/index.js
 */

import * as readline from "readline";
import type { Channel, IncomingMessage } from "./types.js";

const CLI_GROUP_ID = "default";
const CLI_CHANNEL_ID = "cli";

export function createCliChannel(): Channel {
  let onMessageCb: ((msg: IncomingMessage) => void) | null = null;

  return {
    id: CLI_CHANNEL_ID,
    kind: "cli",
    groupId: CLI_GROUP_ID,

    start(onMessage) {
      onMessageCb = onMessage;
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      rl.on("line", (line) => {
        const text = line.trim();
        if (!text) return;
        onMessageCb?.({
          channelId: CLI_CHANNEL_ID,
          groupId: CLI_GROUP_ID,
          content: text,
          raw: line,
        });
      });
      rl.on("close", () => {
        // no-op; process may exit when stdin closes
      });
    },

    send(_groupId, reply) {
      process.stdout.write(reply + "\n");
    },
  };
}
