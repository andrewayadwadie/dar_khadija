"use client";

import { cx } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { PopularSearches } from "./PopularSearches";
import { SearchReport } from "./SearchReport";
import { Synonyms } from "./Synonyms";

const tabs = ["report", "popular", "synonyms"] as const;
type Tab = (typeof tabs)[number];

/** What shoppers search for, and the two lists that answer it (008 US4). Each tab has its own address. */
export function SearchInsights() {
  const t = useTranslations("dashboard.insights");
  const path = usePathname();
  const router = useRouter();
  const params = useSearchParams();
  const tab = tabs.find((name) => name === params.get("tab")) ?? "report";
  // A text she took along from the report, until it is saved or she opens a tab herself.
  const [taken, setTaken] = useState<string>();
  const done = () => setTaken(undefined);

  /** Keeps the dates of the report, so that it is as she left it when she comes back. */
  function hrefOf(name: Tab) {
    const next = new URLSearchParams(params);
    if (name === "report") next.delete("tab");
    else next.set("tab", name);
    return next.size > 0 ? `${path}?${next}` : path;
  }

  function take(name: Tab, text: string) {
    setTaken(text);
    router.push(hrefOf(name));
  }

  return (
    <>
      <PageHeader title={t("title")} lead={t("lead")} />
      <nav aria-label={t("title")}>
        <ul className="flex flex-wrap gap-2">
          {tabs.map((name) => (
            <li key={name}>
              <Link
                href={hrefOf(name)}
                prefetch={false}
                aria-current={name === tab ? "page" : undefined}
                onClick={done}
                className={cx(
                  "inline-flex h-11 items-center rounded-pill border px-4.5 text-label whitespace-nowrap transition-colors",
                  name === tab
                    ? "border-transparent bg-secondary font-semibold text-on-secondary"
                    : "border-line bg-surface-raised text-ink hover:bg-surface-sunken",
                )}
              >
                {t(`tabs.${name}`)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {tab === "report" && (
        <SearchReport
          onPopular={(text) => take("popular", text)}
          onSynonym={(text) => take("synonyms", text)}
        />
      )}
      {tab === "popular" && <PopularSearches taken={taken} onDone={done} />}
      {tab === "synonyms" && <Synonyms taken={taken} onDone={done} />}
    </>
  );
}
