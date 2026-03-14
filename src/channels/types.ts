/**
 * Channel interface: receive messages from a source and send replies back.
 */

export interface IncomingMessage {
  channelId: string;
  groupId: string;
  userId?: string;
  userName?: string;
  content: string;
  raw?: string;
}

export interface Channel {
  id: string;
  kind: string;
  groupId: string;

  /** Start listening; call onMessage when a new user message arrives */
  start(onMessage: (msg: IncomingMessage) => void): void | Promise<void>;

  /** Send assistant reply back to the user */
  send(groupId: string, reply: string, meta?: { userId?: string; threadId?: string }): void | Promise<void>;

  /** Optional: stop listening */
  stop?(): void | Promise<void>;
}
