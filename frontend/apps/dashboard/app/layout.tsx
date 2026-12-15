import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "لوحة تحكم دار خديجة" };

/** Blank until the branded shell replaces it, with one layout per language. */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
