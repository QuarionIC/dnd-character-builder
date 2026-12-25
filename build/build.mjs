#!/usr/bin/env node
// Compiles src-data/ (compact text files + SRD JSON) into data/*.json, and refuses to finish if anything doesn't resolve.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { parseMod, slug, splitTop, ev, evDice, pickTable } from '../js/mods.js';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), S = path.join(ROOT, 'src-data'), D = path.join(ROOT, 'data');
const rd = f => fs.readFileSync(path.join(S, f), 'utf8'), js = f => JSON.parse(rd(f));
const errs = [], warns = []; const E = (...a) => errs.push(a.join(' ')), Wn = (...a) => warns.push(a.join(' '));
const srd = js('srd/features.json'), nl = s => s.replace(/\\n/g, '\n');
const P = ed => ed === '24' ? 'srd-2024_' : 'srd_', norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');

// ---- feature lines
function feat(line, o = {}) {
  const p = line.split(' ;; '); let head = p[0], mods = (p.slice(1).join(' ; ') || '').split(' ; ').map(x => x.trim()).filter(Boolean);
  let x = null; const i = head.indexOf(' :: '); if (i >= 0) { x = nl(head.slice(i + 4)); head = head.slice(0, i); } else if (head.endsWith(' ::')) { head = head.slice(0, -3); x = ''; }
  let n = head.trim(), srdName = n; const a = /^(.*?)<(.*)>$/.exec(n); if (a) { n = a[1].trim(); srdName = a[2]; }
  const f = { n }; if (x != null) f.x = x; else f._srd = srdName;
  if (mods.length) f.m = mods; return Object.assign(f, o);
}
function srdFind(list, name, lv) { const h = list.filter(z => norm(z[0]) === norm(name)); if (!h.length) return null; return (lv != null && h.find(z => z[1].includes && z[1].includes(lv))) || h[0]; }
function option(text, name) { // one option out of a long SRD feature
  const ls = text.split('\n'), key = norm(name.replace(/\s*\(.*\)$/, '')); let st = -1, inl = '';
  const head = l => { let m = /^#{2,6}\s*(.+?)\s*$/.exec(l); if (m) return [m[1].replace(/\*/g, ''), '', 'h']; m = /^(?:- )?(\*{2,3})_?([^*]{2,70}?)[.:]?_?\1[.:]?\s*(.*)$/.exec(l); return m ? [m[2], m[3], 'b' + m[1].length] : null; };
  for (let i = 0; i < ls.length; i++) { const h = head(ls[i]); if (h && norm(h[0].replace(/\s*\(.*\)$/, '')) === key) { st = i; inl = h[1]; const out = [inl]; for (let j = i + 1; j < ls.length; j++) { const g = head(ls[j]); if (g && g[2] === h[2]) break; out.push(ls[j]); } return out.join('\n').trim(); } }
  return null;
}
function fill(f, list, lv, where) { if (!('_srd' in f)) return; const h = srdFind(list || [], f._srd, lv) || (/^(Ability Score Improvement|Epic Boon)$/.test(f._srd) && srdFind(srd.cls['24']['srd-2024_wizard'], f._srd)); if (!h) { if ((f.m || []).includes('subclass')) f.x = ''; else E('no SRD text:', where, f.n, `<${f._srd}>`); } else { f.x = h[h.length === 2 ? 1 : 2]; f.srd = 1; } delete f._srd; }

// ---- classes
const kv = s => { const o = {}; for (const t of s) { const i = t.indexOf('='); if (i > 0) o[t.slice(0, i).trim()] = t.slice(i + 1).trim(); else if (t.trim()) o[t.trim()] = 1; } return o; };
const bars = s => s.split(' | ').map(x => x.trim());
const lines = f => rd(f).split('\n').filter(l => l.trim() && !l.startsWith('# '));
const classes = {}, subs = [];
{ let c = null;
  for (const l of lines('classes.txt')) {
    if (l.startsWith('@class')) { const p = bars(l.slice(7)), k = kv(p.slice(4)); c = classes[p[0]] = { id: p[0], n: p[1], ed: p[2], src: p[3], hd: +k.hd, saves: k.saves.split(','), prim: k.prim, mc: k.mc, f: [] }; continue; }
    const m = /^(armor|weapons|skills|tools|mcprof|equip|cast|cantrips|prepared|known|book|slots)\b ?(.*)$/.exec(l);
    if (m) { const [, k, v] = m;
      if (k === 'skills') { const q = /^(\d+): (.*)$/.exec(v); c.skills = [+q[1], q[2]]; }
      else if (k === 'armor' || k === 'weapons') c[k] = v.split(',').map(x => x.trim()).filter(x => x && x !== 'none');
      else if (k === 'tools') c.tools = v; else if (k === 'mcprof') c.mcprof = v.split(' ; ').map(x => x.trim());
      else if (k === 'equip') c.equip = v.split(' | ').map(x => { const q = /^(\w): (.*)$/.exec(x.trim()); return [q[1], q[2]]; });
      else if (k === 'cast') { const p = bars(v); c.cast = { type: p[0], ab: p[1], mode: p[2], ...kv(p.slice(3)) }; }
      else c[k] = v; continue; }
    const q = /^(\d+) (.*)$/.exec(l); if (!q) { E('class line?', l.slice(0, 80)); continue; }
    const f = feat(q[2], { lv: +q[1] }); fill(f, srd.cls[c.ed][P(c.ed) + c.id.replace(/14$/, '')], f.lv, c.id); c.f.push(f);
  } }
const subPk = {}; for (const ed of ['14', '24']) for (const pk of Object.keys(srd.cls[ed])) subPk[ed + norm(pk.replace(/^srd(-2024)?_/, ''))] = pk;
for (const file of ['sub24a', 'sub24b', 'sub24c', 'sub14a', 'sub14b', 'sub14c', 'sub14d']) { let s = null;
  for (const l of lines(file + '.txt')) {
    if (l.startsWith('@sub ')) { const p = bars(l.slice(5)), cl = classes[p[0]]; if (!cl) { E('sub class?', l); continue; }
      s = { c: p[0], n: p[1], src: p[2], ed: cl.ed, f: [] }; s.id = slug(p[1]) + '-' + cl.ed; if (subs.some(z => z.id === s.id && z.c === s.c)) s.id += '-' + slug(p[2]);
      for (const x of p.slice(3)) { if (x.startsWith('cast=')) { const q = splitTop(x.slice(5), ',').map(z => z.trim()); s.castRaw = x.slice(5); s.cast = { type: q[0], ab: q[1], mode: q[2], list: q[3] }; for (const r of q.slice(4)) { const m = /^(cantrips|prepared|known|schools) ?=?(.*)$/.exec(r); if (m) { s.cast._k = m[1]; s.cast[m[1]] = m[2]; } else if (/^free/.test(r)) { s.cast._k = 'free'; s.cast.free = r.replace(/^free ?=?/, ''); } else s.cast[s.cast._k] += ',' + r; } delete s.cast._k; }
        else if (/^\d+=/.test(x)) s.spells = x.split(';').map(z => { const [a, b] = z.split('='); return [+a, b.split(',').map(y => y.trim())]; });
        else if (x === 'partial') s.partial = 1; else E('sub header?', p[1], x); }
      subs.push(s); continue; }
    const q = /^(\d+) (.*)$/.exec(l); if (!q) { E('sub line?', file, l.slice(0, 80)); continue; }
    const f = feat(q[2], { lv: +q[1] });
    if ('_srd' in f) { const key = s.ed + norm(s.n.replace(/^(College of|Circle of the|Circle of|Path of the|Path of|Oath of the|Oath of|Way of the|Way of|Warrior of the|Warrior of|School of|The|Order of|)\s*/i, '')); let pk = Object.keys(srd.cls[s.ed]).find(z => norm(z.replace(/^srd(-2024)?_/, '')) === norm(s.n)) || Object.keys(srd.cls[s.ed]).find(z => s.ed + norm(z.replace(/^srd(-2024)?_/, '')) === key || norm(z).endsWith(norm(s.n)) || (key.length > 5 && norm(z).endsWith(key.slice(2)))); if (!pk) E('no SRD subclass', s.n); fill(f, srd.cls[s.ed][pk], f.lv, s.n); }
    s.f.push(f);
  } }

for (const s of subs) if (s.f.some(f => (f.m || []).some(m => m === 'partial' || m.startsWith('partial')))) s.partial = 1;

// ---- option lists
const lists = {}; { let c = null, body = null;
  const allF = {}; for (const ed of ['14', '24']) for (const a of Object.values(srd.cls[ed])) for (const z of a) allF[z[3]] = z[2];
  for (const l of lines('lists.txt')) {
    if (l.startsWith('@list ')) { const p = bars(l.slice(6)), k = kv(p.slice(1)); c = lists[p[0]] = { o: [] }; c.srdpk = k.srd; if (k.repeat) c.repeat = k.repeat.split(','); body = k.srd ? allF[k.srd] : null; if (k.srd && !body) E('list srd?', p[0], k.srd); continue; }
    const f = feat(l); const m = /^(.*?) \[([A-Z0-9]+)\]$/.exec(f.n); if (m) { f.n = m[1]; f.src = m[2]; if (f._srd) f._srd = f._srd.replace(/ \[[A-Z0-9]+\]$/, ''); }
    if ('_srd' in f) { const t = body && option(body, f._srd); if (t) { f.x = t; f.srd = 1; } else if (Object.keys(lists).pop() === 'plans24') { f.item = f._srd; f.x = ''; } else E('no SRD option', Object.keys(lists).pop(), f.n); delete f._srd; }
    c.o.push(f);
  } for (const c of Object.values(lists)) delete c.srdpk; }

// ---- species
const species = []; { let r = null, t = null;
  const hdr = (p, o) => { for (const x of p) { if (x.startsWith('type=')) o.type = x.slice(5); else if (x.startsWith('srd=')) o._pk = x.slice(4); else if (x.startsWith('asi==')) { o.asi = x.slice(5); o.asiOver = 1; } else if (x.startsWith('asi=')) o.asi = x.slice(4); else if (x.startsWith('lang=')) o.lang = x.slice(5); else if (x.startsWith('drop=')) o.drop = x.slice(5).split(',').map(y => y.trim()); else if (x === 'noheavy') o.noheavy = 1; else if (x === 'partial') o.partial = 1; else if (/^speed=/.test(x)) o.speed = +x.slice(6); else if (x) E('species header?', o.n, x); } };
  for (const l of lines('species.txt')) {
    if (l.startsWith('@race ')) { const p = bars(l.slice(6)); r = { n: p[0], src: p[1], ed: p[2], size: p[3].split('/'), speed: +p[4], f: [], subs: [] }; hdr(p.slice(5), r); r.id = slug(p[0]) + '-' + slug(p[1]); species.push(r); t = r; continue; }
    if (l.startsWith('@subrace ')) { const p = bars(l.slice(9)); t = { n: p[0], src: p[1], f: [] }; hdr(p.slice(2), t); t.id = slug(p[0]) + '-' + slug(p[1]); if (r.subs.some(z => z.id === t.id)) E('dup subrace', r.n, t.n); r.subs.push(t); continue; }
    const f = feat(l); const m = /^(.*?) #(\d+)$/.exec(f.n); if (m) { f.n = m[1]; f.lv = +m[2]; if (f._srd) f._srd = f._srd.replace(/ #\d+$/, ''); }
    if ('_srd' in f) { const pks = [t._pk, r._pk].filter(Boolean); let ok = 0; for (const pk of pks) { const h = srdFind(srd.species[r.ed][pk] || [], f._srd); if (h) { f.x = h[1]; f.srd = 1; ok = 1; break; } } if (!ok) E('no SRD trait', r.n, t.n, f.n); delete f._srd; }
    t.f.push(f);
  } for (const r of species) { delete r._pk; for (const s of r.subs) delete s._pk; if (!r.subs.length) delete r.subs; } }

// ---- feats
const feats = []; { let ed = '24';
  for (const l of lines('feats.txt')) { if (l.startsWith('@feats')) { ed = l.split(' ')[1]; continue; }
    const cut = l.search(/ (::|;;) /); const p = bars(cut < 0 ? l : l.slice(0, cut)); const f = feat(p[0] + (cut < 0 ? '' : l.slice(cut)));
    f.src = p[1]; f.ed = ed; f.cat = p[2]; f.pre = p[3] === '-' ? '' : (p[3] || ''); f.id = slug(f.n) + '-' + ed; if (feats.some(z => z.id === f.id)) f.id += '-' + slug(f.src);
    if ('_srd' in f) { const h = srd.feats[ed][f._srd]; if (h) { f.x = [h.desc, ...h.b.map(b => (b[0] && b[0].length < 50 ? `**${b[0].replace(/\.$/, '')}.** ` : '') + b[1])].filter(Boolean).join('\n\n'); f.srd = 1; } else E('no SRD feat', ed, f.n); delete f._srd; }
    feats.push(f); } }

// ---- backgrounds
const bgs = []; { let ed = '24'; for (const l of lines('backgrounds.txt')) { if (l.startsWith('@bg')) { ed = l.split(' ')[1]; continue; }
  const cut = l.indexOf(' :: '); const p = bars(cut < 0 ? l : l.slice(0, cut)); const b = { n: p[0], src: p[1], ed };
  if (ed === '24') { b.ab = p[2] === '?' ? null : p[2].split(','); b.feat = p[3].split('/'); b.skills = p[4]; b.tools = p[5]; if (p[6]) b.equip = p[6]; if (!b.ab || p[5] === '?' || ['LFL', 'DROP', 'AU'].includes(b.src)) b.partial = 1; }
  else { b.skills = p[2]; b.tools = p[3]; b.lang = p[4]; b.equip = p[5] === '-' ? '' : p[5]; const f = feat(p[6] + l.slice(cut)); b.f = f; }
  b.id = slug(b.n) + '-' + slug(b.src); if (bgs.some(z => z.id === b.id)) b.id += '-' + ed; bgs.push(b); } }

// ---- spells
const TCE = { bard: 'color spray,command,aid,enlarge/reduce,mirror image,intellect fortress,mass healing word,slow,phantasmal killer,rary\'s telepathic bond,heroes\' feast,dream of the blue veil,prismatic spray,antipathy/sympathy,prismatic wall', cleric: 'aura of vitality,spirit shroud,aura of life,aura of purity,summon celestial,sunbeam,sunburst,power word heal', druid: 'protection from evil and good,augury,continual flame,enlarge/reduce,summon beast,aura of vitality,elemental weapon,revivify,summon fey,divination,fire shield,summon elemental,cone of cold,flesh to stone,symbol,incendiary cloud', paladin: 'gentle repose,prayer of healing,warding bond,spirit shroud,summon celestial', ranger: 'entangle,searing smite,aid,enhance ability,gust of wind,magic weapon,summon beast,elemental weapon,meld into stone,revivify,summon fey,dominate beast,summon elemental,greater restoration', sorcerer: 'grease,flame blade,flaming sphere,magic weapon,intellect fortress,vampiric touch,fire shield,bigby\'s hand,flesh to stone,otiluke\'s freezing sphere,dream of the blue veil,demiplane,blade of disaster', warlock: 'intellect fortress,spirit shroud,summon fey,summon shadowspawn,summon undead,summon aberration,mislead,planar binding,teleportation circle,summon fiend,tasha\'s otherworldly guise,dream of the blue veil,blade of disaster,gate,weird', wizard: 'augury,enhance ability,speak with dead,divination' };
const ord = n => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
const txt = {}; for (const ed of ['14', '24']) for (const l of rd(`spells${ed}.txt`).split('\n')) if (l.includes(' :: ')) { const f = feat(l); txt[ed + f.n] = f; }
const AT = { fire: 1 };
const spells = js('srd/spells.json').map(s => { const o = { ...s }; if (o.up) { o.x += '\n\n' + (s.l ? (s.ed === '24' ? '**Using a Higher-Level Spell Slot.** ' : '**At Higher Levels.** ') : (s.ed === '24' ? '**Cantrip Upgrade.** ' : '')) + o.up; } delete o.up; return o; });
for (const s of js('spellfacts.json')) { const f = txt[s.ed + s.id]; if (!f) { E('no spell text', s.ed, s.id); continue; } let x = f.x; const o = { ...s }; if (o.m && typeof o.m === 'string') o.m = o.m.replace(/\.$/, '').replace(/^(A|An|One|Two|Three|Four|Five|Some|The|At|Several|Seven|Six|Ink|Holy|Powdered) /, z => z.toLowerCase()); const g = k => (f.m || []).filter(z => z.startsWith(k + ':')).map(z => z.slice(k.length + 1))[0];
  const dmg = g('dmg'), heal = g('heal'), atk = g('atk'); const up = (dmg || heal || '').split('|'); const main = up[0].trim();
  if (atk) o.atk = atk === 'w' ? 2 : 1; if ((f.m || []).includes('partial')) o.partial = 1; const st = g('stat'); if (st) o.stat = st;
  const dm = /^([\ddd+]*\d*d\d+(?:\+\d*d\d+)?(?:\+mod)?|\d+)(?: (.*))?$/.exec(main); if (dm && dm[1] && up[1] !== undefined || (dm && /d/.test(dm[1]))) { o[heal ? 'hl' : 'dm'] = [dm[1], dm[2] || '']; if (up[1] === 'c') o.dmu = { pl: Object.fromEntries([5, 11, 17].map((l, i) => [l, dm[1].replace(/^(\d+)d/, (_, q) => (+q * (i + 2)) + 'd')])) }; else if (/^\+\d+d\d+$/.test(up[1] || '')) { const [, a, b] = /^\+(\d+)d(\d+)$/.exec(up[1]); const base = /^(\d+)d(\d+)$/.exec(dm[1]); if (base && base[2] === b) { o.dmu = { sl: {} }; for (let l = s.l + 1; l <= 9; l++) o.dmu.sl[l] = (+base[1] + (l - s.l) * a) + 'd' + b; } else o.dmup = up[1]; } }
  x = x.replace(/\{c\}/, () => { const q = /(\d*)d(\d+)/.exec(main); return `\n\n**Cantrip upgrade:** ${[2, 3, 4].map(k => k * (+q[1] || 1) + 'd' + q[2]).join('/')} at levels 5/11/17.`; });
  x = x.replace(/\s*\{u ([^}]*)\}/, (_, t) => `\n\n**Upcast** (each slot level above ${s.l}): ${t}.`);
  x = x.replace(/\{sum ([^|]*)\|([^}]*)\}/, (_, n, forms) => `Summons the ${n} in a free space in sight, using its stat block (add it from Extras)${forms ? `. Form: ${forms}` : ''}. It is an ally that acts right after your turn and obeys your spoken commands (no action); with none it Dodges and avoids danger. It vanishes at 0 HP or when the spell ends.\n\n**Upcast:** the slot's level counts as the spell's level in its stat block.`);
  if (/\{[cus] ?/.test(x)) E('macro left', s.id, x.slice(0, 80)); o.x = x; spells.push(o); }
{ // Arcana Unleashed (names, levels, schools, lists only)
  const CL = { Art: 'artificer', Brd: 'bard', Clr: 'cleric', Drd: 'druid', Pal: 'paladin', Rgr: 'ranger', Sor: 'sorcerer', Wlk: 'warlock', Wiz: 'wizard' }, SC = { abj: 'abjuration', conj: 'conjuration', div: 'divination', ench: 'enchantment', evoc: 'evocation', illus: 'illusion', necro: 'necromancy', trans: 'transmutation' };
  for (const l of lines('spellsAU.txt')) { const p = bars(l); const id = p[1].toLowerCase(); const cls = p[3] === 'all' ? Object.values(CL) : p[3].split('/').map(c => CL[c]); const old = spells.find(s => s.id === id && s.ed === '14');
    spells.push({ id, n: p[1], ed: '24', src: p[4] || 'AU', l: +p[0], s: SC[p[2]], t: old ? old.t.replace('1 action', 'Action').replace('1 bonus action', 'Bonus Action').replace('1 reaction', 'Reaction') : '?', r: old ? old.r : '?', v: old ? old.v : 0, so: old ? old.so : 0, m: old ? old.m : '', c: old ? old.c : 0, d: old ? old.d : '?', rit: old ? old.rit : 0, cls, partial: 1, x: (p[5] ? nl(p[5]) + '\n\n' : '') + (old ? `**Unverified for this book.** An earlier published version (${old.src}) reads:\n\n${old.x}` : '**Unverified.** Level, school, and class lists are confirmed; the effect is not. Paste the text from your copy.'), ...(old && old.dm ? { dm: old.dm, dmu: old.dmu } : {}), ...(old && old.sv ? { sv: old.sv } : {}) }); } }
