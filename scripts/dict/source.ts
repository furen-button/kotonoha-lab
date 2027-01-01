import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { strFromU8 } from "fflate";
import source from "../../data/source.json" with { type: "json" };

export const CACHE = new URL("../../.cache/", import.meta.url);

export async function download(url: string): Promise<Uint8Array> {
  console.log(`元データを取得します: ${url}`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`元データを取得できません: HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/** 元データを .cache/ から読む。なければ取得し、記録したハッシュと合うかを確かめる */
export async function load(name: string, sha256: string, fetchData: () => Promise<Uint8Array>) {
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

/** Mozc の品詞の一覧(id.def)と辞書10個。1つにつないで保存する */
export async function loadMozc(): Promise<{ idDef: string; dictionary: string }> {
  const { version, sha256, url } = source.familiarity;
  const names = ["id.def", ...Array.from({ length: 10 }, (_, i) => `dictionary0${i}.txt`)];
  const data = await load(`mozc-${version}.txt`, sha256, async () =>
    Buffer.concat(await Promise.all(names.map((name) => download(url + name)))),
  );
  const text = strFromU8(data);
  // id.def の行は空白区切り、辞書の行はタブ区切り
  const start = text.lastIndexOf("\n", text.indexOf("\t")) + 1;
  return { idDef: text.slice(0, start), dictionary: text.slice(start) };
}

/** Mozc の品詞どうしの、つながりにくさの表 */
export function loadMozcConnections(): Promise<Uint8Array> {
  const { version, sha256, url } = source.connections;
  return load(`mozc-connection-${version}.txt`, sha256, () => download(url));
}
