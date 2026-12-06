// Convert it: hand-written text, keyed by game id + ply. scripts/convbuild.js turns this into src/conv-data.js.
// Rules (checked by scripts/validate.js): the main move is the first word of `say` and must be in the checked accepted set;
// every quoted run of 3+ moves must appear in a stored line; every "Stockfish: <verdict>" must match the eval.
// Ask notes (Spot the slip) may quote the threat line, which is stored too. Pictures are one line each.

const IDEAS = {
  hold: { name: 'hold it', mantra: 'Active rook, king to the right side, trade pawns not pieces.' },
  slip: { name: 'spot the slip', mantra: 'Before you move: what did their last move change?' },
  push: { name: 'push or hold?', mantra: 'Push when it gains something now. Otherwise improve and wait.' },
};

// Hold it: worse positions from my games where I went wrong; the right move keeps the draw in sight.
const HOLD = {
  '184877711414#81': { say: 'c7. Your passed pawn is the activity. Push it.',
    why: 'Two pawns down, your c-pawn ties their rook to the back rank while your king walks up: c7 Rc8 Kc6 f6 Kb7 Re8. Stockfish: about level.',
    wrong: 'Rc4 h3 Rh4 Rb3 Kc4. Chasing the h-pawn lets their rook get active. Stockfish: a little worse.',
    hint: 'Your best piece is a pawn.' },
  '174318477866#73': { say: 'Re7. Rook to the 7th, and trade pawns.',
    why: 'A pawn down, the rook goes after their pawns instead of waiting: Re7 b6 Rxg7 Kxb4 Rxh7 a5. You give b4 and take two. Stockfish: about level.',
    wrong: 'Kg3 Rf7 h5 a5 bxa5 Kxa5. A passive king move, and their queenside pawns roll. Stockfish: losing.',
    hint: 'Which of their pawns has no guard?' },
  '164687251558#76': { say: 'Rc3+. Check first, then the rook goes behind your e-pawn.',
    why: 'A pawn down, e2 is your trump, and a rook behind it keeps it alive: Rc3+ f3 Re3 Kf2 Re8. Stockfish: about level.',
    wrong: 'Rd2 Re1 Ra2. The rook drifts along the 2nd rank, and their king comes to f2 to block the pawn. Stockfish: losing.',
    hint: 'Where does a rook belong with a passed pawn?' },
  '164687251558#80': { say: 'Ke5. Let the e-pawn go and run the king to their pawns.',
    why: 'The e-pawn falls anyway. Your king trades it for their kingside: Ke5 Rxe2+ Kf4 g5 Kg4. Stockfish: about level.',
    wrong: 'Rd2 f3 Kg7 Kf2. Their king blocks the pawn and yours is far from the action. Stockfish: losing.',
    hint: 'Which pawns can your king reach?' },
  '172251314976#112': { say: 'Kd3. King in front of your passed pawns.',
    why: 'Your trumps are the c- and d-pawns, so the king goes there: Kd3 Re7 c5 a7 Kc3. Stockfish: clearly worse, but there is play.',
    wrong: 'Kf3 Bb7+ Kg3. The king goes to the wrong wing and your pawns are on their own. Stockfish: losing.',
    hint: 'Which side of the board needs your king?' },
  '184038678458#100': { say: 'Kc7. Out of check toward the action, not the corner.',
    why: 'Kc7 hits the rook and keeps the king next to your pawns: Kc7 Rf8 Kc6 Rf6+ Kb5. Stockfish: about level.',
    wrong: 'Ka7 Rc8 Kb6 Kc4. The king has to come back anyway, and theirs gets in first. Stockfish: losing.',
    hint: 'A pawn down, the king is a fighting piece.' },
  '165179789774#56': { say: 'hxg5. Keep your pawns together.',
    why: 'Take on g5 and nothing of yours hangs: hxg5 Rxg5 g6 f4 Kd7. Stockfish: a little worse.',
    wrong: 'h5 g6 fxg6 Rxg6. Their rook gets behind your pawns and starts eating them. Stockfish: losing.',
    hint: 'What does their g-pawn want to do next?' },
};

