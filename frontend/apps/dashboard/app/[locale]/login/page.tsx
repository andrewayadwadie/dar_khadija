import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { titled } from "@/lib/metadata";
import { SignInForm } from "./SignInForm";

export const generateMetadata = titled((t) => t.auth.signIn.title);

export default async function LoginPage({ params }: PageProps<"/[locale]/login">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  return (
    <AuthFrame locale={locale}>
      <SignInForm />
    </AuthFrame>
  );
}
