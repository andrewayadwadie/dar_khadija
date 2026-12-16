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
