'use strict';

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.MakeTenEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const COLS = 7;
  const ROWS = 9;
  const TOTAL_CELLS = COLS * ROWS;
  const TARGET_SUM = 10;
  const TIMED_SECONDS = 120;
  const SCHEMA_VERSION = 1;
  const STORAGE_KEY = 'make-ten:state:v1';
  const MAX_UNDO = 20;
  const MAX_TIMED_HISTORY = 30;
  const VALID_MODES = ['daily', 'timed', 'zen'];
  const VALID_REFILLS = ['classic', 'drop'];
  const VALID_SELECTS = ['rect', 'chain'];

  // Slightly balanced distribution favoring 1..9 playability without excessive 9s.
  const DIGIT_POOL = [
    1, 1, 1, 1,
    2, 2, 2, 2,
    3, 3, 3, 3, 3,
    4, 4, 4, 4, 4,
    5, 5, 5, 5,
    6, 6, 6, 6,
    7, 7, 7, 7,
    8, 8, 8,
    9, 9, 9
  ];

  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    const text = String(str ?? 'make-ten');
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function createRng(seedValue) {
    let state = (typeof seedValue === 'number' ? seedValue : hashSeed(seedValue)) >>> 0;
    if (state === 0) state = 0x6d2b79f5;
    return {
      next() {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      },
      getState() {
        return state >>> 0;
      },
      setState(v) {
        state = (Number(v) >>> 0) || 0x6d2b79f5;
      }
    };
  }

  function randomDigit(rng) {
    return DIGIT_POOL[Math.floor(rng.next() * DIGIT_POOL.length)];
  }

  function todayDateKey(now) {
    const d = now instanceof Date ? now : new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function isValidDateKey(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [y, m, d] = value.split('-').map(Number);
    if (y < 2020 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }

  function previousDateKey(dateKey) {
    if (!isValidDateKey(dateKey)) return '';
    const [y, m, d] = dateKey.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d - 1));
    return dt.getUTCFullYear() + '-' +
      String(dt.getUTCMonth() + 1).padStart(2, '0') + '-' +
      String(dt.getUTCDate()).padStart(2, '0');
  }

  function cloneBoard(board) {
    return board.map(row => row.slice());
  }

  function countLiving(board) {
    let n = 0;
    for (let r = 0; r < board.length; r++) {
      for (let c = 0; c < board[r].length; c++) {
        if (board[r][c] > 0) n++;
      }
    }
    return n;
  }

  function normalizeRect(a, b) {
    return {
      r1: Math.min(a.r, b.r),
      c1: Math.min(a.c, b.c),
      r2: Math.max(a.r, b.r),
      c2: Math.max(a.c, b.c)
    };
  }

  function rectCells(board, a, b) {
    const { r1, c1, r2, c2 } = normalizeRect(a, b);
    const cells = [];
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        const v = board[r]?.[c] || 0;
        if (v > 0) cells.push({ r, c, v });
      }
    }
    return cells;
  }

  function sumCells(cells) {
    let s = 0;
    for (let i = 0; i < cells.length; i++) s += cells[i].v;
    return s;
  }

  function areAdjacent(a, b) {
    if (!a || !b) return false;
    const dr = Math.abs(a.r - b.r);
    const dc = Math.abs(a.c - b.c);
    return dr <= 1 && dc <= 1 && (dr + dc > 0);
  }

  function cellKey(r, c) {
    return r * COLS + c;
  }

  function subsetSignature(cells) {
    return cells.map(x => cellKey(x.r, x.c)).sort((a, b) => a - b).join(',');
  }

  function buildPrefix(board) {
    const rows = board.length;
    const cols = board[0].length;
    const ps = Array.from({ length: rows + 1 }, () => new Int16Array(cols + 1));
    const pc = Array.from({ length: rows + 1 }, () => new Int16Array(cols + 1));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const v = board[r][c] > 0 ? board[r][c] : 0;
        ps[r + 1][c + 1] = v + ps[r][c + 1] + ps[r + 1][c] - ps[r][c];
        pc[r + 1][c + 1] = (v > 0 ? 1 : 0) + pc[r][c + 1] + pc[r + 1][c] - pc[r][c];
      }
    }
    return { ps, pc, rows, cols };
  }

  function findRectMoves(board, limit) {
    const cap = limit || 99;
    const { ps, pc, rows, cols } = buildPrefix(board);
    const seen = new Set();
    const found = [];
    for (let r1 = 0; r1 < rows; r1++) {
      for (let r2 = r1; r2 < rows; r2++) {
        for (let c1 = 0; c1 < cols; c1++) {
          for (let c2 = c1; c2 < cols; c2++) {
            const sum = ps[r2 + 1][c2 + 1] - ps[r1][c2 + 1] - ps[r2 + 1][c1] + ps[r1][c1];
            if (sum > TARGET_SUM) break;
            if (sum !== TARGET_SUM) continue;
            const count = pc[r2 + 1][c2 + 1] - pc[r1][c2 + 1] - pc[r2 + 1][c1] + pc[r1][c1];
            if (count < 2) continue;
            const cells = [];
            for (let r = r1; r <= r2; r++) {
              for (let c = c1; c <= c2; c++) {
                if (board[r][c] > 0) cells.push({ r, c, v: board[r][c] });
              }
            }
            const sig = subsetSignature(cells);
            if (seen.has(sig)) continue;
            seen.add(sig);
            found.push({
              type: 'rect',
              r1, c1, r2, c2,
              area: (r2 - r1 + 1) * (c2 - c1 + 1),
              count,
              cells
            });
            if (found.length >= cap) return found;
          }
        }
      }
    }
    return found;
  }

  const DIRS = [
    [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [-1, 1], [1, -1], [1, 1]
  ];

  function findChainMoves(board, limit) {
    const cap = limit || 99;
    const rows = board.length;
    const cols = board[0].length;
    const seen = new Set();
    const found = [];
    const visited = new Uint8Array(rows * cols);
    const path = [];
    const maxLen = 5; // Fast bounded DFS prefers natural human chains (2..5 tiles).

    function dfs(r, c, sum) {
      if (found.length >= cap) return;
      if (sum === TARGET_SUM && path.length >= 2) {
        const sig = subsetSignature(path);
        if (!seen.has(sig)) {
          seen.add(sig);
          found.push({ type: 'chain', count: path.length, cells: path.slice() });
        }
        return;
      }
      if (sum >= TARGET_SUM || path.length >= maxLen) return;
      for (let i = 0; i < DIRS.length; i++) {
        const nr = r + DIRS[i][0];
        const nc = c + DIRS[i][1];
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const idx = nr * cols + nc;
        if (visited[idx]) continue;
        const v = board[nr][nc];
        if (v <= 0 || sum + v > TARGET_SUM) continue;
        visited[idx] = 1;
        path.push({ r: nr, c: nc, v });
        dfs(nr, nc, sum + v);
        path.pop();
        visited[idx] = 0;
        if (found.length >= cap) return;
      }
    }

    for (let r = 0; r < rows && found.length < cap; r++) {
      for (let c = 0; c < cols && found.length < cap; c++) {
        const v = board[r][c];
        if (v <= 0 || v >= TARGET_SUM) continue;
        const idx = r * cols + c;
        visited[idx] = 1;
        path.push({ r, c, v });
        dfs(r, c, v);
        path.pop();
        visited[idx] = 0;
      }
    }
    return found;
  }

  function findHint(board, selectMode) {
    if (selectMode === 'chain') {
      const moves = findChainMoves(board, 24);
      if (!moves.length) return null;
      moves.sort((a, b) => a.count - b.count);
      return moves[0];
    }
    const moves = findRectMoves(board, 40);
    if (!moves.length) return null;
    moves.sort((a, b) => (a.area - b.area) || (a.count - b.count));
    return moves[0];
  }

  function countMoves(board, selectMode, limit) {
    return selectMode === 'chain'
      ? findChainMoves(board, limit || 99).length
      : findRectMoves(board, limit || 99).length;
  }

  function buildRawBoard(rng) {
    const board = [];
    for (let r = 0; r < ROWS; r++) {
      const row = [];
      for (let c = 0; c < COLS; c++) row.push(randomDigit(rng));
      board.push(row);
    }
    return board;
  }

  function generateBoard(seedKey) {
    const baseSeed = hashSeed(seedKey);
    let bestBoard = null;
    let bestRngState = 0;
    let bestScore = -1;
    for (let attempt = 0; attempt < 16; attempt++) {
      const rng = createRng((baseSeed + attempt * 2654435761) >>> 0);
      const board = buildRawBoard(rng);
      const rectCount = findRectMoves(board, 25).length;
      const chainCount = findChainMoves(board, 25).length;
      const combined = Math.min(rectCount, 20) + Math.min(chainCount, 20);
      if (rectCount >= 10 && chainCount >= 12) {
        return { board, rngState: rng.getState() };
      }
      if (combined > bestScore) {
        bestScore = combined;
        bestBoard = board;
        bestRngState = rng.getState();
      }
    }
    return { board: bestBoard, rngState: bestRngState };
  }

  function applyClear(board, cells, refillMode, rngState) {
    const next = cloneBoard(board);
    const rng = createRng(rngState);
    const removedSet = new Set();
    for (let i = 0; i < cells.length; i++) {
      const { r, c } = cells[i];
      next[r][c] = 0;
      removedSet.add(cellKey(r, c));
    }
    const animMap = new Map();
    if (refillMode === 'drop') {
      for (let c = 0; c < COLS; c++) {
        const survivors = [];
        for (let r = ROWS - 1; r >= 0; r--) {
          if (next[r][c] > 0) survivors.push({ v: next[r][c], fromRow: r });
        }
        let writeRow = ROWS - 1;
        for (let i = 0; i < survivors.length; i++) {
          const item = survivors[i];
          next[writeRow][c] = item.v;
          if (writeRow !== item.fromRow) {
            animMap.set(cellKey(writeRow, c), { delta: writeRow - item.fromRow, isNew: false });
          }
          writeRow--;
        }
        const spawnCount = writeRow + 1;
        for (let r = writeRow; r >= 0; r--) {
          next[r][c] = randomDigit(rng);
          animMap.set(cellKey(r, c), { delta: spawnCount + 0.6, isNew: true });
        }
      }
    }
    return { board: next, rngState: rng.getState(), animMap, removedCount: cells.length };
  }

  function reshuffleLiving(board, rngState) {
    const rng = createRng(rngState);
    const coords = [];
    const values = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (board[r][c] > 0) {
          coords.push([r, c]);
          values.push(board[r][c]);
        }
      }
    }
    for (let i = values.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      const tmp = values[i];
      values[i] = values[j];
      values[j] = tmp;
    }
    const next = cloneBoard(board);
    for (let i = 0; i < coords.length; i++) {
      next[coords[i][0]][coords[i][1]] = values[i];
    }
    return { board: next, rngState: rng.getState() };
  }

  function ensurePlayableDrop(board, selectMode, rngState) {
    if (countMoves(board, selectMode, 1) > 0) {
      return { board, rngState, reshuffled: false };
    }
    let current = board;
    let state = rngState;
    for (let i = 0; i < 8; i++) {
      const res = reshuffleLiving(current, state);
      current = res.board;
      state = res.rngState;
      if (countMoves(current, selectMode, 1) > 0) {
        return { board: current, rngState: state, reshuffled: true };
      }
    }
    const regen = generateBoard('reshuffle:' + state);
    return { board: regen.board, rngState: regen.rngState, reshuffled: true };
  }

  function createDefaultStorage() {
    return {
      schemaVersion: SCHEMA_VERSION,
      prefs: {
        selectMode: 'rect',
        sound: true,
        refillDaily: 'classic',
        refillTimed: 'drop',
        refillZen: 'drop'
      },
      daily: {},
      timedHistory: [],
      timedBest: { classic: 0, drop: 0 },
      zenBest: { classic: 0, drop: 0 },
      streak: { count: 0, lastDate: '' },
      activeGame: null,
      savedGames: {}
    };
  }

  function isValidBoard(board) {
    if (!Array.isArray(board) || board.length !== ROWS) return false;
    for (let r = 0; r < ROWS; r++) {
      if (!Array.isArray(board[r]) || board[r].length !== COLS) return false;
      for (let c = 0; c < COLS; c++) {
        const v = board[r][c];
        if (!Number.isInteger(v) || v < 0 || v > 9) return false;
      }
    }
    return true;
  }

  function nonNegInt(v, max) {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.min(Math.floor(n), max ?? 999999);
  }

  function sanitizeGameSlot(g) {
    if (!g || typeof g !== 'object') return null;
    if (!VALID_MODES.includes(g.mode) || !VALID_REFILLS.includes(g.refill) || !isValidBoard(g.board)) return null;
    const refill = g.mode === 'daily' ? 'classic' : g.refill;
    return {
      mode: g.mode,
      refill,
      dateKey: isValidDateKey(g.dateKey) ? g.dateKey : todayDateKey(),
      board: g.board,
      rngState: (Number(g.rngState) >>> 0) || 0x6d2b79f5,
      score: nonNegInt(g.score, 99999),
      clears: nonNegInt(g.clears, 99999),
      timeLeft: g.mode === 'timed' ? Math.max(0, Math.min(TIMED_SECONDS, Number(g.timeLeft) || TIMED_SECONDS)) : 0,
      started: Boolean(g.started),
      finished: Boolean(g.finished),
      finishReason: typeof g.finishReason === 'string' ? g.finishReason.slice(0, 20) : ''
    };
  }

  function sanitizeStorage(raw) {
    const base = createDefaultStorage();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
    if (raw.prefs && typeof raw.prefs === 'object') {
      if (VALID_SELECTS.includes(raw.prefs.selectMode)) base.prefs.selectMode = raw.prefs.selectMode;
      if (typeof raw.prefs.sound === 'boolean') base.prefs.sound = raw.prefs.sound;
      base.prefs.refillDaily = 'classic';
      if (VALID_REFILLS.includes(raw.prefs.refillTimed)) base.prefs.refillTimed = raw.prefs.refillTimed;
      if (VALID_REFILLS.includes(raw.prefs.refillZen)) base.prefs.refillZen = raw.prefs.refillZen;
    }
    if (raw.daily && typeof raw.daily === 'object' && !Array.isArray(raw.daily)) {
      const entries = Object.entries(raw.daily)
        .filter(([k, v]) => isValidDateKey(k) && v && typeof v === 'object')
        .sort(([a], [b]) => b.localeCompare(a))
        .slice(0, 90);
      for (const [k, v] of entries) {
        base.daily[k] = {
          classic: nonNegInt(v.classic, TOTAL_CELLS),
          drop: nonNegInt(v.drop, 99999),
          completed: Boolean(v.completed)
        };
      }
    }
    if (Array.isArray(raw.timedHistory)) {
      base.timedHistory = raw.timedHistory
        .filter(item => item && typeof item === 'object' && VALID_REFILLS.includes(item.refill))
        .map(item => ({
          score: nonNegInt(item.score, 99999),
          refill: item.refill,
          at: typeof item.at === 'string' && /^\d{4}-\d{2}-\d{2}/.test(item.at) ? item.at.slice(0, 10) : todayDateKey()
        }))
        .slice(-MAX_TIMED_HISTORY);
    }
    if (raw.timedBest && typeof raw.timedBest === 'object') {
      base.timedBest.classic = nonNegInt(raw.timedBest.classic, 99999);
      base.timedBest.drop = nonNegInt(raw.timedBest.drop, 99999);
    }
    if (raw.zenBest && typeof raw.zenBest === 'object') {
      base.zenBest.classic = nonNegInt(raw.zenBest.classic, TOTAL_CELLS);
      base.zenBest.drop = nonNegInt(raw.zenBest.drop, 99999);
    }
    if (raw.streak && typeof raw.streak === 'object') {
      base.streak.count = nonNegInt(raw.streak.count, 9999);
      base.streak.lastDate = isValidDateKey(raw.streak.lastDate) ? raw.streak.lastDate : '';
    }
    if (raw.activeGame && typeof raw.activeGame === 'object') {
      base.activeGame = sanitizeGameSlot(raw.activeGame);
    }
    if (raw.savedGames && typeof raw.savedGames === 'object' && !Array.isArray(raw.savedGames)) {
      for (const [key, slot] of Object.entries(raw.savedGames)) {
        if (!/^(?:daily|timed|zen):(?:classic|drop)$/.test(key)) continue;
        const clean = sanitizeGameSlot(slot);
        if (clean) base.savedGames[clean.mode + ':' + clean.refill] = clean;
      }
    }
    return base;
  }

  function parseHash(hashStr) {
    const out = {};
    if (typeof hashStr !== 'string' || hashStr.length < 2) return out;
    const raw = hashStr.startsWith('#') ? hashStr.slice(1) : hashStr;
    let params;
    try { params = new URLSearchParams(raw); } catch { return out; }
    const mode = params.get('mode');
    if (VALID_MODES.includes(mode)) out.mode = mode;
    const refill = params.get('refill');
    if (VALID_REFILLS.includes(refill)) {
      out.refill = out.mode === 'daily' ? 'classic' : refill;
    }
    const date = params.get('date');
    if (isValidDateKey(date)) out.date = date;
    return out;
  }

  function buildShareUrl(baseOriginPath, opts) {
    const cleanBase = String(baseOriginPath || 'https://peterkuo.github.io/make-ten/').split('#')[0].split('?')[0];
    const normalizedBase = cleanBase.endsWith('/index.html')
      ? cleanBase.slice(0, -10)
      : (cleanBase.endsWith('/') ? cleanBase : cleanBase + '/');
    const parts = [];
    if (opts?.mode && VALID_MODES.includes(opts.mode)) parts.push('mode=' + opts.mode);
    if (opts?.mode === 'daily' && isValidDateKey(opts.date)) parts.push('date=' + opts.date);
    if (opts?.refill && VALID_REFILLS.includes(opts.refill)) parts.push('refill=' + opts.refill);
    return normalizedBase + (parts.length ? '#' + parts.join('&') : '');
  }

  function buildProgressBar(cleared, total) {
    const segments = 7;
    const ratio = total > 0 ? Math.max(0, Math.min(1, cleared / total)) : 0;
    const filled = Math.round(ratio * segments);
    return '■'.repeat(filled) + '□'.repeat(segments - filled);
  }

  function buildMiniGrid(board) {
    if (!isValidBoard(board)) return '';
    return board.map(row => row.map(v => (v === 0 ? '■' : '□')).join('')).join('\n');
  }

  function buildShareText(opts) {
    const title = opts.title || 'Make 10 Grid';
    const modeLabel = opts.modeLabel || opts.mode;
    const refillLabel = opts.refillLabel || opts.refill;
    const tagParts = [refillLabel];
    if (opts.selectLabel) tagParts.push(opts.selectLabel);
    const tag = tagParts.join(' · ');
    const lines = [];
    if (opts.mode === 'daily') {
      lines.push(title + ' · ' + modeLabel + ' ' + opts.date + ' (' + tag + ')');
      if (opts.refill === 'classic') {
        lines.push(buildProgressBar(opts.score, TOTAL_CELLS) + ' ' + opts.score + '/' + TOTAL_CELLS);
        if (opts.board && opts.score > 0) {
          const grid = buildMiniGrid(opts.board);
          if (grid) lines.push(grid);
        }
      } else {
        lines.push((opts.scoreLabel || 'Score') + ': ' + opts.score);
      }
    } else if (opts.mode === 'timed') {
      lines.push(title + ' · ' + modeLabel + ' (' + tag + ')');
      lines.push((opts.scoreLabel || 'Score') + ': ' + opts.score + (opts.isBest ? ' ★ PB' : ''));
    } else {
      lines.push(title + ' · ' + modeLabel + ' (' + tag + ')');
      lines.push((opts.scoreLabel || 'Score') + ': ' + opts.score);
    }
    if (opts.url) lines.push(opts.url);
    return lines.join('\n');
  }

  function computePBSeries(history, refillMode) {
    const filtered = (Array.isArray(history) ? history : [])
      .filter(h => h && h.refill === refillMode && Number.isFinite(h.score));
    let runningBest = 0;
    const points = filtered.map((item, idx) => {
      if (item.score > runningBest) runningBest = item.score;
      return { index: idx, score: item.score, pb: runningBest, at: item.at || '' };
    });
    return {
      points,
      best: runningBest,
      latest: points.length ? points[points.length - 1].score : 0,
      count: points.length
    };
  }

  return {
    COLS,
    ROWS,
    TOTAL_CELLS,
    TARGET_SUM,
    TIMED_SECONDS,
    SCHEMA_VERSION,
    STORAGE_KEY,
    MAX_UNDO,
    MAX_TIMED_HISTORY,
    VALID_MODES,
    VALID_REFILLS,
    VALID_SELECTS,
    hashSeed,
    createRng,
    randomDigit,
    todayDateKey,
    isValidDateKey,
    previousDateKey,
    cloneBoard,
    countLiving,
    normalizeRect,
    rectCells,
    sumCells,
    areAdjacent,
    cellKey,
    findRectMoves,
    findChainMoves,
    findHint,
    countMoves,
    generateBoard,
    applyClear,
    reshuffleLiving,
    ensurePlayableDrop,
    createDefaultStorage,
    sanitizeStorage,
    parseHash,
    buildShareUrl,
    buildProgressBar,
    buildMiniGrid,
    buildShareText,
    computePBSeries
  };
});
