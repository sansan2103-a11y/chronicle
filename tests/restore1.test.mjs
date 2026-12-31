import { part, historyContract } from './helpers/story-reopen.mjs';
// RESTORE1 (CLOUDHIST1 restore 「前の版に戻す」): the decision logic of v292DfixRESTORE1-restore.js and the fix697 narrow read port, in node.
// The real RESTORE1 file runs in a vm sandbox with stubs for fix893 (account), VAULTGATE2, STORE1b.restoreCheck, fix697 (transport), Web Locks
// and a fake localStorage that records every write. Synthetic data only; no network.
// Checks: who it is on for; when the entry shows; the version list (dedupe / order / bad rows); restore = exactly one putcanonical with the
// current rev / hash / title and the chosen body; every refusal / failure path sends no putcanonical (or exactly the one that failed) and
// writes nothing to storage; Vault hidden / unknown never asks for history; the fix697 port passes only listhistory / gethistory with whitelisted fields.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fail = 0, n = 0; const A = (c, m, d) => { n++; if (!c) { fail++; console.log('FAIL', m, d === undefined ? '' : JSON.stringify(d).slice(0, 300)); } };
const SRC_SHIP = fs.readFileSync(path.join(root, 'v292DfixRESTORE1-restore.js'), 'utf8');
/* r5: the shipped file opens the owner stage (RS_OWNER_GO = true). The unit tests run on a copy with the stage closed (false) so the key / kill
   cases stay meaningful; the owner-stage cases below flip it back to true. */
if (SRC_SHIP.split('var RS_OWNER_GO = true;').length !== 2) throw new Error('RS_OWNER_GO = true not found exactly once (owner stage shipped in r5)');
const SRC = SRC_SHIP.replace('var RS_OWNER_GO = true;', 'var RS_OWNER_GO = false;');
const SID = 'sunitrs001', TITLE = '試験の物語';
const RS_ERR = new Set(['restore-unavailable', 'restore-mismatch', 'restore-incompatible', 'restore-current-not-keepable']);

const HH = c => c.repeat(64);   // a 64-hex hash made of one hex digit
const REC = (turns, title) => ({ schema: 2, title: title == null ? TITLE : title, deleted: false, body: { cfg: {}, cast: {}, scene: {}, turns: Array.from({ length: turns }, (_, i) => ({ n: i })), mode: 'x' }, sidecar: { aiInstr: 'a' } });
const HASH_OF_REV = { 1: HH('1'), 2: HH('2'), 3: HH('3'), 4: HH('4'), 5: HH('5') };

