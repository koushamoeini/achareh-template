import React, { useEffect, useState } from "react";
import { api } from "../shared/lib";

const root = "/admin/blog";
const empty = {
  title: "",
  category: "",
  excerpt: "",
  body: "",
  cover: "",
  published: false,
};

export default function BlogManager() {
  const [posts, setPosts] = useState(null);
  const [draft, setDraft] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const request = new AbortController();
    api(root, { signal: request.signal })
      .then(({ posts }) => setPosts(posts))
      .catch((failure) => {
        if (!request.signal.aborted) setError(failure.message);
      });
    return () => request.abort();
  }, []);

  function update(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
    setNotice("");
  }
  async function act(action) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <h1>مدیریت مجله</h1>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!posts && !error && <p role="status">در حال دریافت مقاله‌ها…</p>}
      {posts && (
        <div className="staff-grid">
          <aside className="account-panel staff-list">
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() => {
                setDraft(empty);
                setError("");
                setNotice("");
              }}
            >
              مقاله جدید
            </button>
            {posts.map((post) => (
              <button
                key={post.slug}
                type="button"
                disabled={busy}
                aria-pressed={draft.slug === post.slug}
                onClick={() =>
                  act(async () => setDraft(await api(`${root}/${post.slug}`)))
                }
              >
                <strong>{post.title}</strong>
                <small>{post.published ? "منتشرشده" : "پیش‌نویس"}</small>
              </button>
            ))}
          </aside>
          <form
            className="account-panel staff-form"
            onSubmit={(event) => {
              event.preventDefault();
              act(async () => {
                const saved = await api(
                  draft.slug ? `${root}/${draft.slug}` : root,
                  {
                    method: draft.slug ? "PUT" : "POST",
                    body: JSON.stringify(draft),
                  },
                );
                setPosts((rows) => [
                  saved,
                  ...rows.filter(({ slug }) => slug !== saved.slug),
                ]);
                setDraft(saved);
                setNotice("مقاله ذخیره شد.");
              });
            }}
          >
            <h2>{draft.slug ? "ویرایش مقاله" : "مقاله جدید"}</h2>
            <fieldset className="staff-form" disabled={busy}>
              <label>
                عنوان
                <input
                  value={draft.title}
                  required
                  minLength={2}
                  maxLength={140}
                  onChange={(e) => update("title", e.target.value)}
                />
              </label>
              <div className="workspace-pair">
                <label>
                  دسته‌بندی
                  <input
                    value={draft.category}
                    maxLength={60}
                    onChange={(e) => update("category", e.target.value)}
                  />
                </label>
                <label>
                  تصویر شاخص
                  <select
                    value={draft.cover}
                    onChange={(e) => update("cover", e.target.value)}
                  >
                    <option value="">بدون تصویر</option>
                    <option value="cleaning">نظافت</option>
                    <option value="sofa">مبل‌شویی</option>
                    <option value="plumbing">لوله‌کشی</option>
                  </select>
                </label>
              </div>
              <label>
                خلاصه
                <textarea
                  rows={2}
                  value={draft.excerpt}
                  required
                  minLength={2}
                  maxLength={300}
                  onChange={(e) => update("excerpt", e.target.value)}
                />
              </label>
              <label>
                متن مقاله
                <textarea
                  rows={12}
                  value={draft.body}
                  required
                  minLength={2}
                  maxLength={40000}
                  onChange={(e) => update("body", e.target.value)}
                />
              </label>
              <label className="staff-service-active">
                <input
                  type="checkbox"
                  checked={draft.published}
                  onChange={(e) => update("published", e.target.checked)}
                />{" "}
                انتشار در مجله
              </label>
              <div className="workspace-actions">
                <button className="button primary">
                  {busy ? "در حال انجام…" : "ذخیره مقاله"}
                </button>
                {draft.slug && (
                  <button
                    className="button secondary"
                    type="button"
                    onClick={() => {
                      if (!window.confirm("این مقاله حذف شود؟")) return;
                      act(async () => {
                        await api(`${root}/${draft.slug}`, {
                          method: "DELETE",
                        });
                        setPosts((rows) =>
                          rows.filter(({ slug }) => slug !== draft.slug),
                        );
                        setDraft(empty);
                        setNotice("مقاله حذف شد.");
                      });
                    }}
                  >
                    حذف مقاله
                  </button>
                )}
              </div>
            </fieldset>
            {notice && <p role="status">{notice}</p>}
          </form>
        </div>
      )}
    </section>
  );
}
