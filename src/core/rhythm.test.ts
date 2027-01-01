import { describe, expect, it } from "vitest";
import { findPattern, findRepeats, isNearLength, parseLine, rhymeLength, type Line } from "./rhythm.ts";

function line(reading: string): Line {
  const parsed = parseLine(reading);
  if (!parsed) throw new Error(`読めません: ${reading}`);
  return parsed;
}

describe("parseLine", () => {
  it("空白と句読点で切り、小さいかなは前のかなと合わせて1音にする", () => {
    const parsed = line(" ちゃいろい　せんそう、ありました。");
    expect(parsed.moras.map((m) => m.kana).slice(0, 2)).toEqual(["チャ", "イ"]);
    expect(parsed.moras).toHaveLength(13);
    expect(parsed.cuts).toEqual([4, 8]);
  });

  it("切れ目をまたいで音をのばさない", () => {
    expect(line("おとこ うた").moras.map((m) => m.sound).join("")).toBe("oooua");
  });

  it("空の行は0音、かな以外を含む行は null", () => {
    expect(line("").moras).toEqual([]);
    expect(parseLine("青い そら")).toBeNull();
  });
});

describe("長さと型", () => {
  it("1音の差までは、そろっているとみなす", () => {
    expect(isNearLength(line("あおい くるみも ふきとばせ"), line("すっぱい かりんも ふきとばせ"))).toBe(true);
    expect(isNearLength(line("さくら"), line("さくらいろ"))).toBe(false);
  });

  it.each([
    ["いじを とおせば きゅうくつだ", [7, 5]],
    ["じょうに さおさせば ながされる", [8, 5]],
    ["ながれよる やしのみ ひとつ", [5, 7]],
    ["アメニモ マケズ", null],
    ["さくら さくら", null],
  ])("%s の型は %j", (reading, expected) => {
    expect(findPattern(line(reading))).toEqual(expected);
  });
});

describe("響き", () => {
  it.each([
    ["カタユキ カンコ", "シミユキ シンコ", 2],
    ["カタユキ カンコ", "シミユキ ヒカリ", 0],
    ["いくじだいかが ありまして", "ふゆは ふきました", 0],
    ["ちゃいろい ありました", "ふゆは ふきました", 4],
    ["そら", "とま", 0],
    ["あ", "あ", 0],
  ])("%s と %s の行末の韻は %i 音", (a, b, expected) => {
    expect(rhymeLength(line(a), line(b))).toBe(expected);
  });

  it("3音以上の同じ言葉を、繰り返しとみなす", () => {
    expect(findRepeats(line("アメニモ マケズ"), line("かぜにも まけず"))).toEqual(["マケズ"]);
    expect(findRepeats(line("この そら"), line("この うみ"))).toEqual([]);
  });
});
