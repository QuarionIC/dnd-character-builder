import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'); const require = createRequire(import.meta.url); const load = f => { const m = { exports: {} }; new Function('module', 'exports', 'require', 'self', 'window', fs.readFileSync(path.join(R, 'vendor', f), 'utf8'))(m, m.exports, require, globalThis, globalThis); return m.exports.default || m.exports; };
globalThis.__pdflibs = { P: load('pdf-lib.min.js'), fk: load('fontkit.umd.min.js') }; globalThis.__pdffont = f => new Uint8Array(fs.readFileSync(path.join(R, 'fonts/pdf', f)));
export { makePdf } from '../js/pdf.js';
