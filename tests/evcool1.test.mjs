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

const noAC = { v292DfixAUTOCLEAN1Off: '1' };
const evAuto = X => { const o = JSON.parse(X.S.data.get(LOGK) || 'null'); return o && o.evAuto ? o : null; };

// ===================== EVCOOL1 (2026-12-20): a story the server check turned down goes to the back of the line for a while =====================
const K = 'v292DfixSTORE1b-device-free.js';
const NEW = Object.assign({}, SHIP0); // shipped all-account limit of three
const BEFORE = 'b0aad630efda2c20d490b6737bc359947bd7ab29';   // the last commit before EVCOOL1 shipped (eaade55). Fixed on purpose: HEAD becomes the changed file as soon as it is committed
const OLD = Object.assign({}, SHIP0, { [K]: execSync('git show ' + BEFORE + ':' + K, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 27 }) });
A(!OLD[K].includes('EVCOOL1'), 'the baseline is the file without EVCOOL1');
A(NEW[K] !== OLD[K] && NEW[K].includes('EVCOOL1'), 'the working copy carries the EVCOOL1 change');
// a story with no turn at all (made from a scenario and never played): device and server agree, the server holds a body with 0 turns
function zero(id, name, age) { const s = story(id, name, { age }); const body = JSON.parse(s.keys['chr6_slot_' + id]); body.turns = []; s.keys['chr6_slot_' + id] = JSON.stringify(body);
  const side = SIDE_A(id), rec = projOf(id, name, body, side), hash = sha(stable(rec));
  s.keys['v292Dfix402_f781g_' + id] = JSON.stringify({ v: 1, storyId: id, state: 'CLEAN', localGeneration: 3, lastConfirmed: { serverRev: 7, fingerprint: hash }, inFlightSave: null, updatedAt: 1 });
  s.server = { status: 200, j: { ok: true, id, editEpoch:2, migration:'owned', originSupported:true, authority: 'canonical', locked: false, deleted: false, rev: 7, recordSchema: 2, serverHash: hash, record: { schema: 2, title: name, deleted: false, body: JSON.parse(JSON.stringify(rec.body)), sidecar: JSON.parse(JSON.stringify(rec.sidecar)) } } };
  return s; }
// the Owner's PC on 2026-12-20, in small: oldest three can never go (one moved on from another device, two have 0 turns), behind them one big story that can go
function pcFixture(extra) { return fixture(F => {
  const ahead = story(ID.s1, '別の端末で進んだ物語', { age: 40 * DAY }); ahead.server.j.rev = 9; ahead.server.j.serverHash = 'f'.repeat(64);
  F.list = [ahead, zero(ID.s2, '0 ターンの物語 A', 30 * DAY), zero(ID.s3, '0 ターンの物語 B', 20 * DAY), story(ID.s4, '外せる大きい物語', { age: 10 * DAY, big: 300 * KB }),
            story(ID.s6, '新しい物語 6', { age: 5 * DAY }), story(ID.s5, '新しい物語 5', { age: 2 * 3600000 })];
  if (extra) extra(F); }); }
const clock = X => { let off = 0; X.env.now = () => Date.now() + off; return ms => { off += ms; }; };
const cool = X => { const o = evAuto(X); return (o && o.evAuto.cool) || null; };
const gsSince = (X, n) => X.calls.getstory.slice(n).join();

// ----- C1. today's file: the same three stories use up the three checks every time; the story that could go is never asked -----
{ const X = boot(OLD, pcFixture(), noAC); X.S.free(50 * KB);
  const r1 = await X.api.evAutoOnce(X.env, X.ctx, { force: true }), n1 = X.calls.getstory.length, r2 = await X.api.evAutoOnce(X.env, X.ctx, { force: true });
  A(r1.code === 'q-cap' && r1.stories === 0 && r2.code === 'q-cap' && r2.stories === 0, 'OLD: two runs, both stop at the check limit with nothing freed (' + r1.code + ', ' + r2.code + ')');
  A(gsSince(X, 0) === [ID.s1, ID.s2, ID.s3, ID.s1, ID.s2, ID.s3].join() && n1 === 3 && has(X, ID.s4), 'OLD: both runs ask the same three stories; the big one is still on the device (' + gsSince(X, 0) + ')');
  A(r1.why['server-rev-ahead'] === 1 && r1.why['server-body-not-held'] === 2, 'OLD: the reasons are the ones seen on the Owner PC ' + JSON.stringify(r1.why)); }

