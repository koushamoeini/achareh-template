import React, { useEffect, useState } from "react";
import "../styles/action-progress.css";
export default function ActionProgress() {
  const [pending, setPending] = useState(0);
  useEffect(() => {
    const update = (event) =>
      setPending((current) => Math.max(0, current + event.detail));
    window.addEventListener("app-action", update);
    return () => window.removeEventListener("app-action", update);
  }, []);
  return pending > 0 ? (
    <div className="action-progress-global" role="status" aria-live="polite">
      <span>در حال انجام درخواست…</span>
      <progress aria-label="در حال انجام درخواست" />
    </div>
  ) : null;
}
