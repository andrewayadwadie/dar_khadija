import { type ReactNode, useId } from "react";

/** One part of the checkout, such as the delivery. */
export function CheckoutSection({
  title,
  action,
  children,
}: {
  title: string;
  /** A link beside the title. */
  action?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="grid grid-cols-1 gap-5 rounded-lg bg-surface-raised p-5 shadow-sm md:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 id={id} className="text-title-lg text-ink-heading">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}
