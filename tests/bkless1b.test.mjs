import { part, historyContract } from './helpers/story-reopen.mjs';
// BKLESS1B (BKLESS1 stage B, GPT #127-ZQ: synthetic tests GO, real deletion HOLD): old device backups (fix228 generations without h,
// fix490 guard / saveto backups) are counted as "covered" only when the V2 hash the device computes for that backup equals a cloud hash
// (listhistory serverHash / the CLEAN marker fingerprint) and nothing outside the schema2 record would be lost. In node, synthetic data only.
// The real fix743 (buildSchema2Record), fix697 (projectionV2From / canonicalString / contentHashV2), KEY1, fix569, fix562 and BKLESS1B run in a
// vm sandbox with a fake localStorage that records every read / write / remove; listhistory is a fake answering rows whose serverHash is computed
// with the Worker's own serializer (extracted from a Worker copy when one is available: env BKB_WORKER_FILE, else an independent re-implementation).
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fail = 0, n = 0; const A = (c, m, d) => { n++; if (!c) { fail++; console.log('FAIL', m, d === undefined ? '' : JSON.stringify(d).slice(0, 400)); } };
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const SRC_SHIP = rd('v292DfixBKLESS1B-old.js');   // PRUNE1 (Owner ruling 2026-12-03 20:17): the shipped source prunes; the stage-B / B2 tests below run with the prune constant off
if (SRC_SHIP.split('var BKB_PRUNE_GO = true;').length !== 2) throw new Error('BKB_PRUNE_GO = true not found exactly once');
const SRC = SRC_SHIP.replace('var BKB_PRUNE_GO = true;', 'var BKB_PRUNE_GO = false;');
if (SRC.split('var BKB_DELETE_GO = false;').length !== 2) throw new Error('BKB_DELETE_GO = false not found exactly once');
const SRC_DEL = SRC.replace('var BKB_DELETE_GO = false;', 'var BKB_DELETE_GO = true;');
const SRC_VAULT = SRC.replace('var BKB_VAULT_GO = false;', 'var BKB_VAULT_GO = true;');
if (SRC.split('var BKB2_GO = false;').length !== 2) throw new Error('BKB2_GO = false not found exactly once');
const SRC_B2 = SRC.replace('var BKB2_GO = false;', 'var BKB2_GO = true;');   // B2 (GPT #127-ZR): tests patch the shipped constant
const FILES = ['v292DfixKEY1-story-key.js', 'v292Dfix569-gc-shadow.js', 'v292Dfix562-backup-inventory.js', 'v292Dfix743-cc2-client.js', 'v292Dfix697-shadow-story-commit.js'];
const sha = s => crypto.createHash('sha256').update(String(s), 'utf8').digest('hex');
const flush = async () => { for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r)); };

// ---------- the Worker's serializer (content_hash domain) ----------
function extract(src, name) {   // the declaration of `name` (function / async function / const) with balanced braces, skipping strings and comments
  const m = new RegExp('^(?:async )?function ' + name + '\\(|^const ' + name + '\\b', 'm').exec(src); if (!m) throw new Error('not found in Worker: ' + name);
  let i = m.index, depth = 0, seen = false;
  for (; i < src.length; i++) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { i = src.indexOf('\n', i); continue; }
    if (c === '/' && d === '*') { i = src.indexOf('*/', i) + 1; continue; }
    if (c === '"' || c === "'" || c === '`') { const q = c; for (i++; i < src.length && src[i] !== q; i++) if (src[i] === '\\') i++; continue; }
    if (c === '{' || c === '(' || c === '[') { depth++; seen = true; }
    else if (c === '}' || c === ')' || c === ']') { depth--; if (seen && depth === 0 && (src.startsWith('function', m.index) || src.startsWith('async', m.index)) && c === '}') return src.slice(m.index, i + 1); }
    else if (c === ';' && depth === 0 && seen) return src.slice(m.index, i + 1);
  }
  throw new Error('unbalanced: ' + name);
}
const WNAMES = ['chrStableStringify', 'chrStorySnippet', 'CHR_CANONICAL_CFG_ALLOW', 'chrCanonicalStoryCfg', 'CHR_S2_FIELDS', 'CHR_S2_FIELD_NAMES', 'CHR_S2_OPTIONAL_NAMES', 'CHR_S2_REQUIRED_NAMES',
  'chrIsPlainObject', 'chrValidateSchema2Sidecar', 'CHR_AV2_RESERVED_KEYS', 'chrAv2IsPlain', 'chrAv2State', 'chrAv2CanonSchema', 'chrAv2CanonPrep', 'chrAv2CanonBindings', 'chrCanonicalStoryContentV2', 'chrCanonicalStoryStringV2'];
const WFILE = process.env.BKB_WORKER_FILE || '';
let workerStr = null;
if (WFILE && fs.existsSync(WFILE)) {
  const ws = fs.readFileSync(WFILE, 'utf8');
  const code = part(ws,'const CHR_ORIGIN_ID_RE =','function chrCanonicalStoryOrigin(')+extract(ws,'chrCanonicalStoryOrigin')+'\n'+WNAMES.map(nm => extract(ws, nm)).join('\n') + '\n;({ str: chrCanonicalStoryStringV2 });';
  workerStr = vm.runInNewContext(code, { Object, Array, JSON, String, Set }).str;
}
// independent re-implementation (the documented contract: stable stringify of { schema 2, id, title, deleted, body{cfg allowlist, cast, scene, turns, mode}, sidecar, turnCount, snippet })
const ALLOW = ['authorNote', 'bannedPhrases', 'creepyMode', 'dialogueLevel', 'dramaLevel', 'engineMode', 'genrePresets', 'outLen', 'reactionLevel', 'toneKey', 'artPreset'];
const stable = v => { if (v === undefined) return 'null'; if (v === null || typeof v !== 'object') return JSON.stringify(v); if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}'; };
const indepStr = (id, r) => { const b0 = r.body || {}, turns = Array.isArray(b0.turns) ? b0.turns : [];
  const cfg = (b0.cfg && typeof b0.cfg === 'object' && !Array.isArray(b0.cfg)) ? Object.fromEntries(ALLOW.filter(k => b0.cfg[k] !== undefined).map(k => [k, b0.cfg[k]])) : null;
  const b = { cfg, cast: b0.cast === undefined ? null : b0.cast, scene: b0.scene === undefined ? null : b0.scene, turns, mode: b0.mode === undefined ? null : b0.mode };
  if (b0.origin) b.origin=b0.origin; const last = turns.length ? (turns[turns.length - 1] || {}) : null, snippet = last ? String(last.narrative || last.text || last.n || '').slice(0, 200) : '';
  return stable({ schema: 2, id: String(id), title: r.title == null ? '' : String(r.title), deleted: r.deleted === true, body: b, sidecar: r.sidecar, turnCount: turns.length, snippet }); };
const serverHash = (id, rec) => { const s1 = indepStr(id, rec); if (workerStr) { const s2 = workerStr(id, rec); if (s2 !== s1) throw new Error('independent serializer != Worker serializer'); } return sha(s1); };

// ---------- synthetic story ----------
const SID = 'sbkbunit01', SID2 = 'sbkbunit02', ACCT = 'acc_unit_bkb', NOW = Date.now();
const SLOT = 'chr6_slot_' + SID, GEN = '__gen_chr6_slot_' + SID, MK = 'v292Dfix402_f781g_' + SID;
const LINES = ['潮の匂いが路地の奥まで届いていた。', '千代は帳場の灯りを少しだけ絞った。', '遠くで汽笛が二度鳴り、犬が吠えた。', '凪は懐の手紙を確かめ、歩き出した。'];
const bodyOf = (turns, extra) => JSON.stringify(Object.assign({ cfg: { authorNote: '港町の一夜。', toneKey: 'calm', artStyle: 'anime', orKey: 'k-synthetic', zzUnknown: 'same' },
  cast: { hero: { name: '凪' }, npcs: [{ name: '千代' }] }, scene: { loc: '波止場' }, mode: 'x',
  turns: Array.from({ length: turns }, (_, i) => ({ inputType: 'DO', playerText: '行動' + (i + 1), narrative: '第' + (i + 1) + '場。' + LINES[i % LINES.length] })) }, extra || {}));
const SIDE = { ['chr6_relations_' + SID]: JSON.stringify({ 千代: '知人' }), ['chr6_char_states_' + SID]: JSON.stringify({ 千代: { hp: 3 } }), ['v292Dfix307Roster_slot_' + SID]: JSON.stringify([{ name: '千代', status: 'alive' }]) };
const META = JSON.stringify([{ id: SID, name: '港町の物語', key: SLOT }, { id: SID2, name: '別の物語', key: 'chr6_slot_' + SID2 }]);
const CUR = bodyOf(8);
const V = { gA: bodyOf(6), gB: bodyOf(5, { mode: 'y' }), bk1: bodyOf(7), bk2: bodyOf(7, { longmem: { a: 1 } }), bk3: bodyOf(6, { cfg: { authorNote: '港町の一夜。', toneKey: 'calm', zzUnknown: 'OLD' } }), sv1: CUR };
const K = { bk1: 'chr6_bk_guard_' + SID + '_' + (NOW - 7200e3), bk2: 'chr6_bk_saveto_chr6_slot_' + SID + '_' + (NOW - 7100e3), bk3: 'chr6_bk_guard_' + SID + '_' + (NOW - 7000e3), sv1: 'chr6_bk_saveto_' + SID + '_' + (NOW - 6900e3) };
const genArr = () => JSON.stringify([{ t: NOW - 5000e3, turns: 6, data: V.gA }, { t: NOW - 5100e3, turns: 5, data: V.gB }, { t: NOW - 5200e3, turns: 4, data: bodyOf(4), h: 'c'.repeat(64) }]);
function baseLs(extra) {
  return Object.assign({ chr6_slots_meta: META, [SLOT]: CUR, [GEN]: genArr(), [K.bk1]: V.bk1, [K.bk2]: V.bk2, [K.bk3]: V.bk3, [K.sv1]: V.sv1,
    ['chr6_slot_' + SID2]: bodyOf(2), ['chr6_bk_cloudsync_' + NOW]: 'not-a-story-backup', ['chr6_bk_guard_chr6_' + NOW]: 'legacy-default' }, SIDE, extra || {});
}

function world(o) {
  o = o || {};
  const data = new Map(Object.entries(baseLs(o.ls)).filter(([, v]) => v !== undefined));
  const log = { reads: [], writes: [] };
  const Proto = function () {};
  Proto.prototype.getItem = function (k) { k = String(k); log.reads.push(k); return data.has(k) ? data.get(k) : null; };
  Proto.prototype.setItem = function (k, v) { if (o.failSet && String(k) === o.failSet) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; } log.writes.push('set:' + k); data.set(String(k), String(v)); };
  Proto.prototype.removeItem = function (k) { log.writes.push('rem:' + k); data.delete(String(k)); };
  Proto.prototype.key = function (i) { const a = [...data.keys()]; return i < a.length ? a[i] : null; };
  Proto.prototype.clear = function () { data.clear(); };
  const ls = new Proxy(new Proto(), { get(t, p) { if (p === 'length') return data.size; if (p in Proto.prototype) return t[p]; return data.has(p) ? data.get(p) : undefined; },
    ownKeys() { return [...data.keys()]; }, getOwnPropertyDescriptor(t, p) { return data.has(p) ? { value: data.get(p), enumerable: true, configurable: true, writable: true } : undefined; } });
  const me = o.me === null ? null : Object.assign({ accountId: ACCT, status: 'active', entitlement: 'owner' }, o.me || {});
  const timers = [];
  const w = { localStorage: ls, Storage: Proto, sessionStorage: { getItem: k => (o.ss && o.ss[k]) || null, setItem() {}, removeItem() {} },
    console: { log() {}, warn() {}, error() {}, info() {} }, Date, JSON, Math, Promise, Object, Array, String, Number, Uint8Array, TextEncoder, crypto: globalThis.crypto,
    setTimeout: (f, ms) => { timers.push({ f, ms }); if (ms != null && ms < 5000) setTimeout(f, 0); return timers.length; }, clearTimeout() {}, setInterval() { return 0; }, clearInterval() {},
    location: { pathname: o.home ? '/home.html' : '/unit', search: o.search || '', href: 'https://x.pages.dev/unit' }, document: { readyState: 'complete', addEventListener() {}, hidden: false, getElementById: () => null, createElement() { throw new Error('no script injection in unit test'); } },
    navigator: { locks: { query: () => Promise.resolve({ held: o.held || [], pending: [] }) } }, addEventListener() {},
    fetch: () => { throw new Error('no fetch in unit test'); } };
  w.window = w; w.self = w;
  w.__v292Dfix893 = { serverMe: () => me, active: true };
  w.__chronicleStoryLifecycle = { tombstoneBarrierReady: true };
  w.__v292Dfix889 = o.no889 ? undefined : { isHidden: id => !!(o.hidden && o.hidden.includes(id)), hiddenIds: () => (o.hidden || []) };
  if (o.vaultUi) w.__v292Dvault2Ui = { status: () => o.vaultUi };
  if (o.uni) w.__v292DfixVAULTUNI1 = o.uni;
  if (o.v2) {   // PRUNE1 r3 (L2): a Vault v2 hidden story = VAULTUNI1 'vault' + VAULTGATE2 openWhy '' while unlocked (fix889 does not list it)
    w.__v292DfixVAULTUNI1 = { on: () => true, del: id => (o.v2.includes(id) ? 'vault' : 'ok') };
    w.__v292DfixVAULTGATE2 = o.noGate2 ? undefined : { openWhy: id => (o.v2.includes(id) ? ((o.vaultUi && o.vaultUi.unlocked) ? '' : 'V2_LOCKED') : 'NOT_HIDDEN') }; }
  vm.createContext(w);
  for (const f of FILES) vm.runInContext(rd(f), w, { filename: f });
  // the cloud: listhistory answers; rows carry the Worker-domain hash of each server version
  const hist = { calls: 0, ids: [] };
  const W = w.__v292Dfix697;
  // B2: getstory (the cloud's current version) and putdevold are fakes too; putdevold hashes the sent record with the Worker-domain serializer
  const cur = { calls: 0 }, puts = [];
  W.getStoryV2Once = (id, cb) => { cur.calls++; const r = typeof o.cur === 'function' ? o.cur(id) : (o.cur || { status: 200, j: { ok: true, id, authority: 'canonical', deleted: false, rev: 9, recordSchema: 2, serverHash: HS.sv1, record: CURREC() } });
    Promise.resolve().then(() => { r === 'neterr' ? cb(null, 'NETWORK_FAILED') : cb(r, null); }); };
  W.putDevOldOnce = (body, cb) => { puts.push(JSON.parse(JSON.stringify(body))); const r = o.put ? o.put(body, data) : { status: 500, j: { ok: false } };
    Promise.resolve().then(() => { if (o.duringPut) o.duringPut(data); r === 'neterr' ? cb(null, 'NETWORK_FAILED') : cb(r, null); }); };
  // PRUNE1 r3 (M2): listshadow (id + locked only) answered by a fake; 'fail' = read failed
  const lsh = { calls: 0 };
  W.listShadowBasisOnce = cb => { lsh.calls++; const r = o.lsRows === undefined ? [{ id: SID, locked: false, deleted: false }, { id: SID2, locked: false, deleted: false }] : o.lsRows;
    Promise.resolve().then(() => { if (o.duringList) o.duringList(data); r === 'fail' ? cb(null, 'LIST_FAIL') : cb(r, null); }); };
  W.historyReadOnce = (op, id, args, cb) => { hist.calls++; hist.ids.push(id); const r = typeof o.cloud === 'function' ? o.cloud(id, data) : (o.cloud || { status: 200, j: { ok: true, id, history: (o.rows || ROWS()).map((h, i) => ({ kind: 'last', rev: i + 1, savedAt: NOW - i, turnCount: 1, size: 10, serverHash: h })) } });
    Promise.resolve().then(() => { if (o.duringCloud) o.duringCloud(data); r === 'neterr' ? cb(null, 'NETWORK_FAILED') : cb(r, null); }); };
  vm.runInContext(o.src || SRC, w, { filename: 'v292DfixBKLESS1B-old.js' });
  return { w, data, log, hist, cur, puts, timers, lsh, B: w.__v292DfixBKLESS1B, I: w.__v292Dfix562, G: w.__v292Dfix569, W, CC2: w.__v292DfixCC2, me };
}
// server versions = what the client would send for that body (real fix743 builder over the live side keys) hashed by the Worker serializer
function recordFor(bodyRaw, ls) { const X = world({ ls }); const g = k => (k === SLOT ? bodyRaw : (X.data.has(k) ? X.data.get(k) : null)); const b = X.CC2.buildSchema2Record({ nativeGet: g }, SID); if (!b.record) throw new Error('builder hold ' + JSON.stringify(b.hold)); return b.record; }
const HS = {}; for (const k of Object.keys(V)) HS[k] = serverHash(SID, recordFor(V[k]));
let curRec0 = null; function CURREC() { if (!curRec0) curRec0 = recordFor(CUR); return JSON.parse(JSON.stringify(curRec0)); }
const ROWS = () => [HS.gA, HS.bk1, HS.bk2, HS.bk3, HS.sv1];   // gB is not in the cloud
const clean = fp => JSON.stringify({ v: 1, storyId: SID, state: 'CLEAN', localGeneration: 2, lastConfirmed: { serverRev: 9, fingerprint: fp }, inFlightSave: null });
const run = async X => { let got = null; const ret = await X.B.dryRun(s => { got = s; }, { gapMs: 0 }); A(ret === got, 'dryRun: promise value == callback value'); return got; };
const noSecrets = (s, label) => { const t = JSON.stringify(s); A(!t.includes(SID) && !Object.values(HS).some(h => t.includes(h)) && !t.includes('chr6_') && !t.includes('港町'), 'counts only (no id / hash / key / title): ' + label, t.slice(0, 300)); };

