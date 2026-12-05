// Pawn endings, last step: write src/kp-data.js from the pattern search (analysis/kp_patterns.json), my games
// (analysis/kp_games.json) and the hand-written text (scripts/kp-text.js). Only positions with text become drills.
// Checks, all of which throw:
//  - a pattern drill's main move (first word of `say`) is the one move that keeps the result (tablebase, or Stockfish for
//    the 8-piece breakthroughs); a game drill's main move is in the checked accepted set, and my game move is not
//  - every move of a teaching line and of a drill's solution line is checked with the tablebase once the position has
//    7 pieces or fewer: the side that is winning (or holding) keeps its result, the other side plays one of its best
//    moves. The line is cut at the first move that fails, and must keep at least 4 half-moves.
// Network: tablebase answers come from analysis/kp_tb_cache.json; positions not in it are asked once and added.
// Usage: node scripts/kpbuild.js
const fs = require('fs'), path = require('path'), crypto = require('crypto'); process.chdir(path.join(__dirname, '..'));
const { Game } = require('../src/chess.js'); const K = require('./kp-lib.js'); const S = require('./sf.js'); const T = require('./kp-text.js');
const P = JSON.parse(fs.readFileSync('analysis/kp_patterns.json', 'utf8')).positions, G = JSON.parse(fs.readFileSync('analysis/kp_games.json', 'utf8'));
const clean = s => s.replace(/[+#]/g, ''), id = k => k.split('/').pop(), hash = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 8);
const taken = new Set([...require('../src/finish-data.js').FINISH, ...require('../src/tactics-data.js').TACTICS, ...require('../src/rm-data.js').RM, ...require('../src/conv-data.js').CONV].map(x => x.key));
const label = ply => ply % 2 ? `${(ply + 1) / 2}.` : `${ply / 2}...`;
// the longest prefix of a line that the tablebase agrees with (from the first position with <= 7 pieces on)
function checkLine(fen, line, side) { const g = new Game(fen), out = []; let res0 = null;
  for (const s of line) { const f = g.fen(), m = g.moves().find(x => clean(x.san) === clean(s)); if (!m) break;
    if (S.pieces(f) <= 7) { const t = K.tb(f); if (!t) break; const mv = t.moves.find(x => clean(x.san) === clean(s)); if (!mv) break;
      const bestRes = K.best(t)[0].res; if (mv.res !== bestRes) break; if (res0 === null) res0 = g.turn === side ? bestRes : ({ W: 'L', L: 'W', D: 'D' })[bestRes]; }
    g.move(m); out.push(m.san); }
  return { line: out, res: res0 }; }
const verdict = { W: 'win', D: 'draw', L: 'loss' };
const word = cp => cp >= 300 ? 'winning' : cp >= 120 ? 'clearly better' : cp >= 40 ? 'a little better' : cp > -40 ? 'about level' : cp > -120 ? 'a little worse' : cp > -300 ? 'clearly worse' : 'losing';
const ideas = {}, drills = [], seen = new Set();
const SKIP = (process.env.KP_SKIP || '').split(',').filter(Boolean); // only while a search is still running: leave ideas out of a trial build
for (const [k, I] of Object.entries(T.IDEAS)) { if (SKIP.includes(k)) continue;
  const models = (T.MODELS[k] || []).map((M0, i) => { const sp = P.find(x => x.fen === M0.fen), M = { side: sp ? sp.side : M0.side, ...M0, line: (M0.line || (sp && sp.line) || []).slice(0, M0.plies || 12) };
    if (!M.line.length) throw new Error(`${k} model ${i}: no line (not a searched position, and none given)`); const c = checkLine(M.fen, M.line, M.side); if (c.line.length < Math.min(4, M.line.length)) throw new Error(`${k} model ${i}: line fails the tablebase at ${M.line[c.line.length]}`);
    if (c.line.length < M.line.length) throw new Error(`${k} model ${i}: only ${c.line.length} of ${M.line.length} moves pass the tablebase (next: ${M.line[c.line.length]})`);
    if (!M.say) throw new Error(`${k} model ${i}: no text`); return { fen: M.fen, side: M.side, moveNo: M.side === 'w' ? '1.' : '1...', line: c.line, say: M.say }; });
  if (!models.length) throw new Error(k + ': no teaching position');
  ideas[k] = { name: I.name, mantra: I.mantra, look: I.look, steps: I.steps, rules: (T.RULES[k] || (() => []))(G.meta.summary), models }; }
// pattern drills
for (const [fen, t] of Object.entries(T.DRILLS)) { const p = P.find(x => x.fen === fen); if (!p) throw new Error('no searched position ' + fen);
  if (!T.IDEAS[t.idea]) throw new Error(fen + ': unknown idea ' + t.idea); const said = t.say.split('.')[0];
  if (clean(said) !== clean(p.m)) throw new Error(`${fen}: "${said}" is not the one move (${p.m})`);
  const k = 'p-' + hash(fen); if (seen.has(k)) throw new Error(fen + ' used twice'); seen.add(k);
  const c = checkLine(fen, p.line, p.side); if (c.line.length < 4 && c.line.length < p.line.length) throw new Error(fen + ': line too short after the tablebase check');
  if (p.check === 'tablebase' && !t.why.includes('Tablebase: ' + verdict[p.res])) throw new Error(fen + ': why must say "Tablebase: ' + verdict[p.res] + '"');
  for (const f of ['say', 'why', 'hint', 'wrong']) if (!t[f]) throw new Error(fen + ': missing ' + f);
  drills.push({ id: '', key: k, idea: t.idea, fen, side: p.side, m: p.m, line: c.line.slice(0, 10), eq: [], played: null, say: t.say, why: t.why, wrong: t.wrong, hint: t.hint,
    link: null, moveNo: p.side === 'w' ? '1.' : '1...', check: p.check, composed: true }); }
// drills from my games
for (const [k, t] of Object.entries(T.GAMES)) { const c = [...G.trades, ...G.pawn].find(x => id(x.key) === k); if (!c) throw new Error(k + ': not in kp_games.json');
  if (taken.has(c.key)) throw new Error(k + ': already a drill in another set'); if (seen.has(c.key)) throw new Error(k + ' used twice'); seen.add(c.key);
  if (c.kind === 'trade' ? !c.answer : !c.error) throw new Error(k + ': not a decision or not an error');
  if (!T.IDEAS[t.idea]) throw new Error(k + ': unknown idea ' + t.idea); if (c.kind === 'trade' && t.idea !== 'trade') throw new Error(k + ': trade decisions go under "trade"');
  const said = t.say.split('.')[0], m = c.accept.find(x => clean(x) === clean(said)); if (!m) throw new Error(`${k}: "${said}" is not among the checked moves (${c.accept.join(', ')})`);
  if (c.kind !== 'trade' && c.accept.some(x => clean(x) === clean(c.played))) throw new Error(k + ': the game move is accepted');
  for (const f of ['say', 'why', 'hint', 'wrong']) if (!t[f]) throw new Error(k + ': missing ' + f);
  const lines = [...(c.lines || []).map(l => l.line), c.trade && c.trade.line, c.keep && c.keep.line].filter(Boolean).filter(l => clean(l[0]) === clean(m)).sort((a, b) => b.length - a.length);
  const ln = lines.length ? checkLine(c.fen, lines[0], c.me).line : [m];
  const d = { id: '', key: c.key, idea: t.idea, fen: c.fen, side: c.me, m, line: ln.length >= 2 ? ln.slice(0, 10) : lines[0].slice(0, 10), eq: c.accept.filter(x => clean(x) !== clean(m)), played: c.played,
    say: t.say, why: t.why, wrong: t.wrong, hint: t.hint, link: c.link, moveNo: c.moveNo || label(c.ply), check: c.check, onTime: !!c.onTime };
  if (c.kind === 'trade') { if (!t.ends || !t.ends.trade || !t.ends.keep) throw new Error(k + ': trade drill needs `ends` (trade, keep)');
    // the other choice is the wrong move (its best move shows the wrong text); when I found the answer there is no game mistake
    const A = c[c.answer], O = c[c.answer === 'trade' ? 'keep' : 'trade'], says = x => c.check === 'tablebase' ? verdict[x.tb] : word(x.cp);
    d.ends = { trade: t.ends.trade, tradeSays: says(c.trade), keep: t.ends.keep, keepSays: says(c.keep), by: c.check === 'tablebase' ? 'Tablebase' : 'Stockfish',
      tradeLabel: 'Trade into the pawn ending', keepLabel: 'Keep pieces on' };
    d.trade = true; d.decide = c.answer; d.alt = clean(O.san) === clean(c.played) ? [] : [O.san]; d.game = c.played; d.found = !!c.gameRight; if (c.gameRight) d.played = null;
    if (/You found (this|it)/.test(t.why) !== d.found) throw new Error(k + ': say "You found this" in why exactly when the game move was right');
    if (A.san && clean(A.san) !== clean(m) && !c.accept.map(clean).includes(clean(A.san))) throw new Error(k + ': best move of the answer not accepted'); }
  drills.push(d); }
const order = Object.keys(T.IDEAS).filter(k => !SKIP.includes(k)); drills.sort((a, b) => order.indexOf(a.idea) - order.indexOf(b.idea) || (a.composed ? 0 : 1) - (b.composed ? 0 : 1)); drills.forEach((x, i) => x.id = 'k' + i);
for (const k of order) if (!drills.some(d => d.idea === k)) throw new Error(k + ': no drills');
K.save();
const by = Object.fromEntries(order.map(k => [k, drills.filter(d => d.idea === k).length]));
const head = `// Generated by scripts/kpbuild.js from analysis/kp_patterns.json, analysis/kp_games.json and scripts/kp-text.js. Do not edit by hand.\n// ${drills.length} drills (${Object.entries(by).map(([k, n]) => k + ' ' + n).join(', ')}): ${drills.filter(d => d.composed).length} teaching positions, ${drills.filter(d => !d.composed).length} from my games.\n`;
fs.writeFileSync('src/kp-data.js', head + 'const KP_IDEAS = ' + JSON.stringify(ideas, null, 1) + ';\nconst KP = ' + JSON.stringify(drills, null, 1) + ';\nconst KP_STATS = ' + JSON.stringify(G.meta.summary) +
  ';\nif (typeof module !== "undefined") module.exports = { KP, KP_IDEAS, KP_STATS };\n');
console.log(drills.length, 'drills', by);
