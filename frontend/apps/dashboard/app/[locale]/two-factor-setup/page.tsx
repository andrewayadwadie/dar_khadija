import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { AuthHeader } from "@/components/auth/AuthHeader";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { RequiredSetup } from "./RequiredSetup";

export const generateMetadata = titled((t) => t.twoFactor.title);

/** During sign-in: there is no session yet, so no menu either. */
export default async function TwoFactorSetupPage({
  params,
}: PageProps<"/[locale]/two-factor-setup">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  return (
    <div className="mx-auto flex min-h-dvh max-w-max flex-col bg-surface">
      <div className="px-4 pt-6 lg:px-8">
        <AuthHeader />
      </div>
      <Main>
        <RequiredSetup />
      </Main>
    </div>
  );
}
