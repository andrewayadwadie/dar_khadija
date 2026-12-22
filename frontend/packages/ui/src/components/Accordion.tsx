"use client";

import { type ReactNode, useId, useState } from "react";
import { Icon } from "./Icon";

export interface AccordionItem {
  id: string;
  label: string;
  content: ReactNode;
}

function Section({ label, content }: AccordionItem) {
  const panel = useId();
  const [expanded, setExpanded] = useState(false);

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
          {label}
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
