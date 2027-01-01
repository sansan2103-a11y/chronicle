// EVICT1 stage 2 (automatic run on HOME, decided by the account): when the device is short of space, the device copies of a few stories that
// were not opened lately and are proven identical to the server are removed. The stage-1 gates are not loosened.
// Synthetic data only. No network. The real KEY1 / fix569 / fix562 / STORE1b files run in a vm sandbox with a fake localStorage that has a quota.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fail = 0; const A = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } };
const FILES = ['v292DfixKEY1-story-key.js', 'v292Dfix569-gc-shadow.js', 'v292Dfix562-backup-inventory.js', 'v292DfixSTORE1b-device-free.js'];
// ★r5: the shipped file has the owner's keyless entry open (EV_AUTO_OWNER_GO = true) and caps the owner stage at 1 story per page view (EV_AUTO_MAX_OWNER = 1).
// SHIP = the files exactly as shipped; CUR = shipped with the owner cap lifted to 2 (keeps the 2-story paths covered); HOLD = shipped with the entry closed again (must keep doing nothing).
const SHIP0 = Object.fromEntries(FILES.map(f => [f, fs.readFileSync(path.join(root, f), 'utf8')]));   // as shipped (3 matching stories per automatic run)
/* r7: the sections below were written for the owner-only stage. They keep testing that gating on a copy with EV_AUTO_ALL = false and the earlier
   automatic cap of 2; the all-accounts behaviour of the shipped file is tested in the "r7 ALL1" section. */
const SHIP = Object.assign({}, SHIP0); { const k = 'v292DfixSTORE1b-device-free.js', a = 'var EV_AUTO_ALL = true;', m = 'EV_STOP_X = 1.2, EV_AUTO_MAX = 3,';
  if (SHIP0[k].split(a).length !== 2 || SHIP0[k].split(m).length !== 2) throw new Error('EV_AUTO_ALL / EV_AUTO_MAX line not found exactly once');
  SHIP[k] = SHIP0[k].replace(a, 'var EV_AUTO_ALL = false;').replace(m, 'EV_STOP_X = 1.2, EV_AUTO_MAX = 2,')
    .replace("pre.open === true ? EV_OPEN_MAX : EV_AUTO_MAX","pre.open === true ? EV_OPEN_MAX : w1.why==='owner' ? 1 : EV_AUTO_MAX"); }
const CUR = Object.assign({}, SHIP), HOLD = Object.assign({}, SHIP); { const k = 'v292DfixSTORE1b-device-free.js', a = 'var EV_AUTO_OWNER_GO = true;', c = "w1.why==='owner' ? 1 : EV_AUTO_MAX"; if (SHIP[k].split(a).length !== 2 || SHIP[k].split(c).length !== 2) throw new Error('EV_AUTO_OWNER_GO / EV_AUTO_MAX_OWNER line not found exactly once'); HOLD[k] = SHIP[k].replace(a, 'var EV_AUTO_OWNER_GO = false;'); CUR[k] = SHIP[k].replace(c, "w1.why==='owner' ? 2 : EV_AUTO_MAX"); }
const PREV = Object.fromEntries(FILES.map(f => [f, execSync('git show ce05e9d:' + f, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 27 })]));   // stage 1 as shipped
const sha = s => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const NOW = Date.now(), DAY = 86400000, iso = ms => new Date(NOW - ms).toISOString();
const KB = 1024, PROBE = '__v543hp', LOGK = 'v292DfixSTORE1Log', KEEP = 'v292Dfix402_evkeep_';
const OWNER = { accountId: 'acc1', entitlement: 'owner', status: 'active' }, BETA = { accountId: 'acc1', entitlement: 'beta', status: 'active' };

// ---------- fake Storage with a quota (total of key + value lengths) ----------
function mkStorage(init) {
  const data = new Map(Object.entries(init || {})), log = { get: [], set: [], rem: [] }, hooks = { quota: Infinity }, over = {};
  const used = () => { let n = 0; for (const [k, v] of data) n += k.length + v.length; return n; };
  const methods = {
    getItem(k) { k = String(k); log.get.push(k); return data.has(k) ? data.get(k) : null; },
    setItem(k, v) { k = String(k); v = String(v);
      const next = used() - (data.has(k) ? k.length + data.get(k).length : 0) + k.length + v.length;
      if ((hooks.failSet && hooks.failSet(k)) || next > hooks.quota) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; }
      log.set.push(k); data.set(k, v); },
    removeItem(k) { k = String(k); log.rem.push(k); data.delete(k); },
    key(i) { const a = [...data.keys()]; return i < a.length ? a[i] : null; },
    clear() { data.clear(); }
  };
  const px = new Proxy({}, {
    get(t, p) { if (p === 'length') return data.size; if (typeof p === 'string' && Object.prototype.hasOwnProperty.call(methods, p)) return over[p] || methods[p]; return (typeof p === 'string' && data.has(p)) ? data.get(p) : undefined; },
    set(t, p, v) { if (typeof v === 'function' && Object.prototype.hasOwnProperty.call(methods, p)) { over[p] = v; return true; } data.set(String(p), String(v)); return true; },
    ownKeys() { return [...data.keys()]; },
    getOwnPropertyDescriptor(t, p) { return (typeof p === 'string' && data.has(p)) ? { value: data.get(p), enumerable: true, configurable: true, writable: true } : undefined; },
    has(t, p) { return data.has(p) || Object.prototype.hasOwnProperty.call(methods, p); },
    deleteProperty(t, p) { data.delete(p); return true; }
  });
  return { ls: px, data, log, hooks, used, free: n => { hooks.quota = used() + n; }, dump: () => Object.fromEntries(data) };
}
function mkLocks() {
  const held = [], pending = [];
  return { held, pending,
    request(name, opts, cb) { const mode = (opts && opts.mode) || 'exclusive';
      const busy = held.some(h => h.name === name && (mode === 'exclusive' || h.mode === 'exclusive'));
      if (busy) return Promise.resolve(cb(null));
      const h = { name, mode }; held.push(h);
      return Promise.resolve().then(() => cb(h)).then(v => { held.splice(held.indexOf(h), 1); return v; }, e => { held.splice(held.indexOf(h), 1); throw e; }); },
    query() { return Promise.resolve({ held: held.map(h => ({ name: h.name, mode: h.mode })), pending: pending.map(h => ({ name: h.name, mode: h.mode })) }); } };
}
// ---------- synthetic stories (same shapes as tests/evict1.test.mjs) ----------
const CFG_ALLOW = ['authorNote', 'bannedPhrases', 'creepyMode', 'dialogueLevel', 'dramaLevel', 'engineMode', 'genrePresets', 'outLen', 'reactionLevel', 'toneKey', 'artPreset'];
const stable = v => { if (v === undefined) return 'null'; if (v === null || typeof v !== 'object') return JSON.stringify(v); if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}'; };
const SIDE_A = id => ({ ['chr6_relations_' + id]: '{"千代":"友"}', ['v292Dfix77States_slot_' + id]: '{"千代":{"mokuteki":"x"}}', ['v292aiInstr_slot_' + id]: '指示' });
function projOf(id, title, body, side) {
  const cfg = {}; for (const k of CFG_ALLOW) if (body.cfg && body.cfg[k] !== undefined) cfg[k] = body.cfg[k];
  const sc = { relations: JSON.parse(side['chr6_relations_' + id] || '{}'), states77: JSON.parse(side['v292Dfix77States_slot_' + id] || '{}'), aiInstr: side['v292aiInstr_slot_' + id] ?? null };
  return { schema: 2, id, title, deleted: false, body: { cfg, cast: body.cast ?? null, scene: body.scene ?? null, turns: body.turns, mode: body.mode ?? null }, sidecar: sc, turnCount: body.turns.length };
}
function localProj(S, id) { const d = S.data, body = JSON.parse(d.get('chr6_slot_' + id)); const side = {}; for (const k of Object.keys(SIDE_A(id))) if (d.has(k)) side[k] = d.get(k);
  const meta = JSON.parse(d.get('chr6_slots_meta')), row = meta.find(r => r && r.id === id && !r.deleted);
  return projOf(id, row ? String(row.name ?? '') : '', body, side); }
