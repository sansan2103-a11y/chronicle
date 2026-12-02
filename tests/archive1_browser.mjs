// ARCHIVE1 (ruling #127-ZE) in real browsers (Chromium and WebKit; optional, needs Playwright -> NOT registered in run_all.mjs).
// Same rig as tests/evict1gates_browser.mjs (copied helpers): real site files served from disk on a made-up https://*.pages.dev origin,
// /api/* answered by an in-memory server, everything else aborted. Synthetic stories only. Nothing on disk is changed.
// ARCHIVE1 is switched on with the test key v292DfixARCHIVE1On='1' (or --mode=owner: served copy with AR_OWNER_GO = true, owner account).
// Scenarios (--sc=a1,...):
//   a1  move: old guard/saveto backups + an old __gen_ of a CLEAN closed story move to IndexedDB (localStorage keys gone, IDB values equal,
//       free space grows); Vault-hidden / DIRTY / open (active slot) / recently opened stories stay byte-identical with no IDB record;
//       young backups stay; get()/listFor() read back; restoreToLocal puts a generation back; a second run merges it (no duplicates);
//       the fix569 gate log shows intent archive-move.
//   a2  safety: readback hash mismatch (crypto.subtle.digest patched) -> nothing deleted; no IndexedDB -> 'idb-unavailable', nothing deleted;
//       kill v292DfixARCHIVE1Off / v292DfixSTORE1Off -> off; another account (/api/auth/me switched) -> get() null, count 0, otherAcct > 0.
//   a3  retention: per story and kind, LS + IDB keep the newest 2 guard backups (older IDB ones pruned); a story deleted 48 h ago loses its
//       IDB records, one deleted 1 h ago keeps them; Vault-hidden IDB record is not readable with get().
//   a4  auto: with v292DfixARCHIVE1DelayMs the HOME run starts by itself and moves; on a story page (?story=) nothing runs.
// usage: node tests/archive1_browser.mjs [--only=chromium|webkit] [--sc=a1,a2] [--verbose]
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import crypto from 'node:crypto';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), site = path.join(here, '..');
const args = process.argv.slice(2), opt = n => { const a = args.find(x => x === '--' + n || x.startsWith('--' + n + '=')); return a === undefined ? null : (a.includes('=') ? a.split('=').slice(1).join('=') : true); };
const VERBOSE = !!opt('verbose'), ONLY = opt('only');
const MODE = opt('mode') === 'owner' ? 'owner' : 'key';
const ALL_SC = ['a1', 'a2', 'a2b', 'a3', 'a4'];
const SCS = opt('sc') ? String(opt('sc')).split(',') : ALL_SC;
let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch (e) { console.log('SKIP: playwright is not installed'); process.exit(3); }

const HOST = 'archive1-qa.pages.dev', ORIGIN = 'https://' + HOST, ACCT = 'acc_qa_arch1', ACCT2 = 'acc_qa_arch2', ENT = MODE === 'owner' ? 'owner' : 'beta';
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
    if (MODE === 'owner' && path.basename(f) === 'v292DfixARCHIVE1-archive.js') {   // served copy only: ARCHIVE1 on for the owner account
      const t = buf.toString('utf8');
      if (t.split('var AR_OWNER_GO = false').length === 2) { buf = Buffer.from(t.replace('var AR_OWNER_GO = false', 'var AR_OWNER_GO = true'), 'utf8'); patchCount++; }
      else if (t.split('var AR_OWNER_GO = true').length === 2) patchCount++;   // shipped with the owner stage on: served as is
      else throw new Error('AR_OWNER_GO line not found exactly once'); }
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

