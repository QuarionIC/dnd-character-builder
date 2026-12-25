import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { DB } from '../js/engine.js';
const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '../data'); const j = f => JSON.parse(fs.readFileSync(path.join(D, f), 'utf8'));
export const db = new DB(j('core.json'), j('spells.json'), j('items.json'), j('creatures.json'));
export function rng(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
