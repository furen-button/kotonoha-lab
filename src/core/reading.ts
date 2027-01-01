import { SEPARATORS } from "./rhythm.ts";

/**
 * 漢字まじりの文に、ひらがなの読みと切れ目を付ける。
 *
 * 辞書の言葉のつなげ方のうち、言葉の出やすさとつながりやすさの合計がいちばん良いものを選ぶ。
 * 辞書は scripts/dict/build-reading.ts で作る。
 */
export interface ReadingDictionary {
  /** 品詞の組ごとの、つながりにくさ。前の品詞 × 品詞の数 + 次の品詞 */
  connections: Uint8Array;
  /** 品詞の役割。切れ目を決めるのに使う */
  roles: string;
  /** 知らない言葉に当てる品詞 */
  unknown: number;
  /** 言葉の前の側と後の側の品詞 */
  pairs: [number, number][];
  /** 最初の文字ごとの、表記、読み、品詞の組、コスト。使うときに entries に展開する */
  blocks: Map<string, Block>;
  entries: Map<string, Map<string, Entry[]>>;
}

type Block = [headwords: string, readings: string, pairs: string, costs: string];

export interface Entry {
  headword: string;
  /** ひらがな */
  reading: string;
  left: number;
  right: number;
  cost: number;
}

/**
 * - p: 助詞と助動詞
 * - s: 接尾辞
 * - x: 接頭辞
 * - n: 名詞
 * - o: 「こと」「今日」「君」など、前後の名詞とつなげて読まない名詞
 * - v: 「する」
 * - h: 「いる」「しまう」などの補助の動詞。そこで切れる基本形は i
 * - e: 基本形など、そこで切れる言葉
 * - _: そのほか
 */
export type Role = "p" | "s" | "x" | "n" | "o" | "v" | "h" | "i" | "e" | "_";

/** コストの刻み。1文字で表せるように粗くしている */
export const COST_UNIT = 64;
const UNKNOWN_KANA = 9000 / COST_UNIT;
const UNKNOWN_KANA_LENGTH = 600 / COST_UNIT;
const UNKNOWN_OTHER = 15000 / COST_UNIT;

/** これより長い言葉は辞書に入れない */
export const MAX_LENGTH = 12;

const FIRST_CHAR = 0x30;
const encodeNumber = (n: number) => String.fromCharCode(FIRST_CHAR + n);
const decodeNumber = (text: string, at: number) => text.charCodeAt(at) - FIRST_CHAR;

const KATAKANA = /[ァ-ヺー]/;
const KANA = /[ぁ-ゖァ-ヺー]/;
/** 読みを全部書いてある印。ないときは、表記の終わりのひらがなを補う */
const WHOLE = "!";
/** 1つ前の言葉と同じ読みの印 */
const SAME = "=";
const okurigana = (headword: string) => /[ぁ-ゖ]*$/.exec(headword)![0];

function encodeReading({ headword, reading }: Entry, previous: Entry | undefined): string {
  if (reading === previous?.reading) return SAME;
  const ending = okurigana(headword);
  return reading.endsWith(ending) ? reading.slice(0, reading.length - ending.length) : WHOLE + reading;
}

/** 1つ前の表記と、頭から何文字同じか */
function encodeHeadword({ headword }: Entry, previous: Entry | undefined): string {
  let shared = 1;
  while (previous && shared < headword.length && headword[shared] === previous.headword[shared]) shared++;
  return encodeNumber(shared) + headword.slice(shared);
}

/**
 * 圧縮した後に小さくなるように、同じ種類のものを続けて並べる。
 *
 * 1行目は知らない言葉の品詞、2行目は品詞の役割、3行目は品詞の組、4行目はつながりにくさ、
 * 5行目は言葉の最初の文字の一覧。その後に、最初の文字ごとの行が、表記、読み、品詞の組、コストの順に続く。
 */
