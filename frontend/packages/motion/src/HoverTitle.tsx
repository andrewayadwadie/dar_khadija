import type { ReactNode } from "react";
import { Butterfly } from "./Butterfly";

export interface HoverTitleProps {
  as?: "h2" | "h3" | "span";
  className?: string;
  children: ReactNode;
}

/** A title that answers the pointer. The butterfly sits in the margin, so nothing moves. */
export function HoverTitle({ as: Element = "h2", className = "", children }: HoverTitleProps) {
  return (
    <Element
      className={`group/title relative w-fit transition-colors duration-base hover:text-accent-text ${className}`}
    >
      <Butterfly className="pointer-events-none absolute end-full top-1/2 me-1 -translate-y-1/2 opacity-0 transition-opacity duration-base group-hover/title:opacity-100" />
      {children}
    </Element>
  );
}
