import { useEffect, useEffectEvent } from "react";

/** The drawer reads the bag for itself, so a page that shows a total of its own is told when she is done there. */
const closings = new EventTarget();

/** The drawer is closed, and every change she made in it has its answer. */
export const bagClosed = () => void closings.dispatchEvent(new Event("closed"));

export function useBagClosed(then: () => void) {
  const onClosed = useEffectEvent(then);
  useEffect(() => {
    const listener = () => onClosed();
    closings.addEventListener("closed", listener);
    return () => closings.removeEventListener("closed", listener);
  }, []);
}
