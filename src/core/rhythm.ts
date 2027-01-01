import { toKatakana } from "./kana.ts";
import { toMoras, type Mora } from "./vowels.ts";

export interface Phrase {
  /** カタカナ */
  text: string;
  /** 行の中で何音目から始まり、何音目の前で終わるか */
  start: number;
  end: number;
}

export interface Line {
  moras: Mora[];
  phrases: Phrase[];
  /** 切れ目の位置。行の頭からの音数 */
  cuts: number[];
}

/** 長さや型で、そろっているとみなす音数の差 */
const TOLERANCE = 1;
/** 切れ目とみなす文字 */
export const SEPARATORS = /[\s、。，．,.!?！？「」『』…・]+/;
/** これより短い言葉は、助詞などが偶然重なりやすいので繰り返しとみなさない */
const MIN_REPEAT = 3;

/** 空白と句読点を切れ目として、読みを音に分ける。かな以外の文字を含むときは null を返す */
export function parseLine(reading: string): Line | null {
  const moras: Mora[] = [];
  const phrases: Phrase[] = [];
  for (const text of toKatakana(reading.normalize("NFKC")).split(SEPARATORS)) {
    if (text === "") continue;
    const part = toMoras(text);
    if (part === null) return null;
    phrases.push({ text, start: moras.length, end: moras.length + part.length });
    moras.push(...part);
  }
  return { moras, phrases, cuts: phrases.slice(1).map((phrase) => phrase.start) };
}

export function isNearLength(a: Line, b: Line): boolean {
  return Math.abs(a.moras.length - b.moras.length) <= TOLERANCE;
}

/** 7+5か5+7に近い分かれ方を返す。差を許すのは7音の側だけ */
export function findPattern(line: Line): [number, number] | null {
  for (const cut of line.cuts) {
    const rest = line.moras.length - cut;
    const seven = rest === 5 ? cut : cut === 5 ? rest : null;
    if (seven !== null && Math.abs(seven - 7) <= TOLERANCE) return [cut, rest];
  }
  return null;
}

/**
 * 行末の韻の音数。韻を踏んでいなければ 0。
 *
 * 終わり2音だけでは偶然に合うことが多いので、同じかなを含むときだけ韻とみなす。
 */
export function rhymeLength(a: Line, b: Line): number {
  const fromEnd = (line: Line, n: number) => line.moras.at(-1 - n);
  let length = 0;
  while (fromEnd(a, length) && fromEnd(a, length)?.sound === fromEnd(b, length)?.sound) length++;
  if (length !== 2) return length > 2 ? length : 0;
  return [0, 1].some((n) => fromEnd(a, n)?.kana === fromEnd(b, n)?.kana) ? 2 : 0;
}

/** 両方の行に出てくる言葉 */
export function findRepeats(a: Line, b: Line): string[] {
  return a.phrases
    .filter((p) => p.end - p.start >= MIN_REPEAT && b.phrases.some((q) => q.text === p.text))
    .map((p) => p.text);
}