// ---------- 0. device hash == Worker hash ----------
{ const X = world();
  const ch = await new Promise(res => X.W.contentHashV2(SID, h => res(h)));
  const bh = await X.B._t.backupHashes(SID, CUR);
  const srv = serverHash(SID, recordFor(CUR));
  const rawScenario=JSON.stringify({...JSON.parse(CUR),origin:{scenarioId:'sc-lighthouse',scenarioRev:7,synced:1}})
  const rec=recordFor(rawScenario),origin=rec.body.origin,hs=await X.B._t.backupHashes(SID,rawScenario)
  A(origin?.scenarioId==='sc-lighthouse'&&origin.scenarioRev===7&&!('synced' in origin)&&
    hs.hs?.[0]===serverHash(SID,rec)&&hs.hs[0]!==srv,'Scenario origin affects the backup hash without exposing the local synced marker');
  A(typeof ch === 'string' && ch === srv && bh.hs && bh.hs[0] === srv, 'device V2 hash of the current body (fix697 contentHashV2 and BKLESS1B backupHashes via projectionV2From) == Worker-domain hash' + (workerStr ? ' (Worker serializer extracted)' : ' (independent serializer; no Worker copy)'), { ch, bh, srv });
  const pv = X.W.projectionV2(SID), pf = X.W.projectionV2From(SID, k => X.data.has(k) ? X.data.get(k) : null);
  A(JSON.stringify(pv) === JSON.stringify(pf) && X.W.projectionV2From(SID) === null, 'fix697: projectionV2(id) == projectionV2From(id, live getter); no getter -> null');
  const bA = await X.B._t.backupHashes(SID, V.gA); A(bA.hs[0] === HS.gA && bA.hs[0] !== srv, 'a backup body read as the slot hashes to its own server version (and not to the current one)');
  A(bA.hs.length === 2, 'two variants (without / with memoryV1 from the device) on a page without fix793', bA.hs.length); }
if (!workerStr) console.log('NOTE bkless1b: no Worker copy (set BKB_WORKER_FILE); compared against the independent serializer only');

// ---------- 1. dry-run: covered vs kept, nothing written ----------
{ const X = world({ ls: { [MK]: clean(HS.sv1) }, rows: [HS.gA, HS.bk1, HS.bk2, HS.bk3] });   // sv1 (= current) is proven only by the CLEAN marker
  X.log.writes.length = 0;
  const s = await run(X);
  A(s && s.on === true && s.covered === 3 && s.byKind.gen === 1 && s.byKind.guard === 1 && s.byKind.saveto === 1, 'covered: gen gA (history row), guard bk1 (history row), saveto sv1 (CLEAN marker fingerprint)', s);
  A(s.coveredChars === V.gA.length + K.bk1.length + V.bk1.length + K.sv1.length + V.sv1.length, 'coveredChars = generation data + backup key + value', s.coveredChars);
  A(s.kept['not-in-cloud'] === 1 && s.kept['loss-extra-top'] === 1 && s.kept['loss-cfg-differs'] === 1 && s.kept['gen-tagged'] === 1 && s.kept['id-shape'] === 1, 'kept: gB not in cloud, bk2 extra top-level field, bk3 unknown cfg key differs, generation with h (BKLESS1), legacy id', s.kept);
  A(X.log.writes.length === 0, 'dry-run writes / removes nothing', X.log.writes);
  A(X.data.has(K.bk1) && X.data.get(GEN) === genArr(), 'all backups unchanged');
  A(X.hist.calls === 1 && X.hist.ids[0] === SID, 'one listhistory for the one story that has old backups (none for the story without)', X.hist);
  noSecrets(s, 'dryRun'); noSecrets(X.B.last(), 'last()'); noSecrets(X.B.status(), 'status()');
  const ln = X.B.line(s); A(/クラウドと同じと確かめられた古い控え: 3 件・約 \d+K 字（まだ消していません）/.test(ln) && !ln.includes(SID), 'census line', ln); }
{ const X = world(); const s = await run(X);
  A(s.covered === 3 && s.byKind.saveto === 1 && s.kept['loss-extra-top'] === 1 && s.kept['not-in-cloud'] === 1, 'without the marker: the backup equal to the current body is covered by its history row', s); }
{ const X = world({ rows: [HS.gA, HS.bk1, HS.sv1] }); const s = await run(X); A(s.covered === 3, 'history rows alone', s); }

// ---------- 2. not covered ----------
async function none(label, o, why, opt) {
  const X = world(o); X.log.reads.length = 0; const s = await run(X);
  A(s && s.on === true && s.covered === 0 && (!why || s.kept[why] >= 1) && X.log.writes.length === 0, 'not covered: ' + label + (why ? ' (' + why + ')' : ''), s);
  if (opt && opt.noRead) A(!X.log.reads.some(k => k === K.bk1 || k === GEN || k === SLOT), 'no backup / body value read: ' + label, X.log.reads.filter(k => k.startsWith('chr6_bk') || k.startsWith('__gen') || k.startsWith('chr6_slot')));
  if (opt && opt.noCloud) A(X.hist.calls === 0, 'no listhistory: ' + label, X.hist.calls);
  return { X, s };
}
await none('side keys changed since the backups (hash mismatch)', { ls: { ['chr6_relations_' + SID]: JSON.stringify({ 千代: '敵' }) } }, 'not-in-cloud');
await none('cloud has none of these hashes', { rows: ['d'.repeat(64)] }, 'not-in-cloud');
await none('main slot missing (backups are the only local copy)', { ls: { [SLOT]: undefined } }, 'body-missing', { noCloud: true });
await none('main slot unreadable', { ls: { [SLOT]: '{broken' } }, 'body-unreadable', { noCloud: true });
await none('main slot shorter than a backup', { ls: { [SLOT]: bodyOf(6) } }, 'body-behind', { noCloud: true });
await none('story deleted (tombstone row)', { ls: { chr6_slots_meta: JSON.stringify([{ id: SID, deleted: true, deletedAt: new Date().toISOString() }]) } }, 'not-live', { noRead: true, noCloud: true });
await none('no meta row', { ls: { chr6_slots_meta: '[]' } }, 'not-live', { noRead: true, noCloud: true });
await none('Vault hidden (default: skipped)', { hidden: [SID] }, 'vault-skipped', { noRead: true, noCloud: true });
await none('Vault hidden, flag set but Vault locked', { hidden: [SID], ls: { v292DfixBKLESS1BVault: '1' }, vaultUi: { hasVault: true, unlocked: false } }, 'vault-skipped', { noRead: true, noCloud: true });
await none('Vault hidden, unlocked but no flag', { hidden: [SID], vaultUi: { hasVault: true, unlocked: true } }, 'vault-skipped', { noRead: true, noCloud: true });
await none('Vault state unknown (fix889 missing)', { no889: true }, 'vault-unavailable', { noRead: true, noCloud: true });
await none('Vault cache lists it', { ls: { chr6_vault_hidden: JSON.stringify({ hidden: [SID] }) } }, 'vault-skipped', { noRead: true, noCloud: true });
await none('passcode story', { ss: { ['chr6_storysess_' + SID]: 'tok' } }, 'passcode', { noRead: true, noCloud: true });
await none('cloud: story not found / deleted on the server (404)', { cloud: { status: 404, j: { ok: false } } }, 'cloud-not-found');
await none('cloud: network error', { cloud: 'neterr' }, 'cloud-unavailable');
await none('cloud: 404 even with a CLEAN marker', { ls: { [MK]: clean(HS.sv1) }, cloud: { status: 404, j: { ok: false } } }, 'cloud-not-found');
await none('backup of another story (fingerprint)', { ls: { [K.bk1]: bodyOf(7, { storyId: SID2 }), [GEN]: '[]', [K.sv1]: undefined } }, 'owner-foreign');
{ const { s } = await none('generations unreadable', { ls: { [GEN]: '{bad', [K.bk1]: undefined, [K.sv1]: undefined } }, 'gen-unreadable'); }
{ const X = world({ ls: { [MK]: clean(HS.sv1) }, cloud: 'neterr' }); const s = await run(X);
  A(s.covered === 1 && s.byKind.saveto === 1 && s.kept['not-in-cloud-partial'] >= 1, 'network error with a CLEAN marker: only the marker version counts; the rest are kept (partial)', s); }
// the Vault path (r1b, review medium 1): only when unlocked AND the shipped constant BKB_VAULT_GO (a localStorage key alone never opens it)
{ const X = world({ hidden: [SID], ls: { v292DfixBKLESS1BVault: '1' }, vaultUi: { hasVault: true, unlocked: true } }); const s = await run(X);
  A(s.vaultPath !== true && X.hist.calls === 0, 'r1b: the localStorage flag alone does not open the Vault path (unlocked, shipped constant false)', s); }
{ const X = world({ src: SRC_VAULT, v2: [SID], vaultUi: { hasVault: true, unlocked: true } }); const s = await run(X);
  A(s.covered === 3 && s.vaultPath === true && s.vaultStories === 1 && X.hist.calls === 1, 'Vault path (unlocked + BKB_VAULT_GO): hidden story matched on device', s); noSecrets(s, 'Vault path'); }
{ const X = world({ src: SRC_DEL }); const armed = X.I.bkless1bArm({ v: 1, kind: 'BKLESS1B', storyId: SID, key: K.bk1, bytes: 1, fnv: 'x', hash: HS.bk1, covered: true, accountId: ACCT, armedAt: Date.now() });
  const X2 = world({}); const armed2 = X2.I.bkless1bArm({ v: 1, kind: 'BKLESS1B', storyId: SID, key: K.bk1, bytes: 1, fnv: 'x', hash: HS.bk1, covered: true, accountId: ACCT, armedAt: Date.now() });
  A(!!armed && armed2 === null, 'r1b (review low 2): fix562 arms only when BKLESS1B deleteOn() is true (shipped BKB_DELETE_GO=false -> null)', { a: !!armed, b: armed2 }); X.I.bkless1bDisarm(); }
// off / kill / account
async function off(label, o, why) { const X = world(o); X.log.reads.length = 0; const s = await run(X);
  A(s && s.on === false && s.why === why && X.hist.calls === 0 && X.log.writes.length === 0 && !X.log.reads.some(k => k.startsWith('chr6_bk') || k.startsWith('__gen')), 'off: ' + label + ' (' + why + ')', s); }
await off('own kill', { ls: { v292DfixBKLESS1BOff: '1' } }, 'kill');
await off('BKLESS1 kill', { ls: { v292DfixBKLESS1Off: '1' } }, 'kill-bkless1');
await off('non-owner', { me: { entitlement: 'member' } }, 'not-owner');
await off('no account', { me: null }, 'no-account');
await off('account not active', { me: { status: 'pending' } }, 'no-account');
{ const X = world({ src: SRC.replace('var BKB_FOLLOW_OWNER_GO = true;', 'var BKB_FOLLOW_OWNER_GO = false;') }); const s = await run(X); A(s.on === false && s.why === 'not-enabled', 'stage closed without the BKLESS1 test key', s);
  const X2 = world({ src: SRC.replace('var BKB_FOLLOW_OWNER_GO = true;', 'var BKB_FOLLOW_OWNER_GO = false;'), ls: { v292DfixBKLESS1On: '1' } }); const s2 = await run(X2); A(s2.on === true && s2.covered >= 1, 'stage closed + BKLESS1 test key = on', s2); }

