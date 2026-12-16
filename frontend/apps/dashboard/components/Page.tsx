import type { ReactNode } from "react";
import { PageHeader, type PageHeaderProps } from "./PageHeader";

export interface PageProps extends PageHeaderProps {
  children: ReactNode;
}

/** The title and the content. Every dashboard page starts with this. */
export function Page({ children, ...header }: PageProps) {
  return (
    <Main>
      <PageHeader {...header} />
      {children}
    </Main>
  );
}

/** Where "skip to content" leads. */
export function Main({ children }: { children: ReactNode }) {
  return (
    <main
      id="content"
      tabIndex={-1}
      className="flex flex-1 flex-col gap-6 px-4 pt-6 pb-12 outline-none lg:px-8 lg:pt-8"
    >
      {children}
    </main>
  );
}
