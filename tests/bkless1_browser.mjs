// BKLESS1 ("release on proof", GPT #127-ZO) in real browsers (Chromium / WebKit; optional, needs Playwright -> NOT registered in run_all.mjs;
// the node unit test tests/bkless1.test.mjs is).
// Same rig as tests/sn1c_browser.mjs (copied helpers): real site files served from disk on a made-up https://*.pages.dev origin, /api/*
// answered by an in-memory server (getstory + putcanonical with strict CAS; a successful putcanonical answers histSaved = the pre-save
// rev / hash, like Worker v46.61-hist3), everything else aborted. Synthetic story only. Nothing on disk changes.
// A "turn" = one turn appended through the app's own state + S.save (no AI). fix228 watches every 2 s; fix697 saves after its 12 s debounce.
// Scenarios:
//   on    test key + owner: CLEAN story -> fix228 proof -> turn -> generation carries h = the server hash -> putcanonical answers histSaved
//         with that hash -> the generation is released (the __gen_ key stays as []); the main slot / server have the new turn.
//   kill  v292DfixBKLESS1Off='1' (+ key): generation without h; it stays after the save.
//   nohist key, but the Worker answers no histSaved (older Worker): generation with h stays.
//   off   no key (shipped stage): generation without h, stays, no hash work.
// usage: node tests/bkless1_browser.mjs [--only=chromium|webkit] [--sc=on,kill] [--verbose]
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import crypto from 'node:crypto';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), site = path.join(here, '..');
const args = process.argv.slice(2), opt = n => { const a = args.find(x => x === '--' + n || x.startsWith('--' + n + '=')); return a === undefined ? null : (a.includes('=') ? a.split('=').slice(1).join('=') : true); };
const VERBOSE = !!opt('verbose'), ONLY = opt('only');
const SCS = opt('sc') ? String(opt('sc')).split(',') : ['on', 'kill', 'nohist', 'off'];
let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch (e) { console.log('SKIP: playwright is not installed'); process.exit(3); }

