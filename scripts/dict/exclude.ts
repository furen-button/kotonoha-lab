/**
 * 除外リストを編集する。語は標準入力から、空白か改行で区切って渡す。
 *
 *   npm run dict:exclude -- add part < 語のファイル
 *   npm run dict:exclude -- remove word
 *
 * 変えたあとは npm run dict:build で辞書を作り直す。
 */
import { readFileSync } from "node:fs";
import { addTerms, KINDS, loadExclusion, removeTerms, saveExclusion, type Kind } from "./exclusion.ts";

const [action, kind] = process.argv.slice(2);
if ((action !== "add" && action !== "remove") || !KINDS.includes(kind as Kind)) {
  console.error(`使い方: npm run dict:exclude -- <add|remove> <${KINDS.join("|")}>`);
  process.exit(1);
}

const terms = readFileSync(0, "utf8").split(/\s+/).filter((t) => t !== "");
const before = loadExclusion();
const after = (action === "add" ? addTerms : removeTerms)(before, kind as Kind, terms);
saveExclusion(after);
console.log(`${kind}: ${before[kind as Kind].length}件 → ${after[kind as Kind].length}件`);
