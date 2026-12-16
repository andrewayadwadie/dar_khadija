import { getLocale } from "next-intl/server";
import { NotFoundContent } from "@/components/NotFoundContent";
import { Shell } from "@/components/Shell";

export default async function NotFound() {
  const locale = await getLocale();

  return (
    <Shell locale={locale} whileLoading="page">
      <NotFoundContent locale={locale} />
    </Shell>
  );
}
