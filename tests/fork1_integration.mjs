// FORK1 (「この版を新しい物語として開く」・GPT #127-ZS 案 B / #127-ZT) integration: the REAL client copy path against the REAL Worker module
// (v46.64-fork1 candidate). Optional (needs the Worker file and its node harness) -> NOT registered in run_all.mjs. Synthetic story and synthetic
// account only. In node, no browser: the real fix743 (record builder for the seed) / fix697 / FORK1 run in a vm sandbox with a fake localStorage
// and sessionStorage that record every write; fix697's own postSaveOnce -> fetch(proxyUrl() + '/save') and FORK1's root read (GET <proxy>/)
// are routed to the Worker's fetch handler in this process (D1 = in-memory node:sqlite, KV = in-memory map; the Worker's own outbound fetch
// is denied). VAULTGATE2 / fix893 are stubs (owner, visible); the Vault refusal is checked on the Worker side. Nothing is deployed.
//   node tests/fork1_integration.mjs --worker=<w_v4664_fork1.js> --harness=<dir with harness.mjs + prod_schema.sql> [--verbose]
// Scenarios (each in a fresh Worker + device):
//   stuck   a stuck idem reservation of the same mid: every retry sends the same newId + mid + title and keeps the pending (idem-processing);
//           once the reservation is gone (24 h GC) the same newId is inserted once (GPT #127-ZU: never a new id by time)
//   ok      root copyHistory ch1 -> run() = one copyhistory + getstory(newId) -> copied; D1: the new row (rev 1, canonical, title
//           「元の題名（M月D日 H:MM の版）」, content_hash = serverHash = sha256(blob)) whose body equals the history version; the source row and
//           its history rows are byte-identical before / after; the device wrote nothing to sessionStorage, localStorage only set + removed the
//           pending; the same copyhistory (same mid) again = the same answer, no second story; another mid with the same newId = copy-newid-taken;
//           the new story takes a normal putcanonical; deleting the source (deletestory2) leaves the new story.
//   lost    the request never reaches the Worker -> unsettled (getstory(newId) 404), pending kept, no resend; the manual retry sends the same
//           newId + mid once -> copied; one new row.
//   applied the Worker applied it but the answer was lost -> getstory(newId) finds it -> copied, one copyhistory, one new row.
//   refuse  wrong hash (copy-history-not-found) / passcode on the source (copy-protected) / source in vault_member (copy-vault-hold) /
//           deleted source (not-found) -> refused with the Worker's code, nothing pending, no new row, the source unchanged.
//   kill    env CHR_FORK1_OFF='1' -> the root says copyHistory 0 -> FORK1 refuses (copy-unavailable) without any copyhistory request.
//   long    a 60-character title is cut by the client to 40 and the Worker accepts it.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), site = path.join(here, '..');
const args = process.argv.slice(2), opt = n => { const a = args.find(x => x === '--' + n || x.startsWith('--' + n + '=')); return a === undefined ? null : (a.includes('=') ? a.split('=').slice(1).join('=') : true); };
const VERBOSE = !!opt('verbose');
const WFILE = opt('worker') || '/home/claude/wk_hist2/worker/w_v4664_fork1.js', HDIR = opt('harness') || '/mnt/user-data/outputs/cloudhist1/tests/h';
if (!fs.existsSync(WFILE) || !fs.existsSync(path.join(HDIR, 'harness.mjs'))) { console.log('SKIP: Worker candidate or harness not found. Pass --worker=<w_v4664_fork1.js> --harness=<dir with harness.mjs + prod_schema.sql> (tried ' + WFILE + ' / ' + HDIR + ')'); process.exit(3); }
const H = await import(pathToFileURL(path.join(HDIR, 'harness.mjs')).href);
const LOG = console.log.bind(console); console.log = () => {}; console.warn = () => {}; console.error = () => {};
const NET = [], BLOCKED = []; globalThis.fetch = async function (input) { NET.push(String(input && input.url || input)); return new Response('{"error":"QA_EGRESS_DENIED"}', { status: 502 }); };

