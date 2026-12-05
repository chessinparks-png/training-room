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
// Convert it: drills legal and on the right side; main move accepted, game move not; the ask has the right answer; every
// quoted run of 3+ moves in why/wrong/note is in a stored line (the threat line counts for the note); verdict words match;
// play-outs start where their goal makes sense (win >= +1.5, hold between -2.5 and +1.5) and their pictures are one line.
{const {CONV,CONV_IDEAS,CONV_PLAYS,CONV_GROUPS}=require('../src/conv-data.js'),T=require('./conv-text.js'),D=require('../analysis/convert_diag.json'),C=require('../analysis/conv_candidates.json');
 const c=s=>s.replace(/[+#]/g,''),id=x=>x.key.split('/').pop();let cb=0;const bad=(...a)=>{console.log('convert',...a);cb++;};
 const SAN=/^(?:[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8]|[a-h][1-8](?:=Q)?)[+#]?$/;
 const word=cp=>cp>=300?'winning':cp>=120?'clearly better':cp>=40?'a little better':cp>-40?'about level':cp>-120?'a little worse':cp>-300?'clearly worse':'losing';
 const runs=txt=>{let cur=[];const r=[];for(const w of txt.split(/(\s+|[,():;])/)){const x=w.replace(/\.$/,'');if(SAN.test(x)){cur.push(c(x));if(w.endsWith('.')){r.push(cur);cur=[];}}else if(!/^\s+$/.test(w)&&w!==''){r.push(cur);cur=[];}}r.push(cur);return r.filter(r=>r.length>=3);};
 const src=d=>d.idea==='hold'?D.errors.find(e=>id(e)===d.key):d.idea==='push'?C.pushes.find(p=>id(p)===d.key):C.slips.find(s=>id(s)===d.key&&s.kind===(d.played?'yes':'no'));
 const texts={...T.HOLD,...T.YES,...T.NO,...T.PUSH};
 for(const d of CONV){const g=new Game(d.fen),legal=g.moves().map(m=>c(m.san)),p=src(d),t=texts[d.key];
  if(!p||!t){bad(d.key,'no source or text');continue;}
  if(g.turn!==d.side)bad(d.id,'side mismatch');if(!CONV_IDEAS[d.idea])bad(d.id,'unknown idea');
  for(const x of [d.m,...d.eq,...(d.played?[d.played]:[])])if(!legal.includes(c(x)))bad(d.id,'not legal:',x);
  if(!p.accept.map(c).includes(c(d.m)))bad(d.id,'main move not in the checked set');
  if(d.played&&[d.m,...d.eq].map(c).includes(c(d.played)))bad(d.id,'game move is accepted');
  if(!/^https:\/\/www\.chess\.com\/game\//.test(d.link))bad(d.id,'bad link');if(!d.say||!d.why||!d.hint||!d.wrong)bad(d.id,'missing text');
  if(d.ask){if(d.ask.opts[d.ask.right]!==d.ask.note.split('.')[0])bad(d.id,'ask note does not open with the right answer');
   if(d.idea==='slip'&&(d.ask.right===0)!==!!d.played)bad(d.id,'yes/no does not match the kind of position');
   if(d.idea==='push'&&d.ask.opts[d.ask.right].toLowerCase()!==p.answer)bad(d.id,'push/hold answer does not match');}
  if(d.lastMove){const pg=new Game(p.prevFen),m=pg.moves().find(x=>c(x.san)===c(p.last));if(!m||m.from!==d.lastMove[0]||m.to!==d.lastMove[1])bad(d.id,'last move highlight');pg.move(p.last);if(pg.fen().split(' ').slice(0,4).join(' ')!==d.fen.split(' ').slice(0,4).join(' '))bad(d.id,'last move does not lead to the position');}
  const lines=[p.bestLine||[],p.played?[p.played,...(p.replyLine||[])]:[],...(p.lines||[]).map(l=>l.line),...(p.now?[p.now.line]:[])].map(l=>' '+l.map(c).join(' ')+' ');
  for(const txt of [t.why,t.wrong,t.note||''])for(const r of runs(txt))if(!lines.some(l=>l.includes(' '+r.join(' ')+' ')))bad(d.key,'quoted line not in the checked lines:',r.join(' '));
  const vb=(t.why.match(/Stockfish: (?:still )?([a-z ]+?)(?:\.|,| but)/)||[])[1],vp=(t.wrong.match(/Stockfish: (?:still |only )?([a-z ]+?)(?:\.|,| but)/)||[])[1];
  if(!vb)bad(d.key,'why has no verdict');else if(vb!==word(p.bestCp))bad(d.key,'why says',vb,'but eval is',p.bestCp,word(p.bestCp));
  if(d.played){if(!vp)bad(d.key,'wrong has no verdict');else if(vp!==word(p.playedCp))bad(d.key,'wrong says',vp,'but eval is',p.playedCp,word(p.playedCp));}
  else if(vp)bad(d.key,'a no-slip drill has no game mistake to give a verdict on');}
 for(const q of CONV_PLAYS){const g=new Game(q.fen);if(g.turn!==q.side)bad(q.id,'play-out side');if(!g.moves().length)bad(q.id,'play-out has no moves');
  if(q.tb){if((q.goal==='win')!==(q.tb==='W')||q.goal==='hold'&&q.tb!=='D')bad(q.id,'tablebase result does not fit the goal');}
  else if(q.goal==='win'?q.cp<150:(q.cp<-250||q.cp>=150))bad(q.id,'eval',q.cp,'does not fit the goal',q.goal);
  if(!q.picture||/\n/.test(q.picture)||q.picture.length>140)bad(q.id,'picture must be one short line');}
 for(const G0 of CONV_GROUPS)for(const [h] of G0.links)if(!/^(po-(close|hold|after)|cv-(hold|slip|push)|rm-trade)$/.test(h))bad('group link',h);
 {let dup=0;for(const p of [...C.slips,...C.pushes]){const s=(p.lines||[]).map(l=>l.san);if(new Set(s).size<s.length)dup++;}if(dup)bad(dup,'candidates repeat a top-3 move');}
 console.log('convert drills',CONV.length,'play-outs',CONV_PLAYS.length,'bad',cb);if(cb)process.exitCode=1;}
// Picture lines: the material named before the colon must match the board (scripts/material.js), and the checker itself
// must still catch wrong claims. Solution lines: every drill's line is legal from its position and starts with its move.
{const {check}=require('./material.js'),{CONV_PLAYS}=require('../src/conv-data.js');let mb=0;
 for(const q of CONV_PLAYS){const r=check(q.picture,q.fen,q.side);for(const e of r.errs){console.log('picture',q.id,e,'|',q.picture);mb++;}}
 const f=CONV_PLAYS.find(q=>/^A knight for a pawn:/.test(q.picture));
 for(const t of ['A knight for two pawns: x','A bishop for a pawn: x','A pawn down: x','The exchange up: x','A knight for a pawn, a bishop more: x'])if(!check(t,f.fen,f.side).errs.length){console.log('material check missed:',t);mb++;}
 const sets={fin:require('../src/finish-data.js').FINISH,tac:require('../src/tactics-data.js').TACTICS,qp:require('../src/qp-data.js').QP,rm:require('../src/rm-data.js').RM,cv:require('../src/conv-data.js').CONV};
 const c=s=>s.replace(/[+#]/g,'');let lb=0,ln=0;
 for(const [k,D] of Object.entries(sets))for(const d of D){if(!d.line||!d.line.length){console.log(k,d.id,'no solution line');lb++;continue;}ln++;
  if(c(d.line[0])!==c(d.m)){console.log(k,d.id,'line starts',d.line[0],'not',d.m);lb++;}
  const g=new Game(d.fen);for(const x of d.line){const m=g.moves().find(y=>c(y.san)===c(x));if(!m){console.log(k,d.id,'line not legal at',x);lb++;break;}g.move(m);}}
 console.log('picture material bad',mb,'solution lines',ln,'bad',lb);if(mb||lb)process.exitCode=1;}
// Pawn endings (src/kp-data.js): drills legal and on the right side; a pattern drill's move is the tablebase's only move
// that keeps the result (8-piece breakthroughs: Stockfish 3 s at search time); a game drill's move is in the checked set
// and my game move is not; every teaching and solution line is tablebase-best for the side that keeps its result (offline:
// analysis/kp_tb_cache.json); every quoted run of 3+ moves is in a stored line; every verdict word matches.
{const {KP,KP_IDEAS}=require('../src/kp-data.js'),K=require('./kp-lib.js'),P=require('../analysis/kp_patterns.json').positions,G=require('../analysis/kp_games.json'),T=require('./kp-text.js');
 const c=s=>s.replace(/[+#]/g,''),id=k=>k.split('/').pop();let kb=0;const bad=(...a)=>{console.log('pawn endings',...a);kb++;};
 const SAN=/^(?:[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8]|[a-h][1-8](?:=Q)?)[+#]?$/,n={W:'win',D:'draw',L:'loss'};
 const word=cp=>cp>=300?'winning':cp>=120?'clearly better':cp>=40?'a little better':cp>-40?'about level':cp>-120?'a little worse':cp>-300?'clearly worse':'losing';
 const runs=txt=>{let cur=[];const r=[];for(const w of txt.split(/(\s+|[,():;])/)){const x=w.replace(/\.$/,'');if(SAN.test(x)){cur.push(c(x));if(w.endsWith('.')){r.push(cur);cur=[];}}else if(!/^\s+$/.test(w)&&w!==''){r.push(cur);cur=[];}}r.push(cur);return r.filter(r=>r.length>=3);};
 const inLines=(k,txt,L)=>{const ls=L.filter(Boolean).map(l=>' '+l.map(c).join(' ')+' ');for(const r of runs(txt))if(!ls.some(l=>l.includes(' '+r.join(' ')+' ')))bad(k,'quoted line not in the checked lines:',r.join(' '));};
 const sf=(t,re)=>(t.match(new RegExp(re+' ([a-z ]+?)(?:\\.|,| but)'))||[])[1];
 const tbLine=(k,fen,line,side)=>{const g=new Game(fen);for(const s of line){const f=g.fen(),m=g.moves().find(x=>c(x.san)===c(s));if(!m){bad(k,'line not legal at',s);return;}
   if(f.split(' ')[0].replace(/[^a-z]/gi,'').length<=7){const t=K.tb(f,true);if(!t){bad(k,'no cached tablebase answer for',f);return;}const mv=t.moves.find(x=>c(x.san)===c(s));if(!mv||mv.res!==K.best(t)[0].res){bad(k,'line move is not tablebase-best:',s);return;}}g.move(m);}};
 for(const [k,I] of Object.entries(KP_IDEAS)){if(!I.name||!I.mantra||!I.look||!I.steps.length)bad(k,'idea text missing');
  for(const [i,M] of I.models.entries()){tbLine(k+' model '+i,M.fen,M.line,M.side);if(new Game(M.fen).turn!==M.side)bad(k,'model side');inLines(k+' model '+i,M.say,[M.line]);}}
 for(const d of KP){const g=new Game(d.fen),legal=g.moves().map(m=>c(m.san));if(g.turn!==d.side)bad(d.id,'side mismatch');if(!KP_IDEAS[d.idea])bad(d.id,'unknown idea');
  for(const x of [d.m,...d.eq,...(d.played?[d.played]:[]),...(d.alt||[])])if(!legal.includes(c(x)))bad(d.id,'not legal:',x);
  if(c(d.line[0])!==c(d.m))bad(d.id,'line does not start with the move');tbLine(d.id,d.fen,d.line,d.side);
  if(!d.say||!d.why||!d.hint||!d.wrong)bad(d.id,'missing text');if(c(d.say.split('.')[0])!==c(d.m))bad(d.id,'say does not open with the move');
  if(d.composed){const p=P.find(x=>x.fen===d.fen);if(!p){bad(d.id,'not a searched position');continue;}
   if(d.link)bad(d.id,'composed drill with a game link');
   if(p.check==='tablebase'){const t=K.tb(d.fen,true),b=t&&K.best(t);if(!b||b.length!==1||c(b[0].san)!==c(d.m))bad(d.id,'not the one tablebase move');if(!d.why.includes('Tablebase: '+n[p.res]))bad(d.id,'why should say Tablebase:',n[p.res]);}
   inLines(d.id,d.why,[p.line,d.line]);inLines(d.id,d.wrong,[p.line]);continue;}
  const p=[...G.trades,...G.pawn].find(x=>x.key===d.key);if(!p){bad(d.id,'not in kp_games.json');continue;}
  if(!/^https:\/\/www\.chess\.com\/game\//.test(d.link))bad(d.id,'bad link');
  if(!p.accept.map(c).includes(c(d.m)))bad(d.id,'main move not in the checked set');if(d.played&&[d.m,...d.eq].map(c).includes(c(d.played)))bad(d.id,'game move is accepted');
  const L=[...(p.lines||[]).map(l=>l.line),p.trade&&p.trade.line,p.keep&&p.keep.line,p.playedLine];inLines(d.id,d.why,L);inLines(d.id,d.wrong,L);
  if(p.kind==='trade'){const A=p[p.answer],O=p[p.answer==='trade'?'keep':'trade'];if(d.decide!==p.answer)bad(d.id,'decide does not match');
   if(p.check==='tablebase'){if(!d.why.includes('Tablebase: '+n[A.tb]))bad(d.id,'why should say Tablebase:',n[A.tb]);if(!d.wrong.includes('Tablebase: '+n[O.tb]))bad(d.id,'wrong should say Tablebase:',n[O.tb]);}
   else{if(sf(d.why,'Stockfish:')!==word(A.cp))bad(d.id,'why says',sf(d.why,'Stockfish:'),'but the better choice is',word(A.cp));if(sf(d.wrong,'Stockfish:')!==word(O.cp))bad(d.id,'wrong says',sf(d.wrong,'Stockfish:'),'but the other choice is',word(O.cp));}
   if(!d.ends||d.ends.tradeSays!==(p.check==='tablebase'?n[p.trade.tb]:word(p.trade.cp))||d.ends.keepSays!==(p.check==='tablebase'?n[p.keep.tb]:word(p.keep.cp)))bad(d.id,'ending verdicts');
   if(/You found (this|it)/.test(d.why)!==!!p.gameRight)bad(d.id,'"You found this" does not match the game');continue;}
  if(!p.error)bad(d.id,'not an error');
  if(p.check==='tablebase'){if(!d.why.includes('Tablebase: '+n[p.best]))bad(d.id,'why should say Tablebase:',n[p.best]);if(!d.wrong.includes('Tablebase: '+n[p.playedRes]))bad(d.id,'wrong should say Tablebase:',n[p.playedRes]);}
  else{const l=p.lines.find(x=>c(x.san)===c(d.m));if(sf(d.why,'Stockfish:')!==word(l.cp))bad(d.id,'why says',sf(d.why,'Stockfish:'),'but eval is',word(l.cp));if(sf(d.wrong,'Stockfish:')!==word(p.playedCp))bad(d.id,'wrong says',sf(d.wrong,'Stockfish:'),'but eval is',word(p.playedCp));}}
 console.log('pawn endings drills',KP.length,'ideas',Object.keys(KP_IDEAS).length,'bad',kb);if(kb)process.exitCode=1;}
