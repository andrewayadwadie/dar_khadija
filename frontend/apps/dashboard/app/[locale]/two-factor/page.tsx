import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { titled } from "@/lib/metadata";
import { TwoFactorForm } from "./TwoFactorForm";

export const generateMetadata = titled((t) => t.auth.code.title);

export default async function TwoFactorPage({ params }: PageProps<"/[locale]/two-factor">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  return (
    <AuthFrame locale={locale}>
      <TwoFactorForm />
    </AuthFrame>
  );
}
