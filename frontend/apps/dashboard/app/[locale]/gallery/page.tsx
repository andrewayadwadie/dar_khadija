import { isLocale } from "@dar-khadija/i18n";
import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

/** Read when the app runs: a release sets none, and answers with the normal 404 page. */
const enabled = process.env.NODE_ENV === "development" || process.env.ENABLE_GALLERY === "true";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function GalleryPage({ params }: PageProps<"/[locale]/gallery">) {
  const { locale } = await params;
  if (!enabled || !isLocale(locale)) notFound();
  setRequestLocale(locale);
  const { Gallery } = await import("@dar-khadija/ui/gallery");

  return <Gallery />;
}
