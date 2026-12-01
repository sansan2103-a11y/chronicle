// HYDRB1 + EVKEEP (EVICT1 stage 3, fix705 side):
//  - HYDRB1 (default ON, kill v292DfixHYDRB1Off): when the schema-2 re-fetch of a story fails in the middle of its writes, the keys this run wrote
//    are put back to what they were, so the device is again "no body" and the next open can re-fetch from the start.
//  - EVKEEP (kill v292DfixEVICT1Off): when the device had no body and the keep record of an eviction matches the story and the account,
//    the four whitelisted settings and the scenario stamp are added to the rebuilt body. Nothing else changes; the content hash is not affected.
// Synthetic data only. No network. The real fix705 and fix743 files run in a vm sandbox with a fake localStorage.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fail = 0; const A = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } };
const F705 = 'v292Dfix705-canonical-read-gate.js', F743 = 'v292Dfix743-cc2-client.js';
const CUR = { [F705]: fs.readFileSync(path.join(root, F705), 'utf8'), [F743]: fs.readFileSync(path.join(root, F743), 'utf8') };
const PREV = { [F705]: execSync('git show d4ce314:' + F705, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 27 }), [F743]: CUR[F743] };   // the file before this change
const sha = s => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const stable = v => { if (v === undefined) return 'null'; if (v === null || typeof v !== 'object') return JSON.stringify(v); if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}'; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ID = 'smhydrb001', OTHER = 'smother002', KEEP = 'v292Dfix402_evkeep_', NOTE = 'v292DfixHYDRB1_note';
const BODY = 'chr6_slot_' + ID, MARK = 'v292Dfix402_f781g_' + ID;

// ---------- fake Storage (methods can be wrapped like fix654 does; failures are injected by hooks) ----------
function mkStorage(init) {
  const data = new Map(Object.entries(init || {})), log = { set: [], rem: [] }, hooks = {}, over = {};
  const raw = {
    getItem(k) { k = String(k); return data.has(k) ? data.get(k) : null; },
    setItem(k, v) { k = String(k); v = String(v); if (hooks.failSet && hooks.failSet(k, v)) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; } log.set.push(k); data.set(k, v); },
    removeItem(k) { k = String(k); if (hooks.failRem && hooks.failRem(k)) throw new Error('remove refused'); log.rem.push(k); data.delete(k); },
    key(i) { const a = [...data.keys()]; return i < a.length ? a[i] : null; }, clear() { data.clear(); }
  };
  const px = new Proxy({}, {
    get(t, p) { if (p === 'length') return data.size; if (typeof p === 'string' && Object.prototype.hasOwnProperty.call(raw, p)) return over[p] || raw[p]; return (typeof p === 'string' && data.has(p)) ? data.get(p) : undefined; },
    set(t, p, v) { if (typeof v === 'function' && Object.prototype.hasOwnProperty.call(raw, p)) { over[p] = v; return true; } data.set(String(p), String(v)); return true; }
  });
  return { ls: px, data, log, hooks, raw, over, dump: () => Object.fromEntries(data) };
}
// ---------- synthetic story: the full device state of the device that owns it (the server record is built from it with the real fix743 builder) ----------
const SIDE = id => ({ ['chr6_relations_' + id]: '{"千代":"友"}', ['chr6_char_states_' + id]: '{"千代":{"hp":3}}', ['chr6_char_flags_' + id]: '{}', ['v292Dfix77States_slot_' + id]: '{"千代":{"mokuteki":"x"}}',
  ['v292Dfix307Roster_slot_' + id]: '[{"name":"千代"}]', ['chr6_turn_summaries_' + id]: '{"1":"要約"}', ['chr6_chapter_titles_' + id]: '{"1":"序"}', ['chr6_scene_breaks_' + id]: '[2]', ['chr6_scene_summaries_' + id]: '{"0":"港"}',
  ['v292aiInstr_slot_' + id]: '指示', ['v292cover_seed_' + id]: '4242' });