// Spot the slip, "yes": their last move created a threat and my game move missed it.
const YES = {
  '164738160786#95': { note: 'Yes. Rh1 attacks your h6 pawn.',
    say: 'Rh7. Guard the h-pawn with the rook.',
    why: 'Rh7 guards h6 and keeps the pawn as a thorn: Rh7 Rh2+ Kc3 g5. Stockfish: clearly better.',
    wrong: 'h7 g5 Ke3 Bxh7. The pawn steps onto their bishop\'s diagonal and falls. Stockfish: about level.',
    hint: 'What does their rook look at now?' },
  '164738160786#109': { note: 'Yes. Kf6 attacks your rook on g7.',
    say: 'Rd7. Move the rook along the 7th, away from their king.',
    why: 'Any safe square on the 7th keeps it level: Rd7 Kf5 Rf7+ Ke5. Stockfish: about level.',
    wrong: 'Rf7+ Kxf7. The check lands on a square their king covers. Stockfish: losing.',
    hint: 'Which squares does their king touch?' },
  '174344638242#124': { note: 'Yes. Kg4 attacks your rook on h3 and your knight on f3 at once.',
    say: 'Ng1. The knight guards the rook.',
    why: 'Ng1 covers h3, and then the rook gets active: Ng1 b5 Rb3 Kf5 Rxb5+. Stockfish: about level.',
    wrong: 'Rh1 Kxf3. The rook got away but the knight did not. Stockfish: losing.',
    hint: 'Count everything their king touches.' },
  '164188249928#122': { note: 'Yes. Be5 attacks your rook on g7.',
    say: 'Rg5. Move the rook and hit the bishop.',
    why: 'The rook steps away with tempo and you keep your extra material: Rg5 Bd6 Rg6 Bb8 a6. Stockfish: winning.',
    wrong: 'Kg2 Bxg7 Kxh2. You lose the rook for a pawn. Stockfish: losing.',
    hint: 'Look along their bishop\'s diagonals.' },
  '172807866362#70': { note: 'Yes. Kf2 attacks your rook on e3.',
    say: 'Re6. Save the rook and guard b6 in one move.',
    why: 'Re6 gets out and covers b6 at once: Re6 Rbd5 Rae1. Stockfish: about level.',
    wrong: 'Ree1 Rxb6. The rook got out, but b6 fell. Stockfish: clearly worse.',
    hint: 'Find a square that saves the rook and does a second job.' },
  '174210777952#210': { note: 'Yes. Kf7 attacks your rook on e8.',
    say: 'Rh8. Step away and keep the rook.',
    why: 'The rook is safe and the g4 pawn is under fire: Rh8 Kg6 Rh4. Stockfish: about level.',
    wrong: 'Rxe4 fxe4 Kxg4 e5. The pawn ending is lost: their e-pawn runs. Stockfish: losing.',
    hint: 'Do you need to give anything back?' },
};

// Spot the slip, "no": their last move was quiet and nothing is attacked. Find a good move anyway (my game move was fine).
const NO = {
  '172630601936#59': { note: 'No. Rfc8 looks at c3, but b2 guards it. Nothing new.',
    say: 'Rh4. The rook comes to the 4th rank, in front of your pawns.',
    why: 'Rh4 b5 Rg4 h5 Rb4: the rook swings across and blocks their b-pawn. Stockfish: clearly worse, but holding.',
    wrong: 'Not the one. Get a rook working first.',
    hint: 'Your h1 rook does nothing yet.' },
  '164543313548#67': { note: 'No. Ra8 just changes files. Nothing of yours hangs.',
    say: 'Kc1. Nothing to fix, so bring the king up.',
    why: 'A bishop for a pawn and nothing attacked: improve the worst piece. Kc1 Rh8 Kd2. Stockfish: winning.',
    wrong: 'Not the one. Improve a piece that does nothing yet.',
    hint: 'Which piece is still asleep?' },
  '173026247126#119': { note: 'No. Rd5 guards b5 from the side. Nothing new against you.',
    say: 'Kb7. Walk the king to the b-pawn.',
    why: 'Kb7 Kd7 Ka6 Rd1 Kxb5: the last pawn goes and rook against rook is a draw. Stockfish: about level.',
    wrong: 'Not the one. Your king can do the work.',
    hint: 'What is their last pawn worth to them?' },
};

