import type { Locale } from "@dar-khadija/i18n";
import type { ReactNode } from "react";
import { TopBar } from "./TopBar";

export interface PageProps {
  locale: Locale;
  /** The page's only h1, shown in the top bar. */
  title: string;
  children: ReactNode;
}

/** The top bar and the content. Every dashboard page starts with this. */
export function Page({ locale, title, children }: PageProps) {
  return (
    <>
      <TopBar locale={locale} title={title} />
      <main
        id="content"
        tabIndex={-1}
        className="flex flex-1 flex-col gap-6 px-4 pt-6 pb-12 outline-none lg:px-8"
      >
        {children}
      </main>
    </>
  );
}