// o = { age: ms since last opened, big: chars of padding in the text, cfg, origin, noCreated, favorite }
function story(id, name, o) {
  o = o || {};
  const body = { cfg: Object.assign({ authorNote: 'メモ', provider: 'openrouter', orKey: '__proxy__', aiAvatar: true }, o.cfg || {}), cast: { hero: { name: '凪' }, npcs: [] }, scene: { loc: '港' },
    turns: [{ inputType: 'DO', playerText: '行動', narrative: '本文の場面。' + (o.big ? 'あ'.repeat(o.big) : '') }], mode: 'x' };
  if (o.origin) body.origin = o.origin;
  const side = SIDE_A(id), keys = {};
  keys['chr6_slot_' + id] = JSON.stringify(body); Object.assign(keys, side);
  keys['chr6_v292Dfix135_sum_slot_' + id] = 'あらすじ';                                             // device-only store: stays
  const rec = projOf(id, name, body, side), hash = sha(stable(rec));
  keys['v292Dfix402_f781g_' + id] = JSON.stringify({ v: 1, storyId: id, state: 'CLEAN', localGeneration: 3, lastConfirmed: { serverRev: 7, fingerprint: hash }, inFlightSave: null, updatedAt: 1 });
  const t = iso(o.age == null ? 30 * DAY : o.age), row = { id, name, key: 'chr6_slot_' + id, updatedAt: t, lastOpenedAt: t };
  if (!o.noCreated) row.createdAt = iso(100 * DAY); if (o.favorite) row.favorite = true;
  const server = { status: 200, j: { ok: true, id, editEpoch: 2, migration:'owned', originSupported:true, authority: 'canonical', locked: false, deleted: false, rev: 7, recordSchema: 2, serverHash: hash,
    record: { schema: 2, title: name, deleted: false, body: JSON.parse(JSON.stringify(rec.body)), sidecar: JSON.parse(JSON.stringify(rec.sidecar)) } } };
  return { id, keys, row, server };
}
const ID = { s1: 'smauto0001', s2: 'smauto0002', s3: 'smauto0003', s4: 'smauto0004', s5: 'smauto0005', s6: 'smauto0006', v: 'smvault009' };
// default device: s1 (40 d) s2 (30 d) s3 (20 d) s4 (10 d) s5 (2 h) s6 (5 d). The newest two are s5 and s6.
function fixture(mut) {
  const list = [story(ID.s3, '物語3', { age: 20 * DAY }), story(ID.s1, '物語1', { age: 40 * DAY }), story(ID.s5, '物語5', { age: 2 * 3600000 }), story(ID.s2, '物語2', { age: 30 * DAY }),
                story(ID.s6, '物語6', { age: 5 * DAY }), story(ID.s4, '物語4', { age: 10 * DAY })];
  const F = { list, init: {}, meta: [], server: {}, me: OWNER };
  if (mut) mut(F);
  for (const s of F.list) { Object.assign(F.init, s.keys); F.meta.push(s.row); F.server[s.id] = s.server; }
  if (F.after) F.after(F);
  F.init.chr6_slots_meta = JSON.stringify(F.meta);
  return F;
}
// ---------- sandbox with the real files; timers are queued and run by hand ----------
function boot(src, F, lsKeys) {
  const S = mkStorage(Object.assign({}, F.init, lsKeys || {})), SS = mkStorage({}), L = mkLocks(), calls = { fetch: [], getstory: [], forbidden: [], refresh: 0, notes: [], order: [] }, timers = [];
  const trap = name => new Proxy({}, { get(t, p) { if (typeof p === 'symbol' || p === 'then') return undefined; calls.forbidden.push(name + '.' + String(p)); return () => { throw new Error('forbidden ' + name + '.' + String(p)); }; } });
  const noop = () => 0;
  let own = false;
  const win = { console: { log: noop, warn: noop, error: noop }, localStorage: S.ls, sessionStorage: SS.ls, Storage: function Storage() {},
    setTimeout: (fn, ms) => { if (own && typeof fn === 'function') timers.push({ fn, ms }); return timers.length; }, clearTimeout: noop, setInterval: noop,
    addEventListener: noop, removeEventListener: noop, JSON, Math, Date, Promise, Object, Array, RegExp, String, Number, Error, Uint8Array, TextEncoder, crypto: crypto.webcrypto,
    performance: { now: () => 0 }, navigator: { locks: L, onLine: true }, location: { search: F.search || '' },
    document: { currentScript:{dataset:{evkeep:F.oldHome?'':'2'}}, readyState: 'complete', hidden: false, addEventListener: noop, getElementById: () => null, createElement: () => ({ style: {}, appendChild: noop, addEventListener: noop }), head: { appendChild: noop }, body: {}, documentElement: {} },
    module: { exports: {} },
    __chronicleStoryLifecycle: { tombstoneBarrierReady: true },
    __v292Dfix889: { isHidden: id => id === ID.v, hiddenIds: () => [ID.v], canonState: () => 'ready' },
    __v292Dfix893: { active: true, serverMe: () => (F.me ? JSON.parse(JSON.stringify(F.me)) : null) },
    __v292DfixCC2: { buildSchema2Record: noop },
    __v292Dfix757: { refresh() { calls.refresh++; return true; } },
    __v292DhomeNoteAdd: (t, m) => { calls.notes.push([String(t), String(m)]); return true; },
    __v292Dfix587: trap('fix587'), __v292DfixDL2: trap('DL2'), __v292Dfix579: trap('fix579'), __v292Dfix602: trap('fix602') };
  const f697 = { getStoryV2Once(id, cb) { calls.getstory.push(String(id)); calls.order.push('getstory'); const r = F.server[id]; Promise.resolve().then(() => cb(r === undefined ? { status: 404, j: { ok: false } } : JSON.parse(JSON.stringify(r)), null)); },
    projectionV2(id) { try { return localProj(S, String(id)); } catch (e) { return null; } }, canonicalString: stable, status: () => ({ storyId: null, inFlight: F.saving === true }) };
  // Home has confirmed this owner and visible rows. All server data stays inside the fixture.
  win.__v292Diso2 = { owner:()=>({doc:'current',now:'current'}), stampOf:id=>F.foreign===id?null:{c:'current',w:'current'} };
  win.__v292Dvault2CopyGate = { status:()=>({scope:'IN_SCOPE',effective:'vault',hidden:[ID.v]}) };
  win.__v292Dvault2Ui = { denied:id=>id===ID.v, status:()=>({hasVault:true,unlocked:!!F.vaultOpen}) };
  win.__v292Dfix889.mayShowRow = ({id})=>id!==ID.v;
  win.__v292DfixVAULTUNI1 = { del:id=>id===ID.v?'hidden':'ok' };
  f697.legacyHold=id=>id===F.recovery;
  f697.validSnapshot=(id,j)=>j.id===id && j.serverHash===sha(stable({...j.record,id,turnCount:j.record.body.turns.length}));
  Object.assign(win.__v292DfixCC2,{
    S2_OPTIONAL_NAMES:['memoryV1'],
    validateServerRecord:r=>r.schema!==2||!r.sidecar||!Array.isArray(r.body?.turns),
    buildWritePlan:(id,r)=>[{key:'chr6_slot_'+id,field:'body',newValue:JSON.stringify(r.body)}]
  });
  win.__v292Dfix757.confirmEvict=async(id,epoch,rev,hash)=>{
    const valid=()=>{const j=F.server[id]?.j;return !!(j&&j.ok&&!j.deleted&&!j.locked&&!j.editPending&&
      j.authority==='canonical'&&j.editEpoch===epoch&&j.rev===rev&&j.serverHash===hash);};
    if(F.beforeFinal) F.beforeFinal(F.server[id].j);
    if(valid()) return valid;
  };
  win.__v292Dfix697 = new Proxy(f697, { get(t, p) { if (typeof p === 'symbol' || Object.prototype.hasOwnProperty.call(t, p)) return t[p]; calls.forbidden.push('fix697.' + String(p)); return undefined; } });
  win.fetch = (url, opt) => { let op = null; try { op = opt && opt.body ? JSON.parse(opt.body).op : null; } catch (e) {} const c = String(opt && opt.method || 'GET') + ' ' + url + (op ? ' ' + op : ''); calls.fetch.push(c); calls.order.push(c);
    if (url === '/api/auth/me') { const m = F.meFresh === undefined ? F.me : F.meFresh; return Promise.resolve({ ok: !!m, headers: { get: () => null }, json: () => Promise.resolve(m ? Object.assign({ ok: true }, m) : { ok: false }) }); }
    if (url === '/api/save' && op === 'vault2status') return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true, hasVault: false, unlocked: false }) });
    return Promise.reject(new Error('unexpected fetch')); };
  win.window = win; win.self = win; vm.createContext(win);
  for (const f of FILES) { own = f === 'v292DfixSTORE1b-device-free.js'; vm.runInContext(src[f], win, { filename: f }); }
  const api = win.module.exports, lc = api.lockCtx(L), ops = [];
  const env = { vcUnlocked:()=>!!F.vaultOpen, ls: S.ls, ss: SS.ls, now: () => Date.now(), key1: win.__v292DfixKEY1, vault: win.__v292Dfix889, inv: win.__v292Dfix562, gate: win.__v292Dfix569, multi: true, zt1Models: ['m/primary'],
    saveBusy: () => false, otherTab: () => '0:0', iso2Foreign: () => false, evict: true, evAcct: 'acc1',
    liveProof: (id, h) => Promise.resolve().then(() => sha(stable(localProj(S, id))) === h ? null : 'content-differs') };
  const ctx = { who: () => { ops.push('me'); return Promise.resolve((F.meFresh === undefined ? F.me : F.meFresh || {}).accountId || null); }, evWho: () => { ops.push('me'); return Promise.resolve(F.meFresh === undefined ? F.me : F.meFresh); },
    getStory: id => { ops.push('getstory'); calls.getstory.push(String(id)); const r = F.server[id]; return Promise.resolve(r === undefined ? { status: 404, j: { ok: false } } : JSON.parse(JSON.stringify(r))); },
    lockHeld: lc.lockHeld, lockInfo: lc.lockInfo, withOpenLock: lc.withOpenLock, withMatLock: lc.withMatLock };
  return { win, S, L, api, env, ctx, calls, ops, timers, pub: win.__v292DfixSTORE1b };
}
const tick = () => new Promise(r => setTimeout(r, 4));
// run every queued timer (in order), letting the promises (and the real SHA-256) settle in between
const sig = X => [X.calls.fetch.length, X.calls.getstory.length, X.S.log.set.length, X.S.log.rem.length, X.S.log.get.length, X.timers.length, X.L.held.length].join();
async function settle(X) { let last = sig(X), quiet = 0; for (let i = 0; i < 1500 && quiet < 15; i++) { await tick(); const s = sig(X); if (s === last) quiet++; else { quiet = 0; last = s; } } }   // quiet = nothing read, written, asked or locked for a while
async function drain(X, max) { let n = 0; while (X.timers.length && n < (max || 40)) { const t = X.timers.shift(); n++; try { t.fn(); } catch (e) {} await settle(X); } await settle(X); return n; }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const noTime = o => JSON.parse(JSON.stringify(o).replace(/\b1[6-9]\d{11}\b/g, '0'));   // AUTOCLEAN1 writes the time of its run into its own record
const minus = (o, ks) => { const r = Object.assign({}, o); for (const k of ks) delete r[k]; return r; };
const has = (X, id) => X.S.data.has('chr6_slot_' + id), rowIds = X => JSON.parse(X.S.data.get('chr6_slots_meta')).map(r => r.id);
const noAC = { v292DfixAUTOCLEAN1Off: '1' }, ON = { v292DfixEVICT1On: '1' };
const evAuto = X => { const o = JSON.parse(X.S.data.get(LOGK) || 'null'); return o && o.evAuto ? o : null; };

