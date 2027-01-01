const ROWS = {
  a: "アカサタナハマヤラワガザダバパァャヮ",
  i: "イキシチニヒミリヰギジヂビピィ",
  u: "ウクスツヌフムユルグズヅブプヴゥュ",
  e: "エケセテネヘメレヱゲゼデベペェ",
  o: "オコソトノホモヨロヲゴゾドボポォョ",
  n: "ン",
  q: "ッ",
} as const;

const SOUND_OF = new Map<string, string>(
  Object.entries(ROWS).flatMap(([sound, kana]) => [...kana].map((k) => [k, sound] as const)),
);

const SMALL_KANA = new Set("ァィゥェォャュョヮ");

function toKatakana(text: string): string {
  return text.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
}

/**
 * 読みを、1音を1文字で表した並びに直す。韻の判定に使う。
 *
 * - 母音は a i u e o、「ン」は n、「ッ」は q
 * - 「ャ」などの小さいかなは、前のかなと合わせて1音
 * - 「ー」は前の母音をのばす
 * - 「コウ」は「コオ」、「ケイ」は「ケエ」と同じ音とみなす
 *
 * かな以外の文字を含むときは null を返す。
 */
export function toVowels(reading: string): string | null {
  let result = "";
  for (const kana of toKatakana(reading)) {
    const previous = result.at(-1);
    if (kana === "ー") {
      if (previous === undefined) return null;
      result += previous;
      continue;
    }
    const sound = SOUND_OF.get(kana);
    if (sound === undefined) return null;
    if (SMALL_KANA.has(kana) && previous !== undefined) {
      result = result.slice(0, -1) + sound;
    } else if ((kana === "ウ" && previous === "o") || (kana === "イ" && previous === "e")) {
      result += previous;
    } else {
      result += sound;
    }
  }
  return result;
}
