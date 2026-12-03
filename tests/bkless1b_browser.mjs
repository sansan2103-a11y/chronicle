// BKLESS1B (stage B dry-run, GPT #127-ZQ) on the real HOME page in real browsers (Chromium / WebKit; optional, needs Playwright -> NOT registered
// in run_all.mjs; the node unit test tests/bkless1b.test.mjs is). Same rig as tests/restore1_browser.mjs (copied helpers): real site files served
// from disk on a made-up https://*.pages.dev origin, /api/* answered by an in-memory server (auth/me = owner, getstory / listshadow / listhistory /
// vault2status), everything else aborted. Synthetic stories only. Nothing on disk changes.
// Scenario: one synced story (CLEAN marker) with old device backups:
//   generation without h = history version (covered) / generation without h not on the server (kept) / guard backup = history version (covered) /
//   saveto backup with an extra top-level field (kept: loss-extra-top) + a second story without backups.
//   HOME?census=1 with v292DfixBKLESS1BDelayMs=1500 -> one automatic dry-run -> the census note shows
//   「クラウドと同じと確かめられた古い控え: 2 件・…（まだ消していません）」; exactly one listhistory (for the story with backups); no story write;
//   localStorage byte-identical afterwards (nothing deleted); the line carries no id.
// sc2 (B2, GPT #127-ZR): the same world with the served BKLESS1B patched to BKB2_GO = true (the shipped file stays false) and the test key
//   v292DfixBKLESS1B2Only = the story id: HOME runs once -> one putdevold for the generation not in the cloud (record = the device V2 record,
//   deviceHash == the hash the fake server computes) -> listhistory read-back shows the devold row -> the entry is removed from the same __gen_ array;
//   every other backup / slot key byte-identical; the census line says 「預けた 1・同じ版あり 0・外した 1 件」.
// sc3 (PRUNE1, Owner ruling 2026-12-03 20:17): the shipped file (BKB_PRUNE_GO = true; sc1 / sc2 are served with it patched off): HOME runs once and
//   releases the old backups of the CLEAN story whose current body hashes to the marker fingerprint (2 generations + the guard backup), keeps the
//   saveto backup with an extra top-level field, reads no history; bodies / markers / the other story byte-identical; census 「消した古い控え: 3 件」.
// usage: node tests/bkless1b_browser.mjs [--only=chromium|webkit] [--verbose]
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import crypto from 'node:crypto';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), site = path.join(here, '..');
const args = process.argv.slice(2), opt = n => { const a = args.find(x => x === '--' + n || x.startsWith('--' + n + '=')); return a === undefined ? null : (a.includes('=') ? a.split('=').slice(1).join('=') : true); };
const VERBOSE = !!opt('verbose'), ONLY = opt('only');
let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch (e) { console.log('SKIP: playwright is not installed'); process.exit(3); }

const HOST = 'bkless1b-qa.pages.dev', ORIGIN = 'https://' + HOST, ACCT = 'acc_qa_bkb1';
const BODY = id => 'chr6_slot_' + id, MARK = id => 'v292Dfix402_f781g_' + id;
const sha = s => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const stable = v => { if (v === undefined) return 'null'; if (v === null || typeof v !== 'object') return JSON.stringify(v); if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}'; };
const clone = o => JSON.parse(JSON.stringify(o));
const snippetOf = b => { try { const t = b.turns; if (!t || !t.length) return ''; const l = t[t.length - 1] || {}; return String(l.narrative || l.text || l.n || '').slice(0, 200); } catch (e) { return ''; } };
const hashOf = (id, rec) => sha(stable({ schema: 2, id, title: rec.title, deleted: false, body: rec.body, sidecar: rec.sidecar, turnCount: rec.body.turns.length, snippet: snippetOf(rec.body) }));
const LINES = ['潮の匂いが路地の奥まで届いていた。', '千代は帳場の灯りを少しだけ絞った。', '遠くで汽笛が二度鳴り、犬が吠えた。', '濡れた石段に、誰かの足跡が残っている。', '凪は懐の手紙を確かめ、歩き出した。', '戸の向こうで、低い話し声が途切れた。'];
const prose = (seed, n) => { let s = ''; for (let i = 0; s.length < n; i++) s += LINES[(seed + i * 7) % LINES.length]; return s.slice(0, n); };
const bodyOf = (turns, extra) => JSON.stringify(Object.assign({ cfg: { authorNote: '港町の一夜。', toneKey: 'calm', outLen: 'mid' }, cast: { hero: { name: '凪', gender: 'f' }, npcs: [{ name: '千代', role: '宿の主' }] }, scene: { loc: '波止場', time: '夜' },
  turns: Array.from({ length: turns }, (_, i) => ({ inputType: i % 2 ? 'SAY' : 'DO', playerText: '行動' + (i + 1), narrative: '第' + (i + 1) + '場。' + prose(i, 300) })), mode: 'x' }, extra || {}));
