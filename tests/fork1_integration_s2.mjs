// FORK1 (「この版を新しい物語として開く」) integration, asset v2 (S2) path — added by the independent review (2026-12-03).
// The REAL client (fix743 builder / hydrate plan, fix697 transport, v292Dav2-data push / pullCast, FORK1) in a vm sandbox against the REAL
// Worker module (v46.64-fork1 candidate) in this process (D1 = node:sqlite, KV = memory; the Worker's own outbound fetch is denied).
// Synthetic account and synthetic story only. Optional (needs the Worker file and its harness) -> NOT registered in run_all.mjs.
//   node tests/fork1_integration_s2.mjs --worker=<w_v4664_fork1.js> --harness=<dir with harness.mjs + prod_schema.sql> [--verbose]
// Scenarios:
//   s2       an S2 story (server-minted ids for hero + 2 NPCs, bindings, SFL1 ledger ids, CP1 presence keyed by id, memoryV1, portraits for
//            the 2 NPCs) -> FORK1.run copies the 2-turn history version: castIdMap count 3, every id new, bindings / SFL1 / CP1 remapped,
//            old ids only as clone_origin_character_id, memoryDropped true, imagesCopied 2 (pointer rows under the new ids, same bytes),
//            the source (row, history, asset rows) byte-identical; then the device hydrates the copy (fix743 buildWritePlan + av2 pullCast),
//            its local V2 hash equals the server hash, and a normal putcanonical with one more turn (fix743 builder + av2 push) is accepted
//            by the av2 contract (rev 2, ids and clone_origin kept); an NPC leaving (legacy splice) is accepted too (DEPARTED re-emit).
//   reappear the av2 F5b re-appearance path on the copy (an id-less NPC whose bound name is a DEPARTED id takes that id back) versus the
//            same steps on a story that was never copied. Required (review H1, GPT #127-ZU): on the copy both saves are accepted (200, 200),
//            the re-appeared entry carries its id AND its clone_origin_character_id, a later save is accepted too and the device
//            re-hydrates to the server hash; the never-copied control is unchanged (200, 200, no clone_origin_character_id anywhere).
//   imgoff   env CHR_FORK_IMG_OFF='1': the story is created (castIdMap 3, memoryDropped true) but imagesCopied 0 and no pointer rows.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), site = path.join(here, '..');
const args = process.argv.slice(2), opt = n => { const a = args.find(x => x === '--' + n || x.startsWith('--' + n + '=')); return a === undefined ? null : (a.includes('=') ? a.split('=').slice(1).join('=') : true); };
const VERBOSE = !!opt('verbose');
const WFILE = opt('worker') || '/home/claude/wk_hist2/worker/w_v4664_fork1.js', HDIR = opt('harness') || '/mnt/user-data/outputs/cloudhist1/tests/h';
if (!fs.existsSync(WFILE) || !fs.existsSync(path.join(HDIR, 'harness.mjs'))) { console.log('SKIP: Worker candidate or harness not found. Pass --worker=<w_v4664_fork1.js> --harness=<dir with harness.mjs + prod_schema.sql> (tried ' + WFILE + ' / ' + HDIR + ')'); process.exit(3); }
const H = await import(pathToFileURL(path.join(HDIR, 'harness.mjs')).href);
const LOG = console.log.bind(console); console.log = () => {}; console.warn = () => {}; console.error = () => {};
const NET = []; globalThis.fetch = async function (input) { NET.push(String(input && input.url || input)); return new Response('{"error":"QA_EGRESS_DENIED"}', { status: 502 }); };
/* the harness copies the Worker next to itself (worker_under_test_friend1_<pid>.mjs): remove that copy when this process ends */
process.on('exit', () => { try { fs.unlinkSync(path.join(HDIR, 'worker_under_test_friend1_' + process.pid + '.mjs')); } catch (e) {} });

