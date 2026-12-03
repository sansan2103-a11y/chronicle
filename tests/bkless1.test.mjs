// BKLESS1 ("release on proof", GPT #127-ZO): device generations __gen_chr6_slot_<id> (fix228) are released only when the Worker's save answer
// proves (histSaved.hash) that the server copied the same content into its history. In node.
// The real v292DfixBKLESS1-release.js and the real v292Dfix228-slot-generations.js run in a vm sandbox with stubs for fix893 (account), fix697
// (contentHashV2, async), VAULTUNI1 / fix889 (Vault) and a fake localStorage that records every write. fix228's 2 s interval is driven by hand.
// The fix697 hook (bk1Saved + its two call sites) is cut from the real file and checked for op / status / shape gating.
// Synthetic data only; no network.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fail = 0, n = 0; const A = (c, m, d) => { n++; if (!c) { fail++; console.log('FAIL', m, d === undefined ? '' : JSON.stringify(d).slice(0, 400)); } };
const SRC_FILE = fs.readFileSync(path.join(root, 'v292DfixBKLESS1-release.js'), 'utf8');
if (SRC_FILE.split('var BK_OWNER_GO = true;').length !== 2) throw new Error('BK_OWNER_GO = true not found exactly once (owner stage shipped)');
/* most cases run with the stage closed (key tests) as before; SRC_GO = the shipped owner stage */
const SRC_SHIP = SRC_FILE.replace('var BK_OWNER_GO = true;', 'var BK_OWNER_GO = false;');
const SRC_GO = SRC_FILE;
const F228 = fs.readFileSync(path.join(root, 'v292Dfix228-slot-generations.js'), 'utf8');
const F697 = fs.readFileSync(path.join(root, 'v292Dfix697-shadow-story-commit.js'), 'utf8');

const SID = 'sunitbk0001', SLOT = 'chr6_slot_' + SID, GEN = '__gen_chr6_slot_' + SID, MK = 'v292Dfix402_f781g_' + SID;
const HH = c => c.repeat(64);
const body = (turns, extra) => JSON.stringify(Object.assign({ turns: Array.from({ length: turns }, (_, i) => ({ n: i })) }, extra || {}));
const gen = (turns, h, extra) => Object.assign({ t: 1000 + turns, turns, data: body(turns, extra) }, h ? { h } : {});
const clean = (fp, extra) => JSON.stringify(Object.assign({ v: 1, storyId: SID, state: 'CLEAN', localGeneration: 2, lastConfirmed: { serverRev: 5, fingerprint: fp }, inFlightSave: null }, extra || {}));
const ON = { v292DfixBKLESS1On: '1' };
const flush = async () => { for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)); };

function mk(o) {
  o = o || {};
  const data = new Map(Object.entries(Object.assign({}, o.ls || {})));
  const writes = [];
  const ls = { getItem: k => (data.has(String(k)) ? data.get(String(k)) : null), setItem: (k, v) => { writes.push('set:' + k); data.set(String(k), String(v)); }, removeItem: k => { writes.push('rem:' + k); data.delete(String(k)); }, key: i => [...data.keys()][i] || null, get length() { return data.size; } };
  const me = o.me === null ? null : Object.assign({ accountId: 'acc1', entitlement: 'owner', status: 'active' }, o.me || {});
  const calls = { hash: 0, del: 0 }; let intervals = [];
  const w = { localStorage: ls, sessionStorage: { getItem: k => (o.ss && o.ss[k]) || null, setItem() {}, removeItem() {} }, console: { log() {}, warn() {}, error() {} },
    setInterval: f => { intervals.push(f); return intervals.length; }, setTimeout, clearTimeout, Promise, JSON, Date, Math, String, Number, Array, Object,
    location: { reload() {} }, document: { getElementById: () => null },
    __v292Dfix893: { serverMe: () => me },
    __v292Dfix697: o.no697 ? undefined : { contentHashV2: (id, cb) => { calls.hash++; const h = typeof o.hash === 'function' ? o.hash(id, data) : (o.hash === undefined ? HH('a') : o.hash); Promise.resolve().then(() => { if (o.duringHash) o.duringHash(data); cb(h, h ? null : 'X'); }); } },
    __v292DfixVAULTUNI1: o.noVU ? undefined : { on: () => true, del: id => { calls.del++; return o.vu || 'ok'; } },
    __v292Dfix889: o.no889 ? undefined : { isHidden: id => !!(o.hidden && o.hidden.includes(id)), hiddenIds: () => (o.hidden || []) },
    __chronicleDocumentStoryKey: o.docKey === undefined ? SLOT : o.docKey };
  w.window = w; vm.createContext(w);
  if (!o.noBk) vm.runInContext(o.src || SRC_SHIP, w, { filename: 'v292DfixBKLESS1-release.js' });
  if (o.with228) vm.runInContext(F228, w, { filename: 'v292Dfix228-slot-generations.js' });
  const tick = () => intervals[0] && intervals[0]();
  return { w, B: w.__v292DfixBKLESS1, data, writes, calls, tick, set: (k, v) => data.set(k, v), get: k => (data.has(k) ? data.get(k) : null), gens: () => JSON.parse(data.get(GEN) || 'null') };
}
const HS = (hash, kinds) => ({ rev: 5, hash, kinds: kinds === undefined ? ['last'] : kinds });

