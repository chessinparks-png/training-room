// Coach analysis module (src/coach-engine.js), no UI: name match (White and Black games), opening protection,
// timeout survival (a scripted engine that hangs, and real Stockfish 10 cut short), the 3-turning-point cap,
// the habit rule and progress batches, multi-game PGN split. Most cases use a scripted UCI worker in the page so the
// expected flags are exact; one case runs the real Stockfish worker.
// Run from the project root: node tests/testcoach.js
const puppeteer = require('puppeteer'); const fs = require('fs'); const { Game } = require('../src/chess.js');

const W_MOVES = '1. d4 Nf6 2. Nc3 d5 3. Bf4 Bd7 4. e3 e6 5. Nf3 c5 6. Ne5 Nc6 7. Be2 Qb6 8. Nxd7 Nxd7 9. dxc5 Nxc5 10. O-O Be7 11. Rb1 O-O 12. Bg3 Rfd8 13. Bf3 Bf6 14. Qe2 d4 15. Ne4 Nxe4 16. Bxe4 dxe3 17. fxe3 Nb4 18. Kh1 Na6 19. Qh5 g6 20. Qf3 Bg7 21. Qxf7+ Kh8 22. Qxb7 Rab8 23. Qxb6 Rxb6 24. Bd3 Bxb2 25. Bxa6 Rxa6 26. Rxb2 1-0';
const B_MOVES = '1. e4 Nc6 2. Nf3 e5 3. Bc4 g6 4. O-O Bg7 5. Nc3 Nge7 6. d3 h6 7. a3 d6 8. Nd5 O-O 9. c3 Nxd5 10. Bxd5 Ne7 11. Bb3 Kh7 12. d4 Bg4 13. h3 Bxf3 14. Qxf3 exd4 15. cxd4 Bxd4 16. Be3 Bxb2 17. Rad1 Bg7 18. Bxf7 Nc6 19. Bxg6+ Kxg6 20. Qg4+ Kh7 21. f4 Qe8 22. f5 Ne5 0-1';
const pgn = (white, black, moves, extra) => `[Event "Live Chess"]\n[Site "Chess.com"]\n[Date "2026.12.01"]\n[White "${white}"]\n[Black "${black}"]\n[Result "*"]\n[ECO "D00"]\n[ECOUrl "https://www.chess.com/openings/Queens-Pawn-Opening-Chigorin-Variation-2...Nf6-3.Bf4"]\n[TimeControl "180+2"]\n${extra || ''}\n${moves}\n`;

