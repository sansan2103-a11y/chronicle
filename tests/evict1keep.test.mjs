// EVICT1 stage 3 (HOME side): the keep record v2 (B-lite), its clean-up after a re-fetch, the space check before a re-fetch is opened,
// and the display of a row whose body is not on the device. The fix705 side (restore + roll-back) is in tests/hydrb1.test.mjs.
// Synthetic data only. No network. The real KEY1 / fix569 / fix562 / STORE1b files run in a vm sandbox with a fake localStorage that has a quota;
// the two small functions of home.html are cut out of the page text and run with stubs.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fail = 0; const A = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } };
const FILES = ['v292DfixKEY1-story-key.js', 'v292Dfix569-gc-shadow.js', 'v292Dfix562-backup-inventory.js', 'v292DfixSTORE1b-device-free.js'];
// ★r5: the shipped file has the owner's keyless entry open and capped at 1 story per page view. OPEN = shipped file with the cap lifted to 2 (keeps the multi-story paths covered); HOLD = the entry closed again.
const SHIP0 = Object.fromEntries(FILES.map(f => [f, fs.readFileSync(path.join(root, f), 'utf8')]));   // as shipped (3 matching stories per automatic run)
/* r7: the sections below were written for the owner-only stage. They keep testing that gating on a copy with EV_AUTO_ALL = false and the earlier
   automatic cap of 2; the all-accounts behaviour of the shipped file is tested in the "r7 ALL1" section. */
const SHIP = Object.assign({}, SHIP0); { const k = 'v292DfixSTORE1b-device-free.js', a = 'var EV_AUTO_ALL = true;', m = 'EV_STOP_X = 1.2, EV_AUTO_MAX = 3,';
  if (SHIP0[k].split(a).length !== 2 || SHIP0[k].split(m).length !== 2) throw new Error('EV_AUTO_ALL / EV_AUTO_MAX line not found exactly once');
  SHIP[k] = SHIP0[k].replace(a, 'var EV_AUTO_ALL = false;').replace(m, 'EV_STOP_X = 1.2, EV_AUTO_MAX = 2,')
    .replace("pre.open === true ? EV_OPEN_MAX : EV_AUTO_MAX","pre.open === true ? EV_OPEN_MAX : w1.why==='owner' ? 1 : EV_AUTO_MAX"); }
const HOLD = Object.assign({}, SHIP), OPEN = Object.assign({}, SHIP); { const k = 'v292DfixSTORE1b-device-free.js', a = 'var EV_AUTO_OWNER_GO = true;', c = "w1.why==='owner' ? 1 : EV_AUTO_MAX"; if (SHIP[k].split(a).length !== 2 || SHIP[k].split(c).length !== 2) throw new Error('EV_AUTO_OWNER_GO / EV_AUTO_MAX_OWNER line not found exactly once'); HOLD[k] = SHIP[k].replace(a, 'var EV_AUTO_OWNER_GO = false;'); OPEN[k] = SHIP[k].replace(c, "w1.why==='owner' ? 2 : EV_AUTO_MAX"); }
const sha = s => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const NOW = Date.now(), DAY = 86400000, iso = ms => new Date(NOW - ms).toISOString();
const KB = 1024, PROBE = '__v543hp', KEEP = 'v292Dfix402_evkeep_';
const OWNER = { accountId: 'acc1', entitlement: 'owner', status: 'active' }, BETA = { accountId: 'acc1', entitlement: 'beta', status: 'active' };
const NOTICE = 'この端末の空きが足りないため、この物語をいま取り込めません。物語はクラウドに保存されています。';

// ---------- fake Storage with a quota (same as tests/evict1auto.test.mjs) ----------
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
function story(id, name, o) {
  o = o || {};
  const body = { cfg: Object.assign({ authorNote: 'メモ', provider: 'openrouter', orKey: '__proxy__', aiAvatar: true }, o.cfg || {}), cast: { hero: { name: '凪' }, npcs: [] }, scene: { loc: '港' },
    turns: [{ inputType: 'DO', playerText: '行動', narrative: '本文の場面。' + (o.big ? 'あ'.repeat(o.big) : '') }], mode: 'x' };
  if (o.origin) body.origin = o.origin;
  const side = SIDE_A(id), keys = {};
  keys['chr6_slot_' + id] = JSON.stringify(body); Object.assign(keys, side);
  const rec = projOf(id, name, body, side), hash = sha(stable(rec));
  keys['v292Dfix402_f781g_' + id] = JSON.stringify({ v: 1, storyId: id, state: 'CLEAN', localGeneration: 3, lastConfirmed: { serverRev: 7, fingerprint: hash }, inFlightSave: null, updatedAt: 1 });
  const t = iso(o.age == null ? 30 * DAY : o.age), row = { id, name, key: 'chr6_slot_' + id, updatedAt: t, lastOpenedAt: t };
  if (!o.noCreated) row.createdAt = (o.createdAt !== undefined) ? o.createdAt : iso(100 * DAY);
  const server = { status: 200, j: { ok: true, id, editEpoch: 2, migration:'owned', originSupported:true, authority: 'canonical', locked: false, deleted: false, rev: 7, recordSchema: 2, serverHash: hash,
    record: { schema: 2, title: name, deleted: false, body: JSON.parse(JSON.stringify(rec.body)), sidecar: JSON.parse(JSON.stringify(rec.sidecar)) } } };
  return { id, keys, row, server, hash };
}
const ID = { s1: 'smkeep0001', s2: 'smkeep0002', s3: 'smkeep0003', s4: 'smkeep0004', s5: 'smkeep0005', s6: 'smkeep0006', v: 'smvault009', gone: 'smgone0001' };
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
function boot(src, F, lsKeys) {
  const S = mkStorage(Object.assign({}, F.init, lsKeys || {})), SS = mkStorage({}), L = mkLocks(), calls = { fetch: [], getstory: [], forbidden: [], refresh: 0, notes: [] }, timers = [];
  const trap = name => new Proxy({}, { get(t, p) { if (typeof p === 'symbol' || p === 'then') return undefined; calls.forbidden.push(name + '.' + String(p)); return () => { throw new Error('forbidden ' + name + '.' + String(p)); }; } });
  const noop = () => 0; let own = false;
  const win = { console: { log: noop, warn: noop, error: noop }, localStorage: S.ls, sessionStorage: SS.ls, Storage: function Storage() {},
    setTimeout: (fn, ms) => { if (own && typeof fn === 'function') timers.push({ fn, ms }); return timers.length; }, clearTimeout: noop, setInterval: noop,
    addEventListener: noop, removeEventListener: noop, JSON, Math, Date, Promise, Object, Array, RegExp, String, Number, Error, Uint8Array, TextEncoder, crypto: crypto.webcrypto,
    performance: { now: () => 0 }, navigator: { locks: L, onLine: true }, location: { search: '' },
    document: { currentScript:{dataset:{evkeep:F.oldHome?'':'2'}}, readyState: 'complete', hidden: false, addEventListener: noop, getElementById: () => null, createElement: () => ({ style: {}, appendChild: noop, addEventListener: noop }), head: { appendChild: noop }, body: {}, documentElement: {} },
    module: { exports: {} }, __chronicleStoryLifecycle: { tombstoneBarrierReady: true },
    __v292Dfix889: { isHidden: id => id === ID.v, hiddenIds: () => [ID.v], canonState: () => 'ready' },
    __v292Dfix893: { active: true, serverMe: () => (F.me ? JSON.parse(JSON.stringify(F.me)) : null) },
    __v292DfixCC2: { buildSchema2Record: noop }, __v292Dfix757: { refresh() { calls.refresh++; return true; } },
    __v292DhomeNoteAdd: (t, m) => { calls.notes.push([String(t), String(m)]); return true; },
    __v292Dfix587: trap('fix587'), __v292DfixDL2: trap('DL2'), __v292Dfix579: trap('fix579'), __v292Dfix602: trap('fix602') };
  const f697 = { getStoryV2Once(id, cb) { calls.getstory.push(String(id)); const r = F.server[id]; Promise.resolve().then(() => cb(r === undefined ? { status: 404, j: { ok: false } } : JSON.parse(JSON.stringify(r)), null)); },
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
  win.fetch = (url, opt) => { let op = null; try { op = opt && opt.body ? JSON.parse(opt.body).op : null; } catch (e) {} calls.fetch.push(String(opt && opt.method || 'GET') + ' ' + url + (op ? ' ' + op : ''));
    if (url === '/api/auth/me') return Promise.resolve({ ok: !!F.me, headers: { get: () => null }, json: () => Promise.resolve(F.me ? Object.assign({ ok: true }, F.me) : { ok: false }) });
    if (url === '/api/save' && op === 'vault2status') return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true, hasVault: false, unlocked: false }) });
    return Promise.reject(new Error('unexpected fetch')); };
  win.window = win; win.self = win; vm.createContext(win);
  for (const f of FILES) { own = f === 'v292DfixSTORE1b-device-free.js'; vm.runInContext(src[f], win, { filename: f }); }
  const api = win.module.exports, lc = api.lockCtx(L), ops = [];
  const env = { vcUnlocked:()=>!!F.vaultOpen, ls: S.ls, ss: SS.ls, now: () => Date.now(), key1: win.__v292DfixKEY1, vault: win.__v292Dfix889, inv: win.__v292Dfix562, gate: win.__v292Dfix569, multi: true, zt1Models: ['m/primary'],
    saveBusy: () => false, otherTab: () => '0:0', iso2Foreign: () => false, evict: true, evAcct: 'acc1',
    liveProof: (id, h, o) => Promise.resolve().then(() => { let pj = localProj(S, id); if (o && o.mem) { const m = S.data.get('v292Dmem1_slot_' + id); if (m != null) pj = Object.assign({}, pj, { sidecar: Object.assign({}, pj.sidecar, { memoryV1: m }) }); }   // r6f: the memory key counts only in the {mem:true} form
      return sha(stable(pj)) === h ? null : 'content-differs'; }) };
  const ctx = { who: () => { ops.push('me'); return Promise.resolve((F.me || {}).accountId || null); }, evWho: () => { ops.push('me'); return Promise.resolve(F.me); },
    getStory: id => { ops.push('getstory'); calls.getstory.push(String(id)); const r = F.server[id]; return Promise.resolve(r === undefined ? { status: 404, j: { ok: false } } : JSON.parse(JSON.stringify(r))); },
    lockHeld: lc.lockHeld, lockInfo: lc.lockInfo, withOpenLock: lc.withOpenLock, withMatLock: lc.withMatLock };
  return { win, S, L, api, env, ctx, calls, ops, timers, pub: win.__v292DfixSTORE1b };
}
const tick = () => new Promise(r => setTimeout(r, 4));
const sig = X => [X.calls.fetch.length, X.calls.getstory.length, X.S.log.set.length, X.S.log.rem.length, X.S.log.get.length, X.timers.length, X.L.held.length].join();
async function settle(X) { let last = sig(X), quiet = 0; for (let i = 0; i < 1500 && quiet < 15; i++) { await tick(); const s = sig(X); if (s === last) quiet++; else { quiet = 0; last = s; } } }
async function drain(X, max) { let n = 0; while (X.timers.length && n < (max || 40)) { const t = X.timers.shift(); n++; try { t.fn(); } catch (e) {} await settle(X); } await settle(X); return n; }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const minus = (o, ks) => { const r = Object.assign({}, o); for (const k of ks) delete r[k]; return r; };
const has = (X, id) => X.S.data.has('chr6_slot_' + id);
const noAC = { v292DfixAUTOCLEAN1Off: '1' }, ON = { v292DfixEVICT1On: '1' };
const K2 = 'acct,at,cfg,chars,createdAt,hash,origin,rev,sid,v';
const SECRET = /sk-|secret|__proxy__|openrouter|anthropic|claude-|メモ|本文|凪|物語|provider|orKey|naiKey|pollKey|orModel|"model"|"key"|debug/;

