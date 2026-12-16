import { RevealWords } from "@dar-khadija/motion";
import { Icon, type IconProps } from "@dar-khadija/ui";
import type { ReactNode } from "react";

export interface AuthTitleProps {
  icon?: IconProps["name"];
  title: string;
  children: ReactNode;
}

export function AuthTitle({ icon, title, children }: AuthTitleProps) {
  return (
    <div className="grid gap-2">
      {icon && (
        <span className="grid size-14 place-items-center rounded-full bg-accent-soft text-accent-text">
          <Icon name={icon} size={26} />
        </span>
      )}
      <RevealWords as="h1" className="font-display text-heading-1 text-ink-heading">
        {title}
      </RevealWords>
      <p className="text-body text-ink-muted">{children}</p>
    </div>
  );
}
