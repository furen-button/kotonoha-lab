import { expect, test } from "vitest";
import { addTerms, createMatcher, removeTerms, type ExclusionData } from "./exclusion.ts";

// 実際に除外する語はここに書かず、無害な語で仕組みだけを確かめる
const EMPTY: ExclusionData = { salt: "test", maxPartLength: 1, part: [], word: [], allow: [] };
const word = (headword: string, reading = "") => ({ headword, reading });

test("part は一部に含まれる語、word は一致する語だけを除く", () => {
  const isExcluded = createMatcher(addTerms(addTerms(EMPTY, "part", ["りんご"]), "word", ["桃"]));
  expect(isExcluded(word("青りんご酒"))).toBe(true);
  expect(isExcluded(word("リンゴ"))).toBe(true);
  expect(isExcluded(word("りん"))).toBe(false);
  expect(isExcluded(word("桃"))).toBe(true);
  expect(isExcluded(word("桃色"))).toBe(false);
});

test("読みを指定した word は、その読みのときだけ除く", () => {
  const isExcluded = createMatcher(addTerms(EMPTY, "word", ["市場/イチバ"]));
  expect(isExcluded(word("市場", "イチバ"))).toBe(true);
  expect(isExcluded(word("市場", "シジョウ"))).toBe(false);
});

test("allow は part より優先する", () => {
  const data = addTerms(addTerms(EMPTY, "part", ["柿"]), "allow", ["渋柿"]);
  const isExcluded = createMatcher(data);
  expect(isExcluded(word("干し柿"))).toBe(true);
  expect(isExcluded(word("渋柿"))).toBe(false);
});

test("平文を残さず、取り消せる", () => {
  const data = addTerms(EMPTY, "part", ["りんご"]);
  expect(JSON.stringify(data)).not.toMatch(/りんご|リンゴ/);
  expect(removeTerms(data, "part", ["リンゴ"]).part).toEqual([]);
});
