// ONENOTE1 (GPT #COWORK-3202 S5): the "saving has stopped ... open the page again" note and the "waiting ... avoid reloading" banner are never shown together.
// The real v292DfixHOLDNOTE1 / v292DfixHOLDNOTE2 / v292Dfix758 files run in a vm with a small stand-in DOM. Display only: no network, no storage write.
// usage: node tests/onenote1.test.mjs [site_dir] [--base=<dir of the previous release>]   (--base: the kill must give the same texts as the previous files)
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const args = process.argv.slice(2), root = path.resolve(args.find(a => !a.startsWith('--')) || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const baseArg = args.find(a => a.startsWith('--base=')), BASE = baseArg ? path.resolve(baseArg.slice(7)) : null;
let fail = 0, n = 0; const A = (c, m, d) => { n++; if (!c) { fail++; console.log('FAIL', m, d === undefined ? '' : JSON.stringify(d)); } };
const WAIT = /再読み込みや別端末での続きを避けてください/, AHEAD = /まだ同期していない変更があります/, UNCONF = /保存できたか確認できていません/, AUTH = /ログイン状態を確認してください/, STOP = /クラウドへの保存が停止しています/;
function boot(dir, o = {}) {
  const store = { ...(o.keys || {}) }, writes = [], asks = []; let body;
  class El { constructor(t) { this.tagName = t; this.style = {}; this.attrs = {}; this.children = []; this.parentNode = null; this.textContent = ''; }
    setAttribute(k, v) { this.attrs[k] = String(v); } getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; } removeAttribute(k) { delete this.attrs[k]; }
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; } removeChild(c) { this.children = this.children.filter(x => x !== c); c.parentNode = null; return c; }
    get isConnected() { let x = this; while (x) { if (x === body) return true; x = x.parentNode; } return false; }
    get shown() { let x = this; while (x) { if (x.style.display === 'none' || x.style.visibility === 'hidden') return false; if (x === body) return true; x = x.parentNode; } return false; }
    getBoundingClientRect() { return this.shown ? { width: 320, height: 40, top: 500 } : { width: 0, height: 0, top: 0 }; } }
  body = new El('body'); const find = (e, id) => { if (e.id === id) return e; for (const c of e.children) { const r = find(c, id); if (r) return r; } return null; };
  const doc = { body, documentElement: body, getElementById: id => find(body, id), createElement: t => new El(t), addEventListener() {} };
  const led = [], S = { marks: 0, marker: 'DIRTY_LOCAL', loggedIn: true, ticks: 0, journal: null, hashCbs: [] };   /* marker: a state name, null (no marker), 'THROW' (the read fails), 'NOAPI' (the part is absent) */
  const mk = () => { if (S.marker === 'THROW') throw new Error('marker read failed'); return S.marker == null ? null : { state: S.marker, localGeneration: 1, lastConfirmed: null, inFlightSave: null }; };
  const win = { document: doc, localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { writes.push(k); store[k] = String(v); }, removeItem: k => { writes.push(k); delete store[k]; } },
    console: { log() {}, warn() {} }, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, performance: { now: () => 99999 }, innerWidth: 1000, innerHeight: 800, addEventListener() {},
    getComputedStyle: e => ({ display: e.style.display || 'block', visibility: e.style.visibility || 'visible' }), fetch: async u => { asks.push(u); throw new Error('no network in this test'); },
    __v292Dfix697: { status: () => ({ on: true, loggedIn: S.loggedIn, inFlight: false, saveWrap: { marks: S.marks } }), ledger: () => led.slice(), journal: () => S.journal, journalStats: () => ({ waiting: false, reconciled: true, last: null }), contentHashV2: (id, cb) => { S.hashCbs.push(cb); } },
    __v292Dfix781: { state: () => { const m = mk(); return m ? m.state : null; }, marker: () => mk() } };
  if (o.marker !== undefined) S.marker = o.marker; if (S.marker === 'NOAPI') delete win.__v292Dfix781;
  win.window = win; win.globalThis = win; vm.createContext(win); let now = 1000000; win.__now = () => now; vm.runInContext('Date.now = function () { return __now(); };', win);   /* the parts read the test clock */
  for (const f of ['v292DfixHOLDNOTE2-hold-kinds.js', 'v292DfixHOLDNOTE1-hold-note.js', 'v292Dfix758-cloud-save-pending.js']) vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), win, { filename: f });
  const P = win.__v292Dfix758, real = P ? P._tick : null; if (P) P._tick = function (t) { S.ticks++; return real.call(P, t === undefined ? now : t); };   /* counts the calls made by the notes; the test clock */
  const b = { win, store, S, led, writes, asks, el: id => doc.getElementById(id),
    tick: (ms = 5000) => { now += ms; real.call(P, now); return b.text(); }, text: () => (P ? P.status().text : undefined), note: id => { const e = doc.getElementById(id); return !!(e && e.shown); },
    ev: (kind, dt = 0) => led.push({ kind, t: now + dt }), hold1: () => win.__v292DfixHOLDNOTE1.hold('canon', 's1', 'idem-race'), hold2: k => win.__v292DfixHOLDNOTE2.hold(k, 's1', null),
    close: id => { const e = doc.getElementById(id), x = e.children.find(c => c.tagName === 'button'); x.onclick(); }, now: () => now, hash: h => { const c = S.hashCbs.splice(0); c.forEach(f => f(h)); return c.length; }, attr: () => { const e = doc.getElementById('v292Dfix758Banner'); return e ? e.getAttribute('data-v758c') : null; }, set: (k, v) => { store[k] = v; } };
  return b;
}
const both = b => WAIT.test(b.text() || '') && (b.note('holdnote1') || b.note('holdnote2'));
// 1. waiting only: as before
{ const b = boot(root); b.ev('NET_FAIL'); A(WAIT.test(b.tick() || ''), 'waiting: the usual banner', b.text()); b.ev('CANONICAL_COMMIT_OK', 1); b.S.marker = 'CLEAN'; A(b.tick() === null, 'waiting -> saved: the banner goes away', b.text()); A(!b.win.__v292Dfix758.status().oneNote.holdSeen, 'no stop note was seen'); }
// 2. stop note (HOLDNOTE1) while the banner is up: the banner is lowered at once, and stays down
{ const b = boot(root); b.ev('CANONICAL_AUTHORITY_UNCONFIRMED'); A(WAIT.test(b.tick() || ''), 'before the stop: banner'); b.hold1();
  A(b.note('holdnote1') && STOP.test(b.el('holdnote1').children[0].textContent) && b.text() === null && b.S.ticks === 1, 'stop: only the stop note, without waiting for the next poll', [b.text(), b.S.ticks]);
  for (let i = 0; i < 4; i++) { b.ev('AUTHORITY_PENDING'); b.tick(); A(!both(b) && b.text() === null, 'stop: still one note (poll ' + i + ')', b.text()); }
  // 3. the note is closed with the x: no "avoid reloading", the unsaved fact stays
  b.close('holdnote1'); A(!b.note('holdnote1') && AHEAD.test(b.text() || '') && !WAIT.test(b.text() || ''), 'closed: "not synced yet" is shown at once, never "avoid reloading"', b.text());
  for (let i = 0; i < 4; i++) { b.ev('AUTHORITY_PENDING'); b.tick(); A(AHEAD.test(b.text() || '') && !WAIT.test(b.text() || ''), 'closed: stays (poll ' + i + ')', b.text()); }
  b.S.marks++; b.tick(40000); A(!WAIT.test(b.text() || '') && AHEAD.test(b.text() || ''), 'closed: a later save attempt does not bring "avoid reloading" back', b.text());
  b.ev('C2_GETSTORY_HTTP_401'); A(AUTH.test(b.tick() || ''), 'closed: a login failure is still said as a login failure', b.text());
  // 4. saved after all: nothing is shown
  b.ev('CANONICAL_COMMIT_OK', 1); b.S.marker = 'CLEAN'; A(b.tick() === null, 'saved: nothing is shown', b.text()); b.ev('NET_FAIL', 2); b.S.marker = 'DIRTY_LOCAL'; A(WAIT.test(b.tick() || ''), 'after a confirmed save, a new failure is an ordinary wait again', b.text());
  A(b.writes.length === 0 && b.asks.length === 0, 'no storage write, no request', [b.writes, b.asks]); }
