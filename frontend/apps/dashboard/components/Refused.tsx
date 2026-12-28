"use client";

import { RevealWords } from "@dar-khadija/motion";
import { Icon } from "@dar-khadija/ui";
import logoMark from "@dar-khadija/ui/brand/logo-mark-transparent.png";
import { Lock } from "lucide-react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { pathWithoutLocale } from "@/lib/navigation";
import { Main } from "./Page";

/** In the place of a page that may not be opened: why, and what to do now. */
export function Refused({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children: ReactNode;
}) {
  const path = pathWithoutLocale(usePathname());

  return (
    <Main>
      <div className="m-auto flex max-w-130 flex-col items-center gap-4 text-center">
        <div className="relative grid size-40 place-items-center rounded-full bg-surface-brand">
          <Image src={logoMark} alt="" height={108} className="h-27 w-auto" />
          <span className="absolute end-1.5 bottom-1.5 grid size-12 place-items-center rounded-full bg-surface-raised text-accent-text shadow-md">
            <Icon name={Lock} size={22} />
          </span>
        </div>
        <p
          dir="ltr"
          className="max-w-full truncate rounded-pill bg-surface-sunken px-3 py-1 text-caption text-ink-muted"
        >
          403 • {path}
        </p>
        <RevealWords as="h1" className="font-display text-heading-1 text-ink-heading">
          {title}
        </RevealWords>
        <p className="text-body-lg text-ink-muted">{text}</p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">{children}</div>
      </div>
    </Main>
  );
}
