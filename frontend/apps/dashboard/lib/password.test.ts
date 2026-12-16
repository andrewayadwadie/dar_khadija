import { describe, expect, it } from "vitest";
import { createTemporaryPassword, passwordStrength } from "./password";

describe("passwordStrength", () => {
  it.each([
    ["", 0],
    ["Short1!", 1],
    ["onlyletters", 2],
    ["Letters123", 3],
    ["twentyletterslongone", 3],
    ["Letters and 123", 4],
  ])("%s is %i", (password, strength) => {
    expect(passwordStrength(password)).toBe(strength);
  });
});

it("makes a different temporary password each time, long enough and easy to read", () => {
  const passwords = Array.from({ length: 50 }, createTemporaryPassword);
  for (const password of passwords)
    expect(password).toMatch(/^Dk-[2-9A-HJKMNP-Za-hjkmnp-z]{5}-[2-9A-HJKMNP-Za-hjkmnp-z]{5}$/);
  expect(new Set(passwords).size).toBe(50);
});
