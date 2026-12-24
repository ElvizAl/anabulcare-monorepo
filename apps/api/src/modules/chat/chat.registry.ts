import { HTTPException } from "hono/http-exception";

type ActiveRun = {
  userId: string;
  runId: string;
  controller: AbortController;
  finished: Promise<void>;
  resolve: () => void;
};

const activeRuns = new Map<string, ActiveRun>();

export function startRun(
  conversationId: string,
  userId: string,
) {
  if (activeRuns.has(conversationId)) {
    throw new HTTPException(409, {
      message: "Agent sedang memproses pesan",
    });
  }

  const controller = new AbortController();

  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });

  const run: ActiveRun = {
    userId,
    runId: crypto.randomUUID(),
    controller,
    finished: promise,
    resolve,
  };

  activeRuns.set(conversationId, run);

  return run;
}

export function finishRun(
  conversationId: string,
  runId: string,
) {
  const run = activeRuns.get(conversationId);

  if (!run || run.runId !== runId) {
    return;
  }

  run.resolve();

  activeRuns.delete(conversationId);
}

export function stopRun(
  conversationId: string,
  userId: string,
  runId: string,
) {
  const run = activeRuns.get(conversationId);

  if (
    !run ||
    run.userId !== userId ||
    run.runId !== runId
  ) {
    return false;
  }

  run.controller.abort();

  return true;
}

export async function cancelConversationRun(
  conversationId: string,
  userId: string,
) {
  const run = activeRuns.get(conversationId);

  if (!run || run.userId !== userId) {
    return;
  }

  run.controller.abort();

  await run.finished;
}
