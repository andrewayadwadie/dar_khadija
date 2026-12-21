import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../locale/LocaleProvider";
import { Breadcrumbs } from "./Breadcrumbs";
import { CategoryMenu } from "./CategoryMenu";
import { MobileMenu } from "./MobileMenu";
import { Tabs } from "./Tabs";

describe("Tabs", () => {
  const tabs = [
    { id: "details", label: "التفاصيل", content: "قطن" },
    { id: "size", label: "المقاس", content: "واسع" },
    { id: "delivery", label: "التوصيل", content: "يومين" },
  ];
  const selected = () => screen.getByRole("tab", { selected: true });

  it("shows the first panel, named by its tab", () => {
    render(<Tabs tabs={tabs} />);
    expect(selected()).toHaveTextContent("التفاصيل");
    expect(screen.getByRole("tabpanel", { name: "التفاصيل" })).toHaveTextContent("قطن");
  });

  it("follows the reading direction with the arrow keys", async () => {
    render(<Tabs tabs={tabs} />);
    await userEvent.tab();
    await userEvent.keyboard("{ArrowLeft}");
    expect(selected()).toHaveTextContent("المقاس");
    expect(selected()).toHaveFocus();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");
    expect(selected()).toHaveTextContent("التوصيل");
    await userEvent.keyboard("{Home}");
    expect(selected()).toHaveTextContent("التفاصيل");
    await userEvent.keyboard("{End}");
    expect(selected()).toHaveTextContent("التوصيل");
  });

  it("uses the other arrow in English", async () => {
    render(
      <LocaleProvider locale="en">
        <Tabs tabs={tabs} />
      </LocaleProvider>,
    );
    await userEvent.tab();
    await userEvent.keyboard("{ArrowRight}");
    expect(selected()).toHaveTextContent("المقاس");
  });

  it("is one stop for the Tab key", async () => {
    render(<Tabs tabs={tabs} />);
    await userEvent.tab();
    await userEvent.tab();
    expect(screen.getByRole("tabpanel")).toHaveFocus();
  });

  it("keeps its value when controlled, and needs no content", async () => {
    const onChange = vi.fn();
    render(
      <Tabs
        tabs={tabs.map(({ id, label }) => ({ id, label }))}
        value="details"
        onChange={onChange}
      />,
    );
    await userEvent.click(screen.getByRole("tab", { name: "المقاس" }));
    expect(onChange).toHaveBeenCalledWith("size");
    expect(selected()).toHaveTextContent("التفاصيل");
    expect(screen.queryByRole("tabpanel")).toBeNull();
  });
});

it("Breadcrumbs links everything but the current page", () => {
  render(
    <Breadcrumbs
      items={[
        { label: "الرئيسية", href: "/ar" },
        { label: "فساتين", href: "/ar/c/dresses" },
        { label: "ميدي" },
      ]}
    />,
  );
  expect(screen.getByRole("navigation", { name: "مسار التنقل" })).toBeInTheDocument();
  expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
    "/ar",
    "/ar/c/dresses",
  ]);
  expect(screen.getByText("ميدي")).toHaveAttribute("aria-current", "page");
});

describe("desktop category navigation", () => {
  const evening = { label: "فساتين السهرة والمناسبات الخاصة", href: "/ar/c/evening" };
  const dresses = {
    label: "فساتين",
    href: "/ar/c/dresses",
    category: true,
    children: [evening],
  };
  const bags = { label: "حقائب", href: "/ar/c/bags", category: true };
  const toggle = () => screen.getByRole("button", { name: "أقسام فساتين" });

  function renderMenu(width = 900) {
    const measure = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        return new DOMRect(0, 0, this.tagName === "NAV" ? width : 90, 40);
      });
    try {
      return render(<CategoryMenu links={[dresses, bags]} homeHref="/ar" />);
    } finally {
      measure.mockRestore();
    }
  }

  it("opens by hover and gives access to both the category and its children", async () => {
    renderMenu();
    await userEvent.hover(screen.getByRole("link", { name: "فساتين", exact: true }));
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "تسوّقي كل فساتين" })).toHaveAttribute(
      "href",
      dresses.href,
    );
    expect(screen.getByRole("link", { name: evening.label })).toHaveClass("wrap-anywhere");
    expect(screen.getByRole("link", { name: bags.label })).toHaveAttribute("href", bags.href);
    expect(screen.queryByRole("button", { name: /حقائب/ })).toBeNull();
  });

  it("opens by Enter or click and Escape restores focus from a subcategory", async () => {
    renderMenu();
    const user = userEvent.setup();
    toggle().focus();
    await user.keyboard("{Enter}");
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    screen.getByRole("link", { name: evening.label }).focus();
    await user.keyboard("{Escape}");
    expect(toggle()).toHaveFocus();
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
    await user.click(toggle());
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    await user.click(toggle());
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
  });

  it("moves the categories that do not fit into More, including their children", async () => {
    renderMenu(105);
    expect(screen.queryByRole("link", { name: "فساتين", exact: true })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "المزيد" }));
    expect(screen.getByRole("link", { name: "فساتين" })).toHaveAttribute("href", dresses.href);
    expect(screen.getByRole("link", { name: evening.label })).toHaveAttribute(
      "href",
      "/ar/c/evening",
    );
    expect(screen.getByRole("link", { name: bags.label })).toBeVisible();
  });
});

it("expands mobile subcategories under their category and links to favourites", async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  const close = vi.fn();
  render(
    <MobileMenu
      open
      onClose={close}
      logoSrc="/logo.png"
      homeHref="/ar"
      links={[
        {
          label: "فساتين",
          href: "/ar/c/dresses",
          children: [{ label: "سهرة", href: "/ar/c/evening" }],
        },
        { label: "حقائب", href: "/ar/c/bags" },
      ]}
      shortcuts={[{ label: "المفضلة", href: "/ar/favorites", icon: "heart" }]}
      languageSwitch={false}
      themeToggle={false}
    />,
  );
  const button = screen.getByRole("button", { name: "أقسام فساتين" });
  expect(screen.queryByRole("link", { name: "سهرة" })).toBeNull();
  await userEvent.click(button);
  expect(button).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByRole("link", { name: "سهرة" })).toHaveAttribute("href", "/ar/c/evening");
  expect(screen.getByRole("link", { name: "فساتين" })).toHaveAttribute("href", "/ar/c/dresses");
  expect(screen.getByRole("link", { name: "المفضلة" })).toHaveAttribute("href", "/ar/favorites");
  await userEvent.click(button);
  expect(screen.queryByRole("link", { name: "سهرة" })).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "إغلاق" }));
  expect(close).toHaveBeenCalledOnce();
});
