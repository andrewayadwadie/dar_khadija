import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type SubmitEvent, useState } from "react";
import { expect, it, vi } from "vitest";
import { Button } from "./Button";

it("keeps the focus while loading, and does not send the form twice", async () => {
  const send = vi.fn();
  function Form() {
    const [loading, setLoading] = useState(false);
    function submit(event: SubmitEvent) {
      event.preventDefault();
      send();
      setLoading(true);
    }
    return (
      <form onSubmit={submit}>
        <input aria-label="name" />
        <Button type="submit" loading={loading}>
          Save
        </Button>
      </form>
    );
  }
  render(<Form />);
  const button = screen.getByRole("button", { name: "Save" });
  await userEvent.click(button);

  expect(button).toHaveFocus();
  expect(button).toHaveAttribute("aria-disabled", "true");
  await userEvent.click(button);
  await userEvent.type(screen.getByRole("textbox"), "{Enter}");
  expect(send).toHaveBeenCalledOnce();
});

it("can say more than it shows, also as a link", () => {
  render(
    <Button href="/en/p/evening-dress" aria-label="Rate Evening dress">
      Rate this product
    </Button>,
  );

  expect(screen.getByRole("link", { name: "Rate Evening dress" })).toHaveTextContent(
    "Rate this product",
  );
});

it("keeps this page open when its link leads to another site", () => {
  render(
    <Button href="https://wa.me/201012345678" newTab>
      Chat
    </Button>,
  );

  const link = screen.getByRole("link", { name: "Chat" });
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
});