const rd = f => fs.readFileSync(path.join(site, f), 'utf8');
const SRC_FK = rd('v292DfixFORK1-copy.js');
if (SRC_FK.split('var FK_OWNER_GO = false;').length !== 2) throw new Error('FK_OWNER_GO = false not found exactly once');
const FILES = ['v292Dfix743-cc2-client.js', 'v292Dfix697-shadow-story-commit.js'];
const sha = s => crypto.createHash('sha256').update(String(s), 'utf8').digest('hex');
const R = []; let TAG = '';
const A_ = (name, ok, d) => { R.push({ tag: TAG, name, ok: !!ok }); LOG((ok ? 'PASS ' : 'FAIL ') + '[' + TAG + '] ' + name + (d !== undefined && (!ok || VERBOSE) ? '  -> ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')); };
const INFO = (name, d) => LOG('INFO [' + TAG + '] ' + name + '  -> ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900));

// ---------------- synthetic story ----------------
const SID = 'sfkint0001', TITLE = '港町の物語', SLOT = 'chr6_slot_' + SID, SS_KEY = 'v292DfixFORK1Pending', NEWID_RE = /^s[0-9a-z]{8,10}$/;
const LINES = ['潮の匂いが路地の奥まで届いていた。', '千代は帳場の灯りを少しだけ絞った。', '遠くで汽笛が二度鳴り、犬が吠えた。', '凪は懐の手紙を確かめ、歩き出した。'];
const bodyOf = (turns, o) => { o = o || {}; return JSON.stringify({ cfg: { authorNote: '港町の一夜。', toneKey: 'calm', artStyle: 'anime' },
  cast: { hero: { name: '凪' }, npcs: [{ name: '千代' }].concat(o.extra ? [{ name: '新顔の男' }] : []) }, scene: { loc: '波止場' }, mode: 'x',
  turns: Array.from({ length: turns }, (_, i) => ({ inputType: 'DO', playerText: '行動' + (i + 1), narrative: '第' + (i + 1) + '場。' + LINES[i % LINES.length] })) }); };
const SIDE = { ['chr6_relations_' + SID]: JSON.stringify({ 千代: '知人' }), ['chr6_char_states_' + SID]: JSON.stringify({ 千代: { hp: 3 } }), ['v292Dfix307Roster_slot_' + SID]: JSON.stringify([{ name: '千代', status: 'alive' }]) };
const META = title => JSON.stringify([{ id: SID, name: title || TITLE, key: SLOT }]);

// ---------------- the client in a vm ----------------
function client(o) {
  const data = new Map(Object.entries(o.ls).filter(([, v]) => v !== undefined)), log = { writes: [], ss: [] }, ss = new Map();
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
  vm.createContext(w);
  for (const f of FILES) vm.runInContext(rd(f), w, { filename: f });
  vm.runInContext(SRC_FK, w, { filename: 'v292DfixFORK1-copy.js' });
  return { w, data, ss, log, F: w.__v292DfixFORK1, W: w.__v292Dfix697, CC2: w.__v292DfixCC2 };
}

// ---------------- the real Worker ----------------
const ENV0 = { CHR_VAULT2_SCHEMA: '1', CHR_VAULT2_ARMED: '1', CHR_VAULT2_OWNER_ONLY: '1', VAULT2_SESSION_SECRET: crypto.randomBytes(32).toString('hex'), CHR_ASSET_V2: '1' };
async function world(o) {
  o = o || {};
  const W0 = await H.loadWorker(path.resolve(WFILE));
  const ENV = H.baseEnv({ ...ENV0, ...(o.env || {}) }), A = await H.makeAccount(W0, ENV, { entitlement: 'owner' });
  await H.call(W0, ENV, { method: 'GET', path: '/auth/me', cookie: A.sid });
  const db = ENV.DB.__db, U = 'acct:' + A.accountId;
  const keep = () => db.prepare('UPDATE account_session SET expires_at=?').run(Date.now() + 86400e3);
  const op = async body => { keep(); return H.call(W0, ENV, { body, cookie: A.sid }); };
  const row = id => { const r = db.prepare('SELECT rev, content_hash, authority, deleted, blob, title, turn_count, pass_hash FROM story_shadow WHERE u=? AND story_id=?').get(U, id || SID); return r ? { ...r } : null; };
  const hist = id => db.prepare('SELECT kind, rev, saved_at, turn_count, content_hash, blob FROM story_history WHERE u=? AND story_id=? ORDER BY kind, rev').all(U, id || SID).map(r => ({ ...r }));
  const rows = () => db.prepare('SELECT story_id FROM story_shadow WHERE u=? ORDER BY story_id').all(U).map(r => r.story_id);
  const X = { ENV, A, db, U, op, row, hist, rows, api: [], before: null, after: null, failOp: null };
  X.fetch = async (u, opts) => {
    const url = String(u);
    if (/\/$/.test(url) && (!opts || !opts.method || opts.method === 'GET')) {   /* FORK1's root read (GET <proxy>/), no credentials */
      const rec = { op: 'ROOT', status: 0 }; X.api.push(rec); X.roots = (X.roots || 0) + 1;
      const r = await H.call(W0, ENV, { method: 'GET', path: '/' }); rec.status = r.status;
      return new Response(r.text, { status: r.status, headers: { 'Content-Type': 'application/json' } });
    }
    if (!/\/save$/.test(url)) { X.api.push({ blocked: url }); BLOCKED.push(url); throw new TypeError('blocked'); }
    let body = null; try { body = JSON.parse(opts.body); } catch (e) {}
    const rec = { op: body && body.op, id: body && body.id, body, status: 0, j: null }; X.api.push(rec);
    if (X.before) await X.before(rec.op, body);
    if (X.failOp && X.failOp(rec.op)) { rec.status = -1; throw new TypeError('Failed to fetch (simulated)'); }
    const h = new Headers(opts.headers || {}); h.set('Origin', H.ORIGIN); h.set('x-chronicle-csrf', '1'); h.set('Cookie', '__Host-chr_sess=' + A.sid); keep();
    const req = new Request('https://novel-proxy.test/save', { method: 'POST', headers: h, body: JSON.stringify(body) });
    const waits = []; const ctx = { waitUntil: p => waits.push(Promise.resolve(p).catch(() => {})), passThroughOnException() {} };
    const res = await W0.fetch(req, ENV, ctx); await Promise.all(waits);
    const text = await res.text(); rec.status = res.status; try { rec.j = JSON.parse(text); } catch (e) {}
    if (X.after && X.after(rec.op)) { rec.lost = true; throw new TypeError('Failed to fetch (answer lost, simulated)'); }
    return new Response(text, { status: res.status, headers: { 'Content-Type': 'application/json' } });
  };
  const base = Object.assign({ chr6_slots_meta: META(o.metaTitle), [SLOT]: bodyOf(8), v292DfixFORK1On: '1',
    v292Dfix837_sess: JSON.stringify({ sid: A.sid, acct: A.accountId, ent: 'owner', ts: Date.now() }) }, SIDE, o.ls || {});
  X.C = client({ ls: base, accountId: A.accountId, fetch: X.fetch });
  X.recordOf = (bodyRaw, title) => { const g = k => (k === SLOT ? bodyRaw : (k === 'chr6_slots_meta' ? META(title || TITLE) : (X.C.data.has(k) ? X.C.data.get(k) : null)));
    const b = X.C.CC2.buildSchema2Record({ nativeGet: g }, SID); if (!b.record) throw new Error('builder hold ' + JSON.stringify(b.hold)); return JSON.parse(JSON.stringify(b.record)); };
  /* seed through the real Worker: putstory (1 turn) -> promotestory -> putcanonical 6 turns -> putcanonical 8 turns (the 6-turn version becomes 'last') */
  const vers = [bodyOf(6), bodyOf(8)], first = JSON.parse(vers[0]); first.turns = first.turns.slice(0, 1);
  const st = [];
  let r = await op({ op: 'putstory', id: SID, baseStoryRev: 0, record: { title: o.title || TITLE, body: first, sidecar: { aiInstr: null, genderMap: null } } }); st.push(r.status);
  let cur = row(); r = await op({ op: 'promotestory', id: SID, expectedRev: cur.rev, expectedHash: cur.content_hash }); st.push(r.status);
  for (let i = 0; i < vers.length; i++) { cur = row(); r = await op({ op: 'putcanonical', id: SID, expectedRev: cur.rev, expectedHash: cur.content_hash, record: X.recordOf(vers[i], o.title), mid: 'seed-' + i, clientCanonicalSchemaMax: 2 }); st.push(r.status); }
  if (st.some(s => s !== 200)) throw new Error('seed ' + JSON.stringify(st) + ' ' + r.text.slice(0, 300));
  const lh = await op({ op: 'listhistory', id: SID, clientCanonicalSchemaMax: 2 });
  const h6 = (lh.json && lh.json.history || []).find(h => h.turnCount === 6);
  if (!h6) throw new Error('seed: no 6-turn history row ' + lh.text.slice(0, 300));
  X.ROW = { kind: h6.kind, rev: h6.rev, hash: h6.hash || h6.serverHash, savedAt: h6.savedAt, turnCount: h6.turnCount };
  X.api.length = 0;
  return X;
}
const calls = (X, op) => X.api.filter(a => a.op === op);
const snapSrc = X => JSON.stringify({ row: X.row(SID), hist: X.hist(SID) });
const verLabel = t => { const d = new Date(t); return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); };

