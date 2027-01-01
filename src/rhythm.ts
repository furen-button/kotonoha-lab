import "./base.css";
import "./rhythm.css";
import {
  findPattern,
  findRepeats,
  isNearLength,
  parseLine,
  rhymeLength,
  type Line,
} from "./core/rhythm.ts";
import { rebaseReading, toReading, type ReadingDictionary } from "./core/reading.ts";
import { loadReadingDictionary } from "./load.ts";
import { SAMPLES, type Mode, type Row } from "./samples.ts";

const STORAGE_KEY = "kotonoha:rhythm";
/** 自分で書く文の名前。ほかは SAMPLES の名前を使う */
const MINE = "mine";
const MODES: [Mode, string][] = [
  ["next", "となりの行"],
  ["alternate", "1行おき"],
  ["575", "575の型"],
  ["57577", "57577の型"],
];
const VIEWS = { length: "長さ", cut: "区切り", pattern: "型", sound: "響き" };
type View = keyof typeof VIEWS;

/** 1音の幅(px)。短い行ばかりでも広げすぎず、狭すぎるときはかなを省く */
const MAX_CELL = 34;
const MIN_CELL_WITH_KANA = 15;
const MIN_COLUMNS = 12;
/** 行末の韻として色を付ける、最大の音数 */
const MAX_RHYME_MARK = 3;

interface Doc {
  mode: Mode;
  rows: Row[];
}

interface State {
  doc: string;
  /** null は4つとも表示 */
  view: View | null;
  docs: Record<string, Doc>;
}

/** 1行を表示するための、判定の結果 */
interface Result {
  line: Line | null;
  /** 575などの型で決まっている音数 */
  target: number | null;
  /** 比べる行との音数の差 */
  difference: number | null;
  pattern: [number, number] | null;
  sharedCuts: Set<number>;
  rhyme: number;
  repeats: Set<string>;
}

interface Analysis {
  results: Result[];
  fixed: number[] | null;
  pairs: number;
  nearPairs: number;
  cutPairs: number;
  rhymePairs: number;
  repeats: Set<string>;
}

function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`#${id} がありません`);
  return found as T;
}

function create<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  text = "",
): HTMLElementTagNameMap[K] {
  const created = document.createElement(tag);
  if (className) created.className = className;
  created.textContent = text;
  return created;
}

const docs = element("docs");
const lines = element("lines");
const modes = element("modes");
const views = element("views");
const undo = element("undo");
const copy = element("copy");

const state = loadState();
/** 変換の途中の行。「あおいs」のような、打ちかけのローマ字を無視する */
let composing: number | null = null;
/** 変換を始める前の行。変換が終わってから、手で直した読みを文の変化に合わせる */
let beforeComposing: { index: number; text: string } | null = null;

let dictionary: ReadingDictionary | null = null;
let loading: "idle" | "loading" | "failed" = "idle";
/** 一度付けた読み。1文字打つたびに全部の行を読み直さないようにする */
const autoReadings = new Map<string, string>();
const MAX_AUTO_READINGS = 500;
/** 辞書が届く前に書き換えた行の、元の文。届いてから、手で直した読みを文の変化に合わせる */
const waiting = new Map<Row, string>();
let removed: { doc: string; index: number; row: Row } | null = null;

function isDoc(value: unknown): value is Doc {
  const doc = value as Doc | null;
  return (
    MODES.some(([mode]) => mode === doc?.mode) &&
    Array.isArray(doc?.rows) &&
    doc.rows.length > 0 &&
    doc.rows.every((row) => Array.isArray(row) && row.length === 2 && row.every((t) => typeof t === "string"))
  );
}

// 保存を使えない設定のブラウザや、壊れた保存データでも、書けるようにする
function loadState(): State {
  const initial: State = { doc: "yashi", view: null, docs: {} };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<State> | null;
    for (const key of [MINE, ...Object.keys(SAMPLES)]) {
      const doc = saved?.docs?.[key];
      if (isDoc(doc)) initial.docs[key] = doc;
      if (saved?.doc === key) initial.doc = key;
    }
    if (saved?.view && Object.hasOwn(VIEWS, saved.view)) initial.view = saved.view;
  } catch {
    // はじめの状態で開く
  }
  return initial;
}

