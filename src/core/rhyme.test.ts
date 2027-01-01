import { describe, expect, test } from "vitest";
import type { Word } from "./dict.ts";
import { findRhymes, normalizeInput } from "./rhyme.ts";

const word = (reading: string): Word => ({ headword: reading, reading, pos: "n" });
const readings = (words: Word[], query: string) =>
  findRhymes(words, query).rhymes.map((r) => r.word.reading);

describe("findRhymes", () => {
  test("十分にあれば、すべての音が合う語だけを、元の順で返す", () => {
    const many = Array.from({ length: 20 }, () => word("マクラ"));
    const result = findRhymes([word("キタマクラ"), word("クルマ"), ...many, word("ウラ")], "さくら");
    expect(result.ending).toBe("aua");
    expect(result.rhymes).toHaveLength(21);
    expect(result.rhymes[0]).toMatchObject({ word: { reading: "キタマクラ" }, length: 5 });
  });

  test("少ないときは合う音を減らし、多く合う語を先に置く", () => {
    const words = [word("ウラ"), word("マクラ"), word("クルマ"), word("ソラ")];
    expect(readings(words, "さくら")).toEqual(["マクラ", "ウラ", "クルマ"]);
    expect(findRhymes(words, "さくら").ending).toBe("ua");
  });

  test("読みが同じ語は除く", () => {
    expect(readings([word("サクラ"), word("マクラ")], "さくら")).toEqual(["マクラ"]);
  });

  test.each(["さ", "", "桜"])("探せない入力 %s は空", (query) => {
    expect(findRhymes([word("マクラ")], query)).toEqual({ ending: "", rhymes: [] });
  });
});

test("入力の全角・半角と空白をそろえる", () => {
  expect(normalizeInput(" ｻｸﾗ　ガ ")).toBe("サクラガ");
});