// ---------- 3. deletion path ----------
{ const X = world(); const r = await X.B.releaseCovered(null, { gapMs: 0 });
  A(r && r.code === 'off' && r.why === 'delete-hold' && X.log.writes.length === 0 && X.hist.calls === 0, 'shipped: releaseCovered does nothing (BKB_DELETE_GO = false)', r);
  A(X.B.status().deleteGo === false, 'status: deleteGo false'); }
async function release(o) { const X = world(Object.assign({ src: SRC_DEL }, o)); X.log.writes.length = 0; const r = await X.B.releaseCovered(null, { gapMs: 0 }); return { X, r }; }
{ const { X, r } = await release({ ls: { [MK]: clean(HS.sv1) }, rows: [HS.gA, HS.bk1] });
  const g = JSON.parse(X.data.get(GEN));
  // PRUNE1 r3 (L3): fix562 accepts a non-B2 proof only when its hash is the CLEAN marker fingerprint -> bk1 (proven by a listhistory row only) is refused
  A(r && r.released === 2 && r.refused['policy-proof-not-clean'] === 1 && X.data.get(K.bk1) === V.bk1 && !X.data.has(K.sv1) && X.data.has(K.bk2) && X.data.has(K.bk3), 'on (tests): deletes the saveto backup proven by the CLEAN marker; the guard backup proven only by listhistory is refused by fix562 (proof-not-clean); kept ones stay', { r, keys: [...X.data.keys()].filter(k => k.startsWith('chr6_bk')) });
  A(g.length === 2 && g[0].data === V.gB && g[1].h === 'c'.repeat(64), 'on (tests): the covered generation entry is removed from the same __gen_ array; the uncovered and the h-tagged entries stay in order', g.map(x => x.turns));
  A(X.log.writes.filter(w => w.startsWith('rem:')).join() === 'rem:' + K.sv1 && X.log.writes.filter(w => w.startsWith('set:')).every(w => w === 'set:' + GEN), 'on (tests): removes only the marker-proven backup key (through the gate) and rewrites only the __gen_ key', X.log.writes);
  const gl = X.G.gateLog().filter(e => e.intent === 'bkless1b-release'); A(gl.length === 1 && gl.every(e => e.code === 'deleted' && e.scoped === true && e.path === 'BKLESS1B' && e.key === K.sv1), 'the backup deletion went through the fix569 scoped gate with intent bkless1b-release (the refused one never reached the gate)', gl);
  A(X.data.get(SLOT) === CUR && X.data.has('chr6_relations_' + SID), 'main slot and side keys untouched'); }
{ // raw changed between the survey and the delete -> refused, nothing deleted
  const { X, r } = await release({ rows: [HS.bk1], ls: { [GEN]: '[]', [K.sv1]: undefined }, duringCloud: d => { d.set(K.bk1, d.get(K.bk1) + ' '); } });
  A(r && r.released === 0 && r.refused.changed === 1 && X.data.has(K.bk1) && !X.log.writes.some(w => w.startsWith('rem:')), 'raw re-read right before deleting: changed -> refused, kept', r); }
{ const { X, r } = await release({ rows: [HS.bk1], ls: { [GEN]: '[]', [K.sv1]: undefined }, held: [{ name: 'chronicle:story-open:' + SID }] });
  A(r && r.released === 0 && r.refused['open-elsewhere'] === 1 && X.data.has(K.bk1), 'story open in another tab -> refused', r); }
{ const { X, r } = await release({ rows: [HS.bk1], ls: { [GEN]: '[]', [K.sv1]: undefined, v292DfixBKLESS1BOff: '1' } });
  A(r && r.code === 'off' && X.data.has(K.bk1) && X.log.writes.length === 0, 'kill beats the delete switch', r); }

// ---------- 4. fix562 'bkless1b-release' permission ----------
function attempt(o, opt) {
  opt = opt || {}; const X = world(Object.assign({ src: SRC_DEL }, o, { ls: Object.assign({ [MK]: clean(HS.bk1) }, (o && o.ls) || {}) })); const key = opt.key || K.bk1, v = X.data.get(key);   // PRUNE1 r3 (L3): the proof hash is the CLEAN marker fingerprint
  const p = Object.assign({ v: 1, kind: 'BKLESS1B', storyId: SID, key, bytes: v == null ? 0 : v.length, fnv: X.I._a1Fnv(v || ''), hash: HS.bk1, covered: true, accountId: ACCT, armedAt: Date.now() }, opt.p || {});
  const armed = X.I.bkless1bArm(p);
  try { const pol = X.I.deletePolicy({ key, value: opt.polValue != null ? opt.polValue : v, intent: opt.intent || 'bkless1b-release', bkless1bProof: armed });
    const rr = X.G.tryDeleteExact({ key, expectedBytes: v == null ? 0 : v.length, expectedHash: X.I._a1Fnv(v || ''), intent: opt.intent || 'bkless1b-release', path: 'unit' });
    return { allow: pol.allow, code: pol.code, why: pol.bkless1bWhy, gate: rr && rr.code, gone: !X.data.has(key), armed: !!armed };
  } finally { X.I.bkless1bDisarm(); } }
{ const r = attempt(); A(r.allow && r.gate === 'deleted' && r.gone, 'fix562/fix569: armed proof for the guard backup (new key shape) -> allowed, deleted', r); }
{ const r = attempt({}, { key: K.bk2 }); A(r.allow && r.gate === 'deleted' && r.gone, 'fix562/fix569: old key shape (chr6_bk_saveto_chr6_slot_<id>_<ts>) accepted', r); }
for (const [label, o, opt, why] of [
  ['proof expired', {}, { p: { armedAt: Date.now() - 61000 } }, 'proof-expired'],
  ['another account', {}, { p: { accountId: 'acc_other' } }, 'proof-account'],
  ['not covered', {}, { p: { covered: false } }, 'proof-not-covered'],
  ['hash not hex64', {}, { p: { hash: 'zz' } }, 'proof-not-covered'],
  ['another story id', {}, { p: { storyId: SID2 } }, 'key-not-in-proof'],
  ['a generation key', {}, { key: GEN }, 'key-not-in-proof'],
  ['the main slot', {}, { key: SLOT }, 'key-not-in-proof'],
  ['story not live', { ls: { chr6_slots_meta: JSON.stringify([{ id: SID, deleted: true }]) } }, {}, 'not-live-story'],
  ['main slot missing', { ls: { [SLOT]: undefined } }, {}, 'story-body-missing'],
  ['value changed (policy)', {}, { polValue: 'changed' }, 'value-changed'] ]) {
  const r = attempt(o, opt); A(!r.allow && r.why === why && (why === 'value-changed' || !r.gone), 'fix562 refuses: ' + label + ' (' + why + ')', r); }
// PRUNE1 r3 (L3): a non-B2 proof needs the CLEAN marker fingerprint == proof.hash
for (const [label, mk] of [['no marker', undefined], ['marker fingerprint differs', clean(HS.sv1)], ['marker DIRTY', JSON.stringify({ v: 1, storyId: SID, state: 'DIRTY_LOCAL', lastConfirmed: { serverRev: 9, fingerprint: HS.bk1 }, inFlightSave: null })],
  ['save in flight', JSON.stringify({ v: 1, storyId: SID, state: 'CLEAN', lastConfirmed: { serverRev: 9, fingerprint: HS.bk1 }, inFlightSave: { generation: 3 } })], ['marker of another story', JSON.stringify({ v: 1, storyId: SID2, state: 'CLEAN', lastConfirmed: { serverRev: 9, fingerprint: HS.bk1 }, inFlightSave: null })], ['marker unreadable', '{bad']]) {
  const r = attempt({ ls: { [MK]: mk } }); A(!r.allow && r.why === 'proof-not-clean' && !r.gone, 'fix562 refuses: ' + label + ' (proof-not-clean)', r); }
{ const r = attempt({ src: SRC_B2, ls: { [MK]: undefined, v292DfixBKLESS1B2Only: SID } }, { p: { b2: true } }); A(r.allow && r.gate === 'deleted' && r.gone, 'fix562: a B2 proof (b2:true, read back from the cloud) does not need the CLEAN marker', r); }
for (const k of ['v292DfixBKLESS1BOff', 'v292DfixBKLESS1Off']) { const r = attempt({ ls: { [k]: '1' } }); A(!r.armed && !r.allow && !r.gone, 'fix562: kill ' + k + ' -> arm refused, nothing deleted', r); }
{ const r = attempt({}, { intent: 'archive-move' }); A(!r.allow && r.code === 'archive-move-requires-proof' && !r.gone, 'other intent (archive-move) unaffected by a BKLESS1B proof', r); }
{ const X = world(); const v = X.data.get(K.bk1); const rr = X.G.tryDeleteExact({ key: K.bk1, expectedBytes: v.length, expectedHash: X.I._a1Fnv(v), intent: 'bkless1b-release', path: 'unit' });
  A(rr.code === 'policy-unavailable' && X.data.has(K.bk1), 'gate: no armed proof -> policy-unavailable, kept', rr); }

// ---------- 5. HOME auto run (quiet, once, after the delay) ----------
{ const X = world({ home: true, ls: { v292DfixBKLESS1BDelayMs: '5', [MK]: clean(HS.sv1) } });
  let seen = null; X.B.onSummary(s => { seen = s; });
  for (let i = 0; i < 300 && !seen; i++) await new Promise(z => setTimeout(z, 10));
  A(seen && seen.on === true && seen.covered >= 1 && X.hist.calls === 1 && X.log.writes.length === 0, 'HOME: one automatic dry-run after the delay; summary published to onSummary; nothing written', seen);
  A(X.timers.some(t => t.ms === 5), 'HOME: delay from v292DfixBKLESS1BDelayMs'); }
{ const X = world({ home: false }); await flush(); A(X.hist.calls === 0 && X.B.last() === null, 'not HOME: no automatic run'); }

// ---------- 7. B2 (GPT #127-ZR): deposit old backups not in the cloud as kind 'devold', then release ----------
// a fake server for putdevold: hashes the sent record with the Worker-domain serializer, refuses a deviceHash that differs, answers dup for a
// known hash, refuses a 6th devold, appends the row; listhistory answers its rows (so a read-back sees what putdevold wrote)
function mkSrv(hashes) {
  const S = { rows: hashes.map((h, i) => ({ kind: 'last', rev: i + 1, savedAt: NOW - i, turnCount: 1, size: 10, serverHash: h })) };
  S.put = body => { const h = serverHash(body.id, body.record);
    if (body.deviceHash !== h) return { status: 409, j: { ok: false, errorCode: 'devold-hash-mismatch', serverHash: h } };
    const ex = S.rows.find(r => r.kind === 'devold' && r.serverHash === h); if (ex) return { status: 200, j: { ok: true, dup: true, kind: ex.kind, rev: ex.rev, serverHash: h } };   /* Worker v46.63: dup only against devold rows */
    const dv = S.rows.filter(r => r.kind === 'devold'); if (dv.length >= 5) return { status: 409, j: { ok: false, errorCode: 'devold-full' } };
    const rev = dv.reduce((m, r) => Math.max(m, r.rev), 0) + 1;
    S.rows.push({ kind: 'devold', rev, savedAt: body.savedAt || NOW, turnCount: body.record.body.turns.length, size: 1, serverHash: h });
    return { status: 200, j: { ok: true, shadow: true, id: body.id, kind: 'devold', rev, serverHash: h, dup: false } }; };
  S.cloud = id => ({ status: 200, j: { ok: true, id, history: S.rows.map(r => Object.assign({}, r)) } });
  return S;
}
const MKL = { [MK]: clean(HS.sv1) };
HS.gB = serverHash(SID, recordFor(V.gB));
const b2world = (o, src) => { const S = o.S || mkSrv(ROWS()); return Object.assign(world(Object.assign({ src: src || SRC_B2, cloud: id => S.cloud(id), put: b => S.put(b) }, o, { ls: Object.assign({}, MKL, o.ls || {}) })), { S }); };
const dep = async X => { let got = null; const r = await X.B.depositOld(x => { got = x; }, { gapMs: 0 }); A(r === got, 'depositOld: promise value == callback value'); return r; };
// dry-run (shipped): counts what could be deposited, sends nothing
{ const X = b2world({ search: '?census=1' }, SRC); X.log.writes.length = 0; const s = await run(X);
  A(s.b2 === 'on' && s.deposit === 1 && s.depByKind.gen === 1 && s.depositChars === V.gB.length && s.kept['not-in-cloud'] === 1, 'B2 dry-run: the generation not in the cloud (gB) can be deposited: 1, chars = its data', s);
  A(X.cur.calls === 1 && X.hist.calls === 1 && X.puts.length === 0 && X.log.writes.length === 0, 'B2 dry-run: one getstory (the cloud current version) + one listhistory; no putdevold; nothing written', { cur: X.cur.calls, hist: X.hist.calls, puts: X.puts.length, w: X.log.writes });
  noSecrets(s, 'B2 dry-run'); noSecrets(X.B.status(), 'B2 status()');
  const ln = X.B.line(s); A(/クラウドへ預けられる古い控え: 1 件・約 \d+K 字（まだ預けていません）/.test(ln) && !ln.includes(SID), 'B2 census line: deposit count + chars, no id', ln);
  const r = await X.B.depositOld(null); A(r.code === 'off' && r.why === 'b2-hold' && X.puts.length === 0, 'shipped BKB2_GO=false: depositOld sends nothing', r);
  A(X.B.status().b2Go === false && X.B.status().b2 === 'dry-run', 'status: b2Go false, dry-run'); }
{ const X = b2world({ ls: { v292DfixBKLESS1B2Only: SID } }, SRC); const r = await X.B.depositOld(null); A(r.code === 'off' && r.why === 'b2-hold' && X.puts.length === 0, 'shipped constant false + test key: still nothing sent (both needed)', r); }
{ const X = b2world({}); const r = await X.B.depositOld(null); A(r.code === 'off' && r.why === 'b2-no-key' && X.puts.length === 0, 'BKB2_GO true without the test key: nothing sent', r); }
{ const X = b2world({ search: '?census=1', ls: { v292DfixBKLESS1B2Only: SID2 } }); const r = await dep(X); A(r.ok && r.sent === 0 && r.refused['not-this-story'] === 1 && X.puts.length === 0 && X.data.get(GEN) === genArr(), 'test key names another story: nothing sent for this one', r); }
{ const X = b2world({ ls: { v292DfixBKLESS1B2Only: SID2 } }); const r = await dep(X); const s = X.B.last();
  A(r.ok && r.sent === 0 && X.puts.length === 0 && X.cur.calls === 0 && s.curReads === 0 && s.b2kept.unchecked === 1 && s.deposit === 0 && X.data.get(GEN) === genArr(), 'test key names another story, no ?census=1: this story is not read with getstory (unchecked), nothing sent', { r, s }); }