// 5. HOLDNOTE2 kinds
for (const k of ['missing', 'drift', 'deleted', 'av2blocked']) { const b = boot(root); b.ev('CANONICAL_AUTHORITY_UNCONFIRMED'); b.tick(); b.hold2(k); A(b.note('holdnote2') && b.text() === null, 'HOLDNOTE2 ' + k + ': one note', b.text()); b.close('holdnote2'); A(AHEAD.test(b.text() || '') && !WAIT.test(b.text() || ''), 'HOLDNOTE2 ' + k + ' closed', b.text()); }
// 6. a note element that is still in the page but not displayed does not count as shown (S5-1)
{ const b = boot(root); b.ev('NET_FAIL'); b.tick(); b.hold1(); b.el('holdnote1').style.display = 'none'; A(AHEAD.test(b.tick() || ''), 'hidden note element: treated as closed, the unsaved fact is shown', b.text());
  const c = boot(root); const ghost = c.win.document.createElement('div'); ghost.id = 'holdnote1'; ghost.style.display = 'none'; c.win.document.body.appendChild(ghost); c.ev('NET_FAIL'); A(WAIT.test(c.tick() || ''), 'a never-shown hidden element changes nothing', c.text());
  const d = boot(root); const g2 = d.win.document.createElement('div'); g2.id = 'holdnote2'; g2.style.visibility = 'hidden'; d.win.document.body.appendChild(g2); d.ev('NET_FAIL'); A(WAIT.test(d.tick() || ''), 'visibility:hidden changes nothing', d.text()); }
