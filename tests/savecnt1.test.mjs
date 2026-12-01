// SAVECNT1: POSTs to /save are counted per op in memory only; the request itself is passed through unchanged; kill turns counting off.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = fs.readFileSync(path.join(root, 'v292Diso2-owner-send-guard.js'), 'utf8');
function boot(keys){
  const ls = Object.assign({}, keys), sent = [], sets = [];
  const localStorage = { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { sets.push(k); ls[k] = String(v); }, removeItem: k => { delete ls[k]; }, key: i => Object.keys(ls)[i] || null, get length(){ return Object.keys(ls).length; } };
  const win = { localStorage, sessionStorage: { getItem: () => null, setItem(){}, removeItem(){} }, console: { log(){}, warn(){}, error(){} }, location: { href: 'https://x.test/index.html?story=s1', search: '?story=s1', pathname: '/index.html', origin: 'https://x.test' },
    document: { addEventListener(){}, getElementById: () => null, cookie: '' }, addEventListener(){}, setTimeout: () => 0, setInterval: () => 0, clearTimeout(){}, Date, JSON, Object, Math, String, Array, RegExp, Error, Promise,
    fetch: (u, init) => { sent.push({ u: String(u), body: init && init.body }); return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ ok: true }), clone(){ return this; } }); } };
  win.window = win; win.self = win; win.globalThis = win;
  vm.runInNewContext(src, win);
  return { win, sent, sets, api: win.__v292Diso2 };
}
let fail = 0; const A = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } };
{ const X = boot({});
  A(X.api && typeof X.api.saveCount === 'function', 'saveCount is exported');
  const before = X.sets.length;
  for (let i = 0; i < 3; i++) await X.win.fetch('https://w.test/api/save', { method: 'POST', body: JSON.stringify({ op: 'vault2status' }) }).catch(() => {});
  await X.win.fetch('https://w.test/api/save', { method: 'POST', body: '{"op":"listshadow"}' }).catch(() => {});
  await X.win.fetch('https://w.test/api/save', { method: 'POST', body: 'not json' }).catch(() => {});
  await X.win.fetch('https://w.test/api/other', { method: 'POST', body: '{"op":"vault2status"}' }).catch(() => {});
  const c = X.api.saveCount();
  A(c.on === true && c.total === 5 && c.ops.vault2status && c.ops.vault2status.n === 3 && c.ops.vault2status.last60s === 3 && c.ops.listshadow.n === 1 && c.ops['?'].n === 1, 'counts per op, unreadable body as ?, other URLs not counted: ' + JSON.stringify(c));
  A(X.sets.length === before, 'counting writes nothing to localStorage'); }
{ const X = boot({ v292DfixSAVECNT1Off: '1' });
  await X.win.fetch('https://w.test/api/save', { method: 'POST', body: '{"op":"listshadow"}' }).catch(() => {});
  const c = X.api.saveCount(); A(c.on === false && c.total === 0, 'kill: not counted'); }
if (fail) { console.log('FAILED', fail); process.exit(1); } console.log('OK savecnt1');