// ============ ok ============
TAG = 'ok';
{ const X = await world();
  INFO('history row picked', { kind: X.ROW.kind, rev: X.ROW.rev, turns: X.ROW.turnCount });
  const cap = await X.C.F.prime();
  A_('root: the real Worker says copyHistory ch1 -> FORK1 on', cap === true && X.C.F.on(SID) === true && X.roots === 1, { cap, roots: X.roots });
  const src0 = snapSrc(X), want = TITLE + '（' + verLabel(X.ROW.savedAt) + ' の版）';
  const r = await X.C.F.run(SID, X.ROW, { baseTitle: TITLE }); INFO('run', r);
  const ch = calls(X, 'copyhistory'), newId = r.newId;
  A_('run: copied, one copyhistory answered 200 by the real Worker (id = newId, srcId, rev 1, serverHash)', r.code === 'copied' && NEWID_RE.test(newId) && ch.length === 1 && ch[0].status === 200 && ch[0].j.id === newId && ch[0].j.srcId === SID && ch[0].j.rev === 1 && /^[0-9a-f]{64}$/.test(ch[0].j.serverHash), { r, st: ch.map(c => [c.status, c.j && c.j.errorCode]) });
  A_('run: the request body is the whitelist (op, id, kind, rev, hash, newId, title, cap 2, mid fk1:<newId>)', ch[0] && JSON.stringify(Object.keys(ch[0].body).sort()) === JSON.stringify(['clientCanonicalSchemaMax', 'hash', 'id', 'kind', 'mid', 'newId', 'op', 'rev', 'title']) && ch[0].body.mid === 'fk1:' + newId && ch[0].body.title === want, ch[0] && ch[0].body);
  A_('run: then getstory(newId) (the canonical check) through fix697', X.api.map(a => a.op + (a.id === newId ? ':new' : '')).join(',') === 'copyhistory,getstory:new', X.api.map(a => a.op));
  const nr = X.row(newId), hv = X.hist(SID).find(h => h.kind === X.ROW.kind && h.rev === X.ROW.rev);
  A_('D1: the new row = rev 1, canonical, not deleted, title = 「' + want + '」, content_hash = serverHash = sha256(blob)', nr && nr.rev === 1 && nr.authority === 'canonical' && !nr.deleted && nr.title === want && nr.content_hash === ch[0].j.serverHash && sha(nr.blob) === nr.content_hash, nr && { rev: nr.rev, a: nr.authority, t: nr.title });
  const nb = JSON.parse(nr.blob), hb = JSON.parse(hv.blob);
  A_('D1: the new story\'s body = the history version\'s body (6 turns); id and title are the new ones', JSON.stringify(nb.body.turns) === JSON.stringify(hb.body.turns) && nb.body.turns.length === 6 && nb.id === newId && nb.title === want, { n: nb.body.turns.length, id: nb.id });
  A_('D1: the source row and its history rows are byte-identical before / after', snapSrc(X) === src0);
  A_('device: nothing written to sessionStorage; localStorage = only the pending key, set then removed', X.C.log.ss.length === 0 && X.C.log.writes.join() === 'set:' + SS_KEY + ',rem:' + SS_KEY && !X.C.data.has(SS_KEY), { ls: X.C.log.writes, ss: X.C.log.ss });
  /* same mid again = same answer, no second story; another mid with the same newId = copy-newid-taken */
  const n0 = X.rows().length;
  const again = await X.op(Object.assign({}, ch[0].body));
  A_('idem: the same copyhistory (same mid) again -> 200 with the same newId / serverHash, no second story', again.status === 200 && again.json.id === newId && again.json.serverHash === ch[0].j.serverHash && X.rows().length === n0, { st: again.status, e: again.json && again.json.errorCode });
  const other = await X.op(Object.assign({}, ch[0].body, { mid: 'fk1:other' }));
  A_('another mid with the same newId -> 409 copy-newid-taken, no row', other.status === 409 && other.json.errorCode === 'copy-newid-taken' && X.rows().length === n0, { st: other.status, e: other.json && other.json.errorCode });
  /* the new story is an ordinary story: a normal save, and it survives deleting the source */
  const g = await new Promise(res => X.C.W.getStoryV2Once(newId, (r2) => res(r2)));
  const rec = JSON.parse(JSON.stringify(g.j.record)); rec.body.turns.push({ inputType: 'DO', playerText: '続き', narrative: '新しい物語の続き。' });
  const pc = await X.op({ op: 'putcanonical', id: newId, expectedRev: g.j.rev, expectedHash: g.j.serverHash, record: rec, mid: 'fk-int-save', clientCanonicalSchemaMax: 2 });
  A_('the new story takes a normal putcanonical (rev 2)', pc.status === 200 && X.row(newId).rev === 2, { st: pc.status, e: pc.json && pc.json.errorCode });
  const c1 = X.row(SID); const dl = await X.op({ op: 'deletestory2', id: SID, expectedRev: c1.rev, expectedHash: c1.content_hash, expectedAuthority: c1.authority, deleteOpId: 'op-fk-del', clientCanonicalSchemaMax: 2 });
  A_('deleting the source (deletestory2) leaves the new story', dl.status === 200 && X.row(newId) && !X.row(newId).deleted && X.row(newId).rev === 2, { st: dl.status, e: dl.json && dl.json.errorCode });
  const s = X.C.F.status(); A_('status: counts only (no ids, no title)', s.copied === 1 && JSON.stringify(s).indexOf(SID) < 0 && JSON.stringify(s).indexOf(newId) < 0 && JSON.stringify(s).indexOf('港町') < 0, s);
}