export function encodeReadingDictionary(
  { connections, roles, unknown }: Pick<ReadingDictionary, "connections" | "roles" | "unknown">,
  entries: readonly Entry[],
): string {
  const sorted = [...entries].sort((a, b) =>
    a.headword === b.headword ? a.cost - b.cost : a.headword < b.headword ? -1 : 1,
  );
  const pairs = new Map<string, number>();
  const blocks = new Map<string, Entry[]>();
  for (const entry of sorted) {
    const key = `${entry.left},${entry.right}`;
    if (!pairs.has(key)) pairs.set(key, pairs.size);
    const first = entry.headword[0]!;
    const block = blocks.get(first);
    if (block) block.push(entry);
    else blocks.set(first, [entry]);
  }
  const column = (encode: (block: Entry[]) => string) => [...blocks.values()].map(encode);
  return [
    String(unknown),
    roles,
    [...pairs.keys()].join(" "),
    Array.from(connections, encodeNumber).join(""),
    [...blocks.keys()].join(""),
    ...column((block) => block.map((e, i) => encodeHeadword(e, block[i - 1])).join(",")),
    ...column((block) => block.map((e, i) => encodeReading(e, block[i - 1])).join(",")),
    ...column((block) => block.map((e) => encodeNumber(pairs.get(`${e.left},${e.right}`)!)).join("")),
    ...column((block) => block.map((e) => encodeNumber(e.cost)).join("")),
  ].join("\n");
}

export function decodeReadingDictionary(text: string): ReadingDictionary {
  const [unknown = "", roles = "", pairs = "", costs = "", firsts = "", ...lines] = text.split("\n");
  const size = firsts.length;
  if (!roles || costs.length !== roles.length ** 2 || lines.length !== size * 4) throw new Error("読みの辞書が壊れています");
  const connections = new Uint8Array(costs.length);
  for (let i = 0; i < costs.length; i++) connections[i] = decodeNumber(costs, i);
  return {
    connections,
    roles,
    unknown: Number(unknown),
    pairs: pairs.split(" ").map((pair) => pair.split(",").map(Number) as [number, number]),
    blocks: new Map(
      [...firsts].map((first, i) => [first, [0, 1, 2, 3].map((column) => lines[column * size + i]!) as Block]),
    ),
    entries: new Map(),
  };
}

/** 最初の文字が同じ言葉を、残りの表記から引けるようにする */
function entriesFrom(dictionary: ReadingDictionary, first: string): Map<string, Entry[]> {
  const opened = dictionary.entries.get(first);
  if (opened) return opened;
  const found = new Map<string, Entry[]>();
  const [headwords, readings, pairs, costs] = dictionary.blocks.get(first) ?? ["", "", "", ""];
  const readingList = readings.split(",");
  let headword = first;
  let reading = "";
  if (headwords) {
    headwords.split(",").forEach((written, i) => {
      headword = headword.slice(0, decodeNumber(written, 0)) + written.slice(1);
      const read = readingList[i]!;
      if (read.startsWith(WHOLE)) reading = read.slice(1);
      else if (read !== SAME) reading = read + okurigana(headword);
      const [left, right] = dictionary.pairs[decodeNumber(pairs, i)]!;
      const entry = { headword, reading, left, right, cost: decodeNumber(costs, i) };
      const same = found.get(headword.slice(1));
      if (same) same.push(entry);
      else found.set(headword.slice(1), [entry]);
    });
  }
  dictionary.entries.set(first, found);
  return found;
}

interface Node {
  entry: Entry;
  total: number;
  previous: Node | null;
}

/** その位置から始まる、辞書にない言葉の候補。かなはそのまま読み、ほかの文字は読まずに残す */
function unknownEntries(text: string, at: number, id: number): Entry[] {
  const create = (length: number, cost: number): Entry => {
    const headword = text.slice(at, at + length);
    return { headword, reading: headword, left: id, right: id, cost };
  };
  if (!KANA.test(text[at]!)) return [create(1, UNKNOWN_OTHER)];
  let length = 1;
  if (KATAKANA.test(text[at]!)) while (KATAKANA.test(text[at + length] ?? "")) length++;
  return Array.from({ length }, (_, i) => create(i + 1, UNKNOWN_KANA + UNKNOWN_KANA_LENGTH * (i + 1)));
}

