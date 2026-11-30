// PREIMG1: fix750 drops only its own preimage snapshot, only after the journal is cleared, only with the key on.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function boot(keys){
  const store = Object.assign({}, keys);
  const ls = { getItem: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null), setItem(k, v){ store[k] = String(v); }, removeItem(k){ delete store[k]; }, key: i => Object.keys(store)[i] ?? null };
  Object.defineProperty(ls, 'length', { get(){ return Object.keys(store).length; } });
  const lsProxy = new Proxy(ls, { ownKeys(){ return Object.keys(store); }, getOwnPropertyDescriptor(t, k){ return Object.prototype.hasOwnProperty.call(store, k) ? { enumerable: true, configurable: true, value: store[k] } : Object.getOwnPropertyDescriptor(t, k); } });
  const win = { localStorage: lsProxy, console: { log(){}, warn(){}, error(){} }, document: { addEventListener(){}, getElementById(){ return null; } }, addEventListener(){}, setTimeout, clearTimeout, Promise, JSON, Date, fetch(){ return Promise.reject(new Error('no net')); } };
  win.window = win; win.self = win;
  const ctx = vm.createContext(win);
  for (const f of ['v292Dfix564-snapshot.js', 'v292Dfix750-c1-materialize.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
  return { win, store };
}
let fail = 0; const A = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } };
function seed(b, sid, reason){ b.store['chr6_slot_' + sid] = JSON.stringify({ turns: [{ t: 1 }], title: 'x' }); const r = b.win.__v292Dfix564.create(sid, { reason, now: 1700000000000 + Object.keys(b.store).length }); A(r && r.ok, 'snapshot created (' + reason + ')'); return r.id; }
const REASON = 'fix750 C1 prepare preimage';
{ // key off: nothing happens
  const b = boot({}); const id = seed(b, 'storyA', REASON); const n = Object.keys(b.store).length;
  A(b.win.__v292Dfix750.preimg.on() === false, 'off by default');
  A(b.win.__v292Dfix750.preimg.drop('storyA', id, 't') === null && Object.keys(b.store).length === n && b.store[id] != null, 'off: untouched');
}
{ // key on, journal present: kept
  const b = boot({ v292DfixPREIMG1On: '1' }); const id = seed(b, 'storyA', REASON); b.store[b.win.__v292Dfix750.JOURNAL_KEY] = '{"storyId":"storyA"}'; const n = Object.keys(b.store).length;
  const r = b.win.__v292Dfix750.preimg.drop('storyA', id, 't');
  A(r && r.kept === 'journal-present' && Object.keys(b.store).length === n, 'journal present: kept');
}
{ // key on: someone else's snapshot / other story: kept
  const b = boot({ v292DfixPREIMG1On: '1' }); const id1 = seed(b, 'storyA', 'lifecycle-delete'); const id2 = seed(b, 'storyB', REASON); const n = Object.keys(b.store).length;
  A(b.win.__v292Dfix750.preimg.drop('storyA', id1, 't').kept === 'not-ours', 'other reason: kept');
  A(b.win.__v292Dfix750.preimg.drop('storyA', id2, 't').kept === 'other-story', 'other story: kept');
  A(b.win.__v292Dfix750.preimg.drop('storyA', 'chr6_slot_storyA', 't').kept !== undefined, 'non-snapshot id: kept');
  A(Object.keys(b.store).length === n && b.store['chr6_slot_storyA'] != null, 'nothing removed');
}
{ // key on, proper: its manifest and data go; the story body and the other snapshot stay
  const b = boot({ v292DfixPREIMG1On: '1' }); const keep = seed(b, 'storyA', 'lifecycle-delete'); const id = seed(b, 'storyA', REASON);
  const before = Object.keys(b.store);
  const r = b.win.__v292Dfix750.preimg.drop('storyA', id, 't');
  const after = Object.keys(b.store);
  A(r && r.ok === true && r.removed >= 2, 'dropped');
  A(b.store[id] == null && b.store[keep] != null && b.store['chr6_slot_storyA'] != null, 'only its own snapshot is gone');
  A(before.length - after.length === r.removed, 'removed count matches');
  A(b.win.__v292Dfix564.verify(keep).ok === true, 'the other snapshot still verifies');
  A(b.win.__v292Dfix750.preimg.stats().dropped === 1, 'stats');
}
{ // kill wins
  const b = boot({ v292DfixPREIMG1On: '1', v292DfixPREIMG1Off: '1' }); const id = seed(b, 'storyA', REASON);
  A(b.win.__v292Dfix750.preimg.drop('storyA', id, 't') === null && b.store[id] != null, 'kill wins');
}
console.log(fail ? 'FAIL preimg1' : 'PASS PREIMG1: fix750 drops only its own completed preimage (key on, journal cleared, reason and story match); off is a no-op');
process.exit(fail ? 1 : 0);