// ----- C2. patched file: run 1 is the same; run 2 starts behind the three and frees the big story -----
{ const X = boot(NEW, pcFixture(), noAC); X.S.free(50 * KB);
  const r1 = await X.api.evAutoOnce(X.env, X.ctx, { force: true }), n1 = X.calls.getstory.length, c1 = cool(X);
  A(r1.code === 'q-cap' && r1.stories === 0 && gsSince(X, 0) === [ID.s1, ID.s2, ID.s3].join(), 'NEW run 1: same three checks, nothing freed (' + r1.code + ', ' + gsSince(X, 0) + ')');
  A(c1 && c1.length === 3 && same(c1.map(y => y[0]), [ID.s1, ID.s2, ID.s3]) && same(c1.map(y => y[2]), ['server-rev-ahead', 'server-body-not-held', 'server-body-not-held']) && c1.every(y => typeof y[1] === 'number'), 'NEW run 1: the three are remembered with time and reason code only ' + JSON.stringify(c1 && c1.map(y => [y[0], y[2]])));
  const r2 = await X.api.evAutoOnce(X.env, X.ctx, { force: true });
  A(r2.stories === 1 && !has(X, ID.s4) && gsSince(X, n1).split(',')[0] === ID.s4 && has(X, ID.s1) && has(X, ID.s2) && has(X, ID.s3), 'NEW run 2: the big story is asked first and leaves the device; the three stay (' + r2.code + ', ' + gsSince(X, n1) + ')');
  A(r2.chars > 300 * KB && r2.cooled === 3, 'NEW run 2: freed more than 300KB; the run reports 3 stories moved back (' + r2.chars + ', ' + r2.cooled + ')');
  A(same((cool(X) || []).map(y => y[0]), [ID.s1, ID.s2, ID.s3]) && has(X, ID.s5) && has(X, ID.s6), 'NEW run 2: the memory is unchanged; the newest two stay'); }

// ----- C3. At most three remote checks per run, six in 24 hours. One identical edition per check. -----
{ const X = boot(NEW, pcFixture(F => { F.list.push(story('smauto0007', '外せる物語 7', { age: 9 * DAY, big: 20 * KB }), story('smauto0008', '外せる物語 8', { age: 8 * DAY, big: 20 * KB })); }), noAC);
  const per = [], st = []; let last = null;
  for (let i = 0; i < 5; i++) { X.S.free(10 * KB); const n = X.calls.getstory.length; last = await X.api.evAutoOnce(X.env, X.ctx, { force: true }); per.push(X.calls.getstory.length - n); st.push(last.stories); }
  A(same(per,[3,3,0,0,0]) && same(st,[0,3,0,0,0]) && X.calls.getstory.length===6 && last.code==='day-cap','exactly three matching copies go on the second pass, and the daily budget remains six checks'); }

// ----- C4. kill: v292DfixEVCOOL1Off='1' gives today's order and writes no memory -----
{ const X = boot(NEW, pcFixture(), Object.assign({ v292DfixEVCOOL1Off: '1' }, noAC)); X.S.free(50 * KB);
  await X.api.evAutoOnce(X.env, X.ctx, { force: true }); await X.api.evAutoOnce(X.env, X.ctx, { force: true });
  A(gsSince(X, 0) === [ID.s1, ID.s2, ID.s3, ID.s1, ID.s2, ID.s3].join() && has(X, ID.s4) && cool(X) === null, 'kill: same checks as today, nothing remembered (' + gsSince(X, 0) + ')'); }

