import { decodeWords, type Word } from "./core/dict.ts";
import { decodeReadingDictionary, type ReadingDictionary } from "./core/reading.ts";

const shards = new Map<string, Promise<Word[]>>();

/** 辞書のファイルを1つ読む。同じファイルは2度取得しない */
export function loadShard(key: string): Promise<Word[]> {
  const loaded = shards.get(key);
  if (loaded) return loaded;
  const loading = fetchShard(key);
  shards.set(key, loading);
  // 失敗は覚えず、次の入力でもう一度試す
  loading.catch(() => shards.delete(key));
  return loading;
}

async function fetchShard(key: string): Promise<Word[]> {
  const response = await fetch(`${import.meta.env.BASE_URL}dict/${key}.txt`);
  // その音で終わる語が1つもなければ、ファイルがない
  if (response.status === 404) return [];
  if (!response.ok) throw new Error(`辞書を読み込めません: HTTP ${response.status}`);
  return decodeWords(await response.text());
}

/** 読みを付けるための辞書を読む。約1.4MBあるので、要るときにだけ呼ぶ */
export async function loadReadingDictionary(): Promise<ReadingDictionary> {
  const response = await fetch(`${import.meta.env.BASE_URL}dict/reading.txt`);
  if (!response.ok) throw new Error(`読みの辞書を読み込めません: HTTP ${response.status}`);
  return decodeReadingDictionary(await response.text());
}
