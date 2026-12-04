// Rook + minor endings, step 2: write src/rm-data.js from the hand-picked positions, the hand-written text and the models.
// Usage: node scripts/rmbuild.js   (reads analysis/rm_candidates.json, analysis/rm_models.json, scripts/rm-text.js; no engine)
// Only positions with text in scripts/rm-text.js become drills. Each must be a kept (technical) position, not already a
// Finish it or Endgame tactics drill, and the main move (the first word of `say`) must be in the checked accepted set.
const fs = require('fs'); const path = require('path'); process.chdir(path.join(__dirname, '..'));
const lineFor = require('./drillline.js');
const d = JSON.parse(fs.readFileSync('analysis/rm_candidates.json', 'utf8')), M = JSON.parse(fs.readFileSync('analysis/rm_models.json', 'utf8'));
const { PLANS, TEXT, TRADES } = require('./rm-text.js'); const { Game } = require('../src/chess.js');
const TR = JSON.parse(fs.readFileSync('analysis/rm_trades.json', 'utf8')); const clean = s => s.replace(/[+#]/g, '');
const taken = new Set([...require('../src/finish-data.js').FINISH, ...require('../src/tactics-data.js').TACTICS].map(x => x.key));
const drills = [];
for (const [k, t] of Object.entries(TEXT)) { const c = d.positions.find(p => p.key.endsWith('/' + k));
  if (!c) throw new Error(k + ': no such position'); if (!c.kept) throw new Error(k + ': not a kept (technical) position');
  if (taken.has(k)) throw new Error(k + ': already a Finish it or Endgame tactics drill');
  if (!PLANS[t.idea]) throw new Error(k + ': unknown imbalance ' + t.idea);
  const said = t.say.split('.')[0]; const main = c.accept.find(x => clean(x) === clean(said));
  if (!main) throw new Error(`${k}: "${said}" is not among the checked moves (${c.accept.join(', ')})`);
  const eq = [...new Set(c.accept.filter(s => clean(s) !== clean(main)))];
  drills.push({ id: '', key: k, idea: t.idea, trade: !!t.trade, fen: c.fen, side: c.me, m: main, eq, line: lineFor(c, main), played: c.played, say: t.say, why: t.why, wrong: t.wrong, hint: t.hint,
    link: c.link, moveNo: c.moveNo, check: c.check, onTime: c.onTime }); }
// "trade the rooks or keep them?" drills (scripts/rmtrade.js): main move = the better choice, wrong move = the other choice's best,
// and every rook-takes-rook move counts as the wrong choice when the answer is to keep them. ends = the ending each choice leads to.
const word = (cp, tb) => tb ? { W: 'win', D: 'draw', L: 'loss' }[tb] : cp >= 300 ? 'winning' : cp >= 120 ? 'clearly better' : cp >= 40 ? 'a little better' : cp > -40 ? 'about level' : cp > -120 ? 'a little worse' : cp > -300 ? 'clearly worse' : 'losing';
for (const [k, t] of Object.entries(TRADES)) { const c = TR.positions.find(p => p.key.endsWith('/' + k));
  if (!c) throw new Error(k + ': no such trade position'); if (!c.kept) throw new Error(k + ': not a kept trade decision');
  if (taken.has(k) || drills.some(x => x.key === k)) throw new Error(k + ': already a drill');
  const said = t.say.split('.')[0]; const main = c.accept.find(x => clean(x) === clean(said));
  if (!main) throw new Error(`${k}: "${said}" is not among the checked moves (${c.accept.join(', ')})`);
  const other = c.answer === 'keep' ? c.trade : c.keep; if (c.accept.some(x => clean(x) === clean(other.san))) throw new Error(k + ': the other choice is accepted');
  const g = new Game(c.fen), rr = g.moves().filter(m => g.b[m.from].toUpperCase() === 'R' && g.b[m.to] && g.b[m.to].toUpperCase() === 'R').map(m => m.san);
  drills.push({ id: '', key: k, idea: 'rooks', trade: true, decide: c.answer, fen: c.fen, side: c.me, m: main, line: (c.answer === 'keep' ? c.keep : c.trade).line && clean((c.answer === 'keep' ? c.keep : c.trade).line[0]) === clean(main) ? (c.answer === 'keep' ? c.keep : c.trade).line.slice(0, 8) : lineFor(c, main), eq: c.accept.filter(s => clean(s) !== clean(main)), played: other.san,
    alt: c.answer === 'keep' ? rr.filter(s => clean(s) !== clean(other.san)) : [], game: c.played, found: !!c.gameRight, result: c.sc, say: t.say, why: t.why, wrong: t.wrong, hint: t.hint,
    ends: { trade: c.trade.ending, tradeSays: word(c.trade.cp, c.trade.tb), keep: c.keep.ending, keepSays: word(c.keep.cp, c.keep.tb), by: c.check === 'tablebase' ? 'Tablebase' : 'Stockfish' },
    link: c.link, moveNo: c.moveNo, check: c.check, onTime: c.onTime }); }
const plans = {};
for (const [k, P] of Object.entries(PLANS)) { const n = drills.filter(x => x.idea === k);
  if (!n.length) throw new Error('plan ' + k + ' has no drills'); if (!n.some(x => x.trade)) throw new Error('plan ' + k + ' has no "when to trade" drill');
  const m = M[k]; if (!m) throw new Error('plan ' + k + ' has no model in analysis/rm_models.json');
  if (P.model.n > m.line.length) throw new Error('plan ' + k + ': model shows more moves than were checked');
  plans[k] = { ...P, model: { say: P.model.say, fen: m.fen, side: m.side, line: m.line.slice(0, P.model.n), link: m.link, moveNo: m.moveNo, key: m.key } }; }
const order = Object.keys(PLANS); drills.sort((a, b) => order.indexOf(a.idea) - order.indexOf(b.idea)); drills.forEach((x, i) => x.id = 'r' + i);
const s = d.meta.summary, fresh = d.positions.filter(p => p.kept && !taken.has(p.key.split('/').pop())).length;
const stats = { games: d.meta.games, candidates: s.candidates, filteredAsTactical: s.filteredAsTactical, filteredOther: s.filteredOther, kept: s.kept, alreadyDrills: s.kept - fresh, fresh, byLabel: s.byLabel, drills: drills.length, trade: drills.filter(x => x.trade).length,
  rookTrades: { ...TR.meta.summary, drills: drills.filter(x => x.decide).length } };
const head = `// Generated by scripts/rmbuild.js from analysis/rm_candidates.json, analysis/rm_models.json and scripts/rm-text.js. Do not edit by hand.\n// ${stats.games} games with a rook + minor ending, ${s.candidates} positions where my move slid: ${s.filteredAsTactical} filtered as tactical, ${s.filteredOther} not real errors, ${s.kept} kept (${stats.alreadyDrills} already drills elsewhere, ${fresh} fresh); ${drills.length} hand-picked drills, ${stats.trade} of them "when to trade".\n// Rook trades (analysis/rm_trades.json): ${TR.meta.summary.positions} positions where I could take their rook, ${TR.meta.summary.decisions} clear choices, ${TR.meta.summary.kept} technical; ${stats.rookTrades.drills} drills.\n`;
fs.writeFileSync('src/rm-data.js', head + 'const RM_PLANS = ' + JSON.stringify(plans, null, 1) + ';\nconst RM = ' + JSON.stringify(drills, null, 1) + ';\nconst RM_STATS = ' + JSON.stringify(stats) + ';\nif (typeof module !== "undefined") module.exports = { RM, RM_PLANS, RM_STATS };\n');
const cnt = {}; drills.forEach(x => cnt[x.idea] = (cnt[x.idea] || 0) + 1); console.log(drills.length, 'drills', cnt, stats.trade, 'trade');
