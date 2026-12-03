// RESTORE1 (CLOUDHIST1 restore 「前の版に戻す」): the decision logic of v292DfixRESTORE1-restore.js and the fix697 narrow read port, in node.
// The real RESTORE1 file runs in a vm sandbox with stubs for fix893 (account), VAULTGATE2, STORE1b.restoreCheck, fix697 (transport), Web Locks
// and a fake localStorage that records every write. Synthetic data only; no network.
// Checks: who it is on for; when the entry shows; the version list (dedupe / order / bad rows); restore = exactly one putcanonical with the
// current rev / hash / title and the chosen body; every refusal / failure path sends no putcanonical (or exactly the one that failed) and
// writes nothing to storage; Vault hidden / unknown never asks for history; the fix697 port passes only listhistory / gethistory with whitelisted fields.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fail = 0, n = 0; const A = (c, m, d) => { n++; if (!c) { fail++; console.log('FAIL', m, d === undefined ? '' : JSON.stringify(d).slice(0, 300)); } };
const SRC = fs.readFileSync(path.join(root, 'v292DfixRESTORE1-restore.js'), 'utf8');
if (SRC.split('var RS_OWNER_GO = false;').length !== 2) throw new Error('RS_OWNER_GO = false not found exactly once (this branch keeps the owner stage closed)');
const SID = 'sunitrs001', TITLE = '試験の物語';
const REC = turns => ({ schema: 2, title: '昔の題名', deleted: false, body: { cfg: {}, cast: {}, scene: {}, turns: Array.from({ length: turns }, (_, i) => ({ n: i })), mode: 'x' }, sidecar: { aiInstr: 'a' } });

function mk(o) {
  o = o || {};
  const data = new Map(Object.entries(Object.assign({ ['chr6_slot_' + SID]: '{"turns":[]}', chr6_slots_meta: JSON.stringify([{ id: SID, name: TITLE }]) }, o.ls || {})));
  const writes = [];
  const ls = { getItem: k => (data.has(String(k)) ? data.get(String(k)) : null), setItem: (k, v) => { writes.push('set:' + k); data.set(String(k), String(v)); }, removeItem: k => { writes.push('rem:' + k); data.delete(String(k)); }, key: i => [...data.keys()][i] || null, get length() { return data.size; } };
  const calls = { list: 0, get: [], put: [], getstory: 0, auth: 0, check: 0 };
  const srv = { rev: 5, hash: 'h'.repeat(64), title: TITLE, authority: 'canonical', schema: 2, deleted: false };
  const hist = o.hist || [{ kind: 'last', rev: 4, savedAt: 4000, turnCount: 28, size: 10 }, { kind: 'spaced', rev: 4, savedAt: 4000, turnCount: 28, size: 10 }, { kind: 'spaced', rev: 2, savedAt: 2000, turnCount: 20, size: 9 }, { kind: 'preshrink', rev: 3, savedAt: 3000, turnCount: 26, size: 9 }, { kind: 'bogus', rev: 1, savedAt: 1, turnCount: 1 }, { kind: 'spaced', rev: -1, savedAt: 1, turnCount: 1 }];
  const tick = f => Promise.resolve().then(f);
  const W697 = {
    historyReadOnce(op, id, a, cb) {
      if (op === 'listhistory') { calls.list++; return tick(() => cb(o.listResp || { status: 200, j: { ok: true, id, history: hist } }, null)); }
      calls.get.push(a); if (o.getFail) return tick(() => cb(o.getFail === 'net' ? null : { status: o.getFail, j: { ok: false } }, o.getFail === 'net' ? 'NETWORK_FAILED' : null));
      const h = hist.find(x => x.kind === a.kind && x.rev === a.rev); if (!h) return tick(() => cb({ status: 404, j: { ok: false, errorCode: 'history-not-found' } }, null));
      const rec = REC(h.turnCount); if (o.badHist) delete rec.body.turns;
      return tick(() => cb({ status: 200, j: { ok: true, id, kind: o.histKind || h.kind, rev: h.rev, recordSchema: o.histSchema || 2, record: rec } }, null)); },
    getStoryV2Once(id, cb) { calls.getstory++; const after = calls.getstory > 1 && o.readback ? o.readback : null; const s = after || srv;
      if (o.curStatus) return tick(() => cb({ status: o.curStatus, j: { ok: false } }, null));
      return tick(() => cb({ status: 200, j: { ok: true, id, rev: s.rev, serverHash: s.hash, authority: s.authority, deleted: s.deleted, recordSchema: s.schema, record: { schema: s.schema, title: s.title, body: { turns: [] } } } }, null)); },
    putCanonicalOnce(p, cb) { calls.put.push(JSON.parse(JSON.stringify(p))); const r = o.putResp === undefined ? { status: 200, j: { ok: true, rev: 6, serverHash: 'n'.repeat(64) } } : o.putResp;
      return tick(() => cb(r, r ? null : 'NETWORK_FAILED')); }
  };
  const held = o.held || [];
  const locks = { query: () => Promise.resolve({ held: held.map(name => ({ name })), pending: [] }), request: (name, opt, cb) => Promise.resolve().then(() => cb(o.lockBusy ? null : { name })) };
  const me = Object.assign({ accountId: 'acc1', entitlement: 'owner', status: 'active' }, o.me || {});
  const el = () => ({ setAttribute() {}, addEventListener() {}, appendChild() {}, style: {}, parentNode: null });
  const w = { localStorage: ls, sessionStorage: { getItem: () => null, setItem: k => writes.push('ss:' + k), removeItem() {} }, console: { log() {}, warn() {} }, setTimeout: (f, ms) => setTimeout(f, Math.min(ms, 5)), clearTimeout,
    Promise, JSON, Date, Math, String, Number, Array, Object, location: { href: 'https://x.pages.dev/home.html' }, navigator: { userAgent: 'unit', locks: o.noLocks ? undefined : locks },
    document: { getElementById: () => null, createElement: el, body: el(), head: el(), documentElement: el() },
    confirm: () => { calls.confirm = (calls.confirm || 0) + 1; return true; }, alert: () => { calls.alert = (calls.alert || 0) + 1; },
    __v292Dfix893: { serverMe: () => me }, __v292Dfix697: W697,
    __v292DfixVAULTGATE2: { state: () => o.vgState || 'visible', authorize: () => { calls.auth++; return Promise.resolve(o.vgAuth || 'visible'); } },
    __v292DfixSTORE1b: o.noStore ? undefined : { restoreCheck: () => { calls.check++; return Promise.resolve(o.check || null); } } };
  w.window = w; vm.createContext(w);
  vm.runInContext(o.src || SRC, w, { filename: 'v292DfixRESTORE1-restore.js' });
  return { w, R: w.__v292DfixRESTORE1, calls, writes, data, srv };
}
const ROW = { kind: 'spaced', rev: 2 };

