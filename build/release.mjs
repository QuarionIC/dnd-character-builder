// Stamps index.html and sw.js with a hash of everything the site serves, so browsers pick up a new version on the next visit.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'); const rd = f => fs.readFileSync(path.join(R, f), 'utf8'); const wr = (f, s) => fs.writeFileSync(path.join(R, f), s);
let html = rd('index.html').replace(/window\.BUILD='?[\w]*'?/, "window.BUILD='0'").replace(/\?v=\w+/g, '?v=0'), sw = rd('sw.js').replace(/'dcb-\w+'/, "'dcb-0'").replace(/\?v=\w+/g, '?v=0');
const h = crypto.createHash('sha256').update(html).update(sw); const walk = d => fs.readdirSync(path.join(R, d), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).forEach(e => { const p = path.join(d, e.name); e.isDirectory() ? walk(p) : h.update(p).update(fs.readFileSync(path.join(R, p))); }); ['css', 'data', 'fonts', 'js', 'vendor'].forEach(walk);
const v = h.digest('hex').slice(0, 10); wr('index.html', html.replace("window.BUILD='0'", `window.BUILD='${v}'`).replace(/\?v=0/g, `?v=${v}`)); wr('sw.js', sw.replace("'dcb-0'", `'dcb-${v}'`).replace(/\?v=0/g, `?v=${v}`)); console.log('release', v);
// every file the service worker lists must exist
for (const m of sw.matchAll(/'([\w./-]+\.\w+)(?:\?v=0)?'/g)) if (!fs.existsSync(path.join(R, m[1]))) { console.error('sw.js lists a missing file:', m[1]); process.exitCode = 1; }
