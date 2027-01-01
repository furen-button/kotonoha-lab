import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { toKatakana } from "../../src/core/kana.ts";

/**
 * 除外リスト。語はハッシュだけを持つ。
 *
 * - part: 表記のどこかに含まれていれば除く
 * - word: 表記がちょうど一致すれば除く。「表記/ヨミ」と書くと、その読みのときだけ除く
 * - allow: part や word に当てはまっても除かない
 *
 * 目に触れにくくするためのもので、辞書と照合すれば元の語は分かる。
 */
export const KINDS = ["part", "word", "allow"] as const;
export type Kind = (typeof KINDS)[number];

export interface ExclusionData {
  salt: string;
  /** part の語の最大の長さ。照合する範囲を絞るために使う */
  maxPartLength: number;
  part: string[];
  word: string[];
  allow: string[];
}

export const EXCLUSION_FILE = new URL("../../data/exclusion.json", import.meta.url);

export function loadExclusion(): ExclusionData {
  return JSON.parse(readFileSync(EXCLUSION_FILE, "utf8")) as ExclusionData;
}

export function saveExclusion(data: ExclusionData): void {
  writeFileSync(EXCLUSION_FILE, `${JSON.stringify(data, null, 2)}\n`);
}

/** ひらがなとカタカナ、全角と半角の違いをなくす */
function normalize(text: string): string {
  return toKatakana(text.normalize("NFKC")).toLowerCase();
}

function hash(salt: string, kind: Kind, normalized: string): string {
  return createHash("sha256").update(`${salt}:${kind}:${normalized}`).digest("hex").slice(0, 16);
}

/** 並びから語を推測しにくいよう、ハッシュの順に並べる */
export function addTerms(data: ExclusionData, kind: Kind, terms: readonly string[]): ExclusionData {
  const normalized = terms.map(normalize);
  const hashes = new Set([...data[kind], ...normalized.map((t) => hash(data.salt, kind, t))]);
  return {
    ...data,
    maxPartLength:
      kind === "part"
        ? Math.max(data.maxPartLength, ...normalized.map((t) => t.length))
        : data.maxPartLength,
    [kind]: [...hashes].sort(),
  };
}

export function removeTerms(data: ExclusionData, kind: Kind, terms: readonly string[]): ExclusionData {
  const hashes = new Set(terms.map((t) => hash(data.salt, kind, normalize(t))));
  return { ...data, [kind]: data[kind].filter((h) => !hashes.has(h)) };
}

export function createMatcher(
  data: ExclusionData,
): (word: { headword: string; reading: string }) => boolean {
  const sets = { part: new Set(data.part), word: new Set(data.word), allow: new Set(data.allow) };
  const has = (kind: Kind, text: string) => sets[kind].has(hash(data.salt, kind, text));
  const partCache = new Map<string, boolean>();
  const isPart = (text: string) => {
    let result = partCache.get(text);
    if (result === undefined) {
      result = has("part", text);
      partCache.set(text, result);
    }
    return result;
  };

  return ({ headword, reading }) => {
    const head = normalize(headword);
    const withReading = `${head}/${normalize(reading)}`;
    if (has("allow", head) || has("allow", withReading)) return false;
    if (has("word", head) || has("word", withReading)) return true;
    for (let start = 0; start < head.length; start++) {
      const limit = Math.min(head.length, start + data.maxPartLength);
      for (let end = start + 1; end <= limit; end++) {
        if (isPart(head.slice(start, end))) return true;
      }
    }
    return false;
  };
}
