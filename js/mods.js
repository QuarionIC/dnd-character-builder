// Parser for the compact effect strings in data/*.json ("mods") and for number/dice expressions.
const VARS = ['attuned', 'floor', 'ceil', 'satk', 'min', 'max', 'str', 'dex', 'con', 'int', 'wis', 'cha', 'scm', 'sdc', 'lvl', 'pb', 'cl', 'sl', 'hd'];
const cache = new Map();

/** "list?{2:4,6:5}:plans24#3" -> {k:'list', c:'{2:4,6:5}', a:'plans24', lv:3} */
export function parseMod(s) {
  if (cache.has(s)) return cache.get(s);
  const m = /^([a-z]+[0-9a-z]*\+?)/i.exec(s);
  if (!m) throw new Error('bad mod: ' + s);
  let i = m[0].length; const o = { k: m[1], raw: s };
  if (s[i] === '?') {
    let d = 0, j = ++i;
    for (; j < s.length; j++) { const c = s[j]; if ('{(['.includes(c)) d++; else if ('})]'.includes(c)) d--; else if (c === ':' && !d) break; }
    o.c = s.slice(i, j) || '1'; i = j;
  }
  if (s[i] === ':') { let a = s.slice(i + 1); const l = /#(\d+)$/.exec(a); if (l) { o.lv = +l[1]; a = a.slice(0, -l[0].length); } o.a = a; }
  else if (i < s.length) { const l = /^#(\d+)$/.exec(s.slice(i)); if (l) o.lv = +l[1]; else throw new Error('bad mod tail: ' + s); }
  cache.set(s, o); return o;
}

/** split on a separator at bracket depth 0 */
export function splitTop(s, sep) {
  const r = []; let d = 0, st = 0;
  for (let i = 0; i < s.length; i++) { const c = s[i]; if ('{(['.includes(c)) d++; else if ('})]'.includes(c)) d--; else if (c === sep && !d) { r.push(s.slice(st, i)); st = i + 1; } }
  r.push(s.slice(st)); return r;
}

/** "{1:lr,5:sr}" lookups that hold words or numbers */
export function pickTable(s, ctx) {
  s = String(s).trim();
  if (!s.startsWith('{')) return s;
  let v = null;
  for (const p of splitTop(s.slice(1, -1), ',')) {
    const i = p.indexOf(':'); let k = p.slice(0, i).trim(); const useL = k[0] === 'L'; if (useL) { k = k.slice(1); ctx = { ...ctx, _L: 1 }; }
    const lv = ctx._L ? ctx.lvl : ctx.cl; if (lv >= +k) v = p.slice(i + 1).trim();
  }
  return v;
}

class P {
  constructor(s, ctx) { this.s = s.replace(/\s+/g, ''); this.i = 0; this.x = ctx; }
  peek() { return this.s[this.i]; }
  err(m) { throw new Error(`expr "${this.s}" @${this.i}: ${m}`); }
  sum() { let a = this.prod(); for (;;) { const c = this.peek(); if (c === '+' || c === '-') { this.i++; const b = this.prod(); a = add(a, b, c === '-' ? -1 : 1); } else return a; } }
  prod() { let a = this.fac(); for (;;) { const c = this.peek(); if (c === '*' || c === '/') { this.i++; const b = this.fac(); if (a.d.length || b.d.length) { const k = a.d.length ? b.n : a.n, z = a.d.length ? a : b; a = { n: z.n * k, d: z.d.map(([q, w]) => [q * k, w]) }; } else a = num(c === '*' ? a.n * b.n : a.n / b.n); } else return a; } }
  fac() {
    let v = this.atom();
    while (this.peek() === 'd' && /^d(\d|\{|\()/.test(this.s.slice(this.i))) { this.i++; const f = this.atom(); v = { n: 0, d: [[Math.floor(v.n), Math.floor(f.n)]] }; }
    return v;
  }
  atom() {
    const c = this.peek();
    if (c === '-') { this.i++; const a = this.fac(); return { n: -a.n, d: a.d.map(([q, w]) => [-q, w]) }; }
    if (c === '(') { this.i++; const v = this.sum(); if (this.peek() !== ')') this.err(')'); this.i++; return v; }
    if (c === '{') { let d = 0, j = this.i; for (; j < this.s.length; j++) { if (this.s[j] === '{') d++; if (this.s[j] === '}' && !--d) break; } const t = this.s.slice(this.i, j + 1); this.i = j + 1; const w = pickTable(t, this.x); return w == null ? num(0) : new P(w, this.x).sum(); }
    const n = /^\d+(\.\d+)?/.exec(this.s.slice(this.i)); if (n) { this.i += n[0].length; return num(+n[0]); }
    for (const v of VARS) if (this.s.startsWith(v, this.i)) {
      this.i += v.length;
      if (['floor', 'ceil', 'min', 'max'].includes(v)) {
        if (this.peek() !== '(') this.err('('); this.i++; const a = [this.sum()]; while (this.peek() === ',') { this.i++; a.push(this.sum()); } if (this.peek() !== ')') this.err(')'); this.i++;
        return num(Math[v](...a.map(q => q.n)));
      }
      if (this.x[v] === undefined) this.err('no value for ' + v); return num(this.x[v]);
    }
    this.err('unexpected ' + c);
  }
}
const num = n => ({ n, d: [] });
const add = (a, b, k) => ({ n: a.n + k * b.n, d: [...a.d, ...b.d.map(([q, w]) => [k * q, w])] });

/** numeric value of an expression */
export function ev(s, ctx) { if (typeof s === 'number') return s; const p = new P(String(s), ctx), v = p.sum(); if (p.i < p.s.length) p.err('trailing'); return v.n; }
/** dice value: {n, d:[[count,sides]], t:'trailing words'} */
export function evDice(s, ctx) {
  let t = ''; const m = /^(.*?[\d)}a-z])\s+([a-zA-Z][a-zA-Z ,/().-]*)$/.exec(s.trim()); if (m) { s = m[1]; t = m[2]; }
  const p = new P(s, ctx), v = p.sum(); if (p.i < p.s.length) p.err('trailing');
  const by = new Map(); for (const [q, w] of v.d) if (q) by.set(w, (by.get(w) || 0) + q);
  return { n: Math.floor(v.n), d: [...by].map(([w, q]) => [q, w]).sort((a, b) => b[1] - a[1]), t };
}
export function fmtDice(v) { let s = v.d.map(([q, w], i) => (i && q > 0 ? '+' : '') + q + 'd' + w).join(''); if (v.n || !s) s += (s && v.n >= 0 ? '+' : '') + v.n; return s; }
export const slug = s => s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
