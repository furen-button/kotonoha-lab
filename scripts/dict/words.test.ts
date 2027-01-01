import { expect, test } from "vitest";
import { extractWords, parseCsvLine } from "./words.ts";

const HEADER =
  "IndexForm,LeftId,RightId,Cost,Headword,POS1,POS2,POS3,POS4,POS5,POS6,ReadingForm,NormalizedForm";

function row(head: string, pos1: string, pos2: string, form: string, reading: string, norm = "") {
  const normalized = norm && `"${norm},${pos1},${pos2},*,*,*,${form},${reading}"`;
  return `${head},1,1,1,,${pos1},${pos2},*,*,*,${form},${reading},${normalized}`;
}

const extract = (...rows: string[]) => extractWords([HEADER, ...rows].join("\n"));

test("引用符で囲まれた欄を読む", () => {
  expect(parseCsvLine('a,"b,c",,"d""e"')).toEqual(["a", "b,c", "", 'd"e']);
  expect(parseCsvLine('"a,b",c')).toEqual(["a,b", "c"]);
});

test("候補に使わない語を除く", () => {
  const words = extract(
    row("花", "名詞", "普通名詞", "*", "ハナ"),
    row("東京", "名詞", "固有名詞", "*", "トウキョウ"),
    row("三", "名詞", "数詞", "*", "サン"),
    row("咲く", "動詞", "一般", "終止形-一般", "サク"),
    row("咲き", "動詞", "一般", "連用形-一般", "サキ"),
    row("は", "助詞", "係助詞", "*", "ハ"),
    row("USB", "名詞", "普通名詞", "*", "ユーエスビー"),
  );
  expect(words).toEqual([
    { headword: "花", reading: "ハナ", pos: "n" },
    { headword: "咲く", reading: "サク", pos: "v" },
  ]);
});

test("表記ゆれは、同じ読みの正規化表記があるときだけまとめる", () => {
  const words = extract(
    row("りんご", "名詞", "普通名詞", "*", "リンゴ", "林檎"),
    row("林檎", "名詞", "普通名詞", "*", "リンゴ"),
    row("みかん", "名詞", "普通名詞", "*", "ミカン", "蜜柑"),
  );
  expect(words.map((w) => w.headword)).toEqual(["林檎", "みかん"]);
});
