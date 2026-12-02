// ARCHIVE1 (ruling #127-ZE): the fix562 'archive-move' permission and the fix569 gate (no browser, no IndexedDB).
// The real KEY1 / fix569 / fix562 files run in a vm sandbox with a fake localStorage. Synthetic data only.
// Checks: only an armed ARCHIVE1 proof for that exact key of that story, the value as read (length + fnv), within 60 s, the same active
// account, a live meta row, and idbVerified lets fix569 delete; kill keys, other intents and other keys are refused; other intents are unchanged.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fail = 0, n = 0; const A = (c, m, d) => { n++; if (!c) { fail++; console.log('FAIL', m, d === undefined ? '' : JSON.stringify(d).slice(0, 300)); } };
const FILES = ['v292DfixKEY1-story-key.js', 'v292Dfix569-gc-shadow.js', 'v292Dfix562-backup-inventory.js'];
const SID = 'sarchtest01', SID2 = 'sarchtest02', NOW = Date.now(), ACCT = 'acc_unit_1';
const BKK = 'chr6_bk_guard_chr6_slot_' + SID + '_' + (NOW - 3600e3), GENK = '__gen_chr6_slot_' + SID;
function world(extra) {
  const data = new Map(Object.entries(Object.assign({
    ['chr6_slot_' + SID]: JSON.stringify({ turns: [{ n: 'a' }] }), ['chr6_slot_' + SID2]: JSON.stringify({ turns: [] }),
    chr6_slots_meta: JSON.stringify([{ id: SID, name: 'x', key: 'chr6_slot_' + SID }, { id: SID2, name: 'y', key: 'chr6_slot_' + SID2 }]),
    [BKK]: 'backup-value-' + 'x'.repeat(300), [GENK]: JSON.stringify([{ t: NOW - 7200e3, turns: 1, data: 'gen' }]),
    ['chr6_bk_guard_chr6_slot_' + SID2 + '_' + (NOW - 3600e3)]: 'other-story-backup'
  }, extra || {})));
  const Proto = function () {};
  Proto.prototype.getItem = function (k) { k = String(k); return data.has(k) ? data.get(k) : null; };
  Proto.prototype.setItem = function (k, v) { data.set(String(k), String(v)); };
  Proto.prototype.removeItem = function (k) { data.delete(String(k)); };
  Proto.prototype.key = function (i) { const a = [...data.keys()]; return i < a.length ? a[i] : null; };
  Proto.prototype.clear = function () { data.clear(); };
  const ls = new Proxy(new Proto(), { get(t, p) { if (p === 'length') return data.size; if (p in Proto.prototype) return t[p]; return data.has(p) ? data.get(p) : undefined; },
    ownKeys() { return [...data.keys()]; }, getOwnPropertyDescriptor(t, p) { return data.has(p) ? { value: data.get(p), enumerable: true, configurable: true, writable: true } : undefined; } });
  const me = { accountId: ACCT, status: 'active', entitlement: 'beta' };
  const w = { localStorage: ls, Storage: Proto, console: { log() {}, warn() {}, error() {}, info() {} }, Date, JSON, Math, setTimeout() { return 0; }, clearTimeout() {}, setInterval() { return 0; }, clearInterval() {},
    location: { pathname: '/home.html', search: '', href: 'https://x.pages.dev/home.html' }, document: { readyState: 'complete', addEventListener() {}, hidden: false }, navigator: {}, addEventListener() {} };
  w.window = w; w.self = w; w.__v292Dfix893 = { serverMe: () => me }; w.__chronicleStoryLifecycle = { tombstoneBarrierReady: true };
  vm.createContext(w);
  for (const f of FILES) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), w, { filename: f });
  return { w, data, me, I: w.__v292Dfix562, G: w.__v292Dfix569 };
}
function proof(X, key, o) { const v = X.data.get(key); return Object.assign({ v: 1, kind: 'ARCHIVE1', storyId: SID, key, bytes: v.length, fnv: X.I._a1Fnv(v), sha256: 'a'.repeat(64), idbSha256: 'a'.repeat(64), idbVerified: true, accountId: ACCT, armedAt: Date.now() }, o || {}); }
function attempt(X, key, o, opt) {
  opt = opt || {}; const v = X.data.get(key);
  const armed = opt.noArm ? null : X.I.archive1Arm(proof(X, key, o));
  try {
    const pol = X.I.deletePolicy({ key: opt.polKey || key, value: opt.polValue != null ? opt.polValue : v, intent: opt.intent || 'archive-move', archive1Proof: opt.otherProof || armed });
    const rr = X.G.tryDeleteExact({ key, expectedBytes: v.length, expectedHash: X.I._a1Fnv(v), intent: opt.intent || 'archive-move', path: 'unit', reason: 'unit' });
    return { allow: pol.allow, code: pol.code, why: pol.archiveWhy, gate: rr && rr.code, gone: !X.data.has(key), armed: !!armed };
  } finally { X.I.archive1Disarm(); }
}
// pass: backup and generation
{ const X = world(); const r = attempt(X, BKK); A(r.allow && r.gate === 'deleted' && r.gone, 'armed proof for a guard backup -> allowed and deleted', r); }
{ const X = world(); const r = attempt(X, GENK); A(r.allow && r.gate === 'deleted' && r.gone, 'armed proof for __gen_ -> allowed and deleted', r); }
// refusals (policy) and the gate itself (scoped protection) without the proof
const cases = [
  ['no proof armed', {}, { noArm: true }, 'proof-not-armed'],
  ['a different (unarmed) proof object', {}, { otherProof: { kind: 'ARCHIVE1' }, policyOnly: true }, 'proof-not-armed'],
  ['idbVerified false', { idbVerified: false }, {}, 'proof-not-verified'],
  ['sha256 not hex64', { sha256: 'zz' }, {}, 'proof-not-verified'],
  ['proof older than 60 s', { armedAt: Date.now() - 61000 }, {}, 'proof-expired'],
  ['another account', { accountId: 'acc_other' }, {}, 'proof-account'],
  ['value changed since read', {}, { polValue: 'changed', policyOnly: true }, 'value-changed'],
  ['story id of another story', { storyId: SID2 }, {}, 'key-not-in-proof'],
  ['legacy id', { storyId: 'default' }, {}, 'proof-story-shape'],
];
for (const [name, o, opt, why] of cases) { const X = world(); const r = attempt(X, BKK, o, opt); A(!r.allow && r.why === why && (opt.policyOnly || !r.gone), 'refused: ' + name + ' (' + why + ')' + (opt.policyOnly ? ' [policy only: the gate sees the real armed proof and the unchanged value]' : ' [policy and gate]'), r); }
// value changed in localStorage after the proof was armed: the gate refuses (scoped protection re-reads the proof key)
{ const X = world(); const armed = X.I.archive1Arm(proof(X, BKK)); X.data.set(BKK, X.data.get(BKK) + '!'); const v = X.data.get(BKK);
  const rr = X.G.tryDeleteExact({ key: BKK, expectedBytes: v.length, expectedHash: X.I._a1Fnv(v), intent: 'archive-move', path: 'unit' }); X.I.archive1Disarm();
  A(rr.code === 'protected' && X.data.has(BKK), 'gate: value changed after arming -> protected, kept', rr); }
{ const X = world(); const r = attempt(X, BKK, {}, { polKey: 'chr6_bk_guard_chr6_slot_' + SID2 + '_' + (NOW - 3600e3) }); A(!r.allow && r.why === 'key-not-in-proof', 'refused: policy asked for another key', r); }
{ const X = world({ chr6_slots_meta: JSON.stringify([{ id: SID, deleted: true, deletedAt: new Date().toISOString() }]) }); const r = attempt(X, BKK); A(!r.allow && r.why === 'not-live-story' && !r.gone, 'refused: story not live (tombstone)', r); }
{ const X = world(); X.me.status = 'disabled'; const r = attempt(X, BKK); A(!r.allow && r.why === 'proof-account' && !r.gone, 'refused: account not active', r); }
for (const k of ['v292DfixARCHIVE1Off', 'v292DfixSTORE1Off']) { const X = world({ [k]: '1' }); const r = attempt(X, BKK); A(!r.armed && !r.allow && !r.gone, 'kill ' + k + ': arm refused, nothing deleted', r); }
// key shapes that ARCHIVE1 never moves
for (const k of ['chr6_bk_cloudsync_' + NOW, 'chr6_slot_' + SID, 'chr6_bk_fix409_' + NOW, 'v292Dfix402_f781g_' + SID]) {
  const X = world({ [k]: X0v(k) }); const r = attempt(X, k, { key: k }); A(!r.allow && !r.gone, 'refused key shape ' + k.replace(SID, '<id>').replace(String(NOW), '<ts>'), r); }
