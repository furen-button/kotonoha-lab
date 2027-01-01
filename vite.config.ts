import { defineConfig } from "vitest/config";

export default defineConfig({
  // GitHub Pages では https://furen-button.github.io/kotonoha-lab/ で公開される
  base: "/kotonoha-lab/",
  // ないファイルには、公開先と同じく 404 を返す
  appType: "mpa",
  build: {
    rolldownOptions: { input: ["index.html", "rhythm/index.html"] },
  },
  test: {
    include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
  },
});
