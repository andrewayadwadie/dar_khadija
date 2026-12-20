import type { InputHTMLAttributes, Ref } from "react";

export interface SlugFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint: string;
  error?: string;
  prefix: string;
  ref?: Ref<HTMLInputElement>;
}

/** The link as it will read in the store: the address before it, the slug typed after. */
export function SlugField({ label, hint, error, prefix, id, ...rest }: SlugFieldProps) {
  const own = `slug-${prefix.length}`;
  const inputId = id ?? own;
  return (
    <div className="grid gap-1.5" dir="ltr">
      <label htmlFor={inputId} className="text-label text-ink" dir="auto">
        {label}
      </label>
      <div
        className={`flex h-12 items-stretch overflow-hidden rounded-sm border-[1.5px] bg-surface-raised shadow-xs focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-focus ${error ? "border-danger" : "border-line-strong"}`}
      >
        <span className="flex items-center border-e border-line bg-surface-sunken px-3 text-body-sm text-ink-muted">
          {prefix}
        </span>
        <input
          {...rest}
          id={inputId}
          lang="en"
          aria-invalid={error ? true : undefined}
          aria-describedby={`${inputId}-message`}
          className="min-w-0 flex-1 bg-transparent px-3 text-body text-ink outline-none"
        />
      </div>
      <p
        id={`${inputId}-message`}
        dir="auto"
        className={`text-body-sm ${error ? "text-danger" : "text-ink-muted"}`}
      >
        {error ?? hint}
      </p>
    </div>
  );
}
