// Every magic item: has text, equips without an error in both editions, and (weapons, armor, shields) changes the sheet the way its bonus says.
import { db } from './load.mjs'; import { baseOpts, addRef } from '../js/inv.js'; import { compute, blank } from '../js/engine.js';
let bad = 0, n = 0; const fail = (...a) => { bad++; console.log('FAIL', ...a); };
const mk = (ed, m) => { const c = blank(); c.rules = ed; c.classes = [{ id: ed === '14' ? 'fighter14' : 'fighter', lv: 5, sub: null }]; Object.assign(c.ab.base, { str: 16, dex: 10, con: 14, int: 12, wis: 10, cha: 8 }); addRef(c, db, 'm:' + m.id, 1, { eq: 1, att: 1 }, compute(c, db)); return c; };
for (const m of db.magic) {
  n++; const text = typeof m.x === 'string' ? m.x : db.texts ? db.texts[m.t] : m.t; if (text === undefined || text === '') fail('no text', m.n, m.ed);
  if (!m.ra || /undefined|-/.test(m.ra + (m.atd || '').replace(/\w-\w/g, ''))) fail('bad rarity or attunement line', m.n, m.ra, m.atd);
  let S, c; for (const ed of ['24', '14']) { try { const k = mk(ed, m), s = compute(k, db); if (ed === m.ed) { S = s; c = k; } } catch (e) { fail('crash', m.n, m.ed, 'on a', ed, 'sheet:', e.message); } }
  if (!S || /ammunition|arrow|bolt|bullet|Leech/i.test(m.n)) continue; const uid = c.inv[0].uid;
  if (/^weapon/.test(m.ty)) { const a = S.attacks.find(z => z.uid === uid); if (!a) { fail('no attack', m.n, m.ed); continue; } }
  if (/^weapon/.test(m.ty) && m.mg && m.w && !/Blood Spear|Bloodrage|Runic Focus/.test(m.n)) { const base = blank(); base.rules = m.ed; base.classes = c.classes; Object.assign(base.ab.base, c.ab.base); addRef(base, db, 'w:' + m.w, 1, { eq: 1 }); const b = compute(base, db).attacks.find(z => z.uid === base.inv[0].uid), a = S.attacks.find(z => z.uid === uid); if (b && a.hit - b.hit < m.mg) fail('attack bonus missing', m.n, m.ed, a.hit, 'vs', b.hit, '+', m.mg); }
  if (/^(armor|shield)/.test(m.ty) && S.ac.v <= 10) fail('no AC', m.n, m.ed, S.ac.v);
  for (const o of baseOpts(m, db)) if (!db.weapons[o] && !db.armor[o]) fail('unknown base', m.n, o);
}
console.log(`${n} magic items checked, ${bad} problems`); process.exitCode = bad ? 1 : 0;
