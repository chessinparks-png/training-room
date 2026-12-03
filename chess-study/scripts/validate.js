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
for(const [name,FINISH,FINISH_IDEAS] of [['finish',require('../src/finish-data.js').FINISH,require('../src/finish-data.js').FINISH_IDEAS],['tactics',require('../src/tactics-data.js').TACTICS,require('../src/tactics-data.js').TACTIC_IDEAS],['queens pawn',require('../src/qp-data.js').QP,require('../src/qp-data.js').QP_PLANS],['rook + minor',require('../src/rm-data.js').RM,require('../src/rm-data.js').RM_PLANS]]){let fb=0;const c=s=>s.replace(/[+#]/g,'');
 for(const d of FINISH){const g=new Game(d.fen);const legal=g.moves().map(m=>c(m.san));
  if(g.turn!==d.side){console.log(d.id,'side mismatch');fb++;}
  for(const x of [d.m,...d.eq,d.played])if(!legal.includes(c(x))){console.log(d.id,'not legal:',x);fb++;}
  if([d.m,...d.eq].map(c).includes(c(d.played))){console.log(d.id,'played move is accepted');fb++;}
  if(!FINISH_IDEAS[d.idea]){console.log(d.id,'unknown idea',d.idea);fb++;}
  if(!/^https:\/\/www\.chess\.com\/game\//.test(d.link)){console.log(d.id,'bad link');fb++;}
  if(!d.say||!d.why||!d.hint||!d.wrong){console.log(d.id,'missing text');fb++;}}
 console.log(name,'drills',FINISH.length,'bad',fb);if(fb)process.exitCode=1;}
// Hand-written drill text must match the checked lines: every quoted run of 3+ moves (not broken by commas or
// brackets) appears in order in one of the stored lines, and every Stockfish/tablebase verdict word matches the eval.
for(const [name,cand,tfile] of [['finish','../analysis/finish_candidates.json','./finish-text.js'],['queens pawn','../analysis/qp_candidates.json','./qp-text.js'],['rook + minor','../analysis/rm_candidates.json','./rm-text.js']]){const d=require(cand).positions;const {TEXT}=require(tfile);const c=s=>s.replace(/[+#]/g,'');let tb=0;
 const SAN=/^(?:[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8]|[a-h][1-8](?:=Q)?)[+#]?$/;
 const word=cp=>cp>=300?'winning':cp>=120?'clearly better':cp>=40?'a little better':cp>-40?'about level':cp>-120?'a little worse':cp>-300?'clearly worse':'losing';
 for(const [k,t] of Object.entries(TEXT)){if(!t.say)continue;const p=d.find(p=>p.key.endsWith(k));if(!p||!p.kept){console.log(k,'text for a position that is not kept');tb++;continue;}
  const lines=[p.bestLine,[p.played,...p.replyLine],...(p.lines||[]).map(l=>l.line)].map(l=>' '+l.map(c).join(' ')+' ');
  for(const txt of [t.why,t.wrong]){let cur=[];const runs=[];
   for(const w of txt.split(/(\s+|[,():;])/)){const x=w.replace(/\.$/,'');if(SAN.test(x)){cur.push(c(x));if(w.endsWith('.')){runs.push(cur);cur=[];}}else if(!/^\s+$/.test(w)&&w!==''){runs.push(cur);cur=[];}}
   runs.push(cur);for(const r of runs.filter(r=>r.length>=3))if(!lines.some(l=>l.includes(' '+r.join(' ')+' '))){console.log(k,'quoted line not in the checked lines:',r.join(' '));tb++;}}
  if(p.check==='tablebase'){const n={W:'win',D:'draw',L:'loss'};if(!t.why.includes('Tablebase: '+n[p.tbBest])&&!t.why.includes('tablebase')){console.log(k,'why missing tablebase verdict');tb++;}
   if(!t.wrong.includes(n[p.tbPlayed])){console.log(k,'wrong move verdict should be',n[p.tbPlayed]);tb++;}continue;}
  const vb=(t.why.match(/Stockfish: (?:still )?([a-z ]+?)(?:\.|,| but)/)||[])[1],vp=(t.wrong.match(/Stockfish: (?:still |only )?([a-z ]+?)(?:\.|,| but)/)||[])[1];
  if(vb&&vb!==word(p.bestCp)){console.log(k,'why says',vb,'but eval is',p.bestCp,word(p.bestCp));tb++;}
  if(vp&&vp!==word(p.playedCp)){console.log(k,'wrong says',vp,'but eval is',p.playedCp,word(p.playedCp));tb++;}}
 console.log(name+' text checks bad',tb);if(tb)process.exitCode=1;}
// Stored top-3 lines must start with three different moves (a stopped MultiPV search once repeated a move and hid a real one).
{let dup=0;for(const f of ['finish_candidates','qp_candidates','rm_candidates','rm_trades'])for(const p of require('../analysis/'+f+'.json').positions){const s=(p.lines||[]).map(l=>l.san);if(new Set(s).size<s.length){console.log(f,p.key,'top 3 repeats a move:',s.join(' '));dup++;}}
 console.log('top-3 duplicates',dup);if(dup)process.exitCode=1;}
// Rook + minor plan pages: the model line is legal from its position, matches the stored Stockfish line, and every quoted
// run of 3+ moves in the plan text is part of it; the verdict word matches the stored eval.
{const {RM_PLANS,RM}=require('../src/rm-data.js'),M=require('../analysis/rm_models.json');const {Game}=require('../src/chess.js');const c=s=>s.replace(/[+#]/g,'');let mb=0;
 const word=cp=>cp>=300?'winning':cp>=120?'clearly better':cp>=40?'a little better':cp>-40?'about level':cp>-120?'a little worse':cp>-300?'clearly worse':'losing';
 const SAN=/^(?:[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8]|[a-h][1-8](?:=Q)?)[+#]?$/;
 for(const [k,P] of Object.entries(RM_PLANS)){const m=P.model,st=M[k];const g=new Game(m.fen);if(g.turn!==m.side){console.log(k,'model side');mb++;}
  for(const x of m.line){const mv=g.moves().find(y=>c(y.san)===c(x));if(!mv){console.log(k,'model move not legal',x);mb++;break;}g.move(mv);}
  if(st.line.slice(0,m.line.length).join(' ')!==m.line.join(' ')){console.log(k,'model line differs from the stored one');mb++;}
  const L=' '+st.line.map(c).join(' ')+' ';let cur=[];const runs=[];
  for(const w of m.say.split(/(\s+|[,():;])/)){const x=w.replace(/\.$/,'');if(SAN.test(x)){cur.push(c(x));if(w.endsWith('.')){runs.push(cur);cur=[];}}else if(!/^\s+$/.test(w)&&w!==''){runs.push(cur);cur=[];}}
  runs.push(cur);for(const r of runs.filter(r=>r.length>=3))if(!L.includes(' '+r.join(' ')+' ')){console.log(k,'model quote not in the line:',r.join(' '));mb++;}
  const v=(m.say.match(/Stockfish: ([a-z ]+?)(?:\.|,| but)/)||[])[1];if(v&&v!==word(st.cp)){console.log(k,'model says',v,'but eval is',st.cp);mb++;}
  if(!RM.some(d=>d.idea===k&&d.trade)){console.log(k,'no when-to-trade drill');mb++;}}
 console.log('rook + minor plans bad',mb);if(mb)process.exitCode=1;}
// "Trade the rooks or keep them?" drills: every quoted run of 3+ moves is in the stored trade line, keep line or top 3;
// the why verdict matches the better choice, the wrong verdict the other one (tablebase: win/draw/loss words).
{const T=require('../analysis/rm_trades.json').positions,{TRADES}=require('./rm-text.js'),{RM}=require('../src/rm-data.js');const c=s=>s.replace(/[+#]/g,'');let tb=0;
 const SAN=/^(?:[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8]|[a-h][1-8](?:=Q)?)[+#]?$/;
 const word=cp=>cp>=300?'winning':cp>=120?'clearly better':cp>=40?'a little better':cp>-40?'about level':cp>-120?'a little worse':cp>-300?'clearly worse':'losing';
 for(const [k,t] of Object.entries(TRADES)){const p=T.find(x=>x.key.endsWith('/'+k));if(!p||!p.kept){console.log(k,'trade text for a position that is not kept');tb++;continue;}
  const A=p.answer==='trade'?p.trade:p.keep,O=p.answer==='trade'?p.keep:p.trade;
  const lines=[p.trade.line,p.keep.line,...p.lines.map(l=>l.line)].map(l=>' '+l.map(c).join(' ')+' ');
  for(const txt of [t.why,t.wrong]){let cur=[];const runs=[];
   for(const w of txt.split(/(\s+|[,():;])/)){const x=w.replace(/\.$/,'');if(SAN.test(x)){cur.push(c(x));if(w.endsWith('.')){runs.push(cur);cur=[];}}else if(!/^\s+$/.test(w)&&w!==''){runs.push(cur);cur=[];}}
   runs.push(cur);for(const r of runs.filter(r=>r.length>=3))if(!lines.some(l=>l.includes(' '+r.join(' ')+' '))){console.log(k,'quoted line not in the checked lines:',r.join(' '));tb++;}}
  if(p.check==='tablebase'){const n={W:'win',D:'draw',L:'loss'};if(!t.why.includes('Tablebase: '+n[A.tb])){console.log(k,'why should say Tablebase:',n[A.tb]);tb++;}if(!t.wrong.includes('Tablebase: '+n[O.tb])){console.log(k,'wrong should say Tablebase:',n[O.tb]);tb++;}continue;}
  const vb=(t.why.match(/Stockfish: ([a-z ]+?)(?:\.|,| but)/)||[])[1],vp=(t.wrong.match(/Stockfish: ([a-z ]+?)(?:\.|,| but)/)||[])[1];
  if(vb!==word(A.cp)){console.log(k,'why says',vb,'but the better choice is',A.cp,word(A.cp));tb++;}
  if(vp!==word(O.cp)){console.log(k,'wrong says',vp,'but the other choice is',O.cp,word(O.cp));tb++;}
  const d=RM.find(x=>x.key===k);if(!d||d.found!==!!p.gameRight||/You found this/.test(t.why)!==!!p.gameRight&&!/You found it/.test(t.why)){console.log(k,'"you found it" note does not match the game');tb++;}}
 console.log('rook trade text checks bad',tb);if(tb)process.exitCode=1;}
