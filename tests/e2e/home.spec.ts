import { expect, test } from "@playwright/test";

test("トップページが表示され、横にはみ出さない", async ({ page }) => {
  const failed: string[] = [];
  page.on("response", (r) => {
    if (r.status() >= 400) failed.push(r.url());
  });

  await page.goto("./");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kotonoha Lab");
  await expect(page.locator("main")).toHaveCSS("max-width", "640px");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  expect(failed).toEqual([]);
});
