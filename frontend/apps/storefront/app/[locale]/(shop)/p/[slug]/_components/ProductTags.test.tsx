import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { ProductTags } from "./ProductTags";

it("preserves localized tags and skips them in the keyboard tab order", async () => {
  render(
    <>
      <button>Before</button>
      <ProductTags
        label="وسوم المنتج"
        tags={[
          { slug: "evening-dresses", name: "فساتين سهرة" },
          { slug: "satin", name: "ساتان" },
        ]}
      />
      <button>After</button>
    </>,
  );

  expect(screen.getByRole("list", { name: "وسوم المنتج" })).toHaveTextContent("#فساتين_سهرة");
  expect(screen.getByText("#ساتان")).toBeVisible();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  await userEvent.tab();
  expect(screen.getByRole("button", { name: "Before" })).toHaveFocus();
  await userEvent.tab();
  expect(screen.getByRole("button", { name: "After" })).toHaveFocus();
});
