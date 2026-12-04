// "Finish it" drills, step 1: collect endgame decision points from my games, drop tactical ones, re-check the rest.
// Usage: node scripts/finishit.js [ms=1000]   → analysis/finish_candidates.json
// Sources: (a) the moves in my Queen's Pawn (White) games that made the tablebase result worse,
//          (b) endgames I entered at +1.5 or better and did not win, (c) level endgames (±0.5) I lost.
// For (b) and (c) a candidate is any of my moves from endgame entry on that cost ≥12 win% in the 100 ms pass.
// Filter (technical only):
//   tactical if my move loses ≥1 pawn of material by the end of the opponent's best reply + 3 more half-moves,
//   or allows a forced mate in 5 or fewer; or if the best move is a check/capture that wins ≥1 pawn of material within 5 half-moves,
//   or the best line ends in mate; or material changes by more than 1 pawn in the first 6 half-moves of the best line.
//   Also dropped: positions where my move is not really worse at the deeper check (<8 win% for Stockfish,
//   same result for the tablebase).
// Accepted moves: Stockfish top-3 at ms per position, every move within 3 win% of the best; with ≤7 pieces the
// tablebase decides instead: every move that keeps the best result.
const fs = require('fs'); const { Game } = require('../src/chess.js');
const S = require('./sf.js'); const { check, summarize } = require('./drillcheck.js');
const MS = +process.argv[2] || 1000, OUT = 'analysis/finish_candidates.json';
const ev = JSON.parse(fs.readFileSync('analysis/evals.json', 'utf8')).games;
const tbg = Object.fromEntries(JSON.parse(fs.readFileSync('analysis/tablebase_games.json', 'utf8')).games.map(r => [r.link, r]));
const byLink = Object.fromEntries(ev.map(g => [g.link, g]));
const qp = g => g.me === 'w' && /^Queens Pawn/.test(g.fam);
const mine = (g, i) => g.evals[i] * (g.me === 'w' ? 1 : -1);
const fenAt = (g, ply) => { const G = new Game(); for (let i = 0; i < ply; i++) G.move(g.sans[i]); return G.fen(); };
const moveLabel = ply => `${Math.ceil(ply / 2)}${ply % 2 ? '.' : '...'}`;

// 1. candidates
const cands = new Map(); const add = (g, ply, source) => { const k = g.link + '#' + ply; if (cands.has(k)) { cands.get(k).sources.push(source); return; }
  cands.set(k, { key: k, link: g.link, me: g.me, sc: g.sc, onTime: g.onTime, opp: g.opp, fam: g.fam, egType: g.eg && g.eg.type, egEntry: g.eg && g.eg.evalMine,
    ply, moveNo: moveLabel(ply), played: g.sans[ply - 1], fen: fenAt(g, ply - 1), sources: [source] }); };
for (const g of ev.filter(qp)) { const t = tbg[g.link]; if (t && t.myErrors) for (const c of t.myErrors) add(g, c.ply, 'tablebase error'); }
for (const g of ev) { if (!g.eg) continue; const e = g.eg.evalMine;
  const src = e >= 150 && g.sc !== 'W' ? 'winning endgame not won' : e > -50 && e < 50 && g.sc === 'L' ? 'level endgame lost' : null; if (!src) continue;
  for (let i = Math.max(g.eg.ply, 1); i < g.evals.length; i++) { if ((i % 2 === 1) !== (g.me === 'w')) continue;
    if (S.wp(mine(g, i - 1)) - S.wp(mine(g, i)) >= 12) add(g, i, src); } }
const list = [...cands.values()];
console.log(`${list.length} candidate positions`);

// 2. analyse
(async () => {
  const pool = await S.pool(4); let n = 0;
  await S.runAll(pool, list, async (e, c) => {
    await check(e, c, MS);
    if (++n % 20 === 0) console.log(`${n}/${list.length}`);
  });
  pool.forEach(e => e.quit());
  const summary = summarize(list);
  fs.writeFileSync(OUT, JSON.stringify({ meta: { generated: new Date().toISOString(), ms: MS, summary }, positions: list }, null, 1));
  console.log(summary);
})();