/** 文を言葉に分ける */
export function segment(dictionary: ReadingDictionary, text: string): Entry[] {
  const { connections, roles, unknown } = dictionary;
  const best = (nodes: Node[], left: number): [Node, number] => {
    let previous = nodes[0]!;
    let total = Infinity;
    for (const node of nodes) {
      const sum = node.total + connections[node.entry.right * roles.length + left]!;
      if (sum < total) [previous, total] = [node, sum];
    }
    return [previous, total];
  };

  // 文の始めと終わりは、品詞 0 とつなぐ
  const edge: Entry = { headword: "", reading: "", left: 0, right: 0, cost: 0 };
  const endingAt: Node[][] = Array.from({ length: text.length + 1 }, () => []);
  endingAt[0]!.push({ entry: edge, total: 0, previous: null });
  for (let at = 0; at < text.length; at++) {
    const nodes = endingAt[at]!;
    if (nodes.length === 0) continue;
    const candidates = unknownEntries(text, at, unknown);
    const entries = entriesFrom(dictionary, text[at]!);
    for (let end = at + 1; end <= Math.min(at + MAX_LENGTH, text.length); end++) {
      candidates.push(...(entries.get(text.slice(at + 1, end)) ?? []));
    }
    for (const entry of candidates) {
      const [previous, total] = best(nodes, entry.left);
      endingAt[at + entry.headword.length]!.push({ entry, total: total + entry.cost, previous });
    }
  }

  const found: Entry[] = [];
  let node: Node | null = best(endingAt[text.length]!, 0)[0];
  for (; node?.previous; node = node.previous) found.push(node.entry);
  return found.reverse();
}

/** 前の言葉と続けて読むか。続けないときは、間に切れ目を入れる */
function isAttached(before: Role, next: Role): boolean {
  if (next === "p" || before === "x") return true;
  if (next === "s") return !"pei".includes(before);
  if (next === "n" || next === "v") return before === "n" || before === "s";
  // 「食べすぎる」「眠ってる」は続け、「眠っている」は「て」の後で切る
  return (next === "h" || next === "i") && before !== "p";
}

const DIGITS = "〇一二三四五六七八九";

/** 4けたまでの数字を漢数字に直す。例: 12 → 十二 */
function toKanjiNumber(digits: string): string {
  if (digits.length > 4 || /^0/.test(digits)) return [...digits].map((d) => DIGITS[Number(d)]).join("");
  return [...digits]
    .map((digit, i) => {
      const unit = ["", "十", "百", "千"][digits.length - 1 - i]!;
      if (digit === "0") return "";
      return digit === "1" && unit ? unit : DIGITS[Number(digit)] + unit;
    })
    .join("");
}

/**
 * 読みを返す。切れ目には空白が入る。
 * 英字など、読めない文字はそのまま残す。
 */
export function toReading(dictionary: ReadingDictionary, text: string): string {
  const role = (id: number) => dictionary.roles[id] as Role;
  return text
    .normalize("NFKC")
    .replace(/[0-9]+/g, toKanjiNumber)
    .split(SEPARATORS)
    .filter(Boolean)
    .map((part) =>
      segment(dictionary, part)
        .map((entry, i, all) => {
          const before = all[i - 1];
          const attached = !before || isAttached(role(before.right), role(entry.left));
          return (attached ? "" : " ") + entry.reading;
        })
        .join(""),
    )
    .join(" ");
}

/** a を b に変えた範囲。前後の同じ部分を除く */
function changedRange(a: string, b: string): { start: number; end: number; text: string } {
  const shorter = Math.min(a.length, b.length);
  let start = 0;
  while (start < shorter && a[start] === b[start]) start++;
  let tail = 0;
  while (tail < shorter - start && a.at(-1 - tail) === b.at(-1 - tail)) tail++;
  return { start, end: a.length - tail, text: b.slice(start, b.length - tail) };
}

/**
 * 文を書き換えたとき、手で直した読みを残したまま、書き換えた所の読みだけを差し替える。
 *
 * before と after は、書き換える前と後の文に自動で付けた読み。
 * 直した所ごと消えたときは after を、直した所と重なって決められないときは null を返す。
 */
export function rebaseReading(before: string, after: string, edited: string): string | null {
  const mine = changedRange(before, edited);
  const theirs = changedRange(before, after);
  if (mine.end <= theirs.start) {
    return edited.slice(0, edited.length - (before.length - theirs.start)) + theirs.text + before.slice(theirs.end);
  }
  if (theirs.end <= mine.start) {
    return before.slice(0, theirs.start) + theirs.text + edited.slice(theirs.end);
  }
  return theirs.start <= mine.start && mine.end <= theirs.end ? after : null;
}
