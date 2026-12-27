import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { BidiText, isolate, Phone } from "./bidi";

it("isolates each Latin part, left-to-right", () => {
  const { container } = render(<BidiText>كود WELCOME10 من Dar Khadija</BidiText>);

  expect(container.textContent).toBe("كود WELCOME10 من Dar Khadija");
  const isolated = [...container.querySelectorAll("bdi[dir=ltr]")].map((part) => part.textContent);
  expect(isolated).toEqual(["WELCOME10", "Dar Khadija"]);
});

it("shows a phone number left-to-right", () => {
  const { container } = render(<Phone>+201012345678</Phone>);

  expect(container.innerHTML).toBe('<bdi dir="ltr">+20 10 1234 5678</bdi>');
});

it("ends the direction of a name with the name", () => {
  expect(isolate("Sara \u202e")).toBe("\u2068Sara \u202e\u2069");
});