// review fix 5: no full-body getstory on an ordinary HOME open (only for the test-key story or ?census=1)
{ const X = b2world({}, SRC); X.log.writes.length = 0; const s = await run(X);
  A(s.b2 === 'on' && s.deposit === 0 && s.b2kept.unchecked === 1 && s.curReads === 0 && X.cur.calls === 0 && X.hist.calls === 1 && X.puts.length === 0 && X.log.writes.length === 0, 'B2 dry-run without ?census=1: no getstory (curReads 0), the not-in-cloud backup counted as unchecked', s);
  const ln = X.B.line(s); A(/クラウドへ預けられる古い控え: 0 件・約 0K 字（預けられない: unchecked 1）/.test(ln), 'census line counts unchecked as a not-depositable reason', ln); }
{ const X = b2world({ search: '?x=1&census=1&y=2' }, SRC); const s = await run(X); A(s.deposit === 1 && X.cur.calls === 1, '?…&census=1&… also reads (same regex as home.html)', s); }
{ const X = b2world({ search: '?census=10' }, SRC); const s = await run(X); A(s.b2kept.unchecked === 1 && X.cur.calls === 0, '?census=10 is not census', s); }
// not depositable
async function nodep(label, o, why) { const X = b2world(Object.assign({ search: '?census=1' }, o), SRC); const s = await run(X); A(s.deposit === 0 && (!why || s.b2kept[why] >= 1) && X.puts.length === 0, 'B2 not depositable: ' + label + (why ? ' (' + why + ')' : ''), s); return { X, s }; }
{ const { X } = await nodep('no sync marker', { ls: { [MK]: undefined } }, 'no-marker'); A(X.cur.calls === 0, 'no marker -> no getstory'); }
await nodep('marker not CLEAN', { ls: { [MK]: JSON.stringify({ v: 1, storyId: SID, state: 'DIRTY', lastConfirmed: { serverRev: 9, fingerprint: HS.sv1 } }) } }, 'unsynced');
await nodep('cloud title differs (not restorable)', { cur: id => ({ status: 200, j: { ok: true, id, authority: 'canonical', deleted: false, rev: 9, recordSchema: 2, serverHash: HS.sv1, record: Object.assign(CURREC(), { title: '改題した物語' }) } }) }, 'not-restorable');
{ const rec = CURREC(); rec.body.cast = { hero: { name: '凪' }, npcs: [{ name: '千代' }, { name: '新顔' }] };
  await nodep('the cloud version has a character the backup lacks (not restorable)', { cur: id => ({ status: 200, j: { ok: true, id, authority: 'canonical', deleted: false, rev: 9, recordSchema: 2, serverHash: HS.sv1, record: rec } }) }, 'not-restorable'); }
{ const rec = CURREC(); rec.body.cast = { hero: { name: '凪', character_id: 'ch_aaaaaaaaaaaa' }, npcs: [{ name: '千代' }] };
  await nodep('the cloud hero has a character_id the backup lacks', { cur: id => ({ status: 200, j: { ok: true, id, authority: 'canonical', deleted: false, rev: 9, recordSchema: 2, serverHash: HS.sv1, record: rec } }) }, 'not-restorable'); }
await nodep('getstory network error', { cur: 'neterr' }, 'cur-unavailable');
await nodep('cloud story not canonical', { cur: id => ({ status: 200, j: { ok: true, id, authority: 'shadow', deleted: false, rev: 9, record: CURREC() } }) }, 'not-canonical');
await nodep('cloud story deleted', { cur: id => ({ status: 200, j: { ok: true, id, authority: 'canonical', deleted: true, rev: 9, recordSchema: 2, record: CURREC() } }) }, 'cur-deleted');
await nodep('listhistory 404', { cloud: { status: 404, j: { ok: false } } });
await nodep('listhistory partial (network error, marker only)', { cloud: 'neterr' });
{ const { X, s } = await nodep('B2 kill', { ls: { v292DfixBKLESS1B2Off: '1' } }); A(s.b2 === 'kill' && X.cur.calls === 0 && /預ける道: OFF/.test(X.B.line(s)), 'B2 kill: no getstory, census says OFF', s); }
{ const X = b2world({ src: SRC_VAULT.replace('var BKB2_GO = false;', 'var BKB2_GO = true;'), v2: [SID], vaultUi: { hasVault: true, unlocked: true }, ls: { v292DfixBKLESS1B2Only: SID } });
  const r = await dep(X); A(X.puts.length === 0 && X.cur.calls === 0 && X.B.last().b2kept.vault === 1, 'Vault path story: never deposited (no getstory, no putdevold)', { r, last: X.B.last() }); }
{ const X = b2world({ hidden: [SID], ls: { v292DfixBKLESS1B2Only: SID } }); X.log.reads.length = 0; const r = await dep(X);
  A(X.puts.length === 0 && !X.log.reads.some(k => k === GEN || k.startsWith('chr6_bk')), 'Vault hidden: skipped without reading values, nothing sent', r); }
// deposit + release (tests: constant patched + the test key)
{ const X = b2world({ ls: { v292DfixBKLESS1B2Only: SID } }); X.log.writes.length = 0; const r = await dep(X);
  const g = JSON.parse(X.data.get(GEN)), p = X.puts[0], row = X.S.rows.find(x => x.kind === 'devold');
  A(r.ok && r.sent === 1 && r.deposited === 1 && r.released === 1 && r.releasedChars > 0, 'B2: one deposit, released', r);
  A(p && JSON.stringify(Object.keys(p)) === JSON.stringify(['id', 'record', 'deviceHash', 'savedAt']) && p.id === SID && p.deviceHash === HS.gB && p.savedAt === NOW - 5100e3 && JSON.stringify(Object.keys(p.record)) === JSON.stringify(['schema', 'title', 'deleted', 'body', 'sidecar']), 'putdevold payload: id, record (fix743 shape), deviceHash = device V2 hash, savedAt = the generation time', p && Object.keys(p));
  A(row && row.serverHash === HS.gB && row.rev === 1, 'server stored the devold row; its hash (Worker serializer over the sent record) == the device hash', row);
  A(g.length === 2 && g[0].data === V.gA && g[1].h === 'c'.repeat(64), 'the deposited generation entry is removed from the same __gen_ array; others stay in order', g.map(x => x.turns));
  A(X.log.writes.length === 1 && X.log.writes[0] === 'set:' + GEN && X.data.get(SLOT) === CUR && X.data.has(K.bk1), 'only the __gen_ key rewritten; main slot / other backups untouched', X.log.writes);
  A(X.hist.calls === 2 && X.cur.calls === 1, 'listhistory twice (survey + read-back), getstory once', { h: X.hist.calls, c: X.cur.calls });
  const s = X.B.last(); noSecrets(s, 'B2 run summary'); A(s.b2run && s.b2run.released === 1 && /預けた 1・同じ版あり 0・外した 1 件/.test(X.B.line(s)), 'summary + census line carry the run counts', X.B.line(s)); }
{ // memoryV1 on the device: the record carries it (a restore keeps memory), and the server hash still equals the device hash
  const mem = { v: 1, records: [{ id: 'r1', text: '港で手紙を受け取った' }], edges: [] };
  const X = b2world({ ls: { v292DfixBKLESS1B2Only: SID, ['v292Dmem1_slot_' + SID]: JSON.stringify(mem) } }); const r = await dep(X); const p = X.puts[0];
  A(r.released === 1 && p && JSON.stringify(p.record.sidecar.memoryV1) === JSON.stringify(mem) && p.deviceHash === serverHash(SID, p.record), 'memoryV1 on the device: deposited with memoryV1, server hash == device hash', r); }
{ const X = b2world({ ls: { v292DfixBKLESS1B2Only: SID, ['v292Dmem1_slot_' + SID]: JSON.stringify({ v: 1, facts: ['x'] }) } }); const r = await dep(X); const p = X.puts[0];
  A(r.released === 1 && p && !('memoryV1' in p.record.sidecar) && p.deviceHash === HS.gB, 'device memory not in the Worker memory_v1 shape: deposited without memoryV1 (plain form)', r); }
{ // a guard backup goes through fix562 (proof b2:true) + fix569
  const S = mkSrv([HS.gA, HS.bk3, HS.sv1]);   /* bk2 has the same record as bk1: longmem is outside the record */ const X = b2world({ S, ls: { v292DfixBKLESS1B2Only: SID, [GEN]: '[]' } }); X.log.writes.length = 0; const r = await dep(X);
  const gl = X.G.gateLog().filter(e => e.intent === 'bkless1b-release');
  A(r.released === 1 && !X.data.has(K.bk1) && X.data.has(K.sv1) && X.puts[0].savedAt === NOW - 7200e3, 'guard backup deposited (savedAt from the key) and removed', { r, p: X.puts[0] && X.puts[0].savedAt });
  A(gl.length === 1 && gl[0].code === 'deleted' && gl[0].path === 'BKLESS1B' && X.log.writes.filter(w => w.startsWith('rem:')).join() === 'rem:' + K.bk1, 'through the fix569 scoped gate, intent bkless1b-release; only that key removed', { gl, w: X.log.writes }); }
{ // dup: the server already has the same version as a devold row -> read-back finds that devold row -> released
  const S = mkSrv(ROWS()); const p0 = S.put; S.put = b => { const h = serverHash(b.id, b.record); S.rows.push({ kind: 'devold', rev: 4, savedAt: NOW, turnCount: 5, size: 1, serverHash: h }); return p0(b); };
  const X = b2world({ S, ls: { v292DfixBKLESS1B2Only: SID } }); const r = await dep(X);
  A(r.sent === 1 && r.dup === 1 && r.deposited === 0 && r.released === 1 && S.rows.filter(x => x.kind === 'devold').length === 1, 'dup answer (same hash as devold rev 4) -> verified by read-back, released', r); }
{ // review fix 1/2: the same hash only under a rotating kind is not a dup for the Worker -> a new devold row; released after read-back
  const S = mkSrv(ROWS()); const p0 = S.put; S.put = b => { const h = serverHash(b.id, b.record); S.rows.push({ kind: 'last', rev: 7, savedAt: NOW, turnCount: 5, size: 1, serverHash: h }); return p0(b); };
  const X = b2world({ S, ls: { v292DfixBKLESS1B2Only: SID } }); const r = await dep(X);
  A(r.sent === 1 && r.dup === 0 && r.deposited === 1 && r.released === 1 && S.rows.some(x => x.kind === 'devold' && x.serverHash === HS.gB), "same hash under 'last' only -> stored as its own devold row, released", r); }
// any failure keeps the backup
async function keep(label, o, why) { const X = b2world(Object.assign({}, o, { ls: Object.assign({ v292DfixBKLESS1B2Only: SID }, o.ls || {}) })); X.log.writes.length = 0; const r = await dep(X);
  A(r.ok && r.released === 0 && (!why || r.refused[why] === 1) && X.data.get(GEN) === (o.genAfter || genArr()) && !X.log.writes.some(w => w.startsWith('rem:') || w === 'set:' + GEN), 'B2 keeps the backup: ' + label + ' (' + why + ')', { r, w: X.log.writes }); return { X, r }; }
await keep('server hash differs', { put: b => ({ status: 200, j: { ok: true, shadow: true, id: b.id, kind: 'devold', rev: 1, serverHash: 'e'.repeat(64), dup: false } }) }, 'server-hash-differs');
await keep('server refuses: hash mismatch', { put: b => ({ status: 409, j: { ok: false, errorCode: 'devold-hash-mismatch', serverHash: 'e'.repeat(64) } }) }, 'srv-devold-hash-mismatch');
await keep('server refuses: full', { put: () => ({ status: 409, j: { ok: false, errorCode: 'devold-full' } }) }, 'srv-devold-full');
await keep('server refuses: not restorable on the server (incompatible)', { put: () => ({ status: 409, j: { ok: false, errorCode: 'devold-incompatible' } }) }, 'srv-devold-incompatible');
await keep('server refuses: too large', { put: () => ({ status: 413, j: { ok: false, errorCode: 'devold-too-large' } }) }, 'srv-devold-too-large');
await keep('server: unavailable (kill on the Worker)', { put: () => ({ status: 409, j: { ok: false, errorCode: 'devold-unavailable' } }) }, 'srv-devold-unavailable');
await keep('network error', { put: () => 'neterr' }, 'net-NETWORK_FAILED');
await keep('answer kind not devold', { put: b => ({ status: 200, j: { ok: true, kind: 'last', rev: 1, serverHash: serverHash(b.id, b.record), dup: false } }) }, 'answer-shape');
for (const k of ['last', 'spaced', 'preshrink', 'prerestore', '', undefined])   // review fix 2: a dup is accepted only when it is kind devold (an older Worker could answer a rotating kind)
  await keep('dup answered with kind ' + String(k), { put: b => ({ status: 200, j: { ok: true, shadow: true, id: b.id, dup: true, kind: k, rev: 7, serverHash: serverHash(b.id, b.record) } }) }, 'dup-not-devold');
{ // the read-back must find a devold row: a dup devold answer whose row the listhistory shows only under another kind is not enough
  const S = mkSrv(ROWS()); S.put = b => ({ status: 200, j: { ok: true, shadow: true, id: b.id, dup: true, kind: 'devold', rev: 7, serverHash: serverHash(b.id, b.record) } });
  const c0 = S.cloud; let nc = 0; S.cloud = id => { const r = c0(id); if (nc++ > 0) r.j.history.push({ kind: 'last', rev: 7, savedAt: NOW, turnCount: 5, size: 1, serverHash: HS.gB }); return r; };   /* only on the read-back */
  await keep('dup devold answer, read-back shows the hash only as last rev 7', { S }, 'readback-missing'); }
{ // review fix 3: the sync marker moved between the restorability check and the deposit -> keep
  let XX = null; const curOk = id => ({ status: 200, j: { ok: true, id, authority: 'canonical', deleted: false, rev: 9, recordSchema: 2, serverHash: HS.sv1, record: CURREC() } });
  XX = b2world({ ls: { v292DfixBKLESS1B2Only: SID }, cur: id => { XX.data.set(MK, clean(HS.gA)); return curOk(id); } }); XX.log.writes.length = 0; const r = await dep(XX);
  A(r.ok && r.sent === 0 && r.released === 0 && r.refused['marker-moved'] === 1 && XX.puts.length === 0 && XX.data.get(GEN) === genArr() && !XX.log.writes.some(w => w.startsWith('rem:') || w === 'set:' + GEN), 'marker fingerprint changed after the check (still CLEAN): marker-moved, nothing sent, kept', r);
  let XY = null; XY = b2world({ ls: { v292DfixBKLESS1B2Only: SID }, cur: id => { XY.data.set(MK, JSON.stringify({ v: 1, storyId: SID, state: 'DIRTY', lastConfirmed: { serverRev: 9, fingerprint: HS.sv1 } })); return curOk(id); } }); const r2 = await dep(XY);
  A(r2.sent === 0 && r2.refused.unsynced === 1 && XY.puts.length === 0 && XY.data.get(GEN) === genArr(), 'marker became DIRTY after the check: unsynced, nothing sent, kept', r2);
  let XZ = null; XZ = b2world({ ls: { v292DfixBKLESS1B2Only: SID }, held: [] }); const p0 = XZ.W.putDevOldOnce; let moved = 0;
  /* moved while waiting for the Web Locks query (after the first check, before the send): the second check catches it */
  XZ.w.navigator.locks.query = () => { if (!moved++) XZ.data.set(MK, clean(HS.bk1)); return Promise.resolve({ held: [], pending: [] }); };
  const r3 = await dep(XZ); A(r3.sent === 0 && r3.refused['marker-moved'] === 1 && XZ.puts.length === 0, 'marker moved after the first check (during the lock query): caught before the send', r3); }
{ // review fix 4: size limits as the Worker (UTF-8 bytes <= 1,900,000 and JS length <= 1,000,000)
  const one = (data) => JSON.stringify([{ t: NOW - 5100e3, turns: 5, data }]);
  const big = async (label, data, why) => { const X = b2world({ search: '?census=1', ls: { [GEN]: one(data), [K.bk1]: undefined, [K.bk2]: undefined, [K.bk3]: undefined, [K.sv1]: undefined } }, SRC); const s = await run(X);
    A(why ? (s.deposit === 0 && s.b2kept[why] === 1) : (s.deposit === 1), 'size: ' + label, { dep: s.deposit, kept: s.kept, b2kept: s.b2kept }); };
  await big('ASCII 1,050,000 chars (1.05 MB < 1.9 MB, but > 1,000,000 chars) -> too-large', bodyOf(5, { scene: { loc: '波止場', note: 'a'.repeat(1050000) } }), 'too-large');
  await big('Japanese 650,000 chars (~1.95 MB UTF-8 > 1,900,000, < 2 MiB) -> too-large', bodyOf(5, { scene: { loc: '波止場', note: 'あ'.repeat(650000) } }), 'too-large');
  await big('Japanese 600,000 chars (~1.8 MB, < 1,000,000 chars) -> depositable', bodyOf(5, { scene: { loc: '波止場', note: 'あ'.repeat(600000) } }), null); }
{ const S = mkSrv(ROWS()); const p0 = S.put; S.put = b => { const r = p0(b); S.rows.pop(); return r; };   // answers ok but the row is not there afterwards
  await keep('read-back does not show the row', { S }, 'readback-missing'); }
