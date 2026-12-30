import {
  LGR_ABBREVIATIONS,
  convertAsciiToIpa,
  createEmptyDocument,
  exportToLatex,
  exportToMarkdown,
  exportToTextGrid,
  exportToWordText,
  parseGlossDocument,
  validateTokenLgr
} from './core.js';

const LS_DOC = 'glossTranscriber.web.doc';
const LS_FILE = 'glossTranscriber.web.fileName';
const LS_IPA = 'glossTranscriber.web.ipaSymbols';
const LS_LEX = 'glossTranscriber.web.lexicon';
const LS_THEME = 'glossTranscriber.web.theme';

let docState = createEmptyDocument();
let currentFileName = 'untitled.gloss.json';
let ipaSymbols = ['ʔ', 'ə', 'ŋ', 'ɲ', 'ʃ', 'tʃ', 'dʒ', 'ː'];
let lexicon = [];
let activeInput = null;
let segmentEndSec = null;
let audioObjectUrl = '';
let activeSidebarView = 'explorer';

// DOM refs
const titleFileNameEl = document.getElementById('titleFileName');
const tabFileNameEl = document.getElementById('tabFileName');
const dirtyDotEl = document.getElementById('dirtyDot');
const sidebarEl = document.getElementById('sidebar');
const bottomPanelEl = document.getElementById('bottomPanel');
const docTitleEl = document.getElementById('docTitle');
const docLangEl = document.getElementById('docLanguage');
const toggleAudioModeEl = document.getElementById('toggleAudioMode');
const toggleIpaEl = document.getElementById('toggleIpa');
const toggleIgnoreWarningsEl = document.getElementById('toggleIgnoreWarnings');
const audioPlayer = document.getElementById('audioPlayer');
const audioControlsEl = document.getElementById('audioControls');
const btnPickAudioEl = document.getElementById('btnPickAudio');
const audioFileNameEl = document.getElementById('audioFileName');
const ipaPaletteEl = document.getElementById('ipaPalette');
const ipaConfigInputEl = document.getElementById('ipaConfigInput');
const lgrSearchInputEl = document.getElementById('lgrSearchInput');
const lgrAbbrGridEl = document.getElementById('lgrAbbrGrid');
const entriesContainer = document.getElementById('entriesContainer');
const lexiconPopupEl = document.getElementById('lexiconPopup');
const lexiconStatusEl = document.getElementById('lexiconStatus');
const exportFormatEl = document.getElementById('exportFormat');
const exportSourceOnlyEl = document.getElementById('exportSourceOnly');
const exportSmallCapsEl = document.getElementById('exportSmallCaps');
const outputNoticeEl = document.getElementById('outputNotice');
const outputPreviewEl = document.getElementById('outputPreview');
const btnCopyOutputEl = document.getElementById('btnCopyOutput');
const btnDownloadOutputEl = document.getElementById('btnDownloadOutput');
const statusLangEl = document.getElementById('statusLang');
const statusCountsEl = document.getElementById('statusCounts');
const statusWarningsEl = document.getElementById('statusWarnings');
const dropOverlayEl = document.getElementById('dropOverlay');

function loadInitialState() {
  try {
    const savedTheme = localStorage.getItem(LS_THEME);
    if (savedTheme === 'light' || savedTheme === 'dark') {
      document.documentElement.setAttribute('data-theme', savedTheme);
    }
    const savedIpa = localStorage.getItem(LS_IPA);
    if (savedIpa) {
      const parsed = JSON.parse(savedIpa);
      if (Array.isArray(parsed)) ipaSymbols = parsed;
    }
    const savedLex = localStorage.getItem(LS_LEX);
    if (savedLex) {
      const parsed = JSON.parse(savedLex);
      if (Array.isArray(parsed)) lexicon = parsed;
    }
    const savedFile = localStorage.getItem(LS_FILE);
    if (savedFile) currentFileName = savedFile;

    const savedDoc = localStorage.getItem(LS_DOC);
    if (savedDoc) {
      docState = parseGlossDocument(savedDoc);
    }
  } catch {
    // fallback to defaults
  }
}

