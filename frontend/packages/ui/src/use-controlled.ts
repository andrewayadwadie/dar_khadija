import { useState } from "react";

/** With a value the owner decides; without one the component keeps it itself. */
export function useControlled<T>(
  value: T | undefined,
  initial: T,
  onChange?: (next: T) => void,
): [T, (next: T) => void] {
  const [own, setOwn] = useState(initial);
  return [
    value ?? own,
    (next) => {
      if (value === undefined) setOwn(next);
      onChange?.(next);
    },
  ];
}