for (const s of spells) { if (s.ed === '14') for (const [c, v] of Object.entries(TCE)) if (v.split(',').includes(s.id) && !s.cls.includes(c)) (s.tce ||= []).push(c); if (s.atk === undefined && /(ranged|melee) spell attack/i.test(s.x)) s.atk = 1; }
const HEAL = { 'cure wounds': ['2d8', '1d8', 2, 1], 'healing word': ['2d4', '1d4', 2, 1], 'mass healing word': ['2d4', '1d4', 1, 1], 'mass cure wounds': ['5d8', '3d8', 1, 1], 'prayer of healing': ['2d8', '2d8', 1, 1] };
for (const s of spells) if (s.srd && HEAL[s.id]) { const [a, b, u24, u14] = HEAL[s.id], base = s.ed === '24' ? a : b, u = s.ed === '24' ? u24 : u14, [q, w] = base.split('d').map(Number); s.hl = [base + (s.id === 'prayer of healing' && s.ed === '24' ? '' : '+mod'), 'healing']; delete s.dm; s.dmu = { sl: {} }; for (let l = s.l + 1; l <= 9; l++) s.dmu.sl[l] = (q + (l - s.l) * u) + 'd' + w; }
for (const s of spells) if (s.dm && !s.dm[1] && !s.hl && /regain/i.test(s.x.slice(0, 400))) { s.hl = [s.dm[0], 'healing']; delete s.dm; }
for (const s of spells) { if (s.srd) { const a = /(melee|ranged) spell attack/i.test(s.x) || (/make a (melee|ranged)? ?attack|spell attack roll/i.test(s.x) && /spell attack/i.test(s.x)); if (!a) delete s.atk; else s.atk = 1; } if (s.dm && !s.dm[1]) { if (s.x.replace(/ /g, '').includes(s.dm[0])) s.dx = s.dm[0]; delete s.dm; delete s.dmu; } }
const spellIds = new Set(spells.map(s => s.id)); { const u = new Set(); for (const s of spells) { const k = s.id + s.ed; if (u.has(k)) E('dup spell', k); u.add(k); } }