// ----- C5. a run with no server miss leaves exactly the same record and device state as today's file -----
{ const run = async src => { const X=boot(src,fixture(F=>{F.list[1]=story(ID.s1,'物語1',{age:40*DAY,big:245*KB})}),noAC); X.S.free(180*KB); const r=await X.api.evAutoOnce(X.env,X.ctx,{force:true}); return {X,r,gs:X.calls.getstory.join(),dump:X.S.dump()}; };
  const a = await run(OLD), b = await run(NEW);
  A(a.gs === b.gs && a.r.stories === 1 && b.r.stories === 1 && same(noTime(a.dump), noTime(b.dump)) && cool(b.X) === null && b.r.cooled === undefined, 'no miss: same checks, same device state, no "cool" field in the record'); }

// ----- C6. the remembered stories are asked again when nothing else is left, oldest miss first; one that the server now accepts leaves and is forgotten -----
{ const F = pcFixture(), X = boot(NEW, F, noAC); X.S.free(50 * KB);
  await X.api.evAutoOnce(X.env, X.ctx, { force: true }); await X.api.evAutoOnce(X.env, X.ctx, { force: true });          // run 1: three misses. run 2: s4 leaves
  X.S.free(50 * KB);                                                                                                       // short of space again (same day: 4 of the 6 daily checks are used, 2 are left)
  { const s = story(ID.s1, '別の端末で進んだ物語', { age: 40 * DAY }); F.server[ID.s1] = s.server; }                         // the device caught up: the server now matches the device copy
  const n = X.calls.getstory.length, r3 = await X.api.evAutoOnce(X.env, X.ctx, { force: true });
  A(gsSince(X, n).split(',')[0] === ID.s1 && r3.stories === 1 && !has(X, ID.s1), 'only remembered stories left: they are asked again, oldest miss first; the one the server now accepts leaves (' + r3.code + ', ' + r3.failed + ', ' + JSON.stringify(r3.why) + ', ' + gsSince(X, n) + ')');
  A(same((cool(X) || []).map(y => y[0]), [ID.s2, ID.s3]), 'the story that left is forgotten; the other two stay remembered ' + JSON.stringify((cool(X) || []).map(y => y[0]))); }

// ----- C7 (E1). the gap seen on the Owner PC was 10 days (12-10 -> 12-20): the memory must still work after 10 days; it ends after 90 -----
const backdate = (X, ms) => { const o = JSON.parse(X.S.data.get(LOGK)); const a = o.evAuto; if (a.lastTry) a.lastTry -= ms; a.q = (a.q || []).map(y => [y[0] - ms].concat(y.slice(1))); if (a.last && a.last.at) a.last.at -= ms; if (a.cool) a.cool = a.cool.map(y => [y[0], y[1] - ms, y[2]]); (o.runs || []).forEach(r => { if (r.at) r.at -= ms; }); X.S.data.set(LOGK, JSON.stringify(o)); };
{ const X = boot(NEW, pcFixture(), noAC); X.S.free(50 * KB);
  await X.api.evAutoOnce(X.env, X.ctx, {});
  backdate(X, 10 * DAY);                                                                                                   // 10 days pass (no force: the 10-minute gap and the daily budget are really over)
  const n = X.calls.getstory.length, r = await X.api.evAutoOnce(X.env, X.ctx, {});
  A(gsSince(X, n).split(',')[0] === ID.s4 && r.stories === 1 && !has(X, ID.s4) && r.cooled === 3, 'E1: 10 days later the three are still behind; the big story is asked first and leaves (' + r.code + ', ' + gsSince(X, n) + ')'); }
{ const X = boot(OLD, pcFixture(), noAC); X.S.free(50 * KB); await X.api.evAutoOnce(X.env, X.ctx, {}); backdate(X, 10 * DAY);
  const n = X.calls.getstory.length, r = await X.api.evAutoOnce(X.env, X.ctx, {});
  A(gsSince(X, n) === [ID.s1, ID.s2, ID.s3].join() && r.stories === 0 && has(X, ID.s4), 'E1 (today\'s file, same 10-day gap): the same three again, nothing freed'); }
{ const X = boot(NEW, pcFixture(), noAC); X.S.free(50 * KB); await X.api.evAutoOnce(X.env, X.ctx, {}); backdate(X, 91 * DAY);
  const n = X.calls.getstory.length, r = await X.api.evAutoOnce(X.env, X.ctx, {});
  A(gsSince(X, n) === [ID.s1, ID.s2, ID.s3].join() && r.cooled === undefined, 'E1: after 91 days the memory has ended (the three are at the front again, and are remembered anew)'); const c = cool(X); A(c && c.length === 3 && c.every(y => y[1] > Date.now() - DAY), 'E1: remembered anew with the new time'); }
