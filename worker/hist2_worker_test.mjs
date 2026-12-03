// hist2_worker_test.mjs — v46.60-hist2 Worker tests (GPT #127-ZL / #127-ZM W1): listhistory rows carry serverHash; the response carries historyOn.
// usage: node hist2_worker_test.mjs <v46.59-restore1 .js (base)> <v46.60-hist2 .js (candidate)> <out.json>
// LOCAL ONLY: the real Worker in-process, node:sqlite D1 (all-or-nothing batch), memory KV; every outside host denied. Synthetic ids only.
// usage: node restore1_worker_test.mjs <v46.58-cloudhist1 r3 .js (base)> <v46.59-restore1 .js (candidate)> <out.json>
// (harness and helpers reused from cloudhist1_worker_test_r3.mjs; the r3 / r1 / vbatch1 files still cover the older behaviour)
import fs from 'node:fs'; import crypto from 'node:crypto';
import { baseEnv, makeAccount, call, loadWorker } from './h/harness.mjs';
const [BASE, CAND, OUT] = process.argv.slice(2);
const R = []; const _log = console.log;
const rec_ = (id, name, ok, d) => { R.push({ id, name, ok: !!ok, d }); _log((ok ? 'PASS ' : 'FAIL ') + id + ' ' + name + (d === undefined ? '' : ' | ' + JSON.stringify(d).slice(0, 400))); };
const NET = []; globalThis.fetch = async function (input) { NET.push(String(input && input.url || input)); return new Response('{"error":"QA_EGRESS_DENIED"}', { status: 502 }); };
console.log = () => {}; console.error = () => {};
const REAL_NOW = Date.now; let T = REAL_NOW.call(Date); Date.now = () => T;
const MIN = 60 * 1000;
const ENV0 = { CHR_VAULT2_SCHEMA: '1', CHR_VAULT2_ARMED: '1', CHR_VAULT2_OWNER_ONLY: '1', VAULT2_SESSION_SECRET: crypto.randomBytes(32).toString('hex'), CHR_ASSET_V2: '1', ADMIN_TOKEN: 'qa-admin-token-0123456789' };
const MASTER = 'qa-master-phrase-1';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const stable = (v) => { if (v === undefined) return 'null'; if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}'; };
const norm = (j) => JSON.parse(JSON.stringify(j ?? null, (k, v) => (k === 'requestId' || k === 'updatedAt' || k === 'serverTs' || k === 'ts' || k === 'exp' || k === 'storySession' || k === 'ns') ? undefined : v));
const rec = (n, o = {}) => ({ title: o.title || 't', body: { cfg: o.cfg || { toneKey: 'calm' }, cast: [], scene: {}, turns: Array.from({ length: n }, (_, i) => ({ narrative: (o.tag || 'n') + i })), mode: null }, sidecar: {} });
const S2SC = () => ({ aiInstr: null, genderMap: null, relations: {}, charStates: {}, charFlags: {}, pendingDice: null, states77: {}, roster307: [], turnSummaryOverrides: {}, chapterTitles: {}, sceneBreaks: [], sceneSummaries: {}, coverSeed: null });
const rec2 = (n, o = {}) => ({ schema: 2, ...rec(n, o), sidecar: { ...S2SC(), ...(o.sc || {}) } });
const PC_KEYS = ['ok', 'shadow', 'canonicalWrite', 'id', 'rev', 'updatedAt', 'serverHash', 'authority', 'deleted', 'requestId'];

