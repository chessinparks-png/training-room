// King-and-pawn endings from my games, two kinds of positions (my move only):
//  1. "Trade into it or not?": pieces are still on and one of my captures leads to a pawn ending (no pieces left after the
//     capture, or after their recapture on that square). Stockfish 2 s gives the best trade move (searchmoves over those
//     captures) and the best move that keeps pieces on; with <= 7 pieces the tablebase decides both. A decision when the
//     two differ by >= 10 win% (or by tablebase result); the better choice is the answer whether or not I found it.
//     Every moment I did trade into a pawn ending is kept in the report, decision or not.
//  2. Misplayed pawn endings: kings and pawns only. With <= 7 pieces the tablebase: my move lost a result (win to draw,
//     draw to loss, win to loss). Otherwise Stockfish 2 s (top 3, plus my move): my move cost >= 20 win% and changed the
//     verdict class (winning / level / losing).
// Accepted moves: the tablebase's moves with the best result, or Stockfish moves of the answer's kind within 3 win%.
// My game move is never accepted. Usage: node scripts/kpgames.js [ms=2000] [--trades-only] → analysis/kp_games.json
const fs = require('fs'); const { Game, name } = require('../src/chess.js'); const S = require('./sf.js'); const K = require('./kp-lib.js');
const MS = +process.argv[2] || 2000, OUT = 'analysis/kp_games.json', clean = s => s.replace(/[+#]/g, '');
const games = JSON.parse(fs.readFileSync('analysis/evals.json', 'utf8')).games;
const uci = m => name(m.from) + name(m.to) + (m.promo ? m.promo.toLowerCase() : '');
const piecesOn = b => b.filter(p => p && !'KkPp'.includes(p)).length;
const cls = cp => cp >= 250 ? 'W' : cp <= -250 ? 'L' : 'D';
// an even trade only: I take a piece (not a pawn) and their recapture on that square leaves kings and pawns, with the
// material balance (pawn 1, minor 3, rook 5, queen 9) within one pawn of what it was. Sacrifices are not trades.
const VAL = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 }, bal = b => b.reduce((s, p) => !p ? s : s + (p === p.toUpperCase() ? 1 : -1) * VAL[p.toUpperCase()], 0);
function tradeMoves(G) { const b0 = bal(G.b); return G.moves().filter(m => { if (!G.b[m.to] || 'Pp'.includes(G.b[m.to])) return false; const g = new Game(G.fen()); g.move(m);
  return g.moves().some(r => r.to === m.to && (() => { const h = new Game(g.fen()); h.move(r); return !piecesOn(h.b) && Math.abs(bal(h.b) - b0) <= 1; })()); }); }
const trades = [], errors = [];
for (const g of games) { const G = new Game(); let reached = false;
  for (let ply = 1; ply <= g.sans.length; ply++) { const fen = G.fen(), mine = (ply % 2 === 1) === (g.me === 'w'), base = { key: g.link + '#' + ply, link: g.link, me: g.me, sc: g.sc, onTime: g.onTime,
      ply, moveNo: Math.ceil(ply / 2) + (ply % 2 ? '.' : '...'), played: g.sans[ply - 1], fen, opp: g.opp, date: g.date };
    if (mine && piecesOn(G.b) && piecesOn(G.b) <= 4) { const tm = tradeMoves(G); if (tm.length) { const tu = new Set(tm.map(uci)), keep = G.moves().filter(m => !tu.has(uci(m))); // moves are new objects on every call: compare by uci
      trades.push({ ...base, tradeUci: tm.map(uci), keepUci: keep.map(uci), traded: tm.some(m => clean(m.san) === clean(g.sans[ply - 1])) }); } }
    if (!piecesOn(G.b)) { if (mine) errors.push({ ...base, first: !reached }); reached = true; }
    G.move(g.sans[ply - 1]); } }
const ONLY_TRADES = process.argv.includes('--trades-only'); // keep the pawn-ending results already in kp_games.json
if (ONLY_TRADES) { const old = JSON.parse(fs.readFileSync(OUT, 'utf8')).pawn; errors.splice(0, errors.length, ...old); }
(async () => { const pool = await S.pool(4); let n = 0; const all = [...trades.map(c => ['t', c]), ...(ONLY_TRADES ? [] : errors.map(c => ['e', c]))];
  await S.runAll(pool, all, async (e, [kind, c]) => { const tb = S.pieces(c.fen) <= 7 ? K.tb(c.fen) : null;
    const top = await e.search(c.fen, MS, 3); c.lines = top.map(t => ({ san: S.uciToSan(c.fen, t.uci), cp: t.cp, line: S.playLine(c.fen, t.pv).slice(0, 12).map(x => x.san) }));
    c.check = tb ? 'tablebase' : 'stockfish ' + MS + ' ms'; if (tb) c.tbMoves = tb.moves.map(m => ({ san: m.san, res: m.res }));
    const tbRes = san => tb && (tb.moves.find(m => clean(m.san) === clean(san)) || {}).res;
    if (kind === 't') {
      const choice = async ucis => { if (!ucis.length) return null; const t = (await e.search(c.fen, MS, 1, ucis))[0]; const L = S.playLine(c.fen, t.pv).slice(0, 12);
        return { san: L[0].san, cp: t.cp, line: L.map(x => x.san), tb: tbRes(L[0].san) || null }; };
      c.trade = await choice(c.tradeUci); c.keep = await choice(c.keepUci);
      // the pawn ending the trade leads to: after the trade line's recapture, checked by the tablebase when it can
      { const g2 = new Game(c.fen); let f = null; for (const s of c.trade.line) { g2.move(g2.moves().find(m => clean(m.san) === clean(s))); if (!piecesOn(g2.b)) { f = g2.fen(); break; } }
        c.pawnEnding = f && { fen: f, pieces: S.pieces(f), tb: S.pieces(f) <= 7 ? (K.tb(f) || {}).res || null : null }; }
      const tw = S.wp(c.trade.cp), kw = c.keep ? S.wp(c.keep.cp) : -1; c.gap = +(tw - kw).toFixed(1);
      c.answer = c.trade.tb && c.keep && c.keep.tb ? (c.trade.tb === c.keep.tb ? null : K.rank(c.trade.tb) < K.rank(c.keep.tb) ? 'trade' : 'keep') : (!c.keep ? null : Math.abs(c.gap) < 10 ? null : c.gap > 0 ? 'trade' : 'keep');
      if (c.answer) { const kindU = c.answer === 'trade' ? c.tradeUci : c.keepUci, inKind = san => kindU.includes(S.sanToUci(c.fen, san)), A = c[c.answer];
        c.accept = tb ? tb.moves.filter(m => m.res === A.tb && inKind(m.san)).map(m => m.san)
          : [A.san, ...c.lines.filter(l => inKind(l.san) && S.wp(A.cp) - S.wp(l.cp) <= 3).map(l => l.san)].filter((x, i, a) => a.findIndex(y => clean(y) === clean(x)) === i);
        c.gameRight = c.accept.some(x => clean(x) === clean(c.played)); }
      delete c.tradeUci; delete c.keepUci; c.kind = 'trade';
    } else {
      c.kind = 'pawn';
      if (tb) { const b = K.best(tb), mine = tbRes(c.played); c.best = b[0].res; c.playedRes = mine; c.error = K.rank(mine) > K.rank(b[0].res); c.accept = b.map(m => m.san); }
      else { const pu = S.sanToUci(c.fen, c.played), pm = (await e.search(c.fen, MS, 1, [pu]))[0], b = top[0];
        c.playedCp = pm.cp; c.drop = +(S.wp(b.cp) - S.wp(pm.cp)).toFixed(1); c.best = cls(b.cp); c.playedRes = cls(pm.cp); c.error = c.drop >= 20 && c.best !== c.playedRes;
        c.accept = c.lines.filter(l => S.wp(b.cp) - S.wp(l.cp) <= 3 && cls(l.cp) === c.best).map(l => l.san); }
      c.accept = c.accept.filter(x => clean(x) !== clean(c.played)); if (!c.accept.length) c.error = false;
      if (c.error) { const r = (await e.search(c.fen, 3000, 1, [S.sanToUci(c.fen, c.played)]))[0]; c.playedLine = S.playLine(c.fen, r.pv).slice(0, 14).map(x => x.san); } }
    if (++n % 25 === 0) { console.log(`${n}/${all.length}`); K.save(); } });
  pool.forEach(e => e.quit()); K.save();
  const T = trades, E = errors, kpGames = new Set(E.map(c => c.link)), traded = T.filter(c => c.traded);
  const summary = { gamesWithPawnEnding: kpGames.size, scoreInThem: [...kpGames].reduce((o, l) => { const s = games.find(g => g.link === l).sc; o[s] = (o[s] || 0) + 1; return o; }, {}),
    tradePositions: T.length, tradeDecisions: T.filter(c => c.answer).length, answers: { trade: T.filter(c => c.answer === 'trade').length, keep: T.filter(c => c.answer === 'keep').length },
    decisionsIGotRight: T.filter(c => c.answer && c.gameRight).length, timesITraded: traded.length, tradedWhenRight: traded.filter(c => c.answer === 'trade').length, tradedWhenWrong: traded.filter(c => c.answer === 'keep').length,
    tradedUnclear: traded.filter(c => !c.answer).length, pawnMoves: E.length, pawnErrors: E.filter(c => c.error).length, pawnErrorGames: new Set(E.filter(c => c.error).map(c => c.link)).size };
  fs.writeFileSync(OUT, JSON.stringify({ meta: { generated: new Date().toISOString(), ms: MS, summary }, trades: T, pawn: E }, null, 1)); console.log(summary); })();