function persistDoc(markDirty = true) {
  try {
    localStorage.setItem(LS_DOC, JSON.stringify(docState));
    localStorage.setItem(LS_FILE, currentFileName);
  } catch {
    // ignore quota errors
  }
  if (markDirty) {
    dirtyDotEl.classList.remove('hidden');
  }
  updateStatusBar();
  if (!bottomPanelEl.classList.contains('hidden')) {
    refreshOutputPreview();
  }
}

function updateFileNameUi() {
  titleFileNameEl.textContent = currentFileName;
  tabFileNameEl.textContent = currentFileName;
}

function updateLexiconStatus() {
  lexiconStatusEl.textContent =
    lexicon.length > 0 ? `辞書: ${lexicon.length}語 読込済み` : '辞書: 未読込';
}

function applyAudioMode() {
  document.body.classList.toggle('audio-disabled', !toggleAudioModeEl.checked);
}

function updateAudioUi(audioName, objectUrl) {
  if (objectUrl) {
    audioFileNameEl.textContent = audioName || 'ローカル音声';
    btnPickAudioEl.textContent = '音声を変更';
    btnPickAudioEl.classList.remove('btn-primary');
    audioControlsEl.classList.remove('hidden');
    audioPlayer.src = objectUrl;
  } else if (docState.audioPath) {
    audioFileNameEl.textContent = `${docState.audioPath}（音声ファイルを選択してください）`;
    btnPickAudioEl.textContent = '音声ファイルを開く';
    btnPickAudioEl.classList.add('btn-primary');
    audioControlsEl.classList.add('hidden');
    audioPlayer.removeAttribute('src');
  } else {
    audioFileNameEl.textContent = '音声ファイルが選択されていません';
    btnPickAudioEl.textContent = '音声ファイルを開く';
    btnPickAudioEl.classList.add('btn-primary');
    audioControlsEl.classList.add('hidden');
    audioPlayer.removeAttribute('src');
  }
}

function updateStatusBar() {
  statusLangEl.textContent = `言語: ${docState.language || '未設定'}`;
  const entryCount = docState.entries.length;
  const tokenCount = docState.entries.reduce((acc, e) => acc + e.tokens.length, 0);
  statusCountsEl.textContent = `文: ${entryCount} / 語: ${tokenCount}`;

  let warnCount = 0;
  if (!toggleIgnoreWarningsEl.checked) {
    for (const entry of docState.entries) {
      for (const token of entry.tokens) {
        if (validateTokenLgr(token.surface, token.gloss).length > 0) {
          warnCount++;
        }
      }
    }
  }
  statusWarningsEl.textContent = toggleIgnoreWarningsEl.checked
    ? 'LGR警告: 無視中'
    : `LGR警告: ${warnCount}件`;
}

function insertTextAtCursor(inputEl, text) {
  const start = inputEl.selectionStart ?? inputEl.value.length;
  const end = inputEl.selectionEnd ?? inputEl.value.length;
  const val = inputEl.value;
  inputEl.value = val.slice(0, start) + text + val.slice(end);
  inputEl.setSelectionRange(start + text.length, start + text.length);
  inputEl.dispatchEvent(new Event('input', { bubbles: true }));
}

function renderIpaPalette() {
  ipaPaletteEl.innerHTML = '';
  if (!ipaSymbols || ipaSymbols.length === 0) {
    const hint = document.createElement('span');
    hint.className = 'ipa-empty-hint';
    hint.textContent = '登録されたIPA記号はありません（左の⌨️メニューから登録できます）';
    ipaPaletteEl.appendChild(hint);
    return;
  }

  for (const ch of ipaSymbols) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ipa-btn';
    btn.textContent = ch;
    btn.title = ch;
    btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      if (!activeInput) return;
      insertTextAtCursor(activeInput, ch);
    });
    ipaPaletteEl.appendChild(btn);
  }
}

