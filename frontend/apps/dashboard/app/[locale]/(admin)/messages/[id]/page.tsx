import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { MessageView } from "./MessageView";

export const generateMetadata = titled((t) => t.messages.message.text);

/** The email to the brand links here. */
export default async function MessagePage({ params }: PageProps<"/[locale]/messages/[id]">) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !/^[1-9]\d*$/.test(id) || Number(id) > 2_147_483_647) notFound();
  setRequestLocale(locale);
  return (
    <Main>
      <MessageView id={Number(id)} />
    </Main>
  );
}