function mk(o) {
  o = o || {};
  const data = new Map(Object.entries(Object.assign({ ['chr6_slot_' + SID]: '{"turns":[]}', chr6_slots_meta: JSON.stringify([{ id: SID, name: TITLE }]) }, o.ls || {})));
  const writes = [];
  const ls = { getItem: k => (data.has(String(k)) ? data.get(String(k)) : null), setItem: (k, v) => { writes.push('set:' + k); data.set(String(k), String(v)); }, removeItem: k => { writes.push('rem:' + k); data.delete(String(k)); }, key: i => [...data.keys()][i] || null, get length() { return data.size; } };
  const calls = { list: 0, get: [], put: [], getstory: 0, auth: 0, check: 0, proof: 0 };
  const srv = { rev: 5, hash: HH('a'), title: TITLE, authority: 'canonical', schema: 2, deleted: false };
  const hist = o.hist || [{ kind: 'last', rev: 4, savedAt: 4000, turnCount: 28, size: 10 }, { kind: 'spaced', rev: 4, savedAt: 4000, turnCount: 28, size: 10 }, { kind: 'spaced', rev: 2, savedAt: 2000, turnCount: 20, size: 9 }, { kind: 'preshrink', rev: 3, savedAt: 3000, turnCount: 26, size: 9 }, { kind: 'bogus', rev: 1, savedAt: 1, turnCount: 1 }, { kind: 'spaced', rev: -1, savedAt: 1, turnCount: 1 }];
  hist.forEach(h => { if (h.hash === undefined && HASH_OF_REV[h.rev]) h.hash = HASH_OF_REV[h.rev]; });
  const tick = f => Promise.resolve().then(f);
  const W697 = {
    historyReadOnce(op, id, a, cb) {
      if (op === 'listhistory') { calls.list++; if (o.listResp && (calls.list === 1 || o.listRespAlways)) return tick(() => cb(o.listResp, null)); return tick(() => cb({ status: 200, j: { ok: true, id, history: hist } }, null)); }
      calls.get.push(a); if (o.getFail) return tick(() => cb(o.getFail === 'net' ? null : { status: o.getFail, j: { ok: false } }, o.getFail === 'net' ? 'NETWORK_FAILED' : null));
      const h = hist.find(x => x.kind === a.kind && x.rev === a.rev); if (!h) return tick(() => cb({ status: 404, j: { ok: false, errorCode: 'history-not-found' } }, null));
      const rec = REC(h.turnCount, o.histTitle); if (o.badHist) delete rec.body.turns; if (o.histCast !== undefined) rec.body.cast = o.histCast;
      return tick(() => cb({ status: 200, j: { ok: true, id, kind: o.histKind || h.kind, rev: h.rev, recordSchema: o.histSchema || 2, serverHash: o.histHash !== undefined ? o.histHash : h.hash, record: rec } }, null)); },
    getStoryV2Once(id, cb) { calls.getstory++; const after = calls.getstory > 1 && o.readback ? o.readback : null; const s = after || srv;
      if (o.curStatus) return tick(() => cb({ status: o.curStatus, j: { ok: false } }, null));
      if (after === 'net') return tick(() => cb(null, 'NETWORK_FAILED'));
      return tick(() => cb({ status: 200, j: { ok: true, id, rev: s.rev, serverHash: s.hash, authority: s.authority, deleted: s.deleted, recordSchema: s.schema, record: { schema: s.schema, title: s.title, body: Object.assign({ turns: [] }, o.curCast !== undefined ? { cast: o.curCast } : {}, o.curChars !== undefined ? { characters: o.curChars } : {}) } } }, null)); },
    putCanonicalOnce(p, cb) { calls.put.push(JSON.parse(JSON.stringify(p))); const r = o.putResp === undefined ? { status: 200, j: { ok: true, restored: true, prerestoreRev: 5, rev: 6, serverHash: HH('2') } } : o.putResp;
      if (o.putApplies !== false && (o.putResp === undefined || o.putApplies === true) && !o.noPre) hist.unshift({ kind: 'prerestore', rev: 5, savedAt: 9000, turnCount: 30, hash: HH('a') });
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
    __v292DfixSTORE1b: o.noStore ? undefined : { restoreCheck: () => { calls.check++; return Promise.resolve(o.check || null); },
      restoreProof: () => { calls.proof++; return Promise.resolve(o.proof || { rev: 5, fp: HH('a'), mem: false }); } } };
  w.window = w; vm.createContext(w);
  vm.runInContext(o.src || SRC, w, { filename: 'v292DfixRESTORE1-restore.js' });
  return { w, R: w.__v292DfixRESTORE1, calls, writes, data, srv, hist, held };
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
  A(L.rows && L.rows[2].hash === HH('2'), 'list: the row keeps the history hash', L.rows && L.rows[2]);
  A(X.calls.list === 1 && X.calls.get.length === 0 && X.calls.put.length === 0, 'list: one listhistory only', X.calls);
  A(/^\d{1,2}月\d{1,2}日 \d{1,2}:\d{2}・28ターン$/.test(X.R.label(L.rows[0])), 'label shape 「◯月◯日 ◯:◯◯・◯ターン」', X.R.label(L.rows[0])); }
{ const X = mk({ ls: KEY, hist: [{ kind: 'prerestore', rev: 7, savedAt: 9000, turnCount: 30, hash: HH('7') }, { kind: 'last', rev: 7, savedAt: 8000, turnCount: 30, hash: HH('7') }, { kind: 'prerestore', rev: 5, savedAt: 7000, turnCount: 30, hash: HH('5') }, { kind: 'spaced', rev: 2, savedAt: 2000, turnCount: 20 }] });
  const L = await X.R.list(SID);
  A(L.rows && L.rows.length === 3 && L.rows[0].kind === 'prerestore' && L.rows[1].kind === 'prerestore' && X.R.hint(L.rows[0]) === '戻す前の版', 'list: prerestore rows shown as 「戻す前の版」 (preferred over last for the same version)', L.rows); }
{ const X = mk({ ls: KEY, listResp: { status: 404, j: { ok: false, errorCode: 'not-found' } } }); const L = await X.R.list(SID); A(L.why === 'not-found', 'list: 404 -> not-found', L); }
{ const X = mk({ ls: KEY, vgAuth: 'hidden' }); const L = await X.R.list(SID); A(L.why === 'vault' && X.calls.list === 0, 'list: authorize hidden -> refused, no listhistory', L); }
{ const X = mk({ ls: KEY, vgAuth: 'open' }); const L = await X.R.list(SID); A(L.why === 'vault' && X.calls.list === 0, 'list: hidden but unlocked (open) -> refused, no listhistory', L); }
{ const X = mk({ ls: KEY, vgAuth: 'unknown' }); const L = await X.R.list(SID); A(L.why === 'vault-unknown' && X.calls.list === 0, 'list: Vault unknown -> refused, no listhistory', L); }
{ const X = mk({ ls: KEY, vgState: 'hidden' }); const L = await X.R.list(SID); A(L.why === 'vault' && X.calls.check === 0 && X.calls.auth === 0, 'list: known hidden -> refused before STORE1b reads anything', L); }
{ const X = mk({ ls: KEY, check: 'unsynced' }); const L = await X.R.list(SID); A(L.why === 'unsynced' && X.calls.list === 0 && X.calls.auth === 0, 'list: STORE1b says unsynced -> refused before Vault ask and listhistory', L); }
{ const X = mk({ ls: KEY, noStore: true }); const L = await X.R.list(SID); A(L.why === 'no-store1b' && X.calls.list === 0, 'list: STORE1b missing (or its kill) -> refused', L); }
{ const X = mk({ ls: KEY, held: ['chronicle:story-open:' + SID] }); const L = await X.R.list(SID); A(L.why === 'open-elsewhere' && X.calls.list === 0, 'list: story open in another tab -> refused', L); }
// ---------- r5 (PC 12-03): the lock of a just-closed story page lingers a few seconds -> wait for it; same content (hash) listed once ----------
{ const X = mk({ ls: KEY, held: ['chronicle:story-open:' + SID] }); const nm = 'chronicle:story-open:' + SID; const H = X.held;
  if (H) setTimeout(() => { H.length = 0; }, 30);
  const L = await X.R.list(SID); A(!H || (L.rows && L.rows.length >= 1 && X.calls.list === 1), 'r5 list: a lingering lock that goes away -> waited, then listed', L); }
{ const X = mk({ ls: KEY, hist: [{ kind: 'last', rev: 9, savedAt: 9000, turnCount: 25, hash: HH('9') }, { kind: 'prerestore', rev: 9, savedAt: 9000, turnCount: 25, hash: HH('9') }, { kind: 'prerestore', rev: 7, savedAt: 8000, turnCount: 25, hash: HH('9') }, { kind: 'spaced', rev: 6, savedAt: 7000, turnCount: 26, hash: HH('6') }, { kind: 'spaced', rev: 4, savedAt: 5000, turnCount: 26, hash: HH('6') }, { kind: 'spaced', rev: 3, savedAt: 4000, turnCount: 24, hash: HH('3') }] });
  const L = await X.R.list(SID);
  A(L.rows && L.rows.length === 3, 'r5 list: same content (hash) on different revs -> one row each', L.rows);
  A(L.rows && L.rows[0].kind === 'prerestore' && L.rows[0].rev === 9 && L.rows[0].hash === HH('9'), 'r5 list: the kept row is the newest prerestore for that content', L.rows && L.rows[0]);
  A(L.rows && L.rows[1].rev === 6 && L.rows[1].kind === 'spaced' && L.rows[2].rev === 3, 'r5 list: same kind -> newest kept; order newest first', L.rows); }
// ---------- r6: three 'last' rows (Worker v46.61) -> only the newest is labelled 「ひとつ前の保存」 ----------
{ const X = mk({ ls: KEY, hist: [{ kind: 'last', rev: 9, savedAt: 9000, turnCount: 27, hash: HH('9') }, { kind: 'last', rev: 8, savedAt: 8000, turnCount: 26, hash: HH('8') }, { kind: 'last', rev: 7, savedAt: 7000, turnCount: 25, hash: HH('7') }] });
  const L = await X.R.list(SID);
  A(L.rows && L.rows.length === 3 && X.R.hint(L.rows[0]) === 'ひとつ前の保存' && X.R.hint(L.rows[1]) === '' && X.R.hint(L.rows[2]) === '', "r6 list: three 'last' rows -> only the newest says 「ひとつ前の保存」", L.rows && L.rows.map(r => X.R.hint(r))); }
{ const X = mk({ ls: KEY, noLocks: true }); const L = await X.R.list(SID); A(L.why === 'locks-unavailable' && X.calls.list === 0 && X.calls.check === 0, 'list: no Web Locks -> refused', L); }
{ const X = mk({ ls: Object.assign({ v292DfixSOL1Off: '1' }, KEY) }); const L = await X.R.list(SID); A(L.why === 'open-lock-off' && X.calls.list === 0 && X.calls.check === 0, 'list: SOL1 kill (story pages hold no open lock) -> refused', L); }
{ const X = mk({ me: { entitlement: 'beta' }, ls: KEY }); const L = await X.R.list(SID); A(/^off:/.test(L.why) && X.calls.list === 0 && X.calls.check === 0, 'list: non-owner -> off, nothing asked', L); }

// ---------- peek (pick a version: read only, title for the confirmation) ----------
{ const X = mk({ ls: KEY }); const p = await X.R.peek(SID, ROW); A(p.hv && p.hv.title === TITLE && p.hv.hash === HH('2') && X.calls.get.length === 1 && X.calls.put.length === 0, 'peek: one gethistory, title and hash for the confirmation, nothing sent', p); }
{ const X = mk({ ls: KEY, histTitle: '昔の題名' }); const p = await X.R.peek(SID, ROW); A(p.why === 'title-differs' && X.calls.put.length === 0, 'peek: version with another title -> refused (title-differs)', p); }
{ const X = mk({ ls: KEY, vgAuth: 'hidden' }); const p = await X.R.peek(SID, ROW); A(p.why === 'vault' && X.calls.get.length === 0, 'peek: Vault hidden -> refused before gethistory', p); }

// ---------- restore ----------
{ const X = mk({ ls: KEY }); const r = await X.R.restore(SID, ROW); const p = X.calls.put[0];
  A(r.code === 'restored' && r.rev === 6 && r.fromRev === 5, 'restore: restored', r);
  A(X.calls.put.length === 1 && X.calls.get.length === 1 && X.calls.get[0].kind === 'spaced' && X.calls.get[0].rev === 2, 'restore: one gethistory, one putcanonical', X.calls);
  A(p && p.id === SID && p.expectedRev === 5 && p.expectedHash === HH('a') && p.mid === 'rs1:' + SID + ':5:spaced:2', 'restore: CAS on the fresh current rev / hash, deterministic mid', p);
  A(p && JSON.stringify(p.restoreFrom) === JSON.stringify({ rev: 2, kind: 'spaced', hash: HH('2') }), 'restore: restoreFrom = { rev, kind, hash of the history row }', p && p.restoreFrom);
  A(p && JSON.stringify(p.record) === JSON.stringify(REC(20)), 'restore: the record is the gethistory record unchanged', p && p.record);
  A(X.calls.auth === 1 && X.calls.check === 1 && X.calls.proof === 1, 'restore: checks run again inside the lock (STORE1b + fresh Vault answer + J5 proof)', X.calls);
  A(X.calls.list === 1, 'restore: one listhistory after the send (prerestore verified)', X.calls.list);
  A(X.writes.length === 0, 'restore: nothing written to localStorage / sessionStorage', X.writes);
  A(X.calls.confirm === undefined && X.calls.alert === undefined, 'restore: no window.confirm / alert'); }
{ const X = mk({ ls: KEY, putResp: { status: 200, j: { ok: true, noop: true, rev: 5 } } }); const r = await X.R.restore(SID, ROW); A(r.code === 'same', 'restore: server noop -> same', r); }
{ const X = mk({ ls: KEY, hist: [{ kind: 'spaced', rev: 2, savedAt: 1, turnCount: 20, hash: HH('a') }] }); const r = await X.R.restore(SID, ROW); A(r.code === 'same' && X.calls.put.length === 0, 'restore: chosen version = current hash -> same, nothing sent', r); }
// undo: restore from the prerestore row
{ const X = mk({ ls: KEY, hist: [{ kind: 'prerestore', rev: 3, savedAt: 9000, turnCount: 30, hash: HH('3') }, { kind: 'spaced', rev: 2, savedAt: 2000, turnCount: 20 }] });
  const r = await X.R.restore(SID, { kind: 'prerestore', rev: 3 }); const p = X.calls.put[0];
  A(r.code === 'restored' && p && p.restoreFrom.kind === 'prerestore' && p.restoreFrom.rev === 3 && X.calls.get[0].kind === 'prerestore', 'undo: restore from 「戻す前の版」 (prerestore) sends restoreFrom kind prerestore', { r, rf: p && p.restoreFrom }); }
// ---------- r4 (review medium / #127-ZK K1): a version without a character the current cloud version has -> refused, nothing sent (every story shape) ----------
{ const legacyCur = { hero: { name: '凪' }, npcs: [{ name: '千代' }, { name: '新顔の男' }] }, legacyOld = { hero: { name: '凪' }, npcs: [{ name: '千代' }] };
  const cases = [
    ['legacy cast (hero + npcs by name): a character added later', { curCast: legacyCur, histCast: legacyOld }, 'cast-changed'],
    ['legacy cast: NFC / spaces in names are the same character', { curCast: { hero: { name: '凪' }, npcs: [{ name: ' 千代 ' }] }, histCast: { hero: { name: '凪' }, npcs: [{ name: '千代' }] } }, 'restored'],
    ['legacy cast: the older version has more characters -> allowed', { curCast: legacyOld, histCast: legacyCur }, 'restored'],
    ['legacy cast as an array: a character added later', { curCast: [{ name: 'x' }, { name: 'y' }], histCast: [{ name: 'x' }] }, 'cast-changed'],
    ['body.characters list: a character added later', { curChars: [{ name: 'z' }], histCast: {} }, 'cast-changed'],
    ['display_name only: a character added later', { curCast: { npcs: [{ display_name: 'd1' }] }, histCast: { npcs: [] } }, 'cast-changed'],
    ['stable id present: the version lacks that id (same name, no id) -> refused', { curCast: { npcs: [{ character_id: 'ch_aaaaaaaa01', name: 'A' }] }, histCast: { npcs: [{ name: 'A' }] } }, 'cast-changed'],
    ['stable id present: same id under another name -> allowed', { curCast: { npcs: [{ character_id: 'ch_aaaaaaaa01', name: 'A' }] }, histCast: { npcs: [{ character_id: 'ch_aaaaaaaa01', name: 'A2' }] } }, 'restored'],
    ['no characters in the current version -> allowed', { curCast: {}, histCast: legacyOld }, 'restored'],
  ];
  for (const [label, o, want] of cases) { const X = mk(Object.assign({ ls: KEY }, o)); const r = await X.R.restore(SID, ROW);
    if (want === 'restored') A(r.code === 'restored' && X.calls.put.length === 1, 'cast: ' + label, r);
    else A(r.code === 'refused' && r.why === 'cast-changed' && X.calls.put.length === 0 && X.writes.length === 0 && X.calls.list === 0, 'cast: ' + label + ' -> refused, nothing sent', { r, put: X.calls.put.length }); }
  { const X = mk({ ls: KEY, putResp: { status: 409, j: { ok: false, errorCode: 'CHARACTER_ID_REMOVED' } }, putApplies: false }); const r = await X.R.restore(SID, ROW);
    A(r.code === 'refused' && r.why === 'cast-changed' && X.calls.put.length === 1, 'cast: Worker asset v2 refusal (409 CHARACTER_ID_REMOVED) -> cast-changed', r); }
  A(/登場人物/.test(mk({ ls: KEY }).R.whyText('cast-changed')) && /何も変わっていません/.test(mk({ ls: KEY }).R.whyText('cast-changed')), 'cast: plain message for cast-changed'); }
const failCases = [
  ['lock not available (other tab)', { lockBusy: true }, 'open-elsewhere', 0, 0],
  ['Vault hidden at restore time', { vgAuth: 'hidden' }, 'vault', 0, 0],
  ['STORE1b refuses (in-flight)', { check: 'in-flight' }, 'in-flight', 0, 0],
  ['STORE1b refuses (unsynced / dirty)', { check: 'unsynced' }, 'unsynced', 0, 0],
  ['STORE1b refuses (journal)', { check: 'journal' }, 'journal', 0, 0],
  ['STORE1b refuses (rescue)', { check: 'rescue' }, 'rescue', 0, 0],
  ['SOL1 kill', { ls: Object.assign({ v292DfixSOL1Off: '1' }, KEY) }, 'open-lock-off', 0, 0],
  ['J5: device copy differs from the last confirmed hash', { proof: { why: 'device-differs' } }, 'device:device-differs', 0, 0],
  ['J5: device copy not verifiable', { proof: { why: 'device-unproven' } }, 'device:device-unproven', 0, 0],
  ['J5: no marker', { proof: { why: 'no-marker' } }, 'device:no-marker', 0, 0],
  ['server moved past the last confirmed version', { proof: { rev: 4, fp: HH('4') } }, 'server-moved', 0, 0],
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
  ['history record without a hash', { histHash: null }, 'history:history-no-hash', 1, 0],
  ['history hash differs from the list row', { histHash: HH('9'), rowHash: HH('2') }, 'history:history-hash-mismatch', 1, 0],
  ['history title differs from the current title', { histTitle: '昔の題名' }, 'title-differs', 1, 0],
  ['putcanonical 409 hash-mismatch', { putResp: { status: 409, j: { ok: false, errorCode: 'hash-mismatch' } } }, 'conflict', 1, 1],
  ['putcanonical restore-unavailable', { putResp: { status: 404, j: { ok: false, errorCode: 'restore-unavailable' } } }, 'restore-unavailable', 1, 1],
  ['putcanonical restore-mismatch', { putResp: { status: 409, j: { ok: false, errorCode: 'restore-mismatch' } } }, 'restore-mismatch', 1, 1],
  ['putcanonical restore-incompatible', { putResp: { status: 422, j: { ok: false, errorCode: 'restore-incompatible' } } }, 'restore-incompatible', 1, 1],
  ['putcanonical restore-current-not-keepable', { putResp: { status: 409, j: { ok: false, errorCode: 'restore-current-not-keepable' } } }, 'restore-current-not-keepable', 1, 1],
  ['putcanonical 409 other (contract)', { putResp: { status: 409, j: { ok: false, errorCode: 'AV2_CONTRACT' } } }, 'server:AV2_CONTRACT', 1, 1],
  ['putcanonical 413', { putResp: { status: 413, j: { ok: false, errorCode: 'STORY_TOO_LARGE' } } }, 'server:413:STORY_TOO_LARGE', 1, 1],
];
for (const [name, o, why, gets, puts] of failCases) {
  const X = mk(Object.assign({ ls: KEY }, o)); if (o.mod) o.mod(X.srv);
  const r = await X.R.restore(SID, o.rowHash ? Object.assign({ hash: o.rowHash }, ROW) : ROW);
  A(r.code === 'refused' && r.why === why && X.calls.get.length === gets && X.calls.put.length === puts && X.writes.length === 0, 'restore refused: ' + name + ' -> ' + why + ' (gethistory ' + gets + ', putcanonical ' + puts + ', no storage write)', { r, get: X.calls.get.length, put: X.calls.put.length, w: X.writes });
  if (RS_ERR.has(why)) A(/何も変わっていません/.test(X.R.whyText(why)) && !/[a-z]-[a-z]/.test(X.R.whyText(why)), 'restore: plain Japanese message for ' + why, X.R.whyText(why));
}
// J1: no answer (network / 25 s timeout) -> no resend; re-read and report
{ const X = mk({ ls: KEY, putResp: null, putApplies: false });
  const r = await X.R.restore(SID, ROW); A(r.code === 'unsettled' && r.why === 'readback-unchanged' && X.calls.put.length === 1 && X.calls.getstory === 2, 'timeout, server unchanged -> unsettled (readback-unchanged), one putcanonical, one readback, no resend', r); }
{ const X = mk({ ls: KEY, putResp: null, putApplies: true, readback: { rev: 6, hash: HH('2'), title: TITLE, authority: 'canonical', schema: 2, deleted: false } });
  const r = await X.R.restore(SID, ROW); A(r.code === 'restored' && r.readback === true && X.calls.put.length === 1 && X.calls.list === 1, 'timeout, but the readback shows the chosen version + prerestore -> restored (verified), no resend', r); }
{ const X = mk({ ls: KEY, putResp: null, putApplies: false, readback: { rev: 6, hash: HH('z'.replace('z', 'e')), title: TITLE, authority: 'canonical', schema: 2, deleted: false } });
  const r = await X.R.restore(SID, ROW); A(r.code === 'unsettled' && r.why === 'readback-changed' && X.calls.put.length === 1, 'timeout, server changed to something else -> unsettled, no resend', r); }
{ const X = mk({ ls: KEY, putResp: null, putApplies: false, readback: 'net' });
  const r = await X.R.restore(SID, ROW); A(r.code === 'unsettled' && /^readback:/.test(r.why) && X.calls.put.length === 1, 'timeout, readback fails too -> unsettled, no resend', r); }
// step 3: prerestore verification
{ const X = mk({ ls: KEY, noPre: true }); const r = await X.R.restore(SID, ROW); A(r.code === 'unverified' && r.why === 'prerestore-missing' && X.calls.put.length === 1, 'restored but no prerestore row -> unverified (not opened)', r);
  A(JSON.stringify(X.R.status()).indexOf(SID) < 0 && X.R.status().refused['prerestore-missing'] === 1, 'unverified: logged as a code only (no id)', X.R.status()); }
{ const X = mk({ ls: KEY, putResp: { status: 200, j: { ok: true, rev: 6, serverHash: HH('2') } }, putApplies: true }); const r = await X.R.restore(SID, ROW); A(r.code === 'unconfirmed' && r.why === 'restore-not-acknowledged', 'success without restored:true (old Worker) -> unconfirmed (not opened)', r); }
{ const X = mk({ ls: KEY, putResp: { status: 200, j: { ok: true, restored: true, prerestoreRev: 4, rev: 6 } }, putApplies: true }); const r = await X.R.restore(SID, ROW); A(r.code === 'unconfirmed' && r.why === 'prerestore-rev-differs', 'prerestoreRev != the rev before the restore -> unconfirmed', r); }
{ const X = mk({ ls: KEY, listResp: { status: 500, j: { ok: false } }, listRespAlways: true }); const r = await X.R.restore(SID, ROW); A(r.code === 'unverified' && /^prerestore-list:/.test(r.why), 'prerestore list fails -> unverified', r); }
{ const X = mk({ ls: KEY }); const r = await X.R.restore(SID, { kind: 'weird', rev: 1 }); A(r.code === 'refused' && r.why === 'bad-row' && X.calls.getstory === 0, 'restore: bad row -> refused before any request', r); }
{ const X = mk({ ls: KEY }); const p1 = X.R.restore(SID, ROW), p2 = X.R.restore(SID, ROW); const [a, b] = await Promise.all([p1, p2]);
  A(a.code === 'restored' && b.code === 'refused' && b.why === 'busy' && X.calls.put.length === 1, 'restore: a second press while running is refused (busy)', [a, b]); }
{ const X = mk({ ls: KEY }); await X.R.restore(SID, ROW); const s = X.R.status(); A(s.restored === 1 && s.sends === 1 && JSON.stringify(s).indexOf(SID) < 0 && JSON.stringify(s).indexOf(TITLE) < 0, 'status: counts only (no story id, no title)', s); }
// review low: the title is not shown before the checks pass
{ const ok = /m\.checked = true; m\.title = titleOf\(id\)/.test(SRC) && /var m = M = \{ id: id, title: '', checked: false/.test(SRC) && /M\.title && M\.checked/.test(SRC); A(ok, 'openSheet: the title is read and drawn only after the checks pass'); }
{ A(SRC.indexOf('いまの版は『戻す前の版』としてクラウドに残ります（最大 2 つ）') > 0 && SRC.indexOf('この画面から、また戻せます') < 0, 'confirmation wording: 「いまの版は『戻す前の版』としてクラウドに残ります（最大 2 つ）」'); }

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
{ const t = fs.readFileSync(path.join(root, 'v292Dfix697-shadow-story-commit.js'), 'utf8');
  const m = /\n    historyReadOnce: (function\(op, storyId, args, cb\)\{[\s\S]*?\n    \}),\n/.exec(t);
  if (m) { const sent = []; const f = vm.runInNewContext('(' + m[1] + ')', { postSaveOnce: (b, cb) => { sent.push(b); cb({ status: 200, j: {} }, null); }, isFinite, Math });
    f('gethistory', SID, { kind: 'prerestore', rev: 5 }, () => {}); A(sent.length === 1 && sent[0].kind === 'prerestore', 'fix697: gethistory accepts kind prerestore', sent); }
  const m2 = /\n  (function putCanonicalOnceImpl\(payload, cb\)\{[\s\S]*?\n  \})\n/.exec(t);
  A(!!m2, 'fix697: putCanonicalOnceImpl found');
  if (m2) {
    const sent = []; const f = vm.runInNewContext(part(t,'function homeDocument(){','async function restoreHistory(')+'(' + m2[1] + ')', { editMode:null,location:{pathname:'/index.html'},window:{}, postSaveOnce: (b, cb) => { sent.push(b); cb({ status: 200, j: {} }, null); }, isFinite, Math });
    const res = []; const cb = (r, e) => res.push(e || 'ok');
    const base = { id: SID, expectedRev: 5, expectedHash: HH('a'), record: { schema: 2, title: 't' }, mid: 'm1' };
    f(Object.assign({}, base), cb);
    f(Object.assign({}, base, { restoreFrom: { rev: 2, kind: 'spaced', hash: HH('2'), extra: 1 } }), cb);
    f(Object.assign({}, base, { restoreFrom: { rev: 2, kind: 'other', hash: HH('2') } }), cb);
    f(Object.assign({}, base, { restoreFrom: { rev: 2.5, kind: 'last', hash: HH('2') } }), cb);
    f(Object.assign({}, base, { restoreFrom: { rev: 2, kind: 'last', hash: 'abc' } }), cb);
    f(Object.assign({}, base, { restoreFrom: 'x' }), cb);
    A(JSON.stringify(Object.keys(sent[0])) === JSON.stringify(['op', 'id', 'expectedRev', 'expectedHash', 'record', 'mid', 'clientCanonicalSchemaMax']), 'fix697: a normal putcanonical body is unchanged (no restoreFrom key)', Object.keys(sent[0] || {}));
    A(sent[1] && JSON.stringify(sent[1].restoreFrom) === JSON.stringify({ rev: 2, kind: 'spaced', hash: HH('2') }), 'fix697: restoreFrom passes only rev / kind / hash', sent[1] && sent[1].restoreFrom);
    A(sent.length === 2 && res.join() === 'ok,ok,BAD_RESTORE_FROM,BAD_RESTORE_FROM,BAD_RESTORE_FROM,BAD_RESTORE_FROM', 'fix697: a malformed restoreFrom is refused without a request', res);
  } }
// ---------- STORE1b: the existing callers of evLocalTail keep L5 (only RESTORE1 passes the 4th argument) ----------
{ const t = fs.readFileSync(path.join(root, 'v292DfixSTORE1b-device-free.js'), 'utf8'), calls = t.match(/evLocalTail\(id, env, [^)]*\)/g) || [];
  A(calls.length === 4 && calls[1] === 'evLocalTail(id, env, row, rsSkipRecent)' && calls.filter(c => /, true\)$/.test(c)).length === 1 && /function rsLocal[\s\S]{0,900}evLocalTail\(id, env, rr\.row, true\)/.test(t), 'STORE1b: evLocalTail = definition + 3 calls, only rsLocal skips L5', calls); }
await historyContract(root,SID,A,fs.readFileSync(path.join(root,'v292Dfix697-shadow-story-commit.js'),'utf8'),'spaced');
console.log(fail ? fail + ' FAIL / ' + n : 'OK restore1 ' + n + ' checks'); process.exit(fail ? 1 : 0);