function renderLgrAbbrGrid(filter = '') {
  lgrAbbrGridEl.innerHTML = '';
  const q = filter.trim().toLowerCase();
  const list = q
    ? LGR_ABBREVIATIONS.filter(
        (item) =>
          item.abbr.toLowerCase().includes(q) ||
          item.en.toLowerCase().includes(q) ||
          item.ja.toLowerCase().includes(q)
      )
    : LGR_ABBREVIATIONS;

  for (const item of list) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'lgr-abbr-chip';
    chip.textContent = `${item.abbr} — ${item.ja} (${item.en})`;
    chip.addEventListener('mousedown', (e) => {
      e.preventDefault();
      if (!activeInput) return;
      insertTextAtCursor(activeInput, item.abbr);
    });
    lgrAbbrGridEl.appendChild(chip);
  }
}

function hidePopup() {
  lexiconPopupEl.classList.add('hidden');
  lexiconPopupEl.innerHTML = '';
}

function showLexiconSuggestions(inputEl, entryIdx, tokenIdx) {
  const query = inputEl.value.trim().toLowerCase();
  if (!query || lexicon.length === 0) {
    hidePopup();
    return;
  }

  const matches = lexicon
    .filter(
      (item) =>
        (item.form || '').toLowerCase().includes(query) ||
        (item.meaning || '').toLowerCase().includes(query)
    )
    .slice(0, 8);

  if (matches.length === 0) {
    hidePopup();
    return;
  }

  const rect = inputEl.getBoundingClientRect();
  lexiconPopupEl.style.left = `${rect.left}px`;
  lexiconPopupEl.style.top = `${rect.bottom + 2}px`;
  lexiconPopupEl.innerHTML = '';

  for (const item of matches) {
    const row = document.createElement('div');
    row.className = 'lexicon-item';
    row.innerHTML = `<span><strong>${item.form}</strong></span><span>${item.gloss} (${item.meaning})</span>`;
    row.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const token = docState.entries[entryIdx].tokens[tokenIdx];
      if (!token.surface.trim()) {
        token.surface = item.form;
      }
      token.gloss = item.gloss;
      hidePopup();
      renderEntries();
      persistDoc();
    });
    lexiconPopupEl.appendChild(row);
  }

  lexiconPopupEl.classList.remove('hidden');
}

function showGlossSuggestions(inputEl, entryIdx, tokenIdx) {
  const val = inputEl.value;
  const match = val.match(/^(.*[-=.~])?([^-=.~]*)$/);
  const prefix = match?.[1] ?? '';
  const seg = (match?.[2] ?? '').trim();
  if (!seg) {
    hidePopup();
    return;
  }

  const q = seg.toLowerCase();
  const matches = LGR_ABBREVIATIONS.filter(
    (item) =>
      item.abbr.toLowerCase().startsWith(q) ||
      item.ja.toLowerCase().includes(q)
  ).slice(0, 8);

  if (matches.length === 0) {
    hidePopup();
    return;
  }

  const rect = inputEl.getBoundingClientRect();
  lexiconPopupEl.style.left = `${rect.left}px`;
  lexiconPopupEl.style.top = `${rect.bottom + 2}px`;
  lexiconPopupEl.innerHTML = '';

  for (const item of matches) {
    const row = document.createElement('div');
    row.className = 'lexicon-item';
    row.innerHTML = `<span><strong>${item.abbr}</strong></span><span>${item.ja} (${item.en})</span>`;
    row.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const nextVal = prefix + item.abbr;
      inputEl.value = nextVal;
      docState.entries[entryIdx].tokens[tokenIdx].gloss = nextVal;
      hidePopup();
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
    });
    lexiconPopupEl.appendChild(row);
  }

  lexiconPopupEl.classList.remove('hidden');
}

function updateTokenWarningUi(colEl, warnBadgeEl, token) {
  if (toggleIgnoreWarningsEl.checked) {
    colEl.classList.remove('token-warn');
    warnBadgeEl.textContent = '';
    warnBadgeEl.removeAttribute('title');
    return;
  }
  const issues = validateTokenLgr(token.surface, token.gloss);
  if (issues.length > 0) {
    colEl.classList.add('token-warn');
    warnBadgeEl.textContent = '⚠';
    warnBadgeEl.title = issues.map((i) => `${i.rule}: ${i.message}`).join('\n');
  } else {
    colEl.classList.remove('token-warn');
    warnBadgeEl.textContent = '';
    warnBadgeEl.removeAttribute('title');
  }
}

