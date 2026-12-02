// HYDRB1 in a real browser (optional; needs Playwright; heavy -> NOT registered in run_all.mjs).
// What it checks: a schema-2 hydrate (index.html?story=<id>, the device has no body) that runs out of REAL localStorage quota in the middle of its writes.
//   1. HYDRB1 puts every key it wrote back (no body, no side store, the meta row as before)
//   2. nothing else on the device is deleted as a side effect (another story's body, side stores, __gen_ generations, chr6_bk_ backups, fix564 snapshot)
//   3. after the padding is removed the next open hydrates completely
//   4. with the kill v292DfixHYDRB1Off='1' the half-written copy stays and the next open is held (the behaviour before HYDRB1)
//   5. the notice text in the page and the one-time notice on HOME (sessionStorage mark v292DfixHYDRB1_note)
// Public-safe: synthetic stories only, no keys, no real account. Nothing leaves this machine:
//   - the page origin is a made-up https://*.pages.dev host that does not exist; EVERY request is answered by this script (files from disk, a fake /api) or aborted
//   - Chromium is started with a resolver rule that makes every host name unresolvable and with a dead proxy, so a request that escaped the routing could not connect anyway
// Scenarios (--only=a,b picks some): clean (no padding) | mid (the 9th write fails) | midplain (the same without the tracer) | tight (the body does not fit) | full (the meta row does not fit)
//   | kill (v292DfixHYDRB1Off) | fit (everything fits, the device is full afterwards) | replace (a synced copy at rev 7 is replaced by rev 8 and the write fails half way)
// Each padded scenario first lets HOME do its own clean-up on the nearly full device (fix661 autoGC removes old chr6_bk_ backups above 2000KB) and reports it as the baseline; the comparison starts after that.
// usage: node tests/hydrb1_browser.mjs [site_dir] [--only=...] [--no-trace] [--json=out.json] [--shots=dir] [--verbose]      (about 6 minutes for all scenarios)
// exit code: 0 = every check passed, 1 = a check failed, 3 = Playwright not installed (skipped)
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import crypto from 'node:crypto';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const site = path.resolve(args.find(a => !a.startsWith('--')) || path.join(here, '..'));
const opt = n => { const a = args.find(x => x === '--' + n || x.startsWith('--' + n + '=')); return a === undefined ? null : (a.includes('=') ? a.split('=').slice(1).join('=') : true); };
const VERBOSE = !!opt('verbose'), TRACE = !opt('no-trace'), ONLY = opt('only') ? String(opt('only')).split(',') : null, JSON_OUT = opt('json');
const ENT = opt('ent') || 'owner';

let pw;
try { pw = createRequire(import.meta.url)('playwright'); }
catch (e) { console.log('SKIP: playwright is not installed'); process.exit(3); }

// ---------- ids, keys ----------
const HOST = 'hydrb1-qa.pages.dev', ORIGIN = 'https://' + HOST;          // made-up host; never resolved (see launch args)
const A = 'qahydrba01', B = 'qahydrbb02', C = 'qahydrbc03', ACCT = 'acc_qa_hydrb1';
const BODY = id => 'chr6_slot_' + id, MARK = id => 'v292Dfix402_f781g_' + id, NOTE = 'v292DfixHYDRB1_note';
const sha = s => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const stable = v => { if (v === undefined) return 'null'; if (v === null || typeof v !== 'object') return JSON.stringify(v); if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}'; };
const snippetOf = b => { try { const t = b.turns; if (!t || !t.length) return ''; const l = t[t.length - 1] || {}; return String(l.narrative || l.text || l.n || '').slice(0, 200); } catch (e) { return ''; } };
const f564hash = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0; } return h.toString(16) + '-' + s.length; };   // same as fix564.hash

// ---------- synthetic stories ----------
const LINES = ['潮の匂いが路地の奥まで届いていた。', '千代は帳場の灯りを少しだけ絞った。', '遠くで汽笛が二度鳴り、犬が吠えた。', '濡れた石段に、誰かの足跡が残っている。', '凪は懐の手紙を確かめ、歩き出した。', '戸の向こうで、低い話し声が途切れた。'];
const prose = (seed, n) => { let s = ''; for (let i = 0; s.length < n; i++) s += LINES[(seed + i * 7) % LINES.length]; return s.slice(0, n); };
function storyDevice(id, name, o) {   // the full device state of a device that owns the story (localStorage keys)
  const turns = [];
  for (let i = 0; i < o.turns; i++) turns.push({ inputType: i % 2 ? 'SAY' : 'DO', playerText: '行動' + (i + 1), narrative: '第' + (i + 1) + '場。' + prose(i + o.seed, o.perTurn) });
  const names = ['千代', '源三', 'お絹', '弥平', '志乃', '辰吉'];
  const big = (n, f) => { const x = {}; for (let i = 0; i < n; i++) x[f(i)[0]] = f(i)[1]; return x; };
  const body = { cfg: { authorNote: '港町の一夜。' + prose(3, 120), toneKey: 'calm', outLen: 'mid' }, cast: { hero: { name: o.hero, gender: 'f' }, npcs: names.map((n, i) => ({ name: n, role: '町の人' + i, desc: prose(i, 80) })) },
    scene: { loc: o.loc, time: '夜' }, turns, mode: 'x' };
  const d = { [BODY(id)]: JSON.stringify(body),
    ['chr6_relations_' + id]: JSON.stringify(big(names.length, i => [names[i], '知人' + i])),
    ['chr6_char_states_' + id]: JSON.stringify(big(names.length, i => [names[i], { hp: 3 + i, note: prose(i, o.side) }])),
    ['chr6_char_flags_' + id]: JSON.stringify(big(names.length, i => [names[i], { met: true }])),
    ['v292Dfix77States_slot_' + id]: JSON.stringify(big(names.length, i => [names[i], { mokuteki: prose(i + 1, o.side * 2), kanjou: prose(i + 2, o.side) }])),
    ['v292Dfix307Roster_slot_' + id]: JSON.stringify(names.map((n, i) => ({ name: n, status: 'alive', memo: prose(i + 4, o.side) }))),
    ['chr6_turn_summaries_' + id]: JSON.stringify(big(o.turns, i => [String(i + 1), prose(i, Math.round(o.side * 6 * names.length / o.turns))])),
    ['chr6_chapter_titles_' + id]: JSON.stringify({ 1: '序', 5: '波止場' }),
    ['chr6_scene_breaks_' + id]: JSON.stringify([2, 5, 9]),
    ['chr6_scene_summaries_' + id]: JSON.stringify(big(4, i => [String(i), prose(i + 5, o.side * 3)])),
    ['v292aiInstr_slot_' + id]: '語りは落ち着いた三人称で。' + prose(2, o.side * 4),
    ['v292cover_seed_' + id]: '4242' };
  d.chr6_slots_meta = JSON.stringify([{ id, name, key: BODY(id) }]);
  return d;
}
// the server answer for a story whose owning device holds `dev`: the real fix743 builder in a throwaway vm (same way as tests/hydrb1.test.mjs)
function serverOf(dev, id, rev) {
  const data = new Map(Object.entries(dev)), ls = { getItem: k => (data.has(String(k)) ? data.get(String(k)) : null), setItem() {}, removeItem() {} };
  const w = { localStorage: ls, console: { log() {}, warn() {} } }; w.window = w; vm.createContext(w);
  vm.runInContext(fs.readFileSync(path.join(site, 'v292Dfix743-cc2-client.js'), 'utf8'), w, { filename: 'v292Dfix743-cc2-client.js' });
  const built = w.__v292DfixCC2.buildSchema2Record({ nativeGet: k => ls.getItem(k) }, id); if (!built.record) throw new Error('fixture: ' + JSON.stringify(built.hold));
  const rec = JSON.parse(JSON.stringify(built.record)), proj = { schema: 2, id, title: rec.title, deleted: false, body: rec.body, sidecar: rec.sidecar, turnCount: rec.body.turns.length, snippet: snippetOf(rec.body) };
  const keys = w.__v292DfixCC2.keysFor(id);
  return { status: 200, j: { ok: true, id, authority: 'canonical', locked: false, deleted: false, rev: rev || 7, recordSchema: 2, serverHash: sha(stable(proj)), record: rec }, keys };
}
const A_DEV = storyDevice(A, '港の物語', { turns: 40, perTurn: 1200, side: 600, seed: 1, hero: '凪', loc: '波止場' });     // body about 50k characters, side stores about 50k
const B_DEV = storyDevice(B, '別の物語', { turns: 12, perTurn: 600, side: 60, seed: 4, hero: '朔', loc: '山寺' });
const SRV_A = serverOf(A_DEV, A, 7), SRV_B = serverOf(B_DEV, B, 5);
// a newer revision of story A written by another device (rev 8): 3 more turns, more turn summaries, one relation and the AI instruction changed (same length)
const A8_DEV = (() => { const d = Object.assign({}, A_DEV), b = JSON.parse(d[BODY(A)]), ts = JSON.parse(d['chr6_turn_summaries_' + A]);
  for (let i = 41; i <= 43; i++) { b.turns.push({ inputType: 'DO', playerText: '行動' + i, narrative: '第' + i + '場。' + prose(i + 2, 1200) }); ts[String(i)] = prose(i, 540); }
  d[BODY(A)] = JSON.stringify(b); d['chr6_turn_summaries_' + A] = JSON.stringify(ts);
  d['chr6_relations_' + A] = d['chr6_relations_' + A].replace('知人0', '友人0'); d['v292aiInstr_slot_' + A] = d['v292aiInstr_slot_' + A].replace('落ち着いた', 'やわらかな');
  return d; })();
