import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CartItem } from "./CartItem";
import { FreeShippingProgress } from "./FreeShippingProgress";
import { OrderSummary } from "./OrderSummary";
import { ProductCard } from "./ProductCard";

describe("ProductCard", () => {
  const product = { name: "فستان ميدي بكسرات", price: 1295, href: "/ar/p/midi" };

  it("links to the product and shows the price", () => {
    render(<ProductCard {...product} />);
    expect(screen.getByRole("link", { name: product.name })).toHaveAttribute("href", product.href);
    expect(screen.getByText("١٬٢٩٥ ج.م")).toBeInTheDocument();
  });

  it("offers the pictures without adding a second link to the keyboard tab order", async () => {
    render(
      <ProductCard
        {...product}
        sizes="50vw"
        images={[
          { url: "/dress-front.webp", alt: "الواجهة" },
          { url: "/dress-back.webp", alt: "الظهر" },
        ]}
      />,
    );

    const user = userEvent.setup();
    expect(screen.getByRole("img", { name: "الواجهة" })).toHaveAttribute("sizes", "50vw");
    await user.tab();
    expect(screen.getByRole("button", { name: "صورة ١ من ٢" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("link", { name: product.name })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "صورة ٢ من ٢" }));
    expect(screen.getByRole("img", { name: "الظهر" })).toBeVisible();
  });

  it("hides actions without handlers", () => {
    render(<ProductCard {...product} />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows only the favourite when given onWish", async () => {
    const onWish = vi.fn();
    const { rerender } = render(<ProductCard {...product} onWish={onWish} />);
    expect(screen.queryByRole("button", { name: "أضيفي إلى الحقيبة" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "أضيفي للمفضلة" }));
    expect(onWish).toHaveBeenCalledWith(true);
    rerender(<ProductCard {...product} wished onWish={onWish} />);
    await userEvent.click(screen.getByRole("button", { name: "إزالة من المفضلة", pressed: true }));
    expect(onWish).toHaveBeenCalledWith(false);
  });

  it("adds to the bag", async () => {
    const onAdd = vi.fn();
    render(<ProductCard {...product} onAdd={onAdd} />);
    expect(screen.queryByRole("button", { name: "أضيفي للمفضلة" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "أضيفي إلى الحقيبة" }));
    expect(onAdd).toHaveBeenCalledOnce();
  });

  it("sold out: says so, with no price and no way to add it", () => {
    render(<ProductCard {...product} soldOut onAdd={vi.fn()} />);
    expect(screen.getByText("نفدت الكمية")).toBeInTheDocument();
    expect(screen.queryByText("١٬٢٩٥ ج.م")).toBeNull();
    expect(screen.queryByRole("button", { name: "أضيفي إلى الحقيبة" })).toBeNull();
  });

  it("shows up to two badges in the given order, each with its tone", () => {
    render(
      <ProductCard
        {...product}
        badges={[
          { tone: "sale", label: "−٢٠٪" },
          { tone: "warning", label: "بقي ٣ قطع فقط" },
          { tone: "new", label: "جديد" },
        ]}
      />,
    );
    const sale = screen.getByText("−٢٠٪");
    const lowStock = screen.getByText("بقي ٣ قطع فقط");
    expect(sale).toHaveClass("text-accent-text");
    expect(lowStock).toHaveClass("text-warning");
    expect(sale.compareDocumentPosition(lowStock) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText("جديد")).toBeNull();
  });

  it("strikes the old price through and says it was the price before", () => {
    render(<ProductCard {...product} price={1200} compareAt={1500} />);
    const old = screen.getByText("١٬٥٠٠ ج.م").closest("s");
    expect(old).toHaveTextContent("السعر السابق ١٬٥٠٠ ج.م");
    expect(screen.getByText("١٬٢٠٠ ج.م")).toBeInTheDocument();
  });

  it("draws four colour dots before the +N count", () => {
    const colors = ["وردي", "أسود", "أبيض", "كحلي"].map((name) => ({ name, hex: "red" }));
    render(<ProductCard {...product} colors={colors} moreColors={3} locale="en" />);
    const dots = screen.getByRole("img", { name: /Colours/ });
    expect(dots.querySelectorAll("span[style]")).toHaveLength(4);
    expect(dots).toHaveTextContent("+3");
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

describe("CartItem in the bag", () => {
  const line = { name: "فستان", price: 500, quantity: 2, onQuantity: vi.fn(), onRemove: vi.fn() };
  afterEach(() => vi.clearAllMocks());

  it("leads to the product by its name; the picture adds no second stop", () => {
    render(<CartItem {...line} href="/ar/p/dress" />);
    expect(screen.getByRole("link")).toHaveAccessibleName("فستان");
    expect(screen.getByRole("link")).toHaveAttribute("href", "/ar/p/dress");
    const picture = document.querySelector('a[aria-hidden="true"]');
    expect(picture).toHaveAttribute("href", "/ar/p/dress");
    expect(picture).toHaveAttribute("tabindex", "-1");
  });

  it("only shows a piece of an order: how many, and nothing to press", () => {
    render(<CartItem {...line} readOnly />);
    expect(screen.getByText("الكمية: ٢")).toBeInTheDocument();
    expect(screen.getByText("١٬٠٠٠ ج.م")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("takes no presses while it is busy, and keeps the focus", async () => {
    const { rerender } = render(<CartItem {...line} />);
    const remove = screen.getByRole("button", { name: "إزالة فستان" });
    await userEvent.click(remove);
    expect(line.onRemove).toHaveBeenCalledOnce();
    rerender(<CartItem {...line} busy />);
    expect(remove).toHaveFocus();
    await userEvent.click(remove);
    await userEvent.click(screen.getByRole("button", { name: "زيادة" }));
    expect(line.onRemove).toHaveBeenCalledOnce();
    expect(line.onQuantity).not.toHaveBeenCalled();
    expect(remove.closest("[aria-busy]")).toHaveAttribute("aria-busy", "true");
  });

  it("that cannot be bought any more has no stepper and no price, only Remove", async () => {
    render(<CartItem {...line} unavailable note="لم يعد متاحًا" />);
    expect(screen.queryByRole("group")).toBeNull();
    expect(screen.queryByText(/ج\.م/)).toBeNull();
    expect(screen.getByText("لم يعد متاحًا")).toBeVisible();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "إزالة فستان" }));
    expect(line.onRemove).toHaveBeenCalledOnce();
  });
});

it("CartItem shows several notes under each other, and nothing for none", () => {
  const { rerender } = render(
    <CartItem name="فستان" price={500} note={["تغيّر السعر", "قلّت الكمية"]} />,
  );
  expect(screen.getByText("تغيّر السعر").tagName).toBe("P");
  expect(screen.getByText("قلّت الكمية")).toBeVisible();
  rerender(<CartItem name="فستان" price={500} note={[]} />);
  expect(document.querySelector(".text-warning")).toBeNull();
});

it("OrderSummary shows no total and no button that it was not given", () => {
  render(<OrderSummary lines={[{ label: "المجموع الفرعي", value: 2590 }]} />);
  expect(screen.getAllByRole("definition")).toHaveLength(1);
  expect(screen.queryByText("الإجمالي")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});

it("OrderSummary dims its numbers while the server works them out again", () => {
  render(<OrderSummary lines={[{ label: "المجموع الفرعي", value: 2590 }]} busy />);
  expect(screen.getByRole("definition").closest("[aria-busy]")).toHaveAttribute(
    "aria-busy",
    "true",
  );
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

it("OrderSummary takes a label with a code that keeps its direction", () => {
  render(
    <OrderSummary
      lines={[
        { label: "المجموع", value: 1500 },
        {
          key: "discount",
          label: (
            <>
              الخصم (<bdi dir="ltr">EID20</bdi>)
            </>
          ),
          value: -300,
          tone: "discount",
          appear: true,
        },
      ]}
    />,
  );
  expect(screen.getAllByRole("term").map((label) => label.textContent)).toEqual([
    "المجموع",
    "الخصم (EID20)",
  ]);
  expect(screen.getByText("EID20")).toHaveAttribute("dir", "ltr");
  // The line fades in; its number is the final one at once.
  expect(screen.getByText("−٣٠٠ ج.م").parentElement).toHaveClass("starting:opacity-0");
  expect(screen.getByText("المجموع").parentElement).not.toHaveClass("starting:opacity-0");
});

describe("FreeShippingProgress", () => {
  const label = "التقدّم نحو الشحن المجاني";

  it("names the progress bar and announces how much is left", () => {
    const message = "أضيفي ٢٠٠ ج.م للشحن المجاني";
    render(
      <FreeShippingProgress threshold={1500} remaining={200} label={label} message={message} />,
    );

    const bar = screen.getByRole("progressbar", { name: label });
    expect(bar).toHaveAttribute("value", "1300");
    expect(bar).toHaveAttribute("max", "1500");
    expect(bar).toHaveAttribute("aria-valuetext", message);
    expect(screen.getByText(message)).toBeVisible();
  });

  it("shows only the reached message once shipping is free", () => {
    const message = "شحنكِ مجاني";
    render(<FreeShippingProgress threshold={1500} remaining={0} label={label} message={message} />);

    expect(screen.getByText(message)).toBeVisible();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });
});