// ---------- who ----------
{ const X = mk({ ls: { v292DfixRESTORE1On: '1' } }); A(X.R.who().on === true && X.R.who().why === 'key', 'owner + test key -> on (key)', X.R.who()); }
{ const X = mk(); A(X.R.who().on === false && X.R.who().why === 'not-enabled', 'owner without key, stage closed -> off (not-enabled)', X.R.who()); }
{ const X = mk({ src: SRC.replace('var RS_OWNER_GO = false;', 'var RS_OWNER_GO = true;') }); A(X.R.who().on === true && X.R.who().why === 'owner', 'RS_OWNER_GO = true -> on for the owner without key', X.R.who()); }
{ const X = mk({ src: SRC.replace('var RS_OWNER_GO = false;', 'var RS_OWNER_GO = true;'), me: { entitlement: 'beta' } }); A(X.R.who().why === 'not-owner', 'RS_OWNER_GO = true -> still off for a non-owner', X.R.who()); }
{ const X = mk({ ls: { v292DfixRESTORE1On: '1' }, me: { entitlement: 'beta' } }); A(X.R.who().on === false && X.R.who().why === 'not-owner', 'non-owner + key -> off (not-owner)', X.R.who()); }
{ const X = mk({ ls: { v292DfixRESTORE1On: '1' }, me: { status: 'disabled' } }); A(X.R.who().why === 'no-account', 'inactive account -> off', X.R.who()); }
{ const X = mk({ ls: { v292DfixRESTORE1On: '1', v292DfixRESTORE1Off: '1' } }); A(X.R === undefined, 'kill at load -> no global'); }
{ const X = mk({ ls: { v292DfixRESTORE1On: '1' } }); X.data.set('v292DfixRESTORE1Off', '1'); A(X.R.who().why === 'kill' && X.R.entry(SID) === false, 'kill set later -> off from the next call'); }

