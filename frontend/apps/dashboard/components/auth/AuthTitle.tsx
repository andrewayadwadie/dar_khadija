import { RevealWords } from "@dar-khadija/motion";
import { Icon, type IconProps } from "@dar-khadija/ui";
import type { ReactNode } from "react";
import { focusTitle } from "@/lib/focus-title";

export interface AuthTitleProps {
  icon?: IconProps["name"];
  title: string;
  /** When it takes the place of another title on the same page. */
  takesFocus?: boolean;
  children: ReactNode;
}

export function AuthTitle({ icon, title, takesFocus, children }: AuthTitleProps) {
  return (
    <div ref={takesFocus ? focusTitle : undefined} className="grid gap-2">
      {icon && (
        <span className="grid size-14 place-items-center rounded-full bg-accent-soft text-accent-text">
          <Icon name={icon} size={26} />
        </span>
      )}
      <RevealWords
        as="h1"
        tabIndex={takesFocus ? -1 : undefined}
        className="font-display text-heading-1 text-ink-heading outline-none"
      >
        {title}
      </RevealWords>
      <p className="text-body text-ink-muted">{children}</p>
    </div>
  );
}