// ===== 1. who it works for =====
{ const X = boot(CUR, fixture(), {}), w = (keys, me) => X.api.evAutoWho(k => (keys[k] ?? null), me);
  A(same(w({}, OWNER), { on: true, why: 'owner', acct: 'acc1' }), 'owner account: on without any device key');
  A(w({}, BETA).on === false && w({}, BETA).why === 'not-owner' && w({}, { accountId: 'acc1', entitlement: 'none', status: 'active' }).on === false, 'other accounts: off');
  A(w({}, null).why === 'no-entitlement' && w({}, { accountId: 'acc1' }).why === 'no-entitlement' && w({}, { entitlement: 'owner', status: 'active' }).why === 'no-entitlement' && w(ON, null).on === false, 'no server answer (or no entitlement / account in it): off, with the test key too');
  A(w({}, { accountId: 'acc1', entitlement: 'owner', status: 'suspended' }).on === false, 'owner that is not active: off');
  A(same(w(ON, BETA), { on: true, why: 'key', acct: 'acc1' }), 'test key: on for an account that is not the owner');
  A(w({ v292DfixEVICT1Off: '1' }, OWNER).why === 'off' && w({ v292DfixEVICT1Off: '1', v292DfixEVICT1On: '1' }, OWNER).on === false && w({ v292DfixSTORE1Off: '1' }, OWNER).on === false, 'kill (EVICT1 or STORE1) wins over owner and over the key');
  A(X.api.EV_AUTO_ALL === false && X.pub.evictAutoAll === false, 'EV_AUTO_ALL is false (all accounts stay off)'); }

// ===== 2. no key and not the owner: nothing happens (same effects as the stage-1 files) =====
for (const [name, me] of [['beta account', BETA], ['no server answer', null]]) {
  const run = async src => { const F = fixture(F => { F.me = me; }), X = boot(src, F, {}); X.S.free(50 * KB); const before = X.S.dump(); await drain(X);
    return { X, before, fetch: X.calls.fetch.join('|'), gs: X.calls.getstory.join(), set: X.S.log.set.join(), rem: X.S.log.rem.join(), dump: X.S.dump() }; };
  const a = await run(PREV), b = await run(CUR);
  A(b.gs === a.gs && b.fetch === a.fetch && b.set === a.set && b.rem === a.rem && same(noTime(a.dump), noTime(b.dump)), name + ', no key: same network, same writes, same removals, same device state as the stage-1 files (space is short)');
  A(b.set.indexOf(PROBE) < 0 && !b.X.S.data.has(PROBE) && b.X.calls.refresh === 0 && b.X.calls.notes.length === 0 && !evAuto(b.X), name + ', no key: the space is not even measured; no notice; no record');
  const st = b.X.pub.status().evict; A(st.auto === false && st.why === (me ? 'not-owner' : 'no-entitlement') && st.last === null, name + ': status says why (' + JSON.stringify(st) + ')');
  A(b.X.win.__v292Dfix562.evict1Arm({ kind: 'EVICT1' }) === null, name + ', no key: fix562 does not arm'); }

