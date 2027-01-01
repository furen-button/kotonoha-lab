# CLAUDE.md

日本語の韻、575、俳句、命名、ミーニングを、遊んだり検索したりするウェブサイト。

## 現状

韻の検索画面と辞書、書いた文のリズムを見るエディタ（`/rhythm/`）がある。エディタは、漢字の行に読みと切れ目を自動で付ける。次は、エディタから韻を検索し、気に入った言葉を集められるようにする。

## コマンド

- `npm run dev`: 開発サーバー
- `npm test`: 単体テスト(Vitest)
- `npm run build`: 型チェックとビルド
- `npm run test:e2e`: 画面のテスト(Playwright)。ビルド結果を使うので、先に `npm run build` を実行する。初回は `npx playwright install chromium` も必要。別の Chromium を使うときは `CHROMIUM_PATH` で指定する
- `npm run dict:build`: 辞書を `public/dict/` に作り直す。元データは初回だけ `.cache/` に取得する。除いた語は `.cache/excluded.txt` で確認できる
- `npm run dict:reading`: 読みを付けるための辞書 `public/dict/reading.txt` を作り直す
- `npm run dict:exclude -- add part`: 除外リストに語を足す。語は標準入力から渡す。種類は `part`(一部に含む)、`word`(一致)、`allow`(除かない)。取り消しは `remove`

## フォルダ構成

- `index.html`、`rhythm/index.html`: 韻の検索と、リズムのエディタのページ
- `src/`: 画面。フレームワークは使わない
- `src/core/`: 音の変換、韻とリズムの判定。画面と辞書の加工で共用するので、DOM や Node の機能に依存させない
- `scripts/dict/`: 辞書の加工と除外
- `data/`: 元データの版の記録と、ハッシュ化した除外リスト
- `public/dict/`: 完成した辞書とライセンス表示。辞書は `dict:build` で作るので、手で直さない。韻の検索の辞書は、語の末尾2音ごとにファイルを分け、なじみのある順に並べている。`reading.txt` は読みを付けるためのもので、エディタで漢字を書いたときだけ読み込む
- `tests/e2e/`: Playwright のテスト
- `.github/workflows/ci.yml`: PR でテストし、main に入ると GitHub Pages に公開する

## 方針

- スマホ優先。読み込みの軽さを重視する。
- リズムは「長さ・区切り・型・響き」の4つで見る。点数はつけず、そろっている所とずれている所を見せる。
- 自動の読みは間違うことがあるので、手で直せるようにし、直した所は上書きしない。保存するのは手で直した読みだけで、空なら自動で付ける。
- 性的・差別的・暴力的な言葉は、候補に出さない。利用者自身の入力は制限しない。そのため、書いた文を読むだけの `reading.txt` は除外の対象にしない。
- 除外リストはハッシュ化して持つ。平文のリストや除外する語を、コード、テスト、コミットメッセージに書かない。
- 辞書の土台は SudachiDict の small 版。並び順と読みの自動付けには Mozc の辞書を使う。元データはコミットしない。完成した辞書には Apache License 2.0 の全文と、UniDic、Mozc、IPAdic の著作権表示を添える。
- 外のデータを使う前に、ライセンスと、生成AIに関する条件を原文で確かめる。wordfreq は、生成AIで開発するプロジェクトでの利用を認めていないので使わない。

## Git

- 秘密情報（`.env`、トークン、鍵）と個人用の設定（`.claude/settings.local.json` など）はコミットしない。
- push、PR の作成、マージは、それぞれ頼まれたときだけ行う。