// ============ lost: never reached the Worker ============
TAG = 'lost';
{ const X = await world(); await X.C.F.prime();
  let n = 0; X.failOp = op => op === 'copyhistory' && ++n === 1;
  const r1 = await X.C.F.run(SID, X.ROW, { baseTitle: TITLE }); INFO('first', r1);
  const c1 = calls(X, 'copyhistory'), nid = c1[0] && c1[0].body.newId;
  A_('lost: unsettled (readback-absent), one copyhistory attempt, one getstory(newId), no new row, pending kept', r1.code === 'unsettled' && r1.why === 'readback-absent' && c1.length === 1 && calls(X, 'getstory').length === 1 && X.rows().length === 1 && X.C.data.has(SS_KEY), { r1, rows: X.rows() });
  const r2 = await X.C.F.run(SID, X.ROW, { baseTitle: TITLE }); INFO('retry', r2);
  const c2 = calls(X, 'copyhistory');
  A_('retry: getstory(newId) first, then the same newId + mid once -> copied; one new row', r2.code === 'copied' && r2.newId === nid && c2.length === 2 && c2[1].body.newId === nid && c2[1].body.mid === c1[0].body.mid && c2[1].status === 200 && X.rows().length === 2 && !X.C.data.has(SS_KEY), { r2, rows: X.rows().length });
}