// ---------- entry (sync, no network) ----------
const KEY = { v292DfixRESTORE1On: '1' };
{ const X = mk({ ls: KEY }); A(X.R.entry(SID) === true, 'entry: visible story with a body -> shown'); A(X.calls.list + X.calls.auth + X.calls.check === 0, 'entry: no network, no check'); }
{ const X = mk({ ls: KEY, vgState: 'hidden' }); A(X.R.entry(SID) === false, 'entry: Vault hidden -> not shown'); }
{ const X = mk({ ls: KEY, vgState: 'unknown' }); A(X.R.entry(SID) === false, 'entry: Vault unknown -> not shown (yet)'); }
{ const X = mk({ ls: KEY }); X.data.delete('chr6_slot_' + SID); A(X.R.entry(SID) === false, 'entry: no body on the device (cloud row) -> not shown'); }
{ const X = mk({ ls: KEY }); A(X.R.entry('default') === false && X.R.entry('s1') === false, 'entry: legacy / bad id -> not shown'); }

// ---------- list ----------
{ const X = mk({ ls: KEY }); const L = await X.R.list(SID);
  A(L.rows && L.rows.length === 3, 'list: 3 rows (rev 4 twice -> once; bad kind and bad rev dropped)', L);
  A(L.rows && L.rows.map(r => r.rev).join(',') === '4,3,2' && L.rows[0].kind === 'last', 'list: newest first, last preferred for the duplicate', L.rows);
  A(X.calls.list === 1 && X.calls.get.length === 0 && X.calls.put.length === 0, 'list: one listhistory only', X.calls);
  A(/^\d{1,2}月\d{1,2}日 \d{1,2}:\d{2}・28ターン$/.test(X.R.label(L.rows[0])), 'label shape 「◯月◯日 ◯:◯◯・◯ターン」', X.R.label(L.rows[0])); }
{ const X = mk({ ls: KEY, listResp: { status: 404, j: { ok: false, errorCode: 'not-found' } } }); const L = await X.R.list(SID); A(L.why === 'not-found', 'list: 404 -> not-found', L); }
{ const X = mk({ ls: KEY, vgAuth: 'hidden' }); const L = await X.R.list(SID); A(L.why === 'vault' && X.calls.list === 0, 'list: authorize hidden -> refused, no listhistory', L); }
{ const X = mk({ ls: KEY, vgAuth: 'open' }); const L = await X.R.list(SID); A(L.why === 'vault' && X.calls.list === 0, 'list: hidden but unlocked (open) -> refused, no listhistory', L); }
{ const X = mk({ ls: KEY, vgAuth: 'unknown' }); const L = await X.R.list(SID); A(L.why === 'vault-unknown' && X.calls.list === 0, 'list: Vault unknown -> refused, no listhistory', L); }
{ const X = mk({ ls: KEY, vgState: 'hidden' }); const L = await X.R.list(SID); A(L.why === 'vault' && X.calls.check === 0 && X.calls.auth === 0, 'list: known hidden -> refused before STORE1b reads anything', L); }
{ const X = mk({ ls: KEY, check: 'unsynced' }); const L = await X.R.list(SID); A(L.why === 'unsynced' && X.calls.list === 0 && X.calls.auth === 0, 'list: STORE1b says unsynced -> refused before Vault ask and listhistory', L); }
{ const X = mk({ ls: KEY, noStore: true }); const L = await X.R.list(SID); A(L.why === 'no-store1b' && X.calls.list === 0, 'list: STORE1b missing (or its kill) -> refused', L); }
{ const X = mk({ ls: KEY, held: ['chronicle:story-open:' + SID] }); const L = await X.R.list(SID); A(L.why === 'open-elsewhere' && X.calls.list === 0, 'list: story open in another tab -> refused', L); }
{ const X = mk({ ls: KEY, noLocks: true }); const L = await X.R.list(SID); A(L.why === 'locks-unavailable' && X.calls.list === 0, 'list: no Web Locks -> refused', L); }
{ const X = mk({ me: { entitlement: 'beta' }, ls: KEY }); const L = await X.R.list(SID); A(/^off:/.test(L.why) && X.calls.list === 0 && X.calls.check === 0, 'list: non-owner -> off, nothing asked', L); }