function renumberEntries() {
  docState.entries.forEach((e, idx) => {
    e.id = idx + 1;
  });
}

function renderEntries() {
  entriesContainer.innerHTML = '';

  docState.entries.forEach((entry, entryIdx) => {
    const card = document.createElement('section');
    card.className = 'entry-card';

    const header = document.createElement('div');
    header.className = 'entry-header';

    const numSpan = document.createElement('span');
    numSpan.className = 'entry-number';
    numSpan.textContent = `${entry.id}.`;
    header.appendChild(numSpan);

    const timeSpan = document.createElement('span');
    timeSpan.className = 'time-badge audio-only';
    const startTxt = typeof entry.startSec === 'number' ? `${entry.startSec.toFixed(1)}s` : '--';
    const endTxt = typeof entry.endSec === 'number' ? `${entry.endSec.toFixed(1)}s` : '--';
    timeSpan.textContent = `[${startTxt} - ${endTxt}]`;
    header.appendChild(timeSpan);

    const btnSetStart = document.createElement('button');
    btnSetStart.className = 'btn btn-sm audio-only';
    btnSetStart.textContent = '⏱ 開始';
    btnSetStart.addEventListener('click', () => {
      entry.startSec = Number(audioPlayer.currentTime.toFixed(2));
      renderEntries();
      persistDoc();
    });
    header.appendChild(btnSetStart);

    const btnSetEnd = document.createElement('button');
    btnSetEnd.className = 'btn btn-sm audio-only';
    btnSetEnd.textContent = '⏱ 終了';
    btnSetEnd.addEventListener('click', () => {
      entry.endSec = Number(audioPlayer.currentTime.toFixed(2));
      renderEntries();
      persistDoc();
    });
    header.appendChild(btnSetEnd);

    const btnPlaySeg = document.createElement('button');
    btnPlaySeg.className = 'btn btn-sm audio-only';
    btnPlaySeg.textContent = '▶ 区間再生';
    btnPlaySeg.addEventListener('click', () => {
      if (typeof entry.startSec === 'number') {
        segmentEndSec =
          typeof entry.endSec === 'number' && entry.endSec > entry.startSec
            ? entry.endSec
            : null;
        audioPlayer.currentTime = entry.startSec;
        audioPlayer.play();
      }
    });
    header.appendChild(btnPlaySeg);

    const spacer = document.createElement('span');
    spacer.className = 'spacer';
    header.appendChild(spacer);

    const btnDelEntry = document.createElement('button');
    btnDelEntry.className = 'btn btn-sm btn-danger';
    btnDelEntry.textContent = '削除';
    btnDelEntry.addEventListener('click', () => {
      docState.entries.splice(entryIdx, 1);
      renumberEntries();
      renderEntries();
      persistDoc();
    });
    header.appendChild(btnDelEntry);

    card.appendChild(header);

    const grid = document.createElement('div');
    grid.className = 'tokens-grid';

    entry.tokens.forEach((token, tokenIdx) => {
      const col = document.createElement('div');
      col.className = 'token-col';

      const warnBadge = document.createElement('span');
      warnBadge.className = 'warn-badge';

      const surfInput = document.createElement('input');
      surfInput.type = 'text';
      surfInput.className = 'token-surface';
      surfInput.placeholder = '原語';
      surfInput.value = token.surface;
      surfInput.addEventListener('focus', () => {
        activeInput = surfInput;
      });
      surfInput.addEventListener('blur', () => {
        setTimeout(hidePopup, 150);
      });
      surfInput.addEventListener('input', () => {
        if (toggleIpaEl.checked) {
          const converted = convertAsciiToIpa(surfInput.value);
          if (converted !== surfInput.value) {
            const pos = surfInput.selectionStart ?? converted.length;
            surfInput.value = converted;
            surfInput.setSelectionRange(pos, pos);
          }
        }
        token.surface = surfInput.value;
        updateTokenWarningUi(col, warnBadge, token);
        showLexiconSuggestions(surfInput, entryIdx, tokenIdx);
        persistDoc();
      });
      surfInput.addEventListener('keydown', (e) => {
        if (e.key === ' ') {
          e.preventDefault();
          entry.tokens.splice(tokenIdx + 1, 0, { surface: '', gloss: '' });
          renderEntries();
          persistDoc();
          const nextCard = entriesContainer.children[entryIdx];
          const nextInputs = nextCard?.querySelectorAll('.token-surface');
          nextInputs?.[tokenIdx + 1]?.focus();
        }
      });

      const glossInput = document.createElement('input');
      glossInput.type = 'text';
      glossInput.className = 'token-gloss';
      glossInput.placeholder = 'グロス';
      glossInput.value = token.gloss;
      glossInput.addEventListener('focus', () => {
        activeInput = glossInput;
      });
      glossInput.addEventListener('blur', () => {
        setTimeout(hidePopup, 150);
      });
      glossInput.addEventListener('input', () => {
        token.gloss = glossInput.value;
        updateTokenWarningUi(col, warnBadge, token);
        showGlossSuggestions(glossInput, entryIdx, tokenIdx);
        persistDoc();
      });

      const actions = document.createElement('div');
      actions.className = 'token-actions';
      actions.appendChild(warnBadge);
      if (entry.tokens.length > 1) {
        const delTok = document.createElement('button');
        delTok.className = 'btn btn-sm';
        delTok.textContent = '×';
        delTok.title = '削除';
        delTok.addEventListener('click', () => {
          entry.tokens.splice(tokenIdx, 1);
          renderEntries();
          persistDoc();
        });
        actions.appendChild(delTok);
      }

      updateTokenWarningUi(col, warnBadge, token);

      col.appendChild(surfInput);
      col.appendChild(glossInput);
      col.appendChild(actions);
      grid.appendChild(col);
    });

    const addTokenBtn = document.createElement('button');
    addTokenBtn.type = 'button';
    addTokenBtn.className = 'btn-add-token';
    addTokenBtn.textContent = '＋ 語を追加';
    addTokenBtn.addEventListener('click', () => {
      entry.tokens.push({ surface: '', gloss: '' });
      renderEntries();
      persistDoc();
      const cardEl = entriesContainer.children[entryIdx];
      const inputs = cardEl?.querySelectorAll('.token-surface');
      inputs?.[inputs.length - 1]?.focus();
    });
    grid.appendChild(addTokenBtn);

    card.appendChild(grid);

    const linesBox = document.createElement('div');
    linesBox.className = 'entry-lines';

    const transInput = document.createElement('input');
    transInput.type = 'text';
    transInput.className = 'translation-input';
    transInput.placeholder = '訳';
    transInput.value = entry.translation || '';
    transInput.addEventListener('focus', () => {
      activeInput = transInput;
    });
    transInput.addEventListener('input', () => {
      entry.translation = transInput.value;
      persistDoc();
    });
    linesBox.appendChild(transInput);

    const notesInput = document.createElement('input');
    notesInput.type = 'text';
    notesInput.className = 'notes-input';
    notesInput.placeholder = 'メモ';
    notesInput.value = entry.notes || '';
    notesInput.addEventListener('focus', () => {
      activeInput = notesInput;
    });
    notesInput.addEventListener('input', () => {
      entry.notes = notesInput.value;
      persistDoc();
    });
    linesBox.appendChild(notesInput);

    card.appendChild(linesBox);
    entriesContainer.appendChild(card);
  });
}