// ============ applied: answer lost after the Worker wrote ============
TAG = 'applied';
{ const X = await world(); await X.C.F.prime();
  X.after = op => op === 'copyhistory';
  const r = await X.C.F.run(SID, X.ROW, { baseTitle: TITLE }); INFO('run', r);
  const c = calls(X, 'copyhistory');
  A_('applied + lost: getstory(newId) finds it -> copied (readback), one copyhistory, one new row', r.code === 'copied' && r.readback === true && c.length === 1 && c[0].status === 200 && X.rows().length === 2 && X.row(r.newId) && X.row(r.newId).rev === 1 && !X.C.data.has(SS_KEY), { r, rows: X.rows() });
  X.after = null;
  const again = await X.op(Object.assign({}, c[0].body));
  A_('applied + lost: a stale resend with the same mid answers the same, no second story', again.status === 200 && again.json.id === r.newId && X.rows().length === 2, { st: again.status, e: again.json && again.json.errorCode });
}

// ============ stuck: a reservation of the same mid stays 'processing' (GPT #127-ZU: no new id by time; same newId + mid until definite) ============
TAG = 'stuck';
{ const X = await world(); await X.C.F.prime();
  let n = 0; X.failOp = op => op === 'copyhistory' && ++n === 1;
  const r1 = await X.C.F.run(SID, X.ROW, { baseTitle: TITLE });
  const c1 = calls(X, 'copyhistory'), b1 = c1[0].body, nid = b1.newId;
  /* a stuck reservation of this exact request (same reqHash as the Worker computes), 25 h old: e.g. a Worker run that died after reserving */
  const rh = 'ch1:' + SID + ':' + b1.kind + ':' + b1.rev + ':' + b1.hash + ':' + nid + ':' + sha(String(b1.title)).slice(0, 32);
  X.db.prepare("INSERT INTO idem2 (u,mid,op,reqHash,status,ts) VALUES (?,?,?,?,'processing',?)").run(X.U, b1.mid, 'copyhistory', rh, Date.now() - 25 * 3600e3);
  const pv = JSON.parse(X.C.data.get(SS_KEY)); pv.at = Date.now() - 25 * 3600e3; X.C.data.set(SS_KEY, JSON.stringify(pv));   /* the pending is as old */
  const r2 = await X.C.F.run(SID, X.ROW, { baseTitle: TITLE }), r3 = await X.C.F.run(SID, X.ROW, { baseTitle: TITLE });
  const c3 = calls(X, 'copyhistory');
  A_('stuck: every retry is getstory(newId) (absent) then the same newId + mid + title -> idem-processing -> pending kept; no new id, no row',
    r1.code === 'unsettled' && r2.code === 'pending' && r2.why === 'idem-processing' && r3.code === 'pending' && c3.length === 3 && c3.every(c => c.body.newId === nid && c.body.mid === b1.mid && c.body.title === b1.title) && c3.slice(1).every(c => c.status === 409 && c.j.errorCode === 'idem-processing')
    && X.rows().length === 1 && JSON.parse(X.C.data.get(SS_KEY)).newId === nid, { r: [r1.code, r2.code, r3.code], st: c3.map(c => c.status), rows: X.rows().length });
  /* the Worker's idem GC (24 h) removes the stuck reservation -> the same mid gets a fresh one -> the same newId is inserted once */
  X.db.prepare('DELETE FROM idem2 WHERE ts < ?').run(Date.now() - 86400e3);
  const r4 = await X.C.F.run(SID, X.ROW, { baseTitle: TITLE }); const c4 = calls(X, 'copyhistory');
  A_('stuck: after the reservation is gone, the same newId + mid inserts once -> copied; exactly one new row; pending cleared',
    r4.code === 'copied' && r4.newId === nid && c4.length === 4 && c4[3].status === 200 && c4[3].body.mid === b1.mid && X.rows().length === 2 && X.row(nid) && X.row(nid).rev === 1 && !X.C.data.has(SS_KEY), { r4, rows: X.rows() });
}