// ---------- shipped default: off ----------
{ const t = mk({ ls: { [SLOT]: body(5), [GEN]: JSON.stringify([gen(4, HH('a'))]) } });
  A(t.B && typeof t.B.onSaved === 'function' && typeof t.B.status === 'function' && typeof t.B.who === 'function', 'exposes onSaved / status / who');
  A(t.B.who().on === false && t.B.who().why === 'not-enabled', 'shipped file: off without the test key (BK_OWNER_GO = false)', t.B.who());
  const r = t.B.onSaved(SID, HS(HH('a')));
  A(!r.ok && t.writes.length === 0 && t.gens().length === 1, 'shipped file: onSaved does nothing', r); }

// ---------- onSaved: removes only matching-h entries ----------
{ const g3 = [gen(6, HH('c')), gen(5, HH('b')), gen(4)];
  const t = mk({ ls: Object.assign({ [SLOT]: body(7), [GEN]: JSON.stringify(g3) }, ON) });
  A(t.B.who().on === true && t.B.who().why === 'key', 'test key + owner = on', t.B.who());
  const r = t.B.onSaved(SID, HS(HH('b')));
  const left = t.gens();
  A(r.ok && r.released === 1 && left.length === 2 && left[0].h === HH('c') && left[1].h === undefined && left[1].turns === 4, 'removes only the entry whose h equals histSaved.hash; the rest unchanged in order', { r, left: left && left.map(x => [x.turns, x.h && x.h[0]]) });
  A(JSON.stringify(left) === JSON.stringify([g3[0], g3[2]]), 'kept entries are byte-identical');
  A(t.writes.length === 1 && t.writes[0] === 'set:' + GEN, 'writes only the same __gen_ key, by setItem (never removeItem, never another key)', t.writes);
  const s = t.B.status(); A(s.released === 1 && s.releasedChars > 0 && !JSON.stringify(s).includes(SID) && !JSON.stringify(s).includes(HH('b')), 'status: counts only (no id, no hash)', s);
  const r2 = t.B.onSaved(SID, HS(HH('c'))); const l2 = t.gens();
  A(r2.ok && l2.length === 1 && l2[0].h === undefined, 'a second proof releases the next one; the old generation without h stays', l2);
}
{ const t = mk({ ls: Object.assign({ [SLOT]: body(7), [GEN]: JSON.stringify([gen(6, HH('b')), gen(5, HH('b'))]) }, ON) });
  const r = t.B.onSaved(SID, HS(HH('b')));
  A(r.ok && r.released === 2 && t.data.get(GEN) === '[]', 'all entries with the same h are removed; the key stays as an empty array (no key deletion)', t.data.get(GEN)); }
// owner stage (BK_OWNER_GO = true) without the key
{ const t = mk({ src: SRC_GO, ls: { [SLOT]: body(7), [GEN]: JSON.stringify([gen(6, HH('b'))]) } });
  A(t.B.who().why === 'owner' && t.B.onSaved(SID, HS(HH('b'))).ok, 'owner stage: on for the owner account without the key'); }