// ---------- restore ----------
{ const X = mk({ ls: KEY }); const r = await X.R.restore(SID, ROW); const p = X.calls.put[0];
  A(r.code === 'restored' && r.rev === 6 && r.fromRev === 5, 'restore: restored', r);
  A(X.calls.put.length === 1 && X.calls.get.length === 1 && X.calls.get[0].kind === 'spaced' && X.calls.get[0].rev === 2, 'restore: one gethistory, one putcanonical', X.calls);
  A(p && p.id === SID && p.expectedRev === 5 && p.expectedHash === 'h'.repeat(64) && p.mid === 'rs1:' + SID + ':5:spaced:2', 'restore: CAS on the fresh current rev / hash, deterministic mid', p);
  A(p && p.record.schema === 2 && p.record.title === TITLE && p.record.deleted === false && p.record.body.turns.length === 20 && p.record.sidecar.aiInstr === 'a' && Object.keys(p.record).sort().join() === 'body,deleted,schema,sidecar,title', 'restore: record = {schema 2, current title, deleted false, chosen body, chosen sidecar}', p && p.record);
  A(X.calls.auth === 1 && X.calls.check === 1, 'restore: checks run again inside the lock (STORE1b + fresh Vault answer)', X.calls);
  A(X.writes.length === 0, 'restore: nothing written to localStorage / sessionStorage', X.writes);
  A(X.calls.confirm === undefined && X.calls.alert === undefined, 'restore: no window.confirm / alert'); }
{ const X = mk({ ls: KEY, putResp: { status: 200, j: { ok: true, noop: true, rev: 5 } } }); const r = await X.R.restore(SID, ROW); A(r.code === 'same', 'restore: server noop -> same', r); }
const failCases = [
  ['lock not available (other tab)', { lockBusy: true }, 'open-elsewhere', 0, 0],
  ['Vault hidden at restore time', { vgAuth: 'hidden' }, 'vault', 0, 0],
  ['STORE1b refuses (in-flight)', { check: 'in-flight' }, 'in-flight', 0, 0],
  ['current version 404', { curStatus: 404 }, 'current:not-found', 0, 0],
  ['current version not canonical', { mod: s => { s.authority = 'shadow'; } }, 'current:not-canonical', 0, 0],
  ['current version schema 1', { mod: s => { s.schema = 1; } }, 'current:not-schema2', 0, 0],
  ['current version deleted', { mod: s => { s.deleted = true; } }, 'current:deleted', 0, 0],
  ['gethistory 500', { getFail: 500 }, 'history:http:500', 1, 0],
  ['gethistory network', { getFail: 'net' }, 'history:net', 1, 0],
  ['gethistory gone', { hist: [{ kind: 'last', rev: 9, savedAt: 1, turnCount: 1 }] }, 'history:history-gone', 1, 0],
  ['gethistory answers another kind', { histKind: 'last' }, 'history:history-mismatch', 1, 0],
  ['history record not schema 2', { histSchema: 1 }, 'history:history-not-schema2', 1, 0],
  ['history record without turns', { badHist: true }, 'history:history-no-body', 1, 0],
  ['putcanonical 409 hash-mismatch', { putResp: { status: 409, j: { ok: false, errorCode: 'hash-mismatch' } } }, 'conflict', 1, 1],
  ['putcanonical 409 other (contract)', { putResp: { status: 409, j: { ok: false, errorCode: 'AV2_CONTRACT' } } }, 'server:AV2_CONTRACT', 1, 1],
  ['putcanonical 413', { putResp: { status: 413, j: { ok: false, errorCode: 'STORY_TOO_LARGE' } } }, 'server:413:STORY_TOO_LARGE', 1, 1],
  ['putcanonical lost, server unchanged', { putResp: null }, 'send-failed', 1, 1],
];
for (const [name, o, why, gets, puts] of failCases) {
  const X = mk(Object.assign({ ls: KEY }, o)); if (o.mod) o.mod(X.srv);
  const r = await X.R.restore(SID, ROW);
  A(r.code === 'refused' && r.why === why && X.calls.get.length === gets && X.calls.put.length === puts && X.writes.length === 0, 'restore refused: ' + name + ' -> ' + why + ' (gethistory ' + gets + ', putcanonical ' + puts + ', no storage write)', { r, get: X.calls.get.length, put: X.calls.put.length, w: X.writes });
}
{ const X = mk({ ls: KEY, putResp: null, readback: { rev: 6, hash: 'z'.repeat(64), title: TITLE, authority: 'canonical', schema: 2, deleted: false } });
  const r = await X.R.restore(SID, ROW); A(r.code === 'unsettled' && X.calls.put.length === 1 && X.calls.getstory === 2, 'restore: putcanonical lost but the server changed -> unsettled (one readback, no retry)', r); }
{ const X = mk({ ls: KEY }); const r = await X.R.restore(SID, { kind: 'weird', rev: 1 }); A(r.code === 'refused' && r.why === 'bad-row' && X.calls.getstory === 0, 'restore: bad row -> refused before any request', r); }
{ const X = mk({ ls: KEY }); const p1 = X.R.restore(SID, ROW), p2 = X.R.restore(SID, ROW); const [a, b] = await Promise.all([p1, p2]);
  A(a.code === 'restored' && b.code === 'refused' && b.why === 'busy' && X.calls.put.length === 1, 'restore: a second press while running is refused (busy)', [a, b]); }
{ const X = mk({ ls: KEY }); await X.R.restore(SID, ROW); const s = X.R.status(); A(s.restored === 1 && JSON.stringify(s).indexOf(SID) < 0 && JSON.stringify(s).indexOf(TITLE) < 0, 'status: counts only (no story id, no title)', s); }

