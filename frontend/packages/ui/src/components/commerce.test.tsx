import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CartItem } from "./CartItem";
import { OrderSummary } from "./OrderSummary";
import { ProductCard } from "./ProductCard";

describe("ProductCard", () => {
  const product = { name: "فستان ميدي بكسرات", price: 1295, href: "/ar/p/midi" };

  it("links to the product and shows the price", () => {
    render(<ProductCard {...product} />);
    expect(screen.getByRole("link", { name: product.name })).toHaveAttribute("href", product.href);
    expect(screen.getByText("١٬٢٩٥ ج.م")).toBeInTheDocument();
  });

  it("keeps the favourite itself, or leaves it to its owner", async () => {
    const onWish = vi.fn();
    const { rerender } = render(<ProductCard {...product} />);
    await userEvent.click(screen.getByRole("button", { name: "أضيفي للمفضلة" }));
    expect(screen.getByRole("button", { name: "إزالة من المفضلة", pressed: true })).toBeVisible();

    rerender(<ProductCard key="owned" {...product} wished={false} onWish={onWish} />);
    await userEvent.click(screen.getByRole("button", { name: "أضيفي للمفضلة" }));
    expect(onWish).toHaveBeenCalledWith(true);
    expect(screen.getByRole("button", { name: "أضيفي للمفضلة" })).toBeInTheDocument();
  });

  it("adds to the bag", async () => {
    const onAdd = vi.fn();
    render(<ProductCard {...product} onAdd={onAdd} />);
    await userEvent.click(screen.getByRole("button", { name: "أضيفي إلى الحقيبة" }));
    expect(onAdd).toHaveBeenCalledOnce();
  });

  it("sold out: says so, with no price and no way to add it", () => {
    render(<ProductCard {...product} soldOut />);
    expect(screen.getByText("نفدت الكمية")).toBeInTheDocument();
    expect(screen.queryByText("١٬٢٩٥ ج.م")).toBeNull();
    expect(screen.queryByRole("button", { name: "أضيفي إلى الحقيبة" })).toBeNull();
  });

  it("names its colours and counts the ones that do not fit", () => {
    const colors = ["وردي", "أسود", "أبيض", "كحلي", "بيج"].map((name) => ({ name, hex: "red" }));
    render(<ProductCard {...product} colors={colors} />);
    expect(
      screen.getByRole("img", { name: "الألوان: وردي، أسود، أبيض، كحلي، بيج" }),
    ).toHaveTextContent("+١");
  });
});

describe("CartItem", () => {
  it("shows the price of the whole line and reports changes", async () => {
    const onQuantity = vi.fn();
    const onRemove = vi.fn();
    render(
      <CartItem
        name="فستان"
        price={500}
        quantity={2}
        onQuantity={onQuantity}
        onRemove={onRemove}
      />,
    );
    expect(screen.getByText("١٬٠٠٠ ج.م")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "زيادة" }));
    expect(onQuantity).toHaveBeenCalledWith(3);
    await userEvent.click(screen.getByRole("button", { name: "إزالة فستان" }));
    expect(onRemove).toHaveBeenCalledOnce();
  });

  it("updates its own price when nobody owns the quantity", async () => {
    render(<CartItem name="فستان" price={500} />);
    await userEvent.click(screen.getByRole("button", { name: "زيادة" }));
    expect(screen.getByText("١٬٠٠٠ ج.م")).toBeInTheDocument();
  });
});

it("OrderSummary formats its lines and has one main button", async () => {
  const onCheckout = vi.fn();
  render(
    <OrderSummary
      lines={[
        { label: "المجموع", value: 2590 },
        { label: "خصم", value: -300, tone: "discount" },
        { label: "الشحن", value: "مجاني", tone: "success" },
      ]}
      total={2290}
      onCheckout={onCheckout}
    />,
  );
  expect(screen.getByRole("heading", { name: "ملخص الطلب" })).toBeInTheDocument();
  expect(screen.getAllByRole("definition").map((value) => value.textContent)).toEqual([
    "٢٬٥٩٠ ج.م",
    "−٣٠٠ ج.م",
    "مجاني",
    "٢٬٢٩٠ ج.م",
  ]);
  await userEvent.click(screen.getByRole("button", { name: "إتمام الشراء" }));
  expect(onCheckout).toHaveBeenCalledOnce();
});
