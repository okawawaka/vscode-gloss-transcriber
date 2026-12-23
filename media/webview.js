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

  let docState = {
    version: 1,
    title: '',
    language: '',
    audioPath: '',
    entries: []
  };
  let ipaSymbols = [];
  let lexicon = [];
  let activeInput = null;
  let saveTimer = null;
  let segmentEndSec = null;

  const docTitleEl = document.getElementById('docTitle');
  const docLangEl = document.getElementById('docLanguage');
  const toggleIpaEl = document.getElementById('toggleIpa');
  const audioPlayer = document.getElementById('audioPlayer');
  const audioControlsEl = document.getElementById('audioControls');
  const btnPickAudioEl = document.getElementById('btnPickAudio');
  const audioFileNameEl = document.getElementById('audioFileName');
  const entriesContainer = document.getElementById('entriesContainer');
  const ipaPaletteEl = document.getElementById('ipaPalette');
  const ipaConfigPanelEl = document.getElementById('ipaConfigPanel');
  const ipaConfigInputEl = document.getElementById('ipaConfigInput');
  const lexiconPopupEl = document.getElementById('lexiconPopup');

  function scheduleSave() {
    if (saveTimer) {
      clearTimeout(saveTimer);
    }
    saveTimer = setTimeout(() => {
      vscode.postMessage({ type: 'updateDocument', document: docState });
    }, 150);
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
        if (!activeInput) {
          return;
        }
        const start = activeInput.selectionStart ?? activeInput.value.length;
        const end = activeInput.selectionEnd ?? activeInput.value.length;
        const val = activeInput.value;
        activeInput.value = val.slice(0, start) + ch + val.slice(end);
        activeInput.setSelectionRange(start + ch.length, start + ch.length);
        activeInput.dispatchEvent(new Event('input', { bubbles: true }));
      });
      ipaPaletteEl.appendChild(btn);
    }
  }

  function hideLexiconPopup() {
    lexiconPopupEl.classList.add('hidden');
    lexiconPopupEl.innerHTML = '';
  }

  function showLexiconSuggestions(inputEl, entryIdx, tokenIdx) {
    const query = inputEl.value.trim().toLowerCase();
    if (!query || lexicon.length === 0) {
      hideLexiconPopup();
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
      hideLexiconPopup();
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
        hideLexiconPopup();
        renderEntries();
        scheduleSave();
      });
      lexiconPopupEl.appendChild(row);
    }

    lexiconPopupEl.classList.remove('hidden');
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
      timeSpan.className = 'time-badge';
      const startTxt = typeof entry.startSec === 'number' ? `${entry.startSec.toFixed(1)}s` : '--';
      const endTxt = typeof entry.endSec === 'number' ? `${entry.endSec.toFixed(1)}s` : '--';
      timeSpan.textContent = `[${startTxt} - ${endTxt}]`;
      header.appendChild(timeSpan);

      const btnSetStart = document.createElement('button');
      btnSetStart.className = 'btn btn-sm';
      btnSetStart.textContent = '⏱ 開始';
      btnSetStart.addEventListener('click', () => {
        entry.startSec = Number(audioPlayer.currentTime.toFixed(2));
        renderEntries();
        scheduleSave();
      });
      header.appendChild(btnSetStart);

      const btnSetEnd = document.createElement('button');
      btnSetEnd.className = 'btn btn-sm';
      btnSetEnd.textContent = '⏱ 終了';
      btnSetEnd.addEventListener('click', () => {
        entry.endSec = Number(audioPlayer.currentTime.toFixed(2));
        renderEntries();
        scheduleSave();
      });
      header.appendChild(btnSetEnd);

      const btnPlaySeg = document.createElement('button');
      btnPlaySeg.className = 'btn btn-sm';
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

        const surfInput = document.createElement('input');
        surfInput.type = 'text';
        surfInput.className = 'token-surface';
        surfInput.placeholder = '原語';
        surfInput.value = token.surface;
        surfInput.addEventListener('focus', () => {
          activeInput = surfInput;
        });
        surfInput.addEventListener('blur', () => {
          setTimeout(hideLexiconPopup, 150);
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
        glossInput.addEventListener('input', () => {
          token.gloss = glossInput.value;
          scheduleSave();
        });

        const actions = document.createElement('div');
        actions.className = 'token-actions';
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
  }

  docTitleEl.addEventListener('input', () => {
    docState.title = docTitleEl.value;
    scheduleSave();
  });

  docLangEl.addEventListener('input', () => {
    docState.language = docLangEl.value;
    scheduleSave();
  });

  btnPickAudioEl.addEventListener('click', () => {
    vscode.postMessage({ type: 'pickAudioFile' });
  });

  document.getElementById('btnPickLexicon').addEventListener('click', () => {
    vscode.postMessage({ type: 'pickLexiconFile' });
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

  document.getElementById('btnExport').addEventListener('click', () => {
    const format = document.getElementById('exportFormat').value;
    const sourceOnly = document.getElementById('exportSourceOnly').checked;
    vscode.postMessage({ type: 'exportFile', format, sourceOnly });
  });

  window.addEventListener('keydown', (e) => {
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
      docTitleEl.value = docState.title || '';
      docLangEl.value = docState.language || '';
      updateAudioUi(docState.audioPath, msg.audioUri);
      renderIpaPalette();
      renderEntries();
    } else if (msg.type === 'configUpdated') {
      ipaSymbols = Array.isArray(msg.ipaSymbols) ? msg.ipaSymbols : [];
      lexicon = Array.isArray(msg.lexicon) ? msg.lexicon : [];
      renderIpaPalette();
    } else if (msg.type === 'audioUpdated') {
      docState.audioPath = msg.audioPath;
      updateAudioUi(msg.audioPath, msg.audioUri);
    }
  });

  vscode.postMessage({ type: 'ready' });
})();
