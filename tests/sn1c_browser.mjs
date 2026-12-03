// SN1c (🏠 leave waits for a save in flight; a rescheduled save is sent once) in real browsers (Chromium / WebKit; optional, needs Playwright
// -> NOT registered in run_all.mjs; the node unit test tests/sn1c.test.mjs is).
// Same rig as tests/restore1_browser.mjs (copied helpers): real site files served from disk on a made-up https://*.pages.dev origin, /api/*
// answered by an in-memory server (getstory + putcanonical with strict CAS, putcanonical answer delayed by --slow ms), everything else aborted.
// home.html is replaced by a stub page so the marker can be read right after the 🏠 navigation. Synthetic story only. Nothing on disk changes.
// Scenarios:
//   s1  slow save (putcanonical answered after 4 s): SN1c on -> 🏠 waits, the marker is CLEAN when home.html is reached, one putcanonical.
//   s2  same with v292DfixSN1cOff='1' -> navigates at ~3 s, the marker is DIRTY_LOCAL with inFlightSave (previous behaviour).
//   s3  a late write (S.save) during a slow flight (each putcanonical answered after 2.5 s) -> exactly one extra putcanonical, the marker
//       ends CLEAN before home.html.
//   s3t the same with --slow ms per putcanonical (4 s): both saves do not fit in 8 s -> navigates at ~8 s with the extra save still in flight
//       (marker DIRTY_LOCAL + inFlightSave, the same state the kill path leaves; the next open sends it). Two putcanonical, never three.
//   s4  normal fast save (no delay) -> 🏠 well under 3 s, CLEAN, one putcanonical (on and kill).
// usage: node tests/sn1c_browser.mjs [--only=chromium|webkit] [--sc=s1,s2] [--slow=4000] [--verbose]
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import crypto from 'node:crypto';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), site = path.join(here, '..');
const args = process.argv.slice(2), opt = n => { const a = args.find(x => x === '--' + n || x.startsWith('--' + n + '=')); return a === undefined ? null : (a.includes('=') ? a.split('=').slice(1).join('=') : true); };
const VERBOSE = !!opt('verbose'), ONLY = opt('only'), SLOW = +(opt('slow') || 4000);
const SCS = opt('sc') ? String(opt('sc')).split(',') : ['s1', 's2', 's3', 's3t', 's4'];
let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch (e) { console.log('SKIP: playwright is not installed'); process.exit(3); }

