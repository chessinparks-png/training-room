# Chess study apps — Zachary's endgame and structure trainer

Personal training apps for a ~2050 USCF (classical) player whose blitz games show a clear endgame gap.
Built first in a Claude chat session; this file hands the project to Claude Code.

## The goal
Teach me how to play the structures and endings **I actually reach**, conceptually, with the reason
behind every move. Not more opening theory. Philosophy: "two pictures" (Philidor / Lucena) as anchors,
casual one-line explanations, calm/minimal design, fingertip speed for blitz.

## What exists (all plain HTML/JS, no framework, no dependencies at runtime)
| File | What it is |
|---|---|
| `src/chess.js` | Own rules engine (FEN, legal moves, SAN in/out). Passes standard perft tests (start pos d4=197281, Kiwipete d3=97862, pos3 d5=674624, pos4 d3=9467). |
| `src/data.js` | The four lessons (Philidor, Back rank, Lucena, Short side) with every alternative and wrong move, plus the quiz. Long-form explanations. |
| `src/zen-data.js` | The calm version's one-line "say" text, mantras, and the "Which picture?" positions. Merges the checked move data from `data.js`. |
| `src/zen.html` → `dist/two-pictures.html` | **Main app ("Two Pictures")**: home with Defending/Attacking, lessons, why? button, fingertips timer mode, Which picture? drill, your-games stats. |
| `src/full-lessons.html` → `dist/full-lessons.html` | Older, wordier version with the map, rules lists, quiz and stats table. Kept for reference. |
| `src/omap.html` → `dist/opening-map.html` | **Opening → Endgame map**: per opening, the structures at move 15 and the endgames reached, with scores and example positions. |
| `scripts/` | Game analysis: `sortgames.js` + `classify.js` (rook endings), `eg.js` (all endgames vs overall), `omap.js` + `omapdata.js` (opening map data), `validate.js` (every lesson move legal), `build.js` (inline everything into `dist/`). |
| `tests/` | Puppeteer tests that play every lesson, every wrong/alternative move, buttons, both modes. Need `npm i puppeteer`. Paths assume you run from the project root. |
| `analysis/` | JSON outputs of the scripts. |
| `data/games-*.pgn` | My 1,165 Chess.com games (almost all 3+2 blitz), white and black. |

Build: `node scripts/build.js`. Check: `node scripts/validate.js` then the tests.
Published copies exist as claude.ai artifacts ("Two Pictures: Rook Endings", "Opening to Endgame") but the source of truth is now this folder.

## Rules that must not break
- **Every lesson move, alternative and wrong-move claim was checked against the Lichess tablebase**
  (tablebase.lichess.ovh). Note: in its move lists, `category` is from the opponent's view after the move
  ("loss" = good move for the mover). Re-check anything you add or change. No claims from memory.
- If a user plays an "equally good" (`eq`) move, the app continues with the main-line move. This was a real bug
  once: branching off the script made later expected moves illegal. Never let the board diverge from the script.
- Scripted defender moves in the Lucena are the tablebase's longest-resisting moves, except after Ke6
  (Re1+ instead of the slightly longer ...Kg6, noted in the text on purpose).
- Explanations: one casual line shown, longer reason behind "why?". Wrong moves: piece shakes back, "Not that one."
  No scores or red X's. Keep the voice plain and kind.
- Design: one centered column, stone/sage palette, Figtree, board is the picture. Mobile first (I use the phone app).

## What the data says (so far, no engine)
- Overall 47%; in games reaching a lasting queenless ending (≤2 pieces each) 38%. Level endings 33%,
  a piece/pawn up only 64%, down 22%. 40 endgame losses on time.
- Rook endings (80 lasting ones): 13–16–51. Opponent has a passed pawn: 0–1–10. Equal pawns: 4–4–21. Pawn up: 6–7–6.
- Openings: Queen's Pawn as White 343 games, 46% → 32% once an endgame is reached (pure rook endings 17%).
  King's Indian as Black 35% (locked center 31%). English as Black 28%.
- Structure labels in `omap.js` are rough (d4–d5 standoff, locked center, open center, isolated d-pawn, fluid).

## Next: what to build (priority order)
1. **Add Stockfish** (e.g. `brew install stockfish` or the npm `stockfish` package) and annotate every game:
   eval per move, the move where the eval swung, and the eval at endgame entry. Cache results in `analysis/`.
   Use tablebase (≤7 pieces) where possible; Stockfish otherwise.
2. **Structure lessons from my own games.** For each structure I reach most (start with the Queen's Pawn
   structures and King's Indian locked center): the plans for both sides in plain language, 3–5 model positions
   from MY games where I went wrong (engine-located), and "find the plan move" drills in the same style as the
   rook lessons (main move + checked alternatives + why). Use Silman's thinking method from *How to Reassess
   Your Chess*: list imbalances → pick the side of the board → dream position → candidate moves.
3. **Endgame lessons from my own endings**, by type: rook vs. passed pawns first (my worst), then rook + minor,
   then level rook endings with pawns on both wings. Each lesson: the "picture" to aim for, a short line per move,
   drills taken from my games, play-it-out against Stockfish/tablebase with a time option (fingertips mode).
4. **More rook modules** already planned: f- and h-pawn exceptions, rook vs. pawn on the 7th, rook + a-pawn
   vs. rook (Vancura), king-and-pawn basics (opposition, outflanking).
5. Hook the opening map to the lessons: tap a structure or ending in the map → open its lesson.
6. National Park Service photos (credited "NPS", no ©, which marks them public domain) as calm backgrounds
   on the home screens — I'll supply the images.
