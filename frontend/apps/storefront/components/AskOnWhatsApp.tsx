"use client";

import { Button, whatsAppLink } from "@dar-khadija/ui";

interface AskOnWhatsAppProps {
  title: string;
  lead: string;
  action: string;
  phone: string;
}

/** Below a policy, for what it did not answer. */
export function AskOnWhatsApp({ title, lead, action, phone }: AskOnWhatsAppProps) {
  return (
    <aside className="flex flex-wrap items-center justify-between gap-5 rounded-lg bg-surface-brand p-6">
      <div className="grid gap-1">
        <h2 className="text-title font-semibold text-ink">{title}</h2>
        <p className="text-label font-normal text-ink">{lead}</p>
      </div>
      <Button variant="secondary" size="lg" href={whatsAppLink(phone)}>
        {action}
      </Button>
    </aside>
  );
}
