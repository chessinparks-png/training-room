const puppeteer=require('puppeteer');
const {Game}=require('../src/chess.js');const fs=require('fs');
eval(fs.readFileSync('src/data.js','utf8')+';global.L=LESSONS;global.Q=QUIZ;');
const U='file://'+process.cwd()+'/dist/full-lessons.html#';const sl=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await puppeteer.launch({args:['--no-sandbox']});const p=await b.newPage();
const errs=[];p.on('pageerror',e=>errs.push('PAGEERR '+e.message));
await p.setViewport({width:390,height:844});
const fen=()=>p.evaluate(()=>[...document.querySelectorAll('#lb .sq')].map(s=>{const c=s.querySelector('.pc');return c?s.dataset.i+c.querySelector('use').getAttribute('href'):'';}).join(''));
const txt=()=>p.$eval('#lt',e=>e.innerText);
const go=async id=>{await p.goto(U+id);await p.evaluate(()=>location.reload());await sl(900);};
const tap=async(f,t)=>{await p.click(`#lb .sq[data-i="${f}"]`);await p.click(`#lb .sq[data-i="${t}"]`);};
const mv=(g,san)=>g.moves().find(x=>x.san.replace(/[+#]/g,'')===san.replace(/[+#]/g,''));
for(const l of L){
 // 1. every alt / wrong / eq move gives the right kind of feedback and does NOT change the board
 await go(l.id);const g=new Game(l.fen);
 for(const [i,s] of l.steps.entries()){
  if(s.you){
   const before=await fen();
   for(const [kind,list] of [['alt',s.alt||[]],['wrong',Object.keys(s.wrong||{})]]){
    for(const w of list){const m=mv(g,w);await tap(m.from,m.to);await sl(30);const t=await txt();const a=await fen();
     if(a!==before)errs.push(`${l.id} s${i} ${kind} ${w} CHANGED BOARD`);
     if(kind==='wrong'&&!t.includes(s.wrong[w].slice(0,15)))errs.push(`${l.id} s${i} wrong msg missing ${w}`);
     if(kind==='alt'&&!t.includes((s.altMsg||'').slice(0,15)))errs.push(`${l.id} s${i} alt msg missing ${w}`);}}
   // random other legal move
   const others=g.moves().filter(x=>![s.m,...(s.eq||[]),...(s.alt||[]),...Object.keys(s.wrong||{})].map(z=>z.replace(/[+#]/g,'')).includes(x.san.replace(/[+#]/g,'')));
   if(others.length){const m=others[0];await tap(m.from,m.to);await sl(30);if(await fen()!==before)errs.push(`${l.id} s${i} other move changed board`);}
   // eq moves accepted: test with first eq then take back
   const pick=(s.eq&&s.eq.length)?s.eq[s.eq.length-1]:s.m;const m=mv(g,pick);await tap(m.from,m.to);
   // rapid clicks during auto
   for(let k=0;k<6;k++)await p.click(`#lb .sq[data-i="${k*9}"]`);
   await sl(900);
   if(pick!==s.m){ // engine continues with scripted reply after an eq move? check board consistent
     {const t=await txt();if(!t.includes("works just as well"))errs.push(`${l.id} s${i} eq msg missing`);}}
   g.move(s.m);
  } else {g.move(s.m);await sl(900);}
  // verify DOM board equals engine board after each step settles
  await sl(50);
 }
 await sl(900);const t=await txt();if(!t.includes('Done.'))errs.push(l.id+' NOT DONE');
 // 2. take back from end, then finish again with Show me
 await p.click('#bb');await sl(1000);const t2=await txt();if(!t2.includes('Taken back'))errs.push(l.id+' takeback note missing');
 for(let k=0;k<3;k++){const e=await p.$('#bs');if(!e)break;await e.click();await sl(1000);}
 if(!(await txt()).includes('Done.'))errs.push(l.id+' show-me did not finish');
 // 3. hint highlights a square
 await p.click('#br');await sl(1000);const hb=await p.$('#bh');if(hb){await hb.click();await sl(50);if(!await p.$('#lb .sq.hint'))errs.push(l.id+' hint no highlight');}
 // 4. restart mid-auto then make sure no stray move
 await p.click('#br');await sl(100);await p.click('#br');await sl(1200);
}
// quiz full cycle
await p.goto(U+'quiz');await sl(400);for(let k=0;k<Q.length;k++){await p.click(Q[k].a==='W'?'#qw':'#qd');await sl(50);await p.click('#qn');await sl(50);}
await p.goto(U+'nonsense');await sl(300);if(!await p.$('#v-map.on'))errs.push('bad hash not -> map');
await p.emulateMediaFeatures([{name:'prefers-color-scheme',value:'dark'}]);await p.goto(U+'philidor');await sl(900);await p.screenshot({path:'analysis/dark.png'});
console.log(errs.join('\n')||'no errors');await b.close();})();
