// EVICT1 (default OFF; key v292DfixEVICT1On, kill v292DfixEVICT1Off): the device copy of a LIVE story that is proven identical to the server
// (same turns, same whole-content hash, same revision, sync marker CLEAN) is removed, and its live meta row is taken out without a tombstone.
// Synthetic data only. No network. The real KEY1 / fix569 / fix562 / STORE1b files are loaded into a vm sandbox with a fake localStorage.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fail = 0; const A = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } };
const FILES = ['v292DfixKEY1-story-key.js', 'v292Dfix569-gc-shadow.js', 'v292Dfix562-backup-inventory.js', 'v292DfixSTORE1b-device-free.js'];
const CUR = Object.fromEntries(FILES.map(f => [f, fs.readFileSync(path.join(root, f), 'utf8')]));
const sha = s => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const NOW = Date.now(), OLD = new Date(NOW - 30 * 86400000).toISOString();   /* fix562 checks the proof age with the real clock */
const ID = { a: 'smevict0001', b: 'smother0002', v: 'smvault0003', t: 'smtomb00004' };

// ---------- fake Storage (Object.keys / length / key(i) behave like the real one) ----------
function mkStorage(init) {
  const data = new Map(Object.entries(init || {})), log = { get: [], set: [], rem: [] }, hooks = {}, over = {};
  const methods = {
    getItem(k) { k = String(k); log.get.push(k); return data.has(k) ? data.get(k) : null; },
    setItem(k, v) { k = String(k); if (hooks.failSet && hooks.failSet(k)) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; } log.set.push(k); data.set(k, String(v)); },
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
  return { ls: px, data, log, hooks, dump: () => Object.fromEntries(data) };
}
// ---------- fake Web Locks (exclusive / shared, ifAvailable, query) ----------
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
// ---------- synthetic stories ----------
const CFG_ALLOW = ['authorNote', 'bannedPhrases', 'creepyMode', 'dialogueLevel', 'dramaLevel', 'engineMode', 'genrePresets', 'outLen', 'reactionLevel', 'toneKey', 'artPreset'];
const turnsOf = n => Array.from({ length: n }, (_, i) => ({ inputType: 'DO', playerText: '行動' + (i + 1), narrative: '本文' + (i + 1) + 'の場面。' }));
function bodyOf(n, extra) { return Object.assign({ cfg: { authorNote: 'メモ', provider: 'openrouter', orKey: '__proxy__', aiAvatar: true, _spiceT: 1 }, cast: { hero: { name: '凪' }, npcs: [{ name: '千代' }] }, scene: { loc: '港' }, turns: turnsOf(n), mode: 'x' }, extra || {}); }
const SIDE_A = id => ({ ['chr6_relations_' + id]: '{"千代":"友"}', ['v292Dfix77States_slot_' + id]: '{"千代":{"mokuteki":"x"}}', ['v292aiInstr_slot_' + id]: '指示' });
const stable = v => { if (v === undefined) return 'null'; if (v === null || typeof v !== 'object') return JSON.stringify(v); if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}'; };
// the whole-content projection (the same shape on both sides): title + hashed body + hashed side stores (+ memoryV1 when asked)
function projOf(id, title, body, side, mem) {
  const cfg = {}; for (const k of CFG_ALLOW) if (body.cfg && body.cfg[k] !== undefined) cfg[k] = body.cfg[k];
  const sc = { relations: JSON.parse(side['chr6_relations_' + id] || '{}'), states77: JSON.parse(side['v292Dfix77States_slot_' + id] || '{}'), aiInstr: side['v292aiInstr_slot_' + id] ?? null };
  if (mem !== undefined) sc.memoryV1 = mem;
  return { schema: 2, id, title, deleted: false, body: { cfg, cast: body.cast ?? null, scene: body.scene ?? null, turns: body.turns, mode: body.mode ?? null }, sidecar: sc, turnCount: body.turns.length };
}
function localProj(S, id, mem) { const d = S.data, body = JSON.parse(d.get('chr6_slot_' + id)); const side = {}; for (const k of Object.keys(SIDE_A(id))) if (d.has(k)) side[k] = d.get(k);
  const meta = JSON.parse(d.get('chr6_slots_meta')), row = meta.find(r => r && r.id === id && !r.deleted);
  return projOf(id, row ? String(row.name ?? '') : '', body, side, mem ? (d.has('v292Dmem1_slot_' + id) ? JSON.parse(d.get('v292Dmem1_slot_' + id)) : null) : undefined); }
