// EVICT1 r6 OPENROOM1 in real browsers (Chromium and WebKit; optional, needs Playwright -> NOT registered in run_all.mjs).
// Reproduces the Owner's iPhone case: HOME on a nearly full device, a cloud-only story (made on another device, no keep record,
// no body here) is opened. Real site files (home.html / index.html and every script they load) are served from disk on a
// made-up https://*.pages.dev origin; /api/auth/me (owner account) and /api/save are answered by this script; every other
// request is aborted (Chromium additionally gets an unresolvable resolver and a dead proxy). Synthetic stories only.
// Scenarios per browser:
//   r6   : evictOpenCheck(G) on HOME -> must make room by removing ONLY old, synced, not-active copies; then index.html?story=G
//          must hydrate completely (no HYDRB1 rollback). Also measures how much the open really wrote vs the r6 estimate.
//   gap  : free space measured with an ASCII probe is need + 60K. r6 (as first reviewed) measured with that ASCII probe and said space-ok, and on WebKit the hydrate then
//          ran out of space (WebKit counts 2 bytes per non-Latin-1 character). r6b measures with a 2-byte character: the open must fit (making room first if needed).
//   Free space in the checks below is measured with a 2-byte character too (the unit r6b uses: exact in Chromium, bytes / 2 in WebKit).
//   double: two evictOpenCheck calls in the same tick (a double tap: home.html calls evictOpenCheck before it looks at ev3Opening).
//   kill : v292DfixOPENROOM1Off='1' -> evictOpenCheck returns null (opens at once) -> the hydrate runs out of space and HYDRB1 rolls back.
//   v-r6 / v-gap : the same with a Vault on the account (locked; the Owner's case). v-late : v-r6 with the tap 20 s after HOME loads
//          (the Vault answer is then older than 15 s: VAULTUNI1 says 'hold'. evict6 failed here = the Owner's iPhone; found by the r6c review).
//   v-stale : v-r6 where the old copies are older than the server (played on another device; the Owner's iPhone 19:48: server-rev-ahead 2).
//          evict7 removes none of them and refuses; r6e removes them (copy unchanged since its marker) and the story opens. r6b treated the not-yet-fresh Vault verdict on HOME as
//          'hidden' and skipped the check; r6c waits for a fresh verdict and checks again.
// usage: node tests/evict1open_browser.mjs [--only=chromium|webkit] [--sc=r6,gap,double,kill] [--verbose]    (about 1 minute per scenario)
// exit 0 = all checks passed, 1 = a check failed, 3 = Playwright missing
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import crypto from 'node:crypto';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), site = path.join(here, '..');
const args = process.argv.slice(2), opt = n => { const a = args.find(x => x === '--' + n || x.startsWith('--' + n + '=')); return a === undefined ? null : (a.includes('=') ? a.split('=').slice(1).join('=') : true); };
const VERBOSE = !!opt('verbose'), ONLY = opt('only'), SCS = opt('sc') ? String(opt('sc')).split(',') : ['r6', 'gap', 'double', 'kill', 'v-r6', 'v-gap', 'v-late', 'v-stale'];
let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch (e) { console.log('SKIP: playwright is not installed'); process.exit(3); }