function saveState(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 次に開いたときに書いた文が残らないだけなので、何もしない
  }
}

function currentDoc(): Doc {
  return (state.docs[state.doc] ??= createDoc(state.doc));
}

function createDoc(key: string): Doc {
  const sample = SAMPLES[key];
  return sample
    ? { mode: sample.mode, rows: sample.rows.map((row): Row => [...row]) }
    : { mode: "next", rows: [["", ""]] };
}

function textToRead(index: number): string {
  const text = currentDoc().rows[index]?.[0] ?? "";
  return index === composing ? text.replace(/[a-zａ-ｚ]+$/i, "") : text;
}

/** 漢字などを含み、読みの欄が要る行か */
function needsReading(index: number): boolean {
  return parseLine(textToRead(index)) === null;
}

/** 自動で付ける読み。辞書がまだないときは空 */
function autoReading(text: string): string {
  if (!dictionary) return "";
  let reading = autoReadings.get(text);
  if (reading === undefined) {
    if (autoReadings.size >= MAX_AUTO_READINGS) autoReadings.clear();
    reading = toReading(dictionary, text);
    autoReadings.set(text, reading);
  }
  return reading;
}

/** 手で直した読みがあればそれを、なければ自動で付けた読みを返す */
function readingOf(index: number): string {
  return currentDoc().rows[index]?.[1] || autoReading(textToRead(index));
}

/** 読みの要る行が初めて出てきたときに、辞書を読み込む */
function loadDictionaryIfNeeded(): void {
  const isNeeded = currentDoc().rows.some((row, i) => needsReading(i) && (!row[1] || waiting.has(row)));
  if (dictionary || loading !== "idle" || !isNeeded) return;
  loading = "loading";
  loadReadingDictionary()
    .then((loaded) => {
      dictionary = loaded;
      loading = "idle";
      for (const [row, before] of waiting) rewrite(row, before, row[0]);
      waiting.clear();
    })
    .catch(() => {
      loading = "failed";
    })
    .finally(update);
}

/** 文を書き換える。手で直した読みは残し、書き換えた所の読みだけを差し替える */
function rewrite(row: Row, before: string, after: string): void {
  row[0] = after;
  if (!row[1] || before === after) return;
  if (!dictionary) {
    if (!waiting.has(row)) waiting.set(row, before);
    return;
  }
  const auto = autoReading(after);
  const reading = rebaseReading(autoReading(before), auto, row[1]) ?? row[1];
  row[1] = reading === auto ? "" : reading;
}

function readRow(index: number): Line | null {
  const line = parseLine(needsReading(index) ? readingOf(index) : textToRead(index));
  return line?.moras.length ? line : null;
}

function analyse(): Analysis {
  const { mode, rows } = currentDoc();
  const fixed = mode === "575" || mode === "57577" ? [...mode].map(Number) : null;
  const results = rows.map((_, i): Result => {
    const line = readRow(i);
    return {
      line,
      target: fixed?.[i] ?? null,
      difference: null,
      pattern: line && !fixed ? findPattern(line) : null,
      sharedCuts: new Set(),
      rhyme: 0,
      repeats: new Set(),
    };
  });
  const analysis: Analysis = {
    results, fixed, pairs: 0, nearPairs: 0, cutPairs: 0, rhymePairs: 0, repeats: new Set(),
  };

  const step = mode === "alternate" ? 2 : 1;
  results.slice(step).forEach((second, i) => {
    const first = results[i];
    if (!first?.line || !second.line) return;
    const [a, b] = [first.line, second.line];
    analysis.pairs++;
    second.difference = b.moras.length - a.moras.length;
    if (isNearLength(a, b)) analysis.nearPairs++;

    // 575などは行ごとに長さが違うので、切れ目の位置は比べない
    const cuts = fixed ? [] : a.cuts.filter((cut) => b.cuts.includes(cut));
    if (cuts.length) analysis.cutPairs++;
    const rhyme = rhymeLength(a, b);
    if (rhyme) analysis.rhymePairs++;
    const repeats = findRepeats(a, b);
    for (const word of repeats) analysis.repeats.add(word);
    for (const result of [first, second]) {
      for (const cut of cuts) result.sharedCuts.add(cut);
      for (const word of repeats) result.repeats.add(word);
      result.rhyme = Math.max(result.rhyme, Math.min(rhyme, MAX_RHYME_MARK));
    }
  });
  return analysis;
}

