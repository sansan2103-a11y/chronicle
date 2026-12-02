// Shared rig for the CopyGate tests (VBATCH1). Synthetic data only: a fake Storage, a fake clock and timers, a fake
// server for /api/auth/me and /api/save (op vault2visible). No network, no real saves, no secrets.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const FILE = 'v292Dvault2-copygate.js';
export const SRC = fs.readFileSync(path.join(root, FILE), 'utf8');
export const AUTH_KEY = 'v292Dvault2_auth';
/* the file as committed (the behaviour to compare with). null when this tree is not a git checkout: the tests then
   compare with the expectation computed in the test itself only. */
export function baselineSrc() {
  try { const r = spawnSync('git', ['-C', root, 'show', '0ee6d2b:' + FILE], { encoding: 'utf8', maxBuffer: 1 << 24 }); if (r.status === 0 && /v292Dvault2-copygate/.test(r.stdout) && !/VBATCH1/.test(r.stdout)) return r.stdout; } catch (e) {}
  return null;
}
export const flush = () => new Promise(r => setImmediate(r));

export function boot(o) {
  o = o || {};
  const clock = { t: o.now || 1800000000000 };
  let timers = [], tid = 0; const errors = [];
  const writes = [];           // every native setItem that reached the store: [store, key]
  class Storage {}
  const mk = (init, tag) => {
    const s = Object.create(Storage.prototype);
    Object.defineProperty(s, '__m', { value: new Map(Object.entries(init || {})), enumerable: false });
    Object.defineProperty(s, '__c', { value: { keys: null, failKey: false, failGet: null, tag }, enumerable: false });
    return s;
  };
  const keysOf = s => (s.__c.keys || (s.__c.keys = Array.from(s.__m.keys())));
  Storage.prototype.getItem = function (k) { k = String(k); if (this.__c.failGet && this.__c.failGet(k)) throw new Error('read failed'); return this.__m.has(k) ? this.__m.get(k) : null; };
  Storage.prototype.setItem = function (k, v) { k = String(k); writes.push([this.__c.tag, k]); if (!this.__m.has(k)) this.__c.keys = null; this.__m.set(k, String(v)); };
  Storage.prototype.removeItem = function (k) { k = String(k); if (this.__m.delete(k)) this.__c.keys = null; };
  Storage.prototype.key = function (i) { if (this.__c.failKey) throw new Error('key failed'); const a = keysOf(this); return i < a.length ? a[i] : null; };
  Object.defineProperty(Storage.prototype, 'length', { get() { return this.__m.size; }, configurable: true });
  const LS = mk(o.ls, 'ls'), SS = mk(o.ss, 'ss');

  const server = { acct: 'acct-A', ent: o.ent === undefined ? 'owner' : o.ent, entStatus: o.entStatus === undefined ? 'active' : o.entStatus, answerAcct: undefined, hasVault: true, hidden: new Set(o.serverHidden || []), mode: 'ok', me: 'ok', calls: [], held: [] };
  let burst = 0, inBurst = false;   // the requests of one probe are sent in one synchronous run: they share a burst number
  const fetch = (url, init) => {
    url = String(url);
    if (url === '/api/auth/me') {
      server.calls.push({ t: clock.t, url });
      if (server.me === 'fail') return Promise.reject(new Error('net'));
      const me = { ok: true, accountId: server.acct }; if (server.ent != null) me.entitlement = server.ent; if (server.entStatus != null) me.status = server.entStatus;
      return Promise.resolve({ status: 200, ok: true, json: () => Promise.resolve(me) });
    }
    let b = null; try { b = JSON.parse(init.body); } catch (e) {}
    if (!inBurst) { inBurst = true; burst++; queueMicrotask(() => { inBurst = false; }); }
    const call = { t: clock.t, url, op: b && b.op, ids: b && b.ids, expectAcct: b && b.expectAcct, raw: init && init.body, burst };
    server.calls.push(call);
    /* the Worker model: judges the first server.cap ids (default 50 = the Worker before VBATCH1); with server.vb it also
       reports maxIds and judged (v46.57). server.judged / server.maxIds override the reported values (broken answers). */
    const answer = () => { const cap = server.cap || 50, jd = (b.ids || []).slice(0, cap);
      const out = { ok: true, hasVault: server.hasVault, visible: jd.filter(x => !server.hidden.has(x)), acct: server.answerAcct === undefined ? server.acct : server.answerAcct };
      if (server.vb) { out.maxIds = server.maxIds === undefined ? cap : server.maxIds; out.judged = server.judged === undefined ? jd.length : server.judged; }
      return { status: 200, ok: true, json: () => Promise.resolve(out) }; };
    if (server.mode === 'fail') return Promise.reject(new Error('net'));
    if (server.mode === 'http500') return Promise.resolve({ status: 500, ok: false, json: () => Promise.resolve({}) });
    if (server.mode === 'hold') return new Promise(res => server.held.push(() => res(answer())));   // answered later with the server state of that later moment
    return Promise.resolve(answer());
  };
  const listeners = { win: {}, doc: {} };
  const on = bag => (type, fn) => { (bag[type] = bag[type] || []).push(fn); };
  const fire = (bag, type, ev) => { (bag[type] || []).slice().forEach(fn => { try { fn(ev || { type }); } catch (e) { errors.push(e); } }); };
  const document = { hidden: !!o.hidden, get visibilityState() { return this.hidden ? 'hidden' : 'visible'; }, addEventListener: on(listeners.doc) };
  const idb = { puts: 0, aborts: 0 };
  class IDBObjectStore { constructor() { this.name = 'st'; this.transaction = { abort() { idb.aborts++; } }; } }
  IDBObjectStore.prototype.put = function () { idb.puts++; return { ok: true }; };
  IDBObjectStore.prototype.add = function () { idb.puts++; return { ok: true }; };
  /* fake IndexedDB for the "nothing is kept" check: o.idb = { noApi, dbs: { name: { stores: { store: { keyPath, indexes: { ix: keyPath }, records: [{ key, value }] } } } }, failOpen: [names], blocked: [names] }
     Values are never handed out: any attempt to read one is counted (valueReads). A database that is opened but does not exist would be created unless the upgrade is aborted (created). */
  const idbLog = { opened: [], closed: 0, created: [], valueReads: 0, scans: 0, openConns: 0 };
  const idbCfg = o.idb === undefined ? { dbs: {} } : o.idb;
  const at = (v, kp) => Array.isArray(kp) ? kp.map(p => at(v, p)) : (v == null ? undefined : v[kp]);
  const fire1 = (r, ev) => queueMicrotask(() => { try { if (ev === 'success' && r.onsuccess) r.onsuccess({ target: r }); if (ev === 'error' && r.onerror) r.onerror({ target: r, preventDefault() {} }); } catch (e) { errors.push(e); } });
  const mkDb = (name, def) => {
    const stores = def.stores || {}, names = Object.keys(stores);
    const db = { name, objectStoreNames: Object.assign(names.slice(), { contains: n => names.includes(n) }), onversionchange: null, close() { idbLog.closed++; idbLog.openConns--; },
      transaction(list) {
        const tx = { oncomplete: null, onerror: null, onabort: null }; let pending = 0, started = false;
        const done = () => { pending--; if (pending === 0) queueMicrotask(() => { if (pending === 0 && tx.oncomplete) tx.oncomplete(); }); };
        const req = produce => { const r = { onsuccess: null, onerror: null, result: undefined }; pending++; started = true; queueMicrotask(() => { try { produce(r); } catch (e) { errors.push(e); } }); return r; };
        const one = (r, v) => { r.result = v; try { if (r.onsuccess) r.onsuccess({ target: r }); } catch (e) { errors.push(e); } done(); };
        tx.objectStore = sn => { const d = stores[sn], recs = d.records || [];
          const keyOf = rec => rec.key !== undefined ? rec.key : at(rec.value, d.keyPath);
          return { name: sn, keyPath: d.keyPath === undefined ? null : d.keyPath, indexNames: Object.assign(Object.keys(d.indexes || {}), {}),
            getAllKeys: () => req(r => one(r, recs.map(keyOf))),
            count: () => req(r => one(r, recs.length)),
            getAll: () => { idbLog.valueReads++; return req(r => one(r, recs.map(x => x.value))); },
            get: () => { idbLog.valueReads++; return req(r => one(r, undefined)); },
            openCursor: () => { idbLog.valueReads++; return req(r => one(r, null)); },
            index: ix => ({ name: ix, keyPath: d.indexes[ix],
              openKeyCursor: (range, dir) => req(r => { const ks = []; for (const rec of recs) { const k = at(rec.value, d.indexes[ix]); if (k === undefined || (Array.isArray(k) && k.includes(undefined))) continue; const t = JSON.stringify(k); if (dir === 'nextunique' && ks.some(x => JSON.stringify(x) === t)) continue; ks.push(k); }
                let i = 0; const step = () => { if (i >= ks.length) { r.result = null; try { r.onsuccess({ target: r }); } catch (e) { errors.push(e); } done(); return; } const cur = { key: ks[i++], continue() { queueMicrotask(step); } }; r.result = cur; try { r.onsuccess({ target: r }); } catch (e) { errors.push(e); } }; step(); }),
              openCursor: () => { idbLog.valueReads++; return req(r => one(r, null)); } }) }; };
        queueMicrotask(() => { if (!started && tx.oncomplete) tx.oncomplete(); });
        return tx; } };
    return db;
  };
  const indexedDB = idbCfg === null ? undefined : {
    open(name, ver) { const r = { onsuccess: null, onerror: null, onupgradeneeded: null, onblocked: null, result: undefined, transaction: null }; idbLog.opened.push(name);
      queueMicrotask(() => { try {
        if ((idbCfg.blocked || []).includes(name)) { if (r.onblocked) r.onblocked({}); return; }
        if ((idbCfg.failOpen || []).includes(name)) { if (r.onerror) r.onerror({ preventDefault() {} }); return; }
        const def = (idbCfg.dbs || {})[name];
        if (!def) { let aborted = false; r.transaction = { abort() { aborted = true; } }; if (r.onupgradeneeded) r.onupgradeneeded({ target: r }); if (aborted) { if (r.onerror) r.onerror({ preventDefault() {} }); } else { idbLog.created.push(name); r.result = mkDb(name, { stores: {} }); idbLog.openConns++; if (r.onsuccess) r.onsuccess({ target: r }); } return; }
        r.result = mkDb(name, def); idbLog.openConns++; if (r.onsuccess) r.onsuccess({ target: r });
      } catch (e) { errors.push(e); } });
      return r; } };
  if (indexedDB && !idbCfg.noApi) indexedDB.databases = () => { idbLog.scans++; if (idbCfg.listFails) return Promise.reject(new Error('no')); return Promise.resolve(Object.keys(idbCfg.dbs || {}).concat(idbCfg.ghost || []).map(n => ({ name: n, version: 1 }))); };
  const win = {
    Storage, localStorage: LS, sessionStorage: SS, document, fetch, IDBObjectStore, indexedDB,
    location: { protocol: 'https:', hostname: 'chronicle-test.pages.dev', href: o.href || 'https://chronicle-test.pages.dev/home.html' },
    Date: { now: () => clock.t },
    setTimeout: (fn, ms) => { timers.push({ at: clock.t + (+ms || 0), fn, id: ++tid }); return tid; },
    clearTimeout: id => { timers = timers.filter(t => t.id !== id); },
    addEventListener: on(listeners.win),
    AbortController, DOMException, EventTarget, Event, Blob, URL, console: { log() {}, warn() {}, error() {} }
  };
  win.window = win; win.self = win; win.globalThis = win;
  vm.runInNewContext(o.src || SRC, win, { filename: FILE });
  const X = {
    win, LS, SS, server, clock, writes, errors, idb, idbLog, idbCfg, document,
    api: () => win.__v292Dvault2CopyGate,
    status: () => win.__v292Dvault2CopyGate.status(),
    /* run every timer due within ms (in time order), letting promises settle after each */
    async advance(ms) {
      const end = clock.t + ms;
      for (;;) {
        const due = timers.filter(t => t.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
        if (!due) break;
        timers.splice(timers.indexOf(due), 1); clock.t = Math.max(clock.t, due.at);
        try { due.fn(); } catch (e) { errors.push(e); }
        await flush(); await flush();
      }
      clock.t = end; await flush(); await flush();
    },
    async settle() { await flush(); await flush(); await flush(); },
    probes(from) { return server.calls.slice(from || 0).filter(c => c.op === 'vault2visible'); },
    /* every probe since call index `from`: { t, ids (all its requests, in order), n (requests), bodies } */
    asks(from) { const out = []; let cur = null; for (const c of X.probes(from)) { if (!cur || cur.burst !== c.burst) out.push(cur = { burst: c.burst, t: c.t, ids: [], n: 0, bodies: [] }); cur.ids.push(...c.ids); cur.n++; cur.bodies.push(c.raw); } return out; },
    /* the latest probe */
    lastAsk() { const a = X.asks(); return a.length ? a[a.length - 1] : { ids: [], n: 0, bodies: [] }; },
    setHidden(h) { document.hidden = !!h; fire(listeners.doc, 'visibilitychange', { type: 'visibilitychange' }); },
    fireWin(type, ev) { fire(listeners.win, type, ev); },
    release() { const h = server.held; server.held = []; h.forEach(f => f()); },
    set(store, k, v) { try { store.setItem(k, v); return 'ok'; } catch (e) { return e && e.name; } }
  };
  return X;
}

/* what the committed file sends for a device: meta ids (row order), then chr6_slot_* keys (key order), then 'default'; 50 per request */
export function expectedIds(ls) {
  const set = new Map();
  try { const m = JSON.parse(ls['chr6_slots_meta'] || '[]'); if (Array.isArray(m)) m.forEach(r => { if (r && /^[A-Za-z0-9_-]{1,80}$/.test(String(r.id))) set.set(String(r.id), 1); }); } catch (e) {}
  for (const k of Object.keys(ls)) { const m = /^chr6_slot_([A-Za-z0-9_-]{1,80})$/.exec(k); if (m) set.set(m[1], 1); }
  if ('chr6' in ls) set.set('default', 1);
  return Array.from(set.keys());
}
export const batches = ids => { const out = []; for (let i = 0; i < ids.length; i += 50) out.push(ids.slice(i, i + 50)); if (!out.length) out.push([]); return out; };
/* synthetic ids of the current shape ('s' + 9-10 [0-9a-z]) */
export const sid = (n, p) => 's' + (p || 'q') + String(n).padStart(8, '0');
export const tomb = (id, extra) => Object.assign({ id, title: '', deleted: true, deletedAt: 1790000000000, deleteOpId: 'dl2_' + id + '_1790000000000', recoverySnapshotId: null, lifecycleVersion: 1,
  serverTombstone: { rev: 12, authority: 'canonical', at: 1790000000000, source: 'dl2-delete', bodyPreserved: false, localState: null }, purgedAt: 1790000001000 }, extra || {});
export const live = (id, title) => ({ id, title: title || ('物語 ' + id), updatedAt: '2026-12-01T00:00:00.000Z', turns: 3 });