const srcBody = extra => Object.assign({ cfg: { authorNote: 'メモ', toneKey: 'calm', provider: 'openrouter', orKey: '__proxy__', artStyle: 6, showInner: false }, cast: { hero: { name: '凪' }, npcs: [{ name: '千代' }] }, scene: { loc: '港' },
  turns: [{ inputType: 'DO', playerText: '行動1', narrative: '本文1の場面。' }, { inputType: 'SAY', playerText: '台詞2', narrative: '本文2の場面。' }], mode: 'x', origin: { scenarioId: 'sc-harbor', scenarioRev: 3 } }, extra || {});
const snippetOf = b => { try { return String(b.turns.length ? b.turns[b.turns.length - 1].narrative : '').slice(0, 20); } catch (e) { return ''; } };
// the server answer for a story whose owning device holds `dev` (a plain object of localStorage keys). Uses the real fix743 builder in a throwaway sandbox.
function serverOf(dev, id, rev) {
  const w = { localStorage: mkStorage(dev).ls, console: { log() {}, warn() {} } }; w.window = w; vm.createContext(w); vm.runInContext(CUR[F743], w, { filename: F743 });
  const built = w.__v292DfixCC2.buildSchema2Record({ nativeGet: k => (k in dev ? dev[k] : null) }, id); if (!built.record) throw new Error('fixture: ' + JSON.stringify(built.hold));
  const rec = JSON.parse(JSON.stringify(built.record)), proj = { schema: 2, id, title: rec.title, deleted: false, body: rec.body, sidecar: rec.sidecar, turnCount: rec.body.turns.length, snippet: snippetOf(rec.body) };
  return { status: 200, j: { ok: true, id, authority: 'canonical', locked: false, deleted: false, rev: rev || 7, recordSchema: 2, serverHash: sha(stable(proj)), record: rec } };
}
const OWNER_DEV = () => Object.assign({ [BODY]: JSON.stringify(srcBody()), chr6_slots_meta: JSON.stringify([{ id: ID, name: '港の物語', key: BODY }]) }, SIDE(ID));
const SERVER = serverOf(OWNER_DEV(), ID);
// this device: another story lives here; the story under test is not here at all (a fresh device or an evicted story)
const OTHER_ROW = { id: OTHER, name: '別の物語', key: 'chr6_slot_' + OTHER, updatedAt: '2026-11-01T00:00:00.000Z', createdAt: '2026-10-01T00:00:00.000Z' };
const FRESH = extra => Object.assign({ chr6_slots_meta: JSON.stringify([OTHER_ROW]), ['chr6_slot_' + OTHER]: '{"turns":[]}', ['chr6_relations_' + OTHER]: '{"他":"x"}' }, extra || {});
const keepOf = o => JSON.stringify(Object.assign({ v: 2, at: 5, acct: 'acc1', sid: ID, rev: 7, hash: SERVER.j.serverHash, chars: 900, createdAt: '2026-01-02T03:04:05.000Z', origin: { scenarioId: 'sc-harbor', scenarioRev: 3 }, cfg: { artStyle: 6, showInner: false } }, o || {}));

