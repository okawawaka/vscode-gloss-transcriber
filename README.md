# vscode-gloss-transcriber

言語学フィールドワーク向けの3行グロス（原語・グロス・自由訳）およびIPA転写エディタ。VS Code拡張機能とGitHub Pages（Web版）の2形態で提供。

- Web版（GitHub Pages）: https://okawawaka.github.io/vscode-gloss-transcriber/
- リポジトリ: https://github.com/okawawaka/vscode-gloss-transcriber

## 機能

- `.gloss.json` 形式でのデータ編集・保存
- 原語・グロス・自由訳・メモの入力（語単位の追加・削除、スペースキーでの次語移動）
- Leipzig Glossing Rules（LGR）準拠の補助
  - 略号オートコンプリート・参照パネル・検索
  - 境界記号（`-` / `=` / `~` / `<...>`）の対応数不一致および人称・数表記の検証警告（表示切替可）
- IPA入力補助
  - カスタマイズ可能なIPA記号パレット
  - ASCII→IPA自動変換（`ng`→`ŋ`, `ny`→`ɲ`, `sh`→`ʃ`, `ch`→`tʃ`, `dj`→`dʒ`, `?`→`ʔ`, `@`→`ə`, `:`→`ː`, `'`→`̚`）
- 外部辞書JSONによるグロス補完
- 音声再生連携（表示切替可）
  - 再生速度切替（0.5x / 0.75x / 1.0x）、2秒送り・戻し
  - 文ごとの開始・終了タイムスタンプ記録、区間再生
  - ショートカット: `Ctrl+Space`（再生/停止）、`Ctrl+Left` / `Ctrl+Right`（2秒移動）

## 出力形式

- プレーンテキスト（等幅整列3行グロス、`.txt`）
- Markdown（コードブロック形式、`.md`）
- LaTeX（`gb4e` / `expex`、`.tex`）
  - 大文字略号を `\textsc{}` に変換するオプション対応
- Praat TextGrid（`.TextGrid`、`ooTextFile` 長形式、`IntervalTier`、UTF-8 BOMなし、LF）
  - Tier構成: `source` / `gloss` / `translation`（メモがある場合は `notes` を追加）
  - 空白区間への空文字インターバル自動補完、`"` の `""` エスケープ
  - `xmax` は音声長が取得できる場合は音声長、未取得の場合は最終区間の終了時刻を採用
  - タイムスタンプ未設定・非数値・負値・`start >= end` の文は除外し、重複区間は調整または除外して通知
  - 有効なタイムスタンプが0件の場合は出力をブロック
- 全形式で「原語のみ出力」オプション、コピー、ファイル保存（ダウンロード）に対応

## VS Code拡張機能

### コマンド

- `Gloss Transcriber: New Interlinear Gloss File` (`glossTranscriber.newFile`)
- `Gloss Transcriber: Export to Markdown` (`glossTranscriber.exportMarkdown`)
- `Gloss Transcriber: Export to Plain Text (Aligned Interlinear)` (`glossTranscriber.exportWordText`)
- `Gloss Transcriber: Export to LaTeX (gb4e / expex)` (`glossTranscriber.exportLatex`)
- `Gloss Transcriber: Export to Praat TextGrid (.TextGrid)` (`glossTranscriber.exportTextGrid`)

### 設定

- `glossTranscriber.ipaSymbols`: IPAパレットに表示する記号の配列
- `glossTranscriber.lexiconPath`: 外部辞書JSONファイルのパス（絶対パスまたは `.gloss.json` からの相対パス）

### 対応ファイル

- `*.gloss.json`（カスタムエディタ `glossTranscriber.editor` で開く）

## Web版（GitHub Pages）

- ブラウザ上で動作（サーバー送信なし、編集内容・設定・辞書は `localStorage` に保存）
- `.gloss.json` および音声ファイルのファイル選択・ドラッグ＆ドロップ読み込み
- Dark+ / Light+ テーマ切替
- ショートカット: `Ctrl+B`（サイドバー切替）、`Ctrl+S`（JSONダウンロード）
- 下部 `OUTPUT (エクスポート)` パネルでプレビュー・コピー・ダウンロード

## データ形式（`.gloss.json`）

- ルート項目: `version`, `title`, `language`, `audioPath`（任意）, `entries`
- `entries` 要素: `id`, `startSec`（任意）, `endSec`（任意）, `tokens`（`surface` / `gloss` の配列）, `translation`, `notes`（任意）

## ビルド・テスト

- 依存関係インストール: `npm install`
- TypeScriptコンパイル・テスト: `npm test`
- 拡張機能バンドル（`dist/extension.js`）: `npm run build`
- Web版コアバンドル（`docs/core.js`）: `npm run build-web`
- 開発時ウォッチビルド: `npm run watch`

## ディレクトリ構成

- `src/`: 拡張機能・共通エクスポータ・LGR定義（TypeScript）
- `media/`: VS Code Webview用スタイル・スクリプト
- `docs/`: GitHub Pages用静的ファイル（`index.html`, `app.js`, `style.css`, `core.js`）
- `test/`: エクスポータ・LGR検証のユニットテスト