// ----- C7b (E1). stories that can never go take turns: one that was checked again and turned down again goes to the very end -----
{ const X = boot(NEW, fixture(F => { const ahead = id => { const s = story(id, '進んだ物語', { age: 40 * DAY }); s.server.j.rev = 9; s.server.j.serverHash = 'f'.repeat(64); return s; };
    F.list = [ahead(ID.s1), zero(ID.s2, '0 ターン A', 30 * DAY), zero(ID.s3, '0 ターン B', 20 * DAY), zero(ID.s4, '0 ターン C', 15 * DAY), zero('smauto0007', '0 ターン D', 12 * DAY), story(ID.s6, '新しい 6', { age: 5 * DAY }), story(ID.s5, '新しい 5', { age: 2 * 3600000 })]; }), noAC);
  const seen = []; for (let i = 0; i < 4; i++) { X.S.free(50 * KB); const n = X.calls.getstory.length; await X.api.evAutoOnce(X.env, X.ctx, {}); seen.push(gsSince(X, n)); backdate(X, 2 * DAY); }
  A(seen[0] === [ID.s1, ID.s2, ID.s3].join() && seen[1] === [ID.s4, 'smauto0007', ID.s1].join() && seen[2] === [ID.s2, ID.s3, ID.s4].join() && seen[3] === ['smauto0007', ID.s1, ID.s2].join(), 'E1: five stories that never pass are checked in turn, 3 per run (' + seen.join(' | ') + ')'); }

// ----- C8. what is not remembered: a stop for a network failure, and a reason found on the device -----
{ const X = boot(NEW, pcFixture(F => { F.after = G => { G.server[ID.s1] = { status: 503, j: {} }; }; }), noAC); X.S.free(50 * KB);
  const r = await X.api.evAutoOnce(X.env, X.ctx, { force: true });
  A(r.code === 'stopped' && r.failed === 'server-unreachable' && cool(X) === null && X.calls.getstory.length === 1, 'server unreachable: the run stops and nothing is remembered (' + r.code + ', ' + r.failed + ')'); }
{ const X = boot(NEW, pcFixture(), noAC); X.S.free(50 * KB); X.L.held.push({ name: 'chronicle:story-open:' + ID.s1, mode: 'shared' });
  const r = await X.api.evAutoOnce(X.env, X.ctx, { force: true }), c = cool(X) || [];
  A(c.every(y => y[0] !== ID.s1), 'a story that is open in a tab is not remembered as a server miss (' + r.code + ', ' + JSON.stringify(c.map(y => y[0])) + ')'); }

// ----- C9. the stored memory is read defensively: wrong shapes, other ids and too many entries are dropped -----
{ const tagOf = a => { let x = 5381; for (const ch of a) x = ((x << 5) + x + ch.charCodeAt(0)) >>> 0; return 'a' + x.toString(36); };
  const bad = { v: 1, runs: [], evAuto: { v: 1, lastTry: 0, q: [], last: null, coolFor: tagOf('acc1'), cool: [['smvault009x', Date.now(), 'x'], ['not an id', 1, 'x'], [ID.s4, 'when', 'x'], 7, [ID.s4, Date.now(), 'server-rev-ahead']].concat(Array.from({ length: 40 }, (_, i) => ['smfill' + String(1000 + i), Date.now(), 'server-rev-ahead'])) } };
  const X = boot(NEW, pcFixture(), Object.assign({ [LOGK]: JSON.stringify(bad) }, noAC)); const s = X.api.evAutoState ? X.api.evAutoState(X.env) : null;
  if (s) A(s.cool.length <= 24 && s.cool.every(y => /^s[0-9a-z]{8,10}$/.test(y[0]) && typeof y[1] === 'number' && typeof y[2] === 'string'), 'stored memory: only well-formed entries are read, at most 24 (' + s.cool.length + ')');
  X.S.free(50 * KB); const r = await X.api.evAutoOnce(X.env, X.ctx, { force: true });
  A(r.stories === 0 && X.calls.getstory.join() === [ID.s1, ID.s2, ID.s3].join(), 'a remembered story (s4 here) is behind the others even when the memory came from storage (' + X.calls.getstory.join() + ')'); }

