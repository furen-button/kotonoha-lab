import {
  COST_UNIT,
  decodeReadingDictionary,
  encodeReadingDictionary,
  MAX_LENGTH,
  segment,
  type Entry,
  type Role,
} from "../../src/core/reading.ts";
import { createCounterEntries } from "./counters.ts";

/** これより出にくい言葉は入れない。大きくすると正しさはほとんど変わらず、辞書だけが重くなる */
const MAX_COST = 7000;
/** 人名や地名は数が多いので、特に出やすいものだけにする */
const MAX_NAME_COST = 5000;
/** よく使う言葉は、ほかの言葉の組み合わせで読めても残す */
const COMMON_COST = 5000;
/** 同じ表記の読みのうち、いちばん出やすいものとの差がこれ以上なら入れない */
const MAX_COST_GAP = 3000;
/** つながり方の差の平均がこれより小さい品詞は、まとめて1つにする */
const MERGE_DISTANCE = 1200;
/** 品詞を比べるときに見る、よく使う品詞の数 */
const PROBES = 80;
const MAX_BYTE = 255;
const ALL_ROLES = "psxnovhie_";

/** 1語だけで書いたときには、まず使わない読み。「下で」を「しもで」と読むような間違いを防ぐ */
const UNLIKELY = new Set(["下\tしも", "雲\tうん", "米\tべい"]);

const HEADWORD = /^[ぁ-ゖァ-ヺー一-鿿㐀-䶿々〆]+$/;
const KATAKANA_ONLY = /^[ァ-ヺー]+$/;
const HAS_KANJI = /[一-鿿㐀-䶿々〆]/;
const READING = /^[ぁ-ゖー]+$/;

export function roleOf(pos: string): Role {
  if (/^(助詞|助動詞),/.test(pos)) return "p";
  if (/^(名詞|動詞|形容詞),接尾,/.test(pos)) return "s";
  if (/^接頭詞,/.test(pos)) return "x";
  if (/^名詞,(非自立|副詞可能|代名詞),/.test(pos)) return "o";
  if (/^名詞,/.test(pos)) return "n";
  if (/^動詞,自立,\*,\*,サ変・スル,/.test(pos)) return "v";
  const isEnd = /^連体詞,|^(動詞|形容詞),.*,(基本形|体言接続)/.test(pos);
  if (/^動詞,非自立,/.test(pos)) return isEnd ? "i" : "h";
  if (isEnd) return "e";
  return "_";
}

/** 1行目は品詞の数、残りは「前の品詞 × 品詞の数 + 次の品詞」の順に並ぶコスト */
export function parseConnections(data: Uint8Array, size: number): Int16Array {
  const costs = new Int16Array(size * size);
  let value = 0;
  let index = -1;
  for (const byte of data) {
    if (byte === 0x0a) {
      if (index === -1 && value !== size) throw new Error(`品詞の数が合いません: ${value}`);
      if (index >= 0) costs[index] = value;
      index++;
      value = 0;
    } else if (byte >= 0x30) {
      value = value * 10 + byte - 0x30;
    }
  }
  if (index !== costs.length) throw new Error(`つながりにくさの表の長さが合いません: ${index}`);
  return costs;
}

function parseEntries(dictionary: string, positions: string[]): Entry[] {
  const entries: Entry[] = [];
  for (const line of dictionary.split("\n")) {
    const [reading = "", left, right, costText, headword = ""] = line.split("\t");
    const cost = Number(costText);
    if (!HEADWORD.test(headword) || KATAKANA_ONLY.test(headword) || !READING.test(reading)) continue;
    if (UNLIKELY.has(`${headword}\t${reading}`)) continue;
    const isName = positions[Number(left)]!.startsWith("名詞,固有名詞,");
    if (headword.length > MAX_LENGTH || cost >= (isName ? MAX_NAME_COST : MAX_COST)) continue;
    entries.push({ headword, reading, left: Number(left), right: Number(right), cost });
  }
  return entries;
}

/** つながり方の似た品詞をまとめ、元の品詞の番号から、まとめた後の番号を引く表を返す */
function mergePositions(entries: Entry[], positions: string[], costs: Int16Array) {
  const size = positions.length;
  const weights = new Float64Array(size);
  for (const { left, right, cost } of entries) {
    const weight = Math.exp(-cost / 1500);
    weights[left]! += weight;
    weights[right]! += weight;
  }
  weights[0] = Infinity; // 文の始めと終わり。いつも 0 番にする
  const used = [...weights.keys()].filter((id) => weights[id]! > 0).sort((a, b) => weights[b]! - weights[a]!);
  const probes = used.slice(0, PROBES);
  // 助詞と助動詞は、1つずつ働きが違うのでまとめない
  const group = (pos: string) =>
    roleOf(pos) === "p" ? pos : [roleOf(pos), ...pos.split(",").slice(0, 2)].join();

  const limit = MERGE_DISTANCE * probes.length * 2;
  const representatives: number[] = [];
  const merged = new Map<number, number>();
  for (const id of used) {
    let nearest = -1;
    let nearestDistance = limit;
    representatives.forEach((other, i) => {
      if (group(positions[id]!) !== group(positions[other]!)) return;
      let distance = 0;
      for (const probe of probes) {
        distance += Math.abs(costs[id * size + probe]! - costs[other * size + probe]!);
        distance += Math.abs(costs[probe * size + id]! - costs[probe * size + other]!);
        if (distance >= nearestDistance) return;
      }
      [nearest, nearestDistance] = [i, distance];
    });
    merged.set(id, nearest === -1 ? representatives.push(id) - 1 : nearest);
  }
  return { representatives, merged };
}

