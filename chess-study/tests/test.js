const puppeteer=require('puppeteer');
const {Game}=require('../src/chess.js');const fs=require('fs');
eval(fs.readFileSync('src/data.js','utf8')+';global.L=LESSONS;');
(async()=>{const b=await puppeteer.launch({args:['--no-sandbox']});const p=await b.newPage();
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.setViewport({width:390,height:844,deviceScaleFactor:2});
await p.goto('file://'+process.cwd()+'/dist/full-lessons.html#map');await new Promise(r=>setTimeout(r,800));
await p.screenshot({path:'analysis/s-map.png'});
for(const l of L){await p.goto('file://'+process.cwd()+'/dist/full-lessons.html#'+l.id);await p.evaluate(()=>location.reload());await new Promise(r=>setTimeout(r,900));
 const g=new Game(l.fen);
 for(const [i,s] of l.steps.entries()){const m=g.moves().find(x=>x.san.replace(/[+#]/g,'')===s.m.replace(/[+#]/g,''));
  if(s.you){
   // try a wrong move first on step 0
   if(i===l.steps.findIndex(x=>x.you)&&s.wrong&&Object.keys(s.wrong).length){const wm=g.moves().find(x=>x.san.replace(/[+#]/g,'')===Object.keys(s.wrong)[0].replace(/[+#]/g,''));
     await p.click(`.sq[data-i="${wm.from}"]`);await p.click(`.sq[data-i="${wm.to}"]`);const t=await p.$eval('#lt',e=>e.innerText);if(!/\?/.test(t))errs.push(l.id+' wrong msg missing');await p.screenshot({path:`tests/shots/s-${l.id}-wrong.png`});}
   await p.click(`.sq[data-i="${m.from}"]`);await p.click(`.sq[data-i="${m.to}"]`);await new Promise(r=>setTimeout(r,80));
  } else await new Promise(r=>setTimeout(r,800));
  g.move(s.m);}
 await new Promise(r=>setTimeout(r,900));
 const t=await p.$eval('#lt',e=>e.innerText);if(!t.includes('Done.'))errs.push(l.id+' not done: '+t.slice(0,200));
 await p.screenshot({path:`tests/shots/s-${l.id}.png`,fullPage:true});
}
// take back test
await p.goto('file://'+process.cwd()+'/dist/full-lessons.html#quiz');await new Promise(r=>setTimeout(r,500));await p.click('#qd');await p.screenshot({path:'analysis/s-quiz.png'});
await p.goto('file://'+process.cwd()+'/dist/full-lessons.html#games');await new Promise(r=>setTimeout(r,500));await p.screenshot({path:'analysis/s-games.png',fullPage:true});
await p.setViewport({width:1200,height:850});await p.goto('file://'+process.cwd()+'/dist/full-lessons.html#lucena');await p.evaluate(()=>location.reload());await new Promise(r=>setTimeout(r,700));await p.screenshot({path:'analysis/s-desk.png'});
const w=await p.evaluate(()=>document.documentElement.scrollWidth);console.log('scrollW',w);
console.log('errors',errs);await b.close();})();
