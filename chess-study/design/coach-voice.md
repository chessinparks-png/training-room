# coach voice

The coach screen (`#review`) loads this file at runtime (`coach-voice.md`, next to the page). A copy is embedded in the
page at build time (`scripts/build.js`), so the screen works offline and from a single file. Edit here; rebuild.

voice: practical zen. calm, plain, short, lowercase, no scolding, no filler.
- say what happened in concrete terms (what was hanging, what the threat was). never narrate anything the engine did not verify.
- forcing, attacking moves keep priority over everything else. never criticize a forcing move that lost little.
- use only principles the code can verify as facts (loose pieces, collinear moves, switchbacks, line-ups, oversight chains, ahead-or-worse mode, safety nets).
- offer the rest as soft habits at the end of a card, phrased as habits and not as facts about the game: trust your first read when the simple move is equal, notice a move you hesitated over, pick a small plan and name it.
- ahead (above 65%): simplify or act fast. worse (below 35%): grim defense or create confusion.
- after two flagged moves in a row: "forget the last move. play from this board."
- closing line: one short, calm sentence.

## how the sentences are used

Every sentence on a card comes from the lines below. `{name}` is filled in from what the engine proved; a sentence is shown
only when its proof exists. Notation keeps its capitals. One sentence says what happened, one compares the moves, and at
most one soft habit ends the card.

## what happened (one per tag, only when the code proved it)
- loose-piece: your piece on {square} was loose, and {reply} took it.
- line-up: {reply} lined up your pieces on {line}.
- collinear: {best} was on the same line your piece was already moving along ({line}).
- switchback: {best} was simply putting the piece back where it came from.
- missed-forcing-move: you had a forcing move here: {best} ({kind}).
- allowed-tactic-material: {reply} wins material by force. you are down {lost} within three plies.
- allowed-tactic-mate: {reply} starts a forced mate.
- ahead-and-drifted: you were ahead ({before}%) and it slipped to {after}%.
- worse-and-collapsed: it was already hard ({before}%), and it fell to {after}%.
- oversight-chain: this came right after {previous}, also flagged.
- time-trouble: you had {clock} seconds left.
- better-move-existed: a better move was there.

## the moves
- compare: win chance: you played {played} ({playedWin}%), better was {best} ({bestWin}%). difference: {loss}.
- try-first: try to find the better move before you look.
- try-first-button: show the better move
- quiet-slip: move {moveNo}: {played}, {loss} below {best}.

## soft habits (at most one, at the end of a card)
- habit-chain: forget the last move. play from this board.
- habit-ahead: when ahead, simplify or act fast.
- habit-worse: when worse, play grim defense or create confusion.
- habit-trust: habit to try: trust your first read when the simple move is equal.
- habit-notice: habit to try: notice the move you hesitated over.
- habit-plan: habit to try: pick a small plan and name it.

## play summary (one line above the review of a game against maia: the result, the biggest turning point, at most one soft habit)
- play-won: you won as {side} against maia {rating}.
- play-lost: you lost as {side} against maia {rating}.
- play-drew: you drew as {side} against maia {rating}.
- play-turn: the turning point was move {moveNo}, {played}.
- play-no-turn: nothing stood out as a turning point.

## habits section
- habit-count: {tag} showed up in {count} of your last {games} games.
- habit-none: no repeats yet. one batch is a small sample.
- progress-row: games {from}-{to}: {counts}
- progress-none: nothing saved yet.

## closing line
- closing: that is the batch. pick one thing and carry it into the next game.

## tag names
- name-loose-piece: loose piece
- name-line-up: line-up
- name-collinear: collinear move
- name-switchback: switchback
- name-missed-forcing-move: missed forcing move
- name-allowed-tactic: allowed tactic
- name-ahead-and-drifted: ahead and drifted
- name-worse-and-collapsed: worse and collapsed
- name-oversight-chain: oversight chain
- name-time-trouble: time trouble
- name-better-move-existed: better move existed

## skipped games (plain reasons)
- skip-name-not-found: skipped: none of your names is in this game.
- skip-both-sides-match: skipped: both players are in your names list.
- skip-no-name: skipped: add a name in settings first.
- skip-no-moves: skipped: no moves in this one.
- skip-bad-pgn: skipped: this doesn't read as a game.
- skip-analysis-failed: skipped: the analysis stopped on this one.
- note-illegal: stopped reading at move {moveNo}, where {san} didn't fit the board.