function X0v(k) { return 'v-' + k.length; }
// the gate: archive-move intent with the proof armed for one key does not unlock another key
{ const X = world(); const armed = X.I.archive1Arm(proof(X, BKK)); const other = 'chr6_bk_guard_chr6_slot_' + SID2 + '_' + (NOW - 3600e3), v = X.data.get(other);
  const rr = X.G.tryDeleteExact({ key: other, expectedBytes: v.length, expectedHash: X.I._a1Fnv(v), intent: 'archive-move', path: 'unit' }); X.I.archive1Disarm();
  A(rr.code === 'protected' && X.data.has(other), 'gate: proof for one key does not delete another key', rr); }
{ const X = world(); const v = X.data.get(BKK); const rr = X.G.tryDeleteExact({ key: BKK, expectedBytes: v.length, expectedHash: X.I._a1Fnv(v), intent: 'archive-move', path: 'unit' });
  A(rr.code === 'policy-unavailable' && X.data.has(BKK), 'gate: no armed proof -> policy-unavailable, kept', rr); }
// other intents unchanged: device-evict with an ARCHIVE1 proof armed is still refused
{ const X = world(); X.I.archive1Arm(proof(X, BKK)); const pol = X.I.deletePolicy({ key: BKK, value: X.data.get(BKK), intent: 'device-evict' }); X.I.archive1Disarm();
  A(!pol.allow && pol.code === 'device-evict-requires-proof', 'other intent (device-evict) unaffected by an ARCHIVE1 proof', pol); }
// fnv equals fix569's
{ const X = world(); const s = 'あいう-abc'; const f = X.I._a1Fnv(s); const v = X.data.get(BKK); A(/^[0-9a-f]+-\d+$/.test(f) && f.endsWith('-' + s.length), 'fnv shape', f); }
console.log(fail ? fail + ' FAIL / ' + n : 'OK archive1 ' + n + ' checks'); process.exit(fail ? 1 : 0);