async function world(file, extra = {}) {
  const W = await loadWorker(file), ENV = baseEnv({ ...ENV0, ...extra });
  const A = await makeAccount(W, ENV, { entitlement: 'owner' }), B = await makeAccount(W, ENV, { entitlement: 'owner' });
  const C = await makeAccount(W, ENV, { entitlement: 'beta' }), V = await makeAccount(W, ENV, { entitlement: 'owner' });
  for (const a of [A, B, C, V]) await call(W, ENV, { method: 'GET', path: '/auth/me', cookie: a.sid });
  const db = ENV.DB.__db;
  /* the test clock runs for days: keep the synthetic sessions alive (account_session is not part of any comparison) */
  const op = (body, who = A) => { db.prepare('UPDATE account_session SET expires_at=?').run(T + 86400e3); return call(W, ENV, { body, cookie: who.sid }); };
  const U = (who) => 'acct:' + who.accountId;
  const hist = (sid, who = A) => db.prepare('SELECT kind, rev, saved_at, turn_count, content_hash, blob FROM story_history WHERE u=? AND story_id=? ORDER BY kind, rev').all(U(who), sid).map(r => ({ ...r }));
  const hrow = (sid, kind, rev, who = A) => { const r = db.prepare('SELECT kind, rev, content_hash, blob FROM story_history WHERE u=? AND story_id=? AND kind=?' + (rev == null ? ' ORDER BY rev DESC' : ' AND rev=?') + ' LIMIT 1').get(...[U(who), sid, kind].concat(rev == null ? [] : [rev])); return r ? { ...r } : null; };
  const allHist = () => db.prepare('SELECT u, story_id, kind, rev, saved_at, turn_count, content_hash, blob FROM story_history ORDER BY rowid').all().map(r => ({ ...r }));
  const row = (sid, who = A) => { const r = db.prepare('SELECT rev, content_hash, authority, deleted, turn_count, blob, title FROM story_shadow WHERE u=? AND story_id=?').get(U(who), sid); return r ? { ...r } : null; };
  const create = (sid, n, who = A, o = {}) => op({ op: 'putstory', id: sid, baseStoryRev: 0, record: rec(n, o) }, who);
  const save = (sid, n, who = A, o = {}) => { const r = row(sid, who);
    return r.authority === 'canonical' ? op({ op: 'putcanonical', id: sid, expectedRev: r.rev, expectedHash: r.content_hash, record: o.record || rec(n, o), ...(o.extra || {}) }, who)
                                       : op({ op: 'putstory', id: sid, baseStoryRev: r.rev, record: rec(n, o), ...(o.extra || {}) }, who); };
  const promote = (sid, who = A) => { const r = row(sid, who); return op({ op: 'promotestory', id: sid, expectedRev: r.rev, expectedHash: r.content_hash }, who); };
  /* restore: the client sends the history blob unchanged (JSON.parse of the gethistory record), with restoreFrom = {rev, kind, hash} */
  const restore = (sid, h, who = A, o = {}) => { const r = row(sid, who) || { rev: 1, content_hash: 'x' };
    return op({ op: 'putcanonical', id: sid, expectedRev: r.rev, expectedHash: r.content_hash, record: o.record || JSON.parse(h.blob),
      restoreFrom: o.restoreFrom || { rev: h.rev, kind: h.kind, hash: h.content_hash }, clientCanonicalSchemaMax: 2, ...(o.extra || {}) }, who); };
  const ob = ENV.DB.batch.bind(ENV.DB); let hook = null; let batches = 0;
  ENV.DB.batch = async (list) => { batches++; if (hook) { const h = hook; hook = null; h(); } return ob(list); };
  const shadow = () => db.prepare('SELECT u, story_id, rev, content_hash, blob, title, turn_count, snippet, deleted, authority FROM story_shadow ORDER BY u, story_id').all().map(r => ({ ...r }));
  const idemN = () => db.prepare('SELECT COUNT(*) AS n FROM idem2').get().n;
  const snap = () => JSON.stringify([shadow(), allHist(), idemN()]);
  return { W, ENV, A, B, C, V, db, op, U, hist, hrow, allHist, row, create, save, promote, restore, shadow, snap, log: ENV.DB.__log, setHook: (f) => { hook = f; }, batches: () => batches };
}
/* canonical story with 4 versions: rev1 (1 turn, shadow) → rev2 (3) → promote rev3 → rev4 (5) → rev5 (6). 31 min apart. */
async function mkCanon(w, sid, who, p) { who = who || w.A; p = p || sid; const st = [];
  st.push((await w.create(sid, 1, who, { tag: p + 'a' })).status); T += 31 * MIN; st.push((await w.save(sid, 3, who, { tag: p + 'b' })).status); st.push((await w.promote(sid, who)).status);
  T += 31 * MIN; st.push((await w.save(sid, 5, who, { tag: p + 'c' })).status); T += 31 * MIN; st.push((await w.save(sid, 6, who, { tag: p + 'd' })).status);
  if (st.some(x => x !== 200)) throw new Error('mkCanon ' + sid + ' ' + st.join(',')); }
