/** A small butterfly in the style of the icon set. It is not the logo. */
export function Butterfly({ size = 20, className }: { size?: number; className?: string }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M12 8v10" />
      <path d="M12 8l-2-3M12 8l2-3" />
      <path d="M12 11C10 6 4 4 3 7c-1 4 3 6 9 6" />
      <path d="M12 11c2-5 8-7 9-4 1 4-3 6-9 6" />
      <path d="M12 13c-4 0-7 2-6 5 1 2 5 1 6-3" />
      <path d="M12 13c4 0 7 2 6 5-1 2-5 1-6-3" />
    </svg>
  );
}