// ---------- r2 (GPT #127-ZP P2): only release when nothing outside the schema2 record is lost ----------
{ const cur = { cfg: { toneKey: 'calm', artStyle: 'anime', orKey: 'k1', _spiceT: 9, zzUnknown: 'new' }, cast: {}, scene: {}, mode: 'x' };
  const same = gen(6, HH('b'), { cfg: { toneKey: 'old', artStyle: 'real', orKey: 'k0', zzUnknown: 'new' }, cast: {}, scene: {}, mode: 'x' });          // record / known-setting keys differ, unknown key equal -> release
  const diffCfg = gen(5, HH('b'), { cfg: { toneKey: 'calm', artStyle: 'real', orKey: 'k2', _spiceT: 3, zzUnknown: 'old' }, cast: {}, scene: {}, mode: 'x' });      // an unknown non-record cfg key differs -> keep (known settings artStyle / orKey / _spiceT are not compared)
  const extraTop = gen(4, HH('b'), { cfg: { toneKey: 'calm', artStyle: 'anime', orKey: 'k1' }, longmem: { a: 1 } });                 // a top-level field outside the record -> keep
  const t = mk({ ls: Object.assign({ [SLOT]: body(7, cur), [GEN]: JSON.stringify([same, diffCfg, extraTop]) }, ON) });
  const r = t.B.onSaved(SID, HS(HH('b'))); const left = t.gens(); const st = t.B.status();
  A(r.ok && r.released === 1 && left.length === 2 && left[0].turns === 5 && left[1].turns === 4, 'r2: releases when only record keys / known settings (artStyle, keys, _spiceT) differ; keeps one whose unknown non-record key differs and one with an extra top-level field', { r, left: left && left.map(x => x.turns) });
  A(st.kept && st.kept['loss-cfg-differs'] === 1 && st.kept['loss-extra-top'] === 1, 'r2: kept reasons counted', st.kept);
  const t2 = mk({ ls: Object.assign({ [SLOT]: body(7, cur), [GEN]: JSON.stringify([diffCfg]) }, ON) });
  const r2 = t2.B.onSaved(SID, HS(HH('b')));
  A(!r2.ok && r2.why === 'no-match' && t2.writes.length === 0, 'r2: nothing releasable -> no write', r2); }

// ---------- onSaved: no-op cases ----------
function noop(label, o, id, hs, why) {
  const base = { [SLOT]: body(7), [GEN]: JSON.stringify([gen(6, HH('b')), gen(5)]) };
  const t = mk(Object.assign({}, o, { ls: Object.assign(base, ON, (o && o.ls) || {}) }));
  const before = t.data.get(GEN);
  const r = t.B.onSaved(id === undefined ? SID : id, hs === undefined ? HS(HH('b')) : hs);
  A(!r.ok && t.writes.length === 0 && t.data.get(GEN) === before && (!why || r.why === why), 'no-op: ' + label, { r, writes: t.writes });
}
noop('kill', { ls: { v292DfixBKLESS1Off: '1' } }, undefined, undefined, 'off:kill');
noop('kill beats the owner stage', { src: SRC_GO, ls: { v292DfixBKLESS1Off: '1' } }, undefined, undefined, 'off:kill');
noop('no test key (stage closed)', { ls: { v292DfixBKLESS1On: '0' } }, undefined, undefined, 'off:not-enabled');
noop('non-owner account (even with the key)', { me: { entitlement: 'free' } }, undefined, undefined, 'off:not-owner');
noop('non-owner account in the owner stage', { src: SRC_GO, me: { entitlement: 'member' } }, undefined, undefined, 'off:not-owner');
noop('no account (serverMe null)', { me: null }, undefined, undefined, 'off:no-account');
noop('account not active', { me: { status: 'pending' } }, undefined, undefined, 'off:no-account');
noop('histSaved without hash', {}, undefined, { rev: 5, kinds: ['last'] }, 'no-hash');
noop('histSaved hash not 64-hex', {}, undefined, HS('abc'), 'no-hash');
noop('histSaved missing', {}, undefined, null, 'no-hash');
noop('hash mismatch', {}, undefined, HS(HH('d')), 'no-match');
noop('empty kinds', {}, undefined, HS(HH('b'), []), 'no-kinds');
noop('kinds not an array', {}, undefined, HS(HH('b'), 'last'), 'no-kinds');
noop('main slot missing', { ls: { [SLOT]: undefined } }, undefined, undefined);
{ const t = mk({ ls: Object.assign({ [GEN]: JSON.stringify([gen(6, HH('b'))]) }, ON) }); const r = t.B.onSaved(SID, HS(HH('b')));
  A(!r.ok && r.why === 'body-missing' && t.writes.length === 0, 'no-op: main slot missing (the generation is the only local copy)', r); }
