// Triangulation check for hand-picked (textbook) positions, tablebase only, move by move:
//  - White to move wins, and every winning move (at most 3) is a king move (the others are accepted as equal);
//  - the same placement with Black to move is a win too (so the position is a zugzwang White wants to hand over);
//  - the tablebase line (White: the winning move that zeroes soonest; Black: the reply that holds out longest) comes back
//    to the start placement with Black to move before any pawn moves: White lost a move in a triangle.
// Prints the line and adds passing positions to analysis/kp_patterns.json as theme 'tri' (check: 'tablebase').
// Usage: node scripts/kptricheck.js "<fen>" ["<fen>" ...]
const fs = require('fs'), path = require('path'); process.chdir(path.join(__dirname, '..'));
const K = require('./kp-lib.js'); const { Game } = require('../src/chess.js'); const clean = s => s.replace(/[+#]/g, '');
const OUT = process.env.KP_PATTERNS || 'analysis/kp_patterns.json';
function check(fen) { const t = K.tb(fen); if (!t) return { ok: false, why: 'no tablebase answer' };
  const b = K.best(t), g0 = new Game(fen); if (t.res !== 'W' || b.length > 3) return { ok: false, why: `result ${t.res}, ${b.length} best moves` };
  for (const x of b) { const m0 = g0.moves().find(y => clean(y.san) === clean(x.san)); if (g0.b[m0.from] !== 'K') return { ok: false, why: 'a winning move is not a king move: ' + x.san }; }
  const tb2 = K.tb(fen.replace(' w ', ' b ')); if (!tb2 || tb2.res !== 'L') return { ok: false, why: 'with Black to move it is not lost for Black' };
  const g = new Game(fen), line = []; const start = fen.split(' ')[0];
  for (let i = 0; i < 16; i++) { const f = g.fen(), tt = K.tb(f); if (!tt) return { ok: false, why: 'no tablebase answer at ' + f };
    const me = g.turn === 'w', cands = K.best(tt); let pick;
    if (me) pick = cands.filter(x => x.dtz != null).sort((a, c) => Math.abs(a.dtz) - Math.abs(c.dtz))[0] || cands[0];
    else pick = cands.filter(x => x.dtz != null).sort((a, c) => Math.abs(c.dtz) - Math.abs(a.dtz))[0] || cands[0];
    const m = g.moves().find(x => clean(x.san) === clean(pick.san)); if (g.b[m.from].toUpperCase() === 'P' || g.b[m.to]) return { ok: false, why: 'a pawn moves or a capture before the triangle closes', line: [...line, m.san] };
    g.move(m); line.push(m.san); if (g.turn === 'b' && g.fen().split(' ')[0] === start) return { ok: true, line, m: line[0], eq: b.map(x => x.san).filter(x => clean(x) !== clean(line[0])), tbMoves: t.moves.map(x => ({ san: x.san, res: x.res })) }; }
  return { ok: false, why: 'no return to the start within 16 half-moves', line }; }
const J = JSON.parse(fs.readFileSync(OUT, 'utf8')); let added = 0;
for (const fen of process.argv.slice(2)) { const r = check(fen); console.log(r.ok ? 'OK  ' : 'NO  ', fen, r.ok ? r.line.join(' ') : r.why + (r.line ? ' | ' + r.line.join(' ') : ''));
  if (r.ok && !J.positions.some(p => p.fen === fen)) { const g = new Game(fen); J.positions.push({ theme: 'tri', fen, side: 'w', res: 'W', m: r.m, eq: r.eq, line: r.line, check: 'tablebase', textbook: true, tbMoves: r.tbMoves,
    nMoves: g.moves().length, kingDist: K.dist(g.kingSq(true), g.kingSq(false)) }); added++; } }
K.save(); if (added) fs.writeFileSync(OUT, JSON.stringify(J, null, 1)); console.log('added', added);