// ============================== ARCHIVE1 scenarios ==============================
const BK = (pre, id, ts) => 'chr6_bk_' + pre + '_chr6_slot_' + id + '_' + ts;
const KEYON = MODE === 'key' ? { v292DfixARCHIVE1On: '1' } : {};
const arRun = (page, o) => page.evaluate(o => window.__v292DfixARCHIVE1.runOnce(Object.assign({ force: true, gapMs: 30 }, o || {})), o || {});
const idbAll = page => page.evaluate(() => window.__v292DfixARCHIVE1._t.idbIdxAll().then(r => r || null));
const idbMap = page => page.evaluate(() => { const T = window.__v292DfixARCHIVE1._t; return T.idbIdxAll().then(a => Promise.all((a || []).map(ix => T.idbGet(ix.key).then(g => Object.assign({}, ix, { value: g ? g.value : null }))))).then(l => { const m = {}; l.forEach(r => { m[r.key] = r; }); return m; }); });
async function arHome(page, W) { const r = await home(page, W, 1500);
  for (let i = 0; i < 40; i++) { const ok = await page.evaluate(() => { const A = window.__v292DfixARCHIVE1, S = window.__v292DfixSTORE1b; return !!(A && S && S.archiveIdle && S.archiveIdle()); }); if (ok) break; await sleep(500); }
  return r; }
function bkFix(dev, id, specs) { const v = dev[BODY(id)]; specs.forEach(([pre, ts]) => { dev[BK(pre, id, ts)] = v.slice(0, 1500) + '#' + pre + ts; }); }
function genFix(dev, id, ts) { dev[GEN(id)] = JSON.stringify(ts.map((t, i) => ({ t, turns: 20 + i, data: dev[BODY(id)].slice(0, 3000) + '#g' + t }))); }

