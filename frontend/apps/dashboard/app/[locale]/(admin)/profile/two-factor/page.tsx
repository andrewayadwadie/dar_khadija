import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { OwnSetup } from "./OwnSetup";

export const generateMetadata = titled((t) => t.twoFactor.title);

export default async function ProfileTwoFactorPage({
  params,
}: PageProps<"/[locale]/profile/two-factor">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  return (
    <Main>
      <OwnSetup />
    </Main>
  );
}
