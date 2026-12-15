/** A light that passes over a placeholder. Still with reduced motion. */
export function Shimmer({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`relative block overflow-hidden bg-surface-sunken after:absolute after:inset-0 after:hidden after:animate-[shimmer_1.2s_linear_infinite] after:bg-linear-to-r after:from-transparent after:via-surface-raised after:to-transparent motion-safe:after:block rtl:after:[animation-direction:reverse] ${className}`}
    />
  );
}
