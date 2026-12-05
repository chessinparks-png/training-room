// King-and-pawn patterns, step 1: find teaching and drill positions by search, not from memory.
// For each theme a few pawn layouts; king placements are sampled, screened with Stockfish (100 ms, MultiPV 2: only
// positions where one move keeps a result the second-best move does not), then confirmed with the Lichess tablebase
// (<= 7 pieces) and tested for the theme itself:
//   square       K vs K+P: the only drawing move steps into the square of the pawn
//   opp / oppd   K+P vs K: the only winning (attack) or drawing (defence) move takes the direct opposition
//   key          K+P vs K: the only winning move is a king move onto a key square (and is not just the opposition)
//   tri          the only winning move is a king move, and the winning line comes back to the same position with the
//                other side to move (triangulation: White loses a tempo)
//   outside      the only winning move pushes the outside passed pawn (3+ files from every other pawn)
//   break        the only winning move pushes a pawn onto a square an enemy pawn guards (a breakthrough). These have 8
//                pieces: Stockfish 3 s decides the start, and the tablebase checks the line once it is down to 7
//   race         passed pawns on far-apart files: the only move that keeps the result, a push or a king move
// Usage: node scripts/kpsearch.js [samples=500]  → analysis/kp_patterns.json
const fs = require('fs'); const S = require('./sf.js'); const K = require('./kp-lib.js'); const { Game, name } = require('../src/chess.js');
const N = +process.argv[2] || 500, OUT = 'analysis/kp_patterns.json';
const T = [
  { theme: 'square', turn: 'w', wp: [], bp: ['b4'] }, { theme: 'square', turn: 'w', wp: [], bp: ['g5'] }, { theme: 'square', turn: 'w', wp: [], bp: ['c3'] },
  { theme: 'opp', turn: 'w', wp: ['e4'], bp: [] }, { theme: 'opp', turn: 'w', wp: ['d3'], bp: [] }, { theme: 'opp', turn: 'w', wp: ['c5'], bp: [] },
  { theme: 'oppd', turn: 'b', wp: ['e4'], bp: [] }, { theme: 'oppd', turn: 'b', wp: ['d5'], bp: [] },
  { theme: 'key', turn: 'w', wp: ['e3'], bp: [] }, { theme: 'key', turn: 'w', wp: ['c4'], bp: [] }, { theme: 'key', turn: 'w', wp: ['f5'], bp: [] },
  { theme: 'tri', turn: 'w', wp: ['d5'], bp: ['d6'] }, { theme: 'tri', turn: 'w', wp: ['c5', 'd4'], bp: ['c6'] }, { theme: 'tri', turn: 'w', wp: ['e5', 'd4'], bp: ['d5'] },
  { theme: 'tri', turn: 'w', wp: ['c4', 'd5'], bp: ['c5'] }, { theme: 'tri', turn: 'w', wp: ['b5', 'c4'], bp: ['b6'] },
  { theme: 'outside', turn: 'w', wp: ['a4', 'g4'], bp: ['g6'] }, { theme: 'outside', turn: 'w', wp: ['a4', 'g3', 'h3'], bp: ['g6', 'h6'] },
  { theme: 'outside', turn: 'w', wp: ['b4', 'f3', 'g3'], bp: ['f6', 'g6'] }, { theme: 'outside', turn: 'w', wp: ['h4', 'b3'], bp: ['b6'] },
  { theme: 'break', turn: 'w', wp: ['a5', 'b5', 'c5'], bp: ['a7', 'b7', 'c7'] }, { theme: 'break', turn: 'w', wp: ['f5', 'g5', 'h5'], bp: ['f7', 'g7', 'h7'] },
  { theme: 'break', turn: 'w', wp: ['g5', 'h5'], bp: ['g7', 'h7', 'f7'] }, { theme: 'break', turn: 'w', wp: ['b5', 'c5'], bp: ['b7', 'c7'] },
  { theme: 'race', turn: 'w', wp: ['a4'], bp: ['h5'] }, { theme: 'race', turn: 'w', wp: ['b4'], bp: ['g4'] }, { theme: 'race', turn: 'w', wp: ['a3', 'g2'], bp: ['h4'] },
  { theme: 'race', turn: 'w', wp: ['c5'], bp: ['h3'] } ];
function rng(seed) { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }
// cheap theme test on a candidate move (no line needed): the same tests as below, minus triangulation's line
function pre(t, fen, san, res) { const g = new Game(fen), m = g.moves().find(x => x.san === san); if (!m) return false; const piece = g.b[m.from].toUpperCase(), me = t.turn === 'w';
  const a = new Game(fen); a.move(m); const myK = a.kingSq(me), opK = a.kingSq(!me);
  if (t.theme === 'square') return res === 'D' && piece === 'K' && K.inSquare(myK, K.sq(t.bp[0]), false, false);
  if (t.theme === 'opp') return res === 'W' && piece === 'K' && K.opposition(myK, opK);
  if (t.theme === 'oppd') return piece === 'K' && K.opposition(myK, opK);
  if (t.theme === 'key') return res === 'W' && piece === 'K' && K.keySquares(K.sq(t.wp[0]), true).includes(myK) && !K.opposition(myK, opK);
  if (t.theme === 'tri') return res === 'W' && piece === 'K';
  if (t.theme === 'outside') return res === 'W' && piece === 'P';
  if (t.theme === 'break') return res === 'W' && piece === 'P';
  return true; }
