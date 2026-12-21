import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { HomeSectionContent } from "@/lib/api";
import { HomeSection } from "./HomeSection";
import { HomeSections } from "./HomeSections";

function html(element: React.ReactElement) {
  const root = document.createElement("div");
  root.innerHTML = renderToStaticMarkup(element);
  return root;
}

it("puts the first title and content straight into the initial HTML", () => {
  const root = html(
    <HomeSection first title="وصل حديثاً">
      <p>تشكيلة الشتاء</p>
    </HomeSection>,
  );
  expect(root.querySelector("h2")).toHaveTextContent("وصل حديثاً");
  expect(root.querySelector("p")).toHaveTextContent("تشكيلة الشتاء");
  expect(root.querySelector("[data-reveal]")).toBeNull();
});

it("transitions later sections and reveals a linked HoverTitle word by word", () => {
  const root = html(<HomeSection title="وصل حديثاً" href="/ar/new" />);
  expect(root.querySelector("section[data-reveal]")).toBeTruthy();
  const link = root.querySelector('h2 a[href="/ar/new"]');
  expect(link?.querySelector("svg")).toBeTruthy();
  expect([...root.querySelectorAll("h2 [data-reveal]")].map((word) => word.textContent)).toEqual([
    "وصل",
    "حديثاً",
  ]);
});

const hero: HomeSectionContent = {
  type: "Hero",
  title: "الشتاء",
  subtitle: "موديلات جديدة",
  imageUrl: "https://cdn.test/hero.webp",
  buttonLink: "/new",
  buttonText: "تسوّقي",
};

it("skips unknown sections, preserves dashboard order and localizes internal links only", () => {
  const unknown = { ...hero, type: "Future" } as unknown as HomeSectionContent;
  const promo = {
    ...hero,
    type: "PromoBand",
    title: "تخفيضات",
    buttonLink: "https://example.com/sale",
  } as const;
  const root = html(<HomeSections locale="ar" sections={[unknown, promo, hero]} />);
  const sections = root.querySelectorAll("section");
  expect(sections).toHaveLength(2);
  expect(sections[0]).toHaveTextContent("تخفيضات");
  expect(sections[0]?.querySelector("[data-reveal]")).toBeNull();
  expect(sections[0]?.querySelector("a")).toHaveAttribute("href", "https://example.com/sale");
  expect(sections[0]?.querySelector("a")).toHaveClass("bg-secondary");
  expect(sections[1]?.querySelector("h1")).toHaveTextContent("الشتاء");
  expect(sections[1]?.querySelector("a")).toHaveAttribute("href", "/ar/new");
});

it("omits the promo when it has no title and leaves reviews to the gallery", () => {
  const root = html(
    <HomeSections
      locale="ar"
      sections={[
        { ...hero, type: "PromoBand", title: " " },
        { ...hero, type: "CustomerReviews" },
      ]}
    />,
  );
  expect(root.querySelector("section")).toBeNull();
});

it("renders a first hero and its picture without waiting on motion", () => {
  const root = html(<HomeSections locale="ar" sections={[hero]} />);
  expect(root.querySelector("img")).toHaveAttribute("src", hero.imageUrl);
  expect(root.querySelector("h1")).toHaveTextContent("الشتاء");
  expect(root.querySelector("[data-reveal]")).toBeNull();
});

it("fades the body text of later sections in by lines, and never splits an Arabic word", () => {
  const promo = { ...hero, type: "PromoBand", subtitle: "خصم على التشكيلة كلها" } as const;
  const root = html(<HomeSections locale="ar" sections={[hero, promo]} />);
  const [heroText, promoText] = [...root.querySelectorAll("section p")];
  expect(heroText?.querySelector("[data-reveal]")).toBeNull();
  expect(
    [...(promoText?.querySelectorAll("[data-reveal]") ?? [])].map((w) => w.textContent),
  ).toEqual(["خصم", "على", "التشكيلة", "كلها"]);
});
