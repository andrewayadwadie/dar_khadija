import { expect, it } from "vitest";
import { isSiteLink } from "./site-link";

it.each(["/new", "/", "/categories/abayas?sort=new", "https://instagram.com/darkhadija"])(
  "accepts %s",
  (link) => expect(isSiteLink(link)).toBe(true),
);

it.each([
  "new",
  "//evil.example.com",
  "/\\evil.example.com",
  "/new page",
  "http://example.com",
  "javascript:alert(1)",
  "https://instagram.com@evil.example.com",
])("refuses %s, as the API does", (link) => expect(isSiteLink(link)).toBe(false));
