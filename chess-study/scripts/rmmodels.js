// Rook + minor endings: one model position per theme, from my own games, where the plan side is me and things went right.
// Stockfish 2 s (single line) gives the model line shown and stepped on the plan page; the first 8 half-moves are kept (the plan text says how many to show).
// Usage: node scripts/rmmodels.js   → analysis/rm_models.json  (re-run only on purpose; rm-text.js quotes these lines)
const fs = require('fs'); const { Game } = require('../src/chess.js'); const S = require('./sf.js');
const MODELS = { // theme → game id#ply (my move)
  pawnup: '172895405090#67', // rook to the 7th, the passed c-pawn does the rest
  active: '173466717590#48', // take the open d-file first
  rooks: '170087162290#69',  // trade the last rooks when the bishop alone stops their pawns
  bn: '172627421582#64',     // bishop against knight, pawns on both wings
  oppb: '174415794034#98'    // opposite bishops, rooks on: push the pawn onto your bishop's color
};
const ev = JSON.parse(fs.readFileSync('analysis/evals.json', 'utf8')).games;
(async () => { const [e] = await S.pool(1); const out = {};
  for (const [k, ref] of Object.entries(MODELS)) { const [id, p] = ref.split('#'), ply = +p; const g = ev.find(x => x.link.endsWith('/' + id));
    const G = new Game(); for (let i = 0; i < ply - 1; i++) G.move(g.sans[i]); const fen = G.fen();
    const top = (await e.search(fen, 2000, 1))[0]; const line = S.playLine(fen, top.pv).slice(0, 8).map(x => x.san);
    out[k] = { key: ref, link: g.link, fen, side: fen.split(' ')[1], moveNo: Math.ceil(ply / 2) + (ply % 2 ? '.' : '...'), played: g.sans[ply - 1],
      line, cp: top.cp, depth: top.depth, check: 'stockfish 2000 ms' };
    console.log(k, ref, top.cp, line.join(' '), '| played', g.sans[ply - 1]); }
  e.quit(); fs.writeFileSync('analysis/rm_models.json', JSON.stringify(out, null, 1)); })();