// ---------- sandbox: one document (index.html?story=<id>) with the real fix705 + fix743 ----------
// o = { S (storage to reuse = the same device, next page load), init, server, me (account answered by /api/auth/me; undefined = fix893 absent), meLater (ms), provisional, hooks, date }
async function run(src, o) {
  o = o || {};
  const S = o.S || mkStorage(o.init || FRESH()), SS = o.SS || mkStorage({}), nav = [], notices = [], timers = new Set();
  if (o.hooks) Object.assign(S.hooks, o.hooks(S) || {});
  let me = o.me === undefined ? undefined : (o.meLater ? null : o.me);
  const el = () => ({ style: {}, setAttribute() {}, appendChild() {}, textContent: '' });
  const win = { console: { log() {}, warn() {}, error() {} }, localStorage: S.ls, sessionStorage: SS.ls, JSON, Math, Date: o.date || Date, Promise, Object, Array, RegExp, String, Number, Error, Uint8Array, TextEncoder, crypto: crypto.webcrypto,
    setTimeout: (fn, ms) => { const t = setTimeout(() => { timers.delete(t); try { fn(); } catch (e) {} }, Math.min(+ms || 0, 2)); timers.add(t); return t; }, clearTimeout: t => { clearTimeout(t); timers.delete(t); },
    location: { search: '?story=' + ID, replace(u) { nav.push(String(u)); }, reload() { nav.push('reload'); } }, Event: function Event(n) { this.type = n; }, dispatchEvent() {}, addEventListener() {},
    document: { getElementById: () => null, createElement: el, body: { appendChild(n) { notices.push(String(n.textContent)); } }, documentElement: { appendChild() {} } },
    __chronicleSessionId: () => 'cookie:acc1', __chronicleDocumentStoryKey: BODY, __v292Dfix694: { provisional: o.provisional !== false },
    __v292Dfix654: { wrap(name, fn) { const prev = S.raw[name]; S.ls[name] = fn; return prev; }, _native(name) { return S.raw[name]; } },
    __v292Dfix793: { hydrateFromServerRecord: () => (o.f916Fail ? { ok: false, reason: 'KEY_MISMATCH' } : { ok: true, state: 'LOADED' }) } };
  if (o.me !== undefined) win.__v292Dfix893 = { active: true, serverMe: () => (me ? { accountId: me, entitlement: 'beta', status: 'active' } : null) };
  if (o.meLater) setTimeout(() => { me = o.me; }, o.meLater);
  const calls = { getstory: 0 };
  const v2 = (id, cb) => { const C = win.__v292DfixCC2; let b = null; try { b = C.buildSchema2Record({ nativeGet: k => S.raw.getItem(k) }, String(id)); } catch (e) { b = null; }
    if (!b || b.hold || !b.record) return cb(null, 'NO_V2_PROJECTION'); const r = b.record;
    Promise.resolve().then(() => cb(sha(stable({ schema: 2, id: String(id), title: r.title == null ? '' : String(r.title), deleted: r.deleted === true, body: r.body, sidecar: r.sidecar, turnCount: r.body.turns.length, snippet: snippetOf(r.body) })), null)); };
  win.__v292Dfix697 = { getStoryV2Once(id, cb) { calls.getstory++; const r = o.server === undefined ? SERVER : o.server; Promise.resolve().then(() => cb(r ? JSON.parse(JSON.stringify(r)) : { status: 404, j: { ok: false } }, null)); },
    contentHash(cb) { cb(null); }, contentHashV2: v2, canonicalString: stable, status: () => ({ inFlight: false }),
    projection() { if (S.raw.getItem(BODY) == null) return null; try { const m = JSON.parse(S.raw.getItem('chr6_slots_meta') || '[]').find(e => e && e.id === ID); return m ? { title: String(m.name ?? '') } : null; } catch (e) { return null; } } };
  win.window = win; win.self = win; vm.createContext(win);
  vm.runInContext(src[F743], win, { filename: F743 });
  vm.runInContext(src[F705], win, { filename: F705 });
  const G = win.__v292Dfix705, done = () => { const p = G.status().state.phase; return p === 'applied' || p === 'stopped' || p === 'released'; };
  for (let i = 0; i < 4000 && !done(); i++) await new Promise(r => setTimeout(r, 2));
  for (let i = 0; i < 40; i++) await new Promise(r => setTimeout(r, 2));   // lets the reload timer / home redirect fire
  for (const t of timers) clearTimeout(t);
  const st = G.status(), led = G.ledger().map(r => { const c = Object.assign({}, r); delete c.t; return c; });
  return { S, SS, nav, notices, st, led, calls, stop: led.filter(r => r.stop).pop() || null, verdict: st.state.verdict, error: st.state.error, dump: S.dump(), sdump: SS.dump() };
}
const failNth = n => S => { let c = 0; return { failSet: (k) => k.indexOf(ID) >= 0 && ++c === n }; };   // the n-th write of a key of this story runs out of space
const storyKeys = d => Object.keys(d).filter(k => k.indexOf(ID) >= 0 && k.indexOf(KEEP) !== 0).sort();
const noAt = s => String(s).replace(/updatedAt\\?":\d+/g, 'updatedAt":0');   // fix755f stamps the row it registers with the clock

// ===== 1. success on a device that has nothing of the story: the same writes and the same end state as the previous file =====
const okCur = await run(CUR, {}), okPrev = await run(PREV, {});
{ A(okCur.verdict === 'CANONICAL_APPLIED' && okCur.nav.join() === 'reload' && okPrev.verdict === 'CANONICAL_APPLIED', 'fresh device: applied and reloaded (' + okCur.verdict + ' / ' + okCur.error + ')');
  A(noAt(JSON.stringify(okCur.dump)) === noAt(JSON.stringify(okPrev.dump)) && same(okCur.sdump, okPrev.sdump) && okCur.S.log.set.join() === okPrev.S.log.set.join() && okCur.S.log.rem.join() === okPrev.S.log.rem.join(), 'success: byte-identical device state, session record and write order compared with the previous file');
  A(same(okCur.led, okPrev.led) && okCur.notices.length === 0 && !(NOTE in okCur.sdump), 'success: the same ledger; no notice, no session mark');
  const b = JSON.parse(okCur.dump[BODY]); A(b.cfg.artStyle === undefined && b.origin === undefined && same(Object.keys(b), ['cfg', 'cast', 'scene', 'turns', 'mode']), 'success without a keep record: the rebuilt body has no device-only setting and no scenario stamp (as before)');
  // the next page load of the same device: same hash, nothing written
  const again = await run(CUR, { S: okCur.S, provisional: false }); A(again.verdict === 'CANONICAL_SAME_HASH' && same(again.dump, okCur.dump), 'after the reload: same hash, nothing written (' + again.verdict + ')'); }

// ===== 2. P0: the write of a side store runs out of space after the body was written =====
for (const n of [1, 2, 5, 12]) {
  const before = FRESH(), r = await run(CUR, { init: before, hooks: failNth(n) });
  A(r.error === 'APPLY_PARTIAL' && r.stop && r.stop.rolledBack === true && r.stop.rollback.failed === 0 && r.stop.rollback.undone === n - 1 && r.stop.wrote === n - 1 && r.stop.fail.reason === 'QUOTA_OR_THROW', 'quota at write ' + n + ': stops as APPLY_PARTIAL, ' + (n - 1) + ' key(s) undone: ' + JSON.stringify(r.stop));
  A(same(r.dump, before), 'quota at write ' + n + ': the device is byte-identical to before the open (no body, no side store, the meta row registered by this run is gone, other stories untouched)');
  A(r.stop.rollback.meta === 'undone' && r.nav.join() === 'home.html' && r.calls.getstory === 1 && !('v292Dfix705_applied' in r.sdump), 'quota at write ' + n + ': one getstory, no applied record, the provisional document goes back to HOME');
  const nt = JSON.parse(r.sdump[NOTE] || 'null'); A(nt && nt.quota === true && typeof nt.at === 'number' && Object.keys(nt).sort().join() === 'at,quota', 'quota at write ' + n + ': the session mark for HOME has a time and a flag only: ' + r.sdump[NOTE]);
  A(r.notices.length === 1 && r.notices[0] === 'この端末の空きが足りないため、この物語をいま取り込めません。物語はクラウドに保存されています。', 'quota at write ' + n + ': one notice in the page');
  // the next open succeeds and ends exactly where an undisturbed open ends
  const r2 = await run(CUR, { S: r.S }); r.S.hooks.failSet = null;
  const r3 = r2.verdict === 'CANONICAL_APPLIED' ? r2 : await run(CUR, { S: r.S });
  A(r3.verdict === 'CANONICAL_APPLIED' && noAt(JSON.stringify(r3.dump)) === noAt(JSON.stringify(okCur.dump)), 'quota at write ' + n + ': the next open re-fetches from the start and ends in the same state as an undisturbed open (' + r3.verdict + ' / ' + r3.error + ')');
}
{ // what the previous file (and the kill) leave behind: body present, side stores half written, no sync marker -> the next open is held (the P0 this change fixes)
  const p = await run(PREV, { hooks: failNth(5) }), k = await run(CUR, { init: FRESH({ v292DfixHYDRB1Off: '1' }), hooks: failNth(5) });
  A(p.error === 'APPLY_PARTIAL' && BODY in p.dump && storyKeys(p.dump).length === 4 && p.stop.rolledBack === undefined, 'previous file: the half-written copy stays (' + storyKeys(p.dump).length + ' keys)');
  const kd = Object.assign({}, k.dump); delete kd.v292DfixHYDRB1Off;
  A(noAt(JSON.stringify(kd)) === noAt(JSON.stringify(p.dump)) && same(k.led, p.led) && same(k.sdump, p.sdump) && k.notices.length === 0 && k.S.log.set.join() === p.S.log.set.join() && k.S.log.rem.join() === p.S.log.rem.join(), 'kill v292DfixHYDRB1Off: byte-identical to the previous file (state, ledger, writes; no notice, no mark)');
  p.S.hooks.failSet = null; const p2 = await run(PREV, { S: p.S, provisional: false });
  A(p2.error === 'UNSYNCED_LOCAL_PROGRESS' && p2.stop.guardState === 'BOOTSTRAP_HOLD' && storyKeys(p2.dump).length === 4, 'previous file, next open: held as BOOTSTRAP_HOLD and the copy stays half written (' + p2.error + ' / ' + (p2.stop && p2.stop.guardState) + ')'); }
{ // the meta row was already there (an eviction that stopped half way): the row stays, the rest goes back; the page stays and says why
  const before = FRESH({ chr6_slots_meta: JSON.stringify([OTHER_ROW, { id: ID, name: '港の物語', key: BODY, updatedAt: '2026-11-01T00:00:00.000Z' }]) });
  const r = await run(CUR, { init: before, hooks: failNth(4), provisional: false });
  A(r.stop && r.stop.rolledBack === true && r.stop.rollback.meta === null && same(r.dump, before) && r.nav.length === 0 && r.notices.length === 1, 'row present, body absent: rolled back to exactly that state; no redirect; one notice: ' + JSON.stringify(r.stop && r.stop.rollback));
  r.S.hooks.failSet = null; const r2 = await run(CUR, { S: r.S, provisional: false }); A(r2.verdict === 'CANONICAL_APPLIED', 'row present, body absent: the next open re-fetches (' + r2.verdict + ' / ' + r2.error + ')'); }
{ // a synced copy that is being replaced by a newer server revision: every key goes back to its old value, the sync marker is untouched
  const dev = OWNER_DEV(); const old = serverOf(dev, ID, 7);
  const init = Object.assign({}, dev, { chr6_slots_meta: JSON.stringify([OTHER_ROW, { id: ID, name: '港の物語', key: BODY }]), [MARK]: JSON.stringify({ v: 1, storyId: ID, state: 'CLEAN', localGeneration: 2, lastConfirmed: { serverRev: 7, fingerprint: old.j.serverHash }, inFlightSave: null }) });
  const newer = Object.assign({}, dev, { [BODY]: JSON.stringify(srcBody({ turns: srcBody().turns.concat([{ inputType: 'DO', playerText: '行動3', narrative: '本文3の場面。' }]) })), ['chr6_relations_' + ID]: '{"千代":"恋"}', ['chr6_scene_breaks_' + ID]: '[2,3]', ['v292aiInstr_slot_' + ID]: '新しい指示' });
  const srv = serverOf(newer, ID, 8);
  const r = await run(CUR, { init, server: srv, hooks: failNth(3), provisional: false, me: 'acc1' });
  A(r.error === 'APPLY_PARTIAL' && r.stop.rolledBack === true && r.stop.rollback.undone === 2 && same(r.dump, init), 'newer revision over a synced copy, quota at write 3: every key is back to its old value and the marker is unchanged: ' + JSON.stringify(r.stop && r.stop.rollback));
  r.S.hooks.failSet = null; const r2 = await run(CUR, { S: r.S, server: srv, provisional: false, me: 'acc1' }), b2 = JSON.parse(r2.dump[BODY]);
  A(r2.verdict === 'CANONICAL_APPLIED' && b2.turns.length === 3 && b2.cfg.artStyle === 6 && b2.cfg.provider === 'openrouter' && r2.dump['v292aiInstr_slot_' + ID] === '新しい指示', 'newer revision: the next open applies it; the device-only settings of the existing body are kept as before'); }
{ // the roll-back itself fails: stop, say so, send nothing; what could be undone is undone
  const before = FRESH(), r = await run(CUR, { init: before, hooks: S => { let c = 0; return { failSet: k => k.indexOf(ID) >= 0 && ++c === 6, failRem: k => k === 'chr6_char_states_' + ID }; } });
  A(r.error === 'APPLY_PARTIAL' && r.stop.rolledBack === false && r.stop.rollback.failed === 1 && r.stop.rollback.undone === 4 && r.stop.rollback.meta === null, 'roll-back fails for one key: reported: ' + JSON.stringify(r.stop && r.stop.rollback));
  A(!(BODY in r.dump) && same(storyKeys(r.dump), ['chr6_char_states_' + ID]) && !(NOTE in r.sdump) && r.notices.length === 1 && /元に戻せませんでした/.test(r.notices[0]), 'roll-back fails: the body is gone (nothing sendable), the one stuck key and the registered row stay, a warning is shown, no HOME mark');
  r.S.hooks.failSet = null; r.S.hooks.failRem = null; const r2 = await run(CUR, { S: r.S, provisional: false }); A(r2.verdict === 'CANONICAL_APPLIED', 'roll-back failed earlier: with the body absent the next open still re-fetches (' + r2.verdict + ' / ' + r2.error + ')'); }
{ // failures before any story key is written are not touched by HYDRB1 (same as the previous file)
  const bad = JSON.parse(JSON.stringify(SERVER)); delete bad.j.record.sidecar.relations;
  const a = await run(CUR, { server: bad }), b = await run(PREV, { server: bad });
  A(a.error === 'APPLY_PARTIAL' && a.stop.fail.stage === 'validate' && noAt(JSON.stringify(a.dump)) === noAt(JSON.stringify(b.dump)) && same(a.led, b.led) && a.notices.length === 0, 'record fails validation: same as the previous file (row registered, no story key, no roll-back)');
  const c = await run(CUR, { f916Fail: true }), d = await run(PREV, { f916Fail: true });
  A(c.error === 'APPLY_PARTIAL' && c.stop.fail.stage === 'fix916-hydrate' && noAt(JSON.stringify(c.dump)) === noAt(JSON.stringify(d.dump)) && same(c.led, d.led) && c.stop.rolledBack === undefined, 'memory hydrate fails after every key was written: same as the previous file (not rolled back)'); }

// ===== 3. EVKEEP: the keep record of an eviction brings the device-only settings and the scenario stamp back =====
{ const init = FRESH({ [KEEP + ID]: keepOf() }), r = await run(CUR, { init, me: 'acc1' }), b = JSON.parse(r.dump[BODY]), plain = JSON.parse(okCur.dump[BODY]);
  A(r.verdict === 'CANONICAL_APPLIED' && r.nav.join() === 'reload', 'keep record, same story, same account: applied; the content hash still equals the server hash (' + r.verdict + ' / ' + r.error + ')');
  A(b.cfg.artStyle === 6 && b.cfg.showInner === false && same(b.origin, { scenarioId: 'sc-harbor', scenarioRev: 3 }), 'keep record: artStyle 6, showInner false and the scenario stamp are back: ' + JSON.stringify([b.cfg, b.origin]));
  const strip = JSON.parse(r.dump[BODY]); delete strip.cfg.artStyle; delete strip.cfg.showInner; delete strip.origin;
  A(JSON.stringify(strip) === okCur.dump[BODY] && same(Object.keys(b.cfg), Object.keys(plain.cfg).concat(['artStyle', 'showInner'])), 'keep record: apart from the added keys the body is byte-identical to the one without a keep record');
  const d1 = Object.assign({}, r.dump), d2 = Object.assign({}, okCur.dump); delete d1[BODY]; delete d2[BODY]; delete d1[KEEP + ID];
  A(noAt(JSON.stringify(d1)) === noAt(JSON.stringify(d2)) && r.dump[KEEP + ID] === init[KEEP + ID], 'keep record: every other key is the same as without it; the keep record itself is not touched');
  A(!/sk-|__proxy__|openrouter|provider|orKey/.test(r.dump[BODY]), 'keep record: no provider or key setting appears in the rebuilt body');
  const again = await run(CUR, { S: r.S, provisional: false, me: 'acc1' }); A(again.verdict === 'CANONICAL_SAME_HASH' && same(again.dump, r.dump), 'keep record: after the reload the hash is the same and nothing is written (' + again.verdict + ')'); }
{ // a value the server holds is not overwritten; values outside the whitelist are not restored
  const srv = JSON.parse(JSON.stringify(SERVER)); srv.j.record.body.cfg.artStyle = 2;
  const r = await run(CUR, { init: FRESH({ [KEEP + ID]: keepOf() }), server: srv, me: 'acc1' }), b = JSON.parse(r.dump[BODY]);
  A(r.verdict === 'CANONICAL_APPLIED' && b.cfg.artStyle === undefined && b.cfg.showInner === false, 'the server record carries artStyle: the keep value is not written over it: ' + JSON.stringify(b.cfg));
  const r2 = await run(CUR, { init: FRESH({ [KEEP + ID]: keepOf({ cfg: { artStyle: 12, showInner: 'no', simpleMode: true, aiAvatar: 0, orKey: 'sk-secret', provider: 'x', model: 'm', debug: true }, origin: { scenarioId: 'bad id!', scenarioRev: 1 } }) }), me: 'acc1' }), b2 = JSON.parse(r2.dump[BODY]);
  A(r2.verdict === 'CANONICAL_APPLIED' && same(Object.keys(b2.cfg).filter(k => ['authorNote', 'toneKey'].indexOf(k) < 0), ['simpleMode']) && b2.cfg.simpleMode === true && b2.origin === undefined && !/sk-secret/.test(r2.dump[BODY]), 'keep values out of type / range, other settings and a malformed stamp are ignored; only the valid whitelisted one is restored: ' + JSON.stringify(b2.cfg)); }
{ // no restore -> exactly the previous file
  const cases = [['no keep record', {}, 'acc1'], ['keep record of another story id', { [KEEP + ID]: keepOf({ sid: OTHER }) }, 'acc1'], ['keep record of another account', { [KEEP + ID]: keepOf({ acct: 'acc2' }) }, 'acc1'],
    ['v1 keep record (no account)', { [KEEP + ID]: JSON.stringify({ v: 1, at: 5, createdAt: null, origin: { scenarioId: 'sc-harbor', scenarioRev: 3 } }) }, 'acc1'], ['unreadable keep record', { [KEEP + ID]: '{broken' }, 'acc1'],
    ['kill v292DfixEVICT1Off', { [KEEP + ID]: keepOf(), v292DfixEVICT1Off: '1' }, 'acc1'], ['kill v292DfixSTORE1Off', { [KEEP + ID]: keepOf(), v292DfixSTORE1Off: '1' }, 'acc1'], ['no account shim (fix893 absent)', { [KEEP + ID]: keepOf() }, undefined]];
  for (const [name, extra, me] of cases) { const a = await run(CUR, { init: FRESH(extra), me }), b = await run(PREV, { init: FRESH(extra), me });
    A(a.verdict === 'CANONICAL_APPLIED' && noAt(JSON.stringify(a.dump)) === noAt(JSON.stringify(b.dump)) && same(a.led, b.led) && a.S.log.set.join() === b.S.log.set.join() && a.dump[BODY] === okCur.dump[BODY], name + ': byte-identical to the previous file (' + a.verdict + ')'); }
  // a device that has the body (a normal cross-device pull) is never touched by the keep record
  const dev = OWNER_DEV(), old = serverOf(dev, ID, 7), b0 = srcBody(); delete b0.origin; delete b0.cfg.artStyle; delete b0.cfg.showInner;
  const init = Object.assign({}, dev, { [BODY]: JSON.stringify(b0), chr6_slots_meta: JSON.stringify([OTHER_ROW, { id: ID, name: '港の物語', key: BODY }]), [KEEP + ID]: keepOf(), [MARK]: JSON.stringify({ v: 1, storyId: ID, state: 'CLEAN', localGeneration: 2, lastConfirmed: { serverRev: 7, fingerprint: old.j.serverHash }, inFlightSave: null }) });
  const srv = serverOf(Object.assign({}, dev, { ['chr6_relations_' + ID]: '{"千代":"恋"}' }), ID, 8);
  const a = await run(CUR, { init, server: srv, provisional: false, me: 'acc1' }), b = await run(PREV, { init, server: srv, provisional: false, me: 'acc1' });
  A(a.verdict === 'CANONICAL_APPLIED' && same(a.dump, b.dump) && JSON.parse(a.dump[BODY]).origin === undefined && JSON.parse(a.dump[BODY]).cfg.artStyle === undefined, 'the body is on the device: the keep record is not used (same as the previous file)'); }
{ // the account answer arrives a little late: the apply waits for it (only because a keep record is waiting), then restores
  const r = await run(CUR, { init: FRESH({ [KEEP + ID]: keepOf() }), me: 'acc1', meLater: 60 }), b = JSON.parse(r.dump[BODY]);
  A(r.verdict === 'CANONICAL_APPLIED' && b.cfg.artStyle === 6 && r.led.some(x => x.evkeep === 'WAIT_ME' && x.got === true), 'account answer arrives late: waited, then restored: ' + JSON.stringify(r.led.filter(x => x.evkeep)));
  // it never arrives: after the bounded wait the story opens without the restore (and the keep record stays for later)
  let t = Date.now(); class D extends Date { static now() { t += 400; return t; } }
  const r2 = await run(CUR, { init: FRESH({ [KEEP + ID]: keepOf() }), me: null, date: D }), b2 = JSON.parse(r2.dump[BODY]);
  A(r2.verdict === 'CANONICAL_APPLIED' && b2.cfg.artStyle === undefined && b2.origin === undefined && r2.led.some(x => x.evkeep === 'WAIT_ME' && x.got === false) && KEEP + ID in r2.dump, 'account answer never arrives: opens without the restore after the bounded wait; the keep record stays'); }
{ // a failed first attempt with a keep record, then a second attempt: the same result as a single clean attempt
  const one = await run(CUR, { init: FRESH({ [KEEP + ID]: keepOf() }), me: 'acc1' });
  const before = FRESH({ [KEEP + ID]: keepOf() }), r = await run(CUR, { init: before, me: 'acc1', hooks: failNth(7) });
  A(r.stop && r.stop.rolledBack === true && same(r.dump, before), 'keep record + quota at write 7: rolled back, the keep record is still there');
  r.S.hooks.failSet = null; const r2 = await run(CUR, { S: r.S, me: 'acc1' });
  A(r2.verdict === 'CANONICAL_APPLIED' && noAt(JSON.stringify(r2.dump)) === noAt(JSON.stringify(one.dump)), 'keep record: the retry ends byte-identical to a single clean attempt'); }

console.log(fail ? ('FAILED ' + fail) : 'OK hydrb1'); process.exit(fail ? 1 : 0);
