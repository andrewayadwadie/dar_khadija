import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { titled } from "@/lib/metadata";
import { NewPasswordForm } from "./NewPasswordForm";

export const generateMetadata = titled((t) => t.auth.newPassword.title);

export default async function ChangePasswordPage({
  params,
}: PageProps<"/[locale]/change-password">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  return (
    <AuthFrame locale={locale}>
      <NewPasswordForm />
    </AuthFrame>
  );
}
