// RESTORE1 integration: the real HOME UI against the REAL Worker module (v46.59-restore1 candidate), in Chromium and WebKit.
// Optional (needs Playwright and the Worker file) -> NOT registered in run_all.mjs. Synthetic stories and a synthetic account only.
// The browser opens the site files from disk on a made-up https://*.pages.dev origin; every /api/* request is turned into a Request
// for the Worker's fetch handler running in this node process (D1 = in-memory node:sqlite, KV = in-memory map; the Worker's own
// outbound fetch is denied). Everything else is aborted. Nothing is deployed, no real database, no website.
// The Worker module and its node harness are NOT in this repository; pass them in:
//   node tests/restore1_integration.mjs --worker=<w_v4659_restore1.js> --harness=<dir with harness.mjs + prod_schema.sql> [--only=chromium|webkit] [--sc=i1,i2] [--verbose]
// Scenarios:
//   i1  a story with two schema-2 versions written through the real Worker (putstory -> promotestory -> putcanonical x2); the device holds
//       the newest one, its sync marker carries the Worker's rev / serverHash (J5 therefore proves the client and the Worker hash the same way).
//       HOME 「前の版に戻す」 -> list -> pick the older version -> 「この版に戻す」 -> the story opens -> the device equals that version;
//       D1 has a 'prerestore' row = the replaced version; undo = restore the 'prerestore' row -> device equals the original again;
//       delete through the official HOME delete sheet (DL2 -> deletestory2) -> no story_history row of the story is left in D1.
//   i2  an asset-v2 story whose cast grew after the older version (the Worker minted a character id later): restoring the older version
//       is refused by the client before sending (r4) -> a plain message; the Worker alone refuses it too (control); D1 and the device unchanged.
//   i3  a legacy-shape story (no asset v2) whose cast grew: the client refuses before sending (r4 / #127-ZK K1); control: the Worker alone accepts it.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import crypto from 'node:crypto';
import { createRequire } from 'node:module'; import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), site = path.join(here, '..');
const args = process.argv.slice(2), opt = n => { const a = args.find(x => x === '--' + n || x.startsWith('--' + n + '=')); return a === undefined ? null : (a.includes('=') ? a.split('=').slice(1).join('=') : true); };
const VERBOSE = !!opt('verbose'), ONLY = opt('only');
const SCS = opt('sc') ? String(opt('sc')).split(',') : ['i1', 'i2', 'i3'];
const WFILE = opt('worker'), HDIR = opt('harness');
if (!WFILE || !HDIR || !fs.existsSync(WFILE) || !fs.existsSync(path.join(HDIR, 'harness.mjs'))) { console.log('SKIP: pass --worker=<Worker .js> --harness=<dir with harness.mjs>'); process.exit(3); }
let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch (e) { console.log('SKIP: playwright is not installed'); process.exit(3); }
const H = await import(pathToFileURL(path.join(HDIR, 'harness.mjs')).href);
const LOG = console.log.bind(console); console.log = () => {}; console.warn = () => {}; console.error = () => {};   /* the Worker logs a lot; the test prints with LOG */

const HOST = 'restore1-int.pages.dev', ORIGIN = 'https://' + HOST;
const BODY = id => 'chr6_slot_' + id, MARK = id => 'v292Dfix402_f781g_' + id;
const stable = v => { if (v === undefined) return 'null'; if (v === null || typeof v !== 'object') return JSON.stringify(v); if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}'; };
const clone = o => JSON.parse(JSON.stringify(o));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const LINES = ['潮の匂いが路地の奥まで届いていた。', '千代は帳場の灯りを少しだけ絞った。', '遠くで汽笛が二度鳴り、犬が吠えた。', '濡れた石段に、誰かの足跡が残っている。', '凪は懐の手紙を確かめ、歩き出した。', '戸の向こうで、低い話し声が途切れた。'];
const prose = (seed, n) => { let s = ''; for (let i = 0; s.length < n; i++) s += LINES[(seed + i * 7) % LINES.length]; return s.slice(0, n); };
function storyDevice(id, o) {   // same shape as tests/restore1_browser.mjs
  const turns = []; for (let i = 0; i < o.turns; i++) turns.push({ inputType: i % 2 ? 'SAY' : 'DO', playerText: '行動' + (i + 1), narrative: '第' + (i + 1) + '場。' + prose(i + o.seed, o.perTurn) });
  const names = ['千代', '源三', 'お絹', '弥平'].concat(o.extra ? ['新顔の男'] : []), big = (n, f) => { const x = {}; for (let i = 0; i < n; i++) x[f(i)[0]] = f(i)[1]; return x; };
  const body = { cfg: { authorNote: '港町の一夜。', toneKey: 'calm', outLen: 'mid' }, cast: { hero: { name: '凪', gender: 'f' }, npcs: names.map((n, i) => ({ name: n, role: '町の人' + i, desc: prose(i, 60) })) }, scene: { loc: '波止場', time: '夜' }, turns, mode: 'x' };
  return { [BODY(id)]: JSON.stringify(body),
    ['chr6_relations_' + id]: JSON.stringify(big(names.length, i => [names[i], '知人' + i])),
    ['chr6_char_states_' + id]: JSON.stringify(big(names.length, i => [names[i], { hp: 3 + i + o.turns, note: prose(i, o.side) }])),
    ['v292Dfix307Roster_slot_' + id]: JSON.stringify(names.map((n, i) => ({ name: n, status: 'alive', memo: prose(i + 4, o.side) }))),
    ['chr6_turn_summaries_' + id]: JSON.stringify(big(o.turns, i => [String(i + 1), prose(i, 120)])),
    ['v292aiInstr_slot_' + id]: '語りは落ち着いた三人称で。', ['v292cover_seed_' + id]: '4242',
    chr6_slots_meta: JSON.stringify([{ id, name: o.title, key: BODY(id) }]) };
}
function recordOf(dev, id) {   // the client's own schema-2 builder (fix743) in a throwaway vm
  const data = new Map(Object.entries(dev)), ls = { getItem: k => (data.has(String(k)) ? data.get(String(k)) : null), setItem() {}, removeItem() {} };
  const w = { localStorage: ls, console: { log() {}, warn() {} } }; w.window = w; vm.createContext(w);
  vm.runInContext(fs.readFileSync(path.join(site, 'v292Dfix743-cc2-client.js'), 'utf8'), w, { filename: 'v292Dfix743-cc2-client.js' });
  const built = w.__v292DfixCC2.buildSchema2Record({ nativeGet: k => ls.getItem(k) }, id); if (!built.record) throw new Error('fixture: ' + JSON.stringify(built.hold));
  return clone(built.record);
}

