import { describe, expect, it } from "vitest";
import {
  decodeReadingDictionary,
  encodeReadingDictionary,
  rebaseReading,
  segment,
  toReading,
} from "./reading.ts";

// 品詞は、文の端、名詞、助詞、基本形の4つ
const text = encodeReadingDictionary(
  { roles: "_npe", unknown: 1, connections: new Uint8Array(16) },
  [
    { headword: "青い", reading: "あおい", left: 3, right: 3, cost: 10 },
    { headword: "青", reading: "あお", left: 1, right: 1, cost: 20 },
    { headword: "空", reading: "から", left: 1, right: 1, cost: 30 },
    { headword: "空", reading: "そら", left: 1, right: 1, cost: 20 },
    { headword: "三", reading: "さん", left: 1, right: 1, cost: 20 },
    { headword: "十", reading: "じゅう", left: 1, right: 1, cost: 20 },
    { headword: "を", reading: "を", left: 2, right: 2, cost: 0 },
  ],
);
const dictionary = decodeReadingDictionary(text);

describe("toReading", () => {
  it.each([
    ["青い空を", "あおい そらを"],
    ["青い、空", "あおい そら"],
    ["青い　ソラを", "あおい ソラを"],
    ["13を", "じゅうさんを"],
    ["青いX", "あおい X"],
    ["", ""],
  ])("%s を %s と読む", (written, reading) => {
    expect(toReading(dictionary, written)).toBe(reading);
  });

  it("書き出した辞書から、表記と読みを元どおりに戻す", () => {
    const [blue, sky] = segment(dictionary, "青い空");
    expect(blue).toEqual({ headword: "青い", reading: "あおい", left: 3, right: 3, cost: 10 });
    expect(sky).toMatchObject({ headword: "空", reading: "そら" });
  });

  it("壊れた辞書は受け付けない", () => {
    expect(() => decodeReadingDictionary("<!doctype html>")).toThrow();
  });
});

describe("rebaseReading", () => {
  it.each([
    ["後ろに書き足す", "つらい", "つらい あじ", "からい", "からい あじ"],
    ["前に書き足す", "つらい", "とても つらい", "からい", "とても からい"],
    ["直した所より後ろを消す", "つらい あじ", "つらい", "からい あじ", "からい"],
    ["直した所ごと消す", "つらい あじ", "あじ", "からい あじ", "あじ"],
    ["切れ目だけを直した", "よぞらみる", "よぞらみるねこ", "よぞら みる", "よぞら みるねこ"],
    ["直した所と重なる", "あいうえ", "あかきえ", "あいさし", null],
  ])("%s", (_, before, after, edited, expected) => {
    expect(rebaseReading(before, after, edited)).toBe(expected);
  });
});