function summarize({ results, fixed, pairs, ...found }: Analysis): Record<View, string> {
  const written = results.flatMap((r) => (r.line ? [{ ...r, line: r.line }] : []));
  if (written.length === 0) {
    const text = "書くと、ここに結果が出ます。";
    return { length: text, cut: text, pattern: text, sound: text };
  }
  const notYet = "2行書くと、比べた結果が出ます。";
  const ofPairs = (count: number) => `${pairs}組のうち${count}組`;

  const sounds: string[] = [];
  if (found.rhymePairs) sounds.push(`行末の韻が${found.rhymePairs}組。`);
  if (found.repeats.size) sounds.push(`繰り返しは「${[...found.repeats].join("」「")}」。`);
  const sound = pairs ? sounds.join("") || "行末の韻や、同じ言葉の繰り返しはありません。" : notYet;

  if (fixed) {
    const fits = written.filter((r) => r.line.moras.length === r.target).length;
    const phrases = written.map((r) => r.line.phrases.map((p) => p.end - p.start).join("+"));
    return {
      length: `${written.map((r) => r.line.moras.length).join("・")}音です。`,
      cut: `${phrases.join("、")}に切れています。`,
      pattern: `${fixed.length}行のうち${fits}行が、型の音数とぴったりです。`,
      sound,
    };
  }

  const patterns = new Map<string, number>();
  for (const { pattern } of written) {
    if (pattern) patterns.set(pattern.join("+"), (patterns.get(pattern.join("+")) ?? 0) + 1);
  }
  const counts = [...patterns].map(([name, count]) => `${name}が${count}行`).join("、");
  return {
    length: pairs ? `${ofPairs(found.nearPairs)}が、1音の差までにそろっています。` : notYet,
    cut: pairs ? `${ofPairs(found.cutPairs)}に、同じ位置の切れ目があります。` : notYet,
    pattern: counts ? `${written.length}行のうち、${counts}です。` : "7+5や5+7に近い行はありません。",
    sound,
  };
}

function describeLength(result: Result, length: number): string {
  if (result.target !== null) {
    const extra = length - result.target;
    if (extra === 0) return "ぴったり";
    return extra > 0 ? `${extra}音多い` : `${-extra}音少ない`;
  }
  if (result.difference === null) return "";
  if (result.difference === 0) return "同じ";
  return result.difference > 0 ? `+${result.difference}` : `−${-result.difference}`;
}

function createCell(kana: string, classes: Record<string, boolean>): HTMLElement {
  const cell = create("div", "mora");
  for (const [name, on] of Object.entries(classes)) cell.classList.toggle(name, on);
  cell.append(create("span", "", kana));
  return cell;
}

function createStrip(result: Result, line: Line, shows: (view: View) => boolean): HTMLElement {
  const length = line.moras.length;
  const target = shows("length") || shows("pattern") ? result.target : null;
  const repeated = line.phrases.filter((p) => result.repeats.has(p.text));
  const strip = create("div", "strip");
  strip.append(
    ...line.moras.map(({ kana }, i) =>
      createCell(kana, {
        wide: kana.length > 1,
        repeat: shows("sound") && repeated.some((p) => p.start <= i && i < p.end),
        rhyme: shows("sound") && i >= length - result.rhyme,
        over: target !== null && i >= target,
      }),
    ),
    ...Array.from({ length: Math.max(0, (target ?? 0) - length) }, () => createCell("", { missing: true })),
    ...line.cuts.map((at) => {
      const cut = create("div", "cut");
      cut.classList.toggle("shared", shows("cut") && result.sharedCuts.has(at));
      cut.style.setProperty("--at", String(at));
      return cut;
    }),
  );
  return strip;
}

