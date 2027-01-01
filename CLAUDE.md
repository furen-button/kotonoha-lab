# CLAUDE.md

日本語の韻、575、俳句、命名、ミーニングを、遊んだり検索したりするウェブサイト。

## 現状

サイトの土台だけがある。最初に作る遊びは韻の検索で、辞書と検索画面はこれから作る。

## コマンド

- `npm run dev`: 開発サーバー
- `npm test`: 単体テスト(Vitest)
- `npm run build`: 型チェックとビルド
- `npm run test:e2e`: 画面のテスト(Playwright)。ビルド結果を使うので、先に `npm run build` を実行する。初回は `npx playwright install chromium` も必要。別の Chromium を使うときは `CHROMIUM_PATH` で指定する

## フォルダ構成

- `src/`: 画面。フレームワークは使わない
- `src/core/`: 音の変換と韻の判定。画面と辞書の加工で共用するので、DOM や Node の機能に依存させない
- `tests/e2e/`: Playwright のテスト
- `.github/workflows/ci.yml`: PR でテストし、main に入ると GitHub Pages に公開する

## 方針

- スマホ優先。読み込みの軽さを重視する。
- 性的・差別的・暴力的な言葉は、候補に出さない。利用者自身の入力は制限しない。
- 除外リストはハッシュ化して持つ。平文のリストや除外する語を、コード、テスト、コミットメッセージに書かない。
- 辞書の土台は SudachiDict の small 版。元データはコミットしない。完成した辞書には Apache License 2.0 の全文と UniDic の著作権表示を添える。

## Git

- 秘密情報（`.env`、トークン、鍵）と個人用の設定（`.claude/settings.local.json` など）はコミットしない。
- push、PR の作成、マージは、それぞれ頼まれたときだけ行う。