async function a1(browser, Q, perTurn) {
  const L = [ST('sqarold001', '古い物語', 50 * HOUR), ST('sqarvlt002', '隠した物語', 60 * HOUR), ST('sqardty003', '未同期の物語', 70 * HOUR, { dirty: true }),
    ST('sqaract004', '開いている物語', 80 * HOUR, { active: true }), ST('sqarrec005', '最近の物語', 3 * 60e3), ST('sqaropn006', '別のタブの物語', 90 * HOUR)];
  const w = world(L, perTurn), W = mkServer(w.srv); W.vault = 'locked'; W.hidden.add('sqarvlt002');
  const OLD1 = NOW - 5 * HOUR, OLD2 = NOW - 4 * HOUR, YOUNG = NOW - 2 * 60e3;
  L.forEach(s => { bkFix(w.dev, s.id, [['guard', OLD1], ['saveto', OLD2]]); genFix(w.dev, s.id, [NOW - 3 * HOUR, NOW - 6 * HOUR]); });
  bkFix(w.dev, 'sqarold001', [['guard', YOUNG]]);
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const insp = await seedCtx(ctx, W, w.dev, KEYON); const before = await dumpLS(insp); const free0 = await measureFree(insp);
    const lockPage = await newPage(ctx, W); await lockPage.goto(ORIGIN + '/__seed.html'); await lockPage.evaluate(() => { navigator.locks.request('chronicle:story-open:sqaropn006', { mode: 'shared' }, () => new Promise(() => {})); });
    const page = await newPage(ctx, W); await arHome(page, W);
    const who = await page.evaluate(() => window.__v292DfixARCHIVE1.who()); INFO('who', who);
    A('ARCHIVE1 is on (' + (MODE === 'key' ? 'test key' : 'owner account') + ')', who.on === true && who.why === (MODE === 'key' ? 'key' : 'owner'), who);
    const r = await arRun(page); INFO('run 1', r);
    await sleep(800); const after = await dumpLS(insp), M = await idbMap(page), free1 = await measureFree(insp);
    const X = 'sqarold001', moved = [BK('guard', X, OLD1), BK('saveto', X, OLD2), GEN(X)];
    A('a1: the old backups and __gen_ of the closed CLEAN story left localStorage', moved.every(k => after[k] == null), moved.map(k => after[k] == null));
    A('a1: IndexedDB holds them with the same values (gen: same list)', moved.every(k => M[k] && M[k].value === before[k] && M[k].storyId === X && M[k].acct === ACCT), moved.map(k => !!M[k] && M[k].value === before[k]));
    A('a1: run result moved 3', r.code === 'done' && r.moved === 3, r);
    A('a1: the young backup (2 min) stayed in localStorage, not in IndexedDB', after[BK('guard', X, YOUNG)] === before[BK('guard', X, YOUNG)] && !M[BK('guard', X, YOUNG)]);
    for (const [id, why] of [['sqarvlt002', 'Vault-hidden'], ['sqardty003', 'DIRTY'], ['sqaract004', 'active slot'], ['sqarrec005', 'recently opened'], ['sqaropn006', 'open in another tab (story-open lock)']]) {
      const ks = Object.keys(before).filter(k => k.indexOf(id) >= 0);
      A('a1: ' + why + ' story: every key byte-identical, no IndexedDB record', ks.every(k => after[k] === before[k]) && !Object.values(M).some(m => m.storyId === id), { changed: ks.filter(k => after[k] !== before[k]).slice(0, 3), idb: Object.values(M).filter(m => m.storyId === id).length });
    }
    const movedChars = moved.reduce((n, k) => n + k.length + before[k].length, 0);
    A('a1: free space grew by about the moved size (80%: the page writes its own small logs meanwhile)', free1 - free0 >= movedChars * 0.8, { free0, free1, movedChars });
    const g = await page.evaluate(([k, sid]) => Promise.all([window.__v292DfixARCHIVE1.get(k), window.__v292DfixARCHIVE1.listFor(sid)]), [GEN(X), X]);
    A('a1: get() returns the moved generation, listFor lists 3', g[0] === before[GEN(X)] && g[1].length === 3, { get: g[0] && g[0].length, list: g[1].length });
    const gl = await page.evaluate(() => window.__v292Dfix569.gateLog().filter(x => x.intent === 'archive-move').map(x => x.code));
    A('a1: the fix569 gate log shows 3 archive-move deletes', gl.filter(c => c === 'deleted').length === 3, gl);
    const rs = await page.evaluate(k => window.__v292DfixARCHIVE1.restoreToLocal(k), GEN(X)); const back = await page.evaluate(k => localStorage.getItem(k), GEN(X));
    A('a1: restoreToLocal puts the generation back into localStorage', rs.code === 'restored' && back === before[GEN(X)], rs);
    const rs2 = await page.evaluate(k => window.__v292DfixARCHIVE1.restoreToLocal(k), GEN(X)); A('a1: restoreToLocal refuses when the key is already there', rs2.code === 'local-exists', rs2);
    await sleep(800);   // Chromium: another page of the same origin sees a localStorage write a moment later
    // add a newer generation to the restored list, then move again -> merged newest 3 (no duplicate)
    await page.evaluate(([k, t]) => { const a = JSON.parse(localStorage.getItem(k)); a.unshift({ t, turns: 30, data: 'newer#' + t }); localStorage.setItem(k, JSON.stringify(a)); }, [GEN(X), NOW - 2 * HOUR]);
    const r2 = await arRun(page); await sleep(800); const M2 = await idbMap(page), a2 = await dumpLS(insp);
    const gv = M2[GEN(X)] && JSON.parse(M2[GEN(X)].value);
    A('a1: second run moved the generation again and merged it (3 entries, newest first, no duplicate)', a2[GEN(X)] == null && gv && gv.length === 3 && gv[0].data.indexOf('newer#') === 0 && new Set(gv.map(x => x.t)).size === 3, { r2, gv: gv && gv.map(x => x.t) });
    const gm = await page.evaluate(() => { const T = window.__v292DfixARCHIVE1._t, raw = [{ t: 100, turns: 3, data: 'a' }, { t: 90, turns: 2, data: 'b' }], old = [{ t: 9000, turns: 9, data: 'x' }, { t: 8000, turns: 8, data: 'y' }, { t: 7000, turns: 7, data: 'z' }];
      const k = T.genMerge(old, raw); return { k: k.map(g => g.data).join(''), cov: T.genCovered(raw, k) }; });
    A('a1: generation merge keeps every localStorage generation first even when IndexedDB times are later (clock skew)', gm.k === 'abx' && gm.cov === true, gm);
    const st = await page.evaluate(() => window.__v292DfixARCHIVE1.status()); INFO('status', st);
    A('a1: status counts the records (no ids in status)', st.count >= 3 && JSON.stringify(st).indexOf('sqar') < 0, st);
    A('a1: no story write sent, no page error, no dialog', !W.writes.some(x => STORY_WRITE.test(String(x))) && !W.cons.length, { writes: W.writes, cons: W.cons });
  } finally { await ctx.close(); }
}

