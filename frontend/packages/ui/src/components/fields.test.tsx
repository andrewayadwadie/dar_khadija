import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Checkbox } from "./Checkbox";
import { QuantityStepper } from "./QuantityStepper";
import { Select } from "./Select";
import { TextArea } from "./TextArea";
import { TextField } from "./TextField";

describe("TextField", () => {
  it("links its label and hint", () => {
    render(<TextField label="الاسم" hint="زي ما هو في البطاقة" />);
    expect(screen.getByRole("textbox", { name: "الاسم" })).toHaveAccessibleDescription(
      "زي ما هو في البطاقة",
    );
  });

  it("shows the error instead of the hint", () => {
    render(<TextField label="الاسم" hint="hint" error="اكتبي اسمك" />);
    const input = screen.getByRole("textbox", { name: "الاسم" });
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription("اكتبي اسمك");
    expect(screen.queryByText("hint")).toBeNull();
  });

  it.each(["email", "tel", "url"])("types %s from left to right", (type) => {
    render(<TextField label="x" type={type} />);
    expect(screen.getByRole("textbox")).toHaveAttribute("dir", "ltr");
  });

  it("works controlled and uncontrolled", async () => {
    const onChange = vi.fn();
    render(
      <>
        <TextField label="a" defaultValue="1" />
        <TextField label="b" value="1" onChange={onChange} />
      </>,
    );
    await userEvent.type(screen.getByLabelText("a"), "2");
    await userEvent.type(screen.getByLabelText("b"), "2");
    expect(screen.getByLabelText("a")).toHaveValue("12");
    expect(screen.getByLabelText("b")).toHaveValue("1");
    expect(onChange).toHaveBeenCalledOnce();
  });
});

describe("TextArea", () => {
  it("links its label and shows the error instead of the hint", async () => {
    render(<TextArea label="وصف قصير" hint="حتى ٣٠٠ حرف" error="النص أطول" />);
    const area = screen.getByRole("textbox", { name: "وصف قصير" });
    expect(area.tagName).toBe("TEXTAREA");
    expect(area).toBeInvalid();
    expect(area).toHaveAccessibleDescription("النص أطول");
    await userEvent.type(area, "سطر{Enter}سطر");
    expect(area).toHaveValue("سطر\nسطر");
  });
});

describe("Select", () => {
  const options = ["القاهرة", { value: "giza", label: "الجيزة" }];

  it("starts on the placeholder, which cannot be chosen", () => {
    render(<Select label="المحافظة" placeholder="اختاري المحافظة" options={options} />);
    expect(screen.getByRole("combobox", { name: "المحافظة" })).toHaveDisplayValue(
      "اختاري المحافظة",
    );
    expect(screen.getByRole("option", { name: "اختاري المحافظة" })).toBeDisabled();
  });

  it("gives the chosen value", async () => {
    const onChange = vi.fn();
    render(
      <Select
        label="المحافظة"
        options={options}
        onChange={(event) => onChange(event.target.value)}
      />,
    );
    await userEvent.selectOptions(screen.getByRole("combobox"), "الجيزة");
    expect(onChange).toHaveBeenCalledWith("giza");
  });

  it("links its error", () => {
    render(<Select label="المحافظة" options={options} error="اختاري المحافظة" />);
    expect(screen.getByRole("combobox")).toHaveAccessibleDescription("اختاري المحافظة");
    expect(screen.getByRole("combobox")).toBeInvalid();
  });
});

describe("Checkbox", () => {
  it("is switched with the keyboard", async () => {
    render(<Checkbox label="احفظي العنوان" description="للطلب الجاي" />);
    const box = screen.getByRole("checkbox", { name: "احفظي العنوان" });
    expect(box).toHaveAccessibleDescription("للطلب الجاي");
    await userEvent.tab();
    expect(box).toHaveFocus();
    await userEvent.keyboard(" ");
    expect(box).toBeChecked();
  });

  it("stays as its owner says when controlled", async () => {
    const onChange = vi.fn();
    render(<Checkbox label="x" checked={false} onChange={onChange} />);
    await userEvent.click(screen.getByRole("checkbox"));
    expect(onChange).toHaveBeenCalledOnce();
    expect(screen.getByRole("checkbox")).not.toBeChecked();
  });
});

describe("QuantityStepper", () => {
  const more = () => screen.getByRole("button", { name: "زيادة" });
  const less = () => screen.getByRole("button", { name: "إنقاص" });

  it("counts in Arabic digits and stops at both ends", async () => {
    const onChange = vi.fn();
    render(<QuantityStepper defaultValue={2} max={3} onChange={onChange} />);
    expect(screen.getByRole("group", { name: "الكمية" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("٢");
    await userEvent.click(more());
    expect(screen.getByRole("status")).toHaveTextContent("٣");
    expect(more()).toBeDisabled();
    await userEvent.click(less());
    await userEvent.click(less());
    expect(less()).toBeDisabled();
    expect(onChange.mock.calls.flat()).toEqual([3, 2, 1]);
  });

  it("works with the keyboard", async () => {
    render(<QuantityStepper defaultValue={2} />);
    await userEvent.tab();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("status")).toHaveTextContent("١");
  });

  it("keeps its value when controlled", async () => {
    const onChange = vi.fn();
    render(<QuantityStepper value={2} onChange={onChange} locale="en" />);
    await userEvent.click(screen.getByRole("button", { name: "Increase" }));
    expect(onChange).toHaveBeenCalledWith(3);
    expect(screen.getByRole("status")).toHaveTextContent("2");
  });
});