// ===== 1. the keep record v2: fixed fields, types, ranges, never a secret-capable setting, at most 400 chars =====
{ const cfg = { artStyle: 6, showInner: false, simpleMode: true, aiAvatar: false, key: '', naiKey: '', pollKey: '__proxy__', model: 'claude-haiku-4-5-20251001', debug: false, orModel: 'm/primary', _spiceT: 1 };
  const F = fixture(F => { F.list[1] = story(ID.s1, '物語1', { age: 40 * DAY, cfg, origin: { scenarioId: 'sc-harbor', scenarioRev: 12 } }); }), X = boot(HOLD, F, noAC);
  const r = await X.api.evictOne(ID.s1, X.env, X.ctx), raw = X.S.data.get(KEEP + ID.s1), k = JSON.parse(raw || 'null');
  A(r.ok === true && r.keep === true && k && Object.keys(k).sort().join() === K2, 'v2: the keys are exactly ' + K2 + ': ' + raw);
  A(k.v === 2 && typeof k.at === 'number' && k.acct === 'acc1' && k.sid === ID.s1 && k.rev === 7 && k.hash === F.list[1].hash && k.chars === r.chars && k.createdAt === F.list[1].row.createdAt && same(k.origin, { scenarioId: 'sc-harbor', scenarioRev: 12 }), 'v2: account, id, proven revision and hash, the chars that went, createdAt and the two-field stamp');
  A(same(k.cfg, { artStyle: 6, showInner: false, simpleMode: true, aiAvatar: false }) && same(Object.keys(k.cfg), X.api.EV_KEEP_CFG_KEYS), 'v2: cfg holds the four whitelisted settings and nothing else: ' + JSON.stringify(k.cfg));
  A(raw.length <= 400 && X.api.EV_KEEP_MAX === 400 && !SECRET.test(raw), 'v2: at most 400 chars (' + raw.length + '); no key, provider, model, debug, text, name or title in it');
  A(X.S.log.set[0] === KEEP + ID.s1 && X.S.log.rem.length > 0, 'v2: written before the first removal'); }
{ // the builder itself never copies anything but the whitelist, whatever the body holds (the gate normally stops such a body earlier)
  const F = fixture(F => { F.list[1] = story(ID.s1, '物語1', { age: 40 * DAY }); F.after = F => { const b = JSON.parse(F.init['chr6_slot_' + ID.s1]); Object.assign(b.cfg, { key: 'sk-ant-secret', naiKey: 'sk-nai-secret', orKey: 'sk-or-secret', pollKey: 'sk-poll-secret', provider: 'anthropic', orModel: 'm/secret', model: 'claude-secret', debug: true, artStyle: 4, weird: { deep: 'sk-deep-secret' } }); b.secret = 'sk-top-secret'; F.init['chr6_slot_' + ID.s1] = JSON.stringify(b); }; }), X = boot(HOLD, F, noAC);
  const p = X.api.evKeepPlan(ID.s1, X.env, { acct: 'acc1', rev: 7, hash: 'a'.repeat(64), chars: 10 }), k = JSON.parse(p.raw);
  A(p.raw && !SECRET.test(p.raw) && same(k.cfg, { artStyle: 4, aiAvatar: true }) && Object.keys(k).sort().join() === K2, 'builder: a body full of keys and other settings yields only the whitelist: ' + p.raw);
  const m = await X.api.evictOne(ID.s1, X.env, X.ctx); A(m.ok === false && /^local-only-/.test(m.code) && !X.S.data.has(KEEP + ID.s1), 'gate: such a story is refused before any record is written (' + m.code + ')');
  A(X.api.evKeepPlan(ID.s1, X.env, null).why === 'keep-no-account' && X.api.evKeepPlan(ID.s1, X.env, { acct: '', rev: 7, hash: 'a'.repeat(64), chars: 1 }).why === 'keep-no-account' && X.api.evKeepPlan(ID.s1, X.env, { acct: 'acc1', rev: 0, hash: 'x', chars: -1 }).why === 'keep-write-failed', 'builder: no account, or no proven revision / hash / size -> no record (the story is not removed)'); }
{ // type and range of the whitelist
  const X = boot(HOLD, fixture(), noAC), ok = X.api.evKeepCfgOk;
  A([0, 3, 9].every(v => ok('artStyle', v)) && [-1, 10, 2.5, '6', null, true, NaN].every(v => !ok('artStyle', v)), 'artStyle: integers 0 to 9 only');
  A(['showInner', 'simpleMode', 'aiAvatar'].every(k => ok(k, true) && ok(k, false) && !ok(k, 1) && !ok(k, 'true') && !ok(k, null)) && !ok('orKey', '') && !ok('debug', false) && !ok('provider', 'openrouter'), 'the three switches: booleans only; no other key is ever accepted');
  A(same(X.api.evKeepCfgOf({ artStyle: 12, showInner: 'x', simpleMode: false, orKey: 'sk', aiAvatar: 1 }), { simpleMode: false }) && X.api.evKeepCfgOf({ orKey: 'sk' }) === null && X.api.evKeepCfgOf([1]) === null, 'evKeepCfgOf drops values out of range and every other key'); }
{ // size: a long account id, a scenario id of the shape the app makes ('sc-xxxxxxxx-xx') and all four settings fit; an absurd one stops the story instead of being cut
  const X = boot(HOLD, fixture(F => { F.list[1] = story(ID.s1, '1', { age: 40 * DAY, cfg: { artStyle: 6, showInner: false, simpleMode: false }, origin: { scenarioId: 'sc-abcdefgh-zz', scenarioRev: 2147483647 } }); }), noAC);
  const p = X.api.evKeepPlan(ID.s1, X.env, { acct: 'a'.repeat(48), rev: 123456, hash: 'a'.repeat(64), chars: 4999999 }); A(p.raw && p.raw.length <= 400, 'a 48-char account id, an app-made scenario id and all four settings fit in 400 chars (' + (p.raw && p.raw.length) + ')');
  const X2 = boot(HOLD, fixture(F => { F.list[1] = story(ID.s1, '1', { age: 40 * DAY, origin: { scenarioId: 's'.repeat(300), scenarioRev: 2 } }); }), noAC), b2 = X2.S.dump();
  const m = await X2.api.evictOne(ID.s1, X2.env, X2.ctx); A(m.ok === false && m.code === 'keep-too-large' && same(b2, X2.S.dump()), 'a record over 400 chars: the story is not removed, nothing changed (' + m.code + ')'); }

