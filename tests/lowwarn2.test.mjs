// LOWWARN2: the low-space notice is shown once, then only again when the free space has halved (danger zone keeps the 10-minute cadence); kill restores the old cadence.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function boot(keys, sess){
  const st = { free: 500 * 1024, now: 1e12, toasts: [], timers: [], ls: Object.assign({}, keys), ss: sess || {} };
  const localStorage = { getItem: k => (k in st.ls ? st.ls[k] : null),
    setItem: (k, v) => { if (k === '__v543hp') { if (String(v).length > st.free) { const e = new Error('q'); e.name = 'QuotaExceededError'; throw e; } return; } st.ls[k] = String(v); },
    removeItem: k => { delete st.ls[k]; } };
  const sessionStorage = { getItem: k => (k in st.ss ? st.ss[k] : null), setItem: (k, v) => { st.ss[k] = String(v); }, removeItem: k => { delete st.ss[k]; } };
  class D extends Date { static now(){ return st.now; } }
  const win = { localStorage, sessionStorage, console: { log(){}, warn(){} }, Date: D, document: { getElementById: () => null, addEventListener(){} },
    showToast: (m, e) => st.toasts.push(m), setTimeout: (f, ms) => { st.timers.push({ f, ms }); return 0; }, setInterval: (f, ms) => { st.timers.push({ f, ms, iv: true }); return 0; }, addEventListener(){} };
  win.window = win;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'v292Dfix543-save-guard.js'), 'utf8'), win);
  const chk = st.timers.filter(t => t.ms === 6000)[0].f;
  return { st, tick: (min, free) => { st.now += min * 60000; if (free != null) st.free = free; chk(); return st.toasts.length; }, api: win.__v292Dfix543 };
}
let fail = 0; const A = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } };
{ const X = boot({});
  A(X.tick(1) === 0, 'plenty of space: no notice');
  A(X.tick(11, 62 * 1024) === 1 && /62KB/.test(X.st.toasts[0]), 'first time under the line: one notice (' + X.st.toasts[0] + ')');
  A(X.tick(11) === 1 && X.tick(11) === 1 && X.tick(11, 50 * 1024) === 1, 'same or slightly less space: not repeated');
  A(X.tick(11, 32 * 1024) === 1, 'just above half: not yet');
  A(X.tick(11, 30 * 1024) === 2, 'below half: shown again');
  A(X.tick(11, 29 * 1024) === 3 && X.tick(11, 29 * 1024) === 4, 'danger zone: every 10 minutes as before');
  A(X.tick(3, 20 * 1024) === 4, 'danger zone: still not more often than 10 minutes');
  A(X.tick(11, 500 * 1024) === 4 && !('v292Dfix543_lw2' in X.st.ss), 'recovered: memory cleared');
  A(X.tick(11, 100 * 1024) === 5, 'drops again after recovery: starts over with one notice');
  A(Object.keys(X.st.ls).length === 0, 'nothing written to localStorage'); }
{ const X = boot({}, { v292Dfix543_lw2: String(62 * 1024) });
  A(X.tick(1, 60 * 1024) === 0, 'reopened tab (sessionStorage remembers): not repeated');
  A(X.tick(11, 28 * 1024) === 1, 'reopened tab: danger zone still shown'); }
{ const X = boot({ v292DfixLOWWARN2Off: '1' });
  A(X.tick(11, 62 * 1024) === 1 && X.tick(11) === 2 && X.tick(11) === 3, 'kill: every 10 minutes as before'); }
{ const X = boot({ v292Dfix543Off: '1' }); A(X.tick(11, 10 * 1024) === 0, 'fix543 off: nothing'); }
if (fail) { console.log('FAILED', fail); process.exit(1); } console.log('OK lowwarn2');
