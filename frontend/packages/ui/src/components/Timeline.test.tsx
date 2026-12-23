import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { LocaleProvider } from "../locale/LocaleProvider";
import { Timeline, type TimelineProps } from "./Timeline";

const open = (props: Partial<TimelineProps> = {}) =>
  render(
    <LocaleProvider locale="en">
      <Timeline
        label="Order status"
        steps={[
          { id: "pending", label: "Pending", time: "23 December, 10:00" },
          { id: "confirmed", label: "Confirmed", time: "23 December, 12:00" },
          { id: "shipped", label: "Out for delivery" },
        ]}
        {...props}
      />
    </LocaleProvider>,
  );
const steps = () =>
  within(screen.getByRole("list", { name: "Order status" })).getAllByRole("listitem");

it("is a named, ordered list of steps with their times", () => {
  open();
  expect(screen.getByRole("list", { name: "Order status" }).tagName).toBe("OL");
  expect(steps()).toHaveLength(3);
  expect(steps()[0]).toHaveTextContent("Pending23 December, 10:00");
});

it("marks the last step that happened as the current one", () => {
  open();
  expect(steps().map((step) => step.getAttribute("aria-current"))).toEqual([null, "step", null]);
});

it("says in words which steps are still to come", () => {
  open();
  expect(steps().map((step) => step.textContent.includes("Not yet"))).toEqual([false, false, true]);
});

it("ends with a cross when it was stopped, and with a check otherwise", () => {
  const marks = () =>
    steps().map((step) => step.querySelector("[data-mark]")?.getAttribute("data-mark"));
  const { unmount } = open();
  expect(marks()).toEqual(["done", "done", "next"]);
  unmount();
  open({
    stopped: true,
    steps: [
      { id: "pending", label: "Pending", time: "10:00" },
      { id: "cancelled", label: "Cancelled", time: "11:00" },
    ],
  });
  expect(marks()).toEqual(["done", "stopped"]);
  expect(steps()[1]).toHaveAttribute("aria-current", "step");
});