// ===== 2b. the file exactly as shipped: the owner's automatic entry is held closed (no probe, no network, no removal), the test key still works =====
{ const X = boot(HOLD, fixture(), {}); X.S.free(50 * KB); const before = X.S.dump(); await drain(X);
  const st = X.pub.status().evict;
  A(X.calls.getstory.length === 0 && X.S.log.set.every(k => k === 'v292DfixAUTOCLEAN1Log') && X.S.log.rem.length === 0 && X.calls.notes.length === 0 && Object.keys(before).filter(k => k !== 'v292DfixAUTOCLEAN1Log').every(k => X.S.dump()[k] === before[k]), 'as shipped, owner, 50KB free, no key: nothing is measured, asked or removed (only the existing AUTOCLEAN1 record is written): ' + JSON.stringify(X.S.log.set));
  A(st.why === 'owner-hold' && st.last === null, 'as shipped: status says owner-hold ' + JSON.stringify(st)); }

// ===== 3. owner, enough space: only the measurement (no network, no record, no probe key left) =====
{ const run = async src => { const X = boot(src, fixture(), {}); X.S.free(300 * KB); await drain(X); return { X, fetch: X.calls.fetch.join('|'), gs: X.calls.getstory.join(), set: X.S.log.set.filter(k => k !== PROBE).join(), rem: X.S.log.rem.filter(k => k !== PROBE).join(), dump: X.S.dump() }; };
  const a = await run(PREV), b = await run(CUR);
  A(b.fetch === a.fetch && b.gs === a.gs && b.set === a.set && b.rem === a.rem && same(noTime(a.dump), noTime(b.dump)), 'owner, 300KB free: no extra network, write or removal compared with the stage-1 files');
  A(b.X.S.log.set.filter(k => k === PROBE).length === 1 && !b.X.S.data.has(PROBE) && !evAuto(b.X), 'owner, 300KB free: one probe of 200KB, removed again; no record');
  const st = b.X.pub.status().evict; A(st.auto === true && st.by === 'owner' && st.why === 'space-ok' && st.last === null, 'owner, enough space: status ' + JSON.stringify(st)); }

// ===== 3b. ★r5 the files exactly as shipped: owner, no key, short of space -> exactly ONE story per page view (owner stage), the least recently opened =====
{ const F = fixture(), X = boot(SHIP, F, noAC); X.S.free(50 * KB);
  await drain(X); const st = X.pub.status().evict;
  A(!has(X, ID.s1) && has(X, ID.s2) && has(X, ID.s3) && has(X, ID.s4) && has(X, ID.s5) && has(X, ID.s6) && X.calls.getstory.join() === ID.s1, 'as shipped, owner, short of space: only the least recently opened story goes (asked: ' + X.calls.getstory.join() + ')');
  A(st.auto === true && st.by === 'owner' && st.last && st.last.code === 'max-stories' && st.last.stories === 1 && X.calls.notes.length === 1, 'as shipped: status max-stories with 1 story, one notice: ' + JSON.stringify(st.last)); }

// ===== 4. owner, short of space: oldest first, at most two, the newest two and the last 24 hours stay =====
{ const F = fixture(), X = boot(CUR, F, noAC); X.S.free(50 * KB); const before = X.S.dump();
  await drain(X); const after = X.S.dump(), st = X.pub.status().evict;
  A(!has(X, ID.s1) && !has(X, ID.s2) && has(X, ID.s3) && has(X, ID.s4) && has(X, ID.s5) && has(X, ID.s6), 'short of space: the two least recently opened stories go, the rest stay');
  A(same(rowIds(X), [ID.s3, ID.s5, ID.s6, ID.s4]) && !/deleted|Tombstone/.test(after.chr6_slots_meta), 'short of space: their live rows go without a tombstone; the other rows keep their order');
  A(X.calls.getstory.join() === ID.s1 + ',' + ID.s2, 'short of space: asked in the order least recently opened first, one getstory each: ' + X.calls.getstory.join());
  A(st.auto === true && st.why === 'max-stories' && st.last && st.last.code === 'max-stories' && st.last.stories === 2 && st.last.chars > 0 && st.last.headBefore === 50 * KB - PROBE.length && st.last.headAfter > 50 * KB && st.last.headAfter < 400 * KB, 'short of space: status ' + JSON.stringify(st));
  A(!/smauto|物語/.test(JSON.stringify(X.pub.status())) && !/smauto|物語/.test(after[LOGK]), 'status and the record carry numbers and codes only (no id, no title)');
  A(X.calls.notes.length === 1 && X.calls.notes[0][0] === '端末の空きを確保するため、しばらく開いていない物語 2 件の、この端末の中の写しだけを整理しました。物語は削除されていません（クラウドにあり、開くと自動で取り込みます）。' && X.calls.refresh === 1, 'short of space: one notice with the count, and the cloud rows are re-read once');
  A(X.calls.fetch.every(c => c === 'GET /api/auth/me' || c === 'POST /api/save vault2status') && X.calls.forbidden.length === 0, 'short of space: the only requests are /auth/me, vault2status and getstory (no delete, tombstone or put): ' + [...new Set(X.calls.fetch)].join(' | '));
  for (const id of [ID.s3, ID.s4, ID.s5, ID.s6]) A(Object.keys(before).filter(k => k.indexOf(id) >= 0).every(k => after[k] === before[k]), 'short of space: every key of a story that stays is byte-identical (' + id + ')');
  A(!X.S.data.has(PROBE) && X.L.held.length === 0, 'short of space: no probe key left, locks released');
  const lg = evAuto(X); A(lg && lg.evAuto.lastTry > 0 && same(lg.evAuto.q.map(x => x[1]), [2]) && lg.runs.filter(r => r.kind === 'evict-auto').length === 1 && lg.runs.find(r => r.kind === 'evict-auto').why['l:keep-newest'] === 2 && lg.runs.find(r => r.kind === 'evict-auto').why['l:recent'] === undefined, 'record: time of the run, 2 getstory, reasons by code: ' + JSON.stringify(lg.evAuto) + JSON.stringify(lg.runs.find(r => r.kind === 'evict-auto').why));
  // the same page view does not run again
  const n0 = X.calls.getstory.length; await drain(X); A(X.calls.getstory.length === n0, 'one run per page view'); }
{ // the newest two are kept even when they are old; a story opened within 24 hours is kept even when it is not among the newest two
  const F = fixture(F => { F.list = [story(ID.s1, '1', { age: 40 * DAY }), story(ID.s2, '2', { age: 30 * DAY }), story(ID.s3, '3', { age: 20 * DAY })]; }), X = boot(CUR, F, noAC); X.S.free(50 * KB);
  const r = await X.api.evAutoOnce(X.env, X.ctx); A(r.code === 'max-stories' ? false : (r.stories === 1 && !has(X, ID.s1) && has(X, ID.s2) && has(X, ID.s3)), 'three old stories: only the oldest goes, the newest two stay (' + r.code + ', ' + r.stories + ')');
  const F2 = fixture(F => { F.list = [story(ID.s1, '1', { age: 3 * 3600000 }), story(ID.s2, '2', { age: 2 * 3600000 }), story(ID.s3, '3', { age: 3600000 }), story(ID.s4, '4', { age: 20 * 60000 })]; }), X2 = boot(CUR, F2, noAC); X2.S.free(50 * KB); const b2 = X2.S.dump();
  const r2 = await X2.api.evAutoOnce(X2.env, X2.ctx);
  A(r2.code === 'no-candidate' && r2.stories === 0 && r2.q === 0 && X2.ops.length === 0 && same(b2, X2.S.dump()) && X2.S.log.set.every(k => k === PROBE), 'everything opened within 24 hours: no candidate, no network, nothing written (' + r2.code + ')');
  const F3 = fixture(F => { F.list.forEach(s => { delete s.row.lastOpenedAt; delete s.row.updatedAt; }); }), X3 = boot(CUR, F3, noAC); X3.S.free(50 * KB);
  const r3 = await X3.api.evAutoOnce(X3.env, X3.ctx); A(r3.code === 'no-candidate' && X3.ops.length === 0, 'rows without any time: never chosen automatically (' + r3.code + ')'); }

