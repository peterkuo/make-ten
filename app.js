'use strict';

(() => {
  const E = window.MakeTenEngine;
  if (!E) throw Error('MakeTenEngine missing');

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const LANG_KEY = 'make-ten:lang';
  const HELP_BOLD_KEYS = new Set(['helpGoal', 'helpControls', 'helpModes', 'helpShortcut', 'soundNote']);

  const state = {
    lang: 'zh-TW',
    langPref: 'auto',
    store: E.createDefaultStorage(),
    mode: 'daily',
    refill: 'classic',
    dateKey: E.todayDateKey(),
    selectMode: 'rect',
    board: [],
    rngState: 0,
    score: 0,
    clears: 0,
    timeLeft: E.TIMED_SECONDS,
    timerRunning: false,
    timerStarted: false,
    finished: false,
    finishReason: '',
    isNewBest: false,
    undoStack: [],
    hint: null,
    movesCount: 0,
    curveRefill: 'drop',
    // Selection state
    dragging: false,
    pointerId: null,
    anchor: null,
    currentCell: null,
    chain: [],
    chainDragged: false,
    tapAnchor: null, // For two-tap rectangle selection & keyboard selection
    focusCell: { r: 0, c: 0 },
    restartArmed: false,
    restartTimer: 0,
    timerId: 0,
    toastTimer: 0,
    toastFadeTimer: 0,
    audioCtx: null,
    lastTickAt: 0,
    clearingLock: false,
    clearingTimer: 0,
    overFlashTimer: 0,
    tileEls: [] // 2D array [r][c]
  };

  const els = {};

  function byId(id) {
    return document.getElementById(id);
  }

  function safeStorageGet(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  function safeStorageSet(key, value) {
    try { localStorage.setItem(key, value); return true; } catch { return false; }
  }

  function safeStorageRemove(key) {
    try { localStorage.removeItem(key); } catch { /* ignore restricted storage */ }
  }

  function loadStore() {
    const raw = safeStorageGet(E.STORAGE_KEY);
    if (!raw) return E.createDefaultStorage();
    try {
      return E.sanitizeStorage(JSON.parse(raw));
    } catch {
      return E.createDefaultStorage();
    }
  }

  function slotKey(mode, refill) {
    return mode + ':' + (mode === 'daily' ? 'classic' : refill);
  }

  function buildGameSnapshot() {
    return {
      mode: state.mode,
      refill: state.mode === 'daily' ? 'classic' : state.refill,
      dateKey: state.dateKey,
      board: E.cloneBoard(state.board),
      rngState: state.rngState,
      score: state.score,
      clears: state.clears,
      timeLeft: state.mode === 'timed' ? Math.max(0, Math.round(state.timeLeft)) : 0,
      started: state.timerStarted,
      finished: state.finished,
      finishReason: state.finishReason
    };
  }

  function saveStore() {
    state.store.schemaVersion = E.SCHEMA_VERSION;
    state.store.prefs.selectMode = state.selectMode;
    state.store.prefs.refillDaily = 'classic';
    if (state.mode === 'timed') state.store.prefs.refillTimed = state.refill;
    if (state.mode === 'zen') state.store.prefs.refillZen = state.refill;
    const snap = buildGameSnapshot();
    state.store.activeGame = snap;
    if (!state.store.savedGames || typeof state.store.savedGames !== 'object') {
      state.store.savedGames = {};
    }
    state.store.savedGames[slotKey(snap.mode, snap.refill)] = snap;
    safeStorageSet(E.STORAGE_KEY, JSON.stringify(state.store));
  }

  function msg(key) {
    const dict = messages[state.lang] || messages.en;
    return dict[key] ?? messages.en[key] ?? key;
  }

  function setFormattedText(el, rawText) {
    if (!el) return;
    const text = String(rawText || '');
    el.replaceChildren();
    const parts = text.split(/(\*\*[^*]+\*\*)/g);
    for (const part of parts) {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        const strong = document.createElement('strong');
        strong.textContent = part.slice(2, -2);
        el.append(strong);
      } else if (part) {
        el.append(document.createTextNode(part));
      }
    }
  }

  function renderVersionBadge() {
    if (!els.version) return;
    els.version.replaceChildren();
    const releaseText = (typeof RELEASE === 'string' && RELEASE) ? RELEASE : 'v001';
    els.version.append(document.createTextNode(releaseText + ' · Beta '));
    const byline = document.createElement('span');
    byline.className = 'byline';
    byline.textContent = 'by TaiOne';
    els.version.append(byline);
  }

  function populateLanguageSelect() {
    const sel = els.language;
    sel.replaceChildren();
    const autoOpt = document.createElement('option');
    autoOpt.value = 'auto';
    autoOpt.textContent = msg('auto');
    sel.append(autoOpt);
    for (const [code, dict] of Object.entries(messages)) {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = dict.name || code;
      sel.append(opt);
    }
    sel.value = state.langPref;
  }

  function applyLanguage(pref) {
    state.langPref = pref || 'auto';
    const nextLang = state.langPref === 'auto'
      ? detectLanguage(navigator.languages, navigator.language)
      : (messages[state.langPref] ? state.langPref : 'en');
    state.lang = nextLang;
    document.documentElement.lang = nextLang;
    document.documentElement.dir = nextLang === 'ar' ? 'rtl' : 'ltr';
    document.title = msg('title');

    populateLanguageSelect();
    els.language.setAttribute('aria-label', msg('language'));
    els.help.setAttribute('aria-label', msg('help'));
    els.close.setAttribute('aria-label', msg('close'));
    els.resultClose.setAttribute('aria-label', msg('close'));
    els.statsClose.setAttribute('aria-label', msg('close'));
    els.boardGrid.setAttribute('aria-label', msg('gridAria'));
    els.hintBtn.setAttribute('aria-label', msg('hint'));
    els.undoBtn.setAttribute('aria-label', msg('undo'));
    els.restartBtn.setAttribute('aria-label', msg('restart'));
    els.statsBtn.setAttribute('aria-label', msg('stats'));
    els.soundBtn.setAttribute('aria-label', msg('soundShort'));
    els.shareBtn.setAttribute('aria-label', msg('share'));
    els.moreApps.setAttribute('aria-label', msg('moreApps'));

    for (const node of document.querySelectorAll('[data-text]')) {
      const key = node.dataset.text;
      if (!key) continue;
      if (HELP_BOLD_KEYS.has(key)) setFormattedText(node, msg(key));
      else node.textContent = msg(key);
    }

    renderVersionBadge();
    updateUI();
  }

  function showToast(text, durationMs = 1900) {
    if (!els.toast) return;
    clearTimeout(state.toastTimer);
    clearTimeout(state.toastFadeTimer);
    els.toast.textContent = text;
    els.toast.classList.remove('is-fading');
    if (typeof els.toast.showPopover === 'function') {
      try {
        if (els.toast.matches(':popover-open')) els.toast.hidePopover();
        els.toast.showPopover();
      } catch {
        els.toast.classList.add('is-open');
      }
    } else {
      els.toast.classList.add('is-open');
    }
    state.toastFadeTimer = setTimeout(() => {
      els.toast.classList.add('is-fading');
    }, Math.max(400, durationMs - 240));
    state.toastTimer = setTimeout(() => {
      if (typeof els.toast.hidePopover === 'function') {
        try {
          if (els.toast.matches(':popover-open')) els.toast.hidePopover();
        } catch { /* ignore */ }
      }
      els.toast.classList.remove('is-open', 'is-fading');
    }, durationMs);
  }

  // Gentle wooden marimba tone — created lazily only after interaction, zero keep-alive nodes.
  function playTone(kind, count) {
    if (!state.store.prefs.sound) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!state.audioCtx) state.audioCtx = new AudioCtx();
      const ctx = state.audioCtx;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      if (kind === 'clear') {
        const baseFreq = 392 + Math.min(4, Math.max(0, (count || 2) - 2)) * 55;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(baseFreq, now);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.25, now + 0.08);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.075, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.18);
      } else if (kind === 'over') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(196, now);
        osc.frequency.linearRampToValueAtTime(165, now + 0.08);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.04, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
        osc.start(now);
        osc.stop(now + 0.12);
      } else if (kind === 'finish') {
        [392, 493.88, 587.33].forEach((freq, i) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'triangle';
          o.frequency.value = freq;
          o.connect(g);
          g.connect(ctx.destination);
          const t = now + i * 0.085;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.06, t + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
          o.start(t);
          o.stop(t + 0.26);
        });
        osc.disconnect();
        gain.disconnect();
      }
    } catch { /* audio restricted or unavailable */ }
  }

  function formatTime(sec) {
    const clamped = Math.max(0, Math.ceil(sec));
    const m = Math.floor(clamped / 60);
    const s = clamped % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function defaultRefillForMode(mode) {
    if (mode === 'daily') return 'classic';
    if (mode === 'timed') return state.store.prefs.refillTimed || 'drop';
    return state.store.prefs.refillZen || 'drop';
  }

  function seedKeyForRound(mode, dateKey) {
    if (mode === 'daily') return 'daily:' + dateKey;
    return mode + ':' + Date.now() + ':' + Math.random().toString(36).slice(2, 8);
  }

  function buildBoardDom() {
    els.boardGrid.replaceChildren();
    state.tileEls = [];
    for (let r = 0; r < E.ROWS; r++) {
      const rowEls = [];
      for (let c = 0; c < E.COLS; c++) {
        const el = document.createElement('div');
        el.className = 'tile';
        el.setAttribute('role', 'gridcell');
        el.dataset.r = String(r);
        el.dataset.c = String(c);
        els.boardGrid.append(el);
        rowEls.push(el);
      }
      state.tileEls.push(rowEls);
    }
  }

  function renderBoard(animMap) {
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (let r = 0; r < E.ROWS; r++) {
      for (let c = 0; c < E.COLS; c++) {
        const el = state.tileEls[r]?.[c];
        if (!el) continue;
        const v = state.board[r][c];
        el.textContent = v > 0 ? String(v) : '';
        el.dataset.empty = v > 0 ? 'false' : 'true';
        el.setAttribute('aria-label', v > 0 ? String(v) : '');
        el.classList.remove('is-selected', 'is-match', 'is-over', 'is-hint', 'is-clearing', 'is-multi', 'is-dropping');
        el.style.transform = '';
        el.style.opacity = '';
        const isFocus = r === state.focusCell.r && c === state.focusCell.c &&
          document.activeElement === els.boardGrid;
        el.classList.toggle('is-focus', isFocus);

        if (animMap && !reduceMotion) {
          const anim = animMap.get(E.cellKey(r, c));
          if (anim) {
            el.style.transform = `translateY(${-anim.delta * 100}%)`;
            if (anim.isNew) el.style.opacity = '0.25';
            void el.offsetHeight; // commit starting offset for transition
            requestAnimationFrame(() => {
              el.classList.add('is-dropping');
              el.style.transform = '';
              el.style.opacity = '';
            });
          }
        }
      }
    }
    renderHintOverlay();
    renderSelectionVisuals();
  }

  function getActiveSelectionCells() {
    if (state.selectMode === 'rect') {
      const a = state.dragging ? state.anchor : state.tapAnchor;
      const b = state.dragging ? state.currentCell : state.tapAnchor;
      if (!a || !b) return [];
      return E.rectCells(state.board, a, b);
    }
    return state.chain
      .map(pt => ({ r: pt.r, c: pt.c, v: state.board[pt.r]?.[pt.c] || 0 }))
      .filter(pt => pt.v > 0);
  }

  function cellCenterSvg(r, c) {
    return {
      x: (c + 0.5) * 100,
      y: (r + 0.5) * 100
    };
  }

  function renderSelectionVisuals() {
    const cells = getActiveSelectionCells();
    const sum = E.sumCells(cells);
    const visualState = cells.length === 0 ? 'idle' : (sum === E.TARGET_SUM ? 'match' : (sum > E.TARGET_SUM ? 'over' : 'active'));

    // Reset highlight classes
    for (let r = 0; r < E.ROWS; r++) {
      for (let c = 0; c < E.COLS; c++) {
        state.tileEls[r]?.[c]?.classList.remove('is-selected', 'is-match', 'is-over');
      }
    }

    if (cells.length > 0) {
      const cls = visualState === 'match' ? 'is-match' : (visualState === 'over' ? 'is-over' : 'is-selected');
      for (const cell of cells) {
        state.tileEls[cell.r]?.[cell.c]?.classList.add(cls);
      }
    }

    // Rectangle overlay
    if (state.selectMode === 'rect' && state.dragging && state.anchor && state.currentCell) {
      const { r1, c1, r2, c2 } = E.normalizeRect(state.anchor, state.currentCell);
      const tl = state.tileEls[r1]?.[c1];
      const br = state.tileEls[r2]?.[c2];
      if (tl && br) {
        const frameRect = els.boardFrame.getBoundingClientRect();
        const aRect = tl.getBoundingClientRect();
        const bRect = br.getBoundingClientRect();
        els.selectOverlay.hidden = false;
        els.selectOverlay.dataset.state = visualState;
        els.selectOverlay.style.left = (aRect.left - frameRect.left - 2) + 'px';
        els.selectOverlay.style.top = (aRect.top - frameRect.top - 2) + 'px';
        els.selectOverlay.style.width = (bRect.right - aRect.left + 4) + 'px';
        els.selectOverlay.style.height = (bRect.bottom - aRect.top + 4) + 'px';
      }
    } else {
      els.selectOverlay.hidden = true;
    }

    // Chain SVG polyline overlay
    els.chainOverlay.replaceChildren();
    if (state.selectMode === 'chain' && state.chain.length > 1) {
      const poly = document.createElementNS(SVG_NS, 'polyline');
      poly.setAttribute('points', state.chain.map(pt => {
        const p = cellCenterSvg(pt.r, pt.c);
        return p.x.toFixed(1) + ',' + p.y.toFixed(1);
      }).join(' '));
      poly.setAttribute('fill', 'none');
      poly.setAttribute('stroke', visualState === 'match' ? '#286448' : (visualState === 'over' ? '#9b4536' : '#355e4d'));
      poly.setAttribute('stroke-width', '14');
      poly.setAttribute('stroke-linecap', 'round');
      poly.setAttribute('stroke-linejoin', 'round');
      poly.setAttribute('stroke-opacity', '0.52');
      els.chainOverlay.append(poly);
    }

    // Sum meter (fixed height, never shifts layout)
    els.sumMeter.dataset.state = visualState;
    if (visualState === 'idle') {
      els.sumLabel.textContent = msg('selectHint');
      els.sumValue.textContent = '—';
    } else if (visualState === 'match') {
      els.sumLabel.textContent = msg('sumMatch');
      els.sumValue.textContent = String(sum);
    } else if (visualState === 'over') {
      els.sumLabel.textContent = msg('sumOver');
      els.sumValue.textContent = String(sum);
    } else {
      els.sumLabel.textContent = msg('sumLabel');
      els.sumValue.textContent = String(sum);
    }
  }

  function renderHintOverlay() {
    els.hintOverlay.replaceChildren();
    for (let r = 0; r < E.ROWS; r++) {
      for (let c = 0; c < E.COLS; c++) {
        state.tileEls[r]?.[c]?.classList.remove('is-hint');
      }
    }
    if (!state.hint || !Array.isArray(state.hint.cells)) return;
    for (const cell of state.hint.cells) {
      state.tileEls[cell.r]?.[cell.c]?.classList.add('is-hint');
    }
    if (state.hint.type === 'chain' && state.hint.cells.length > 1) {
      // Draw short gap connectors strictly between tile outer edges in uniform 700x900 SVG units.
      for (let i = 1; i < state.hint.cells.length; i++) {
        const a = cellCenterSvg(state.hint.cells[i - 1].r, state.hint.cells[i - 1].c);
        const b = cellCenterSvg(state.hint.cells[i].r, state.hint.cells[i].c);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const padX = dx === 0 ? 0 : Math.sign(dx) * 44;
        const padY = dy === 0 ? 0 : Math.sign(dy) * 44;
        const seg = document.createElementNS(SVG_NS, 'line');
        seg.setAttribute('x1', (a.x + padX).toFixed(1));
        seg.setAttribute('y1', (a.y + padY).toFixed(1));
        seg.setAttribute('x2', (b.x - padX).toFixed(1));
        seg.setAttribute('y2', (b.y - padY).toFixed(1));
        seg.setAttribute('stroke', '#355e4d');
        seg.setAttribute('stroke-width', '9');
        seg.setAttribute('stroke-linecap', 'round');
        seg.setAttribute('stroke-opacity', '0.68');
        els.hintOverlay.append(seg);
      }
    }
  }

  function updateMovesCount() {
    state.movesCount = E.countMoves(state.board, state.selectMode, 99);
  }

  function updateUI() {
    // Mode tabs
    els.modeDaily.setAttribute('aria-selected', String(state.mode === 'daily'));
    els.modeTimed.setAttribute('aria-selected', String(state.mode === 'timed'));
    els.modeZen.setAttribute('aria-selected', String(state.mode === 'zen'));

    // Select & refill segmented toggles
    els.selectRect.setAttribute('aria-pressed', String(state.selectMode === 'rect'));
    els.selectChain.setAttribute('aria-pressed', String(state.selectMode === 'chain'));
    els.refillClassic.setAttribute('aria-pressed', String(state.refill === 'classic'));
    els.refillDrop.setAttribute('aria-pressed', String(state.refill === 'drop'));
    const hideRefill = state.mode === 'daily';
    if (els.refillGroup) els.refillGroup.hidden = hideRefill;
    if (els.switchRow) els.switchRow.classList.toggle('is-single', hideRefill);

    // HUD
    els.statPrimaryLabel.textContent = msg('score');
    els.statPrimary.textContent = String(state.score);

    if (state.mode === 'timed') {
      els.statSecondaryLabel.textContent = msg('time');
      els.statSecondary.textContent = formatTime(state.timeLeft);
      els.statSecondary.classList.toggle('is-urgent', state.timerStarted && state.timeLeft <= 15);
    } else {
      els.statSecondaryLabel.textContent = msg('remainingLabel');
      els.statSecondary.textContent = String(E.countLiving(state.board));
      els.statSecondary.classList.remove('is-urgent');
    }

    // Meta line
    if (state.mode === 'daily') {
      const done = Boolean(state.store.daily[state.dateKey]?.completed);
      const streak = state.store.streak.count;
      const parts = [state.dateKey];
      if (done) parts.push(msg('dailyDone'));
      if (streak > 0) parts.push(msg('streakLabel') + ' ' + streak);
      els.modeMetaText.textContent = parts.join(' · ');
    } else if (state.mode === 'timed') {
      const best = state.store.timedBest[state.refill] || 0;
      if (state.timerStarted && !state.timerRunning && !state.finished) {
        els.modeMetaText.textContent = msg('pausedResume') + (best > 0 ? ' · ' + msg('bestLabel') + ' ' + best : '');
      } else {
        els.modeMetaText.textContent = state.timerStarted
          ? msg('bestLabel') + ' ' + best
          : msg('timedReady') + (best > 0 ? ' · ' + msg('bestLabel') + ' ' + best : '');
      }
    } else {
      const best = state.store.zenBest[state.refill] || 0;
      els.modeMetaText.textContent = best > 0 ? msg('bestLabel') + ' ' + best : '';
    }

    // Undo button: disabled in timed mode or when stack empty
    els.undoBtn.disabled = state.mode === 'timed' || state.undoStack.length === 0 || state.finished;
    els.hintBtn.disabled = state.finished || state.movesCount === 0;

    // Sound icon
    const on = Boolean(state.store.prefs.sound);
    els.soundBtn.setAttribute('aria-pressed', String(on));
    els.soundIconOn.hidden = !on;
    els.soundIconOff.hidden = on;

    // Restart armed state
    els.restartBtn.setAttribute('aria-pressed', String(state.restartArmed));
    els.restartLabel.textContent = state.restartArmed ? msg('restartArm') : msg('restart');

    window.__makeTenCanUpdate = () => !state.timerRunning && state.score === 0;
  }

  function clearSelection() {
    state.dragging = false;
    state.pointerId = null;
    state.anchor = null;
    state.currentCell = null;
    state.chain = [];
    state.tapAnchor = null;
    renderSelectionVisuals();
  }

  function disarmRestart() {
    state.restartArmed = false;
    clearTimeout(state.restartTimer);
    if (els.restartBtn) {
      els.restartBtn.setAttribute('aria-pressed', 'false');
      els.restartLabel.textContent = msg('restart');
    }
  }

  function stopTimer() {
    state.timerRunning = false;
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = 0;
    }
  }

  function startTimerIfNeeded() {
    if (state.mode !== 'timed' || state.finished || state.timerRunning) return;
    if (els.helpDialog.open || els.statsDialog.open || els.resultDialog.open) return;
    state.timerStarted = true;
    state.timerRunning = true;
    state.lastTickAt = Date.now();
    updateUI();
    state.timerId = setInterval(() => {
      if (!state.timerRunning || document.hidden || els.helpDialog.open || els.statsDialog.open || els.resultDialog.open) {
        state.lastTickAt = Date.now();
        return;
      }
      const now = Date.now();
      const dt = Math.min(1.5, Math.max(0, (now - state.lastTickAt) / 1000));
      state.lastTickAt = now;
      state.timeLeft = Math.max(0, state.timeLeft - dt);
      els.statSecondary.textContent = formatTime(state.timeLeft);
      els.statSecondary.classList.toggle('is-urgent', state.timeLeft <= 15);
      if (state.timeLeft <= 0) {
        finishRound('timeUp');
      }
    }, 120);
  }

  function pauseTimerForOverlay() {
    if (state.timerRunning) {
      state.lastTickAt = Date.now();
    }
  }

  function cancelPendingClear() {
    if (state.clearingTimer) {
      clearTimeout(state.clearingTimer);
      state.clearingTimer = 0;
    }
    state.clearingLock = false;
  }

  function startRound(mode, refill, dateKey) {
    stopTimer();
    cancelPendingClear();
    disarmRestart();
    state.mode = E.VALID_MODES.includes(mode) ? mode : 'daily';
    state.refill = state.mode === 'daily'
      ? 'classic'
      : (E.VALID_REFILLS.includes(refill) ? refill : defaultRefillForMode(state.mode));
    state.dateKey = E.isValidDateKey(dateKey) ? dateKey : E.todayDateKey();
    const gen = E.generateBoard(seedKeyForRound(state.mode, state.dateKey));
    state.board = gen.board;
    state.rngState = gen.rngState;
    state.score = 0;
    state.clears = 0;
    state.timeLeft = E.TIMED_SECONDS;
    state.timerStarted = false;
    state.finished = false;
    state.finishReason = '';
    state.isNewBest = false;
    state.undoStack = [];
    state.hint = null;
    clearSelection();
    updateMovesCount();
    renderBoard();
    updateUI();
    saveStore();
  }

  function restoreSlot(g) {
    stopTimer();
    cancelPendingClear();
    disarmRestart();
    state.mode = g.mode;
    state.refill = g.mode === 'daily' ? 'classic' : g.refill;
    state.dateKey = g.dateKey;
    state.board = E.cloneBoard(g.board);
    state.rngState = g.rngState;
    state.score = g.score;
    state.clears = g.clears;
    state.timeLeft = g.mode === 'timed' ? Math.max(0, g.timeLeft) : 0;
    state.timerStarted = g.mode === 'timed' && g.started && !g.finished;
    state.finished = g.finished;
    state.finishReason = g.finishReason;
    state.isNewBest = false;
    state.undoStack = [];
    state.hint = null;
    clearSelection();
    updateMovesCount();
    renderBoard();
    updateUI();
    saveStore();
  }

  function switchToMode(nextMode, nextRefill) {
    if (state.clearingLock) return;
    saveStore();
    const effectiveMode = E.VALID_MODES.includes(nextMode) ? nextMode : 'daily';
    const effectiveRefill = effectiveMode === 'daily'
      ? 'classic'
      : (E.VALID_REFILLS.includes(nextRefill) ? nextRefill : defaultRefillForMode(effectiveMode));
    const saved = state.store.savedGames?.[slotKey(effectiveMode, effectiveRefill)];
    const canRestore = saved && !saved.finished &&
      (effectiveMode !== 'daily' || saved.dateKey === E.todayDateKey()) &&
      (saved.score > 0 || (effectiveMode === 'timed' && saved.started));
    if (canRestore) {
      restoreSlot(saved);
    } else {
      startRound(effectiveMode, effectiveRefill, E.todayDateKey());
    }
  }

  function recordCompletion() {
    state.isNewBest = false;
    if (state.mode === 'daily') {
      const prev = state.store.daily[state.dateKey] || { classic: 0, drop: 0, completed: false };
      if (state.score > (prev[state.refill] || 0)) {
        prev[state.refill] = state.score;
        state.isNewBest = true;
      }
      prev.completed = true;
      state.store.daily[state.dateKey] = prev;
      if (state.store.streak.lastDate !== state.dateKey) {
        const yest = E.previousDateKey(state.dateKey);
        state.store.streak.count = state.store.streak.lastDate === yest
          ? state.store.streak.count + 1
          : 1;
        state.store.streak.lastDate = state.dateKey;
      }
    } else if (state.mode === 'timed') {
      const bestBefore = state.store.timedBest[state.refill] || 0;
      if (state.score > bestBefore) {
        state.store.timedBest[state.refill] = state.score;
        state.isNewBest = true;
      }
      state.store.timedHistory.push({
        score: state.score,
        refill: state.refill,
        at: E.todayDateKey()
      });
      if (state.store.timedHistory.length > E.MAX_TIMED_HISTORY) {
        state.store.timedHistory = state.store.timedHistory.slice(-E.MAX_TIMED_HISTORY);
      }
    } else {
      const bestBefore = state.store.zenBest[state.refill] || 0;
      if (state.score > bestBefore) {
        state.store.zenBest[state.refill] = state.score;
        state.isNewBest = true;
      }
    }
  }

  function updateBestLive() {
    if (state.mode === 'daily') {
      const prev = state.store.daily[state.dateKey] || { classic: 0, drop: 0, completed: false };
      if (state.score > (prev[state.refill] || 0)) {
        prev[state.refill] = state.score;
        state.store.daily[state.dateKey] = prev;
      }
    } else if (state.mode === 'zen') {
      if (state.score > (state.store.zenBest[state.refill] || 0)) {
        state.store.zenBest[state.refill] = state.score;
      }
    }
  }

  function finishRound(reason) {
    if (state.finished) return;
    stopTimer();
    clearSelection();
    state.hint = null;
    state.finished = true;
    state.finishReason = reason;
    recordCompletion();
    saveStore();
    updateUI();
    playTone('finish');
    openResultDialog();
  }

  function renderPBCurve(svgEl, metaEl, emptyEl, refillMode) {
    if (!svgEl) return;
    svgEl.replaceChildren();
    const series = E.computePBSeries(state.store.timedHistory, refillMode);
    if (metaEl) {
      metaEl.textContent = series.count > 0
        ? msg('bestLabel') + ' ' + series.best + ' · ' + series.count
        : '';
    }
    if (emptyEl) emptyEl.hidden = series.count > 0;
    if (series.count === 0) return;

    const W = 280, H = 96, PL = 18, PR = 14, PT = 14, PB = 18;
    const iw = W - PL - PR;
    const ih = H - PT - PB;
    const maxVal = Math.max(10, ...series.points.map(p => p.score));
    const xOf = idx => series.points.length === 1 ? PL + iw / 2 : PL + (idx / (series.points.length - 1)) * iw;
    const yOf = val => PT + ih - (val / maxVal) * ih;

    // Subtle horizontal grid lines
    for (const frac of [0, 0.5, 1]) {
      const y = PT + ih * (1 - frac);
      const line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('x1', String(PL));
      line.setAttribute('x2', String(W - PR));
      line.setAttribute('y1', y.toFixed(1));
      line.setAttribute('y2', y.toFixed(1));
      line.setAttribute('stroke', '#d8d1c4');
      line.setAttribute('stroke-width', '1');
      if (frac > 0) line.setAttribute('stroke-dasharray', '3 3');
      svgEl.append(line);
    }

    // PB step envelope line (subtle sage)
    const pbPoly = document.createElementNS(SVG_NS, 'polyline');
    pbPoly.setAttribute('fill', 'none');
    pbPoly.setAttribute('stroke', '#286448');
    pbPoly.setAttribute('stroke-width', '1.4');
    pbPoly.setAttribute('stroke-dasharray', '4 2.5');
    pbPoly.setAttribute('stroke-opacity', '0.6');
    pbPoly.setAttribute('points', series.points.map(p => `${xOf(p.index).toFixed(1)},${yOf(p.pb).toFixed(1)}`).join(' '));
    svgEl.append(pbPoly);

    // Actual run curve
    if (series.points.length > 1) {
      const poly = document.createElementNS(SVG_NS, 'polyline');
      poly.setAttribute('fill', 'none');
      poly.setAttribute('stroke', '#355e4d');
      poly.setAttribute('stroke-width', '2');
      poly.setAttribute('stroke-linejoin', 'round');
      poly.setAttribute('stroke-linecap', 'round');
      poly.setAttribute('points', series.points.map(p => `${xOf(p.index).toFixed(1)},${yOf(p.score).toFixed(1)}`).join(' '));
      svgEl.append(poly);
    }

    // Point markers
    for (const p of series.points) {
      const isPeak = p.score === series.best;
      const dot = document.createElementNS(SVG_NS, 'circle');
      dot.setAttribute('cx', xOf(p.index).toFixed(1));
      dot.setAttribute('cy', yOf(p.score).toFixed(1));
      dot.setAttribute('r', isPeak ? '4' : '2.7');
      dot.setAttribute('fill', isPeak ? '#286448' : '#fbf9f5');
      dot.setAttribute('stroke', '#355e4d');
      dot.setAttribute('stroke-width', '1.6');
      svgEl.append(dot);
    }

    // Max label
    const maxText = document.createElementNS(SVG_NS, 'text');
    maxText.setAttribute('x', String(PL));
    maxText.setAttribute('y', '10');
    maxText.setAttribute('fill', '#5d574f');
    maxText.setAttribute('font-size', '9');
    maxText.textContent = String(maxVal);
    svgEl.append(maxText);
  }

  function openResultDialog() {
    const titleKey = state.finishReason === 'timeUp'
      ? 'timeUpTitle'
      : (state.finishReason === 'clearedAll' ? 'clearedAllTitle' : 'noMovesTitle');
    const descKey = state.finishReason === 'timeUp'
      ? 'timeUpDesc'
      : (state.finishReason === 'clearedAll' ? 'clearedAllDesc' : 'noMovesDesc');
    els.resultTitle.textContent = msg(titleKey);
    els.resultDesc.textContent = state.isNewBest
      ? msg(descKey) + ' ' + msg('newBest')
      : msg(descKey);
    els.resultScore.textContent = String(state.score);

    const best = state.mode === 'daily'
      ? (state.store.daily[state.dateKey]?.[state.refill] || state.score)
      : (state.mode === 'timed'
        ? (state.store.timedBest[state.refill] || state.score)
        : (state.store.zenBest[state.refill] || state.score));
    els.resultBest.textContent = String(best);

    if (state.mode === 'daily') {
      els.resultExtraLabel.textContent = msg('streakLabel');
      els.resultExtra.textContent = String(state.store.streak.count);
    } else if (state.mode === 'timed') {
      els.resultExtraLabel.textContent = msg('moves');
      els.resultExtra.textContent = String(state.clears);
    } else {
      els.resultExtraLabel.textContent = msg('remainingLabel');
      els.resultExtra.textContent = String(E.countLiving(state.board));
    }

    const showCurve = state.mode === 'timed';
    els.resultCurveWrap.hidden = !showCurve;
    if (showCurve) {
      renderPBCurve(els.resultCurveSvg, els.resultCurveMeta, null, state.refill);
    }
    if (!els.resultDialog.open) els.resultDialog.showModal();
  }

  function openStatsDialog() {
    state.curveRefill = state.mode === 'timed' ? state.refill : state.curveRefill;
    els.statsStreak.textContent = String(state.store.streak.count);
    els.statsTimedDrop.textContent = String(state.store.timedBest.drop || 0);
    els.statsTimedClassic.textContent = String(state.store.timedBest.classic || 0);
    els.statsZenDrop.textContent = String(state.store.zenBest.drop || 0);
    els.statsZenClassic.textContent = String(state.store.zenBest.classic || 0);
    const todayRec = state.store.daily[E.todayDateKey()];
    els.statsDailyToday.textContent = String(todayRec ? Math.max(todayRec.classic || 0, todayRec.drop || 0) : 0);
    els.curveDropBtn.setAttribute('aria-pressed', String(state.curveRefill === 'drop'));
    els.curveClassicBtn.setAttribute('aria-pressed', String(state.curveRefill === 'classic'));
    renderPBCurve(els.statsCurveSvg, els.statsCurveMeta, els.statsCurveEmpty, state.curveRefill);
    pauseTimerForOverlay();
    if (!els.statsDialog.open) els.statsDialog.showModal();
  }

  function flashOverCells(cells) {
    clearTimeout(state.overFlashTimer);
    for (const cell of cells) {
      state.tileEls[cell.r]?.[cell.c]?.classList.add('is-over');
    }
    els.sumMeter.dataset.state = 'over';
    els.sumLabel.textContent = msg('sumOver');
    els.sumValue.textContent = String(E.sumCells(cells));
    state.overFlashTimer = setTimeout(() => {
      for (const cell of cells) {
        state.tileEls[cell.r]?.[cell.c]?.classList.remove('is-over');
      }
      renderSelectionVisuals();
    }, 260);
  }

  function applyCommittedMove(cells) {
    if (state.mode !== 'timed') {
      state.undoStack.push({
        board: E.cloneBoard(state.board),
        rngState: state.rngState,
        score: state.score,
        clears: state.clears
      });
      if (state.undoStack.length > E.MAX_UNDO) state.undoStack.shift();
    }

    state.hint = null;
    disarmRestart();
    const res = E.applyClear(state.board, cells, state.refill, state.rngState);
    state.board = res.board;
    state.rngState = res.rngState;
    state.score += res.removedCount;
    state.clears += 1;
    let reshuffled = false;

    if (state.refill === 'drop') {
      const checked = E.ensurePlayableDrop(state.board, state.selectMode, state.rngState);
      state.board = checked.board;
      state.rngState = checked.rngState;
      reshuffled = checked.reshuffled;
    }

    clearSelection();
    updateMovesCount();
    updateBestLive();
    renderBoard(reshuffled ? null : res.animMap);
    updateUI();
    saveStore();

    if (reshuffled) {
      showToast(msg('reshuffled'), 2200);
    }

    if (state.refill === 'classic') {
      const living = E.countLiving(state.board);
      if (living === 0) finishRound('clearedAll');
      else if (state.movesCount === 0) finishRound('noMoves');
    }
  }

  function commitSelection(cells) {
    if (state.finished || state.clearingLock) return;
    const sum = E.sumCells(cells);
    if (cells.length === 0) return;
    if (sum !== E.TARGET_SUM) {
      if (sum > E.TARGET_SUM) playTone('over');
      clearSelection();
      return;
    }

    startTimerIfNeeded();
    playTone('clear', cells.length);

    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (state.refill === 'classic' && !reduceMotion) {
      state.clearingLock = true;
      clearSelection();
      const isMulti = cells.length >= 3;
      for (const cell of cells) {
        const el = state.tileEls[cell.r]?.[cell.c];
        if (!el) continue;
        el.classList.add('is-clearing');
        if (isMulti) el.classList.add('is-multi');
      }
      const snapshot = cells.map(c => ({ r: c.r, c: c.c, v: c.v }));
      state.clearingTimer = setTimeout(() => {
        state.clearingTimer = 0;
        state.clearingLock = false;
        applyCommittedMove(snapshot);
      }, 150);
      return;
    }

    applyCommittedMove(cells);
  }

  function cellFromPoint(clientX, clientY) {
    const target = document.elementFromPoint(clientX, clientY);
    const tile = target?.closest?.('.tile');
    if (tile && els.boardGrid.contains(tile)) {
      return { r: Number(tile.dataset.r), c: Number(tile.dataset.c) };
    }
    // Clamp gently within grid bounds while dragging near gap or edge
    const rect = els.boardGrid.getBoundingClientRect();
    if (clientX < rect.left - 18 || clientX > rect.right + 18 ||
        clientY < rect.top - 18 || clientY > rect.bottom + 18) {
      return null;
    }
    const c = Math.max(0, Math.min(E.COLS - 1, Math.floor(((clientX - rect.left) / rect.width) * E.COLS)));
    const r = Math.max(0, Math.min(E.ROWS - 1, Math.floor(((clientY - rect.top) / rect.height) * E.ROWS)));
    return { r, c };
  }

  function onPointerDown(e) {
    if (state.finished || e.button > 0) return;
    const cell = cellFromPoint(e.clientX, e.clientY);
    if (!cell) return;
    startTimerIfNeeded();
    state.focusCell = cell;

    if (state.selectMode === 'rect') {
      e.preventDefault();
      state.dragging = true;
      state.pointerId = e.pointerId;
      state.anchor = cell;
      state.currentCell = cell;
      try { els.boardFrame.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      renderSelectionVisuals();
      return;
    }

    // Chain mode
    const val = state.board[cell.r]?.[cell.c] || 0;
    if (val <= 0) return;
    e.preventDefault();
    state.dragging = true;
    state.chainDragged = false;
    state.pointerId = e.pointerId;
    const last = state.chain[state.chain.length - 1];
    if (state.chain.length > 0 && last && last.r === cell.r && last.c === cell.c) {
      state.chain.pop();
    } else if (state.chain.length > 0 && last && E.areAdjacent(last, cell) &&
        !state.chain.some(pt => pt.r === cell.r && pt.c === cell.c)) {
      state.chain.push(cell);
    } else {
      state.chain = [cell];
    }
    try { els.boardFrame.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    renderSelectionVisuals();
  }

  function onPointerMove(e) {
    if (!state.dragging || e.pointerId !== state.pointerId) return;
    const cell = cellFromPoint(e.clientX, e.clientY);
    if (!cell) return;

    if (state.selectMode === 'rect') {
      if (!state.currentCell || state.currentCell.r !== cell.r || state.currentCell.c !== cell.c) {
        state.currentCell = cell;
        renderSelectionVisuals();
      }
      return;
    }

    // Chain mode drag extension / backtracking
    const len = state.chain.length;
    if (len === 0) return;
    const last = state.chain[len - 1];
    if (cell.r === last.r && cell.c === last.c) return;
    if (len >= 2) {
      const prev = state.chain[len - 2];
      if (cell.r === prev.r && cell.c === prev.c) {
        state.chain.pop();
        state.chainDragged = true;
        renderSelectionVisuals();
        return;
      }
    }
    const v = state.board[cell.r]?.[cell.c] || 0;
    if (v <= 0) return;
    if (!E.areAdjacent(last, cell)) return;
    if (state.chain.some(pt => pt.r === cell.r && pt.c === cell.c)) return;
    state.chain.push(cell);
    state.chainDragged = true;
    renderSelectionVisuals();
  }

  function onPointerUp(e) {
    if (!state.dragging || e.pointerId !== state.pointerId) return;
    try { els.boardFrame.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    state.dragging = false;
    state.pointerId = null;

    if (state.selectMode === 'rect') {
      const a = state.anchor;
      const b = state.currentCell;
      if (!a || !b) { clearSelection(); return; }
      const isSingleCellTap = a.r === b.r && a.c === b.c;
      if (isSingleCellTap) {
        // Two-tap rectangle accessibility support
        if (state.tapAnchor) {
          if (state.tapAnchor.r === a.r && state.tapAnchor.c === a.c) {
            state.tapAnchor = null;
            renderSelectionVisuals();
          } else {
            const pair = E.rectCells(state.board, state.tapAnchor, a);
            const pairSum = E.sumCells(pair);
            if (pairSum === E.TARGET_SUM) {
              commitSelection(pair);
            } else if (pairSum > E.TARGET_SUM) {
              playTone('over');
              state.tapAnchor = null;
              flashOverCells(pair);
            } else {
              state.tapAnchor = (state.board[a.r]?.[a.c] || 0) > 0 ? a : null;
              renderSelectionVisuals();
            }
          }
        } else if ((state.board[a.r]?.[a.c] || 0) > 0) {
          state.tapAnchor = a;
          renderSelectionVisuals();
        } else {
          renderSelectionVisuals();
        }
        return;
      }
      const cells = E.rectCells(state.board, a, b);
      state.anchor = null;
      state.currentCell = null;
      state.tapAnchor = null;
      commitSelection(cells);
      return;
    }

    // Chain mode release
    const cells = getActiveSelectionCells();
    const sum = E.sumCells(cells);
    const wasDragged = state.chainDragged;
    state.chainDragged = false;
    if (cells.length >= 2 && sum === E.TARGET_SUM) {
      commitSelection(cells);
    } else if (sum > E.TARGET_SUM) {
      playTone('over');
      clearSelection();
    } else if (wasDragged) {
      clearSelection();
    } else {
      // Tap-chain: keep partial chain (< 10) so click-chain users can pick 3+ tiles
      renderSelectionVisuals();
    }
  }

  function onPointerCancel() {
    clearSelection();
  }

  function onHint() {
    if (state.finished) return;
    startTimerIfNeeded();
    const h = E.findHint(state.board, state.selectMode);
    if (!h) {
      if (state.refill === 'classic') finishRound('noMoves');
      return;
    }
    state.hint = h;
    renderHintOverlay();
  }

  function onUndo() {
    if (state.mode === 'timed' || state.finished || state.undoStack.length === 0) return;
    const prev = state.undoStack.pop();
    state.board = prev.board;
    state.rngState = prev.rngState;
    state.score = prev.score;
    state.clears = prev.clears;
    state.hint = null;
    clearSelection();
    updateMovesCount();
    renderBoard();
    updateUI();
    saveStore();
  }

  function onRestart() {
    if (state.score > 0 && !state.finished && !state.restartArmed) {
      state.restartArmed = true;
      els.restartBtn.setAttribute('aria-pressed', 'true');
      els.restartLabel.textContent = msg('restartArm');
      clearTimeout(state.restartTimer);
      state.restartTimer = setTimeout(disarmRestart, 3200);
      return;
    }
    disarmRestart();
    startRound(state.mode, state.refill, state.dateKey);
  }

  function shareCurrent() {
    const modeLabel = state.mode === 'daily'
      ? msg('modeDaily')
      : (state.mode === 'timed' ? msg('modeTimed') : msg('modeZen'));
    const refillLabel = state.refill === 'drop' ? msg('refillDrop') : msg('refillClassic');
    const selectLabel = state.selectMode === 'chain' ? msg('selectChain') : msg('selectRect');
    const urlBase = location.protocol === 'file:'
      ? 'https://peterkuo.github.io/make-ten/'
      : location.origin + location.pathname;
    const shareUrl = E.buildShareUrl(urlBase, {
      mode: state.mode,
      date: state.dateKey,
      refill: state.refill
    });
    const text = E.buildShareText({
      title: msg('title'),
      mode: state.mode,
      date: state.dateKey,
      refill: state.refill,
      modeLabel,
      refillLabel,
      selectLabel,
      board: state.board,
      scoreLabel: msg('score'),
      score: state.score,
      isBest: state.isNewBest,
      url: shareUrl
    });

    if (navigator.share) {
      navigator.share({ title: msg('title'), text })
        .catch(err => {
          if (err?.name !== 'AbortError') copyShareText(text);
        });
      return;
    }
    copyShareText(text);
  }

  function copyShareText(text) {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => showToast(msg('copied')))
        .catch(() => fallbackCopy(text));
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.append(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      if (ok) showToast(msg('copied'));
      else showToast(msg('copyFailed') + text.split('\n').pop(), 4000);
    } catch {
      showToast(msg('copyFailed') + text.split('\n').pop(), 4000);
    }
  }

  function handleBoardKeydown(e) {
    if (e.target !== els.boardGrid) return;
    if (state.finished) return;
    let moved = false;
    if (e.key === 'ArrowUp') { state.focusCell.r = (state.focusCell.r + E.ROWS - 1) % E.ROWS; moved = true; }
    else if (e.key === 'ArrowDown') { state.focusCell.r = (state.focusCell.r + 1) % E.ROWS; moved = true; }
    else if (e.key === 'ArrowLeft') { state.focusCell.c = (state.focusCell.c + E.COLS - 1) % E.COLS; moved = true; }
    else if (e.key === 'ArrowRight') { state.focusCell.c = (state.focusCell.c + 1) % E.COLS; moved = true; }
    if (moved) {
      e.preventDefault();
      renderBoard();
      return;
    }
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      startTimerIfNeeded();
      const cell = { r: state.focusCell.r, c: state.focusCell.c };
      if ((state.board[cell.r]?.[cell.c] || 0) <= 0) return;
      if (state.selectMode === 'rect') {
        if (!state.tapAnchor) {
          state.tapAnchor = cell;
          renderSelectionVisuals();
        } else if (state.tapAnchor.r === cell.r && state.tapAnchor.c === cell.c) {
          state.tapAnchor = null;
          renderSelectionVisuals();
        } else {
          const cells = E.rectCells(state.board, state.tapAnchor, cell);
          state.tapAnchor = null;
          commitSelection(cells);
        }
      } else {
        const last = state.chain[state.chain.length - 1];
        if (last && last.r === cell.r && last.c === cell.c) {
          state.chain.pop();
        } else if (!last || (E.areAdjacent(last, cell) && !state.chain.some(p => p.r === cell.r && p.c === cell.c))) {
          state.chain.push(cell);
        } else {
          state.chain = [cell];
        }
        const cells = getActiveSelectionCells();
        if (cells.length >= 2 && E.sumCells(cells) === E.TARGET_SUM) commitSelection(cells);
        else renderSelectionVisuals();
      }
    }
  }

  function handleGlobalKeydown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (e.key === 'Escape') {
      if (els.helpDialog.open) els.helpDialog.close();
      else if (els.statsDialog.open) els.statsDialog.close();
      else if (els.resultDialog.open) els.resultDialog.close();
      else clearSelection();
      return;
    }
    if (els.helpDialog.open || els.statsDialog.open || els.resultDialog.open) return;
    if (e.key === '?') {
      e.preventDefault();
      pauseTimerForOverlay();
      els.helpDialog.showModal();
    } else if (e.key === 'h' || e.key === 'H') {
      e.preventDefault();
      onHint();
    } else if (e.key === 'z' || e.key === 'Z') {
      e.preventDefault();
      onUndo();
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      onRestart();
    }
  }

  function installErrorBoundary() {
    const show = () => {
      if (els.errorBanner) els.errorBanner.hidden = false;
    };
    window.addEventListener('error', show);
    window.addEventListener('unhandledrejection', show);
  }

  function bindEvents() {
    els.language.addEventListener('change', () => {
      safeStorageSet(LANG_KEY, els.language.value);
      applyLanguage(els.language.value);
    });
    els.help.addEventListener('click', () => {
      pauseTimerForOverlay();
      els.helpDialog.showModal();
    });
    els.modeDaily.addEventListener('click', () => {
      if (state.mode !== 'daily') switchToMode('daily', 'classic');
    });
    els.modeTimed.addEventListener('click', () => {
      if (state.mode !== 'timed') switchToMode('timed', state.store.prefs.refillTimed);
    });
    els.modeZen.addEventListener('click', () => {
      if (state.mode !== 'zen') switchToMode('zen', state.store.prefs.refillZen);
    });
    els.selectRect.addEventListener('click', () => {
      if (state.selectMode === 'rect') return;
      state.selectMode = 'rect';
      state.hint = null;
      clearSelection();
      updateMovesCount();
      renderHintOverlay();
      updateUI();
      saveStore();
    });
    els.selectChain.addEventListener('click', () => {
      if (state.selectMode === 'chain') return;
      state.selectMode = 'chain';
      state.hint = null;
      clearSelection();
      updateMovesCount();
      renderHintOverlay();
      updateUI();
      saveStore();
    });
    els.refillClassic.addEventListener('click', () => {
      if (state.refill === 'classic' || state.mode === 'daily') return;
      switchToMode(state.mode, 'classic');
    });
    els.refillDrop.addEventListener('click', () => {
      if (state.refill === 'drop' || state.mode === 'daily') return;
      switchToMode(state.mode, 'drop');
    });

    els.hintBtn.addEventListener('click', onHint);
    els.undoBtn.addEventListener('click', onUndo);
    els.restartBtn.addEventListener('click', onRestart);
    els.statsBtn.addEventListener('click', openStatsDialog);
    els.soundBtn.addEventListener('click', () => {
      state.store.prefs.sound = !state.store.prefs.sound;
      saveStore();
      updateUI();
      if (state.store.prefs.sound) playTone('clear', 2);
    });
    els.shareBtn.addEventListener('click', shareCurrent);

    els.resultShareBtn.addEventListener('click', shareCurrent);
    els.resultReplayBtn.addEventListener('click', () => {
      els.resultDialog.close();
      startRound(state.mode, state.refill, state.dateKey);
    });
    els.curveDropBtn.addEventListener('click', () => {
      state.curveRefill = 'drop';
      els.curveDropBtn.setAttribute('aria-pressed', 'true');
      els.curveClassicBtn.setAttribute('aria-pressed', 'false');
      renderPBCurve(els.statsCurveSvg, els.statsCurveMeta, els.statsCurveEmpty, 'drop');
    });
    els.curveClassicBtn.addEventListener('click', () => {
      state.curveRefill = 'classic';
      els.curveDropBtn.setAttribute('aria-pressed', 'false');
      els.curveClassicBtn.setAttribute('aria-pressed', 'true');
      renderPBCurve(els.statsCurveSvg, els.statsCurveMeta, els.statsCurveEmpty, 'classic');
    });

    els.errorReload.addEventListener('click', () => history.go(0));
    els.errorReset.addEventListener('click', () => {
      safeStorageRemove(E.STORAGE_KEY);
      safeStorageRemove(LANG_KEY);
      history.go(0);
    });

    els.boardFrame.addEventListener('pointerdown', onPointerDown);
    els.boardFrame.addEventListener('pointermove', onPointerMove);
    els.boardFrame.addEventListener('pointerup', onPointerUp);
    els.boardFrame.addEventListener('pointercancel', onPointerCancel);
    els.boardFrame.addEventListener('lostpointercapture', onPointerCancel);
    els.boardGrid.addEventListener('keydown', handleBoardKeydown);
    els.boardGrid.addEventListener('focus', () => renderBoard());
    els.boardGrid.addEventListener('blur', () => renderBoard());
    document.addEventListener('keydown', handleGlobalKeydown);
    window.addEventListener('blur', onPointerCancel);
    window.addEventListener('resize', () => renderSelectionVisuals());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && state.timerRunning) saveStore();
      else state.lastTickAt = Date.now();
    });
    // Explicitly wire closing dialog focus restoration cleanly
    for (const dlg of [els.helpDialog, els.statsDialog, els.resultDialog]) {
      dlg.addEventListener('close', () => {
        if (state.timerRunning) state.lastTickAt = Date.now();
      });
    }
  }

  function init() {
    [
      'errorBanner', 'errorReload', 'errorReset',
      'appTitle', 'version', 'language', 'help',
      'modeDaily', 'modeTimed', 'modeZen',
      'statPrimaryLabel', 'statPrimary', 'statSecondaryLabel', 'statSecondary',
      'sumMeter', 'sumLabel', 'sumValue',
      'switchRow', 'selectRect', 'selectChain', 'refillGroup', 'refillClassic', 'refillDrop', 'modeMetaText',
      'boardFrame', 'boardGrid', 'selectOverlay', 'chainOverlay', 'hintOverlay',
      'hintBtn', 'undoBtn', 'restartBtn', 'restartLabel', 'statsBtn',
      'soundBtn', 'soundIconOn', 'soundIconOff', 'shareBtn', 'toast',
      'resultDialog', 'resultClose', 'resultTitle', 'resultDesc',
      'resultScore', 'resultBest', 'resultExtraLabel', 'resultExtra',
      'resultCurveWrap', 'resultCurveMeta', 'resultCurveSvg',
      'resultShareBtn', 'resultReplayBtn',
      'statsDialog', 'statsClose', 'statsStreak', 'statsTimedDrop', 'statsTimedClassic',
      'curveDropBtn', 'curveClassicBtn', 'statsCurveMeta', 'statsCurveSvg', 'statsCurveEmpty',
      'statsZenDrop', 'statsZenClassic', 'statsDailyToday',
      'helpDialog', 'close', 'moreApps'
    ].forEach(id => { els[id] = byId(id); });

    installErrorBoundary();
    buildBoardDom();

    state.store = loadStore();
    state.selectMode = state.store.prefs.selectMode || 'rect';

    // Determine initial language: URL ?lang= > saved preference > auto
    let queryLang = '';
    try { queryLang = new URLSearchParams(location.search).get('lang') || ''; } catch { /* ignore */ }
    const savedLang = safeStorageGet(LANG_KEY);
    if (queryLang && messages[queryLang]) state.langPref = queryLang;
    else if (savedLang && (savedLang === 'auto' || messages[savedLang])) state.langPref = savedLang;
    else state.langPref = 'auto';

    // Deep link hash overrides active game safely without destroying saved records
    const hashOpts = E.parseHash(location.hash);
    if (hashOpts.mode) {
      startRound(hashOpts.mode, hashOpts.refill, hashOpts.date || E.todayDateKey());
    } else if (state.store.activeGame &&
        (state.store.activeGame.mode !== 'daily' || state.store.activeGame.dateKey === E.todayDateKey())) {
      const g = state.store.activeGame;
      state.mode = g.mode;
      state.refill = g.mode === 'daily' ? 'classic' : g.refill;
      state.dateKey = g.dateKey;
      state.board = E.cloneBoard(g.board);
      state.rngState = g.rngState;
      state.score = g.score;
      state.clears = g.clears;
      state.timeLeft = g.mode === 'timed' ? Math.max(0, g.timeLeft) : 0;
      state.timerStarted = g.mode === 'timed' && g.started && !g.finished;
      state.finished = g.finished;
      state.finishReason = g.finishReason;
      updateMovesCount();
      renderBoard();
    } else {
      startRound('daily', 'classic', E.todayDateKey());
    }

    bindEvents();
    applyLanguage(state.langPref);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
