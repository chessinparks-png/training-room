// Convert it, step 1: diagnosis. How do my endings slip?
// Every game with a lasting queenless ending (analysis/evals.json, eg.ply = entry) is put in a band by the eval at entry
// (my side, 100 ms): much better >= +1.5, slightly better +0.4..+1.5, equal -0.4..+0.4, worse -3..-0.4 (below -3 is lost
// already and left out). The result slipped when: much better and not won; slightly better or equal and lost; worse and lost.
// In those games, every move of mine in the ending that cost >= 10 win% (100 ms) is an error, re-checked with the shared
// technical-only filter (scripts/drillcheck.js, Stockfish 1 s top 3, tablebase <= 7 pieces). Not an error at the deeper
// check -> dropped. Each error then gets one kind, in this order:
//   late rushing  in the last 15 of my moves of a long game (60+ moves); no clock data in the PGNs, so this is by move count
//   tactical      the filter calls it tactical (my move drops material or allows mate, or the best move was a tactic)
//   overpressing  I was better (>= +0.4 before the move) and played a pawn push, a check, or a piece move into their half
//   technical     the rest (king and rook placement, the wrong plan)
// Flags are kept for every error, so the overlaps can be read too. Rook trades: games where the last rooks came off in the
// ending with a minor piece left; win% lost in the 10 half-moves leading into the trade vs. from the trade to the result.
// Usage: node scripts/convdiag.js [ms=1000]  → analysis/convert_diag.json
const fs = require('fs'); const { Game } = require('../src/chess.js'); const S = require('./sf.js'); const { check } = require('./drillcheck.js');
const MS = +process.argv[2] || 1000, OUT = 'analysis/convert_diag.json', LONG = 120, LATE = 30;
const ev = JSON.parse(fs.readFileSync('analysis/evals.json', 'utf8')).games.filter(g => g.eg);
const band = e => e >= 150 ? 'much' : e >= 40 ? 'slight' : e > -40 ? 'equal' : e > -300 ? 'worse' : null;
const slipped = (b, sc) => b === 'much' ? sc !== 'W' : sc === 'L';
const games = [], errors = [], trades = [];
const rooks = b => ({ w: b.filter(p => p === 'R').length, b: b.filter(p => p === 'r').length }), minors = b => b.filter(p => p && 'BNbn'.includes(p)).length;
for (const g of ev) { const s = g.me === 'w' ? 1 : -1, E = i => g.evals[i] == null ? null : g.evals[i] * s, b = band(g.eg.evalMine);
  const rec = { link: g.link, me: g.me, sc: g.sc, onTime: g.onTime, type: g.eg.type, entry: g.eg.evalMine, band: b, plies: g.sans.length, slipped: !!b && slipped(b, g.sc) };
  games.push(rec);
  // rook trades: the ply after which no rook is left (both sides had one before), with a minor piece still on
  const G = new Game(); let tradePly = null;
  for (let ply = 1; ply <= g.sans.length; ply++) { const r0 = rooks(G.b); G.move(g.sans[ply - 1]); const r1 = rooks(G.b);
    if (ply >= g.eg.ply && r0.w + r0.b > 0 && r1.w + r1.b === 0 && minors(G.b) > 0 && !G.b.some(p => p && 'Qq'.includes(p))) { tradePly = ply; break; } }
  if (tradePly && b) { const at = i => E(Math.max(0, Math.min(i, g.evals.length - 1))), pre = at(tradePly - 11), mid = at(tradePly), res = { W: 100, D: 50, L: 0 }[g.sc];
    trades.push({ link: g.link, sc: g.sc, band: b, tradePly, pre, mid, before: +(S.wp(pre) - S.wp(mid)).toFixed(1), after: +(S.wp(mid) - res).toFixed(1), slipped: rec.slipped }); }
  if (!rec.slipped) continue;
  const G2 = new Game();
  for (let ply = 1; ply <= g.sans.length; ply++) { const fen = G2.fen(), san = g.sans[ply - 1]; const mv = G2.moves().find(m => m.san === san); G2.move(san);
    if (ply < g.eg.ply || (ply % 2 === 1) !== (g.me === 'w')) continue;
    const a = E(ply - 1), c = E(ply); if (a == null || c == null || S.wp(a) - S.wp(c) < 10) continue;
    const pc = mv && new Game(fen).b[mv.from], rel = r => g.me === 'w' ? r : 9 - r, toRank = mv ? 8 - (mv.to >> 3) : 0;
    const attack = !!mv && ((pc.toUpperCase() === 'P' && !/x/.test(san)) || /\+/.test(san) || (pc.toUpperCase() !== 'K' && pc.toUpperCase() !== 'P' && rel(toRank) >= 5));
    errors.push({ key: g.link + '#' + ply, link: g.link, me: g.me, fen, played: san, ply, moveNo: Math.ceil(ply / 2) + (ply % 2 ? '.' : '...'), band: b, sc: g.sc, type: g.eg.type,
      before: a, quickDrop: +(S.wp(a) - S.wp(c)).toFixed(1), fromEnd: g.sans.length - ply, late: g.sans.length >= LONG && g.sans.length - ply < LATE, pressing: a >= 40, attack, onTime: g.onTime }); } }
console.log(`${games.length} endgame games, ${games.filter(x => x.slipped).length} slipped, ${errors.length} errors to re-check, ${trades.length} rook trades into a minor-piece ending`);
(async () => { const pool = await S.pool(4); let n = 0;
  await S.runAll(pool, errors, async (e, c) => { await check(e, c, MS); if (++n % 50 === 0) console.log(`${n}/${errors.length}`); });
  pool.forEach(e => e.quit());
  for (const c of errors) { const real = !c.filtered.includes('not really worse at the deeper check') && !c.filtered.includes('my move keeps the tablebase result');
    c.real = real; c.tactical = real && !c.kept; c.cost = c.check === 'tablebase' ? null : +(S.wp(c.bestCp) - S.wp(c.playedCp)).toFixed(1);
    c.kind = !real ? null : c.late ? 'late rushing' : c.tactical ? 'tactical' : c.pressing && c.attack ? 'overpressing' : 'technical'; }
  fs.writeFileSync(OUT, JSON.stringify({ meta: { generated: new Date().toISOString(), ms: MS, LONG, LATE }, games, errors, trades }, null, 1));
  console.log('done'); })();