// ===== 5. stop condition: max(400KB, 1.2 x the size of the story just removed) =====
{ const F = fixture(F => { F.list[1] = story(ID.s1, '大きい物語', { age: 40 * DAY, big: 360 * KB }); }), X = boot(CUR, F, noAC); X.S.free(100 * KB);
  const r = await X.api.evAutoOnce(X.env, X.ctx);
  A(r.code === 'recovered' && r.stories === 1 && r.q === 1 && !has(X, ID.s1) && has(X, ID.s2) && r.headAfter === Math.ceil(r.chars * 1.2) && r.headAfterLower === true, 'a 360KB story is removed with 100KB free: space is back above max(400KB, 1.2 x) so the run stops after one: ' + JSON.stringify([r.code, r.stories, r.chars, r.headAfter])); }
{ const F = fixture(F => { F.list[1] = story(ID.s1, '大きい物語', { age: 40 * DAY, big: 500 * KB }); }), X = boot(CUR, F, noAC); X.S.free(20 * KB);
  const r = await X.api.evAutoOnce(X.env, X.ctx);
  A(r.code === 'recovered' && r.stories === 2 && r.q === 2 && !has(X, ID.s1) && !has(X, ID.s2) && has(X, ID.s3) && r.headAfter === 400 * KB && r.headAfterLower === true, 'a 500KB story with 20KB free leaves about 520KB, less than 1.2 x its size: the run goes on to the next (small) one and then stops at 400KB (' + JSON.stringify([r.code, r.stories, r.headAfter]) + ')'); }
{ const X = boot(CUR, fixture(), noAC); X.S.hooks.failSet = k => k === PROBE; const b = X.S.dump();
  const r = await X.api.evAutoOnce(X.env, X.ctx); A(r.code !== 'space-ok' && r.code !== 'space-unknown' && r.headBefore === 0, 'probe refused by quota at every size reads as 0 free, not as enough space (' + r.code + ', ' + r.headBefore + ')');
  const X2 = boot(CUR, fixture(), noAC); X2.S.ls.setItem = (k, v) => { if (k === PROBE) { const e = new Error('blocked'); e.name = 'SecurityError'; throw e; } X2.S.data.set(String(k), String(v)); };
  const r2 = await X2.api.evAutoOnce(X2.env, X2.ctx); A(r2.code === 'space-unknown' && r2.stories === 0 && X2.ops.length === 0 && same(b, X2.S.dump()), 'space cannot be measured: nothing runs (' + r2.code + ')');
  const h = X.api.evHead; const X3 = boot(CUR, fixture(), noAC); X3.S.free(123456);
  A(same(h(X3.env, 200 * KB), { v: 123456 - PROBE.length, lower: false }) && same(h(X3.env, 100 * KB), { v: 100 * KB, lower: true }) && !X3.S.data.has(PROBE), 'evHead: exact below the cap, lower bound at the cap, probe key removed'); }

// ===== 6. not again within 10 minutes; 6 getstory a day; a refused story is not retried in the same run =====
{ const X = boot(CUR, fixture(), noAC); X.S.free(50 * KB);
  const r1 = await X.api.evAutoOnce(X.env, X.ctx), n1 = X.ops.length, d1 = X.S.dump();
  const r2 = await X.api.evAutoOnce(X.env, X.ctx);
  A(r1.stories === 2 && r2.code === 'too-soon' && X.ops.length === n1 && same(d1, X.S.dump()) && X.S.log.set.filter(k => k === PROBE).length > 0, 'second run within 10 minutes: too-soon, no network, nothing written (' + r2.code + ')');
  const r3 = await X.api.evAutoOnce(X.env, X.ctx, { force: true }); A(r3.code !== 'too-soon', 'force skips only the 10-minute gap (' + r3.code + ')');
  const back = ms => { const o = JSON.parse(X.S.data.get(LOGK)); o.evAuto.lastTry -= ms; X.S.data.set(LOGK, JSON.stringify(o)); };
  back(11 * 60000); const r4 = await X.api.evAutoOnce(X.env, X.ctx); A(r4.code !== 'too-soon', 'after 10 minutes it may run again (' + r4.code + ')');
  const o = JSON.parse(X.S.data.get(LOGK)); o.evAuto.lastTry = NOW - 3600000; o.evAuto.q = [[NOW - 7200000, 3], [NOW - 3600000, 3]]; X.S.data.set(LOGK, JSON.stringify(o)); const n5 = X.ops.length;
  const r5 = await X.api.evAutoOnce(X.env, X.ctx, { force: true }); A(r5.code === 'day-cap' && X.ops.length === n5, '6 getstory in the last 24 hours: day-cap, with force too (' + r5.code + ')');
  o.evAuto.q = [[NOW - 25 * 3600000, 3], [NOW - 3600000, 2]]; X.S.data.set(LOGK, JSON.stringify(o)); const r6 = await X.api.evAutoOnce(X.env, X.ctx); A(r6.code !== 'day-cap', 'entries older than 24 hours are not counted (' + r6.code + ')'); }
{ // three candidates whose server copy differs: three getstory, none retried, nothing removed; then the day budget shrinks
  const F = fixture(F => { F.after = F => { for (const id of [ID.s1, ID.s2, ID.s3, ID.s4]) F.server[id].j.record.body.turns[0].narrative = '別の本文'; }; }), X = boot(CUR, F, noAC); X.S.free(50 * KB); const b = X.S.dump();
  const r = await X.api.evAutoOnce(X.env, X.ctx);
  A(r.code === 'q-cap' && r.stories === 0 && r.q === 3 && X.calls.getstory.join() === [ID.s1, ID.s2, ID.s3].join() && r.why['content-mismatch'] === 3, 'differing stories: 3 getstory at most, each story asked once: ' + JSON.stringify([r.code, r.q, r.why]));
  A(same(minus(b, [LOGK]), minus(X.S.dump(), [LOGK])), 'differing stories: nothing removed, nothing but the record written');
  const X2 = boot(CUR, fixture(F => { F.after = F => { delete F.server[ID.s1]; F.server[ID.s2] = null; }; }), noAC); X2.S.free(50 * KB); X2.ctx.getStory = id => { X2.ops.push('getstory'); return Promise.resolve(id === ID.s2 ? null : { status: 404, j: { ok: false } }); };
  const r2 = await X2.api.evAutoOnce(X2.env, X2.ctx); A(r2.code === 'stopped' && r2.failed === 'server-unreachable' && r2.q === 2 && r2.stories === 0, 'server not reachable: the whole run stops (' + JSON.stringify([r2.code, r2.failed, r2.q]) + ')'); }
{ const X = boot(CUR, fixture(), noAC); X.S.free(50 * KB); X.S.hooks.failSet = k => k === LOGK; const b = X.S.dump();
  const r = await X.api.evAutoOnce(X.env, X.ctx); A(r.code === 'log-unwritable' && X.ops.length === 0 && same(b, X.S.dump()), 'the record cannot be written: nothing runs (' + r.code + ')'); }

