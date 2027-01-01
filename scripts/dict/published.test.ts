import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { decodeWords, PARTS_OF_SPEECH, shardKey } from "../../src/core/dict.ts";
import { toVowels } from "../../src/core/vowels.ts";
import { createMatcher, loadExclusion } from "./exclusion.ts";

// コミットされている辞書そのものを確かめる
const DIR = new URL("../../public/dict/", import.meta.url);
const index = JSON.parse(readFileSync(new URL("index.json", DIR), "utf8")) as {
  shards: Record<string, number>;
};
const shards = Object.keys(index.shards).map((key) => ({
  key,
  words: decodeWords(readFileSync(new URL(`${key}.txt`, DIR), "utf8")),
}));

test("index.json と辞書のファイルが合っている", () => {
  const files = readdirSync(DIR).filter((f) => /^[a-z]{1,2}\.txt$/.test(f));
  expect(files.sort()).toEqual(shards.map((s) => `${s.key}.txt`).sort());
  for (const { key, words } of shards) expect(words.length, key).toBe(index.shards[key]);
});

test("語が正しいファイルに入っている", () => {
  const wrong = shards.flatMap(({ key, words }) =>
    words.filter((w) => shardKey(toVowels(w.reading) ?? "") !== key || !(w.pos in PARTS_OF_SPEECH)),
  );
  expect(wrong).toEqual([]);
});

test("除外する語が残っていない", { timeout: 30_000 }, () => {
  const isExcluded = createMatcher(loadExclusion());
  // 失敗したときに語がログに出ないよう、件数だけを比べる
  expect(shards.flatMap((s) => s.words).filter(isExcluded).length).toBe(0);
});
