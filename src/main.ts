import "./base.css";
import "./style.css";
import { PARTS_OF_SPEECH, shardKey, type Word } from "./core/dict.ts";
import { findRhymes, MIN_ENDING, normalizeInput, type RhymeResult } from "./core/rhyme.ts";
import { toVowels } from "./core/vowels.ts";
import { loadShard } from "./load.ts";

const SOUND_LABELS: Record<string, string> = {
  a: "ア", i: "イ", u: "ウ", e: "エ", o: "オ", n: "ン", q: "ッ",
};
const FIRST_PAGE = 40;
const NEXT_PAGE = 80;
const VIEW_KEY = "kotonoha:view";

type View = "list" | "tile";

function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`#${id} がありません`);
  return found as T;
}

const query = element<HTMLInputElement>("query");
const clear = element("clear");
const status = element("status");
const examples = element("examples");
const toolbar = element("toolbar");
const lengths = element("lengths");
const views = element("views");
const results = element("results");
const more = element("more");
const picked = element("picked");
const copy = element("copy");

let result: RhymeResult = { ending: "", rhymes: [] };
/** 絞り込む音数。null は絞り込みなし */
let length: number | null = null;
let shown = FIRST_PAGE;
let selected: Word | null = null;
let view: View = loadView();
/** 読み込み中に次の入力があったとき、古い結果を捨てるための番号 */
let latest = 0;

// 保存を使えない設定のブラウザでも、検索は動くようにする
function loadView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === "tile" ? "tile" : "list";
  } catch {
    return "list";
  }
}

function saveView(): void {
  try {
    localStorage.setItem(VIEW_KEY, view);
  } catch {
    // 次に開いたときに一覧へ戻るだけなので、何もしない
  }
}

async function search(composing = false): Promise<void> {
  const id = ++latest;
  let input = normalizeInput(query.value);
  // ローマ字で変換している途中の「さk」は、「さ」として探す
  if (composing) input = input.replace(/[a-z]+$/i, "");
  clear.hidden = query.value === "";
  examples.hidden = query.value !== "";

  const vowels = toVowels(input);
  if (!vowels || vowels.length < MIN_ENDING) {
    showResult({ ending: "", rhymes: [] });
    if (input === "") status.textContent = "ひらがなかカタカナで、言葉を入れてください。";
    else if (!vowels) status.textContent = "ひらがなかカタカナだけで入れてください。";
    else status.textContent = "2音以上の言葉を入れてください。";
    return;
  }

  try {
    const words = await loadShard(shardKey(vowels));
    if (id !== latest) return;
    showResult(findRhymes(words, input));
    showSummary();
  } catch {
    if (id !== latest) return;
    showResult({ ending: "", rhymes: [] });
    status.textContent = "辞書を読み込めませんでした。通信を確認して、もう一度入れてください。";
  }
}

function showResult(next: RhymeResult): void {
  result = next;
  length = null;
  shown = FIRST_PAGE;
  select(null);
  render();
}

function showSummary(): void {
  const sounds = [...result.ending].map((sound) => {
    const b = document.createElement("b");
    b.className = `sound-${sound}`;
    b.textContent = SOUND_LABELS[sound] ?? "";
    return b;
  });
  const count = result.rhymes.length;
  status.replaceChildren(...sounds, count ? `で終わる言葉 ${count}語` : "で終わる言葉は見つかりませんでした。");
}

function render(): void {
  const shortest = result.ending.length;
  const longest = shortest + 2;
  const matches = result.rhymes.filter(
    (r) => length === null || (length === longest ? r.length >= longest : r.length === length),
  );

  toolbar.hidden = result.rhymes.length === 0;
  lengths.replaceChildren(
    ...[null, shortest, shortest + 1, longest].map((n) => {
      const label = n === null ? "すべて" : `${n}音${n === longest ? "〜" : ""}`;
      const button = createButton(label, n === length);
      button.addEventListener("click", () => {
        length = n;
        shown = FIRST_PAGE;
        render();
        lengths.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
      });
      return button;
    }),
  );
  for (const button of views.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button.dataset.view === view));
  }

  results.className = view;
  results.replaceChildren(...matches.slice(0, shown).map((r) => createItem(r.word)));

  const rest = matches.slice(shown);
  more.hidden = rest.length === 0;
  more.textContent = rest.some((r) => r.word.familiar)
    ? "もっと見る"
    : `あまり見かけない言葉も見る(残り${rest.length}語)`;
}

function createButton(label: string, pressed: boolean): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.setAttribute("aria-pressed", String(pressed));
  return button;
}

function createItem(word: Word): HTMLLIElement {
  const button = createButton("", word === selected);
  for (const key of ["headword", "reading"] as const) {
    const span = document.createElement("span");
    span.className = key;
    span.textContent = word[key];
    button.append(span);
  }
  button.addEventListener("click", () => {
    results.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-pressed", "true");
    select(word);
  });
  const item = document.createElement("li");
  item.append(button);
  return item;
}

function select(word: Word | null): void {
  selected = word;
  picked.hidden = word === null;
  copy.textContent = "コピー";
  if (!word) return;
  element("picked-word").textContent = word.headword;
  element("picked-info").textContent = `${word.reading} ・ ${PARTS_OF_SPEECH[word.pos]}`;
}

function searchFor(text: string): void {
  query.value = text;
  void search();
  window.scrollTo(0, 0);
}

query.addEventListener("input", (event) => void search((event as InputEvent).isComposing));
query.addEventListener("compositionend", () => void search());
element("search").addEventListener("submit", (event) => {
  event.preventDefault();
  // スマホのキーボードを閉じて、結果を見せる
  query.blur();
});
clear.addEventListener("click", () => {
  searchFor("");
  query.focus();
});
examples.addEventListener("click", (event) => {
  if (event.target instanceof HTMLButtonElement) searchFor(event.target.textContent ?? "");
});
views.addEventListener("click", (event) => {
  if (!(event.target instanceof HTMLButtonElement)) return;
  view = event.target.dataset.view === "tile" ? "tile" : "list";
  saveView();
  render();
});
more.addEventListener("click", () => {
  const next = shown;
  shown += NEXT_PAGE;
  render();
  results.children[next]?.querySelector("button")?.focus({ preventScroll: true });
});
copy.addEventListener("click", async () => {
  const word = selected;
  if (!word) return;
  let label = "コピーしました";
  try {
    await navigator.clipboard.writeText(word.headword);
  } catch {
    label = "コピーできません";
  }
  if (word === selected) copy.textContent = label;
});
element("again").addEventListener("click", () => {
  if (selected) searchFor(selected.reading);
});

// 再読み込みでブラウザが入力を復元したときも、結果を出す
void search();
