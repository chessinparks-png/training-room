// Check every position with ≤7 pieces in my games against the Lichess tablebase.
// Usage: node scripts/tablebase.js            (fetch, resumable; cache in analysis/tablebase_cache.json)
//        node scripts/tablebase.js --report   (no network; write analysis/tablebase_games.json from the cache)
// Category in the API is from the side to move. Here everything is turned into MY result: W / D / L.
// cursed-win / blessed-loss (won/lost only without the 50-move rule) count as D; maybe-win / maybe-loss as W / L.
const fs = require('fs'); const { execFileSync } = require('child_process'); const { Game } = require('../src/chess.js');
const CACHE = 'analysis/tablebase_cache.json', OUT = 'analysis/tablebase_games.json', REPORT = process.argv.includes('--report');
const files = [['data/games-white.pgn', 'w'], ['data/games-black.pgn', 'b']];
const key = fen => fen.split(' ').slice(0, 4).join(' ');
const load = f => { for (const p of [f, f + '.bak']) try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) {} return {}; };
const cache = load(CACHE);
const save = () => { fs.writeFileSync(CACHE + '.tmp', JSON.stringify(cache)); if (fs.existsSync(CACHE)) fs.copyFileSync(CACHE, CACHE + '.bak'); fs.renameSync(CACHE + '.tmp', CACHE); };

// Games and their ≤7-piece positions
const seen = new Set(), games = [];
for (const [fn, me] of files) for (const g of fs.readFileSync(fn, 'utf8').split(/\n(?=\[Event )/)) {
  const h = {}; for (const m of g.matchAll(/\[(\w+) "([^"]*)"\]/g)) h[m[1]] = m[2];
  if (!h.Link || seen.has(h.Link)) continue; seen.add(h.Link);
  const body = g.replace(/\[[^\]]*\]/g, '').replace(/\{[^}]*\}/g, '').replace(/\d+\.(\.\.)?/g, ' ').replace(/(1-0|0-1|1\/2-1\/2|\*)\s*$/, '');
  const G = new Game(); const pos = []; let ply = 0;
  for (const t of body.split(/\s+/).filter(Boolean)) { if (!G.move(t)) break; ply++;
    if (G.b.filter(Boolean).length <= 7) pos.push({ ply, san: t, fen: G.fen() }); }
  if (pos.length) games.push({ link: h.Link, me, sc: h.Result === '1/2-1/2' ? 'D' : ((h.Result === '1-0') === (me === 'w') ? 'W' : 'L'),
    onTime: /on time/.test(h.Termination || ''), term: h.Termination, pos });
}

function fetchTb(fen) { // curl goes through the session proxy; retry on 429 / network errors
  for (let a = 0; a < 6; a++) {
    try { const out = execFileSync('curl', ['-sS', '-m', '20', '-w', '\n%{http_code}', '--get', '--data-urlencode', 'fen=' + fen,
      'https://tablebase.lichess.ovh/standard'], { encoding: 'utf8' });
      const i = out.lastIndexOf('\n'), code = +out.slice(i + 1), body = out.slice(0, i);
      if (code === 200) { const j = JSON.parse(body); return { cat: j.category, dtz: j.dtz, dtm: j.dtm,
        best: j.moves && j.moves[0] && { san: j.moves[0].san, cat: j.moves[0].category } }; }
      if (code === 400) return { cat: 'invalid' };
      execFileSync('sleep', [String(code === 429 ? 60 : 5 * (a + 1))]);
    } catch (e) { execFileSync('sleep', [String(5 * (a + 1))]); } }
  return null;
}

const mineOf = (cat, fen, me) => { if (!cat || cat === 'invalid' || cat === 'unknown') return null;
  const c = { win: 'W', 'maybe-win': 'W', 'cursed-win': 'D', draw: 'D', 'blessed-loss': 'D', 'maybe-loss': 'L', loss: 'L' }[cat];
  if (!c) return null; const stmIsMe = fen.split(' ')[1] === me; return stmIsMe ? c : ({ W: 'L', L: 'W', D: 'D' })[c]; };

if (!REPORT) {
  const todo = [...new Set(games.flatMap(g => g.pos.map(p => key(p.fen))))].filter(k => !cache[k]);
  console.log(`${games.length} games, ${todo.length} positions to fetch`);
  let stop = false; for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { stop = true; });
  let n = 0; for (const k of todo) { if (stop) break; const r = fetchTb(k + ' 0 1'); if (!r) { console.log('giving up on', k); continue; }
    cache[k] = r; if (++n % 50 === 0) { save(); console.log(`${n}/${todo.length}`); } }
  save(); console.log(stop ? `stopped at ${n}; re-run to continue` : `fetched ${n}`);
}

// Per game: tablebase result at the first ≤7-piece position, every change in my tablebase result, and who caused it.
const rank = { W: 2, D: 1, L: 0 };
const rows = games.map(g => {
  const seq = g.pos.map(p => ({ ...p, r: mineOf((cache[key(p.fen)] || {}).cat, p.fen, g.me) }));
  const known = seq.filter(p => p.r); if (!known.length) return { link: g.link, me: g.me, sc: g.sc, checked: false };
  const changes = []; for (let i = 1; i < known.length; i++) if (known[i].r !== known[i - 1].r && known[i].ply === known[i - 1].ply + 1) {
    const mover = known[i].ply % 2 === 1 ? 'w' : 'b';
    changes.push({ ply: known[i].ply, move: `${Math.ceil(known[i].ply / 2)}${known[i].ply % 2 ? '.' : '...'}${known[i].san}`, byMe: mover === g.me,
      from: known[i - 1].r, to: known[i].r, best: (cache[key(known[i - 1].fen)] || {}).best || null, fenBefore: known[i - 1].fen }); }
  const first = known[0], last = known[known.length - 1];
  return { link: g.link, me: g.me, sc: g.sc, onTime: g.onTime, checked: true, firstPly: first.ply, firstPieces: first.fen.split(' ')[0].replace(/[^a-zA-Z]/g, '').length,
    tbAtFirst: first.r, tbAtLast: last.r, myErrors: changes.filter(c => c.byMe && rank[c.to] < rank[c.from]),
    oppErrors: changes.filter(c => !c.byMe && rank[c.to] > rank[c.from]), changes };
});
const ok = rows.filter(r => r.checked);
const t = { gamesChecked: ok.length, byTbAtFirst: {}, myErrorMoves: ok.reduce((s, r) => s + r.myErrors.length, 0), oppErrorMoves: ok.reduce((s, r) => s + r.oppErrors.length, 0),
  tbWonButNotWon: ok.filter(r => r.tbAtFirst === 'W' && r.sc !== 'W').length, tbLostButSaved: ok.filter(r => r.tbAtFirst === 'L' && r.sc !== 'L').length,
  resultWorseThanTbAtLast: ok.filter(r => rank[r.sc] < rank[r.tbAtLast]).length, ofThoseOnTime: ok.filter(r => rank[r.sc] < rank[r.tbAtLast] && r.onTime).length };
for (const r of ok) { const b = t.byTbAtFirst[r.tbAtFirst] = t.byTbAtFirst[r.tbAtFirst] || { n: 0, W: 0, D: 0, L: 0 }; b.n++; b[r.sc]++; }
fs.writeFileSync(OUT, JSON.stringify({ meta: { source: 'tablebase.lichess.ovh (Syzygy ≤7)', note: 'tb results are my result with perfect play; cursed/blessed count as draws',
  generated: new Date().toISOString() }, totals: t, games: rows }, null, 1));
console.log(JSON.stringify(t, null, 1));
