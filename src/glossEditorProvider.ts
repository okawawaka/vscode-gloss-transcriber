import * as path from 'node:path';
import * as crypto from 'node:crypto';
import * as vscode from 'vscode';
import {
  exportToLatex,
  exportToMarkdown,
  exportToWordText,
  parseGlossDocument
} from './exporters';
import { loadLexiconFromPath } from './lexiconLoader';
import { GlossDocument } from './types';

export class GlossEditorProvider implements vscode.CustomTextEditorProvider {
  public static readonly viewType = 'glossTranscriber.editor';

  constructor(private readonly context: vscode.ExtensionContext) {}

  public async resolveCustomTextEditor(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel,
    _token: vscode.CancellationToken
  ): Promise<void> {
    const docDir = path.dirname(document.uri.fsPath);
    const localRoots: vscode.Uri[] = [
      vscode.Uri.joinPath(this.context.extensionUri, 'media'),
      vscode.Uri.file(docDir),
      ...(vscode.workspace.workspaceFolders?.map((f) => f.uri) ?? [])
    ];

    webviewPanel.webview.options = {
      enableScripts: true,
      localResourceRoots: localRoots
    };

    webviewPanel.webview.html = this.getHtmlForWebview(webviewPanel.webview);

    let lastWrittenText = '';

    const getConfigValues = () => {
      const config = vscode.workspace.getConfiguration('glossTranscriber');
      const ipaSymbols = config.get<string[]>('ipaSymbols', [
        'ʔ', 'ə', 'ŋ', 'ɲ', 'ʃ', 'tʃ', 'dʒ', 'ː'
      ]);
      const lexiconPath = config.get<string>('lexiconPath', '');
      const resolvedLexiconPath =
        lexiconPath && !path.isAbsolute(lexiconPath)
          ? path.resolve(docDir, lexiconPath)
          : lexiconPath;
      const lexicon = loadLexiconFromPath(resolvedLexiconPath);
      return { ipaSymbols, lexicon };
    };

    const resolveAudioUri = (audioPath?: string): string => {
      if (!audioPath) {
        return '';
      }
      const absPath = path.isAbsolute(audioPath)
        ? audioPath
        : path.resolve(docDir, audioPath);
      return webviewPanel.webview.asWebviewUri(vscode.Uri.file(absPath)).toString();
    };

    const postDocumentToWebview = () => {
      try {
        const parsed = parseGlossDocument(document.getText());
        const { ipaSymbols, lexicon } = getConfigValues();
        webviewPanel.webview.postMessage({
          type: 'loadDocument',
          document: parsed,
          audioUri: resolveAudioUri(parsed.audioPath),
          ipaSymbols,
          lexicon
        });
      } catch (err) {
        webviewPanel.webview.postMessage({
          type: 'error',
          message: `JSONパースエラー: ${err instanceof Error ? err.message : String(err)}`
        });
      }
    };

    const changeDocSub = vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document.uri.toString() !== document.uri.toString()) {
        return;
      }
      if (e.document.getText() === lastWrittenText) {
        return;
      }
      postDocumentToWebview();
    });

    const changeConfigSub = vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('glossTranscriber')) {
        const { ipaSymbols, lexicon } = getConfigValues();
        webviewPanel.webview.postMessage({
          type: 'configUpdated',
          ipaSymbols,
          lexicon
        });
      }
    });

    webviewPanel.onDidDispose(() => {
      changeDocSub.dispose();
      changeConfigSub.dispose();
    });

    webviewPanel.webview.onDidReceiveMessage(async (msg) => {
      switch (msg.type) {
        case 'ready': {
          postDocumentToWebview();
          break;
        }
        case 'updateDocument': {
          const nextDoc = msg.document as GlossDocument;
          const nextText = JSON.stringify(nextDoc, null, 2) + '\n';
          if (nextText === document.getText()) {
            return;
          }
          lastWrittenText = nextText;
          const edit = new vscode.WorkspaceEdit();
          edit.replace(
            document.uri,
            new vscode.Range(0, 0, document.lineCount, 0),
            nextText
          );
          await vscode.workspace.applyEdit(edit);
          break;
        }
        case 'saveIpaSymbols': {
          const symbols = Array.isArray(msg.symbols)
            ? msg.symbols.map((s: unknown) => String(s).trim()).filter(Boolean)
            : [];
          const config = vscode.workspace.getConfiguration('glossTranscriber');
          await config.update('ipaSymbols', symbols, vscode.ConfigurationTarget.Global);
          break;
        }
        case 'pickLexiconFile': {
          const picked = await vscode.window.showOpenDialog({
            canSelectMany: false,
            defaultUri: vscode.Uri.file(docDir),
            filters: { JSON: ['json'] },
            openLabel: '辞書JSONを選択'
          });
          if (!picked || picked.length === 0) {
            return;
          }
          const config = vscode.workspace.getConfiguration('glossTranscriber');
          await config.update(
            'lexiconPath',
            picked[0].fsPath,
            vscode.ConfigurationTarget.Global
          );
          break;
        }
        case 'pickAudioFile': {
          const picked = await vscode.window.showOpenDialog({
            canSelectMany: false,
            defaultUri: vscode.Uri.file(docDir),
            filters: {
              Audio: ['wav', 'mp3', 'm4a', 'ogg', 'flac']
            },
            openLabel: '音声ファイルを開く'
          });
          if (!picked || picked.length === 0) {
            return;
          }
          const relPath = path.relative(docDir, picked[0].fsPath).replace(/\\/g, '/');
          const parsed = parseGlossDocument(document.getText());
          parsed.audioPath = relPath;
          const nextText = JSON.stringify(parsed, null, 2) + '\n';
          lastWrittenText = nextText;
          const edit = new vscode.WorkspaceEdit();
          edit.replace(
            document.uri,
            new vscode.Range(0, 0, document.lineCount, 0),
            nextText
          );
          await vscode.workspace.applyEdit(edit);
          webviewPanel.webview.postMessage({
            type: 'audioUpdated',
            audioPath: relPath,
            audioUri: resolveAudioUri(relPath)
          });
          break;
        }
        case 'exportFile': {
          const parsed = parseGlossDocument(document.getText());
          let content = '';
          let language = 'plaintext';
          switch (msg.format) {
            case 'word':
              content = exportToWordText(parsed, { blankGloss: false });
              break;
            case 'wordBlank':
              content = exportToWordText(parsed, { blankGloss: true });
              break;
            case 'markdown':
              content = exportToMarkdown(parsed, { blankGloss: false });
              language = 'markdown';
              break;
            case 'markdownBlank':
              content = exportToMarkdown(parsed, { blankGloss: true });
              language = 'markdown';
              break;
            case 'latexGb4e':
              content = exportToLatex(parsed, 'gb4e');
              language = 'latex';
              break;
            case 'latexExpex':
              content = exportToLatex(parsed, 'expex');
              language = 'latex';
              break;
          }
          const outDoc = await vscode.workspace.openTextDocument({ content, language });
          await vscode.window.showTextDocument(outDoc, vscode.ViewColumn.Beside);
          break;
        }
      }
    });
  }

  private getHtmlForWebview(webview: vscode.Webview): string {
    const styleUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, 'media', 'style.css')
    );
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, 'media', 'webview.js')
    );
    const nonce = crypto.randomBytes(16).toString('hex');

    return `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; media-src ${webview.cspSource} file: blob:; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Interlinear Gloss Editor</title>
  <link href="${styleUri}" rel="stylesheet" />
</head>
<body>
  <header class="toolbar">
    <div class="toolbar-row">
      <input id="docTitle" class="input-field title-input" type="text" placeholder="タイトル" />
      <input id="docLanguage" class="input-field lang-input" type="text" placeholder="言語" />
      <label class="toggle-chip" title="ASCII記号をIPAに変換 (?→ʔ, @→ə, ng→ŋ, ny→ɲ, '→̚)">
        <input id="toggleIpa" type="checkbox" /> ASCII→IPA変換
      </label>
      <button id="btnPickLexicon" class="btn" title="外部辞書JSONを読み込む">辞書設定</button>
    </div>

    <div id="audioCard" class="audio-card">
      <div class="audio-card-main">
        <button id="btnPickAudio" class="btn btn-primary">音声ファイルを開く</button>
        <span id="audioFileName" class="audio-name">音声ファイルが選択されていません</span>
      </div>
      <div id="audioControls" class="audio-controls hidden">
        <audio id="audioPlayer" controls></audio>
        <button id="btnRewind" class="btn" title="Ctrl+←">↺ 2秒</button>
        <button id="btnPlayPause" class="btn" title="Ctrl+Space">▶ / ⏸</button>
        <button id="btnForward" class="btn" title="Ctrl+→">2秒 ↻</button>
        <select id="playbackRate" class="input-field select-sm" title="再生速度">
          <option value="0.5">0.5x</option>
          <option value="0.75">0.75x</option>
          <option value="1" selected>1.0x</option>
        </select>
      </div>
    </div>

    <div class="toolbar-row ipa-section">
      <div class="ipa-bar" id="ipaPalette"></div>
      <button id="btnToggleIpaConfig" class="btn">IPA登録・編集</button>
    </div>

    <div id="ipaConfigPanel" class="ipa-config-panel hidden">
      <span class="ipa-config-label">登録するIPA記号（スペース区切り）:</span>
      <input id="ipaConfigInput" class="input-field ipa-config-input" type="text" placeholder="例: ʔ ə ŋ ɲ ʃ tʃ dʒ ː" />
      <button id="btnSaveIpaConfig" class="btn btn-primary">保存</button>
      <button id="btnCancelIpaConfig" class="btn">閉じる</button>
    </div>

    <div class="toolbar-row export-bar">
      <button id="btnAddEntry" class="btn btn-primary">＋ 文を追加</button>
      <span class="spacer"></span>
      <select id="exportFormat" class="input-field select-sm">
        <option value="word">Word貼り付け用 (3行揃い)</option>
        <option value="wordBlank">Word貼り付け用 (2・3行目空欄)</option>
        <option value="markdown">Markdown形式</option>
        <option value="markdownBlank">Markdown形式 (2・3行目空欄)</option>
        <option value="latexGb4e">LaTeX (gb4e)</option>
        <option value="latexExpex">LaTeX (expex)</option>
      </select>
      <button id="btnExport" class="btn">エクスポート</button>
    </div>
  </header>

  <main id="entriesContainer" class="entries-container"></main>

  <div id="lexiconPopup" class="lexicon-popup hidden"></div>

  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }
}