// 7. the difference banner and the keep-local notice keep their priority
{ const b = boot(root); b.ev('NET_FAIL'); b.tick(); b.hold1(); b.close('holdnote1'); const v = b.win.document.createElement('div'); v.id = 'v781banner'; b.win.document.body.appendChild(v); b.S.marker = 'DIVERGED'; A(b.tick() === null, 'difference banner: nothing on top', b.text());
  v.style.display = 'none'; b.S.marker = 'DIRTY_LOCAL'; const k = b.win.document.createElement('div'); k.id = 'v927keep'; b.win.document.body.appendChild(k); A(b.tick() === null, 'keep-local notice: nothing on top', b.text()); }
// 8. kill: the notes do not call the banner, both are shown as before
{ const b = boot(root, { keys: { v292DfixONENOTE1Off: '1' } }); b.ev('CANONICAL_AUTHORITY_UNCONFIRMED'); b.tick(); b.hold1(); A(b.S.ticks === 0 && WAIT.test(b.text() || '') && b.note('holdnote1'), 'kill: no extra call, both shown as before', [b.S.ticks, b.text()]);
  b.tick(); A(both(b), 'kill: still both'); b.close('holdnote1'); A(b.S.ticks === 0 && WAIT.test(b.tick() || ''), 'kill: after the x the old banner', b.text()); A(b.win.__v292Dfix758.status().oneNote.off === true && !b.win.__v292Dfix758.status().oneNote.holdSeen, 'kill: nothing remembered');
  delete b.store.v292DfixONENOTE1Off; b.hold2('missing'); A(b.S.ticks === 1 && b.text() === null, 'kill removed: works again without a reload', [b.S.ticks, b.text()]); }
// 9. each part's own kill
{ const b = boot(root, { keys: { v292DfixHOLDNOTE1Off: '1' } }); b.ev('NET_FAIL'); b.tick(); A(b.hold1() === false && b.S.ticks === 0 && WAIT.test(b.text() || ''), 'HOLDNOTE1 killed: no note, no call, banner as before');
  const c = boot(root, { keys: { v292Dfix758cOff: '1' } }); c.ev('NET_FAIL'); c.tick(); c.hold1(); c.close('holdnote1'); A(AHEAD.test(c.text() || ''), 'fix758c killed: the unsaved fact is still shown after the x', c.text());
  const d = boot(root, { keys: { v292Dfix758Off: '1' } }); A(d.win.__v292Dfix758 === undefined && d.win.__v292DfixHOLDNOTE1.hold('canon', 's', null) === true, 'fix758 killed: the note works alone'); }
