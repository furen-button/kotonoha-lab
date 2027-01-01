import { expect, test } from "vitest";
import type { Word } from "../../src/core/dict.ts";
import { parseCosts, sortByFamiliarity } from "./familiarity.ts";

const ID_DEF = [
  "10 名詞,一般,*,*,*,*,*",
  "11 名詞,接尾,助数詞,*,*,*,*",
  "12 名詞,固有名詞,人名,名,*,*,*",
  "13 動詞,自立,*,*,五段・カ行イ音便,基本形,*",
  "14 動詞,自立,*,*,五段・カ行イ音便,連用形,*",
].join("\n");

test("語そのものを表す品詞の、一番小さい値を読む", () => {
  const dictionary = [
    "はな\t10\t10\t5000\t花",
    "はな\t10\t10\t4000\t花",
    "はな\t11\t11\t1\t花",
    "はな\t12\t12\t2\t花",
    "さく\t13\t13\t3000\t咲く",
    "さき\t14\t14\t3000\t咲き",
  ].join("\n");
  expect([...parseCosts(ID_DEF, dictionary)]).toEqual([
    ["花\tハナ", 4000],
    ["咲く\tサク", 3000],
  ]);
});

test("なじみのある順に並べ、印を付ける。数値のない語は五十音順で後ろに置く", () => {
  const word = (reading: string): Word => ({ headword: reading, reading, pos: "n" });
  const costs = new Map([
    ["ア\tア", 9000],
    ["ウ\tウ", 3000],
  ]);
  const sorted = sortByFamiliarity([word("エ"), word("ア"), word("イ"), word("ウ")], costs);
  expect(sorted.map((w) => [w.reading, w.familiar])).toEqual([
    ["ウ", true],
    ["ア", false],
    ["イ", false],
    ["エ", false],
  ]);
});
