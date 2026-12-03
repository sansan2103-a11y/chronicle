// BKLESS1B r2 (stage B2, GPT #127-ZR) integration: the REAL client deposit path against the REAL Worker module (v46.63-devold candidate).
// Optional (needs the Worker file and its node harness) -> NOT registered in run_all.mjs. Synthetic story and synthetic account only.
// In node, no browser: the real KEY1 / fix569 / fix562 / fix743 / fix697 / BKLESS1B (BKB2_GO patched to true, as the unit test does) run in a vm
// sandbox with a fake localStorage; fix697's own postSaveOnce -> fetch(proxyUrl() + '/save') is routed to the Worker's fetch handler in this
// process (D1 = in-memory node:sqlite, KV = in-memory map; the Worker's own outbound fetch is denied). Nothing is deployed.
//   node tests/b2_integration.mjs --worker=<w_v4663_devold.js> --harness=<dir with harness.mjs + prod_schema.sql> [--verbose]
// Scenarios (each in a fresh Worker + device):
//   ok      success: a generation and a guard backup not in the cloud -> putdevold 200 (serverHash == device hash) -> listhistory readback ->
//           released (generation removed from the same __gen_ array, guard removed via fix562 'bkless1b-release' + fix569); D1 devold rows carry
//           exactly the device hash; the devold row is restorable on the real Worker (putcanonical restoreFrom kind devold); formal deletion
//           (deletestory2) removes the devold rows and an old device's putdevold afterwards is 404 (no resurrection).
//   dup     two backups with the same content: the first is deposited, the second answers dup:true kind devold -> both released, one D1 row.
//   duplast (race) a 'last' row with the same hash appears between the survey and putdevold -> the Worker does NOT answer dup (only devold
//           rows count) -> a new devold row -> released (or kept if the deposit fails); the version is never lost after 'last' rotates away.
//   nores   not restorable (the cloud's current version has a character the backup lacks / the title differs) -> no putdevold, kept.
//   hash    hash mismatch (record altered in transit) -> 409 devold-hash-mismatch -> kept, nothing written.
//   full    5 devold rows already -> 409 devold-full -> kept; the 5 rows unchanged.
//   del     story deleted on the server before the run (404 listhistory -> no send) and between the survey and putdevold (404) -> kept, no row.
//   net     network failure on putdevold / on the readback -> kept.
//   hold    the shipped constant (BKB2_GO=false) with the test key -> nothing sent; the shipped dry-run reads getstory only with ?census=1.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), site = path.join(here, '..');
const args = process.argv.slice(2), opt = n => { const a = args.find(x => x === '--' + n || x.startsWith('--' + n + '=')); return a === undefined ? null : (a.includes('=') ? a.split('=').slice(1).join('=') : true); };
const VERBOSE = !!opt('verbose'), WFILE = opt('worker'), HDIR = opt('harness');
if (!WFILE || !HDIR || !fs.existsSync(WFILE) || !fs.existsSync(path.join(HDIR, 'harness.mjs'))) { console.log('SKIP: pass --worker=<Worker .js> --harness=<dir with harness.mjs>'); process.exit(3); }
const H = await import(pathToFileURL(path.join(HDIR, 'harness.mjs')).href);
const LOG = console.log.bind(console); console.log = () => {}; console.warn = () => {}; console.error = () => {};
const NET = []; globalThis.fetch = async function (input) { NET.push(String(input && input.url || input)); return new Response('{"error":"QA_EGRESS_DENIED"}', { status: 502 }); };