/** 音数を出せない理由 */
function describeMissing(index: number): string {
  if (readingOf(index).trim()) return "読みは、ひらがなかカタカナだけで入れてください。";
  if (loading === "loading") return "読みを付けています。";
  return "読みを付けられませんでした。読みを入れると、音数と切れ目が出ます。";
}

function drawReading(item: Element, index: number): void {
  const input = item.querySelector<HTMLInputElement>(".yomi")!;
  const auto = autoReading(textToRead(index));
  const isAuto = auto !== "" && !currentDoc().rows[index]?.[1];
  input.parentElement!.hidden = !needsReading(index);
  input.placeholder = auto || "よみを かなで";
  // 打っている途中の欄は書き換えない。全部消したときは、自動の読みを薄く見せておく
  if (input !== document.activeElement) input.value = readingOf(index);
  item.querySelector<HTMLElement>(".auto")!.hidden = !isAuto;
  input.setAttribute("aria-label", `${index + 1}行目の読み${isAuto ? "（自動）" : ""}`);
}

function drawRow(item: Element, index: number, result: Result): void {
  const shows = (view: View) => state.view === null || state.view === view;
  const { line } = result;
  drawReading(item, index);

  const count = item.querySelector(".count")!;
  const drawing = item.querySelector(".drawing")!;
  count.replaceChildren();
  drawing.replaceChildren();
  if (!line) {
    if (!needsReading(index)) return;
    drawing.append(create("p", "note", describeMissing(index)));
    return;
  }

  count.append(`${line.moras.length}音`);
  const detail = shows("length") ? describeLength(result, line.moras.length) : "";
  if (detail) count.append(create("small", "", detail));

  drawing.append(createStrip(result, line, shows));
  if (shows("pattern") && result.pattern) {
    const pattern = create("div", "pattern");
    for (const size of result.pattern) {
      const part = create("span", "", String(size));
      part.style.setProperty("--size", String(size));
      pattern.append(part);
    }
    drawing.append(pattern);
  }
}

/** 入力欄はそのままにして、判定の結果だけを描き直す */
function update(): void {
  loadDictionaryIfNeeded();
  const analysis = analyse();
  const columns = Math.max(
    MIN_COLUMNS,
    ...analysis.results.map((r) => Math.max(r.line?.moras.length ?? 0, r.target ?? 0)),
  );
  const cell = Math.min(MAX_CELL, lines.clientWidth / columns);
  lines.style.setProperty("--cell", `${cell}px`);
  lines.classList.toggle("tiny", cell < MIN_CELL_WITH_KANA);
  analysis.results.forEach((result, i) => drawRow(lines.children[i]!, i, result));

  const summary = summarize(analysis);
  for (const button of views.querySelectorAll("button")) {
    const view = button.dataset.view as View;
    button.setAttribute("aria-pressed", String(view === state.view));
    button.querySelector("span")!.textContent = summary[view];
  }
  element("hint").textContent = state.view
    ? "もう一度押すと、4つとも表示に戻ります。"
    : "押すと、その見方だけを表示します。";
  saveState();
}

function createInput(className: string, value: string, label: string): HTMLInputElement {
  const input = create("input", className);
  input.type = "text";
  input.value = value;
  input.autocomplete = "off";
  input.autocapitalize = "off";
  input.spellcheck = false;
  input.enterKeyHint = "enter";
  input.setAttribute("aria-label", label);
  return input;
}

function createRow([text, reading]: Row, index: number): HTMLLIElement {
  const name = `${index + 1}行目`;
  const textInput = createInput("text", text, name);
  if (state.doc === MINE && index === 0) textInput.placeholder = "ここに書く";
  const readingInput = createInput("yomi", reading, `${name}の読み`);
  const remove = create("button", "remove", "×");
  remove.type = "button";
  remove.setAttribute("aria-label", `${name}を消す`);

  const top = create("div", "top");
  top.append(textInput, create("span", "count"), remove);
  const item = create("li");
  const readingRow = create("div", "reading");
  readingRow.append(readingInput, create("span", "auto", "自動"));
  item.append(top, readingRow, create("div", "drawing"));
  return item;
}

