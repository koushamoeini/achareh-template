import { useEffect, useRef, useState } from "react";
import { api } from "../shared/lib";

export function useSavedServices(accountId) {
  const [snapshot, setSnapshot] = useState(null);
  const [failure, setFailure] = useState(null);
  const pending = useRef(new Set());
  const ready = Boolean(accountId && snapshot?.accountId === accountId);
  const ids = ready ? snapshot.ids : [];

  useEffect(() => {
    if (!accountId) {
      setSnapshot(null);
      setFailure(null);
      return;
    }
    const request = new AbortController();
    api("/saved-services", { signal: request.signal })
      .then(({ ids: saved }) => {
        if (!request.signal.aborted) setSnapshot({ accountId, ids: saved });
      })
      .catch((error) => {
        if (!request.signal.aborted)
          setFailure({ accountId, message: error.message });
      });
    return () => request.abort();
  }, [accountId]);

  async function toggle(id) {
    const key = `${accountId}:${id}`;
    if (!ready || pending.current.has(key)) return;
    const removing = ids.includes(id);
    pending.current.add(key);
    setFailure(null);
    try {
      await api(`/saved-services/${encodeURIComponent(id)}`, {
        method: removing ? "DELETE" : "PUT",
      });
      setSnapshot((previous) =>
        previous?.accountId === accountId
          ? {
              accountId,
              ids: removing
                ? previous.ids.filter((item) => item !== id)
                : [...new Set([...previous.ids, id])],
            }
          : previous,
      );
    } catch (error) {
      setFailure({ accountId, message: error.message, mutation: true });
    } finally {
      pending.current.delete(key);
    }
  }

  return {
    ids,
    toggle: ready ? toggle : undefined,
    error: accountId && failure?.accountId === accountId ? failure.message : "",
    mutationFailed: failure?.accountId === accountId && failure?.mutation,
    ready,
  };
}