// ===== 2. written, read back, and only then the removal starts =====
{ const X = boot(HOLD, fixture(), noAC); X.S.ls.setItem = (k, v) => { k = String(k); v = String(v); X.S.log.set.push(k); X.S.data.set(k, k.indexOf(KEEP) === 0 ? v.slice(0, -1) : v); };   // the device stores something else than what was written
  const b = X.S.dump(), r = await X.api.evictOne(ID.s1, X.env, X.ctx);
  A(r.ok === false && r.code === 'keep-write-failed' && r.keys === 0 && r.metaRemoved === false && X.S.log.rem.length === 0 && same(minus(b, [KEEP + ID.s1]), minus(X.S.dump(), [KEEP + ID.s1])), 'read-back differs: the story is not removed (' + r.code + ')');
  A(X.win.__v292Dfix562.deletePolicy({ key: 'chr6_slot_' + ID.s1, intent: 'device-evict' }).allow === false, 'read-back differs: the proof is disarmed'); }
{ const X = boot(HOLD, fixture(), noAC); X.S.hooks.failSet = k => k.indexOf(KEEP) === 0; const b = X.S.dump(), r = await X.api.evictOne(ID.s1, X.env, X.ctx);
  A(r.code === 'keep-write-failed' && same(b, X.S.dump()) && X.S.log.rem.length === 0, 'the record cannot be written (quota): nothing changed (' + r.code + ')'); }

// ===== 3. Only a verified v2 record may be carried over. Unowned records must be preserved. =====
{ const v1 = JSON.stringify({ v: 1, at: 5, createdAt: '2026-01-02T03:04:05.000Z', origin: { scenarioId: 'sc9', scenarioRev: 4 } });
  const X = boot(HOLD, fixture(F => { F.list[1] = story(ID.s1, '1', { age: 40 * DAY, noCreated: true, cfg: { artStyle: 6 } }); F.init[KEEP + ID.s1] = v1; }), noAC);
  const r = await X.api.evictOne(ID.s1, X.env, X.ctx), k = JSON.parse(X.S.data.get(KEEP + ID.s1));
  A(!r.ok && r.code==='keep-unconfirmed' && has(X,ID.s1) && X.S.data.get(KEEP+ID.s1)===v1 && !X.calls.getstory.length,'a legacy record without owner confirmation and its whole copy are preserved');
  const old = JSON.stringify({ v: 2, at: 5, acct: 'acc1', sid: ID.s1, rev: 5, hash: 'b'.repeat(64), chars: 99, createdAt: '2026-01-02T03:04:05.000Z', origin: { scenarioId: 'sc9', scenarioRev: 4 }, cfg: { artStyle: 6, showInner: false } });
  const X2 = boot(HOLD, fixture(F => { F.list[1] = story(ID.s1, '1', { age: 40 * DAY, noCreated: true, cfg: { showInner: true } }); F.init[KEEP + ID.s1] = old; }), noAC);
  const r2 = await X2.api.evictOne(ID.s1, X2.env, X2.ctx), k2 = JSON.parse(X2.S.data.get(KEEP + ID.s1));
  A(r2.ok && k2.rev === 7 && k2.chars === r2.chars && same(k2.cfg, { artStyle: 6, showInner: true, aiAvatar: true }) && k2.createdAt === '2026-01-02T03:04:05.000Z', 'v2 record + a copy that lost artStyle: artStyle is carried over, a setting the body has now wins, revision / hash / chars are the new ones: ' + JSON.stringify(k2));
  const X3 = boot(HOLD, fixture(F => { F.init[KEEP + ID.s1] = old.replace('"acct":"acc1"', '"acct":"acc2"'); }), noAC), b3 = X3.S.dump(), r3 = await X3.api.evictOne(ID.s1, X3.env, X3.ctx);
  A(r3.ok === false && r3.code === 'keep-other-account' && same(b3, X3.S.dump()), 'a record written under another account: not overwritten, the story stays (' + r3.code + ')');
  const X4 = boot(HOLD, fixture(F => { F.init[KEEP + ID.s1] = old.replace('"sid":"' + ID.s1 + '"', '"sid":"' + ID.s2 + '"'); }), noAC), r4 = await X4.api.evictOne(ID.s1, X4.env, X4.ctx);
  A(r4.ok === false && r4.code === 'keep-unreadable', 'a record that names another story: treated as unreadable, the story stays (' + r4.code + ')'); }

// ===== 4. an artStyle 6 story (made on this device from a scenario) can go, and the record holds 6 and the stamp =====
{ const X = boot(HOLD, fixture(F => { F.list[1] = story(ID.s1, '1', { age: 40 * DAY, cfg: { artStyle: 6 }, origin: { scenarioId: 'sc1', scenarioRev: 2 } }); }), Object.assign({}, noAC, ON));
  const r = await X.pub.evictOne(ID.s1), k = JSON.parse(X.S.data.get(KEEP + ID.s1) || 'null');
  A(r.ok === true && r.code === 'evicted' && !has(X, ID.s1) && k && k.cfg.artStyle === 6 && same(k.origin, { scenarioId: 'sc1', scenarioRev: 2 }), 'public evictOne (test key): artStyle 6 + scenario stamp is removed, both are in the record: ' + JSON.stringify(k)); }

// ===== 5. the record is dropped on HOME only after the re-fetch is complete and confirmed by the server =====
{ const keep = o => JSON.stringify(Object.assign({ v: 2, at: 5, acct: 'acc1', sid: ID.s1, rev: 7, hash: 'a'.repeat(64), chars: 900, createdAt: '2026-01-02T03:04:05.000Z', origin: { scenarioId: 'sc9', scenarioRev: 4 }, cfg: { artStyle: 6 } }, o || {}));
  const mk = (st, extra) => fixture(F => { F.list[1] = story(ID.s1, '1', Object.assign({ age: 40 * DAY, createdAt: '2026-01-02T03:04:05.000Z', cfg: { artStyle: 6 }, origin: { scenarioId: 'sc9', scenarioRev: 4 } }, st || {})); F.init[KEEP + ID.s1] = keep(); if (extra) F.after = extra; });
  const X = boot(HOLD, mk(), noAC), b = X.S.dump();
  A(same(X.api.evKeepDoneIds(X.env), [ID.s1]) && X.api.evKeepDone(ID.s1, X.env) === true, 're-fetched (body with the settings and the stamp, row with createdAt, marker CLEAN with a confirmed revision): the record may go');
  const c = X.api.evKeepClear(X.env, [ID.s1]); A(c.cleared === 1 && !X.S.data.has(KEEP + ID.s1) && same(minus(b, [KEEP + ID.s1]), X.S.dump()) && X.S.log.rem.join() === KEEP + ID.s1 && X.S.log.set.length === 0, 'clear: only the record key is removed, nothing else is written or removed');
  const stays = async (name, st, extra, envMut) => { const Y = boot(HOLD, mk(st, extra), noAC); if (envMut) envMut(Y.env); const d = Y.S.dump(); const c2 = Y.api.evKeepClear(Y.env, [ID.s1]);
    A(Y.api.evKeepDoneIds(Y.env).length === 0 && c2.cleared === 0 && same(d, Y.S.dump()), name + ': the record stays'); };
  await stays('createdAt not restored yet', { noCreated: true });
  await stays('★r4: the row carries the re-fetch time instead of the kept createdAt', { createdAt: 1764633260000 });
  await stays('★r4: same, as a digit string', { createdAt: '1764633260000' });
  { // ★r4: what counts as "createdAt to put back" (device run E3: the re-fetch writes its own time, so "missing" alone never matched)
    const T = (name, st, want) => { const Y = boot(HOLD, mk(st), noAC); A(same(Y.api.evKeepTargets(Y.env), want ? [ID.s1] : []), name + ': target=' + want + ' got ' + JSON.stringify(Y.api.evKeepTargets(Y.env))); return Y; };
    T('row has the kept value', {}, false);
    T('row has no createdAt', { noCreated: true }, true);
    T('row has a number later than the eviction time', { createdAt: 1764633260000 }, true);
    T('row has a digit string later than the eviction time', { createdAt: '1764633260000' }, true);
    { const Y = boot(HOLD, fixture(F => { F.list[1] = story(ID.s1, '1', { age: 40 * DAY, createdAt: 1700000000000, cfg: { artStyle: 6 }, origin: { scenarioId: 'sc9', scenarioRev: 4 } }); F.init[KEEP + ID.s1] = keep({ at: 1764633260000 }); }), noAC);
      A(Y.api.evKeepTargets(Y.env).length === 0 && Y.api.evKeepDoneIds(Y.env).length === 0, 'row has a different value from well before the eviction time: never overwritten, and the record stays'); }
    const Y = T('row has an ISO time later than the eviction time', { createdAt: '2026-12-02T00:00:00.000Z' }, true);
    const r = Y.api.evKeepRestore(Y.env, Y.api.evKeepTargets(Y.env)); A(r.restored === 1 && JSON.parse(Y.S.data.get('chr6_slots_meta')).find(q => q.id === ID.s1).createdAt === '2026-01-02T03:04:05.000Z' && Y.api.evKeepDone(ID.s1, Y.env) === true, '★r4: the kept createdAt is written back over the re-fetch time, then the record may go: ' + JSON.stringify(r)); }
  await stays('the body has no scenario stamp (restore did not happen)', { origin: null });
  await stays('the body has no artStyle (restore did not happen)', { cfg: {} });
  await stays('marker DIRTY_LOCAL (the save is not confirmed)', null, F => { const k = 'v292Dfix402_f781g_' + ID.s1, m = JSON.parse(F.init[k]); m.state = 'DIRTY_LOCAL'; F.init[k] = JSON.stringify(m); });
  await stays('no marker yet (the page has not confirmed the re-fetch)', null, F => { delete F.init['v292Dfix402_f781g_' + ID.s1]; });
  await stays('marker without a confirmed revision', null, F => { const k = 'v292Dfix402_f781g_' + ID.s1, m = JSON.parse(F.init[k]); m.lastConfirmed = null; F.init[k] = JSON.stringify(m); });
  await stays('no body on the device (not re-fetched yet)', null, F => { delete F.init['chr6_slot_' + ID.s1]; });
  await stays('another account is logged in', null, null, e => { e.evAcct = 'acc2'; });
  await stays('another account stamp on the story', null, null, e => { e.iso2Foreign = () => true; });
  const Z = boot(HOLD, fixture(F => { F.list[1] = story(ID.v, '隠した物語', { age: 40 * DAY }); F.init[KEEP + ID.v] = keep({ sid: ID.v, origin: null, cfg: null }); }), noAC); Z.S.log.get.length = 0;
  A(Z.api.evKeepDoneIds(Z.env).length === 0 && Z.api.evKeepClear(Z.env, [ID.v]).cleared === 0 && Z.S.data.has(KEEP + ID.v) && !Z.S.log.get.some(k => k.indexOf(ID.v) >= 0), 'a Vault story: skipped before any of its keys is read');
  // through the page (test key): createdAt is put back and, in the same pass, the record is dropped; no getstory
  const P = boot(HOLD, mk({ noCreated: true }), Object.assign({}, noAC, ON)); P.S.free(300 * KB); const r = await P.pub.evictAuto({ force: true }), st = P.pub.status().evict;
  A(JSON.parse(P.S.data.get('chr6_slots_meta')).find(x => x.id === ID.s1).createdAt === '2026-01-02T03:04:05.000Z' && !P.S.data.has(KEEP + ID.s1) && st.keep.restored === 1 && st.keep.cleared === 1 && P.calls.getstory.length === 0 && r.code === 'space-ok', 'HOME (test key): createdAt restored and the record dropped in one pass: ' + JSON.stringify(st.keep));
  const Q = boot(HOLD, mk({ origin: null }), Object.assign({}, noAC, ON)); Q.S.free(300 * KB); await Q.pub.evictAuto({ force: true });
  A(Q.S.data.has(KEEP + ID.s1) && Q.calls.fetch.length === 0, 'HOME: a record that cannot go yet costs no request (no vault2status, no lock)'); }