// ---- equipment
const eq = js('srd/equipment.json'); const T = s => s.replace(/’/g, "'");
const W = {}, wn = n => { n = T(n); const m = /^Crossbow, (Hand|Light|Heavy)$/.exec(n); return (m ? m[1] + ' Crossbow' : n).toLowerCase(); };
const priceOf = (ed, k) => Object.values(eq[ed].items).find(i => i.w === k || i.a === k);
for (const ed of ['24', '14']) for (const [k, w] of Object.entries(eq[ed].weapons)) { const it = priceOf(ed, k), id = wn(w.n), pr = w.pr.filter(p => p[2] !== 'Mastery').map(p => p[0].replace(/\s*\(.*/, '').toLowerCase()), ma = w.pr.find(p => p[2] === 'Mastery'); const ver = w.pr.find(p => /versatile/i.test(p[0]));
  const o = { id, n: id.replace(/\b[a-z]/g, c => c.toUpperCase()), d: w.d === '0' || !w.d ? '' : w.d, dt: w.dt, simple: w.simple ? 1 : 0, pr, rg: w.rg ? [w.rg, w.lr] : null, cost: it ? it.cost : 0, wt: it ? it.wt : 0 }; if (ver && ver[1]) o.v = ver[1]; if (ma) o.ma = ma[0].toLowerCase(); o.ranged = pr.includes('ammunition') || id === 'dart' ? 1 : 0; o.src = ed === '24' ? 'PHB24' : 'PHB14';
  if (ed === '24') W[id] = o; else if (!W[id]) W[id] = o; else { const df = {}; for (const f of ['d', 'dt', 'v', 'cost', 'wt']) if (JSON.stringify(o[f]) !== JSON.stringify(W[id][f])) df[f] = o[f] ?? null; if ([...o.pr].sort().join() !== [...W[id].pr].sort().join()) df.pr = o.pr; if (JSON.stringify(o.rg) !== JSON.stringify(W[id].rg)) df.rg = o.rg; if (Object.keys(df).length) W[id].e14 = df; } }
for (const l of lines('weapons.txt')) { const p = bars(l); const id = p[0].toLowerCase(); W[id] = { id, n: p[0], src: p[1], simple: p[2] === 'simple' ? 1 : 0, ranged: p[3] === 'ranged' ? 1 : 0, d: p[4], dt: p[5], pr: p[6] === '-' ? [] : p[6].split(','), rg: p[7] === '-' ? null : p[7].split('/').map(Number), cost: +p[8], wt: +p[9], ...(p[10] ? { v: p[10] } : {}), ...(p[11] ? { x: p[11] } : {}) }; }
const A = {}; for (const ed of ['24', '14']) for (const [k, a] of Object.entries(eq[ed].armor)) { const it = priceOf(ed, k), id = T(a.n).toLowerCase().replace(/ armor$/, '').replace(/^studded leather$/, 'studded leather'); if (A[id]) continue; if (/shield/.test(id)) continue; const cat = it?.x?.match(/(light|medium|heavy)/i)?.[1]?.toLowerCase() || { padded: 'light', leather: 'light', 'studded leather': 'light', hide: 'medium', 'chain shirt': 'medium', 'scale mail': 'medium', breastplate: 'medium', 'half plate': 'medium' }[id] || 'heavy';
  A[id] = { id, n: T(a.n), t: { padded: 'light', leather: 'light', 'studded leather': 'light', hide: 'medium', 'chain shirt': 'medium', 'scale mail': 'medium', breastplate: 'medium', 'half plate': 'medium', 'ring mail': 'heavy', 'chain mail': 'heavy', splint: 'heavy', plate: 'heavy' }[id] || cat, b: a.b, st: a.st ? 1 : 0, str: a.str || 0, cost: it ? it.cost : 0, wt: it ? it.wt : 0 }; }
A.shield = { id: 'shield', n: 'Shield', t: 'shield', b: 2, st: 0, str: 0, cost: 10, wt: 6 }; A['spiked armor'] = { id: 'spiked armor', n: 'Spiked Armor', t: 'medium', b: 14, st: 1, str: 0, cost: 75, wt: 45, src: 'SCAG' };
const G = {}; const CAT = { 'adventuring-gear': 'gear', tools: 'tool', ammunition: 'ammo', 'spellcasting-focus': 'focus', 'arcane-focus': 'focus', 'druidic-focus': 'focus', 'holy-symbol': 'focus', 'equipment-pack': 'pack', mount: 'mount', 'land-vehicle': 'vehicle', waterborne: 'vehicle' };
for (const ed of ['24', '14']) for (const i of Object.values(eq[ed].items)) { if (i.w || i.a) continue; let n = T(i.n).replace(/ \([\d.,]+ (GP|SP|CP|gp)\)$/, ''); const id = n.toLowerCase(); if (G[id]) { if (ed === '14' && !G[id].x) G[id].x = i.x; continue; } G[id] = { id, n, c: CAT[i.cat] || i.cat || 'gear', cost: i.cost, wt: i.wt, x: i.x, ed }; }
for (const l of lines('gear.txt')) { const p = bars(l); const id = p[0].toLowerCase(); if (!G[id]) G[id] = { id, n: p[0], c: p[1], cost: +p[2], wt: +p[3], x: p[4] ? nl(p[4]) : '' }; else { if (p[4]) G[id].con = p[4]; G[id].c = p[1]; } }
// magic items
for (const n of [1, 2, 3]) { const have = new Set(eq['14'].magic.map(m => m.n)); const R3 = ['uncommon', 'rare', 'very rare']; for (const m of eq['24'].magic) if (m.n.endsWith(`(+${n})`) && !have.has(m.n) && (m.a || /^Ammunition/.test(m.n))) { const a14 = m.a && Object.entries(eq['14'].armor).find(([, v]) => norm(v.n).startsWith(norm(eq['24'].armor[m.a].n.replace(/ Armor$/, '')))); eq['14'].magic.push({ ...m, a: a14 ? a14[0] : m.a, own: 1, ra: m.a && !/shield/i.test(m.n) ? ['rare', 'very rare', 'legendary'][n - 1] : R3[n - 1], x: m.a ? `+${n} bonus to AC while ${/shield/i.test(m.n) ? 'holding this shield, on top of its normal bonus' : 'wearing this armor'}.` : `+${n} bonus to attack and damage rolls made with this ammunition. A piece that hits is no longer magical.` }); } }
const texts = [], tix = new Map(); const tid = x => { if (!tix.has(x)) { tix.set(x, texts.length); texts.push(x); } return tix.get(x); };
const magic = []; // printed names that the SRD shortens, and tidier weapon names
const FULL = [[/^Apparatus of the Crab$/, 'Apparatus of Kwalish'], [/^Efficient Quiver$/, 'Quiver of Ehlonna'], [/^Handy Haversack$/, "Heward's Handy Haversack"], [/^Instant Fortress$/, "Daern's Instant Fortress"], [/^Iron Bands( of Binding)?$/, 'Iron Bands of Bilarro'], [/^Marvelous Pigments$/, "Nolzur's Marvelous Pigments"], [/^Restorative Ointment$/, "Keoghtom's Ointment"], [/^Feather Token/, "Quaal's Feather Token"], [/^Mysterious Deck$/, 'Deck of Many Things'], [/Obsidian Stead/, 'Obsidian Steed'], [/\(silver\)/, '(Silver)'], [/Crossbow-(Hand|Light|Heavy)/, '$1 Crossbow'], [/War-Pick/, 'War Pick'], [/Light-Hammer/, 'Light Hammer'], [/Studded-Leather/, 'Studded Leather'], [/(Chain|Ring|Scale)-(Mail|Shirt)/, '$1 $2'], [/Half-Plate/, 'Half Plate']]; const full = n => FULL.reduce((a, [r, t]) => a.replace(r, t), n);
for (const ed of ['24', '14']) for (const i of eq[ed].magic) i.n = full(i.n);
for (const ed of ['24', '14']) for (const i of eq[ed].magic) { const o = { n: i.n, ed, src: ed === '24' ? 'DMG24' : 'DMG14', srd: 1, ty: i.cat.replace(/-/g, ' '), ra: i.ra || 'varies', t: tid(i.x) }; if (i.at) o.at = 1; if (i.atd) o.atd = i.atd; if (i.wt) o.wt = i.wt; if (i.w) o.w = wn(eq[ed].weapons[i.w].n); if (i.a) { const an = eq[ed].armor[i.a] || eq['24'].armor[i.a]; o.a = /shield/i.test(an.n) ? 'shield' : T(an.n).toLowerCase().replace(/ armor$/, ''); } const b = /\(\+(\d)\)/.exec(i.n) || /\+(\d)$/.exec(i.n); if (b) o.mg = +b[1];
  // corrections to the SRD dataset, each confirmed against two independent copies of the SRD
  if (ed === '24' && /^Armor of (Resistance|Vulnerability) /.test(o.n)) o.at = 1; if (ed === '24' && /^Holy Avenger/.test(o.n)) o.atd = 'Paladin'; if (/^Wand of the War Mage/.test(o.n)) o.atd = 'spellcaster';
  if (ed === '14') { if (/^Horn of Valhalla/.test(o.n)) delete o.at; if (o.n === 'Staff of Swarming Insects') o.ra = 'rare'; if (o.n === 'Staff of the Python') o.ra = 'uncommon'; }
  magic.push(o); }
const IM = {}; for (const l of lines('itemmods.txt')) { const [n, m] = l.split(' :: '); IM[n.trim().toLowerCase()] = m.split(' ; ').map(x => x.trim()); }
const IT = {}; for (const l of lines('itemtext.txt')) { const i = l.indexOf(' :: '); IT[l.slice(0, i).trim().toLowerCase()] = nl(l.slice(i + 4)); }
const ITW = Object.entries(IT).filter(([k]) => k.includes('*')).map(([k, v]) => [new RegExp('^' + k.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + (k.includes('@') ? '' : '@..') + '$'), v]); const usedIT = new Set();
for (const i of js('itemfacts.json')) { const o = { n: i.n, ed: i.ed, src: i.src, ty: i.ty, ra: i.ra }; for (const k of ['pg', 'at', 'atd', 'wt', 'mg', 'w', 'wd', 'ac', 'aty', 'sh', 'xd']) if (i[k] !== undefined) o[k] = i[k]; if (o.w) o.w = o.w.toLowerCase(); const base = i.n.toLowerCase(), own = IT[base + '@' + i.ed] || IT[base] || (ITW.find(([k]) => k.test(base + '@' + i.ed)) || [])[1]; if (own) usedIT.add(own); if (own) { o.t = tid(own); if (/check your book/i.test(own)) o.partial = 1; } else { o.partial = 1; o.t = tid((i.x ? i.x + '\n\n' : '') + '*Numbers only.* The full wording is in the source book; paste it here if you own it.'); } if (i.mods) o.m = i.mods.map(z => { const q = /^skill\+n:(.*):(-?\d+)$/.exec(z); return !q ? z : q[1] === 'init' ? 'init:' + q[2] : q[1] === 'all' ? 'flag:allchecks=' + q[2] : `skmod:${q[1]}:${q[2]}`; }); magic.push(o); }
for (const [k, v] of Object.entries(IT)) if (!usedIT.has(v)) E('itemtext without item:', k);
const KNOWN = new Set('skill exp skill+ skillexp skillorexp skillortool skillorlang tool lang weapon armor save save+ saveasi asi speed fly swim climb burrow dv dv+ bs ts sense res imm vuln cimm ac acf hp init initadv saves adv sadv spell xspells expand markspells act use useof atk roll dc list feat featof mastery atkb dmgb dmgtype extra crit attune skmod savant abil text pre cost repeat opt src replacedby subclass partial flag setab mg xd wpn dmg spellatk spelldc'.split(' '));
// a plain entry is redundant when every version of it is listed
for (const g of ['Defender', 'Holy Avenger']) if (magic.some(m => m.ed === '24' && m.n.startsWith(g + ' ('))) magic.splice(magic.findIndex(m => m.ed === '24' && m.n === g), 1);
const usedIM = new Set(); for (const o of magic) { const b = o.n.toLowerCase(), g = b.replace(/ \(.*\)$/, ''); const fam = [[/^vicious /, 'vicious weapon'], [/^flame tongue /, 'flame tongue'], [/^demon /, 'demon armor'], [/^vorpal /, 'vorpal sword'], [/^frost brand/, 'frost brand']].find(z => z[0].test(b)); const k = [b + '@' + o.ed, b, g + '@' + o.ed, g, fam && fam[1] + '@' + o.ed, fam && fam[1]].find(z => IM[z]); if (k) { const v = IM[k]; o.m = v[0] === '+' ? [...(o.m || []), ...v.slice(1)] : v; usedIM.add(k); }
  if (/^Mithral Armor/.test(o.n)) o.ty = 'armor';
  // the weapon or armor an item always is, when its data doesn't say so
  if (!o.w && !o.a && !o.ac && !o.sh) { const one = /^(?:weapon|armor) \(([^,()]+)\)$/.exec(o.ty), z = one && one[1].toLowerCase(); if (z && W[z]) o.w = z; else if (z && A[z]) o.a = z; else if (o.srd) { const l = o.n.toLowerCase(), h = Object.keys(W).filter(x => new RegExp('^' + x + '\\b|^dwarven thrower$').test(l)); if (/^armor|^shield|^weapon/.test(o.ty) && /shield/.test(l)) o.a = 'shield'; else if (/^mithral armor \((.*)\)/.test(l)) { o.a = /\((.*)\)/.exec(l)[1]; o.ty = 'armor'; } else if (o.ed === '24') { const F = { 'dwarven thrower': 'warhammer', 'sun blade': 'longsword', 'armor of invulnerability': 'plate', 'dragon scale mail': 'scale mail', 'glamoured studded leather': 'studded leather' }[l]; if (F) (W[F] ? (o.w = F) : (o.a = F)); else if (h.length === 1 && /^weapon/.test(o.ty)) o.w = h[0]; } } }
  if (!o.srd) { delete o.xd; delete o.wd; if (/shield/i.test(o.ty) && !o.sh && !o.a) o.sh = 2; const has = (o.m || []).some(z => /^mg:/.test(z)); if (!o.mg && !has && /^(weapon|staff|rod)/.test(o.ty) && !/^(Blood Spear|Bloodrage Greataxe|Hammer of Runic Focus)$/.test(o.n)) { const q = /\+(\d) to attack and damage/.exec(texts[o.t]); if (q) o.mg = +q[1]; } }
  for (const z of o.m || []) { const key = z.split(':')[0]; if (!KNOWN.has(key)) E('item mod', o.n, z); if (['ac', 'hp', 'init', 'fly', 'swim', 'climb', 'burrow', 'dv', 'dv+', 'speed'].includes(key) && !/special/.test(z)) try { const a = z.slice(key.length + 1).split('!')[0]; for (const q of a.replace(/^[+=](?=.)/, '').split('/')) if (q !== '=') ev(q, { lvl: 5, cl: 5, pb: 3, str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1 }); } catch (e) { E('item mod', o.n, z, e.message); } } }
for (const k of Object.keys(IM)) if (!usedIM.has(k)) E('itemmods without item:', k);
{ const seen = new Set(); for (const o of magic) { let id = slug(o.n) + '-' + o.ed; if (seen.has(id)) id += '-' + slug(o.src); if (seen.has(id)) { Wn('dup item', id); let q = 2; while (seen.has(id + q)) q++; id += q; } seen.add(id); o.id = id; } }

for (const f of lists.plans24.o) if (f.item) { const g = norm(f.n.replace(/, (\+\d)/, ' $1').replace(/^(Shield|Weapon|Armor) \+\d$/, '$1')); const m = magic.find(o => o.ed === '24' && norm(o.n) === g) || magic.find(o => o.ed === '24' && norm(o.n).startsWith(g)) || magic.find(o => norm(o.n).startsWith(g)); const pl = /^(Shield|Weapon|Armor), \+(\d)$/.exec(f.n); if (pl) f.x = pl[1] === 'Weapon' ? `+${pl[2]} to attack and damage rolls made with this magic weapon.` : `+${pl[2]} to AC while you ${pl[1] === 'Armor' ? 'wear this armor' : 'hold this Shield, on top of its normal bonus'}.`; else if (/^(Common|Uncommon|Rare) /i.test(f.n)) f.x = 'Any item of this kind from a book you can use. Add the item itself from Equipment.'; else if (m) { f.x = `${m.ty[0].toUpperCase() + m.ty.slice(1)}, ${m.ra}${m.at ? ' (requires Attunement)' : ''}.\n\n` + texts[m.t]; if (m.srd) f.srd = 1; if (m.partial) f.m = [...(f.m || []), 'partial']; } else E('plan item?', f.n); delete f.item; }

// ---- companions
const comps = []; { let c = null; for (const l of lines('companions.txt')) { if (l.startsWith('@comp ')) { const p = bars(l.slice(6)); c = { id: p[0], n: p[1], st: p[2], src: p[3], link: p[4], ac: p[5], hp: p[6], sp: p[7], ab: p[8].split(',').map(Number), a: [] }; if (p[9]) for (const q of p[9].split(/;(?=\w+=)/)) { const i = q.indexOf('='); c[q.slice(0, i)] = q.slice(i + 1); } if (c.opts) c.opts = c.opts.split(','); comps.push(c); const x = { sl: 6, cl: 5, pb: 3, int: 3, wis: 3, lvl: 5 }; for (const k of ['ac', 'hp']) try { ev(c[k], x); } catch (e) { E('comp', c.n, k, e.message); } } else { const m = /^([TABR]) (.*?) :: (.*)$/.exec(l); if (!m) E('comp line', l.slice(0, 60)); else c.a.push([m[1], m[2], nl(m[3])]); } } }

// ---- validation of every mod
const SK = 'acrobatics,animal handling,arcana,athletics,deception,history,insight,intimidation,investigation,medicine,nature,perception,performance,persuasion,religion,sleight of hand,stealth,survival'.split(',');
const TOOLS = js('tools.json'); const AB = ['str', 'dex', 'con', 'int', 'wis', 'cha'], DT = 'acid,cold,fire,force,lightning,necrotic,poison,psychic,radiant,thunder,bludgeoning,piercing,slashing'.split(','), CON = 'blinded,charmed,deafened,exhaustion,frightened,grappled,incapacitated,invisible,paralyzed,petrified,poisoned,prone,restrained,stunned,unconscious'.split(',');
const allTools = new Set(Object.values(TOOLS).flat()); const ctxs = [1, 3, 5, 11, 20].map(l => ({ lvl: l, cl: l, pb: 2 + Math.floor((l - 1) / 4), str: 1, dex: 2, con: 1, int: 3, wis: 2, cha: 4, scm: 3, attuned: 1, sl: 3 }));
const tryE = (s, w, dice) => { for (const c of ctxs) try { const v = dice ? evDice(s, c) : ev(s, c); if (!dice && Number.isNaN(v)) throw new Error('NaN'); } catch (e) { E('expr', w, s, e.message); return; } };
const spOk = (s, w) => { s = s.trim(); if (!spellIds.has(s)) E('unknown spell', w, `"${s}"`); };
const resNames = new Set(); const later = [];
export function splitUse(a) { const p = splitTop(a, '/'); let reset = p.pop(), name = null; const q = splitTop(reset, ':'); if (q.length > 1) { reset = q[0]; name = q.slice(1).join(':'); } return { n: p.join('/'), reset, name }; }
function check(f, w) { w += ' › ' + f.n; if (f.x == null) E('no text', w); if (!f.x && !(f.m || []).some(m => m === 'subclass' || m.startsWith('partial'))) Wn('empty text', w); resNames.add(f.n);
  for (const s of f.m || []) { let m; try { m = parseMod(s); } catch (e) { E(w, e.message); continue; } if (!KNOWN.has(m.k)) { E('unknown mod', w, s); continue; }
    const L = (m.a || '').split(',').map(x => x.trim()); if (m.c && !/^\d+x\d+$/.test(m.c)) 0 || (m.k !== 'abil' && tryE(m.c, w + ' count'));
    switch (m.k) {
      case 'skill': case 'exp': case 'skillexp': case 'skillorexp': for (const x of L) if (!SK.includes(x) && !['any', 'prof'].includes(x)) E('skill?', w, s); break;
      case 'tool': for (const x of L.flatMap(y => y.split('/'))) if (!allTools.has(x) && !['artisan', 'instrument', 'gaming', 'any'].includes(x)) E('tool?', w, s); break;
      case 'res': case 'imm': case 'vuln': for (const x of L) if (!DT.includes(x) && !/^nonmagical/.test(x) && x !== 'all' && x !== 'any') Wn('dmg type?', w, s); break;
      case 'cimm': for (const x of L) if (!CON.includes(x) && !['diseased'].includes(x)) E('cond?', w, s); break;
      case 'asi': if (m.a && !m.c) for (const x of m.a.replace(/\/\d+$/, '').split(',')) if (!/^(str|dex|con|int|wis|cha)\+\d+$/.test(x)) E('asi?', w, s); break;
      case 'ac': case 'hp': case 'init': case 'saves': tryE(m.a.replace(/!.*$/, '').replace(/^\+/, ''), w); break;
      case 'acf': tryE(m.a.replace(/\/n?s(!only)?$/, ''), w); break;
      case 'speed': tryE(m.a.replace(/!.*$/, '').replace(/^[+=]/, ''), w); break;
      case 'fly': case 'swim': case 'climb': case 'burrow': if (m.a !== '=') tryE(m.a.replace(/!.*$/, ''), w); break;
      case 'dv': case 'dv+': case 'bs': case 'ts': case 'extra': case 'crit': case 'attune': case 'cost': case 'mastery': tryE(String(m.a).split(k => 0)[0].replace(/:(any|melee)$/, '').split('/')[0].replace(/^\+/, ''), w); break;
      case 'roll': { const i = m.a.indexOf('='); if (i < 0) E('roll?', w, s); else tryE(m.a.slice(i + 1), w, 1); break; }
      case 'use': { const u = splitUse(m.a); tryE(u.n, w); for (const c of ctxs) { const r = pickTable(u.reset, c); if (r && !['lr', 'sr', 'sr1', 'turn', 'round', 'special', 'dawn', 'day'].includes(r)) { E('reset?', w, s); break; } } if (u.name) resNames.add(u.name); break; }
      case 'useof': later.push([m.a.replace(/\*.*$/, ''), w]); break;
      case 'act': if (!/^[ABRFS](:|$)/.test(m.a)) E('act?', w, s); break;
      case 'list': if (!lists[m.a]) E('list?', w, s); break;
      case 'feat': if (!m.c && !feats.some(z => norm(z.n) === norm(m.a))) E('feat?', w, s); break; case 'featof': for (const n of m.a.split('/')) if (!feats.some(z => norm(z.n) === norm(n))) E('featof?', w, n); break;
      case 'spell': { const [a, how] = m.a.split('@'); if (!m.c) a.split(',').forEach(x => spOk(x, w)); else if (!/^(cls|lv|sch|rit|book|atk|names|max|any|src|cls24|conc|t)\b/.test(a)) E('spell filter?', w, s); else { const n = /names=([^,]*)/.exec(a); if (n) n[1].split('/').forEach(x => spellIds.has(x) || later.push(['§' + n[1], w])); } if (how) { const h = how.replace(/#\d+$/, '').replace(/~\w+$/, ''); if (!/^(at|prep|known|count|will|ritual|special|book|slot\d.*|fp\d+|ki\d+|.+\/(lr|sr|sr1|day|dawn|special)\+?)$/.test(h)) E('spell how?', w, s); } break; }
      case 'xspells': case 'expand': case 'markspells': for (const p of m.a.split('|')) p.replace(/^\d+=/, '').split(',').forEach(x => spOk(x, w)); break;
      case 'savant': break;
      case 'atk': if (m.a.split('|').length < 4) E('atk?', w, s); break;
      case 'dc': if (!/^(spell|str|dex|con|int|wis|cha|max\(.*\)|\d+)$/.test(m.a)) E('dc?', w, s); break;
      default: } } }
for (const c of Object.values(classes)) c.f.forEach(f => check(f, c.id)); for (const s of subs) { s.f.forEach(f => check(f, s.c + '/' + s.n)); (s.spells || []).forEach(([, a]) => a.forEach(x => spOk(x, s.n))); }
for (const [k, l] of Object.entries(lists)) l.o.forEach(f => check(f, 'list ' + k)); for (const r of species) { r.f.forEach(f => check(f, r.n)); (r.subs || []).forEach(s => s.f.forEach(f => check(f, r.n + '/' + s.n))); }
feats.forEach(f => check(f, 'feat')); bgs.forEach(b => { if (b.f) check(b.f, 'bg ' + b.n); for (const x of b.skills.split(',')) if (!SK.includes(x) && !/^\?\d:/.test(x)) E('bg skill', b.n, x); if (b.feat) for (const n of b.feat) if (!['darkgift', 'planarpact'].includes(n) && !feats.some(z => norm(z.n) === norm(n.replace(/ \(.*\)$/, '')) && z.ed === '24')) E('bg feat', b.n, n); });
for (const o of magic) if (o.m) for (const s of o.m) { try { const m = parseMod(s); if (!KNOWN.has(m.k)) Wn('item mod', o.n, s); } catch (e) { Wn('item mod', o.n, s, e.message); } }
for (const [n, w] of later) if (n[0] === '§') E('names= spell?', w, n); else if (!resNames.has(n)) E('useof? no resource', n, 'at', w);
for (const s of spells) if (s.stat && !comps.some(c => c.link.replace(/@.*/, '') === 'spell:' + s.id)) E('stat?', s.id);

// ---- write
const core = { v: 1, classes, subs, lists, species, feats, bgs, weapons: W, armor: A, gear: G, tools: TOOLS, comps, cond: srd.cond, props: Object.fromEntries(['14', '24'].map(ed => [ed, Object.fromEntries(Object.entries(eq[ed].props).map(([k, v]) => [k.toLowerCase(), v]))])), sources: js('sources.json') };
fs.mkdirSync(D, { recursive: true }); const out = (n, d) => { const s = JSON.stringify(d); fs.writeFileSync(path.join(D, n), s); console.log(n.padEnd(16), (s.length / 1024).toFixed(0) + ' KB'); };
for (const m of magic) { m.ra = m.ra.replace(/-/g, ' '); if (m.atd) m.atd = m.atd.replace(/^requires attunement( by)?\s*(an? )?/i, '').replace(/^an? /i, '').replace(/\.$/, ''); if (!m.atd) delete m.atd; else if (/^(Can only|To attune)/.test(m.atd)) m.atd = '; ' + m.atd[0].toLowerCase() + m.atd.slice(1); else if (!/^outdoors/.test(m.atd)) m.atd = ' by ' + (/^(the|its|someone|Mister) /.test(m.atd) ? '' : /^[aeiou]/i.test(m.atd) ? 'an ' : 'a ') + m.atd; else m.atd = ' ' + m.atd; }
out('core.json', core); out('spells.json', spells); out('items.json', { items: magic, texts }); out('creatures.json', js('srd/creatures.json'));
const srcs = new Set(); [subs, species, species.flatMap(r => r.subs || []), feats, bgs, spells, magic, comps, Object.values(classes)].flat().forEach(o => o.src && o.src.split('/').forEach(x => srcs.add(x))); for (const s of srcs) if (!core.sources.some(z => z[0] === s)) E('source without a name:', s);
console.log({ classes: Object.keys(classes).length, subclasses: subs.length, species: species.length, subraces: species.reduce((a, r) => a + (r.subs || []).length, 0), feats: feats.length, backgrounds: bgs.length, spells: spells.length, magic: magic.length, lists: Object.keys(lists).length, options: Object.values(lists).reduce((a, l) => a + l.o.length, 0), companions: comps.length });
if (warns.length) console.log(`${warns.length} warnings`, process.env.WARN ? '\n' + warns.join('\n') : '');
if (errs.length) { console.error(`${errs.length} ERRORS\n` + errs.slice(0, +(process.env.N || 60)).join('\n')); process.exitCode = 1; } else console.log('OK');