// position key (first four FEN fields) and uci before each half-move, numbered like the coach does (ply 1 = 1. White)
function plies(moves) {
  const g = new Game(), out = [];
  for (const t of moves.replace(/\d+\.(\.\.)?/g, ' ').split(/\s+/).filter((x) => x && !/^(1-0|0-1|\*|1\/2-1\/2)$/.test(x))) {
    const m = g.moves().find((k) => k.san.replace(/[+#]/g, '') === t.replace(/[+#]/g, ''));
    out.push({ key: g.fen().split(' ').slice(0, 4).join(' '), uci: require('../src/chess.js').name(m.from) + require('../src/chess.js').name(m.to), san: m.san, moveNo: g.full });
    g.move(m);
  }
  return out;
}
const cpFor = (w) => Math.round(-Math.log(100 / w - 1) / 0.00368208); // inverse of the coach's win% formula
const loss = (P, i, L, best) => ({ [P[i].key]: { [P[i].uci]: cpFor(50 - L), ...(best || {}) } }); // played move loses L win% from 50

(async () => {
  const fails = []; const ok = (c, msg) => { if (!c) fails.push(msg); };
  const b = await puppeteer.launch({ args: ['--no-sandbox'], executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined) });
  const p = await b.newPage(); p.on('pageerror', (e) => fails.push('PAGEERR ' + e.message));
  await p.goto('file://' + process.cwd() + '/vendor/stockfish/README.md'); // a file:// origin, so localStorage works
  await p.setContent('<!doctype html><title>coach</title><script type="text/plain" id="sfsrc"></script>');
  await p.$eval('#sfsrc', (e, s) => { e.textContent = s; }, fs.readFileSync('vendor/stockfish/stockfish.asm.js', 'utf8'));
  await p.addScriptTag({ path: 'src/chess.js' }); await p.addScriptTag({ path: 'src/coach-engine.js' });
  // scripted UCI worker: SCRIPT[posKey][uci] = cp for the side to move, or [cp, 'rest of the line'] (unscripted moves 0); HANG[posKey] = answer depths 1-3, then never again
  await p.evaluate(() => {
    window.SCRIPT = {}; window.HANG = {};
    window.FakeWorker = class { constructor() { this.mpv = 1; this.fen = null; }
      postMessage(s) { const say = (l) => setTimeout(() => this.onmessage && this.onmessage({ data: l }), 0);
        if (s === 'uci') return say('uciok'); if (s === 'isready') return say('readyok');
        let m; if ((m = s.match(/MultiPV value (\d+)/))) { this.mpv = +m[1]; return; }
        if (s.startsWith('position fen ')) { this.fen = s.slice(13); return; }
        if (s.startsWith('go ')) { const depth = +s.match(/depth (\d+)/)[1], sm = (s.split(' searchmoves ')[1] || '').split(' ').filter(Boolean);
          const g = new MiniChess.Game(this.fen), key = this.fen.split(' ').slice(0, 4).join(' '), sc = SCRIPT[key] || {};
          let ms = g.moves().map((x) => MiniChess.name(x.from) + MiniChess.name(x.to) + (x.promo ? x.promo.toLowerCase() : ''));
          if (sm.length) ms = ms.filter((u) => sm.includes(u));
          const ranked = ms.map((u) => { const v = sc[u] !== undefined ? sc[u] : 0; return { u, cp: Array.isArray(v) ? v[0] : v, pv: Array.isArray(v) ? u + ' ' + v[1] : u }; }).sort((a, c) => c.cp - a.cp).slice(0, this.mpv);
          const hang = HANG[key]; const last = hang ? 3 : depth;
          for (let d = 1; d <= last; d++) ranked.forEach((r, i) => say(`info depth ${d} multipv ${i + 1} score cp ${r.cp} nodes 1 pv ${r.pv}`));
          if (!hang) say('bestmove ' + (ranked[0] ? ranked[0].u : '(none)')); return; }
      }
      terminate() { this.onmessage = null; } };
    window.run = async (pgn, opt, script, hang) => { SCRIPT = script || {}; HANG = hang || {};
      const engine = CoachEngine.createEngine(() => new FakeWorker(), { stopGraceMs: 100 });
      return CoachEngine.analyzeGame(pgn, Object.assign({ engine, quickTimeMs: 2000, deepTimeMs: 2000 }, opt || {})); };
  });
  const run = (pgnText, opt, script, hang) => p.evaluate((a, o, s, h) => run(a, o, s, h), pgnText, opt || {}, script || {}, hang || {});
  const W = plies(W_MOVES), B = plies(B_MOVES);
  const idx = (P, moveNo, white) => P.findIndex((x, i) => x.moveNo === moveNo && (i % 2 === 0) === white);

  // 1. win% formula
  const wp = await p.evaluate(() => [CoachEngine.winPct(0), CoachEngine.winPct(100), CoachEngine.winPct(-300)].map((x) => Math.round(x * 100) / 100));
  ok(wp[0] === 50 && Math.abs(wp[1] - 59.1) < 0.1 && Math.abs(wp[2] - 24.97) < 0.1, 'win% formula ' + wp);

  // 2. name match: strict, case-insensitive, White and Black; no guessing
  const w14 = idx(W, 14, true), b14 = idx(B, 14, false);
  let r = await run(pgn('AyanaBear', 'someone', W_MOVES), {}, loss(W, w14, 20));
  ok(!r.error && r.game.mySide === 'white', 'White game: side');
  ok(r.turningPoints.length === 1 && r.turningPoints[0].san === W[w14].san, 'White game: the 20% loss at move 14 flagged ' + JSON.stringify(r.turningPoints.map((t) => t.san)));
  r = await run(pgn('someone', 'AYANABEAR', B_MOVES), {}, loss(B, b14, 20));
  ok(!r.error && r.game.mySide === 'black', 'Black game: side');
  ok(r.turningPoints.length === 1 && r.turningPoints[0].san === B[b14].san && r.turningPoints[0].side === 'black', 'Black game: flags my Black move only ' + JSON.stringify(r.turningPoints.map((t) => t.san)));
  ok(r.game.opening === 'Queens Pawn Opening Chigorin Variation 2...Nf6 3.Bf4' && r.game.openingSource === 'ECOUrl', 'opening from ECOUrl: ' + r.game.opening);
  r = await run(pgn('ayanabear2', 'bear', W_MOVES));
  ok(r.error === 'name-not-found' && !r.turningPoints, 'neither side matches: error object, got ' + JSON.stringify(r).slice(0, 120));
  r = await run(pgn('x', 'y', W_MOVES), { name: 'x' });
  ok(!r.error && r.game.mySide === 'white', 'name is editable');
  r = await run(pgn('someone', 'LocalChessExpert', B_MOVES));
  ok(!r.error && r.game.mySide === 'black' && r.game.me === 'localchessexpert', 'default list: second name matches as Black ' + JSON.stringify(r.error || r.game.me));
  r = await run(pgn('ayanabear', 'localchessexpert', W_MOVES));
  ok(r.error === 'both-sides-match', 'both sides are my names: error ' + r.error);
  r = await run(pgn('localchessexpert', 'x', W_MOVES), { names: ['foo', 'LOCALCHESSEXPERT'] });
  ok(!r.error && r.game.mySide === 'white', 'names list is editable');
  r = await run(pgn('localchessexpert', 'x', W_MOVES), { names: ['localchess'] });
  ok(r.error === 'name-not-found', 'no partial matches');
  const op = await p.evaluate(() => [CoachEngine.openingName({ ECO: 'B07' }), CoachEngine.openingName({}), CoachEngine.openingName({ ECOUrl: 'https://www.chess.com/openings/Kings-Indian-Defense-4.e4-d6-5.Nf3-O-O' })]);
  ok(op[0].name === 'B07' && op[0].source === 'ECO' && op[1].name === null && op[2].name === 'Kings Indian Defense 4.e4 d6 5.Nf3 O-O', 'opening from ECO only / none ' + JSON.stringify(op));

  // 3. opening protection (Black game, so the Jobava rule is not involved)
  const b6 = idx(B, 6, false), b11 = idx(B, 11, false), b13 = idx(B, 13, false);
  r = await run(pgn('x', 'ayanabear', B_MOVES), {}, { ...loss(B, b6, 20) });
  ok(r.turningPoints.length === 0 && r.quietSlips.length === 0, 'move 6, 20% loss: not flagged, not even a slip (opening bar 25)');
  r = await run(pgn('x', 'ayanabear', B_MOVES), {}, { ...loss(B, b6, 30) });
  ok(r.turningPoints.length === 1 && r.turningPoints[0].moveNo === 6 && r.turningPoints[0].bar === 25, 'move 6, 30% loss: flagged');
  const hist = (keys) => [{ id: 'g1', opening: keys, tags: [] }, { id: 'g2', opening: keys, tags: [] }];
  const k11 = B[b11].key + '|' + B[b11].san.replace(/[+#]/g, ''), k13 = B[b13].key + '|' + B[b13].san.replace(/[+#]/g, '');
  r = await run(pgn('x', 'ayanabear', B_MOVES), { history: hist([k11, k13]) }, { ...loss(B, b11, 30), ...loss(B, b13, 30) });
  ok(r.turningPoints.length === 1 && r.turningPoints[0].moveNo === 13, 'played in 2 saved games: move 11 protected, move 13 (past 12) still flagged ' + JSON.stringify(r.turningPoints.map((t) => t.moveNo)));
  r = await run(pgn('x', 'ayanabear', B_MOVES), { history: [{ id: 'g1', opening: [k11], tags: [] }] }, { ...loss(B, b11, 30) });
  ok(r.turningPoints.length === 1, 'played in only 1 saved game: still flagged');
  // Jobava London: Nc3 (move 2) and Bf4 (move 3) with huge losses are never flagged
  r = await run(pgn('ayanabear', 'x', W_MOVES), {}, { ...loss(W, idx(W, 2, true), 40), ...loss(W, idx(W, 3, true), 40) });
  ok(r.turningPoints.length === 0 && r.quietSlips.length === 0 && r.engine.skipped.protected === 2, 'Jobava Nc3/Bf4 not flagged in the first 12 moves');
  const J_MOVES = '1. d4 Nf6 2. Nc3 d5 3. Bf4 e6 4. e3 Be7 5. Nf3 O-O 6. Bd3 c5 7. O-O Nc6 8. a3 a6 9. Re1 b5 10. Ne2 Bb7 11. c3 Qb6 12. Ng3 Rfd8 13. h4 Rac8 *';
  const J = plies(J_MOVES);
  r = await run(pgn('ayanabear', 'x', J_MOVES), {}, { ...loss(J, idx(J, 3, true), 40), ...loss(J, idx(J, 13, true), 30) });
  ok(r.turningPoints.length === 1 && r.turningPoints[0].san === 'h4' && r.turningPoints[0].moveNo === 13 && r.engine.skipped.protected === 1, 'Jobava h4 at move 13: normal rules, flagged; Bf4 at move 3 still protected ' + JSON.stringify(r.turningPoints.map((t) => t.moveNo + t.san)));

  // 4. cap: five mistakes after move 12 -> 3 turning points by loss, the rest in quiet slips
  const losses = { 13: 14, 15: 30, 16: 18, 17: 25, 19: 13 };
  let sc = {}; for (const [n, L] of Object.entries(losses)) Object.assign(sc, loss(W, idx(W, +n, true), L));
  r = await run(pgn('ayanabear', 'x', W_MOVES), {}, sc);
  ok(r.turningPoints.map((t) => t.moveNo).join() === '15,16,17', 'cap: top 3 by loss ' + r.turningPoints.map((t) => t.moveNo + ':' + t.loss).join());
  ok(r.quietSlips.map((t) => t.moveNo).join() === '13,19', 'cap: the rest are quiet slips ' + r.quietSlips.map((t) => t.moveNo).join());
  ok(r.turningPoints.every((t) => t.depth === 16 && t.pass === 2), 'suspects re-checked at depth 16');
  ok(r.tags.length <= 3, 'one tag per turning point at most');

  // 5. style: a forcing move within 2.5% of best is recommended; "try first" only with a 10% gap; sound forcing moves not criticized
  const w21 = idx(W, 21, true); // 21. Qxf7+ (a capture with check)
  r = await run(pgn('ayanabear', 'x', W_MOVES), {}, { [W[w21].key]: { [W[w21].uci]: cpFor(41), h2h3: cpFor(50) } });
  ok(r.turningPoints.length === 0 && r.quietSlips.length === 0, 'forcing move losing 9% is not criticized');
  const w20 = idx(W, 20, true); // 20. Qf3; script: best quiet a2a3 at 60%, the first legal capture at 58%
  const cap20 = await p.evaluate((fen) => { const g = new MiniChess.Game(fen + ' 0 1'); const m = g.moves().find((x) => x.cap); return m && MiniChess.name(m.from) + MiniChess.name(m.to); }, W[w20].key);
  r = await run(pgn('ayanabear', 'x', W_MOVES), {}, { [W[w20].key]: { [W[w20].uci]: cpFor(40), a2a3: cpFor(60), [cap20]: cpFor(58) } });
  const t20 = r.turningPoints[0];
  ok(t20 && t20.best.san === 'a3' && t20.recommended.tieBreak && !!t20.recommended.forcing && t20.tryFirst === null, 'tie-break to the capture, no try-first ' + JSON.stringify(t20 && t20.recommended));
  r = await run(pgn('ayanabear', 'x', W_MOVES), {}, { [W[w20].key]: { [W[w20].uci]: cpFor(40), a2a3: cpFor(70) } });
  ok(r.turningPoints[0] && r.turningPoints[0].tryFirst === 'a3', 'try first when best is 10%+ ahead of second');

  // 5b. tags: collinear (the missed best move keeps my last-moved piece on that move's line), switchback, line-up (their reply pins/skewers)
  const w13 = idx(W, 13, true); // after 12.Bg3 (f4-g3); 13.Bf3 played
  r = await run(pgn('ayanabear', 'x', W_MOVES), {}, { [W[w13].key]: { [W[w13].uci]: cpFor(35), g3e5: cpFor(55) } });
  ok(r.turningPoints[0] && r.turningPoints[0].tag === 'collinear' && r.turningPoints[0].evidence.line.join() === 'f4,g3,e5', 'collinear: missed Be5 on the f4-g3 line ' + JSON.stringify(r.turningPoints[0] && [r.turningPoints[0].tag, r.turningPoints[0].evidence]));
  r = await run(pgn('ayanabear', 'x', W_MOVES), {}, { [W[w13].key]: { [W[w13].uci]: cpFor(35), g3f4: cpFor(55) } });
  ok(r.turningPoints[0] && r.turningPoints[0].tag === 'switchback', 'switchback: missed Bf4 back to where it came from ' + JSON.stringify(r.turningPoints[0] && r.turningPoints[0].tag));
  const LU = plies('1. d4 e6 2. Nc3 Bb4 *'), lu = idx(LU, 2, true);
  r = await run(pgn('ayanabear', 'x', '1. d4 e6 2. Nc3 Bb4 *'), {}, { [LU[lu].key]: { [LU[lu].uci]: [cpFor(20), 'f8b4'] } });
  ok(r.turningPoints[0] && r.turningPoints[0].tag === 'line-up' && r.turningPoints[0].evidence.line.join() === 'b4,c3,e1', 'line-up: ...Bb4 pins Nc3 to Ke1 ' + JSON.stringify(r.turningPoints[0] && [r.turningPoints[0].tag, r.turningPoints[0].evidence]));
  ok(await p.evaluate(() => CoachEngine.TAGS.includes('line-up') && CoachEngine.TAGS.includes('collinear')), 'both tags exist');

  // 5c. allowed-tactic is proven only by the engine's line: their reply wins material (net loss for me within 3 plies) or mates. A trade is not a tactic.
  const AT_MOVES = '1. e4 e5 2. Nf3 Nc6 3. Bc4 *', AT = plies(AT_MOVES), at3 = idx(AT, 3, true);
  const atRun = (line) => run(pgn('ayanabear', 'x', AT_MOVES), {}, { [AT[at3].key]: { [AT[at3].uci]: [cpFor(20), line] } });
  r = await atRun('c6d4 c2c3 d4f3');
  ok(r.turningPoints[0] && r.turningPoints[0].tag === 'allowed-tactic' && r.turningPoints[0].evidence.kind === 'material' && r.turningPoints[0].evidence.lost === 3, 'allowed-tactic: a piece lost within 3 plies ' + JSON.stringify(r.turningPoints[0] && [r.turningPoints[0].tag, r.turningPoints[0].evidence]));
  r = await atRun('c6d4 f3d4 e5d4');
  ok(r.turningPoints[0] && r.turningPoints[0].tag === 'better-move-existed' && r.turningPoints[0].evidence === null, 'a plain trade is not allowed-tactic: neutral tag, no evidence ' + JSON.stringify(r.turningPoints[0] && [r.turningPoints[0].tag, r.turningPoints[0].evidence]));
  r = await atRun('c6d4');
  ok(r.turningPoints[0] && r.turningPoints[0].tag === 'better-move-existed', 'a line that stops early is not confirmed: neutral tag');
  r = await atRun('f8c5 d2d3 c5f2');   // their reply, a quiet move, then a pawn is taken with check: material
  ok(r.turningPoints[0] && r.turningPoints[0].tag === 'allowed-tactic', 'a pawn won within 3 plies counts ' + JSON.stringify(r.turningPoints[0] && r.turningPoints[0].tag));
  const MT_FEN = '3r2k1/5ppp/8/8/8/8/R4PPP/6K1 w - - 0 30', MT_KEY = MT_FEN.split(' ').slice(0, 4).join(' ');   // 30. Ra3? Rd1#
  r = await run(`[White "ayanabear"]\n[Black "x"]\n[SetUp "1"]\n[FEN "${MT_FEN}"]\n\n30. Ra3 *`, {}, { [MT_KEY]: { a2a3: [cpFor(20), 'd8d1'], a2a1: cpFor(60) } });
  ok(r.turningPoints[0] && r.turningPoints[0].tag === 'allowed-tactic' && r.turningPoints[0].evidence.kind === 'mate', 'allowed-tactic: forced mate in their line ' + JSON.stringify(r.turningPoints[0] && [r.turningPoints[0].tag, r.turningPoints[0].evidence]) + JSON.stringify(r.error));
  const neu = await p.evaluate(() => { const st = CoachEngine.createStore(); const mk = (i) => ({ game: { id: 'n' + i, date: '2026.12.0' + i, mySide: 'white', openingKeys: [] }, tags: ['better-move-existed'] });
    for (let i = 1; i <= 4; i++) st.save(mk(i)); return { habits: st.habits(), neutral: CoachEngine.NEUTRAL, counts: st.progress()[0].counts }; });
  ok(neu.neutral === 'better-move-existed' && neu.habits.length === 0 && neu.counts['better-move-existed'] === 4, 'neutral tag: counted per batch, never a habit ' + JSON.stringify(neu));

  // 6. timeout survival: one position never answers; the review goes on and uses depths 1-3 from it, the rest at full depth
  const w15 = idx(W, 15, true);
  r = await p.evaluate(async (pg, hk, s) => { SCRIPT = s; HANG = { [hk]: 1 }; const engine = CoachEngine.createEngine(() => new FakeWorker(), { stopGraceMs: 50 });
    const t0 = Date.now(); const out = await CoachEngine.analyzeGame(pg, { engine, quickTimeMs: 150, deepTimeMs: 150 }); out.ms = Date.now() - t0; out.restarts = engine.stats.restarts; return out; },
  pgn('ayanabear', 'x', W_MOVES), W[w15].key, { ...loss(W, w15, 30), ...loss(W, idx(W, 17, true), 25) });
  ok(!r.error && r.engine.judged === W.filter((_, i) => i % 2 === 0).length && r.engine.timeouts >= 1 && r.restarts >= 1, 'hang: review finished, worker restarted ' + JSON.stringify(r.engine) + ' restarts ' + r.restarts);
  const tp15 = r.turningPoints.find((t) => t.moveNo === 15), tp17 = r.turningPoints.find((t) => t.moveNo === 17);
  ok(tp15 && tp15.depth === 3 && tp15.timedOut && tp17 && tp17.depth === 16, 'hang: partial result used (depth 3), next move at depth 16 ' + JSON.stringify(r.turningPoints.map((t) => [t.moveNo, t.depth])));
  // real Stockfish 10 (asm.js), cut short hard
  const real = await p.evaluate(async (pg) => { const engine = CoachEngine.createEngine(CoachEngine.browserWorkerFactory(), { stopGraceMs: 1500 });
    const s = await engine.search('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', { depth: 40, multipv: 3, timeMs: 400 });
    const depths = Object.keys(s.byDepth).map(Number);
    const short = pg.split('\n').filter((l) => !/^1\./.test(l)).join('\n') + '\n1. d4 Nf6 2. Nc3 d5 3. Bf4 e6 4. e3 Bb4 5. Nf3 *';
    const rep = await CoachEngine.analyzeGame(short, { engine, quickDepth: 30, deepDepth: 40, quickTimeMs: 250, deepTimeMs: 250 });
    engine.quit(); return { timedOut: s.timedOut, maxDepth: Math.max(...depths), lines: Object.keys(s.byDepth[Math.max(...depths)] || {}).length, rep }; }, pgn('ayanabear', 'x', ''));
  ok(real.timedOut && real.maxDepth >= 1 && real.maxDepth < 40, 'real Stockfish: stopped at the limit, depth ' + real.maxDepth);
  ok(!real.rep.error && real.rep.engine.judged === 5, 'real Stockfish: 5 moves judged under a 250 ms limit ' + JSON.stringify(real.rep.engine));

  // 7. habits and progress (localStorage, versioned key): a tag counts once per game; games in PGN date order, then saved order
  const hb = await p.evaluate(() => { localStorage.clear(); const st = CoachEngine.createStore(localStorage);
    const mk = (i, date, tags, time) => ({ game: { id: 'g' + i, date, time: time || null, mySide: 'white', openingKeys: [] }, tags });
    const d = (n) => '2026.12.' + String(n).padStart(2, '0');
    for (let i = 1; i <= 10; i++) st.save(mk(i, d(i + 1), i <= 2 ? ['loose-piece', 'loose-piece'] : i <= 5 ? ['switchback'] : i >= 9 ? ['line-up'] : []));
    st.save(mk(0, d(1), ['line-up']));                      // saved last but played first: not in the last 10 by date
    st.save(mk(3, d(4), ['switchback']));                   // same game again: replaced, not added
    const byDate = st.habits();
    const same = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => ({ id: 's' + i, date: i === 11 ? '????.??.??' : '2026.12.05', tags: [1, 9, 10].includes(i) ? ['collinear'] : [] })); // s11 undated: oldest, so s1 stays in the last 10
    return { key: CoachEngine.STORE_KEY, raw: JSON.parse(localStorage.getItem(CoachEngine.STORE_KEY)), habits: byDate, progress: st.progress(),
      sameDate: CoachEngine.habits(same) }; });
  ok(/v\d+$/.test(hb.key) && hb.raw.version === 1 && hb.raw.games.length === 11, 'store: versioned key, 11 games ' + hb.key);
  ok(JSON.stringify(hb.habits) === JSON.stringify([{ tag: 'switchback', count: 3, games: 10 }]), 'habit: switchback in 3 games; loose-piece twice in 2 games is not; the 3rd line-up game is older by date ' + JSON.stringify(hb.habits));
  ok(JSON.stringify(hb.sameDate) === JSON.stringify([{ tag: 'collinear', count: 3, games: 10 }]), 'same date: saved order decides; undated counts as oldest ' + JSON.stringify(hb.sameDate));
  ok(hb.progress.length === 2 && JSON.stringify(hb.progress[0].counts) === JSON.stringify({ 'line-up': 2, 'loose-piece': 2, switchback: 3 }) && JSON.stringify(hb.progress[1].counts) === JSON.stringify({ 'line-up': 1 }) && !hb.progress[1].complete, 'progress per 10 games by date, games per tag ' + JSON.stringify(hb.progress));
  ok(!JSON.stringify(hb).match(/point|streak|badge/i), 'no points, streaks or badges');

  // 8. multi-game PGN split (CRLF, blank lines, comments with clocks), review saves each of my games
  const three = [pgn('ayanabear', 'a', W_MOVES), pgn('b', 'ayanabear', B_MOVES), pgn('c', 'd', '1. e4 {[%clk 0:03:00]} e5 {[%clk 0:02:59.1]} *')].join('\r\n\r\n');
  const sp = await p.evaluate(async (t) => { localStorage.clear(); const parts = CoachEngine.splitPgn(t);
    const engine = CoachEngine.createEngine(() => new FakeWorker()); SCRIPT = {}; HANG = {};
    const reps = await CoachEngine.reviewPgn(t, { engine, storage: localStorage });
    return { n: parts.length, whites: parts.map((x) => CoachEngine.parsePgn(x).headers.White), clk: CoachEngine.parsePgn(parts[2]).moves, reps: reps.map((r) => r.error || r.game.mySide),
      saved: JSON.parse(localStorage.getItem(CoachEngine.STORE_KEY)).games.length }; }, three);
  ok(sp.n === 3 && sp.whites.join() === 'ayanabear,b,c', 'split into 3 ' + JSON.stringify(sp.whites));
  ok(sp.clk.length === 2 && sp.clk[0].clock === 180 && Math.abs(sp.clk[1].clock - 179.1) < 0.01, 'clocks read ' + JSON.stringify(sp.clk));
  ok(sp.reps.join() === 'white,black,name-not-found' && sp.saved === 2, 'review: 2 mine saved, 1 error ' + sp.reps.join());

  await b.close();
  console.log(fails.length ? 'FAIL\n' + fails.join('\n') : 'coach engine: all checks passed');
  if (fails.length) process.exitCode = 1;
})();