// ===== 6. before a re-fetch is opened: is there room for it? =====
const goneKeep = chars => JSON.stringify({ v: 2, at: 5, acct: 'acc1', sid: ID.gone, rev: 7, hash: 'a'.repeat(64), chars, createdAt: null, origin: null, cfg: null });
{ // nothing to check: the answer is null (HOME opens the story as before) and nothing is written, not even the probe
  for (const [name, mut, keys, id] of [['no keep record, r6 kill (as r5: a story made on another device is opened as before)', null, { v292DfixOPENROOM1Off: '1' }, ID.gone], ['v1 record (no size)', F => { F.init[KEEP + ID.gone] = JSON.stringify({ v: 1, at: 5, createdAt: null, origin: { scenarioId: 'a', scenarioRev: 1 } }); }, {}, ID.gone],
      ['kill v292DfixEVICT1Off', F => { F.init[KEEP + ID.gone] = goneKeep(900 * KB); }, { v292DfixEVICT1Off: '1' }, ID.gone], ['the body is on the device', F => { F.init[KEEP + ID.s1] = goneKeep(900 * KB).replace(ID.gone, ID.s1); }, {}, ID.s1],
      ['an id of another shape', null, {}, 'default'], ['unreadable record', F => { F.init[KEEP + ID.gone] = '{broken'; }, {}, ID.gone]]) {
    const X = boot(HOLD, fixture(mut), Object.assign({}, noAC, keys)); X.S.free(10 * KB); const b = X.S.dump(), r = X.pub.evictOpenCheck(id);
    A(r === null && same(b, X.S.dump()) && X.S.log.set.length === 0 && X.S.log.rem.length === 0 && X.calls.fetch.length === 0 && X.calls.notes.length === 0, 'open check, ' + name + ': null, no write, no probe, no request, no notice'); }
  const V = boot(HOLD, fixture(F => { F.init[KEEP + ID.v] = goneKeep(900 * KB).replace(ID.gone, ID.v); }), noAC); V.S.free(10 * KB); V.S.log.get.length = 0;
  A(V.pub.evictOpenCheck(ID.v) === null && !V.S.log.get.some(k => k.indexOf(ID.v) >= 0) && V.S.log.set.length === 0, 'open check, a Vault story: null before any of its keys is read'); }
{ // enough room -> null (opened at once); the probe key is gone; need = chars x 1.2 + 50KB
  const X = boot(HOLD, fixture(F => { F.init[KEEP + ID.gone] = goneKeep(100 * KB); }), noAC), need = Math.ceil(100 * KB * 1.2) + 50 * KB;
  X.S.free(need + PROBE.length); const r = X.pub.evictOpenCheck(ID.gone), st = X.pub.status().evict.open;
  A(r === null && !X.S.data.has(PROBE) && X.S.log.set.every(k => k === PROBE) && st && st.need === need && st.code === 'space-ok' && X.calls.notes.length === 0 && X.calls.fetch.length === 0, 'open check, exactly enough room: null; only the probe was written and removed: ' + JSON.stringify(st));
  X.S.free(need + PROBE.length - 1); const r2 = X.pub.evictOpenCheck(ID.gone); A(r2 && typeof r2.then === 'function', 'open check, one char short: an answer has to be waited for');
  const X3 = boot(HOLD, fixture(F => { F.init[KEEP + ID.gone] = goneKeep(100 * KB); }), noAC); X3.S.ls.setItem = (k, v) => { if (k === PROBE) { const e = new Error('blocked'); e.name = 'SecurityError'; throw e; } X3.S.data.set(String(k), String(v)); };
  A(X3.pub.evictOpenCheck(ID.gone) === null && X3.calls.notes.length === 0, 'open check, the space cannot be measured: null (opened as before)'); }
{ // short of room, the automatic parts are not available (as shipped: owner without the test key; or any other account): not opened, one notice, nothing removed, no request
  for (const [name, me] of [['owner, as shipped (entry held closed)', OWNER], ['another account', BETA], ['no server answer', null]]) {
    const X = boot(HOLD, fixture(F => { F.me = me; F.init[KEEP + ID.gone] = goneKeep(100 * KB); }), noAC); X.S.free(50 * KB); const b = X.S.dump();
    const p0 = X.pub.evictOpenCheck(ID.gone); let r = null; p0.then(v => { r = v; });
    if (me === null) { await settle(X); A(r === null, 'r6d: no account answer yet -> waits for it (bounded)'); const RD = Date; X.win.Date = class extends RD { static now() { return RD.now() + 9000; } }; await drain(X); await settle(X); X.win.Date = RD; }
    await p0;
    A(r && r.go === false && r.code === 'space-short' && same(b, X.S.dump()) && X.calls.fetch.length === 0 && X.calls.getstory.length === 0 && X.S.log.rem.every(k => k === PROBE), 'open check, short, ' + name + ': not opened, nothing removed, no request: ' + JSON.stringify(r));
    A(X.calls.notes.length === 1 && X.calls.notes[0][0].indexOf(NOTICE) === 0 && X.calls.notes[0][0].indexOf(ID.gone) < 0 && X.calls.notes[0][1] === 'evict1open' && !/smgone|smkeep/.test(JSON.stringify(X.pub.status().evict)), 'open check, short, ' + name + ': one notice with the fixed text (r6c: the owner also sees a short record, no id); status carries no id'); } }
{ // short of room, the automatic parts are available (test key): one automatic run makes room, then the story is opened
  const mut = F => { F.me = BETA; F.list[1] = story(ID.s1, '大きい物語', { age: 40 * DAY, big: 300 * KB }); F.init[KEEP + ID.gone] = goneKeep(100 * KB); };
  const X = boot(HOLD, fixture(mut), Object.assign({}, noAC, ON)); X.S.free(50 * KB); const p = X.pub.evictOpenCheck(ID.gone); A(p && typeof p.then === 'function', 'open check with the test key, short: asynchronous');
  const r = await p, st = X.pub.status().evict;
  A(r.go === true && r.code === 'made-room' && !has(X, ID.s1) && has(X, ID.s5) && X.S.data.get(KEEP + ID.gone) === goneKeep(100 * KB), 'open check with the test key: the oldest story is removed, the newest one stays (r6e; the automatic run keeps two), the story being opened is untouched: ' + JSON.stringify(r));
  A(st.open.code === 'made-room' && st.last && st.last.stories >= 1 && X.calls.notes.some(n => n[1] === 'evict1open' && n[0] === '端末の空きを確保しています…') && !X.calls.notes.some(n => n[0] === NOTICE), 'open check with the test key: the waiting note was shown, the refusal was not: ' + JSON.stringify(st.open));
  // the need is larger than the usual 200KB threshold: the run still starts and stops once the need is met
  const X2 = boot(HOLD, fixture(F => { mut(F); F.init[KEEP + ID.gone] = goneKeep(400 * KB); }), Object.assign({}, noAC, ON)), need2 = Math.ceil(400 * KB * 1.2) + 50 * KB; X2.S.free(300 * KB);
  const r2 = await X2.pub.evictOpenCheck(ID.gone), st2 = X2.pub.status().evict;
  A(r2.go === true && !has(X2, ID.s1) && has(X2, ID.s5) && st2.last.headAfter >= need2 && (st2.last.code === 'recovered' || st2.last.code === 'no-more-candidate'), 'open check (r6), 300KB free but ' + Math.round(need2 / KB) + 'KB needed: stories are removed until the need (plus room to play) is met; the newest one stays (r6e; the automatic run keeps two): ' + JSON.stringify(st2.last));
  // r6 kill: as r5 (stops as soon as the need is met)
  const X2k = boot(HOLD, fixture(F => { mut(F); F.init[KEEP + ID.gone] = goneKeep(400 * KB); }), Object.assign({}, noAC, ON, { v292DfixOPENROOM1Off: '1' })); X2k.S.free(300 * KB);
  const r2k = await X2k.pub.evictOpenCheck(ID.gone), st2k = X2k.pub.status().evict;
  A(r2k.go === true && !has(X2k, ID.s1) && has(X2k, ID.s2) && st2k.last.stories === 1 && st2k.last.code === 'recovered' && st2k.last.headAfter === need2, 'open check, r6 kill: one story is removed and the run stops at the need (r5): ' + JSON.stringify(st2k.last));
  // nothing can be removed safely: not opened
  const X3 = boot(HOLD, fixture(F => { F.me = BETA; F.list.forEach(s => { s.row.lastOpenedAt = s.row.updatedAt = iso(30 * 60000); }); F.init[KEEP + ID.gone] = goneKeep(100 * KB); }), Object.assign({}, noAC, ON)); X3.S.free(50 * KB); const b3 = X3.S.dump();
  const r3 = await X3.pub.evictOpenCheck(ID.gone);
  A(r3.go === false && r3.code === 'space-short-after' && X3.calls.getstory.length === 0 && same(minus(b3, ['v292DfixSTORE1Log']), minus(X3.S.dump(), ['v292DfixSTORE1Log'])) && X3.calls.notes.some(n => n[0].indexOf(NOTICE) === 0), 'open check with the test key, every story opened within the hour: nothing removed, not opened, notice shown: ' + JSON.stringify(r3));
  // r6: a story last opened 2 hours ago may be removed for an open (the automatic run keeps 24 hours)
  const X3b = boot(HOLD, fixture(F => { F.me = BETA; F.list.forEach(s => { s.row.lastOpenedAt = s.row.updatedAt = iso(2 * 3600000); }); F.list[1] = story(ID.s1, '大きい物語', { age: 2 * 3600000 + 1000, big: 300 * KB }); F.init[KEEP + ID.gone] = goneKeep(100 * KB); }), Object.assign({}, noAC, ON)); X3b.S.free(50 * KB);
  const r3b = await X3b.pub.evictOpenCheck(ID.gone);
  A(r3b.go === true && !has(X3b, ID.s1) && X3b.pub.status().evict.last.stories >= 1, 'open check (r6), stories opened 2 hours ago: the oldest is removed and the story opens: ' + JSON.stringify(r3b));
  // the owner once the entry is opened (EV_AUTO_OWNER_GO = true): the same as with the test key
  const X4 = boot(OPEN, fixture(F => { mut(F); F.me = OWNER; }), noAC); X4.S.free(50 * KB); const r4 = await X4.pub.evictOpenCheck(ID.gone);
  A(r4.go === true && !has(X4, ID.s1), 'open check, owner with the entry opened (not shipped yet): makes room and opens'); }

