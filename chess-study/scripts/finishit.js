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
const S = require('./sf.js');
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
    const me = c.me, fen = c.fen, playedUci = S.sanToUci(fen, c.played); const m0 = S.material(fen, me);
    const top = await e.search(fen, MS, 3);
    const afterFen = S.playLine(fen, [playedUci])[0].fen; let after = (await e.search(afterFen, MS, 1))[0];
    if (!after) { const ag = new Game(afterFen); const mated = ag.inCheck(); after = { cp: mated ? -10000 : 0, pv: [] }; c.stalemate = !mated; }
    const playedCp = -after.cp, bestCp = top[0].cp; c.bestCp = bestCp; c.playedCp = playedCp; c.depth = top[0].depth;
    const bestLine = S.playLine(fen, top[0].pv); c.best = bestLine[0].san; c.bestLine = bestLine.slice(0, 8).map(x => x.san);
    const replyLine = S.playLine(afterFen, after.pv); c.replyLine = replyLine.slice(0, 8).map(x => x.san);
    c.lines = top.map(t => ({ san: S.uciToSan(fen, t.uci), cp: t.cp, line: S.playLine(fen, t.pv).slice(0, 6).map(x => x.san) }));
    const reasons = [];
    // my move loses material within the reply + 3 half-moves, or allows mate
    const pl = [{ fen: afterFen }, ...replyLine]; const endP = pl[Math.min(4, pl.length - 1)];
    if (S.material(endP.fen, me) - m0 <= -1) reasons.push('my move loses material');
    if (after.cp >= 9990) reasons.push('my move allows mate'); // mate in ≤5 moves (10 plies); longer mates come from queening and are left to the other tests
    // best move: check/capture that wins material, or mate, or material not stable
    const bl = bestLine.slice(0, 6), gain5 = S.material(bl[Math.min(4, bl.length - 1)].fen, me) - m0;
    if (/[x+]/.test(c.best) && gain5 >= 1) reasons.push('best move wins material by force');
    if (bestCp >= 9990) reasons.push('best line is a mate');
    if (bl.some(x => Math.abs(S.material(x.fen, me) - m0) > 1)) reasons.push('material swings on the best line');
    // deeper check of the error itself, and the accepted moves
    if (S.pieces(fen) <= 7) { const t = S.tablebase(fen); c.check = 'tablebase';
      if (!t || !t.moves) reasons.push('no tablebase answer');
      else { const res = t.moves.map(m => ({ san: m.san, r: S.moverResult(m.category), dtz: m.dtz }));
        const rank = { W: 2, D: 1, L: 0 }; const bestR = res[0].r; const pr = res.find(m => m.san.replace(/[+#]/g, '') === c.played.replace(/[+#]/g, ''));
        c.tbBest = bestR; c.tbPlayed = pr && pr.r; c.accept = res.filter(m => m.r === bestR).map(m => m.san); c.tbMain = res[0].san;
        if (!pr || rank[pr.r] >= rank[bestR]) reasons.push('my move keeps the tablebase result'); } }
    else { c.check = 'stockfish ' + MS + ' ms, top 3';
      const wb = S.wp(bestCp); c.accept = top.filter(t => S.wp(t.cp) >= wb - 3).map(t => S.uciToSan(fen, t.uci));
      if (wb - S.wp(playedCp) < 8 || c.accept.some(s => s.replace(/[+#]/g, '') === c.played.replace(/[+#]/g, ''))) reasons.push('not really worse at the deeper check'); }
    c.filtered = reasons; c.kept = reasons.length === 0;
    if (++n % 20 === 0) console.log(`${n}/${list.length}`);
  });
  pool.forEach(e => e.quit());
  const kept = list.filter(c => c.kept), why = {}; for (const c of list) for (const r of c.filtered) why[r] = (why[r] || 0) + 1;
  const tactical = list.filter(c => c.filtered.some(r => /material|mate/.test(r))).length;
  const summary = { candidates: list.length, kept: kept.length, filteredAsTactical: tactical, filteredOther: list.length - kept.length - tactical, reasons: why };
  fs.writeFileSync(OUT, JSON.stringify({ meta: { generated: new Date().toISOString(), ms: MS, summary }, positions: list }, null, 1));
  console.log(summary);
})();
