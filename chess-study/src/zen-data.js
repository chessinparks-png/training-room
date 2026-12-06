// say = the one line shown. why = the longer reason, behind "why?". Lines checked against the Lichess tablebase.
const NOT = {}; // filled from old data below
const ZEN = [
 {id:'philidor',name:'philidor',side:'b',goal:'hold',mantra:'third rank. then behind.',
  say:'you\'re defending. your king is already in front. keep it there.',
  steps:[
   {m:'Ra6',you:1,say:'rook to the third rank. his king can\'t come in.'},
   {m:'Rh7',say:'he waits.'},
   {m:'Rb6',you:1,eq:['Rg6'],say:'you wait too. stay on that rank.'},
   {m:'e6',say:'pawn steps up. now his king has no roof.'},
   {m:'Rb1',you:1,eq:['Rb2','Rb3','Rb4'],say:'drop the rook all the way back.'},
   {m:'Kd6',say:'his king comes in. mate on h8 is the threat.'},
   {m:'Rd1+',you:1,eq:['Rb6+'],say:'check him from behind.'},
   {m:'Ke5',say:'he backs off.'},
   {m:'Re1+',you:1,say:'keep checking. nowhere to hide.'},
   {m:'Kd5',say:'back again.'},
   {m:'Rd1+',you:1,say:'and again. that\'s the draw.'}]},
 {id:'passive',name:'back rank',side:'w',goal:'win',mantra:'rooks don\'t babysit.',
  say:'same ending. this time the defender\'s rook goes home.',
  steps:[
   {m:'Rb8',say:'he hides the rook on the back rank.'},
   {m:'Rh8#',you:1,say:'mate. a rook that guards isn\'t defending anything.'}]},
 {id:'lucena',name:'lucena',side:'w',goal:'win',mantra:'cut off. bridge. walk.',
  say:'you\'re attacking. your king walks the pawn home. theirs is cut off.',
  steps:[
   {m:'Rf1+',you:1,say:'push his king one more file away.'},
   {m:'Kg7',say:'he steps aside.'},
   {m:'Rf4',you:1,say:'bridge time. rook to the fourth.'},
   {m:'Rc1',say:'he waits.'},
   {m:'Ke7',you:1,say:'now walk out.'},
   {m:'Re1+',say:'check.'},
   {m:'Kd6',you:1,say:'step toward your rook. stay next to the pawn.'},
   {m:'Rd1+',say:'check.'},
   {m:'Ke6',you:1,say:'zig.'},
   {m:'Re1+',say:'check.'},
   {m:'Kd5',you:1,say:'zag. now you\'re next to d4.'},
   {m:'Rd1+',say:'last check.'},
   {m:'Rd4',you:1,say:'close the bridge. the pawn queens.'}]},
 {id:'shortside',name:'short side',side:'b',goal:'hold',mantra:'king short. rook long.',
  say:'you\'re defending. mate is coming on h8, so your king has to pick a side.',
  steps:[
   {m:'Kf8',you:1,say:'king goes short.'},
   {m:'Rh8+',say:'he pushes.'},
   {m:'Kg7',you:1,say:'only move.'},
   {m:'Rd8',say:'he gets ready to march.'},
   {m:'Ra6+',you:1,say:'rook goes long. check from far away.'}]}
];
// merge the checked alternatives, wrong-move notes and longer "why" text from the full lessons
for(const z of ZEN){const full=LESSONS.find(l=>l.id===z.id);z.fen=full.fen;z.rules=full.rules;
 z.steps.forEach((s,i)=>{const f=full.steps[i];if(f.m!==s.m)throw new Error('mismatch '+z.id+i);s.why=f.why;s.alt=f.alt;s.wrong=f.wrong;s.hint=f.hint;if(!s.eq&&f.eq)s.eq=f.eq;});}

const PICS = [
 {fen:'4k3/7R/r7/3KP3/8/8/8/8 b - - 0 1',to:'b',a:'hold',pic:'philidor',say:'king in front, rook on the third rank. he can\'t come in.'},
 {fen:'3K4/3P2k1/8/8/8/8/2r5/5R2 w - - 0 1',to:'w',a:'win',pic:'lucena',say:'his king is cut off. rook to the fourth, then walk.'},
 {fen:'5k2/7R/4K3/4P3/8/8/8/r7 w - - 0 1',to:'w',a:'hold',pic:'short side',say:'king short, rook long. the checks from a6 hold.'},
 {fen:'3k4/7R/4K3/4P3/8/8/8/r7 w - - 0 1',to:'w',a:'win',pic:'wrong side',say:'his king went long. after Rh8+ Kc7 Ke7, it blocks its own rook.'},
 {fen:'r3k3/7R/8/3KP3/8/8/8/8 w - - 0 1',to:'w',a:'win',pic:'back rank',say:'the rook went home. Rh8+ and it falls.'},
 {fen:'4k3/7R/3KP3/8/8/8/8/1r6 b - - 0 1',to:'b',a:'hold',pic:'philidor, last chance',say:'only a check holds: Rd1+ or Rb6+. anything else loses.'}
];
