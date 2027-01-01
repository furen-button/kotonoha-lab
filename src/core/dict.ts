/** 品詞。辞書のファイルでは1文字で表す */
export const PARTS_OF_SPEECH = {
  n: "名詞",
  v: "動詞",
  a: "形容詞",
  k: "形状詞",
  d: "副詞",
} as const;

export type PosCode = keyof typeof PARTS_OF_SPEECH;

export interface Word {
  headword: string;
  /** カタカナ */
  reading: string;
  pos: PosCode;
  /** なじみのある語。先に表示する */
  familiar?: boolean;
}

/**
 * 辞書のファイル名。語の末尾2音を使う。例: サクラ(aua)は "ua"
 * 1音の語は、その1音だけになる。
 */
export function shardKey(vowels: string): string {
  return vowels.slice(-2);
}

/** 1行に1語。なじみのある語だけ、行の最後に印が付く */
export function encodeWords(words: readonly Word[]): string {
  return words
    .map((w) => `${w.headword}\t${w.reading}\t${w.pos}${w.familiar ? "\t1" : ""}\n`)
    .join("");
}

export function decodeWords(text: string): Word[] {
  return text
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => {
      const [headword, reading, pos, mark] = line.split("\t");
      return { headword, reading, pos, familiar: mark === "1" } as Word;
    });
}
