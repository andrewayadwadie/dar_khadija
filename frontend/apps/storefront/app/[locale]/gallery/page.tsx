import { isLocale, type Locale } from "@dar-khadija/i18n";
import logo from "@dar-khadija/ui/brand/logo-full-on-pattern.png";
import pattern from "@dar-khadija/ui/brand/pattern-background.png";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import type { PublicReview } from "@/lib/reviews";

/** Read when the app is built: a release build answers with the normal 404 page. */
const enabled = process.env.NODE_ENV === "development" || process.env.ENABLE_GALLERY === "true";

export const metadata: Metadata = { robots: { index: false, follow: false } };

const words = {
  ar: [
    { id: 1, name: "مريم", rating: 5, comment: "المقاس مضبوط والقماش مريح." },
    { id: 2, name: "هنا", rating: 5, comment: "التفصيل جميل والتوصيل كان سريع." },
    { id: 3, name: "نور", rating: 4, comment: "لون الشنطة زي ما ظهر في الصور." },
    { id: 4, name: "ندى", rating: 5, comment: "العباية خفيفة ومناسبة للخروج كل يوم." },
  ],
  en: [
    { id: 1, name: "Mariam", rating: 5, comment: "True to size and comfortable fabric." },
    { id: 2, name: "Hana", rating: 5, comment: "Lovely tailoring and quick delivery." },
    { id: 3, name: "Nour", rating: 4, comment: "The bag colour matches the photos." },
    {
      id: 4,
      name: "Nada",
      rating: 5,
      comment: "The abaya is lightweight and easy to wear every day.",
    },
  ],
};

const sampleReviews = (locale: Locale): PublicReview[] =>
  words[locale].map((review, index) => ({
    ...review,
    isVerified: index % 2 === 0,
    sentAt: `2026-12-${20 - index}T10:00:00Z`,
    product: { slug: "best-sellers", name: locale === "ar" ? "عباية كريب" : "Crepe abaya" },
  }));

export default async function GalleryPage({ params }: PageProps<"/[locale]/gallery">) {
  const { locale } = await params;
  if (!enabled || !isLocale(locale)) notFound();
  setRequestLocale(locale);
  const [{ Gallery }, { ReviewsCarousel }, messages] = await Promise.all([
    import("@dar-khadija/ui/gallery"),
    import("@/components/home/ReviewsCarousel"),
    getMessages({ locale }),
  ]);
  const reviews = messages.storefront.reviews;

  return (
    <Gallery
      productCardImages={[
        { url: pattern, alt: locale === "ar" ? "نقشة دار خديجة" : "Dar Khadija pattern" },
        { url: logo, alt: locale === "ar" ? "شعار دار خديجة" : "Dar Khadija logo" },
      ]}
    >
      <NextIntlClientProvider messages={{ storefront: { reviews } }}>
        <ReviewsCarousel
          title={reviews.title}
          reviews={sampleReviews(locale)}
          locale={locale}
          first
        />
      </NextIntlClientProvider>
    </Gallery>
  );
}