// ===== 7. device-only settings (stage 3): the four whitelisted settings pass when their value is in range (they go into the keep record); out-of-range values, favorites and other choices stay out =====
{ const F = fixture(F => { F.list[1] = story(ID.s1, '1', { age: 40 * DAY, cfg: { artStyle: 6 } }); F.list[3] = story(ID.s2, '2', { age: 30 * DAY, cfg: { artStyle: 3 } }); F.list[0] = story(ID.s3, '3', { age: 20 * DAY, favorite: true }); }), X = boot(CUR, F, noAC); X.S.free(50 * KB);
  A(X.api.evExtra(ID.s1, X.env) === null && X.api.evExtra(ID.s2, X.env) === null && X.api.evExtra(ID.s4, X.env) === null, 'artStyle 6, 3 and absent pass: ' + [ID.s1, ID.s2, ID.s4].map(i => X.api.evExtra(i, X.env)).join(' / '));
  A(X.api.ZT_CFG_DEFAULT.artStyle.join() === '3,6', 'the rule for deleted stories (ZT_CFG_DEFAULT) is unchanged');
  const r = await X.api.evAutoOnce(X.env, X.ctx);
  A(!has(X, ID.s1) && !has(X, ID.s2) && has(X, ID.s3) && has(X, ID.s4) && r.stories === 2 && r.why['l:meta-favorite'] === 1, 'run: the artStyle 6 story goes (oldest first), the favorite stays: ' + JSON.stringify(r.why));
  A(JSON.parse(X.S.data.get(KEEP + ID.s1)).cfg.artStyle === 6 && JSON.parse(X.S.data.get(KEEP + ID.s2)).cfg.artStyle === 3, 'run: each keep record holds that story\'s artStyle'); }
{ // type and range: a value outside the whitelist stops the story with the name of the key; the other device-only settings keep the old rule
  const bad = [['artStyle', 10], ['artStyle', -1], ['artStyle', 2.5], ['artStyle', '6'], ['showInner', 1], ['simpleMode', 'true'], ['aiAvatar', null]];
  for (const [k, v] of bad) { const X = boot(CUR, fixture(F => { F.list[1] = story(ID.s1, '1', { age: 40 * DAY, cfg: { [k]: v } }); }), noAC), b = X.S.dump();
    const m = await X.api.evictOne(ID.s1, X.env, X.ctx); A(m.ok === false && m.code === 'local-only-cfg:' + k && same(b, X.S.dump()), 'out of the whitelist (' + k + ' = ' + JSON.stringify(v) + '): refused, nothing changed (' + m.code + ')'); }
  for (const [k, v, code] of [['orModel', 'm/other', 'local-only-cfg:orModel'], ['model', 'x', 'local-only-cfg:model'], ['debug', true, 'local-only-cfg:debug'], ['provider', 'novelai', 'local-only-cfg:provider'], ['orKey', 'sk-secret', 'local-only-cfg:orKey'], ['mystery', 1, 'local-only-cfg:unknown']]) {
    const X = boot(CUR, fixture(F => { F.list[1] = story(ID.s1, '1', { age: 40 * DAY, cfg: { [k]: v } }); }), noAC);
    const m = await X.api.evictOne(ID.s1, X.env, X.ctx); A(m.ok === false && m.code === code && !X.S.data.has(KEEP + ID.s1), 'device-only ' + k + ' that is not the default: still refused, no keep record (' + m.code + ')'); }
  for (const cfg of [{ artStyle: 0 }, { artStyle: 9 }, { showInner: false, simpleMode: true, aiAvatar: false }]) { const X = boot(CUR, fixture(F => { F.list[1] = story(ID.s1, '1', { age: 40 * DAY, cfg }); }), noAC);
    const m = await X.api.evictOne(ID.s1, X.env, X.ctx), k = JSON.parse(X.S.data.get(KEEP + ID.s1) || 'null'); A(m.ok === true && k && Object.keys(cfg).every(c => k.cfg[c] === cfg[c]), 'in range ' + JSON.stringify(cfg) + ': removed, the values are in the keep record: ' + JSON.stringify(k && k.cfg)); } }

// ===== 8. the keep record (v2): fixed fields, whitelisted cfg only, written and read back before anything is removed; no record, no removal =====
{ const F = fixture(F => { F.list[1] = story(ID.s1, '1', { age: 40 * DAY, origin: { scenarioId: 'sc1', scenarioRev: 2 } }); }), X = boot(CUR, F, noAC); X.S.free(50 * KB);
  const order = []; const G = X.env.gate; X.env.gate = { tryDeleteExact(q) { order.push('rem:' + q.key); return G.tryDeleteExact(q); } }; const set0 = X.S.ls.setItem;
  const r = await X.api.evictOne(ID.s1, X.env, X.ctx), raw = X.S.data.get(KEEP + ID.s1), k = JSON.parse(raw || 'null');
  A(r.ok === true && r.keep === true && k && Object.keys(k).sort().join() === 'acct,at,cfg,chars,createdAt,hash,origin,rev,sid,v' && k.v === 2 && k.acct === 'acc1' && k.sid === ID.s1 && k.rev === 7 && /^[0-9a-f]{64}$/.test(k.hash) && k.chars === r.chars
    && k.createdAt === F.list[1].row.createdAt && same(k.origin, { scenarioId: 'sc1', scenarioRev: 2 }) && same(k.cfg, { aiAvatar: true }) && raw.length <= 400, 'keep record v2: exactly v / at / acct / sid / rev / hash / chars / createdAt / origin / cfg: ' + raw);
  A(X.S.log.set.indexOf(KEEP + ID.s1) === 0 && order.length > 0 && !/メモ|openrouter|__proxy__|本文|凪|provider|orKey/.test(raw), 'keep record: written first; no secret-capable setting, text or name in it');
  const so = X.win.__v292DfixKEY1.storyOf(KEEP + ID.s1); A(so && so.id === ID.s1 && so.kind === 'flag' && X.api.familyClass(so.family) === 'b', 'keep record: KEY1 knows the key as that story\'s (kind ' + (so && so.kind) + ', class ' + (so && X.api.familyClass(so.family)) + ')'); }
{ const X = boot(CUR, fixture(), noAC); X.S.hooks.failSet = k => k.indexOf(KEEP) === 0; const b = X.S.dump();
  const r = await X.api.evictOne(ID.s1, X.env, X.ctx);
  A(r.ok === false && r.code === 'keep-write-failed' && r.keys === 0 && r.metaRemoved === false && same(b, X.S.dump()) && X.S.log.rem.length === 0, 'keep record cannot be written: the story is not removed, nothing changed (' + r.code + ')');
  A(X.win.__v292Dfix562.deletePolicy({ key: 'chr6_slot_' + ID.s1, intent: 'device-evict' }).allow === false, 'keep record cannot be written: the proof is disarmed');
  X.S.free(50 * KB); const r2 = await X.api.evAutoOnce(X.env, X.ctx); A(r2.code === 'stopped' && r2.failed === 'keep-write-failed' && r2.stories === 0 && r2.q === 1, 'automatic run: stops at the first story whose record cannot be written (' + JSON.stringify([r2.code, r2.failed, r2.q]) + ')'); }
{ // nothing device-only to keep -> the record still carries account / id / revision / hash / chars (the open-time space check needs chars); a second removal does not lose what the first record holds
  const F = fixture(F => { F.list[1] = story(ID.s1, '1', { age: 40 * DAY, noCreated: true }); }), X = boot(CUR, F, noAC);
  const r = await X.api.evictOne(ID.s1, X.env, X.ctx), k0 = JSON.parse(X.S.data.get(KEEP + ID.s1) || 'null'); A(r.ok === true && r.keep === true && k0 && k0.v === 2 && k0.createdAt === null && k0.origin === null && k0.chars === r.chars, 'no createdAt and no scenario stamp: the record is written with nulls: ' + JSON.stringify(k0));
  const F2 = fixture(F => { F.list[1] = story(ID.s1, '1', { age: 40 * DAY, noCreated: true }); F.init[KEEP + ID.s1] = JSON.stringify({ v: 1, at: 5, createdAt: '2026-01-02T03:04:05.000Z', origin: { scenarioId: 'sc9', scenarioRev: 4 } }); }), X2 = boot(CUR, F2, noAC);
  const r2 = await X2.api.evictOne(ID.s1, X2.env, X2.ctx), k2 = JSON.parse(X2.S.data.get(KEEP + ID.s1));
  A(!r2.ok && r2.code==='keep-unconfirmed' && has(X2,ID.s1) && k2.v===1 && X2.S.data.get(KEEP+ID.s1)===F2.init[KEEP+ID.s1] && !X2.calls.getstory.length,'an unowned v1 record and the full copy must remain untouched');
  const X3 = boot(CUR, fixture(F => { F.init[KEEP + ID.s1] = '{broken'; }), noAC), b3 = X3.S.dump(), r3 = await X3.api.evictOne(ID.s1, X3.env, X3.ctx);
  A(r3.ok === false && r3.code === 'keep-unreadable' && same(b3, X3.S.dump()), 'an unreadable record is not overwritten and the story stays (' + r3.code + ')'); }
{ // deleted later: the record goes with the story in the device clean-up (it is not an unknown key)
  const F = fixture(F => { F.after = F => { const row = F.meta.find(r => r.id === ID.s1); F.meta[F.meta.indexOf(row)] = { id: ID.s1, deleted: true, deletedAt: 5, deleteOpId: 'op1', title: '1', serverTombstone: { at: 5, rev: 8 } };
    F.init[KEEP + ID.s1] = JSON.stringify({ v: 1, at: 5, createdAt: iso(100 * DAY), origin: null }); const s = F.server[ID.s1].j; s.deleted = true; s.rev = 8; s.record.deleted = true;
    const mk = JSON.parse(F.init['v292Dfix402_f781g_' + ID.s1]); mk.lastConfirmed = { serverRev: 8, fingerprint: 'b'.repeat(64) }; F.init['v292Dfix402_f781g_' + ID.s1] = JSON.stringify(mk); }; }), X = boot(CUR, F, noAC);
  delete X.env.evict; delete X.env.liveProof; delete X.env.evAcct;
  const pl = X.api.keysFor(ID.s1, X.env), fr = await X.api.freeOne(ID.s1, X.env, X.ctx);
  A(pl.side.indexOf(KEEP + ID.s1) >= 0 && pl.unknownKept === 0 && pl.refused === 0 && fr.ok === true && !X.S.data.has(KEEP + ID.s1) && !has(X, ID.s1), 'deleted story: the clean-up (FREE path) plans the record as a known key and removes it with the story: ' + JSON.stringify([fr.ok, fr.code])); }