const toUnit = (cost: number) => Math.min(MAX_BYTE, Math.round(cost / COST_UNIT));

/** 「角が立つ」のように、間に切れ目のある言葉 */
const HAS_PARTICLE = /[一-鿿々][がをにのはもとで][一-鿿々]/;
/** 前後の言葉で読みが変わらないかを確かめるために、後ろに付ける助詞 */
const CONTEXTS = ["", "が", "の", "を", "に"];
/** 分けたほうが切れ目が正しくなる言葉では、条件をゆるめる */
const PHRASE_CONTEXTS = ["", "が"];

function groupByHeadword(entries: Entry[]): [string, Entry[]][] {
  const groups = new Map<string, Entry[]>();
  for (const entry of entries) {
    const same = groups.get(entry.headword);
    if (same) same.push(entry);
    else groups.set(entry.headword, [entry]);
  }
  return [...groups];
}

const cheapest = (entries: Entry[]) => entries.reduce((a, b) => (b.cost < a.cost ? b : a));

/** 同じ表記の中で、出にくい読みを除く */
function dropRare(entries: Entry[]): Entry[] {
  return groupByHeadword(entries).flatMap(([, same]) => {
    const limit = cheapest(same).cost + MAX_COST_GAP;
    return same.filter((e) => e.cost < limit);
  });
}

/** 短い言葉の組み合わせで、同じ読みになる言葉を除く */
function dropRedundant(entries: Entry[], text: string, positions: string[]): Entry[] {
  const dictionary = decodeReadingDictionary(text);

  /** その言葉だけを隠して、ほかの言葉の組み合わせで同じ読みになるか */
  const isReadable = (headword: string, reading: string, roles: string, contexts: string[]) => {
    segment(dictionary, headword[0]!); // entries に展開させる
    const block = dictionary.entries.get(headword[0]!)!;
    const own = block.get(headword.slice(1));
    block.delete(headword.slice(1));
    const readable = contexts.every((after) => {
      const parts = segment(dictionary, headword + after);
      const inside = after ? parts.slice(0, -1) : parts;
      return (
        parts.map((p) => p.reading).join("") === reading + after &&
        inside.every((p) => roles.includes(dictionary.roles[p.left]!))
      );
    });
    if (own) block.set(headword.slice(1), own);
    return readable;
  };

  return groupByHeadword(entries).flatMap(([headword, same]) => {
    const best = cheapest(same);
    if (headword.length < 2 || !HAS_KANJI.test(headword)) return same;
    // 切れ目が正しく入るように、できるだけ短い言葉に分ける。「辛い気持ち」のような言葉はいつも分ける
    const [left, right] = [best.left, best.right].map((id) => roleOf(positions[id]!));
    if (left === "e" && right !== "e") return [];
    if (left !== right || HAS_PARTICLE.test(headword)) {
      return isReadable(headword, best.reading, ALL_ROLES, PHRASE_CONTEXTS) ? [] : same;
    }
    const isNoun = same.every((e) => [e.left, e.right].every((id) => positions[id]!.startsWith("名詞,")));
    return isNoun && best.cost >= COMMON_COST && isReadable(headword, best.reading, "nsx", CONTEXTS) ? [] : same;
  });
}

/** Mozc の辞書から、読みを付けるための辞書を作る */
export function createReadingDictionary(idDef: string, dictionary: string, connectionData: Uint8Array) {
  const positions = idDef.trim().split("\n").map((line) => line.slice(line.indexOf(" ") + 1));
  const costs = parseConnections(connectionData, positions.length);
  const number = positions.findIndex((pos) => pos.startsWith("名詞,数,"));
  const counters = createCounterEntries(number, positions.findIndex((pos) => pos.startsWith("名詞,接尾,助数詞,")));
  const replaced = new Set(counters.map((e) => e.headword));
  const parsed = parseEntries(dictionary, positions).filter((e) => !replaced.has(e.headword));
  const all = [...dropRare(parsed), ...counters];
  const { representatives, merged } = mergePositions(all, positions, costs);
  const header = {
    unknown: merged.get(positions.findIndex((pos) => pos.startsWith("名詞,一般,")))!,
    roles: representatives.map((id) => roleOf(positions[id]!)).join(""),
    connections: Uint8Array.from(
      representatives.flatMap((a) => representatives.map((b) => toUnit(costs[a * positions.length + b]!))),
    ),
  };
  const encode = (entries: Entry[]) => {
    const unique = new Map<string, Entry>();
    for (const entry of entries) {
      const converted = {
        ...entry,
        left: merged.get(entry.left)!,
        right: merged.get(entry.right)!,
        cost: toUnit(entry.cost),
      };
      const key = [entry.headword, entry.reading, converted.left, converted.right].join();
      if (converted.cost < (unique.get(key)?.cost ?? Infinity)) unique.set(key, converted);
    }
    return { text: encodeReadingDictionary(header, [...unique.values()]), count: unique.size };
  };
  return encode(dropRedundant(all, encode(all).text, positions));
}
