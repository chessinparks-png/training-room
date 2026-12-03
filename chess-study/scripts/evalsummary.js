// Summarise analysis/evals.json → analysis/eval_summary.json (and print it).
// Groups: all games, Queen's Pawn as White, other White, Black, King's Indian as Black. Evals in pawns, my side.
const fs = require('fs'); const d = JSON.parse(fs.readFileSync('analysis/evals.json', 'utf8'));
const G = d.games;
const TB = fs.existsSync('analysis/tablebase_games.json') ? Object.fromEntries(JSON.parse(fs.readFileSync('analysis/tablebase_games.json', 'utf8')).games.filter(r => r.checked).map(r => [r.link, r])) : {}; const P = v => v == null ? null : Math.max(-20, Math.min(20, v / 100)); // pawns, mates clipped to ±20
const wp = cp => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp)))) - 1);
const score = a => a.length ? +(a.reduce((s, g) => s + (g.sc === 'W' ? 1 : g.sc === 'D' ? .5 : 0), 0) / a.length * 100).toFixed(0) : null;
const wdl = a => `${a.filter(g => g.sc === 'W').length}-${a.filter(g => g.sc === 'D').length}-${a.filter(g => g.sc === 'L').length}`;
const med = a => { a = a.filter(v => v != null).sort((x, y) => x - y); return a.length ? +a[Math.floor(a.length / 2)].toFixed(2) : null; };
const mine = (g, i) => g.evals[i] == null ? null : g.evals[i] * (g.me === 'w' ? 1 : -1);
const bucket = v => v == null ? 'n/a' : v >= 150 ? 'winning (≥+1.5)' : v >= 50 ? 'better (+0.5..+1.5)' : v > -50 ? 'level (±0.5)' : v > -150 ? 'worse (-0.5..-1.5)' : 'losing (≤-1.5)';
const phase = (g, ply) => ply <= 30 ? 'opening (≤move 15)' : g.eg && ply >= g.eg.ply ? 'endgame' : 'middlegame';
// Win% I give away by phase (sum of my own moves' win% drops)
function lost(g) { const o = { opening: 0, middlegame: 0, endgame: 0 };
  for (let i = 1; i < g.evals.length; i++) { if ((i % 2 === 1) !== (g.me === 'w')) continue; const a = mine(g, i - 1), b = mine(g, i); if (a == null || b == null) continue;
    const l = Math.max(0, wp(a) - wp(b)); o[phase(g, i).split(' ')[0]] += l; } return o; }

function group(name, a) {
  const e = a.filter(g => g.eg); const buckets = {};
  for (const g of e) { const k = bucket(g.eg.evalMine); (buckets[k] = buckets[k] || []).push(g); }
  const losses = a.filter(g => g.sc === 'L'); const tp = {}; for (const g of losses) if (g.turn) { const k = phase(g, g.turn.ply); tp[k] = (tp[k] || 0) + 1; }
  const L = a.map(lost); const n = a.length || 1; const sum = k => +(L.reduce((s, o) => s + o[k], 0) / n).toFixed(1);
  const thrown = a.filter(g => g.myPeak >= 300 && g.sc !== 'W');
  const egThrown = e.filter(g => g.eg.evalMine >= 150 && g.sc !== 'W'); const egSaved = e.filter(g => g.eg.evalMine <= -150 && g.sc !== 'L');
  const types = {}; for (const g of e) { (types[g.eg.type] = types[g.eg.type] || []).push(g); }
  return { name, games: a.length, score: score(a), wdl: wdl(a),
    medianEvalAtMove15: med(a.map(g => P(mine(g, 30)))), medianEvalAtMove25: med(a.map(g => P(mine(g, 50)))),
    reachedEndgame: e.length, endgameScore: score(e), medianEvalAtEndgameEntry: med(e.map(g => P(g.eg.evalMine))),
    endgameByEntryEval: Object.fromEntries(Object.entries(buckets).sort().map(([k, v]) => [k, { n: v.length, wdl: wdl(v), score: score(v), lostOnTime: v.filter(g => g.sc === 'L' && g.onTime).length }])),
    endgameByType: Object.fromEntries(Object.entries(types).sort((x, y) => y[1].length - x[1].length).map(([k, v]) => [k, { n: v.length, score: score(v), medianEntryEval: med(v.map(g => P(g.eg.evalMine))) }])),
    winningEndgamesNotWon: egThrown.length, losingEndgamesSaved: egSaved.length,
    gamesWhereIWasUp3PlusButDidNotWin: thrown.length,
    turningMoveInLossesByPhase: tp,
    avgWinPctIGaveAwayPerGame: { opening: sum('opening'), middlegame: sum('middlegame'), endgame: sum('endgame') },
    tablebase: (() => { const t = a.map(g => TB[g.link]).filter(Boolean); const by = {}; for (const r of t) { const b = by[r.tbAtFirst] = by[r.tbAtFirst] || []; b.push(r); }
      return { gamesReaching7Pieces: t.length, resultByTbAtFirst7: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, wdl(v)])),
        myTbErrors: t.reduce((s, r) => s + r.myErrors.length, 0), oppTbErrors: t.reduce((s, r) => s + r.oppErrors.length, 0),
        gamesIThrewTbResult: t.filter(r => r.myErrors.length).length,
        finishedWorseThanTb: t.filter(r => ({ W: 2, D: 1, L: 0 })[r.sc] < ({ W: 2, D: 1, L: 0 })[r.tbAtLast]).length,
        ofThoseOnTime: t.filter(r => ({ W: 2, D: 1, L: 0 })[r.sc] < ({ W: 2, D: 1, L: 0 })[r.tbAtLast] && r.onTime).length }; })(),
    myBlundersPerGame: +(a.reduce((s, g) => s + g.blunders.me, 0) / n).toFixed(2), oppBlundersPerGame: +(a.reduce((s, g) => s + g.blunders.opp, 0) / n).toFixed(2) };
}
const qp = g => g.me === 'w' && /^Queens Pawn/.test(g.fam); const kid = g => g.me === 'b' && /^Kings Indian/.test(g.fam);
const out = { meta: d.meta, groups: [
  group('All games', G), group("Queen's Pawn as White", G.filter(qp)), group('Other openings as White', G.filter(g => g.me === 'w' && !qp(g))),
  group('All Black', G.filter(g => g.me === 'b')), group("King's Indian as Black", G.filter(kid)) ],
  qpWorstEndgameTurns: G.filter(g => qp(g) && g.sc === 'L' && g.eg && g.turn && g.turn.ply >= g.eg.ply && g.eg.evalMine > -100)
    .sort((x, y) => y.turn.winPctLost - x.turn.winPctLost).slice(0, 15)
    .map(g => ({ link: g.link, opp: g.opp, tbErrors: TB[g.link] ? TB[g.link].myErrors.map(c => `${c.move} ${c.from}→${c.to} (best ${c.best && c.best.san})`) : undefined, type: g.eg.type, entryEval: P(g.eg.evalMine), turn: g.turn.move, before: P(g.turn.evalBefore), after: P(g.turn.evalAfter), onTime: g.onTime })) };
fs.writeFileSync('analysis/eval_summary.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out.groups, null, 1));