/** 行の数や順番が変わったときに、入力欄から作り直す */
function buildRows(): void {
  composing = null;
  beforeComposing = null;
  undo.hidden = removed?.doc !== state.doc;
  lines.replaceChildren(...currentDoc().rows.map(createRow));
  update();
}

function inputAt(index: number, className: "text" | "yomi" = "text"): HTMLInputElement | null {
  return lines.children[index]?.querySelector<HTMLInputElement>(`.${className}`) ?? null;
}

function focusRow(index: number, caret = 0): void {
  const input = inputAt(index);
  input?.focus();
  input?.setSelectionRange(caret, caret);
}

function createTab(label: string, pressed: boolean, select: () => void): HTMLButtonElement {
  const button = create("button", "", label);
  button.type = "button";
  button.setAttribute("aria-pressed", String(pressed));
  button.addEventListener("click", () => {
    const parent = button.parentElement;
    select();
    buildTabs();
    buildRows();
    parent?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
  });
  return button;
}

function buildTabs(): void {
  const names = [[MINE, "自分で書く"], ...Object.entries(SAMPLES).map(([key, s]) => [key, s.name])];
  docs.replaceChildren(
    ...names.map(([key = MINE, name = ""]) =>
      createTab(name, key === state.doc, () => {
        state.doc = key;
      }),
    ),
  );
  modes.replaceChildren(
    ...MODES.map(([mode, name]) =>
      createTab(name, mode === currentDoc().mode, () => {
        const doc = currentDoc();
        doc.mode = mode;
        const needed = mode === "575" || mode === "57577" ? mode.length : 0;
        while (doc.rows.length < needed) doc.rows.push(["", ""]);
      }),
    ),
  );
  const sample = SAMPLES[state.doc];
  element("reset").hidden = !sample;
  element("source").textContent = sample
    ? `例文: ${sample.source}。読みと切れ目は補いました。`
    : "書いた文は、このブラウザの中だけに保存します。";
}

function rowIndex(target: EventTarget | null): number {
  const item = target instanceof Element ? target.closest("li") : null;
  return item ? [...lines.children].indexOf(item) : -1;
}

function addRow(index: number, row: Row = ["", ""]): void {
  currentDoc().rows.splice(index, 0, row);
  buildRows();
  focusRow(index);
}

lines.addEventListener("input", (event) => {
  const input = event.target as HTMLInputElement;
  const index = rowIndex(input);
  const row = currentDoc().rows[index];
  if (!row) return;
  const isText = input.classList.contains("text");
  if (loading === "failed") loading = "idle"; // 書き続けたら、もう一度読み込んでみる
  composing = isText && (event as InputEvent).isComposing ? index : null;
  if (!isText) {
    row[1] = input.value === autoReading(textToRead(index)) ? "" : input.value;
  } else if (composing !== null) {
    beforeComposing ??= { index, text: row[0] };
    row[0] = input.value;
  } else {
    settleRow(index, input.value);
  }
  update();
});
lines.addEventListener("compositionend", (event) => {
  composing = null;
  const input = event.target as HTMLInputElement;
  if (input.classList.contains("text")) settleRow(rowIndex(input), input.value);
  update();
});
// 読みの欄から離れたら、消したままの欄に自動の読みを戻す
lines.addEventListener("focusout", (event) => {
  const input = event.target as HTMLElement;
  if (input.classList.contains("yomi")) setTimeout(update);
});

/** 書き終わった文を行に入れる */
function settleRow(index: number, text: string): void {
  const row = currentDoc().rows[index];
  if (!row) return;
  rewrite(row, beforeComposing?.index === index ? beforeComposing.text : row[0], text);
  beforeComposing = null;
}