function liveStory(id, name, n, opt) {
  opt = opt || {}; const body = bodyOf(n, opt.bodyExtra), side = SIDE_A(id), o = {};
  if (opt.cfg) Object.assign(body.cfg, opt.cfg);
  o['chr6_slot_' + id] = JSON.stringify(body); Object.assign(o, side);
  o['__gen_chr6_slot_' + id] = JSON.stringify([{ t: 1, turns: n - 1, data: 'old' }]);
  o['chr6_v292Dfix135_sum_slot_' + id] = 'あらすじ'; o['v292Dfix298_slot_' + id] = '{"gone":["x"]}';          // class c: device only
  o['chr6_v292Dfix104_dlg_slot_' + id] = '{"h":[1]}'; o['v292Dfix844On_slot_' + id] = '1';                        // derived cache / display flag
  o['chr6_snap_' + id + '_1700000000000'] = JSON.stringify({ slotId: id, parts: {} }); o['chr6_snapd_' + id + '_1700000000000_0'] = 'part';
  o['chr6_bk_guard_chr6_slot_' + id + '_1700000000001'] = '{"turns":[]}';
  const rec = projOf(id, name, body, side), hash = sha(stable(rec));
  o['v292Dfix402_f781g_' + id] = JSON.stringify({ v: 1, storyId: id, state: 'CLEAN', localGeneration: 3, lastConfirmed: { serverRev: 7, fingerprint: hash }, inFlightSave: null, updatedAt: 1 });
  const row = { id, name, key: 'chr6_slot_' + id, updatedAt: OLD, createdAt: OLD, lastOpenedAt: OLD };
  const server = { status: 200, j: { ok: true, id, editEpoch: 2, migration:'owned', originSupported:true, authority: 'canonical', locked: false, deleted: false, rev: 7, recordSchema: 2, serverHash: hash,
    record: { schema: 2, title: name, deleted: false, body: JSON.parse(JSON.stringify(rec.body)), sidecar: JSON.parse(JSON.stringify(rec.sidecar)) } } };
  return { keys: o, row, server, hash };
}
function fixture(mut) {
  const a = liveStory(ID.a, '物語A', 3), b = liveStory(ID.b, '物語B', 2), v = liveStory(ID.v, '隠した物語', 2), t = liveStory(ID.t, '', 2);
  const tomb = { id: ID.t, deleted: true, deletedAt: 5, deleteOpId: 'op1', title: '消した物語', serverTombstone: { at: 5, rev: 3 } };
  const init = Object.assign({}, a.keys, b.keys, v.keys, t.keys, { v292Dfix402_storyRevs: JSON.stringify({ [ID.a]: 7 }), chr6_active_slot: JSON.stringify(ID.b) });
  const meta = [b.row, a.row, v.row, tomb]; b.row.lastOpenedAt = new Date(NOW - 10 * 86400000).toISOString();
  const server = { [ID.a]: a.server, [ID.b]: b.server, [ID.v]: v.server };
  const F = { init, meta, server, a, b };
  if (mut) mut(F);
  F.init.chr6_slots_meta = JSON.stringify(F.meta);
  return F;
}
// ---------- sandbox with the real files ----------
function boot(src, F, lsKeys) {
  const S = mkStorage(Object.assign({}, F.init, lsKeys || {})), SS = mkStorage({}), L = mkLocks(), calls = { fetch: [], getstory: [], forbidden: [], refresh: 0 };
  const trap = name => new Proxy({}, { get(t, p) { if (typeof p === 'symbol' || p === 'then') return undefined; calls.forbidden.push(name + '.' + String(p)); return () => { throw new Error('forbidden ' + name + '.' + String(p)); }; } });
  const noop = () => 0;
  const win = { console: { log: noop, warn: noop, error: noop }, localStorage: S.ls, sessionStorage: SS.ls, Storage: function Storage() {}, setTimeout: noop, clearTimeout: noop, setInterval: noop,
    addEventListener: noop, removeEventListener: noop, JSON, Math, Date, Promise, Object, Array, RegExp, String, Number, Error, Uint8Array, TextEncoder, crypto: crypto.webcrypto,
    performance: { now: () => 0 }, navigator: { locks: L, onLine: true }, location: { search: '' },
    document: { currentScript:{dataset:{evkeep:F.oldHome?'':'2'}}, readyState: 'complete', hidden: false, addEventListener: noop, getElementById: () => null, createElement: () => ({ style: {}, appendChild: noop, addEventListener: noop }), head: { appendChild: noop }, body: {}, documentElement: {} },
    module: { exports: {} },
    __chronicleStoryLifecycle: { tombstoneBarrierReady: true },
    __v292Dfix889: { isHidden: id => id === ID.v, hiddenIds: () => [ID.v], canonState: () => 'ready' },
    __v292Dfix893: { active: true, serverMe:()=>S.data.get('v292DfixEVICT1On')==='1'?{status:'active',accountId:F.account||'acc1'}:null },
    __v292DfixCC2: { buildSchema2Record: noop },
    __v292Dfix757: { refresh() { calls.refresh++; return true; } },
    __v292Dfix587: trap('fix587'), __v292DfixDL2: trap('DL2'), __v292Dfix579: trap('fix579'), __v292Dfix602: trap('fix602') };
  // fix697: only the read ports and the read-only projection exist; any other port (putcanonical, deletecanonical, shadowRequest …) is recorded
  const f697 = { getStoryV2Once(id, cb) { calls.getstory.push(String(id)); const r = F.server[id]; Promise.resolve().then(() => cb(r === undefined ? { status: 404, j: { ok: false } } : JSON.parse(JSON.stringify(r)), null)); },
    projectionV2(id) { try { return localProj(S, String(id), F.memAsk === true); } catch (e) { return null; } }, canonicalString: stable, status: () => ({ storyId: null, inFlight: false }) };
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
    if (url === '/api/auth/me') return Promise.resolve({ ok: true, headers: { get: () => null }, json: () => Promise.resolve({ ok: true, accountId: F.account || 'acc1' }) });
    if (url === '/api/save' && op === 'vault2status') return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true, hasVault: false, unlocked: false }) });
    return Promise.reject(new Error('unexpected fetch')); };
  win.window = win; win.self = win; vm.createContext(win);
  for (const f of FILES) vm.runInContext(src[f], win, { filename: f });
  const api = win.module.exports, lc = api.lockCtx(L);
  // env / ctx for the pure functions (the same shape the browser wiring builds)
  const env = { vcUnlocked:()=>!!F.vaultOpen, ls: S.ls, ss: SS.ls, now: () => Date.now(), key1: win.__v292DfixKEY1, vault: win.__v292Dfix889, inv: win.__v292Dfix562, gate: win.__v292Dfix569, multi: true, zt1Models: ['m/primary'],
    saveBusy: () => false, otherTab: () => '0:0', iso2Foreign: () => false, evict: true,
    liveProof: (id, h, o) => Promise.resolve().then(() => sha(stable(localProj(S, id, !!(o && o.mem)))) === h ? null : 'content-differs') };
  const ops = [];
  const ctx = { who: () => { ops.push('me'); return Promise.resolve(F.account || 'acc1'); }, getStory: id => { ops.push('getstory'); calls.getstory.push(String(id)); const r = F.server[id]; return Promise.resolve(r === undefined ? { status: 404, j: { ok: false } } : JSON.parse(JSON.stringify(r))); },
    lockHeld: lc.lockHeld, lockInfo: lc.lockInfo, withOpenLock: lc.withOpenLock, withMatLock: lc.withMatLock };
  return { win, S, L, api, env, ctx, calls, ops, pub: win.__v292DfixSTORE1b };
}
const ON = { v292DfixEVICT1On: '1' };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const minus = (o, ks) => { const r = Object.assign({}, o); for (const k of ks) delete r[k]; return r; };
async function refuses(name, mut, id, code, opt) {
  const F = fixture(mut), X = boot(CUR, F, ON); if (opt && opt.env) opt.env(X.env, X); const before = X.S.dump();
  const r = await X.api.evictOne(id || ID.a, X.env, X.ctx);
  A(r.ok === false && r.code === code && r.keys === 0 && r.metaRemoved === false, name + ': code ' + r.code + ' (want ' + code + ')');
  A(same(before, X.S.dump()), name + ': nothing changed on the device');
  A(X.calls.forbidden.length === 0 && X.ops.every(o => o === 'me' || o === 'getstory'), name + ': only reads');
  return { r, X };
}

