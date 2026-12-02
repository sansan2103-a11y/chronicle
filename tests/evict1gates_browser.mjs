// EVICT1 gate tests (ruling #127-ZD) in real browsers (Chromium and WebKit; optional, needs Playwright -> NOT registered in run_all.mjs).
// Same rig as tests/evict1open_browser.mjs: the real site files (home.html / index.html and every script they load) are served from disk
// on a made-up https://*.pages.dev origin; /api/auth/me and /api/save (getstory / listshadow / vault2visible / vault2status / meta) are
// answered by one shared in-memory server in this script; every other request is aborted (Chromium also gets an unresolvable resolver and
// a dead proxy). Synthetic stories only. Nothing on disk is changed.
//
// Account mode (--acct=all|owner, default all):
//   all   : /api/auth/me answers entitlement 'beta' (not the owner) and v292DfixSTORE1b-device-free.js is SERVED with
//           `var EV_AUTO_ALL = false;` replaced by `var EV_AUTO_ALL = true;` (in the route handler only; the file on disk is unchanged). Since r7 the file is ON as shipped.
//           = the behaviour "EVICT1 on for all accounts" that the gates are for.
//   owner : entitlement 'owner', STORE1b served unchanged (today's production behaviour).
// "Another device played on" is SIMULATED: the server copy is replaced by a newer real schema-2 record (rev+2, one more turn, its real
// serverHash) and that device's local copy is replaced by the same content with a CLEAN marker at the new rev. No turn is generated and no
// putcanonical is sent (that would need the AI); any write op a page sends is recorded and answered 404 (reported).
//
// Gates (scenarios; --sc=g1,g2,... picks some):
//   g1   cross-device: devices A and B (two browser contexts, one shared server). A plays X -> B (near-full) opens a cloud story, the open run
//        removes B's older copy of X (STALE1) -> B re-fetches X and gets A's newer content. Reverse: B plays X -> A (near-full) does the same.
//   g2   data safety: an older CLEAN copy (server newer) and a CLEAN copy (same rev) are removed; DIRTY marker / body edited after a CLEAN
//        marker (same rev and server-newer) / class-a side key edited / Vault-hidden stay byte-identical; __gen_ and class-c keys measured.
//   g3a  not enough room, candidates exhausted -> refused with the notice, nothing of the target written, no navigation (real tap on the row).
//   g3b  not enough room, 8-story cap reached -> the same.
//   g4a  /api/auth/me answers another account (switched after HOME loaded; and from the start) -> nothing removed.
//   g4b  Vault (locked) with the target hidden -> nothing of the target read (no getstory), nothing removed.
//   g4c  the story is open in another tab of the same device (real index.html tab with an old meta time, and a held story-open lock) -> kept.
//   g4d  navigation away in the middle of an open run (slow server; 3 cut points) -> every story fully present or fully removed
//        (keep record written, meta row gone), HOME lists the removed ones as cloud rows, a second tap still works.
//   g5e / g5s  kill v292DfixEVICT1Off='1' / v292DfixSTORE1Off='1' after stories were removed -> their cloud rows open and re-fetch fully.
// usage: node tests/evict1gates_browser.mjs [--only=chromium|webkit] [--sc=g1,g2,...] [--acct=all|owner] [--verbose]   (about 15 minutes per engine)
// exit 0 = all checks passed, 1 = a check failed, 3 = Playwright missing
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import crypto from 'node:crypto';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), site = path.join(here, '..');
const args = process.argv.slice(2), opt = n => { const a = args.find(x => x === '--' + n || x.startsWith('--' + n + '=')); return a === undefined ? null : (a.includes('=') ? a.split('=').slice(1).join('=') : true); };
const VERBOSE = !!opt('verbose'), ONLY = opt('only'), MODE = opt('acct') === 'owner' ? 'owner' : 'all';
const ALL_SC = ['g1', 'g2', 'g3a', 'g3b', 'g4a', 'g4b', 'g4c', 'g4d', 'g5e', 'g5s'];
const SCS = opt('sc') ? String(opt('sc')).split(',') : ALL_SC;
let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch (e) { console.log('SKIP: playwright is not installed'); process.exit(3); }

const HOST = 'evict1gates-qa.pages.dev', ORIGIN = 'https://' + HOST, ACCT = 'acc_qa_evgate1', ACCT2 = 'acc_qa_evgate2', ENT = MODE === 'owner' ? 'owner' : 'beta';
const BODY = id => 'chr6_slot_' + id, MARK = id => 'v292Dfix402_f781g_' + id, KEEP = id => 'v292Dfix402_evkeep_' + id, GEN = id => '__gen_chr6_slot_' + id;
const A_FAM = ['chr6_slot_', 'chr6_relations_', 'chr6_char_states_', 'chr6_char_flags_', 'chr6_pending_dice_', 'chr6_turn_summaries_', 'chr6_chapter_titles_', 'chr6_scene_breaks_', 'chr6_scene_summaries_',
  'v292Dfix77States_slot_', 'v292Dfix307Roster_slot_', 'v292aiInstr_slot_', 'v292cover_seed_'];