// ------------------------------------------------------------------ the real Worker in this process
const NET = []; globalThis.fetch = async function (input) { NET.push(String(input && input.url || input)); return new Response('{"error":"QA_EGRESS_DENIED"}', { status: 502 }); };
async function mkWorld() {
  const W = await H.loadWorker(path.resolve(WFILE));
  const ENV = H.baseEnv({ CHR_APP_ORIGIN: ORIGIN, CHR_VAULT2_SCHEMA: '1', CHR_VAULT2_ARMED: '1', CHR_VAULT2_OWNER_ONLY: '1', VAULT2_SESSION_SECRET: crypto.randomBytes(32).toString('hex'), CHR_ASSET_V2: '1' });
  const call0 = (o) => H.call(W, ENV, Object.assign({ headers: { Origin: ORIGIN } }, o));
  const A = await H.makeAccount(W, ENV, { entitlement: 'owner' });
  ENV.CHR_ASSET_V2_ALLOW = A.accountId; ENV.CHR_ASSET_V2_MIGRATION_ALLOW = A.accountId;   // asset v2 for this synthetic owner (i2)
  const db = ENV.DB.__db, U = 'acct:' + A.accountId;
  const keepAlive = () => db.prepare('UPDATE account_session SET expires_at=?').run(Date.now() + 86400e3);
  const op = async (body) => { keepAlive(); const r = await H.call(W, ENV, { body, cookie: A.sid, headers: { Origin: ORIGIN } }); return r; };
  await call0({ method: 'GET', path: '/auth/me', cookie: A.sid });
  const row = sid => { const r = db.prepare('SELECT rev, content_hash, authority, deleted, turn_count, blob, title FROM story_shadow WHERE u=? AND story_id=?').get(U, sid); return r ? { ...r } : null; };
  const hist = sid => db.prepare('SELECT kind, rev, content_hash, turn_count, blob FROM story_history WHERE u=? AND story_id=? ORDER BY kind, rev').all(U, sid).map(r => ({ ...r }));
  const X = { W, ENV, A, db, U, op, row, hist, api: [], cons: [], blocked: [], cookieInjected: 0 };
  /* the browser's /api/<path> -> the Worker's /<path> (same as the Pages proxy in production): method, body, Origin, x-chronicle-csrf and the session cookie */
  X.handle = async route => {
    const req = route.request(), u = new URL(req.url());
    if (u.hostname !== HOST) { X.blocked.push(u.hostname); return route.abort(); }
    if (u.pathname === '/__seed.html') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><meta charset="utf-8"><title>seed</title>' });
    if (u.pathname === '/api' || u.pathname.indexOf('/api/') === 0) {
      let body = null; const pd = req.postData(); try { body = JSON.parse(pd || 'null'); } catch (e) {}
      const rec = { p: u.pathname, op: body && body.op || null, id: body && body.id || null, kind: body && body.kind || null, rev: body && body.rev, rf: body && body.restoreFrom || null, status: 0, j: null, t: Date.now() };
      X.api.push(rec);
      const hh = await req.allHeaders();
      const h = new Headers({ 'Content-Type': hh['content-type'] || 'application/json', Origin: hh.origin || ORIGIN });
      if (hh['x-chronicle-csrf']) h.set('x-chronicle-csrf', hh['x-chronicle-csrf']);
      if (hh.cookie && /__Host-chr_sess=/.test(hh.cookie)) h.set('Cookie', hh.cookie); else { h.set('Cookie', '__Host-chr_sess=' + A.sid); X.cookieInjected++; }
      keepAlive();
      const wreq = new Request('https://novel-proxy.test' + (u.pathname.replace(/^\/api/, '') || '/') + u.search, { method: req.method(), headers: h, body: (req.method() === 'GET' || req.method() === 'HEAD') ? undefined : (pd || '') });
      const waits = []; const ctx = { waitUntil: p => waits.push(Promise.resolve(p).catch(() => {})), passThroughOnException() {} };
      let res; try { res = await W.fetch(wreq, ENV, ctx); await Promise.all(waits); } catch (e) { rec.status = 599; return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ ok: false, errorCode: 'QA_WORKER_THREW', error: String(e && e.message || e).slice(0, 200) }) }); }
      const text = await res.text(); rec.status = res.status; try { rec.j = JSON.parse(text); } catch (e) {}
      if (X.holdPut && rec.op === 'putcanonical') await X.holdPut(rec);
      const headers = {}; res.headers.forEach((v, k) => { if (k !== 'content-encoding' && k !== 'content-length' && k !== 'set-cookie') headers[k] = v; });
      return route.fulfill({ status: res.status, headers, body: text });
    }
    const f = path.join(site, decodeURIComponent(u.pathname === '/' ? '/home.html' : u.pathname));
    if (!f.startsWith(site) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' });
    return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', headers: { 'Cache-Control': 'no-store' }, body: fs.readFileSync(f) });
  };
  return X;
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp', '.jpg': 'image/jpeg' };

