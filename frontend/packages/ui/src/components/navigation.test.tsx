import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../locale/LocaleProvider";
import { Breadcrumbs } from "./Breadcrumbs";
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
