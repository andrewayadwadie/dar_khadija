import { RevealWords } from "@dar-khadija/motion";
import { Breadcrumbs, type BreadcrumbsProps } from "@dar-khadija/ui";
import type { ReactNode } from "react";
import { focusTitle } from "@/lib/focus-title";

export interface PageHeaderProps {
  /** The page's only h1. */
  title: string;
  /** The title holds one line: for a name that only comes once the page has loaded. */
  titleOneLine?: boolean;
  lead?: string;
  /** The lead still waits for data: its place is kept, so the page does not move when it comes. */
  leadPending?: boolean;
  breadcrumbs?: BreadcrumbsProps["items"];
  /** The page's main button, at the inline end. */
  action?: ReactNode;
  /** When it takes the place of another step on the same page. */
  takesFocus?: boolean;
}

export function PageHeader({
  title,
  titleOneLine,
  lead,
  leadPending,
  breadcrumbs,
  action,
  takesFocus,
}: PageHeaderProps) {
  return (
    <div
      ref={takesFocus ? focusTitle : undefined}
      className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4"
    >
      <div className={`grid gap-1 ${titleOneLine ? "min-w-0 flex-1 basis-80" : ""}`}>
        {breadcrumbs && <Breadcrumbs items={breadcrumbs} />}
        <RevealWords
          as="h1"
          tabIndex={takesFocus ? -1 : undefined}
          className={`font-display text-heading-1 text-ink-heading outline-none ${titleOneLine ? "truncate" : "wrap-anywhere"}`}
        >
          {title}
        </RevealWords>
        {lead && (
          <p
            className={`text-body text-ink-muted ${leadPending ? "invisible" : ""}`}
            aria-hidden={leadPending}
          >
            {lead}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}