function getAudioDuration() {
  return Number.isFinite(audioPlayer.duration) && audioPlayer.duration > 0
    ? audioPlayer.duration
    : undefined;
}

function getExportContent() {
  const format = exportFormatEl.value;
  const blankGloss = exportSourceOnlyEl.checked;
  const smallCaps = exportSmallCapsEl.checked;
  switch (format) {
    case 'markdown':
      return {
        text: exportToMarkdown(docState, { blankGloss }),
        ext: 'md',
        disabled: false,
        notice: '',
        isError: false
      };
    case 'latexGb4e':
      return {
        text: exportToLatex(docState, 'gb4e', { blankGloss, smallCaps }),
        ext: 'tex',
        disabled: false,
        notice: '',
        isError: false
      };
    case 'latexExpex':
      return {
        text: exportToLatex(docState, 'expex', { blankGloss, smallCaps }),
        ext: 'tex',
        disabled: false,
        notice: '',
        isError: false
      };
    case 'textgrid': {
      const result = exportToTextGrid(docState, {
        blankGloss,
        audioDuration: getAudioDuration()
      });
      if (result.exportedCount === 0) {
        return {
          text: '',
          ext: 'TextGrid',
          disabled: true,
          notice:
            result.warnings[0] ||
            '有効なタイムスタンプが未設定のため、TextGridを出力できません。',
          isError: true
        };
      }
      const parts = [];
      if (result.skippedCount > 0) {
        parts.push(`未設定・不正・完全重複のため ${result.skippedCount} 件を除外`);
      }
      if (result.adjustedCount > 0) {
        parts.push(`重複区間 ${result.adjustedCount} 件の開始時刻を調整`);
      }
      return {
        text: result.text,
        ext: 'TextGrid',
        disabled: false,
        notice:
          parts.length > 0
            ? `TextGrid出力対象: ${result.exportedCount} 件（${parts.join('、')}）`
            : '',
        isError: false
      };
    }
    default:
      return {
        text: exportToWordText(docState, { blankGloss }),
        ext: 'txt',
        disabled: false,
        notice: '',
        isError: false
      };
  }
}

