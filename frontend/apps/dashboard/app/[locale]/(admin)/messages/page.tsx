import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { MessageList } from "./MessageList";

export const generateMetadata = titled((t) => t.messages.title);

export default async function MessagesPage({ params }: PageProps<"/[locale]/messages">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  return (
    <Main>
      <Suspense>
        <MessageList />
      </Suspense>
    </Main>
  );
}
