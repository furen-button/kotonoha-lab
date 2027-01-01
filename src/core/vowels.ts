import { toKatakana } from "./kana.ts";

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

export interface Mora {
  /** カタカナ。「キャ」のように小さいかなを含むことがある */
  kana: string;
  /** 母音は a i u e o、「ン」は n、「ッ」は q */
  sound: string;
}

/**
 * 読みを1音ずつに分ける。
 *
 * - 「ャ」などの小さいかなは、前のかなと合わせて1音
 * - 「ー」は前の母音をのばす
 * - 「コウ」は「コオ」、「ケイ」は「ケエ」と同じ音とみなす
 *
 * かな以外の文字を含むときは null を返す。
 */
export function toMoras(reading: string): Mora[] | null {
  const moras: Mora[] = [];
  for (const kana of toKatakana(reading)) {
    const previous = moras.at(-1);
    if (kana === "ー") {
      if (previous === undefined) return null;
      moras.push({ kana, sound: previous.sound });
      continue;
    }
    const sound = SOUND_OF.get(kana);
    if (sound === undefined) return null;
    if (SMALL_KANA.has(kana) && previous !== undefined) {
      moras[moras.length - 1] = { kana: previous.kana + kana, sound };
    } else {
      const lengthens =
        (kana === "ウ" && previous?.sound === "o") || (kana === "イ" && previous?.sound === "e");
      moras.push({ kana, sound: lengthens ? previous!.sound : sound });
    }
  }
  return moras;
}

/** 読みを、1音を1文字で表した並びに直す。韻の判定に使う。分け方は toMoras と同じ */
export function toVowels(reading: string): string | null {
  return toMoras(reading)?.map((mora) => mora.sound).join("") ?? null;
}