const keysOk = (j) => same(Object.keys(j).filter(k => !PC_KEYS.includes(k)).sort(), ['prerestoreRev', 'restored']);

// ---------------- HIST2 (v46.60-hist2): listhistory rows carry serverHash, response carries historyOn ----------------
const LIST_SQL_C = "SELECT kind, rev, saved_at, turn_count, content_hash, length(CAST(blob AS BLOB)) AS size FROM story_history WHERE u=?1 AND story_id=?2 ORDER BY saved_at DESC, rev DESC";
const LIST_SQL_B = "SELECT kind, rev, saved_at, turn_count, length(CAST(blob AS BLOB)) AS size FROM story_history WHERE u=?1 AND story_id=?2 ORDER BY saved_at DESC, rev DESC";
{ const root = async (file) => { const W = await loadWorker(file), ENV = baseEnv({ ...ENV0 }); const r = await call(W, ENV, { method: 'GET', path: '/' }); return r.json; };
  const jb = await root(BASE), jc = await root(CAND);
  rec_('H0', 'ルート: workerBuild = v46.60-hist2・項目の集合は v46.59 と同じ', jc.workerBuild === 'v46.60-hist2' && same(Object.keys(jb).sort(), Object.keys(jc).sort()), { wb: jc.workerBuild }); }

{ const seq = async (file) => { const w = await world(file); const out = []; const lists = [];
    const step = async (f, isList) => { const r = await f(); out.push([r.status, norm(r.json)]); if (isList) lists.push({ who: isList, r }); T += 7 * MIN; };
    for (const who of [w.A, w.C]) {
      await step(() => w.create('q1', 1, who)); await step(() => w.save('q1', 3, who)); await step(() => w.promote('q1', who));
      for (let i = 0; i < 4; i++) { T += 31 * MIN; await step(() => w.save('q1', 4 + i, who, { tag: 'q' + i })); }
      await step(() => w.save('q1', 2, who));
      await step(() => w.op({ op: 'listhistory', id: 'q1' }, who), who === w.A ? 'A' : 'C');
      await step(() => w.op({ op: 'gethistory', id: 'q1', kind: 'last', rev: w.row('q1', who).rev - 1, clientCanonicalSchemaMax: 2 }, who));
      await step(() => w.op({ op: 'listhistory', id: 'q1' }, who === w.A ? w.B : w.A));                   // other account -> not-found
      await step(() => { const r = w.row('q1', who); return w.op({ op: 'deletestory2', id: 'q1', expectedRev: r.rev, expectedHash: r.content_hash, expectedAuthority: r.authority, deleteOpId: 'op-q1', clientCanonicalSchemaMax: 2 }, who); });
      await step(() => w.op({ op: 'listhistory', id: 'q1' }, who));                                      // deleted -> not-found
    }
    const map = (u) => u === w.U(w.A) ? 'A' : u === w.U(w.B) ? 'B' : u === w.U(w.C) ? 'C' : u;
    return { w, out, lists, sql: w.log.slice(), shadow: w.shadow().map(r => ({ ...r, u: map(r.u) })).sort((x, y) => (x.u + x.story_id).localeCompare(y.u + y.story_id)), hist: w.allHist().map(r => ({ ...r, u: map(r.u) })), batches: w.batches() }; };
  const T0 = T; const b = await seq(BASE); const T1 = T; T = T0; const c = await seq(CAND); T = Math.max(T, T1);
  const strip = (x) => { const j = x[1]; if (j && Array.isArray(j.history)) { const k = { ...j, history: j.history.map(h => { const { serverHash, ...rest } = h; return rest; }) }; delete k.historyOn; return [x[0], k]; } return x; };
  const outC = c.out.map(strip); const bad = b.out.map((x, i) => same(x, outC[i]) ? null : i).filter(x => x !== null);
  const sqlC = c.sql.map(s => typeof s === 'string' ? s.split(LIST_SQL_C).join(LIST_SQL_B) : JSON.parse(JSON.stringify(s).split(LIST_SQL_C).join(LIST_SQL_B)));
  rec_('H1', 'listhistory の serverHash／historyOn を除けば、' + b.out.length + ' 手の応答・SQL 文・物語の表・控えの表・batch 回数が v46.59 と同一', bad.length === 0 && same(b.sql, sqlC) && same(b.shadow, c.shadow) && same(b.hist, c.hist) && b.batches === c.batches,
    { bad, n: [b.sql.length, c.sql.length], sqlSame: same(b.sql, sqlC), sh: same(b.shadow, c.shadow), hi: same(b.hist, c.hist), bt: [b.batches, c.batches] });
  const la = c.lists.find(x => x.who === 'A').r, lc = c.lists.find(x => x.who === 'C').r;
  rec_('H2', 'owner: 各行の serverHash = その版の content_hash（本文ではない 64 桁）・historyOn: true・本文や blob の欄は無い', la.status === 200 && la.json.historyOn === true && la.json.history.length > 0
    && la.json.history.every(h => /^[0-9a-f]{64}$/.test(h.serverHash) && !('blob' in h) && !('record' in h)) , { n: la.json.history && la.json.history.length, on: la.json.historyOn, keys: la.json.history && la.json.history[0] && Object.keys(la.json.history[0]) });
  rec_('H3', 'beta（履歴 OFF）: 200・history 空・historyOn: false', lc.status === 200 && lc.json.historyOn === false && Array.isArray(lc.json.history) && lc.json.history.length === 0, { st: lc.status, on: lc.json.historyOn, n: lc.json.history && lc.json.history.length });
  const nf = c.out.filter((x, i) => i % 1 === 0 && x[0] === 404).length, nfb = b.out.filter(x => x[0] === 404).length;
  rec_('H4', '別アカウント・削除済み: 404（v46.59 と同じ数・同じ形）', nf === nfb && nf >= 4, { nf, nfb }); }

