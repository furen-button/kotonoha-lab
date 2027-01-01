import { describe, expect, test } from "vitest";
import { toVowels } from "./vowels";

describe("toVowels", () => {
  test.each([
    ["サクラ", "aua"],
    ["さくら", "aua"],
    ["キャク", "au"],
    ["ティー", "ii"],
    ["シンブン", "inun"],
    ["ガッコウ", "aqoo"],
    ["ラーメン", "aaen"],
  ])("%s は %s", (reading, expected) => {
    expect(toVowels(reading)).toBe(expected);
  });

  test.each([
    ["コウ", "コオ"],
    ["ケイ", "ケエ"],
    ["キョウ", "キョー"],
  ])("%s と %s は同じ音とみなす", (a, b) => {
    expect(toVowels(a)).toBe(toVowels(b));
  });

  test("「クウ」と「コウ」は区別する", () => {
    expect(toVowels("クウ")).not.toBe(toVowels("コウ"));
  });

  test.each(["桜", "abc", "ー"])("読めない入力 %s は null", (input) => {
    expect(toVowels(input)).toBeNull();
  });
});
