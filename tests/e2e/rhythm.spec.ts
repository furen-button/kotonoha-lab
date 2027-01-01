import { expect, test, type Page } from "@playwright/test";

const row = (page: Page, n: number) => page.locator("#lines li").nth(n - 1);
const view = (page: Page, name: string) => page.locator("#views button").filter({ hasText: name });

async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test("韻の検索から開くと、例文の4つの見方が表示される", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("link", { name: "リズムのエディタ" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kotonoha Lab リズムのエディタ");
  await expect(view(page, "型")).toContainText("4行のうち、5+7が4行です。");
  await expect(row(page, 2).locator(".count")).toHaveText("12音同じ");
  await expectNoOverflow(page);

  await page.getByRole("button", { name: "サーカス" }).click();
  await expect(view(page, "長さ")).toContainText("2組のうち2組");
  await expect(view(page, "響き")).toContainText("行末の韻が2組");
  await expect(page.locator(".rhyme")).toHaveCount(12);

  await view(page, "長さ").click();
  await expect(page.locator(".rhyme, .pattern, .shared")).toHaveCount(0);
  await view(page, "長さ").click();
  await expect(page.locator(".rhyme")).toHaveCount(12);

  await page.getByRole("link", { name: "韻の検索" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kotonoha Lab 韻の検索");
});

test("書いた行を数え、漢字の行は読みで数える。書いた文は次に開いても残る", async ({ page }) => {
  await page.goto("./rhythm/");
  await page.getByRole("button", { name: "自分で書く" }).click();
  await page.getByLabel("1行目", { exact: true }).fill("あおい そらを みていた");
  await expect(row(page, 1).locator(".count")).toHaveText("10音");
  await page.keyboard.press("Enter");

  await expect(page.getByLabel("2行目", { exact: true })).toBeFocused();
  await page.keyboard.type("青い海");
  await expect(page.getByLabel("2行目の読み")).toHaveValue("あおい うみ");
  await expect(row(page, 2).locator(".count")).toHaveText("5音−5");
  await expect(view(page, "区切り")).toContainText("1組のうち1組");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("3行目", { exact: true })).toBeFocused();

  await page.reload();
  await expect(page.getByLabel("2行目の読み")).toHaveValue("あおい うみ");
});

test("自動の読みを直すと、文を書き足しても残り、全部消すと自動に戻る", async ({ page }) => {
  await page.goto("./rhythm/");
  await page.getByRole("button", { name: "自分で書く" }).click();
  const text = page.getByLabel("1行目", { exact: true });
  const reading = page.getByLabel("1行目の読み");
  const auto = row(page, 1).locator(".auto");
  await text.fill("夜空を見る");
  await expect(reading).toHaveValue("よぞらを みる");
  await expect(auto).toBeVisible();

  await reading.fill("よるぞらを みる");
  await expect(auto).toBeHidden();
  await text.fill("夜空を見る猫");
  await expect(reading).toHaveValue("よるぞらを みる ねこ");
  await page.reload();
  await expect(reading).toHaveValue("よるぞらを みる ねこ");
  // 辞書が届く前に書き換えても、直した所は残る
  await text.fill("夜空を見る犬");
  await expect(reading).toHaveValue("よるぞらを みる いぬ");

  await reading.fill("");
  await expect(row(page, 1).locator(".count")).toHaveText("8音");
  await text.click();
  await expect(reading).toHaveValue("よぞらを みる いぬ");
  await expect(auto).toBeVisible();
});

test("直した読みは、行を分けてもつないでも残る", async ({ page }) => {
  await page.goto("./rhythm/");
  await page.getByRole("button", { name: "自分で書く" }).click();
  await page.getByLabel("1行目", { exact: true }).fill("青い夜空");
  await expect(page.getByLabel("1行目の読み")).toHaveValue("あおい よぞら");
  await page.getByLabel("1行目の読み").fill("あおい よるぞら");
  await page.getByLabel("1行目", { exact: true }).click();
  await page.keyboard.press("End");
  for (let i = 0; i < 2; i++) await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("1行目の読み")).toHaveValue("あおい");
  await expect(page.getByLabel("2行目の読み")).toHaveValue("よるぞら");
  await page.keyboard.press("Backspace");
  await expect(page.getByLabel("1行目の読み")).toHaveValue("あおい よるぞら");
});

test("読みの辞書は漢字を書くまで読み込まず、読み込めなくても手で入れられる", async ({ page }) => {
  let requests = 0;
  await page.route("**/dict/reading.txt", (route) => {
    requests++;
    return route.abort();
  });
  await page.goto("./rhythm/");
  await page.getByRole("button", { name: "自分で書く" }).click();
  await page.getByLabel("1行目", { exact: true }).fill("あおい");
  await expect(row(page, 1).locator(".count")).toHaveText("3音");
  expect(requests).toBe(0);

  await page.getByLabel("1行目", { exact: true }).fill("青い");
  await expect(row(page, 1)).toContainText("読みを付けられませんでした。");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("1行目の読み")).toBeFocused();
  await page.keyboard.type("あおい");
  await expect(row(page, 1).locator(".count")).toHaveText("3音");
});

test("575では、型の音数との差が出る", async ({ page }) => {
  await page.goto("./rhythm/");
  await page.getByRole("button", { name: "自分で書く" }).click();
  await page.getByRole("button", { name: "575の型", exact: true }).click();
  await expect(page.locator("#lines li")).toHaveCount(3);
  await page.getByLabel("1行目", { exact: true }).fill("さくらさく");
  await page.getByLabel("2行目", { exact: true }).fill("はるのひ");
  await page.getByLabel("3行目", { exact: true }).fill("はなふぶきまう");
  await expect(row(page, 1).locator(".count")).toHaveText("5音ぴったり");
  await expect(row(page, 2).locator(".count")).toHaveText("4音3音少ない");
  await expect(row(page, 2).locator(".missing")).toHaveCount(3);
  await expect(row(page, 3).locator(".count")).toHaveText("7音2音多い");
});

test("行を分ける、つなぐ、消す、戻す", async ({ page }) => {
  await page.goto("./rhythm/");
  await page.getByRole("button", { name: "自分で書く" }).click();
  const texts = () =>
    page.locator("#lines .text").evaluateAll((all) => all.map((e) => (e as HTMLInputElement).value));
  await page.getByLabel("1行目", { exact: true }).fill("あおそら");
  for (let i = 0; i < 2; i++) await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  expect(await texts()).toEqual(["あお", "そら"]);
  await page.keyboard.press("Backspace");
  expect(await texts()).toEqual(["あおそら"]);
  await page.keyboard.press("Enter");

  await page.getByRole("button", { name: "2行目を消す" }).click();
  expect(await texts()).toEqual(["あお"]);
  await page.getByRole("button", { name: "消した行を戻す" }).click();
  expect(await texts()).toEqual(["あお", "そら"]);
});

test("長い行でも、画面の幅に収まる", async ({ page }) => {
  await page.goto("./rhythm/");
  await page.getByRole("button", { name: "自分で書く" }).click();
  await page.getByLabel("1行目", { exact: true }).fill("あいうえおかきくけこ".repeat(4));
  await expect(row(page, 1).locator(".count")).toHaveText("40音");
  await expectNoOverflow(page);
});
