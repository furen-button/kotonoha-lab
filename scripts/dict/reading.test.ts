import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { decodeReadingDictionary, toReading } from "../../src/core/reading.ts";

// コミットされている辞書そのものを確かめる
const file = new URL("../../public/dict/reading.txt", import.meta.url);
const dictionary = decodeReadingDictionary(readFileSync(file, "utf8"));

it.each([
  ["遠くの空で花火が上がる", "とおくの そらで はなびが あがる"],
  ["猫が窓辺で眠っている", "ねこが まどべで ねむって いる"],
  ["君の声が聞こえた気がした", "きみの こえが きこえた きが した"],
  ["最終電車が行ってしまった", "さいしゅうでんしゃが いって しまった"],
  ["冷めたコーヒーを飲み干す", "さめた コーヒーを のみほす"],
  ["夜明け前の街はまだ青い", "よあけまえの まちは まだ あおい"],
  ["窓際の席で本を読む", "まどぎわの せきで ほんを よむ"],
  ["2人で六本の薔薇", "ふたりで ろっぽんの ばら"],
  ["三分の一", "さんぶんのいち"],
])("%s を %s と読む", (text, reading) => {
  expect(toReading(dictionary, text)).toBe(reading);
});
