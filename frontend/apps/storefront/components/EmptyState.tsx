import { Icon, type IconName } from "@dar-khadija/ui";
import type { ComponentProps, ReactNode } from "react";

/** Says that a list of hers holds nothing yet, and offers a way on. */
export function EmptyState({
  icon,
  title,
  lead,
  children,
  ...rest
}: Omit<ComponentProps<"section">, "className" | "title"> & {
  icon: IconName;
  title: string;
  lead?: string;
  /** The one button. */
  children: ReactNode;
}) {
  return (
    <section
      {...rest}
      className="grid justify-items-center gap-4 rounded-xl bg-surface-sunken px-6 py-16 text-center"
    >
      <Icon name={icon} size={40} className="text-ink-muted" />
      <h2 className="font-display text-heading-2 text-ink-heading">{title}</h2>
      {lead && <p className="max-w-115">{lead}</p>}
      {children}
    </section>
  );
}
