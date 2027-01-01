import { defineConfig, devices } from "@playwright/test";

const url = "http://localhost:4173/kotonoha-lab/";

// 公開するものと同じビルド結果を確かめる。先に npm run build が必要。
export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: url,
    trace: "retain-on-failure",
    // 用意済みの Chromium を使う環境向け。未設定なら Playwright のものを使う
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: "npm run preview -- --port 4173 --strictPort",
    url,
    reuseExistingServer: !process.env.CI,
  },
});