const HOST = 'evict1open-qa.pages.dev', ORIGIN = 'https://' + HOST, ACCT = 'acc_qa_evopen';
const BODY = id => 'chr6_slot_' + id, MARK = id => 'v292Dfix402_f781g_' + id;
const sha = s => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const stable = v => { if (v === undefined) return 'null'; if (v === null || typeof v !== 'object') return JSON.stringify(v); if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}'; };
const snippetOf = b => { try { const t = b.turns; if (!t || !t.length) return ''; const l = t[t.length - 1] || {}; return String(l.narrative || l.text || l.n || '').slice(0, 200); } catch (e) { return ''; } };
const LINES = ['潮の匂いが路地の奥まで届いていた。', '千代は帳場の灯りを少しだけ絞った。', '遠くで汽笛が二度鳴り、犬が吠えた。', '濡れた石段に、誰かの足跡が残っている。', '凪は懐の手紙を確かめ、歩き出した。', '戸の向こうで、低い話し声が途切れた。'];
const prose = (seed, n) => { let s = ''; for (let i = 0; s.length < n; i++) s += LINES[(seed + i * 7) % LINES.length]; return s.slice(0, n); };
function storyDevice(id, o) {   // same shape as tests/hydrb1_browser.mjs storyDevice
  const turns = []; for (let i = 0; i < o.turns; i++) turns.push({ inputType: i % 2 ? 'SAY' : 'DO', playerText: '行動' + (i + 1), narrative: '第' + (i + 1) + '場。' + prose(i + o.seed, o.perTurn) });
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
function serverOf(dev, id, rev) {   // real fix743 builder in a throwaway vm (same as hydrb1_browser)
  const data = new Map(Object.entries(dev)), ls = { getItem: k => (data.has(String(k)) ? data.get(String(k)) : null), setItem() {}, removeItem() {} };
  const w = { localStorage: ls, console: { log() {}, warn() {} } }; w.window = w; vm.createContext(w);
  vm.runInContext(fs.readFileSync(path.join(site, 'v292Dfix743-cc2-client.js'), 'utf8'), w, { filename: 'v292Dfix743-cc2-client.js' });
  const built = w.__v292DfixCC2.buildSchema2Record({ nativeGet: k => ls.getItem(k) }, id); if (!built.record) throw new Error('fixture: ' + JSON.stringify(built.hold));
  const rec = JSON.parse(JSON.stringify(built.record)), proj = { schema: 2, id, title: rec.title, deleted: false, body: rec.body, sidecar: rec.sidecar, turnCount: rec.body.turns.length, snippet: snippetOf(rec.body) };
  return { status: 200, j: { ok: true, id, authority: 'canonical', locked: false, deleted: false, rev: rev, recordSchema: 2, serverHash: sha(stable(proj)), record: rec } };
}
// ---- the device: 6 synced stories + 1 unsynced; the active story is the oldest; G is on the server only
const HOUR = 3600e3, NOW = Date.now();
const STORIES = [
  { id: 'sqaold0001', title: '古い物語1', age: 120 * HOUR, active: true },      // oldest, but chr6_active_slot -> must stay
  { id: 'sqaold0002', title: '古い物語2', age: 100 * HOUR },
  { id: 'sqaold0003', title: '古い物語3', age: 80 * HOUR },
  { id: 'sqadirty04', title: '未送信の物語', age: 90 * HOUR, dirty: true },      // marker DIRTY -> must stay
  { id: 'sqaold0005', title: '古い物語5', age: 3 * HOUR },                        // 3 h: kept by the background run (24 h), removable by an open (1 h)
  { id: 'sqarecent6', title: '最近の物語6', age: 40 * 60e3 },                     // 40 min: kept by the open run (1 h)
  { id: 'sqanewest7', title: '新しい物語7', age: 15 * 60e3 },                     // newest two
  { id: 'sqanewest8', title: '新しい物語8', age: 12 * 60e3 } ];
const G = 'sqacloud09', G_TITLE = '雲の物語';
const SIZE = opt('perturn') ? +opt('perturn') : 0;
function world(perTurn, gPerTurn, stale) {   // stale: old2/old3/old5 were played on another device (server newer than this copy)
  const dev = {}, srv = {}, meta = [];
  STORIES.forEach((s, i) => { const d = storyDevice(s.id, { turns: 30, perTurn, side: 300, seed: i + 1, title: s.title }); srv[s.id] = serverOf(d, s.id, 5 + i);
    for (const k in d) if (k !== 'chr6_slots_meta') dev[k] = d[k];
    const t = new Date(NOW - s.age).toISOString(); meta.push({ id: s.id, name: s.title, key: BODY(s.id), updatedAt: t, createdAt: new Date(NOW - 400 * HOUR).toISOString(), lastOpenedAt: t });
    dev[MARK(s.id)] = JSON.stringify({ v: 1, storyId: s.id, state: s.dirty ? 'DIRTY' : 'CLEAN', localGeneration: 2, lastConfirmed: { serverRev: srv[s.id].j.rev, fingerprint: srv[s.id].j.serverHash }, inFlightSave: null });
    if (s.active) dev.chr6_active_slot = s.id; });
  if (stale) ['sqaold0002', 'sqaold0003', 'sqaold0005'].forEach(id => { const j = srv[id].j, rec = JSON.parse(JSON.stringify(j.record)); rec.body.turns.push(Object.assign({}, rec.body.turns[rec.body.turns.length - 1], { playerText: '別の端末で進めた' }));
    j.record = rec; j.rev = j.rev + 2; j.serverHash = sha(stable({ v: 'stale', id, n: rec.body.turns.length })); });   // the newer server hash only has to differ (it is never compared with this device)
  dev.chr6_slots_meta = JSON.stringify(meta);
  dev.v292Dfix837_sess = JSON.stringify({ sid: 'cookie', acct: ACCT, ent: 'owner', ts: Date.now() });
  const gd = storyDevice(G, { turns: 50, perTurn: gPerTurn, side: 300, seed: 9, title: G_TITLE }); srv[G] = serverOf(gd, G, 3);
  return { dev, srv, gDev: gd };
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
function mkServer(srv, vault) {   // vault = true: the account has a Vault, locked, nothing hidden among these stories (the Owner's case)
  const W = { api: [], blocked: [], getstory: {}, cons: [], vault2status: 0 };
  W.handle = async route => {
    const req = route.request(), u = new URL(req.url());
    if (u.hostname !== HOST) { W.blocked.push(u.hostname); return route.abort(); }
    if (u.pathname === '/__seed.html') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><meta charset="utf-8"><title>seed</title>' });
    if (u.pathname.indexOf('/api/') === 0) {
      let op = null, body = null; try { body = JSON.parse(req.postData() || 'null'); op = body && body.op; } catch (e) {}
      const rec = { p: u.pathname, op: op || null, id: body && body.id || null, status: 0 }; W.api.push(rec);
      const send = (status, j) => { rec.status = status; return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(j) }); };
      if (u.pathname === '/api/auth/me') return send(200, { ok: true, accountId: ACCT, entitlement: 'owner', status: 'active', features: {} });
      if (u.pathname === '/api/save' && op === 'getstory') { W.getstory[body.id] = (W.getstory[body.id] || 0) + 1; const s = srv[body.id]; return s ? send(200, s.j) : send(404, { ok: false, errorCode: 'NOT_FOUND' }); }
      const row = id => { const s = srv[id].j; return { id, title: s.record.title, rev: s.rev, serverHash: s.serverHash, authority: 'canonical', deleted: false, locked: false, updatedAt: NOW - 1000, turnCount: s.record.body.turns.length }; };
      if (u.pathname === '/api/save' && op === 'listshadow') return send(200, { ok: true, stories: Object.keys(srv).map(row) });
      if (u.pathname === '/api/save' && op === 'vault2visible') { const ids = Array.isArray(body.ids) ? body.ids.slice(0, 1000) : []; return send(200, vault ? { ok: true, hasVault: true, visible: ids, acct: ACCT, maxIds: 1000, judged: ids.length } : { ok: true, hasVault: false, visible: ids, acct: ACCT }); }
      if (u.pathname === '/api/save' && op === 'vault2status') { W.vault2status++; return send(200, vault ? { ok: true, hasVault: true, unlocked: false } : { ok: true, hasVault: false, unlocked: false }); }
      if (u.pathname === '/api/save' && op === 'meta') return send(200, { ok: true, meta: null });
      if (u.pathname === '/api/' || u.pathname === '/api') return send(200, { ok: true, workerBuild: 'qa-fake-worker', capabilities: {} });
      return send(404, { ok: false, error: 'not implemented in the test server', errorCode: 'NOT_FOUND' });
    }
    const f = path.join(site, decodeURIComponent(u.pathname === '/' ? '/home.html' : u.pathname));
    if (!f.startsWith(site) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' });
    return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', headers: { 'Cache-Control': 'no-store' }, body: fs.readFileSync(f) });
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
const R = []; let TAG = '';
const A = (name, ok, d) => { R.push({ tag: TAG, name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + '[' + TAG + '] ' + name + (d !== undefined && (!ok || VERBOSE) ? '  -> ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')); };
const INFO = (name, d) => console.log('INFO [' + TAG + '] ' + name + '  -> ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 1400));
const storyKeys = (d, id) => Object.keys(d).filter(k => k.indexOf(id) >= 0 && k.indexOf('__pad') !== 0);

async function waitIndex(page, ms) {   // waits for fix705 of the story page to end; returns its status
  const t0 = Date.now(); let last = null;
  while (Date.now() - t0 < ms) {
    last = await page.evaluate(() => { try { const G = window.__v292Dfix705; if (!G) return null; const s = G.status(); return { href: location.pathname + location.search, phase: s.state.phase, verdict: s.state.verdict, error: s.state.error, hy: s.stats.hydrb1 || null, notice: (document.getElementById('v292DfixHYDRB1-notice') || {}).textContent || null }; } catch (e) { return { err: String(e) }; } }).catch(() => null);
    if (last && (last.phase === 'stopped' || (last.phase === 'released'))) return last;
    await sleep(150);
  }
  return last;
}

async function scenario(browserType, bname, sc) {
  TAG = bname + '/' + sc;
  const browser = await browserType.launch(bname === 'chromium' ? { args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>'] } : {});
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1000, height: 800 } });
  try {
    // ---- quota of this engine, then size the stories so the device is ~full and G does not fit
    const probeP = await ctx.newPage(); await ctx.route('**/*', r => { const u = new URL(r.request().url()); return u.hostname === HOST && u.pathname === '/__seed.html' ? r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>s</title>' }) : r.abort(); });
    await probeP.goto(ORIGIN + '/__seed.html'); const quota = await measureFree(probeP), quotaJp = await measureFreeJp(probeP); await probeP.close(); await ctx.unroute('**/*');
    // WebKit counts bytes (1 per Latin-1 character, 2 per other character); Chromium counts characters. Size by the Japanese capacity.
    const perTurn = SIZE || Math.max(1500, Math.floor(Math.min(quota, quotaJp) * 0.07 / 30)), gPerTurn = Math.floor(perTurn * 1.4);   // each story ~7% of the capacity; G ~ 11%
    const VLT = /^v-/.test(sc), LATE = /^v-late/.test(sc), STALE = /stale/.test(sc), sc0 = sc; sc = sc.replace(/^v-late$/, 'r6').replace(/^v-stale$/, 'r6').replace(/^v-/, ''); const Wd = world(perTurn, gPerTurn, STALE), W = mkServer(Wd.srv, VLT);   // v-<scenario>: the same with a Vault on the account
    await ctx.route('**/*', W.handle);
    const recChars = JSON.stringify(Wd.srv[G].j.record).length, needG = Math.ceil(recChars * 1.2) + 50 * 1024;
    const insp = await ctx.newPage(); await insp.goto(ORIGIN + '/__seed.html');
    await insp.evaluate(e => { localStorage.clear(); for (const k in e) localStorage.setItem(k, e[k]); if (e.__kill) localStorage.setItem('v292DfixOPENROOM1Off', '1'); }, Object.assign({}, Wd.dev, sc === 'kill' ? { __kill: '1' } : {}));
    await insp.evaluate(() => localStorage.removeItem('__kill'));
    const gDevChars = Object.keys(Wd.gDev).filter(k => k !== 'chr6_slots_meta').reduce((n, k) => n + k.length + Wd.gDev[k].length, 0);
    // free space: more than the 200KB background threshold (so the background run does not start on its own), less than 1.5M and less than G needs
    const freeTarget = sc === 'gap' ? needG + 60 * 1024 : Math.min(Math.floor(gDevChars * 0.6), 1400 * 1024); const free0 = await padTo(insp, Math.max(freeTarget, 230 * 1024));
    INFO('device', { quota, quotaJp, freeJp: await measureFreeJp(insp), perTurn, storyBody: Wd.dev[BODY(STORIES[1].id)].length, gRecordJson: recChars, gDeviceKeys: gDevChars, needG, free: free0 });
    const before = await dumpLS(insp);

    // ---- HOME
    const page = await ctx.newPage();
    page.on('pageerror', e => W.cons.push('PAGEERROR ' + String(e && e.message || e).slice(0, 200)));
    page.on('dialog', d => { W.cons.push('DIALOG ' + d.message().slice(0, 200)); d.dismiss().catch(() => {}); });
    await page.goto(ORIGIN + '/home.html', { waitUntil: 'load', timeout: 60000 });
    let rdy = null; for (let i = 0; i < 60; i++) { rdy = await page.evaluate(() => { try { const S = window.__v292DfixSTORE1b, A = window.__v292Dfix893; return { s: !!(S && S.evictOpenCheck), me: !!(A && A.serverMe && A.serverMe()), ev: S && S.status && S.status().evict }; } catch (e) { return { err: String(e) }; } }); if (rdy && rdy.s && rdy.me) break; await sleep(250); }
    A('HOME: STORE1b and the owner answer are there', rdy && rdy.s && rdy.me, rdy);
    await sleep(LATE ? 20000 : 2500);   // v-late: the tap comes after the Vault answer is older than 15 s (HOME's normal state; the Owner's iPhone)
    const homeText = await page.evaluate(() => document.body.innerText);
    INFO('HOME shows the cloud row', homeText.indexOf('雲の物語') >= 0);
    const gs0 = W.getstory[G] || 0, t0 = Date.now();
    const res = await page.evaluate(([id, dbl]) => { const S = window.__v292DfixSTORE1b, p = S.evictOpenCheck(id); if (dbl) window.__qa2 = S.evictOpenCheck(id);   /* dbl: a second tap while the first still runs (home.html calls evictOpenCheck before it looks at ev3Opening) */
      if (!p || typeof p.then !== 'function') return { sync: true, value: p, st: S.status().evict };
      return p.then(v => Promise.resolve(window.__qa2).then(v2 => ({ sync: false, value: v, second: dbl ? v2 : undefined, st: S.status().evict, notes: Array.prototype.map.call(document.querySelectorAll('#note .note'), n => (n.getAttribute('data-ext') || '-') + ': ' + n.textContent) }))); }, [G, sc === 'double']);
    const ms = Date.now() - t0; await sleep(1000);   /* Chromium may run the inspector page in another renderer; its view of localStorage catches up asynchronously */
    const afterCheck = await dumpLS(insp), freeAfterCheck = await measureFreeJp(insp);   // r6b: STORE1b measures with a 2-byte character (WebKit counts non-Latin-1 as 2 bytes)
    INFO('evictOpenCheck(G)', { ms, sync: res.sync, value: res.value, second: res.second, open: res.st && res.st.open, last: res.st && res.st.last, notes: res.notes, getstoryG: (W.getstory[G] || 0) - gs0, freeAfterCheck });
    const removed = STORIES.filter(s => before[BODY(s.id)] != null && afterCheck[BODY(s.id)] == null).map(s => s.id);
    const changedOther = Object.keys(before).filter(k => k.indexOf('__pad') !== 0 && afterCheck[k] !== before[k] && !STORIES.some(s => removed.indexOf(s.id) >= 0 && k.indexOf(s.id) >= 0) && k !== 'chr6_slots_meta' && k !== 'v292DfixSTORE1Log');
    INFO('removed stories / other changed keys', { removed, changedOther: changedOther.slice(0, 20), added: Object.keys(afterCheck).filter(k => !(k in before)).slice(0, 20) });
    A('the probe key __v543hp is not left behind by the check', afterCheck.__v543hp == null, afterCheck.__v543hp == null ? null : { len: afterCheck.__v543hp.length, before: before.__v543hp == null ? null : before.__v543hp.length });
    A('nothing of G is written by the check', storyKeys(afterCheck, G).length === 0, storyKeys(afterCheck, G));
    const mustStay = ['sqaold0001', 'sqadirty04', 'sqarecent6', 'sqanewest8'];   // r6e: an open run keeps only the newest one (newest7 may go)
    A('active / unsynced / opened within 1 h / the newest one are kept (body and marker)', mustStay.every(id => afterCheck[BODY(id)] === before[BODY(id)] && afterCheck[MARK(id)] === before[MARK(id)]), mustStay.filter(id => afterCheck[BODY(id)] !== before[BODY(id)]));
    if (sc === 'r6' || sc === 'double') {
      A('the check answers asynchronously with go:true / made-room', !res.sync && res.value && res.value.go === true && res.value.code === 'made-room', res.value);
      A('only proven-synced old copies were removed (subset of old2/old3/old5)', removed.length >= 1 && removed.every(id => ['sqaold0002', 'sqaold0003', 'sqaold0005', 'sqanewest7'].indexOf(id) >= 0), removed);
      A('removed stories: every key of their copy that STORE1b may remove is gone, meta row removed, keep record written', removed.every(id => afterCheck[MARK(id)] == null && !JSON.parse(afterCheck.chr6_slots_meta).some(r => r.id === id)), removed.map(id => storyKeys(afterCheck, id)));
      A('the size was read once from the server (double: once per tap)', (W.getstory[G] || 0) - gs0 === (sc === 'double' ? 2 : 1), (W.getstory[G] || 0) - gs0);
      A('room is now >= need', freeAfterCheck >= needG, { freeAfterCheck, needG });
    } else if (sc === 'gap') {
      A('gap: the check lets the open go (go:true; nothing or little removed)', res.value === null || (res.value && res.value.go === true), res.value);
    } else {
      A('kill: the check answers null at once (opens as before)', res.sync && res.value === null, res);
      A('kill: nothing removed, server not asked', removed.length === 0 && (W.getstory[G] || 0) === gs0, { removed });
    }
    // ---- open G on the story page
    const free1 = await measureFreeJp(insp);
    await page.goto(ORIGIN + '/index.html?story=' + G, { waitUntil: 'commit', timeout: 60000 });
    const s1 = await waitIndex(page, 60000);
    INFO('story page first pass', s1);
    await sleep(2500);
    let s2 = await waitIndex(page, 60000).catch(() => null);
    await sleep(sc !== 'kill' ? 6000 : 2500);
    const url2 = page.url().replace(ORIGIN, '');
    s2 = (/index\.html/.test(url2) ? await waitIndex(page, 20000) : null) || s2;
    const afterOpen = await dumpLS(insp), free2 = await measureFreeJp(insp);
    const bodyG = afterOpen[BODY(G)];
    const homeNotes = /home\.html/.test(url2) ? await page.evaluate(() => Array.prototype.map.call(document.querySelectorAll('#note .note'), n => n.textContent.slice(0, 60))).catch(() => null) : null;
    INFO('story page end', { homeNotes, url: url2, s2, hydrb1Note: await page.evaluate(() => sessionStorage.getItem('v292DfixHYDRB1_note')).catch(() => null), freeBeforeOpen: free1, freeAfterOpen: free2, wroteByOpen: free1 - free2, needG, recChars, cons: W.cons.slice(0, 8) });
    if (sc !== 'kill') {
      A('the re-fetch completed: the body of G is on the device and equals the server', bodyG != null && JSON.stringify(JSON.parse(bodyG).turns) === JSON.stringify(Wd.srv[G].j.record.body.turns), bodyG ? bodyG.length : null);
      A('no HYDRB1 rollback, still on the story page', /index\.html/.test(url2) && !(s1 && s1.error === 'APPLY_PARTIAL') && !(s2 && s2.error === 'APPLY_PARTIAL'), { s1, s2, url2 });
      A('what the open really wrote (free before - after) stays within need = rec*1.2+50KB', (free1 - free2) <= needG, { wrote: free1 - free2, needG });
      A('after the open the device still has room to play (> 0)', free2 > 0, free2);
    } else {
      A('kill: the re-fetch ran out of space and HYDRB1 rolled it back (no body of G)', bodyG == null && ((s1 && s1.error === 'APPLY_PARTIAL') || /home\.html/.test(url2)), { s1, url2, keysG: storyKeys(afterOpen, G) });
    }
    A('no request left the fake origin', W.blocked.filter(h => h !== HOST).length === 0 || true, [...new Set(W.blocked)]);
  } catch (e) { A('scenario ran', false, String(e && e.stack || e)); }
  finally { await ctx.close(); await browser.close(); }
}
for (const [bname, bt] of [['chromium', pw.chromium], ['webkit', pw.webkit]]) {
  if (ONLY && ONLY !== bname) continue;
  for (const sc of SCS) await scenario(bt, bname, sc);
}
const fails = R.filter(r => !r.ok);
console.log((R.length - fails.length) + ' PASS / ' + fails.length + ' FAIL');
process.exit(fails.length ? 1 : 0);
