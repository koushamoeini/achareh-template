import React, { useEffect, useRef, useState } from "react";
import { api } from "../shared/lib";

const duration = 15_000;

export default function IdentityRecording({ disabled, saved, onSaved }) {
  const player = useRef(null);
  const stream = useRef(null);
  const recorder = useRef(null);
  const timer = useRef(null);
  const lifecycle = useRef(0);
  const [capture, setCapture] = useState(null);
  const [clip, setClip] = useState(null);
  const [state, setState] = useState("idle");
  const [error, setError] = useState("");

  function release() {
    clearTimeout(timer.current);
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  }
  useEffect(
    () => () => {
      lifecycle.current++;
      if (recorder.current) recorder.current.onstop = null;
      release();
    },
    [],
  );
  useEffect(
    () => () => {
      if (clip?.url) URL.revokeObjectURL(clip.url);
    },
    [clip],
  );

  async function prepare() {
    const request = ++lifecycle.current;
    setState("preparing");
    setError("");
    setClip(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
        throw new Error(
          "برای ضبط، از مرورگر به‌روز روی HTTPS یا نسخهٔ محلی استفاده کنید.",
        );
      const session = await api("/professional/identity/capture", {
        method: "POST",
        body: "{}",
      });
      const incoming = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
      });
      if (request !== lifecycle.current) {
        incoming.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = incoming;
      setCapture(session);
      setState("ready");
    } catch (problem) {
      if (request !== lifecycle.current) return;
      setError(
        problem.name === "NotAllowedError"
          ? "برای ضبط، دسترسی دوربین و میکروفون را فعال کنید."
          : problem.message,
      );
      release();
      setState("idle");
    }
  }
  useEffect(() => {
    if (state === "ready" && player.current) {
      player.current.srcObject = stream.current;
      player.current.play().catch(() => {});
    }
  }, [state]);
  function stop() {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }
  function record() {
    setError("");
    try {
      const options = ["video/webm;codecs=vp8,opus", "video/mp4"].find((mime) =>
        MediaRecorder.isTypeSupported(mime),
      );
      const active = new MediaRecorder(stream.current, {
        ...(options && { mimeType: options }),
        videoBitsPerSecond: 850_000,
        audioBitsPerSecond: 64_000,
      });
      const chunks = [];
      const started = Date.now();
      recorder.current = active;
      active.ondataavailable = ({ data }) => {
        if (data.size) chunks.push(data);
      };
      active.onerror = () => {
        active.onstop = null;
        release();
        setError("ضبط ویدئو قطع شد. دوباره تلاش کنید.");
        setState("idle");
      };
      active.onstop = () => {
        release();
        if (player.current) player.current.srcObject = null;
        const type = (active.mimeType || chunks[0]?.type || "").split(";")[0];
        const blob = new Blob(chunks, { type });
        if (
          Date.now() - started < 2500 ||
          !blob.size ||
          blob.size > 5 * 1024 * 1024
        ) {
          setError("ویدئو باید از ۲٫۵ تا ۱۵ ثانیه باشد. دوباره ضبط کنید.");
          setState("idle");
          return;
        }
        setClip({ blob, url: URL.createObjectURL(blob) });
        setState("preview");
      };
      active.start();
      setState("recording");
      timer.current = setTimeout(stop, duration);
    } catch (problem) {
      setError("ضبط ویدئو در این مرورگر شروع نشد.");
      release();
      setState("idle");
    }
  }
  async function upload() {
    setState("uploading");
    setError("");
    try {
      onSaved(
        await api("/professional/identity/video", {
          method: "PUT",
          headers: {
            "Content-Type": clip.blob.type,
            "X-Capture-Token": capture.token,
          },
          body: clip.blob,
        }),
      );
      setClip(null);
      setState("idle");
    } catch (problem) {
      setError(problem.message);
      setState("preview");
    }
  }
  return (
    <section className="identity-recording">
      <h3>ویدئوی احراز هویت</h3>
      <p>
        در محیط روشن، صورتتان را کامل در کادر نگه دارید و جمله را با صدای واضح
        بخوانید.
      </p>
      {capture && (state === "ready" || state === "recording") && (
        <blockquote>
          من می‌پذیرم که قوانین همه فن حریف را رعایت کنم. کد من{" "}
          <bdi>{capture.code}</bdi> است.
        </blockquote>
      )}
      {["ready", "recording", "preview", "uploading"].includes(state) && (
        <video
          ref={player}
          src={clip?.url}
          controls={Boolean(clip)}
          muted={!clip}
          playsInline
          aria-label="پیش‌نمایش ویدئوی احراز هویت"
        />
      )}
      <div className="workspace-actions">
        {state === "idle" && (
          <button
            className="button secondary"
            type="button"
            disabled={disabled}
            onClick={prepare}
          >
            {saved ? "ضبط ویدئوی جایگزین" : "فعال‌کردن دوربین"}
          </button>
        )}
        {state === "ready" && (
          <button className="button primary" type="button" onClick={record}>
            شروع ضبط
          </button>
        )}
        {state === "recording" && (
          <button className="button secondary" type="button" onClick={stop}>
            پایان ضبط
          </button>
        )}
        {state === "preview" && (
          <>
            <button className="button primary" type="button" onClick={upload}>
              ارسال ویدئو
            </button>
            <button
              className="button secondary"
              type="button"
              onClick={prepare}
            >
              ضبط دوباره
            </button>
          </>
        )}
      </div>
      {state === "preparing" && <p role="status">در حال باز کردن دوربین…</p>}
      {state === "recording" && (
        <p role="status">در حال ضبط · حداکثر ۱۵ ثانیه</p>
      )}
      {state === "uploading" && <progress aria-label="در حال بارگذاری ویدئو" />}
      {saved && <p role="status">ویدئو دریافت شد.</p>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </section>
  );
}
