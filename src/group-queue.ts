/**
 * Per-group queue: process one message at a time per group to avoid concurrent agent runs on same workspace.
 */

type Task = () => Promise<void>;

const queues = new Map<string, Task[]>();
const running = new Map<string, boolean>();

function runNext(groupId: string): void {
  const q = queues.get(groupId);
  if (!q || q.length === 0) {
    running.set(groupId, false);
    return;
  }
  const task = q.shift()!;
  running.set(groupId, true);
  task()
    .catch((err) => {
      console.error(`[cursor-claw] group ${groupId} task error:`, err);
    })
    .finally(() => {
      runNext(groupId);
    });
}

export function enqueue(groupId: string, task: Task): void {
  if (!queues.has(groupId)) queues.set(groupId, []);
  queues.get(groupId)!.push(task);
  if (!running.get(groupId)) runNext(groupId);
}