// ===== 6b. r6 OPENROOM1: a cloud row that never had a copy on this device (no keep record) =====
{ const big = story(ID.gone, '雲の物語', { big: 100 * KB }), recChars = JSON.stringify(big.server.j.record).length, needG = Math.ceil(recChars * 1.2) + 50 * KB;
  const cloud = (extra) => F => { F.list[1] = story(ID.s1, '大きい物語', { age: 40 * DAY, big: 300 * KB }); if (extra) extra(F); F.after = G => { if (G.server[ID.gone] === undefined) G.server[ID.gone] = big.server; }; };
  const goneKeys = X => [...X.S.data.keys()].filter(k => k.indexOf(ID.gone) >= 0);
  // plenty of room: opened at once; only the quick probe; the server is not asked
  { const X = boot(HOLD, fixture(cloud(F => { F.me = BETA; })), noAC); X.S.free(2000 * KB); const b = X.S.dump(), r = X.pub.evictOpenCheck(ID.gone);
    A(r === null && same(b, X.S.dump()) && X.S.log.set.every(k => k === PROBE) && X.calls.getstory.length === 0 && X.calls.fetch.length === 0 && X.calls.notes.length === 0 && X.pub.status().evict.open.code === 'space-ok-quick', 'r6, cloud row, plenty of room: null at once, only the probe, no request'); }
  // short, the owner's account (making room available): the size is read once, old copies are removed, the story is opened; nothing of the story is written here
  { const X = boot(OPEN, fixture(cloud(F => { F.me = OWNER; })), noAC); X.S.free(60 * KB); const p = X.pub.evictOpenCheck(ID.gone);
    A(p && typeof p.then === 'function', 'r6, cloud row, short: asynchronous');
    const r = await p, st = X.pub.status().evict;
    A(r.go === true && r.code === 'made-room' && !has(X, ID.s1) && has(X, ID.s5), 'r6, cloud row, short, owner: old copies removed, the newest one stays (r6e; the automatic run keeps two), opened: ' + JSON.stringify(r));
    A(X.calls.getstory.filter(i => i === ID.gone).length === 1 && goneKeys(X).length === 0 && st.open.src === 'server' && st.open.need === needG, 'r6: the size is read once from the server (need = ' + needG + '), nothing of the story is stored on this device: ' + JSON.stringify(st.open));
    A(st.last && st.last.stories >= 1 && X.calls.notes.some(n => n[1] === 'evict1open' && n[0] === '端末の空きを確保しています…') && !X.calls.notes.some(n => n[0] === NOTICE), 'r6: the waiting note, no refusal');
    A(!/smgone|雲の物語/.test(JSON.stringify(st)) && !/雲の物語|あああ/.test(X.S.data.get('v292DfixSTORE1Log') || ''), 'r6: status and the log carry no id, no title, no text'); }
  // short, an account that cannot make room: the size is read, not opened, nothing removed
  { const X = boot(OPEN, fixture(cloud(F => { F.me = BETA; })), noAC); X.S.free(60 * KB); const b = X.S.dump(); const r = await X.pub.evictOpenCheck(ID.gone);
    A(r && r.go === false && r.code === 'space-short' && same(b, X.S.dump()) && X.calls.getstory.filter(i => i === ID.gone).length === 1 && X.calls.notes.length === 2 && X.calls.notes.every(n => n[1] === 'evict1open') && X.calls.notes[1][0] === NOTICE, 'r6, cloud row, short, another account: not opened, nothing removed, the notice (replacing the "preparing" note): ' + JSON.stringify(r)); }
  // short, but the story fits once its size is known: opened without removing anything
  { const X = boot(OPEN, fixture(cloud(F => { F.me = OWNER; })), noAC); X.S.free(needG + PROBE.length); const b = X.S.dump(); const r = await X.pub.evictOpenCheck(ID.gone);
    A(r && r.go === true && r.code === 'space-ok' && same(b, X.S.dump()) && X.calls.notes.every(n => n[1] === 'evict1open' && n[0] === '物語を開く準備をしています…'), 'r6, cloud row, the story fits once its size is known: opened, nothing removed (only the "preparing" note)'); }
  // the size cannot be learned (not on the server / deleted / no record / no answer): opened as before (HYDRB1 rolls a failed re-fetch back)
  for (const [name, sv] of [['404', { status: 404, j: { ok: false } }], ['deleted', { status: 200, j: { ok: true, deleted: true, record: { schema: 2 } } }], ['no record', { status: 200, j: { ok: true, deleted: false } }]]) {
    const X = boot(OPEN, fixture(cloud(F => { F.me = OWNER; F.server[ID.gone] = sv; })), noAC); X.S.free(60 * KB); const b = X.S.dump(); const r = await X.pub.evictOpenCheck(ID.gone);
    A(r && r.go === true && r.code === 'size-unknown' && same(b, X.S.dump()), 'r6, the size cannot be learned (' + name + '): opened as before, nothing removed'); }
  // a Vault story: null before anything is read or asked
  { const X = boot(OPEN, fixture(cloud(F => { F.me = OWNER; F.server[ID.v] = big.server; })), noAC); X.S.free(60 * KB); X.S.log.get.length = 0; const r = X.pub.evictOpenCheck(ID.v);
    A(r === null && X.calls.getstory.length === 0 && X.calls.fetch.length === 0 && X.S.log.set.length === 0 && !X.S.log.get.some(k => k.indexOf(ID.v) >= 0), 'r6, a Vault story: null, nothing read, nothing asked'); }
  // the automatic clean-up is busy (a save is in flight): the open waits and then makes room
  { const F0 = fixture(cloud(F => { F.me = OWNER; F.saving = true; })); const X = boot(OPEN, F0, noAC); X.S.free(60 * KB); const p = X.pub.evictOpenCheck(ID.gone); let done = null; p.then(v => { done = v; });
    await settle(X); A(done === null && has(X, ID.s1), 'r6, busy: waits (nothing removed yet): ' + JSON.stringify({ done, s1: has(X, ID.s1), open: X.pub.status().evict.open, timers: X.timers.length }));
    F0.saving = false; await drain(X); await settle(X);
    A(done && done.go === true && !has(X, ID.s1), 'r6, busy: once idle, makes room and opens: ' + JSON.stringify(done)); }
  // r6e STALE1: an older copy (played on another device): the server is newer, the copy here is unchanged since the marker's version
  const staleFx = (mutS1, extra) => fixture(F => { cloud()(F); F.me = OWNER; F.list.forEach(s0 => { if (s0.id !== ID.s1) { s0.row.lastOpenedAt = s0.row.updatedAt = iso(30 * 60000); } });
    if (extra) extra(F); F.after = G => { if (G.server[ID.gone] === undefined) G.server[ID.gone] = big.server; const sv = G.server[ID.s1].j; sv.rev = 9; sv.serverHash = 'c'.repeat(64); sv.record.body.turns.push({ inputType: 'DO', playerText: '続き', narrative: '別の端末で進めた。' }); if (mutS1) mutS1(G); }; });
  { const X = boot(OPEN, staleFx(), noAC); X.S.free(60 * KB); const r = await X.pub.evictOpenCheck(ID.gone);
    A(!r.go && r.code==='space-short-after' && has(X,ID.s1) && !X.S.data.has(KEEP+ID.s1) && X.calls.getstory.filter(i=>i===ID.s1).length===1,'a newer cloud edition cannot authorize removal during opening');
    { const X0 = boot(OPEN, staleFx(), noAC); A(JSON.parse(X0.S.data.get('v292Dfix402_f781g_' + ID.s1)).lastConfirmed.serverRev === 7, 'r6e (fixture): the copy here is at version 7, the server at 9'); } }
  { const X = boot(OPEN, staleFx(G => { G.init['chr6_slot_' + ID.s1] = G.init['chr6_slot_' + ID.s1].replace('本文の場面。', '本文の場面を書き換えた。'); }), noAC); X.S.free(60 * KB); const r = await X.pub.evictOpenCheck(ID.gone);
    A(r.go === false && has(X, ID.s1) && X.S.data.get('chr6_slot_' + ID.s1).indexOf('書き換えた') >= 0, 'r6e: an older copy changed here after its marker (not provably sent) stays: ' + JSON.stringify(r)); }
  // Different remote edition and local-only memory. Preserve both and do not create a receipt.
  { const FX = staleFx(G => { G.init['v292Dmem1_slot_' + ID.s1] = JSON.stringify({ v: 1, facts: ['港の記憶'] }); G.server[ID.s1].j.record.sidecar.memoryV1 = { v: 1 }; });
    const X = boot(OPEN, FX, noAC); X.S.free(60 * KB); const r = await X.pub.evictOpenCheck(ID.gone);
    const kp=X.S.data.get(KEEP + ID.s1);
    A(!r.go && has(X,ID.s1) && X.S.data.get('v292Dmem1_slot_'+ID.s1)===FX.init['v292Dmem1_slot_'+ID.s1], 'an older copy and its memory both stay');
    A(kp==null && X.S.data.get('chr6_slot_'+ID.s1)===FX.init['chr6_slot_'+ID.s1], 'no receipt is written and the body is byte-identical'); }
  { const X = boot(OPEN, staleFx(G => { const m = JSON.parse(G.init['v292Dfix402_f781g_' + ID.s1]); m.state = 'DIRTY'; G.init['v292Dfix402_f781g_' + ID.s1] = JSON.stringify(m); }), noAC); X.S.free(60 * KB); const r = await X.pub.evictOpenCheck(ID.gone);
    A(r.go === false && has(X, ID.s1), 'r6e: an older copy with unsent changes (DIRTY) stays'); }
  { const X = boot(OPEN, staleFx(null, F => { F.init.v292DfixEVSTALE1Off = '1'; }), noAC); X.S.free(60 * KB); const r = await X.pub.evictOpenCheck(ID.gone);
    A(r.go === false && has(X, ID.s1), 'r6e: stale kill -> the older copy stays (server-rev-ahead)'); }
  { const X = boot(OPEN, staleFx(), Object.assign({}, noAC, ON)); X.S.free(60 * KB); const r = await X.pub.evictAuto({ force: true });
    A(has(X, ID.s1), 'r6e: the automatic run (not an open) never removes an older copy: ' + JSON.stringify(r && { code: r.code, stories: r.stories })); }
  // r6g (gate G4a): a copy not known to belong to this account is not a candidate (its id is not even sent)
  { const X = boot(OPEN, fixture(cloud(F => { F.me = OWNER; })), noAC); X.S.free(60 * KB);
    X.win.__v292DfixISO1 = { verdict: id => (id === ID.s1 ? 'foreign' : id === ID.s3 ? 'unknown' : null) };
    const r = await X.pub.evictOpenCheck(ID.gone);
    A(has(X, ID.s1) && has(X, ID.s3) && !X.calls.getstory.includes(ID.s1) && !X.calls.getstory.includes(ID.s3), 'r6g: foreign / unknown-owner copies stay and are never asked about: ' + JSON.stringify({ r, asked: X.calls.getstory.length }));
    A(r.go === true ? !has(X, ID.s2) || !has(X, ID.s4) || !has(X, ID.s6) : true, 'r6g: room is made from this account\'s own copies'); }
  { const X = boot(OPEN, fixture(cloud(F => { F.me = OWNER; F.init.v292DfixEVMINE1Off = '1'; })), noAC); X.S.free(60 * KB); X.win.__v292DfixISO1 = { verdict: () => 'foreign' };
    const r = await X.pub.evictOpenCheck(ID.gone); A(r.go === true && !has(X, ID.s1), 'r6g kill (EVMINE1Off): ownership not checked (r6f behaviour)'); }
  // r6g (gate G4b): an off-device story is authorized (1-id Vault check) before its size is read
  for (const [v, want] of [['hidden', 'vault-hidden'], ['open', 'vault-open'], ['unknown', 'vault-unknown']]) {
    const X = boot(OPEN, fixture(cloud(F => { F.me = OWNER; })), noAC); X.S.free(60 * KB); let n = 0; X.win.__v292DfixVAULTGATE2 = { authorize: () => { n++; return Promise.resolve(v); } };
    const b = X.S.dump(); const r = await X.pub.evictOpenCheck(ID.gone);
    A(n === 1 && r.go === true && r.code === want && X.calls.getstory.length === 0 && same(minus(b, []), minus(X.S.dump(), [])), 'r6g: Vault says ' + v + ' -> opened as before, the size is not read, nothing removed: ' + JSON.stringify(r)); }
  { const X = boot(OPEN, fixture(cloud(F => { F.me = OWNER; })), noAC); X.S.free(60 * KB); X.win.__v292DfixVAULTGATE2 = { authorize: () => Promise.resolve('visible') };
    const r = await X.pub.evictOpenCheck(ID.gone); A(r.go === true && r.code === 'made-room' && X.calls.getstory.filter(i => i === ID.gone).length === 1, 'r6g: Vault says visible -> size read, room made'); }
  { const X = boot(OPEN, fixture(cloud(F => { F.me = OWNER; })), noAC); X.S.free(60 * KB); X.win.__v292DfixVAULTGATE2 = { authorize: () => new Promise(() => {}) };
    const p = X.pub.evictOpenCheck(ID.gone); let done = null; p.then(v => { done = v; }); await settle(X); await drain(X); await settle(X);
    A(done && done.go === true && done.code === 'vault-unknown' && !X.calls.getstory.includes(ID.gone), 'r6g: the Vault check never answers -> after the limit opened as before, nothing read: ' + JSON.stringify(done)); }
  // r6d: the account answer arrives while the open waits -> the room is made
  { const F0 = fixture(cloud(F => { F.me = null; })); const X = boot(OPEN, F0, noAC); X.S.free(60 * KB); const p = X.pub.evictOpenCheck(ID.gone); let done = null; p.then(v => { done = v; });
    await settle(X); A(done === null, 'r6d: waiting for the account answer');
    F0.me = OWNER; await drain(X); await settle(X); await drain(X); await settle(X);
    A(done && done.go === true && done.code === 'made-room' && !has(X, ID.s1), 'r6d: the account answer arrives -> room made, opened: ' + JSON.stringify(done)); }
  // r6d: the Vault re-check never answers -> after 10 s the open goes ahead as before (the button is not stuck)
  { const X = boot(OPEN, fixture(cloud(F => { F.me = OWNER; })), noAC); X.S.free(60 * KB);
    X.win.__v292DfixVAULTUNI1 = { on: () => true, del: () => 'hold', ready: () => new Promise(() => {}), hold: () => {} };
    const p = X.pub.evictOpenCheck(ID.gone); let done = null; p.then(v => { done = v; }); await settle(X);
    A(done === null, 'r6d: Vault re-check pending');
    await drain(X); await settle(X);
    A(done && done.go === true && done.code === 'vault-timeout' && has(X, ID.s1) && X.calls.getstory.length === 0, 'r6d: the Vault re-check never answers -> opened as before after the limit, nothing removed or asked: ' + JSON.stringify(done)); }
  // r6c: the Vault verdict is "not known yet" (VAULTUNI1 hold, the Owner's iPhone): wait for a fresh verdict, then check again
  { const X = boot(OPEN, fixture(cloud(F => { F.me = OWNER; })), noAC); X.S.free(60 * KB); let fresh = false, readyN = 0, delN = 0;
    X.win.__v292DfixVAULTUNI1 = { on: () => true, del: (id) => { delN++; return fresh ? 'ok' : 'hold'; }, ready: () => { readyN++; fresh = true; return Promise.resolve(true); }, hold: () => {} };
    X.S.log.get.length = 0; const p = X.pub.evictOpenCheck(ID.gone);
    A(p && typeof p.then === 'function' && !X.S.log.get.some(k => k === 'chr6_slot_' + ID.gone || k.indexOf('evkeep_' + ID.gone) >= 0) && X.calls.getstory.length === 0, 'r6c: Vault verdict pending -> asynchronous, nothing of the story read, the server not asked yet');
    const r = await p;
    A(r.go === true && r.code === 'made-room' && readyN >= 1 && !has(X, ID.s1) && X.calls.getstory.filter(i => i === ID.gone).length === 1, 'r6c: after the fresh verdict the room is made and the story opens: ' + JSON.stringify(r));
    A(X.calls.notes.some(n => n[1] === 'evict1open' && n[0] === '物語を開く準備をしています…'), 'r6c: the "preparing" note while waiting'); }
  // r6c: still pending after the wait -> opened as before (the story page's own gates decide), nothing removed
  { const X = boot(OPEN, fixture(cloud(F => { F.me = OWNER; })), noAC); X.S.free(60 * KB); const b = X.S.dump();
    X.win.__v292DfixVAULTUNI1 = { on: () => true, del: () => 'hold', ready: () => Promise.resolve(false), hold: () => {} };
    const r = await X.pub.evictOpenCheck(ID.gone);
    A(r.go === true && r.code === 'vault-pending' && same(minus(b, []), minus(X.S.dump(), [])) && X.calls.getstory.length === 0, 'r6c: still pending -> opened as before, nothing removed, nothing asked: ' + JSON.stringify(r)); }
  // r6c: a hidden story stays out (null at once, nothing read)
  { const X = boot(OPEN, fixture(cloud(F => { F.me = OWNER; })), noAC); X.S.free(60 * KB);
    X.win.__v292DfixVAULTUNI1 = { on: () => true, del: () => 'vault', ready: () => Promise.resolve(true), hold: () => {} }; X.S.log.get.length = 0;
    const r = X.pub.evictOpenCheck(ID.gone);
    A(r === null && X.calls.getstory.length === 0 && !X.S.log.get.some(k => k.indexOf(ID.gone) >= 0), 'r6c: VAULTUNI1 says vault -> null, nothing read or asked'); }
  // r6c: the refusal carries a short record for the owner (no id, no title)
  { const X = boot(OPEN, fixture(cloud(F => { F.me = OWNER; F.list.forEach(s0 => { s0.row.lastOpenedAt = s0.row.updatedAt = iso(10 * 60000); }); })), noAC); X.S.free(60 * KB);
    const r = await X.pub.evictOpenCheck(ID.gone), last = X.calls.notes[X.calls.notes.length - 1][0];
    A(r.go === false && /^この端末の空きが足りないため/.test(last) && /［記録 space-short-after・要る \d+K・空き \d+K・外した 0・候補 0\/\d+・止まり [a-z-]+・理由 (l:)?recent \d+/.test(last) && last.indexOf(ID.gone) < 0, 'r6c: the owner sees a short record with the refusal: ' + last); }
  // still busy after the wait (25 s): not opened, nothing removed, the "try again" notice
  { const F0 = fixture(cloud(F => { F.me = OWNER; F.saving = true; })); const X = boot(OPEN, F0, noAC); X.S.free(60 * KB); const b = X.S.dump(); const p = X.pub.evictOpenCheck(ID.gone); let done = null; p.then(v => { done = v; });
    await settle(X); const RD = Date; X.win.Date = class extends RD { static now() { return RD.now() + 30000; } }; await drain(X); await settle(X); X.win.Date = RD;
    A(done && done.go === false && done.code === 'busy' && same(minus(b, ['v292DfixSTORE1Log']), minus(X.S.dump(), ['v292DfixSTORE1Log'])) && X.calls.notes.some(n => n[1] === 'evict1open' && /少し待ってから、もう一度開いてください/.test(n[0])), 'r6, still busy after the wait: not opened, nothing removed, "try again" notice: ' + JSON.stringify(done)); }
  // r6b: an open run does not use up the automatic run's day cap nor move its 10-minute gap; its entries carry the mark 'o'
  { const X = boot(OPEN, fixture(cloud(F => { F.me = OWNER; })), noAC); X.S.free(60 * KB); const r = await X.pub.evictOpenCheck(ID.gone);
    const lg = JSON.parse(X.S.data.get('v292DfixSTORE1Log')).evAuto, api = X.api, s0 = { lastTry: lg.lastTry, q: lg.q, last: lg.last };
    A(r.go === true && lg.lastTry === 0 && lg.q.length === 1 && lg.q[0][2] === 'o' && api.evAutoPre({ ls: X.S.ls, now: () => Date.now(), evict: true }, {}).code !== 'too-soon', 'r6b: open run logged with mark o, lastTry untouched (no too-soon for the automatic run): ' + JSON.stringify(lg.q)); }
  // r6b: more than 12 open runs in 24 hours are all counted (the window keeps 60 entries)
  { const q = []; for (let i = 0; i < 20; i++) q.push([Date.now() - 3600000 + i * 1000, 2, 'o']);
    const X = boot(OPEN, fixture(cloud(F => { F.me = OWNER; F.init.v292DfixSTORE1Log = JSON.stringify({ v: 1, runs: [], evAuto: { v: 1, lastTry: 0, q, last: null } }); })), noAC); X.S.free(60 * KB);
    const r = await X.pub.evictOpenCheck(ID.gone);
    A(r.go === false && has(X, ID.s1) && X.pub.status().evict.open.code === 'space-short-after', 'r6b: 20 open runs x 2 reads = 40 in 24 h -> the open day cap holds (nothing removed): ' + JSON.stringify(r)); }
  // the day cap of the open runs is separate from (and larger than) the automatic one
  { const X = boot(OPEN, fixture(cloud(F => { F.me = OWNER; F.init.v292DfixSTORE1Log = JSON.stringify({ v: 1, runs: [], evAuto: { v: 1, lastTry: Date.now() - 1000, q: [[Date.now() - 1000, 6]], last: null } }); })), noAC); X.S.free(60 * KB);
    const r = await X.pub.evictOpenCheck(ID.gone);
    A(r.go === true && !has(X, ID.s1), 'r6: the automatic day cap (6) and the 10-minute gap do not stop an open: ' + JSON.stringify(r)); }
}