// ===== 1. key off / kill: the public entries answer 'off' and touch nothing =====
{ const F = fixture(), X = boot(CUR, F, {}); const before = X.S.dump();
  const r1 = await X.pub.evictOne(ID.a), r2 = await X.pub.evictDry();
  A(same(r1, { ok: false, code: 'off' }) && same(r2, { ok: false, code: 'off' }), 'key off: evictOne / evictDry return { ok:false, code:"off" }: ' + JSON.stringify([r1, r2]));
  A(same(before, X.S.dump()) && X.calls.fetch.length === 0 && X.calls.getstory.length === 0 && X.S.log.set.length === 0 && X.S.log.rem.length === 0, 'key off: no write, no removal, no network');
  A(X.win.__v292Dfix562.evict1Arm({ kind: 'EVICT1' }) === null, 'key off: fix562 does not arm an EVICT1 proof');
  const p = await X.api.evictOne(ID.a, Object.assign({}, X.env, { evict: false }), X.ctx); A(p.code === 'off' && same(before, X.S.dump()), 'pure evictOne without env.evict is off'); }
{ const F = fixture(), X = boot(CUR, F, { v292DfixEVICT1On: '1', v292DfixEVICT1Off: '1' }); const before = X.S.dump();
  const r = await X.pub.evictOne(ID.a); A(same(r, { ok: false, code: 'off' }) && same(before, X.S.dump()) && X.calls.fetch.length === 0, 'kill wins over the key');
  A(X.win.__v292Dfix562.evict1Arm({ kind: 'EVICT1' }) === null && X.api.evOnGet(k => X.S.data.get(k) ?? null) === false, 'kill: fix562 refuses to arm'); }
{ const F = fixture(), X = boot(CUR, F, { v292DfixEVICT1On: '1', v292DfixSTORE1Off: '1' });
  A(X.pub === undefined && X.win.__v292Dfix562.evict1Arm({ kind: 'EVICT1' }) === null, 'STORE1 kill: no entry at all, fix562 refuses to arm'); }

// ===== 2. stories that must be left alone =====
await refuses('tombstoned story', null, ID.t, 'tombstone');
await refuses('story not in the list', null, 'smnone00009', 'no-live-row');
await refuses('legacy id', null, 'a', 'id-shape');
await refuses('marker DIRTY_LOCAL', F => { const k = 'v292Dfix402_f781g_' + ID.a, m = JSON.parse(F.init[k]); m.state = 'DIRTY_LOCAL'; F.init[k] = JSON.stringify(m); }, ID.a, 'unsynced');
await refuses('marker DIVERGED', F => { const k = 'v292Dfix402_f781g_' + ID.a, m = JSON.parse(F.init[k]); m.state = 'DIVERGED'; F.init[k] = JSON.stringify(m); }, ID.a, 'unsynced');
await refuses('marker in flight', F => { const k = 'v292Dfix402_f781g_' + ID.a, m = JSON.parse(F.init[k]); m.inFlightSave = { generation: 3 }; F.init[k] = JSON.stringify(m); }, ID.a, 'in-flight');
await refuses('no marker', F => { delete F.init['v292Dfix402_f781g_' + ID.a]; }, ID.a, 'no-marker');
await refuses('marker without a confirmed revision', F => { const k = 'v292Dfix402_f781g_' + ID.a, m = JSON.parse(F.init[k]); m.lastConfirmed = null; F.init[k] = JSON.stringify(m); }, ID.a, 'marker-no-confirm');
await refuses('unsent journal', F => { F.init['v292Dfix402_f697p_' + ID.a] = '{"storyId":"' + ID.a + '"}'; }, ID.a, 'journal');
await refuses('unsent stash', F => { F.init['v292Dfix402_f911_' + ID.a] = '{}'; }, ID.a, 'stash');
await refuses('rescue copy', F => { F.init['v292Dfix945_rescue_' + ID.a] = '{}'; }, ID.a, 'rescue');
await refuses('delete plan', F => { F.init.v292Dfix587_pending = JSON.stringify([{ slotId: ID.a, sdTerminal: true, sdResolution: 'SERVER_TOMBSTONED_BY_DL2' }]); }, ID.a, 'delete-plan-open');
await refuses('active story', F => { F.init.chr6_active_slot = JSON.stringify(ID.a); }, ID.a, 'active-slot');
await refuses('opened 5 minutes ago', F => { F.a.row.lastOpenedAt = new Date(NOW - 5 * 60000).toISOString(); }, ID.a, 'recently-opened');
await refuses('favorite (device-only flag)', F => { F.a.row.favorite = true; }, ID.a, 'meta-favorite');
await refuses('two live rows', F => { F.meta.push(Object.assign({}, F.a.row)); }, ID.a, 'dup-live-row');
await refuses('live row and a tombstone', F => { F.meta.push({ id: ID.a, deleted: true, deleteOpId: 'x' }); }, ID.a, 'tombstone');
await refuses('the only row of the list', F => { F.meta = [F.a.row]; }, ID.a, 'meta-would-empty');
await refuses('another account stamp', null, ID.a, 'foreign', { env: e => { e.iso2Foreign = () => true; } });
await refuses('the page is saving this story', null, ID.a, 'in-flight', { env: e => { e.saveBusy = () => true; } });
await refuses('vault state unknown', null, ID.a, 'vault-state-unknown', { env: e => { e.vault = { isHidden: () => false, hiddenIds: () => [], canonState: () => 'loading' }; } });
await refuses('passcode session', F => { F.init['chr6_storysess_' + ID.a] = '1'; }, ID.a, 'passcode');
{ // Vault: refused before any value of that story is read, and the server is not asked
  const F = fixture(), X = boot(CUR, F, ON); X.S.log.get.length = 0; const before = X.S.dump();
  const r = await X.api.evictOne(ID.v, X.env, X.ctx), d = await X.api.evDry(X.env, X.ctx);
  A(r.code === 'vault' && r.keys === 0 && same(before, X.S.dump()), 'vault story: refused (' + r.code + ')');
  A(!X.S.log.get.some(k => k.indexOf(ID.v) >= 0), 'vault story: none of its keys is read: ' + X.S.log.get.filter(k => k.indexOf(ID.v) >= 0).join(','));
  A(X.calls.getstory.indexOf(ID.v) < 0 && d.skipped.vault === 1, 'vault story: the server is never asked for it; the dry run only counts it'); }

