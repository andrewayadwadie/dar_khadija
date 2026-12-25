import type { Locale } from "@dar-khadija/i18n";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { expect, it } from "vitest";
import ar from "../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../packages/i18n/src/messages/en.json";
import type { PublicReview } from "@/lib/reviews";
import { ReviewCard } from "./ReviewCard";
import { reviewOf } from "./testing";

const show = (more: Partial<PublicReview> = {}, locale: Locale = "ar", short?: boolean) =>
  render(
    <NextIntlClientProvider locale={locale} messages={{ ar, en }[locale]} timeZone="Africa/Cairo">
      <ReviewCard review={reviewOf(1, more)} locale={locale} short={short} />
    </NextIntlClientProvider>,
  );

it("has the stars, the comment, the name, the full date and the way to the product", () => {
  show({ rating: 4, comment: "قماش جميل" });

  expect(screen.getByRole("img", { name: "٤ من ٥" })).toBeInTheDocument();
  expect(screen.getByText("قماش جميل")).toBeInTheDocument();
  expect(screen.getByText("سارة م.").tagName).toBe("BDI");
  // Half past eleven at night in London is already the next day in Cairo.
  expect(screen.getByText("٢١ ديسمبر ٢٠٢٦")).toHaveAttribute("dateTime", "2026-12-20T23:30:00Z");
  const product = screen.getByRole("link", { name: "المنتج: عباية كريب" });
  expect(product).toHaveTextContent("عباية كريب");
  expect(product).toHaveAttribute("href", "/ar/p/crepe-abaya");
});

it("says that the purchase is verified only when it is", () => {
  const { unmount } = show();
  expect(screen.queryByText("شراء موثّق")).toBeNull();
  unmount();
  show({ isVerified: true });
  expect(screen.getByText("شراء موثّق")).toBeInTheDocument();
});

it("shows the comment as she wrote it: HTML as text, her lines, and in its own direction", () => {
  show({ comment: "Lovely <b>fabric</b>\nand a good cut" }, "ar");
  const comment = screen.getByText(/Lovely/);
  expect(comment.textContent).toBe("Lovely <b>fabric</b>\nand a good cut");
  expect(comment.querySelector("b")).toBeNull();
  expect(comment).toHaveClass("whitespace-pre-line");
  expect(comment).toHaveAttribute("dir", "auto");
  expect(comment).not.toHaveClass("line-clamp-6");
});

it("speaks English on the English site and leaves the comment alone", () => {
  show(
    { isVerified: true, name: "Customer 0042", product: { slug: "abaya", name: "Crepe abaya" } },
    "en",
    true,
  );
  expect(screen.getByRole("img", { name: "5 out of 5" })).toBeInTheDocument();
  expect(screen.getByText("Verified purchase")).toBeInTheDocument();
  expect(screen.getByText("21 December 2026")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Product: Crepe abaya" })).toHaveAttribute(
    "href",
    "/en/p/abaya",
  );
  expect(screen.getByText("تعليق 1")).toHaveClass("line-clamp-6");
});
