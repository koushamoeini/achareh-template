import { useEffect } from "react";
import { api } from "../shared/lib";

export function useConversationUpdates(url, setData, setError) {
  useEffect(() => {
    const request = new AbortController();
    let loading = false;
    let queued = false;
    let live = false;
    async function refresh() {
      if (request.signal.aborted || document.hidden) return;
      if (loading) {
        queued = true;
        return;
      }
      loading = true;
      try {
        const data = await api(url, { signal: request.signal });
        if (!request.signal.aborted) setData(data);
      } catch (error) {
        if (!request.signal.aborted) setError(error.message);
      } finally {
        loading = false;
        if (queued) {
          queued = false;
          void refresh();
        }
      }
    }

    // On reconnect, fetching the latest snapshot covers events missed while offline.
    const events =
      typeof EventSource === "function"
        ? new EventSource(`/api${url}/events`)
        : null;
    if (events) {
      events.onopen = () => {
        live = true;
        void refresh();
      };
      events.onerror = () => {
        live = false;
      };
      events.addEventListener("change", refresh);
    }
    const fallback = setInterval(() => {
      if (!live) void refresh();
    }, 7000);
    document.addEventListener("visibilitychange", refresh);
    void refresh();
    return () => {
      request.abort();
      events?.close();
      clearInterval(fallback);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [url, setData, setError]);
}