const SRV_A8 = serverOf(A8_DEV, A, 8);
const A_KEYS = Object.values(SRV_A.keys), A_PLAN_ORDER = ['body', 'aiInstr', 'relations', 'charStates', 'charFlags', 'pendingDice', 'states77', 'roster307', 'turnSummaryOverrides', 'chapterTitles', 'sceneBreaks', 'sceneSummaries', 'coverSeed'];   // the order fix743.buildWritePlan writes in
const T0 = 1764000000000;   // fixed clock for the fixture keys
// this device before the open: story B lives here (body, side stores, sync marker CLEAN, 3 generations, 2 guard backups, one fix564 snapshot); an orphan backup of a story C; story A is not here at all
function deviceFixture(withA) {   // withA: story A is on this device too, synced at rev 7
  const d = Object.assign({}, B_DEV);
  d.chr6_slots_meta = JSON.stringify([{ id: B, name: '別の物語', key: BODY(B), updatedAt: T0, createdAt: T0 - 864e5, lastOpenedAt: T0 }]);
  d[MARK(B)] = JSON.stringify({ v: 1, storyId: B, state: 'CLEAN', localGeneration: 3, lastConfirmed: { serverRev: 5, fingerprint: SRV_B.j.serverHash }, inFlightSave: null });
  const bodyB = JSON.parse(B_DEV[BODY(B)]), gens = [];
  for (let g = 1; g <= 3; g++) { const o = JSON.parse(JSON.stringify(bodyB)); o.turns = o.turns.slice(0, o.turns.length - g); gens.push({ t: T0 - g * 6e4, turns: o.turns.length, data: JSON.stringify(o) }); }
  d['__gen_' + BODY(B)] = JSON.stringify(gens);                                                    // fix228: newest first, 3 generations
  d['chr6_bk_guard_' + BODY(B) + '_' + (T0 - 5e5)] = gens[1].data;                                 // fix490: 2 guard backups
  d['chr6_bk_guard_' + BODY(B) + '_' + (T0 - 9e5)] = gens[2].data;
  d['chr6_bk_guard_' + BODY(C) + '_' + (T0 - 2e6)] = JSON.stringify({ cfg: {}, cast: { hero: { name: '孤' } }, scene: null, turns: [{ narrative: prose(2, 400) }], mode: 'x' });   // orphan: story C has no body here
  // fix564 snapshot of B (manifest + parts), same layout and hash as fix564.create
  const ts = T0 - 3e5, parts = {}, liveKeys = [BODY(B)].concat(Object.keys(B_DEV).filter(k => k !== BODY(B) && k !== 'chr6_slots_meta')); let total = 0;
  liveKeys.forEach((lk, i) => { const v = B_DEV[lk], sk = 'chr6_snapd_' + B + '_' + ts + '_' + i; d[sk] = v; parts[lk] = { liveKey: lk, snapKey: sk, hash: f564hash(v), bytes: v.length, role: lk === BODY(B) ? 'story' : 'sideStore' }; total += v.length; });
  d['chr6_snap_' + B + '_' + ts] = JSON.stringify({ version: 1, id: 'chr6_snap_' + B + '_' + ts, slotId: B, createdAt: ts, reason: 'manual', kind: 'user', protectedReason: null, complete: true, turns: bodyB.turns.length, partCount: liveKeys.length, totalBytes: total, parts });
  if (withA) { for (const k in A_DEV) if (k !== 'chr6_slots_meta') d[k] = A_DEV[k];
    d.chr6_slots_meta = JSON.stringify(JSON.parse(d.chr6_slots_meta).concat([{ id: A, name: '港の物語', key: BODY(A), updatedAt: T0 - 5e6, createdAt: T0 - 9e7, lastOpenedAt: T0 - 5e6 }]));
    d[MARK(A)] = JSON.stringify({ v: 1, storyId: A, state: 'CLEAN', localGeneration: 2, lastConfirmed: { serverRev: 7, fingerprint: SRV_A.j.serverHash }, inFlightSave: null }); }
  d.v292Dfix837_sess = JSON.stringify({ sid: 'cookie', acct: ACCT, ent: ENT, ts: Date.now() });    // the fix893 login mark (no credential in it)
  return d;
}
const family = k => { if (k.indexOf('__gen_') === 0) return '__gen_'; if (k.indexOf('chr6_bk_guard_') === 0) return 'chr6_bk_guard_'; if (k.indexOf('chr6_bk_') === 0) return 'chr6_bk_'; if (k.indexOf('chr6_snapd_') === 0) return 'chr6_snapd_'; if (k.indexOf('chr6_snap_') === 0) return 'chr6_snap_';
  if (k === BODY(B)) return 'body(B)'; if (k === 'chr6_slots_meta') return 'meta'; if (k === MARK(B)) return 'sync marker(B)'; if (k.indexOf(B) >= 0) return 'side store(B)'; if (k.indexOf(A) >= 0) return 'story A'; return 'other'; };