// ---- GPT #COWORK-3214 ----
// 11. S1-1: stop -> x -> saved -> stopped again -> x: the second time is also "not synced yet", never "avoid reloading"
for (const rec of ['fail', 'mark', 'none']) { const b = boot(root); b.ev('NET_FAIL'); b.tick(); b.hold1(); b.tick(); b.close('holdnote1'); A(AHEAD.test(b.text() || ''), '3214 S1-1 (' + rec + '): first x', b.text());
  b.ev('CANONICAL_COMMIT_OK', 1); b.S.marker = 'CLEAN'; A(b.tick() === null, '3214 S1-1 (' + rec + '): saved, nothing', b.text());
  b.tick(60000); b.S.marker = 'DIRTY_LOCAL'; if (rec === 'fail') b.ev('AUTHORITY_PENDING'); if (rec === 'mark') { b.S.marks++; b.tick(); b.tick(40000); }
  b.hold2('missing'); A(b.note('holdnote2') && b.text() === null, '3214 S1-1 (' + rec + '): stopped again, one note', b.text()); b.tick(); b.close('holdnote2');
  A(AHEAD.test(b.text() || '') && !WAIT.test(b.text() || ''), '3214 S1-1 (' + rec + '): second x is also "not synced yet"', b.text());
  for (let i = 0; i < 3; i++) { if (rec === 'fail') b.ev('AUTHORITY_PENDING'); b.tick(); A(AHEAD.test(b.text() || '') && !WAIT.test(b.text() || ''), '3214 S1-1 (' + rec + '): stays (poll ' + i + ')', b.text()); }
  b.ev('CANONICAL_COMMIT_OK', 1); b.S.marker = 'CLEAN'; A(b.tick() === null, '3214 S1-1 (' + rec + '): saved again, nothing', b.text());
  b.ev('NET_FAIL', 2); b.S.marker = 'DIRTY_LOCAL'; A(WAIT.test(b.tick() || ''), '3214 S1-1 (' + rec + '): after the second confirmed save an ordinary wait again', b.text()); }
// 11b. the first note was never closed (it stays until the x), a save succeeded meanwhile, then the page stopped again: the x does not bring "avoid reloading" back
{ const b = boot(root); b.ev('NET_FAIL'); b.tick(); b.hold1(); b.tick(); b.ev('CANONICAL_COMMIT_OK', 1); b.S.marker = 'CLEAN'; b.tick(); b.tick(30000); b.S.marker = 'DIRTY_LOCAL'; b.ev('AUTHORITY_PENDING'); b.tick(); A(b.note('holdnote1') && b.text() === null, '3214 11b: note still up, one note', b.text());
  b.close('holdnote1'); A(!WAIT.test(b.text() || '') && AHEAD.test(b.text() || ''), '3214 11b: x after a save and a new stop: "not synced yet"', b.text()); b.ev('AUTHORITY_PENDING'); A(!WAIT.test(b.tick() || ''), '3214 11b: stays', b.text()); }
// 11c. the note stayed up while saving worked again (only the note was left over): after the x, the next ordinary turn is NOT called "not synced / not sent automatically"; a failure after that is not "avoid reloading" either
{ const b = boot(root); b.ev('NET_FAIL'); b.tick(); b.hold2('av2blocked'); b.tick(); b.ev('CANONICAL_COMMIT_OK', 1); b.S.marker = 'CLEAN'; b.tick(); b.tick(); b.close('holdnote2'); A(b.text() === null, '3214 11c: left-over note closed, saved: nothing', b.text());
  b.S.marker = 'DIRTY_LOCAL'; b.S.marks++; A(b.tick() === null, '3214 11c: the next turn being saved is not called "not synced"', b.text()); A(b.tick() === null, '3214 11c: still nothing while the save is on its way', b.text());
  b.ev('CANONICAL_COMMIT_OK', 1); b.S.marker = 'CLEAN'; A(b.tick() === null, '3214 11c: saved', b.text()); b.S.marker = 'DIRTY_LOCAL'; b.ev('NET_FAIL', 2); A(WAIT.test(b.tick() || ''), '3214 11c: later an ordinary wait', b.text());
  const c = boot(root); c.ev('NET_FAIL'); c.tick(); c.hold2('av2blocked'); c.tick(); c.ev('CANONICAL_COMMIT_OK', 1); c.S.marker = 'CLEAN'; c.tick(); c.close('holdnote2'); c.S.marker = 'DIRTY_LOCAL'; c.S.marks++; c.tick(); c.tick(40000);
  A(AHEAD.test(c.text() || '') && !WAIT.test(c.text() || ''), '3214 11c: the save stays unanswered -> "not synced yet", not "avoid reloading"', c.text()); }
