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
| `src/zen.html` → `dist/two-pictures.html` and `dist/app/` | **Main app ("Two Pictures")**, four tabs at the bottom (shown only on the tab pages, not inside a drill): **Today** (`#home`): "What's the imbalance?", the 5 drills from the ideas I miss most (at least one middlegame, endgame and tactics drill; `#today`, `#today-at-<i>`, `#today-new`) and one play-out; that is the whole home screen. **Learn** (`#learn`, `#learn-pictures`/`-qp`/`-rm`): the two pictures (lessons, Which picture?), Queen's Pawn structure plans (`#plan-<k>`), Rook + minor plans (`#rplan-<k>`), Convert it pages (`#cplan-hold`/`slip`/`close`/`after`: how to think, numbers from my games, its positions). **Practice** (`#practice`): everything to solve, grouped by idea across modules: Endgames by **imbalance** (`IMB` in the page: piece activity, passed pawns, material, trades, minor pieces, defending; `#x-<imbalance>`, mixed `#x-end`), Tactics (endgame tactics, spot the slip), Play-outs, Structures. **Me** (`#me`): stats from my games, progress (right rates per module, naming the imbalance, weakest ideas), blunder check results, the **opening map** (`#map`, `#map-<i>`; structures link to their plan, endings to Learn) and settings (blunder check, fingertips quick advance). In blind sets (Today, `-all`, `#x-end`) the idea and mantra stay hidden until after my move. |
| `src/full-lessons.html` → `dist/full-lessons.html` | Older, wordier version with the map, rules lists, quiz and stats table. Kept for reference. |
| `src/omap.html` → `dist/opening-map.html` | **Opening → Endgame map** as a separate page (the same map is folded into the app under Me): per opening, the structures at move 15 and the endgames reached, with scores and example positions. |
| `vendor/cburnett/` | The cburnett piece set (Colin M.L. Burnett, via lichess-org/lila, GPLv2+; `COPYING-GPLv2.txt`, `README.md`). `build.js` inlines the 12 SVGs as `<symbol id="p-wK">` … in every page; every board draws `<svg class="pc"><use href="#p-wK"/></svg>`. ICC's set was not used: its license could not be confirmed. |
| `pwa/` | The installable app: `manifest.webmanifest`, `sw.js` (network-first, precaches the page, scope = its own folder, version filled in by `build.js`) and icons (the cburnett knight on sage). `build.js` writes `dist/app/` = page + these + licenses. |
| `scripts/` | Game analysis: `sortgames.js` + `classify.js` (rook endings), `eg.js` (all endgames vs overall), `omap.js` + `omapdata.js` (opening map data), `validate.js` (every lesson move legal, every drill text and verdict, picture material, solution lines), `material.js` (reads the material claim before the colon of a play-out picture and checks it against the board), `drillline.js` (the solution line stored with each drill), `build.js` (inline everything into `dist/`). |
| `src/finish-data.js` | **Generated** "Finish it" drills (46) from my own endings. Do not edit: the text lives in `scripts/finish-text.js`. |
| `scripts/finish-text.js` | **Hand-written** drill text, idea tags and hand review (`tactic:` moves a position to Endgame tactics, `drop:` leaves it out), keyed by game id + ply. The main move is the one the shown line opens with and must be in the checked accepted set. |
| `src/tactics-data.js` | **Generated** optional "Endgame tactics" set (56) by `scripts/tacticsbuild.js` from the positions the filter set aside. Text built from the stored lines only. Clock always on. |
| `src/qp-data.js` | **Generated** Queen's Pawn plans (Part B) by `scripts/qpbuild.js`: one plan page per structure (`#plan-<structure>`) and 19 "find the plan move" drills (`#qp-<structure>`, `#qp-all`). Do not edit. |
| `scripts/qp-text.js` | **Hand-written** plans (Silman: what's different, where to play, the dream; for both sides, plus rules from my games) and drill text, keyed by game id + ply. Only positions listed here become drills. |
| `scripts/qpcollect.js` | Part B candidates: Queen's Pawn as White, my moves 15–25 that cost ≥10 win%, labelled with the `omap.js` structure, run through the same filter → `analysis/qp_candidates.json`. `scripts/drillcheck.js` holds the shared filter and re-check (also used by `finishit.js`). |
| `src/rm-data.js` | **Generated** Rook + minor endings by `scripts/rmbuild.js`: one plan page per imbalance (`#rplan-<k>`, with a steppable Stockfish-checked model line), 21 drills (`#rm-<k>`, `#rm-all`) and the "when to trade" set (`#rm-trade`, drills with `trade: true`). Do not edit. |
| `scripts/rm-text.js` | **Hand-written** plans (both sides, named in `sides`; game counts; model text) and drill text for rook + minor, keyed by game id + ply. |
| `scripts/rmimb.js` + `rmcollect.js` + `rmmodels.js` | Rook + minor phase and imbalance labels (pawn up, active rook, bad bishop / bishop vs knight on both wings, opposite bishops); candidates from all 203 games that reach the ending → `analysis/rm_candidates.json` (filter with `{trades: true}`: material counted after the reply, so an even trade is not a swing); model lines (Stockfish 2 s) → `analysis/rm_models.json`. |
| `scripts/rmtrade.js` | "Trade the rooks or keep them?": every position where it was my move and my rook could take theirs; Stockfish 1 s on the best trade and the best keep move (tablebase ≤7) → `analysis/rm_trades.json`. A clear choice = ≥8 win% apart; only the better choice's moves are accepted, the other choice is the wrong move, and the drill shows the ending each choice leads to (`ending()` in `rmimb.js`). Text in `TRADES` in `scripts/rm-text.js`. |
| `src/conv-data.js` | **Generated** "Convert it" by `scripts/convbuild.js`: 20 drills (`#cv-hold`, `#cv-slip`, `#cv-push`, `#cv-all`) and 21 play-outs (`#po-close`, `#po-hold`, `#po-after`, `-<i>` for one). Do not edit. |
| `scripts/conv-text.js` | **Hand-written** Convert it text: Hold it drills, "Did something just change?" yes/no drills (a `note` that opens with the answer), "Push or hold?" drills, one-line play-out pictures, and the Library groups. |
| `scripts/convdiag.js` + `convreport.js` | Convert it diagnosis: every lasting ending banded by entry eval (much ≥+1.5, slight, equal, worse to −3), slipped games, each real error (shared filter, 1 s) typed late rushing / tactical / overpressing / technical, and what happens around rook trades → `analysis/convert_diag.json`, `analysis/convert_report.json`. |
| `scripts/convplay.js` | Convert it candidates → `analysis/conv_candidates.json`: play-out starts (2 s re-check, tablebase ≤7), slip positions by the null-move threat test (their last move made a ≥1 pawn threat that was not there before; "no" positions: quiet last move, no threat, good game move), and push-or-hold errors. |
| `src/kp-data.js` | **Generated** Pawn endings by `scripts/kpbuild.js`: one page per pattern (`#kplan-<k>`: square, opp, key, outside, break, race, trade; triangulation to come, from textbook examples checked with `scripts/kptricheck.js`; mantra, how to think, steppable teaching positions with tablebase-checked lines, numbers from my games), drills (`#kp-<k>`, `#kp-all`). Pattern drills are searched positions (no game link, `composed: true`); game drills are "trade into it or not?" decisions (`trade: true`, `ends` shows both endings) and pawn endings I misplayed. Do not edit. |
| `scripts/kp-text.js` | **Hand-written** pawn-endings text: `IDEAS` (name, mantra, look, steps), `MODELS` (teaching positions by FEN), `DRILLS` (searched positions by FEN), `GAMES` (game id#ply), `RULES` (lines from the numbers in `kp_games.json`). The first word of `say` is the move. |
| `scripts/kpsearch.js` + `kp-lib.js` | Pattern search: pawn layouts per theme, king placements sampled, screened with Stockfish (one move keeps a result the second-best does not, and passes a cheap theme test), confirmed with the tablebase (unique best move + the theme test; 8-piece breakthroughs: Stockfish 3 s) → `analysis/kp_patterns.json`. `kp-lib.js`: cached tablebase (`analysis/kp_tb_cache.json`, also what `validate.js` reads offline), opposition, key squares, square of the pawn. |
| `scripts/kpgames.js` | Pawn endings in my games → `analysis/kp_games.json`: every position where an **even** trade (a piece for a piece, material within a pawn) leads to kings and pawns, best trade vs best keep (Stockfish 2 s with searchmoves, tablebase ≤7; a decision at ≥10 win% or a different tablebase result), and every move I made in a pawn ending (an error: tablebase result lost, or ≥20 win% and the verdict class changed; my move's line stored as `playedLine`). `--trades-only` keeps the pawn-ending results. |
| `photos/` | **Dupont Circle photos** by Elvert Barnes (Flickr), from the 82 I supplied: 43 where the board or the scene carries the image (no close-up portraits; the 3 by other photographers left out). `sources.json` (the credit line, and per photo: file, board or scene, Flickr title, page and id, licence CC BY 2.0 or CC BY-SA 2.0 with its link, original; the list order is the order of days) and `SOURCES.md` (the same as a table; also copied into `dist/app/licenses/` and next to the photos). Every photo is credited in the app as "Dupont Circle · photo by elvert barnes"; the credit links to `photos/sources.html`, the same list as a page, which `build.js` writes (phones often download a .md file instead of showing it). 1080 px wide, JPEG quality 60, ~90 KB each, not cropped. `build.js` copies them to `dist/photos/` and `dist/app/photos/` and lists them in `PHOTOS`; `sw.js` precaches them, so they work offline. The page shows the day's photo behind the Today heading (`#thero`, day number since 1970 mod the count) and one behind the closing line of a play-out or a set (`.endnp`, under the board, day + a hash of its name), both washed with the page colour so the text stays readable; a photo that does not load leaves plain text. To come: the opening screen and game reviews. |
| `scripts/photos-prep.js` | Compresses the picked photos (listed in `photos/sources.json`) from the supplied originals into `photos/` (ImageMagick). |
| `src/maia-engine.js` + `models/` + `vendor/onnxruntime-web/` | **Maia spike (no screen yet).** `MaiaEngine.load(rating)` (1100–1900 by 100) and `MaiaEngine.move(fen, {temperature, history})` → a legal UCI move sampled from Maia's policy over the legal moves (MiniChess). lc0 112-plane input; this export encodes castling as king-takes-rook (e1h1). Nine lc0-exported Maia ONNX models (GPL v3) and onnxruntime-web 1.31.1 wasm backend (MIT), sources and hashes in `models/SOURCES.md`. `build.js` copies them to `dist/app/` (`maia-engine.js`, `ort/`, `models/`); `sw.js` precaches all; the engine fetches only the chosen model. `tests/testmaia.js`. |
| `vendor/stockfish/` | Stockfish 10 asm.js (npm `stockfish@10.0.2`, unmodified), its GPL v3 `Copying.txt` and `AUTHORS`. Inlined into `dist/two-pictures.html` as a text block and run as a Web Worker for play-outs, so that page as a whole is GPL v3. |
| `scripts/annotate.js` | Stockfish over every game (100 ms/position) → `analysis/evals.json`: eval per ply, turning move, eval at endgame entry. Resumable (saves every 5 games, skips done games). |
| `scripts/tablebase.js` | Lichess tablebase for every ≤7-piece position → `analysis/tablebase_games.json` (+ `tablebase_cache.json`). `--report` rebuilds without network. |
| `scripts/evalsummary.js` | `analysis/eval_summary.json`: scores by entry eval, turning-move phase, tablebase errors, per opening group. |
| `scripts/finishit.js` + `finishbuild.js` | Finish it drills: collect candidates, technical-only filter, re-check (Stockfish 1 s top 3, or tablebase ≤7), then tag by idea and write `src/finish-data.js`. `scripts/sf.js` is the shared engine/tablebase helper. |
| `tests/` | Puppeteer tests that play every lesson, every drill, every wrong/alternative move, buttons, both modes, the tabs, the solution-line stepper, the board coordinates, the offline app (`testpwa.js` serves `dist/app` on localhost) and the Dupont Circle photos (`testphotos.js`: sources, licences, files, where they show). Need `npm i puppeteer`. Paths assume you run from the project root. The page exposes read-only test hooks as plain functions: `cvPlay()` (the play-out) and `fImb()` (the imbalance question on the board now). |
| `analysis/` | JSON outputs of the scripts. |
| `data/games-*.pgn` | My 1,165 Chess.com games (almost all 3+2 blitz), white and black. |

Build: `node scripts/build.js` (creates `dist/` and `dist/app/` if missing; runs from any folder). Check: `npm test` (validate, then all Puppeteer tests).
Hosting: the repo's `.github/workflows/pages.yml` (repo root) runs `build.js` on every push to `main` and publishes `dist/app/` at `/two-pictures/`
next to the Training Room; `chess-study/` itself is never published (its sources and analysis stay out of the site). Add to the home screen from
Safari: open `/two-pictures/`, Share → Add to Home Screen. It works offline after one visit (the tablebase needs a connection; Stockfish does not).
In the cloud container: `apt-get install stockfish` (native, at /usr/games/stockfish), `PUPPETEER_SKIP_DOWNLOAD=1 npm i`,
and `PUPPETEER_EXECUTABLE_PATH=/opt/pw-browsers/chromium npm test`.
Rebuild the drills: `npm run rebuild` (finishbuild, tacticsbuild, qpbuild, rmbuild, convbuild, kpbuild, build; no engine; kpbuild asks the tablebase only for positions not in `analysis/kp_tb_cache.json`).
Only re-run `node scripts/kpsearch.js 800`, `node scripts/kpgames.js 2000`, `node scripts/finishit.js 1000`, `node scripts/qpcollect.js 1000`, `node scripts/rmcollect.js 1000`, `node scripts/rmtrade.js 1000`, `node scripts/rmmodels.js`, `node scripts/convdiag.js 1000` or `node scripts/convplay.js 1000` on purpose: Stockfish at 1 s is not fully deterministic, so lines and the
top-3 set can shift. `validate.js` then flags every hand-written line or verdict that no longer matches; fix the text.
`sf.js` reads the last complete MultiPV batch whose lines start with different moves: when the clock stops Stockfish it prints
a mixed batch, and the old reader once listed a move twice and hid a real top-3 move. `validate.js` fails on any repeated top-3 move.
Published copies exist as claude.ai artifacts ("Two Pictures: Rook Endings", "Opening to Endgame") but the source of truth is now this folder.

Results stay on the device (localStorage, read and written through the `store` try/catch wrapper; the page works without it):
`tp-results` = {"<set>:<game id#ply>": {n, ok, last}}, where right means solved first try with no hint or show; a miss, hint, show,
or skipping after a miss is wrong, and skipping untouched records nothing. `tp-today` = today's picks {date, keys, done}, `tp-imb` = naming the imbalance {n, ok, by: {name: {n, ok}}} (a wrong tap is
not a drill miss), `tp-bc` = blunder check on, `tp-ftauto` = fingertips quick advance ('0' = off; on by default).
Today ranks ideas by (misses+1)/(tries+2), takes the weakest idea in each phase (middlegame = Queen's Pawn; endgame = Finish it, Rook + minor and Pawn endings; tactics), then the next weakest ideas overall, one drill
per idea (unseen first, then the lowest right rate, then the longest ago), in a phase-mixed order; the set stays fixed for the day.
`tests/testtoday.js` covers it.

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
- **A solved drill waits.** After the right move the board stays, the explanation opens, and a big Next moves on; ◀ ▶ step
  through the drill's stored line (`line`, from the checked best line that starts with the main move, at most 8 half-moves).
  Only fingertips mode advances by itself, and only while "Fingertips: quick advance" is on in Me → Settings.
- **The imbalance comes first.** In blind sets (Today, `-all`, `#x-end`) endgame and Queen's Pawn drills open with "What's the imbalance?"
  ("What's the structure?" for Queen's Pawn): four choices, the right one from `IMB` (or the structure), then the move.
  Tactics and Spot the slip have no imbalance step; idea sets and "trade or keep?" don't ask (the answer is in the title).
- **Picture lines name material correctly.** The part before the colon ("A knight for a pawn", "Two rooks against rook and bishop",
  "A pawn down, knight against bishop") must match the board: `scripts/material.js` checks it in `validate.js`, and anything not claimed must be
  level (a knight against a bishop counts as level unless named). New wording it cannot read fails, so teach it there first.
- Boards: cburnett SVG pieces everywhere (including mini boards and plan, map and lesson boards), coordinates inside the edge squares
  (a–h along the bottom, 8–1 down the left, flipped when I'm Black), none on mini boards.
- **Finish it drills are technical only.** A position is dropped if my move loses ≥1 pawn of material by the end of the
  opponent's best reply + 3 half-moves or allows mate in ≤5, if the best move is a check/capture that wins material, if the best
  line is a mate in ≤5, or if material moves by more than a pawn in its first 6 half-moves. Kept positions are re-checked
  (Stockfish 1 s, top 3; tablebase with ≤7 pieces) and every move within 3 win% (or the same tablebase result) is accepted.
  My game move is never accepted. Drills are grouped by idea, not by game. Then a hand review: tactics that land just past
  the window go to Endgame tactics, positions that are lost anyway are dropped.
- **Drill text is hand-written and checked.** Every quoted run of 3+ moves must appear in the stored line, and every verdict
  word must match the eval (winning ≥+3, clearly better ≥+1.2, a little better ≥+0.4, about level, a little worse,
  clearly worse, losing ≤−3; tablebase win/draw/loss). `validate.js` enforces this. No generic filler lines.
- Design: one centered column, stone/sage palette, Figtree, board is the picture. Mobile first (I use the phone app).

## Pawn endings (from `analysis/kp_games.json`)
- 34 games reached a pawn ending: 9–4–21. Only 7 real errors inside them (6 games): most pawn endings were decided by the trade into them.
- 41 moments with an even trade into a pawn ending, 17 clear: keep was right 14 times, trade 3; I got 10. I traded 12 times: 4 clear mistakes, 1 right.
- Idea weights in Today: the pawn-ending ideas feed in as endgame ideas (`IMB`: square/race/outside/break = passed pawns, opp/key = tempo, trade = trades).

## What the data says (so far, no engine)
- Overall 47%; in games reaching a lasting queenless ending (≤2 pieces each) 38%. Level endings 33%,
  a piece/pawn up only 64%, down 22%. 40 endgame losses on time.
- Rook endings (80 lasting ones): 13–16–51. Opponent has a passed pawn: 0–1–10. Equal pawns: 4–4–21. Pawn up: 6–7–6.
- Openings: Queen's Pawn as White 343 games, 46% → 32% once an endgame is reached (pure rook endings 17%).
  King's Indian as Black 35% (locked center 31%). English as Black 28%.
- Structure labels in `omap.js` are rough (d4–d5 standoff, locked center, open center, isolated d-pawn, fluid).

## What the engine says (Stockfish 16, 100 ms/position; tablebase ≤7 pieces)
- Endgame score by eval at entry: winning 74%, level 43%, losing 10%. Losses mostly turn in the middlegame (359), then opening (160), then endgame (74).
- Queen's Pawn as White: +0.49 at move 15, +0.23 at move 25, −0.12 at endgame entry; endgames 32%.
  Winning endgames only 56% (12–4–9, 7 of the 9 losses on time) vs 81% in other White openings and as Black.
  Level 35%. Rook endings start at −0.4 and score 17%. Tablebase: won 7-piece positions 6–3–2, drawn ones 0–5–5; 16 tablebase errors by me.
- King's Indian as Black: already −0.69 at move 15, losses turn in the middlegame (30 of 36).

## Next: what to build (priority order)
0. Done: Stockfish annotation (step 1) and Part A of step 2/3: "Finish it" drills in Two Pictures (`#fin-<idea>`, `#fin-all`), with fingertips mode,
   hand-written text (rook ideas first), and the optional Endgame tactics set (`#tac-<motif>`, `#tac-all`).
   Part B done too: Queen's Pawn plans (`#plan-<structure>`), 334 positions → 233 tactical, 7 not real errors, 94 kept → 19 hand-picked
   drills (standoff 5, fluid 4, locked 4, open 4, isolated d-pawn 2: only 3 IQP positions passed and one was really a tactic).
   Rook + minor endings done (all games): 203 games, 225 positions → 103 tactical, 14 not real errors, 108 kept → 34 already Finish it/tactics
   drills, 74 fresh → 21 hand-picked (pawn up 4, active rook 6, when to trade the rooks 3, bishop vs knight 4, opposite bishops 4), 9 of them
   "when to trade". Then 10 more "trade the rooks or keep them?" drills (`rmtrade.js`): 73 positions where I could take their rook, 37 clear
   choices (keep 26, trade 11), 22 technical; won, drawn and lost games. Now 31 drills, 19 about trades. Games per imbalance: pawn up 57, active rook 52, last rooks traded 52, bishop vs knight 38, opposite bishops 15.
   Waiting on: my list of tag fixes for Finish it (none yet; I'll send them if I find any).
   **"Convert it" done.** Diagnosis (`analysis/convert_report.json`): 244 lasting endings banded, 118 slipped; 244 real errors: tactical 111
   (decided 53 games), technical 79, late rushing 36, overpressing 18. Rook trades into minor-piece endings: 44 games, 16–11–17; it went wrong
   after the trade 15 times vs 6 before. Weighting agreed with me: Hold it ~35% (7 drills + 7 play-outs), Spot the slip ~30% (9 yes/no + 4 push or
   hold), Close it ~20% (8 play-outs), After the trade ~15% (6 play-outs + the rook trade drills). Play-outs: Stockfish 10 in the page (Web
   Worker, 500 ms a move), Lichess tablebase online for ≤7 pieces, 1 min + 2 s a move on my clock. Win goal: mate, tablebase win or +5; slips
   below +0.4 or after 60 moves. Hold goal: a draw, or above −1.2 after 20 moves; lost at −3. Results under `po:<key>`; Today adds one play-out
   (`pickPlay`: group weight × misses). **Blunder check** (toggle in Me → Settings, `tp-bc`): before each move a "Their checks, captures,
   threats?" tap; results store `bn`/`bok` so the card compares right rates with and without it. `tests/testconvert.js` uses `ENGINE_STUB` /
   `TB_STUB` and `cvPlay()` (read-only) and makes one real engine move.
   Next: King's Indian as Black (locked center) the same way.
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
5. Done: the opening map is in the app (Me → Opening map); structures open their Queen's Pawn plan, rook endings the two pictures,
   rook + minor its plans, minor-piece endings the "After the trade" page. Other openings' own plans (King's Indian next) still to write.
6. Done: Dupont Circle photos (`photos/`): one a day behind the Today heading, one behind the closing line of each
   play-out and each set. Still to place: the opening screen and game reviews.