/* seed a canonical story through the real Worker: putstory (schema 1, 1 turn) -> promotestory -> putcanonical (schema 2) for each version */
async function seedStory(X, sid, title, versions) {
  const first = versions[0], b0 = clone(first.body); b0.turns = b0.turns.slice(0, 1);
  const st = [];
  let r = await X.op({ op: 'putstory', id: sid, baseStoryRev: 0, record: { title, body: b0, sidecar: { aiInstr: null, genderMap: null } } }); st.push(['putstory', r.status, r.json && r.json.errorCode]); if (r.status !== 200) throw new Error('putstory ' + r.status + ' ' + r.text.slice(0, 300));
  let cur = X.row(sid); r = await X.op({ op: 'promotestory', id: sid, expectedRev: cur.rev, expectedHash: cur.content_hash }); st.push(['promote', r.status, r.json && r.json.errorCode]);
  const outs = [];
  for (let i = 0; i < versions.length; i++) {
    cur = X.row(sid);
    r = await X.op({ op: 'putcanonical', id: sid, expectedRev: cur.rev, expectedHash: cur.content_hash, record: versions[i], mid: 'qa-seed-' + sid + '-' + i, clientCanonicalSchemaMax: 2 });
    st.push(['putcanonical', r.status, r.json && r.json.errorCode]); outs.push(r.json);
    await sleep(5);
  }
  if (st.some(x => x[1] !== 200)) throw new Error('seed ' + sid + ' ' + JSON.stringify(st));
  return outs;
}