async function a2(browser, Q, perTurn) {
  const X = 'sqarsaf001', L = [ST(X, '試験の物語', 50 * HOUR), ST('sqarsaf002', '二つめ', 60 * HOUR)];
  const mk = () => { const w = world(L, perTurn); L.forEach(s => { bkFix(w.dev, s.id, [['guard', NOW - 5 * HOUR]]); genFix(w.dev, s.id, [NOW - 3 * HOUR]); }); return w; };
  // (1) readback hash mismatch
  { const w = mk(), W = mkServer(w.srv), ctx = await browser.newContext({ serviceWorkers: 'block' });
    try { const insp = await seedCtx(ctx, W, w.dev, KEYON), before = await dumpLS(insp), page = await newPage(ctx, W); await arHome(page, W);
      await page.evaluate(() => { const C = crypto.subtle, o = C.digest.bind(C); C.digest = function (alg, data) { return o(alg, new Uint8Array(Array.from(crypto.getRandomValues(new Uint8Array(8))))); }; });
      const r = await arRun(page); await sleep(800); const after = await dumpLS(insp);
      A('a2: readback hash mismatch -> nothing left localStorage', Object.keys(before).filter(k => /^(chr6_bk_|__gen_)/.test(k)).every(k => after[k] === before[k]) && r.moved === 0, r);
    } finally { await ctx.close(); } }
  // (2) no IndexedDB
  { const w = mk(), W = mkServer(w.srv), ctx = await browser.newContext({ serviceWorkers: 'block' });
    try { const insp = await seedCtx(ctx, W, w.dev, KEYON), before = await dumpLS(insp);
      await ctx.addInitScript(() => { try { Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true }); } catch (e) {} });
      const page = await newPage(ctx, W); await arHome(page, W); const r = await arRun(page); await sleep(800); const after = await dumpLS(insp);
      A('a2: no IndexedDB -> idb-unavailable, nothing deleted', r.code === 'idb-unavailable' && Object.keys(before).filter(k => /^(chr6_bk_|__gen_)/.test(k)).every(k => after[k] === before[k]), r);
    } finally { await ctx.close(); } }
  // (3) kill keys
  for (const kill of ['v292DfixARCHIVE1Off', 'v292DfixSTORE1Off']) {
    const w = mk(), W = mkServer(w.srv), ctx = await browser.newContext({ serviceWorkers: 'block' });
    try { const insp = await seedCtx(ctx, W, w.dev, Object.assign({ [kill]: '1' }, KEYON)), before = await dumpLS(insp), page = await newPage(ctx, W); await home(page, W, 2500);
      const r = await arRun(page); await sleep(800); const after = await dumpLS(insp);
      A('a2: kill ' + kill + ' -> off, nothing deleted', r.code === 'off' && Object.keys(before).filter(k => /^(chr6_bk_|__gen_)/.test(k)).every(k => after[k] === before[k]), r);
    } finally { await ctx.close(); } }
  // (4) another account
  { const w = mk(), W = mkServer(w.srv), ctx = await browser.newContext({ serviceWorkers: 'block' });
    try { const insp = await seedCtx(ctx, W, w.dev, KEYON), page = await newPage(ctx, W); await arHome(page, W); const r = await arRun(page);
      A('a2 fixture: moved under account 1', r.moved >= 2, r);
      W.me = { accountId: ACCT2, entitlement: ENT }; await arHome(page, W);
      const g = await page.evaluate(k => window.__v292DfixARCHIVE1.get(k), GEN(X)); const c = await page.evaluate(() => window.__v292DfixARCHIVE1.refreshCount());
      A('a2: another account cannot read the records (get null, count 0, otherAcct > 0)', g === null && c && c.count === 0 && c.otherAcct >= 2, { g: g && g.length, c });
      const r2 = await arRun(page); A('a2: another account run does not touch account-1 records', r2.moved === 0 && (await idbAll(page)).length === c.otherAcct, r2);
    } finally { await ctx.close(); } }
}

