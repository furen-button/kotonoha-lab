import { defineConfig } from "vitest/config";

export default defineConfig({
  // GitHub Pages では https://furen-button.github.io/kotonoha-lab/ で公開される
  base: "/kotonoha-lab/",
  test: {
    include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
  },
});