// ============ refuse: Worker refusals through the client ============
TAG = 'refuse';
for (const [label, prep, code, rowMod] of [
  ['wrong hash', null, 'copy-history-not-found', R0 => Object.assign({}, R0, { hash: 'e'.repeat(64) })],
  /* the Worker's own story gates answer before the op for these two (passcode: STORY_LOCKED; Vault v1 member: STORY_UNAVAILABLE); copy-protected /
     copy-vault-hold are the op's second line. Either way 409 and nothing written. */
  ['passcode on the source', X => X.db.prepare("UPDATE story_shadow SET pass_hash='x', pass_salt='y', pass_alg='z' WHERE u=? AND story_id=?").run(X.U, SID), 'STORY_LOCKED|copy-protected', null],
  ['source in the Vault (vault_member)', X => X.db.prepare('INSERT INTO vault_member (u, story_id, hidden_at) VALUES (?,?,?)').run(X.U, SID, Date.now()), 'STORY_UNAVAILABLE|copy-vault-hold', null],
  ['source deleted', async X => { const c = X.row(SID); await X.op({ op: 'deletestory2', id: SID, expectedRev: c.rev, expectedHash: c.content_hash, expectedAuthority: c.authority, deleteOpId: 'op-fk-del2', clientCanonicalSchemaMax: 2 }); }, 'not-found', null]]) {
  const X = await world(); await X.C.F.prime();
  if (prep) await prep(X); X.api.length = 0;
  const src0 = snapSrc(X), n0 = X.rows().length;
  const r = await X.C.F.run(SID, rowMod ? rowMod(X.ROW) : X.ROW, { baseTitle: TITLE }); INFO(label, r);
  const c = calls(X, 'copyhistory');
  A_(label + ': refused with ' + code + ' (one copyhistory, no getstory), nothing pending, no new row, the source unchanged', r.code === 'refused' && code.split('|').indexOf(r.why) >= 0 && c.length === 1 && calls(X, 'getstory').length === 0 && !X.C.data.has(SS_KEY) && X.rows().length === n0 && snapSrc(X) === src0, { r, st: c.map(x => [x.status, x.j && x.j.errorCode]) });
  A_(label + ': the plain message says nothing was made', /何も作っていません/.test(X.C.F.whyText(r.why)), X.C.F.whyText(r.why));
}

