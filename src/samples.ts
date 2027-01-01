export type Mode = "next" | "alternate" | "575" | "57577";

/** 1行分の文と、その読み */
export type Row = [text: string, reading: string];

export interface Sample {
  name: string;
  source: string;
  mode: Mode;
  rows: Row[];
}

/** 著作権の切れた作品から引いた例文。読みと切れ目は補ったもの */
export const SAMPLES: Record<string, Sample> = {
  yashi: {
    name: "椰子の実",
    source: "島崎藤村「椰子の実」",
    mode: "next",
    rows: [
      ["名も知らぬ遠き島より", "なもしらぬ とおき しまより"],
      ["流れ寄る椰子の実一つ", "ながれよる やしのみ ひとつ"],
      ["故郷の岸を離れて", "ふるさとの きしを はなれて"],
      ["汝はそも波に幾月", "なれはそも なみに いくつき"],
    ],
  },
  ame: {
    name: "雨ニモマケズ",
    source: "宮沢賢治〔雨ニモマケズ〕",
    mode: "next",
    rows: [
      ["雨ニモマケズ", "アメニモ マケズ"],
      ["風ニモマケズ", "カゼニモ マケズ"],
    ],
  },
  kusamakura: {
    name: "草枕",
    source: "夏目漱石「草枕」",
    mode: "next",
    rows: [
      ["智に働けば角が立つ", "ちに はたらけば かどが たつ"],
      ["情に棹させば流される", "じょうに さおさせば ながされる"],
      ["意地を通せば窮屈だ", "いじを とおせば きゅうくつだ"],
    ],
  },
  circus: {
    name: "サーカス",
    source: "中原中也「サーカス」",
    mode: "alternate",
    rows: [
      ["幾時代かがありまして", "いくじだいかが ありまして"],
      ["茶色い戦争ありました", "ちゃいろい せんそう ありました"],
      ["幾時代かがありまして", "いくじだいかが ありまして"],
      ["冬は疾風吹きました", "ふゆは しっぷう ふきました"],
    ],
  },
  furuike: {
    name: "古池や",
    source: "松尾芭蕉の句",
    mode: "575",
    rows: [
      ["古池や", "ふるいけや"],
      ["蛙飛びこむ", "かわず とびこむ"],
      ["水の音", "みずの おと"],
    ],
  },
};
