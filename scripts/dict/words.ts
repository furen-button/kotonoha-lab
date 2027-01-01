import type { PosCode, Word } from "../../src/core/dict.ts";

const POS_CODES: Record<string, PosCode> = {
  名詞: "n",
  動詞: "v",
  形容詞: "a",
  形状詞: "k",
  副詞: "d",
};

/** 日本語の文字を含み、ほかはアルファベットだけの表記。記号や数字の入る語は除く */
const HEADWORD = /^(?=.*[\p{scx=Hira}\p{scx=Kana}\p{sc=Han}])[\p{scx=Hira}\p{scx=Kana}\p{sc=Han}々ーA-Za-z]+$/u;

export function parseCsvLine(line: string): string[] {
  if (!line.includes('"')) return line.split(",");
  const fields: string[] = [];
  for (const m of line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)) {
    fields.push(m[1]?.replaceAll('""', '"') ?? m[2] ?? "");
  }
  return fields;
}

/**
 * SudachiDict の CSV から、候補に出す語を取り出す。
 *
 * 固有名詞と数詞は除き、動詞と形容詞は終止形だけを残す。
 * 「りんご」と「林檎」のような表記ゆれは、正規化表記の1語にまとめる。
 */
export function extractWords(csv: string): Word[] {
  const [header = "", ...lines] = csv.split(/\r?\n/);
  const names = header.split(",");
  const column = (name: string) => {
    const index = names.indexOf(name);
    if (index < 0) throw new Error(`元データに ${name} の列がありません`);
    return index;
  };
  const INDEX = column("IndexForm");
  const HEAD = column("Headword");
  const POS1 = column("POS1");
  const POS2 = column("POS2");
  const FORM = column("POS6");
  const READING = column("ReadingForm");
  const NORMALIZED = column("NormalizedForm");

  const words = new Map<string, Word & { normalized: string }>();
  for (const line of lines) {
    if (line === "") continue;
    const f = parseCsvLine(line);
    const pos = POS_CODES[f[POS1]!];
    if (pos === undefined) continue;
    if (f[POS2] === "固有名詞" || f[POS2] === "数詞") continue;
    if ((pos === "v" || pos === "a") && !f[FORM]!.startsWith("終止形-一般")) continue;

    const headword = f[HEAD] || f[INDEX]!;
    const reading = f[READING]!;
    const key = `${headword}\t${reading}`;
    if (!HEADWORD.test(headword) || words.has(key)) continue;
    const normalized = f[NORMALIZED]!.split(",")[0] || headword;
    words.set(key, { headword, reading, pos, normalized });
  }

  return [...words.values()]
    .filter((w) => w.normalized === w.headword || !words.has(`${w.normalized}\t${w.reading}`))
    .map(({ headword, reading, pos }) => ({ headword, reading, pos }));
}
