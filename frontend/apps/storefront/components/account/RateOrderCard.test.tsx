import { screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { accountPage } from "./accountPage";
import { RateOrderCard } from "./RateOrderCard";

const dress = {
  productId: 7,
  slug: "evening-dress",
  name: "Evening dress",
  imageUrl: "https://cdn.test/dress.webp",
  rating: null,
};
const scarf = {
  productId: 8,
  slug: "silk-scarf",
  name: "Silk scarf",
  imageUrl: null,
  rating: 4,
};

it("leads to the form on the page of each product", () => {
  accountPage().open(<RateOrderCard locale="en" products={[dress, scarf]} />);

  expect(screen.getByRole("heading", { level: 2, name: "Rate what you bought" })).toBeVisible();
  const rowOf = (name: string) =>
    within(
      screen
        .getAllByRole("listitem")
        .filter((row) => within(row).queryByText(name))[0] as HTMLElement,
    );
  const rate = rowOf("Evening dress").getByRole("link", { name: "Rate Evening dress" });
  expect(rate).toHaveAttribute("href", "/en/p/evening-dress#rate");
  expect(rate).toHaveTextContent("Rate this product");
  expect(rowOf("Evening dress").queryByRole("img", { name: /of 5/ })).toBeNull();

  expect(rowOf("Silk scarf").getByRole("img", { name: "4 out of 5" })).toBeVisible();
  const change = rowOf("Silk scarf").getByRole("link", {
    name: "Change your rating of Silk scarf",
  });
  expect(change).toHaveAttribute("href", "/en/p/silk-scarf#rate");
  expect(change).toHaveTextContent("Change");
});

it("speaks Arabic", () => {
  accountPage().open(
    <RateOrderCard
      locale="ar"
      products={[
        { ...dress, name: "فستان سهرة" },
        { ...scarf, name: "وشاح" },
      ]}
    />,
    "ar",
  );

  expect(screen.getByRole("heading", { name: "قيّمي مشترياتكِ" })).toBeVisible();
  expect(screen.getByRole("link", { name: "قيّمي فستان سهرة" })).toHaveTextContent("قيّمي المنتج");
  expect(screen.getByRole("link", { name: "تعديل تقييم وشاح" })).toHaveTextContent("تعديل");
  expect(screen.getByRole("img", { name: "٤ من ٥" })).toBeVisible();
});
