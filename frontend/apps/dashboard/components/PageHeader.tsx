import { RevealWords } from "@dar-khadija/motion";
import { Breadcrumbs, type BreadcrumbsProps } from "@dar-khadija/ui";
import type { ReactNode } from "react";
import { focusTitle } from "@/lib/focus-title";

export interface PageHeaderProps {
  /** The page's only h1. */
  title: string;
  lead?: string;
  breadcrumbs?: BreadcrumbsProps["items"];
  /** The page's main button, at the inline end. */
  action?: ReactNode;
  /** When it takes the place of another step on the same page. */
  takesFocus?: boolean;
}

export function PageHeader({ title, lead, breadcrumbs, action, takesFocus }: PageHeaderProps) {
  return (
    <div
      ref={takesFocus ? focusTitle : undefined}
      className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4"
    >
      <div className="grid gap-1">
        {breadcrumbs && <Breadcrumbs items={breadcrumbs} />}
        <RevealWords
          as="h1"
          tabIndex={takesFocus ? -1 : undefined}
          className="font-display text-heading-1 text-ink-heading outline-none"
        >
          {title}
        </RevealWords>
        {lead && <p className="text-body text-ink-muted">{lead}</p>}
      </div>
      {action}
    </div>
  );
}