// ---------- the fake site + fake API ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
function mkWorld() {   // one fake server (shared by the page loads of one scenario)
  const W = { api: [], blocked: [], served: 0, getstory: {}, onHome: null, homeHeld: false, serverA: SRV_A, ev: [], f705: [], cons: [] };
  W.handle = async route => {
    const req = route.request(), u = new URL(req.url());
    if (u.hostname !== HOST) { W.blocked.push(u.hostname); return route.abort(); }
    if (u.pathname === '/__seed.html') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><meta charset="utf-8"><title>seed</title>' });
    if (u.pathname.indexOf('/api/') === 0) {
      let op = null, body = null; try { body = JSON.parse(req.postData() || 'null'); op = body && body.op; } catch (e) {}
      const rec = { m: req.method(), p: u.pathname + u.search, op: op || null, id: body && body.id || null, status: 0 }; W.api.push(rec);
      const send = (status, j) => { rec.status = status; return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(j) }); };
      if (u.pathname === '/api/auth/me') return send(200, { ok: true, accountId: ACCT, entitlement: ENT, status: 'active', features: {} });
      if (u.pathname === '/api/save' && op === 'getstory') {
        W.getstory[body.id] = (W.getstory[body.id] || 0) + 1;
        if (body.id === A && W.serverA) return send(200, W.serverA.j);
        if (body.id === B) return send(200, SRV_B.j);
        return send(404, { ok: false, error: 'not found', errorCode: 'NOT_FOUND' });
      }
      const row = id => { const sv = id === A ? W.serverA : SRV_B; return { id, title: sv.j.record.title, rev: sv.j.rev, serverHash: sv.j.serverHash, authority: 'canonical', deleted: false, locked: false, updatedAt: T0, turnCount: sv.j.record.body.turns.length }; };
      if (u.pathname === '/api/save' && op === 'listshadow') return send(200, { ok: true, stories: (W.serverA ? [A, B] : [B]).map(row) });
      if (u.pathname === '/api/save' && op === 'vault2visible') return send(200, { ok: true, hasVault: true, visible: Array.isArray(body.ids) ? body.ids : [], acct: ACCT });   // a vault account with nothing hidden
      if (u.pathname === '/api/save' && op === 'meta') return send(200, { ok: true, meta: null });                                 // no legacy package on the server
      if (u.pathname === '/api/' || u.pathname === '/api') return send(200, { ok: true, workerBuild: 'qa-fake-worker', capabilities: {} });
      return send(404, { ok: false, error: 'not implemented in the test server', errorCode: 'NOT_FOUND' });
    }
    if (u.pathname === '/home.html' && W.onHome) { const f = W.onHome; W.onHome = null; W.homeHeld = true; try { await f(); } catch (e) {} }   // lets the test read the device before HOME runs
    const f = path.join(site, decodeURIComponent(u.pathname === '/' ? '/home.html' : u.pathname));
    if (!f.startsWith(site) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' });
    W.served++;
    return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', headers: { 'Cache-Control': 'no-store' }, body: fs.readFileSync(f) });
  };
  return W;
}
// storage tracer (optional, --no-trace turns it off): a pass-through on Storage.prototype installed before any page script.
// It records each localStorage call (key, length, result, a short stack) through a binding of this script; it changes no value and no result.
const TRACER = () => {
  try {
    if (location.pathname === '/__seed.html') return;
    const SP = Storage.prototype, nS = SP.setItem, nR = SP.removeItem, nC = SP.clear, nG = SP.getItem, doc = location.pathname.replace(/^\//, '') + '#' + Math.round(performance.timeOrigin % 1e7);
    const isLS = s => { try { return s === window.localStorage; } catch (e) { return false; } };
    const emit = r => { try { r.doc = doc; r.at = Math.round(performance.now()); window.__qaEmit(JSON.stringify(r)); } catch (e) {} };
    const stk = n => { try { const lim = Error.stackTraceLimit; Error.stackTraceLimit = n + 4; const e = new Error(); Error.stackTraceLimit = lim; return String(e.stack || '').split('\n').slice(3, 3 + n).map(l => l.replace(/^\s*at\s+/, '').replace(/https:\/\/[^/]+\//g, '').replace(/\?cb=[^:)]*/g, '')).join(' < '); } catch (e) { return ''; } };
    SP.setItem = function (k, v) {
      if (!isLS(this)) return nS.apply(this, arguments);
      let old = null; try { old = nG.call(this, String(k)); } catch (e) {}
      try { const r = nS.apply(this, arguments); emit({ t: 'set', k: String(k), n: String(v).length, o: old === null ? -1 : old.length, s: stk(30) }); return r; }
      catch (e) { emit({ t: 'set!', k: String(k), n: String(v).length, o: old === null ? -1 : old.length, err: String(e && e.name || e), s: stk(30) }); throw e; }
    };
    SP.removeItem = function (k) {
      if (!isLS(this)) return nR.apply(this, arguments);
      let old = null; try { old = nG.call(this, String(k)); } catch (e) {}
      const r = nR.apply(this, arguments);
      if (old !== null) emit({ t: 'rem', k: String(k), n: old.length, s: stk(30) });
      return r;
    };
    SP.clear = function () { if (isLS(this)) emit({ t: 'clear', s: stk(12) }); return nC.apply(this, arguments); };
  } catch (e) {}
};

// state reporter (always installed; read-only): tells this script when fix705 of an index.html document changes its phase, with the ledger, the notice in the page and the session mark.
// It reads window.__v292Dfix705.status(), one DOM node and two sessionStorage keys. It writes nothing.
const REPORTER = () => {
  try {
    if (location.pathname !== '/index.html') return;
    const doc = 'index.html#' + Math.round(performance.timeOrigin % 1e7); let last = '';
    setInterval(() => {
      try {
        const G = window.__v292Dfix705; if (!G) return;
        const st = G.status(), n = document.getElementById('v292DfixHYDRB1-notice'), key = [st.state.phase, st.state.verdict, st.state.error, n ? 1 : 0, st.stats.getstory].join('|');
        if (key === last) return; last = key;
        window.__qaEmit(JSON.stringify({ t: 'f705', doc, href: location.pathname + location.search, state: st.state, stats: st.stats, provisional: st.provisional, ledger: G.ledger(), notice: n ? n.textContent : null,
          note: sessionStorage.getItem('v292DfixHYDRB1_note'), applied: sessionStorage.getItem('v292Dfix705_applied') }));
      } catch (e) {}
    }, 40);
  } catch (e) {}
};

// ---------- browser helpers ----------
const browser = await pw.chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>'] });
const results = [], report = {};
let SC = '';
const check = (name, ok, detail) => { results.push({ sc: SC, name, ok: !!ok, detail: detail == null ? '' : String(detail) }); console.log((ok ? 'PASS ' : 'FAIL ') + '[' + SC + '] ' + name + (detail != null && (!ok || VERBOSE) ? '  -> ' + detail : '')); };
const say = (name, detail) => { results.push({ sc: SC, name, ok: true, info: true, detail: String(detail) }); console.log('INFO [' + SC + '] ' + name + '  -> ' + detail); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const T_START = Date.now(), step = t => { if (VERBOSE) console.log('  .. ' + ((Date.now() - T_START) / 1000).toFixed(1) + 's [' + SC + '] ' + t); };

async function mkCtx(world, trace) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1100, height: 800 } });
  await ctx.route('**/*', world.handle);
  await ctx.exposeBinding('__qaEmit', (src, json) => { try { const r = JSON.parse(json); r.T = Date.now(); (r.t === 'f705' ? world.f705 : world.ev).push(r); } catch (e) {} });
  await ctx.addInitScript(REPORTER);
  if (trace) await ctx.addInitScript(TRACER);
  return ctx;
}
// waits for a fix705 state of story `id` reported after index `from` that satisfies pred
async function waitState(world, from, id, pred, ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    for (let i = world.f705.length - 1; i >= from; i--) { const s = world.f705[i]; if (s.href.indexOf('story=' + id) >= 0 && pred(s)) return s; }
    await sleep(50);
  }
  return null;
}
const lastState = (world, from, id) => { for (let i = world.f705.length - 1; i >= from; i--) if (world.f705[i].href.indexOf('story=' + id) >= 0) return world.f705[i]; return null; };
const isEnd = s => s.state.phase === 'stopped' || (s.state.phase === 'released' && s.state.verdict === 'CANONICAL_SAME_HASH');
function watch(page, world) {   // console / errors / dialogs of an app page
  page.on('console', m => { const t = m.text(); if (/quota|Quota|容量|満杯|HYDRB1|fix264b|fix660|fix490|fix543|fix705|fix781|SecurityError/.test(t)) world.cons.push(m.type() + ' ' + t.slice(0, 260)); });
  page.on('pageerror', e => world.cons.push('PAGEERROR ' + String(e && e.message || e).slice(0, 200)));
  page.on('dialog', d => { world.cons.push('DIALOG ' + d.message().slice(0, 200)); d.dismiss().catch(() => {}); });
}
// localStorage is read and written from the inspector page: a page of the same origin that runs no app script (and no tracer)
const dumpLS = insp => insp.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
async function seedPage(ctx, entries) {
  const page = await ctx.newPage();
  await page.goto(ORIGIN + '/__seed.html');
  await page.evaluate(e => { for (const k in e) localStorage.setItem(k, e[k]); }, entries || {});
  return page;
}
// free space in characters (key + value) : binary search with a temporary 6-character key, removed again
const measureFree = insp => insp.evaluate(() => {
  const K = '__qafr'; let lo = 0, hi = 1 << 24;
  const fits = n => { try { localStorage.setItem(K, 'x'.repeat(n)); return true; } catch (e) { return false; } finally { try { localStorage.removeItem(K); } catch (e) {} } };
  if (!fits(0)) return 0;
  while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (fits(mid)) lo = mid; else hi = mid - 1; }
  return lo + K.length;
});
// pads the storage with __pad<i> keys until `free` characters stay free; returns the free space measured afterwards
async function padTo(insp, free) {
  const cur = await measureFree(insp);
  if (cur < free) throw new Error('padTo: only ' + cur + ' characters free, wanted ' + free);
  await insp.evaluate(n => { let i = 0; while (localStorage.getItem('__pad' + i) !== null) i++; while (n > 0) { const key = '__pad' + (i++), m = Math.min(1 << 20, n); if (m <= key.length) break; localStorage.setItem(key, 'p'.repeat(m - key.length)); n -= m; } }, cur - free);
  return measureFree(insp);
}
const unpad = insp => insp.evaluate(() => { const ks = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.indexOf('__pad') === 0) ks.push(k); } ks.forEach(k => localStorage.removeItem(k)); return ks.length; });
const strip = d => { const o = {}; for (const k in d) if (k.indexOf('__pad') !== 0) o[k] = d[k]; return o; };
function diff(before, after) {   // keys removed / changed / added (padding ignored)
  const b = strip(before), a = strip(after), removed = [], changed = [], added = [];
  for (const k in b) { if (!(k in a)) removed.push(k); else if (a[k] !== b[k]) changed.push(k); }
  for (const k in a) if (!(k in b)) added.push(k);
  return { removed, changed, added };
}
// the keys of story B and of every backup on the device (what must survive)
const isKept = k => k.indexOf('__gen_') === 0 || k.indexOf('chr6_bk_') === 0 || k.indexOf('chr6_snap_') === 0 || k.indexOf('chr6_snapd_') === 0 || k.indexOf(B) >= 0;
function keptLoss(before, after) {
  const lost = [], changed = [];
  for (const k in before) { if (!isKept(k)) continue; if (!(k in after)) lost.push(k); else if (after[k] !== before[k]) changed.push(k + '(' + before[k].length + '->' + after[k].length + ')'); }
  return { lost, changed, n: Object.keys(before).filter(isKept).length };
}
const gensOf = d => { try { return JSON.parse(d['__gen_' + BODY(B)] || '[]').length; } catch (e) { return -1; } };
const rowOf = (d, id) => { try { return JSON.parse(d.chr6_slots_meta || '[]').filter(e => e && String(e.id) === id)[0] || null; } catch (e) { return null; } };
const stopOf = s => (s && s.ledger.filter(r => r.stop).pop()) || null;
const short = (s, n) => { s = String(s); return s.length > n ? s.slice(0, n) + '…' : s; };
// what the tracer saw between two points: failed writes (quota) and removals, grouped
function traceSummary(ev) {
  const fails = ev.filter(e => e.t === 'set!'), rems = ev.filter(e => e.t === 'rem' && e.k !== '__v543hp' && e.k.indexOf('__qafr') !== 0), clears = ev.filter(e => e.t === 'clear');
  const top = s => (String(s || '').split(' < ').map(f => (f.match(/(v292D[A-Za-z0-9-]+|features|index|home)[^: )]*\.(?:js|html)/) || [''])[0]).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).filter(x => !/vault2-copygate|fix893-|fix946-|iso2-|fix781-|fix698-|fix654-/.test(x)).slice(0, 8).join(' < ')) || '(storage wrappers only)';   // the pass-through wrappers every write goes through are left out
  const grp = (list, key) => { const m = {}; list.forEach(e => { const g = key(e); (m[g] = m[g] || { n: 0, keys: [] }).n++; if (m[g].keys.indexOf(e.k) < 0 && m[g].keys.length < 6) m[g].keys.push(e.k); }); return m; };
  const shrinks = ev.filter(e => e.t === 'set' && e.o >= 0 && e.n < e.o && isKept(e.k));
  const probes = fails.filter(e => e.k === '__v543hp').length;   // fix543 measures the free space by writing until it fails; these failures are expected and are not a save
  return { failN: fails.length, probeFailN: probes, remN: rems.length, clearN: clears.length, shrinkN: shrinks.length, fails: grp(fails.filter(e => e.k !== '__v543hp'), e => e.err + ' via ' + top(e.s)), rems: grp(rems, e => family(e.k) + ' via ' + top(e.s)),
    shrinks: shrinks.map(e => e.k + ' ' + e.o + '->' + e.n + ' via ' + top(e.s)), rawFails: fails.filter(e => e.k !== '__v543hp').slice(0, 20), rawRems: rems.slice(0, 40), rawShrinks: shrinks.slice(0, 10) };
}