noop('main slot unreadable', { ls: { [SLOT]: '{broken' } }, undefined, undefined, 'body-unreadable');
noop('main slot without turns', { ls: { [SLOT]: '{"x":1}' } }, undefined, undefined, 'body-unreadable');
noop('main slot shorter than a generation', { ls: { [SLOT]: body(5) } }, undefined, undefined, 'body-behind-gen');
noop('main slot shorter than another (unmatched) generation', { ls: { [SLOT]: body(6), [GEN]: JSON.stringify([gen(5, HH('b')), gen(9)]) } }, undefined, undefined, 'body-behind-gen');
noop('bad id (legacy a)', {}, 'a', undefined, 'id-shape');
noop('bad id (shape)', {}, 'S-BAD', undefined, 'id-shape');
noop('bad id (chr6_slot_ prefix)', {}, SLOT, undefined, 'id-shape');
noop('Vault hidden (VAULTGATE2 via VAULTUNI1)', { vu: 'vault' }, undefined, undefined, 'vault');
noop('Vault unknown (VAULTUNI1 hold)', { vu: 'hold' }, undefined, undefined, 'vault-v2-pending');
noop('Vault hidden (chr6_vault_hidden cache)', { ls: { chr6_vault_hidden: JSON.stringify({ hidden: [SID] }) } }, undefined, undefined, 'vault');
noop('Vault cache unreadable', { ls: { chr6_vault_hidden: '[1]' } }, undefined, undefined, 'vault-cache-unreadable');
noop('Vault hidden (fix889)', { hidden: [SID] }, undefined, undefined, 'vault');
noop('fix889 missing (unknown)', { no889: true }, undefined, undefined, 'vault-unavailable');
noop('passcode story (session)', { ss: { ['chr6_storysess_' + SID]: 'tok' } }, undefined, undefined, 'passcode');
noop('generation of another story (fingerprint)', { ls: { [GEN]: JSON.stringify([gen(6, HH('b'), { storyId: 'sother0001' })]) } }, undefined, undefined, 'owner-foreign-gen');
noop('generation shape unknown', { ls: { [GEN]: JSON.stringify([gen(6, HH('b')), { t: 1, turns: 3 }]) } }, undefined, undefined, 'gen-shape-unknown');
noop('generations unreadable', { ls: { [GEN]: '{bad' } }, undefined, undefined, 'gens-unreadable');
noop('no generations key', { ls: { [GEN]: undefined } }, undefined, undefined);
{ const t = mk({ ls: Object.assign({ [SLOT]: body(7) }, ON) }); const r = t.B.onSaved(SID, HS(HH('b'))); A(!r.ok && r.why === 'no-gens' && t.writes.length === 0, 'no-op: no generations key', r); }
noop('old generations without h only', { ls: { [GEN]: JSON.stringify([gen(6), gen(5)]) } }, undefined, undefined, 'no-match');
{ const t = mk({ ls: Object.assign({ [SLOT]: body(7), [GEN]: JSON.stringify([gen(6, HH('b'))]), chr6_bk_x: 'b', [SLOT + '_x']: 'y' }, ON) });
  const keys0 = [...t.data.keys()].sort().join(); t.B.onSaved(SID, HS(HH('b')));
  A([...t.data.keys()].sort().join() === keys0 && t.data.get('chr6_bk_x') === 'b' && t.writes.every(w => w === 'set:' + GEN), 'never writes / deletes any other key (fix490 backups untouched)', t.writes); }