// ---------- fix697 narrow read port (cut from the file, run with a stub transport) ----------
{ const t = fs.readFileSync(path.join(root, 'v292Dfix697-shadow-story-commit.js'), 'utf8');
  const m = /\n    historyReadOnce: (function\(op, storyId, args, cb\)\{[\s\S]*?\n    \}),\n/.exec(t);
  A(!!m, 'fix697: historyReadOnce found');
  if (m) {
    const sent = []; const f = vm.runInNewContext('(' + m[1] + ')', { postSaveOnce: (b, cb) => { sent.push(b); cb({ status: 200, j: {} }, null); }, isFinite, Math });
    const res = []; const cb = (r, e) => res.push(e || 'ok');
    f('listhistory', SID, { kind: 'last', rev: 3, op: 'putcanonical', record: {} }, cb);
    f('gethistory', SID, { kind: 'spaced', rev: 2, extra: 1, op: 'putcanonical' }, cb);
    f('putcanonical', SID, {}, cb); f('getstory', SID, {}, cb);
    f('gethistory', SID, { kind: 'other', rev: 2 }, cb); f('gethistory', SID, { kind: 'last', rev: -1 }, cb); f('gethistory', SID, { kind: 'last', rev: 1.5 }, cb); f('gethistory', SID, { kind: 'last', rev: '2' }, cb);
    f('listhistory', '', null, cb);
    A(JSON.stringify(sent[0]) === JSON.stringify({ op: 'listhistory', id: SID, clientCanonicalSchemaMax: 2 }), 'fix697: listhistory body = op, id, clientCanonicalSchemaMax 2 only', sent[0]);
    A(JSON.stringify(sent[1]) === JSON.stringify({ op: 'gethistory', id: SID, clientCanonicalSchemaMax: 2, kind: 'spaced', rev: 2 }), 'fix697: gethistory body = op, id, cap 2, kind, rev only', sent[1]);
    A(sent.length === 2 && res.join() === 'ok,ok,OP_NOT_ALLOWED,OP_NOT_ALLOWED,BAD_KIND,BAD_REV,BAD_REV,BAD_REV,BAD_STORY_ID', 'fix697: other ops, bad kind / rev / id refused without a request', res);
  } }
// ---------- STORE1b: the existing callers of evLocalTail keep L5 (only RESTORE1 passes the 4th argument) ----------
{ const t = fs.readFileSync(path.join(root, 'v292DfixSTORE1b-device-free.js'), 'utf8'), calls = t.match(/evLocalTail\(id, env, [^)]*\)/g) || [];
  A(calls.length === 4 && calls[1] === 'evLocalTail(id, env, row, rsSkipRecent)' && calls.filter(c => /, true\)$/.test(c)).length === 1 && /function rsLocal[\s\S]{0,900}evLocalTail\(id, env, rr\.row, true\)/.test(t), 'STORE1b: evLocalTail = definition + 3 calls, only rsLocal skips L5', calls); }
console.log(fail ? fail + ' FAIL / ' + n : 'OK restore1 ' + n + ' checks'); process.exit(fail ? 1 : 0);
