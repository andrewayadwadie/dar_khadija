import { getLocale } from "next-intl/server";
import { NotFoundContent } from "@/components/NotFoundContent";
import { ShopFrame } from "@/components/ShopFrame";

export default async function NotFound() {
  const locale = await getLocale();

  return (
    <ShopFrame locale={locale}>
      <NotFoundContent locale={locale} />
    </ShopFrame>
  );
}
