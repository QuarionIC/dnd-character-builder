// Characters and settings live in this browser only (localStorage), with an in-memory fallback if storage is blocked.
import { blank } from './engine.js';
const mem = {}; let warned = 0; export const onError = { fn: null };
const get = k => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : mem[k]; } catch { return mem[k]; } };
const put = (k, v) => { mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { if (!warned++ && onError.fn) onError.fn(); return false; } };
export const set = Object.assign({ mode: 'auto', texts: {}, dice: true, seen: 0 }, get('dcb.set') || {}); export const saveSet = () => put('dcb.set', set);
export const list = () => get('dcb.idx') || [];
export function load(id) { const c = get('dcb.c.' + id); return c ? upgrade(c) : null; }
export function upgrade(c) { const b = blank(); const m = (a, d) => { for (const k in d) if (a[k] === undefined) a[k] = d[k]; else if (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k]) && a[k] && typeof a[k] === 'object') m(a[k], d[k]); return a; }; const id = c.id || b.id; m(c, b); c.id = id; return c; }
let t = null, pend = null; export function save(c, meta) { c.at = Date.now(); const L = list().filter(x => x.id !== c.id); L.unshift({ id: c.id, name: c.name, at: c.at, meta, hue: c.theme.hue ?? null, pt: c.portrait ? 1 : 0 }); put('dcb.idx', L); pend = c; clearTimeout(t); t = setTimeout(flush, 250); }
export function flush() { if (pend) { put('dcb.c.' + pend.id, pend); pend = null; } }
export function remove(id) { if (pend && pend.id === id) pend = null; put('dcb.idx', list().filter(x => x.id !== id)); delete mem['dcb.c.' + id]; try { localStorage.removeItem('dcb.c.' + id); } catch {} }
if (typeof addEventListener === 'function') { addEventListener('pagehide', flush); addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush()); }
/** settings text override for a rules entry, e.g. "PHB24|Alert" */
export const txKey = (src, n) => `${src || ''}|${n}`; export const tx = (src, n) => set.texts[txKey(src, n)];
export async function pack(o) { const s = JSON.stringify(o); const cs = new Blob([s]).stream().pipeThrough(new CompressionStream('deflate-raw')); const b = new Uint8Array(await new Response(cs).arrayBuffer()); let r = ''; for (let i = 0; i < b.length; i += 8192) r += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(r).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
export async function unpack(s) { const b = Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)); const ds = new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw')); return JSON.parse(await new Response(ds).text()); }
