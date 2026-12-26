import { afterEach, beforeEach, expect, it, vi } from "vitest";

const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
beforeEach(() => vi.resetModules());
afterEach(() => {
  vi.unstubAllEnvs();
  warn.mockClear();
});

async function read(mode: "development" | "production", key?: string) {
  vi.stubEnv("NODE_ENV", mode);
  vi.stubEnv("TURNSTILE_SITE_KEY", key);
  const { turnstileSiteKey } = await import("./siteKey");
  return [turnstileSiteKey(), turnstileSiteKey()];
}

it.each(["development", "production"] as const)("uses the key that is set in %s", async (mode) => {
  expect(await read(mode, "0x4AAA")).toEqual(["0x4AAA", "0x4AAA"]);
  expect(warn).not.toHaveBeenCalled();
});

it("uses Cloudflare's test key on a developer's machine", async () => {
  expect((await read("development"))[0]).toBe("1x00000000000000000000AA");
  expect(warn).not.toHaveBeenCalled();
});

it.each([undefined, ""])("goes on without one elsewhere, and says so once", async (key) => {
  expect(await read("production", key)).toEqual([null, null]);
  expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("TURNSTILE_SITE_KEY"));
});
