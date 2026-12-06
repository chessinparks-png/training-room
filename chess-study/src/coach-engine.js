// Coach analysis module (no UI). Reviews my games with Stockfish and returns plain objects:
//   { game, turningPoints[], quietSlips[], tags[], engine }   or   { error, ... } when my side can't be found.
// Every number comes from a Stockfish search; every tag is proved by code on the board. Nothing is guessed.
// Needs MiniChess (src/chess.js). Browser: window.CoachEngine. Node: module.exports (engine needs a Worker-like object).
(function (root) {
  const MC = (typeof module !== 'undefined' && typeof require === 'function') ? require('./chess.js') : root.MiniChess;
  const { Game } = MC;
  const sqName = MC.name;

  // ---------- settings (every threshold the coach uses, in one place) ----------
  const DEFAULTS = {
    names: ['ayanabear', 'localchessexpert'],   // my accounts (editable); opt.name (string or list) also accepted
    jobavaMoves: 12,                        // Nc3, Bf4, h4 in the Jobava London: protected in the first 12 moves only
    quickDepth: 10, deepDepth: 16,          // pass 1: whole game; pass 2: suspect moves only
    quickTimeMs: 4000, deepTimeMs: 10000,   // hard limit per search; on timeout the deepest finished depth is used
    stopGraceMs: 1500,                      // after 'stop', wait this long for bestmove, then kill the worker
    multipv: 3,
    mistake: 12, kingPawnMistake: 15,       // win% loss bars
    openingMoves: 10, openingMistake: 25,   // first 10 moves: only 25+ win% losses
    repertoireMoves: 12, repertoireGames: 2,// a move I played in 2+ saved games in the first 12 moves is never flagged
    skipAbove: 90, skipBelow: 10,           // decided positions are not judged
    forcingTie: 2.5, forcingSafe: 9.5,      // style tie-break; never criticize a forcing move that lost < 9.5
    maxTurningPoints: 3, tryFirstGap: 10,
    suspect: 8,                             // pass-1 loss that earns a depth-16 look
    slipMin: 6,                             // smaller losses than this are not listed at all
    aheadWin: 70, worseWin: 30,             // ahead-and-drifted / worse-and-collapsed (win% of best move before)
    chainMoves: 2,                          // oversight-chain: another flagged move within my previous 2 moves
    timeTroubleSec: 30, timeTroubleFrac: 0.1,
    habitWindow: 10, habitMin: 3, batchSize: 10,
  };
  const STORE_KEY = 'forcing-coach-v1';
  const TAGS = ['loose-piece', 'line-up', 'collinear', 'switchback', 'missed-forcing-move', 'allowed-tactic',
    'ahead-and-drifted', 'worse-and-collapsed', 'oversight-chain', 'time-trouble'];
  const NEUTRAL = 'better-move-existed';   // used when no tag above is proven; carries no evidence and is not a habit
  const VAL = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 100 };

  const winPct = (cp) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
  const r1 = (x) => Math.round(x * 10) / 10;

  // ---------- PGN ----------
  function splitPgn(text) {
    const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    const games = []; let cur = [], inMoves = false;
    for (const l of lines) {
      const isTag = /^\s*\[[A-Za-z0-9_]+\s+".*"\]\s*$/.test(l);
      if (isTag && inMoves) { games.push(cur.join('\n')); cur = []; inMoves = false; }
      if (!isTag && l.trim()) inMoves = true;
      cur.push(l);
    }
    if (cur.some((l) => l.trim())) games.push(cur.join('\n'));
    return games.map((g) => g.trim()).filter((g) => /\S/.test(g.replace(/^\s*\[.*\]\s*$/gm, '')) || /\[/.test(g));
  }

  const clkSec = (s) => { const p = s.split(':').map(Number); return p.reduce((a, b) => a * 60 + b, 0); };

  function parsePgn(text) {
    const headers = {}; let body = [];
    for (const l of String(text).replace(/\r\n?/g, '\n').split('\n')) {
      const m = l.match(/^\s*\[([A-Za-z0-9_]+)\s+"(.*)"\]\s*$/);
      if (m) headers[m[1]] = m[2].replace(/\\"/g, '"'); else body.push(l);
    }
    let s = body.join(' ');
    // keep clock comments, drop the rest; drop variations (nested), NAGs, move numbers, results
    const tokens = []; let depth = 0, i = 0;
    while (i < s.length) {
      const c = s[i];
      if (c === '{') { const j = s.indexOf('}', i); const com = s.slice(i + 1, j < 0 ? s.length : j);
        const k = com.match(/\[%clk\s+([\d:.]+)\]/); if (k && !depth) tokens.push({ clk: clkSec(k[1]) }); i = j < 0 ? s.length : j + 1; continue; }
      if (c === ';') { const j = s.indexOf('\n', i); i = j < 0 ? s.length : j; continue; }
      if (c === '(') { depth++; i++; continue; }
      if (c === ')') { depth = Math.max(0, depth - 1); i++; continue; }
      if (/\s/.test(c)) { i++; continue; }
      let j = i; while (j < s.length && !/[\s{}();]/.test(s[j])) j++;
      const w = s.slice(i, j); i = j;
      if (depth) continue;
      if (/^\$\d+$/.test(w) || /^(1-0|0-1|1\/2-1\/2|\*)$/.test(w)) continue;
      const t = w.replace(/^\d+\.(\.\.)?/, '').replace(/^\.+/, '');
      if (t) tokens.push({ san: t });
    }
    const moves = [];
    for (const t of tokens) { if (t.san) moves.push({ san: t.san.replace(/[!?]+$/, '') }); else if (moves.length) moves[moves.length - 1].clock = t.clk; }
    return { headers, moves };
  }

  // Strict, case-insensitive, whole-name match. No fuzzy matching, no guessing.
  function findSide(headers, names) {
    const list = [].concat(names || []).map((n) => String(n).trim()).filter(Boolean), low = list.map((n) => n.toLowerCase());
    const w = String(headers.White || '').trim().toLowerCase(), b = String(headers.Black || '').trim().toLowerCase();
    if (!list.length) return { error: 'no-name', message: 'No player name given.' };
    const wi = low.indexOf(w), bi = low.indexOf(b);
    if (wi >= 0 && bi >= 0) return { error: 'both-sides-match', message: `Both players match my names (${list.join(', ')}).` };
    if (wi >= 0) return { side: 'w', name: list[wi] };
    if (bi >= 0) return { side: 'b', name: list[bi] };
    return { error: 'name-not-found', message: `None of ${list.map((n) => '"' + n + '"').join(', ')} is White ("${headers.White || ''}") or Black ("${headers.Black || ''}").` };
  }

  // Opening name only from the ECOUrl or ECO header, or from an Opening header when there is no ECO (games made in the app); nothing else.
  function openingName(headers) {
    const url = headers.ECOUrl || '';
    const slug = url.split('?')[0].replace(/\/+$/, '').split('/').pop();
    if (url && slug) return { name: decodeURIComponent(slug).replace(/-/g, ' ').replace(/\bO O O\b/g, 'O-O-O').replace(/\bO O\b/g, 'O-O'), eco: headers.ECO || null, source: 'ECOUrl' };
    if (headers.ECO && headers.ECO !== '?') return { name: headers.ECO, eco: headers.ECO, source: 'ECO' };
    if (headers.Opening && headers.Opening !== '?') return { name: headers.Opening, eco: null, source: 'Opening' };   // a game made in the app (no ECO code)
    return { name: null, eco: null, source: null };
  }

  // ---------- board helpers ----------
  const uciOf = (m) => sqName(m.from) + sqName(m.to) + (m.promo ? m.promo.toLowerCase() : '');
  const findUci = (g, u) => g.moves().find((m) => sqName(m.from) + sqName(m.to) === u.slice(0, 4) && (!m.promo || m.promo === (u[4] || 'q').toUpperCase()));
  const findSan = (g, san) => { const c = san.replace(/[+#!?]/g, '').replace(/0/g, 'O'); return g.moves().find((m) => m.san.replace(/[+#]/g, '') === c); };
  const posKey = (fen) => fen.split(' ').slice(0, 4).join(' ');
  const isWhite = (p) => p && p === p.toUpperCase();
  function pvToSan(fen, pv, max) {
    const g = new Game(fen), out = [];
    for (const u of pv.slice(0, max || 8)) { const m = findUci(g, u); if (!m) break; out.push(m.san); g.move(m); }
    return out;
  }
  function nullFen(fen) { const f = fen.split(' '); f[1] = f[1] === 'w' ? 'b' : 'w'; f[3] = '-'; return f.join(' '); }

  // Captures/mates available to the side to move: the "threat set" of a position.
  function threatSet(g) {
    const out = new Set(); const me = g.turn === 'w';
    for (const m of g.moves()) {
      if (m.san.endsWith('#')) { out.add('mate'); continue; }
      if (!m.cap) continue;
      const tv = VAL[m.cap.toUpperCase()], av = VAL[m.piece];
      g.move(m); const defended = g.attacked(m.to, !me); g.undo();
      if (tv > av || (!defended && tv >= 3)) out.add(sqName(m.to));
    }
    return out;
  }
  // Forcing = check, capture, or a new threat (win material or mate next move).
  function forcingKind(fen, m) {
    if (/[+#]$/.test(m.san)) return 'check';
    if (m.cap) return 'capture';
    const before = threatSet(new Game(fen));
    const g = new Game(fen); g.move(m);
    const after = threatSet(new Game(nullFen(g.fen())));
    for (const t of after) if (!before.has(t)) return 'threat';
    return null;
  }

  // ---------- engine (Stockfish as a UCI Worker) ----------
  // makeWorker() returns an object with postMessage(str), terminate(), and onmessage(e) set by us.
  function createEngine(makeWorker, opt) {
    const o = Object.assign({ stopGraceMs: DEFAULTS.stopGraceMs, readyMs: 20000 }, opt || {});
    let w = null, listener = null, queue = Promise.resolve();
    const stats = { searches: 0, timeouts: 0, restarts: 0 };
    const send = (s) => { try { w.postMessage(s); } catch (e) { } };
    function boot() {
      w = makeWorker(); w.onmessage = (e) => { const t = String(e && e.data !== undefined ? e.data : e); for (const l of t.split('\n')) if (listener) listener(l.trim()); };
      return new Promise((res) => { const t = setTimeout(() => { listener = null; res(false); }, o.readyMs);
        listener = (l) => { if (l === 'uciok') send('isready'); if (l === 'readyok') { clearTimeout(t); listener = null; res(true); } }; send('uci'); });
    }
    function kill() { try { w && w.terminate(); } catch (e) { } w = null; listener = null; stats.restarts++; }
    async function ensure() { if (!w) { const ok = await boot(); if (!ok) { kill(); return false; } } return true; }

    // Result: { byDepth: {depth: {k: {cp, pv}}}, timedOut, multipv }
    function runSearch(fen, s) {
      return new Promise(async (res) => {
        const out = { byDepth: {}, timedOut: false, multipv: s.multipv || 1, fen };
        if (!(await ensure())) { out.failed = true; res(out); return; }
        stats.searches++;
        let done = false, stopT = null, killT = null;
        const finish = () => { if (done) return; done = true; clearTimeout(stopT); clearTimeout(killT); listener = null; res(out); };
        listener = (l) => {
          if (l.startsWith('info') && / score /.test(l) && / pv /.test(l) && !/(lower|upper)bound/.test(l)) {
            const d = +(l.match(/ depth (\d+)/) || [])[1], k = +((l.match(/ multipv (\d+)/) || [])[1] || 1);
            const sc = l.match(/ score (cp|mate) (-?\d+)/), pv = l.split(' pv ')[1].trim().split(/\s+/);
            if (d && sc) { const cp = sc[1] === 'cp' ? +sc[2] : (+sc[2] > 0 ? 10000 - +sc[2] : -10000 - +sc[2]);
              (out.byDepth[d] = out.byDepth[d] || {})[k] = { cp, pv, mate: sc[1] === 'mate' ? +sc[2] : null }; }
          }
          if (l.startsWith('bestmove')) finish();
        };
        stopT = setTimeout(() => { out.timedOut = true; stats.timeouts++; send('stop');
          killT = setTimeout(() => { kill(); finish(); }, o.stopGraceMs); }, s.timeMs);
        send('setoption name MultiPV value ' + (s.multipv || 1));
        send('position fen ' + fen);
        send('go depth ' + s.depth + (s.searchmoves ? ' searchmoves ' + s.searchmoves.join(' ') : ''));
      });
    }
    return {
      stats,
      search(fen, s) { const p = queue.then(() => runSearch(fen, s)); queue = p.catch(() => { }); return p; },
      newGame() { const p = queue.then(async () => { if (await ensure()) send('ucinewgame'); }); queue = p.catch(() => { }); return p; },
      quit() { try { w && w.terminate(); } catch (e) { } w = null; },
    };
  }
  function browserWorkerFactory(src) {
    return () => new Worker(URL.createObjectURL(new Blob([src || document.getElementById('sfsrc').textContent], { type: 'text/javascript' })));
  }

  // Depths at which a search has all its lines (a depth stopped half way is not complete).
  function fullDepths(r, need) { return Object.keys(r.byDepth).map(Number).filter((d) => Object.keys(r.byDepth[d]).length >= need); }

  // One root position: MultiPV for the best moves, searchmoves for the played move, compared at one common depth.
  async function judge(engine, fen, played, depth, timeMs, multipv) {
    const g = new Game(fen); const legal = g.moves(); const k = Math.min(multipv, legal.length);
    const top = await engine.search(fen, { depth, multipv: k, timeMs });
    const mine = await engine.search(fen, { depth, multipv: 1, searchmoves: [played], timeMs });
    const common = fullDepths(top, k).filter((d) => mine.byDepth[d] && mine.byDepth[d][1]);
    const timedOut = top.timedOut || mine.timedOut;
    if (!common.length) return { ok: false, timedOut };
    const d = Math.max(...common), lines = Object.values(top.byDepth[d]).filter(Boolean);
    lines.sort((a, b) => b.cp - a.cp);
    const inTop = lines.find((l) => l.pv[0] === played);
    const playedLine = inTop || mine.byDepth[d][1];
    return { ok: true, depth: d, timedOut, lines, played: playedLine };
  }

  // ---------- review ----------
  function isJobava(moves, side, headers) {
    if (side !== 'w') return false;
    if (/jobava/i.test(headers.ECOUrl || '')) return true;
    const mine = moves.filter((_, i) => i % 2 === 0).slice(0, 3).map((m) => m.san.replace(/[+#]/g, ''));
    return mine[0] === 'd4' && mine.includes('Nc3') && mine.includes('Bf4');
  }
  const kingPawnPush = (g, m) => {
    if (m.piece !== 'P' || m.cap) return false;
    const k = g.kingSq(g.turn === 'w'); return Math.abs((k & 7) - (m.from & 7)) <= 1;
  };
  function gameId(h) { return h.Link || [h.Site, h.Date, h.UTCTime || h.StartTime, h.White, h.Black, h.Round].join('|'); }
  function timeBase(h) { const m = String(h.TimeControl || '').match(/^(\d+)/); return m ? +m[1] : null; }

  // Code-proved tags for one judged move. Returns the first that holds, in the TAGS order.
  function proveTag(t, ctx, o) {
    const { fen, move, lines, played } = t;
    const meW = new Game(fen).turn === 'w';
    const after = new Game(fen); after.move(move);
    const reply = played.pv[1] ? findUci(after, played.pv[1]) : null;
    const checks = {
      'loose-piece': () => { if (!reply || !reply.cap || VAL[reply.cap.toUpperCase()] < 3) return false;
        return !after.attacked(reply.to, meW) ? { square: sqName(reply.to), reply: reply.san } : false; },
      'line-up': () => { if (!reply || !'BRQ'.includes(reply.piece)) return false;   // their reply pins or skewers two of my pieces
        const g2 = new Game(after.fen()); g2.move(reply); const b = g2.b, f0 = reply.to & 7, r0 = reply.to >> 3;
        const dirs = { B: [[1, 1], [1, -1], [-1, 1], [-1, -1]], R: [[1, 0], [-1, 0], [0, 1], [0, -1]] };
        const ds = reply.piece === 'Q' ? dirs.B.concat(dirs.R) : dirs[reply.piece];
        for (const [df, dr] of ds) { const hit = []; let f = f0 + df, r = r0 + dr;
          while (f >= 0 && f < 8 && r >= 0 && r < 8 && hit.length < 2) { const p = b[r * 8 + f];
            if (p) { if (isWhite(p) !== meW) break; hit.push({ p, i: r * 8 + f }); } f += df; r += dr; }
          if (hit.length === 2) { const a = VAL[hit[0].p.toUpperCase()], c = VAL[hit[1].p.toUpperCase()];
            if (c > a || (a > c && a >= 3)) return { line: [sqName(reply.to), sqName(hit[0].i), sqName(hit[1].i)], reply: reply.san }; } }
        return false; },
      // collinear: the missed best move keeps the piece I just moved on the line of that move (on past or back along it)
      'collinear': () => { const best = findUci(new Game(fen), lines[0].pv[0]); const prev = ctx.prevMine;
        if (!best || !prev || best.san === move.san || best.from !== prev.to || best.piece !== prev.piece || best.to === prev.from) return false;
        const F = (i) => i & 7, Rk = (i) => i >> 3, df1 = F(prev.to) - F(prev.from), dr1 = Rk(prev.to) - Rk(prev.from), df2 = F(best.to) - F(best.from), dr2 = Rk(best.to) - Rk(best.from);
        const straight = (a, c) => a === 0 || c === 0 || Math.abs(a) === Math.abs(c);
        if (!'BRQ'.includes(best.piece) || !straight(df1, dr1) || df1 * dr2 !== dr1 * df2) return false;
        return { best: best.san, line: [sqName(prev.from), sqName(prev.to), sqName(best.to)] }; },
      'switchback': () => { const best = findUci(new Game(fen), lines[0].pv[0]); const prev = ctx.prevMine;
        if (!best || !prev || best.from !== prev.to || best.to !== prev.from || best.piece !== prev.piece) return false;
        return best.san !== move.san ? { best: best.san } : false; },
      'missed-forcing-move': () => (ctx.rec.forcing && !ctx.playedForcing) ? { best: ctx.rec.san, kind: ctx.rec.forcing } : false,
      // allowed-tactic: the engine's line after my move shows them winning material (net loss for me within 3 plies: their reply,
      // my answer, their follow-up) or a forced mate. A plain trade or recapture nets 0 and does not count.
      'allowed-tactic': () => { const pv = played.pv || [];
        if (played.mate != null && played.mate < 0) return { reply: reply ? reply.san : null, kind: 'mate' };
        if (!reply) return false;
        const g3 = new Game(after.fen()), mat = (g) => { let n = 0; for (const p of g.b) if (p && p.toUpperCase() !== 'K') n += (isWhite(p) === meW ? 1 : -1) * VAL[p.toUpperCase()]; return n; };
        const before = mat(g3), sans = []; let ended = false;
        for (let i = 1; i <= 3 && pv[i]; i++) { const m = findUci(g3, pv[i]); if (!m) return false; g3.move(m); sans.push(m.san); if (m.san.endsWith('#')) { ended = true; break; } }
        if (ended) return /#$/.test(sans[sans.length - 1]) && sans.length % 2 === 1 ? { reply: reply.san, kind: 'mate', line: sans } : false;
        if (sans.length < 3) return false;                  // the line stops early: not confirmed
        const lost = before - mat(g3); return lost >= 1 ? { reply: reply.san, kind: 'material', lost, line: sans } : false; },
      'ahead-and-drifted': () => ctx.bestWin >= o.aheadWin && t.playedWin < ctx.bestWin ? { before: r1(ctx.bestWin), after: r1(t.playedWin) } : false,
      'worse-and-collapsed': () => ctx.bestWin <= o.worseWin ? { before: r1(ctx.bestWin), after: r1(t.playedWin) } : false,
      'oversight-chain': () => ctx.chainPrev ? { previous: ctx.chainPrev } : false,
      'time-trouble': () => ctx.clockLeft != null && ctx.base && (ctx.clockLeft < o.timeTroubleSec || ctx.clockLeft < ctx.base * o.timeTroubleFrac) ? { clock: ctx.clockLeft } : false,
    };
    for (const tag of TAGS) { const ev = checks[tag](); if (ev) return { tag, evidence: ev }; }
    return { tag: NEUTRAL, evidence: null };
  }

  async function analyzeGame(pgn, opt) {
    const o = Object.assign({}, DEFAULTS, opt || {});
    const { headers, moves } = parsePgn(pgn);
    const sideRes = findSide(headers, o.name != null ? o.name : o.names);
    if (sideRes.error) return { error: sideRes.error, message: sideRes.message, white: headers.White || null, black: headers.Black || null };
    const side = sideRes.side, id = gameId(headers);
    const opening = openingName(headers);
    const game = { id, white: headers.White || null, black: headers.Black || null, date: headers.UTCDate || headers.Date || null, time: headers.UTCTime || headers.StartTime || null,
      result: headers.Result || null, eco: opening.eco, opening: opening.name, openingSource: opening.source, link: headers.Link || null,
      timeControl: headers.TimeControl || null, me: sideRes.name, mySide: side === 'w' ? 'white' : 'black' };
    // repertoire: my (position, move) pairs in the first 12 moves of other saved games
    const rep = {};
    for (const r of (o.history || [])) if (r.id !== id) for (const k of new Set(r.opening || [])) rep[k] = (rep[k] || 0) + 1;
    const jobava = isJobava(moves, side, headers);
    const base = timeBase(headers);
    if (o.engine.newGame) await o.engine.newGame();

    // replay; collect my moves
    const g = new Game(headers.SetUp === '1' && headers.FEN ? headers.FEN : undefined);
    const mine = []; const clocks = { w: null, b: null }; let bad = null;
    for (let i = 0; i < moves.length; i++) {
      const fen = g.fen(), turn = g.turn, m = findSan(g, moves[i].san);
      if (!m) { bad = { ply: i + 1, san: moves[i].san }; break; }
      if (turn === side) mine.push({ ply: i + 1, moveNo: g.full, fen, move: m, san: m.san, uci: uciOf(m), clockLeft: clocks[turn], kingPawn: kingPawnPush(g, m) });
      g.move(m); if (moves[i].clock != null) clocks[turn] = moves[i].clock;
    }
    game.openingKeys = mine.filter((x) => x.moveNo <= o.repertoireMoves).map((x) => posKey(x.fen) + '|' + x.san.replace(/[+#]/g, ''));
    if (bad) game.illegalMove = bad;

    // pass 1 (depth 10, every move) and pass 2 (depth 16, suspects only)
    const judged = [];
    for (const x of mine) { if (!new Game(x.fen).moves().length) continue; // nothing to judge
      const j = await judge(o.engine, x.fen, x.uci, o.quickDepth, o.quickTimeMs, o.multipv);
      judged.push(Object.assign(x, { j })); }
    const lossOf = (j) => Math.max(0, winPct(j.lines[0].cp) - winPct(j.played.cp));
    for (const x of judged) { if (!x.j.ok) continue; const bw = winPct(x.j.lines[0].cp);
      if (lossOf(x.j) >= o.suspect && bw >= o.skipBelow - 5 && bw <= o.skipAbove + 5) {
        const j2 = await judge(o.engine, x.fen, x.uci, o.deepDepth, o.deepTimeMs, o.multipv);
        if (j2.ok && j2.depth > x.j.depth) { j2.pass = 2; x.j = j2; } else x.j.deepTried = true; } }

    // decide
    const flagged = [], slips = [], skipped = { decided: 0, noResult: 0, protected: 0 };
    let prevMine = null; const lastFlagPly = [];
    for (const x of judged) {
      const j = x.j, pm = prevMine; prevMine = x.move;
      if (!j.ok) { skipped.noResult++; continue; }
      const bestWin = winPct(j.lines[0].cp), playedWin = winPct(j.played.cp), loss = Math.max(0, bestWin - playedWin);
      if (bestWin > o.skipAbove || bestWin < o.skipBelow) { skipped.decided++; continue; }
      const sanC = x.san.replace(/[+#]/g, '');
      let prot = null;
      if (jobava && x.moveNo <= o.jobavaMoves && ['Nc3', 'Bf4', 'h4'].includes(sanC)) prot = 'jobava';
      else if (x.moveNo <= o.repertoireMoves && (rep[posKey(x.fen) + '|' + sanC] || 0) >= o.repertoireGames) prot = 'repertoire';
      const playedForcing = forcingKind(x.fen, x.move);
      let bar = x.kingPawn ? o.kingPawnMistake : o.mistake;
      if (x.moveNo <= o.openingMoves) bar = Math.max(bar, o.openingMistake);
      if (playedForcing && loss < o.forcingSafe) continue;             // never criticize a sound forcing move
      if (loss < o.slipMin) continue;
      if (x.moveNo <= o.openingMoves && loss < o.openingMistake) continue;   // opening: nothing under 25 is listed, not even as a slip
      if (prot) { skipped.protected++; continue; }
      // best and recommended moves (style tie-break: a forcing move within 2.5 win% of the best is recommended)
      const rg = new Game(x.fen);
      const cand = j.lines.map((l) => { const m = findUci(rg, l.pv[0]); return m && { m, l, win: winPct(l.cp), forcing: forcingKind(x.fen, m) }; }).filter(Boolean);
      const best = cand[0]; let rec = best;
      if (best && !best.forcing) { const f = cand.find((c) => c.forcing && best.win - c.win <= o.forcingTie); if (f) rec = f; }
      const gap = cand[1] ? best.win - cand[1].win : Infinity;
      const tp = { ply: x.ply, moveNo: x.moveNo, side: x.ply % 2 ? 'white' : 'black', san: x.san, fen: x.fen,
        loss: r1(loss), bestWin: r1(bestWin), playedWin: r1(playedWin), depth: j.depth, pass: j.pass || 1, timedOut: !!j.timedOut, bar,
        playedForcing, best: best && { san: best.m.san, uci: uciOf(best.m), win: r1(best.win), line: pvToSan(x.fen, best.l.pv) },
        recommended: rec && { san: rec.m.san, win: r1(rec.win), forcing: rec.forcing, tieBreak: rec !== best },
        playedLine: pvToSan(x.fen, j.played.pv),
        tryFirst: rec && gap >= o.tryFirstGap && rec === best ? best.m.san : null,
        clockLeft: x.clockLeft };
      if (loss >= bar) {
        const chainPrev = flagged.filter((f) => f.ply < x.ply && f.ply >= x.ply - 2 * o.chainMoves).map((f) => f.san)[0] || null;
        const t = proveTag({ fen: x.fen, move: x.move, lines: j.lines, played: j.played, playedWin },
          { prevMine: pm, rec: { san: rec.m.san, forcing: rec.forcing }, playedForcing, bestWin, chainPrev, clockLeft: x.clockLeft, base }, o);
        tp.tag = t.tag; tp.evidence = t.evidence; flagged.push(tp);
      } else slips.push(tp);
    }
    const ranked = flagged.slice().sort((a, b) => b.loss - a.loss);
    const turningPoints = ranked.slice(0, o.maxTurningPoints).sort((a, b) => a.ply - b.ply);
    const quietSlips = ranked.slice(o.maxTurningPoints).concat(slips).sort((a, b) => a.ply - b.ply)
      .map((s) => ({ ply: s.ply, moveNo: s.moveNo, san: s.san, loss: s.loss, best: s.best && s.best.san, recommended: s.recommended && s.recommended.san, depth: s.depth }));
    return { game, turningPoints, quietSlips, tags: turningPoints.map((t) => t.tag).filter(Boolean),
      engine: { judged: judged.length, skipped, timeouts: judged.filter((x) => x.j.timedOut).length } };
  }

  // ---------- history, habits, progress (localStorage, versioned key) ----------
  function memStorage() { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; }
  function createStore(storage) {
    const st = storage || (typeof localStorage !== 'undefined' ? localStorage : memStorage());
    const load = () => { try { const d = JSON.parse(st.getItem(STORE_KEY) || 'null'); return d && d.version === 1 ? d : { version: 1, games: [] }; } catch (e) { return { version: 1, games: [] }; } };
    return {
      key: STORE_KEY,
      games: () => load().games,
      save(report) { if (!report || report.error) return false; const d = load();
        const rec = { id: report.game.id, date: report.game.date, time: report.game.time || null, side: report.game.mySide, opening: report.game.openingKeys || [], tags: report.tags.slice() };
        const i = d.games.findIndex((g) => g.id === rec.id); if (i >= 0) d.games[i] = rec; else d.games.push(rec);
        st.setItem(STORE_KEY, JSON.stringify(d)); return true; },
      habits() { return habits(load().games); },
      progress() { return progress(load().games); },
    };
  }
  // Games in PGN date order (then time); equal or missing dates keep the order they were saved in. Undated games count as oldest.
  const goodDate = (d) => (d && /^\d{4}\.\d{2}\.\d{2}$/.test(d) ? d : '');
  function ordered(games) { return games.map((g, i) => ({ g, i, k: goodDate(g.date) + (goodDate(g.date) && g.time ? ' ' + g.time : '') }))
    .sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : a.i - b.i)).map((x) => x.g); }
  const distinct = (g) => [...new Set(g.tags)];
  // Habit: a tag in 3+ of my last 10 games (a tag counts once per game).
  function habits(games, o) { o = Object.assign({}, DEFAULTS, o || {});
    const last = ordered(games).slice(-o.habitWindow), n = {};
    for (const g of last) for (const t of distinct(g)) if (t !== NEUTRAL) n[t] = (n[t] || 0) + 1;   // the neutral tag is never a habit
    return Object.entries(n).filter(([, c]) => c >= o.habitMin).sort((a, b) => b[1] - a[1]).map(([tag, count]) => ({ tag, count, games: last.length })); }
  // Progress: per batch of 10 games (date order), how many games had each tag. No points, streaks or badges.
  function progress(games, o) { o = Object.assign({}, DEFAULTS, o || {}); const out = []; games = ordered(games);
    for (let i = 0; i < games.length; i += o.batchSize) { const b = games.slice(i, i + o.batchSize), counts = {};
      for (const g of b) for (const t of distinct(g)) counts[t] = (counts[t] || 0) + 1;
      out.push({ from: i + 1, to: i + b.length, games: b.length, complete: b.length === o.batchSize, counts }); }
    return out; }

  // Review a PGN file (one or many games): analyze each, save each that is mine, return all reports.
  async function reviewPgn(text, opt) {
    const o = Object.assign({}, opt || {}); const store = o.store || createStore(o.storage); const out = [];
    for (const pgn of splitPgn(text)) {
      let rep; try { rep = await analyzeGame(pgn, Object.assign({}, o, { history: store.games() })); }
      catch (e) { rep = { error: 'analysis-failed', message: String(e && e.message || e) }; }
      if (!rep.error) store.save(rep); out.push(rep);
    }
    return out;
  }

  const api = { gameId, DEFAULTS, TAGS, NEUTRAL, STORE_KEY, winPct, splitPgn, parsePgn, findSide, openingName, forcingKind, createEngine,
    browserWorkerFactory, analyzeGame, reviewPgn, createStore, habits, progress, ordered };
  if (typeof module !== 'undefined') module.exports = api; else root.CoachEngine = api;
})(this);
