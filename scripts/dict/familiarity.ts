import type { Word } from "../../src/core/dict.ts";
import { toKatakana } from "../../src/core/kana.ts";

/** この値より小さい語を、なじみのある語とみなす。並びの境目を見て決めた */
const FAMILIAR_COST = 7000;

/** 語そのものを表す品詞。「〜馬」や「同〜」のような、語の一部の数値を拾わないために絞る */
const WHOLE_WORD = [
  /^名詞,(一般|サ変接続|形容動詞語幹|副詞可能|ナイ形容詞語幹|代名詞),/,
  /^副詞,/,
  /^(動詞|形容詞),自立,.*,基本形,/,
];

const keyOf = (headword: string, reading: string) => `${headword}\t${reading}`;

/**
 * Mozc の辞書から、表記と読みの組ごとの生起コストを読む。
 * 小さいほど出やすい語を表す。頻度そのものではない。
 */
export function parseCosts(idDef: string, dictionary: string): Map<string, number> {
  const wholeWordIds = new Set<string>();
  for (const line of idDef.split("\n")) {
    const space = line.indexOf(" ");
    const pos = line.slice(space + 1);
    if (WHOLE_WORD.some((p) => p.test(pos))) wholeWordIds.add(line.slice(0, space));
  }

  const costs = new Map<string, number>();
  for (const line of dictionary.split("\n")) {
    const [reading, id, , costText, headword] = line.split("\t");
    if (!reading || !id || !headword || !wholeWordIds.has(id)) continue;
    const key = keyOf(headword, toKatakana(reading));
    const cost = Number(costText);
    if (cost < (costs.get(key) ?? Infinity)) costs.set(key, cost);
  }
  return costs;
}

/** なじみのある順に並べ、なじみのある語に印を付ける。数値のない語は後ろに五十音順で置く */
export function sortByFamiliarity(words: readonly Word[], costs: Map<string, number>): Word[] {
  const costOf = (w: Word) => costs.get(keyOf(w.headword, w.reading)) ?? Infinity;
  return words
    .map((w) => ({ cost: costOf(w), order: `${w.reading}\t${w.headword}`, word: w }))
    .sort((a, b) => (a.cost === b.cost ? (a.order < b.order ? -1 : 1) : a.cost - b.cost))
    .map(({ cost, word }) => ({ ...word, familiar: cost < FAMILIAR_COST }));
}
