// What a choice may be filled with. Used by the builder screens, the quick/random builder, and the tests.
import { parseMod } from './mods.js';
import { SKILLS, DMG, AB, ABN, cap, FEATCAT, SLOTS } from './rules.js';
import { toolOpts, spellMatch, srcOn, edOn, unmet, LANGS, norm, compute, missing, spellPool, mcUnmet } from './engine.js';

const CATF = { origin: 'O', fighting: 'F', epic: 'E' };
export function optionsFor(q, S, c, db) {
  const mine = v => q.val.includes(v), sk = S.prof.skills, own = q.F ? q.F.n : q.label;
  const others = (o, v) => o && o.from.some(f => f !== own); // proficient from something else
  const skillOpt = (l, exp) => l.map(s => { const o = sk[s]; const dup = !mine(s) && o && o.p >= 1; return { v: s, n: cap(s), sub: ABN[SKILLS[s]] || 'Tool', dis: exp ? 0 : dup, why: dup ? 'Already proficient' : '' }; });
  const L = q.from === 'any' || !q.from ? Object.keys(SKILLS) : String(q.from).split(',').map(s => s.trim());
  switch (q.type) {
    case 'skill': { const a = skillOpt(L); return a.filter(z => !z.dis).length >= q.n || L.length === 18 ? a : [...a, ...skillOpt(Object.keys(SKILLS).filter(s => !L.includes(s))).map(z => ({ ...z, sub: 'Replacement: you already have the listed skills' }))]; }
    case 'skillexp': return skillOpt(L);
    case 'skillorexp': return L.map(s => ({ v: s, n: cap(s), sub: sk[s] && sk[s].p >= 1 && !mine(s) ? 'Becomes Expertise' : 'Proficiency', dis: !mine(s) && sk[s] && sk[s].p >= 2 }));
    case 'exp': { const src = q.from === 'prof' ? Object.keys(SKILLS) : L; const o = src.map(s => { const p = (sk[s] || {}).p || 0; const no = p < 1, dup = p >= 2 && !mine(s); return { v: s, n: cap(s), sub: ABN[SKILLS[s]], dis: no || dup, why: no ? 'Not proficient' : dup ? 'Already has Expertise' : '' }; }); if (q.from === 'prof' && /rogue14|bard14/.test(q.F.clsId || '') && q.F.clsId === 'rogue14') { const t = S.prof.tools["thieves' tools"]; if (t) o.push({ v: "thieves' tools", n: "Thieves' Tools", sub: 'Tool' }); } return o; }
    case 'tool': return toolOpts(db, q.from).map(t => { const o = S.prof.tools[t]; const dup = o && !mine(t); return { v: t, n: cap(t), dis: dup, why: dup ? 'Already proficient' : '' }; });
    case 'skillortool': return [...skillOpt(Object.keys(SKILLS)), ...toolOpts(db, 'any').map(t => { const dup = S.prof.tools[t] && !mine(t); return { v: t, n: cap(t), sub: 'Tool', dis: dup, why: dup ? 'Already proficient' : '' }; })];
    case 'skillorlang': return [...skillOpt(L), ...LANGS.map(t => ({ v: t, n: cap(t), sub: 'Language', dis: S.prof.langs.has(t) && !mine(t) }))];
    case 'lang': return LANGS.map((t, i) => { const dup = S.prof.langs.has(t) && !mine(t); return { v: t, n: cap(t), sub: i < 10 ? 'Standard' : i < 19 ? 'Rare' : 'Setting', dis: dup, why: dup ? 'Already known' : '' }; });
    case 'res': return (q.from === 'any' ? DMG : L).map(t => ({ v: t, n: cap(t) }));
    case 'pick': return q.opts.map(t => ({ v: t, n: ABN[t] || ({ T: 'Tiny', S: 'Small', M: 'Medium', L: 'Large' })[t] || cap(t) }));
    case 'abil': return q.opts.map(t => ({ v: t, n: ABN[t], sub: `${S.ab[t].score}` }));
    case 'asi': return q.opts.map(t => ({ v: t, n: ABN[t], sub: `Now ${S.ab[t].score}` }));
    case 'mastery': return Object.values(db.weapons).filter(w => w.ma && (q.kind !== 'melee' || !w.ranged)).map(w => { const ok = [...S.prof.weapons].some(p => p === w.id || (p.startsWith('simple') && w.simple) || (p === 'martial' && !w.simple) || (/martial\(/.test(p) && !w.simple && (w.pr.includes('light') || (/finesse/.test(p) && w.pr.includes('finesse'))))); return { v: w.id, n: w.n, sub: cap(w.ma), dis: !ok && !mine(w.id), why: ok ? '' : 'Not proficient', x: masteryText(db, w.ma) }; });
    case 'list': return db.lists[q.list].o.map(o => listOpt(o, q, S, c, db));
    case 'feat': case 'asifeat': return featOpts(q, S, c, db);
    case 'spell': return spellOpts(q, S, c, db);
    case 'subrace': return S.species.subs.filter(s => srcOn(c, s.src)).map(s => ({ v: s.id, n: s.n, src: s.src }));
    default: return [];
  }
}
export const masteryText = (db, m) => { const p = db.props['24'][m] || db.props['24'][m + ' '] || Object.entries(db.props['24']).find(([k]) => k.startsWith(m)); return Array.isArray(p) ? (p[1] && Array.isArray(p[1]) ? p[1][1] : p[1]) : ''; };
function listOpt(o, q, S, c, db) { const m = o.m || []; const pre = m.map(x => parseMod(x)).find(x => x.k === 'pre'); const cost = m.map(x => parseMod(x)).find(x => x.k === 'cost'); let why = pre && c.prefs.preFeat !== false ? unmet(pre.a, S, q.cl) : []; const l = db.lists[q.list]; const taken = !q.val.includes(o.n) && !(l.repeat || []).includes(o.n) && S.choices.some(z => z !== q && z.type === 'list' && z.list === q.list && z.val.includes(o.n)); if (taken) why = ['already chosen']; return { v: o.n, n: o.n, x: o.x, src: o.src, srd: o.srd, partial: m.includes('partial'), dis: why.length > 0, why: why.length ? 'Needs ' + why.join(', ') : '', sub: [pre ? 'Needs ' + pre.a.replace(/cl(\d+)/g, 'level $1').replace(/lvl(\d+)/g, 'level $1').replace(/,/g, ', ') : '', cost ? cost.a + ' point' + (cost.a > 1 ? 's' : '') : ''].filter(Boolean).join(' · '), hide: !srcOn(c, o.src), multi: (l.repeat || []).includes(o.n) }; }
export function preText(p) { return !p ? '' : p.split(',').filter(x => x !== 'style').map(x => x.split('/').map(a => a.replace(/^lvl(\d+)$/, 'level $1+').replace(/^(str|dex|con|int|wis|cha)(\d+)$/, (_, s, n) => ABN[s] + ' ' + n + '+').replace(/^feat /, '').replace(/^race /, '').replace(/^spellcasting$/, 'Spellcasting or Pact Magic').replace(/^martial$/, 'martial weapon proficiency').replace(/^(light|medium|heavy)$/, '$1 armor proficiency').replace(/^shield$/, 'shield training')).join(' or ')).join(', '); }
function featOpts(q, S, c, db) {
  const R = c.rules; const ok = f => q.only ? q.only.includes(f.id) : q.type === 'asifeat' ? (f.ed === '24' ? ['G', 'D', 'O', 'DG'].includes(f.cat) || (f.cat === 'F' && S.features.some(F => norm(F.n) === 'fightingstyle')) || (f.cat === 'E' && S.lvl >= 19) : true) : q.cat === 'any' || !q.cat ? true : q.cat === 'epic' ? f.ed === '24' && (f.cat === 'E' || f.cat === 'G' || f.cat === 'O') : f.ed === '24' ? f.cat === CATF[q.cat] : false;
  const cur = q.type === 'asifeat' ? [q.val[1]] : q.val; const all = [...db.feats, ...(c.brew.feats || []).filter(f => !f.auto).map(f => ({ cat: 'G', ed: R, src: 'ANY', pre: '', ...f }))];
  return all.filter(f => ok(f) && !(R === '24' && f.ed === '24' && norm(f.n) === 'abilityscoreimprovement') && (q.only || f.ed === R || c.prefs.legacy !== false)).map(f => { const m = f.m || []; const taken = !cur.includes(f.id) && !m.includes('repeat') && (S.names.has(norm(f.n)) || S.feats.some(z => z.id === f.id)); const bad = c.prefs.preFeat !== false ? unmet(f.pre, S) : []; return { v: f.id, n: f.n, x: f.x, src: f.src, srd: f.srd, ed: f.ed, cat: FEATCAT[f.cat], partial: m.includes('partial'), dis: taken || (!cur.includes(f.id) && bad.length > 0), why: taken ? 'Already taken' : bad.length ? 'Needs ' + bad.join(', ') : '', sub: [FEATCAT[f.cat], preText(f.pre)].filter(Boolean).join(' · '), hide: !srcOn(c, f.src), legacy: f.ed !== R }; }).filter(o => !o.hide || cur.includes(o.v));
}
function spellOpts(q, S, c, db) {
  const k = S.casters.find(o => o.clsId === q.cls); const ed = (k && k.ed) || (q.F && q.F.src && /24|EFA|FRHF|RHW|ABH|LFL|AU|WOW|DROP/.test(q.F.src) ? '24' : q.F && q.F.src && c.rules !== '24' ? '14' : c.rules); const max = k ? (k.type === 'pact' ? k.maxLv : k.maxLv) : 9; const out = [], named = /names=/.test(q.filter), book = /(^|,)book(,|$)/.test(q.filter) && k && (k.picks.book || []).length;
  const taken = new Set(S.choices.filter(z => z !== q && z.type === 'spell' && z.F === q.F).flatMap(z => z.val));
  for (const [id, o] of db.bySpell) { const s = o[ed] || o['24'] || o['14']; if (!spellMatch(s, q.filter, max)) continue; if (!named && (!srcOn(c, s.src) || (s.ed !== ed && c.prefs.legacy === false))) continue; if (book && !k.picks.book.includes(id)) continue; const have = !q.val.includes(id) && (taken.has(id) || S.spells.some(z => z.id === id && z.cast && k && z.cast === k && q.how !== 'will' && !/^\d/.test(q.how || ''))); out.push({ v: id, n: s.n, sp: s, x: s.x, src: s.src, srd: s.srd, dis: have, why: have ? 'Already known' : '', sub: `${s.l ? 'Level ' + s.l : 'Cantrip'} · ${cap(s.s)}` }); }
  return out.sort((a, b) => a.sp.l - b.sp.l || a.n.localeCompare(b.n));
}
export function flexOpts(q) { return q.opts; }

// ---------- quick / random builder: fills every open choice with legal picks
export function autoFill(c, db, rnd = Math.random, o = {}) {
  const pick = a => a[Math.floor(rnd() * a.length)]; const take = (a, n) => { const b = [...a], r = []; while (b.length && r.length < n) r.push(...b.splice(Math.floor(rnd() * b.length), 1)); return r; };
  for (let g = 0; g < (o.max || 400); g++) {
    const S = compute(c, db); const todo = S.pending.filter(q => !(o.skip && o.skip(q))); if (!todo.length) break; let did = 0; const seen = new Set();
    for (const q of todo) {
      if (q.type === 'subclass') { const K = q.cls; const L = db.subs.filter(s => s.c === K && srcOn(c, s.src) && (o.any || !s.partial)); const E = c.classes.find(k => k.id === K); if (L.length) { E.sub = pick(L).id; did++; } break; }
      if (q.type === 'subrace') { const L = S.species.subs.filter(s => srcOn(c, s.src)); c.species.sub = pick(L.length ? L : S.species.subs).id; did++; break; }
      const prim = S.classes[0] ? S.classes[0].K.prim.split(/[/,]/) : ['str']; const rank = [...new Set([...prim, 'con', 'dex', 'wis', 'cha', 'int', 'str'])];
      if (q.type === 'flex') { const L = rank.filter(a => q.opts.includes(a)); c.ch[q.path] = rnd() < 0.7 ? ['2+1', L[0], L[1]] : ['1x3', L[0], L[1], L[2]]; did++; break; }
      if (q.type === 'asifeat') { const f = optionsFor(q, S, c, db).filter(z => !z.dis && (o.any || !z.partial) && z.v.indexOf('ability-score') < 0); if (f.length && rnd() < (o.featRate ?? 0.5)) c.ch[q.path] = ['feat', pick(f).v]; else { const L = rank.filter(a => S.ab[a].score < 20); c.ch[q.path] = S.ab[L[0]].score <= 18 ? ['asi', L[0], L[0]] : ['asi', L[0], L[1] || L[0]]; } did++; break; }
      if (q.type === 'asi2') { const L = rank.filter(a => S.ab[a].score < 20); c.ch[q.path] = [L[0], L[1] || L[0]]; did++; break; }
      if (q.type === 'asiamts') { c.ch[q.path] = rank.slice(0, q.n); did++; break; }
      if (q.type === 'asi') { const L = rank.filter(a => q.opts.includes(a) && !q.val.includes(a)); c.ch[q.path] = [...q.val, ...L].slice(0, q.n); did++; break; }
      let L = optionsFor(q, S, c, db).filter(z => !z.dis && !z.hide && !q.val.includes(z.v) && (o.any || !z.partial)); if (q.type === 'lang') { const st = L.filter(z => z.sub === 'Standard'); if (st.length >= q.n) L = st; } const need = q.n - q.val.filter(Boolean).length; const got = take(L, q.type === 'list' ? 1 : need).map(z => z.v); if (!got.length) { seen.add(q.path); continue; } c.ch[q.path] = [...q.val.filter(Boolean), ...got]; did++; break;
    }
    if (!did) return [...seen];
  }
  return [];
}
/** picks spells for every caster up to its limits */
export function autoSpells(c, db, rnd = Math.random) {
  const S = compute(c, db); const take = (a, n) => { const b = [...a], r = []; while (b.length && r.length < n) r.push(...b.splice(Math.floor(rnd() * b.length), 1)); return r; };
  for (const o of S.casters) { const have = new Set(S.spells.filter(s => s.always).map(s => s.id)); const p = (c.spells[o.clsId] ||= {}); const ok = s => !s.off && !have.has(s.id) && !s.partial; const can = spellPool(c, db, o, 0).filter(ok), lv = spellPool(c, db, o, 1).filter(ok); const fill = (cur, pool, n) => { const k = (cur || []).slice(0, n); return [...k, ...take(pool.filter(s => !k.includes(s.id)), n - k.length).map(s => s.id)]; };
    p.can = fill(p.can, can, o.canMax); if (o.mode === 'known') p.known = fill(p.known, lv, o.knownMax); else if (o.book) { p.book = fill(p.book, lv, Math.max(o.bookMin, (p.book || []).length)); p.prep = fill((p.prep || []).filter(x => p.book.includes(x)), lv.filter(s => p.book.includes(s.id)), o.prepMax); } else p.prep = fill(p.prep, lv, o.prepMax); }
}
export { missing, mcUnmet };
