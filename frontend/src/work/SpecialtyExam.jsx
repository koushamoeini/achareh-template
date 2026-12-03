import React, { useEffect, useState } from "react";
import { api, fa } from "../shared/lib";
import { Icon } from "../shared/ui";

export default function SpecialtyExam({ service, onClose, onPassed }) {
  const [exam, setExam] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const a = new AbortController();
    api(`/professional/exams/${service}`, { signal: a.signal })
      .then(setExam)
      .catch((e) => {
        if (!a.signal.aborted) setError(e.message);
      });
    return () => a.abort();
  }, [service, attempt]);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const score = await api(`/professional/exams/${service}`, {
        method: "POST",
        body: JSON.stringify({
          version: exam.version,
          answers: exam.questions.map((_, i) => answers[i]),
        }),
      });
      setResult(score);
      if (score.passed) onPassed(service);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="specialty-exam" aria-label="آزمون تخصصی">
      <header>
        <div>
          <h3>{exam?.title || "آزمون تخصصی"}</h3>
          <p>برای قبولی، به حداقل ۸ سؤال از ۱۰ سؤال پاسخ صحیح دهید.</p>
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label="بستن آزمون"
          disabled={busy}
          onClick={onClose}
        >
          <Icon name="X" />
        </button>
      </header>
      {error && (
        <p role="alert" className="error">
          {error}
          {!exam && (
            <button
              type="button"
              className="text-link"
              onClick={() => {
                setError("");
                setAttempt(attempt + 1);
              }}
            >
              تلاش دوباره
            </button>
          )}
        </p>
      )}
      {result ? (
        <div role="status">
          <h3>
            {result.passed ? "در آزمون قبول شدید" : "امتیاز لازم را کسب نکردید"}
          </h3>
          <p>
            {fa(result.correct)} پاسخ صحیح از {fa(result.total)} ·{" "}
            {fa(Math.round((result.correct / result.total) * 100))} درصد
          </p>
          {result.passed ? (
            <button type="button" className="button primary" onClick={onClose}>
              ادامه و ذخیره پروفایل
            </button>
          ) : (
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                setResult(null);
                setAnswers({});
                setError("");
              }}
            >
              تلاش دوباره
            </button>
          )}
        </div>
      ) : exam ? (
        <form onSubmit={submit}>
          {exam.questions.map((question, i) => (
            <fieldset key={i} disabled={busy}>
              <legend>
                {fa(i + 1)}. {question.text}
              </legend>
              {question.options.map((option, j) => (
                <label key={j}>
                  <input
                    type="radio"
                    name={`question-${i}`}
                    required
                    checked={answers[i] === j}
                    onChange={() => setAnswers({ ...answers, [i]: j })}
                  />
                  <span>{option}</span>
                </label>
              ))}
            </fieldset>
          ))}
          <button className="button primary" disabled={busy}>
            {busy ? "در حال ارزیابی…" : "ثبت پاسخ‌ها"}
          </button>
        </form>
      ) : (
        !error && <p>در حال دریافت آزمون…</p>
      )}
    </section>
  );
}