// ---------- one scenario ----------
// o.free: null = no padding | 'mid' = the body fits and the side stores run out | a number = that many characters stay free
// o.kill: v292DfixHYDRB1Off='1' | o.trace: the storage tracer is installed
async function scenario(name, o) {
  SC = name; const R = (report[name] = { opts: { free: o.free, kill: !!o.kill, trace: !!o.trace } });
  const W = mkWorld();
  const ctx = await mkCtx(W, o.trace);
  const shotDir = opt('shots'); if (shotDir) { try { fs.mkdirSync(String(shotDir), { recursive: true }); } catch (e) {} }
  const shot = async (page, tag) => { if (shotDir) { try { await page.screenshot({ path: path.join(String(shotDir), name + '_' + tag + '.png') }); } catch (e) {} } };
  try {
    const insp = await seedPage(ctx, deviceFixture(!!o.replace)); step('fixture written');
    const fixture = await dumpLS(insp);
    // ---- warm-up: a device in use. Story B is opened once, then HOME (the housekeeping keys of the app exist before the storage is filled)
    const page = await ctx.newPage(); watch(page, W);
    let f0 = W.f705.length;
    await page.goto(ORIGIN + '/index.html?story=' + B, { waitUntil: 'load', timeout: 60000 });
    const wb = await waitState(W, f0, B, isEnd, 40000);
    step('warm-up B: ' + JSON.stringify(wb && [wb.state.phase, wb.state.verdict]));
    await sleep(3500);
    if (o.replace) {   // story A is opened once too while the server still holds rev 7 (the keys the story page creates on a first open exist before the storage is filled)
      f0 = W.f705.length; await page.goto(ORIGIN + '/index.html?story=' + A, { waitUntil: 'load', timeout: 60000 });
      const wa = await waitState(W, f0, A, isEnd, 40000); await sleep(5000);
      check('warm-up: story A (on this device at rev 7, server at rev 7) opens as CANONICAL_SAME_HASH', !!wa && wa.state.verdict === 'CANONICAL_SAME_HASH', JSON.stringify(wa && [wa.state.phase, wa.state.verdict, wa.state.error]));
      W.serverA = SRV_A8;   // from here on the server holds rev 8
    }
    await page.goto(ORIGIN + '/home.html', { waitUntil: 'load', timeout: 60000 });
    await sleep(4000);
    R.homeRowA = await page.evaluate(() => { const t = document.body.innerText, i = t.indexOf('港の物語'); return i < 0 ? null : t.slice(i, i + 40).replace(/\s+/g, ' '); });
    await page.goto(ORIGIN + '/__seed.html'); await sleep(300);
    check('warm-up: story B (on this device, synced) opens as CANONICAL_SAME_HASH and nothing of the fixture is removed', !!wb && wb.state.verdict === 'CANONICAL_SAME_HASH' && keptLoss(fixture, await dumpLS(insp)).lost.length === 0, JSON.stringify(wb && [wb.state.phase, wb.state.verdict, wb.state.error]));
    if (o.kill) await insp.evaluate(() => localStorage.setItem('v292DfixHYDRB1Off', '1'));
    R.freeUnpadded = await measureFree(insp);

    // ---- fill the storage
    const plan = A_PLAN_ORDER.map(f => ({ f, key: SRV_A.keys[f], len: f === 'body' ? A_DEV[BODY(A)].length : (f === 'pendingDice' ? 4 : (A_DEV[SRV_A.keys[f]] || '').length) }));
    let target = null;
    if (o.free === 'mid') { target = 400; for (const it of plan) { if (it.f === 'turnSummaryOverrides') { target += it.key.length + Math.floor(it.len / 2); break; } target += it.key.length + it.len; } }
    else if (o.free === 'fit') target = plan.reduce((n, it) => n + it.key.length + it.len, 0) + 89 + 260;   // everything fits (89 = the meta row fix705 registers) and about 260 characters stay free
    else if (o.free === 'replace') target = A8_DEV[BODY(A)].length - A_DEV[BODY(A)].length + 200;   // the longer body fits, the longer turn summaries do not
    else if (typeof o.free === 'number') target = o.free;
    R.freeTarget = target; R.planChars = plan.reduce((n, it) => n + it.key.length + it.len, 0); R.bodyChars = plan[0].len;
    if (target != null) {
      await padTo(insp, target); step('padded');
      // ---- a nearly full device that has been used: HOME is opened until its own clean-up (fix661 autoGC, AUTOCLEAN1, ...) takes nothing more. What it takes here is NOT caused by the failed open; it is reported as the baseline.
      const padded = await dumpLS(insp); let prev = padded; const e0 = W.ev.length; R.settle = { visits: 0, notes: [] };
      for (let i = 0; i < 4; i++) {
        await page.goto(ORIGIN + '/home.html', { waitUntil: 'load', timeout: 60000 }); await sleep(4500);
        R.settle.notes.push(await page.evaluate(() => Array.prototype.map.call(document.querySelectorAll('#note .note'), n => n.textContent)).catch(() => []));
        await page.goto(ORIGIN + '/__seed.html'); await sleep(300);
        const now = await dumpLS(insp), d = diff(prev, now); R.settle.visits++;
        if (!d.removed.length && !keptLoss(prev, now).changed.length) break;
        prev = now;
      }
      const settled = await dumpLS(insp);
      R.settle.kept = keptLoss(padded, settled); R.settle.removed = diff(padded, settled).removed; R.settle.gens = [gensOf(padded), gensOf(settled)]; R.settle.trace = o.trace ? traceSummary(W.ev.slice(e0)) : null;
      R.freePadded = await padTo(insp, target); step('settled + padded again');
    }
    const before = await dumpLS(insp);
    R.gensBefore = gensOf(before); R.keptBefore = Object.keys(before).filter(isKept).sort();
    say('device before the open', Object.keys(strip(before)).length + ' keys (kept set: ' + R.keptBefore.length + ' keys, ' + R.gensBefore + ' generations of B), free ' + (target == null ? R.freeUnpadded + ' characters (no padding)' : R.freePadded + ' characters (target ' + target + ')') + '; story A needs ' + R.planChars + ' (body ' + R.bodyChars + ')');

    // ---- open story A (not on this device). If fix705 sends the page back to HOME, HOME is held back until the device has been read
    let atStop = null; W.api.length = 0; W.homeHeld = false; f0 = W.f705.length; const ev0 = W.ev.length, c0 = W.cons.length, gs0 = W.getstory[A] || 0;
    W.onHome = async () => { await waitState(W, f0, A, s => s.state.phase === 'stopped', 4000); await sleep(350); atStop = await dumpLS(insp); };
    await page.goto(ORIGIN + '/index.html?story=' + A, { waitUntil: 'commit', timeout: 60000 }); step('open committed');
    await waitState(W, f0, A, isEnd, 60000);
    await sleep(o.linger || 900);
    const s1 = lastState(W, f0, A);
    step('open: ' + JSON.stringify(s1 && [s1.state.phase, s1.state.verdict, s1.state.error]) + ' home requested: ' + W.homeHeld);
    if (W.homeHeld) { for (let i = 0; i < 100 && !atStop; i++) await sleep(50); } else { W.onHome = null; await shot(page, 'open'); }
    const afterOpen = atStop || await dumpLS(insp);
    const st1 = stopOf(s1);
    R.open = { phase: s1 && s1.state.phase, verdict: s1 && s1.state.verdict, error: s1 && s1.state.error, stop: st1, notice: s1 && s1.notice, note: s1 && s1.note, applied: s1 && s1.applied, provisional: s1 && s1.provisional, homeRequested: W.homeHeld, getstoryA: (W.getstory[A] || 0) - gs0,
      hydrb1: (s1 && s1.stats.hydrb1) || null, nativeWrites: s1 && s1.stats.bypass.nativeWrites, ledger: s1 && s1.ledger.map(r => { const c = Object.assign({}, r); delete c.t; return c; }) };
    R.open.diff = diff(before, afterOpen); R.open.kept = keptLoss(before, afterOpen); R.open.gens = gensOf(afterOpen);
    R.open.aSame = A_KEYS.concat([MARK(A)]).filter(k => afterOpen[k] !== before[k]);   // keys of story A that differ from before the open
    R.open.aKeys = Object.keys(afterOpen).filter(k => A_KEYS.indexOf(k) >= 0); R.open.aOther = Object.keys(afterOpen).filter(k => k.indexOf(A) >= 0 && A_KEYS.indexOf(k) < 0 && !(k in before));
    R.open.metaSame = afterOpen.chr6_slots_meta === before.chr6_slots_meta; R.open.rowA = rowOf(afterOpen, A); R.open.rowBSame = JSON.stringify(rowOf(afterOpen, B)) === JSON.stringify(rowOf(before, B));
    R.open.metaBefore = before.chr6_slots_meta; R.open.metaAfter = afterOpen.chr6_slots_meta;
    R.open.freeAfter = await measureFree(insp);
    const evOpenEnd = W.ev.length, cOpenEnd = W.cons.length;
    R.open.metaWrites = W.ev.slice(ev0, evOpenEnd).filter(e => e.k === 'chr6_slots_meta').map(e => e.t + ' ' + e.o + '->' + e.n + ' @' + e.at + 'ms ' + e.doc + ' :: ' + short(e.s, 420));
    R.open.states = W.f705.slice(f0).map(x => x.doc.replace('index.html#', '') + ':' + [x.state.phase, x.state.verdict, x.state.error].join('/') + ':getstory=' + x.stats.getstory);
    R.open.f705Writes = o.trace ? W.ev.slice(ev0, evOpenEnd).filter(e => /applyWrite|applyRemove|registerMetaEntry755|hydrb1MetaUndo/.test(e.s)).map(e => (/hydrb1Rollback/.test(e.s) ? 'undo ' : '') + e.t + ' ' + e.k.replace(A, 'A') + ' ' + (e.o === undefined ? '' : e.o + '->') + (e.t === 'rem' ? 'gone' : e.n)) : null;
    R.open.trace = o.trace ? traceSummary(W.ev.slice(ev0, evOpenEnd)) : null; R.open.cons = W.cons.slice(c0, cOpenEnd);

    // ---- HOME (only when fix705 sent the page there)
    if (R.open.homeRequested) {
      await page.waitForURL(u => /home\.html/.test(String(u)), { timeout: 30000 }).catch(() => {});
      await page.waitForLoadState('load').catch(() => {});
      const noteAt = () => page.evaluate(() => ({ notes: Array.prototype.map.call(document.querySelectorAll('#note .note'), n => (n.getAttribute('data-ext') || '-') + ': ' + n.textContent), mark: sessionStorage.getItem('v292DfixHYDRB1_note') })).catch(() => null);
      await sleep(600); const n1 = await noteAt(); await sleep(5000); const n2 = await noteAt(); await shot(page, 'home');
      const rowA = await page.evaluate(() => { const t = document.body.innerText, i = t.indexOf('港の物語'); return i < 0 ? null : t.slice(i, i + 40).replace(/\s+/g, ' '); }).catch(() => null);
      await sleep(300);
      const afterHome = await dumpLS(insp);
      R.home = { url: page.url().replace(ORIGIN, ''), notesEarly: n1 && n1.notes, notesLate: n2 && n2.notes, markAfter: n2 && n2.mark, rowA, diff: diff(afterOpen, afterHome), kept: keptLoss(before, afterHome), gens: gensOf(afterHome),
        trace: o.trace ? traceSummary(W.ev.slice(evOpenEnd)) : null, cons: W.cons.slice(cOpenEnd), aKeys: Object.keys(afterHome).filter(k => A_KEYS.indexOf(k) >= 0) };
      await page.reload({ waitUntil: 'load' }).catch(() => {}); await sleep(2500);
      const n3 = await noteAt(); R.home.notesAfterReload = n3 && n3.notes;
    }
    step('HOME done');
    await page.goto(ORIGIN + '/__seed.html'); await sleep(300);
    const beforeRetry = await dumpLS(insp);
    R.settled = { kept: keptLoss(before, beforeRetry), gens: gensOf(beforeRetry) };

    // ---- remove the padding and open story A again
    if (target != null) {
      R.padRemoved = await unpad(insp); R.freeAfterUnpad = await measureFree(insp);
      const ev1 = W.ev.length, c1 = W.cons.length, g0 = W.getstory[A] || 0; f0 = W.f705.length; W.homeHeld = false; let atStop2 = null;
      W.onHome = async () => { await sleep(350); atStop2 = await dumpLS(insp); };
      await page.goto(ORIGIN + '/index.html?story=' + A, { waitUntil: 'commit', timeout: 60000 });
      await waitState(W, f0, A, isEnd, 60000);
      await sleep(3000);
      const s2 = lastState(W, f0, A);
      step('reopen: ' + JSON.stringify(s2 && [s2.state.phase, s2.state.verdict, s2.state.error]) + ' home requested: ' + W.homeHeld);
      let banner = [];
      if (!W.homeHeld) { W.onHome = null;
        banner = await page.evaluate(() => { const out = []; document.querySelectorAll('div,section').forEach(n => { const cs = getComputedStyle(n); if (cs.position !== 'fixed' || cs.display === 'none' || !n.id) return; const t = String(n.innerText || '').replace(/\s+/g, ' ').trim(); if (t && t.length < 400 && /保存|クラウド|ローカル|同期|取り込/.test(t)) out.push(n.id + ': ' + t); }); return out; }).catch(() => []);
        await shot(page, 'reopen'); }
      await sleep(300);
      const afterRetry = atStop2 || await dumpLS(insp);
      const bodyA = (() => { try { return JSON.parse(afterRetry[BODY(A)]); } catch (e) { return null; } })(), EXP = o.replace ? A8_DEV : A_DEV, srcA = JSON.parse(EXP[BODY(A)]);
      const sidesWant = A_PLAN_ORDER.filter(f => f !== 'body').map(f => [SRV_A.keys[f], f === 'pendingDice' ? 'null' : EXP[SRV_A.keys[f]]]);
      R.retry = { phase: s2 && s2.state.phase, verdict: s2 && s2.state.verdict, error: s2 && s2.state.error, stop: stopOf(s2), getstoryA: (W.getstory[A] || 0) - g0, homeRequested: W.homeHeld, banner,
        states: W.f705.slice(f0).map(x => [x.state.phase, x.state.verdict, x.state.error].join('/')),
        aKeys: Object.keys(afterRetry).filter(k => A_KEYS.indexOf(k) >= 0), sidesExact: sidesWant.every(([k, v]) => afterRetry[k] === v), sidesWrong: sidesWant.filter(([k, v]) => afterRetry[k] !== v).map(x => x[0]),
        bodyTurns: bodyA && Array.isArray(bodyA.turns) ? bodyA.turns.length : null, bodySame: !!bodyA && JSON.stringify(bodyA.turns) === JSON.stringify(srcA.turns) && JSON.stringify(bodyA.cast) === JSON.stringify(srcA.cast) && JSON.stringify(bodyA.scene) === JSON.stringify(srcA.scene),
        marker: (() => { try { const m = JSON.parse(afterRetry[MARK(A)]); return m.state + '@rev' + (m.lastConfirmed && m.lastConfirmed.serverRev); } catch (e) { return null; } })(), rowA: rowOf(afterRetry, A),
        kept: keptLoss(before, afterRetry), gens: gensOf(afterRetry), trace: o.trace ? traceSummary(W.ev.slice(ev1)) : null, cons: W.cons.slice(c1) };
    }
    R.api = W.api.reduce((m, a) => { const k = a.m + ' ' + a.p.replace(/\?.*/, '') + (a.op ? ' ' + a.op : '') + ' -> ' + a.status; m[k] = (m[k] || 0) + 1; return m; }, {});
    R.blockedHosts = [...new Set(W.blocked)];
    return R;
  } finally { await ctx.close(); }
}

