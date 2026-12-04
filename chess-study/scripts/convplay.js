// Convert it, step 2: candidates for the four groups, from the diagnosis (analysis/convert_diag.json). Engine work only here;
// the hand-picked text lives in scripts/conv-text.js and scripts/convbuild.js writes src/conv-data.js.
//  plays   play-out starts, my move, re-checked at 2 s (tablebase <= 7 pieces):
//           close  much-better games that slipped: the position of my first real error, still >= +1.5
//           hold   worse games that were lost: the position of my first real error, between -2.5 and -0.2 (holdable)
//           after  right after the last rooks came off into a minor-piece ending (my move), anything better than -2.5;
//                  goal win if >= +1.5, else hold
//          Technical only: the best line keeps material within a pawn after each reply for 6 half-moves, no mate.
//  slips   "Did something just change?": the threat test. threat(fen) = what they win if I passed (null move: same
//          position, them to move), material after 4 half-moves of Stockfish's line, or mate. A yes-position: their last
//          move created a threat of >= 1 pawn that was not there before it (their best gain in the position before their
//          move was < 1 pawn), and my game move fell for it (my move loses material or allows mate), while the answer is
//          quiet (the best line is technical). A no-position: their last move was quiet (no check or capture), there is no
//          threat (< 1 pawn, no mate), and my game move was fine (< 3 win% at 100 ms).
//  pushes  "Push or hold?": real technical errors while I was better where exactly one of the game move and the best move
//          is a push (pawn advance, check, or piece into their half) and the other is quiet.
// Usage: node scripts/convplay.js [ms=1000]  → analysis/conv_candidates.json
const fs = require('fs'); const { Game } = require('../src/chess.js'); const S = require('./sf.js');
const MS = +process.argv[2] || 1000, OUT = 'analysis/conv_candidates.json', clean = s => s.replace(/[+#]/g, '');
const D = JSON.parse(fs.readFileSync('analysis/convert_diag.json', 'utf8'));
const EV = JSON.parse(fs.readFileSync('analysis/evals.json', 'utf8')).games, byLink = Object.fromEntries(EV.map(g => [g.link, g]));
const fenAt = (g, ply) => { const G = new Game(); for (let i = 0; i < ply - 1; i++) G.move(g.sans[i]); return G.fen(); }; // position before move `ply`
const real = D.errors.filter(e => e.real), own = e => e.filtered.length && e.filtered.every(r => /^my move (loses material|allows mate)/.test(r));
const quietBest = e => e.kept || own(e);
// --- play-out starts
const plays = [];
const firstErr = (link, pred) => real.filter(e => e.link === link && pred(e)).sort((a, b) => a.ply - b.ply)[0];
for (const g of D.games.filter(g => g.slipped && g.band === 'much')) { const e = firstErr(g.link, e => quietBest(e) && e.bestCp >= 150); if (e) plays.push({ group: 'close', goal: 'win', key: e.key, link: e.link, me: e.me, ply: e.ply, fen: e.fen, sc: g.sc, type: g.type }); }
for (const g of D.games.filter(g => g.slipped && g.band === 'worse')) { const e = firstErr(g.link, e => quietBest(e) && e.bestCp >= -250 && e.bestCp <= -20); if (e) plays.push({ group: 'hold', goal: 'hold', key: e.key, link: e.link, me: e.me, ply: e.ply, fen: e.fen, sc: g.sc, type: g.type }); }
for (const t of D.trades) { const g = byLink[t.link]; let ply = t.tradePly + 1; if ((ply % 2 === 1) !== (g.me === 'w')) ply++; if (ply > g.sans.length) continue;
  plays.push({ group: 'after', goal: null, key: g.link + '#' + ply, link: g.link, me: g.me, ply, fen: fenAt(g, ply), sc: g.sc, type: 'minor-piece ending after the rook trade', slipped: t.slipped }); }
// --- slip candidates
const slips = [];
for (const e of real.filter(e => own(e))) { const g = byLink[e.link]; const last = g.sans[e.ply - 2];
  slips.push({ kind: 'yes', key: e.key, link: e.link, me: e.me, ply: e.ply, fen: e.fen, prevFen: fenAt(g, e.ply - 1), last, played: e.played, band: e.band, sc: e.sc,
    best: e.best, bestLine: e.bestLine, replyLine: e.replyLine, lines: e.lines, accept: e.accept, bestCp: e.bestCp, playedCp: e.playedCp, check: e.check, tbBest: e.tbBest, tbPlayed: e.tbPlayed, filtered: e.filtered }); }
{ // no-slip candidates: my fine moves in the ending of slipped games, every 6th of my moves, their last move quiet
  for (const gd of D.games.filter(g => g.slipped)) { const g = byLink[gd.link], s = g.me === 'w' ? 1 : -1; let k = 0;
    for (let ply = g.eg.ply; ply <= g.sans.length; ply++) { if ((ply % 2 === 1) !== (g.me === 'w')) continue; const a = g.evals[ply - 1], b = g.evals[ply]; if (a == null || b == null) continue;
      if (S.wp(a * s) - S.wp(b * s) >= 3 || Math.abs(a) >= 600 || /[x+]/.test(g.sans[ply - 2] || 'x')) continue; if (k++ % 6) continue;
      slips.push({ kind: 'no', key: g.link + '#' + ply, link: g.link, me: g.me, ply, fen: fenAt(g, ply), prevFen: fenAt(g, ply - 1), last: g.sans[ply - 2], played: g.sans[ply - 1], band: gd.band, sc: g.sc }); } } }
// --- push-or-hold candidates
const isPush = (fen, san, me) => { const g = new Game(fen), m = g.moves().find(x => clean(x.san) === clean(san)); if (!m) return false; const p = g.b[m.from].toUpperCase(), r = 8 - (m.to >> 3), rel = me === 'w' ? r : 9 - r;
  return (p === 'P' && !/x/.test(san)) || /\+/.test(san) || (p !== 'K' && p !== 'P' && rel >= 5); };
const pushes = real.filter(e => e.kept && e.pressing && e.check !== 'tablebase').map(e => ({ e, pp: isPush(e.fen, e.played, e.me), bp: isPush(e.fen, e.best, e.me) })).filter(x => x.pp !== x.bp)
  .map(({ e, bp }) => ({ key: e.key, link: e.link, me: e.me, ply: e.ply, fen: e.fen, played: e.played, answer: bp ? 'push' : 'hold', band: e.band, sc: e.sc, best: e.best, bestLine: e.bestLine,
    replyLine: e.replyLine, lines: e.lines, accept: e.accept, bestCp: e.bestCp, playedCp: e.playedCp, check: e.check, pushAccept: e.accept.filter(s => isPush(e.fen, s, e.me)), holdAccept: e.accept.filter(s => !isPush(e.fen, s, e.me)) }));
console.log(`plays ${plays.length} (close ${plays.filter(p => p.group === 'close').length}, hold ${plays.filter(p => p.group === 'hold').length}, after ${plays.filter(p => p.group === 'after').length}), slips yes ${slips.filter(s => s.kind === 'yes').length} no ${slips.filter(s => s.kind === 'no').length}, pushes ${pushes.length}`);
const nullFen = fen => { const f = fen.split(' '); f[1] = f[1] === 'w' ? 'b' : 'w'; f[3] = '-'; return f.join(' '); };
async function threat(e, fen, side) { // what `side` (to move in fen) wins: material after 4 half-moves of the best line, mate flag
  const t = (await e.search(fen, MS, 1))[0]; if (!t) return { gain: 0, mate: false, line: [] }; const L = S.playLine(fen, t.pv), m0 = S.material(fen, side);
  const end = L[Math.min(3, L.length - 1)]; return { gain: end ? S.material(end.fen, side) - m0 : 0, mate: t.cp >= 9990, cp: t.cp, line: L.slice(0, 6).map(x => x.san) }; }
(async () => { const pool = await S.pool(4); let n = 0; const all = [...plays.map(x => ['p', x]), ...slips.map(x => ['s', x])];
  await S.runAll(pool, all, async (e, [t, c]) => {
    if (t === 'p') { const top = await e.search(c.fen, 2000, 1); const L = S.playLine(c.fen, top[0].pv); c.cp = top[0].cp; c.depth = top[0].depth; c.line = L.slice(0, 8).map(x => x.san); c.check = 'stockfish 2000 ms';
      const m0 = S.material(c.fen, c.me), reasons = [];
      if (Math.abs(c.cp) >= 9990) reasons.push('mate on the line');
      if (L.slice(0, 6).some((x, i) => (i % 2 === 1 || i === Math.min(5, L.length - 1)) && Math.abs(S.material(x.fen, c.me) - m0) > 1)) reasons.push('material swings on the line');
      if (S.pieces(c.fen) <= 7) { const tb = S.tablebase(c.fen); if (tb) { c.tb = { W: 'W', L: 'L', D: 'D' }[({ win: 'W', loss: 'L', draw: 'D', 'cursed-win': 'D', 'blessed-loss': 'D', 'maybe-win': 'W', 'maybe-loss': 'L' })[tb.category]]; c.check = 'tablebase'; } }
      if (c.group === 'after') c.goal = (c.tb ? c.tb === 'W' : c.cp >= 150) ? 'win' : 'hold';
      const ok = c.tb ? (c.goal === 'win' ? c.tb === 'W' : c.tb === 'D') : c.goal === 'win' ? c.cp >= 150 : c.cp >= -250 && c.cp <= (c.group === 'after' ? 149 : -20);
      if (!ok) reasons.push(c.goal === 'win' ? 'not +1.5 at the deeper check' : 'not a holdable worse position at the deeper check');
      c.filtered = reasons; c.kept = !reasons.length; }
    else { const inCheck = new Game(c.fen).inCheck(); c.inCheck = inCheck;
      c.now = inCheck ? { gain: 0, mate: false, line: [], check: true } : await threat(e, nullFen(c.fen), c.me === 'w' ? 'b' : 'w');
      c.before = await threat(e, c.prevFen, c.me === 'w' ? 'b' : 'w');
      if (c.kind === 'no') { const top = await e.search(c.fen, MS, 3); c.lines = top.map(t => ({ san: S.uciToSan(c.fen, t.uci), cp: t.cp, line: S.playLine(c.fen, t.pv).slice(0, 6).map(x => x.san) }));
        c.bestCp = top[0].cp; c.best = c.lines[0].san; c.accept = c.lines.filter(l => S.wp(c.bestCp) - S.wp(l.cp) <= 3).map(l => l.san);
        const m0 = S.material(c.fen, c.me), L = S.playLine(c.fen, top[0].pv); c.quiet = !/[x+]/.test(c.best) && !L.slice(0, 6).some((x, i) => (i % 2 === 1) && Math.abs(S.material(x.fen, c.me) - m0) > 1) && Math.abs(c.bestCp) < 9990; }
      c.changed = c.kind === 'yes' ? !inCheck && (c.now.gain >= 1 || c.now.mate) && c.before.gain < 1 && !c.before.mate : null;
      c.kept = c.kind === 'yes' ? c.changed : !inCheck && c.now.gain < 1 && !c.now.mate && c.quiet; }
    if (++n % 25 === 0) console.log(`${n}/${all.length}`); });
  pool.forEach(e => e.quit());
  const sum = { plays: {}, slips: { yes: slips.filter(s => s.kind === 'yes').length, yesKept: slips.filter(s => s.kind === 'yes' && s.kept).length, no: slips.filter(s => s.kind === 'no').length, noKept: slips.filter(s => s.kind === 'no' && s.kept).length },
    pushes: { n: pushes.length, push: pushes.filter(p => p.answer === 'push').length, hold: pushes.filter(p => p.answer === 'hold').length } };
  for (const gname of ['close', 'hold', 'after']) { const P = plays.filter(p => p.group === gname); sum.plays[gname] = { n: P.length, kept: P.filter(p => p.kept).length }; }
  fs.writeFileSync(OUT, JSON.stringify({ meta: { generated: new Date().toISOString(), ms: MS, summary: sum }, plays, slips, pushes }, null, 1)); console.log(JSON.stringify(sum)); })();
