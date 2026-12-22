import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { WriteAccess } from "@/lib/write-access";
import { SearchInsights } from "./SearchInsights";

export const generateMetadata = titled((t) => t.insights.title);

export default async function SearchInsightsPage({
  params,
}: PageProps<"/[locale]/insights/search">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  return (
    <Main>
      <WriteAccess permission="catalog.write" notice="dashboard.catalog.readOnly">
        {/* The tab and the dates are in the address, which is only known in the browser. */}
        <Suspense>
          <SearchInsights />
        </Suspense>
      </WriteAccess>
    </Main>
  );
}
