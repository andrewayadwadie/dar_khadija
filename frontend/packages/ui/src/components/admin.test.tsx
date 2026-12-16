import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Avatar } from "./Avatar";
import { CodeInput } from "./CodeInput";
import { DataTable } from "./DataTable";
import { Switch } from "./Switch";

function Code({ onChange }: { onChange?: (value: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <CodeInput
      label="الرمز"
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
}

describe("CodeInput", () => {
  it.each([
    ["482913", "482913"],
    ["٤٨٢٩١٣", "482913"],
    ["482 913", "482913"],
    ["48a29134", "482913"],
  ])("pasting %s gives %s", async (text, value) => {
    render(<Code />);
    await userEvent.click(screen.getByLabelText("الرمز"));
    await userEvent.paste(text);
    expect(screen.getByLabelText("الرمز")).toHaveValue(value);
  });

  it("is one field that a phone can fill in", () => {
    render(<Code />);
    const input = screen.getByRole("textbox", { name: "الرمز" });
    expect(input).toHaveAttribute("autocomplete", "one-time-code");
    expect(input).toHaveAttribute("inputmode", "numeric");
  });
});

it("Switch is a named switch with its description", async () => {
  const onChange = vi.fn();
  render(<Switch label="الحساب نشط" description="ينهي الجلسات" onChange={onChange} />);
  const input = screen.getByRole("switch", { name: "الحساب نشط" });
  expect(input).toHaveAccessibleDescription("ينهي الجلسات");
  await userEvent.click(input);
  expect(input).toBeChecked();
  expect(onChange).toHaveBeenCalledOnce();
});

it.each([
  ["ندى السيد", "ن س"],
  ["  Mona   Samy Ali ", "M S"],
  ["Mona", "M"],
])("Avatar shows %s as %s", (name, letters) => {
  const { container } = render(<Avatar name={name} />);
  expect(container.firstChild).toHaveAttribute("data-initials", letters);
  expect(container.firstChild).toHaveAttribute("aria-hidden");
  // Text here would have to be part of the name of a button around it.
  expect(container.firstChild).toBeEmptyDOMElement();
});

it("DataTable shows the details of an open row under it", () => {
  render(
    <DataTable
      caption="السجل"
      columns={[{ id: "id", header: "الرقم", cell: (row: number) => row }]}
      rows={[1, 2]}
      rowKey={(row) => row}
      empty="-"
      details={(row) => row === 2 && <p>قبل وبعد</p>}
    />,
  );
  expect(screen.getAllByRole("row")).toHaveLength(4);
  expect(screen.getByText("قبل وبعد")).toBeInTheDocument();
});