// ----- E2. no room for the memory: the record is written in today's form (time of the try, number of checks, run), and the limits still hold -----
{ const twin = boot(NEW, pcFixture(), noAC); twin.S.free(50 * KB); await twin.api.evAutoOnce(twin.env, twin.ctx, {});
  const full = twin.S.data.get(LOGK), o = JSON.parse(full); delete o.evAuto.cool; delete o.evAuto.coolFor; const bare = JSON.stringify(o);
  A(full.length > bare.length + 100, 'E2 setup: the memory of three stories adds more than 100 characters (' + bare.length + ' -> ' + full.length + ')');
  const X = boot(NEW, pcFixture(), noAC), room = LOGK.length + bare.length + 40;                                             // room for today's record and 40 characters more: not enough for the memory
  X.S.free(room); const r1 = await X.api.evAutoOnce(X.env, X.ctx, {}), rec1 = JSON.parse(X.S.data.get(LOGK) || 'null');
  A(r1.code === 'q-cap' && rec1 && rec1.evAuto && rec1.evAuto.lastTry > 0 && same(rec1.evAuto.q.map(y => y[1]), [3]) && rec1.runs.length === 1 && rec1.evAuto.cool === undefined, 'E2: the record is kept in today\'s form (try time, 3 checks, the run) and carries no memory (' + r1.code + ', ' + JSON.stringify(rec1 && rec1.evAuto && rec1.evAuto.q) + ')');
  const n1 = X.calls.getstory.length, r2 = await X.api.evAutoOnce(X.env, X.ctx, {});
  A(r2.code === 'too-soon' && X.calls.getstory.length === n1, 'E2: the 10-minute gap still holds (' + r2.code + ')');
  X.S.hooks.quota = X.S.used() + room; const r3 = await X.api.evAutoOnce(X.env, X.ctx, { force: true }), n3 = X.calls.getstory.length;
  X.S.hooks.quota = X.S.used() + room; const r4 = await X.api.evAutoOnce(X.env, X.ctx, { force: true });
  A(n3 - n1 <= 3 && n3 <= 6 && r4.code === 'day-cap' && X.calls.getstory.length === n3, 'E2: still at most 6 checks in 24 hours, then the day cap (' + [n1, n3, r3.code, r4.code].join() + ')'); }
{ const X = boot(NEW, pcFixture(), noAC); X.S.free(50 * KB); X.S.hooks.quota = X.S.used();                                   // no room at all: not even today's record
  const r = await X.api.evAutoOnce(X.env, X.ctx, {});
  A(r.code === 'log-unwritable' && X.calls.getstory.length === 0, 'E2: when even today\'s record cannot be written, nothing runs (as before) (' + r.code + ')'); }

