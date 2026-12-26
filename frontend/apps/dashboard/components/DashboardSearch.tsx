"use client";

import { IconButton } from "@dar-khadija/ui";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { useSearchText } from "@/lib/search-text";
import { MAX_SEARCH } from "@/app/[locale]/(admin)/orders/filters";

export function DashboardSearch() {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const router = useRouter();
  const search = useSearchText();
  const field = useRef<HTMLInputElement>(null);
  return (
    <form
      role="search"
      autoComplete="off"
      onSubmit={(event) => {
        event.preventDefault();
        search.submit(field.current?.value ?? "");
        router.push(`/${locale}/search`);
      }}
      className="flex h-11 min-w-0 items-center gap-2 rounded-pill bg-surface-sunken ps-4 pe-1 text-ink-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus"
    >
      {/* No name: a native submission cannot put a phone number into the address either. */}
      <input
        key={search.key}
        ref={field}
        type="search"
        defaultValue={search.text}
        maxLength={MAX_SEARCH}
        aria-label={t("search")}
        placeholder={t("searchPlaceholder")}
        className="min-w-0 flex-1 bg-transparent text-body text-ink text-ellipsis outline-none placeholder:text-ink-muted"
      />
      <IconButton icon="search" label={t("search")} type="submit" size="sm" />
    </form>
  );
}