lines.addEventListener("keydown", (event) => {
  // 変換を確定する Enter では、行を分けない。keyCode は isComposing が外れて届く Safari 向け
  if (event.isComposing || event.keyCode === 229) return;
  if (!(event.target instanceof HTMLInputElement)) return;
  const input = event.target;
  const index = rowIndex(input);
  const { rows } = currentDoc();
  const row = rows[index];
  if (!row) return;
  const isText = input.classList.contains("text");
  const caret = input.selectionStart ?? 0;

  if (event.key === "Enter") {
    event.preventDefault();
    if (!isText) addRow(index + 1);
    else if (caret < input.value.length) {
      const [text, reading] = row;
      const next: Row = ["", reading];
      rewrite(next, text, input.value.slice(input.selectionEnd ?? caret));
      rewrite(row, text, input.value.slice(0, caret));
      addRow(index + 1, next);
    } else if (loading === "failed" && needsReading(index) && !row[1]) inputAt(index, "yomi")?.focus();
    else addRow(index + 1);
  } else if (event.key === "Backspace" && isText && index > 0 && caret === 0 && input.selectionEnd === 0) {
    event.preventDefault();
    const before = rows[index - 1]!;
    const end = before[0].length;
    // どちらかを手で直していたら、その読みを残す
    const reading =
      before[1] || row[1] ? [readingOf(index - 1), readingOf(index)].filter(Boolean).join(" ") : "";
    rows.splice(index - 1, 2, [before[0] + row[0], reading]);
    buildRows();
    focusRow(index - 1, end);
  } else if (isText && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
    const next = inputAt(index + (event.key === "ArrowUp" ? -1 : 1));
    if (!next) return;
    event.preventDefault();
    next.focus();
  }
});

lines.addEventListener("paste", (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || !input.classList.contains("text")) return;
  const texts = (event.clipboardData?.getData("text") ?? "")
    .split(/\r?\n/)
    .map((text) => text.trim())
    .filter(Boolean);
  const index = rowIndex(input);
  const row = currentDoc().rows[index];
  if (texts.length < 2 || !row) return;
  event.preventDefault();

  const last = texts.length - 1;
  const caret = texts[last]!.length;
  texts[0] = input.value.slice(0, input.selectionStart ?? 0) + texts[0];
  texts[last] += input.value.slice(input.selectionEnd ?? 0);
  rewrite(row, row[0], texts[0]);
  currentDoc().rows.splice(index + 1, 0, ...texts.slice(1).map((text): Row => [text, ""]));
  buildRows();
  focusRow(index + last, caret);
});

// Safari ではボタンを押すと入力欄からフォーカスが外れ、行を消すボタンが先に隠れてしまう
lines.addEventListener("mousedown", (event) => {
  if (event.target instanceof Element && event.target.closest(".remove")) event.preventDefault();
});
lines.addEventListener("click", (event) => {
  if (!(event.target instanceof Element) || !event.target.closest(".remove")) return;
  const index = rowIndex(event.target);
  const [row] = currentDoc().rows.splice(index, 1);
  if (!row) return;
  removed = row.some(Boolean) ? { doc: state.doc, index, row } : null;
  buildRows();
  const next = Math.max(0, index - 1);
  focusRow(next, inputAt(next)?.value.length);
});
undo.addEventListener("click", () => {
  if (!removed) return;
  const { index, row } = removed;
  removed = null;
  currentDoc().rows.splice(index, 0, row);
  buildRows();
  focusRow(index, row[0].length);
});

element("add").addEventListener("click", () => addRow(currentDoc().rows.length));
element("reset").addEventListener("click", () => {
  removed = null;
  delete state.docs[state.doc];
  buildTabs();
  buildRows();
});
copy.addEventListener("click", async () => {
  let label = "コピーしました";
  try {
    await navigator.clipboard.writeText(currentDoc().rows.map(([text]) => text).join("\n"));
  } catch {
    label = "コピーできません";
  }
  copy.textContent = label;
  setTimeout(() => {
    copy.textContent = "文をコピー";
  }, 2000);
});

for (const [view, name] of Object.entries(VIEWS)) {
  const button = create("button");
  button.type = "button";
  button.dataset.view = view;
  button.append(create("b", "", name), create("span"));
  button.addEventListener("click", () => {
    state.view = state.view === view ? null : (view as View);
    update();
  });
  views.append(button);
}

buildTabs();
buildRows();

let width = lines.clientWidth;
new ResizeObserver(() => {
  if (lines.clientWidth === width) return;
  width = lines.clientWidth;
  update();
}).observe(lines);