const NOW = Date.now(), HOUR = 3600e3;
function side(id) { return { ['chr6_relations_' + id]: JSON.stringify({ 千代: '知人' }), ['v292Dfix307Roster_slot_' + id]: JSON.stringify([{ name: '千代', status: 'alive' }]), ['v292aiInstr_slot_' + id]: '語りは落ち着いた三人称で。' }; }
function recordOf(dev, id, raw) {   // real fix743 builder in a throwaway vm; raw = the body to read as chr6_slot_<id>
  const data = new Map(Object.entries(dev)); if (raw != null) data.set(BODY(id), raw);
  const w = { localStorage: { getItem: k => (data.has(String(k)) ? data.get(String(k)) : null) }, console: { log() {}, warn() {} } }; w.window = w; vm.createContext(w);
  vm.runInContext(fs.readFileSync(path.join(site, 'v292Dfix743-cc2-client.js'), 'utf8'), w, { filename: 'v292Dfix743-cc2-client.js' });
  const b = w.__v292DfixCC2.buildSchema2Record({ nativeGet: k => w.localStorage.getItem(k) }, id); if (!b.record) throw new Error('fixture: ' + JSON.stringify(b.hold)); return clone(b.record);
}
function world() {
  const X = 'sqbkbmain1', Y = 'sqbkbothr2', dev = {}, t = new Date(NOW - 50 * HOUR).toISOString();
  Object.assign(dev, side(X), side(Y));
  dev.chr6_slots_meta = JSON.stringify([{ id: X, name: '港町の物語', key: BODY(X), updatedAt: t, createdAt: t, lastOpenedAt: t }, { id: Y, name: 'ほかの物語', key: BODY(Y), updatedAt: t, createdAt: t, lastOpenedAt: t }]);
  const cur = bodyOf(12), vA = bodyOf(10), vB = bodyOf(9, { mode: 'y' }), vC = bodyOf(11), vD = bodyOf(11, { longmem: { a: 1 } });
  dev[BODY(X)] = cur; dev[BODY(Y)] = bodyOf(3);
  const rCur = recordOf(dev, X), rY = recordOf(dev, Y), hCur = hashOf(X, rCur);
  dev[MARK(X)] = JSON.stringify({ v: 1, storyId: X, state: 'CLEAN', localGeneration: 2, lastConfirmed: { serverRev: 7, fingerprint: hCur }, inFlightSave: null });
  dev[MARK(Y)] = JSON.stringify({ v: 1, storyId: Y, state: 'CLEAN', localGeneration: 2, lastConfirmed: { serverRev: 2, fingerprint: hashOf(Y, rY) }, inFlightSave: null });
  dev['__gen_chr6_slot_' + X] = JSON.stringify([{ t: NOW - 3 * HOUR, turns: 10, data: vA }, { t: NOW - 4 * HOUR, turns: 9, data: vB }]);
  dev['chr6_bk_guard_' + X + '_' + (NOW - 5 * HOUR)] = vC;
  dev['chr6_bk_saveto_' + X + '_' + (NOW - 6 * HOUR)] = vD;
  dev.v292Dfix837_sess = JSON.stringify({ sid: 'cookie', acct: ACCT, ent: 'owner', ts: Date.now() });
  dev.v292DfixSTORE1Log = JSON.stringify({ v: 1, runs: [], evAuto: { v: 1, lastTry: Date.now(), q: [], last: null } });   // keep the automatic eviction quiet
  dev.v292DfixBKLESS1BDelayMs = '1500';
  const srv = { [X]: { ok: true, id: X, authority: 'canonical', locked: false, deleted: false, rev: 7, recordSchema: 2, serverHash: hCur, record: rCur, updatedAt: NOW - 50 * HOUR },
    [Y]: { ok: true, id: Y, authority: 'canonical', locked: false, deleted: false, rev: 2, recordSchema: 2, serverHash: hashOf(Y, rY), record: rY, updatedAt: NOW - 50 * HOUR } };
  const hist = { [X]: [{ kind: 'last', rev: 6, savedAt: NOW - 2 * HOUR, turnCount: 11, serverHash: hashOf(X, recordOf(dev, X, vC)) }, { kind: 'spaced', rev: 4, savedAt: NOW - 5 * HOUR, turnCount: 10, serverHash: hashOf(X, recordOf(dev, X, vA)) },
    { kind: 'preshrink', rev: 3, savedAt: NOW - 6 * HOUR, turnCount: 11, serverHash: hashOf(X, recordOf(dev, X, vD)) }], [Y]: [] };
  return { X, Y, dev, srv, hist };
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function mkServer(w0) {
  const W = { srv: w0.srv, hist: w0.hist, api: [], blocked: [], writes: [], cons: [], puts: [], patchB2: false, prune: false };
  W.handle = async route => {
    const req = route.request(), u = new URL(req.url());
    if (u.hostname !== HOST) { W.blocked.push(u.hostname); return route.abort(); }
    if (u.pathname === '/v292DfixBKLESS1B-old.js') { let src = fs.readFileSync(path.join(site, 'v292DfixBKLESS1B-old.js'), 'utf8');   /* PRUNE1: served with the prune constant off unless the scenario is the shipped prune (sc3) */
      if (src.split('var BKB_PRUNE_GO = true;').length !== 2) throw new Error('BKB_PRUNE_GO = true not found');
      if (!W.prune) src = src.replace('var BKB_PRUNE_GO = true;', 'var BKB_PRUNE_GO = false;');
      if (W.patchB2) { if (src.split('var BKB2_GO = false;').length !== 2) throw new Error('BKB2_GO = false not found'); src = src.replace('var BKB2_GO = false;', 'var BKB2_GO = true;'); }
      return route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', headers: { 'Cache-Control': 'no-store' }, body: src }); }
    if (u.pathname === '/__seed.html') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><meta charset="utf-8"><title>seed</title>' });
    if (u.pathname.indexOf('/api/') === 0) {
      let op = null, body = null; try { body = JSON.parse(req.postData() || 'null'); op = body && body.op; } catch (e) {}
      const rec = { p: u.pathname, op: op || null, id: body && body.id || null }; W.api.push(rec);
      const send = (status, j) => route.fulfill({ status, contentType: 'application/json', headers: { Date: new Date().toUTCString() }, body: JSON.stringify(j) });
      const NF = () => send(404, { ok: false, shadow: true, error: 'story shadow not found', errorCode: 'not-found' });
      if (u.pathname === '/api/auth/me') return send(200, { ok: true, accountId: ACCT, entitlement: 'owner', status: 'active', features: {} });
      if (u.pathname === '/api/save' && op === 'getstory') { const s = W.srv[body.id]; return s ? send(200, s) : NF(); }
      if (u.pathname === '/api/save' && op === 'listshadow') return send(200, { ok: true, stories: Object.keys(W.srv).map(id => { const s = W.srv[id]; return { id, title: s.record.title, rev: s.rev, serverHash: s.serverHash, authority: 'canonical', deleted: false, locked: false, updatedAt: s.updatedAt, turnCount: s.record.body.turns.length }; }) });
      if (u.pathname === '/api/save' && op === 'vault2visible') { const ids = Array.isArray(body.ids) ? body.ids.slice(0, 1000) : []; return send(200, { ok: true, hasVault: false, visible: ids, acct: ACCT }); }
      if (u.pathname === '/api/save' && op === 'vault2status') return send(200, { ok: true, vault2: true, hasVault: false, unlocked: false });
      if (u.pathname === '/api/save' && op === 'meta') return send(200, { ok: true, meta: null });
      if (u.pathname === '/api/save' && op === 'listhistory') { if (!W.srv[body.id]) return NF(); return send(200, { ok: true, shadow: true, id: body.id, history: W.hist[body.id] || [], historyOn: true, copyable: true }); }
      if (u.pathname === '/api/save' && op === 'putdevold' && W.patchB2) { W.puts.push(body); const h = hashOf(body.id, body.record), hs = W.hist[body.id] || (W.hist[body.id] = []);
        if (body.deviceHash !== h) return send(409, { ok: false, errorCode: 'devold-hash-mismatch', serverHash: h });
        const ex = hs.find(r => r.kind === 'devold' && r.serverHash === h); if (ex) return send(200, { ok: true, dup: true, kind: ex.kind, rev: ex.rev, serverHash: h });   /* Worker v46.63: dup only against devold rows */
        const rev = hs.filter(r => r.kind === 'devold').reduce((m, r) => Math.max(m, r.rev), 0) + 1; hs.push({ kind: 'devold', rev, savedAt: body.savedAt || Date.now(), turnCount: body.record.body.turns.length, serverHash: h });
        return send(200, { ok: true, shadow: true, id: body.id, kind: 'devold', rev, serverHash: h, dup: false }); }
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
const dumpLS = p => p.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
const R = []; let TAG = '';
const A = (name, ok, d) => { R.push({ tag: TAG, name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + '[' + TAG + '] ' + name + (d !== undefined && (!ok || VERBOSE) ? '  -> ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')); };
const INFO = (name, d) => console.log('INFO [' + TAG + '] ' + name + '  -> ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 1200));
const STORY_WRITE = /^(putcanonical|putstory|promote|delete|forceput|put$|save$)/;

async function sc1(browser) {
  const w = world(), W = mkServer(w);
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  try {
    await ctx.route('**/*', W.handle);
    const insp = await ctx.newPage(); await insp.goto(ORIGIN + '/__seed.html');
    await insp.evaluate(e => { localStorage.clear(); for (const k in e) localStorage.setItem(k, e[k]); }, w.dev);
    const page = await ctx.newPage(); page.on('pageerror', e => W.cons.push('PAGEERROR ' + String(e && e.message || e).slice(0, 160))); page.on('dialog', d => { W.cons.push('DIALOG ' + d.message().slice(0, 120)); d.dismiss().catch(() => {}); });
    const before = await dumpLS(insp);
    await page.goto(ORIGIN + '/home.html?census=1', { waitUntil: 'load', timeout: 60000 });
    let line = null, s = null;
    for (let i = 0; i < 120 && !line; i++) { await sleep(250); line = await page.evaluate(() => { const d = document.querySelector('#note .note[data-ext="bkless1b"]'); return d && /確かめられた/.test(d.textContent) ? d.textContent : null; }).catch(() => null); }
    s = await page.evaluate(() => window.__v292DfixBKLESS1B && window.__v292DfixBKLESS1B.last()).catch(() => null);
    INFO('summary', s); INFO('line', line);
    A('BKLESS1B on for the owner account (BKLESS1 owner stage)', await page.evaluate(() => { const w = window.__v292DfixBKLESS1B.who(); return w.on === true && w.why === 'owner'; }));
    A('dry-run: 2 covered (generation = history spaced rev 4, guard backup = history last rev 6), kept: not-in-cloud 1 + loss-extra-top 1', s && s.covered === 2 && s.byKind.gen === 1 && s.byKind.guard === 1 && s.kept['not-in-cloud'] === 1 && s.kept['loss-extra-top'] === 1, s);
    A('census line shown: 「クラウドと同じと確かめられた古い控え: 2 件・約 …K 字（まだ消していません）」, no id', !!line && /クラウドと同じと確かめられた古い控え: 2 件・約 \d+K 字（まだ消していません）/.test(line) && !line.includes(w.X) && !line.includes(w.Y), line);
    A('B2 dry-run (shipped): 「クラウドへ預けられる古い控え: 1 件・…（まだ預けていません）」, no putdevold', s && s.deposit === 1 && /クラウドへ預けられる古い控え: 1 件・約 \d+K 字（まだ預けていません）/.test(line || '') && W.api.filter(a => a.op === 'putdevold').length === 0, { dep: s && s.deposit, line });
    const lh = W.api.filter(a => a.op === 'listhistory');
    A('exactly one listhistory (the story with backups), none for the other story', lh.length === 1 && lh[0].id === w.X, lh);
    await sleep(2000);
    const after = await dumpLS(insp);
    const bk = Object.keys(before).filter(k => /^(chr6_bk_|__gen_|chr6_slot_)/.test(k));
    A('nothing deleted or changed: every backup / generation / slot key byte-identical', bk.length === 5 && bk.every(k => after[k] === before[k]), bk.filter(k => after[k] !== before[k]));
    A('no story write to the server, no page error, no dialog', !W.writes.some(x => STORY_WRITE.test(String(x))) && !W.cons.length, { writes: W.writes, cons: W.cons });
    INFO('other hosts aborted by the rig (never reached a network)', [...new Set(W.blocked)]);
  } finally { await ctx.close(); }
}
async function sc2(browser) {
  const w = world(), W = mkServer(w); W.patchB2 = true; w.dev.v292DfixBKLESS1B2Only = w.X;
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  try {
    await ctx.route('**/*', W.handle);
    const insp = await ctx.newPage(); await insp.goto(ORIGIN + '/__seed.html');
    await insp.evaluate(e => { localStorage.clear(); for (const k in e) localStorage.setItem(k, e[k]); }, w.dev);
    const page = await ctx.newPage(); page.on('pageerror', e => W.cons.push('PAGEERROR ' + String(e && e.message || e).slice(0, 160))); page.on('dialog', d => { W.cons.push('DIALOG ' + d.message().slice(0, 120)); d.dismiss().catch(() => {}); });
    const before = await dumpLS(insp);
    await page.goto(ORIGIN + '/home.html?census=1', { waitUntil: 'load', timeout: 60000 });
    let line = null;
    for (let i = 0; i < 120 && !line; i++) { await sleep(250); line = await page.evaluate(() => { const ds = [...document.querySelectorAll('#note .note[data-ext="bkless1b"]')]; const d = ds.find(x => /預けた/.test(x.textContent)); return d ? d.textContent : null; }).catch(() => null); }
    const s = await page.evaluate(() => window.__v292DfixBKLESS1B && window.__v292DfixBKLESS1B.last()).catch(() => null);
    INFO('summary', s); INFO('line', line);
    const pd = W.api.filter(a => a.op === 'putdevold');
    A('B2 (served constant true + test key): exactly one putdevold, for this story', pd.length === 1 && pd[0].id === w.X && W.puts.length === 1, pd);
    const p = W.puts[0] || {};
    A('putdevold: deviceHash == the server-computed hash of the sent record; body keys = op, id, record, deviceHash, clientCanonicalSchemaMax, savedAt', p.deviceHash === hashOf(w.X, p.record || {}) && JSON.stringify(Object.keys(p).sort()) === JSON.stringify(['clientCanonicalSchemaMax', 'deviceHash', 'id', 'op', 'record', 'savedAt']), Object.keys(p));
    A('run: deposited 1, released 1; census 「預けた 1・同じ版あり 0・外した 1 件」, no id', s && s.b2run && s.b2run.deposited === 1 && s.b2run.released === 1 && !!line && /預けた 1・同じ版あり 0・外した 1 件/.test(line) && !line.includes(w.X), { run: s && s.b2run, line });
    A('read-back: two listhistory (survey + read-back), the devold row is on the server', W.api.filter(a => a.op === 'listhistory').length === 2 && (W.hist[w.X] || []).some(r => r.kind === 'devold' && r.serverHash === p.deviceHash));
    await sleep(1000);
    const after = await dumpLS(insp), gk = '__gen_chr6_slot_' + w.X;
    const ga = JSON.parse(after[gk] || '[]'), gb = JSON.parse(before[gk] || '[]');
    A('the deposited generation entry is removed from the same __gen_ array (the covered one stays)', gb.length === 2 && ga.length === 1 && ga[0].data === gb[0].data, { before: gb.length, after: ga.length });
    const bk = Object.keys(before).filter(k => /^(chr6_bk_|chr6_slot_)/.test(k));
    A('every other backup / slot key byte-identical', bk.length === 4 && bk.every(k => after[k] === before[k]), bk.filter(k => after[k] !== before[k]));
    A('no story write (putcanonical / putstory / delete), no page error, no dialog', !W.writes.some(x => STORY_WRITE.test(String(x))) && !W.cons.length, { writes: W.writes, cons: W.cons });
  } finally { await ctx.close(); }
}
async function sc3(browser) {   // PRUNE1 (Owner ruling 2026-12-03 20:17): the shipped file (prune on) releases old backups of the CLEAN story on HOME, no cloud read
  const w = world(), W = mkServer(w); W.prune = true;
  /* PRUNE1 r4 (Owner decision B): kind 'pull' backups of the CLEAN story (HOME pull-ahead wrapper with a longer body, fix469 of another first turn) + unrelated chr6_bk_ keys */
  const PK = { ['chr6_bk_home_pull_ahead_' + (NOW - 7 * HOUR) + '_' + BODY(w.X)]: JSON.stringify({ at: NOW - 7 * HOUR, reason: 'fix659-adopt-cloud', ls: { [BODY(w.X)]: bodyOf(14) } }),
    ['chr6_bk_fix469_' + BODY(w.X)]: JSON.stringify(Object.assign(JSON.parse(bodyOf(13)), { turns: [{ inputType: 'DO', playerText: '別', narrative: '別の始まり。' }] })) };
  const UNREL = { chr6_bk_fix680: bodyOf(3), ['chr6_bk_cloudsync_del_' + NOW]: '{}', ['chr6_bk_home_meta_' + NOW]: '[]' };
  Object.assign(w.dev, PK, UNREL);
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  try {
    await ctx.route('**/*', W.handle);
    const insp = await ctx.newPage(); await insp.goto(ORIGIN + '/__seed.html');
    await insp.evaluate(e => { localStorage.clear(); for (const k in e) localStorage.setItem(k, e[k]); }, w.dev);
    const page = await ctx.newPage(); page.on('pageerror', e => W.cons.push('PAGEERROR ' + String(e && e.message || e).slice(0, 160))); page.on('dialog', d => { W.cons.push('DIALOG ' + d.message().slice(0, 120)); d.dismiss().catch(() => {}); });
    const before = await dumpLS(insp);
    await page.goto(ORIGIN + '/home.html?census=1', { waitUntil: 'load', timeout: 60000 });
    let line = null;
    for (let i = 0; i < 120 && !line; i++) { await sleep(250); line = await page.evaluate(() => { const ds = [...document.querySelectorAll('#note .note[data-ext="bkless1b"]')]; const d = ds.find(x => /消した古い控え/.test(x.textContent)); return d ? d.textContent : null; }).catch(() => null); }
    const st = await page.evaluate(() => window.__v292DfixBKLESS1B && window.__v292DfixBKLESS1B.status()).catch(() => null);
    INFO('status', st && { auto: st.auto, released: st.released, refused: st.refused }); INFO('line', line);
    A('PRUNE: the HOME auto run releases (code run-release): 5 released (2 generations + the guard backup + 2 pull backups, r4), nothing refused', st && st.auto && st.auto.code === 'run-release' && st.released === 5 && JSON.stringify(st.refused) === '{}', st && { auto: st.auto, released: st.released, refused: st.refused });
    A('PRUNE census line: 「消してよい古い控え（今の版はクラウドに保存済み）: 5 件…／消した古い控え: 5 件…（…置き換え前 2）」, kept loss-extra-top 1, no id', !!line && /消してよい古い控え（今の版はクラウドに保存済み）: 5 件・約 \d+K 字／消した古い控え: 5 件/.test(line) && /・置き換え前 2）/.test(line) && /loss-extra-top 1/.test(line) && !line.includes(w.X) && !line.includes(w.Y), line);
    A('PRUNE: no listhistory, no putdevold (no cloud read for the old backups)', W.api.filter(a => a.op === 'listhistory' || a.op === 'putdevold').length === 0, W.api.filter(a => a.op === 'listhistory' || a.op === 'putdevold'));
    await sleep(1000);
    const after = await dumpLS(insp), gk = '__gen_chr6_slot_' + w.X, gd = 'chr6_bk_guard_', sv = 'chr6_bk_saveto_';
    A('PRUNE: both generation entries removed from the same __gen_ array (key kept, now [])', after[gk] === '[]', after[gk] && after[gk].slice(0, 60));
    const kG = Object.keys(before).filter(k => k.startsWith(gd)), kS = Object.keys(before).filter(k => k.startsWith(sv));
    A('PRUNE: the guard backup removed; the saveto backup with an extra top-level field kept byte-identical', kG.length === 1 && !(kG[0] in after) && kS.length === 1 && after[kS[0]] === before[kS[0]], { kG, kS });
    A('PRUNE r4: the pull-ahead and fix469 backups removed; unrelated chr6_bk_ keys (fix680 / cloudsync_del / home_meta) byte-identical', Object.keys(PK).every(k => !(k in after)) && Object.keys(UNREL).every(k => after[k] === before[k]), { pk: Object.keys(PK).filter(k => k in after), un: Object.keys(UNREL).filter(k => after[k] !== before[k]) });
    const keep = Object.keys(before).filter(k => !k.startsWith(gd) && k !== gk && !(k in PK) && !/^v292Dfix(562|569|660)|^v292DfixSTORE1|^v292DfixBKLESS1B/.test(k) && /^(chr6_|v292Dfix402_|v292Dfix307|v292aiInstr)/.test(k));
    A('PRUNE: the current bodies, side keys, sync markers and the other story byte-identical', keep.length >= 9 && keep.every(k => after[k] === before[k]), keep.filter(k => after[k] !== before[k]));
    A('PRUNE: no story write to the server, no page error, no dialog', !W.writes.some(x => STORY_WRITE.test(String(x))) && !W.cons.length, { writes: W.writes, cons: W.cons });
  } finally { await ctx.close(); }
}
for (const [bname, bt] of [['chromium', pw.chromium], ['webkit', pw.webkit]]) {
  if (ONLY && ONLY !== bname) continue;
  TAG = bname; const t0 = Date.now();
  const browser = await bt.launch();
  try { await sc1(browser); } catch (e) { A('scenario ran', false, String(e && e.stack || e)); }
  try { await sc2(browser); } catch (e) { A('scenario 2 (B2) ran', false, String(e && e.stack || e)); }
  try { await sc3(browser); } catch (e) { A('scenario 3 (PRUNE1) ran', false, String(e && e.stack || e)); }
  finally { await browser.close(); INFO('time', Math.round((Date.now() - t0) / 1000) + ' s'); }
}
const fails = R.filter(r => !r.ok); console.log((R.length - fails.length) + ' PASS / ' + fails.length + ' FAIL');
process.exit(fails.length ? 1 : 0);
