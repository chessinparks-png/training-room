// Minimal chess rules engine: FEN, legal moves, SAN in/out. Board index 0=a8 .. 63=h1.
(function (root) {
  const FILES = 'abcdefgh';
  const sq = (s) => (8 - +s[1]) * 8 + FILES.indexOf(s[0]);
  const name = (i) => FILES[i & 7] + (8 - (i >> 3));
  const fileOf = (i) => i & 7, rankOf = (i) => 8 - (i >> 3);
  const isW = (p) => p && p === p.toUpperCase();
  const N_D = [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
  const K_D = [[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
  const R_D = [[1,0],[-1,0],[0,1],[0,-1]], B_D = [[1,1],[1,-1],[-1,1],[-1,-1]];
  function at(f, r) { return f >= 0 && f < 8 && r >= 1 && r <= 8 ? (8 - r) * 8 + f : -1; }

  class Game {
    constructor(fen) { this.load(fen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'); }
    load(fen) {
      const [pos, turn, cast, ep, hm, fm] = fen.trim().split(/\s+/);
      this.b = Array(64).fill(null); let i = 0;
      for (const c of pos) { if (c === '/') continue; if (/\d/.test(c)) i += +c; else this.b[i++] = c; }
      this.turn = turn || 'w'; this.castle = cast && cast !== '-' ? cast : '';
      this.ep = ep && ep !== '-' ? sq(ep) : -1; this.half = +(hm || 0); this.full = +(fm || 1);
      this.hist = [];
    }
    fen() {
      let s = '';
      for (let r = 0; r < 8; r++) { let e = 0;
        for (let f = 0; f < 8; f++) { const p = this.b[r * 8 + f]; if (!p) e++; else { if (e) s += e; e = 0; s += p; } }
        if (e) s += e; if (r < 7) s += '/'; }
      return `${s} ${this.turn} ${this.castle || '-'} ${this.ep >= 0 ? name(this.ep) : '-'} ${this.half} ${this.full}`;
    }
    attacked(i, byWhite) {
      const f = fileOf(i), r = rankOf(i), b = this.b;
      const own = (p, t) => p && isW(p) === byWhite && p.toUpperCase() === t;
      const pr = byWhite ? -1 : 1;
      for (const df of [-1, 1]) { const j = at(f + df, r + pr); if (j >= 0 && own(b[j], 'P')) return true; }
      for (const [a, c] of N_D) { const j = at(f + a, r + c); if (j >= 0 && own(b[j], 'N')) return true; }
      for (const [a, c] of K_D) { const j = at(f + a, r + c); if (j >= 0 && own(b[j], 'K')) return true; }
      for (const [dirs, ts] of [[R_D, 'RQ'], [B_D, 'BQ']]) for (const [a, c] of dirs) {
        let ff = f + a, rr = r + c;
        while (true) { const j = at(ff, rr); if (j < 0) break; const p = b[j];
          if (p) { if (isW(p) === byWhite && ts.includes(p.toUpperCase())) return true; break; }
          ff += a; rr += c; }
      }
      return false;
    }
    kingSq(white) { return this.b.indexOf(white ? 'K' : 'k'); }
    inCheck() { const k = this.kingSq(this.turn === 'w'); return k >= 0 && this.attacked(k, this.turn !== 'w'); }
    pseudo() {
      const out = [], b = this.b, w = this.turn === 'w';
      for (let i = 0; i < 64; i++) { const p = b[i]; if (!p || isW(p) !== w) continue;
        const t = p.toUpperCase(), f = fileOf(i), r = rankOf(i);
        const add = (j, extra) => out.push(Object.assign({ from: i, to: j, piece: t, cap: b[j] }, extra || {}));
        if (t === 'P') { const d = w ? 1 : -1, last = w ? 8 : 1, start = w ? 2 : 7;
          const pushP = (j, ex) => { if (rankOf(j) === last) for (const pr of 'QRBN') add(j, Object.assign({ promo: pr }, ex)); else add(j, ex); };
          const one = at(f, r + d);
          if (one >= 0 && !b[one]) { pushP(one); const two = at(f, r + 2 * d); if (r === start && !b[two]) add(two, { dbl: true }); }
          for (const df of [-1, 1]) { const j = at(f + df, r + d); if (j < 0) continue;
            if (b[j] && isW(b[j]) !== w) pushP(j); else if (j === this.ep) add(j, { epc: true, cap: w ? 'p' : 'P' }); }
        } else if (t === 'N' || t === 'K') {
          for (const [a, c] of (t === 'N' ? N_D : K_D)) { const j = at(f + a, r + c); if (j >= 0 && (!b[j] || isW(b[j]) !== w)) add(j); }
          if (t === 'K') { const rk = w ? 1 : 8, ks = w ? 'K' : 'k', qs = w ? 'Q' : 'q';
            if (i === at(4, rk) && !this.attacked(i, !w)) {
              if (this.castle.includes(ks) && !b[at(5, rk)] && !b[at(6, rk)] && b[at(7,rk)] === (w?'R':'r') && !this.attacked(at(5, rk), !w)) add(at(6, rk), { castle: 'K' });
              if (this.castle.includes(qs) && !b[at(3, rk)] && !b[at(2, rk)] && !b[at(1, rk)] && b[at(0,rk)] === (w?'R':'r') && !this.attacked(at(3, rk), !w)) add(at(2, rk), { castle: 'Q' });
            } }
        } else {
          const dirs = t === 'R' ? R_D : t === 'B' ? B_D : R_D.concat(B_D);
          for (const [a, c] of dirs) { let ff = f + a, rr = r + c;
            while (true) { const j = at(ff, rr); if (j < 0) break;
              if (b[j]) { if (isW(b[j]) !== w) add(j); break; } add(j); ff += a; rr += c; } }
        }
      }
      return out;
    }
    _do(m) {
      const b = this.b, w = this.turn === 'w';
      const undo = { m, ep: this.ep, castle: this.castle, half: this.half, full: this.full, moved: b[m.from], took: b[m.to] };
      b[m.to] = m.promo ? (w ? m.promo : m.promo.toLowerCase()) : b[m.from]; b[m.from] = null;
      if (m.epc) { undo.epSq = m.to + (w ? 8 : -8); undo.epP = b[undo.epSq]; b[undo.epSq] = null; }
      if (m.castle) { const rk = w ? 1 : 8; const [rf, rt] = m.castle === 'K' ? [7, 5] : [0, 3]; b[at(rt, rk)] = b[at(rf, rk)]; b[at(rf, rk)] = null; }
      this.ep = m.dbl ? (m.from + m.to) / 2 : -1;
      let c = this.castle;
      if (m.piece === 'K') c = c.replace(w ? /[KQ]/g : /[kq]/g, '');
      const strip = (s) => { if (s === 63) c = c.replace('K', ''); if (s === 56) c = c.replace('Q', ''); if (s === 7) c = c.replace('k', ''); if (s === 0) c = c.replace('q', ''); };
      strip(m.from); strip(m.to); this.castle = c;
      this.half = (m.piece === 'P' || undo.took || m.epc) ? 0 : this.half + 1;
      if (!w) this.full++;
      this.turn = w ? 'b' : 'w';
      return undo;
    }
    _undo(u) {
      const b = this.b, m = u.m; this.turn = this.turn === 'w' ? 'b' : 'w'; const w = this.turn === 'w';
      b[m.from] = u.moved; b[m.to] = u.took;
      if (m.epc) b[u.epSq] = u.epP;
      if (m.castle) { const rk = w ? 1 : 8; const [rf, rt] = m.castle === 'K' ? [7, 5] : [0, 3]; b[at(rf, rk)] = b[at(rt, rk)]; b[at(rt, rk)] = null; }
      this.ep = u.ep; this.castle = u.castle; this.half = u.half; this.full = u.full;
    }
    moves() {
      const w = this.turn === 'w', res = [];
      for (const m of this.pseudo()) { const u = this._do(m); const k = this.kingSq(w); if (!(k >= 0 && this.attacked(k, !w))) res.push(m); this._undo(u); }
      for (const m of res) m.san = this._san(m, res);
      return res;
    }
    _san(m, all) {
      let s;
      if (m.castle) s = m.castle === 'K' ? 'O-O' : 'O-O-O';
      else if (m.piece === 'P') { s = (m.cap ? FILES[fileOf(m.from)] + 'x' : '') + name(m.to) + (m.promo ? '=' + m.promo : ''); }
      else {
        const others = all.filter((o) => o !== m && o.piece === m.piece && o.to === m.to && !o.castle);
        let dis = '';
        if (others.length) { const sameF = others.some((o) => fileOf(o.from) === fileOf(m.from)), sameR = others.some((o) => rankOf(o.from) === rankOf(m.from));
          dis = !sameF ? FILES[fileOf(m.from)] : !sameR ? String(rankOf(m.from)) : name(m.from); }
        s = m.piece + dis + (m.cap ? 'x' : '') + name(m.to);
      }
      const u = this._do(m); const chk = this.inCheck(); let mate = false;
      if (chk) mate = !this.pseudo().some((x) => { const uu = this._do(x); const k = this.kingSq(this.turn !== 'w'); const ok = !(k >= 0 && this.attacked(k, this.turn === 'w')); this._undo(uu); return ok; });
      this._undo(u);
      return s + (mate ? '#' : chk ? '+' : '');
    }
    move(x) { // SAN string or {from,to,promo}
      const ms = this.moves(); let m;
      if (typeof x === 'string') { const c = x.replace(/[+#!?]/g, '').replace(/0/g, 'O'); m = ms.find((k) => k.san.replace(/[+#]/g, '') === c); }
      else m = ms.find((k) => k.from === x.from && k.to === x.to && (!k.promo || k.promo === (x.promo || 'Q')));
      if (!m) return null;
      this.hist.push(this._do(m)); return m;
    }
    undo() { const u = this.hist.pop(); if (u) this._undo(u); return !!u; }
  }
  const api = { Game, sq, name };
  if (typeof module !== 'undefined') module.exports = api; else root.MiniChess = api;
})(this);
