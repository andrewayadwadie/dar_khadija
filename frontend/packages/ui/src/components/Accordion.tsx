"use client";

import { type ReactNode, useId, useState } from "react";
import { Icon } from "./Icon";

export interface AccordionItem {
  id: string;
  label: string;
  /** Beside the label, for example how many choices are on. */
  note?: ReactNode;
  /** Open when it first shows. */
  defaultOpen?: boolean;
  content: ReactNode;
}

function Section({ label, note, defaultOpen = false, content }: AccordionItem) {
  const panel = useId();
  const [expanded, setExpanded] = useState(defaultOpen);

  return (
    <section className="border-b border-line">
      <h2>
        <button
          type="button"
          aria-controls={panel}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="flex min-h-12 w-full items-center justify-between gap-3 py-3 text-start font-semibold text-ink-heading"
        >
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
            {label}
            {note && <span className="text-body-sm font-normal text-ink-muted">{note}</span>}
          </span>
          <Icon name={expanded ? "minus" : "plus"} size={16} />
        </button>
      </h2>
      <div id={panel} hidden={!expanded} className="pb-5 text-ink-muted">
        {content}
      </div>
    </section>
  );
}

export function Accordion({ items }: { items: readonly AccordionItem[] }) {
  return (
    <div className="border-t border-line">
      {items.map((item) => (
        <Section key={item.id} {...item} />
      ))}
    </div>
  );
}