async function a2b(browser, Q, perTurn) {   // stage: an account that is not the owner, without the test key -> off, nothing moved
  if (MODE !== 'key') return;
  const X = 'sqarstg001', L = [ST(X, '段階の物語', 50 * HOUR), ST('sqarstg002', '二つめ', 60 * HOUR)];
  const w = world(L, perTurn), W = mkServer(w.srv); bkFix(w.dev, X, [['guard', NOW - 5 * HOUR]]);
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  try { const insp = await seedCtx(ctx, W, w.dev), before = await dumpLS(insp), page = await newPage(ctx, W); await home(page, W, 2500);
    const r = await arRun(page); await sleep(800); const after = await dumpLS(insp);
    A('a2b: a non-owner account without the key -> off (not-enabled), nothing moved', r.code === 'off' && r.why === 'not-enabled' && Object.keys(before).filter(k => /^(chr6_bk_|__gen_)/.test(k)).every(k => after[k] === before[k]), r);
  } finally { await ctx.close(); }
}
async function a3(browser, Q, perTurn) {
  const X = 'sqarret001', V = 'sqarret002', L = [ST(X, '控えの多い物語', 50 * HOUR), ST(V, '隠す物語', 60 * HOUR), ST('sqarret009', '三つめ', 70 * HOUR)];
  const w = world(L, perTurn), W = mkServer(w.srv);
  bkFix(w.dev, X, [['guard', NOW - 9 * HOUR], ['guard', NOW - 8 * HOUR]]); bkFix(w.dev, V, [['guard', NOW - 9 * HOUR]]);
  const meta = JSON.parse(w.dev.chr6_slots_meta);
  meta.push({ id: 'sqardel007', name: '消した物語', deleted: true, deletedAt: new Date(NOW - 48 * HOUR).toISOString(), serverTombstone: { rev: 9 } }, { id: 'sqardel008', name: '消した物語2', deleted: true, deletedAt: new Date(NOW - 1 * HOUR).toISOString(), serverTombstone: { rev: 9 } }, { id: 'sqardel010', name: '消しかけ', deleted: true, deletedAt: new Date(NOW - 48 * HOUR).toISOString() });
  w.dev.chr6_slots_meta = JSON.stringify(meta);
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const insp = await seedCtx(ctx, W, w.dev, KEYON), page = await newPage(ctx, W); await arHome(page, W);
    await page.evaluate(([a]) => { const P = window.__v292DfixARCHIVE1._t.idbPut; return Promise.all(['sqardel007', 'sqardel008', 'sqardel010'].map(id => P({ key: '__gen_chr6_slot_' + id, sha256: '0'.repeat(64), chars: 2, storyId: id, acct: a, kind: 'gen', movedAt: Date.now() - 50 * 3600e3, v: 2 }, '[]'))); }, [ACCT]);
    const r1 = await arRun(page); let M = await idbMap(page);
    A('a3: first run moved the 2 guard backups of X and 1 of V', [BK('guard', X, NOW - 9 * HOUR), BK('guard', X, NOW - 8 * HOUR), BK('guard', V, NOW - 9 * HOUR)].every(k => M[k]), r1);
    A('a3: the story deleted 48 h ago (server tombstone) lost its IDB record; deleted 1 h ago, and deleted without a server tombstone, kept theirs', !M['__gen_chr6_slot_sqardel007'] && !!M['__gen_chr6_slot_sqardel008'] && !!M['__gen_chr6_slot_sqardel010'] && r1.removedDeleted === 1, r1);
    // two newer guard backups appear in localStorage (old enough to move) -> after the next run IDB keeps the newest 2 only
    await insp.evaluate(([a, b, c]) => { localStorage.setItem(a, 'newer-a'); localStorage.setItem(b, 'newer-b'); }, [BK('guard', X, NOW - 3 * HOUR), BK('guard', X, NOW - 2 * HOUR)]);
    await sleep(800);
    const r2 = await arRun(page); M = await idbMap(page);
    const xs = Object.keys(M).filter(k => k.indexOf('chr6_bk_guard_chr6_slot_' + X) === 0).sort();
    A('a3: per story LS+IDB keep the newest 2 guard backups (older pruned from IDB)', xs.length === 2 && xs.every(k => /newer/.test(M[k].value)) && r2.pruned === 2, { xs, r2 });
    // V gets hidden (Vault locked): its record is not readable
    W.vault = 'locked'; W.hidden.add(V); await arHome(page, W);
    const g = await page.evaluate(k => window.__v292DfixARCHIVE1.get(k), BK('guard', V, NOW - 9 * HOUR));
    A('a3: a Vault-hidden story record is not readable with get()', g === null, g && g.length);
    A('a3: no story write sent, no page error, no dialog', !W.writes.some(x => STORY_WRITE.test(String(x))) && !W.cons.length, { writes: W.writes, cons: W.cons });
  } finally { await ctx.close(); }
}