function refreshOutputPreview() {
  const res = getExportContent();
  outputPreviewEl.value = res.text;
  btnCopyOutputEl.disabled = res.disabled;
  btnDownloadOutputEl.disabled = res.disabled;
  if (res.notice) {
    outputNoticeEl.textContent = res.notice;
    outputNoticeEl.classList.toggle('is-error', res.isError);
    outputNoticeEl.classList.remove('hidden');
  } else {
    outputNoticeEl.textContent = '';
    outputNoticeEl.classList.remove('is-error');
    outputNoticeEl.classList.add('hidden');
  }
}

function downloadBlob(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function saveJsonFile() {
  const jsonText = JSON.stringify(docState, null, 2) + '\n';
  const name = currentFileName.endsWith('.json')
    ? currentFileName
    : `${currentFileName}.gloss.json`;
  downloadBlob(name, jsonText, 'application/json;charset=utf-8');
  dirtyDotEl.classList.add('hidden');
}

function handleJsonFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      docState = parseGlossDocument(String(reader.result || ''));
      currentFileName = file.name;
      updateFileNameUi();
      docTitleEl.value = docState.title || '';
      docLangEl.value = docState.language || '';
      if (docState.audioPath) {
        toggleAudioModeEl.checked = true;
        applyAudioMode();
      }
      updateAudioUi(docState.audioPath, audioObjectUrl);
      renderEntries();
      persistDoc(false);
      dirtyDotEl.classList.add('hidden');
    } catch (err) {
      alert(`JSON読み込みエラー: ${err instanceof Error ? err.message : String(err)}`);
    }
  };
  reader.readAsText(file, 'utf-8');
}

function handleAudioFile(file) {
  if (audioObjectUrl) {
    URL.revokeObjectURL(audioObjectUrl);
  }
  audioObjectUrl = URL.createObjectURL(file);
  docState.audioPath = file.name;
  toggleAudioModeEl.checked = true;
  applyAudioMode();
  updateAudioUi(file.name, audioObjectUrl);
  persistDoc();
}

function handleLexiconFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || '[]'));
      if (Array.isArray(parsed)) {
        lexicon = parsed;
        localStorage.setItem(LS_LEX, JSON.stringify(lexicon));
        updateLexiconStatus();
      }
    } catch {
      alert('辞書JSONの形式が正しくありません。');
    }
  };
  reader.readAsText(file, 'utf-8');
}