// ---------- fix228 + BKLESS1: h recorded only when provable ----------
async function rig(o) {
  o = o || {};
  const ls = Object.assign({ [SLOT]: body(5), [MK]: clean(HH('a')) }, o.off ? {} : ON, o.ls || {});
  const t = mk(Object.assign({ with228: true }, o, { ls }));
  // fix228 loads with one tick() of its own (capture the key); the interval is driven by hand
  t.tick(); await flush();            // baseline (lastSeen = raw 5)
  t.tick(); await flush();            // unchanged -> observe -> async hash
  if (o.before) { o.before(t); await flush(); t.tick(); await flush(); t.tick(); await flush(); }   // one tick takes the new raw, the next observes it
  t.set(SLOT, body(6));               // a turn
  t.tick(); await flush();            // fix228 pushes the previous raw
  return t;
}
{ const t = await rig();
  const g = t.gens();
  A(g && g.length === 1 && g[0].turns === 5 && g[0].h === HH('a') && g[0].data === body(5), 'fix228: CLEAN + fingerprint match at the observed raw -> generation carries h = fingerprint', g);
  A(Object.keys(g[0]).join() === 't,turns,data,h', 'fix228: the entry is t / turns / data (unchanged) + h', Object.keys(g[0]));
  A(t.calls.hash === 1, 'observe hashes once per (raw, marker) pair, not every tick', t.calls.hash);
  A(t.writes.filter(w => w !== 'set:' + GEN).length === 0, 'fix228 + BKLESS1 write nothing but the generation', t.writes);
  // then the save answer proves the server holds it -> released
  const r = t.B.onSaved(SID, HS(HH('a')));
  A(r.ok && t.data.get(GEN) === '[]', 'end to end (node): generation with h released by the matching histSaved', t.data.get(GEN));
}
async function noH(label, o, expectHash) {
  const t = await rig(o); const g = t.gens();
  A(g && g.length === 1 && g[0].turns === 5 && g[0].h === undefined && JSON.parse(g[0].data).turns.length === 5 && Object.keys(g[0]).join() === 't,turns,data', 'fix228 records no h: ' + label + ' (old behaviour kept)', g);
  if (expectHash !== undefined) A(t.calls.hash === expectHash, 'hash calls: ' + label, t.calls.hash);
  return t;
}
await noH('marker DIRTY', { ls: { [MK]: clean(HH('a'), { state: 'DIRTY_LOCAL' }) } }, 0);
await noH('save in flight', { ls: { [MK]: clean(HH('a'), { inFlightSave: { generation: 3 } }) } }, 0);
await noH('marker of another story', { ls: { [MK]: clean(HH('a'), { storyId: 'sother0001' }) } }, 0);
await noH('marker without lastConfirmed fingerprint', { ls: { [MK]: clean('short') } }, 0);
await noH('no marker', { ls: { [MK]: undefined } }, 0);
await noH('fingerprint mismatch (device content differs)', { hash: HH('e') }, 1);
await noH('hash unavailable', { hash: null }, 1);
await noH('inactive (no key)', { off: true }, 0);
await noH('kill', { ls: { v292DfixBKLESS1Off: '1' } }, 0);
await noH('non-owner', { me: { entitlement: 'free' } }, 0);
await noH('Vault hidden', { hidden: [SID] }, 0);
await noH('BKLESS1 not loaded', { noBk: true });
await noH('raw changed while hashing', { duringHash: d => { if (d.get(SLOT) === body(5)) d.set(SLOT, body(5, { x: 1 })); } });
// the marker went DIRTY on the last observation of the same raw (proof withdrawn)
await noH('marker DIRTY at the last observation of the same raw', { before: t => t.set(MK, clean(HH('a'), { state: 'DIRTY_LOCAL' })) });
// the raw changed (same turn count) after the proof, and the new raw was not proven
await noH('raw changed without a turn change and not re-proven', { hash: (id, d) => (d.get(SLOT) === body(5) ? HH('a') : HH('f')), before: t => t.set(SLOT, body(5, { y: 2 })) });
{ // the re-proven new raw carries h
  const t = await rig({ hash: (id, d) => (d.get(SLOT) === body(5) ? HH('a') : HH('f')), before: t => { t.set(SLOT, body(5, { y: 2 })); t.set(MK, clean(HH('f'))); } });
  const g = t.gens(); A(g && g[0].h === HH('f') && g[0].data === body(5, { y: 2 }), 'fix228: the last observed (re-proven) raw carries its own h', g); }
{ // turn change on the first tick after the switch: no proof yet -> no h
  const t = mk({ with228: true, ls: Object.assign({ [SLOT]: body(5), [MK]: clean(HH('a')) }, ON) });
  t.tick(); await flush(); t.set(SLOT, body(6)); t.tick(); await flush();
  const g = t.gens(); A(g && g.length === 1 && g[0].h === undefined, 'fix228: a change before any unchanged observation -> no h', g); }