// ============ kill: CHR_FORK1_OFF ============
TAG = 'kill';
{ const X = await world({ env: { CHR_FORK1_OFF: '1' } });
  const cap = await X.C.F.prime();
  const r = await X.C.F.run(SID, X.ROW, { baseTitle: TITLE });
  A_('env CHR_FORK1_OFF: root copyHistory 0 -> on() false, run refused copy-unavailable, zero copyhistory requests', cap === false && X.C.F.on(SID) === false && r.code === 'refused' && r.why === 'copy-unavailable' && calls(X, 'copyhistory').length === 0 && X.rows().length === 1, { cap, r });
}

// ============ long title ============
TAG = 'long';
{ const LONG = '長い題名'.repeat(15);   // 60 characters
  const X = await world({ title: LONG, metaTitle: LONG }); await X.C.F.prime();
  const r = await X.C.F.run(SID, X.ROW, { baseTitle: LONG }); const t = calls(X, 'copyhistory')[0] && calls(X, 'copyhistory')[0].body.title;
  A_('a 60-character title is cut to 40 (…（M月D日 H:MM の版）) and the Worker accepts it', r.code === 'copied' && t && t.length === 40 && /…（\d+月\d+日 \d+:\d\d の版）$/.test(t) && X.row(r.newId).title === t, { r, t });
}

TAG = 'net-out';
A_('no outside network from the Worker; the client fetched only /save and the root', NET.length === 0 && BLOCKED.length === 0, { NET, BLOCKED });
const fails = R.filter(r => !r.ok).length;
LOG('\n' + (R.length - fails) + ' PASS / ' + fails + ' FAIL');
process.exit(fails ? 1 : 0);
