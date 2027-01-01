/** 元データから public/dict/ の辞書を作る */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { strFromU8, unzipSync } from "fflate";
import source from "../../data/source.json" with { type: "json" };
import { encodeWords, shardKey, type Word } from "../../src/core/dict.ts";
import { toVowels } from "../../src/core/vowels.ts";
import { createMatcher, loadExclusion } from "./exclusion.ts";
import { extractWords } from "./words.ts";

const CACHE = new URL("../../.cache/", import.meta.url);
const OUTPUT = new URL("../../public/dict/", import.meta.url);

async function loadSource(): Promise<string> {
  const file = new URL(`small_lex-${source.version}.zip`, CACHE);
  if (!existsSync(file)) {
    console.log(`元データを取得します: ${source.url}`);
    const response = await fetch(source.url);
    if (!response.ok) throw new Error(`元データを取得できません: HTTP ${response.status}`);
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(file, new Uint8Array(await response.arrayBuffer()));
  }
  const zip = readFileSync(file);
  const sha256 = createHash("sha256").update(zip).digest("hex");
  if (sha256 !== source.sha256) {
    rmSync(file);
    throw new Error(`元データが記録と違います: sha256 ${sha256}`);
  }
  const csv = unzipSync(zip)["small_lex.csv"];
  if (csv === undefined) throw new Error("元データに small_lex.csv がありません");
  return strFromU8(csv);
}

const words = extractWords(await loadSource());
const isExcluded = createMatcher(loadExclusion());

const shards = new Map<string, Word[]>();
const excluded: Word[] = [];
for (const word of words) {
  if (isExcluded(word)) {
    excluded.push(word);
    continue;
  }
  const vowels = toVowels(word.reading);
  if (!vowels) continue;
  const key = shardKey(vowels);
  const shard = shards.get(key);
  if (shard) shard.push(word);
  else shards.set(key, [word]);
}

mkdirSync(OUTPUT, { recursive: true });
for (const name of readdirSync(OUTPUT)) {
  if (/^[aiueonq]{1,2}\.txt$/.test(name)) rmSync(new URL(name, OUTPUT));
}

const order = (w: Word) => `${w.reading}\t${w.headword}`;
const counts: Record<string, number> = {};
for (const key of [...shards.keys()].sort()) {
  const shard = shards.get(key)!.sort((a, b) => (order(a) < order(b) ? -1 : 1));
  counts[key] = shard.length;
  writeFileSync(new URL(`${key}.txt`, OUTPUT), encodeWords(shard));
}
writeFileSync(
  new URL("index.json", OUTPUT),
  `${JSON.stringify({ source: `${source.name} ${source.version}`, shards: counts }, null, 2)}\n`,
);

// 除いた語の確認用。コミットしない
writeFileSync(new URL("excluded.txt", CACHE), encodeWords(excluded));

const total = Object.values(counts).reduce((a, b) => a + b, 0);
console.log(`${total}語を${shards.size}個のファイルに書き出し、${excluded.length}語を除きました`);