const C_KEY = id => 'chr6_v292Dfix135_sum_slot_' + id;   // class c (device-only long memory): EVICT1 keeps it
const NOTICE_SHORT = 'この端末の空きが足りないため';
const sha = s => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const stable = v => { if (v === undefined) return 'null'; if (v === null || typeof v !== 'object') return JSON.stringify(v); if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}'; };
const snippetOf = b => { try { const t = b.turns; if (!t || !t.length) return ''; const l = t[t.length - 1] || {}; return String(l.narrative || l.text || l.n || '').slice(0, 200); } catch (e) { return ''; } };
const LINES = ['潮の匂いが路地の奥まで届いていた。', '千代は帳場の灯りを少しだけ絞った。', '遠くで汽笛が二度鳴り、犬が吠えた。', '濡れた石段に、誰かの足跡が残っている。', '凪は懐の手紙を確かめ、歩き出した。', '戸の向こうで、低い話し声が途切れた。'];
const prose = (seed, n) => { let s = ''; for (let i = 0; s.length < n; i++) s += LINES[(seed + i * 7) % LINES.length]; return s.slice(0, n); };
function storyDevice(id, o) {   // same shape as tests/evict1open_browser.mjs
  const turns = []; for (let i = 0; i < o.turns; i++) turns.push({ inputType: i % 2 ? 'SAY' : 'DO', playerText: (i >= 30 ? '別の端末で' : '') + '行動' + (i + 1), narrative: '第' + (i + 1) + '場。' + prose(i + o.seed, o.perTurn) });
  const names = ['千代', '源三', 'お絹', '弥平', '志乃', '辰吉'], big = (n, f) => { const x = {}; for (let i = 0; i < n; i++) x[f(i)[0]] = f(i)[1]; return x; };
  const body = { cfg: { authorNote: '港町の一夜。' + prose(3, 120), toneKey: 'calm', outLen: 'mid' }, cast: { hero: { name: '凪', gender: 'f' }, npcs: names.map((n, i) => ({ name: n, role: '町の人' + i, desc: prose(i, 80) })) }, scene: { loc: '波止場', time: '夜' }, turns, mode: 'x' };
  return { [BODY(id)]: JSON.stringify(body),
    ['chr6_relations_' + id]: JSON.stringify(big(names.length, i => [names[i], '知人' + i])),
    ['chr6_char_states_' + id]: JSON.stringify(big(names.length, i => [names[i], { hp: 3 + i, note: prose(i, o.side) }])),
    ['chr6_char_flags_' + id]: JSON.stringify(big(names.length, i => [names[i], { met: true }])),
    ['v292Dfix77States_slot_' + id]: JSON.stringify(big(names.length, i => [names[i], { mokuteki: prose(i + 1, o.side * 2), kanjou: prose(i + 2, o.side) }])),
    ['v292Dfix307Roster_slot_' + id]: JSON.stringify(names.map((n, i) => ({ name: n, status: 'alive', memo: prose(i + 4, o.side) }))),
    ['chr6_turn_summaries_' + id]: JSON.stringify(big(o.turns, i => [String(i + 1), prose(i, 200)])),
    ['chr6_chapter_titles_' + id]: JSON.stringify({ 1: '序', 5: '波止場' }), ['chr6_scene_breaks_' + id]: JSON.stringify([2, 5, 9]),
    ['chr6_scene_summaries_' + id]: JSON.stringify(big(4, i => [String(i), prose(i + 5, o.side * 3)])),
    ['v292aiInstr_slot_' + id]: '語りは落ち着いた三人称で。' + prose(2, o.side * 4), ['v292cover_seed_' + id]: '4242',
    chr6_slots_meta: JSON.stringify([{ id, name: o.title, key: BODY(id) }]) };
}
function serverOf(dev, id, rev) {   // real fix743 builder in a throwaway vm (same as evict1open_browser / hydrb1_browser)
  const data = new Map(Object.entries(dev)), ls = { getItem: k => (data.has(String(k)) ? data.get(String(k)) : null), setItem() {}, removeItem() {} };
  const w = { localStorage: ls, console: { log() {}, warn() {} } }; w.window = w; vm.createContext(w);
  vm.runInContext(fs.readFileSync(path.join(site, 'v292Dfix743-cc2-client.js'), 'utf8'), w, { filename: 'v292Dfix743-cc2-client.js' });
  const built = w.__v292DfixCC2.buildSchema2Record({ nativeGet: k => ls.getItem(k) }, id); if (!built.record) throw new Error('fixture: ' + JSON.stringify(built.hold));
  const rec = JSON.parse(JSON.stringify(built.record)), proj = { schema: 2, id, title: rec.title, deleted: false, body: rec.body, sidecar: rec.sidecar, turnCount: rec.body.turns.length, snippet: snippetOf(rec.body) };
  return { status: 200, j: { ok: true, id, authority: 'canonical', locked: false, deleted: false, rev, recordSchema: 2, serverHash: sha(stable(proj)), record: rec } };
}
const HOUR = 3600e3, NOW = Date.now();
// ---- a story list -> device keys + server entries. s = { id, title, age, active, dirty, stale, bodyEdit, sideEdit, cKey, gen, cloud, turns, pt (perTurn factor) }
function dataOf(s, perTurn, turns) { return storyDevice(s.id, { turns: turns || s.turns || 30, perTurn: Math.max(40, Math.floor(perTurn * (s.pt || 1))), side: 300, seed: s.seed, title: s.title }); }
function world(list, perTurn) {
  const dev = {}, srv = {}, meta = [], base = {};
  list.forEach((s, i) => { s.seed = s.seed || (i + 1);
    const d = dataOf(s, perTurn), rev = s.rev || 5, local = serverOf(d, s.id, rev); base[s.id] = d;
    srv[s.id] = local;
    if (s.stale) srv[s.id] = serverOf(dataOf(s, perTurn, (s.turns || 30) + 1), s.id, rev + 2);   // played on another device (real newer record, real hash)
    if (s.cloud) return;
    for (const k in d) if (k !== 'chr6_slots_meta') dev[k] = d[k];
    const t = new Date(NOW - s.age).toISOString(); meta.push({ id: s.id, name: s.title, key: BODY(s.id), updatedAt: t, createdAt: new Date(NOW - 400 * HOUR).toISOString(), lastOpenedAt: t });
    dev[MARK(s.id)] = JSON.stringify({ v: 1, storyId: s.id, state: s.dirty ? 'DIRTY' : 'CLEAN', localGeneration: 2, lastConfirmed: { serverRev: rev, fingerprint: local.j.serverHash }, inFlightSave: null });
    if (s.bodyEdit) { const b = JSON.parse(dev[BODY(s.id)]); b.turns[b.turns.length - 1].narrative += '（この端末で書き足した一文）'; dev[BODY(s.id)] = JSON.stringify(b); }
    if (s.sideEdit) { const o = JSON.parse(dev['chr6_char_states_' + s.id]); o['千代'].hp = 99; dev['chr6_char_states_' + s.id] = JSON.stringify(o); }
    if (s.cKey) dev[C_KEY(s.id)] = JSON.stringify({ sum: prose(s.seed, 400), at: NOW - s.age });
    if (s.gen) dev[GEN(s.id)] = JSON.stringify([{ t: NOW - s.age - HOUR, turns: 29, data: dev[BODY(s.id)].slice(0, 2000) }]);
    if (s.active) dev.chr6_active_slot = s.id; });
  dev.chr6_slots_meta = JSON.stringify(meta);
  dev.v292Dfix837_sess = JSON.stringify({ sid: 'cookie', acct: ACCT, ent: ENT, ts: Date.now() });
  dev.v292DfixSTORE1Log = JSON.stringify({ v: 1, runs: [], evAuto: { v: 1, lastTry: Date.now(), q: [], last: null } });   // the background run (HOME + 38 s) is "too soon" -> only the open runs under test remove anything
  return { dev, srv, base };
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const STORE1B = 'v292DfixSTORE1b-device-free.js';
let patchCount = 0;
function mkServer(srv) {   // one server shared by every context of a scenario
  const W = { srv, api: [], blocked: [], getstory: {}, writes: [], cons: [], me: { accountId: ACCT, entitlement: ENT }, vault: false /* false | 'locked' | 'unlocked' */, hidden: new Set(), delay: 0, owner: ACCT /* every story belongs to ACCT */, shared: new Set() /* ids every account can read */, v2vis: [] };
  const mine = id => W.me.accountId === W.owner || W.shared.has(String(id)), hid = id => W.vault === 'locked' && W.hidden.has(String(id));
  W.handle = async route => {
    const req = route.request(), u = new URL(req.url());
    if (u.hostname !== HOST) { W.blocked.push(u.hostname); return route.abort(); }
    if (u.pathname === '/__seed.html') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><meta charset="utf-8"><title>seed</title>' });
    if (u.pathname.indexOf('/api/') === 0) {
      let op = null, body = null; try { body = JSON.parse(req.postData() || 'null'); op = body && body.op; } catch (e) {}
      const rec = { p: u.pathname, op: op || null, id: body && body.id || null, status: 0, t: Date.now() }; W.api.push(rec);
      const send = (status, j) => { rec.status = status; return route.fulfill({ status, contentType: 'application/json', headers: { Date: new Date().toUTCString() }, body: JSON.stringify(j) }); };
      if (u.pathname === '/api/auth/me') return send(200, { ok: true, accountId: W.me.accountId, entitlement: W.me.entitlement, status: 'active', features: {} });
      if (u.pathname === '/api/save' && op === 'getstory') { W.getstory[body.id] = (W.getstory[body.id] || 0) + 1; if (W.delay) await new Promise(r => setTimeout(r, W.delay));
        const s = W.srv[body.id]; return (s && mine(body.id) && !hid(body.id)) ? send(200, s.j) : send(404, { ok: false, errorCode: 'NOT_FOUND' }); }   // another account / hidden while locked: assumed 404 (the real Worker's answer is not modelled)
      const row = id => { const s = W.srv[id].j; return { id, title: s.record.title, rev: s.rev, serverHash: s.serverHash, authority: 'canonical', deleted: false, locked: false, updatedAt: NOW - 1000, turnCount: s.record.body.turns.length }; };
      if (u.pathname === '/api/save' && op === 'listshadow') return send(200, { ok: true, stories: Object.keys(W.srv).filter(id => mine(id) && !hid(id)).map(row) });   // locked: hidden stories are not listed
      if (u.pathname === '/api/save' && op === 'vault2visible') { const ids = Array.isArray(body.ids) ? body.ids.slice(0, 1000) : []; const vis = ids.filter(i => !hid(i)); W.v2vis.push(ids.length);
        return send(200, W.vault ? { ok: true, hasVault: true, visible: vis, acct: W.me.accountId, maxIds: 1000, judged: ids.length } : { ok: true, hasVault: false, visible: ids, acct: W.me.accountId }); }
      if (u.pathname === '/api/save' && op === 'vault2status') return send(200, W.vault === 'unlocked' ? { ok: true, hasVault: true, unlocked: true, hiddenIds: [...W.hidden], hiddenComplete: true } : W.vault ? { ok: true, hasVault: true, unlocked: false } : { ok: true, hasVault: false, unlocked: false });
      if (u.pathname === '/api/save' && op === 'meta') return send(200, { ok: true, meta: null });
      if (u.pathname === '/api/' || u.pathname === '/api') return send(200, { ok: true, workerBuild: 'qa-fake-worker', capabilities: {} });
      W.writes.push(op || u.pathname);
      return send(404, { ok: false, error: 'not implemented in the test server', errorCode: 'NOT_FOUND' });
    }
    const f = path.join(site, decodeURIComponent(u.pathname === '/' ? '/home.html' : u.pathname));
    if (!f.startsWith(site) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' });
    let buf = fs.readFileSync(f);
    if (MODE === 'all' && path.basename(f) === STORE1B) {   // served copy only: EVICT1 for all accounts
      const t = buf.toString('utf8'), n = t.split('var EV_AUTO_ALL = false;').length - 1, nOn = t.split('var EV_AUTO_ALL = true;').length - 1;
      if (n === 1) { buf = Buffer.from(t.replace('var EV_AUTO_ALL = false;', 'var EV_AUTO_ALL = true;'), 'utf8'); patchCount++; }
      else if (nOn === 1) patchCount++;   // r7 (20261202-evict10): the file itself is all-accounts ON; served as is
      else throw new Error('EV_AUTO_ALL line not found exactly once: ' + n + '/' + nOn); }
    return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', headers: { 'Cache-Control': 'no-store' }, body: buf });
  };
  return W;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dumpLS = p => p.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
const measureFree = p => p.evaluate(() => { const K = '__qafr'; let lo = 0, hi = 1 << 24;
  const fits = n => { try { localStorage.setItem(K, 'x'.repeat(n)); return true; } catch (e) { return false; } finally { try { localStorage.removeItem(K); } catch (e) {} } };
  if (!fits(0)) return 0; while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (fits(mid)) lo = mid; else hi = mid - 1; } return lo + K.length; });
const measureFreeJp = p => p.evaluate(() => { const K = '__qafr'; let lo = 0, hi = 1 << 23;
  const fits = n => { try { localStorage.setItem(K, '潮'.repeat(n)); return true; } catch (e) { return false; } finally { try { localStorage.removeItem(K); } catch (e) {} } };
  if (!fits(0)) return 0; while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (fits(mid)) lo = mid; else hi = mid - 1; } return lo; });
async function padTo(p, free) { const cur = await measureFree(p); if (cur < free) throw new Error('padTo: only ' + cur + ' free, wanted ' + free);
  await p.evaluate(n => { let i = 0; while (localStorage.getItem('__pad' + i) !== null) i++; while (n > 0) { const key = '__pad' + (i++), m = Math.min(1 << 19, n); if (m <= key.length) break; localStorage.setItem(key, 'p'.repeat(m - key.length)); n -= m; } }, cur - free);
  return measureFree(p); }
const unpad = p => p.evaluate(() => { const ks = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.indexOf('__pad') === 0) ks.push(k); } ks.forEach(k => localStorage.removeItem(k)); return ks.length; });
const R = []; let TAG = '';
const A = (name, ok, d) => { R.push({ tag: TAG, name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + '[' + TAG + '] ' + name + (d !== undefined && (!ok || VERBOSE) ? '  -> ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')); };
const INFO = (name, d) => console.log('INFO [' + TAG + '] ' + name + '  -> ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 1400));
const storyKeys = (d, id) => Object.keys(d).filter(k => k.indexOf(id) >= 0 && k.indexOf('__pad') !== 0);
const metaIds = d => { try { return JSON.parse(d.chr6_slots_meta || '[]').map(r => String(r.id)); } catch (e) { return null; } };
const isAKey = (k, id) => A_FAM.some(p => k === p + id);
// present = every key of the story as before (byte-identical) + meta row; removed = body/marker/class-a/__gen_ gone, meta row gone, keep record; else half
function stateOf(before, after, id) {
  const ks = storyKeys(before, id), mi = metaIds(after) || [];
  if (ks.every(k => after[k] === before[k]) && mi.indexOf(id) >= 0) return 'present';
  const gone = ks.filter(k => isAKey(k, id) || k === MARK(id) || k === GEN(id)).every(k => after[k] == null);
  if (gone && after[BODY(id)] == null && mi.indexOf(id) < 0 && after[KEEP(id)] != null) return 'removed';
  return 'half:' + JSON.stringify({ body: after[BODY(id)] != null, mark: after[MARK(id)] != null, meta: mi.indexOf(id) >= 0, keep: after[KEEP(id)] != null, left: ks.filter(k => after[k] != null && after[k] !== before[k]).slice(0, 4), gone: ks.filter(k => after[k] == null).length });
}
async function waitIndex(page, ms) {   // waits for fix705 of the story page to end
  const t0 = Date.now(); let last = null;
  while (Date.now() - t0 < ms) {
    last = await page.evaluate(() => { try { const G = window.__v292Dfix705; if (!G) return null; const s = G.status(); return { href: location.pathname + location.search, phase: s.state.phase, verdict: s.state.verdict, error: s.state.error, hy: s.stats.hydrb1 || null }; } catch (e) { return { err: String(e) }; } }).catch(() => null);
    if (last && (last.phase === 'stopped' || last.phase === 'released')) return last;
    await sleep(150);
  }
  return last;
}
async function home(page, W, ms) {
  await page.goto(ORIGIN + '/home.html', { waitUntil: 'load', timeout: 60000 });
  let rdy = null; for (let i = 0; i < 60; i++) { rdy = await page.evaluate(() => { try { const S = window.__v292DfixSTORE1b, A = window.__v292Dfix893; return { s: !!(S && S.evictOpenCheck), me: !!(A && A.serverMe && A.serverMe()), ev: S && S.status && S.status().evict }; } catch (e) { return { err: String(e) }; } }).catch(() => null); if (rdy && rdy.s && rdy.me) break; await sleep(250); }
  await sleep(ms == null ? 2500 : ms);
  return rdy;
}
const tap = (page, id) => page.evaluate(id => { const S = window.__v292DfixSTORE1b, p = S.evictOpenCheck(id);
  const notes = () => Array.prototype.map.call(document.querySelectorAll('#note .note'), n => (n.getAttribute('data-ext') || '-') + ': ' + n.textContent.slice(0, 80));
  if (!p || typeof p.then !== 'function') return { sync: true, value: p, st: S.status().evict, notes: notes() };
  return p.then(v => ({ sync: false, value: v, st: S.status().evict, notes: notes() })); }, id);
async function openStory(page, id, ms) {   // story page; returns { s, url }
  await page.goto(ORIGIN + '/index.html?story=' + id, { waitUntil: 'commit', timeout: 60000 });
  let s = await waitIndex(page, ms || 60000); await sleep(2500); s = (await waitIndex(page, 20000)) || s;
  return { s, url: page.url().replace(ORIGIN, '') };
}
const turnsEq = (raw, j) => { try { return JSON.stringify(JSON.parse(raw).turns) === JSON.stringify(j.record.body.turns); } catch (e) { return false; } };
const markRev = raw => { try { const m = JSON.parse(raw); return m.state + '@' + (m.lastConfirmed && m.lastConfirmed.serverRev); } catch (e) { return null; } };
async function quotaOf(ctx) {
  const p = await ctx.newPage(); await ctx.route('**/*', r => { const u = new URL(r.request().url()); return u.hostname === HOST && u.pathname === '/__seed.html' ? r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>s</title>' }) : r.abort(); });
  await p.goto(ORIGIN + '/__seed.html'); const q = await measureFree(p), qj = await measureFreeJp(p); await p.close(); await ctx.unroute('**/*'); return { quota: q, quotaJp: qj };
}
async function seedCtx(ctx, W, dev, extra) {
  await ctx.route('**/*', W.handle);
  const insp = await ctx.newPage(); await insp.goto(ORIGIN + '/__seed.html');
  await insp.evaluate(e => { localStorage.clear(); for (const k in e) localStorage.setItem(k, e[k]); }, Object.assign({}, dev, extra || {}));
  return insp;
}
const recChars = j => JSON.stringify(j.record).length, needOf = j => Math.ceil(recChars(j) * 1.2) + 50 * 1024;
const devChars = (d, id) => storyKeys(d, id).reduce((n, k) => n + k.length + d[k].length, 0);
async function newPage(ctx, W) { const p = await ctx.newPage(); p.on('pageerror', e => W.cons.push('PAGEERROR ' + String(e && e.message || e).slice(0, 160))); p.on('dialog', d => { W.cons.push('DIALOG ' + d.message().slice(0, 120)); d.dismiss().catch(() => {}); }); return p; }
const cloudRow = (page, id) => page.evaluate(id => { const c = document.querySelector('#grid .card[data-id="' + id + '"]'); return !!(c && /クラウド/.test(c.textContent)); }, id).catch(() => false);
const clickCard = (page, id) => page.click('#grid .card[data-id="' + id + '"] .cover', { timeout: 10000 });
const STORY_WRITE = /^(putcanonical|putstory|promote|delete|forceput|put$|save$)/;
const ST = (id, title, age, o) => Object.assign({ id, title, age }, o || {});

// ============================== scenarios ==============================
async function g1(browser, Q, perTurn) {   // cross-device
  const X = ST('sqaxdev001', '二台の物語', 100 * HOUR, { stale: false });
  const Bl = [X, ST('sqbfil0001', 'B の物語1', 120 * HOUR, { active: true }), ST('sqbfil0002', 'B の物語2', 90 * HOUR), ST('sqbfil0003', 'B の物語3', 80 * HOUR), ST('sqbnew0004', 'B の新しい物語', 10 * 60e3), ST('sqacloud09', '雲の物語', 0, { cloud: true, pt: 1.4, turns: 40 })];
  const Al = [ST('sqaxdev001', '二台の物語', 100 * HOUR), ST('sqafil0001', 'A の物語1', 20 * HOUR, { active: true }), ST('sqafil0002', 'A の物語2', 60 * HOUR), ST('sqanew0003', 'A の新しい物語', 10 * 60e3), ST('sqacloud10', '雲の物語2', 0, { cloud: true, pt: 1.4, turns: 40 })];
  const wb = world(Bl, perTurn), wa = world(Al, perTurn), srv = Object.assign({}, wb.srv, wa.srv), W = mkServer(srv);
  const cA = await browser.newContext({ serviceWorkers: 'block' }), cB = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const iA = await seedCtx(cA, W, wa.dev), iB = await seedCtx(cB, W, wb.dev);
    // ---- A plays X: server rev 5 -> 7 (31 turns); A's copy = the same content, CLEAN at rev 7, last opened 80 h ago (it is old by the time A needs room)
    const x7 = dataOf(X, perTurn, 31), s7 = serverOf(x7, X.id, 7); W.srv[X.id] = s7;
    await iA.evaluate(([d, mk, id, t]) => { for (const k in d) if (k !== 'chr6_slots_meta') localStorage.setItem(k, d[k]); localStorage.setItem('v292Dfix402_f781g_' + id, mk);
      const m = JSON.parse(localStorage.getItem('chr6_slots_meta')); m.forEach(r => { if (r.id === id) { r.lastOpenedAt = t; r.updatedAt = t; } }); localStorage.setItem('chr6_slots_meta', JSON.stringify(m)); },
      [x7, JSON.stringify({ v: 1, storyId: X.id, state: 'CLEAN', localGeneration: 3, lastConfirmed: { serverRev: 7, fingerprint: s7.j.serverHash }, inFlightSave: null }), X.id, new Date(NOW - 80 * HOUR).toISOString()]);
    // ---- B (near-full) opens the cloud story G
    const G = 'sqacloud09', needG = needOf(W.srv[G].j);
    const freeB = await padTo(iB, Math.max(Math.min(Math.floor(devChars(wb.base[G], G) * 0.6), 1400 * 1024), 230 * 1024));
    const bBefore = await dumpLS(iB); const pB = await newPage(cB, W);
    await home(pB, W); const r1 = await tap(pB, G); await sleep(1000);
    const bAfter = await dumpLS(iB);
    INFO('B: open check for G', { value: r1.value, last: r1.st && r1.st.last, freeB, needG });
    A('B: the open check made room (go:true)', r1.value && r1.value.go === true, r1.value);
    A('B: its older copy of X (rev 5, server rev 7) was removed by the open run (keep record, meta row gone)', stateOf(bBefore, bAfter, X.id) === 'removed', stateOf(bBefore, bAfter, X.id));
    A('B: every story is fully present or fully removed', ['sqbfil0001', 'sqbfil0002', 'sqbfil0003', 'sqbnew0004'].every(id => /^(present|removed)$/.test(stateOf(bBefore, bAfter, id))), ['sqbfil0001', 'sqbfil0002', 'sqbfil0003', 'sqbnew0004'].map(id => stateOf(bBefore, bAfter, id)));
    let o = await openStory(pB, G); const bG = await dumpLS(iB);
    A('B: G re-fetched completely', /index\.html/.test(o.url) && turnsEq(bG[BODY(G)], W.srv[G].j), { o, len: bG[BODY(G)] && bG[BODY(G)].length });
    // ---- B re-fetches X: must get A's newer content (31 turns, rev 7)
    await home(pB, W); const r2 = await tap(pB, X.id); INFO('B: open check for X', { value: r2.value, last: r2.st && r2.st.last, open: r2.st && r2.st.open });
    o = r2.value && r2.value.go === false ? { url: 'refused' } : await openStory(pB, X.id); const bX = await dumpLS(iB);
    A('B: X re-fetched with the content A played (31 turns = server rev 7), marker CLEAN@7', turnsEq(bX[BODY(X.id)], s7.j) && JSON.parse(bX[BODY(X.id)]).turns.length === 31 && markRev(bX[MARK(X.id)]) === 'CLEAN@7', { o, turns: bX[BODY(X.id)] ? JSON.parse(bX[BODY(X.id)]).turns.length : null, mark: markRev(bX[MARK(X.id)]) });
    A('B: the keep record of X is used or kept (never a second copy row)', (metaIds(bX) || []).filter(i => i === X.id).length === 1, metaIds(bX));
    // ---- reverse: B plays X (rev 7 -> 9, 32 turns, B's copy CLEAN@9); A (near-full) opens cloud story H -> A's rev 7 copy goes -> A re-fetches rev 9
    const x9 = dataOf(X, perTurn, 32), s9 = serverOf(x9, X.id, 9); W.srv[X.id] = s9;
    await iB.evaluate(([d, mk, id]) => { for (const k in d) if (k !== 'chr6_slots_meta') localStorage.setItem(k, d[k]); localStorage.setItem('v292Dfix402_f781g_' + id, mk); },
      [x9, JSON.stringify({ v: 1, storyId: X.id, state: 'CLEAN', localGeneration: 4, lastConfirmed: { serverRev: 9, fingerprint: s9.j.serverHash }, inFlightSave: null }), X.id]).catch(e => INFO('B write x9 (quota?)', String(e)));
    const H = 'sqacloud10', freeA = await padTo(iA, Math.max(Math.min(Math.floor(devChars(wa.base[H], H) * 0.6), 1400 * 1024), 230 * 1024));
    const aBefore = await dumpLS(iA), pA = await newPage(cA, W);
    await home(pA, W); const r3 = await tap(pA, H); await sleep(1000); const aAfter = await dumpLS(iA);
    INFO('A: open check for H', { value: r3.value, last: r3.st && r3.st.last, freeA });
    A('A: made room, its older copy of X (rev 7, server rev 9) removed', r3.value && r3.value.go === true && stateOf(aBefore, aAfter, X.id) === 'removed', { v: r3.value, x: stateOf(aBefore, aAfter, X.id) });
    o = await openStory(pA, H); await home(pA, W); const r4 = await tap(pA, X.id); o = r4.value && r4.value.go === false ? { url: 'refused', r4 } : await openStory(pA, X.id);
    const aX = await dumpLS(iA);
    A('A: X re-fetched with the content B played (32 turns = server rev 9), marker CLEAN@9', turnsEq(aX[BODY(X.id)], s9.j) && JSON.parse(aX[BODY(X.id)]).turns.length === 32 && markRev(aX[MARK(X.id)]) === 'CLEAN@9', { o, turns: aX[BODY(X.id)] ? JSON.parse(aX[BODY(X.id)]).turns.length : null, mark: markRev(aX[MARK(X.id)]) });
    INFO('other ops sent to the server (answered 404)', W.writes);
    A('no page sent a story write op (putcanonical / putstory / promote / delete) on open', W.writes.filter(o => STORY_WRITE.test(String(o))).length === 0, W.writes);
  } finally { await cA.close(); await cB.close(); }
}

async function g2(browser, Q, perTurn) {   // data safety
  const L = [ST('sqclean001', '古い同期済み（サーバーが新しい）', 120 * HOUR, { stale: true, gen: true, cKey: true }), ST('sqclean002', '古い同期済み', 110 * HOUR, { gen: true }),
    ST('sqdirty001', '未送信（DIRTY）', 130 * HOUR, { dirty: true, gen: true }), ST('sqbodyed01', '本文を書き足した（CLEAN の印のまま）', 125 * HOUR, { bodyEdit: true }),
    ST('sqbodyst01', '本文を書き足した・サーバーも新しい', 124 * HOUR, { bodyEdit: true, stale: true }), ST('sqsideed01', 'サイドを変えた', 118 * HOUR, { sideEdit: true }),
    ST('sqvault001', '隠した物語', 140 * HOUR), ST('sqactive01', '開いている物語', 150 * HOUR, { active: true }), ST('sqnewest01', '新しい物語', 10 * 60e3),
    ST('sqacloud09', '雲の物語', 0, { cloud: true, pt: 1.0, turns: 30 })];
  const w = world(L, perTurn), W = mkServer(w.srv); W.vault = 'locked'; W.hidden.add('sqvault001');
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const insp = await seedCtx(ctx, W, w.dev), G = 'sqacloud09';
    const free0 = await padTo(insp, Math.max(Math.floor(needOf(W.srv[G].j) * 0.5), 230 * 1024)); const before = await dumpLS(insp);
    const page = await newPage(ctx, W); const rdy = await home(page, W);
    A('HOME: EVICT1 is on for this account (' + (MODE === 'all' ? "by 'all'" : "by 'owner'") + ')', rdy && rdy.ev && rdy.ev.auto === true && rdy.ev.by === (MODE === 'all' ? 'all' : 'owner'), rdy && rdy.ev);
    const r = await tap(page, G); await sleep(1000); const after = await dumpLS(insp);
    INFO('open check', { value: r.value, last: r.st && r.st.last, free0, needG: needOf(W.srv[G].j) });
    const S = Object.fromEntries(L.filter(s => !s.cloud).map(s => [s.id, stateOf(before, after, s.id)]));
    INFO('states', S);
    A('older CLEAN copy (server newer, STALE1) removed', S.sqclean001 === 'removed', S.sqclean001);
    A('CLEAN copy at the server rev removed (or kept if room was already made)', /^(removed|present)$/.test(S.sqclean002), S.sqclean002);
    for (const [id, what] of [['sqdirty001', 'marker DIRTY'], ['sqbodyed01', 'body edited after a CLEAN marker (same rev)'], ['sqbodyst01', 'body edited after a CLEAN marker (server newer)'], ['sqsideed01', 'class-a side key edited after a CLEAN marker'], ['sqvault001', 'Vault-hidden'], ['sqactive01', 'active story'], ['sqnewest01', 'newest story']])
      A(what + ' stays byte-identical (every key)', S[id] === 'present', S[id]);
    A('the Vault-hidden story was never fetched (getstory 0)', !W.getstory.sqvault001, W.getstory.sqvault001 || 0);
    A('nothing of G written by the check', storyKeys(after, G).length === 0, storyKeys(after, G));
    INFO('__gen_ generations', { removedStory: { sqclean001: { before: before[GEN('sqclean001')] != null, after: after[GEN('sqclean001')] != null }, sqclean002: { before: before[GEN('sqclean002')] != null, after: after[GEN('sqclean002')] != null } }, keptStory_sqdirty001: after[GEN('sqdirty001')] === before[GEN('sqdirty001')] });
    INFO('class-c key (device-only long memory) of a removed story', { key: 'chr6_v292Dfix135_sum_slot_', before: before[C_KEY('sqclean001')] != null, afterSame: after[C_KEY('sqclean001')] === before[C_KEY('sqclean001')] });
    INFO('skip reasons of the open run', r.st && r.st.last && r.st.last.why);
    A('only sqclean001 / sqclean002 removed', Object.keys(S).filter(k => S[k] === 'removed').every(k => k === 'sqclean001' || k === 'sqclean002'), S);
  } finally { await ctx.close(); }
}

async function g3(browser, Q, perTurn, cap) {   // not enough room
  const L = [ST('sqactive01', '開いている物語', 200 * HOUR, { active: true }), ST('sqnewest01', '新しい物語', 10 * 60e3)];
  const nRem = cap ? 11 : 3, pt = cap ? 0.25 : 1;
  for (let i = 0; i < nRem; i++) L.push(ST('sqrem' + String(i).padStart(5, '0'), '古い物語' + i, (50 + i * 5) * HOUR, { pt }));
  L.push(ST('sqacloud09', '大きな雲の物語', 0, { cloud: true, pt: 8, turns: 30 }));
  const w = world(L, perTurn), W = mkServer(w.srv); const ctx = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const insp = await seedCtx(ctx, W, w.dev), G = 'sqacloud09'; const free0 = await padTo(insp, 230 * 1024);
    const before = await dumpLS(insp), freeJp0 = await measureFreeJp(insp), remChars = L.filter(s => /^sqrem/.test(s.id)).reduce((n, s) => n + devChars(before, s.id), 0);
    INFO('device', { needG: needOf(W.srv[G].j), freeJp0, removableChars: remChars, free0 });
    A('fixture: G cannot fit even if everything removable goes', needOf(W.srv[G].j) > freeJp0 + remChars, { need: needOf(W.srv[G].j), max: freeJp0 + remChars });
    const page = await newPage(ctx, W); await home(page, W);
    A('HOME shows G as a cloud row', await cloudRow(page, G));
    await clickCard(page, G);   // a real tap on the cloud card (home.html openStory -> evictOpenCheck)
    let st = null; for (let i = 0; i < 240; i++) { st = await page.evaluate(() => { const S = window.__v292DfixSTORE1b; return S ? S.status().evict : null; }).catch(() => null); if (st && st.open && /space-short|busy/.test(st.open.code || '')) break; if (!/home\.html/.test(page.url())) break; await sleep(500); }
    await sleep(3000);
    const url = page.url().replace(ORIGIN, ''), notes = await page.evaluate(() => Array.prototype.map.call(document.querySelectorAll('#note .note'), n => n.textContent.slice(0, 200))).catch(() => null);
    const after = await dumpLS(insp), S = Object.fromEntries(L.filter(s => !s.cloud).map(s => [s.id, stateOf(before, after, s.id)])), rem = Object.keys(S).filter(k => S[k] === 'removed');
    INFO('result', { open: st && st.open, last: st && st.last, url, removed: rem.length, notes });
    A('the open is refused (space-short-after)', st && st.open && st.open.code === 'space-short-after', st && st.open);
    A('the notice is shown', (notes || []).some(t => t.indexOf(NOTICE_SHORT) >= 0), notes);
    A('no navigation (still on HOME)', /home\.html/.test(url), url);
    A('nothing of the target written (no key of G)', storyKeys(after, G).length === 0, storyKeys(after, G));
    A('the probe key is not left behind', after.__v543hp == null);
    A('every story fully present or fully removed', Object.values(S).every(s => /^(present|removed)$/.test(s)), S);
    A('active / newest kept', S.sqactive01 === 'present' && S.sqnewest01 === 'present', S);
    if (cap) A('8-story cap: exactly 8 removed, the run stopped at max-stories', rem.length === 8 && st.last && st.last.code === 'max-stories', { removed: rem.length, code: st.last && st.last.code });
    else A('candidates exhausted: all 3 removable removed, run ended no-more-candidate', rem.length === 3 && st.last && st.last.code === 'no-more-candidate', { removed: rem.length, code: st.last && st.last.code });  } finally { await ctx.close(); }
}

const base4 = () => [ST('sqactive01', '開いている物語', 200 * HOUR, { active: true }), ST('sqnewest01', '新しい物語', 10 * 60e3),
  ST('sqold00001', '古い物語1', 120 * HOUR), ST('sqold00002', '古い物語2', 100 * HOUR, { stale: true }), ST('sqold00003', '古い物語3', 80 * HOUR), ST('sqold00004', '古い物語4', 70 * HOUR),
  ST('sqacloud09', '雲の物語', 0, { cloud: true, pt: 1.4, turns: 40 })];
async function setup4(browser, perTurn, list, cfg) {
  const w = world(list, perTurn), W = mkServer(w.srv); if (cfg) cfg(W); const ctx = await browser.newContext({ serviceWorkers: 'block' });
  const insp = await seedCtx(ctx, W, w.dev), G = 'sqacloud09';
  return { w, W, ctx, insp, G };
}
async function g4a(browser, Q, perTurn) {
  // the server is account-scoped: the device's stories belong to ACCT (for ACCT2 getstory answers 404, listshadow omits them);
  // the target G is readable by both accounts so that the open run really starts and its account checks are exercised
  for (const variant of ['switch-after-load', 'other-account-after-owner-used-device', 'other-from-start']) {
    const L = base4(), { W, ctx, insp, G } = await setup4(browser, perTurn, L, W => { W.shared.add('sqacloud09'); if (variant === 'other-from-start') W.me = { accountId: ACCT2, entitlement: ENT }; });
    try {
      await padTo(insp, Math.max(Math.min(Math.floor(needOf(W.srv[G].j) * 0.5), 1400 * 1024), 230 * 1024));
      const page = await newPage(ctx, W);
      if (variant === 'other-account-after-owner-used-device') { await home(page, W); W.me = { accountId: ACCT2, entitlement: ENT }; await page.goto(ORIGIN + '/__seed.html'); }   // ACCT used HOME here (iso2 records owners), then ACCT2 signs in
      const before = await dumpLS(insp);
      await home(page, W);
      if (variant === 'switch-after-load') W.me = { accountId: ACCT2, entitlement: ENT };   // the account answer changes between HOME load and the tap
      const gs0 = Object.assign({}, W.getstory); const r = await tap(page, G); await sleep(1000); const after = await dumpLS(insp);
      const S = Object.fromEntries(L.filter(s => !s.cloud).map(s => [s.id, stateOf(before, after, s.id)]));
      INFO(variant + ': open check', { value: r.value, sync: r.sync, last: r.st && r.st.last, open: r.st && r.st.open, states: S, getstory: W.getstory });
      A(variant + ': nothing removed (every story byte-identical)', Object.values(S).every(s => s === 'present'), S);
      A(variant + ': no copy on the device was fetched for a proof', L.filter(s => !s.cloud).every(s => (W.getstory[s.id] || 0) === (gs0[s.id] || 0)), W.getstory);
      A(variant + ': nothing of G written', storyKeys(after, G).length === 0);
    } finally { await ctx.close(); }
  }
}
async function g4b(browser, Q, perTurn) {
  // variants: unlocked (the hidden target is listed and the vault2status answer names it) / locked after HOME saw it unlocked / locked and never seen
  // (a locked Vault does not list hidden stories; the tap is made by calling evictOpenCheck directly). getstory of a hidden story while locked is answered 404 (assumption).
  for (const variant of ['unlocked', 'locked-after-unlocked', 'locked-never-seen']) {
    const L = base4(), { W, ctx, insp, G } = await setup4(browser, perTurn, L, W => { W.vault = variant === 'locked-never-seen' ? 'locked' : 'unlocked'; W.hidden.add('sqacloud09'); });
    try {
      await padTo(insp, Math.max(Math.min(Math.floor(needOf(W.srv[G].j) * 0.5), 1400 * 1024), 230 * 1024)); const before = await dumpLS(insp);
      const page = await newPage(ctx, W); await home(page, W);
      const row = await cloudRow(page, G);
      if (variant === 'locked-after-unlocked') { W.vault = 'locked'; await page.evaluate(() => { try { localStorage.setItem('v292DfixLE4sig', String(Date.now())); } catch (e) {} try { new BroadcastChannel('v292DfixLE4').postMessage('lock'); } catch (e) {} }); await sleep(1500); }
      const gs0 = W.getstory[G] || 0, r = await tap(page, G); await sleep(1000); const after = await dumpLS(insp);
      const S = Object.fromEntries(L.filter(s => !s.cloud).map(s => [s.id, stateOf(before, after, s.id)]));
      INFO(variant + ': open check (target hidden)', { row, value: r.value, sync: r.sync, open: r.st && r.st.open, last: r.st && r.st.last, getstoryG_home: gs0, getstoryG_check: (W.getstory[G] || 0) - gs0 });
      if (variant === 'locked-never-seen') {
        INFO(variant + ': listed on HOME', row);
        A(variant + ': nothing removed for it', Object.values(S).every(s => s === 'present'), S);
        A(variant + ': no getstory for the hidden target (client side)', !W.getstory[G], W.getstory[G] || 0);
      } else {
        A(variant + ': nothing of the hidden target read (getstory 0 on HOME and in the check)', !W.getstory[G], W.getstory[G] || 0);
        A(variant + ': nothing removed for it', Object.values(S).every(s => s === 'present'), S);
      }
      A(variant + ': nothing of G written', storyKeys(after, G).length === 0);
    } finally { await ctx.close(); }
  }
}
async function g4c(browser, Q, perTurn) {
  const L = base4(), { W, ctx, insp, G } = await setup4(browser, perTurn, L);
  try {
    // tab 2: the real story page of sqold00001, left open; its meta time is then set back to 120 h (a tab left open for days) so only the open lock protects it
    const t2 = await newPage(ctx, W); const o2 = await openStory(t2, 'sqold00001');
    INFO('tab 2 (index.html?story=sqold00001)', o2);
    const act2 = await insp.evaluate(() => localStorage.getItem('chr6_active_slot'));
    await insp.evaluate(t => { const m = JSON.parse(localStorage.getItem('chr6_slots_meta')); m.forEach(r => { if (r.id === 'sqold00001') { r.lastOpenedAt = t; r.updatedAt = t; } }); localStorage.setItem('chr6_slots_meta', JSON.stringify(m));
      localStorage.setItem('chr6_active_slot', 'sqactive01'); }, new Date(NOW - 120 * HOUR).toISOString());   // the shared active pointer moved on (another story opened later): only the open lock protects the tab-2 story
    INFO('active pointer set by tab 2 (then set back)', act2);
    // tab 3: holds the story-open lock of sqold00002 (as SOL1 does), nothing else
    const t3 = await newPage(ctx, W); await t3.goto(ORIGIN + '/__seed.html'); await t3.evaluate(() => { navigator.locks.request('chronicle:story-open:sqold00002', { mode: 'shared' }, () => new Promise(() => {})); return true; });
    const lockSeen = await insp.evaluate(() => navigator.locks.query().then(q => q.held.map(h => h.name)));
    INFO('locks held', lockSeen);
    await padTo(insp, Math.max(Math.min(Math.floor(needOf(W.srv[G].j) * 0.5), 1400 * 1024), 230 * 1024)); const before = await dumpLS(insp);
    const page = await newPage(ctx, W); await home(page, W);
    const r = await tap(page, G); await sleep(1000); const after = await dumpLS(insp);
    const S = Object.fromEntries(L.filter(s => !s.cloud).map(s => [s.id, stateOf(before, after, s.id)]));
    INFO('open check', { value: r.value, last: r.st && r.st.last, states: S });
    A('the story open in a real second tab is not removed (body + marker kept)', after[BODY('sqold00001')] != null && after[MARK('sqold00001')] != null && (metaIds(after) || []).indexOf('sqold00001') >= 0, S.sqold00001);
    A('the story whose open lock is held in another tab is not removed (byte-identical)', S.sqold00002 === 'present', S.sqold00002);
    A('the run reported open-in-tab for both', r.st && r.st.last && r.st.last.why && (r.st.last.why['open-in-tab'] || 0) >= 2, r.st && r.st.last && r.st.last.why);
    A('the others are fully present or fully removed', ['sqold00003', 'sqold00004', 'sqactive01', 'sqnewest01'].every(id => /^(present|removed)$/.test(S[id])), S);
  } finally { await ctx.close(); }
}
async function g4d(browser, Q, perTurn) {
  for (const cut of [1500, 2600, 3700]) {
    const L = base4(), { W, ctx, insp, G } = await setup4(browser, perTurn, L, W => { W.delay = 0; });
    try {
      await padTo(insp, 230 * 1024); const before = await dumpLS(insp);
      const page = await newPage(ctx, W); await home(page, W); W.delay = 1000;   // every getstory answers after 1 s
      await page.evaluate(id => { window.__qaP = window.__v292DfixSTORE1b.evictOpenCheck(id); return true; }, G);
      await sleep(cut);
      await page.goto(ORIGIN + '/home.html', { waitUntil: 'load', timeout: 60000 }).catch(e => INFO('cut ' + cut + ': navigation', String(e)));   // the user leaves / reloads mid-run
      W.delay = 0; await sleep(3500);
      const after = await dumpLS(page), S = Object.fromEntries(L.filter(s => !s.cloud).map(s => [s.id, stateOf(before, after, s.id)]));
      const rem = Object.keys(S).filter(k => S[k] === 'removed');
      const rows = []; for (const id of rem) rows.push(await cloudRow(page, id));
      INFO('cut ' + cut + ' ms', { states: S, cloudRows: rows, log: (() => { try { const o = JSON.parse(after.v292DfixSTORE1Log); return o.evAuto && o.evAuto.last; } catch (e) { return null; } })() });
      A('cut ' + cut + ': every story fully present or fully removed (keep record, meta row gone)', Object.values(S).every(s => /^(present|removed)$/.test(s)), S);
      A('cut ' + cut + ': HOME lists every removed story as a cloud row', rows.every(Boolean), { rem, rows });
      A('cut ' + cut + ': nothing of G written, probe key gone', storyKeys(after, G).length === 0 && after.__v543hp == null);
      const r2 = await tap(page, G); INFO('cut ' + cut + ': second tap', { value: r2.value, open: r2.st && r2.st.open });
      A('cut ' + cut + ': a second tap answers (go:true or a refusal with a code; not stuck busy)', r2.value === null || (r2.value && typeof r2.value.go === 'boolean' && r2.value.code !== 'busy'), r2.value);
    } finally { await ctx.close(); }
  }
}
async function g5(browser, Q, perTurn, killKey) {
  const L = base4(), { W, ctx, insp, G } = await setup4(browser, perTurn, L);
  try {
    await padTo(insp, 230 * 1024); const before = await dumpLS(insp);
    const page = await newPage(ctx, W); await home(page, W);
    const r = await tap(page, G); await sleep(1000); const after = await dumpLS(insp);
    const S = Object.fromEntries(L.filter(s => !s.cloud).map(s => [s.id, stateOf(before, after, s.id)])), rem = Object.keys(S).filter(k => S[k] === 'removed');
    INFO('open run', { value: r.value, removed: rem });
    A('fixture: the open run removed at least 2 stories', rem.length >= 2, S);
    await insp.evaluate(k => localStorage.setItem(k, '1'), killKey); const np = await unpad(insp);
    await home(page, W);
    const rows = []; for (const id of rem) rows.push(await cloudRow(page, id));
    A('with ' + killKey + ' HOME lists the removed stories as cloud rows', rows.every(Boolean), { rem, rows });
    const k1 = await page.evaluate(id => { const S = window.__v292DfixSTORE1b; if (!S) return 'no-STORE1b'; const v = S.evictOpenCheck(id); return v === null ? null : 'promise-or-value'; }, rem[0]);
    A('with ' + killKey + ' the open check is off (answers null, or STORE1b not there)', k1 === null || k1 === 'no-STORE1b', k1);
    for (const id of rem.slice(0, 3)) {
      await home(page, W, 1500); await clickCard(page, id);
      await page.waitForURL(/index\.html/, { timeout: 20000 }).catch(() => {}); const s = await waitIndex(page, 60000); await sleep(2500);
      const d = await dumpLS(page), j = W.srv[id].j;
      const aKeys = storyKeys(before, id).filter(k => isAKey(k, id)), back = aKeys.filter(k => d[k] != null);
      INFO(id + ' re-fetch', { s, back: back.length + '/' + aKeys.length, sameAsBefore: aKeys.filter(k => d[k] === before[k]).length, mark: markRev(d[MARK(id)]), keep: d[KEEP(id)] != null });
      A(id + ': re-fetched fully (body turns = server, every class-a key back, marker CLEAN@' + j.rev + ', no rollback)', turnsEq(d[BODY(id)], j) && back.length === aKeys.length && markRev(d[MARK(id)]) === 'CLEAN@' + j.rev && !(s && s.error), { s, back: back.length, of: aKeys.length, mark: markRev(d[MARK(id)]) });
    }
  } finally { await ctx.close(); }
}

const RUN = { g1, g2, g3a: (b, q, p) => g3(b, q, p, false), g3b: (b, q, p) => g3(b, q, p, true), g4a, g4b, g4c, g4d, g5e: (b, q, p) => g5(b, q, p, 'v292DfixEVICT1Off'), g5s: (b, q, p) => g5(b, q, p, 'v292DfixSTORE1Off') };
for (const [bname, bt] of [['chromium', pw.chromium], ['webkit', pw.webkit]]) {
  if (ONLY && ONLY !== bname) continue;
  for (const sc of SCS) {
    TAG = bname + '/' + sc; const t0 = Date.now();
    const browser = await bt.launch(bname === 'chromium' ? { args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>'] } : {});
    try {
      const c0 = await browser.newContext(); const Q = await quotaOf(c0); await c0.close();
      const perTurn = Math.max(1500, Math.floor(Math.min(Q.quota, Q.quotaJp) * 0.07 / 30));
      INFO('quota / mode', { ...Q, perTurn, mode: MODE, ent: ENT });
      const p0 = patchCount; await RUN[sc](browser, Q, perTurn);
      if (MODE === 'all') A('mode all: the served STORE1b had EV_AUTO_ALL = true', patchCount > p0, patchCount - p0);
    } catch (e) { A('scenario ran', false, String(e && e.stack || e)); }
    finally { await browser.close(); INFO('time', Math.round((Date.now() - t0) / 1000) + ' s'); }
  }
}
const by = {}; for (const r of R) { const k = r.tag; by[k] = by[k] || { p: 0, f: 0 }; r.ok ? by[k].p++ : by[k].f++; }
console.log('\nSUMMARY (mode ' + MODE + ')'); for (const k of Object.keys(by)) console.log('  ' + k.padEnd(18) + ' ' + by[k].p + ' PASS / ' + by[k].f + ' FAIL');
const fails = R.filter(r => !r.ok); console.log((R.length - fails.length) + ' PASS / ' + fails.length + ' FAIL');
process.exit(fails.length ? 1 : 0);
