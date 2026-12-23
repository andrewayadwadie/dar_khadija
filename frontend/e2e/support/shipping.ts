import { type Browser, expect } from "@playwright/test";
import type { components } from "../../packages/api-client/src/schema";
import { api, read } from "./catalog";
import { dashboardUrl, signIn } from "./dashboard";

type Settings = components["schemas"]["AdminSettings"];

/** Delivers to the first two governorates, Cairo and Giza, as the Owner. The answer puts everything back. */
export async function deliverToTwo(browser: Browser) {
  const context = await browser.newContext({ baseURL: dashboardUrl });
  const owner = await context.newPage();
  await signIn(owner);
  const { shipping: before } = await read<Settings>(owner, "/settings");
  const save = async (governorates: typeof before.governorates) => {
    const { version } = (await read<Settings>(owner, "/settings")).shipping;
    const saved = await api(owner, "PUT", "/settings/shipping", {
      ...before,
      version,
      governorates,
    });
    expect(saved.ok(), await saved.text()).toBe(true);
  };
  const serving = (count: number, from = 0) =>
    before.governorates.map((governorate, place) => ({
      ...governorate,
      shippingFee: 50,
      deliveryDaysMin: 1,
      deliveryDaysMax: 3,
      isActive: place >= from && place < from + count,
    }));
  const startCairo = () => save(serving(2));
  await startCairo();
  return {
    startCairo,
    stopCairo: () => save(serving(1, 1)),
    async restore() {
      await save(before.governorates);
      await context.close();
    },
  };
}
