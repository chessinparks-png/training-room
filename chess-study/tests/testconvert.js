// Convert it: its Learn pages and Practice links, every drill (the "Did something just change?" / "Push or hold?"
// question before the move, a wrong answer counts as a miss), the optional blunder check (drills and play-outs, tracked
// in the results), play-outs against a stub engine and stub tablebase (win, slip, tablebase draw, out of time), Today's
// play-out line, and one real move from the Stockfish 10 worker in the page. Run from the project root after node scripts/build.js.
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

  // Learn: four Convert it pages, each with how to think, the numbers from your games, and its positions
  await go('home'); await p.evaluate(() => localStorage.clear()); await go('learn');
  const pages = await p.$$eval('#lcv a', a => a.map(x => x.getAttribute('href'))); if (pages.join() !== '#cplan-hold,#cplan-slip,#cplan-close,#cplan-after') errs.push('learn pages ' + pages);
  for (const [g, n] of [['hold', 7], ['close', 8], ['after', 6]]) if (CONV_PLAYS.filter(x => x.group === g).length !== n) errs.push('play-outs ' + g);
  for (const [k, go1, plays] of [['hold', '#cv-hold Drills (7)', 7], ['slip', '#cv-slip Did something just change? (9)', 0], ['close', '#po-close Play-outs (8)', 8], ['after', '#po-after Play-outs (6)', 6]]) {
    await go('cplan-' + k); const h2 = await p.$$eval('#pbody h2', e => e.map(x => x.textContent)); if (h2[0] !== 'How to think' || h2[1] !== 'From your games') errs.push('cplan ' + k + ' ' + h2);
    if ((await p.$$('#pb .sq .pc')).length < 4) errs.push('cplan board ' + k);
    const b1 = await p.$eval('#pgo', a => a.getAttribute('href') + ' ' + a.textContent); if (b1 !== go1) errs.push('cplan button ' + k + ': ' + b1);
    if ((await p.$$(`#pbody a[href^="#po-${k}-"]`)).length !== plays) errs.push('cplan play-out links ' + k);
    if (/undefined|NaN/.test(await txt('v-plan'))) errs.push('cplan text ' + k);
    if (k === 'hold') await p.screenshot({ path: 'tests/shots/convert-learn.png', fullPage: true }); }
  // Practice: play-outs, slip drills, defending drills and the rook trade set
  await go('practice'); const links = await p.$$eval('#v-practice a', a => a.map(x => x.getAttribute('href') + ' ' + x.textContent));
  for (const want of ['#po-hold Play-outs (7)', '#x-worse All (7)', '#cv-hold Convert it: Hold it (7)', '#cv-slip Did something just change? (9)', '#cv-push Push or hold? (4)', '#po-close Play-outs (8)', '#po-after Play-outs (6)'])
    if (!links.includes(want)) errs.push('missing link ' + want + ' in ' + links.join(' | '));
  if (!links.some(l => /^#rm-trade Trade or keep\? \(\d+\)$/.test(l))) errs.push('rook trade link');

  // every drill, in order: answer the question (the first one wrong once), the board waits for the answer, then the main move
  await go('cv-all'); let n = 0; const firstAsk = CONV.find(x => x.ask);
  for (const [i, d] of CONV.entries()) {
    if (!(await txt('fname')).includes(`${i + 1}/${CONV.length}`)) errs.push('counter ' + i + ' ' + await txt('fname'));
    const m = mv(d.fen, d.m);
    { const q = await p.evaluate(() => fImb()); if (!!q !== (d.idea === 'hold')) errs.push(d.key + ' imbalance question ' + !!q);
      if (q) { if (q.name !== 'Defending') errs.push(d.key + ' imbalance ' + q.name); await p.click(`#fpre button[data-m="${q.right}"]`); await sl(30); } }
    if (d.ask) {
      if ((await txt('fsay')) !== d.ask.q) errs.push(d.key + ' question: ' + await txt('fsay'));
      await tap('fb', m.from, m.to); if ((await txt('fmantra')).includes(CONV_IDEAS[d.idea].name + '.') || !(await p.$$('#fpre button[data-a]')).length) errs.push(d.key + ' board moved before the answer');
      if (d === firstAsk) { await p.screenshot({ path: 'tests/shots/convert-ask.png' }); await p.click(`#fpre button[data-a="${1 - d.ask.right}"]`); await sl(30);
        if (!(await txt('fsay')).startsWith('Not quite. ' + d.ask.note)) errs.push('wrong answer text: ' + await txt('fsay')); }
      else { await p.click(`#fpre button[data-a="${d.ask.right}"]`); await sl(30);
        if ((await txt('fsay')) !== d.ask.note + ' Now find the move.') errs.push(d.key + ' note: ' + await txt('fsay')); }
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
  await go('me'); await p.click('#bctog'); await sl(30); if ((await p.$eval('#bctog', e => e.getAttribute('aria-pressed'))) !== 'true') errs.push('toggle');
  await go('cv-hold'); { const d = CONV.find(x => x.idea === 'hold'), m = mv(d.fen, d.m);
    if (!(await p.$('#fbcgo'))) errs.push('no blunder check prompt'); if (!/checks, captures, threats/.test(await txt('fpre'))) errs.push('prompt text: ' + await txt('fpre'));
    await tap('fb', m.from, m.to); if ((await txt('fmantra')).includes('Hold it.')) errs.push('moved before the check');
    await p.screenshot({ path: 'tests/shots/convert-bc.png' });
    await p.click('#fbcgo'); await sl(30); await tap('fb', m.from, m.to);
    const r = (await R())['cv:' + d.key]; if (!r || r.bn !== 1 || r.bok !== 1) errs.push('blunder check not tracked ' + JSON.stringify(r)); }
  await go('me'); if (!/^With the check: 1 of 1 right\. Without: 19 of 20 right\./.test(await txt('bcstat'))) errs.push('bcstat: ' + await txt('bcstat'));

  // play-outs with the stub engine: my move, then theirs; win, slip, tablebase draw, out of time, blunder check
  const myMove = () => p.evaluate(() => { const m = cvPlay().g.moves()[0]; return [m.from, m.to]; });
  await p.click('#bctog'); await sl(20);
  const first = CONV_PLAYS.find(x => x.group === 'close');
  await go('po-close-0'); if (!(await txt('qpic')).includes(first.picture)) errs.push('picture: ' + await txt('qpic'));
  if (!/^(1:00|0:59)$/.test(await txt('qclock'))) errs.push('clock: ' + await txt('qclock'));
  await p.screenshot({ path: 'tests/shots/convert-play.png' });
  await p.evaluate(() => { window.STUB_CP = 0; }); { const [f, t] = await myMove(); await tap('qb', f, t); await sl(200); }
  if (!/slip/.test(await txt('qsay'))) errs.push('slip: ' + await txt('qsay'));
  await p.evaluate(() => { window.STUB_CP = -200; }); await p.click('#qa'); await sl(50);
  for (let k = 0; k < 3; k++) { const [f, t] = await myMove(); await tap('qb', f, t); await sl(150); }
  if ((await txt('qsay')) !== 'Your move.' || (await p.evaluate(() => cvPlay().my)) !== 3) errs.push('play-out did not continue: ' + await txt('qsay'));
  if (!/^(1:0[0-6]|0:5\d)$/.test(await txt('qclock'))) errs.push('increment: ' + await txt('qclock'));
  await p.evaluate(() => { window.STUB_CP = -700; }); { const [f, t] = await myMove(); await tap('qb', f, t); await sl(200); }
  if (!/^Closed/.test(await txt('qsay'))) errs.push('win: ' + await txt('qsay'));
  { const r = (await R())['po:' + first.key]; if (!r || r.n !== 2 || r.ok !== 1) errs.push('play-out results ' + JSON.stringify(r)); }
  await go('po-hold-0'); await p.evaluate(() => { window.STUB_TB = { category: 'draw' }; }); { const [f, t] = await myMove(); await tap('qb', f, t); await sl(200); }
  if (!/Held/.test(await txt('qsay'))) errs.push('tablebase hold: ' + await txt('qsay'));
  await p.evaluate(() => { window.STUB_TB = null; }); await p.click('#qn'); await sl(50); if (!(await txt('qname')).includes('2/7')) errs.push('next play-out: ' + await txt('qname'));
  await p.evaluate(() => { cvPlay().left = 400; }); await sl(900); if ((await txt('qsay')) !== 'Out of time.') errs.push('clock end: ' + await txt('qsay'));
  await go('me'); await p.click('#bctog'); await sl(20); await go('po-after-0'); await p.evaluate(() => { window.STUB_CP = -200; });
  if (!(await p.$('#qbcgo'))) errs.push('no blunder check in play-outs');
  { const [f, t] = await myMove(); await tap('qb', f, t); if (!/Look first/.test(await txt('qsay'))) errs.push('play-out moved before the check'); await p.click('#qbcgo'); await sl(20); await tap('qb', f, t); await sl(200); }
  if ((await p.evaluate(() => cvPlay().my)) !== 1) errs.push('play-out move after check');
  await p.click('#qr'); await sl(30); { const r = (await R())['po:' + CONV_PLAYS.find(x => x.group === 'after').key]; if (!r || r.bn !== 1) errs.push('play-out blunder check not tracked ' + JSON.stringify(r)); }

  // Today: one play-out line, linked
  await go('home'); const href = await p.$eval('#tpogo', a => a.getAttribute('href')); if (!/^#po-(close|hold|after)-\d+$/.test(href)) errs.push('today play-out ' + href);
  await p.click('#tpogo'); await sl(200); if (!(await p.$eval('#v-play', e => e.classList.contains('on')))) errs.push('today play-out did not open');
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
