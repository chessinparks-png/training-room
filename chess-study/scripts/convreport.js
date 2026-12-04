// Convert it diagnosis report, from analysis/convert_diag.json (no engine): bands and results, the slip kinds (count and
// win% lost), overlaps, the decisive error per game, and what happens around rook trades. Writes analysis/convert_report.json.
const fs = require('fs'); const D = JSON.parse(fs.readFileSync('analysis/convert_diag.json', 'utf8'));
const B = ['much', 'slight', 'equal', 'worse'], K = ['late rushing', 'tactical', 'overpressing', 'technical'];
const rec = a => a.reduce((o, g) => (o[g.sc]++, o), { W: 0, D: 0, L: 0 }), fmt = r => `${r.W}–${r.D}–${r.L}`;
const out = { bands: {}, kinds: {}, byBand: {}, decisive: {}, overlaps: {}, trades: {} };
for (const b of B) { const g = D.games.filter(x => x.band === b), s = g.filter(x => x.slipped); out.bands[b] = { games: g.length, record: fmt(rec(g)), slipped: s.length, slippedOnTime: s.filter(x => x.onTime).length }; }
const real = D.errors.filter(e => e.real), cost = e => e.cost == null ? 15 : e.cost; // tablebase errors: no cp; count 15 win% (a typical result change share)
out.errors = { found: D.errors.length, notReal: D.errors.length - real.length, real: real.length, tablebase: real.filter(e => e.check === 'tablebase').length };
for (const k of K) { const e = real.filter(x => x.kind === k); out.kinds[k] = { n: e.length, winPct: Math.round(e.reduce((a, x) => a + cost(x), 0)) }; }
for (const b of B) { out.byBand[b] = {}; for (const k of K) out.byBand[b][k] = real.filter(x => x.band === b && x.kind === k).length; }
// the decisive error per slipped game = the real error with the biggest cost
const byGame = {}; for (const e of real) if (!byGame[e.link] || cost(e) > cost(byGame[e.link])) byGame[e.link] = e;
for (const k of K) out.decisive[k] = Object.values(byGame).filter(e => e.kind === k).length;
out.decisiveGames = Object.keys(byGame).length; out.slippedNoRealError = D.games.filter(g => g.slipped && !byGame[g.link]).length;
// overlaps (flags, not kinds)
const f = p => real.filter(p).length;
out.overlaps = { late: f(e => e.late), lateTactical: f(e => e.late && e.tactical), lateOverpress: f(e => e.late && e.pressing && e.attack && !e.tactical),
  pressingAttack: f(e => e.pressing && e.attack), pressingAttackTactical: f(e => e.pressing && e.attack && e.tactical), pressingAll: f(e => e.pressing),
  pushes: f(e => e.pressing && e.attack && /^[a-h][1-8]|^[a-h]x/.test(e.played) && !/x/.test(e.played)), checks: f(e => e.pressing && e.attack && /\+/.test(e.played)) };
// rook trades into a minor-piece ending
const T = D.trades, ts = T.filter(t => t.slipped);
out.trades = { games: T.length, record: fmt(rec(T)), slipped: ts.length,
  slipBefore: ts.filter(t => t.before >= 10 && t.before >= t.after).length, slipAfter: ts.filter(t => t.after >= 10 && t.after > t.before).length,
  avgBefore: +(ts.reduce((a, t) => a + t.before, 0) / (ts.length || 1)).toFixed(1), avgAfter: +(ts.reduce((a, t) => a + t.after, 0) / (ts.length || 1)).toFixed(1),
  byBandAtTrade: (() => { const o = {}; for (const t of T) { const b = t.mid >= 150 ? 'much' : t.mid >= 40 ? 'slight' : t.mid > -40 ? 'equal' : t.mid > -300 ? 'worse' : 'lost'; o[b] = o[b] || { W: 0, D: 0, L: 0 }; o[b][t.sc]++; } for (const k in o) o[k] = fmt(o[k]); return o; })() };
fs.writeFileSync('analysis/convert_report.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