// ===== 9. createdAt comes back after a re-fetch; nothing else in the meta changes =====
{ const F = fixture(F => { F.list[1] = story(ID.s1, '1', { age: 40 * DAY, noCreated: true }); F.list[3] = story(ID.s2, '2', { age: 30 * DAY, noCreated: true }); F.list[5] = story(ID.s4, '4', { age: 10 * DAY, noCreated: true });
    F.init[KEEP + ID.s1] = JSON.stringify({ v: 1, at: 5, createdAt: '2026-01-02T03:04:05.000Z', origin: { scenarioId: 'sc9', scenarioRev: 4 } });
    F.init[KEEP + ID.s4] = JSON.stringify({ v: 1, at: 5, createdAt: null, origin: { scenarioId: 'sc9', scenarioRev: 4 } }); }), X = boot(CUR, F, noAC);
  const m0 = JSON.parse(X.S.data.get('chr6_slots_meta')), b = X.S.dump(), ids = X.api.evKeepTargets(X.env);
  A(same(ids, [ID.s1]), 'restore targets: only the row without createdAt whose record has one: ' + ids.join());
  const r = X.api.evKeepRestore(X.env, ids), m1 = JSON.parse(X.S.data.get('chr6_slots_meta'));
  const want = m0.map(x => x.id === ID.s1 ? Object.assign({}, x, { createdAt: '2026-01-02T03:04:05.000Z' }) : x);
  A(r.restored === 1 && X.S.data.get('chr6_slots_meta') === JSON.stringify(want) && m1.find(x => x.id === ID.s1).createdAt === '2026-01-02T03:04:05.000Z', 'restore: createdAt is added to that row; every other row and field is byte-identical');
  A(same(minus(b, ['chr6_slots_meta']), minus(X.S.dump(), ['chr6_slots_meta'])) && X.S.data.has(KEEP + ID.s1) && JSON.parse(X.S.data.get('chr6_slot_' + ID.s1)).origin === undefined, 'restore: the record stays, the scenario stamp is not put back into the body, no other key changes');
  A(X.api.evKeepTargets(X.env).length === 0 && X.api.evKeepRestore(X.env, ids).restored === 0, 'restore: nothing to do the second time');
  const X2 = boot(CUR, F, noAC); X2.S.data.set('chr6_slots_meta', JSON.stringify(JSON.parse(X2.S.data.get('chr6_slots_meta')), null, 1)); const b2 = X2.S.dump();
  const r2 = X2.api.evKeepRestore(X2.env, [ID.s1]); A(r2.restored === 0 && r2.why === 'meta-not-canonical' && same(b2, X2.S.dump()), 'restore: a meta that is not in the plain JSON.stringify form is left alone (' + r2.why + ')');
  const F3 = fixture(F => { F.list[1] = story(ID.v, '隠した物語', { age: 40 * DAY, noCreated: true }); F.init[KEEP + ID.v] = JSON.stringify({ v: 1, at: 5, createdAt: '2026-01-02T03:04:05.000Z', origin: null }); }), X3 = boot(CUR, F3, noAC); X3.S.log.get.length = 0;
  A(X3.api.evKeepTargets(X3.env).length === 0 && !X3.S.log.get.some(k => k.indexOf(ID.v) >= 0), 'restore: a Vault story is skipped before any of its keys is read'); }
{ // through the page: the owner's HOME restores createdAt even when space is fine (local only), and a non-owner's HOME does not
  const mut = F => { F.list[1] = story(ID.s1, '1', { age: 40 * DAY, noCreated: true }); F.init[KEEP + ID.s1] = JSON.stringify({ v: 1, at: 5, createdAt: '2026-01-02T03:04:05.000Z', origin: null }); };
  const X = boot(CUR, fixture(mut), noAC); X.S.free(300 * KB); await drain(X);
  A(JSON.parse(X.S.data.get('chr6_slots_meta')).find(x => x.id === ID.s1).createdAt === '2026-01-02T03:04:05.000Z' && X.calls.getstory.length === 0 && X.pub.status().evict.keep.restored === 1 && X.pub.status().evict.why === 'space-ok', 'owner HOME: createdAt restored, no getstory (' + JSON.stringify(X.pub.status().evict) + ')');
  const X2 = boot(CUR, fixture(F => { mut(F); F.me = BETA; }), noAC), b2 = X2.S.dump(); await drain(X2);
  A(same(b2, X2.S.dump()) && X2.calls.fetch.length === 0, 'non-owner HOME: the restore does not run either'); }

// ===== 10. test overrides are read only with the test key =====
{ const QA = { v292DfixEVICT1QaLowKB: '5000', v292DfixEVICT1QaStopKB: '5500', v292DfixEVICT1QaOnly: ID.s6 + ', ' + ID.s5 + ',bad id', v292DfixEVICT1QaAgeMin: '30' };
  const X = boot(CUR, fixture(), Object.assign({}, noAC, QA)); X.S.free(300 * KB); X.S.log.get.length = 0;
  const q0 = X.api.evQa(k => X.S.ls.getItem(k)); A(q0.qa === false && q0.low === 200 * KB && q0.stop === 400 * KB && q0.only === null && q0.ageMs === DAY && !X.S.log.get.some(k => /EVICT1Qa/.test(k)), 'no test key: the overrides are not read at all');
  const r0 = await X.api.evAutoOnce(X.env, X.ctx); A(r0.code === 'space-ok' && !X.S.log.get.some(k => /EVICT1Qa/.test(k)), 'no test key: a run with 300KB free stops at space-ok and never reads an override (' + r0.code + ')');
  const X2 = boot(CUR, fixture(), Object.assign({}, noAC, QA, ON)); X2.S.free(300 * KB);
  const q = X2.api.evQa(k => X2.S.ls.getItem(k)); A(q.qa === true && q.low === 5000 * KB && q.stop === 5500 * KB && q.ageMs === 30 * 60000 && same(Object.keys(q.only).sort(), [ID.s5, ID.s6]), 'test key: overrides are read: ' + JSON.stringify(q));
  const r = await X2.api.evAutoOnce(X2.env, X2.ctx);
  A(r.code === 'max-stories' && r.stories === 2 && r.qa === true && !has(X2, ID.s5) && !has(X2, ID.s6) && [ID.s1, ID.s2, ID.s3, ID.s4].every(i => has(X2, i)) && X2.calls.getstory.join() === ID.s6 + ',' + ID.s5, 'test key: only the listed stories are touched (the newest-two rule is off, the 24 hours are 30 minutes), oldest first: ' + JSON.stringify([r.code, r.stories, X2.calls.getstory]));
  const X3 = boot(CUR, fixture(F => { F.me = BETA; }), Object.assign({}, noAC, { v292DfixEVICT1QaOnly: 'nope' }, ON)); X3.S.free(50 * KB);
  const r3 = await X3.api.evAutoOnce(X3.env, X3.ctx); A(r3.code === 'no-candidate' && X3.ops.length === 0, 'test key: a list without a valid id means no story at all (' + r3.code + ')'); }