// ===== 3. the server must agree exactly =====
await refuses('server has more turns', F => { F.server[ID.a].j.record.body.turns.push({ inputType: 'DO', playerText: 'x', narrative: 'y' }); }, ID.a, 'server-body-ahead');
await refuses('device has more turns', F => { F.server[ID.a].j.record.body.turns.pop(); }, ID.a, 'server-body-behind');
await refuses('a turn differs', F => { F.server[ID.a].j.record.body.turns[1].narrative = '別の本文'; }, ID.a, 'content-mismatch');
await refuses('a side store differs (whole-content hash)', F => { F.init['chr6_relations_' + ID.a] = '{"千代":"敵"}'; }, ID.a, 'hash-mismatch');
await refuses('hash cannot be computed', null, ID.a, 'hash-unproven', { env: e => { e.liveProof = undefined; } });
await refuses('server revision moved on', F => { F.server[ID.a].j.rev = 8; }, ID.a, 'server-rev-ahead');
await refuses('server hash changed', F => { F.server[ID.a].j.serverHash = 'f'.repeat(64); }, ID.a, 'server-hash-changed');
await refuses('server row deleted', F => { F.server[ID.a].j.deleted = true; }, ID.a, 'server-deleted');
await refuses('server row is a shadow', F => { F.server[ID.a].j.authority = 'shadow'; }, ID.a, 'server-authority');
await refuses('server row locked', F => { F.server[ID.a].j.locked = true; }, ID.a, 'server-locked');
await refuses('server row is schema 1 (cannot be re-fetched on open)', F => { F.server[ID.a].j.recordSchema = 1; }, ID.a, 'server-schema');
await refuses('server has no body', F => { F.server[ID.a].j.record.body.turns = []; }, ID.a, 'server-body-not-held');
await refuses('server 404', F => { delete F.server[ID.a]; }, ID.a, 'server-404');
await refuses('another id answered', F => { F.server[ID.a].j.id = ID.b; }, ID.a, 'server-id-mismatch');
await refuses('scenario stamp with an unknown field', F => { const b = JSON.parse(F.init['chr6_slot_' + ID.a]); b.origin = { scenarioId: 'sc1', scenarioRev: 2, extra: 1 }; F.init['chr6_slot_' + ID.a] = JSON.stringify(b); }, ID.a, 'local-only-origin');
await refuses('device-only model choice', F => { const b = JSON.parse(F.init['chr6_slot_' + ID.a]); b.cfg.orModel = 'm/other'; F.init['chr6_slot_' + ID.a] = JSON.stringify(b); }, ID.a, 'local-only-cfg:orModel');
await refuses('unknown top-level field', F => { const b = JSON.parse(F.init['chr6_slot_' + ID.a]); b.extra = 1; F.init['chr6_slot_' + ID.a] = JSON.stringify(b); }, ID.a, 'local-only-top');
await refuses('account changes during the run', null, ID.a, 'principal-changed', { env: (e, X) => { let n = 0; X.ctx.who = () => { X.ops.push('me'); return Promise.resolve(++n > 1 ? 'acc2' : 'acc1'); }; } });
{ // a tab has the story open / is about to open it
  const F = fixture(), X = boot(CUR, F, ON); X.L.held.push({ name: 'chronicle:story-open:' + ID.a, mode: 'shared' }); const before = X.S.dump();
  const r = await X.api.evictOne(ID.a, X.env, X.ctx); A(r.code === 'open-in-tab' && same(before, X.S.dump()), 'open in a tab: refused (' + r.code + ')'); }
{ const F = fixture(), X = boot(CUR, F, ON); const before = X.S.dump(); const gs = X.ctx.getStory;
  X.ctx.getStory = id => { X.L.pending.push({ name: 'chronicle:story-open:' + id, mode: 'shared' }); return gs(id); };
  const r = await X.api.evictOne(ID.a, X.env, X.ctx); A(r.code === 'open-in-tab' && same(before, X.S.dump()), 'a tab starts waiting for the story during the run: refused (' + r.code + ')'); }
{ const F = fixture(), X = boot(CUR, F, ON); const before = X.S.dump(); let seq = 0; X.env.otherTab = () => '0:' + seq; const gs = X.ctx.getStory; X.ctx.getStory = id => { seq++; return gs(id); };
  const r = await X.api.evictOne(ID.a, X.env, X.ctx); A(r.code === 'other-tab-write' && same(before, X.S.dump()), 'another tab wrote during the run: refused (' + r.code + ')'); }
{ const F = fixture(), X = boot(CUR, F, ON); const gs = X.ctx.getStory; X.ctx.getStory = id => { X.S.data.set('chr6_relations_' + id, X.S.data.get('chr6_relations_' + id) + ' '); return gs(id); };
  const r = await X.api.evictOne(ID.a, X.env, X.ctx); A((r.code === 'value-changed' || r.code === 'hash-mismatch') && r.keys === 0 && X.S.data.has('chr6_slot_' + ID.a), 'a key changes after the plan: refused (' + r.code + ')'); }

