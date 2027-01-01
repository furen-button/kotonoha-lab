import type { Word } from "./dict.ts";
import { toKatakana } from "./kana.ts";
import { toVowels } from "./vowels.ts";

export interface Rhyme {
  word: Word;
  /** 語の音数 */
  length: number;
}

export interface RhymeResult {
  /** 実際に韻として探した、終わりの音の並び */
  ending: string;
  rhymes: Rhyme[];
}

/** これより少なければ、終わりの音を1つ短くして探し直す */
const ENOUGH = 20;
/** 韻とみなす最小の音数。辞書のファイルも末尾2音で分けている */
export const MIN_ENDING = 2;

/** 入力の全角・半角をそろえ、空白を除く */
export function normalizeInput(text: string): string {
  return text.normalize("NFKC").replace(/\s/g, "");
}

/**
 * 終わりの音が reading と同じ語を探す。
 *
 * 全部の音が合う語が少ないときは、合う音を減らして補い、多く合う語を先に置く。
 * 合う音の数が同じ語は、words の並び(なじみ順)のままにする。読みが同じ語は除く。
 */
export function findRhymes(words: readonly Word[], reading: string): RhymeResult {
  const vowels = toVowels(reading);
  if (vowels === null || vowels.length < MIN_ENDING) return { ending: "", rhymes: [] };

  const self = toKatakana(reading);
  const candidates = words
    .filter((word) => word.reading !== self)
    .map((word) => ({ word, vowels: toVowels(word.reading) ?? "" }));

  const found: Rhyme[] = [];
  let size = vowels.length;
  for (; ; size--) {
    const ending = vowels.slice(-size);
    const longer = size < vowels.length ? vowels.slice(-size - 1) : null;
    for (const c of candidates) {
      if (c.vowels.endsWith(ending) && (longer === null || !c.vowels.endsWith(longer))) {
        found.push({ word: c.word, length: c.vowels.length });
      }
    }
    if (found.length >= ENOUGH || size === MIN_ENDING) return { ending, rhymes: found };
  }
}
