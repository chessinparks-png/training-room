const puppeteer=require('puppeteer');const {Game}=require('../src/chess.js');const fs=require('fs');
eval(fs.readFileSync('src/data.js','utf8')+fs.readFileSync('src/zen-data.js','utf8')+';global.Z=ZEN;global.P=PICS;');
const U='file://'+process.cwd()+'/dist/two-pictures.html#';const sl=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await puppeteer.launch({args:['--no-sandbox']});const p=await b.newPage();
const errs=[];p.on('pageerror',e=>errs.push('PAGEERR '+e.message));await p.setViewport({width:390,height:844,deviceScaleFactor:2});
const pcs=()=>p.evaluate(()=>[...document.querySelectorAll('#lb .sq')].map(s=>{const c=s.querySelector('.pc');return c?s.dataset.i+c.querySelector('use').getAttribute('href'):''}).join(''));
const say=()=>p.$eval('#say',e=>e.textContent);
const go=async h=>{await p.goto('about:blank');await p.goto(U+h);await sl(500);};
const tap=async(f,t)=>{await p.click(`#lb .sq[data-i="${f}"]`);await p.click(`#lb .sq[data-i="${t}"]`);};
const mv=(g,san)=>g.moves().find(x=>x.san.replace(/[+#]/g,'')===san.replace(/[+#]/g,''));
await go('home');await p.evaluate(()=>localStorage.setItem('tp-open-at',String(Date.now())));await p.screenshot({path:'analysis/z-home.png'});
for(const fastMode of [false,true]){
for(const z of Z){await go(z.id);if(fastMode){await p.click('#bf');await sl(100);}
 const g=new Game(z.fen);
 for(const [i,s] of z.steps.entries()){
  if(!s.you){await sl(fastMode?500:1000);g.move(s.m);continue;}
  const before=await pcs();
  if(!fastMode){for(const w of [...(s.alt||[]).slice(0,2),...Object.keys(s.wrong||{})]){const m=mv(g,w);await tap(m.from,m.to);await sl(20);
    if(await pcs()!==before)errs.push(`${z.id} s${i} ${w} changed board`);const t=await say();if(!/not that one|works too/.test(t))errs.push(`${z.id} s${i} ${w} msg: ${t}`);}
   if(i===0){await p.click('#bw');await sl(30);const d=await p.$eval('#deep',e=>e.className+e.textContent.slice(0,20));if(!/on/.test(d))errs.push(z.id+' why not shown');await p.screenshot({path:`tests/shots/z-${z.id}-wrong.png`});}}
  const pick=(s.eq&&s.eq.length&&!fastMode)?s.eq[0]:s.m;const m=mv(g,pick);await tap(m.from,m.to);await sl(30);
  if(pick!==s.m&&!(await say()).includes('works too'))errs.push(z.id+' eq msg');
  g.move(s.m);}
 await sl(1100);const t=await say();if(!(fastMode?/done in/:/done\./).test(t))errs.push(`${z.id} fast=${fastMode} end: ${t}`);
 const dom=await pcs();
 if(!fastMode){await p.screenshot({path:`tests/shots/z-${z.id}.png`});
  await p.click('#bb');await sl(1000);for(let k=0;k<4;k++){const v=await p.$eval('#bs',e=>e.style.display);if(v==='none')break;await p.click('#bs');await sl(1100);}
  if(!/done\./.test(await say()))errs.push(z.id+' back+show failed: '+await say());}
 else await p.screenshot({path:`tests/shots/z-${z.id}-fast.png`});
}}
await go('which');for(let k=0;k<P.length;k++){await p.click(P[k].a==='win'?'#ww':'#wh');await sl(30);const t=await p.$eval('#wsay',e=>e.textContent);if(!t.startsWith('yes'))errs.push('which '+k+' '+t);if(k===0)await p.screenshot({path:'analysis/z-which.png'});await p.click('#wn2');await sl(30);}
await go('games');await p.screenshot({path:'analysis/z-games.png',fullPage:true});
await p.emulateMediaFeatures([{name:'prefers-color-scheme',value:'dark'}]);await go('home');await p.screenshot({path:'analysis/z-home-dark.png'});
const w=await p.evaluate(()=>document.documentElement.scrollWidth);if(w>390)errs.push('overflow '+w);
console.log(errs.join('\n')||'no errors');await b.close();})();
