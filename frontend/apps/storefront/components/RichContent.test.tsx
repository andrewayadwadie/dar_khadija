import { directionOf, type Locale } from "@dar-khadija/i18n";
import "@testing-library/jest-dom/vitest";
import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readSections, takeLead } from "@/lib/rich-content";
import { RichContent } from "./RichContent";

let reduced = false;
let comeIntoView: (() => void)[] = [];

beforeEach(() => {
  reduced = false;
  comeIntoView = [];
  vi.stubGlobal("matchMedia", () => ({
    matches: reduced,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: IntersectionObserverCallback) {
        comeIntoView.push(() =>
          callback(
            [{ isIntersecting: true, intersectionRatio: 1 } as IntersectionObserverEntry],
            this as never,
          ),
        );
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

function show(html: string, { look = "text", locale = "ar" }: Partial<Shown> = {}) {
  return render(
    <div dir={directionOf(locale)} lang={locale}>
      <RichContent sections={readSections(html)} look={look} />
    </div>,
  ).container;
}
interface Shown {
  look: "text" | "story";
  locale: Locale;
}

describe("each allowed element", () => {
  it.each([
    ["h2", "<h2>الاستبدال</h2>"],
    ["h3", "<h3>الشروط</h3>"],
    ["p", "<p>خلال أسبوعين</p>"],
    ["strong", "<p><strong>مهم</strong></p>"],
    ["em", "<p><em>تقريبًا</em></p>"],
    ["br", "<p>سطر<br>وسطر</p>"],
  ])("draws %s", (name, html) => {
    const element = show(html).querySelector(name);
    expect(element).toBeInTheDocument();
    if (name !== "br") expect(element?.textContent).toBe(html.replace(/<[^>]+>/g, ""));
  });

  it("draws both kinds of lists", () => {
    show("<ul><li><p>أول</p></li><li><p>ثانٍ</p></li></ul><ol><li><p>خطوة</p></li></ol>");
    const [bullets, numbers] = screen.getAllByRole("list");
    expect(bullets?.tagName).toBe("UL");
    expect(bullets?.children).toHaveLength(2);
    expect(numbers?.tagName).toBe("OL");
  });

  it("draws links to the store, to other sites, emails and phones", () => {
    show(
      '<p><a href="/ar/about">من نحن</a> <a href="https://example.com/a">موقع</a> <a href="mailto:a@example.com">بريد</a> <a href="tel:+201012345678">هاتف</a></p>',
    );
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/ar/about",
      "https://example.com/a",
      "mailto:a@example.com",
      "tel:+201012345678",
    ]);
  });

  it("draws pictures with their description, and keeps their place before they load", () => {
    show('<img src="https://cdn.example.com/a.webp" alt="فستان" width="800" height="600">');
    const picture = screen.getByRole("img", { name: "فستان" });
    expect(picture).toHaveAttribute("width", "800");
    expect(picture).toHaveAttribute("height", "600");
  });

  it("gives a picture without a size a frame of a fixed shape", () => {
    show('<img src="https://cdn.example.com/a.webp" alt="فستان">');
    expect(screen.getByRole("img").parentElement).toHaveClass("aspect-[4/3]");
  });
});

it("draws nothing else, even if the cleaning had missed it", () => {
  const container = show(
    '<p onclick="alert(1)" style="color:red">نص <a href="javascript:alert(1)">رابط</a> <a href="//evil.example">آخر</a></p><iframe src="https://example.com"></iframe><script>alert(1)</script><blockquote>اقتباس</blockquote>',
  );
  expect(container.querySelector("iframe, script, blockquote, a")).toBeNull();
  expect(container.querySelector("p")?.getAttributeNames()).toEqual(["class"]);
  expect(container).toHaveTextContent("نص رابط آخر");
  expect(container).toHaveTextContent("اقتباس");
});

it("leaves out the empty lines of the editor", () => {
  const container = show("<p></p><p>&nbsp;</p><p>نص</p>\n<h2></h2>");
  expect(container.querySelectorAll("p, h2")).toHaveLength(1);
});

describe("in both directions", () => {
  const html =
    "<p>اتصلي على +20 10 1234 5678</p><ul><li>نقطة</li></ul><h2>عنوان</h2><p>نص</p><h2>مميزات</h2><h3>أ</h3><p>١</p><h3>ب</h3><p>٢</p>";

  it.each(["ar", "en"] as const)("follows the page in %s", (locale) => {
    for (const look of ["text", "story"] as const) {
      const container = show(html, { look, locale });
      expect(container.querySelector("ul")?.closest("[dir]")).toHaveAttribute(
        "dir",
        directionOf(locale),
      );
      // Only sides that turn with the direction.
      expect(container.innerHTML).not.toMatch(/\b(?:text|float)-(?:left|right)|\b[mp][lr]-\d/);
    }
  });

  it("keeps a phone number in one piece inside an Arabic sentence", () => {
    show(html);
    expect(screen.getByText("+20 10 1234 5678")).toHaveAttribute("dir", "ltr");
  });
});

describe("the movement of sections", () => {
  const html = "<p>مقدمة</p><h2>الاستبدال</h2><p>خلال أسبوعين</p>";
  const second = () => screen.getByText("الاستبدال").closest("section");

  it("shows the first section at once and the next ones when she reaches them", async () => {
    show(html);
    expect(screen.getByText("مقدمة").closest("section")).not.toHaveAttribute("data-reveal");
    expect(second()).toHaveStyle({ opacity: "0.001" });
    expect(second()?.style.transform).toContain("translateY");

    await act(async () => comeIntoView.forEach((show) => show()));
    await vi.waitFor(() => expect(second()).toHaveStyle({ opacity: "1" }));
  });

  it("only fades when she prefers less motion", async () => {
    reduced = true;
    show(html);
    expect(second()?.style.transform).not.toContain("translateY");

    await act(async () => comeIntoView.forEach((show) => show()));
    await vi.waitFor(() => expect(second()).toHaveStyle({ opacity: "1" }));
  });
});

describe("the about page", () => {
  it("puts a picture beside its text, and small headings on cards", () => {
    const container = show(
      '<h2>قصتنا</h2><p>البداية</p><img src="https://cdn.example.com/a.webp" alt="المشغل" width="8" height="6"><h2>ليه دار خديجة؟</h2><h3>خامات</h3><p>مختارة</p><h3>توصيل</h3><p>لكل مصر</p>',
      { look: "story" },
    );
    const [story, why] = container.querySelectorAll("section");
    expect(story?.children).toHaveLength(2);
    expect(story?.children[1]).toContainElement(screen.getByRole("img"));
    expect(why?.lastElementChild?.children).toHaveLength(2);
  });

  it("uses the first paragraph as its lead, and only a paragraph", () => {
    const [lead, rest] = takeLead(readSections("<p>متجر <em>مصري</em></p><h2>قصتنا</h2><p>نص</p>"));
    expect(lead).toBe("متجر مصري");
    expect(rest).toHaveLength(1);

    expect(takeLead(readSections("<h2>قصتنا</h2><p>نص</p>"))[0]).toBeNull();
    expect(takeLead([])).toEqual([null, []]);
  });
});
