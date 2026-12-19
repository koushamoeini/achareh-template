import React from "react";
import Script from "next/script";

export const metadata = {
  icons: { icon: "/assets/hame-fan-harif-mark.svg" },
  ...(process.env.GOOGLE_SITE_VERIFICATION && {
    verification: { google: process.env.GOOGLE_SITE_VERIFICATION },
  }),
};
export const viewport = { themeColor: "#f5f9fc" };

export default function RootLayout({ children }) {
  return (
    // The theme script sets data-theme on this element before hydration.
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <body>
        <Script src="/assets/theme-init-v3.js" strategy="beforeInteractive" />
        <div id="root">{children}</div>
      </body>
    </html>
  );
}
