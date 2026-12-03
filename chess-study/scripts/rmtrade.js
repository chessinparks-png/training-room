// Rook + minor endings, "trade the rooks or keep them?": every position in my rook + minor games where it was my move and
// I could take their rook with mine (their offer, or mine). Stockfish 1 s gives the top 3, the best rook trade (searchmoves
// over the rook-takes-rook moves) and the best move that keeps the rooks on (searchmoves over the rest). A position is a
// decision when the two choices differ by >= 8 win%; the better choice is the answer, whether or not I found it in the game.
// Technical only: the answer's line must keep material level within a pawn (counted after each reply, so the trade
// itself is not a swing), with no mate in 5. With <=7 pieces the tablebase decides both choices.
// The ending each choice leads to is read off the line: the pieces left after the trade, and the material balance.
// Usage: node scripts/rmtrade.js [ms=1000]  → analysis/rm_trades.json
const fs = require('fs'); const { Game, name } = require('../src/chess.js'); const S = require('./sf.js'); const { phase, ending } = require('./rmimb.js');
const MS = +process.argv[2] || 1000, OUT = 'analysis/rm_trades.json', clean = s => s.replace(/[+#]/g, '');
const ev = JSON.parse(fs.readFileSync('analysis/evals.json', 'utf8')).games.filter(g => g.eg && g.eg.type === 'Rook + minor endings');
const uci = m => name(m.from) + name(m.to) + (m.promo ? m.promo.toLowerCase() : '');
const list = [];
for (const g of ev) { const G = new Game();
  for (let ply = 1; ply <= g.sans.length; ply++) { const fen = G.fen();
    if (ply >= g.eg.ply && (ply % 2 === 1) === (g.me === 'w') && phase(G.b)) {
      const all = G.moves(), rr = all.filter(m => G.b[m.from].toUpperCase() === 'R' && G.b[m.to] && G.b[m.to].toUpperCase() === 'R');
      if (rr.length) list.push({ key: g.link + '#' + ply, link: g.link, me: g.me, sc: g.sc, onTime: g.onTime, ply, moveNo: Math.ceil(ply / 2) + (ply % 2 ? '.' : '...'),
        played: g.sans[ply - 1], fen, tradeUci: rr.map(uci), keepUci: all.filter(m => !rr.includes(m)).map(uci) }); }
    G.move(g.sans[ply - 1]); } }
(async () => { const pool = await S.pool(4); let n = 0;
  await S.runAll(pool, list, async (e, c) => { const m0 = S.material(c.fen, c.me);
    const choice = async ucis => { const t = (await e.search(c.fen, MS, 1, ucis))[0]; const line = S.playLine(c.fen, t.pv).slice(0, 8);
      return { san: line[0].san, cp: t.cp, line: line.map(x => x.san), fens: line.map(x => x.fen) }; };
    const top = await e.search(c.fen, MS, 3); c.lines = top.map(t => ({ san: S.uciToSan(c.fen, t.uci), cp: t.cp, line: S.playLine(c.fen, t.pv).slice(0, 6).map(x => x.san) }));
    const T = await choice(c.tradeUci), K = c.keepUci.length ? await choice(c.keepUci) : null;
    c.trade = { san: T.san, cp: T.cp, line: T.line }; c.keep = K && { san: K.san, cp: K.cp, line: K.line }; c.check = 'stockfish ' + MS + ' ms';
    if (S.pieces(c.fen) <= 7) { const tb = S.tablebase(c.fen); c.check = 'tablebase'; if (tb && tb.moves) { const r = san => { const m = tb.moves.find(x => clean(x.san) === clean(san)); return m && S.moverResult(m.category); };
      c.trade.tb = r(T.san); if (K) c.keep.tb = r(K.san); c.tbMoves = tb.moves.map(m => ({ san: m.san, r: S.moverResult(m.category) })); } }
    const keepW = K ? S.wp(K.cp) : -1, tradeW = S.wp(T.cp); c.gap = +(tradeW - keepW).toFixed(1);
    c.answer = c.check === 'tablebase' && c.trade.tb && c.keep && c.keep.tb ? (c.trade.tb === c.keep.tb ? null : ('WDL'.indexOf(c.trade.tb) < 'WDL'.indexOf(c.keep.tb) ? 'trade' : 'keep')) : (Math.abs(c.gap) < 8 ? null : c.gap > 0 ? 'trade' : 'keep');
    // the ending each choice leads to: after the trade line's recapture (or 4 half-moves of the keep line)
    c.trade.ending = ending(c.fen, c.me, T.line.slice(0, 2)); if (K) c.keep.ending = ending(c.fen, c.me, K.line.slice(0, 2));
    // technical: the answer's line keeps material within a pawn after each reply, no mate in 5
    const A = c.answer === 'trade' ? T : K, Ac = c.answer === 'trade' ? c.trade : c.keep, reasons = [];
    if (!c.answer) reasons.push(c.keep ? 'trade and keep about the same' : 'no move keeps the rooks');
    else { if (Math.abs(A.cp) >= 9990) reasons.push('mate on the line');
      if (A.fens.slice(0, 6).some((f, i) => (i % 2 === 1 || i === Math.min(5, A.fens.length - 1)) && Math.abs(S.material(f, c.me) - m0) > 1)) reasons.push('material swings on the line'); }
    c.filtered = reasons; c.kept = !reasons.length;
    // accepted moves: the answer's kind only, within 3 win% of its best (tablebase: same result)
    if (c.kept) { const kind = c.answer === 'trade' ? c.tradeUci : c.keepUci, inKind = san => kind.includes(S.sanToUci(c.fen, san));
      c.accept = c.check === 'tablebase' && c.tbMoves ? c.tbMoves.filter(m => m.r === Ac.tb && inKind(m.san)).map(m => m.san)
        : [A.san, ...c.lines.filter(l => inKind(l.san) && S.wp(A.cp) - S.wp(l.cp) <= 3).map(l => l.san)].filter((x, i, a) => a.findIndex(y => clean(y) === clean(x)) === i);
      c.gameRight = c.accept.some(x => clean(x) === clean(c.played)); }
    if (++n % 10 === 0) console.log(`${n}/${list.length}`); });
  pool.forEach(e => e.quit());
  const k = list.filter(c => c.kept), summary = { positions: list.length, decisions: list.filter(c => c.answer).length, kept: k.length,
    reasons: list.reduce((o, c) => { c.filtered.forEach(r => o[r] = (o[r] || 0) + 1); return o; }, {}),
    keptAnswer: { trade: k.filter(c => c.answer === 'trade').length, keep: k.filter(c => c.answer === 'keep').length }, keptGameRight: k.filter(c => c.gameRight).length,
    keptByResult: k.reduce((o, c) => (o[c.sc] = (o[c.sc] || 0) + 1, o), {}) };
  for (const c of list) { delete c.tradeUci; delete c.keepUci; }
  fs.writeFileSync(OUT, JSON.stringify({ meta: { generated: new Date().toISOString(), ms: MS, games: ev.length, summary }, positions: list }, null, 1));
  console.log(summary); })();