const HOST = 'sn1c-qa.pages.dev', ORIGIN = 'https://' + HOST, ACCT = 'acc_qa_sn1c';
const BODY = id => 'chr6_slot_' + id, MARK = id => 'v292Dfix402_f781g_' + id;
const sha = s => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const stable = v => { if (v === undefined) return 'null'; if (v === null || typeof v !== 'object') return JSON.stringify(v); if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}'; };
const clone = o => JSON.parse(JSON.stringify(o));
const snippetOf = b => { try { const t = b.turns; if (!t || !t.length) return ''; const l = t[t.length - 1] || {}; return String(l.narrative || l.text || l.n || '').slice(0, 200); } catch (e) { return ''; } };
const hashOf = (id, rec) => sha(stable({ schema: 2, id, title: rec.title, deleted: false, body: rec.body, sidecar: rec.sidecar, turnCount: rec.body.turns.length, snippet: snippetOf(rec.body) }));
const LINES = ['潮の匂いが路地の奥まで届いていた。', '千代は帳場の灯りを少しだけ絞った。', '遠くで汽笛が二度鳴り、犬が吠えた。', '濡れた石段に、誰かの足跡が残っている。', '凪は懐の手紙を確かめ、歩き出した。', '戸の向こうで、低い話し声が途切れた。'];
const prose = (seed, n) => { let s = ''; for (let i = 0; s.length < n; i++) s += LINES[(seed + i * 7) % LINES.length]; return s.slice(0, n); };
function storyDevice(id, o) {   // same shape as tests/restore1_browser.mjs
  const turns = []; for (let i = 0; i < o.turns; i++) turns.push({ inputType: i % 2 ? 'SAY' : 'DO', playerText: '行動' + (i + 1), narrative: '第' + (i + 1) + '場。' + prose(i + o.seed, o.perTurn) });
  const names = ['千代', '源三', 'お絹', '弥平'], big = (n, f) => { const x = {}; for (let i = 0; i < n; i++) x[f(i)[0]] = f(i)[1]; return x; };
  const body = { cfg: { authorNote: '港町の一夜。', toneKey: 'calm', outLen: 'mid' }, cast: { hero: { name: '凪', gender: 'f' }, npcs: names.map((n, i) => ({ name: n, role: '町の人' + i, desc: prose(i, 60) })) }, scene: { loc: '波止場', time: '夜' }, turns, mode: 'x' };
  return { [BODY(id)]: JSON.stringify(body),
    ['chr6_relations_' + id]: JSON.stringify(big(names.length, i => [names[i], '知人' + i])),
    ['chr6_char_states_' + id]: JSON.stringify(big(names.length, i => [names[i], { hp: 3 + i + o.turns, note: prose(i, o.side) }])),
    ['v292Dfix307Roster_slot_' + id]: JSON.stringify(names.map((n, i) => ({ name: n, status: 'alive', memo: prose(i + 4, o.side) }))),
    ['chr6_turn_summaries_' + id]: JSON.stringify(big(o.turns, i => [String(i + 1), prose(i, 120)])),
    ['v292aiInstr_slot_' + id]: '語りは落ち着いた三人称で。', ['v292cover_seed_' + id]: '4242',
    chr6_slots_meta: JSON.stringify([{ id, name: o.title, key: BODY(id) }]) };
}
function serverOf(dev, id, rev) {   // real fix743 builder in a throwaway vm (same as restore1_browser)
  const data = new Map(Object.entries(dev)), ls = { getItem: k => (data.has(String(k)) ? data.get(String(k)) : null), setItem() {}, removeItem() {} };
  const w = { localStorage: ls, console: { log() {}, warn() {} } }; w.window = w; vm.createContext(w);
  vm.runInContext(fs.readFileSync(path.join(site, 'v292Dfix743-cc2-client.js'), 'utf8'), w, { filename: 'v292Dfix743-cc2-client.js' });
  const built = w.__v292DfixCC2.buildSchema2Record({ nativeGet: k => ls.getItem(k) }, id); if (!built.record) throw new Error('fixture: ' + JSON.stringify(built.hold));
  const rec = clone(built.record);
  return { status: 200, j: { ok: true, id, authority: 'canonical', locked: false, deleted: false, rev, recordSchema: 2, serverHash: hashOf(id, rec), record: rec } };
}
const NOW = Date.now();
function world(id) {
  const d = storyDevice(id, { turns: 12, perTurn: 300, side: 120, seed: 1, title: '港町の物語' }), cur = serverOf(d, id, 5); cur.j.updatedAt = NOW - 120e3;
  const dev = {}; for (const k in d) if (k !== 'chr6_slots_meta') dev[k] = d[k];
  const t = new Date(NOW - 120e3).toISOString();
  dev.chr6_slots_meta = JSON.stringify([{ id, name: '港町の物語', key: BODY(id), updatedAt: t, createdAt: t, lastOpenedAt: t }]);
  dev[MARK(id)] = JSON.stringify({ v: 1, storyId: id, state: 'CLEAN', localGeneration: 2, lastConfirmed: { serverRev: 5, fingerprint: cur.j.serverHash }, inFlightSave: null });
  dev.chr6_active_slot = id;
  dev.v292Dfix837_sess = JSON.stringify({ sid: 'cookie', acct: ACCT, ent: 'owner', ts: Date.now() });
  dev.v292DfixSTORE1Log = JSON.stringify({ v: 1, runs: [], evAuto: { v: 1, lastTry: Date.now(), q: [], last: null } });
  return { dev, srv: { [id]: cur } };
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
function mkServer(w0) {
  const W = { srv: w0.srv, api: [], blocked: [], writes: [], puts: [], cons: [], delay: 0, homeAt: 0, onPut: null };
  W.handle = async route => {
    const req = route.request(), u = new URL(req.url());
    if (u.hostname !== HOST) { W.blocked.push(u.hostname); return route.abort(); }
    if (u.pathname === '/__seed.html') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><meta charset="utf-8"><title>seed</title>' });
    if (u.pathname === '/home.html') { if (!W.homeAt) W.homeAt = Date.now(); return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><meta charset="utf-8"><title>home stub</title><p>home</p>' }); }
    if (u.pathname.indexOf('/api/') === 0) {
      let op = null, body = null; try { body = JSON.parse(req.postData() || 'null'); op = body && body.op; } catch (e) {}
      const rec = { p: u.pathname, op: op || null, id: body && body.id || null, status: 0, t: Date.now() }; W.api.push(rec);
      const send = (status, j) => { rec.status = status; return route.fulfill({ status, contentType: 'application/json', headers: { Date: new Date().toUTCString() }, body: JSON.stringify(j) }).catch(() => {}); };
      const NF = () => send(404, { ok: false, shadow: true, error: 'story shadow not found', errorCode: 'not-found' });
      if (u.pathname === '/api/auth/me') return send(200, { ok: true, accountId: ACCT, entitlement: 'owner', status: 'active', features: {} });
      if (u.pathname === '/api/save' && op === 'getstory') { const s = W.srv[body.id]; return s ? send(200, s.j) : NF(); }
      const row = id => { const s = W.srv[id].j; return { id, title: s.record.title, rev: s.rev, serverHash: s.serverHash, authority: 'canonical', deleted: false, locked: false, updatedAt: s.updatedAt || NOW - 1000, turnCount: s.record.body.turns.length }; };
      if (u.pathname === '/api/save' && op === 'listshadow') return send(200, { ok: true, stories: Object.keys(W.srv).map(row) });
      if (u.pathname === '/api/save' && op === 'vault2visible') return send(200, { ok: true, hasVault: false, visible: Array.isArray(body.ids) ? body.ids : [], acct: ACCT });
      if (u.pathname === '/api/save' && op === 'vault2status') return send(200, { ok: true, vault2: true, hasVault: false, unlocked: false });
      if (u.pathname === '/api/save' && op === 'meta') return send(200, { ok: true, meta: null });
      if (u.pathname === '/api/save' && op === 'putcanonical') { W.puts.push({ t: Date.now(), expectedRev: body.expectedRev, turns: body.record && body.record.body && body.record.body.turns ? body.record.body.turns.length : null });
        const s = W.srv[body.id]; if (!s) return NF();
        if (W.onPut) { try { await W.onPut(W.puts.length); } catch (e) {} }
        if (W.delay) await sleep(W.delay);
        const cur = s.j, r = body.record, nr = { schema: 2, title: r.title, deleted: false, body: r.body, sidecar: r.sidecar }, nh = hashOf(body.id, nr);
        if (nh === cur.serverHash) return send(200, { ok: true, shadow: true, canonicalWrite: true, noop: true, id: body.id, rev: cur.rev, serverHash: cur.serverHash });
        if (body.expectedRev !== cur.rev || body.expectedHash !== cur.serverHash) return send(409, { ok: false, shadow: true, canonicalWrite: true, errorCode: 'rev-mismatch', serverRev: cur.rev });
        W.srv[body.id] = { status: 200, j: { ok: true, id: body.id, authority: 'canonical', locked: false, deleted: false, rev: cur.rev + 1, recordSchema: 2, serverHash: nh, record: nr, updatedAt: Date.now() } };
        return send(200, { ok: true, shadow: true, canonicalWrite: true, id: body.id, rev: cur.rev + 1, serverHash: nh, authority: 'canonical', deleted: false }); }
      if (u.pathname === '/api/' || u.pathname === '/api') return send(200, { ok: true, workerBuild: 'qa-fake-worker', capabilities: {} });
      W.writes.push(op || u.pathname);
      return send(404, { ok: false, error: 'not implemented in the test server', errorCode: 'NOT_FOUND' });
    }
    const f = path.join(site, decodeURIComponent(u.pathname === '/' ? '/home.html' : u.pathname));
    if (!f.startsWith(site) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' });
    return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', headers: { 'Cache-Control': 'no-store' }, body: fs.readFileSync(f) });
  };
  return W;
}
const R = []; let TAG = '';
const A = (name, ok, d) => { R.push({ tag: TAG, name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + '[' + TAG + '] ' + name + (d !== undefined && (!ok || VERBOSE) ? '  -> ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')); };
async function waitIndex(page, ms) {
  const t0 = Date.now(); let last = null;
  while (Date.now() - t0 < ms) {
    last = await page.evaluate(() => { try { const G = window.__v292Dfix705; if (!G) return null; const s = G.status(); return { phase: s.state.phase, verdict: s.state.verdict, error: s.state.error }; } catch (e) { return { err: String(e) }; } }).catch(() => null);
    if (last && (last.phase === 'stopped' || last.phase === 'released')) return last;
    await sleep(150);
  }
  return last;
}
const f697 = page => page.evaluate(() => { try { const F = window.__v292Dfix697, s = F.status(), b = F.f909(); return { on: s.on, loggedIn: s.loggedIn, storyId: s.storyId, inFlight: b.inFlight, pushTimer: b.pushTimer }; } catch (e) { return { err: String(e) }; } }).catch(e => ({ err: String(e) }));
const marker = (page, id) => page.evaluate(k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, MARK(id)).catch(() => null);
// one local change through the app's own save (S.save -> fix697 markDirty / fix781 DIRTY)
const edit = (page, label) => page.evaluate(l => { const S = window.__chronicleGetState('sn1c-qa'); S.turns.push({ inputType: 'DO', playerText: l, narrative: '試験の追記。' + l }); S.save(); return S.turns.length; }, label);

async function run(browser, sc) {
  TAG = browser.__kind + ' ' + sc;
  const X = 'sqsn1cmain1', w = world(X), W = mkServer(w);
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  try {
    await ctx.route('**/*', W.handle);
    const insp = await ctx.newPage(); await insp.goto(ORIGIN + '/__seed.html');
    const extra = sc === 's2' || sc === 's4k' ? { v292DfixSN1cOff: '1' } : { v292DfixSN1cOn: '1' };   // stage closed in the shipped file: the on cases use the test key
    await insp.evaluate(e => { localStorage.clear(); for (const k in e) localStorage.setItem(k, e[k]); }, Object.assign({}, w.dev, extra));
    await insp.close();
    const page = await ctx.newPage();
    page.on('pageerror', e => W.cons.push('PAGEERROR ' + String(e && e.message || e).slice(0, 160)));
    page.on('dialog', d => { W.cons.push('DIALOG ' + d.message().slice(0, 120)); d.dismiss().catch(() => {}); });
    await page.goto(ORIGIN + '/index.html?story=' + X, { waitUntil: 'load', timeout: 60000 });
    const st = await waitIndex(page, 30000);
    A('the story page opened (fix705 released)', st && st.phase === 'released', st);
    await page.waitForSelector('#v527-home', { timeout: 20000 }).catch(() => {});
    await sleep(1500);
    const s0 = await f697(page);
    A('fix697 on, logged in, this story, idle', s0.on && s0.loggedIn && s0.storyId === X && !s0.inFlight, s0);
    const puts0 = W.puts.length;
    await edit(page, 'one');
    await sleep(300);
    const s1 = await f697(page), m1 = await marker(page, X);
    A('after a local change: 12 s save pending, marker DIRTY', s1.pushTimer === true && /^DIRTY/.test(m1 && m1.state), { s1, m: m1 && m1.state });
    W.delay = (sc === 's4' || sc === 's4k') ? 0 : sc === 's3' ? Math.min(SLOW, 2500) : SLOW;
    if (sc === 's3' || sc === 's3t') W.onPut = async k => { if (k === 1) { await sleep(800); await edit(page, 'late').catch(() => {}); } };   // a late write while the first save is in flight
    let homeMarker = null;
    page.on('framenavigated', fr => { if (fr === page.mainFrame() && /home\.html/.test(fr.url())) homeMarker = 'nav'; });
    const t0 = Date.now(); W.homeAt = 0;
    await page.click('#v527-home');
    for (let i = 0; i < 300 && !W.homeAt; i++) await sleep(50);
    const dt = W.homeAt ? W.homeAt - t0 : null;
    await page.waitForLoadState('load').catch(() => {});
    await sleep(300);
    const mH = await marker(page, X);   // read on the home stub = right after the navigation (no story script runs there)
    const puts = W.puts.length - puts0;
    if (VERBOSE) console.log('INFO', TAG, JSON.stringify({ dt, puts, marker: mH && { state: mH.state, inFlightSave: mH.inFlightSave }, putsT: W.puts.map(p => p.t - t0) }));
    if (sc === 's1') {
      A('s1 on: 🏠 waited for the slow save (> slow ms, < 9 s)', dt > SLOW && dt < 9000, dt);
      A('s1 on: marker CLEAN on home, no inFlightSave', mH && mH.state === 'CLEAN' && !mH.inFlightSave, mH);
      A('s1 on: one putcanonical', puts === 1, puts);
    } else if (sc === 's2') {
      A('s2 kill: navigated at ~3 s (< 3.8 s)', dt != null && dt < 3800 && dt >= 2900, dt);
      A('s2 kill: marker DIRTY_LOCAL on home (previous behaviour; inFlightSave kept in Chromium, WebKit aborts the fetch on unload and clears it)', mH && mH.state === 'DIRTY_LOCAL' && (!!mH.inFlightSave || browser.__kind === 'webkit'), mH);
    } else if (sc === 's3') {
      A('s3 on: exactly two putcanonical (one extra for the late write)', puts === 2, W.puts.map(p => ({ t: p.t - t0, rev: p.expectedRev, turns: p.turns })));
      A('s3 on: the second putcanonical carries the late turn', W.puts.length >= puts0 + 2 && W.puts[puts0 + 1].turns === W.puts[puts0].turns + 1, W.puts.map(p => p.turns));
      A('s3 on: marker CLEAN on home, within 8.5 s', mH && mH.state === 'CLEAN' && !mH.inFlightSave && dt < 8500, { dt, m: mH && mH.state });
      A('s3 on: the server has the late turn', W.srv[X].j.record.body.turns.length === 14, W.srv[X].j.record.body.turns.length);
    } else if (sc === 's3t') {
      A('s3t on: two putcanonical, never three', puts === 2, puts);
      A('s3t on: navigated at ~8 s (one extension, not more)', dt != null && dt >= 7900 && dt < 9000, dt);
      A('s3t on: marker DIRTY_LOCAL on home (the extra save was cut; same state as the kill path)', mH && mH.state === 'DIRTY_LOCAL' && (!!mH.inFlightSave || browser.__kind === 'webkit'), mH && [mH.state, !!mH.inFlightSave]);
    } else {
      A(sc + ': fast save -> 🏠 under 2.5 s, CLEAN, one putcanonical', dt != null && dt < 2500 && mH && mH.state === 'CLEAN' && puts === 1, { dt, m: mH && mH.state, puts });
    }
    // a save cut by the navigation (s2 / s3t) shows up in WebKit as an aborted /api/save fetch; nothing else is allowed
    const cons = W.cons.filter(c => !((sc === 's2' || sc === 's3t') && /\/api\/save due to access control checks/.test(c)));
    A('no page error, no dialog, no other host reached', !cons.length && !W.blocked.length, { cons: W.cons, blocked: [...new Set(W.blocked)] });
  } finally { await ctx.close(); }
}
const kinds = ONLY ? [ONLY] : ['chromium', 'webkit'];
for (const k of kinds) {
  const browser = await pw[k].launch(); browser.__kind = k;
  try { for (const sc of SCS) { await run(browser, sc); if (sc === 's4') await run(browser, 's4k'); } }
  finally { await browser.close(); }
}
const bad = R.filter(r => !r.ok);
console.log(`\n${R.length - bad.length} PASS / ${bad.length} FAIL`);
process.exit(bad.length ? 1 : 0);
