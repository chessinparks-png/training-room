# redesign decisions

What I approved after seeing the redesign preview (`redesign-preview.html`, open it from this folder so the photos load).
Where the preview differs from this note, this note wins: the preview was drawn before these choices (it shows a brush
font for headings and "today" on home).

## look
- **headings: montserrat bold.** no brush or display font; body text stays montserrat too.
- **light mode only.** no dark mode.
- **lowercase throughout:** headings, buttons, labels, coach text, mantras, credit lines. chess notation keeps its capitals
  (Nf3, Bxc4, Ke4, O-O). no blanket css rule that would also catch notation; a test checks that moves display correctly.
- colours (knightlife, minimal): page a light tint of cream `#fbdcb4`, text dark brown `#3a1d0d`, one accent gold
  `#f1ac3f` used sparingly, board tan `#b68958` and cream, medium brown `#4a341c` for small details only.

## identity
- **ensō a** ("bold and calm"): `enso-a.svg`, drawn from code by `enso.js` (version `a`), not traced from any artwork.
  used as the app icon (on cream, no text), small above the "be present" line on the opening screen, and as the slow-drawing
  loader. no app name in the interface; the home-screen icon label stays as it is.

## home
- three things only: **study** (was "today"), **play** (placeholder), **library**. settings behind one small gear.
  one tap back to home from anywhere (the small ensō, top left).

## library groups
by imbalance, the same groups as practice, with plain names; each group's page lists what to read, then what to practise:
1. active pieces: rook endings, rook and king, active rook
2. passed pawns: stop theirs first, the square, races
3. king and tempo: pawn endings (opposition, key squares)
4. extra material: a pawn up, convert it
5. trades: trade or keep?, into the pawn ending
6. bishop or knight: good knight against bad bishop, opposite bishops
7. holding on: hold it, play-outs
8. pawn structure: queen's pawn plans
- also: tactics, your games, opening map

## drill flow
1. **what matters most here?** plain choices, each with a one-line description. only on positions where one answer is
   clearly first, or two are fair (then the explanation says how they connect); otherwise straight to step 3.
   start with active pieces, passed pawns and extra material; more categories join as I get these right.
2. **after I answer:** the key pieces or squares get a thin gold ring, and 1–2 plain sentences say why this matters more
   than the other imbalances on the board.
3. **find the move:** only "hint" is offered.
4. **solved:** "why?" and "next".
5. everything else behind a small **"···"** menu: show the line, again, fingertips, open the game.
