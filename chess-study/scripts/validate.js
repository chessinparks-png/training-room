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
