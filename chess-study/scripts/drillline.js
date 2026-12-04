// The solution line a drill shows after it is solved: the stored engine line that starts with the main move
// (the longer best line when it starts with it, else the matching top-3 line). Null when none starts with it.
const clean = s => s.replace(/[+#]/g, '');
module.exports = function lineFor(c, main) {
  const m = clean(main), L = [];
  if (c.bestLine && c.bestLine.length && clean(c.bestLine[0]) === m) L.push(c.bestLine);
  for (const l of c.lines || []) if (l.line && l.line.length && clean(l.line[0]) === m) L.push(l.line);
  return L.length ? L.sort((a, b) => b.length - a.length)[0].slice(0, 8) : null; };
