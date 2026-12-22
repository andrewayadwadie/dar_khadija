import { expect, it } from "vitest";
import { switchLocalePath } from "./switch-locale-path";

it.each([
  ["/ar", "en", "/en"],
  ["/ar/c/abayas", "en", "/en/c/abayas"],
  ["/en/search", "ar", "/ar/search"],
  ["/art/ar", "en", "/en"],
  ["/fr/anything", "en", "/en"],
  ["/", "en", "/en"],
] as const)("%s switched to %s is %s", (path, locale, expected) => {
  expect(switchLocalePath(path, locale)).toBe(expected);
});
