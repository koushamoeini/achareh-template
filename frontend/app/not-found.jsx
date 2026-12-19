import React from "react";
import { Brand } from "../src/shared/ui";

export default function MissingPage() {
  return (
    <main className="container page-content info-page prose">
      <Brand />
      <h1>صفحه پیدا نشد</h1>
      <p>
        ممکن است آدرس تغییر کرده باشد یا این خدمت در شهر انتخاب‌شده ارائه نشود.
      </p>
      <a className="button primary" href="/category/">
        مشاهدهٔ دسته‌بندی خدمات
      </a>
    </main>
  );
}