// ---------- fix697 hook ----------
{ const m = /\n  (function bk1Saved\(body, status, j\)\{[\s\S]*?\n  \})\n/.exec(F697);
  A(!!m, 'fix697: bk1Saved found');
  A((F697.match(/bk1Saved\(/g) || []).length === 3 && /cb\(\{ status: r\.status, j: r\.j \|\| \{\} \}, null\);\n      try \{ bk1Saved\(body, r\.status, r\.j\); \} catch\(eB\)\{\}/.test(F697) && /g781Confirm\(id, \(typeof j\.rev === 'number' \? j\.rev : null\), localHash\);\n          try \{ bk1Saved\(payload, r\.status, j\); \} catch\(eB\)\{\}[^\n]*\n          return;/.test(F697),
    'fix697: bk1Saved = definition + postSaveOnce (after the callback) + commit() shadow putstory 200 path');
  if (m) {
    const got = []; const win = { __v292DfixBKLESS1: { onSaved: (id, hs) => { got.push([id, hs.hash]); throw new Error('boom'); } } };
    const f = vm.runInNewContext('(' + m[1] + ')', { window: win, String });
    const hs = { rev: 4, hash: HH('a'), kinds: ['last'] };
    f({ op: 'putcanonical', id: SID }, 200, { ok: true, histSaved: hs });
    f({ op: 'putstory', id: SID }, 200, { ok: true, histSaved: hs });
    f({ op: 'getstory', id: SID }, 200, { ok: true, histSaved: hs });
    f({ op: 'putcanonical', id: SID }, 409, { ok: false, histSaved: hs });
    f({ op: 'putcanonical', id: SID }, 200, { ok: true });
    f({ op: 'putcanonical', id: SID }, 200, { ok: true, histSaved: 'x' });
    f({ op: 'putcanonical', id: SID }, 200, null);
    A(got.length === 2 && got[0][0] === SID && got[1][0] === SID, 'fix697: onSaved only for 200 ok putcanonical / putstory with a histSaved object; a throwing onSaved is swallowed', got);
    win.__v292DfixBKLESS1 = undefined; let threw = false; try { f({ op: 'putcanonical', id: SID }, 200, { ok: true, histSaved: hs }); } catch (e) { threw = true; }
    A(!threw, 'fix697: no BKLESS1 loaded -> nothing happens');
  } }
// ---------- index.html: the script is loaded before fix228 on the story page ----------
{ const html = fs.readFileSync(path.join(root, 'index.html'), 'latin1');
  const a = html.indexOf('<script src="v292DfixBKLESS1-release.js?cb='), b = html.indexOf('<script src="v292Dfix228-slot-generations.js'), c = html.indexOf('<script src="v292Dfix697-shadow-story-commit.js');
  A(a > 0 && b > a && c > 0, 'index.html loads BKLESS1 (before fix228)', { a, b, c });
  A(!fs.readFileSync(path.join(root, 'home.html'), 'latin1').includes('v292DfixBKLESS1-release.js'), 'home.html does not load BKLESS1 (BKLESS1B-old.js is a separate HOME file)'); }
A(!/\bfetch\s*\(/.test(SRC_SHIP) && !/removeItem/.test(SRC_SHIP.replace(/\/\*[\s\S]*?\*\//g, '')), 'BKLESS1 has no fetch and no removeItem');

console.log(fail ? fail + ' FAIL / ' + n : 'OK bkless1 ' + n + ' checks'); process.exit(fail ? 1 : 0);