const dumpLS = p => p.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
const R = []; let TAG = '';
const A_ = (name, ok, d) => { R.push({ tag: TAG, name, ok: !!ok }); LOG((ok ? 'PASS ' : 'FAIL ') + '[' + TAG + '] ' + name + (d !== undefined && (!ok || VERBOSE) ? '  -> ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')); };
const INFO = (name, d) => LOG('INFO [' + TAG + '] ' + name + '  -> ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 1200));
const storyKeys = (d, id) => Object.keys(d).filter(k => k.indexOf(id) >= 0);
const sameStory = (a, b, id) => { const ks = [...new Set(storyKeys(a, id).concat(storyKeys(b, id)))]; const diff = ks.filter(k => a[k] !== b[k]); return { ok: diff.length === 0, diff: diff.slice(0, 5) }; };
const turnsOf = raw => { try { return JSON.parse(raw).turns; } catch (e) { return null; } };
const calls = (X, o) => X.api.filter(a => a.op === o);
async function waitIndex(page, ms) {
  const t0 = Date.now(); let last = null;
  while (Date.now() - t0 < ms) {
    last = await page.evaluate(() => { try { const G = window.__v292Dfix705; if (!G) return null; const s = G.status(); return { href: location.pathname + location.search, phase: s.state.phase, verdict: s.state.verdict, error: s.state.error }; } catch (e) { return { err: String(e) }; } }).catch(() => null);
    if (last && (last.phase === 'stopped' || last.phase === 'released')) return last;
    await sleep(150);
  }
  return last;
}
async function home(page, ms) {
  await page.goto(ORIGIN + '/home.html', { waitUntil: 'load', timeout: 60000 });
  for (let i = 0; i < 60; i++) { const rdy = await page.evaluate(() => { try { const S = window.__v292DfixSTORE1b, A = window.__v292Dfix893; return !!(S && S.restoreCheck && A && A.serverMe && A.serverMe()); } catch (e) { return false; } }).catch(() => false); if (rdy) break; await sleep(250); }
  await sleep(ms == null ? 1500 : ms);
}
async function selectCard(page, id) { const sel = '#grid .card[data-id="' + id + '"] [data-ui4-det]'; if (await page.$(sel)) await page.click(sel); else await page.evaluate(id => { const c = document.querySelector('#grid .card[data-id="' + id + '"]'); if (c) c.click(); }, id); }
async function waitBtn(page, id, ms) { const t0 = Date.now(); let tries = 0; while (Date.now() - t0 < ms) { if (tries++ % 8 === 0) await selectCard(page, id).catch(() => {}); if (await page.$('#detail #rs1Btn')) return true; await sleep(250); } return false; }
async function waitSheet(page, pred, ms) { const t0 = Date.now(); let t = null; while (Date.now() - t0 < ms) { t = await page.evaluate(() => { const s = document.getElementById('rs1sheet'); if (!s) return null; return { text: s.textContent, rows: s.querySelectorAll('.rs1row').length, go: !!s.querySelector('[data-rs1="go"]'), running: /戻しています|確認しています/.test(s.textContent), msg: (s.querySelector('#rs1msg') || {}).textContent || '', kind: (s.querySelector('#rs1msg') || { className: '' }).className }; }).catch(() => null); if (t && pred(t)) return t; await sleep(150); } return t; }
const pickRow = (page, turns) => page.evaluate(n => { const b = [...document.querySelectorAll('#rs1sheet .rs1row')].find(x => x.firstChild && /・(\d+)ターン/.exec(x.firstChild.textContent) && /・(\d+)ターン/.exec(x.firstChild.textContent)[1] === String(n)); if (!b) return false; b.click(); return true; }, turns);
const pickHint = (page, h) => page.evaluate(h => { const b = [...document.querySelectorAll('#rs1sheet .rs1row')].find(x => { const s = x.querySelector('.h'); return s && s.textContent === h; }); if (!b) return false; b.click(); return true; }, h);
const NAVCANCEL = /due to access control checks/;   // WebKit: a request still running when the page navigates away (the story opens) is reported this way
async function newPage(ctx, X) { const p = await ctx.newPage(); p.on('pageerror', e => { const m = String(e && e.message || e); if (NAVCANCEL.test(m)) { X.navCancel = (X.navCancel || 0) + 1; return; } X.cons.push('PAGEERROR ' + m.slice(0, 160)); }); p.on('dialog', d => { X.cons.push('DIALOG ' + d.message().slice(0, 120)); d.dismiss().catch(() => {}); }); return p; }
async function seedCtx(ctx, X, dev) {
  await ctx.addCookies([{ name: '__Host-chr_sess', value: X.A.sid, url: ORIGIN + '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
  await ctx.route('**/*', X.handle);
  const insp = await ctx.newPage(); await insp.goto(ORIGIN + '/__seed.html');
  await insp.evaluate(e => { localStorage.clear(); for (const k in e) localStorage.setItem(k, e[k]); }, dev);
  return insp;
}
function deviceOf(X, list) {   // list = [{ id, title, dev (story keys of the newest version), age }]
  const dev = { v292Dfix837_sess: JSON.stringify({ sid: 'cookie', acct: X.A.accountId, ent: 'owner', ts: Date.now() }), v292DfixRESTORE1On: '1',
    v292DfixSTORE1Log: JSON.stringify({ v: 1, runs: [], evAuto: { v: 1, lastTry: Date.now(), q: [], last: null } }) };
  const meta = [];
  for (const s of list) {
    for (const k in s.dev) if (k !== 'chr6_slots_meta') dev[k] = s.dev[k];
    const r = X.row(s.id), t = new Date(Date.now() - (s.age || 30 * 60e3)).toISOString();
    meta.push({ id: s.id, name: s.title, key: BODY(s.id), updatedAt: t, createdAt: new Date(Date.now() - 400 * 3600e3).toISOString(), lastOpenedAt: t });
    dev[MARK(s.id)] = JSON.stringify({ v: 1, storyId: s.id, state: 'CLEAN', localGeneration: 2, lastConfirmed: { serverRev: r.rev, fingerprint: r.content_hash }, inFlightSave: null });
  }
  dev.chr6_slots_meta = JSON.stringify(meta);
  return dev;
}

// ============================== i1: list, restore, undo, delete ==============================
async function i1(browser) {
  const X = await mkWorld(), S = 'sqrsint001', T = '港町の物語';
  const dA = storyDevice(S, { turns: 20, perTurn: 400, side: 200, seed: 1, title: T }), dB = storyDevice(S, { turns: 30, perTurn: 400, side: 200, seed: 1, title: T });
  const rA = recordOf(dA, S), rB = recordOf(dB, S);
  const seeded = await seedStory(X, S, T, [rA, rB]);
  const cur0 = X.row(S), H0 = X.hist(S);
  INFO('seeded', { rev: cur0.rev, hist: H0.map(h => h.kind + ':' + h.rev + ':' + h.turn_count) });
  A_('i1 seed: the real Worker kept the 20-turn version as history (owner account, cfg allowed)', H0.some(h => h.turn_count === 20 && h.kind === 'last'), H0.map(h => [h.kind, h.rev, h.turn_count]));
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const insp = await seedCtx(ctx, X, deviceOf(X, [{ id: S, title: T, dev: dB, age: 2 * 60e3 }])), page = await newPage(ctx, X);
    await home(page);
    const who = await page.evaluate(() => window.__v292DfixRESTORE1 && window.__v292DfixRESTORE1.who());
    A_('i1: RESTORE1 is on for the owner account the real Worker reports (/auth/me)', who && who.on === true, who);
    A_('i1: the detail panel shows 「前の版に戻す」', await waitBtn(page, S, 20000));
    const before = await dumpLS(insp);
    await page.click('#detail #rs1Btn');
    const L = await waitSheet(page, t => t.rows > 0 || /ng/.test(t.kind), 20000); INFO('sheet', L && { rows: L.rows, msg: L.msg });
    const labels = await page.evaluate(() => [...document.querySelectorAll('#rs1sheet .rs1row')].map(b => b.textContent));
    INFO('rows', labels);
    const lh = calls(X, 'listhistory')[0];
    A_('i1: listhistory answered by the Worker: 200, rows have kind / rev / savedAt / turnCount / size (no hash)', lh && lh.status === 200 && lh.j && Array.isArray(lh.j.history) && lh.j.history.length > 0 && lh.j.history.every(h => !('hash' in h) && typeof h.savedAt === 'number'), lh && lh.j);
    A_('i1: the sheet lists the 20-turn version', labels.some(l => /・20ターン/.test(l)), labels);
    // the schema-1 version from before the promotion is listed too (listhistory does not say the schema): picking it gives a plain refusal
    if (labels.some(l => /・1ターン/.test(l))) {
      await pickRow(page, 1);
      const D1 = await waitSheet(page, t => t.go || /ng/.test(t.kind), 10000);
      A_('i1: the old schema-1 version -> plain message (古い保存の形), nothing sent', D1 && /ng/.test(D1.kind) && /古い保存の形/.test(D1.msg) && !/[A-Z_]{6,}|server:|history:/.test(D1.msg) && !calls(X, 'putcanonical').length, D1 && D1.msg);
      await page.click('#rs1sheet [data-rs1="back"]'); await waitSheet(page, t => t.rows > 0, 5000);
    }
    A_('i1: picked the 20-turn version', await pickRow(page, 20));
    const C = await waitSheet(page, t => t.go || /ng/.test(t.kind), 10000);
    A_('i1: confirmation shown (gethistory accepted: rev / kind / recordSchema 2 / serverHash)', C && C.go && /題名: 「港町の物語」/.test(C.text), C && (C.msg || C.text));
    const gh = calls(X, 'gethistory').filter(a => a.status === 200 && a.j && a.j.recordSchema === 2).pop();
    A_('i1: gethistory answered by the Worker with serverHash (the client reads it as the version hash)', gh && gh.j.rev === 2 && gh.j.kind === 'last' && /^[0-9a-f]{64}$/.test(gh.j.serverHash), gh && { st: gh.status, keys: gh.j && Object.keys(gh.j) });
    await page.click('#rs1sheet [data-rs1="go"]');
    for (let i = 0; i < 100 && !calls(X, 'putcanonical').length; i++) await sleep(100);
    const mid = await dumpLS(insp);   // after the send, before the story opens (RESTORE1 waits 900 ms)
    for (let i = 0; i < 100 && !/index\.html/.test(page.url()); i++) await sleep(100);
    const pc = calls(X, 'putcanonical')[0], hA = H0.find(h => h.turn_count === 20 && h.kind === 'last');
    INFO('putcanonical', pc && { st: pc.status, j: pc.j });
    A_('i1: exactly one putcanonical with restoreFrom; the real Worker answered 200 restored:true prerestoreRev = the replaced rev', calls(X, 'putcanonical').length === 1 && pc.status === 200 && pc.j.restored === true && pc.j.prerestoreRev === cur0.rev && pc.rf && pc.rf.rev === hA.rev, pc && { st: pc.status, j: pc.j, rf: pc.rf });
    const cur1 = X.row(S), H1 = X.hist(S), pre = H1.filter(h => h.kind === 'prerestore');
    A_('i1: D1: the story row is the 20-turn version byte for byte, rev + 1', cur1.rev === cur0.rev + 1 && cur1.blob === hA.blob && cur1.turn_count === 20, { rev: cur1.rev, tc: cur1.turn_count });
    A_('i1: D1: one \'prerestore\' row = the replaced 30-turn version (rev, hash, blob)', pre.length === 1 && pre[0].rev === cur0.rev && pre[0].content_hash === cur0.content_hash && pre[0].blob === cur0.blob, pre.map(h => [h.rev, h.turn_count]));
    A_('i1: a second listhistory confirmed the prerestore row before opening', calls(X, 'listhistory').length === 2 && calls(X, 'listhistory')[1].j.history.some(h => h.kind === 'prerestore' && h.rev === cur0.rev));
    A_('i1: the story page opened by itself', /index\.html\?.*story=sqrsint001/.test(page.url()), page.url());
    let s1 = await waitIndex(page, 60000); await sleep(3000); s1 = (await waitIndex(page, 30000)) || s1; INFO('index', s1);
    const after = await dumpLS(insp);
    A_('i1: the device story equals the restored version (turns identical to rA)', stable(turnsOf(after[BODY(S)])) === stable(rA.body.turns), { n: (turnsOf(after[BODY(S)]) || []).length });
    A_('i1: the import ended same-hash with the real Worker', s1 && s1.verdict === 'CANONICAL_SAME_HASH', s1);
    A_('i1: HOME wrote nothing for the story before the open', sameStory(before, mid, S).ok, sameStory(before, mid, S));
    // undo
    await home(page);
    A_('i1 undo: the entry shows again', await waitBtn(page, S, 20000));
    await page.click('#detail #rs1Btn');
    const L2 = await waitSheet(page, t => t.rows > 0 || /ng/.test(t.kind), 20000);
    A_('i1 undo: the list shows 「戻す前の版」', L2 && /戻す前の版/.test(L2.text), L2 && (L2.msg || L2.text));
    A_('i1 undo: picked 「戻す前の版」', await pickHint(page, '戻す前の版'));
    const C2 = await waitSheet(page, t => t.go || /ng/.test(t.kind), 10000);
    A_('i1 undo: confirmation shows 30 turns', C2 && C2.go && /30ターン/.test(C2.text), C2 && (C2.msg || C2.text));
    const n0 = calls(X, 'putcanonical').length;
    await page.click('#rs1sheet [data-rs1="go"]');
    for (let i = 0; i < 100 && calls(X, 'putcanonical').length === n0; i++) await sleep(100);
    for (let i = 0; i < 100 && !/index\.html/.test(page.url()); i++) await sleep(100);
    const pc2 = calls(X, 'putcanonical')[n0];
    A_('i1 undo: one putcanonical restoreFrom kind prerestore; Worker 200 restored:true', calls(X, 'putcanonical').length === n0 + 1 && pc2.rf && pc2.rf.kind === 'prerestore' && pc2.rf.rev === cur0.rev && pc2.status === 200 && pc2.j.restored === true, pc2 && { st: pc2.status, j: pc2.j, rf: pc2.rf });
    const cur2 = X.row(S), pre2 = X.hist(S).filter(h => h.kind === 'prerestore').map(h => h.rev).sort((a, b) => a - b);
    A_('i1 undo: D1 row is the original 30-turn version again (same blob and hash), rev + 1', cur2.rev === cur1.rev + 1 && cur2.blob === cur0.blob && cur2.content_hash === cur0.content_hash, { rev: cur2.rev });
    A_('i1 undo: D1 keeps two prerestore rows (before each restore)', stable(pre2) === stable([cur0.rev, cur1.rev]), pre2);
    let s2 = await waitIndex(page, 60000); await sleep(3000); s2 = (await waitIndex(page, 30000)) || s2;
    const after2 = await dumpLS(insp);
    A_('i1 undo: the story opened and the device equals the 30-turn version again', /index\.html/.test(page.url()) && stable(turnsOf(after2[BODY(S)])) === stable(rB.body.turns) && s2 && s2.verdict === 'CANONICAL_SAME_HASH', s2);
    // delete through the official HOME delete sheet (DL2 -> deletestory2)
    await home(page, 2500);
    const od = await page.evaluate(id => { const D = window.__v292DfixDL2; if (!D || !D.active() || !D.allowed()) return 'dl2-off'; D.openDelete([id], { source: 'home' }); return 'ok'; }, S);
    A_('i1 delete: the DL2 delete sheet opened', od === 'ok', od);
    let chk = false; for (let i = 0; i < 80 && !chk; i++) { chk = await page.evaluate(id => { const c = document.querySelector('input[data-dl2chk="' + id + '"]'); if (!c || c.disabled) return false; if (!c.checked) c.click(); return c.checked; }, S).catch(() => false); if (!chk) await sleep(250); }
    A_('i1 delete: the story is selectable in the sheet', chk, await page.evaluate(() => window.__v292DfixDL2.status().rows));
    await page.evaluate(() => { const b = document.querySelector('button[data-dl2="go"]'); if (b) b.click(); });
    for (let i = 0; i < 120 && !(X.row(S) && X.row(S).deleted); i++) await sleep(250);
    await sleep(1500);
    const del = calls(X, 'deletestory2');
    A_('i1 delete: one deletestory2 -> 200, the D1 row is a tombstone', del.length === 1 && del[0].status === 200 && X.row(S).deleted === 1, del.map(d => [d.status, d.j && d.j.errorCode]));
    A_('i1 delete: no story_history row of the story is left in D1 (prerestore included)', X.hist(S).length === 0, X.hist(S).map(h => [h.kind, h.rev]));
    const lh3 = await X.op({ op: 'listhistory', id: S });
    A_('i1 delete: listhistory now answers 404 not-found', lh3.status === 404, lh3.status);
    A_('i1: no page error, no dialog, no outside host from the Worker', !X.cons.length && !NET.length, { cons: X.cons, net: NET });
    INFO('cookie injected (browser had no cookie)', X.cookieInjected); INFO('WebKit cancelled-fetch reports while navigating', X.navCancel || 0);
  } finally { await ctx.close(); }
}

// ============================== i2: asset v2 cast grew -> refused ==============================
async function i2(browser) {
  const X = await mkWorld(), S = 'sqrsint002', T = '人が増えた物語';
  const dA = storyDevice(S, { turns: 12, perTurn: 300, side: 120, seed: 2, title: T });
  const rA0 = recordOf(dA, S), rA0Turns = JSON.stringify(rA0.body.turns);
  // version 1 (legacy) -> PREP (server mints ids) -> S2 -> S2 with one more character (the server mints its id)
  await seedStory(X, S, T, [rA0]);
  const st = [];
  const putNext = async (mut) => { const cur = X.row(S); const rec = JSON.parse(cur.blob); mut(rec); rec.schema = 2;
    const r = await X.op({ op: 'putcanonical', id: S, expectedRev: cur.rev, expectedHash: cur.content_hash, record: rec, mid: 'qa-av2-' + st.length, clientCanonicalSchemaMax: 2 }); st.push([r.status, r.json && r.json.errorCode]); return r; };
  await putNext(r => { r.body.assetIdPrep = 1; });
  await putNext(r => { r.body.assetSchema = 2; delete r.body.assetIdPrep; r.body.turns = r.body.turns.concat([{ inputType: 'DO', playerText: '進む', narrative: '霧が晴れた。' }]); });
  const old = X.row(S);
  await putNext(r => { r.body.cast.npcs = r.body.cast.npcs.concat([{ name: '新顔の男', role: '旅人', desc: '港に着いたばかり。' }]); r.body.turns = r.body.turns.concat([{ inputType: 'DO', playerText: '話す', narrative: '見知らぬ男が名乗った。' }, { inputType: 'SAY', playerText: 'だれ？', narrative: '男は笑った。' }]); });
  const cur0 = X.row(S), H0 = X.hist(S);
  INFO('seed', { st, rev: cur0.rev, hist: H0.map(h => h.kind + ':' + h.rev + ':' + h.turn_count) });
  const castN = b => { const c = JSON.parse(b).body.cast; return 1 + (c.npcs || []).length; };
  A_('i2 seed: S2 story; the newest version has one more character (with a server-minted id) than the older one', st.every(x => x[0] === 200) && JSON.parse(cur0.blob).body.assetSchema === 2 && castN(cur0.blob) === castN(old.blob) + 1 && H0.some(h => h.rev === old.rev), { st, n: [castN(old.blob), castN(cur0.blob)] });
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  try {
    // the device gets the story the way a device does: open it once and let the normal import (fix705) bring it in
    const insp = await seedCtx(ctx, X, deviceOf(X, [])), page = await newPage(ctx, X);
    await home(page);
    await page.goto(ORIGIN + '/index.html?story=' + S, { waitUntil: 'commit', timeout: 60000 });
    let s0 = await waitIndex(page, 60000); await sleep(3000); s0 = (await waitIndex(page, 30000)) || s0; INFO('first open', s0);
    const d0 = await dumpLS(insp);
    A_('i2: the first open imported the S2 story from the real Worker', d0[BODY(S)] && (turnsOf(d0[BODY(S)]) || []).length === JSON.parse(cur0.blob).body.turns.length && s0 && /CANONICAL/.test(String(s0.verdict)), { s0, mark: d0[MARK(S)] && JSON.parse(d0[MARK(S)]).state });
    await home(page);
    A_('i2: the entry shows', await waitBtn(page, S, 20000));
    const before = await dumpLS(insp);
    await page.click('#detail #rs1Btn');
    const L = await waitSheet(page, t => t.rows > 0 || /ng/.test(t.kind), 20000);
    const labels = await page.evaluate(() => [...document.querySelectorAll('#rs1sheet .rs1row')].map(b => b.textContent)); INFO('rows', labels);
    const oldTurns = JSON.parse(old.blob).body.turns.length;
    A_('i2: picked the older version (' + oldTurns + ' turns, before the new character)', await pickRow(page, oldTurns), labels);
    const C = await waitSheet(page, t => t.go || /ng/.test(t.kind), 10000);
    A_('i2: confirmation shown', C && C.go, C && (C.msg || C.text));
    await page.click('#rs1sheet [data-rs1="go"]');
    const D = await waitSheet(page, t => !t.running && !t.go && /ng|ok/.test(t.kind), 30000); INFO('message', D && D.msg);
    await sleep(1200);
    A_('i2: refused by the client before sending (the current cloud version has a character id the older version lacks): no putcanonical', calls(X, 'putcanonical').length === 0, calls(X, 'putcanonical').map(p => [p.status, p.j && p.j.errorCode]));
    A_('i2: a plain message in the sheet (登場人物 / 何も変わっていません, no raw code)', D && /ng/.test(D.kind) && /登場人物/.test(D.msg) && /何も変わっていません/.test(D.msg) && !/[A-Z_]{6,}|server:/.test(D.msg), D && D.msg);
    // the version from before the asset v2 switch (legacy cast, no ids) -> the same refusal before sending
    const legacyTurns = JSON.parse(rA0Turns).length;
    await page.click('#rs1sheet [data-rs1="close"]'); await sleep(300);   // after a refused restore the sheet offers 閉じる only; open it again
    await page.click('#detail #rs1Btn'); await waitSheet(page, t => t.rows > 0, 20000);
    A_('i2: picked the legacy version (' + legacyTurns + ' turns, before the asset v2 switch)', await pickRow(page, legacyTurns));
    const C3 = await waitSheet(page, t => t.go || /ng/.test(t.kind), 10000);
    if (C3 && C3.go) await page.click('#rs1sheet [data-rs1="go"]');
    const D3 = await waitSheet(page, t => !t.running && !t.go && /ng|ok/.test(t.kind), 30000); INFO('message 2', D3 && D3.msg);
    A_('i2: legacy version -> refused before sending with the same plain message', calls(X, 'putcanonical').length === 0 && D3 && /登場人物/.test(D3.msg) && !/[A-Z_]{6,}|server:/.test(D3.msg), D3 && D3.msg);
    // control (outside the UI): the real Worker also refuses both versions on its own (asset v2 contract) and writes nothing -> two guards for S2 stories
    const ctl = [];
    for (const h of H0.filter(h => h.rev === old.rev || h.turn_count === legacyTurns)) { const c = X.row(S);
      const r = await X.op({ op: 'putcanonical', id: S, expectedRev: c.rev, expectedHash: c.content_hash, record: JSON.parse(h.blob), restoreFrom: { rev: h.rev, kind: h.kind, hash: h.content_hash }, mid: 'qa-ctl-' + h.kind + h.rev, clientCanonicalSchemaMax: 2 });
      ctl.push([h.kind, h.rev, r.status, r.json && r.json.errorCode]); }
    A_('i2 control: the Worker alone refuses them too (409 CHARACTER_ID_REMOVED / ASSET_SCHEMA_DOWNGRADE_FORBIDDEN)', ctl.length >= 2 && ctl.every(x => x[2] === 409 && /^(CHARACTER_ID_REMOVED|ASSET_SCHEMA_DOWNGRADE_FORBIDDEN)$/.test(x[3])) && ctl.some(x => x[3] === 'CHARACTER_ID_REMOVED') && ctl.some(x => x[3] === 'ASSET_SCHEMA_DOWNGRADE_FORBIDDEN'), ctl);
    const cur1 = X.row(S), H1 = X.hist(S);
    A_('i2: D1 unchanged (row, history: no prerestore)', cur1.rev === cur0.rev && cur1.blob === cur0.blob && stable(H1) === stable(H0) && !H1.some(h => h.kind === 'prerestore'));
    A_('i2: the device story is unchanged; the story did not open', sameStory(before, await dumpLS(insp), S).ok && /home\.html/.test(page.url()));
    A_('i2: no page error, no dialog, no outside host from the Worker', !X.cons.length && !NET.length, { cons: X.cons, net: NET });
  } finally { await ctx.close(); }
}

// ============================== i3: legacy-shape story whose cast grew -> refused by the client (the Worker does not check legacy casts) ==============================
async function i3(browser) {
  const X = await mkWorld(), S = 'sqrsint003', T = '古い形の物語';
  const dA = storyDevice(S, { turns: 20, perTurn: 300, side: 120, seed: 3, title: T }), dB = storyDevice(S, { turns: 30, perTurn: 300, side: 120, seed: 3, title: T, extra: true });
  const rA = recordOf(dA, S), rB = recordOf(dB, S);
  await seedStory(X, S, T, [rA, rB]);
  const cur0 = X.row(S), H0 = X.hist(S), hA = H0.find(h => h.kind === 'last' && h.turn_count === 20);
  A_('i3 seed: legacy shape (no asset v2); the current version has 新顔の男, the 20-turn version does not', !JSON.parse(cur0.blob).body.assetSchema && cur0.blob.includes('新顔の男') && hA && !hA.blob.includes('新顔の男'), H0.map(h => [h.kind, h.rev, h.turn_count]));
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const insp = await seedCtx(ctx, X, deviceOf(X, [{ id: S, title: T, dev: dB, age: 5 * 60e3 }])), page = await newPage(ctx, X);
    await home(page);
    A_('i3: the entry shows', await waitBtn(page, S, 20000));
    const before = await dumpLS(insp);
    await page.click('#detail #rs1Btn'); await waitSheet(page, t => t.rows > 0 || /ng/.test(t.kind), 20000);
    A_('i3: picked the 20-turn version', await pickRow(page, 20));
    const C = await waitSheet(page, t => t.go || /ng/.test(t.kind), 10000);
    A_('i3: confirmation shown (J5 passed with the Worker hash)', C && C.go, C && (C.msg || C.text));
    await page.click('#rs1sheet [data-rs1="go"]');
    const D = await waitSheet(page, t => !t.running && !t.go && /ng|ok/.test(t.kind), 30000); INFO('message', D && D.msg);
    await sleep(1500);
    A_('i3: plain message (登場人物 … 何も変わっていません), no code', D && /ng/.test(D.kind) && /登場人物/.test(D.msg) && /何も変わっていません/.test(D.msg) && !/[A-Z_]{6,}|server:/.test(D.msg), D && D.msg);
    A_('i3: no putcanonical sent', calls(X, 'putcanonical').length === 0, calls(X, 'putcanonical').length);
    const cur1 = X.row(S);
    A_('i3: D1 unchanged (row and history, no prerestore)', cur1.rev === cur0.rev && cur1.blob === cur0.blob && stable(X.hist(S)) === stable(H0));
    A_('i3: the device story is unchanged; the story did not open', sameStory(before, await dumpLS(insp), S).ok && /home\.html/.test(page.url()));
    A_('i3: no page error, no dialog, no outside host from the Worker', !X.cons.length && !NET.length, { cons: X.cons, net: NET });
    // control (outside the UI, last step): the real Worker candidate alone ACCEPTS this restore for a legacy cast -> the client check is the only guard here
    const r = await X.op({ op: 'putcanonical', id: S, expectedRev: cur0.rev, expectedHash: cur0.content_hash, record: JSON.parse(hA.blob), restoreFrom: { rev: hA.rev, kind: hA.kind, hash: hA.content_hash }, mid: 'qa-ctl-i3', clientCanonicalSchemaMax: 2 });
    A_('i3 control: the Worker alone takes it (200 restored:true) - documents why the client refuses', r.status === 200 && r.json.restored === true, { st: r.status, j: r.json && (r.json.errorCode || r.json.restored) });
  } finally { await ctx.close(); }
}

const RUN = { i1, i2, i3 };
for (const [bname, bt] of [['chromium', pw.chromium], ['webkit', pw.webkit]]) {
  if (ONLY && ONLY !== bname) continue;
  for (const sc of SCS) {
    TAG = bname + '/' + sc; const t0 = Date.now();
    const browser = await bt.launch(bname === 'chromium' ? { args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>'] } : {});
    try { await RUN[sc](browser); } catch (e) { A_('scenario ran', false, String(e && e.stack || e)); }
    finally { await browser.close(); INFO('time', Math.round((Date.now() - t0) / 1000) + ' s'); }
  }
}
const by = {}; for (const r of R) { const k = r.tag; by[k] = by[k] || { p: 0, f: 0 }; r.ok ? by[k].p++ : by[k].f++; }
LOG('\nSUMMARY (real Worker ' + path.basename(WFILE) + ')'); for (const k of Object.keys(by)) LOG('  ' + k.padEnd(18) + ' ' + by[k].p + ' PASS / ' + by[k].f + ' FAIL');
const fails = R.filter(r => !r.ok); LOG((R.length - fails.length) + ' PASS / ' + fails.length + ' FAIL');
process.exit(fails.length ? 1 : 0);
