"use client";

import { RevealWords } from "@dar-khadija/motion";
import { Button, Icon } from "@dar-khadija/ui";
import logoMark from "@dar-khadija/ui/brand/logo-mark-transparent.png";
import { Lock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { pathWithoutLocale, type Section } from "@/lib/navigation";
import { Main } from "./Page";

const ownerOnly: Section["permission"][] = ["admins.manage", "audit.read"];

/** For a page that was opened by its address. */
export function NoAccess({ section }: { section: Section }) {
  const t = useTranslations("dashboard");
  const locale = useLocale();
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
          {t("noAccess.title")}
        </RevealWords>
        <p className="text-body-lg text-ink-muted">
          {t(
            ownerOnly.includes(section.permission) ? "noAccess.owner" : "noAccess.ownerAndManager",
            {
              page: t(`nav.${section.key}`),
            },
          )}
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Button size="lg" href={`/${locale}/orders`}>
            {t("noAccess.orders")}
          </Button>
          <Button size="lg" variant="ghost" href={`/${locale}`}>
            {t("nav.overview")}
          </Button>
        </div>
      </div>
    </Main>
  );
}
