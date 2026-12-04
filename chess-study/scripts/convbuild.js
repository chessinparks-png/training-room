// Convert it, step 3: write src/conv-data.js from the diagnosis, the candidates and the hand-written text. No engine.
// Usage: node scripts/convbuild.js   (reads analysis/convert_diag.json, analysis/conv_candidates.json, analysis/convert_report.json,
// scripts/conv-text.js). Only positions with text become drills or play-outs. Each drill must be a kept position (technical
// for Hold it; the threat test for Spot the slip), the main move (first word of `say`) must be in the checked accepted set,
// and for "push or hold?" it must also be on the side of the answer. Play-outs must be kept starts of their group.
const fs = require('fs'); const path = require('path'); process.chdir(path.join(__dirname, '..'));
const lineFor = require('./drillline.js');
const { Game } = require('../src/chess.js'); const T = require('./conv-text.js');
const D = JSON.parse(fs.readFileSync('analysis/convert_diag.json', 'utf8')), C = JSON.parse(fs.readFileSync('analysis/conv_candidates.json', 'utf8'));
const R = JSON.parse(fs.readFileSync('analysis/convert_report.json', 'utf8'));
const clean = s => s.replace(/[+#]/g, ''), id = x => x.key.split('/').pop(), label = ply => ply % 2 ? `${(ply + 1) / 2}.` : `${ply / 2}...`;
const taken = new Set([...require('../src/finish-data.js').FINISH, ...require('../src/tactics-data.js').TACTICS, ...require('../src/rm-data.js').RM].map(x => x.key));
const games = Object.fromEntries(D.games.map(g => [g.link, g]));
const drills = [], seen = new Set();
const main = (k, t, accept) => { const said = t.say.split('.')[0], m = accept.find(x => clean(x) === clean(said));
  if (!m) throw new Error(`${k}: "${said}" is not among the checked moves (${accept.join(', ')})`); return m; };
const lastMove = (fen, san) => { const g = new Game(fen), m = g.moves().find(x => clean(x.san) === clean(san)); if (!m) throw new Error('last move not legal: ' + san); return [m.from, m.to]; };
function add(k, c, t, idea, extra) { if (seen.has(k)) throw new Error(k + ': used twice'); seen.add(k);
  if (taken.has(k)) throw new Error(k + ': already a drill in another set');
  const accept = extra.accept || c.accept, m = main(k, t, accept);
  if (c.played && accept.map(clean).includes(clean(c.played)) && !extra.fine) throw new Error(k + ': the game move is accepted');
  drills.push({ id: '', key: k, idea, fen: c.fen, side: c.me, m, line: lineFor(c, m), eq: [...new Set(accept.filter(s => clean(s) !== clean(m)))], played: extra.fine ? null : c.played,
    say: t.say, why: t.why, wrong: t.wrong, hint: t.hint, ask: extra.ask || null, lastMove: extra.lastMove || null,
    link: c.link, moveNo: c.moveNo || label(c.ply), check: c.check || 'stockfish 1000 ms, top 3', onTime: !!(games[c.link] || {}).onTime, band: c.band }); }
for (const [k, t] of Object.entries(T.HOLD)) { const c = D.errors.find(e => id(e) === k);
  if (!c || !c.real || !c.kept) throw new Error(k + ': not a kept real error'); if (c.band !== 'worse') throw new Error(k + ': not from a worse position');
  add(k, c, t, 'hold', {}); }
const lm = c => { const g = new Game(c.prevFen); return lastMove(c.prevFen, c.last); };
for (const [k, t] of Object.entries(T.YES)) { const c = C.slips.find(s => s.kind === 'yes' && id(s) === k); if (!c || !c.kept) throw new Error(k + ': not a kept yes-slip');
  if (!/^Yes\./.test(t.note)) throw new Error(k + ': the note must start with "Yes."');
  add(k, c, t, 'slip', { ask: { q: 'Did something just change?', opts: ['Yes', 'No'], right: 0, note: t.note }, lastMove: lm(c) }); }
for (const [k, t] of Object.entries(T.NO)) { const c = C.slips.find(s => s.kind === 'no' && id(s) === k); if (!c || !c.kept) throw new Error(k + ': not a kept no-slip');
  if (!/^No\./.test(t.note)) throw new Error(k + ': the note must start with "No."');
  add(k, c, t, 'slip', { fine: true, ask: { q: 'Did something just change?', opts: ['Yes', 'No'], right: 1, note: t.note }, lastMove: lm(c) }); }
for (const [k, t] of Object.entries(T.PUSH)) { const c = C.pushes.find(p => id(p) === k); if (!c) throw new Error(k + ': no such push-or-hold position');
  const side = c.answer === 'push' ? c.pushAccept : c.holdAccept, other = c.answer === 'push' ? c.holdAccept : c.pushAccept;
  if (other.length) throw new Error(k + ': both a push and a quiet move are accepted, so the question has no clean answer');
  if (!new RegExp('^' + (c.answer === 'push' ? 'Push' : 'Hold') + '\\.').test(t.note)) throw new Error(k + ': the note must start with the answer');
  add(k, c, t, 'push', { accept: side, ask: { q: 'Push or hold?', opts: ['Push', 'Hold'], right: c.answer === 'push' ? 0 : 1, note: t.note } }); }
const order = Object.keys(T.IDEAS); drills.sort((a, b) => order.indexOf(a.idea) - order.indexOf(b.idea)); drills.forEach((x, i) => x.id = 'c' + i);
const plays = [];
for (const [grp, P] of Object.entries(T.PLAYS)) for (const [k, pic] of Object.entries(P)) { const c = C.plays.find(p => p.group === grp && id(p) === k);
  if (!c || !c.kept) throw new Error(grp + ' ' + k + ': not a kept play-out start'); if (seen.has(grp + k)) throw new Error(k + ': used twice'); seen.add(grp + k);
  if (/\n/.test(pic) || pic.length > 140) throw new Error(k + ': the picture must be one short line');
  plays.push({ id: grp[0] + plays.filter(x => x.group === grp).length, key: k, group: grp, goal: c.goal, fen: c.fen, side: c.me, link: c.link, moveNo: label(c.ply), picture: pic,
    cp: c.cp, tb: c.tb || null, check: c.check, line: c.line, type: c.type, result: c.sc }); }
const learn = Object.fromEntries(Object.entries(T.LEARN).map(([k, L]) => [k, { name: L.name, mantra: L.mantra, look: L.look(R), steps: L.steps, rules: L.rules(R) }]));
if (JSON.stringify(learn).includes('undefined')) throw new Error('a Learn page number is missing from the report');
const s = C.meta.summary;
const stats = { report: { bands: R.bands, kinds: R.kinds, trades: R.trades }, candidates: s, drills: drills.length, byIdea: Object.fromEntries(order.map(k => [k, drills.filter(d => d.idea === k).length])),
  plays: Object.fromEntries(Object.keys(T.PLAYS).map(k => [k, plays.filter(p => p.group === k).length])) };
const head = `// Generated by scripts/convbuild.js from analysis/convert_diag.json, analysis/conv_candidates.json and scripts/conv-text.js. Do not edit by hand.\n// ${drills.length} drills (${Object.entries(stats.byIdea).map(([k, n]) => k + ' ' + n).join(', ')}), ${plays.length} play-outs (${Object.entries(stats.plays).map(([k, n]) => k + ' ' + n).join(', ')}).\n`;
fs.writeFileSync('src/conv-data.js', head + 'const CONV_IDEAS = ' + JSON.stringify(T.IDEAS, null, 1) + ';\nconst CONV = ' + JSON.stringify(drills, null, 1) + ';\nconst CONV_PLAYS = ' + JSON.stringify(plays, null, 1) +
  ';\nconst CONV_GROUPS = ' + JSON.stringify(T.GROUPS) + ';\nconst CONV_LEARN = ' + JSON.stringify(learn, null, 1) + ';\nconst CONV_STATS = ' + JSON.stringify(stats) + ';\nif (typeof module !== "undefined") module.exports = { CONV, CONV_IDEAS, CONV_PLAYS, CONV_GROUPS, CONV_LEARN, CONV_STATS };\n');
console.log(drills.length, 'drills', stats.byIdea, plays.length, 'play-outs', stats.plays);
