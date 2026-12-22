export interface FreeShippingProgressProps {
  threshold: number;
  remaining: number;
  /** The accessible name of the bar. */
  label: string;
  /** Localized remaining amount or confirmation that shipping is free. */
  message: string;
}

export function FreeShippingProgress({
  threshold,
  remaining,
  label,
  message,
}: FreeShippingProgressProps) {
  if (remaining === 0) return <p className="text-body-sm font-medium text-success">{message}</p>;

  return (
    <div className="grid gap-2">
      <p className="text-body-sm">{message}</p>
      <progress
        aria-label={label}
        aria-valuetext={message}
        max={threshold}
        value={threshold - remaining}
        className="block h-2 w-full appearance-none overflow-hidden rounded-full border border-line-strong bg-surface-raised [&::-moz-progress-bar]:bg-accent-text [&::-webkit-progress-bar]:bg-surface-raised [&::-webkit-progress-value]:bg-accent-text"
      />
    </div>
  );
}