for (const [tag,mutation,why] of [
  ['old Home',F=>{F.oldHome=true},'off'],['missing owner',F=>{F.foreign=ID.a},'foreign'],
  ['recovery',F=>{F.recovery=ID.a},'recovery-pending'],['unlocked vault',F=>{F.vaultOpen=true},'vault'],
  ...['editEpoch','rev','serverHash','editPending','deleted','locked'].map(k=>['final '+k,F=>{F.beforeFinal=j=>{j[k]=k==='editEpoch'||k==='rev'?j[k]+1:k==='serverHash'?'c'.repeat(64):true}},'server-changed'])
]) await refuses(tag,mutation,ID.a,why);
// ===== 4. the pass case: exactly the proven keys go, the live row goes, no tombstone, nothing else moves =====
{ const F = fixture(), X = boot(CUR, F, ON); const before = X.S.dump(), metaBefore = JSON.parse(before.chr6_slots_meta);
  const r = await X.api.evictOne(ID.a, X.env, X.ctx), after = X.S.dump();
  const gone = ['chr6_slot_' + ID.a, 'chr6_relations_' + ID.a, 'v292Dfix77States_slot_' + ID.a, 'v292aiInstr_slot_' + ID.a, 'v292Dfix402_f781g_' + ID.a];
  A(r.ok === true && r.code === 'evicted' && r.id === ID.a && r.metaRemoved === true && r.keys === gone.length, 'pass: ' + JSON.stringify(r));
  A(r.chars === gone.reduce((n, k) => n + k.length + before[k].length, 0), 'pass: chars = the removed keys and values');
  A(gone.every(k => !(k in after)), 'pass: only body, hashed side stores and marker are gone');
  const kept = ['__gen_chr6_slot_' + ID.a, 'chr6_v292Dfix135_sum_slot_' + ID.a, 'v292Dfix298_slot_' + ID.a, 'chr6_v292Dfix104_dlg_slot_' + ID.a, 'v292Dfix844On_slot_' + ID.a, 'chr6_snap_' + ID.a + '_1700000000000', 'chr6_snapd_' + ID.a + '_1700000000000_0', 'chr6_bk_guard_chr6_slot_' + ID.a + '_1700000000001'];
  A(kept.every(k => after[k] === before[k]) && r.keptKeys === 5 && r.snapshotsKept === 2 && r.backupKept === 1, 'pass: device-only stores, flags, snapshots and backups stay: ' + JSON.stringify([r.keptKeys, r.snapshotsKept, r.backupKept]));
  const keepK = 'v292Dfix402_evkeep_' + ID.a, keep = JSON.parse(after[keepK] || 'null');   // stage 2: the small record of what a re-fetch cannot bring back (createdAt / origin)
  A(same(minus(before, gone.concat('chr6_slots_meta')), minus(after, ['chr6_slots_meta', keepK])), 'pass: every other key of the device is byte-identical (other stories included)');
  A(keep && Object.keys(keep).sort().join() === 'acct,at,cfg,chars,createdAt,hash,origin,rev,sid,v' && keep.v === 2 && keep.acct === 'acc1' && keep.sid === ID.a && keep.rev === 7 && keep.hash === F.a.hash && keep.chars === r.chars && keep.createdAt === OLD && keep.origin === null && same(keep.cfg, { aiAvatar: true }) && after[keepK].length <= 400 && r.keep === true,
    'pass: the keep record (v2) has exactly v / at / acct / sid / rev / hash / chars / createdAt / origin / cfg (whitelisted cfg only; no key, provider, text or title): ' + after[keepK]);
  A(!/メモ|openrouter|__proxy__|本文|凪|物語A|_spiceT|provider|orKey/.test(after[keepK]), 'pass: no secret-capable setting, text, name or title in the keep record');
  A(after.chr6_slots_meta === JSON.stringify(metaBefore.filter(x => x.id !== ID.a)), 'pass: the meta is the old meta minus that one row, byte for byte');
  A(!JSON.parse(after.chr6_slots_meta).some(x => x.id === ID.a) && after.chr6_slots_meta.indexOf(ID.a) < 0, 'pass: no row and no tombstone of that story is left in the meta');
  A(X.calls.forbidden.length === 0 && X.ops.every(o => o === 'me' || o === 'getstory') && X.ops.filter(o => o === 'getstory').length === 1, 'pass: the only server calls are /auth/me and one getstory (no delete plan, tombstone, DL2, put/delete op): ' + X.ops.join(',') + ' ' + X.calls.forbidden.join(','));
  A(X.S.log.set.join() === keepK + ',chr6_slots_meta' && X.S.log.rem.sort().join() === gone.slice().sort().join(), 'pass: the only writes are the keep record (before any removal) and the meta, the only removals are the proven keys: ' + X.S.log.set.join());
  A(X.L.held.length === 0, 'pass: both locks are released');
  const again = await X.api.evictOne(ID.a, X.env, X.ctx); A(again.code === 'no-live-row' && same(after, X.S.dump()), 'pass: a second call finds nothing to do (' + again.code + ')');
  A(X.win.__v292Dfix562.deletePolicy({ key: 'chr6_slot_' + ID.b, intent: 'device-evict' }).allow === false, 'pass: the proof is disarmed afterwards'); }
{ // The gate refuses the second key. Restore the first key under the same locks.
  const F = fixture(), X = boot(CUR, F, ON); let n = 0; const G = X.env.gate, order = [];
  X.env.gate = { tryDeleteExact(q) { order.push(q.key); if (++n === 2) return { ok: false, deleted: false, code: 'protected' }; return G.tryDeleteExact(q); } };
  const r = await X.api.evictOne(ID.a, X.env, X.ctx), after = X.S.dump();
  A(order[0] === 'chr6_slot_' + ID.a && r.ok === false && r.code === 'gate-refused' && r.keys === 0 && r.chars === 0 && order.length === 2 && r.metaRemoved === false, 'stop in the middle: body first, then stop: ' + JSON.stringify(r));
  A(Object.entries(F.init).every(([k,v])=>after[k]===v), 'stop in the middle: all original data and the marker are restored, no tombstone');
  A(X.win.__v292Dfix562.deletePolicy({ key: 'chr6_relations_' + ID.a, intent: 'device-evict' }).allow === false, 'stop in the middle: the proof is disarmed'); }
{ // A failed meta write must leave the full original story available.
  const F = fixture(), X = boot(CUR, F, ON); X.S.hooks.failSet = k => k === 'chr6_slots_meta';
  const r = await X.api.evictOne(ID.a, X.env, X.ctx);
  A(r.ok === false && r.code === 'meta-not-removed' && r.metaRemoved === false && r.metaWhy === 'meta-write-failed' && r.keys === 0 && r.chars === 0 && Object.entries(F.init).every(([k,v])=>X.S.data.get(k)===v) && X.S.data.get('chr6_slots_meta') === F.init.chr6_slots_meta, 'meta write fails: reported, row unchanged: ' + JSON.stringify(r)); }