const cls = cp => cp >= 350 ? 'W' : cp <= -350 ? 'L' : 'D';
const uci = (fen, san) => S.sanToUci(fen, san);
(async () => {
  const pool = await S.pool(4), found = [];
  for (const t of T) {
    const occ = new Set([...t.wp, ...t.bp].map(K.sq)), cand = [], r = rng(JSON.stringify(t));
    for (let wk = 0; wk < 64; wk++) for (let bk = 0; bk < 64; bk++) { if (wk === bk || occ.has(wk) || occ.has(bk)) continue;
      const fen = K.fenOf(wk, bk, t.wp, t.bp, t.turn); if (K.legal(fen) && new Game(fen).moves().length > 1) cand.push(fen); }
    const pick = cand.map(f => [f, r()]).sort((a, b) => a[1] - b[1]).slice(0, N).map(x => x[0]); let shown = 0;
    await S.runAll(pool, pick, async (e, fen) => { const top = await e.search(fen, 100, 2); if (top.length < 2 || cls(top[0].cp) === cls(top[1].cp)) return;
      if (!pre(t, fen, S.uciToSan(fen, top[0].uci), cls(top[0].cp))) return; // the theme test on Stockfish's move, before asking the tablebase
      const big = S.pieces(fen) > 7; let accept, res, tbMoves = null;
      if (big) { const deep = await e.search(fen, 3000, 2); if (deep.length < 2 || cls(deep[0].cp) === cls(deep[1].cp)) return; res = cls(deep[0].cp); accept = [S.uciToSan(fen, deep[0].uci)]; }
      else { const tb = K.tb(fen); if (!tb) return; const b = K.best(tb); if (b.length !== 1) return; res = b[0].res; accept = [b[0].san]; tbMoves = tb.moves.map(m => ({ san: m.san, res: m.res })); }
      const g = new Game(fen), m = g.moves().find(x => x.san.replace(/[+#]/g, '') === accept[0].replace(/[+#]/g, '')), piece = g.b[m.from].toUpperCase(), me = t.turn === 'w';
      const after = new Game(fen); after.move(m); const myK = after.kingSq(me), opK = after.kingSq(!me), pawns = (w) => after.b.map((p, i) => p === (w ? 'P' : 'p') ? i : -1).filter(i => i >= 0);
      let ok = false, tag = t.theme;
      if (t.theme === 'square') ok = res === 'D' && piece === 'K' && K.inSquare(myK, pawns(false)[0], false, false) && K.dist(g.kingSq(false), K.sq(t.bp[0])) >= 3;
      if (t.theme === 'opp') ok = res === 'W' && piece === 'K' && K.opposition(myK, opK);
      if (t.theme === 'oppd') ok = res === 'D' && piece === 'K' && K.opposition(myK, opK);
      if (t.theme === 'key') ok = res === 'W' && piece === 'K' && K.keySquares(K.sq(t.wp[0]), true).includes(myK) && !K.opposition(myK, opK);
      if (t.theme === 'outside') { const p0 = m.from, others = [...t.wp, ...t.bp].map(K.sq).filter(i => i !== p0); ok = res === 'W' && piece === 'P' && others.every(i => Math.abs(K.file(i) - K.file(p0)) >= 3); }
      if (t.theme === 'break') { const h = new Game(fen.replace(' w ', ' b ')); ok = res === 'W' && piece === 'P' && h.attacked(m.to, false); }
      if (t.theme === 'race') { ok = piece === 'P' || piece === 'K'; tag = piece === 'P' ? 'race' : 'race-king'; }
      let line = null;
      if (t.theme === 'tri' && res === 'W' && piece === 'K') { const d = await e.search(fen, 1500, 1); const L = S.playLine(fen, d[0].pv);
        if (L.length >= 5 && L[4].fen.split(' ')[0] === fen.split(' ')[0]) ok = true; line = L.map(x => x.san); }
      if (!ok) return;
      if (!line) { const d = await e.search(fen, 1500, 1); line = S.playLine(fen, d[0].pv).map(x => x.san); }
      found.push({ theme: tag, fen, side: t.turn, res, m: accept[0], line: line.slice(0, 16), check: big ? 'stockfish 3000 ms' : 'tablebase', tbMoves, nMoves: g.moves().length, kingDist: K.dist(g.kingSq(true), g.kingSq(false)) }); shown++; });
    console.log(t.theme, t.wp.join(',') + '/' + t.bp.join(','), 'sampled', pick.length, 'found', shown); K.save(); }
  pool.forEach(e => e.quit()); K.save();
  fs.writeFileSync(OUT, JSON.stringify({ meta: { generated: new Date().toISOString(), samples: N }, positions: found }, null, 1));
  console.log('total', found.length, Object.entries(found.reduce((o, x) => (o[x.theme] = (o[x.theme] || 0) + 1, o), {})));
})();