async function a4(browser, Q, perTurn) {
  const X = 'sqarauto01', L = [ST(X, '自動の物語', 50 * HOUR), ST('sqarauto02', '二つめ', 60 * HOUR)];
  const w = world(L, perTurn), W = mkServer(w.srv); bkFix(w.dev, X, [['guard', NOW - 5 * HOUR]]); genFix(w.dev, X, [NOW - 3 * HOUR]);
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const insp = await seedCtx(ctx, W, w.dev, Object.assign({ v292DfixARCHIVE1DelayMs: '4000' }, KEYON)), before = await dumpLS(insp);
    const sp = await newPage(ctx, W); await sp.goto(ORIGIN + '/index.html?story=sqarauto02', { waitUntil: 'load', timeout: 60000 }); await sleep(9000);
    const s1 = await sp.evaluate(() => window.__v292DfixARCHIVE1 ? window.__v292DfixARCHIVE1.status().runs : 'absent'); await sp.close();
    A('a4: on a story page ARCHIVE1 does not run (not loaded or 0 runs)', s1 === 'absent' || s1 === 0, s1);
    const page = await newPage(ctx, W); await home(page, W, 1500);
    let st = null; for (let i = 0; i < 60; i++) { st = await page.evaluate(() => window.__v292DfixARCHIVE1.status()); if (st.last) break; await sleep(1000); }
    await sleep(800); const after = await dumpLS(insp);
    A('a4: the HOME run started by itself and moved the backup and the generation', st.last && st.last.moved === 2 && after[GEN(X)] == null && after[BK('guard', X, NOW - 5 * HOUR)] == null, st && st.last);
  } finally { await ctx.close(); }
}

const RUN = { a1, a2, a2b, a3, a4 };
for (const [bname, bt] of [['chromium', pw.chromium], ['webkit', pw.webkit]]) {
  if (ONLY && ONLY !== bname) continue;
  for (const sc of SCS) {
    TAG = bname + '/' + sc; const t0 = Date.now();
    const browser = await bt.launch(bname === 'chromium' ? { args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>'] } : {});
    try {
      const c0 = await browser.newContext(); const Q = await quotaOf(c0); await c0.close();
      const perTurn = Math.max(600, Math.floor(Math.min(Q.quota, Q.quotaJp) * 0.02 / 30));
      INFO('quota / mode', { ...Q, perTurn, mode: MODE, ent: ENT });
      const p0 = patchCount; await RUN[sc](browser, Q, perTurn);
      if (MODE === 'owner' && sc !== 'a2b') A('mode owner: the served ARCHIVE1 had AR_OWNER_GO = true', patchCount > p0, patchCount - p0);
    } catch (e) { A('scenario ran', false, String(e && e.stack || e)); }
    finally { await browser.close(); INFO('time', Math.round((Date.now() - t0) / 1000) + ' s'); }
  }
}
const by = {}; for (const r of R) { const k = r.tag; by[k] = by[k] || { p: 0, f: 0 }; r.ok ? by[k].p++ : by[k].f++; }
console.log('\nSUMMARY (mode ' + MODE + ')'); for (const k of Object.keys(by)) console.log('  ' + k.padEnd(18) + ' ' + by[k].p + ' PASS / ' + by[k].f + ' FAIL');
const fails = R.filter(r => !r.ok); console.log((R.length - fails.length) + ' PASS / ' + fails.length + ' FAIL');
process.exit(fails.length ? 1 : 0);