// ===== r7 ALL1: the shipped file (all accounts ON, 1 story per automatic run) =====
{ const big = story(ID.gone, '雲の物語', { big: 100 * KB });
  const fx = me => fixture(F => { F.me = me; F.list[1] = story(ID.s1, '大きい物語', { age: 40 * DAY, big: 300 * KB }); F.after = G => { G.server[ID.gone] = big.server; }; });
  { const X = boot(SHIP0, fx(BETA), noAC); X.S.free(60 * KB); const st0 = X.pub.status().evict;
    A(st0.auto === true && st0.by === 'all' && X.pub.evictAutoAll === true, 'r7: another account is ON without a key (by all): ' + JSON.stringify({ auto: st0.auto, by: st0.by }));
    const r = await X.pub.evictOpenCheck(ID.gone), last = X.calls.notes[X.calls.notes.length - 1];
    A(r.go === true && r.code === 'made-room' && !has(X, ID.s1) && X.calls.getstory.filter(i => i === ID.gone).length === 1, 'r7: another account, cloud row, short: room made, opened: ' + JSON.stringify(r)); }
  { const X = boot(SHIP0, fx(BETA), noAC); X.S.free(60 * KB); X.win.__v292DfixISO1 = { verdict: () => 'unknown' }; const r = await X.pub.evictOpenCheck(ID.gone), last = X.calls.notes[X.calls.notes.length - 1][0];
    A(r.go === false && has(X, ID.s1) && /［記録 space-short-after/.test(last) && /not-mine/.test(last) && last.indexOf(ID.gone) < 0, 'r7: another account also sees the short record (no id): ' + last); }
  { const X = boot(SHIP0, fx(null), noAC); X.S.free(60 * KB); const p0 = X.pub.evictOpenCheck(ID.gone); let r = null; p0.then(v => { r = v; }); await settle(X);
    const RD = Date; X.win.Date = class extends RD { static now() { return RD.now() + 9000; } }; await drain(X); await settle(X); X.win.Date = RD; await p0;
    A(r && r.go === false && has(X, ID.s1) && X.calls.getstory.every(i => i === ID.gone), 'r7: no account answer -> nothing removed, no other story asked about: ' + JSON.stringify(r)); }
  { const X = boot(SHIP0, fx(BETA), Object.assign({}, noAC, { v292DfixEVICT1Off: '1' })); X.S.free(60 * KB); const st0 = X.pub.status().evict; const r = X.pub.evictOpenCheck(ID.gone);
    A(st0.auto !== true && r === null && has(X, ID.s1), 'r7: the device kill still wins for every account'); }
  { const X = boot(SHIP0, fx(BETA), Object.assign({}, noAC, ON)); X.S.free(60 * KB); const r = await X.pub.evictAuto({ force: true });
    A(r && r.stories===3 && X.calls.getstory.length===3 && !has(X,ID.s1) && has(X,ID.s5) && has(X,ID.s6), 'all accounts use at most the three verified editions and keep the newest two'); }
}

