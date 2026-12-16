import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { AuditLog } from "./AuditLog";

export const generateMetadata = titled((t) => t.audit.title);

export default async function AuditLogPage({ params }: PageProps<"/[locale]/settings/audit-log">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  return (
    <Main>
      {/* The filters are in the address, which is only known in the browser. */}
      <Suspense>
        <AuditLog />
      </Suspense>
    </Main>
  );
}
