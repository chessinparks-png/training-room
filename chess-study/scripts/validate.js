const {Game}=require('../src/chess.js');const fs=require('fs');
eval(fs.readFileSync('src/data.js','utf8')+';global.L=LESSONS;global.Q=QUIZ;');
let bad=0;
for(const l of L){const g=new Game(l.fen);
 for(const [i,s] of l.steps.entries()){const legal=g.moves().map(m=>m.san.replace(/[+#]/g,''));const chk=x=>{if(!legal.includes(x.replace(/[+#]/g,''))){console.log(l.id,i,'not legal:',x);bad++;}};
  [s.m,...(s.eq||[]),...(s.alt||[]),...Object.keys(s.wrong||{})].forEach(chk);
  const mv=g.moves().find(m=>m.san.replace(/[+#]/g,'')===s.m.replace(/[+#]/g,''));if(mv&&mv.san!==s.m){console.log(l.id,i,'SAN mismatch',s.m,mv.san);}
  if(s.you&&(g.turn!==l.side)){console.log(l.id,i,'turn mismatch');bad++;}
  g.move(s.m);}
 console.log(l.id,'ok end',g.fen());}
for(const q of Q){new Game(q.fen);}
console.log('bad',bad);
// Finish it drills: position legal, side to move right, main/eq/played moves legal, my game move never accepted.
{const {FINISH,FINISH_IDEAS}=require('../src/finish-data.js');let fb=0;const c=s=>s.replace(/[+#]/g,'');
 for(const d of FINISH){const g=new Game(d.fen);const legal=g.moves().map(m=>c(m.san));
  if(g.turn!==d.side){console.log(d.id,'side mismatch');fb++;}
  for(const x of [d.m,...d.eq,d.played])if(!legal.includes(c(x))){console.log(d.id,'not legal:',x);fb++;}
  if([d.m,...d.eq].map(c).includes(c(d.played))){console.log(d.id,'played move is accepted');fb++;}
  if(!FINISH_IDEAS[d.idea]){console.log(d.id,'unknown idea',d.idea);fb++;}
  if(!/^https:\/\/www\.chess\.com\/game\//.test(d.link)){console.log(d.id,'bad link');fb++;}
  if(!d.say||!d.why||!d.hint||!d.wrong){console.log(d.id,'missing text');fb++;}}
 console.log('finish drills',FINISH.length,'bad',fb);if(fb)process.exitCode=1;}
