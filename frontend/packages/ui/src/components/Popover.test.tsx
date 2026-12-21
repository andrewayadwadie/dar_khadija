import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef, useState } from "react";
import { expect, it } from "vitest";
import { Popover } from "./Popover";

function Example() {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button ref={trigger} onClick={() => setOpen(true)}>
        Choose size
      </button>
      <button>Outside</button>
      <Popover
        anchor={trigger}
        open={open}
        onClose={() => setOpen(false)}
        label="Sizes"
        locale="ar"
      >
        <button>Small</button>
        <label>
          <input type="radio" name="size" /> M
        </label>
        <label>
          <input type="radio" name="size" /> L
        </label>
      </Popover>
    </>
  );
}

it("focuses the popover, mirrors its placement, and restores focus on Escape and outside press", async () => {
  render(<Example />);
  const user = userEvent.setup();
  const trigger = screen.getByRole("button", { name: "Choose size" });
  await user.click(trigger);
  const panel = screen.getByRole("dialog", { name: "Sizes" });
  expect(panel).toHaveAttribute("dir", "rtl");
  expect(panel).toHaveFocus();
  await user.keyboard("{Escape}");
  expect(panel).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
  await user.click(trigger);
  fireEvent.pointerDown(screen.getByRole("button", { name: "Outside" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(trigger).toHaveFocus();
});

it("keeps Tab inside the open popover in both directions", async () => {
  render(<Example />);
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Choose size" }));
  const small = screen.getByRole("button", { name: "Small" });
  const medium = screen.getByRole("radio", { name: "M" });
  await user.tab();
  expect(small).toHaveFocus();
  await user.tab();
  expect(medium).toHaveFocus();
  await user.tab();
  expect(small).toHaveFocus();
  await user.tab({ shift: true });
  expect(medium).toHaveFocus();
  const large = screen.getByRole("radio", { name: "L" });
  await user.click(large);
  await user.tab();
  expect(small).toHaveFocus();
  await user.tab({ shift: true });
  expect(large).toHaveFocus();
});
