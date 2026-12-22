import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { ProductTags } from "./ProductTags";

it("links each tag to the pieces that have it, in the page's language and tab order", async () => {
  render(
    <>
      <button>Before</button>
      <ProductTags
        locale="ar"
        label="وسوم المنتج"
        tags={[
          { slug: "evening-dresses", name: "فساتين سهرة" },
          { slug: "satin", name: "ساتان" },
        ]}
      />
    </>,
  );

  expect(screen.getByRole("list", { name: "وسوم المنتج" })).toBeVisible();
  const evening = screen.getByRole("link", { name: "#فساتين_سهرة" });
  const satin = screen.getByRole("link", { name: "#ساتان" });
  expect(evening).toHaveAttribute("href", "/ar/search?tag=evening-dresses");
  expect(satin).toHaveAttribute("href", "/ar/search?tag=satin");
  await userEvent.tab();
  await userEvent.tab();
  expect(evening).toHaveFocus();
  await userEvent.tab();
  expect(satin).toHaveFocus();
});

it("shows nothing without tags", () => {
  const { container } = render(<ProductTags locale="en" label="Product tags" tags={[]} />);
  expect(container).toBeEmptyDOMElement();
});