// 12. S1-2: no ground for "not synced" (the marker is missing / cannot be read / its part is absent) -> not asserted; with a ground it is kept
for (const mk of [null, 'THROW', 'NOAPI']) {
  { const b = boot(root); b.ev('NET_FAIL'); b.tick(); b.hold1(); b.tick(); b.S.marker = mk; if (mk === 'NOAPI') delete b.win.__v292Dfix781; b.close('holdnote1');
    A(!AHEAD.test(b.text() || ''), '3214 S1-2 (' + mk + ', failed save on record): "not synced" is not asserted', b.text()); A(!WAIT.test(b.text() || ''), '3214 S1-2 (' + mk + ', failed save on record): no "avoid reloading" either', b.text());
    A(UNCONF.test(b.text() || ''), '3214 S1-2 (' + mk + ', failed save on record): "could not confirm" is said', b.text()); b.ev('AUTHORITY_PENDING'); b.tick(); A(UNCONF.test(b.text() || '') && !WAIT.test(b.text() || ''), '3214 S1-2 (' + mk + '): stays', b.text());
    b.ev('C2_GETSTORY_HTTP_403'); A(AUTH.test(b.tick() || ''), '3214 S1-2 (' + mk + '): a login failure is still said as a login failure', b.text()); }
  { const b = boot(root, { marker: mk }); b.hold2('deleted'); b.tick(); b.close('holdnote2'); A(b.text() === null, '3214 S1-2 (' + mk + ', nothing on record): nothing is said', b.text()); A(b.tick() === null, '3214 S1-2 (' + mk + ', nothing on record): stays silent', b.text());
    b.S.marks++; b.tick(); b.tick(40000); A(UNCONF.test(b.text() || '') && !WAIT.test(b.text() || '') && !AHEAD.test(b.text() || ''), '3214 S1-2 (' + mk + '): a later unanswered save -> "could not confirm"', b.text()); }
}
{ const b = boot(root, { marker: null }); b.ev('NET_FAIL'); b.tick(); b.hold1(); b.tick(); b.close('holdnote1'); A(!AHEAD.test(b.text() || ''), '3214 S1-2: unreadable first', b.text()); b.S.marker = 'DIRTY_LOCAL'; A(AHEAD.test(b.tick() || ''), '3214 S1-2: the marker says "changed on this device" -> the notice is kept', b.text());
  b.S.marker = 'DIRTY_INTENT'; A(AHEAD.test(b.tick() || ''), '3214 S1-2: DIRTY_INTENT is a ground too', b.text()); }
// 13. stopped, the note closed, and the device equals the last confirmed copy (marker CLEAN): there is nothing to wait for -> no "avoid reloading"
{ const b = boot(root, { marker: 'CLEAN' }); b.hold2('missing'); b.tick(); b.close('holdnote2'); A(b.text() === null, '3214 13: CLEAN after the x, nothing', b.text()); b.S.marks++; b.tick(); b.tick(40000); A(b.text() === null, '3214 13: an unanswered save with an unchanged device does not bring "avoid reloading"', b.text());
  b.ev('AUTHORITY_PENDING'); A(!WAIT.test(b.tick() || ''), '3214 13: nor does a failure record', b.text()); b.ev('C2_GETSTORY_HTTP_401'); A(AUTH.test(b.tick() || ''), '3214 13: a login failure is still said', b.text());
  b.ev('CANONICAL_COMMIT_OK', 1); b.tick(); b.ev('NET_FAIL', 2); A(WAIT.test(b.tick() || ''), '3214 13: after a confirmed save an ordinary wait again', b.text()); }