function switchSidebarView(viewName) {
  const buttons = document.querySelectorAll('.activity-btn');
  const views = document.querySelectorAll('.sidebar-view');
  if (!sidebarEl.classList.contains('hidden') && activeSidebarView === viewName) {
    sidebarEl.classList.add('hidden');
    buttons.forEach((b) => b.classList.remove('active'));
    return;
  }
  sidebarEl.classList.remove('hidden');
  activeSidebarView = viewName;
  buttons.forEach((b) => b.classList.toggle('active', b.dataset.view === viewName));
  views.forEach((v) => v.classList.toggle('hidden', v.id !== `view-${viewName}`));
  if (viewName === 'ipa') {
    ipaConfigInputEl.value = ipaSymbols.join(' ');
  }
}

// Event bindings
document.querySelectorAll('.activity-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchSidebarView(btn.dataset.view));
});

document.getElementById('btnToggleSidebar').addEventListener('click', () => {
  sidebarEl.classList.toggle('hidden');
});

document.getElementById('btnTogglePanel').addEventListener('click', () => {
  bottomPanelEl.classList.toggle('hidden');
  if (!bottomPanelEl.classList.contains('hidden')) refreshOutputPreview();
});

document.getElementById('btnToggleOutputTop').addEventListener('click', () => {
  bottomPanelEl.classList.toggle('hidden');
  if (!bottomPanelEl.classList.contains('hidden')) refreshOutputPreview();
});

document.getElementById('btnClosePanel').addEventListener('click', () => {
  bottomPanelEl.classList.add('hidden');
});

document.getElementById('btnToggleTheme').addEventListener('click', () => {
  const cur = document.documentElement.getAttribute('data-theme') || 'dark';
  const next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem(LS_THEME, next);
});

document.getElementById('btnOpenJson').addEventListener('click', () => {
  document.getElementById('inputJsonFile').click();
});
document.getElementById('inputJsonFile').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (file) handleJsonFile(file);
  e.target.value = '';
});

document.getElementById('btnSaveJson').addEventListener('click', saveJsonFile);
document.getElementById('btnSaveJsonTop').addEventListener('click', saveJsonFile);

document.getElementById('btnNewFile').addEventListener('click', () => {
  docState = createEmptyDocument();
  currentFileName = 'untitled.gloss.json';
  updateFileNameUi();
  docTitleEl.value = '';
  docLangEl.value = '';
  if (audioObjectUrl) URL.revokeObjectURL(audioObjectUrl);
  audioObjectUrl = '';
  toggleAudioModeEl.checked = false;
  applyAudioMode();
  updateAudioUi('', '');
  renderEntries();
  persistDoc(false);
  dirtyDotEl.classList.add('hidden');
});

const openAudioDialog = () => document.getElementById('inputAudioFile').click();
btnPickAudioEl.addEventListener('click', openAudioDialog);
document.getElementById('btnPickAudioSidebar').addEventListener('click', openAudioDialog);
document.getElementById('inputAudioFile').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (file) handleAudioFile(file);
  e.target.value = '';
});

document.getElementById('btnPickLexicon').addEventListener('click', () => {
  document.getElementById('inputLexiconFile').click();
});
document.getElementById('inputLexiconFile').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (file) handleLexiconFile(file);
  e.target.value = '';
});
document.getElementById('btnClearLexicon').addEventListener('click', () => {
  lexicon = [];
  localStorage.removeItem(LS_LEX);
  updateLexiconStatus();
});

document.getElementById('btnSaveIpaConfig').addEventListener('click', () => {
  ipaSymbols = ipaConfigInputEl.value
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  localStorage.setItem(LS_IPA, JSON.stringify(ipaSymbols));
  renderIpaPalette();
});

lgrSearchInputEl.addEventListener('input', () => {
  renderLgrAbbrGrid(lgrSearchInputEl.value);
});

docTitleEl.addEventListener('input', () => {
  docState.title = docTitleEl.value;
  persistDoc();
});

docLangEl.addEventListener('input', () => {
  docState.language = docLangEl.value;
  persistDoc();
});

toggleAudioModeEl.addEventListener('change', applyAudioMode);
toggleIgnoreWarningsEl.addEventListener('change', () => {
  renderEntries();
  updateStatusBar();
});

statusWarningsEl.addEventListener('click', () => {
  toggleIgnoreWarningsEl.checked = !toggleIgnoreWarningsEl.checked;
  renderEntries();
  updateStatusBar();
});

