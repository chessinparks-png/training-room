// say = the one line shown. why = the longer reason, behind "why?". Lines checked against the Lichess tablebase.
const NOT = {}; // filled from old data below
const ZEN = [
 {id:'philidor',name:'Philidor',side:'b',goal:'hold',mantra:'Third rank. Then behind.',
  say:'You\'re defending. Your king is already in front. Keep it there.',
  steps:[
   {m:'Ra6',you:1,say:'Rook to the third rank. His king can\'t come in.'},
   {m:'Rh7',say:'He waits.'},
   {m:'Rb6',you:1,eq:['Rg6'],say:'You wait too. Stay on that rank.'},
   {m:'e6',say:'Pawn steps up. Now his king has no roof.'},
   {m:'Rb1',you:1,eq:['Rb2','Rb3','Rb4'],say:'Drop the rook all the way back.'},
   {m:'Kd6',say:'His king comes in. Mate on h8 is the threat.'},
   {m:'Rd1+',you:1,eq:['Rb6+'],say:'Check him from behind.'},
   {m:'Ke5',say:'He backs off.'},
   {m:'Re1+',you:1,say:'Keep checking. Nowhere to hide.'},
   {m:'Kd5',say:'Back again.'},
   {m:'Rd1+',you:1,say:'And again. That\'s the draw.'}]},
 {id:'passive',name:'Back rank',side:'w',goal:'win',mantra:'Rooks don\'t babysit.',
  say:'Same ending. This time the defender\'s rook goes home.',
  steps:[
   {m:'Rb8',say:'He hides the rook on the back rank.'},
   {m:'Rh8#',you:1,say:'Mate. A rook that guards isn\'t defending anything.'}]},
 {id:'lucena',name:'Lucena',side:'w',goal:'win',mantra:'Cut off. Bridge. Walk.',
  say:'You\'re attacking. Your king walks the pawn home. Theirs is cut off.',
  steps:[
   {m:'Rf1+',you:1,say:'Push his king one more file away.'},
   {m:'Kg7',say:'He steps aside.'},
   {m:'Rf4',you:1,say:'Bridge time. Rook to the fourth.'},
   {m:'Rc1',say:'He waits.'},
   {m:'Ke7',you:1,say:'Now walk out.'},
   {m:'Re1+',say:'Check.'},
   {m:'Kd6',you:1,say:'Step toward your rook. Stay next to the pawn.'},
   {m:'Rd1+',say:'Check.'},
   {m:'Ke6',you:1,say:'Zig.'},
   {m:'Re1+',say:'Check.'},
   {m:'Kd5',you:1,say:'Zag. Now you\'re next to d4.'},
   {m:'Rd1+',say:'Last check.'},
   {m:'Rd4',you:1,say:'Close the bridge. The pawn queens.'}]},
 {id:'shortside',name:'Short side',side:'b',goal:'hold',mantra:'King short. Rook long.',
  say:'You\'re defending. Mate is coming on h8, so your king has to pick a side.',
  steps:[
   {m:'Kf8',you:1,say:'King goes short.'},
   {m:'Rh8+',say:'He pushes.'},
   {m:'Kg7',you:1,say:'Only move.'},
   {m:'Rd8',say:'He gets ready to march.'},
   {m:'Ra6+',you:1,say:'Rook goes long. Check from far away.'}]}
];
// merge the checked alternatives, wrong-move notes and longer "why" text from the full lessons
for(const z of ZEN){const full=LESSONS.find(l=>l.id===z.id);z.fen=full.fen;z.rules=full.rules;
 z.steps.forEach((s,i)=>{const f=full.steps[i];if(f.m!==s.m)throw new Error('mismatch '+z.id+i);s.why=f.why;s.alt=f.alt;s.wrong=f.wrong;s.hint=f.hint;if(!s.eq&&f.eq)s.eq=f.eq;});}

const PICS = [
 {fen:'4k3/7R/r7/3KP3/8/8/8/8 b - - 0 1',to:'b',a:'hold',pic:'Philidor',say:'King in front, rook on the third rank. He can\'t come in.'},
 {fen:'3K4/3P2k1/8/8/8/8/2r5/5R2 w - - 0 1',to:'w',a:'win',pic:'Lucena',say:'His king is cut off. Rook to the fourth, then walk.'},
 {fen:'5k2/7R/4K3/4P3/8/8/8/r7 w - - 0 1',to:'w',a:'hold',pic:'Short side',say:'King short, rook long. The checks from a6 hold.'},
 {fen:'3k4/7R/4K3/4P3/8/8/8/r7 w - - 0 1',to:'w',a:'win',pic:'Wrong side',say:'His king went long. After Rh8+ Kc7 Ke7, it blocks its own rook.'},
 {fen:'r3k3/7R/8/3KP3/8/8/8/8 w - - 0 1',to:'w',a:'win',pic:'Back rank',say:'The rook went home. Rh8+ and it falls.'},
 {fen:'4k3/7R/3KP3/8/8/8/8/1r6 b - - 0 1',to:'b',a:'hold',pic:'Philidor, last chance',say:'Only a check holds: Rd1+ or Rb6+. Anything else loses.'}
];
