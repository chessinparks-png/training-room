// Convert it: its plan pages (how to think, the numbers from your games, its positions) and the library links into
// them, every drill (the "did something just change?" / "push or hold?" question before the move, a wrong answer
// counts as a miss), the optional blunder check (drills and play-outs, tracked in the results), play-outs against a
// stub engine and stub tablebase (win, slip, tablebase draw, out of time), study's play-out line, and one real move
// from the Stockfish 10 worker in the page. Run from the project root after node scripts/build.js.
const puppeteer = require('puppeteer'); const { Game } = require('../src/chess.js');
const { CONV, CONV_PLAYS, CONV_IDEAS } = require('../src/conv-data.js');
const U = 'file://' + process.cwd() + '/dist/two-pictures.html#'; const sl = ms => new Promise(r => setTimeout(r, ms));
const c = s => s.replace(/[+#]/g, ''); const mv = (fen, san) => new Game(fen).moves().find(x => c(x.san) === c(san));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox'] }); const errs = [];
  const page = async stub => { const p = await b.newPage(); p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
    if (stub) await p.evaluateOnNewDocument(() => { window.TB_STUB = () => window.STUB_TB || null;
      window.ENGINE_STUB = fen => { const g = new MiniChess.Game(fen), m = g.moves()[0]; return { uci: MiniChess.name(m.from) + MiniChess.name(m.to) + (m.promo ? m.promo.toLowerCase() : ''), cp: window.STUB_CP || 0 }; }; });
    return p; };
  const p = await page(true);
  const go = async h => { await p.goto('about:blank'); await p.goto(U + h); await sl(250); };
  const txt = id => p.$eval('#' + id, e => e.textContent); const R = async () => JSON.parse(await p.evaluate(() => localStorage.getItem('tp-results')) || '{}');
  const tap = async (bd, f, t) => { await p.click(`#${bd} .sq[data-i="${f}"]`); await p.click(`#${bd} .sq[data-i="${t}"]`); await sl(30); };
  const pcs = (bd = 'fb') => p.evaluate(b => [...document.querySelectorAll('#' + b + ' .sq')].map(s => { const k = s.querySelector('.pc use'); return k ? s.dataset.i + k.getAttribute('href') : ''; }).filter(Boolean).sort().join(), bd);
  const sheet = async b2 => { await p.click('#fmore'); await sl(20); await p.click(b2); await sl(20); };

  await go('home'); await p.evaluate(() => localStorage.clear()); await go('home');
  await p.evaluate(() => localStorage.setItem('tp-open-at', String(Date.now())));

  // the library's "holding on" group: a read link to hold it, practice links for the yes/no and push-or-hold sets
  await go('library-worse');
  const libLinks = await p.$$eval('#v-libraryd a', a => a.map(x => x.getAttribute('href') + ' ' + x.textContent));
  for (const want of ['#cplan-hold hold it', `#cv-slip did something just change? (${CONV.filter(d => d.idea === 'slip').length})`,
    `#cv-push push or hold? (${CONV.filter(d => d.idea === 'push').length})`, `#cv-hold convert it: hold it (${CONV.filter(d => d.idea === 'hold').length})`])
    if (!libLinks.includes(want)) errs.push('missing library link ' + want + ' in ' + libLinks.join(' | '));

  // the four convert it plan pages, each with how to think, the numbers from your games, and its positions
  // (only "hold it" is linked from the library; the rest are reached from their drills/play-outs directly)
  for (const [g, n] of [['hold', 7], ['close', 8], ['after', 6]]) if (CONV_PLAYS.filter(x => x.group === g).length !== n) errs.push('play-outs ' + g);
  for (const [k, go1, plays] of [['hold', '#cv-hold drills (7)', 7], ['slip', '#cv-slip did something just change? (9)', 0], ['close', '#po-close play-outs (8)', 8], ['after', '#po-after play-outs (6)', 6]]) {
    await go('cplan-' + k); const h2 = await p.$$eval('#pbody h2', e => e.map(x => x.textContent)); if (h2[0] !== 'how to think' || h2[1] !== 'from your games') errs.push('cplan ' + k + ' ' + h2);
    if ((await p.$$('#pb .sq .pc')).length < 4) errs.push('cplan board ' + k);
    const b1 = await p.$eval('#pgo', a => a.getAttribute('href') + ' ' + a.textContent); if (b1 !== go1) errs.push('cplan button ' + k + ': ' + b1);
    if ((await p.$$(`#pbody a[href^="#po-${k}-"]`)).length !== plays) errs.push('cplan play-out links ' + k);
    if (/undefined|NaN/.test(await txt('v-plan'))) errs.push('cplan text ' + k);
    if (k === 'hold') await p.screenshot({ path: 'tests/shots/convert-learn.png', fullPage: true }); }

  // every drill, in order: none of "hold"/"slip"/"push" are tagged for "what matters most here?" yet, so the question
  // never appears in the mixed set; answer the slip/push question (the first one wrong once), the board waits for the
  // answer, then the main move
  await go('cv-all'); let n = 0; const firstAsk = CONV.find(x => x.ask);
  for (const [i, d] of CONV.entries()) {
    if (!(await txt('fname')).includes(`${i + 1}/${CONV.length}`)) errs.push('counter ' + i + ' ' + await txt('fname'));
    const m = mv(d.fen, d.m);
    { const q = await p.evaluate(() => fImb()); if (q) errs.push(d.key + ' unexpected imbalance question'); }
    if (d.ask) {
      if ((await txt('fsay')) !== d.ask.q) errs.push(d.key + ' question: ' + await txt('fsay'));
      const beforeAsk = await pcs(); await tap('fb', m.from, m.to);
      if ((await pcs()) !== beforeAsk || !(await txt('fsay')).endsWith('answer first.')) errs.push(d.key + ' board moved before the answer: ' + await txt('fsay'));
      if (d === firstAsk) { await p.screenshot({ path: 'tests/shots/convert-ask.png' }); await p.click(`#fpre button[data-a="${1 - d.ask.right}"]`); await sl(30);
        if (!(await txt('fsay')).startsWith('not quite. ' + d.ask.note)) errs.push('wrong answer text: ' + await txt('fsay')); }
      else { await p.click(`#fpre button[data-a="${d.ask.right}"]`); await sl(30);
        if ((await txt('fsay')) !== d.ask.note + ' now find the move.') errs.push(d.key + ' note: ' + await txt('fsay')); }
      if (d.lastMove && (await p.$$eval('#fb .sq.last', s => s.length)) !== 2) errs.push(d.key + ' last move not shown'); }
    await tap('fb', m.from, m.to);
    if (!(await txt('fmantra')).includes(CONV_IDEAS[d.idea].name)) errs.push(d.key + ' not solved: ' + await txt('fmantra') + ' / ' + await txt('fsay'));
    n++; if (i === 1) await p.screenshot({ path: 'tests/shots/convert-solved.png' });
    await p.click('#fn'); await sl(20); }
  { const r = await R(); const k = 'cv:' + firstAsk.key;
    if (!r[k] || r[k].ok !== 0) errs.push('a wrong answer did not count as a miss ' + JSON.stringify(r[k]));
    if (CONV.filter(d => d !== firstAsk).some(d => !r['cv:' + d.key] || r['cv:' + d.key].ok !== 1)) errs.push('right answers not recorded');
    if (Object.values(r).some(x => x.bn)) errs.push('blunder check counted while off'); }

  // blunder check on: drills wait for the tap, and results say it was used
  await go('settings'); await p.click('#bctog'); await sl(30); if ((await p.$eval('#bctog', e => e.getAttribute('aria-pressed'))) !== 'true') errs.push('toggle');
  await go('cv-hold'); { const d = CONV.find(x => x.idea === 'hold'), m = mv(d.fen, d.m);
    if (!(await p.$('#fbcgo'))) errs.push('no blunder check prompt'); if (!/checks, captures, threats/.test(await txt('fpre'))) errs.push('prompt text: ' + await txt('fpre'));
    const beforeBc = await pcs(); await tap('fb', m.from, m.to);
    if ((await pcs()) !== beforeBc) errs.push('moved before the check'); if (!/tap when you.ve looked/.test(await txt('fsay'))) errs.push('no check prompt after tapping: ' + await txt('fsay'));
    await p.screenshot({ path: 'tests/shots/convert-bc.png' });
    await p.click('#fbcgo'); await sl(30); await tap('fb', m.from, m.to);
    const r = (await R())['cv:' + d.key]; if (!r || r.bn !== 1 || r.bok !== 1) errs.push('blunder check not tracked ' + JSON.stringify(r)); }
  await go('progress'); if (!/^with the check: 1 of 1 right\. without: 19 of 20 right\./.test(await txt('bcstat'))) errs.push('bcstat: ' + await txt('bcstat'));

  // play-outs with the stub engine: my move, then theirs; win, slip, tablebase draw, out of time, blunder check
  const myMove = () => p.evaluate(() => { const m = cvPlay().g.moves()[0]; return [m.from, m.to]; });
  await go('settings'); await p.click('#bctog'); await sl(20);
  const first = CONV_PLAYS.find(x => x.group === 'close');
  await go('po-close-0'); if (!(await txt('qpic')).includes(first.picture)) errs.push('picture: ' + await txt('qpic'));
  if (!/^(1:00|0:59)$/.test(await txt('qclock'))) errs.push('clock: ' + await txt('qclock'));
  await p.screenshot({ path: 'tests/shots/convert-play.png' });
  await p.evaluate(() => { window.STUB_CP = 0; }); { const [f, t] = await myMove(); await tap('qb', f, t); await sl(200); }
  if (!/slip/.test(await txt('qsay'))) errs.push('slip: ' + await txt('qsay'));
  await p.evaluate(() => { window.STUB_CP = -200; }); await p.click('#qa'); await sl(50);
  for (let k = 0; k < 3; k++) { const [f, t] = await myMove(); await tap('qb', f, t); await sl(150); }
  if ((await txt('qsay')) !== 'your move.' || (await p.evaluate(() => cvPlay().my)) !== 3) errs.push('play-out did not continue: ' + await txt('qsay'));
  if (!/^(1:0[0-6]|0:5\d)$/.test(await txt('qclock'))) errs.push('increment: ' + await txt('qclock'));
  await p.evaluate(() => { window.STUB_CP = -700; }); { const [f, t] = await myMove(); await tap('qb', f, t); await sl(200); }
  if (!/^closed/.test(await txt('qsay'))) errs.push('win: ' + await txt('qsay'));
  { const r = (await R())['po:' + first.key]; if (!r || r.n !== 2 || r.ok !== 1) errs.push('play-out results ' + JSON.stringify(r)); }
  await go('po-hold-0'); await p.evaluate(() => { window.STUB_TB = { category: 'draw' }; }); { const [f, t] = await myMove(); await tap('qb', f, t); await sl(200); }
  if (!/held/.test(await txt('qsay'))) errs.push('tablebase hold: ' + await txt('qsay'));
  await p.evaluate(() => { window.STUB_TB = null; }); await p.click('#qn'); await sl(50); if (!(await txt('qname')).includes('2/7')) errs.push('next play-out: ' + await txt('qname'));
  await p.evaluate(() => { cvPlay().left = 400; }); await sl(900); if ((await txt('qsay')) !== 'out of time.') errs.push('clock end: ' + await txt('qsay'));
  await go('settings'); await p.click('#bctog'); await sl(20); await go('po-after-0'); await p.evaluate(() => { window.STUB_CP = -200; });
  if (!(await p.$('#qbcgo'))) errs.push('no blunder check in play-outs');
  { const [f, t] = await myMove(); await tap('qb', f, t); if (!/look first/.test(await txt('qsay'))) errs.push('play-out moved before the check'); await p.click('#qbcgo'); await sl(20); await tap('qb', f, t); await sl(200); }
  if ((await p.evaluate(() => cvPlay().my)) !== 1) errs.push('play-out move after check');
  await p.click('#qr'); await sl(30); { const r = (await R())['po:' + CONV_PLAYS.find(x => x.group === 'after').key]; if (!r || r.bn !== 1) errs.push('play-out blunder check not tracked ' + JSON.stringify(r)); }

  // study: one play-out line, linked
  await go('study'); const href = await p.$eval('#tpogo', a => a.getAttribute('href')); if (!/^#po-(close|hold|after)-\d+$/.test(href)) errs.push('study play-out ' + href);
  await p.click('#tpogo'); await sl(200); if (!(await p.$eval('#v-play', e => e.classList.contains('on')))) errs.push('study play-out did not open');
  const sw = await p.evaluate(() => document.documentElement.scrollWidth); if (sw > 390) errs.push('overflow ' + sw);

  // the real engine: Stockfish 10 in a worker answers a move
  const q = await page(false); await q.goto(U + 'po-close-0'); await sl(300); if (await q.$('#qbcgo')) await q.click('#qbcgo');
  const [f0, t1] = await q.evaluate(() => { const m = cvPlay().g.moves()[0]; return [m.from, m.to]; }); const t0 = Date.now();
  await q.click(`#qb .sq[data-i="${f0}"]`); await q.click(`#qb .sq[data-i="${t1}"]`);
  let ok = false; for (let k = 0; k < 60 && !ok; k++) { await sl(250); ok = await q.evaluate(() => { const Q = cvPlay(); return Q.over || (!Q.busy && Q.g.turn === Q.d.side); }); }
  const said = await q.$eval('#qsay', e => e.textContent); if (!ok || /No engine|went wrong/.test(said)) errs.push('real engine: ' + said);
  console.log('real engine answered in', Date.now() - t0, 'ms:', said);
  console.log(errs.join('\n') || `no errors (convert: ${n} drills, ${CONV_PLAYS.length} play-outs)`); await b.close(); if (errs.length) process.exitCode = 1;
})();
