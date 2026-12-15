import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LocaleProvider } from "../locale/LocaleProvider";
import { Badge } from "./Badge";
import { Price } from "./Price";
import { Rating } from "./Rating";

it("Badge always carries its word", () => {
  render(<Badge tone="sale">خصم</Badge>);
  expect(screen.getByText("خصم")).toBeInTheDocument();
});

describe("Price", () => {
  it("uses Arabic digits and ج.م by default", () => {
    render(<Price amount={1295} />);
    expect(screen.getByText("١٬٢٩٥ ج.م")).toBeInTheDocument();
  });

  it("uses Latin digits and EGP in English", () => {
    render(
      <LocaleProvider locale="en">
        <Price amount={1295} />
      </LocaleProvider>,
    );
    expect(screen.getByText("1,295 EGP")).toBeInTheDocument();
  });

  it("names the old price for screen readers and shows the discount", () => {
    const { container } = render(<Price amount={750} compareAt={1000} locale="en" />);
    expect(container.querySelector("s")).toHaveTextContent("Was 1,000 EGP");
    expect(screen.getByText("−25%")).toBeInTheDocument();
  });

  it.each([undefined, 500, 750])("with an old price of %s it is not on sale", (compareAt) => {
    const { container } = render(<Price amount={750} compareAt={compareAt} />);
    expect(container.querySelector("s")).toBeNull();
    expect(container).not.toHaveTextContent("خصم");
  });

  it("can leave the discount out, and takes another currency label", () => {
    const { container } = render(
      <Price amount={750} compareAt={1000} showDiscount={false} currency="جنيه" />,
    );
    expect(container).not.toHaveTextContent("خصم");
    expect(screen.getByText("٧٥٠ جنيه")).toBeInTheDocument();
  });
});

describe("Rating", () => {
  it("reads out the value in the page's language", () => {
    const { rerender } = render(<Rating value={4.5} count={38} />);
    expect(screen.getByRole("img", { name: "٤٫٥ من ٥ (٣٨)" })).toBeInTheDocument();
    rerender(<Rating value={4.5} locale="en" />);
    expect(screen.getByRole("img", { name: "4.5 out of 5" })).toBeInTheDocument();
  });

  it("keeps the value between 0 and 5", () => {
    render(<Rating value={9} locale="en" />);
    expect(screen.getByRole("img", { name: "5 out of 5" })).toBeInTheDocument();
  });
});