await refuses('meta is not in the plain JSON.stringify form (other rows could change)', null, ID.a, 'meta-not-canonical', { env: (e, X) => { X.S.data.set('chr6_slots_meta', JSON.stringify(JSON.parse(X.S.data.get('chr6_slots_meta')), null, 1)); } });
{ // memoryV1: removed only when the server holds it and the hash (with the device value) matched
  const mut = F => { F.memAsk = true; F.init['v292Dmem1_slot_' + ID.a] = '{"m":1}'; const s = F.server[ID.a].j; s.record.sidecar.memoryV1 = { m: 1 };
    const h = sha(stable(Object.assign(projOf(ID.a, '物語A', JSON.parse(F.init['chr6_slot_' + ID.a]), SIDE_A(ID.a), { m: 1 })))); s.serverHash = h;
    const k = 'v292Dfix402_f781g_' + ID.a, m = JSON.parse(F.init[k]); m.lastConfirmed.fingerprint = h; F.init[k] = JSON.stringify(m); };
  const X = boot(CUR, fixture(mut), ON), r = await X.api.evictOne(ID.a, X.env, X.ctx);
  A(r.ok && r.keys === 6 && X.S.data.has('__gen_chr6_slot_'+ID.a) && !X.S.data.has('v292Dmem1_slot_' + ID.a), 'memoryV1 held by the server and matched: removed with the rest: ' + JSON.stringify(r));
  const X2 = boot(CUR, fixture(F => { F.init['v292Dmem1_slot_' + ID.a] = '{"m":1}'; }), ON), r2 = await X2.api.evictOne(ID.a, X2.env, X2.ctx);
  A(!r2.ok && r2.code==='server-incompatible' && r2.keys===0 && X2.S.data.has('chr6_slot_'+ID.a) && X2.S.data.get('v292Dmem1_slot_'+ID.a)==='{"m":1}', 'memoryV1 only on the device protects the entire copy'); }
{ // scenario stamp: lost only with the explicit extra key
  const mut = F => { const b = JSON.parse(F.init['chr6_slot_' + ID.a]); b.origin = { scenarioId: 'sc1', scenarioRev: 2 }; F.init['chr6_slot_' + ID.a] = JSON.stringify(b); };
  const X = boot(CUR, fixture(mut), ON); X.env.evOrigin = true; const r = await X.api.evictOne(ID.a, X.env, X.ctx); A(r.ok === true, 'scenario stamp with v292DfixEVICT1OriginOk: allowed (' + r.code + ')'); }

{ // ★r1c: the two-field scenario stamp is not part of the schema-2 server record; it is allowed to go (same rule as ORIGIN1 for deleted stories)
  const mut = F => { const b = JSON.parse(F.init['chr6_slot_' + ID.a]); b.origin = { scenarioId: 'sc1', scenarioRev: 2 }; F.init['chr6_slot_' + ID.a] = JSON.stringify(b); };
  const X = boot(CUR, fixture(mut), ON); const r = await X.api.evictOne(ID.a, X.env, X.ctx); A(r.ok === true && r.code === 'evicted', 'two-field scenario stamp only on the device: allowed (' + r.code + ')'); }