// ===== 11. account: the answer right before the run must be the same account and still entitled; fix562 follows the account =====
{ const X = boot(CUR, fixture(F => { F.meFresh = BETA; }), noAC); X.S.free(50 * KB); const r = await X.api.evAutoOnce(X.env, X.ctx);
  A(r.code === 'not-owner' && r.stories === 0 && r.q === 0 && has(X, ID.s1), 'the fresh answer is not the owner: nothing is removed (' + r.code + ')');
  const X2 = boot(CUR, fixture(F => { F.meFresh = { accountId: 'acc2', entitlement: 'owner', status: 'active' }; }), noAC); X2.S.free(50 * KB); const r2 = await X2.api.evAutoOnce(X2.env, X2.ctx);
  A(r2.code === 'principal-changed' && r2.q === 0 && has(X2, ID.s1), 'the fresh answer is another account: nothing is removed (' + r2.code + ')');
  const X3 = boot(CUR, fixture(F => { F.meFresh = null; }), noAC); X3.S.free(50 * KB); const r3 = await X3.api.evAutoOnce(X3.env, X3.ctx);
  A(r3.code === 'no-entitlement' && has(X3, ID.s1), 'no fresh answer: nothing is removed (' + r3.code + ')');
  const X4 = boot(CUR, fixture(), noAC), I = X4.win.__v292Dfix562; A(I.evict1Arm({ kind: 'EVICT1' }) !== null, 'fix562: owner account arms without the device key'); I.evict1Disarm();
  const X5 = boot(CUR, fixture(), noAC); X5.env.evAcct = 'acc2'; const r5 = await X5.api.evictOne(ID.s1, X5.env, X5.ctx); A(r5.code==='foreign' && X5.ops.length===0 && has(X5, ID.s1), 'evictOne: the account that turned it on must be the account now (' + r5.code + ')');
  const X6 = boot(CUR, fixture(), noAC); X6.ctx.who = () => Promise.resolve('acc9'); X6.env.evAcct = 'acc9'; const b6 = X6.S.dump(), r6 = await X6.api.evictOne(ID.s1, X6.env, X6.ctx);
  A(!r6.ok && r6.code==='foreign' && r6.keys===0 && same(b6,X6.S.dump()) && !X6.calls.getstory.length,'the account changed before the device copy could be read');
  const Y=boot(CUR,fixture(),noAC), inv=Y.env.inv, before=Y.S.dump();
  Y.env.inv={...inv,evict1Arm:p=>inv.evict1Arm({...p,accountId:'acc9',accountIdAfter:'acc9'})};
  const forged=await Y.api.evictOne(ID.s1,Y.env,Y.ctx);
  A(forged.code==='policy-refused'&&forged.policyWhy==='proof-account'&&forged.keys===0&&same(before,Y.S.dump()),'fix562 refuses a proof for another account before the first removal'); }

// ===== 12. through the page: kill, story page, saving, AUTOCLEAN1 first, manual entry =====
{ const X = boot(CUR, fixture(), Object.assign({}, noAC, { v292DfixEVICT1Off: '1' })); X.S.free(50 * KB); const b = X.S.dump(); await drain(X);
  A(same(b, X.S.dump()) && X.calls.fetch.length === 0 && X.calls.getstory.length === 0 && X.pub.status().evict.why === 'off' && X.pub.status().evict.auto === false, 'kill on an owner device: nothing happens (' + JSON.stringify(X.pub.status().evict) + ')'); }
{ const X = boot(CUR, fixture(F => { F.search = '?story=' + ID.s3; }), noAC); X.S.free(50 * KB); const b = X.S.dump(); await drain(X);
  A(same(b, X.S.dump()) && X.calls.getstory.length === 0 && X.pub.status().evict.why === 'not-home', 'a ?story= page: never runs (' + X.pub.status().evict.why + ')'); }
{ const X = boot(CUR, fixture(F => { F.saving = true; }), noAC); X.S.free(50 * KB); const b = X.S.dump(); await drain(X);
  A(same(b, X.S.dump()) && X.calls.getstory.length === 0 && X.pub.status().evict.why === 'busy', 'a save is in flight: waits, then gives up for this view (' + X.pub.status().evict.why + ')'); }
{ const X = boot(CUR, fixture(), noAC); X.S.free(50 * KB); X.L.held.push({ name: 'chronicle:evict1-auto', mode: 'exclusive' }); const b = X.S.dump(); await drain(X);
  A(same(b, X.S.dump()) && X.calls.getstory.length === 0 && X.calls.fetch.length === 0 && X.pub.status().evict.why === 'busy', 'another HOME tab is running the eviction: this view does not run (' + X.pub.status().evict.why + ')'); }
{ // Both mechanisms run, once each. EVICT1 is scheduled before the slower cleanup of deleted material.
  const X = boot(CUR, fixture(), {}); X.S.free(50 * KB); await drain(X);
  const ac = X.S.log.set.indexOf('v292DfixAUTOCLEAN1Log'), ev = X.S.log.set.indexOf(LOGK);
  A(ev>=0 && ac>ev && !has(X,ID.s1) && !has(X,ID.s2) && X.pub.status().evict.last.stories===2 && X.calls.getstory.length===2,'EVICT1 runs first and does not repeat after AUTOCLEAN1'); }
{ const X = boot(CUR, fixture(), noAC); X.S.free(50 * KB); const r = await X.pub.evictAuto({ force: true });
  A(same(r, { ok: false, code: 'off' }) && has(X, ID.s1) && X.calls.fetch.length === 0, 'manual evictAuto without the test key: off (' + JSON.stringify(r) + ')');
  const X2 = boot(CUR, fixture(F => { F.me = BETA; }), Object.assign({}, noAC, ON)); X2.S.free(50 * KB);
  const r2 = await X2.pub.evictAuto({ force: true }), r3 = await X2.pub.evictAuto(), r4 = await X2.pub.evictAuto({ force: true });
  A(r2.ok === true && r2.code === 'max-stories' && r2.stories === 2 && r2.noticed === true && r2.listRefreshed === true && !has(X2, ID.s1) && !has(X2, ID.s2), 'manual evictAuto with the test key (not the owner): runs once like the automatic one: ' + JSON.stringify([r2.code, r2.stories]));
  A(r3.code === 'too-soon' && r4.code !== 'too-soon' && !/smauto|物語\d/.test(JSON.stringify([r2, r3, r4])), 'manual evictAuto: the 10-minute gap holds unless force is given; results carry no id or title (' + r3.code + ' / ' + r4.code + ')'); }

console.log(fail ? ('FAILED ' + fail) : 'OK evict1auto'); process.exit(fail ? 1 : 0);