await keep('raw value changed while sending', { duringPut: d => { d.set(GEN, JSON.stringify(JSON.parse(d.get(GEN)).concat([{ t: 1, turns: 1, data: bodyOf(1) }]))); }, genAfter: JSON.stringify(JSON.parse(genArr()).concat([{ t: 1, turns: 1, data: bodyOf(1) }])) }, 'changed');
await keep('B2 kill set while sending', { duringPut: d => { d.set('v292DfixBKLESS1B2Off', '1'); } }, 'off');
await keep('story opened in another tab', { held: [{ name: 'chronicle:story-open:' + SID }] }, 'open-elsewhere');
await keep('quota: the __gen_ rewrite fails', { failSet: GEN }, 'write-failed');
{ // cap: at most 3 uploads per HOME run
  const four = [4, 3, 2, 1].map(t => ({ t: NOW - (6000 + t) * 1e3, turns: t, data: bodyOf(t, { mode: 'm' + t }) }));
  const X = b2world({ ls: { v292DfixBKLESS1B2Only: SID, [GEN]: JSON.stringify(four), [K.bk1]: undefined, [K.bk2]: undefined, [K.bk3]: undefined, [K.sv1]: undefined } }); const r = await dep(X);
  A(r.sent === 3 && r.released === 3 && r.refused.cap === 1 && JSON.parse(X.data.get(GEN)).length === 1 && X.S.rows.filter(x => x.kind === 'devold').length === 3, 'at most 3 putdevold per HOME run; the 4th backup stays', r); }
{ // HOME auto run with B2 armed: deposits (not just counts)
  const X = b2world({ home: true, ls: { v292DfixBKLESS1BDelayMs: '5', v292DfixBKLESS1B2Only: SID } }); let seen = null; X.B.onSummary(s => { if (s.b2run) seen = s; });
  for (let i = 0; i < 300 && !seen; i++) await new Promise(z => setTimeout(z, 10));
  A(seen && seen.b2run.released === 1 && X.puts.length === 1 && X.B.status().auto.code === 'run-b2', 'HOME auto run with B2 armed: one deposit + release, summary published once with the run', seen && seen.b2run); }
// fix562: b2 proofs
{ const proof = (X, o) => { const v = X.data.get(K.bk1); return Object.assign({ v: 1, kind: 'BKLESS1B', storyId: SID, key: K.bk1, bytes: v.length, fnv: X.I._a1Fnv(v), hash: HS.bk1, covered: true, accountId: ACCT, armedAt: Date.now(), b2: true }, o || {}); };
  const X1 = world({ src: SRC_B2, ls: { v292DfixBKLESS1B2Only: SID } }); const a1 = X1.I.bkless1bArm(proof(X1));
  const pol = X1.I.deletePolicy({ key: K.bk1, value: X1.data.get(K.bk1), intent: 'bkless1b-release', bkless1bProof: a1 }); X1.I.bkless1bDisarm();
  const X2 = world({ ls: { v292DfixBKLESS1B2Only: SID } }); const a2 = X2.I.bkless1bArm(proof(X2));
  const X3 = world({ src: SRC_B2, ls: { v292DfixBKLESS1B2Only: SID2 } }); const a3 = X3.I.bkless1bArm(proof(X3));
  const X4 = world({ src: SRC_B2, ls: { v292DfixBKLESS1B2Only: SID } }); const a4 = X4.I.bkless1bArm(proof(X4, { b2: undefined }));
  const X5 = world({ src: SRC_B2, ls: { v292DfixBKLESS1B2Only: SID } }); const a5 = X5.I.bkless1bArm(proof(X5)); X5.data.set('v292DfixBKLESS1B2Off', '1');
  const pol5 = X5.I.deletePolicy({ key: K.bk1, value: X5.data.get(K.bk1), intent: 'bkless1b-release', bkless1bProof: a5 }); X5.I.bkless1bDisarm();
  A(!!a1 && pol.allow === true && a2 === null && a3 === null && a4 === null, 'fix562: a b2 proof arms only when BKLESS1B b2On(storyId) (constant + test key for that story); a proof without b2 still needs deleteOn()', { a1: !!a1, pol: pol.code, a2, a3, a4 });
  A(!!a5 && pol5.allow !== true && pol5.bkless1bWhy === 'bkless1b2-off', 'fix562: B2 kill after arming -> refused (bkless1b2-off)', pol5); }
// fix697: the putdevold port passes only the whitelist; gethistory / restoreFrom accept devold
{ const t = rd('v292Dfix697-shadow-story-commit.js');
  const m = /\n    putDevOldOnce: (function\(payload, cb\)\{[\s\S]*?\n    \}),\n/.exec(t); A(!!m, 'fix697: putDevOldOnce found');
  if (m) { const sent = []; const f = vm.runInNewContext('(' + m[1] + ')', { postSaveOnce: (b, cb) => { sent.push(b); cb({ status: 200, j: {} }, null); }, isFinite, Math });
    const res = []; const cb = (r, e) => res.push(e || 'ok'); const rec = { schema: 2, title: 't', body: {}, sidecar: {} };
    f({ id: SID, record: rec, deviceHash: 'a'.repeat(64), savedAt: 123, op: 'putcanonical', expectedRev: 1, extra: 1 }, cb);
    f({ id: SID, record: rec, deviceHash: 'b'.repeat(64) }, cb);
    f({ id: SID, record: { schema: 1 }, deviceHash: 'a'.repeat(64) }, cb); f({ id: SID, record: rec, deviceHash: 'xyz' }, cb); f({ id: '', record: rec, deviceHash: 'a'.repeat(64) }, cb);
    f({ id: SID, record: rec, deviceHash: 'a'.repeat(64), savedAt: -1 }, cb); f({ id: SID, record: rec, deviceHash: 'a'.repeat(64), savedAt: 1.5 }, cb); f(null, cb);
    A(JSON.stringify(sent[0]) === JSON.stringify({ op: 'putdevold', id: SID, record: rec, deviceHash: 'a'.repeat(64), clientCanonicalSchemaMax: 2, savedAt: 123 }) && !('savedAt' in sent[1]), 'fix697 putdevold body = op, id, record, deviceHash, cap 2 (+ savedAt) only', sent);
    A(sent.length === 2 && res.join() === 'ok,ok,BAD_RECORD,BAD_DEVICE_HASH,BAD_STORY_ID,BAD_SAVED_AT,BAD_SAVED_AT,BAD_PAYLOAD', 'fix697 putdevold: malformed input refused without a request', res); }
  const m2 = /\n    historyReadOnce: (function\(op, storyId, args, cb\)\{[\s\S]*?\n    \}),\n/.exec(t);
  if (m2) { const sent = []; const f = vm.runInNewContext('(' + m2[1] + ')', { postSaveOnce: (b, cb) => { sent.push(b); cb({ status: 200, j: {} }, null); }, isFinite, Math });
    f('gethistory', SID, { kind: 'devold', rev: 2 }, () => {}); f('putdevold', SID, {}, () => {}); A(sent.length === 1 && sent[0].kind === 'devold', 'fix697: gethistory accepts kind devold; historyReadOnce does not pass putdevold', sent); }
  const m3 = /\n  (function putCanonicalOnceImpl\(payload, cb\)\{[\s\S]*?\n  \})\n/.exec(t);
  if (m3) { const sent = []; const f = vm.runInNewContext(part(t,'function homeDocument(){','async function restoreHistory(')+'(' + m3[1] + ')', { editMode:null,location:{pathname:'/index.html'},window:{}, postSaveOnce: (b, cb) => { sent.push(b); cb({ status: 200, j: {} }, null); }, isFinite, Math });
    f({ id: SID, expectedRev: 5, expectedHash: 'a'.repeat(64), record: { schema: 2 }, mid: 'm', restoreFrom: { rev: 3, kind: 'devold', hash: 'c'.repeat(64) } }, () => {});
    A(sent.length === 1 && sent[0].restoreFrom.kind === 'devold', 'fix697: restoreFrom accepts kind devold', sent); }
  A(!/F733_SIDEPORT_TYPE_[AR] = \{[^}]*putdevold/.test(t), 'fix697: putdevold is not a side-port that invalidates the document rev authority'); }