// 14. the kill is switched on while this part's own text is up (fix758c off): the look of that text is not carried over to the old banner; switched off again with the note closed: the old display until a stop note is seen again
{ const b = boot(root, { keys: { v292Dfix758cOff: '1' } }); b.ev('NET_FAIL'); b.tick(); b.hold1(); b.tick(); b.close('holdnote1'); A(AHEAD.test(b.text() || '') && b.attr() === '1', '3214 14: own text with its look', [b.text(), b.attr()]);
  b.set('v292DfixONENOTE1Off', '1'); b.ev('AUTHORITY_PENDING'); A(WAIT.test(b.tick() || '') && b.attr() === null, '3214 14: kill on -> the old banner in its own look', [b.text(), b.attr()]);
  delete b.store.v292DfixONENOTE1Off; A(AHEAD.test(b.tick() || ''), '3214 14: kill off again -> "not synced yet" again (the stop was seen on this page)', b.text()); }
{ const b = boot(root, { keys: { v292DfixONENOTE1Off: '1' } }); b.ev('NET_FAIL'); b.tick(); b.hold1(); b.tick(); delete b.store.v292DfixONENOTE1Off; A(b.tick() === null && b.note('holdnote1'), '3214 14: kill off while the note is up -> one note', b.text()); b.close('holdnote1'); A(AHEAD.test(b.text() || ''), '3214 14: then the x -> "not synced yet"', b.text()); }
// 15. a held-journal text that was being prepared when the stop note appeared does not land on top of the note
{ const b = boot(root); b.S.journal = { storyId: 's1', state: 'HOLD_CONFLICT', lastVerdict: 'X' }; b.tick(); b.hash('h1'); b.tick(6000); b.hash('h1'); b.tick(6000); A(b.S.hashCbs.length === 1, '3214 15: a hash answer is pending', b.S.hashCbs.length);
  b.hold1(); A(b.note('holdnote1') && b.text() === null, '3214 15: stop note, nothing else'); b.hash('h1'); A(b.text() === null && b.note('holdnote1'), '3214 15: the late answer does not put a second notice next to the note', b.text());
  const c = boot(root, { keys: { v292DfixONENOTE1Off: '1' } }); c.S.journal = { storyId: 's1', state: 'HOLD_CONFLICT', lastVerdict: 'X' }; c.tick(); c.hash('h1'); c.tick(6000); c.hash('h1'); c.tick(6000); c.hold1(); c.hash('h1'); A(AHEAD.test(c.text() || '') && c.note('holdnote1'), '3214 15: kill = as before (both)', c.text()); }
// 16. two stop notes: closing one keeps the banner down while the other is up
{ const b = boot(root); b.ev('NET_FAIL'); b.tick(); b.hold1(); b.hold2('missing'); b.tick(); b.close('holdnote1'); A(b.text() === null && b.note('holdnote2'), '3214 16: one of two notes closed -> still no banner', b.text()); b.close('holdnote2'); A(AHEAD.test(b.text() || ''), '3214 16: both closed -> "not synced yet"', b.text());
  A(b.writes.length === 0 && b.asks.length === 0, '3214: no storage write, no request', [b.writes, b.asks]); }
// 10. with --base: the kill gives the same texts as the previous release, step by step
if (BASE) { const script = b => { const out = []; const s = () => out.push([b.text(), b.note('holdnote1'), b.note('holdnote2')]); b.ev('NET_FAIL'); b.tick(); s(); b.hold1(); s(); b.tick(); s(); b.ev('AUTHORITY_PENDING'); b.tick(); s(); b.close('holdnote1'); s(); b.tick(); s(); b.hold2('drift'); s(); b.tick(); s(); b.close('holdnote2'); b.tick(); s(); b.ev('C_HTTP_403'); b.tick(); s(); b.ev('CANONICAL_COMMIT_OK', 1); b.S.marker = 'CLEAN'; b.tick(); s(); return JSON.stringify(out); };
  const x = script(boot(BASE)), y = script(boot(root, { keys: { v292DfixONENOTE1Off: '1' } })), z = script(boot(root)); A(x === y, 'kill = the previous release, text by text', [x, y]); A(x !== z, 'without the kill the texts differ from the previous release (the test can tell them apart)'); }
console.log((fail ? 'FAIL' : 'PASS') + ' ONENOTE1 ' + (n - fail) + '/' + n + (BASE ? ' (with --base)' : '')); process.exit(fail ? 1 : 0);