const rd = f => fs.readFileSync(path.join(site, f), 'utf8');
const FILES = ['v292Dfix743-cc2-client.js', 'v292Dfix697-shadow-story-commit.js', 'v292Dav2-data.js', 'v292DfixFORK1-copy.js'];
const sha = s => crypto.createHash('sha256').update(String(s), 'utf8').digest('hex');
const R = []; let TAG = '';
const A_ = (name, ok, d) => { R.push({ tag: TAG, name, ok: !!ok }); LOG((ok ? 'PASS ' : 'FAIL ') + '[' + TAG + '] ' + name + (d !== undefined && (!ok || VERBOSE) ? '  -> ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')); };
const INFO = (name, d) => LOG('INFO [' + TAG + '] ' + name + '  -> ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900));
const NEWID_RE = /^s[0-9a-z]{8,10}$/, SS_KEY = 'v292DfixFORK1Pending';
const S2SC = () => ({ aiInstr: null, genderMap: null, relations: {}, charStates: {}, charFlags: {}, pendingDice: null, states77: {}, roster307: [], turnSummaryOverrides: {}, chapterTitles: {}, sceneBreaks: [], sceneSummaries: {}, coverSeed: null });
const PNG = i => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEA' + String.fromCharCode(65 + i) + 'g==';
const count = (s, sub) => s.split(sub).length - 1;

// ---------------- the client in a vm (same sandbox as fork1_integration.mjs, plus v292Dav2-data.js) ----------------
function client(o) {
  const data = new Map(), log = { writes: [], ss: [] }, ss = new Map();
  const Proto = function () {};
  Proto.prototype.getItem = function (k) { k = String(k); return data.has(k) ? data.get(k) : null; };
  Proto.prototype.setItem = function (k, v) { log.writes.push('set:' + k); data.set(String(k), String(v)); };
  Proto.prototype.removeItem = function (k) { log.writes.push('rem:' + k); data.delete(String(k)); };
  Proto.prototype.key = function (i) { const a = [...data.keys()]; return i < a.length ? a[i] : null; };
  Proto.prototype.clear = function () { data.clear(); };
  const ls = new Proxy(new Proto(), { get(t, p) { if (p === 'length') return data.size; if (p in Proto.prototype) return t[p]; return data.has(p) ? data.get(p) : undefined; },
    ownKeys() { return [...data.keys()]; }, getOwnPropertyDescriptor(t, p) { return data.has(p) ? { value: data.get(p), enumerable: true, configurable: true, writable: true } : undefined; } });
  const sst = { getItem: k => (ss.has(String(k)) ? ss.get(String(k)) : null), setItem: (k, v) => { log.ss.push('set:' + k); ss.set(String(k), String(v)); }, removeItem: k => { log.ss.push('rem:' + k); ss.delete(String(k)); } };
  const me = { accountId: o.accountId, status: 'active', entitlement: 'owner' };
  const w = { localStorage: ls, Storage: Proto, sessionStorage: sst,
    console: { log() {}, warn() {}, error() {}, info() {} }, Date, JSON, Math, Promise, Object, Array, String, Number, Uint8Array, TextEncoder, crypto: globalThis.crypto,
    AbortController, Headers, Request, Response, URL,
    setTimeout: (f, ms) => { const t = setTimeout(f, ms || 0); if (t && t.unref) t.unref(); return t; }, clearTimeout: t => clearTimeout(t), setInterval() { return 0; }, clearInterval() {},
    location: { pathname: '/home.html', search: '', href: 'https://fk-int.pages.dev/home.html', origin: 'https://fk-int.pages.dev' },
    document: { readyState: 'complete', addEventListener() {}, hidden: false, getElementById: () => null, createElement() { throw new Error('no DOM in this test'); }, body: {}, head: {} },
    navigator: { locks: { query: () => Promise.resolve({ held: [], pending: [] }) }, userAgent: 'node-fk-int' }, addEventListener() {},
    fetch: (u, opts) => o.fetch(u, opts) };
  w.window = w; w.self = w;
  w.__v292Dfix893 = { serverMe: () => me, active: true };
  w.__chronicleStoryLifecycle = { tombstoneBarrierReady: true };
  w.__v292Dfix889 = { isHidden: () => false, hiddenIds: () => [] };
  w.__v292DfixVAULTGATE2 = { state: () => 'visible', authorize: () => Promise.resolve('visible') };
  for (const [k, v] of Object.entries(o.ls || {})) data.set(k, v);
  vm.createContext(w);
  for (const f of FILES) vm.runInContext(rd(f), w, { filename: f });
  return { w, data, ss, log, F: w.__v292DfixFORK1, W: w.__v292Dfix697, CC2: w.__v292DfixCC2, AV2: w.__v292Dav2Map };
}

// ---------------- the real Worker + an S2 story ----------------
const ENV0 = { CHR_VAULT2_SCHEMA: '1', CHR_VAULT2_ARMED: '1', CHR_VAULT2_OWNER_ONLY: '1', VAULT2_SESSION_SECRET: crypto.randomBytes(32).toString('hex'), CHR_ASSET_V2: '1' };
async function world(o) {
  o = o || {};
  const W0 = await H.loadWorker(path.resolve(WFILE)), ENV = H.baseEnv({ ...ENV0, ...(o.env || {}) }), A = await H.makeAccount(W0, ENV, { entitlement: 'owner' });
  await H.call(W0, ENV, { method: 'GET', path: '/auth/me', cookie: A.sid });
  ENV.CHR_ASSET_V2_ALLOW = A.accountId;
  const db = ENV.DB.__db, U = 'acct:' + A.accountId;
  const keep = () => db.prepare('UPDATE account_session SET expires_at=?').run(Date.now() + 86400e3);
  const op = async body => { keep(); return H.call(W0, ENV, { body, cookie: A.sid }); };
  const row = id => { const r = db.prepare('SELECT * FROM story_shadow WHERE u=? AND story_id=?').get(U, id); return r ? { ...r } : null; };
  const rows = () => db.prepare('SELECT story_id FROM story_shadow WHERE u=? ORDER BY story_id').all(U).map(r => r.story_id);
  const tbl = (sql, ...a) => { try { return db.prepare(sql).all(...a).map(r => ({ ...r })); } catch (e) { return 'absent'; } };
  const ptrs = id => tbl('SELECT character_id, asset_id, rev FROM portrait_pointer WHERE account_id=? AND story_id=? ORDER BY character_id', U, id);
  const srcSnap = id => JSON.stringify([tbl('SELECT * FROM story_shadow WHERE u=? AND story_id=?', U, id), tbl('SELECT rowid, * FROM story_history WHERE u=? AND story_id=? ORDER BY rowid', U, id),
    tbl('SELECT * FROM asset_v2 WHERE account_id=? AND story_id=? ORDER BY asset_id', U, id), tbl('SELECT b.* FROM asset_v2_blob b JOIN asset_v2 a ON a.asset_id=b.asset_id WHERE a.account_id=? AND a.story_id=? ORDER BY b.asset_id', U, id),
    tbl('SELECT * FROM portrait_pointer WHERE account_id=? AND story_id=? ORDER BY character_id', U, id), tbl('SELECT * FROM portrait_pointer_log WHERE account_id=? AND story_id=? ORDER BY id', U, id),
    tbl('SELECT * FROM image_owner WHERE u=? AND story_id=? ORDER BY key', U, id)]);
  const X = { ENV, A, db, U, op, row, rows, ptrs, srcSnap, api: [] };
  X.fetch = async (u, opts) => {
    const url = String(u);
    if (/\/$/.test(url) && (!opts || !opts.method || opts.method === 'GET')) { const r = await H.call(W0, ENV, { method: 'GET', path: '/' }); X.api.push({ op: 'ROOT', status: r.status }); return new Response(r.text, { status: r.status, headers: { 'Content-Type': 'application/json' } }); }
    if (!/\/save$/.test(url)) { X.api.push({ blocked: url }); throw new TypeError('blocked'); }
    let body = null; try { body = JSON.parse(opts.body); } catch (e) {}
    const rec = { op: body && body.op, id: body && body.id, body, status: 0, j: null }; X.api.push(rec);
    const h = new Headers(opts.headers || {}); h.set('Origin', H.ORIGIN); h.set('x-chronicle-csrf', '1'); h.set('Cookie', '__Host-chr_sess=' + A.sid); keep();
    const req = new Request('https://novel-proxy.test/save', { method: 'POST', headers: h, body: JSON.stringify(body) });
    const waits = []; const ctx = { waitUntil: p => waits.push(Promise.resolve(p).catch(() => {})), passThroughOnException() {} };
    const res = await W0.fetch(req, ENV, ctx); await Promise.all(waits);
    const text = await res.text(); rec.status = res.status; try { rec.j = JSON.parse(text); } catch (e) {}
    return new Response(text, { status: res.status, headers: { 'Content-Type': 'application/json' } });
  };
  X.C = client({ accountId: A.accountId, fetch: X.fetch, ls: { v292DfixFORK1On: '1', v292Dfix837_sess: JSON.stringify({ sid: A.sid, acct: A.accountId, ent: 'owner', ts: Date.now() }) } });
  /* putcanonical with the current row as base */
  X.pc = (id, record, mid) => { const r = row(id); return op({ op: 'putcanonical', id, expectedRev: r.rev, expectedHash: r.content_hash, record, clientCanonicalSchemaMax: 2, mid }); };
  return X;
}
/* S2 story: putstory with assetSchema 2 (server mints the 3 ids + bindings) -> promote -> schema2 v2 (SFL1 ids, CP1 keyed by id, memoryV1)
   -> v3 one more turn: v2 lands in story_history ('last'); portraits for the two NPCs (READY + pointer). */
async function mkS2(X, sid, o) {
  o = o || {};
  const c = await X.op({ op: 'putstory', id: sid, baseStoryRev: 0, record: { title: o.title || '港の物語', body: { cfg: { toneKey: 'calm' }, cast: { hero: { name: 'ヒロ', gender: '男性' }, npcs: [{ name: '澪', gender: '女性', desc: '灯台守の娘' }, { name: '柊', desc: '漁師' }] }, scene: {}, turns: [{ narrative: '港に着いた。' }], mode: null, assetSchema: 2 }, sidecar: {} } });
  if (c.status !== 200) throw new Error('mkS2 putstory ' + c.status + ' ' + c.text.slice(0, 300));
  let r = X.row(sid); const p = await X.op({ op: 'promotestory', id: sid, expectedRev: r.rev, expectedHash: r.content_hash }); if (p.status !== 200) throw new Error('mkS2 promote ' + p.text.slice(0, 300));
  const r1 = JSON.parse(X.row(sid).blob);
  const ids = { hero: r1.body.cast.hero.character_id, mio: r1.body.cast.npcs[0].character_id, hii: r1.body.cast.npcs[1].character_id };
  const r2 = JSON.parse(JSON.stringify(r1)); r2.schema = 2;
  r2.sidecar = { ...S2SC(), charStates: { '澪': { hp: 3 } }, memoryV1: { records: [{ k: 'qa' }], edges: [] } };
  r2.body.turns = [{ narrative: '港に着いた。' }, { narrative: '澪が言った。', _convSays: [{ who: '澪', say: 'こんにちは', _sid: 'q1' }],
    _sflCorrections: [{ v: 1, sid: 'q1', ci: 0, say: 'こんにちは', from: '柊', to: '澪', toId: ids.mio, fromId: ids.hii, idAmbiguous: false, src: 'manual' }] }];
  r2.body.scene = { loc: '波止場', presenceCP1: { v: 1, sceneId: 'start', sceneTurn: 0, turnsLen: 2, npcs: { [ids.mio]: { name: '澪', state: 'PRESENT', turn: 1, src: 'player', ev: '澪が来た', scene: 'start' }, [ids.hii]: { name: '柊', state: 'ABSENT', turn: 1, src: 'player', ev: '柊はいない', scene: 'start' } } } };
  const p2 = await X.pc(sid, r2, 'seed-v2-' + sid); if (p2.status !== 200) throw new Error('mkS2 v2 ' + p2.text.slice(0, 300));
  const r3 = JSON.parse(X.row(sid).blob); r3.body.turns.push({ narrative: '次の場面へ。' });
  const p3 = await X.pc(sid, r3, 'seed-v3-' + sid); if (p3.status !== 200) throw new Error('mkS2 v3 ' + p3.text.slice(0, 300));
  if (o.images !== false) {
    await X.op({ op: 'portrait.list', story_id: sid });   /* creates the Asset v2 tables */
    [ids.mio, ids.hii].forEach((cid, i) => { const aid = 'as_qa' + sid + i, d = PNG(i), now = Date.now();
      X.db.prepare("INSERT INTO asset_v2 (asset_id,account_id,story_id,character_id,kind,scope,state,provenance,sha256,mime,bytes,gen_json,created_by_op,created_at,state_at) VALUES (?,?,?,?,'portrait','STORY_PRIVATE','READY','SERVER_RUN',?,?,?,?,?,?,?)")
        .run(aid, X.U, sid, cid, sha(d), 'image/png', d.length, JSON.stringify({ qa: i }), 'ensure_first', now, now);
      X.db.prepare('INSERT INTO asset_v2_blob (asset_id, data) VALUES (?, ?)').run(aid, d);
      X.db.prepare('INSERT INTO portrait_pointer (account_id, story_id, character_id, asset_id, rev, updated_at) VALUES (?, ?, ?, ?, 1, ?)').run(X.U, sid, cid, aid, now); });
  }
  const lh = await X.op({ op: 'listhistory', id: sid, clientCanonicalSchemaMax: 2 });
  const h2 = (lh.json && lh.json.history || []).find(h => h.turnCount === 2);
  if (!h2) throw new Error('mkS2: no 2-turn history row ' + lh.text.slice(0, 300));
  return { ids, ROW: { kind: h2.kind, rev: h2.rev, hash: h2.hash || h2.serverHash, savedAt: h2.savedAt, turnCount: h2.turnCount } };
}
/* the device side, as a fresh device opening a cloud-only story: getstory (fix697) -> fix743 buildWritePlan (av2 pullCast) -> local keys + meta */
async function hydrate(X, id) {
  const g = await new Promise(res => X.C.W.getStoryV2Once(id, r => res(r)));
  if (!g || g.status !== 200 || !g.j || !g.j.record) throw new Error('hydrate getstory ' + (g && g.status));
  const plan = X.C.CC2.buildWritePlan(id, g.j.record, { nativeGet: k => (X.C.data.has(k) ? X.C.data.get(k) : null) });
  for (const p of plan) { if (p.newValue === null) X.C.data.delete(p.key); else X.C.data.set(p.key, p.newValue); }
  let meta = []; try { meta = JSON.parse(X.C.data.get('chr6_slots_meta') || '[]'); } catch (e) {}
  meta = meta.filter(m => m.id !== id); meta.push({ id, name: g.j.record.title, key: 'chr6_slot_' + id }); X.C.data.set('chr6_slots_meta', JSON.stringify(meta));
  return g.j;
}
const localHash = (X, id) => new Promise(res => X.C.W.contentHashV2(id, (h, e) => res(h || e)));
const slot = (X, id) => JSON.parse(X.C.data.get('chr6_slot_' + id));
const setSlot = (X, id, b) => X.C.data.set('chr6_slot_' + id, JSON.stringify(b));
/* the device's ordinary save of the local slot: fix743 builder (which runs av2 push) -> putcanonical on the current row */
async function save(X, id, mid) {
  const b = X.C.CC2.buildSchema2Record({ nativeGet: k => (X.C.data.has(k) ? X.C.data.get(k) : null) }, id);
  if (!b.record) return { status: 0, hold: b.hold };
  const r = await X.pc(id, JSON.parse(JSON.stringify(b.record)), mid);
  return { status: r.status, code: r.json && r.json.errorCode, j: r.json, sent: b.record };
}
/* F5b steps on a hydrated S2 story: (a) legacy splice of 澪 -> save; re-hydrate; (b) 澪 re-added by name (no id) -> save */
async function reappear(X, id, tag) {
  const s0 = slot(X, id); const mioIdx = s0.cast.npcs.findIndex(n => n.name === '澪');
  s0.cast.npcs.splice(mioIdx, 1); setSlot(X, id, s0);
  const a = await save(X, id, 'rp-a-' + tag);
  await hydrate(X, id);
  const s1 = slot(X, id); s1.cast.npcs.push({ name: '澪', gender: '女性', desc: '灯台守の娘' }); setSlot(X, id, s1);
  const b = await save(X, id, 'rp-b-' + tag);
  const sentMio = b.sent && b.sent.body.cast.npcs.find(n => n.name === '澪');
  return { a, b, sentMio };
}

// ============ s2 ============
TAG = 's2';
{ const X = await world();
  const SID = 'sfks2src01'; const S = await mkS2(X, SID);
  const OLD = [S.ids.hero, S.ids.mio, S.ids.hii];
  const cap = await X.C.F.prime();
  A_('root says copyHistory ch1 -> FORK1 on', cap === true && X.C.F.on(SID) === true, { cap });
  const src0 = X.srcSnap(SID), n0 = X.rows().length;
  X.api.length = 0;
  const r = await X.C.F.run(SID, S.ROW, { baseTitle: '港の物語' }); INFO('run', r);
  const ch = X.api.filter(a => a.op === 'copyhistory'), j = ch[0] && ch[0].j, newId = r.newId;
  A_('copied through the client: one copyhistory 200, then getstory(newId)', r.code === 'copied' && NEWID_RE.test(newId) && ch.length === 1 && ch[0].status === 200 && X.api.map(a => a.op).join() === 'copyhistory,getstory', { r, ops: X.api.map(a => a.op) });
  A_('response: castIdMap {count:3}, memoryDropped true (memoryV1 was present), imagesCopied 2, no ids in castIdMap', j && JSON.stringify(j.castIdMap) === '{"count":3}' && j.memoryDropped === true && j.imagesCopied === 2, j);
  A_('client result carries imagesCopied 2 / memoryDropped true', r.imagesCopied === 2 && r.memoryDropped === true, r);
  const nr = X.row(newId), nb = JSON.parse(nr.blob), body = nb.body;
  const NEW = [body.cast.hero.character_id, body.cast.npcs[0].character_id, body.cast.npcs[1].character_id];
  const NEWMAP = { [S.ids.hero]: NEW[0], [S.ids.mio]: NEW[1], [S.ids.hii]: NEW[2] };
  A_('cast: 3 new ids (ch_, distinct, none equal to an old id), clone_origin_character_id = the old id per entry, assetSchema 2',
    body.assetSchema === 2 && NEW.every(x => /^ch_[A-Za-z0-9_-]{8,64}$/.test(x)) && new Set(NEW).size === 3 && NEW.every(x => OLD.indexOf(x) < 0)
    && body.cast.hero.clone_origin_character_id === S.ids.hero && body.cast.npcs[0].clone_origin_character_id === S.ids.mio && body.cast.npcs[1].clone_origin_character_id === S.ids.hii, { NEW });
  A_('bindings: every value is a new id (ヒロ / 澪 / 柊)', JSON.stringify(body.bindings) === JSON.stringify({ ヒロ: NEW[0], 澪: NEW[1], 柊: NEW[2] }) || (Object.keys(body.bindings).length === 3 && body.bindings['ヒロ'] === NEW[0] && body.bindings['澪'] === NEW[1] && body.bindings['柊'] === NEW[2]), body.bindings);
  const c0 = body.turns[1]._sflCorrections[0];
  A_('SFL1: toId / fromId remapped to the new ids', c0.toId === NEWMAP[S.ids.mio] && c0.fromId === NEWMAP[S.ids.hii], c0);
  const pk = Object.keys(body.scene.presenceCP1.npcs).sort();
  A_('CP1: presence keys remapped to the new ids', JSON.stringify(pk) === JSON.stringify([NEW[1], NEW[2]].sort()), pk);
  A_('old ids remain only as clone_origin_character_id (exactly once each)', OLD.every(o => count(nr.blob, o) === 1), OLD.map(o => count(nr.blob, o)));
  A_('memoryV1 is not in the new story', nb.sidecar && !Object.prototype.hasOwnProperty.call(nb.sidecar, 'memoryV1'), Object.keys(nb.sidecar || {}));
  const P = X.ptrs(newId);
  A_('images: pointer rows for the 2 NPCs under their NEW ids (none for the hero), same bytes as the source pictures',
    Array.isArray(P) && P.length === 2 && JSON.stringify(P.map(p => p.character_id).sort()) === JSON.stringify([NEW[1], NEW[2]].sort())
    && P.every(p => { const a = X.db.prepare('SELECT b.data FROM asset_v2_blob b WHERE b.asset_id=?').get(p.asset_id); const src = X.db.prepare("SELECT b.data FROM portrait_pointer q JOIN asset_v2_blob b ON b.asset_id=q.asset_id WHERE q.account_id=? AND q.story_id=? AND q.character_id=?").get(X.U, SID, Object.keys(NEWMAP).find(k => NEWMAP[k] === p.character_id)); return a && src && a.data === src.data; }), P);
  A_('the source (row, history, asset rows, image_owner) is byte-identical before / after; exactly one new story row', X.srcSnap(SID) === src0 && X.rows().length === n0 + 1);
  A_('device: FORK1 wrote only its localStorage pending key (set then removed), nothing to sessionStorage', X.C.log.ss.length === 0 && X.C.log.writes.join() === 'set:' + SS_KEY + ',rem:' + SS_KEY, { ls: X.C.log.writes, ss: X.C.log.ss });
  /* the device opens it (fresh device hydrate) and plays on */
  const g = await hydrate(X, newId);
  const lsl = slot(X, newId);
  A_('hydrate: local cast carries the av2 sidecar for the NEW id (sid = newId, bindings / known = new ids)', lsl.cast.av2 && lsl.cast.av2.sid === newId && lsl.cast.av2.assetSchema === 2 && Object.keys(lsl.cast.av2.known).sort().join() === NEW.slice().sort().join(), lsl.cast.av2 && { sid: lsl.cast.av2.sid === newId, known: Object.keys(lsl.cast.av2.known).length });
  const lh = await localHash(X, newId);
  A_('hydrate: the local V2 hash equals the server hash (no spurious divergence on first open)', lh === g.serverHash, { lh: String(lh).slice(0, 16), sv: String(g.serverHash).slice(0, 16) });
  const s1 = slot(X, newId); s1.turns.push({ inputType: 'DO', playerText: '灯台へ向かう', narrative: '灯台への坂を上った。' }); setSlot(X, newId, s1);
  const sv = await save(X, newId, 'fk-s2-save-1');
  const nr2 = X.row(newId), nb2 = JSON.parse(nr2.blob);
  A_('a normal save of the copy (fix743 builder + av2 push -> putcanonical) is accepted by the av2 contract: rev 2, 3 turns', sv.status === 200 && nr2.rev === 2 && nb2.body.turns.length === 3, { st: sv.status, code: sv.code, hold: sv.hold, rev: nr2.rev, turns: nb2.body.turns.length });
  A_('after the save: the same 3 new ids, clone_origin kept, bindings unchanged', nb2.body.cast.hero.character_id === NEW[0] && nb2.body.cast.npcs.map(n => n.character_id).join() === NEW.slice(1).join()
    && nb2.body.cast.npcs.every(n => typeof n.clone_origin_character_id === 'string') && JSON.stringify(nb2.body.bindings) === JSON.stringify(nb.body.bindings));
  A_('the source is still byte-identical after the copy was played', X.srcSnap(SID) === src0);
  /* F5b re-appearance on the copy vs on a never-copied story (review H1: required) */
  TAG = 'reappear';
  await hydrate(X, newId);
  const fk = await reappear(X, newId, 'fk');
  A_('copy: an NPC leaving (legacy splice) is saved (DEPARTED re-emitted with clone_origin from the av2 known snapshot)', fk.a.status === 200, { st: fk.a.status, code: fk.a.code });
  A_('copy: re-added 澪 as sent by av2 push carries its old id (NEW[1]) and its clone_origin_character_id (the source id)', fk.sentMio && fk.sentMio.character_id === NEW[1] && fk.sentMio.clone_origin_character_id === S.ids.mio && fk.sentMio.status === undefined, fk.sentMio);
  A_('copy: the save with the re-appeared NPC is accepted by the Worker (no 409 CLONE_ORIGIN_IMMUTABLE)', fk.b.status === 200, { st: fk.b.status, code: fk.b.code });
  const nb3 = JSON.parse(X.row(newId).blob), m3 = nb3.body.cast.npcs.filter(n => n.name === '澪');
  A_('copy: the server keeps one 澪 with the same id and clone origin, ACTIVE again; ids / bindings unchanged', m3.length === 1 && m3[0].character_id === NEW[1] && m3[0].clone_origin_character_id === S.ids.mio && m3[0].status === undefined
    && JSON.stringify(nb3.body.bindings) === JSON.stringify(nb.body.bindings) && nb3.body.cast.npcs.length === 2, { m3, n: nb3.body.cast.npcs.length });
  const g3 = await hydrate(X, newId); const lh3 = await localHash(X, newId);
  A_('copy: after re-hydration the local V2 hash equals the server hash', lh3 === g3.serverHash, { lh: String(lh3).slice(0, 16), sv: String(g3.serverHash).slice(0, 16) });
  const s4 = slot(X, newId); s4.turns.push({ inputType: 'DO', playerText: '澪と話す', narrative: '澪は灯台の話をした。' }); setSlot(X, newId, s4);
  const sv4 = await save(X, newId, 'rp-c-fk');
  A_('copy: a later ordinary save of the story is accepted (the story is not blocked)', sv4.status === 200, { st: sv4.status, code: sv4.code });
  await hydrate(X, SID);
  const ct = await reappear(X, SID, 'ctl');
  A_('control (never-copied S2 story): the same two steps are both accepted (200, 200)', ct.a.status === 200 && ct.b.status === 200, { a: [ct.a.status, ct.a.code], b: [ct.b.status, ct.b.code] });
  A_('control: no clone_origin_character_id in what was sent or stored (never invented)', JSON.stringify(ct.b.sent).indexOf('clone_origin_character_id') < 0 && X.row(SID).blob.indexOf('clone_origin_character_id') < 0);
}

// ============ imgoff ============
TAG = 'imgoff';
{ const X = await world({ env: { CHR_FORK_IMG_OFF: '1' } });
  const SID = 'sfks2src02'; const S = await mkS2(X, SID);
  await X.C.F.prime();
  const src0 = X.srcSnap(SID);
  const r = await X.C.F.run(SID, S.ROW, { baseTitle: '港の物語' });
  const j = (X.api.filter(a => a.op === 'copyhistory')[0] || {}).j;
  A_('CHR_FORK_IMG_OFF=1: copied (castIdMap 3, memoryDropped true) with imagesCopied 0 and no pointer rows for the new story; source unchanged',
    r.code === 'copied' && j && j.castIdMap.count === 3 && j.memoryDropped === true && j.imagesCopied === 0 && Array.isArray(X.ptrs(r.newId)) && X.ptrs(r.newId).length === 0 && X.srcSnap(SID) === src0, { r, j });
}

TAG = 'net-out';
A_('no outside network from the Worker', NET.length === 0, NET);
const fails = R.filter(r => !r.ok).length;
LOG('\n' + (R.length - fails) + ' PASS / ' + fails + ' FAIL');
process.exit(fails ? 1 : 0);
