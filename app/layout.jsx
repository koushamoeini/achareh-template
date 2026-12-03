import React from "react";
import Script from "next/script";

export const metadata = {
  icons: { icon: "/assets/khaneyar-mark-watermelon.svg" },
};
export const viewport = { themeColor: "#faf8f4" };

export default function RootLayout({ children }) {
  return (
    <html lang="fa" dir="rtl">
      <body>
        <Script src="/assets/theme-init-v3.js" strategy="beforeInteractive" />
        <div id="root">{children}</div>
      </body>
    </html>
  );
}