document.getElementById('btnAddEntry').addEventListener('click', () => {
  docState.entries.push({
    id: docState.entries.length + 1,
    tokens: [{ surface: '', gloss: '' }],
    translation: '',
    notes: ''
  });
  renderEntries();
  persistDoc();
});

audioPlayer.addEventListener('timeupdate', () => {
  if (segmentEndSec !== null && audioPlayer.currentTime >= segmentEndSec) {
    const stopAt = segmentEndSec;
    segmentEndSec = null;
    audioPlayer.pause();
    audioPlayer.currentTime = stopAt;
  }
});
audioPlayer.addEventListener('pause', () => {
  segmentEndSec = null;
});
audioPlayer.addEventListener('loadedmetadata', () => {
  if (!bottomPanelEl.classList.contains('hidden')) {
    refreshOutputPreview();
  }
});
document.getElementById('btnPlayPause').addEventListener('click', () => {
  segmentEndSec = null;
  if (audioPlayer.paused) audioPlayer.play();
  else audioPlayer.pause();
});
document.getElementById('btnRewind').addEventListener('click', () => {
  audioPlayer.currentTime = Math.max(0, audioPlayer.currentTime - 2);
});
document.getElementById('btnForward').addEventListener('click', () => {
  audioPlayer.currentTime = audioPlayer.currentTime + 2;
});
document.getElementById('playbackRate').addEventListener('change', (e) => {
  audioPlayer.playbackRate = Number(e.target.value);
});

[exportFormatEl, exportSourceOnlyEl, exportSmallCapsEl].forEach((el) => {
  el.addEventListener('change', refreshOutputPreview);
});

btnCopyOutputEl.addEventListener('click', async () => {
  refreshOutputPreview();
  if (btnCopyOutputEl.disabled || !outputPreviewEl.value) return;
  await navigator.clipboard.writeText(outputPreviewEl.value);
});

btnDownloadOutputEl.addEventListener('click', () => {
  const res = getExportContent();
  refreshOutputPreview();
  if (res.disabled || !res.text) return;
  const base = currentFileName.replace(/\.(gloss\.)?json$/i, '') || 'gloss';
  downloadBlob(`${base}.${res.ext}`, res.text, 'text/plain;charset=utf-8');
});

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.key.toLowerCase() === 'b') {
    e.preventDefault();
    sidebarEl.classList.toggle('hidden');
  } else if (e.ctrlKey && e.key.toLowerCase() === 's') {
    e.preventDefault();
    saveJsonFile();
  } else if (toggleAudioModeEl.checked) {
    if (e.ctrlKey && e.code === 'Space') {
      e.preventDefault();
      if (audioPlayer.paused) audioPlayer.play();
      else audioPlayer.pause();
    } else if (e.ctrlKey && e.key === 'ArrowLeft') {
      e.preventDefault();
      audioPlayer.currentTime = Math.max(0, audioPlayer.currentTime - 2);
    } else if (e.ctrlKey && e.key === 'ArrowRight') {
      e.preventDefault();
      audioPlayer.currentTime = audioPlayer.currentTime + 2;
    }
  }
});

// Drag & Drop support
window.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropOverlayEl.classList.remove('hidden');
});
window.addEventListener('dragleave', (e) => {
  if (e.relatedTarget === null) dropOverlayEl.classList.add('hidden');
});
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dropOverlayEl.classList.add('hidden');
  const files = Array.from(e.dataTransfer?.files || []);
  for (const file of files) {
    if (file.name.endsWith('.json')) {
      handleJsonFile(file);
    } else if (file.type.startsWith('audio/') || /\.(wav|mp3|m4a|ogg|flac)$/i.test(file.name)) {
      handleAudioFile(file);
    }
  }
});

// Initialize
loadInitialState();
updateFileNameUi();
updateLexiconStatus();
docTitleEl.value = docState.title || '';
docLangEl.value = docState.language || '';
toggleAudioModeEl.checked = Boolean(docState.audioPath);
applyAudioMode();
updateAudioUi(docState.audioPath, '');
renderIpaPalette();
renderLgrAbbrGrid();
renderEntries();
updateStatusBar();