// ===== 5. the permission never passes without the armed proof =====
{ const F = fixture(), X = boot(CUR, F, ON), I = X.win.__v292Dfix562, G = X.win.__v292Dfix569, kb = 'chr6_slot_' + ID.b, vb = X.S.data.get(kb);
  const p0 = I.deletePolicy({ key: kb, value: vb, intent: 'device-evict' });
  A(p0.allow === false && p0.code === 'device-evict-requires-proof' && p0.evictWhy === 'proof-not-armed', 'no proof: refused: ' + JSON.stringify([p0.allow, p0.code, p0.evictWhy]));
  const good = id => ({ v: 1, kind: 'EVICT1', runId: 'r1', storyId: id, accountId: 'acc1', accountIdAfter: 'acc1', serverRev: 7, serverDeleted: false, serverLocked: false, authority: 'canonical', recordSchema: 2, serverBodyHeld: true,
    issuedAt: Date.now(), contentMatched: true, localTurns: 2, serverTurns: 2, hashMatched: true, serverHash: 'a'.repeat(64), markerClean: true, markerRev: 7, markerHash: 'a'.repeat(64),
    keys: [{ key: 'chr6_slot_' + id, bytes: X.S.data.get('chr6_slot_' + id).length, hash: I._hash(X.S.data.get('chr6_slot_' + id)), value: X.S.data.get('chr6_slot_' + id) }] });
  A(I.deletePolicy({ key: kb, value: vb, intent: 'device-evict', evict1Proof: good(ID.b) }).allow === false, 'a proof object that was never armed: refused');
  const g0 = G.tryDeleteExact({ key: kb, expectedBytes: vb.length, intent: 'device-evict', path: 'x' }); A(g0.ok !== true && X.S.data.get(kb) === vb, 'fix569 without an armed proof: nothing is removed (' + g0.code + ')');
  const armed = I.evict1Arm(good(ID.b)); A(!!armed && I.deletePolicy({ key: kb, value: vb, intent: 'device-evict', evict1Proof: armed }).code === 'device-evict-verified', 'armed proof for the exact key and value: allowed');
  A(I.deletePolicy({ key: 'chr6_slot_' + ID.a, value: X.S.data.get('chr6_slot_' + ID.a), intent: 'device-evict', evict1Proof: armed }).evictWhy === 'key-not-story', 'armed proof: another story is refused');
  A(I.deletePolicy({ key: 'chr6_relations_' + ID.b, intent: 'device-evict', evict1Proof: armed }).evictWhy === 'key-not-in-proof', 'armed proof: a key outside the proof is refused');
  A(I.deletePolicy({ key: kb, value: vb + ' ', intent: 'device-evict', evict1Proof: armed }).evictWhy === 'value-changed', 'armed proof: a changed value is refused');
  A(I.deletePolicy({ key: kb, value: vb, intent: 'device-free', store1Proof: armed }).allow === false && I.deletePolicy({ key: kb, value: vb, intent: 'device-discard', discard1Proof: armed }).allow === false && I.deletePolicy({ key: kb, value: vb, intent: 'reclaim' }).allow === false, 'armed EVICT1 proof does not open any other intent');
  I.evict1Disarm(); A(I.deletePolicy({ key: kb, value: vb, intent: 'device-evict', evict1Proof: armed }).allow === false, 'after disarm: refused');
  const bad = (name, ch, why) => { const p = good(ID.b); ch(p); const a = I.evict1Arm(p), r = I.deletePolicy({ key: kb, value: vb, intent: 'device-evict', evict1Proof: a }); I.evict1Disarm(); A(r.allow === false && r.evictWhy === why, 'proof ' + name + ': ' + r.evictWhy); };
  bad('server row deleted', p => { p.serverDeleted = true; }, 'proof-server-not-live'); bad('shadow authority', p => { p.authority = 'shadow'; }, 'proof-authority'); bad('locked', p => { p.serverLocked = true; }, 'proof-locked');
  bad('schema 1', p => { p.recordSchema = 1; }, 'proof-schema'); bad('turn counts differ', p => { p.serverTurns = 3; }, 'proof-content-not-matched'); bad('hash not matched', p => { p.hashMatched = false; }, 'proof-hash-not-matched');
  bad('marker revision differs', p => { p.markerRev = 6; }, 'proof-marker');
  /* ★r6e STALE1: an older copy (server rev ahead of the CLEAN marker, local content = the marker's hash) */
  const stale = p => { p.stale = true; p.markerHashMatched = true; p.serverRev = 9; p.markerRev = 7; p.markerHash = 'b'.repeat(64); p.contentMatched = false; p.hashMatched = false; p.serverTurns = 3; };
  { const p = good(ID.b); stale(p); const a = I.evict1Arm(p), r = I.deletePolicy({ key: kb, value: vb, intent: 'device-evict', evict1Proof: a }); I.evict1Disarm(); A(r.allow === true && r.code === 'device-evict-verified', 'stale proof (server newer, local = marker hash): allowed: ' + r.evictWhy); }
  bad('stale, server not newer', p => { stale(p); p.serverRev = 7; }, 'proof-marker'); bad('stale, server older', p => { stale(p); p.serverRev = 6; }, 'proof-marker');
  bad('stale, local not proven equal to the marker', p => { stale(p); p.markerHashMatched = false; }, 'proof-hash-not-matched'); bad('stale, marker not clean', p => { stale(p); p.markerClean = false; }, 'proof-marker');
  bad('stale, marker hash missing', p => { stale(p); p.markerHash = 'x'; }, 'proof-hash-not-matched'); bad('stale, no server body', p => { stale(p); p.serverTurns = 0; }, 'proof-server-body-not-held');
  bad('stale, server row deleted', p => { stale(p); p.serverDeleted = true; }, 'proof-server-not-live'); bad('stale, schema 1', p => { stale(p); p.recordSchema = 1; }, 'proof-schema');
  bad('not stale but marker hash matched only', p => { p.markerHashMatched = true; p.hashMatched = false; }, 'proof-hash-not-matched');
  { X.S.data.set('v292DfixEVSTALE1Off', '1'); const p = good(ID.b); stale(p); const a = I.evict1Arm(p), r = I.deletePolicy({ key: kb, value: vb, intent: 'device-evict', evict1Proof: a }); I.evict1Disarm(); X.S.data.delete('v292DfixEVSTALE1Off');
    A(r.allow === false && r.evictWhy === 'proof-stale-off', 'stale kill: the stale form is refused: ' + r.evictWhy); } bad('account changed', p => { p.accountIdAfter = 'acc2'; }, 'proof-account'); bad('stale', p => { p.issuedAt = Date.now() - 130000; }, 'proof-stale');
  { const p = good(ID.t), a = I.evict1Arm(p), r = I.deletePolicy({ key: 'chr6_slot_' + ID.t, value: X.S.data.get('chr6_slot_' + ID.t), intent: 'device-evict', evict1Proof: a }); I.evict1Disarm(); A(r.allow === false && r.evictWhy === 'meta-not-live-only', 'proof for a tombstoned story: ' + r.evictWhy); }
  { const kj = 'v292Dfix402_f697p_' + ID.b; X.S.data.set(kj, '{}'); const p = good(ID.b); p.keys.push({ key: kj, bytes: 2, hash: I._hash('{}'), value: '{}' }); const a = I.evict1Arm(p), r = I.deletePolicy({ key: kj, value: '{}', intent: 'device-evict', evict1Proof: a }); I.evict1Disarm(); A(r.evictWhy === 'key-kind-not-allowed', 'unsent journal key is never allowed: ' + r.evictWhy); }
  { const ks = 'chr6_snap_' + ID.b + '_1700000000000', vs = X.S.data.get(ks), p = good(ID.b); p.keys.push({ key: ks, bytes: vs.length, hash: I._hash(vs), value: vs }); const a = I.evict1Arm(p);
    A(I.deletePolicy({ key: ks, value: vs, intent: 'device-evict', evict1Proof: a }).evictWhy === 'key-kind-not-allowed' && G.tryDeleteExact({ key: ks, intent: 'device-evict' }).ok !== true && X.S.data.has(ks), 'snapshot key is never allowed (policy and gate)'); I.evict1Disarm(); } }

