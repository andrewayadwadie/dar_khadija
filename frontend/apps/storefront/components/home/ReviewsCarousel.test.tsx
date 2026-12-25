import type { Locale } from "@dar-khadija/i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ar from "../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../packages/i18n/src/messages/en.json";
import { reviewOf } from "../reviews/testing";
import { ReviewsCarousel } from "./ReviewsCarousel";

const reviews = [
  reviewOf(1, { name: "مريم", comment: "المقاس مضبوط" }),
  reviewOf(2, { name: "هنا", comment: "جودة ممتازة", rating: 4 }),
  reviewOf(3, { name: "نور", comment: "القماش مريح" }),
  reviewOf(4, { name: "ندى", comment: "اللون جميل", rating: 4 }),
];

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => vi.unstubAllGlobals());

function carousel(locale: Locale, sample = reviews) {
  const { storefront } = locale === "ar" ? ar : en;
  render(
    <NextIntlClientProvider locale={locale} messages={{ storefront }}>
      <ReviewsCarousel locale={locale} title={storefront.reviews.title} reviews={sample} first />
    </NextIntlClientProvider>,
  );
  return storefront.reviews;
}

function fakeScroll(track: HTMLElement, shown: number, rtl = false) {
  const stride = 320;
  const gap = 24;
  Object.defineProperties(track, {
    clientWidth: { value: shown * stride - gap },
    scrollWidth: { value: reviews.length * stride - gap },
  });
  [...track.children].forEach((item, index) =>
    Object.defineProperty(item, "offsetLeft", { value: stride * index * (rtl ? -1 : 1) }),
  );
  const scroll = vi.fn((target?: ScrollToOptions | number) => {
    track.scrollLeft = typeof target === "number" ? target : (target?.left ?? 0);
    fireEvent.scroll(track);
  });
  track.scrollTo = scroll;
  fireEvent.scroll(track);
  return scroll;
}

it("lets Arabic readers go forward and backward with a spoken position and no automatic scrolling", () => {
  const text = carousel("ar");
  const track = screen.getByRole("list", { name: text.title });
  const scroll = fakeScroll(track, 1, true);
  const previous = screen.getByRole("button", { name: text.previous });
  const next = screen.getByRole("button", { name: text.next });

  expect(track).toHaveClass("snap-x", "snap-mandatory", "motion-safe:scroll-smooth");
  expect(track).toHaveAttribute("dir", "rtl");
  expect(screen.getAllByRole("listitem")).toHaveLength(4);
  expect(screen.getByRole("status")).toHaveTextContent("١");
  expect(previous).toHaveAttribute("aria-disabled", "true");
  expect(scroll).not.toHaveBeenCalled();

  fireEvent.click(next);
  expect(scroll).toHaveBeenLastCalledWith({ left: -320 });
  expect(screen.getByRole("status")).toHaveTextContent("٢");
  expect(previous).toHaveAttribute("aria-disabled", "false");
  fireEvent.click(previous);
  expect(scroll).toHaveBeenLastCalledWith({ left: 0 });
  expect(previous).toHaveAttribute("aria-disabled", "true");
});

it("updates the visible range and stops at the end on a wide screen", () => {
  const text = carousel("en");
  const track = screen.getByRole("list", { name: text.title });
  const scroll = fakeScroll(track, 3);
  const next = screen.getByRole("button", { name: text.next });
  expect(screen.getByRole("status")).toHaveTextContent("Reviews 1–3 of 4");

  fireEvent.click(next);
  expect(scroll).toHaveBeenLastCalledWith({ left: 320 });
  expect(screen.getByRole("status")).toHaveTextContent("Reviews 2–4 of 4");
  expect(next).toHaveAttribute("aria-disabled", "true");
  fireEvent.click(next);
  expect(scroll).toHaveBeenCalledTimes(1);
});

it("omits an empty reviews section", () => {
  carousel("ar", []);
  expect(screen.queryByRole("list")).not.toBeInTheDocument();
});

it("cuts a long comment after six lines, and leads to all of them from its title", () => {
  const { storefront } = ar;
  render(
    <NextIntlClientProvider locale="ar" messages={{ storefront }}>
      <ReviewsCarousel
        locale="ar"
        title={storefront.reviews.title}
        href="/ar/reviews"
        reviews={reviews}
        first
      />
    </NextIntlClientProvider>,
  );
  expect(screen.getByText("المقاس مضبوط")).toHaveClass("line-clamp-6");
  expect(screen.getByRole("link", { name: storefront.reviews.title })).toHaveAttribute(
    "href",
    "/ar/reviews",
  );
});