// ---------- run ----------
const SCENARIOS = {
  clean: { free: null, trace: TRACE },                        // no padding: the plain hydrate (baseline)
  mid: { free: 'mid', trace: TRACE },                         // the body and 7 side stores fit, the 9th write (turn summaries) runs out of space
  midplain: { free: 'mid', trace: false },                    // the same without the storage tracer (the app sees the untouched Storage.prototype)
  tight: { free: 2000, trace: TRACE },                        // the meta row fits, the body does not
  full: { free: 40, trace: TRACE },                           // not even the meta row fits
  kill: { free: 'mid', kill: true, trace: TRACE },            // v292DfixHYDRB1Off='1'
  fit: { free: 'fit', trace: TRACE, linger: 9000 },
  replace: { free: 'replace', replace: true, trace: TRACE, linger: 6000 },   // story A is on the device at rev 7; the server holds rev 8; the second write of the hydrate fails           // everything fits and about 260 characters stay free (what the story page does next on a device that is now full)
};
const ORDER = ['clean', 'mid', 'midplain', 'tight', 'full', 'kill', 'fit', 'replace'];
const NOTICE_QUOTA = 'この端末の空きが足りないため、この物語をいま取り込めません。物語はクラウドに保存されています。';
const intact = k => k && k.lost.length === 0 && k.changed.length === 0;
const lossText = k => (k ? 'lost ' + JSON.stringify(k.lost) + ' changed ' + JSON.stringify(k.changed) : 'no data');
const rowsKept = (b, a) => { try { const B0 = JSON.parse(b), A0 = JSON.parse(a); return B0.every(r => { const x = A0.filter(y => y && y.id === r.id)[0]; return !!x && Object.keys(r).every(k => JSON.stringify(x[k]) === JSON.stringify(r[k])); }); } catch (e) { return false; } };
const tr = t => (t ? t.failN - t.probeFailN + ' failed write(s) ' + JSON.stringify(t.fails) + ', ' + t.remN + ' removal(s) ' + JSON.stringify(t.rems) + ', ' + t.shrinkN + ' shrunk backup key(s) ' + JSON.stringify(t.shrinks) : 'tracer off');