// ===== 6. dry run: numbers and reason codes only =====
{ const F = fixture(F => { for (let i = 0; i < 8; i++) { const id = 'smextra' + String(i).padStart(4, '0'), s = liveStory(id, '追加' + i, 2); Object.assign(F.init, s.keys); F.meta.push(s.row); F.server[id] = s.server; } }), X = boot(CUR, F, ON); const before = X.S.dump();
  const d = await X.api.evDry(X.env, X.ctx), txt = JSON.stringify(d);
  A(d.candidates === 11 && d.skipped.vault === 1 && d.skipped['active-slot'] === 1 && d.localPass === 9 && d.asked === 6 && d.capped === 3 && d.eligible.stories === 6, 'dry run: counts ' + txt);
  A(d.eligible.keys === 30 && d.eligible.chars > 0 && d.eligible.keptKeys === 30 && d.eligible.snapshots === 12 && d.eligible.snapshotChars > 0, 'dry run: key, kept and snapshot numbers');
  A(!/sm[a-z]+\d{4}|物語|追加|本文/.test(txt), 'dry run: no id, title or text in the result');
  const d2 = await X.api.evDry(X.env, X.ctx, { skip: 6, max: 20 }); A(d2.asked === 3 && d2.capped === 0 && d2.eligible.stories === 3, 'dry run: skip / max look at the rest: ' + JSON.stringify([d2.asked, d2.capped, d2.eligible.stories]));
  A(same(before, X.S.dump()) && X.S.log.set.length === 0 && X.S.log.rem.length === 0 && X.calls.forbidden.length === 0, 'dry run: nothing written or removed'); }

// ===== 7. the public entry with the key on (real hash path: projectionV2 → canonicalString → SHA-256) =====
{ const F = fixture(), X = boot(CUR, F, ON);
  const d = await X.pub.evictDry(); A(d.ok === true && d.code === 'dry' && d.eligible.stories === 1 && d.skipped.vault === 1 && d.skipped['active-slot'] === 1, 'public dry run: ' + JSON.stringify(d));
  const r = await X.pub.evictOne(ID.a);
  A(r.ok === true && r.code === 'evicted' && r.id === ID.a && r.keys === 5 && r.metaRemoved === true && r.listRefreshed === true && X.calls.refresh === 1, 'public evictOne: ' + JSON.stringify(r));
  A(X.calls.fetch.every(c => c === 'GET /api/auth/me' || c === 'POST /api/save vault2status') && X.calls.forbidden.length === 0 && X.calls.getstory.every(i => i === ID.a), 'public: only /auth/me, vault2status and getstory of that story: ' + [...new Set(X.calls.fetch)].join(' | '));
  const log = JSON.parse(X.S.data.get('v292DfixSTORE1Log') || '{"runs":[]}').runs.filter(x => x.kind === 'evict');
  A(log.length === 1 && log[0].code === 'evicted' && log[0].keys === 5 && JSON.stringify(log).indexOf(ID.a) < 0 && !/物語/.test(JSON.stringify(log)), 'public: the record has counts and the code only (no id, no title)');
  const X2 = boot(CUR, fixture(F => { F.init['chr6_relations_' + ID.a] = '{"千代":"敵"}'; }), ON), r2 = await X2.pub.evictOne(ID.a);
  A(r2.ok === false && r2.code === 'hash-mismatch' && X2.S.data.has('chr6_slot_' + ID.a) && X2.calls.refresh === 0, 'public: a differing side store stops at the real hash (' + r2.code + ')'); }

// ===== 8. key off = the previous files: same answers, same device state (deleted-story path and policy) =====
{ const prev = {}; for (const f of FILES) prev[f] = execSync('git show 2a7d2f8:' + f, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 27 });
  const mut = F => { const s = F.server[ID.t] = JSON.parse(JSON.stringify(liveStory(ID.t, '', 2).server)); s.j.deleted = true; s.j.rev = 3; s.j.record.deleted = true;
    const k = 'v292Dfix402_f781g_' + ID.t, m = JSON.parse(F.init[k]); m.lastConfirmed = { serverRev: 3, fingerprint: 'b'.repeat(64) }; F.init[k] = JSON.stringify(m); };
  const run = async src => { const X = boot(src, fixture(mut), {}); delete X.env.evict; delete X.env.liveProof;
    const pol = ['device-free', 'device-discard', 'reclaim', 'lifecycle-delete', 'purge-full', 'snapshot-discard'].map(it => { const p = X.win.__v292Dfix562.deletePolicy({ key: 'chr6_slot_' + ID.a, intent: it }); return [it, p.allow, p.code]; });
    const sv = await X.api.survey(X.env, X.ctx), live = await X.api.freeOne(ID.a, X.env, X.ctx), fr = await X.api.freeOne(ID.t, X.env, X.ctx);
    return { pol, sv: JSON.stringify(sv).replace(/"at":\d+/, '"at":0'), live: JSON.stringify(live), fr: JSON.stringify(fr).replace(/s1b-\d+-\d+/g, 'run'), dump: X.S.dump(), ops: X.ops.join(','), pubKeys: Object.keys(X.pub).filter(k => !/^evict/.test(k) && k !== 'census' && !/^archive/.test(k) && k !== 'restoreCheck' && k !== 'restoreProof').sort().join(',') }; };   // census: CENSUS1 (read-only aggregate, 20261202); archive*: ARCHIVE1 checks (read-only, 20261202)
  const a = await run(prev), b = await run(CUR);
  A(JSON.parse(b.fr).ok === true && JSON.parse(b.live).code === 'live-row', 'previous behaviour harness ran: deleted story freed, live story refused (' + b.fr.slice(0, 60) + ')');
  A(same(a.pol, b.pol) && a.sv === b.sv && a.live === b.live && a.fr === b.fr && a.ops === b.ops, 'key off: deletePolicy, survey and freeOne answer exactly as the previous files');
  A(same(a.dump, b.dump), 'key off: the device ends in the same state as with the previous files');
  A(a.pubKeys.split(',').concat('qaFits','canRetainOnInstall','restoreOnInstall').sort().join(',') === b.pubKeys, 'key off: the same public entries plus the bounded free-space probe and Home installation gates');
  const X = boot(CUR, fixture(), {}), I = X.win.__v292Dfix562; A(I.deletePolicy({ key: 'chr6_slot_' + ID.a, intent: 'device-evict' }).allow === false && X.win.__v292Dfix569.tryDeleteExact({ key: 'chr6_slot_' + ID.a, intent: 'device-evict' }).ok !== true && X.S.data.has('chr6_slot_' + ID.a), 'key off: the new intent is always refused'); }

console.log(fail ? ('FAILED ' + fail) : 'OK evict1'); process.exit(fail ? 1 : 0);
