import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { SearchTextProvider, useSearchText } from "./search-text";

it("holds a trimmed search in the shell only, with an unrelated key for every submission", () => {
  const open = () => renderHook(useSearchText, { wrapper: SearchTextProvider });
  const session = open();
  const phone = "01010987654";
  act(() => session.result.current.submit("  " + phone + " "));
  expect(session.result.current.text).toBe(phone);
  const key = session.result.current.key;
  expect(key).not.toContain(phone);
  expect(JSON.stringify([localStorage, sessionStorage, location.href])).not.toContain(phone);
  act(() => session.result.current.submit("عباية"));
  expect(session.result.current.key).not.toBe(key);
  session.unmount();
  expect(open().result.current.text).toBe("");
});