// ===== CENSUS1: read-only aggregate (no ids, Vault values not read) =====
{ const X = boot(SHIP0, fixture(F => { F.init['__gen_chr6_slot_' + ID.s1] = 'g'.repeat(5000); F.init['chr6_bk_cloudsync_1'] = 'b'.repeat(3000); F.init['chr6_slot_' + ID.v] = '{"turns":[]}'; F.init.chr6_vault_hidden = JSON.stringify({ hidden: [ID.v] }); }), noAC);
  X.S.free(500 * KB); const b0 = X.S.dump(); X.S.log.get.length = 0; const c = X.pub.census(), txt = JSON.stringify(c);
  A(c && c.buckets && c.buckets.body && c.buckets.body.n === 6 && c.buckets.gen && c.buckets.gen.chars >= 5000 && c.buckets.backup && c.buckets.backup.n === 1 && c.buckets.meta, 'census: body / gen / backup / meta buckets counted: ' + Object.keys(c.buckets || {}).join(','));
  A(c.vaultKeys >= 1 && !X.S.log.get.includes('chr6_slot_' + ID.v), 'census: a Vault story is counted by key only, its value is not read');
  A(!/smkeep|smvault|物語/.test(txt) && c.other && Object.keys(c.other).length >= 1 && same(minus(b0, []), minus(X.S.dump(), [])), 'census: no id or title in the answer, nothing written (probe removed)'); }

