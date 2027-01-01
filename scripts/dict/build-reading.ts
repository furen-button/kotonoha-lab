/** 元データから、読みを付けるための public/dict/reading.txt を作る */
import { writeFileSync } from "node:fs";
import { gzipSync } from "fflate";
import { createReadingDictionary } from "./reading.ts";
import { loadMozc, loadMozcConnections } from "./source.ts";

const OUTPUT = new URL("../../public/dict/reading.txt", import.meta.url);

const { idDef, dictionary } = await loadMozc();
const { text, count } = createReadingDictionary(idDef, dictionary, await loadMozcConnections());
writeFileSync(OUTPUT, text);
const size = gzipSync(Buffer.from(text)).length / 1e6;
console.log(`${count}件を書き出しました(圧縮後 ${size.toFixed(2)}MB)`);