{ /* serverHash matches gethistory's serverHash for every row (same account) */
  const w = await world(CAND); await mkCanon(w, 'm1'); const l = await w.op({ op: 'listhistory', id: 'm1' }); let ok = l.status === 200 && l.json.history.length >= 3;
  for (const h of (l.json.history || [])) { const g = await w.op({ op: 'gethistory', id: 'm1', kind: h.kind, rev: h.rev, clientCanonicalSchemaMax: 2 }); ok = ok && g.status === 200 && g.json.serverHash === h.serverHash && w.hrow('m1', h.kind, h.rev).content_hash === h.serverHash; }
  rec_('H5', '一覧の serverHash = gethistory の serverHash = D1 の content_hash（全行）', ok, { n: l.json.history && l.json.history.length }); }

{ /* kill: CHR_CLOUDHIST1_OFF=1 -> historyOn false, existing rows still listed with hash (read-only, same as v46.59 listing) */
  const w = await world(CAND); await mkCanon(w, 'k1'); w.ENV.CHR_CLOUDHIST1_OFF = '1'; const l = await w.op({ op: 'listhistory', id: 'k1' });
  rec_('H6', 'kill（CHR_CLOUDHIST1_OFF=1）: historyOn: false（行の一覧は v46.59 と同じく読める）', l.status === 200 && l.json.historyOn === false, { st: l.status, on: l.json.historyOn, n: l.json.history && l.json.history.length }); }

rec_('N', '外への通信 0', NET.length === 0, { net: NET.length });
Date.now = REAL_NOW;
const pass = R.filter(x => x.ok).length, failN = R.length - pass;
fs.writeFileSync(OUT, JSON.stringify({ base: BASE, cand: CAND, pass, fail: failN, results: R }, null, 1));
_log('\nTOTAL ' + pass + ' PASS / ' + failN + ' FAIL');
process.exit(failN ? 1 : 0);
