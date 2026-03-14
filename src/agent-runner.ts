/**
 * Run Cursor Agent CLI in headless mode for a given group/message.
 * Uses: agent -p --force --trust --workspace <groupWorkspace> "<prompt>"
 */

import { spawn } from "child_process";
import { join } from "path";
import type { Group } from "./db.js";

const AGENT_BIN = process.env.CURSOR_CLAW_AGENT_BIN ?? "agent";

export interface RunAgentOptions {
  group: Group;
  userMessage: string;
  /** Optional system/context prepended to the prompt */
  context?: string;
  /** Timeout in ms */
  timeoutMs?: number;
}

export interface RunAgentResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  timedOut: boolean;
}

/**
 * Build the prompt that we send to the agent (includes recent context if needed).
 */
export function buildPrompt(opts: RunAgentOptions): string {
  const { userMessage, context } = opts;
  if (context?.trim()) {
    return `${context}\n\n---\n\nUser message:\n${userMessage}`;
  }
  return userMessage;
}

/**
 * Run agent in subprocess. Returns combined stdout as the reply; stderr is logged.
 */
export function runAgent(opts: RunAgentOptions): Promise<RunAgentResult> {
  const prompt = buildPrompt(opts);
  const workspacePath = opts.group.workspace_path;
  const timeoutMs = opts.timeoutMs ?? 300_000; // 5 min default

  return new Promise((resolve) => {
    const args = [
      "-p",
      "--force",
      "--trust",
      "--output-format", "text",
      "--workspace", workspacePath,
      prompt,
    ];

    const child = spawn(AGENT_BIN, args, {
      cwd: workspacePath,
      env: { ...process.env },
      shell: process.platform === "win32",
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
    }, timeoutMs);

    child.stdout?.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });

    child.on("close", (code, signal) => {
      clearTimeout(timeout);
      resolve({
        stdout: stdout.trim(),
        stderr: stderr.trim(),
        exitCode: code ?? (signal ? 1 : 0),
        timedOut,
      });
    });

    child.on("error", (err) => {
      clearTimeout(timeout);
      resolve({
        stdout: "",
        stderr: err.message,
        exitCode: 1,
        timedOut: false,
      });
    });
  });
}