const rd = f => fs.readFileSync(path.join(site, f), 'utf8');
const SRC_SHIP = rd('v292DfixBKLESS1B-old.js');   // PRUNE1: B2 runs with the prune constant off (with it on, B2 has nothing to deposit)
if (SRC_SHIP.split('var BKB_PRUNE_GO = true;').length !== 2) throw new Error('BKB_PRUNE_GO = true not found exactly once');
const SRC = SRC_SHIP.replace('var BKB_PRUNE_GO = true;', 'var BKB_PRUNE_GO = false;');
if (SRC.split('var BKB2_GO = false;').length !== 2) throw new Error('BKB2_GO = false not found exactly once');
const SRC_B2 = SRC.replace('var BKB2_GO = false;', 'var BKB2_GO = true;');
const FILES = ['v292DfixKEY1-story-key.js', 'v292Dfix569-gc-shadow.js', 'v292Dfix562-backup-inventory.js', 'v292Dfix743-cc2-client.js', 'v292Dfix697-shadow-story-commit.js'];
const sha = s => crypto.createHash('sha256').update(String(s), 'utf8').digest('hex');
const R = []; let TAG = '';
const A_ = (name, ok, d) => { R.push({ tag: TAG, name, ok: !!ok }); LOG((ok ? 'PASS ' : 'FAIL ') + '[' + TAG + '] ' + name + (d !== undefined && (!ok || VERBOSE) ? '  -> ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')); };
const INFO = (name, d) => LOG('INFO [' + TAG + '] ' + name + '  -> ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900));

// ---------------- synthetic story ----------------
const SID = 'sb2int0001', TITLE = '港町の物語', SLOT = 'chr6_slot_' + SID, GEN = '__gen_chr6_slot_' + SID, MK = 'v292Dfix402_f781g_' + SID, NOW = Date.now();
const LINES = ['潮の匂いが路地の奥まで届いていた。', '千代は帳場の灯りを少しだけ絞った。', '遠くで汽笛が二度鳴り、犬が吠えた。', '凪は懐の手紙を確かめ、歩き出した。'];
const bodyOf = (turns, o) => { o = o || {}; return JSON.stringify({ cfg: { authorNote: '港町の一夜。', toneKey: 'calm', artStyle: 'anime' },
  cast: { hero: { name: '凪' }, npcs: [{ name: '千代' }].concat(o.extra ? [{ name: '新顔の男' }] : []) }, scene: { loc: '波止場' }, mode: o.mode || 'x',
  turns: Array.from({ length: turns }, (_, i) => ({ inputType: 'DO', playerText: '行動' + (i + 1), narrative: '第' + (i + 1) + '場。' + LINES[i % LINES.length] + (o.tag || '') })) }); };
const SIDE = { ['chr6_relations_' + SID]: JSON.stringify({ 千代: '知人' }), ['chr6_char_states_' + SID]: JSON.stringify({ 千代: { hp: 3 } }), ['v292Dfix307Roster_slot_' + SID]: JSON.stringify([{ name: '千代', status: 'alive' }]) };
const META = (title) => JSON.stringify([{ id: SID, name: title || TITLE, key: SLOT }]);
const V = { gA: bodyOf(6), gB: bodyOf(5, { mode: 'y' }), bk1: bodyOf(7, { tag: '（控え）' }), cur: bodyOf(8), curX: bodyOf(8, { extra: true }) };
const K = { bk1: 'chr6_bk_guard_' + SID + '_' + (NOW - 7200e3), bk2: 'chr6_bk_saveto_' + SID + '_' + (NOW - 7100e3) };
const genArr = (list) => JSON.stringify(list || [{ t: NOW - 5000e3, turns: 6, data: V.gA }, { t: NOW - 5100e3, turns: 5, data: V.gB }]);

// ---------------- the client in a vm ----------------
function client(o) {
  const data = new Map(Object.entries(o.ls).filter(([, v]) => v !== undefined)), log = { writes: [] };
  const Proto = function () {};
  Proto.prototype.getItem = function (k) { k = String(k); return data.has(k) ? data.get(k) : null; };
  Proto.prototype.setItem = function (k, v) { log.writes.push('set:' + k); data.set(String(k), String(v)); };
  Proto.prototype.removeItem = function (k) { log.writes.push('rem:' + k); data.delete(String(k)); };
  Proto.prototype.key = function (i) { const a = [...data.keys()]; return i < a.length ? a[i] : null; };
  Proto.prototype.clear = function () { data.clear(); };
  const ls = new Proxy(new Proto(), { get(t, p) { if (p === 'length') return data.size; if (p in Proto.prototype) return t[p]; return data.has(p) ? data.get(p) : undefined; },
    ownKeys() { return [...data.keys()]; }, getOwnPropertyDescriptor(t, p) { return data.has(p) ? { value: data.get(p), enumerable: true, configurable: true, writable: true } : undefined; } });
  const me = { accountId: o.accountId, status: 'active', entitlement: 'owner' };
  const w = { localStorage: ls, Storage: Proto, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    console: { log() {}, warn() {}, error() {}, info() {} }, Date, JSON, Math, Promise, Object, Array, String, Number, Uint8Array, TextEncoder, crypto: globalThis.crypto,
    AbortController, Headers, Request, Response, URL,
    setTimeout: (f, ms) => { const t = setTimeout(f, ms || 0); if (t && t.unref) t.unref(); return t; }, clearTimeout: t => clearTimeout(t), setInterval() { return 0; }, clearInterval() {},
    location: { pathname: '/unit', search: o.search || '', href: 'https://b2-int.pages.dev/unit', origin: 'https://b2-int.pages.dev' },
    document: { readyState: 'complete', addEventListener() {}, hidden: false, getElementById: () => null, createElement() { throw new Error('no script injection'); } },
    navigator: { locks: { query: () => Promise.resolve({ held: [], pending: [] }) }, userAgent: 'node-b2-int' }, addEventListener() {},
    fetch: (u, opts) => o.fetch(u, opts) };
  w.window = w; w.self = w;
  w.__v292Dfix893 = { serverMe: () => me, active: true };
  w.__chronicleStoryLifecycle = { tombstoneBarrierReady: true };
  w.__v292Dfix889 = { isHidden: () => false, hiddenIds: () => [] };
  vm.createContext(w);
  for (const f of FILES) vm.runInContext(rd(f), w, { filename: f });
  vm.runInContext(o.src || SRC_B2, w, { filename: 'v292DfixBKLESS1B-old.js' });
  return { w, data, log, B: w.__v292DfixBKLESS1B, W: w.__v292Dfix697, CC2: w.__v292DfixCC2 };
}

// ---------------- the real Worker ----------------
const ENV0 = { CHR_VAULT2_SCHEMA: '1', CHR_VAULT2_ARMED: '1', CHR_VAULT2_OWNER_ONLY: '1', VAULT2_SESSION_SECRET: crypto.randomBytes(32).toString('hex'), CHR_ASSET_V2: '1' };
async function world(o) {
  o = o || {};
  const W0 = await H.loadWorker(path.resolve(WFILE));   /* fresh module per world (module-level D1 init state) */
  const ENV = H.baseEnv({ ...ENV0 }), A = await H.makeAccount(W0, ENV, { entitlement: 'owner' });
  await H.call(W0, ENV, { method: 'GET', path: '/auth/me', cookie: A.sid });
  const db = ENV.DB.__db, U = 'acct:' + A.accountId;
  const keep = () => db.prepare('UPDATE account_session SET expires_at=?').run(Date.now() + 86400e3);
  const op = async body => { keep(); return H.call(W0, ENV, { body, cookie: A.sid }); };
  const row = () => { const r = db.prepare('SELECT rev, content_hash, authority, deleted, blob, title FROM story_shadow WHERE u=? AND story_id=?').get(U, SID); return r ? { ...r } : null; };
  const hist = () => db.prepare('SELECT kind, rev, saved_at, turn_count, content_hash, blob FROM story_history WHERE u=? AND story_id=? ORDER BY kind, rev').all(U, SID).map(r => ({ ...r }));
  const X = { ENV, A, db, U, op, row, hist, api: [], before: null, failOp: null };
  /* fix697 postSaveOnce -> fetch(proxyUrl() + '/save', { method, headers, body }) -> the Worker (session cookie + Origin + csrf as the app sends them) */
  X.fetch = async (u, opts) => {
    const url = String(u);
    if (!/\/save$/.test(url)) { X.api.push({ blocked: url }); throw new TypeError('blocked'); }
    let body = null; try { body = JSON.parse(opts.body); } catch (e) {}
    const rec = { op: body && body.op, id: body && body.id, status: 0, j: null }; X.api.push(rec);
    if (X.before) await X.before(rec.op, body);
    if (X.failOp && X.failOp(rec.op)) { rec.status = -1; throw new TypeError('Failed to fetch (simulated)'); }
    const h = new Headers(opts.headers || {}); h.set('Origin', H.ORIGIN); h.set('x-chronicle-csrf', '1'); h.set('Cookie', '__Host-chr_sess=' + A.sid); keep();
    const req = new Request('https://novel-proxy.test/save', { method: 'POST', headers: h, body: JSON.stringify(body) });
    const waits = []; const ctx = { waitUntil: p => waits.push(Promise.resolve(p).catch(() => {})), passThroughOnException() {} };
    const res = await W0.fetch(req, ENV, ctx); await Promise.all(waits);
    const text = await res.text(); rec.status = res.status; try { rec.j = JSON.parse(text); } catch (e) {}
    return new Response(text, { status: res.status, headers: { 'Content-Type': 'application/json' } });
  };
  /* device */
  const meta = META(o.metaTitle);
  const base = Object.assign({ chr6_slots_meta: meta, [SLOT]: V.cur, [GEN]: genArr(o.gen), [K.bk1]: V.bk1,
    v292Dfix837_sess: JSON.stringify({ sid: A.sid, acct: A.accountId, ent: 'owner', ts: Date.now() }), v292DfixBKLESS1B2Only: SID }, SIDE, o.ls || {});
  X.C = client({ ls: base, accountId: A.accountId, fetch: X.fetch, src: o.src, search: o.search });
  /* records built by the real fix743 builder (as the device would send them), title from the server-side title (TITLE) */
  X.recordOf = (bodyRaw, title) => { const g = k => (k === SLOT ? bodyRaw : (k === 'chr6_slots_meta' ? META(title || TITLE) : (X.C.data.has(k) ? X.C.data.get(k) : null)));
    const b = X.C.CC2.buildSchema2Record({ nativeGet: g }, SID); if (!b.record) throw new Error('builder hold ' + JSON.stringify(b.hold)); return JSON.parse(JSON.stringify(b.record)); };
  /* seed through the real Worker: putstory (schema 1, 1 turn) -> promotestory -> putcanonical for each version (last = current) */
  const vers = o.versions || [V.gA, V.cur], first = JSON.parse(vers[0]); first.turns = first.turns.slice(0, 1);
  const st = [];
  let r = await op({ op: 'putstory', id: SID, baseStoryRev: 0, record: { title: TITLE, body: first, sidecar: { aiInstr: null, genderMap: null } } }); st.push(r.status);
  let cur = row(); r = await op({ op: 'promotestory', id: SID, expectedRev: cur.rev, expectedHash: cur.content_hash }); st.push(r.status);
  for (let i = 0; i < vers.length; i++) { cur = row(); r = await op({ op: 'putcanonical', id: SID, expectedRev: cur.rev, expectedHash: cur.content_hash, record: X.recordOf(vers[i]), mid: 'seed-' + i, clientCanonicalSchemaMax: 2 }); st.push(r.status); }
  if (st.some(s => s !== 200)) throw new Error('seed ' + JSON.stringify(st) + ' ' + r.text.slice(0, 300));
  cur = row();
  X.C.data.set(MK, JSON.stringify({ v: 1, storyId: SID, state: 'CLEAN', localGeneration: 2, lastConfirmed: { serverRev: cur.rev, fingerprint: cur.content_hash }, inFlightSave: null }));
  X.api.length = 0;
  return X;
}
const calls = (X, op) => X.api.filter(a => a.op === op);
const dvRows = X => X.hist().filter(h => h.kind === 'devold');
const dep = X => X.C.B.depositOld(null, { gapMs: 0 });
const genItems = X => { try { return JSON.parse(X.C.data.get(GEN)); } catch (e) { return null; } };
const hasGen = (X, data) => (genItems(X) || []).some(x => x.data === data);
const devHash = async (X, raw) => { const r = await X.C.B._t.backupHashes(SID, raw); return r.hs ? r.hs[r.dep] : null; };
const sanity = async (X) => { const ch = await new Promise(res => X.C.W.contentHashV2(SID, h => res(h))); return ch === X.row().content_hash; };

// ============ ok: success deposit + release ============
TAG = 'ok';
{ const X = await world();
  A_('seed: the device V2 hash of the current body == the Worker content_hash (same hash domain)', await sanity(X));
  const hB = await devHash(X, V.gB), h1 = await devHash(X, V.bk1);
  const H0 = X.hist(); A_('seed: gB and bk1 are not in the cloud (no story_history row with their hash)', !H0.some(h => h.content_hash === hB || h.content_hash === h1), H0.map(h => h.kind + ':' + h.turn_count));
  const s0 = X.C.data.get(SLOT), g0 = X.C.data.get(GEN);
  const r = await dep(X); INFO('run', r);
  const pd = calls(X, 'putdevold');
  A_('two putdevold requests, both 200 ok dup:false kind devold', pd.length === 2 && pd.every(p => p.status === 200 && p.j.ok === true && p.j.dup === false && p.j.kind === 'devold'), pd.map(p => [p.status, p.j && p.j.errorCode]));
  A_('serverHash from the real Worker == the hash the device computed (gB and bk1)', pd.map(p => p.j.serverHash).sort().join() === [hB, h1].sort().join());
  const D = dvRows(X);
  A_('D1: 2 devold rows; content_hash == sha256(blob) == device hash; turn_count right', D.length === 2 && D.every(d => sha(d.blob) === d.content_hash) && D.map(d => d.content_hash).sort().join() === [hB, h1].sort().join() && D.map(d => d.turn_count).sort().join() === '5,7', D.map(d => [d.rev, d.turn_count]));
  A_('D1: devold saved_at = the device time of the backup (generation t / guard key time)', D.some(d => d.saved_at === NOW - 5100e3) && D.some(d => d.saved_at === NOW - 7200e3), D.map(d => d.saved_at - NOW));
  A_('readback: a listhistory after each putdevold', X.api.map(a => a.op).join(',') === 'listhistory,getstory,putdevold,listhistory,putdevold,listhistory', X.api.map(a => a.op));
  A_('released 2: gB removed from the same __gen_ array (gA kept), guard bk1 removed', r.ok && r.deposited === 2 && r.released === 2 && !hasGen(X, V.gB) && hasGen(X, V.gA) && !X.C.data.has(K.bk1), r);
  A_('the main slot is untouched; nothing else written but the __gen_ key and the guard removal', X.C.data.get(SLOT) === s0 && X.C.log.writes.filter(x => x !== 'set:' + GEN && x !== 'rem:' + K.bk1).length === 0 && g0 !== X.C.data.get(GEN), X.C.log.writes);
  const sum = X.C.B.last(), t = JSON.stringify(sum) + X.C.B.line(sum);
  A_('summary / census line: counts only (no id, hash, key, title)', !t.includes(SID) && !t.includes(hB) && !t.includes(h1) && !t.includes('chr6_') && !t.includes('港町'), t.slice(0, 300));
  /* restorable on the real Worker: gethistory devold -> putcanonical restoreFrom kind devold */
  const d = D.find(x => x.content_hash === hB);
  const gh = await X.op({ op: 'gethistory', id: SID, kind: 'devold', rev: d.rev, clientCanonicalSchemaMax: 2 });
  const c0 = X.row();
  const rs = await X.op({ op: 'putcanonical', id: SID, expectedRev: c0.rev, expectedHash: c0.content_hash, record: gh.json.record, mid: 'rs-int-1', restoreFrom: { rev: d.rev, kind: 'devold', hash: d.content_hash }, clientCanonicalSchemaMax: 2 });
  A_('restorable: gethistory devold 200 + putcanonical restoreFrom devold 200; current = the devold blob; devold rows kept', gh.status === 200 && rs.status === 200 && X.row().content_hash === hB && dvRows(X).length === 2, { gh: gh.status, rs: rs.status, e: rs.json && rs.json.errorCode });
  /* formal deletion removes devold rows; an old device cannot resurrect them */
  const c1 = X.row(); const dl = await X.op({ op: 'deletestory2', id: SID, expectedRev: c1.rev, expectedHash: c1.content_hash, expectedAuthority: c1.authority, deleteOpId: 'op-int-del', clientCanonicalSchemaMax: 2 });
  A_('deletestory2: 200 and no story_history row of the story is left (devold included)', dl.status === 200 && X.hist().length === 0, { st: dl.status, e: dl.json && dl.json.errorCode, n: X.hist().length });
  const old = await X.op({ op: 'putdevold', id: SID, record: X.recordOf(V.gB), deviceHash: hB, clientCanonicalSchemaMax: 2 });
  A_('old device after deletion: putdevold -> 404 not-found, no row', old.status === 404 && X.hist().length === 0, { st: old.status, e: old.json && old.json.errorCode });
}

// ============ dup: same content in two backups ============
TAG = 'dup';
{ const X = await world({ ls: { [K.bk1]: undefined, [K.bk2]: V.gB } });   // saveto backup with exactly the generation gB's content
  const hB = await devHash(X, V.gB);
  const r = await dep(X); INFO('run', r); const pd = calls(X, 'putdevold');
  A_('first putdevold 200 dup:false, second 200 dup:true kind devold same rev', pd.length === 2 && pd[0].j.dup === false && pd[1].j.dup === true && pd[1].j.kind === 'devold' && pd[1].j.rev === pd[0].j.rev && pd.every(p => p.j.serverHash === hB), pd.map(p => p.j));
  A_('one devold row in D1; both backups released', dvRows(X).length === 1 && r.deposited === 1 && r.dup === 1 && r.released === 2 && !hasGen(X, V.gB) && !X.C.data.has(K.bk2), r);
}

// ============ duplast: race, a 'last' row with the same hash appears before putdevold ============
TAG = 'duplast';
{ const X = await world({ ls: { [K.bk1]: undefined } });
  const hB = await devHash(X, V.gB), rB = X.recordOf(V.gB);
  X.before = async (op) => { if (op !== 'putdevold') return; X.before = null;
    /* another device: the canonical row becomes gB's content and then moves on -> the Worker copies gB into 'last' (normal save rotation kind) */
    let c = X.row(); let q = await X.op({ op: 'putcanonical', id: SID, expectedRev: c.rev, expectedHash: c.content_hash, record: rB, mid: 'other-1', clientCanonicalSchemaMax: 2 });
    c = X.row(); q = await X.op({ op: 'putcanonical', id: SID, expectedRev: c.rev, expectedHash: c.content_hash, record: X.recordOf(V.cur), mid: 'other-2', clientCanonicalSchemaMax: 2 });
    INFO('other device', { last: X.hist().filter(h => h.content_hash === hB).map(h => h.kind) }); };
  const r = await dep(X); INFO('run', r); const pd = calls(X, 'putdevold');
  const kinds = X.hist().filter(h => h.content_hash === hB).map(h => h.kind).sort().join();
  INFO('putdevold answer', pd[0] && pd[0].j && { dup: pd[0].j.dup, kind: pd[0].j.kind });
  const deposited = pd.length === 1 && pd[0].status === 200 && pd[0].j.dup === false && pd[0].j.kind === 'devold' && pd[0].j.serverHash === hB;
  A_("same hash only under 'last': not a dup -> stored as its own devold row (dup:false kind devold); never a dup of another kind", deposited && kinds === 'devold,last' && !pd.some(p => p.j && p.j.dup === true && p.j.kind !== 'devold'), { r, kinds, pd: pd.map(p => p.j) });
  A_('released after the devold read-back (or kept if the deposit failed): the version is on the device or in a devold row',
    (r.released === 1 && !hasGen(X, V.gB) && dvRows(X).some(d => d.content_hash === hB)) || (r.released === 0 && hasGen(X, V.gB)), r);
  /* 'last' rotates away after normal saves; the devold row stays */
  for (let i = 0; i < 4; i++) { const c = X.row(); await X.op({ op: 'putcanonical', id: SID, expectedRev: c.rev, expectedHash: c.content_hash, record: X.recordOf(bodyOf(9 + i)), mid: 'later-' + i, clientCanonicalSchemaMax: 2 }); }
  const after = X.hist().filter(h => h.content_hash === hB).map(h => h.kind);
  INFO('after 4 more saves, rows with that hash', after);
  A_('after normal saves rotate last away, the version is never lost (devold row in the cloud, or the backup still on the device)', !after.includes('last') && (after.includes('devold') || hasGen(X, V.gB)), { after, onDevice: hasGen(X, V.gB) });
}

// ============ nores: not restorable -> no putdevold ============
TAG = 'nores';
{ const X = await world({ versions: [V.gA, V.curX], ls: { [SLOT]: V.curX } });   // the cloud's current version has 新顔の男; the backups do not
  const H0 = JSON.stringify(X.hist()), g0 = X.C.data.get(GEN);
  const r = await dep(X); INFO('run', r); const s = X.C.B.last();
  A_('cast: no putdevold, b2kept not-restorable, backups kept, D1 unchanged', calls(X, 'putdevold').length === 0 && s.b2kept['not-restorable'] === 2 && X.C.data.get(GEN) === g0 && X.C.data.has(K.bk1) && JSON.stringify(X.hist()) === H0 && r.released === 0, { r, kept: s.b2kept });
}
{ const X = await world({ metaTitle: '別の題名' });   // device title differs from the cloud's current title
  const g0 = X.C.data.get(GEN);
  const r = await dep(X); const s = X.C.B.last();
  A_('title differs: no putdevold, kept (not-restorable)', calls(X, 'putdevold').length === 0 && (s.b2kept['not-restorable'] || 0) >= 1 && X.C.data.get(GEN) === g0 && X.C.data.has(K.bk1) && r.released === 0, { r, kept: s.b2kept, cov: s.kept });
}

// ============ hash: mismatch ============
TAG = 'hash';
{ const X = await world({ ls: { [K.bk1]: undefined } });
  X.before = async (op, body) => { if (op === 'putdevold') body.record.body.turns[0].narrative += '（改変）'; };
  const g0 = X.C.data.get(GEN), r = await dep(X); INFO('run', r); const pd = calls(X, 'putdevold');
  A_('409 devold-hash-mismatch -> kept, no devold row, no readback', pd.length === 1 && pd[0].status === 409 && pd[0].j.errorCode === 'devold-hash-mismatch' && dvRows(X).length === 0 && X.C.data.get(GEN) === g0 && r.released === 0 && r.refused['srv-devold-hash-mismatch'] === 1 && calls(X, 'listhistory').length === 1, { r, pd: pd.map(p => [p.status, p.j && p.j.errorCode]) });
}

// ============ full: 5 devold rows already ============
TAG = 'full';
{ const X = await world({ ls: { [K.bk1]: undefined } });
  for (let i = 0; i < 5; i++) { const rec = X.recordOf(bodyOf(3, { tag: 'pre' + i }));
    const m = await X.op({ op: 'putdevold', id: SID, record: rec, deviceHash: '0'.repeat(64), clientCanonicalSchemaMax: 2 });
    const q = await X.op({ op: 'putdevold', id: SID, record: rec, deviceHash: m.json.serverHash, clientCanonicalSchemaMax: 2 }); if (q.status !== 200) throw new Error('prefill ' + q.status); }
  const D0 = JSON.stringify(dvRows(X)), g0 = X.C.data.get(GEN); X.api.length = 0;
  const r = await dep(X); INFO('run', r); const pd = calls(X, 'putdevold');
  A_('409 devold-full -> kept; the 5 old devold rows unchanged (no auto-deletion)', pd.length === 1 && pd[0].status === 409 && pd[0].j.errorCode === 'devold-full' && JSON.stringify(dvRows(X)) === D0 && dvRows(X).length === 5 && X.C.data.get(GEN) === g0 && r.released === 0, { r, pd: pd.map(p => [p.status, p.j && p.j.errorCode]) });
}

// ============ del: deleted story ============
TAG = 'del';
{ const X = await world();
  const c = X.row(); await X.op({ op: 'deletestory2', id: SID, expectedRev: c.rev, expectedHash: c.content_hash, expectedAuthority: c.authority, deleteOpId: 'op-del-a', clientCanonicalSchemaMax: 2 });
  const g0 = X.C.data.get(GEN); X.api.length = 0;
  const r = await dep(X); INFO('run', r);
  A_('deleted before the run: listhistory 404 -> no getstory, no putdevold, kept', calls(X, 'listhistory').length === 1 && calls(X, 'listhistory')[0].status === 404 && calls(X, 'getstory').length === 0 && calls(X, 'putdevold').length === 0 && X.C.data.get(GEN) === g0 && X.C.data.has(K.bk1) && X.hist().length === 0, { r, api: X.api.map(a => [a.op, a.status]) });
}
{ const X = await world();
  X.before = async (op) => { if (op !== 'putdevold') return; X.before = null; const c = X.row(); await X.op({ op: 'deletestory2', id: SID, expectedRev: c.rev, expectedHash: c.content_hash, expectedAuthority: c.authority, deleteOpId: 'op-del-b', clientCanonicalSchemaMax: 2 }); };
  const g0 = X.C.data.get(GEN); const r = await dep(X); INFO('run', r); const pd = calls(X, 'putdevold');
  A_('deleted between the survey and putdevold: 404 -> kept; no story_history row (no resurrection)', pd.length >= 1 && pd.every(p => p.status === 404) && X.C.data.get(GEN) === g0 && X.C.data.has(K.bk1) && X.hist().length === 0 && r.released === 0, { r, pd: pd.map(p => [p.status, p.j && p.j.errorCode]) });
}

// ============ net: network failures ============
TAG = 'net';
{ const X = await world({ ls: { [K.bk1]: undefined } }); X.failOp = op => op === 'putdevold';
  const g0 = X.C.data.get(GEN), r = await dep(X); INFO('run', r);
  A_('network failure on putdevold -> kept, nothing in D1', r.released === 0 && X.C.data.get(GEN) === g0 && dvRows(X).length === 0 && Object.keys(r.refused).some(k => /^net-/.test(k)), r);
}
{ const X = await world({ ls: { [K.bk1]: undefined } }); let n = 0; X.failOp = op => op === 'listhistory' && ++n === 2;
  const g0 = X.C.data.get(GEN), r = await dep(X); INFO('run', r);
  A_('network failure on the readback -> kept (the devold row exists in the cloud; the device copy stays)', r.released === 0 && X.C.data.get(GEN) === g0 && dvRows(X).length === 1 && r.refused['readback-unavailable'] === 1, r);
}

// ============ hold: shipped constant ============
TAG = 'hold';
{ const X = await world({ src: SRC });
  const g0 = X.C.data.get(GEN), r = await dep(X); INFO('run', r);
  A_('shipped BKB2_GO=false + test key: depositOld refuses (b2-hold), zero requests', r.code === 'off' && r.why === 'b2-hold' && X.api.length === 0 && X.C.data.get(GEN) === g0, r);
  const s0 = await X.C.B.dryRun(null, { gapMs: 0 });
  A_('shipped dry-run on an ordinary HOME open (no ?census=1): no getstory, the 2 candidates counted unchecked, no putdevold', s0.deposit === 0 && s0.b2kept.unchecked === 2 && s0.curReads === 0 && calls(X, 'getstory').length === 0 && calls(X, 'putdevold').length === 0, { dep: s0.deposit, kept: s0.b2kept });
  X.C.w.location.search = '?census=1';
  const s = await X.C.B.dryRun(null, { gapMs: 0 });
  A_('shipped dry-run with ?census=1 against the real Worker: counts 2 depositable (one getstory), sends no putdevold', s.deposit === 2 && calls(X, 'putdevold').length === 0 && calls(X, 'getstory').length === 1, { dep: s.deposit, kept: s.b2kept });
}

TAG = 'net-out';
A_('no outside network from the Worker; the client never fetched anything but /save', NET.length === 0, NET);
const fails = R.filter(r => !r.ok).length;
LOG('\n' + (R.length - fails) + ' PASS / ' + fails + ' FAIL');
process.exit(fails ? 1 : 0);
