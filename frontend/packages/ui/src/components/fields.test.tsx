import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Checkbox } from "./Checkbox";
import { DateOfBirthField } from "./DateOfBirthField";
import { PhoneField } from "./PhoneField";
import { QuantityStepper } from "./QuantityStepper";
import { SegmentedControl } from "./SegmentedControl";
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

  it("shows the error instead of the description", () => {
    render(<Checkbox label="أوافق" description="تفتح في صفحة جديدة" error="وافقي أولًا" />);
    const box = screen.getByRole("checkbox", { name: "أوافق" });
    expect(box).toBeInvalid();
    expect(box).toHaveAccessibleDescription("وافقي أولًا");
    expect(screen.queryByText("تفتح في صفحة جديدة")).toBeNull();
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

describe("PhoneField", () => {
  function Phone({ error }: { error?: string }) {
    const [phone, setPhone] = useState("");
    return <PhoneField label="الموبايل" value={phone} onChange={setPhone} error={error} />;
  }
  const field = () => screen.getByRole("textbox", { name: "الموبايل" });

  it("stands from left to right after the country code", () => {
    render(<Phone />);
    expect(screen.getByText("+20")).toBeVisible();
    expect(field()).toHaveAttribute("dir", "ltr");
    expect(field()).toHaveAttribute("type", "tel");
  });

  it("reads Arabic digits, and drops everything that is not a digit", async () => {
    render(<Phone />);
    await userEvent.type(field(), "١٠ ١٢-٣٤x٥٦٧٨");
    expect(field()).toHaveValue("1012345678");
  });

  it.each(["01012345678", "+201012345678", "00201012345678", "+20 101 234 5678", "٠١٠١٢٣٤٥٦٧٨"])(
    "drops what the country code already says from a pasted %s",
    async (pasted) => {
      render(<Phone />);
      await userEvent.click(field());
      await userEvent.paste(pasted);
      expect(field()).toHaveValue("1012345678");
    },
  );

  it("drops the zero once the number is complete, and leaves an incomplete one alone", async () => {
    render(<Phone />);
    await userEvent.type(field(), "0101234567");
    expect(field()).toHaveValue("0101234567");
    await userEvent.type(field(), "8");
    expect(field()).toHaveValue("1012345678");
  });

  it("links its error", () => {
    render(<Phone error="اكتبي رقمًا صحيحًا" />);
    expect(field()).toBeInvalid();
    expect(field()).toHaveAccessibleDescription("اكتبي رقمًا صحيحًا");
  });
});

describe("DateOfBirthField", () => {
  const changed = vi.fn();
  function Birthday({ value = "", error }: { value?: string; error?: string }) {
    const [date, setDate] = useState(value);
    return (
      <DateOfBirthField
        value={date}
        error={error}
        onChange={(next) => {
          changed(next);
          setDate(next);
        }}
      />
    );
  }
  const list = (name: string) => screen.getByRole<HTMLSelectElement>("combobox", { name });
  /** Without the placeholder. */
  const choices = (name: string) => [...list(name).options].slice(1).map(({ text }) => text);

  it("is a group of three lists, with the months by name", () => {
    render(<Birthday />);
    expect(screen.getByRole("group", { name: "تاريخ الميلاد" })).toBeInTheDocument();
    expect(choices("اليوم")).toHaveLength(31);
    expect(choices("الشهر")).toHaveLength(12);
    expect(choices("الشهر")[1]).toBe("فبراير");
    expect(choices("السنة")[0]).toBe(
      new Intl.NumberFormat("ar-EG", { useGrouping: false }).format(new Date().getFullYear()),
    );
  });

  it("gives the date as the API writes it, in whatever order she chooses", async () => {
    render(<Birthday />);
    await userEvent.selectOptions(list("السنة"), "2000");
    expect(changed).toHaveBeenLastCalledWith("2000--");
    await userEvent.selectOptions(list("اليوم"), "04");
    await userEvent.selectOptions(list("الشهر"), "02");
    expect(changed).toHaveBeenLastCalledWith("2000-02-04");
  });

  it.each([
    ["2000-02-", 29],
    ["2001-02-", 28],
    ["1900-02-", 28],
    ["-02-", 29],
    ["2000-04-", 30],
    ["2000-12-", 31],
  ])("offers the days of %s", (value, days) => {
    render(<Birthday value={value} />);
    expect(choices("اليوم")).toHaveLength(days);
  });

  it("asks for the day again when the month she chooses has no such day", async () => {
    render(<Birthday value="2000-01-31" />);
    await userEvent.selectOptions(list("الشهر"), "02");
    expect(changed).toHaveBeenLastCalledWith("2000-02-");
    expect(list("اليوم")).toHaveDisplayValue("—");
  });

  it("links its error to the whole group", () => {
    render(<Birthday error="اختاري تاريخ ميلادك" />);
    expect(screen.getByRole("group")).toHaveAccessibleDescription("اختاري تاريخ ميلادك");
    for (const box of screen.getAllByRole("combobox")) expect(box).toBeInvalid();
  });
});

describe("SegmentedControl", () => {
  const options = [
    { value: "Female", label: "أنثى" },
    { value: "Male", label: "ذكر" },
  ];
  function Gender({ locale, error }: { locale: "ar" | "en"; error?: string }) {
    const [value, setValue] = useState("");
    return (
      <SegmentedControl
        locale={locale}
        label="النوع"
        options={options}
        value={value}
        onChange={setValue}
        error={error}
      />
    );
  }
  const option = (name: string) => screen.getByRole("radio", { name });

  it("is a named choice that starts empty", async () => {
    render(<Gender locale="ar" />);
    expect(screen.getByRole("radiogroup", { name: "النوع" })).toBeInTheDocument();
    for (const radio of screen.getAllByRole("radio")) expect(radio).not.toBeChecked();
    await userEvent.click(option("ذكر"));
    expect(option("ذكر")).toBeChecked();
    expect(option("أنثى")).not.toBeChecked();
  });

  it.each([
    ["ar", "{ArrowLeft}", "{ArrowRight}"],
    ["en", "{ArrowRight}", "{ArrowLeft}"],
    ["ar", "{ArrowDown}", "{ArrowUp}"],
  ] as const)("chooses with the arrows as they look in %s: %s", async (locale, forward, back) => {
    render(<Gender locale={locale} />);
    await userEvent.tab();
    expect(option("أنثى")).toHaveFocus();
    await userEvent.keyboard(forward);
    expect(option("ذكر")).toHaveFocus();
    expect(option("ذكر")).toBeChecked();
    await userEvent.keyboard(back);
    expect(option("أنثى")).toHaveFocus();
    expect(option("أنثى")).toBeChecked();
    // From the first one it goes round to the last.
    await userEvent.keyboard(back);
    expect(option("ذكر")).toBeChecked();
  });

  it("links its error", () => {
    render(<Gender locale="ar" error="اختاري النوع" />);
    expect(screen.getByRole("radiogroup")).toBeInvalid();
    expect(screen.getByRole("radiogroup")).toHaveAccessibleDescription("اختاري النوع");
  });
});
