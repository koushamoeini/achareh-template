import React, { useState } from "react";
import { Icon } from "../shared/ui";
import { homePhotoPath } from "./home-service-photos";
import BlogDiscussion from "./BlogDiscussion";
import "../styles/blog.css";

const covers = {
  cleaning: "guide-cleaning-object-v4",
  sofa: "guide-sofa-object-v4",
  plumbing: "guide-plumbing-unique-v1",
};

function Cover({ cover }) {
  return covers[cover] ? (
    <img
      className="blog-cover"
      src={homePhotoPath(covers[cover])}
      alt=""
      loading="lazy"
      decoding="async"
    />
  ) : (
    <div className="blog-cover blog-cover-empty" aria-hidden="true">
      <Icon name="FileText" size={40} />
    </div>
  );
}

function PostCards({ posts }) {
  return (
    <div className="blog-grid">
      {posts.map((post) => (
        <a className="blog-card" key={post.slug} href={`/blog/${post.slug}/`}>
          <Cover cover={post.cover} />
          <div>
            {post.category && <small>{post.category}</small>}
            <h3>{post.title}</h3>
            <p>{post.excerpt}</p>
            <span>
              مطالعه مقاله <Icon name="ArrowLeft" size={16} />
            </span>
          </div>
        </a>
      ))}
    </div>
  );
}

export function HomeBlog({ posts = [] }) {
  return (
    <section className="home-blog" aria-labelledby="home-blog-title">
      <div className="section-heading">
        <h2 id="home-blog-title">مجله همه فن حریف</h2>
        <a className="text-link" href="/blog/">
          همه مقاله‌ها <Icon name="ChevronLeft" size={15} />
        </a>
      </div>
      <PostCards posts={posts.slice(0, 3)} />
    </section>
  );
}

export default function Blog({ data, slug }) {
  const [category, setCategory] = useState("");
  const posts = data?.posts || [];
  const categories = [
    ...new Set(posts.map((post) => post.category).filter(Boolean)),
  ];
  if (slug && data?.body)
    return (
      <div className="container page-content blog-reading-layout">
        <article className="blog-article">
          <a className="text-link" href="/blog/">
            <Icon name="ArrowRight" size={16} /> مجله همه فن حریف
          </a>
          <header>
            {data.category && <small>{data.category}</small>}
            <h1>{data.title}</h1>
            <p>{data.excerpt}</p>
          </header>
          <Cover cover={data.cover} />
          <div className="blog-article-body">
            {data.body.split(/\n\s*\n/).map((text, index) => (
              <p key={index}>{text}</p>
            ))}
          </div>
          <BlogDiscussion key={slug} slug={slug} />
        </article>
        <aside className="blog-reading-aside" aria-label="دسترسی‌های مقاله">
          <h2>در این مقاله</h2>
          <a href="#article-discussion">
            امتیاز و دیدگاه‌ها <Icon name="ChevronDown" size={15} />
          </a>
          {data.related?.length > 0 && (
            <>
              <h2>مقاله‌های دیگر</h2>
              <ul>
                {data.related.map((post) => (
                  <li key={post.slug}>
                    <a href={`/blog/${post.slug}/`}>
                      {post.title}
                      <Icon name="ChevronLeft" size={15} />
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
        </aside>
      </div>
    );
  return (
    <section className="container page-content blog-index">
      <h1>مجله همه فن حریف</h1>
      <p>راهنماهای کاربردی نظافت، تعمیرات و نگهداری خانه</p>
      {!!categories.length && (
        <nav className="blog-filters" aria-label="دسته‌بندی مقاله‌ها">
          {["", ...categories].map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={category === item}
              onClick={() => setCategory(item)}
            >
              {item || "همه مقاله‌ها"}
            </button>
          ))}
        </nav>
      )}
      {posts.length ? (
        <PostCards
          posts={posts.filter(
            (post) => !category || post.category === category,
          )}
        />
      ) : (
        <p>
          {data
            ? "هنوز مقاله‌ای منتشر نشده است."
            : "مقاله‌ها فعلاً در دسترس نیستند."}
        </p>
      )}
    </section>
  );
}