// census4: a story id made of lower-case letters only is masked too (the Owner's iPhone showed two ids in census3)
{ const lid = 'smqzlowerid';
  const X = boot(SHIP0, fixture(F => { F.init['__gen_chr6_slot_' + lid] = 'g'.repeat(900); F.init['chr6_bk_guard_chr6_slot_' + lid + '_1790000000000'] = 'b'.repeat(900); F.init['zz_' + lid] = 'x'; }), noAC);
  X.S.free(500 * KB); const txt = JSON.stringify(X.pub.census());
  A(txt.indexOf(lid) < 0 && /__gen_chr6_slot_\*/.test(txt), 'census4: lower-case-only story ids never appear: ' + txt.slice(0, 200)); }

// ===== 7. home.html: openStory waits for the answer; a row without a body shows what the cloud says =====
const HOME = fs.readFileSync(path.join(root, 'home.html'), 'utf8'), HOME_PREV = execSync('git show d4ce314:home.html', { cwd: root, encoding: 'utf8', maxBuffer: 1 << 27 });
function cut(html, head) { const i = html.indexOf(head); if (i < 0) throw new Error('not found: ' + head); let d = 0, j = html.indexOf('{', i); for (let k = j; k < html.length; k++) { if (html[k] === '{') d++; else if (html[k] === '}') { d--; if (d === 0) return html.slice(i, k + 1); } } throw new Error('unbalanced: ' + head); }
{ const mk = s1b => {
  const w = { window:null, location:{href:''}, AbortController, performance, addEventListener(){}, document:{addEventListener(){},hasFocus:()=>true},
    openGuard:()=>()=>true, previous:()=>false, pending:()=>false, guide(){}, F757:{ok:false}, BUILD:'b1',ev3Opening:false,returnId:0 };
  w.window=w; if(s1b)w.__v292DfixSTORE1b=s1b; vm.createContext(w);
  vm.runInContext(cut(HOME,'async function intent(id,old){')+'\n'+cut(HOME,'async function openStory(id,clicked){'),w); return w;
 };
 const url='index.html?v=b1&story='+ID.gone;
 for(const [tag,fn,expected] of [['no check',undefined,url],['not needed',()=>null,url],['ok',async()=>({go:true}),url],
   ['refused',async()=>({go:false}),''],['throw',()=>{throw Error('x')},''],['reject',async()=>{throw Error('x')},'']]){
   const w=mk(fn&&{evictOpenCheck:fn});await w.openStory(ID.gone);A(w.location.href===expected,'open with storage check: '+tag);
 }
 let n=0;const w=mk({evictOpenCheck:async()=>{n++;return {go:false}}});
 await Promise.all([w.openStory(ID.gone),w.openStory(ID.gone)]); A(n===1 && !w.location.href,'single check while opening');
 await w.openStory(ID.gone);A(n===2&&!w.location.href,'can try again after refusal');
 A((HOME.match(/evictOpenCheck/g)||[]).length===1 && /evictOpenCheck: function \(id\)/.test(HOLD['v292DfixSTORE1b-device-free.js']),'one public check');
}
{ const mk = (html, ls, f757) => { const w = { Date, JSON, String, Array, LS: ls, F757: f757 }; vm.createContext(w);
    vm.runInContext('function g(k){ return (k in LS) ? LS[k] : null; } function J(v,d){ try { return JSON.parse(v); } catch(e){ return d; } } function clean(s){ return String(s||""); } function f757off(){ return g("v292Dfix757Off") === "1"; }'
      + 'function slotKey(id){ return (id==="default"||id==="chr6") ? "chr6" : ("chr6_slot_"+id); } function slotData(id){ var raw=g(slotKey(id)); return raw?J(raw,null):null; }'
      + (html===HOME?cut(html,'function story(m,c){')+cut(html,'function all(){'):cut(html,'function story(m){')), w);
    if(html===HOME) {
      w.f757CloudOnly=()=>[];w.f889ShowRow=()=>true;w.isTombstoneEntry=()=>false;
      return {story(m){w.readMeta=()=>[m];return w.all()[0]}};
    }
    return w; };
  const row = { id: ID.s1, name: '物語1', key: 'chr6_slot_' + ID.s1, updatedAt: iso(DAY), createdAt: iso(9 * DAY), lastOpenedAt: iso(DAY) }, bodyRaw = JSON.stringify({ turns: [1, 2, 3], scene: { loc: '港', lore: '古い港町' }, cast: { hero: { name: '凪' }, npcs: [] } });
  const cloud = { ok: true, stories: [{ id: ID.s1, title: '物語1', turnCount: 42, updatedAt: 5 }] };
  const a = mk(HOME, { ['chr6_slot_' + ID.s1]: bodyRaw }, cloud).story(row), b = mk(HOME_PREV, { ['chr6_slot_' + ID.s1]: bodyRaw }, cloud).story(row);
  A(same(a, b) && a.turns === 3 && a.refetch === undefined, 'story(): a row whose body is on the device is exactly as before');
  const c = mk(HOME, {}, cloud).story(row), c0 = mk(HOME_PREV, {}, cloud).story(row);
  A(c0.turns === 0 && c.turns === 42 && c.refetch === true && c.summary === 'クラウドに保存済み（開くと自動で取り込みます）' && c.cloud === undefined && c.meta === row && c.favorite === false, 'story(): row present, body absent, the cloud list has it: turns come from the cloud and the text says it is saved in the cloud (before: 0 turns): ' + JSON.stringify([c.turns, c.summary]));
  A(same(Object.assign({}, c, { turns: 0, summary: c0.summary, refetch: undefined }), Object.assign({}, c0, { refetch: undefined })), 'story(): nothing else of the row object differs');
  for (const [name, ls, f] of [['the cloud list is not loaded', {}, { ok: false, stories: [] }], ['the cloud list does not have the story', {}, { ok: true, stories: [{ id: ID.s2, turnCount: 9 }] }], ['kill v292DfixEVICT1Off', { v292DfixEVICT1Off: '1' }, cloud], ['fix757 is off', { v292Dfix757Off: '1' }, cloud]])
    A(same(mk(HOME, ls, f).story(row), c0), 'story(): ' + name + ' -> as before (0 turns)');
  A(/\(x\.cloud\|\|x\.refetch\)\?'☁ クラウド'/.test(HOME) && /\(f759Cloud\(x\)\|\|x\.refetch\)\?'開いてこの端末へ取り込む'/.test(HOME), 'home.html: the badge and the button of such a row say cloud / fetch'); }

console.log(fail ? ('FAILED ' + fail) : 'OK evict1keep'); process.exit(fail ? 1 : 0);