const HOST = 'bkless1-qa.pages.dev', ORIGIN = 'https://' + HOST, ACCT = 'acc_qa_bkless1';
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
  const W = { srv: w0.srv, api: [], blocked: [], writes: [], puts: [], cons: [], delay: 0, homeAt: 0, onPut: null, hist: true };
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
        const hs = W.hist ? { histSaved: { rev: cur.rev, hash: cur.serverHash, kinds: ['last'] } } : {};   // Worker v46.61-hist3: the pre-save version copied to history
        return send(200, Object.assign({ ok: true, shadow: true, canonicalWrite: true, id: body.id, rev: cur.rev + 1, serverHash: nh, authority: 'canonical', deleted: false }, hs)); }
      if (u.pathname === '/api/' || u.pathname === '/api') return send(200, { ok: true, workerBuild: 'qa-fake-worker', capabilities: {} });
      W.writes.push(op || u.pathname);
      return send(404, { ok: false, error: 'not implemented in the test server', errorCode: 'NOT_FOUND' });
    }
    const f = path.join(site, decodeURIComponent(u.pathname === '/' ? '/home.html' : u.pathname));
    if (!f.startsWith(site) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' });
    let buf = fs.readFileSync(f);
    if (path.basename(f) === 'v292DfixBKLESS1-release.js') {   // shipped owner stage (BK_OWNER_GO = true): the served copy closes the stage so the off / key / kill cases keep their meaning
      const t = buf.toString('utf8'); if (t.split('var BK_OWNER_GO = true;').length !== 2) throw new Error('BK_OWNER_GO = true not found exactly once');
      buf = Buffer.from(t.replace('var BK_OWNER_GO = true;', 'var BK_OWNER_GO = false;'), 'utf8'); }
    return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', headers: { 'Cache-Control': 'no-store' }, body: buf });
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
const edit = (page, label) => page.evaluate(l => { const S = window.__chronicleGetState('bkless1-qa'); S.turns.push({ inputType: 'DO', playerText: l, narrative: '試験の追記。' + l }); S.save(); return S.turns.length; }, label);

const GENK = id => '__gen_chr6_slot_' + id;
const gens = (page, id) => page.evaluate(k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return 'unreadable'; } }, GENK(id)).catch(() => 'err');
const bk = page => page.evaluate(() => { try { return window.__v292DfixBKLESS1.status(); } catch (e) { return { err: String(e) }; } }).catch(e => ({ err: String(e) }));
async function run(browser, sc) {
  TAG = browser.__kind + ' ' + sc;
  const X = 'sqbkless1a1', w = world(X), W = mkServer(w);
  if (sc === 'nohist') W.hist = false;
  const h0 = w.srv[X].j.serverHash;
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  try {
    await ctx.route('**/*', W.handle);
    const insp = await ctx.newPage(); await insp.goto(ORIGIN + '/__seed.html');
    const extra = sc === 'off' ? {} : sc === 'kill' ? { v292DfixBKLESS1On: '1', v292DfixBKLESS1Off: '1' } : { v292DfixBKLESS1On: '1' };
    await insp.evaluate(e => { localStorage.clear(); for (const k in e) localStorage.setItem(k, e[k]); }, Object.assign({}, w.dev, extra));
    await insp.close();
    const page = await ctx.newPage();
    page.on('pageerror', e => W.cons.push('PAGEERROR ' + String(e && e.message || e).slice(0, 160)));
    page.on('dialog', d => { W.cons.push('DIALOG ' + d.message().slice(0, 120)); d.dismiss().catch(() => {}); });
    await page.goto(ORIGIN + '/index.html?story=' + X, { waitUntil: 'load', timeout: 60000 });
    const st = await waitIndex(page, 30000);
    A('the story page opened (fix705 released)', st && st.phase === 'released', st);
    for (let i = 0; i < 60; i++) { const rdy = await page.evaluate(() => { try { const A = window.__v292Dfix893; return !!(A && A.serverMe && A.serverMe()); } catch (e) { return false; } }).catch(() => false); if (rdy) break; await sleep(250); }
    const who = await page.evaluate(() => window.__v292DfixBKLESS1 && window.__v292DfixBKLESS1.who()).catch(() => null);
    A('who(): ' + (sc === 'on' || sc === 'nohist' ? 'on (key, owner)' : sc === 'kill' ? 'kill' : 'not-enabled'), who && (sc === 'on' || sc === 'nohist' ? who.on && who.why === 'key' : sc === 'kill' ? !who.on && who.why === 'kill' : !who.on && who.why === 'not-enabled'), who);
    // let fix228 take its baseline and observe the unchanged CLEAN raw (2 s ticks)
    for (let i = 0; i < 40; i++) { const s = await bk(page); if (s.hasProof || (sc !== 'on' && sc !== 'nohist' && i >= 26)) break;   /* off / kill: no proof to wait for -> wait 3 fix228 ticks (capture, baseline, unchanged) */ await sleep(250); }
    const s0 = await bk(page), g0 = await gens(page, X), m0 = await marker(page, X);
    if (VERBOSE) console.log('INFO', TAG, JSON.stringify({ s0, g0: g0 && g0.length, m0: m0 && m0.state }));
    A('before the turn: marker CLEAN, no generation yet', m0 && m0.state === 'CLEAN' && (g0 === null || (Array.isArray(g0) && g0.length === 0)), { m: m0 && m0.state, g0 });
    if (sc === 'on' || sc === 'nohist') A('proof taken for the observed CLEAN raw (contentHashV2 = lastConfirmed.fingerprint)', s0.hasProof === true && s0.proofs >= 1, s0);
    else A('no hash work while off / killed', !s0.hashRuns && !s0.proofs, s0);
    const puts0 = W.puts.length, t13 = await edit(page, 'turn13');
    A('a turn was added through S.save (13 turns)', t13 === 13, t13);
    let g1 = null; for (let i = 0; i < 24; i++) { g1 = await gens(page, X); if (Array.isArray(g1) && g1.length) break; await sleep(250); }
    const turnsOf = g => { try { return JSON.parse(g.data).turns.length; } catch (e) { return -1; } };
    A('fix228 saved the previous version (12 turns) as a generation', Array.isArray(g1) && g1.length === 1 && g1[0].turns === 12 && turnsOf(g1[0]) === 12, g1 && g1.map && g1.map(x => [x.turns, !!x.h]));
    if (sc === 'on' || sc === 'nohist') A('the generation carries h = the server hash of that version', g1 && g1[0] && g1[0].h === h0, g1 && g1[0] && g1[0].h);
    else A('the generation has no h (old behaviour)', g1 && g1[0] && g1[0].h === undefined && Object.keys(g1[0]).join() === 't,turns,data', g1 && g1[0] && Object.keys(g1[0]));
    // the 12 s debounced save -> putcanonical (CAS rev 5) -> answer with / without histSaved
    for (let i = 0; i < 100 && W.puts.length === puts0; i++) await sleep(250);
    await sleep(1500);
    const g2 = await gens(page, X), s2 = await bk(page), m2 = await marker(page, X);
    if (VERBOSE) console.log('INFO', TAG, JSON.stringify({ puts: W.puts.slice(puts0), s2, g2: Array.isArray(g2) ? g2.map(x => [x.turns, !!x.h]) : g2, m2: m2 && m2.state }));
    A('one putcanonical with the new turn; the server is at rev 6 with 13 turns; marker CLEAN', W.puts.length - puts0 === 1 && W.puts[puts0].turns === 13 && W.srv[X].j.rev === 6 && W.srv[X].j.record.body.turns.length === 13 && m2 && m2.state === 'CLEAN', { puts: W.puts.slice(puts0), rev: W.srv[X].j.rev, m: m2 && m2.state });
    if (sc === 'on') {
      A('histSaved proved the server holds that version -> the generation is released (key kept as [])', Array.isArray(g2) && g2.length === 0, g2);
      A('BKLESS1 counted one release', s2.released === 1 && s2.releasedChars > 0, s2);
      const raw = await page.evaluate(k => localStorage.getItem(k), 'chr6_slot_' + X);
      A('the main slot still has the 13 turns', JSON.parse(raw).turns.length === 13);
    } else {
      A('the generation stays', Array.isArray(g2) && g2.length === 1 && g2[0].turns === 12, Array.isArray(g2) ? g2.map(x => [x.turns, !!x.h]) : g2);
      A('nothing released', !s2.released, s2);
    }
    A('no page error, no dialog, no other host reached', !W.cons.length && !W.blocked.length, { cons: W.cons, blocked: [...new Set(W.blocked)] });
  } finally { await ctx.close(); }
}
const kinds = ONLY ? [ONLY] : ['chromium', 'webkit'];
for (const k of kinds) {
  const browser = await pw[k].launch(); browser.__kind = k;
  try { for (const sc of SCS) await run(browser, sc); }
  finally { await browser.close(); }
}
const bad = R.filter(r => !r.ok);
console.log(`\n${R.length - bad.length} PASS / ${bad.length} FAIL`);
process.exit(bad.length ? 1 : 0);
