import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { Accordion } from "./Accordion";

it("toggles sections with Enter and Space and announces the expanded state", async () => {
  render(
    <Accordion
      items={[
        { id: "details", label: "التفاصيل", content: "قماش قطني" },
        { id: "size", label: "المقاس", content: "مقاس صغير" },
      ]}
    />,
  );

  const details = screen.getByRole("button", { name: "التفاصيل" });
  const size = screen.getByRole("button", { name: "المقاس" });
  expect(details).toHaveAttribute("aria-expanded", "false");
  expect(screen.getByText("قماش قطني")).not.toBeVisible();

  await userEvent.tab();
  await userEvent.keyboard("{Enter}");
  expect(details).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByText("قماش قطني")).toBeVisible();
  expect(details).toHaveAttribute("aria-controls", screen.getByText("قماش قطني").id);

  await userEvent.tab();
  expect(size).toHaveFocus();
  await userEvent.keyboard(" ");
  expect(size).toHaveAttribute("aria-expanded", "true");
  await userEvent.keyboard(" ");
  expect(size).toHaveAttribute("aria-expanded", "false");
});

it("can start open, with a note beside the title", () => {
  render(
    <Accordion
      items={[
        { id: "color", label: "اللون", note: "٢", defaultOpen: true, content: "أسود" },
        { id: "size", label: "المقاس", content: "M" },
      ]}
    />,
  );
  expect(screen.getByRole("button", { name: /اللون.*٢/ })).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByText("أسود")).toBeVisible();
  expect(screen.getByText("M")).not.toBeVisible();
});
