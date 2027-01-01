/** 元データから public/dict/ の辞書を作る */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { strFromU8, unzipSync } from "fflate";
import source from "../../data/source.json" with { type: "json" };
import { encodeWords, shardKey, type Word } from "../../src/core/dict.ts";
import { toVowels } from "../../src/core/vowels.ts";
import { createMatcher, loadExclusion } from "./exclusion.ts";
import { parseCosts, sortByFamiliarity } from "./familiarity.ts";
import { extractWords } from "./words.ts";

const CACHE = new URL("../../.cache/", import.meta.url);
const OUTPUT = new URL("../../public/dict/", import.meta.url);

async function download(url: string): Promise<Uint8Array> {
  console.log(`元データを取得します: ${url}`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`元データを取得できません: HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/** 元データを .cache/ から読む。なければ取得し、記録したハッシュと合うかを確かめる */
async function load(name: string, sha256: string, fetchData: () => Promise<Uint8Array>) {
  const file = new URL(name, CACHE);
  if (!existsSync(file)) {
    const data = await fetchData();
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(file, data);
  }
  const data = readFileSync(file);
  const actual = createHash("sha256").update(data).digest("hex");
  if (actual !== sha256) {
    rmSync(file);
    throw new Error(`元データが記録と違います: ${name} sha256 ${actual}`);
  }
  return data;
}

async function loadWords(): Promise<string> {
  const { version, sha256, url } = source.words;
  const zip = await load(`small_lex-${version}.zip`, sha256, () => download(url));
  const csv = unzipSync(zip)["small_lex.csv"];
  if (csv === undefined) throw new Error("元データに small_lex.csv がありません");
  return strFromU8(csv);
}

/** 品詞の一覧(id.def)と辞書10個を、1つにつないで保存する */
async function loadCosts(): Promise<Map<string, number>> {
  const { version, sha256, url } = source.familiarity;
  const names = ["id.def", ...Array.from({ length: 10 }, (_, i) => `dictionary0${i}.txt`)];
  const data = await load(`mozc-${version}.txt`, sha256, async () =>
    Buffer.concat(await Promise.all(names.map((name) => download(url + name)))),
  );
  const text = strFromU8(data);
  // id.def の行は空白区切り、辞書の行はタブ区切り
  const start = text.lastIndexOf("\n", text.indexOf("\t")) + 1;
  return parseCosts(text.slice(0, start), text.slice(start));
}

const words = extractWords(await loadWords());
const costs = await loadCosts();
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
const sources = Object.values(source).map((s) => `${s.name} ${s.version}`);
writeFileSync(
  new URL("index.json", OUTPUT),
  `${JSON.stringify({ source: sources, shards: counts }, null, 2)}\n`,
);

// 除いた語の確認用。コミットしない
writeFileSync(new URL("excluded.txt", CACHE), encodeWords(excluded));

const total = Object.values(counts).reduce((a, b) => a + b, 0);
console.log(`${total}語を${shards.size}個のファイルに書き出し、${excluded.length}語を除きました`);