// RESTORE1: devold shown as 「端末にあった古い版」; BKLESS1B carries RESTORE1's cast check verbatim
{ const RS = rd('v292DfixRESTORE1-restore.js');
  A(/var KIND_ORDER = \{ prerestore: 0, last: 1, spaced: 2, preshrink: 3, devold: 4 \}/.test(RS) && /row\.kind === 'devold' \? '端末にあった古い版'/.test(RS), 'RESTORE1: KIND_ORDER has devold; hint 「端末にあった古い版」');
  const grab = (s, start) => { const i = s.indexOf(start); if (i < 0) return null; const ends = [s.indexOf('\n  function ', i + 5), s.indexOf('\n  var ', i + 5), s.indexOf('\n  /*', i + 5)].filter(x => x > 0); return s.slice(i, Math.min(...ends)).replace(/\/\*[\s\S]*?\*\//g, '').trim(); };
  for (const w of ['function castEntries', 'function nameKey', 'function idKey', 'function castMissing']) { const a = grab(RS, w), b = grab(SRC, w); A(a && b && a === b, 'same text as RESTORE1: ' + w, { a: a && a.slice(0, 80), b: b && b.slice(0, 80) }); }
  A(SRC.split('var BKB2_GO = false;').length === 2, 'shipped: BKB2_GO = false'); }

// ---------- 8. PRUNE1 (Owner ruling 2026-12-03 20:17, shipped source): old backups of a story whose current version is in the cloud ----------
// condition: CLEAN marker (no in-flight save, same storyId, fingerprint) and the current body's device V2 hash == that fingerprint; no cloud read.
// Expected with the base data + a CLEAN marker on the current body (HS.sv1): gen gA + gB, guard bk1, saveto sv1 released; bk2 (extra top-level field),
// bk3 (unknown cfg key differs), the h-tagged generation (BKLESS1) and the legacy-id backup kept.
const UNRELATED = () => { const X0 = world(); return [...X0.data.keys()].filter(k => !k.startsWith('chr6_bk_guard_' + SID) && !k.startsWith('chr6_bk_saveto_') && k !== GEN); };
const snap = (X, keys) => Object.fromEntries(keys.map(k => [k, X.data.has(k) ? X.data.get(k) : null]));
async function prune(o) { const X = world(Object.assign({ src: SRC_SHIP }, o, { ls: Object.assign({ [MK]: clean(HS.sv1) }, (o && o.ls) || {}) }));
  let fetches = 0; X.w.fetch = () => { fetches++; throw new Error('no fetch'); };
  X.log.writes.length = 0; X.log.reads.length = 0; const r = await X.B.releaseCovered(null, { gapMs: 0 }); return { X, r, fetches: () => fetches }; }
{ A(X0consts().BKB_PRUNE_GO === true && X0consts().BKB_DELETE_GO === false && X0consts().BKB_VAULT_GO === false && X0consts().BKB2_GO === false, 'shipped: BKB_PRUNE_GO true; BKB_DELETE_GO / BKB_VAULT_GO / BKB2_GO stay false', X0consts()); }
function X0consts() { return world({ src: SRC_SHIP }).B._t.consts; }
{ const keys = UNRELATED(); const before = snap(world({ ls: { [MK]: clean(HS.sv1) } }), keys.concat([MK]));
  const { X, r, fetches } = await prune({});
  const g = JSON.parse(X.data.get(GEN));
  A(r && r.ok && r.released === 4 && JSON.stringify(r.refused) === '{}', 'PRUNE: 4 old backups released (gen gA, gen gB, guard bk1, saveto sv1)', r);
  A(g.length === 1 && g[0].h === 'c'.repeat(64), 'PRUNE: both generations without h removed from the same __gen_ array; the h-tagged one (BKLESS1) stays', g);
  A(!X.data.has(K.bk1) && !X.data.has(K.sv1) && X.data.get(K.bk2) === V.bk2 && X.data.get(K.bk3) === V.bk3, 'PRUNE: guard bk1 + saveto sv1 removed; bk2 (extra top-level field) and bk3 (unknown cfg differs) kept byte-identical');
  A(JSON.stringify(snap(X, keys.concat([MK]))) === JSON.stringify(before), 'PRUNE: current body, side keys, marker, the other story, legacy-id backup and unrelated keys byte-identical', keys.filter(k => before[k] !== (X.data.has(k) ? X.data.get(k) : null)));
  A(X.log.writes.filter(w => w.startsWith('rem:')).sort().join() === ['rem:' + K.bk1, 'rem:' + K.sv1].sort().join() && X.log.writes.filter(w => w.startsWith('set:')).every(w => w === 'set:' + GEN), 'PRUNE: removes only the two backup keys (through the gate) and rewrites only the __gen_ key', X.log.writes);
  const gl = X.G.gateLog().filter(e => e.intent === 'bkless1b-release'); A(gl.length === 2 && gl.every(e => e.code === 'deleted' && e.scoped === true && e.path === 'BKLESS1B'), 'PRUNE: backup keys deleted through fix562 (proof hash = marker fingerprint) + fix569 scoped gate', gl);
  A(X.hist.calls === 0 && X.cur.calls === 0 && X.puts.length === 0 && fetches() === 0 && X.lsh.calls === 1, 'PRUNE: no listhistory, no getstory, no putdevold, no fetch; one listshadow (passcode flag, M2)', { h: X.hist.calls, c: X.cur.calls, p: X.puts.length, f: fetches(), l: X.lsh.calls });
  A(X.B.status().deleteGo === true && X.B.status().prune === true, 'PRUNE status(): deleteGo true + prune true (L3)', X.B.status());
  const s = X.B.last(), ln = X.B.line(s); noSecrets(s, 'PRUNE summary'); noSecrets(X.B.status(), 'PRUNE status()');
  A(/消してよい古い控え（今の版はクラウドに保存済み）: 4 件・約 \d+K 字／消した古い控え: 4 件・約 \d+K 字/.test(ln) && !ln.includes('まだ消していません') && !ln.includes(SID) && !Object.values(HS).some(h => ln.includes(h)) && !ln.includes('港町'), 'PRUNE: census line = counts only (released 4), published after the release', ln); }
{ const X = world({ src: SRC_SHIP, ls: { [MK]: clean(HS.sv1) } }); X.log.writes.length = 0; const s = await run(X);
  A(s.covered === 4 && s.byKind.gen === 2 && s.byKind.guard === 1 && s.byKind.saveto === 1 && s.cloudReads === 0 && X.hist.calls === 0 && X.log.writes.length === 0, 'PRUNE dryRun: counts 4, reads no cloud, writes nothing', s); }
// keeps
async function pkeep(label, o, why, opt) { const { X, r, fetches } = await prune(o);
  A(r && r.ok && r.released === 0 && !X.log.writes.length && X.data.get(GEN) === (o.genAfter || genArr()) && fetches() === 0 && X.hist.calls === 0 && (!why || (X.B.last().kept[why] || 0) + (r.refused[why] || 0) >= 1), 'PRUNE keeps: ' + label + (why ? ' (' + why + ')' : ''), { r, kept: X.B.last() && X.B.last().kept, w: X.log.writes });
  if (opt && opt.noRead) A(!X.log.reads.some(k => k === K.bk1 || k === GEN || k === SLOT), 'PRUNE: no backup / body value read: ' + label, X.log.reads.filter(k => /^(chr6_bk|__gen|chr6_slot)/.test(k)));
  return { X, r }; }
await pkeep('no sync marker', { ls: { [MK]: undefined } }, 'no-marker');
await pkeep('marker not CLEAN', { ls: { [MK]: JSON.stringify({ v: 1, storyId: SID, state: 'DIRTY_LOCAL', lastConfirmed: { serverRev: 9, fingerprint: HS.sv1 }, inFlightSave: null }) } }, 'unsynced');
await pkeep('save in flight', { ls: { [MK]: JSON.stringify({ v: 1, storyId: SID, state: 'CLEAN', lastConfirmed: { serverRev: 9, fingerprint: HS.sv1 }, inFlightSave: { generation: 2, fingerprint: HS.sv1, startedAt: NOW } }) } }, 'in-flight');
await pkeep('marker for another story id', { ls: { [MK]: JSON.stringify({ v: 1, storyId: SID2, state: 'CLEAN', lastConfirmed: { serverRev: 9, fingerprint: HS.sv1 }, inFlightSave: null }) } }, 'marker-id-mismatch');
await pkeep('marker fingerprint not hex64', { ls: { [MK]: clean('zz') } }, 'ack-unconfirmed');
await pkeep('marker unreadable', { ls: { [MK]: '{bad' } }, 'marker-unreadable');
await pkeep('CLEAN marker but the body changed since the save (fix781 killed / a HOME write): body hash != fingerprint', { ls: { [SLOT]: bodyOf(9) } }, 'body-not-in-cloud');
await pkeep('CLEAN marker on an older version (side keys changed after the save)', { ls: { ['chr6_relations_' + SID]: JSON.stringify({ 千代: '敵' }) } }, 'body-not-in-cloud');
{ const b6 = bodyOf(6), h6 = serverHash(SID, recordFor(b6)); await pkeep('body has fewer turns than a backup (CLEAN on that shorter body)', { ls: { [SLOT]: b6, [MK]: clean(h6) } }, 'body-behind'); }
await pkeep('deleted story (tombstone row)', { ls: { chr6_slots_meta: JSON.stringify([{ id: SID, deleted: true, deletedAt: new Date().toISOString() }]) } }, 'not-live', { noRead: true });
await pkeep('no meta row', { ls: { chr6_slots_meta: '[]' } }, 'not-live', { noRead: true });
await pkeep('passcode story', { ss: { ['chr6_storysess_' + SID]: 'tok' } }, 'passcode', { noRead: true });
await pkeep('Vault v2 pending', { uni: { on: () => true, del: () => 'hold' } }, 'vault-v2-pending', { noRead: true });
await pkeep('Vault hidden, Vault locked', { hidden: [SID], vaultUi: { hasVault: true, unlocked: false } }, 'vault-skipped', { noRead: true });
await pkeep('Vault hidden, no Vault UI state', { hidden: [SID] }, 'vault-skipped', { noRead: true });
await pkeep('Vault (VAULTUNI1) hidden, Vault locked', { uni: { on: () => true, del: () => 'vault' }, vaultUi: { hasVault: true, unlocked: false } }, 'vault-skipped', { noRead: true });
await pkeep('Vault hidden + unlocked but a passcode story', { hidden: [SID], vaultUi: { hasVault: true, unlocked: true }, ss: { ['chr6_storysess_' + SID]: 'tok' } }, 'passcode', { noRead: true });
await pkeep('Vault state unknown (fix889 missing)', { no889: true }, 'vault-unavailable', { noRead: true });
await pkeep('backup of another story (fingerprint)', { ls: { [K.bk1]: bodyOf(7, { storyId: SID2 }), [GEN]: '[]', [K.sv1]: undefined }, genAfter: '[]' }, 'owner-foreign');
await pkeep('story open in another tab', { held: [{ name: 'chronicle:story-open:' + SID }] }, 'open-elsewhere');
{ // Vault unlocked: released on the device, nothing sent
  const { X, r, fetches } = await prune({ v2: [SID], vaultUi: { hasVault: true, unlocked: true } });
  A(r.released === 4 && !X.data.has(K.bk1) && JSON.parse(X.data.get(GEN)).length === 1 && X.data.get(SLOT) === CUR, 'PRUNE Vault story while the Vault is unlocked: released on the device', r);
  A(fetches() === 0 && X.hist.calls === 0 && X.cur.calls === 0 && X.puts.length === 0, 'PRUNE Vault: no network at all (no fetch / listhistory / getstory / putdevold)', { f: fetches(), h: X.hist.calls });
  const s = X.B.last(); A(s.vaultPath === true && s.vaultStories === 1, 'PRUNE Vault: counted as a Vault-path story', s); noSecrets(s, 'PRUNE Vault summary'); }
{ // Vault locked between the survey and the delete -> vault-skipped
  let lk = 0; const ui = { hasVault: true, unlocked: true }; const X = world({ src: SRC_SHIP, v2: [SID], vaultUi: ui, ls: { [MK]: clean(HS.sv1) } });
  X.w.navigator.locks.query = () => { if (!lk++) ui.unlocked = false; return Promise.resolve({ held: [], pending: [] }); };
  const r = await X.B.releaseCovered(null, { gapMs: 0 });
  A(r.released === 0 && r.refused['vault-skipped'] === 4 && X.data.has(K.bk1) && X.data.get(GEN) === genArr(), 'PRUNE Vault: locked after the survey -> nothing deleted', r); }
// marker / body change between the survey and the delete
{ let q = 0; const X = world({ src: SRC_SHIP, ls: { [MK]: clean(HS.sv1) } });
  X.w.navigator.locks.query = () => { if (!q++) X.data.set(MK, clean(HS.gA)); return Promise.resolve({ held: [], pending: [] }); };
  const r = await X.B.releaseCovered(null, { gapMs: 0 });
  A(r.released === 0 && r.refused['marker-moved'] === 4 && X.data.get(GEN) === genArr() && X.data.has(K.bk1) && X.data.has(K.sv1), 'PRUNE: marker fingerprint moved after the survey (during the lock query) -> marker-moved, nothing deleted', r); }
{ let q = 0; const X = world({ src: SRC_SHIP, ls: { [MK]: clean(HS.sv1) } });
  X.w.navigator.locks.query = () => { if (!q++) X.data.set(MK, JSON.stringify({ v: 1, storyId: SID, state: 'DIRTY_INTENT', lastConfirmed: { serverRev: 9, fingerprint: HS.sv1 } })); return Promise.resolve({ held: [], pending: [] }); };
  const r = await X.B.releaseCovered(null, { gapMs: 0 });
  A(r.released === 0 && r.refused.unsynced === 4 && X.data.get(GEN) === genArr(), 'PRUNE: marker became DIRTY after the survey -> unsynced, nothing deleted', r); }
{ let q = 0; const X = world({ src: SRC_SHIP, ls: { [MK]: clean(HS.sv1) } });
  X.w.navigator.locks.query = () => { if (!q++) X.data.set(SLOT, bodyOf(8, { mode: 'z' })); return Promise.resolve({ held: [], pending: [] }); };
  const r = await X.B.releaseCovered(null, { gapMs: 0 });
  A(r.released === 0 && r.refused['body-changed'] === 4 && X.data.get(GEN) === genArr(), 'PRUNE: body rewritten after the survey (marker unchanged) -> body-changed, nothing deleted', r); }
{ // memoryV1 on the device: the marker fingerprint of the form with memoryV1 also proves the body
  const mem = JSON.stringify({ v: 1, records: [{ id: 'r1', text: '港で手紙を受け取った' }], edges: [] });
  const X0 = world({ ls: { ['v292Dmem1_slot_' + SID]: mem } }); const bh = await X0.B._t.backupHashes(SID, CUR);
  const { r } = await prune({ ls: { ['v292Dmem1_slot_' + SID]: mem, [MK]: clean(bh.hs[1]) } });
  A(bh.hs.length === 2 && bh.hs[1] !== HS.sv1 && r.released === 4, 'PRUNE: fingerprint of the form with memoryV1 (fix793 page) also proves the body', { n: bh.hs.length, r }); }
// ---- PRUNE1 r3 (independent review) ----
// H1 lineage: a guard backup of a different story (different cast / scene / first turn) under a longer body -> kept 'other-lineage'
{ const oth = JSON.stringify(Object.assign(JSON.parse(bodyOf(5)), { cast: { hero: { name: '蓮' }, npcs: [{ name: '住職' }] }, scene: { loc: '山寺' },
    turns: Array.from({ length: 5 }, (_, i) => ({ inputType: 'SAY', playerText: '声' + i, narrative: '鐘の音が' + i + '度鳴った。' })) }));
  const { X, r } = await prune({ ls: { [K.bk1]: oth } });
  A(r.released === 3 && X.data.get(K.bk1) === oth && !X.data.has(K.sv1) && JSON.parse(X.data.get(GEN)).length === 1 && X.B.last().kept['other-lineage'] === 1, 'H1: a guard backup of another story (other first turn) is kept (other-lineage); the same-lineage ones are released', { r, kept: X.B.last().kept }); }
{ const t0 = JSON.stringify(Object.assign(JSON.parse(bodyOf(3)), { turns: [] }));
  const { X, r } = await prune({ ls: { [K.bk1]: t0 } }); A(r.released === 3 && X.data.get(K.bk1) === t0 && X.B.last().kept['other-lineage'] === 1, 'H1: a backup without turns[0] is kept (other-lineage)', { r, kept: X.B.last().kept }); }
{ const t1 = JSON.stringify(Object.assign(JSON.parse(bodyOf(6)), { turns: [{ inputType: 'DO', playerText: '行動1', narrative: '第1場。別の始まり。' }].concat(JSON.parse(bodyOf(6)).turns.slice(1)) }));
  const { X, r } = await prune({ ls: { [GEN]: JSON.stringify([{ t: NOW - 5000e3, turns: 6, data: t1 }]) }, genAfter: JSON.stringify([{ t: NOW - 5000e3, turns: 6, data: t1 }]) });
  A(X.data.get(GEN) === JSON.stringify([{ t: NOW - 5000e3, turns: 6, data: t1 }]) && X.B.last().kept['other-lineage'] === 1 && r.released === 2, 'H1: a generation whose first turn differs is kept (other-lineage)', { r, kept: X.B.last().kept }); }
// M1 recovery state: each STORE1b signal keeps the whole story (no value read)
for (const [label, ls] of [['f911 stash', { ['v292Dfix402_f911_' + SID]: '{}' }], ['f697p journal', { ['v292Dfix402_f697p_' + SID]: '{}' }], ['fix945 rescue', { ['v292Dfix945_rescue_' + SID]: '{}' }],
  ['dl2conflict entry', { v292Dfix587_dl2conflict: JSON.stringify({ [SID]: { at: 1 } }) }], ['dl2conflict unreadable', { v292Dfix587_dl2conflict: '{bad' }],
  ['matTxn for the story', { v292Dfix750_matTxn: JSON.stringify({ storyId: SID, phase: 'x' }) }], ['matTxn by slotId', { v292Dfix750_matTxn: JSON.stringify({ slotId: SID }) }], ['matTxn unreadable', { v292Dfix750_matTxn: 'x{' }],
  ['open delete plan', { v292Dfix587_pending: JSON.stringify([{ slotId: SID, sdTerminal: false }]) }], ['pending unreadable', { v292Dfix587_pending: '{}' }],
  ['fix721 txn PREPARED', { v292Dfix721_txn: JSON.stringify({ state: 'PREPARED' }) }], ['fix721 txn APPLYING', { v292Dfix721_txn: JSON.stringify({ phase: 'APPLYING' }) }], ['fix721 txn unreadable', { v292Dfix721_txn: '{bad' }]])
  await pkeep('M1 recovery state: ' + label, { ls }, 'recovery-pending', { noRead: true });
for (const [label, ls] of [['dl2conflict of another story', { v292Dfix587_dl2conflict: JSON.stringify({ [SID2]: {} }) }], ['matTxn of another story', { v292Dfix750_matTxn: JSON.stringify({ storyId: SID2 }) }],
  ['terminal tombstoned plan', { v292Dfix587_pending: JSON.stringify([{ slotId: SID, sdTerminal: true, sdResolution: 'SERVER_TOMBSTONED_BY_DL2' }]) }], ['fix721 txn DONE', { v292Dfix721_txn: JSON.stringify({ state: 'COMMITTED' }) }]]) {
  const { r } = await prune({ ls }); A(r.released === 4, 'M1: not a recovery signal for this story -> released: ' + label, r); }
for (const [label, k, v] of [['stash', 'v292Dfix402_f911_' + SID, '{}'], ['fix721 txn', 'v292Dfix721_txn', JSON.stringify({ state: 'APPLYING' })], ['SOL1 off', 'v292DfixSOL1Off', '1']]) {
  let q = 0; const X = world({ src: SRC_SHIP, ls: { [MK]: clean(HS.sv1) } });
  X.w.navigator.locks.query = () => { if (!q++) X.data.set(k, v); return Promise.resolve({ held: [], pending: [] }); };
  const r = await X.B.releaseCovered(null, { gapMs: 0 }); const w = k === 'v292DfixSOL1Off' ? 'open-lock-off' : 'recovery-pending';
  A(r.released === 0 && r.refused[w] === 4 && X.data.get(GEN) === genArr() && X.data.has(K.bk1), 'M1/L1: ' + label + ' appeared during the lock query (right before deletion) -> ' + w + ', nothing deleted', r); }
// M2 passcode (server row locked flag, read once through listshadow; fail closed)
await pkeep('M2 passcode story (server row locked, no session token)', { lsRows: [{ id: SID, locked: true, deleted: false }] }, 'passcode', { noRead: true });
await pkeep('M2 listshadow read failed', { lsRows: 'fail' }, 'passcode-unknown', { noRead: true });
await pkeep('M2 no server row for the story', { lsRows: [{ id: SID2, locked: false }] }, 'passcode-unknown', { noRead: true });
await pkeep('M2 server row deleted', { lsRows: [{ id: SID, locked: false, deleted: true }] }, 'not-live', { noRead: true });
{ const X = world({ src: SRC_SHIP, ls: { [MK]: clean(HS.sv1) } }); X.W.listShadowBasisOnce = undefined; X.log.writes.length = 0; const r = await X.B.releaseCovered(null, { gapMs: 0 });
  A(r.released === 0 && X.B.last().kept['passcode-unknown'] === 5 && X.data.has(K.bk1), 'M2: no listshadow port -> passcode-unknown, nothing deleted', { r, kept: X.B.last().kept }); }
// L1 SOL1 off
await pkeep('L1 v292DfixSOL1Off', { ls: { v292DfixSOL1Off: '1' } }, 'open-lock-off', { noRead: true });
// L2 Vault v1 only / v2 state unknown
await pkeep('L2 Vault v1-only hidden story while the Vault v2 is unlocked', { hidden: [SID], vaultUi: { hasVault: true, unlocked: true } }, 'vault-v1', { noRead: true });
await pkeep('L2 Vault v2 hidden but VAULTGATE2 missing', { v2: [SID], noGate2: true, vaultUi: { hasVault: true, unlocked: true } }, 'vault-v2-unknown', { noRead: true });
{ const X = world({ src: SRC_SHIP, v2: [SID], vaultUi: { hasVault: true, unlocked: true }, ls: { [MK]: clean(HS.sv1), chr6_vault_hidden: JSON.stringify({ hidden: [SID] }) } }); const r = await X.B.releaseCovered(null, { gapMs: 0 });
  A(r.released === 0 && X.data.has(K.bk1), 'L2: a v2 story also listed in the v1 cache (chr6_vault_hidden) -> kept', { r, kept: X.B.last().kept }); }
// off
{ const { X, r } = await prune({ ls: { v292DfixBKLESS1BOff: '1' } }); A(r.code === 'off' && r.why === 'kill' && !X.log.writes.length && X.data.get(GEN) === genArr(), 'PRUNE: kill v292DfixBKLESS1BOff -> nothing', r); }
{ const { X, r } = await prune({ ls: { v292DfixBKLESS1Off: '1' } }); A(r.code === 'off' && r.why === 'kill-bkless1' && !X.log.writes.length, 'PRUNE: BKLESS1 kill -> nothing', r); }
{ const { X, r } = await prune({ me: { entitlement: 'member' } }); A(r.code === 'off' && r.why === 'not-owner' && !X.log.writes.length && X.data.get(GEN) === genArr(), 'PRUNE: non-owner -> nothing', r); }
{ const { X, r } = await prune({ me: null }); A(r.code === 'off' && r.why === 'no-account' && !X.log.writes.length, 'PRUNE: no account -> nothing', r); }
{ const X = world({ src: SRC_SHIP, ls: { [MK]: clean(HS.sv1) } }); const armed = X.I.bkless1bArm({ v: 1, kind: 'BKLESS1B', storyId: SID, key: K.bk1, bytes: 1, fnv: 'x', hash: HS.sv1, covered: true, accountId: ACCT, armedAt: Date.now() }); X.I.bkless1bDisarm();
  const X2 = world({ src: SRC_SHIP, me: { entitlement: 'member' } }); const a2 = X2.I.bkless1bArm({ v: 1, kind: 'BKLESS1B', storyId: SID, key: K.bk1, bytes: 1, fnv: 'x', hash: HS.sv1, covered: true, accountId: ACCT, armedAt: Date.now() });
  A(!!armed && a2 === null, 'fix562 arms for the shipped PRUNE (deleteOn) only for the owner', { a: !!armed, b: a2 }); }
// HOME auto run releases
{ const X = world({ src: SRC_SHIP, home: true, search: '?census=1', ls: { v292DfixBKLESS1BDelayMs: '5', [MK]: clean(HS.sv1) } });
  let seen = null; X.B.onSummary(s => { seen = s; });
  for (let i = 0; i < 300 && !seen; i++) await new Promise(z => setTimeout(z, 10));
  const st = X.B.status(), ln = seen && X.B.line(seen);
  A(seen && st.auto && st.auto.code === 'run-release' && st.released === 4 && !X.data.has(K.bk1) && JSON.parse(X.data.get(GEN)).length === 1 && X.data.get(SLOT) === CUR, 'PRUNE HOME auto run: releases the old backups once (code run-release)', { st: st.auto, rel: st.released });
  A(X.hist.calls === 0 && X.cur.calls === 0 && X.puts.length === 0 && X.lsh.calls === 1, 'PRUNE HOME auto run (even with ?census=1): no listhistory / getstory; one listshadow', { h: X.hist.calls, c: X.cur.calls, l: X.lsh.calls });
  A(ln && /消した古い控え: 4 件/.test(ln) && !ln.includes(SID), 'PRUNE HOME: the published summary line carries the released count', ln); }
{ const X = world({ src: SRC_SHIP, home: true, ls: { v292DfixBKLESS1BDelayMs: '5', [MK]: clean(HS.sv1), v292DfixBKLESS1BOff: '1' } });
  for (let i = 0; i < 30; i++) await new Promise(z => setTimeout(z, 10));
  A(X.data.get(GEN) === genArr() && X.data.has(K.bk1) && X.B.status().auto && X.B.status().auto.code === 'off', 'PRUNE HOME auto run with the kill: nothing deleted', X.B.status().auto); }

// ---------- 9. PRUNE1 r4 (Owner decision B, 2026-12-03 21:03): kind 'pull' = the other old backups whose key names the story ----------
// shapes (writers): chr6_bk_home_pull_ahead_<ts>_chr6_slot_<id> (home.html backupAheadSlot, value { at, reason, ls: { chr6_slot_<id>: body } }),
// chr6_bk_fix469_chr6_slot_<id> / chr6_bk_fix489_chr6_slot_<id> (fix469 / fix489 before a speaker fix, value = the body itself).
// PRUNE only: deleted even when longer than the body / another first turn / extra top-level field; every story-level guard still keeps them.
const KP = { home: 'chr6_bk_home_pull_ahead_' + (NOW - 3000e3) + '_chr6_slot_' + SID, f469: 'chr6_bk_fix469_chr6_slot_' + SID, f489: 'chr6_bk_fix489_chr6_slot_' + SID };
const OTHER_T1 = JSON.stringify(Object.assign(JSON.parse(bodyOf(10)), { cast: { hero: { name: '蓮' } }, turns: Array.from({ length: 10 }, (_, i) => ({ inputType: 'SAY', playerText: '声' + i, narrative: '鐘が' + i + '度鳴った。' })) }));
const VP = { home: JSON.stringify({ at: NOW - 3000e3, reason: 'fix659-adopt-cloud', ls: { [SLOT]: bodyOf(12, { longmem: { a: 1 } }) } }), f469: OTHER_T1, f489: bodyOf(9, { cfg: { zzUnknown: 'OLD' } }) };
const PULL_LS = { [KP.home]: VP.home, [KP.f469]: VP.f469, [KP.f489]: VP.f489 };
// never touched: no story id in the key / another writer's shape / a legacy key / a near miss
const NOT_PULL = { ['chr6_bk_cloudsync_del_' + NOW]: JSON.stringify({ [SLOT]: CUR }), ['chr6_bk_home_meta_' + NOW]: '[]', chr6_bk_fix680: CUR, chr6_bk_fix469: CUR, chr6_bk_fix469_chr6: CUR,
  ['chr6_bk_home_pull_ahead_' + NOW + '_chr6']: JSON.stringify({ ls: { chr6: CUR } }), ['chr6_bk_home_pull_ahead_chr6_slot_' + SID]: VP.home, ['chr6_bk_fix469_chr6_slot_' + SID + '_1']: CUR,
  ['chr6_bk_fix458_' + SID + '_' + NOW]: CUR, ['chr6_bk_fix573_hero_' + SID + '_' + NOW]: CUR, ['chr6_bk_fix409_' + NOW]: JSON.stringify({ key: SLOT, blob: CUR }), ['chr6_bk_fix538_' + NOW]: JSON.stringify({ key: SLOT, blob: CUR }),
  ['chr6_bk_fix390']: CUR, ['chr6_bk_p2a_' + NOW]: '[]', ['chr6_bk_cloudsync_' + (NOW + 1)]: '{}', ['chr6_bk_fix489_chr6_slot_' + SID.toUpperCase()]: CUR };
const pullIntact = X => Object.keys(PULL_LS).every(k => X.data.get(k) === PULL_LS[k]);
{ for (const k of Object.keys(KP)) { const sh = world().B._t.shapeOf(KP[k]); A(sh && sh.kind === 'pull' && sh.sid === SID && sh.wrap === (k === 'home'), 'r4 shapeOf: ' + k + ' -> kind pull, story id captured', sh); }
  for (const k of Object.keys(NOT_PULL)) { const sh = world().B._t.shapeOf(k); A(!sh || sh.kind !== 'pull', 'r4 shapeOf: not a pull key: ' + k.replace(SID, '<id>'), sh); } }
{ const keys = UNRELATED().concat(Object.keys(NOT_PULL)); const ls = Object.assign({}, PULL_LS, NOT_PULL); const before = snap(world({ ls: Object.assign({ [MK]: clean(HS.sv1) }, ls) }), keys.concat([MK]));
  const { X, r, fetches } = await prune({ ls });
  A(r && r.ok && r.released === 7 && JSON.stringify(r.refused) === '{}', 'r4 PRUNE: the 3 pull backups (pull-ahead longer than the body + extra top field, fix469 of another first turn, fix489 with a differing cfg) released with the 4 old ones', r);
  A(Object.keys(PULL_LS).every(k => !X.data.has(k)), 'r4 PRUNE: pull-ahead, fix469 and fix489 backups of the CLEAN proven live story removed');
  A(JSON.stringify(snap(X, keys.concat([MK]))) === JSON.stringify(before), 'r4 PRUNE: cloudsync_del / home_meta / fix680 / fix469 without a story id / legacy chr6 / near misses / fix458 / fix573 / fix409 / fix538 / body / side keys byte-identical',
    keys.filter(k => before[k] !== (X.data.has(k) ? X.data.get(k) : null)));
  A(X.log.writes.filter(w => w.startsWith('rem:')).sort().join() === ['rem:' + K.bk1, 'rem:' + K.sv1, 'rem:' + KP.home, 'rem:' + KP.f469, 'rem:' + KP.f489].sort().join(), 'r4 PRUNE: removes exactly the 2 old + 3 pull keys', X.log.writes.filter(w => w.startsWith('rem:')));
  const gl = X.G.gateLog().filter(e => e.intent === 'bkless1b-release'); A(gl.length === 5 && gl.every(e => e.code === 'deleted' && e.scoped === true && e.path === 'BKLESS1B'), 'r4 PRUNE: pull keys deleted through fix562 + the fix569 scoped gate', gl);
  A(fetches() === 0 && X.hist.calls === 0 && X.cur.calls === 0 && X.lsh.calls === 1, 'r4 PRUNE: no cloud read', { f: fetches(), h: X.hist.calls });
  const s = X.B.last(), ln = X.B.line(s); noSecrets(s, 'r4 summary');
  A(s.byKind.pull === 3 && /・置き換え前 3）/.test(ln) && /消した古い控え: 7 件/.test(ln), 'r4 census: pull count in the per-kind breakdown (置き換え前 3)', ln); }
{ const X = world({ src: SRC_SHIP, ls: Object.assign({ [MK]: clean(HS.sv1) }, PULL_LS) }); X.log.writes.length = 0; const s = await run(X);
  A(s.covered === 7 && s.byKind.pull === 3 && X.log.writes.length === 0, 'r4 PRUNE dryRun: counts the 3 pull backups, writes nothing', s); }
// pull alone (no other backups) of a story whose body is shorter than the pull backup: still released (no body-behind for pull)
{ const { X, r } = await prune({ ls: Object.assign({ [GEN]: undefined, [K.bk1]: undefined, [K.bk2]: undefined, [K.bk3]: undefined, [K.sv1]: undefined }, PULL_LS) });
  A(r.released === 3 && Object.keys(PULL_LS).every(k => !X.data.has(k)) && X.data.get(SLOT) === CUR, 'r4: pull backups alone, longer than the body -> released', { r, kept: X.B.last().kept }); }
// keeps: every story-level guard
async function pullKeep(label, o, why, opt) { o = Object.assign({}, o, { ls: Object.assign({}, PULL_LS, o.ls || {}) });
  const { X, r } = await pkeep(label + ' [with pull backups]', o, why, opt);
  A(pullIntact(X), 'r4 keeps pull backups: ' + label, Object.keys(PULL_LS).filter(k => X.data.get(k) !== PULL_LS[k]));
  if (opt && opt.noRead) A(!X.log.reads.some(k => k in PULL_LS), 'r4: pull backup values not read: ' + label, X.log.reads.filter(k => k in PULL_LS));
  return { X, r }; }
await pullKeep('deleted story (tombstone row)', { ls: { chr6_slots_meta: JSON.stringify([{ id: SID, deleted: true, deletedAt: new Date().toISOString() }]) } }, 'not-live', { noRead: true });
await pullKeep('no meta row', { ls: { chr6_slots_meta: '[]' } }, 'not-live', { noRead: true });
await pullKeep('server row deleted', { lsRows: [{ id: SID, locked: false, deleted: true }] }, 'not-live', { noRead: true });
await pullKeep('passcode (session token)', { ss: { ['chr6_storysess_' + SID]: 'tok' } }, 'passcode', { noRead: true });
await pullKeep('passcode (server row locked)', { lsRows: [{ id: SID, locked: true, deleted: false }] }, 'passcode', { noRead: true });
await pullKeep('passcode unknown (listshadow failed)', { lsRows: 'fail' }, 'passcode-unknown', { noRead: true });
await pullKeep('recovery pending (f911 stash)', { ls: { ['v292Dfix402_f911_' + SID]: '{}' } }, 'recovery-pending', { noRead: true });
await pullKeep('recovery pending (fix721 txn)', { ls: { v292Dfix721_txn: JSON.stringify({ state: 'PREPARED' }) } }, 'recovery-pending', { noRead: true });
await pullKeep('SOL1 off', { ls: { v292DfixSOL1Off: '1' } }, 'open-lock-off', { noRead: true });
await pullKeep('Vault v2 hidden, Vault locked', { v2: [SID], vaultUi: { hasVault: true, unlocked: false } }, 'vault-skipped', { noRead: true });
await pullKeep('Vault v1 hidden while v2 unlocked', { hidden: [SID], vaultUi: { hasVault: true, unlocked: true } }, 'vault-v1', { noRead: true });
await pullKeep('Vault v2 pending', { uni: { on: () => true, del: () => 'hold' } }, 'vault-v2-pending', { noRead: true });
await pullKeep('marker not CLEAN', { ls: { [MK]: JSON.stringify({ v: 1, storyId: SID, state: 'DIRTY_LOCAL', lastConfirmed: { serverRev: 9, fingerprint: HS.sv1 }, inFlightSave: null }) } }, 'unsynced');
await pullKeep('no marker', { ls: { [MK]: undefined } }, 'no-marker');
await pullKeep('save in flight', { ls: { [MK]: JSON.stringify({ v: 1, storyId: SID, state: 'CLEAN', lastConfirmed: { serverRev: 9, fingerprint: HS.sv1 }, inFlightSave: { generation: 2 } }) } }, 'in-flight');
await pullKeep('body not proven (body hash != marker fingerprint)', { ls: { [SLOT]: bodyOf(9) } }, 'body-not-in-cloud');
await pullKeep('main body missing', { ls: { [SLOT]: undefined } }, 'body-missing');
await pullKeep('open in another tab', { held: [{ name: 'chronicle:story-open:' + SID }] }, 'open-elsewhere');
{ const { X, r } = await prune({ me: { entitlement: 'member' }, ls: PULL_LS }); A(r.code === 'off' && r.why === 'not-owner' && pullIntact(X) && !X.log.writes.length, 'r4 not the owner: pull backups kept', r); }
{ const { X, r } = await prune({ ls: Object.assign({ v292DfixBKLESS1BOff: '1' }, PULL_LS) }); A(r.code === 'off' && pullIntact(X) && !X.log.writes.length, 'r4 kill v292DfixBKLESS1BOff: pull backups kept', r); }
{ const { X, r } = await prune({ ls: Object.assign({ v292DfixBKLESS1Off: '1' }, PULL_LS) }); A(r.code === 'off' && pullIntact(X) && !X.log.writes.length, 'r4 kill v292DfixBKLESS1Off: pull backups kept', r); }
{ const { X, r } = await prune({ v2: [SID], vaultUi: { hasVault: true, unlocked: true }, ls: PULL_LS });
  A(r.released === 7 && Object.keys(PULL_LS).every(k => !X.data.has(k)), 'r4: Vault v2 story while unlocked -> pull backups released on the device', r); }
// wrappers that are not exactly { ls: { chr6_slot_<this id>: string } } -> kept (pull-wrapper-unknown)
for (const [label, v] of [['ls of another story', JSON.stringify({ ls: { ['chr6_slot_' + SID2]: CUR } })], ['two keys', JSON.stringify({ ls: { [SLOT]: CUR, x: '1' } })], ['not JSON', '{bad'], ['value not a string', JSON.stringify({ ls: { [SLOT]: { turns: [] } } })]]) {
  const { X, r } = await prune({ ls: { [KP.home]: v } }); A(r.released === 4 && X.data.get(KP.home) === v && X.B.last().kept['pull-wrapper-unknown'] === 1, 'r4: pull-ahead wrapper ' + label + ' -> kept (pull-wrapper-unknown)', { r, kept: X.B.last().kept }); }
{ const { X, r } = await prune({ ls: { [KP.f469]: '' } }); A(r.released === 4 && X.data.get(KP.f469) === '' && X.B.last().kept['shape-unknown'] === 1, 'r4: empty fix469 backup -> kept (shape-unknown)', { r, kept: X.B.last().kept }); }
{ const { X, r } = await prune({ ls: { [KP.f469]: bodyOf(7, { storyId: SID2 }) } }); A(r.released === 4 && X.data.has(KP.f469) && X.B.last().kept['owner-foreign'] === 1, 'r4: fix469 backup that names another story -> kept (owner-foreign)', { r, kept: X.B.last().kept }); }
{ const { X, r } = await prune({ ls: Object.assign({ ['chr6_bk_fix469_chr6_slot_' + SID2]: bodyOf(2), [MK]: clean(HS.sv1) }, PULL_LS) });
  A(X.data.get('chr6_bk_fix469_chr6_slot_' + SID2) === bodyOf(2) && X.B.last().kept['no-marker'] === 1 && r.released === 7, 'r4: a pull backup of another story (no CLEAN marker there) kept while this story\'s are released', { r, kept: X.B.last().kept }); }
// delete-time re-checks (during the Web Locks query)
for (const [label, mut, why] of [['marker moved', d => d.set(MK, clean(HS.gA)), 'marker-moved'], ['body changed', d => d.set(SLOT, bodyOf(8, { mode: 'z' })), 'body-changed'],
  ['pull value changed', d => d.set(KP.f469, VP.f469 + ' '), 'changed'], ['recovery stash appeared', d => d.set('v292Dfix402_f911_' + SID, '{}'), 'recovery-pending']]) {
  let q = 0; const X = world({ src: SRC_SHIP, ls: Object.assign({ [MK]: clean(HS.sv1), [GEN]: '[]', [K.bk1]: undefined, [K.bk2]: undefined, [K.bk3]: undefined, [K.sv1]: undefined }, PULL_LS) });
  X.w.navigator.locks.query = () => { if (!q++) mut(X.data); return Promise.resolve({ held: [], pending: [] }); };
  const r = await X.B.releaseCovered(null, { gapMs: 0 });
  const left = Object.keys(PULL_LS).filter(k => X.data.has(k));
  A(r.refused[why] >= 1 && (why === 'changed' ? left.length === 1 && left[0] === KP.f469 : left.length === 3), 'r4 delete-time re-check: ' + label + ' -> ' + why + ', kept', { r, left }); }
// stage B / B2 (prune constant off): pull backups are not candidates, values not read
{ const X = world({ src: SRC_DEL, ls: Object.assign({ [MK]: clean(HS.sv1) }, PULL_LS) }); X.log.reads.length = 0; const s = await run(X);   // dry-run: no gate call (fix562's own inventory reads every key when a deletion goes through it)
  A(s.kept['pull-prune-only'] === 3 && s.byKind.pull === 0 && !X.log.reads.some(k => k in PULL_LS), 'r4: prune constant off (stage B) -> pull backups not candidates, values not read', { s, reads: X.log.reads.filter(k => k in PULL_LS) });
  const r = await X.B.releaseCovered(null, { gapMs: 0 }); A(pullIntact(X) && X.B.last().kept['pull-prune-only'] === 3 && !Object.keys(r.refused).some(k => /pull/.test(k)), 'r4: prune constant off (stage B delete) -> pull backups kept', { r, kept: X.B.last().kept }); }
// fix562 'bkless1b-release' with pull keys
{ const ls = Object.assign({}, PULL_LS, NOT_PULL, { ['chr6_bk_fix469_chr6_slot_' + SID2]: bodyOf(2) });
  for (const k of Object.keys(KP)) { const r = attempt({ ls }, { key: KP[k], p: { pull: true } }); A(r.allow && r.gate === 'deleted' && r.gone, 'r4 fix562/fix569: pull proof for ' + k + ' -> allowed, deleted', r); }
  for (const [label, opt, o] of [['pull key without proof.pull', { key: KP.f469 }], ['pull proof for another story\'s pull key', { key: 'chr6_bk_fix469_chr6_slot_' + SID2, p: { pull: true } }],
    ['proof story id SID2 for this story\'s pull key', { key: KP.f469, p: { pull: true, storyId: SID2 } }], ['guard key with proof.pull', { key: K.bk1, p: { pull: true } }],
    ['pull proof marked b2', { key: KP.f469, p: { pull: true, b2: true } }, { src: SRC_B2, ls: Object.assign({ v292DfixBKLESS1B2Only: SID }, ls) }]].concat(Object.keys(NOT_PULL).map(k => ['not a pull key ' + k.replace(SID, '<id>'), { key: k, p: { pull: true } }]))) {
    const r = attempt(o || { ls }, opt); A(!r.allow && r.why === 'key-not-in-proof' && !r.gone, 'r4 fix562 refuses: ' + label + ' (key-not-in-proof)', r); }
  { const r = attempt({ ls: Object.assign({ [MK]: clean(HS.sv1) }, ls) }, { key: KP.f469, p: { pull: true } }); A(!r.allow && r.why === 'proof-not-clean' && !r.gone, 'r4 fix562: pull proof whose hash is not the marker fingerprint -> proof-not-clean (L3 kept)', r); }
  { const r = attempt({ ls: Object.assign({ chr6_slots_meta: JSON.stringify([{ id: SID, deleted: true }]) }, ls) }, { key: KP.f469, p: { pull: true } }); A(!r.allow && r.why === 'not-live-story' && !r.gone, 'r4 fix562: pull key of a deleted story -> not-live-story', r); } }

// ---------- 6. sources ----------
{ const BK = rd('v292DfixBKLESS1-release.js');
  const want = ['function vaultWhy', 'function markerProof', 'function fpOf', 'function turnsN', 'var REC_TOP', 'var CFG_ALLOW', 'var NONSTORY', 'function nonRecordCfg', 'function lossWhy'];
  const grab = (s, start) => { const i = s.indexOf(start); if (i < 0) return null; let j = s.indexOf('\n  function ', i + 5), k = s.indexOf('\n  var ', i + 5); const ends = [j, k, s.indexOf('\n  /*', i + 5)].filter(x => x > 0); return s.slice(i, Math.min(...ends)).replace(/\/\*[\s\S]*?\*\//g, '').trim(); };
  for (const w of want) { const a = grab(BK, w), b = grab(SRC, w); A(a && b && a === b, 'same text as BKLESS1: ' + w, { a: a && a.slice(0, 80), b: b && b.slice(0, 80) }); }
  const go = /var BK_OWNER_GO = (true|false);/.exec(BK), fo = /var BKB_FOLLOW_OWNER_GO = (true|false);/.exec(SRC);
  A(go && fo && go[1] === fo[1], 'BKB_FOLLOW_OWNER_GO equals BKLESS1 BK_OWNER_GO', { go: go && go[1], fo: fo && fo[1] });
  A(SRC.split('var BKB_VAULT_GO = false;').length === 2, 'BKB_VAULT_GO = false');
  const code = SRC.replace(/\/\*[\s\S]*?\*\//g, '');
  A(!/\bfetch\s*\(/.test(code) && !/removeItem/.test(code) && !/console\./.test(code), 'BKLESS1B: no fetch, no removeItem (deletes only through the fix569 gate), no console logging');
  const home = fs.readFileSync(path.join(root, 'home.html'), 'latin1'), idx = fs.readFileSync(path.join(root, 'index.html'), 'latin1');
  const a = home.indexOf('<script src="v292DfixBKLESS1B-old.js?cb=20261203-pr2"></script>'), b = home.indexOf('<script src="v292DfixRESTORE1-restore.js'), c = home.indexOf('<script src="v292Dfix697-shadow-story-commit.js?cb=');   /* FORK1 bumped the cb (fix697 gained copyHistoryOnce); the order is what matters */
  A(a > b && b > 0 && c > 0 && c < a, 'home.html loads BKLESS1B (after RESTORE1, after fix697 with projectionV2From)', { a, b, c });
  A(!idx.includes('v292DfixBKLESS1B'), 'index.html does not load BKLESS1B');
  A(/__v292DfixBKLESS1B[\s\S]{0,400}onSummary[\s\S]{0,300}'bkless1b'/.test(home) && /census=1/.test(home), 'home.html: ?census=1 line with mark bkless1b'); }

await historyContract(root,SID,A,fs.readFileSync(path.join(root,'v292Dfix697-shadow-story-commit.js'),'utf8'),'devold');
console.log(fail ? fail + ' FAIL / ' + n : 'OK bkless1b ' + n + ' checks'); process.exit(fail ? 1 : 0);
