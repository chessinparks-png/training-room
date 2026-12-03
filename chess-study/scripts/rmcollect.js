// Rook + minor-piece endings, step 1: every game that reaches one (all openings, both colors). Candidates are my moves
// in the rook + minor phase (scripts/rmimb.js) that cost >=10 win% in the 100 ms pass. Each gets its imbalance labels,
// the trades on the best line and on my game line (first 4 half-moves), and the same technical-only filter and 1 s top-3
// re-check as the other drills (scripts/drillcheck.js), with one change: material is counted after the opponent's reply,
// so an even trade (rook for rook) is not a material swing. Tablebase with <=7 pieces as before.
// Usage: node scripts/rmcollect.js [ms=1000]   → analysis/rm_candidates.json
const fs = require('fs'); const { Game } = require('../src/chess.js'); const S = require('./sf.js');
const { check, summarize } = require('./drillcheck.js'); const { labels } = require('./rmimb.js');
const MS = +process.argv[2] || 1000, OUT = 'analysis/rm_candidates.json';
const clean = s => s.replace(/[+#]/g, '');
// the first like-for-like trade (capture, then recapture of the same kind; bishop and knight count as one kind) in n half-moves
function tradeIn(fen, sans, n) { const g = new Game(fen); let prev = null;
  for (let k = 0; k < Math.min(n, sans.length); k++) { const m = g.moves().find(x => clean(x.san) === clean(sans[k])); if (!m) break;
    const cap = g.b[m.to] && g.b[m.to].toUpperCase().replace('N', 'B'); g.move(m);
    if (prev && cap && prev === cap && cap !== 'P') { const left = g.b.filter(p => p && !'KPkp'.includes(p)).map(p => p.toUpperCase()).sort().join('');
      return { piece: cap === 'B' ? 'minor' : cap === 'R' ? 'rook' : 'queen', ply: k, left }; }
    prev = cap; } return null; }
const ev = JSON.parse(fs.readFileSync('analysis/evals.json', 'utf8')).games.filter(g => g.eg && g.eg.type === 'Rook + minor endings');
const list = [];
for (const g of ev) { const G = new Game(); const mineOdd = g.me === 'w';
  for (let ply = 1; ply <= g.sans.length; ply++) { const fen = G.fen(); G.move(g.sans[ply - 1]);
    if (ply < g.eg.ply || (ply % 2 === 1) !== mineOdd) continue; const L = labels(fen, g.me); if (!L) continue;
    const s = g.me === 'w' ? 1 : -1, a = g.evals[ply - 1] * s, b = g.evals[ply] * s; if (a == null || b == null || isNaN(a) || isNaN(b) || S.wp(a) - S.wp(b) < 10) continue;
    list.push({ key: g.link + '#' + ply, link: g.link, me: g.me, sc: g.sc, onTime: g.onTime, fam: g.fam, ply, moveNo: Math.ceil(ply / 2) + (ply % 2 ? '.' : '...'),
      played: g.sans[ply - 1], fen, labels: L, quickDrop: +(S.wp(a) - S.wp(b)).toFixed(1) }); } }
console.log(`${ev.length} games with a rook + minor ending, ${list.length} candidate positions`);
(async () => { const pool = await S.pool(4); let n = 0;
  await S.runAll(pool, list, async (e, c) => { await check(e, c, MS, { trades: true });
    c.bestTrade = tradeIn(c.fen, c.bestLine, 4); c.playedTrade = tradeIn(c.fen, [c.played, ...c.replyLine], 4);
    if (++n % 25 === 0) console.log(`${n}/${list.length}`); });
  pool.forEach(e => e.quit());
  const summary = summarize(list); summary.byLabel = {};
  for (const c of list) for (const k of Object.keys(c.labels).concat((c.bestTrade || c.playedTrade) ? ['trade'] : [])) { const b = summary.byLabel[k] = summary.byLabel[k] || { candidates: 0, kept: 0 }; b.candidates++; if (c.kept) b.kept++; }
  fs.writeFileSync(OUT, JSON.stringify({ meta: { generated: new Date().toISOString(), ms: MS, games: ev.length, summary }, positions: list }, null, 1));
  console.log(summary); })();
