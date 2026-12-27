import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { dashboardUrl, pretendSignedIn } from "./support/dashboard";

/** 016 FR-006: whoever meets an error reads what to do now, and the shop hears of it. Needs no API. */
interface Broken extends Window {
  isRepaired?: boolean;
}

/** Whatever appears on scroll in the page or around it breaks, as after a mistake in one of our own scripts. */
async function breakIn(page: Page, where: "page" | "frame") {
  const reports: Record<string, unknown>[] = [];
  await page.route("**/api/v1/problems", (route) => {
    reports.push(route.request().postDataJSON() as Record<string, unknown>);
    return route.fulfill({ status: 204 });
  });
  await page.addInitScript((inPage) => {
    const { observe } = IntersectionObserver.prototype;
    IntersectionObserver.prototype.observe = function (element) {
      if (!(window as Broken).isRepaired && Boolean(element.closest("main")) === inPage)
        throw new TypeError("The parts do not fit");
      observe.call(this, element);
    };
  }, where === "page");
  return reports;
}

const repair = (page: Page) => page.evaluate(() => void ((window as Broken).isRepaired = true));
const title = (page: Page) =>
  page.getByRole("heading", { level: 1, name: /^(حدث خطأ غير متوقع|Something went wrong)$/ });

async function expectNoAxeProblems(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`)).toEqual([]);
}

test("a broken page keeps the menu around it, and can be loaded again", async ({ page }) => {
  const reports = await breakIn(page, "page");
  await page.goto("/ar/contact?from=secret");

  await expect(title(page)).toBeFocused();
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(page.getByRole("contentinfo")).toBeAttached();
  await expect(page.getByRole("main")).toContainText("المشكلة من عندنا، وما في حقيبتكِ محفوظ.");
  await expect(page.getByRole("main")).not.toContainText("The parts do not fit");
  await expectNoAxeProblems(page);

  await expect.poll(() => reports).toHaveLength(1);
  expect(reports[0]).toMatchObject({
    app: "Storefront",
    kind: "Page",
    message: "TypeError: The parts do not fit",
    page: "/ar/contact",
  });

  await repair(page);
  await page.getByRole("button", { name: "حاولي مرة أخرى" }).click();
  await expect(title(page)).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("the way home starts the shop anew", async ({ page }) => {
  await breakIn(page, "page");
  await page.goto("/en/contact");
  await page.getByRole("main").getByRole("link", { name: "Back to home" }).click();
  await expect(page).toHaveURL("/en");
});

test("when the menu cannot be drawn either, the page stands alone", async ({ page }) => {
  const reports = await breakIn(page, "frame");
  await page.addInitScript(() => localStorage.setItem("dk-theme", "dark"));
  await page.goto("/en/contact");

  await expect(title(page)).toBeFocused();
  await expect(page.getByRole("main")).toContainText("your bag is safe. Try again.");
  await expect(page.getByRole("banner")).toHaveCount(0);
  await expect(page).toHaveTitle("Something went wrong");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("lang", "en");
  await expect(html).toHaveAttribute("dir", "ltr");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expectNoAxeProblems(page);
  await expect.poll(() => reports).toHaveLength(1);

  await repair(page);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("banner")).toBeVisible();
});

test.describe("dashboard", () => {
  test.use({ baseURL: dashboardUrl });

  test("a broken page keeps the menu, and names the time for the report", async ({
    page,
    context,
  }) => {
    await pretendSignedIn(context);
    const reports = await breakIn(page, "page");
    await page.goto("/ar");

    await expect(title(page)).toBeFocused();
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(page.getByRole("main")).toContainText(/بوقته: [٠-٩]{1,2}:[٠-٩]{2} [صم]\./);
    await expect.poll(() => reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({ app: "Dashboard", kind: "Page", page: "/ar" });
    await expectNoAxeProblems(page);

    await repair(page);
    await page.getByRole("button", { name: "إعادة المحاولة" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /الخير/ })).toBeVisible();
  });

  test("so does the sign-in page, which has no menu", async ({ page }) => {
    await breakIn(page, "page");
    await page.goto("/en/login");
    await expect(title(page)).toBeFocused();
    await expect(page.getByRole("link", { name: "Back to the dashboard" })).toBeVisible();
  });
});