// Push or hold? Errors while I was pressing, where exactly one of my move and the best move was a push.
const PUSH = {
  '173411797142#61': { note: 'Push. Re6 hits c6 and h6. Taking on f5 only trades a pair of rooks.',
    say: 'Re6. The rook goes forward to their pawns.',
    why: 'Re6 c5 dxc5 Rxc5 Rxh6: the rook wins a pawn and stays active. Stockfish: clearly better.',
    wrong: 'gxf5 Rfxf5 Rxf5 Rxf5. A pair of rooks comes off and their rook gets active. Stockfish: about level.',
    hint: 'Which of their pawns can your rook attack?' },
  '173596764242#85': { note: 'Push. d5+ gives a pawn with check and opens the long diagonal to g7.',
    say: 'd5+. Give the pawn, take g7.',
    why: 'd5+ Kxd5 Bxg7 Kc6 Be5: the g-pawn is free to run. Stockfish: winning.',
    wrong: 'Re1 Kd5 Bb2 Rg2. Too slow: their king and rook get active first. Stockfish: a little better.',
    hint: 'What stands between your bishop and g7?' },
  '172627047134#81': { note: 'Hold. A pawn move changes nothing here. Your king has a job: chase their rook off the g-file.',
    say: 'Kd1. The king walks toward their rook.',
    why: 'Kd1 a4 Ke1 Kd5 Kf1: the king goes after the rook that stops your g-pawn. Stockfish: clearly better.',
    wrong: 'a3 Kd5 Rc7 Kd6. Their king comes over toward your g-pawn. Stockfish: about level.',
    hint: 'What keeps your g-pawn from queening?' },
  '172630601936#95': { note: 'Hold. Their g- and h-pawns are the danger. Stop them first.',
    say: 'Ra1. The rook comes back to stop their pawns.',
    why: 'Ra1 g3 Kd6 h2 e6: the rook holds the pawns and your king and e-pawn do the rest. Stockfish: winning.',
    wrong: 'Ra8 h2 Ra1 g3. One tempo late: the pawns are too far. Stockfish: a little worse.',
    hint: 'Count how fast their pawns are.' },
};

// Play-outs: the picture to aim for, one line.
const PLAYS = {
  close: {
    '184676974990#77': 'A knight for a pawn: keep your pawns safe, bring the king up, and pick off their weak pawns one at a time.',
    '172301517654#77': 'Rook against knight and three pawns: the rook goes behind their pawns and eats them, starting with e6.',
    '164477793472#73': 'Two rooks against rook and bishop: keep the rooks on the 7th, keep their king boxed, and collect pawns.',
    '164877249160#45': 'Two pawns up: king to the center, no counterplay, then push the queenside majority.',
    '173079014928#70': 'The exchange up: open a file for the rook and keep their knights from making threats.',
    '173272184056#102': 'A knight for a pawn: keep the c-pawn, trade their pawns off, and use knight and king together.',
    '173505220326#56': 'Rook against bishop, a pawn less: stop the d-pawn first, then turn the extra rook on their pawns.',
    '165290757800#80': 'Two pawns up: keep d6 guarded, bring the king forward, and make a passed pawn.',
  },
  hold: {
    '173704260206#79': 'A pawn down: keep the rook active and the a-pawn moving, so their rook can never leave it.',
    '163922386048#53': 'Their rook is on your 2nd rank: get your rook active, keep g6 as a thorn, and bring the king over.',
    '173659941746#76': 'A pawn down: take on c5, keep your rook active, and bring the king out of the corner.',
    '184981194408#75': 'A pawn down: keep your rook and knight active and make threats against their king.',
    '172862645526#69': 'A pawn down with opposite bishops and rooks: the a-pawn is their trump, so your rook goes after it.',
    '173126406730#110': 'A pawn down against two queenside pawns: rook checks, and your king in front of the pawns.',
    '173840034686#91': 'A pawn down, their rook on your 2nd rank: keep b2 and the bishop covered, and use your rook on their pawns.',
  },
  after: {
    '184036031604#74': 'Knight ending, a pawn up: king to the center first, then go after d5.',
    '172767809856#51': 'A pawn up with bishop and knight each: king to the center, then make a passed pawn.',
    '172539235568#58': 'Same-coloured bishops, a pawn up: most of their pawns sit on light squares, where your bishop hits them.',
    '172667937592#41': 'A pawn down, knight against bishop: bring the king to the center fast and give the bishop no targets.',
    '173123315662#60': 'A pawn up, but their pieces are better: d6 is the target, so keep it covered and centralise the king.',
    '172468922944#52': 'Two pawns down but you have the two bishops: take g6, and let the bishops hold the rest.',
  },
};