// ----- E3a. the memory belongs to one account: another account does not use it and it is dropped -----
{ const F = pcFixture(), X = boot(NEW, F, noAC); X.S.free(50 * KB); await X.api.evAutoOnce(X.env, X.ctx, {});
  const tag1 = JSON.parse(X.S.data.get(LOGK)).evAuto.coolFor; A(typeof tag1 === 'string' && tag1.indexOf('acc1') < 0 && tag1.length <= 12, 'E3a: the record carries a short mark of the account, not the account id (' + tag1 + ')');
  backdate(X, 2 * DAY); F.me = { accountId: 'acc2', entitlement: 'owner', status: 'active' }; X.env.evAcct = 'acc2';
  const n = X.calls.getstory.length, r = await X.api.evAutoOnce(X.env, X.ctx, {}), a2 = JSON.parse(X.S.data.get(LOGK)).evAuto;
  A(gsSince(X, n) === [ID.s1, ID.s2, ID.s3].join() && r.cooled === undefined && a2.coolFor !== tag1 && a2.cool.length === 3 && a2.cool.every(y => y[1] > Date.now() - DAY), 'E3a: the other account starts from the usual order; the old memory is replaced by its own (' + gsSince(X, n) + ')'); }
{ const X = boot(NEW, pcFixture(), noAC); X.S.free(50 * KB); X.env.evAcct = null; const r = await X.api.evAutoOnce(X.env, X.ctx, {});
  A(cool(X) === null, 'E3a: when the account is not known to the run, nothing is remembered (' + r.code + ')'); }

// ----- E3b. a remembered story that was then hidden in the Vault is never asked again and leaves the memory -----
{ const X = boot(NEW, pcFixture(), noAC); X.S.free(50 * KB); await X.api.evAutoOnce(X.env, X.ctx, {}); backdate(X, 2 * DAY);
  X.win.__v292Dfix889.isHidden = id => id === ID.v || id === ID.s2; X.win.__v292Dfix889.hiddenIds = () => [ID.v, ID.s2];
  const n = X.calls.getstory.length, r = await X.api.evAutoOnce(X.env, X.ctx, {});
  A(X.calls.getstory.slice(n).indexOf(ID.s2) < 0 && (cool(X) || []).every(y => y[0] !== ID.s2) && (cool(X) || []).length === 2, 'E3b: the story now in the Vault is not asked and is no longer in the memory (' + r.code + ', ' + gsSince(X, n) + ', ' + JSON.stringify((cool(X) || []).map(y => y[0])) + ')'); }

// ----- E3c. a run made to open a story ("open" run) keeps today's order and leaves the memory as it is -----
{ const run = async src => { const X = boot(src, pcFixture(), noAC); X.S.free(50 * KB); await X.api.evAutoOnce(X.env, X.ctx, {}); backdate(X, 2 * DAY); const before = JSON.stringify(cool(X)); X.S.free(50 * KB);
    const n = X.calls.getstory.length, r = await X.api.evAutoOnce(X.env, X.ctx, { open: true, need: 100 * KB }); return { X, r, gs: gsSince(X, n), before, after: JSON.stringify(cool(X)), dump: X.S.dump() }; };
  const a = await run(OLD), b = await run(NEW);
  A(a.gs === b.gs && a.r.code === b.r.code && a.r.stories === b.r.stories && b.r.cooled === undefined && b.before === b.after, 'E3c: an open run asks the same stories in the same order as today\'s file and does not touch the memory (' + b.r.code + ', ' + b.gs + ')');
  const strip = d => { const o = JSON.parse(d[LOGK]); delete o.evAuto.cool; delete o.evAuto.coolFor; return Object.assign({}, d, { [LOGK]: JSON.stringify(o) }); };
  A(same(noTime(strip(a.dump)), noTime(strip(b.dump))), 'E3c: after the open run the device state is the same as with today\'s file (apart from the kept memory)'); }

// ----- E3d. kill: the next recorded run removes the stored memory -----
{ const X = boot(NEW, pcFixture(), noAC); X.S.free(50 * KB); await X.api.evAutoOnce(X.env, X.ctx, {}); A((cool(X) || []).length === 3, 'E3d setup: three remembered'); backdate(X, 2 * DAY);
  X.S.data.set('v292DfixEVCOOL1Off', '1'); const n = X.calls.getstory.length; await X.api.evAutoOnce(X.env, X.ctx, {});
  const a = JSON.parse(X.S.data.get(LOGK)).evAuto; A(gsSince(X, n) === [ID.s1, ID.s2, ID.s3].join() && a.cool === undefined && a.coolFor === undefined, 'E3d: with the kill key the order is today\'s and the stored memory is gone (' + gsSince(X, n) + ')'); }

console.log(fail ? ('FAILED ' + fail) : 'OK evcool1');
process.exit(fail ? 1 : 0);
