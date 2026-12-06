// Maia (human-like move prediction, CSSLab) in the page, offline: one lc0-format Maia network (models/maia-<rating>.onnx,
// GPL v3, see models/SOURCES.md) run with onnxruntime-web on its plain WebAssembly backend (vendor/onnxruntime-web, MIT).
// No CDN: the runtime, its .wasm and the model are fetched next to this file (in the app the service worker caches them).
//
//   await MaiaEngine.load(1500)                       // 1100 … 1900 in steps of 100; loads only that one model
//   MaiaEngine.move(fen, { temperature: 1 }) -> 'e2e4' // a Promise of a legal move in UCI (null if there is none)
//
// The move is sampled from the policy over the legal moves only (checked with MiniChess, src/chess.js), so it is always
// legal. temperature 1 samples from Maia's own distribution, lower plays closer to its top move, 0 always plays the top move.
// Optional { history: [fen, …] } (oldest first, ending with the position before `fen`) feeds the earlier positions the
// network was trained with; without it the position before an en passant double push is rebuilt from the FEN, and the
// oldest known position fills the rest (lc0 does this for a game set up from a FEN), except the start position, which leaves
// the rest empty.
//
// Input encoding: lc0's classical 112 planes (INPUT_CLASSICAL_112_PLANE), always from the side to move, board mirrored
// top to bottom when Black is to move. Per history step (8 steps, current first) 13 planes: our P N B R Q K, their
// P N B R Q K, repetition. Then 104 we can O-O-O, 105 we can O-O, 106 they can O-O-O, 107 they can O-O, 108 all ones when
// Black is to move, 109 the halfmove clock (not scaled), 110 zero, 111 all ones. Plane square index = rank * 8 + file, a1 = 0.
// Policy: 1858 logits in lc0's move order: every queen-line and knight move from a1 … h8 (destinations in square order),
// then promotions to queen, rook, bishop from the 7th rank; a knight promotion is the plain move. Castling is the king
// taking its own rook (e1h1, e1a1: this export's encoding, checked against the net; e1g1 scores near zero). Moves are in the mirrored frame when Black is to move.
(function (root) {
  'use strict';
  const RATINGS = [1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900];
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
  const FILES = 'abcdefgh', sqName = (s) => FILES[s & 7] + ((s >> 3) + 1);
  const here = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) || '';

  // lc0's 1858-move policy vocabulary
  const MOVE_INDEX = (() => {
    const idx = Object.create(null); let n = 0;
    for (let f = 0; f < 64; f++) for (let t = 0; t < 64; t++) {
      if (t === f) continue;
      const df = Math.abs((t & 7) - (f & 7)), dr = Math.abs((t >> 3) - (f >> 3));
      if (df === 0 || dr === 0 || df === dr || (df === 1 && dr === 2) || (df === 2 && dr === 1)) idx[sqName(f) + sqName(t)] = n++;
    }
    for (let file = 0; file < 8; file++) for (const d of [-1, 0, 1]) {
      if (file + d < 0 || file + d > 7) continue;
      for (const p of 'qrb') idx[FILES[file] + '7' + FILES[file + d] + '8' + p] = n++;
    }
    if (n !== 1858) throw new Error('policy vocabulary has ' + n + ' moves');
    return idx;
  })();

  function parseFen(fen) {
    const [placement, turn = 'w', castle = '-', ep = '-', half = '0'] = fen.trim().split(/\s+/);
    const board = new Array(64).fill(null), rows = placement.split('/');
    if (rows.length !== 8) throw new Error('bad FEN: ' + fen);
    for (let i = 0; i < 8; i++) { let file = 0; for (const c of rows[i]) { if (c >= '1' && c <= '8') file += +c; else board[(7 - i) * 8 + file++] = c; } }
    return { board, turn, castle, ep, half: parseInt(half, 10) || 0, placement };
  }
  // The position before the double pawn push that a FEN's en passant square records (lc0 sees en passant only through history).
  function beforePush(pos) {
    if (!/^[a-h][36]$/.test(pos.ep)) return null;
    const f = FILES.indexOf(pos.ep[0]), r = +pos.ep[1] - 1, up = r === 2 ? 1 : -1; // r: the passed-over rank (0-based)
    const board = pos.board.slice(), at = (r + up) * 8 + f, from = (r - up) * 8 + f;
    if (!board[at] || board[at].toUpperCase() !== 'P' || board[from]) return null;
    board[from] = board[at]; board[at] = null;
    const placement = [7, 6, 5, 4, 3, 2, 1, 0].map((rk) => board.slice(rk * 8, rk * 8 + 8).map((c) => c || '1').join('').replace(/1+/g, (m) => m.length)).join('/');
    return { board, turn: pos.turn === 'w' ? 'b' : 'w', castle: pos.castle, ep: '-', half: 0, placement };
  }
  const PIECES = 'PNBRQK';

  // The 112 x 8 x 8 input for `fen`, with optional earlier positions (oldest first).
  function encode(fen, history) {
    const cur = parseFen(fen), black = cur.turn === 'b', x = new Float32Array(112 * 64);
    const past = history && history.length ? history.slice().reverse().map(parseFen) : [beforePush(cur)].filter(Boolean);
    const steps = [cur, ...past].slice(0, 8);
    const oldest = steps[steps.length - 1], fill = oldest.placement === START ? null : oldest; // lc0: no fill from the start position
    if (fill) while (steps.length < 8) steps.push(fill);
    steps.forEach((pos, h) => {
      if (!pos) return;
      for (let s = 0; s < 64; s++) {
        const c = pos.board[s]; if (!c) continue;
        const white = c === c.toUpperCase(), ours = white !== black, k = PIECES.indexOf(c.toUpperCase());
        const sq = black ? s ^ 56 : s; // mirror ranks for Black
        x[(h * 13 + (ours ? 0 : 6) + k) * 64 + sq] = 1;
      }
    });
    const set = (p, v) => x.fill(v, p * 64, p * 64 + 64);
    const [usQ, usK, themQ, themK] = black ? ['q', 'k', 'Q', 'K'] : ['Q', 'K', 'q', 'k'];
    if (cur.castle.includes(usQ)) set(104, 1); if (cur.castle.includes(usK)) set(105, 1);
    if (cur.castle.includes(themQ)) set(106, 1); if (cur.castle.includes(themK)) set(107, 1);
    if (black) set(108, 1);
    set(109, cur.half); set(111, 1);
    return x;
  }

  // Our legal move (MiniChess squares: a8 = 0) -> its policy index (in the mover's frame).
  const mirror = (n) => n[0] + (9 - +n[1]);
  function policyIndex(m, black) {
    const N = root.MiniChess.name, f = N(m.from), t = m.castle ? (m.castle === 'K' ? 'h' : 'a') + f[1] : N(m.to); // castling = king takes own rook
    const promo = m.promo && m.promo !== 'N' ? m.promo.toLowerCase() : '';
    return MOVE_INDEX[(black ? mirror(f) + mirror(t) : f + t) + promo];
  }
  const uci = (m) => root.MiniChess.name(m.from) + root.MiniChess.name(m.to) + (m.promo ? m.promo.toLowerCase() : '');

  let session = null, loaded = 0, loading = null;
  const E = {
    RATINGS, MOVE_INDEX, encode,
    base: here ? here.replace(/[^/]*$/, '') : './', // where models/ and ort/ are (next to this file)
    get rating() { return loaded; },
    last: null, // diagnostics of the last move(): {top, topLegal, p, ms}

    async load(rating) {
      rating = +rating;
      if (!RATINGS.includes(rating)) throw new Error('Maia rating must be one of ' + RATINGS.join(', '));
      if (rating === loaded && session) return;
      const run = async () => {
        if (!root.ort) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = E.base + 'ort/ort.wasm.min.js'; s.onload = ok; s.onerror = () => no(new Error('could not load onnxruntime-web')); document.head.appendChild(s); });
        const ort = root.ort;
        ort.env.wasm.wasmPaths = new URL('ort/', new URL(E.base, location.href)).href;
        ort.env.wasm.numThreads = 1; // threads need cross-origin isolation, which the app does not have
        ort.env.wasm.proxy = false;
        const res = await fetch(E.base + 'models/maia-' + rating + '.onnx');
        if (!res.ok) throw new Error('could not load Maia ' + rating + ' (' + res.status + ')');
        const s = await ort.InferenceSession.create(new Uint8Array(await res.arrayBuffer()), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
        if (session) session.release && session.release();
        session = s; loaded = rating;
      };
      loading = (loading || Promise.resolve()).catch(() => {}).then(run);
      return loading;
    },

    // The policy over the legal moves: [{uci, p}] best first.
    async policy(fen, opts = {}) {
      if (!session) throw new Error('MaiaEngine.load(rating) first');
      const g = new root.MiniChess.Game(fen), legal = g.moves(), black = g.turn === 'b';
      if (!legal.length) return { moves: [], top: null, topLegal: true };
      const ort = root.ort, t0 = performance.now();
      const feeds = { [session.inputNames[0]]: new ort.Tensor('float32', encode(fen, opts.history), [1, 112, 8, 8]) };
      const out = await session.run(feeds);
      const pname = session.outputNames.find((n) => /policy/i.test(n)) || session.outputNames[0];
      const logits = out[pname].data;
      // the raw top move over all 1858 (diagnostic: an encoding error shows up as an illegal top move)
      let best = 0; for (let i = 1; i < logits.length; i++) if (logits[i] > logits[best]) best = i;
      const byIdx = new Map(legal.map((m) => [policyIndex(m, black), m]));
      const T = opts.temperature == null ? 1 : Math.max(0, +opts.temperature);
      const ls = legal.map((m) => logits[policyIndex(m, black)]);
      const mx = Math.max(...ls), w = ls.map((l) => (T === 0 ? (l === mx ? 1 : 0) : Math.exp((l - mx) / T)));
      const sum = w.reduce((a, b) => a + b, 0);
      const moves = legal.map((m, i) => ({ uci: uci(m), p: w[i] / sum, logit: ls[i] })).sort((a, b) => b.p - a.p);
      return { moves, topLegal: byIdx.has(best), ms: performance.now() - t0 };
    },

    // A legal move in UCI sampled from the policy (masked to the legal moves and renormalised), or null.
    async move(fen, opts = {}) {
      const t0 = performance.now(), pol = await E.policy(fen, opts);
      if (!pol.moves.length) return null;
      let r = (opts.random || Math.random)(), pick = pol.moves[0];
      for (const m of pol.moves) { if ((r -= m.p) <= 0) { pick = m; break; } }
      const g = new root.MiniChess.Game(fen); // the final check: never hand back an illegal move
      if (!g.moves().some((m) => uci(m) === pick.uci)) pick = pol.moves[0];
      E.last = { top: pol.moves[0].uci, topLegal: pol.topLegal, p: pick.p, ms: performance.now() - t0 };
      return pick.uci;
    },
  };
  root.MaiaEngine = E;
})(typeof self !== 'undefined' ? self : this);
