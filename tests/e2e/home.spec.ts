import { expect, test, type Page } from "@playwright/test";

const words = (page: Page) => page.locator("#results .headword");

async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test("言葉を入れると、韻を踏む言葉が並ぶ", async ({ page }) => {
  const failed: string[] = [];
  page.on("response", (r) => {
    if (r.status() >= 400) failed.push(r.url());
  });
  await page.goto("./");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kotonoha Lab 韻の検索");
  await expectNoOverflow(page);
  const notice = page.getByRole("link", { name: "辞書について" });
  await expect(notice).toHaveAttribute("href", "/kotonoha-lab/dict/NOTICE.txt");

  await page.getByRole("textbox").fill("さくら");
  await expect(page.getByRole("status")).toContainText(/^アウアで終わる言葉 \d+語$/);
  await expect(words(page)).toHaveCount(40);
  await expect(words(page).filter({ hasText: /^枕$/ })).toHaveCount(1);
  await expectNoOverflow(page);

  await page.getByRole("button", { name: "もっと見る" }).click();
  await expect(words(page)).toHaveCount(120);

  await page.getByRole("button", { name: "4音", exact: true }).click();
  const readings = await page.locator("#results .reading").allTextContents();
  expect(readings).toContain("イナズマ");
  expect(readings).not.toContain("マクラ");
  expect(failed).toEqual([]);
});

test("敷きつめに切り替えると、次に開いたときも同じ表示になる", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "さくら" }).click();
  await expect(page.locator("#results .reading").first()).toBeVisible();

  await page.getByRole("button", { name: "敷きつめ" }).click();
  await expect(page.locator("#results .reading").first()).toBeHidden();
  await expectNoOverflow(page);

  await page.reload();
  await page.getByRole("textbox").fill("みらい");
  await expect(page.getByRole("button", { name: "敷きつめ" })).toHaveAttribute("aria-pressed", "true");
});

test("選んだ言葉をコピーし、その韻を続けて探せる", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("./");
  await page.getByRole("textbox").fill("さくら");
  await page.getByRole("button", { name: "枕 マクラ" }).click();

  const picked = page.getByRole("region", { name: "選んだ言葉" });
  await expect(picked).toContainText("マクラ ・ 名詞");
  await picked.getByRole("button", { name: "コピー" }).click();
  await expect(picked.getByRole("button", { name: "コピーしました" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("枕");

  await picked.getByRole("button", { name: "韻を探す" }).click();
  await expect(page.getByRole("textbox")).toHaveValue("マクラ");
  await expect(words(page).filter({ hasText: /^枕$/ })).toHaveCount(0);
  await expect(picked).toBeHidden();
});

test("探せない入力には、入れ方を伝える", async ({ page }) => {
  await page.goto("./");
  const input = page.getByRole("textbox");
  await input.fill("桜");
  await expect(page.getByRole("status")).toHaveText("ひらがなかカタカナだけで入れてください。");
  await input.fill("さ");
  await expect(page.getByRole("status")).toHaveText("2音以上の言葉を入れてください。");
  await expect(words(page)).toHaveCount(0);
});

test("辞書を読み込めなければ伝え、次の入力でやり直す", async ({ page }) => {
  await page.route("**/dict/ua.txt", (route) => route.abort());
  await page.goto("./");
  const input = page.getByRole("textbox");
  await input.fill("さくら");
  await expect(page.getByRole("status")).toContainText("辞書を読み込めませんでした");

  await page.unroute("**/dict/ua.txt");
  await input.fill("まくら");
  await expect(page.getByRole("status")).toContainText("アウアで終わる言葉");
});
