import React, { useEffect, useState } from "react";
import { api, fa } from "../shared/lib";
import { Icon } from "../shared/ui";

const scores = [1, 2, 3, 4, 5];
const dateFormat = new Intl.DateTimeFormat("fa-IR", {
  dateStyle: "medium",
  timeZone: "Asia/Tehran",
});

function CommentForm({ reply, onCancel, onSubmit }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const { name, body } = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError("");
    try {
      await onSubmit({ name, body });
      form.reset();
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="blog-comment-form" onSubmit={submit}>
      <label>
        نام نمایشی (اختیاری)
        <input
          name="name"
          maxLength={60}
          autoComplete="nickname"
          placeholder="مهمان"
        />
      </label>
      <label>
        {reply ? "متن پاسخ" : "متن نظر"}
        <textarea name="body" required maxLength={1500} rows={reply ? 3 : 4} />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="blog-discussion-actions">
        <button className="button primary" disabled={busy}>
          {busy ? "در حال ارسال…" : reply ? "ارسال پاسخ" : "ارسال نظر"}
        </button>
        {reply && (
          <button
            type="button"
            className="text-link"
            onClick={onCancel}
            disabled={busy}
          >
            انصراف
          </button>
        )}
      </div>
    </form>
  );
}

function Comment({ comment }) {
  return (
    <>
      <div className="blog-comment-meta">
        <span className="blog-comment-avatar" aria-hidden="true">
          {Array.from(comment.name)[0]}
        </span>
        <b dir="auto">{comment.name}</b>
        <time dateTime={comment.createdAt}>
          {dateFormat.format(new Date(comment.createdAt))}
        </time>
      </div>
      <p className="blog-comment-body" dir="auto">
        {comment.body}
      </p>
    </>
  );
}

export default function BlogDiscussion({ slug }) {
  const path = `/blog/${encodeURIComponent(slug)}/discussion`;
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [ratingError, setRatingError] = useState("");
  const [ratingBusy, setRatingBusy] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [score, setScore] = useState(0);
  const [replyTo, setReplyTo] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    api(path, { signal: controller.signal })
      .then((result) => {
        setData(result);
      })
      .catch((problem) => {
        if (!controller.signal.aborted) setError(problem.message);
      });
    return () => controller.abort();
  }, [path]);

  async function saveRating(event) {
    event.preventDefault();
    if (!score || !data.canRate || data.ratings.mine || ratingBusy) return;
    setRatingBusy(true);
    setRatingError("");
    try {
      const { ratings } = await api(path, {
        method: "PUT",
        body: JSON.stringify({ value: score }),
      });
      setData((current) => ({ ...current, ratings }));
    } catch (problem) {
      setRatingError(problem.message);
      const latest = await api(path).catch(() => null);
      if (latest)
        setData((current) => ({ ...current, ratings: latest.ratings }));
    } finally {
      setRatingBusy(false);
    }
  }

  async function addComment(fields, parentId = null) {
    const { comment } = await api(path, {
      method: "POST",
      body: JSON.stringify({ ...fields, parentId }),
    });
    setData((current) => ({
      ...current,
      commentCount: current.commentCount + 1,
      comments:
        parentId === null
          ? [{ ...comment, replies: [] }, ...current.comments]
          : current.comments.map((item) =>
              item.id === parentId
                ? { ...item, replies: [...item.replies, comment] }
                : item,
            ),
    }));
    if (parentId !== null) setReplyTo(null);
  }

  async function loadMore() {
    setLoadingMore(true);
    setError("");
    try {
      const older = await api(`${path}?page=${data.nextPage}`);
      setData((current) => ({
        ...current,
        nextPage: older.nextPage,
        comments: [
          ...current.comments,
          ...older.comments.filter(
            (item) => !current.comments.some(({ id }) => id === item.id),
          ),
        ],
      }));
    } catch (problem) {
      setError(problem.message);
    } finally {
      setLoadingMore(false);
    }
  }

  if (!data)
    return (
      <p role={error ? "alert" : "status"}>
        {error || "در حال دریافت دیدگاه‌ها…"}
      </p>
    );

  const { ratings, comments, commentCount, nextPage } = data;
  return (
    <section
      id="article-discussion"
      className="blog-discussion"
      aria-label="امتیاز و دیدگاه‌های مقاله"
    >
      <div className="blog-rating">
        <div>
          <h2>امتیاز مقاله</h2>
          <p aria-live="polite">
            {ratings.count
              ? `${fa(Math.round(ratings.average * 10) / 10)} از ۵ · ${fa(ratings.count)} رأی`
              : "هنوز امتیازی ثبت نشده است."}
          </p>
        </div>
        {ratings.mine ? (
          <p className="blog-rating-confirmation" role="status">
            <Icon name="CheckCircle2" size={18} /> امتیاز شما {fa(ratings.mine)}{" "}
            از ۵ است
          </p>
        ) : !data.canRate ? (
          <a
            className="button secondary blog-rating-login"
            href={`/login/?${new URLSearchParams({ next: `/blog/${slug}/` })}`}
          >
            ورود برای امتیازدهی
          </a>
        ) : (
          <form className="blog-rating-form" onSubmit={saveRating}>
            <fieldset disabled={ratingBusy}>
              <legend className="workspace-sr">امتیاز مقاله</legend>
              {scores.map((value) => (
                <label
                  key={value}
                  className={value <= score ? "is-filled" : ""}
                >
                  <input
                    type="radio"
                    name="rating"
                    aria-label={`${fa(value)} از ۵`}
                    checked={score === value}
                    onChange={() => {
                      setScore(value);
                      setRatingError("");
                    }}
                  />
                  <Icon name="Star" size={21} />
                  <span aria-hidden="true">{fa(value)}</span>
                </label>
              ))}
            </fieldset>
            <button
              type="submit"
              className="button primary"
              disabled={!score || ratingBusy}
            >
              {ratingBusy ? "در حال ثبت…" : "ثبت امتیاز"}
            </button>
            {ratingError && (
              <p className="error" role="alert">
                {ratingError}
              </p>
            )}
          </form>
        )}
      </div>
      <h2>
        دیدگاه‌ها <span className="blog-comment-count">{fa(commentCount)}</span>
      </h2>
      <CommentForm onSubmit={addComment} />
      {comments.length === 0 && (
        <p className="muted">اولین دیدگاه را بنویسید.</p>
      )}
      {comments.length > 0 && (
        <ul className="blog-comment-list">
          {comments.map((comment) => (
            <li className="blog-comment" key={comment.id}>
              <Comment comment={comment} />
              <button
                type="button"
                className="text-link blog-comment-reply"
                aria-expanded={replyTo === comment.id}
                onClick={() =>
                  setReplyTo((current) =>
                    current === comment.id ? null : comment.id,
                  )
                }
              >
                پاسخ
              </button>
              {comment.replies.length > 0 && (
                <ul className="blog-comment-replies">
                  {comment.replies.map((reply) => (
                    <li key={reply.id}>
                      <Comment comment={reply} />
                    </li>
                  ))}
                </ul>
              )}
              {replyTo === comment.id && (
                <CommentForm
                  reply
                  onCancel={() => setReplyTo(null)}
                  onSubmit={(fields) => addComment(fields, comment.id)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {nextPage && (
        <button
          type="button"
          className="button secondary"
          onClick={loadMore}
          disabled={loadingMore}
        >
          {loadingMore ? "در حال دریافت…" : "دیدگاه‌های بیشتر"}
        </button>
      )}
    </section>
  );
}
