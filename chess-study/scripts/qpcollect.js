// Queen's Pawn middlegame drills, step 1: positions from my Queen's Pawn games as White, moves 15-25, where my move
// cost >=10 win% in the 100 ms pass. Each is labelled with its structure (same function as scripts/omap.js) and run
// through the same technical-only filter and 1 s top-3 re-check as Finish it (scripts/drillcheck.js).
// Usage: node scripts/qpcollect.js [ms=1000]   → analysis/qp_candidates.json
const fs = require('fs'); const { Game } = require('../src/chess.js'); const S = require('./sf.js'); const { check, summarize } = require('./drillcheck.js');
const MS = +process.argv[2] || 1000, OUT = 'analysis/qp_candidates.json';
// the structure labels from omap.js (taken verbatim so both stay in step)
const src = fs.readFileSync('scripts/omap.js', 'utf8'); eval(src.match(/function structure\(G\)\{[\s\S]*?return 'Fluid center';\}/)[0]);
const ev = JSON.parse(fs.readFileSync('analysis/evals.json', 'utf8')).games.filter(g => g.me === 'w' && /^Queens Pawn/.test(g.fam));
const list = [];
for (const g of ev) for (let ply = 29; ply <= 49 && ply <= g.sans.length; ply += 2) { const a = g.evals[ply - 1], b = g.evals[ply];
  if (a == null || b == null || S.wp(a) - S.wp(b) < 10) continue;
  const G = new Game(); for (let i = 0; i < ply - 1; i++) G.move(g.sans[i]);
  list.push({ key: g.link + '#' + ply, link: g.link, me: 'w', sc: g.sc, onTime: g.onTime, ply, moveNo: Math.ceil(ply / 2) + '.', played: g.sans[ply - 1],
    fen: G.fen(), structure: structure(G), quickDrop: +(S.wp(a) - S.wp(b)).toFixed(1) }); }
console.log(`${ev.length} Queen's Pawn games, ${list.length} candidate positions`);
(async () => { const pool = await S.pool(4); let n = 0;
  await S.runAll(pool, list, async (e, c) => { await check(e, c, MS); if (++n % 25 === 0) console.log(`${n}/${list.length}`); });
  pool.forEach(e => e.quit());
  const summary = summarize(list); summary.byStructure = {};
  for (const c of list) { const b = summary.byStructure[c.structure] = summary.byStructure[c.structure] || { candidates: 0, kept: 0 }; b.candidates++; if (c.kept) b.kept++; }
  fs.writeFileSync(OUT, JSON.stringify({ meta: { generated: new Date().toISOString(), ms: MS, summary }, positions: list }, null, 1));
  console.log(summary); })();
