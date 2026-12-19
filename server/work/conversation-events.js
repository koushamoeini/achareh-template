// The stream signals changes. Message contents remain behind the chat API.
export function createConversationEvents({ session, canRead }) {
  const streams = new Map();
  const perAccount = new Map();
  let total = 0;
  const changed = "event: change\ndata: {}\n\n";

  function subscribe(req, res, threadId) {
    const accountId = req.user.id;
    const count = perAccount.get(accountId) || 0;
    if (count >= 4 || total >= 256)
      return res.status(503).json({ error: "اتصال زنده فعلاً در دسترس نیست." });

    res.set({
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    });
    const listeners = streams.get(threadId) || new Set();
    streams.set(threadId, listeners);
    perAccount.set(accountId, count + 1);
    total++;

    const send = (frame) => {
      if (res.destroyed || res.writableEnded) return;
      if (!res.write(frame)) res.end();
    };
    const heartbeat = setInterval(() => {
      const current = session(req);
      if (current?.id !== accountId || !canRead(threadId, accountId)) res.end();
      else send(": heartbeat\n\n");
    }, 25000);
    heartbeat.unref();
    listeners.add(send);
    res.once("close", () => {
      clearInterval(heartbeat);
      listeners.delete(send);
      if (!listeners.size) streams.delete(threadId);
      const remaining = perAccount.get(accountId) - 1;
      if (remaining) perAccount.set(accountId, remaining);
      else perAccount.delete(accountId);
      total--;
    });
    res.flushHeaders();
    send("retry: 5000\n: connected\n\n");
  }

  return {
    subscribe,
    publish(threadId) {
      for (const listener of streams.get(threadId) || []) listener(changed);
    },
  };
}
