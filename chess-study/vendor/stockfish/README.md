# Stockfish 10 (stockfish.js), vendored

`stockfish.asm.js` is the unmodified single-file asm.js build from the npm package `stockfish@10.0.2`
(Stockfish 10 compiled to JavaScript by Nathan Rugg and contributors, https://github.com/nmrugg/stockfish.js).
It runs in the browser as a Web Worker; `scripts/build.js` inlines it into `dist/two-pictures.html`, where the
Convert it play-outs use it as the opponent (the cloud scripts use native Stockfish 16 instead).

Stockfish is free software under the GNU General Public License, version 3: see `Copying.txt` (the license file
shipped with the package) and `AUTHORS`. The source code is at https://github.com/official-stockfish/Stockfish
and https://github.com/nmrugg/stockfish.js. Because the built page includes Stockfish, the page as a whole is
distributed under the GPL v3 too.
