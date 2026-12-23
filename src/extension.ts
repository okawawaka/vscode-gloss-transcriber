import * as path from 'node:path';
import * as vscode from 'vscode';
import {
  createEmptyDocument,
  exportToLatex,
  exportToMarkdown,
  exportToWordText,
  parseGlossDocument
} from './exporters';
import { GlossEditorProvider } from './glossEditorProvider';

async function exportActiveGlossFile(format: 'markdown' | 'word' | 'latex') {
  const editor = vscode.window.activeTextEditor;
  let rawText = editor?.document.getText();

  if (!rawText) {
    const picked = await vscode.window.showOpenDialog({
      canSelectMany: false,
      filters: { 'Gloss JSON': ['json'] },
      openLabel: 'エクスポートする .gloss.json を選択'
    });
    if (!picked || picked.length === 0) {
      return;
    }
    const doc = await vscode.workspace.openTextDocument(picked[0]);
    rawText = doc.getText();
  }

  const parsed = parseGlossDocument(rawText);
  let content = '';
  let language = 'plaintext';

  if (format === 'markdown') {
    content = exportToMarkdown(parsed);
    language = 'markdown';
  } else if (format === 'word') {
    content = exportToWordText(parsed);
  } else {
    content = exportToLatex(parsed, 'gb4e');
    language = 'latex';
  }

  const outDoc = await vscode.workspace.openTextDocument({ content, language });
  await vscode.window.showTextDocument(outDoc, vscode.ViewColumn.Beside);
}

export function activate(context: vscode.ExtensionContext): void {
  const provider = new GlossEditorProvider(context);
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(GlossEditorProvider.viewType, provider, {
      webviewOptions: { retainContextWhenHidden: true }
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('glossTranscriber.newFile', async () => {
      const folder =
        vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? process.cwd();
      const targetUri = await vscode.window.showSaveDialog({
        defaultUri: vscode.Uri.file(path.join(folder, 'story.gloss.json')),
        filters: { 'Gloss JSON': ['gloss.json', 'json'] },
        saveLabel: '新規作成'
      });
      if (!targetUri) {
        return;
      }
      const title = path.basename(targetUri.fsPath, '.gloss.json');
      const initial = createEmptyDocument(title);
      await vscode.workspace.fs.writeFile(
        targetUri,
        Buffer.from(JSON.stringify(initial, null, 2) + '\n', 'utf8')
      );
      await vscode.commands.executeCommand(
        'vscode.openWith',
        targetUri,
        GlossEditorProvider.viewType
      );
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('glossTranscriber.exportMarkdown', () =>
      exportActiveGlossFile('markdown')
    ),
    vscode.commands.registerCommand('glossTranscriber.exportWordText', () =>
      exportActiveGlossFile('word')
    ),
    vscode.commands.registerCommand('glossTranscriber.exportLatex', () =>
      exportActiveGlossFile('latex')
    )
  );
}

export function deactivate(): void {}
