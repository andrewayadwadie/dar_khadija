import { expect, it } from "vitest";
import ar from "./messages/ar.json";
import en from "./messages/en.json";

function keys(value: object, prefix = ""): string[] {
  return Object.entries(value).flatMap(([key, child]) =>
    typeof child === "object" ? keys(child as object, `${prefix}${key}.`) : [`${prefix}${key}`],
  );
}

it("has every message in both languages", () => {
  expect(keys(ar).sort()).toEqual(keys(en).sort());
});

it("has no exclamation marks", () => {
  expect(JSON.stringify({ ar, en })).not.toMatch(/[!！]/);
});
