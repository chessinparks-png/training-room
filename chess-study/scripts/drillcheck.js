// The technical-only filter and deeper re-check shared by Finish it (finishit.js) and the Queen's Pawn drills (qpcollect.js).
// check(engine, candidate, ms) fills in: best, bestLine, bestCp, played line/eval, top-3 lines, accepted moves,
// filtered (reasons) and kept. Candidate needs: fen, me ('w'|'b'), played (SAN).
// Filter (technical only):
//   tactical if my move loses >=1 pawn of material by the end of the opponent's best reply + 3 more half-moves,
//   or allows mate in 5 or fewer; or if the best move is a check/capture that wins >=1 pawn within 5 half-moves,
//   or the best line is a mate in 5 or fewer; or material changes by more than 1 pawn in the first 6 half-moves of the
//   best line. Also dropped: my move is not really worse at the deeper check (<8 win% for Stockfish, same tablebase result).
// Accepted moves: Stockfish top 3 at ms, every move within 3 win% of the best; with <=7 pieces the tablebase decides.
const { Game } = require('../src/chess.js'); const S = require('./sf.js');
async function check(e, c, MS, opts = {}) { // opts.trades: count material only after the opponent's reply, so an even trade is not a swing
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
  const bl = bestLine.slice(0, 6), gain5 = S.material(bl[Math.min(opts.trades ? 5 : 4, bl.length - 1)].fen, me) - m0;
  if (/[x+]/.test(c.best) && gain5 >= 1) reasons.push('best move wins material by force');
  if (bestCp >= 9990) reasons.push('best line is a mate');
  if (bl.some((x, i) => (!opts.trades || i % 2 === 1 || i === bl.length - 1) && Math.abs(S.material(x.fen, me) - m0) > 1)) reasons.push('material swings on the best line');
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
}
function summarize(list) { const kept = list.filter(c => c.kept), why = {}; for (const c of list) for (const r of c.filtered) why[r] = (why[r] || 0) + 1;
  const tactical = list.filter(c => c.filtered.some(r => /material|mate/.test(r))).length;
  return { candidates: list.length, kept: kept.length, filteredAsTactical: tactical, filteredOther: list.length - kept.length - tactical, reasons: why }; }
module.exports = { check, summarize };
