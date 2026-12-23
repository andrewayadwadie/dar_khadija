import { cx } from "../cx";

/**
 * The check that is drawn once when something she waited for has worked, such as her order. It is decoration: the
 * heading beside it says what happened. For a visitor who asked for less movement it is simply there.
 */
export function SuccessMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "grid size-24 place-items-center rounded-full bg-surface-brand text-accent-text",
        "motion-safe:animate-[mark-appear_var(--motion-base)_ease-out_both]",
        className,
      )}
    >
      <svg
        data-drawn
        viewBox="0 0 24 24"
        fill="none"
        className="size-12 motion-safe:animate-[mark-draw_400ms_cubic-bezier(.22,1,.36,1)_150ms_both]"
      >
        <path
          d="M5 12.5l4.5 4.5L19 7.5"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