const GROUPS = [
  { name: 'hold it', sub: 'Worse: the draw is the goal.', links: [['po-hold', 'Play-outs ({n})'], ['cv-hold', 'Drills ({n})']] },
  { name: 'spot the slip', sub: 'Slightly better or level.', links: [['cv-slip', 'Did something change? ({n})'], ['cv-push', 'Push or hold? ({n})']] },
  { name: 'Close it', sub: '+1.5 and up: win it.', links: [['po-close', 'Play-outs ({n})']] },
  { name: 'After the trade', sub: 'Minor-piece endings once the rooks are off.', links: [['po-after', 'Play-outs ({n})'], ['rm-trade', 'Trade or keep? ({n})']] },
];


// Learn pages, one per group. look/rules are functions of the diagnosis report (analysis/convert_report.json), so every
// number on the page comes from it; convbuild.js fills them in. steps = how to think, three short lines.
const LEARN = {
  hold: { name: 'hold it', mantra: IDEAS.hold.mantra,
    look: R => `From a worse ending (−0.4 to −3) you scored ${R.bands.worse.record} in ${R.bands.worse.games} games. Here the draw is the goal.`,
    steps: ['Rook active: behind a passed pawn, or hitting pawns from the side. A passive rook loses slowly.',
      'King to the right side: in front of their passed pawn, or toward the pawns you can trade.',
      'Trade pawns, not pieces: every pawn trade brings the draw closer.'],
    rules: R => [`${R.byBand.worse.tactical} of your errors from worse endings were tactical and ${R.byBand.worse.technical} technical.`, `${R.bands.worse.slippedOnTime} of those losses were on time.`] },
  slip: { name: 'spot the slip', mantra: IDEAS.slip.mantra,
    look: R => `Tactical slips decided ${R.decisive.tactical} of your slipped endings, more than any other kind (technical ${R.decisive.technical}, late rushing ${R.decisive['late rushing']}, overpressing ${R.decisive.overpressing}).`,
    steps: ['Before you move: what did their last move change? Checks, captures, threats.',
      'If something changed, answer it first.',
      'If nothing changed, improve your worst piece. Push only when it gains something now.'],
    rules: R => [`${R.kinds.tactical.n} tactical errors in all, against ${R.kinds.overpressing.n} from overpressing.`, 'The blunder check (Me → Settings) adds one tap before every move to build the habit.'] },
  close: { name: 'Close it', mantra: 'See the won position first. Then take away their counterplay.',
    look: R => `From +1.5 or better you scored ${R.bands.much.record} in ${R.bands.much.games} games: ${R.bands.much.slipped} were not won, ${R.bands.much.slippedOnTime} of them on time.`,
    steps: ['Picture first: what does the won position look like?',
      'No counterplay: stop their passed pawns and their checks before you push yours.',
      'Then go: trade pieces, keep your pawns, and keep an eye on the clock.'],
    rules: R => [`${R.byBand.much.tactical} of the errors from much better endings were tactical and ${R.byBand.much['late rushing']} came late in long games.`] },
  after: { name: 'After the trade', mantra: 'Before the rooks come off, picture the ending without them.',
    look: R => `Rook trades into a minor-piece ending: ${R.trades.games} games, ${R.trades.record}. Of the ${R.trades.slipped} that slipped, ${R.trades.slipAfter} went wrong after the trade and ${R.trades.slipBefore} before it.`,
    steps: ['Before the trade: picture the minor-piece ending that is left.',
      'After it: the king goes to the center at once.',
      'Then the pawns: make a passed pawn, or fix theirs on your bishop\'s colour.'],
    rules: R => [`On average the game lost ${R.trades.avgAfter} win% after the trade and ${R.trades.avgBefore} before it.`] },
};

module.exports = { IDEAS, HOLD, YES, NO, PUSH, PLAYS, GROUPS, LEARN };