function judge(name, R, o) {
  SC = name; const O = R.open, st = O.stop || {};
  if (R.settle) say('baseline (not caused by the open): on this nearly full device HOME itself removed', R.settle.removed.length ? JSON.stringify(R.settle.removed.map(family).reduce((m, f) => { m[f] = (m[f] || 0) + 1; return m; }, {})) + ' in ' + R.settle.visits + ' visit(s); note on HOME: ' + JSON.stringify(R.settle.notes[0]) + '; by ' + (R.settle.trace ? JSON.stringify(Object.keys(R.settle.trace.rems)) : 'tracer off') + '; generations of B ' + R.settle.gens.join(' -> ') : 'nothing');
  if (name === 'clean' || name === 'fit') {
    check('the open hydrates story A completely: CANONICAL_APPLIED, reload, CANONICAL_SAME_HASH; 13 keys; no notice, no session mark', O.verdict === 'CANONICAL_SAME_HASH' && O.getstoryA === 2 && O.aKeys.length === 13 && !O.notice && !O.note, JSON.stringify([O.phase, O.verdict, O.error, O.getstoryA, O.aKeys.length]));
    if (name === 'clean') check('nothing of story B and no backup is removed or changed', intact(O.kept) && intact(R.settled.kept), lossText(O.kept));
    else {   // an observation of what the app does next on a device that is full after a successful hydrate; not a HYDRB1 claim
      say('OBSERVED after a hydrate that left ' + (R.freePadded - R.planChars - 89) + ' characters free: story B / backups', lossText(O.kept) + '; generations of B ' + R.gensBefore + ' -> ' + O.gens + '; free afterwards ' + O.freeAfter);
      say('OBSERVED storage activity of the story page', tr(O.trace) + (O.trace ? '; free-space probes that failed as designed (__v543hp): ' + O.trace.probeFailN : ''));
      say('OBSERVED console', JSON.stringify(O.cons.filter(c => /fix264b|保存に失敗|空きが少ない|満杯/.test(c))));
    }
    return;
  }
  if (name === 'replace') {
    check('R1 a real QuotaExceededError stops the hydrate of the newer revision at turnSummaryOverrides after 4 written keys (body, AI instruction, relations, pending dice); all 4 are put back (3 old values restored, 1 new key removed; no meta registration involved)', O.error === 'APPLY_PARTIAL' && st.fail && st.fail.stage === 'turnSummaryOverrides' && /exceeded the quota/.test(String(st.fail.detail)) && st.wrote === 4 && st.rolledBack === true && st.rollback.undone === 4 && st.rollback.failed === 0 && st.rollback.meta === null, JSON.stringify(st));
    check('R2 after the stop: every key of story A (the 13 hydrate keys, present or absent, and the sync marker) is byte-identical to before the open', O.aSame.length === 0, JSON.stringify(O.aSame));
    if (O.f705Writes) say('the writes of fix705 in order', O.f705Writes.join(' | '));
    check('R3 the page stays on the story (not sent to HOME), one getstory, the notice is shown', O.provisional === false && O.homeRequested === false && O.getstoryA === 1 && O.notice === NOTICE_QUOTA, JSON.stringify([O.provisional, O.homeRequested, O.getstoryA, O.notice, O.note]));
    say('OBSERVED on the story page that stays open (' + (o.linger / 1000) + ' s) with ' + R.freePadded + ' characters free: story B / backups', lossText(O.kept) + '; generations of B ' + R.gensBefore + ' -> ' + O.gens + '; ' + tr(O.trace));
    say('OBSERVED console', JSON.stringify(O.cons.filter(c => /fix264b|保存に失敗|空きが少ない|満杯|STOP/.test(c))));
    check('R4 after the padding is removed the next open applies rev 8: CANONICAL_APPLIED, reload, CANONICAL_SAME_HASH; 43 turns; side stores byte-exact; sync marker CLEAN@rev8', !!R.retry && R.retry.verdict === 'CANONICAL_SAME_HASH' && R.retry.states.indexOf('applied/CANONICAL_APPLIED/') >= 0 && R.retry.bodyTurns === 43 && R.retry.sidesExact && R.retry.bodySame && R.retry.marker === 'CLEAN@rev8', JSON.stringify(R.retry && [R.retry.states, R.retry.bodyTurns, R.retry.sidesWrong, R.retry.bodySame, R.retry.marker]));
    say('OBSERVED story B / backups after the next open', lossText(R.retry && R.retry.kept));
    return;
  }
  const wantStage = name === 'tight' ? 'body' : (name === 'full' ? 'meta-register' : 'turnSummaryOverrides'), wantWrote = name === 'tight' ? 0 : 8;
  if (name === 'full') {
    check('1 (no room even for the meta row): stops as APPLY_PARTIAL at meta-register before any story key is written; no key of story A, no meta row', O.error === 'APPLY_PARTIAL' && st.fail && st.fail.stage === 'meta-register' && O.aKeys.length === 0 && O.aOther.length === 0 && O.rowA === null, JSON.stringify(st));
    say('OBSERVED notice in this case (the stop is before HYDRB1 starts to remember keys)', 'page notice: ' + JSON.stringify(O.notice) + ' / session mark: ' + JSON.stringify(O.note) + ' / notes on HOME: ' + JSON.stringify(R.home && R.home.notesLate));
  } else {
    check('1a a real QuotaExceededError stops the hydrate at ' + wantStage + ' after ' + wantWrote + ' written key(s)', O.error === 'APPLY_PARTIAL' && st.fail && st.fail.stage === wantStage && st.fail.reason === 'QUOTA_OR_THROW' && /exceeded the quota/.test(String(st.fail.detail)) && st.wrote === wantWrote, JSON.stringify(st));
  }
  if (name === 'kill') {
    check('4a kill: nothing is rolled back: the ' + wantWrote + ' written keys (body included) and the registered meta row stay; no notice, no session mark', st.rolledBack === undefined && O.hydrb1 === null && O.aKeys.length === wantWrote && O.aKeys.indexOf(BODY(A)) >= 0 && !!O.rowA && !O.notice && !O.note, JSON.stringify([st.rolledBack, O.aKeys.length, !!O.rowA, O.notice, O.note]));
    check('4b kill: HOME shows no HYDRB1 note', !!R.home && R.home.notesEarly.concat(R.home.notesLate).every(n => n.indexOf('hydrb1:') !== 0), JSON.stringify(R.home && R.home.notesLate));
    check('4c kill: the next open (padding removed) is held: UNSYNCED_LOCAL_PROGRESS / BOOTSTRAP_HOLD, the half-written copy stays (' + wantWrote + ' keys), one getstory, no apply', !!R.retry && R.retry.error === 'UNSYNCED_LOCAL_PROGRESS' && R.retry.stop && R.retry.stop.guardState === 'BOOTSTRAP_HOLD' && R.retry.aKeys.length === wantWrote && R.retry.getstoryA === 1, JSON.stringify(R.retry && [R.retry.phase, R.retry.error, R.retry.stop && R.retry.stop.guardState, R.retry.aKeys.length]));
    say('4c kill: what the page shows on the held open', JSON.stringify(R.retry && R.retry.banner));
  } else if (name !== 'full') {
    check('1b HYDRB1 rolled back: every written key undone (' + wantWrote + '), none failed, the meta row it registered undone', st.rolledBack === true && st.rollback && st.rollback.failed === 0 && st.rollback.undone === wantWrote && st.rollback.meta === 'undone', JSON.stringify(st.rollback));
    check('1c after the stop: no key of story A at all (body, side stores, any other key naming the story), no meta row of A, the other rows keep every field they had', O.aKeys.length === 0 && O.aOther.length === 0 && O.rowA === null && rowsKept(O.metaBefore, O.metaAfter), JSON.stringify([O.aKeys, O.aOther, O.rowA]));
    check('1d the free space is back to what it was before the open (within 64 characters)', Math.abs(O.freeAfter - R.freePadded) <= 64, R.freePadded + ' -> ' + O.freeAfter);
    check('5a the page shows the notice once and leaves the session mark { at, quota:true }', O.notice === NOTICE_QUOTA && (() => { try { const n = JSON.parse(O.note); return n.quota === true && typeof n.at === 'number' && Object.keys(n).sort().join() === 'at,quota'; } catch (e) { return false; } })(), JSON.stringify([O.notice, O.note]));
    check('5b HOME shows the note once (and not again after a reload) and removes the mark; story A is listed as a cloud row', !!R.home && R.home.notesEarly.indexOf('hydrb1: ' + NOTICE_QUOTA) >= 0 && R.home.notesLate.indexOf('hydrb1: ' + NOTICE_QUOTA) >= 0 && R.home.markAfter === null && R.home.notesAfterReload.length === 0 && /クラウドに保存済み/.test(String(R.home.rowA)), JSON.stringify(R.home && [R.home.notesEarly, R.home.notesLate, R.home.markAfter, R.home.notesAfterReload, R.home.rowA]));
  }
  if (O.f705Writes) say('the writes of fix705 in order', O.f705Writes.join(' | '));
  check('the provisional document goes back to HOME after one getstory', O.provisional === true && O.homeRequested === true && O.getstoryA === 1 && !O.applied, JSON.stringify([O.provisional, O.homeRequested, O.getstoryA, O.applied]));
  // ---- the most important part: story B and every backup on the device
  check('2a at the stop: nothing of story B and no backup (__gen_, chr6_bk_, snapshot) is removed or changed (' + O.kept.n + ' keys compared byte for byte, ' + R.gensBefore + ' generations)', intact(O.kept) && O.gens === R.gensBefore, lossText(O.kept));
  check('2b after HOME: still nothing removed or changed', !!R.home && intact(R.home.kept) && R.home.gens === R.gensBefore, lossText(R.home && R.home.kept));
  check('2c after the next open: still nothing removed or changed', !!R.retry && intact(R.retry.kept) && R.retry.gens === R.gensBefore, lossText(R.retry && R.retry.kept));
  if (O.trace) {
    const onlyOwn = O.trace.failN - O.trace.probeFailN === 1 && O.trace.rawFails.every(e => /v292Dfix705-canonical-read-gate/.test(e.s)), remsOwn = O.trace.rawRems.every(e => family(e.k) === 'story A' && /hydrb1Rollback/.test(e.s));
    check('2d tracer, during the open: the only failed write is the one of fix705; the only removals are the roll-back of story A keys; no backup key is rewritten shorter; no clear()', onlyOwn && remsOwn && O.trace.remN === (st.rollback ? st.rollback.undone : 0) && O.trace.shrinkN === 0 && O.trace.clearN === 0, tr(O.trace));
    check('2e tracer, on HOME afterwards: no failed write, no removal, no backup key rewritten shorter', !!R.home && R.home.trace.failN - R.home.trace.probeFailN === 0 && R.home.trace.remN === 0 && R.home.trace.shrinkN === 0, tr(R.home && R.home.trace));
    say('emergency clean-up (fix264b / fix490 / fix660 urgent) during the open', 'not on the call path of the failing write: ' + short((O.trace.rawFails[0] || {}).s || '', 300) + ' | console lines naming it: ' + JSON.stringify(O.cons.filter(c => /fix264b|quota回復|満杯|保存に失敗/.test(c))));
  }
  if (name !== 'kill') check('3 after the padding is removed the next open hydrates completely: CANONICAL_APPLIED, reload, CANONICAL_SAME_HASH; 13 keys; side stores byte-exact; body turns / cast / scene as on the server; sync marker CLEAN@rev7; meta row registered', !!R.retry && R.retry.verdict === 'CANONICAL_SAME_HASH' && R.retry.states.indexOf('applied/CANONICAL_APPLIED/') >= 0 && R.retry.aKeys.length === 13 && R.retry.sidesExact && R.retry.bodySame && R.retry.marker === 'CLEAN@rev7' && !!R.retry.rowA, JSON.stringify(R.retry && [R.retry.states, R.retry.aKeys.length, R.retry.sidesWrong, R.retry.bodySame, R.retry.marker]));
}

const want = ONLY || ORDER;
try {
  for (const n of want) {
    if (!SCENARIOS[n]) { console.log('unknown scenario ' + n); continue; }
    const t0 = Date.now(); let R = null;
    try { R = await scenario(n, SCENARIOS[n]); } catch (e) { SC = n; check('scenario ran to the end', false, String(e && e.stack || e).slice(0, 400)); }
    if (R) { try { judge(n, R, SCENARIOS[n]); } catch (e) { SC = n; check('scenario could be judged', false, String(e && e.stack || e).slice(0, 400)); } report[n].ms = Date.now() - t0; }
  }
} finally { await browser.close(); }
if (JSON_OUT) fs.writeFileSync(String(JSON_OUT), JSON.stringify({ report, results }, null, 1));
const fail = results.filter(r => !r.ok), pass = results.filter(r => r.ok && !r.info);
console.log('\n' + pass.length + ' PASS / ' + fail.length + ' FAIL / ' + results.filter(r => r.info).length + ' INFO  (chromium ' + browser.version() + (TRACE ? ', storage tracer on' : ', storage tracer off') + ')');
process.exit(fail.length ? 1 : 0);
