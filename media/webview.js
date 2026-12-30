// @ts-check
(function () {
  // @ts-ignore
  const vscode = acquireVsCodeApi();

  const ASCII_TO_IPA = [
    [/ng/g, 'ŋ'],
    [/ny/g, 'ɲ'],
    [/sh/g, 'ʃ'],
    [/ch/g, 'tʃ'],
    [/dj/g, 'dʒ'],
    [/\?/g, 'ʔ'],
    [/@/g, 'ə'],
    [/:/g, 'ː'],
    [/'/g, '̚']
  ];

  function toIpa(text) {
    let out = text;
    for (const [re, rep] of ASCII_TO_IPA) {
      out = out.replace(re, rep);
    }
    return out;
  }

  function countChar(str, ch) {
    let c = 0;
    for (let i = 0; i < str.length; i++) {
      if (str[i] === ch) c++;
    }
    return c;
  }

  function validateTokenLgr(surface, gloss) {
    const issues = [];
    const s = (surface || '').trim();
    const g = (gloss || '').trim();
    if (!s || !g) return issues;

    const checks = [
      ['-', '接辞境界 (-)'],
      ['=', '接語境界 (=)'],
      ['~', '重複 (~)']
    ];
    for (const [sym, label] of checks) {
      const sc = countChar(s, sym);
      const gc = countChar(g, sym);
      if (sc !== gc) {
        issues.push(`${label} の数が不一致 (原語: ${sc}, グロス: ${gc})`);
      }
    }

    const sInfix = (s.match(/<[^>]+>/g) || []).length;
    const gInfix = (g.match(/<[^>]+>/g) || []).length;
    if (sInfix !== gInfix) {
      issues.push(`接中辞 (<...>) の数が不一致 (原語: ${sInfix}, グロス: ${gInfix})`);
    }

    if (/\b[123]\.(SG|PL|DU|NSG)\b/.test(g)) {
      issues.push('Rule 5: 人称と数の間にピリオドは不要 (例: 1.SG → 1SG)');
    }
    return issues;
  }

  let docState = {
    version: 1,
    title: '',
    language: '',
    audioPath: '',
    entries: []
  };
  let ipaSymbols = [];
  let lexicon = [];
  let lgrAbbreviations = [];
  let activeInput = null;
  let saveTimer = null;
  let segmentEndSec = null;

  const docTitleEl = document.getElementById('docTitle');
  const docLangEl = document.getElementById('docLanguage');
  const toggleAudioModeEl = document.getElementById('toggleAudioMode');
  const toggleIpaEl = document.getElementById('toggleIpa');
  const toggleIgnoreWarningsEl = document.getElementById('toggleIgnoreWarnings');
  const audioPlayer = document.getElementById('audioPlayer');
  const audioControlsEl = document.getElementById('audioControls');
  const btnPickAudioEl = document.getElementById('btnPickAudio');
  const audioFileNameEl = document.getElementById('audioFileName');
  const entriesContainer = document.getElementById('entriesContainer');
  const ipaPaletteEl = document.getElementById('ipaPalette');
  const ipaConfigPanelEl = document.getElementById('ipaConfigPanel');
  const ipaConfigInputEl = document.getElementById('ipaConfigInput');
  const lgrHelpPanelEl = document.getElementById('lgrHelpPanel');
  const lgrSearchInputEl = document.getElementById('lgrSearchInput');
  const lgrAbbrGridEl = document.getElementById('lgrAbbrGrid');
  const lexiconPopupEl = document.getElementById('lexiconPopup');
  const exportFormatEl = document.getElementById('exportFormat');
  const exportSourceOnlyEl = document.getElementById('exportSourceOnly');
  const exportSmallCapsEl = document.getElementById('exportSmallCaps');
  const btnCopyExportEl = document.getElementById('btnCopyExport');
  const btnDownloadExportEl = document.getElementById('btnDownloadExport');
  const btnExportEl = document.getElementById('btnExport');
  const exportNoticeEl = document.getElementById('exportNotice');

  function getAudioDuration() {
    return Number.isFinite(audioPlayer.duration) && audioPlayer.duration > 0
      ? audioPlayer.duration
      : undefined;
  }

  function inspectTextGridTimestamps(entries) {
    const valid = [];
    let skipped = 0;
    let adjusted = 0;

    for (const entry of entries || []) {
      const s = entry.startSec;
      const e = entry.endSec;
      if (
        typeof s !== 'number' ||
        typeof e !== 'number' ||
        !Number.isFinite(s) ||
        !Number.isFinite(e) ||
        s < 0 ||
        e < 0 ||
        s >= e
      ) {
        skipped++;
        continue;
      }
      valid.push({ start: s, end: e });
    }

    if (valid.length === 0) {
      return { exportedCount: 0, skippedCount: skipped, adjustedCount: 0 };
    }

    valid.sort((a, b) => a.start - b.start || a.end - b.end);
    let prevEnd = 0;
    let exported = 0;
    for (const seg of valid) {
      if (exported > 0 && seg.start < prevEnd) {
        if (seg.end <= prevEnd) {
          skipped++;
          continue;
        }
        adjusted++;
      }
      exported++;
      prevEnd = seg.end;
    }

    return { exportedCount: exported, skippedCount: skipped, adjustedCount: adjusted };
  }

  function updateExportUiState() {
    const isTextGrid = exportFormatEl.value === 'textgrid';
    if (!isTextGrid) {
      btnCopyExportEl.disabled = false;
      btnDownloadExportEl.disabled = false;
      btnExportEl.disabled = false;
      exportNoticeEl.classList.add('hidden');
      exportNoticeEl.classList.remove('is-error');
      exportNoticeEl.textContent = '';
      return;
    }

    const stats = inspectTextGridTimestamps(docState.entries);
    if (stats.exportedCount === 0) {
      btnCopyExportEl.disabled = true;
      btnDownloadExportEl.disabled = true;
      btnExportEl.disabled = true;
      exportNoticeEl.textContent =
        '有効なタイムスタンプが未設定のため、TextGridを出力できません。';
      exportNoticeEl.classList.add('is-error');
      exportNoticeEl.classList.remove('hidden');
      return;
    }

    btnCopyExportEl.disabled = false;
    btnDownloadExportEl.disabled = false;
    btnExportEl.disabled = false;

    const parts = [];
    if (stats.skippedCount > 0) {
      parts.push(`未設定・不正・完全重複のため ${stats.skippedCount} 件を除外`);
    }
    if (stats.adjustedCount > 0) {
      parts.push(`重複区間 ${stats.adjustedCount} 件の開始時刻を調整`);
    }
    if (parts.length > 0) {
      exportNoticeEl.textContent = `TextGrid出力対象: ${stats.exportedCount} 件（${parts.join('、')}）`;
      exportNoticeEl.classList.remove('is-error');
      exportNoticeEl.classList.remove('hidden');
    } else {
      exportNoticeEl.textContent = '';
      exportNoticeEl.classList.remove('is-error');
      exportNoticeEl.classList.add('hidden');
    }
  }

  function scheduleSave() {
    if (saveTimer) {
      clearTimeout(saveTimer);
    }
    saveTimer = setTimeout(() => {
      vscode.postMessage({ type: 'updateDocument', document: docState });
    }, 150);
  }

  function applyAudioMode() {
    document.body.classList.toggle('audio-disabled', !toggleAudioModeEl.checked);
  }

  function updateAudioUi(audioPath, audioUri) {
    if (audioPath && audioUri) {
      audioFileNameEl.textContent = audioPath;
      btnPickAudioEl.textContent = '音声を変更';
      btnPickAudioEl.classList.remove('btn-primary');
      audioControlsEl.classList.remove('hidden');
      audioPlayer.src = audioUri;
    } else {
      audioFileNameEl.textContent = '音声ファイルが選択されていません';
      btnPickAudioEl.textContent = '音声ファイルを開く';
      btnPickAudioEl.classList.add('btn-primary');
      audioControlsEl.classList.add('hidden');
      audioPlayer.removeAttribute('src');
    }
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
      hint.textContent = '登録されたIPA記号はありません（「IPA登録・編集」から追加できます）';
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
      ? lgrAbbreviations.filter(
          (item) =>
            item.abbr.toLowerCase().includes(q) ||
            item.en.toLowerCase().includes(q) ||
            item.ja.toLowerCase().includes(q)
        )
      : lgrAbbreviations;

    for (const item of list) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'lgr-abbr-chip';
      chip.textContent = `${item.abbr} (${item.ja})`;
      chip.title = `${item.abbr}: ${item.en} / ${item.ja}`;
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
          item.form.toLowerCase().includes(query) ||
          item.meaning.toLowerCase().includes(query)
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
        scheduleSave();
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
    if (!seg || lgrAbbreviations.length === 0) {
      hidePopup();
      return;
    }

    const q = seg.toLowerCase();
    const matches = lgrAbbreviations
      .filter(
        (item) =>
          item.abbr.toLowerCase().startsWith(q) ||
          item.ja.toLowerCase().includes(q)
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
      warnBadgeEl.title = issues.join('\n');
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
        scheduleSave();
      });
      header.appendChild(btnSetStart);

      const btnSetEnd = document.createElement('button');
      btnSetEnd.className = 'btn btn-sm audio-only';
      btnSetEnd.textContent = '⏱ 終了';
      btnSetEnd.addEventListener('click', () => {
        entry.endSec = Number(audioPlayer.currentTime.toFixed(2));
        renderEntries();
        scheduleSave();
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
        scheduleSave();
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
            const converted = toIpa(surfInput.value);
            if (converted !== surfInput.value) {
              const pos = surfInput.selectionStart ?? converted.length;
              surfInput.value = converted;
              surfInput.setSelectionRange(pos, pos);
            }
          }
          token.surface = surfInput.value;
          updateTokenWarningUi(col, warnBadge, token);
          showLexiconSuggestions(surfInput, entryIdx, tokenIdx);
          scheduleSave();
        });
        surfInput.addEventListener('keydown', (e) => {
          if (e.key === ' ') {
            e.preventDefault();
            entry.tokens.splice(tokenIdx + 1, 0, { surface: '', gloss: '' });
            renderEntries();
            scheduleSave();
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
          scheduleSave();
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
            scheduleSave();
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
        scheduleSave();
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
        scheduleSave();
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
        scheduleSave();
      });
      linesBox.appendChild(notesInput);

      card.appendChild(linesBox);
      entriesContainer.appendChild(card);
    });

    updateExportUiState();
  }

  docTitleEl.addEventListener('input', () => {
    docState.title = docTitleEl.value;
    scheduleSave();
  });

  docLangEl.addEventListener('input', () => {
    docState.language = docLangEl.value;
    scheduleSave();
  });

  toggleAudioModeEl.addEventListener('change', applyAudioMode);

  toggleIgnoreWarningsEl.addEventListener('change', () => {
    renderEntries();
  });

  btnPickAudioEl.addEventListener('click', () => {
    vscode.postMessage({ type: 'pickAudioFile' });
  });

  document.getElementById('btnPickLexicon').addEventListener('click', () => {
    vscode.postMessage({ type: 'pickLexiconFile' });
  });

  document.getElementById('btnToggleLgrHelp').addEventListener('click', () => {
    lgrHelpPanelEl.classList.toggle('hidden');
  });

  document.getElementById('btnCloseLgrHelp').addEventListener('click', () => {
    lgrHelpPanelEl.classList.add('hidden');
  });

  lgrSearchInputEl.addEventListener('input', () => {
    renderLgrAbbrGrid(lgrSearchInputEl.value);
  });

  document.getElementById('btnToggleIpaConfig').addEventListener('click', () => {
    ipaConfigInputEl.value = ipaSymbols.join(' ');
    ipaConfigPanelEl.classList.toggle('hidden');
  });

  document.getElementById('btnCancelIpaConfig').addEventListener('click', () => {
    ipaConfigPanelEl.classList.add('hidden');
  });

  document.getElementById('btnSaveIpaConfig').addEventListener('click', () => {
    const nextSymbols = ipaConfigInputEl.value
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    ipaSymbols = nextSymbols;
    renderIpaPalette();
    ipaConfigPanelEl.classList.add('hidden');
    vscode.postMessage({ type: 'saveIpaSymbols', symbols: nextSymbols });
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

  document.getElementById('btnPlayPause').addEventListener('click', () => {
    segmentEndSec = null;
    if (audioPlayer.paused) {
      audioPlayer.play();
    } else {
      audioPlayer.pause();
    }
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

  document.getElementById('btnAddEntry').addEventListener('click', () => {
    docState.entries.push({
      id: docState.entries.length + 1,
      tokens: [{ surface: '', gloss: '' }],
      translation: '',
      notes: ''
    });
    renderEntries();
    scheduleSave();
  });

  function sendExportMessage(type) {
    const format = exportFormatEl.value;
    if (format === 'textgrid' && inspectTextGridTimestamps(docState.entries).exportedCount === 0) {
      updateExportUiState();
      return;
    }
    const sourceOnly = exportSourceOnlyEl.checked;
    const smallCaps = exportSmallCapsEl.checked;
    vscode.postMessage({
      type,
      format,
      sourceOnly,
      smallCaps,
      audioDuration: getAudioDuration()
    });
  }

  exportFormatEl.addEventListener('change', updateExportUiState);
  btnCopyExportEl.addEventListener('click', () => sendExportMessage('copyExport'));
  btnDownloadExportEl.addEventListener('click', () => sendExportMessage('downloadExport'));
  btnExportEl.addEventListener('click', () => sendExportMessage('exportFile'));

  window.addEventListener('keydown', (e) => {
    if (!toggleAudioModeEl.checked) {
      return;
    }
    if (e.ctrlKey && e.code === 'Space') {
      e.preventDefault();
      if (audioPlayer.paused) {
        audioPlayer.play();
      } else {
        audioPlayer.pause();
      }
    } else if (e.ctrlKey && e.key === 'ArrowLeft') {
      e.preventDefault();
      audioPlayer.currentTime = Math.max(0, audioPlayer.currentTime - 2);
    } else if (e.ctrlKey && e.key === 'ArrowRight') {
      e.preventDefault();
      audioPlayer.currentTime = audioPlayer.currentTime + 2;
    }
  });

  window.addEventListener('message', (event) => {
    const msg = event.data;
    if (msg.type === 'loadDocument') {
      docState = msg.document;
      ipaSymbols = Array.isArray(msg.ipaSymbols) ? msg.ipaSymbols : [];
      lexicon = Array.isArray(msg.lexicon) ? msg.lexicon : [];
      lgrAbbreviations = Array.isArray(msg.lgrAbbreviations) ? msg.lgrAbbreviations : [];
      docTitleEl.value = docState.title || '';
      docLangEl.value = docState.language || '';
      toggleAudioModeEl.checked = Boolean(docState.audioPath);
      applyAudioMode();
      updateAudioUi(docState.audioPath, msg.audioUri);
      renderIpaPalette();
      renderLgrAbbrGrid();
      renderEntries();
    } else if (msg.type === 'configUpdated') {
      ipaSymbols = Array.isArray(msg.ipaSymbols) ? msg.ipaSymbols : [];
      lexicon = Array.isArray(msg.lexicon) ? msg.lexicon : [];
      renderIpaPalette();
    } else if (msg.type === 'audioUpdated') {
      docState.audioPath = msg.audioPath;
      if (msg.audioPath) {
        toggleAudioModeEl.checked = true;
        applyAudioMode();
      }
      updateAudioUi(msg.audioPath, msg.audioUri);
    }
  });

  vscode.postMessage({ type: 'ready' });
})();
