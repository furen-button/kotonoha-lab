/** 元データから public/dict/ の辞書を作る */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { strFromU8, unzipSync } from "fflate";
import source from "../../data/source.json" with { type: "json" };
import { encodeWords, shardKey, type Word } from "../../src/core/dict.ts";
import { toVowels } from "../../src/core/vowels.ts";
import { createMatcher, loadExclusion } from "./exclusion.ts";
import { parseCosts, sortByFamiliarity } from "./familiarity.ts";
import { CACHE, download, load, loadMozc } from "./source.ts";
import { extractWords } from "./words.ts";

const OUTPUT = new URL("../../public/dict/", import.meta.url);

async function loadWords(): Promise<string> {
  const { version, sha256, url } = source.words;
  const zip = await load(`small_lex-${version}.zip`, sha256, () => download(url));
  const csv = unzipSync(zip)["small_lex.csv"];
  if (csv === undefined) throw new Error("元データに small_lex.csv がありません");
  return strFromU8(csv);
}

const words = extractWords(await loadWords());
const { idDef, dictionary } = await loadMozc();
const costs = parseCosts(idDef, dictionary);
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

const counts: Record<string, number> = {};
for (const key of [...shards.keys()].sort()) {
  const shard = sortByFamiliarity(shards.get(key)!, costs);
  counts[key] = shard.length;
  writeFileSync(new URL(`${key}.txt`, OUTPUT), encodeWords(shard));
}
const sources = [source.words, source.familiarity].map((s) => `${s.name} ${s.version}`);
writeFileSync(
  new URL("index.json", OUTPUT),
  `${JSON.stringify({ source: sources, shards: counts }, null, 2)}\n`,
);

// 除いた語の確認用。コミットしない
writeFileSync(new URL("excluded.txt", CACHE), encodeWords(excluded));

const total = Object.values(counts).reduce((a, b) => a + b, 0);
console.log(`${total}語を${shards.size}個のファイルに書き出し、${excluded.length}語を除きました`);
