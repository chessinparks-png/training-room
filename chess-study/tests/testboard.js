// Boards and the opening map in the app: the 12 cburnett symbols are in the page, every piece is drawn with one of them,
// coordinates sit on the bottom rank (a–h) and the left file (8–1) and flip when I play Black, mini boards have none,
// and the opening map (Me → Opening map) lists every opening whose structure and ending links open real pages.
// Run from the project root after node scripts/build.js.
const puppeteer = require('puppeteer'); const OMAP = require('../analysis/omap.json');
const U = 'file://' + process.cwd() + '/dist/two-pictures.html#'; const sl = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox'] }); const p = await b.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  const go = async h => { await p.goto('about:blank'); await p.goto(U + h); await sl(250); };
  // next is hidden until a drill is solved; a programmatic click still exercises its skip bookkeeping
  const clickHidden = sel => p.evaluate(s => document.querySelector(s).click(), sel);
  const coords = sel => p.$$eval(sel + ' .sq', s => ({ f: s.slice(56).map(x => (x.querySelector('.co.f') || {}).textContent).join(''),
    r: s.filter((x, k) => k % 8 === 0).map(x => (x.querySelector('.co.r') || {}).textContent).join(''), n: s.reduce((a, x) => a + x.querySelectorAll('.co').length, 0) }));

  await go('home'); await p.evaluate(() => localStorage.setItem('tp-open-at', String(Date.now())));
  await go('study');
  const syms = await p.$$eval('symbol', s => s.map(x => x.id).sort().join()); if (syms !== 'enso,p-bB,p-bK,p-bN,p-bP,p-bQ,p-bR,p-wB,p-wK,p-wN,p-wP,p-wQ,p-wR') errs.push('symbols ' + syms);
  if (await p.$$eval('symbol', s => s.some(x => !x.querySelector('path,circle,g')))) errs.push('an empty piece symbol');
  if ((await coords('#m0')).n) errs.push('mini board has coordinates');

  // white: a–h along the bottom, 8–1 down the left; black: h–a and 1–8
  const fin = require('../src/finish-data.js').FINISH, w = fin.findIndex(d => d.side === 'w'), bl = fin.findIndex(d => d.side === 'b');
  await go('fin-' + fin[w].idea); for (let i = 0; i < fin.filter(d => d.idea === fin[w].idea).indexOf(fin[w]); i++) await clickHidden('#fn');
  let c = await coords('#fb'); if (c.f !== 'abcdefgh' || c.r !== '87654321' || c.n !== 16) errs.push('white coordinates ' + JSON.stringify(c));
  await go('fin-' + fin[bl].idea); for (let i = 0; i < fin.filter(d => d.idea === fin[bl].idea).indexOf(fin[bl]); i++) await clickHidden('#fn');
  c = await coords('#fb'); if (c.f !== 'hgfedcba' || c.r !== '12345678') errs.push('black coordinates ' + JSON.stringify(c));
  const uses = await p.$$eval('#fb .pc use', u => u.map(x => x.getAttribute('href'))); if (!uses.length || uses.some(h => !/^#p-[wb][KQRBNP]$/.test(h))) errs.push('piece refs ' + uses);
  const lab = await p.$$eval('#fb .sq', s => s.filter(x => x.querySelector('.pc')).map(x => x.getAttribute('aria-label'))); if (lab.some(l => !/ (white|black) (king|queen|rook|bishop|knight|pawn)$/.test(l))) errs.push('square labels');
  // the corner labels are readable on a phone: at least 10px
  const fs = await p.$eval('#fb .co', e => parseFloat(getComputedStyle(e).fontSize)); if (fs < 10) errs.push('coordinate size ' + fs);
  await p.screenshot({ path: 'tests/shots/board-black.png' });

  // opening map, inside the app (reached from the library's "also" section)
  await go('library'); await p.click('a[href="#map"]'); await sl(150); const n = await p.$$eval('#mops .op', e => e.length);
  await p.click('#mb'); await sl(50); const nb = await p.$$eval('#mops .op', e => e.length);
  if (n + nb !== OMAP.ops.length) errs.push(`map lists ${n}+${nb} of ${OMAP.ops.length}`);
  for (const [i, o] of OMAP.ops.entries()) { await go('map-' + i);
    if (await p.$eval('#v-mapd h1', e => e.textContent) !== o.fam) errs.push('map title ' + i);
    for (const bd of await p.$$('#v-mapd .board')) { if ((await bd.$$('.pc')).length < 4) errs.push('map board ' + i); }
    const links = await p.$$eval('#v-mapd a.ol', a => a.map(x => x.getAttribute('href')));
    for (const h of links) { await go(h.slice(1)); const on = await p.$eval('.view.on', e => e.id); if (!['v-plan', 'v-libraryd'].includes(on)) errs.push(`map ${i} link ${h} opened ${on}`); }
    if (i === 0 && !links.some(h => h.startsWith('#plan-'))) errs.push('Queens Pawn map has no structure plan link'); }
  await go('map-0'); await p.screenshot({ path: 'tests/shots/map-detail.png', fullPage: true });
  const sw = await p.evaluate(() => document.documentElement.scrollWidth); if (sw > 390) errs.push('overflow ' + sw);
  console.log(errs.join('\n') || `no errors (boards, coordinates, map: ${OMAP.ops.length} openings)`); await b.close(); if (errs.length) process.exitCode = 1;
})();
