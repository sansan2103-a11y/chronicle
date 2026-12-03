// RESTORE1 (CLOUDHIST1 restore: 「前の版に戻す」 on HOME) in real browsers (Chromium and WebKit; optional, needs Playwright -> NOT registered in run_all.mjs).
// Same rig as tests/archive1_browser.mjs (copied helpers): real site files served from disk on a made-up https://*.pages.dev origin,
// /api/* answered by an in-memory server, everything else aborted. Synthetic stories only. Nothing on disk is changed.
// The in-memory server also answers listhistory / gethistory / putcanonical like Worker v46.59-restore1 (owner account):
//   putcanonical = strict CAS on rev + hash; a normal save moves the version it replaces to the 'last' history entry, rev + 1.
//   putcanonical with restoreFrom = { rev, kind, hash } (RESTORE1 r2 / GPT #127-ZJ): the history row must exist (restore-unavailable), its hash and
//   record must equal the sent record (restore-mismatch: no client edits, no sidecar merge); the replaced version becomes a 'prerestore' row
//   (newest 2 kept; normal saves never touch them); answer { restored: true, prerestoreRev }. Error codes can be injected.
// RESTORE1 is switched on with the test key v292DfixRESTORE1On='1' (or --mode=owner: served copy with RS_OWNER_GO = true, no key).
// Scenarios (--sc=r1,...):
//   r1  list + restore: the entry shows for a synced story that is open-recently / the active slot; the sheet lists the versions as
//       「◯月◯日 ◯:◯◯・◯ターン」 (same rev in two kinds = one row); choosing one asks in the app's sheet; exactly one putcanonical
//       (expected = current rev / hash, current title, the chosen version's body); the replaced version becomes 'last' on the server;
//       HOME writes nothing; the story opens and the normal import (fix705) makes the device equal to the chosen version; other story untouched.
//   r2  failures: gethistory 500 / a broken history record / putcanonical 409 / putcanonical lost (network) -> message, device unchanged,
//       server unchanged (409 / lost: the one putcanonical was refused or never arrived); import failure after the restore
//       (fix705 fault injection v292Dfix781dQaThrow) -> device unchanged, and the next open imports the restored version.
//   r3  Vault: hidden story while unlocked -> no entry, openSheet refused, no listhistory / gethistory; locked -> same; a visible story of the
//       same Vault account shows the entry.
//   r4  access: non-owner (key set) -> nothing; kill v292DfixRESTORE1Off -> no global, no entry; owner without key (stage closed) -> nothing.
//   r5  other tab / unsynced: story open in another tab (story-open lock) -> refused before listing; lock taken after listing -> refused
//       at 「この版に戻す」 with no putcanonical; DIRTY marker -> refused before listing.
//   r6  narrow screen (390 px): the card 「…」 menu has 「前の版に戻す」 and opens the same sheet.
//   r7  r2 additions (GPT #127-ZJ): device copy differs from the last confirmed hash (J5) -> refused, no send; the 4 restore error codes ->
//       plain message, device and server unchanged; restored without a 'prerestore' row / old Worker without restored:true -> not opened;
//       response lost after the server applied it -> no resend, readback verifies, opens; a real 25 s timeout -> 「結果を確かめています」, no resend.
//   r8  r4 (independent review): legacy-shape story whose current version has one more character than the chosen version -> refused before
//       sending (plain message, nothing changes); the sheet closed right after the success message -> the story does not open.
// usage: node tests/restore1_browser.mjs [--only=chromium|webkit] [--sc=r1,r2] [--mode=owner] [--verbose]
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import crypto from 'node:crypto';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), site = path.join(here, '..');
const args = process.argv.slice(2), opt = n => { const a = args.find(x => x === '--' + n || x.startsWith('--' + n + '=')); return a === undefined ? null : (a.includes('=') ? a.split('=').slice(1).join('=') : true); };
const VERBOSE = !!opt('verbose'), ONLY = opt('only');
const MODE = opt('mode') === 'owner' ? 'owner' : 'key';
const ALL_SC = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8'];
const SCS = opt('sc') ? String(opt('sc')).split(',') : ALL_SC;
let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch (e) { console.log('SKIP: playwright is not installed'); process.exit(3); }

const HOST = 'restore1-qa.pages.dev', ORIGIN = 'https://' + HOST, ACCT = 'acc_qa_rest1';
const BODY = id => 'chr6_slot_' + id, MARK = id => 'v292Dfix402_f781g_' + id;
const sha = s => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const stable = v => { if (v === undefined) return 'null'; if (v === null || typeof v !== 'object') return JSON.stringify(v); if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}'; };
const clone = o => JSON.parse(JSON.stringify(o));
const snippetOf = b => { try { const t = b.turns; if (!t || !t.length) return ''; const l = t[t.length - 1] || {}; return String(l.narrative || l.text || l.n || '').slice(0, 200); } catch (e) { return ''; } };
const hashOf = (id, rec) => sha(stable({ schema: 2, id, title: rec.title, deleted: false, body: rec.body, sidecar: rec.sidecar, turnCount: rec.body.turns.length, snippet: snippetOf(rec.body) }));
const LINES = ['潮の匂いが路地の奥まで届いていた。', '千代は帳場の灯りを少しだけ絞った。', '遠くで汽笛が二度鳴り、犬が吠えた。', '濡れた石段に、誰かの足跡が残っている。', '凪は懐の手紙を確かめ、歩き出した。', '戸の向こうで、低い話し声が途切れた。'];
const prose = (seed, n) => { let s = ''; for (let i = 0; s.length < n; i++) s += LINES[(seed + i * 7) % LINES.length]; return s.slice(0, n); };
function storyDevice(id, o) {   // same shape as tests/archive1_browser.mjs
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
function serverOf(dev, id, rev) {   // real fix743 builder in a throwaway vm (same as archive1_browser / hydrb1_browser)
  const data = new Map(Object.entries(dev)), ls = { getItem: k => (data.has(String(k)) ? data.get(String(k)) : null), setItem() {}, removeItem() {} };
  const w = { localStorage: ls, console: { log() {}, warn() {} } }; w.window = w; vm.createContext(w);
  vm.runInContext(fs.readFileSync(path.join(site, 'v292Dfix743-cc2-client.js'), 'utf8'), w, { filename: 'v292Dfix743-cc2-client.js' });
  const built = w.__v292DfixCC2.buildSchema2Record({ nativeGet: k => ls.getItem(k) }, id); if (!built.record) throw new Error('fixture: ' + JSON.stringify(built.hold));
  const rec = clone(built.record);
  return { status: 200, j: { ok: true, id, authority: 'canonical', locked: false, deleted: false, rev, recordSchema: 2, serverHash: hashOf(id, rec), record: rec } };
}
const HOUR = 3600e3, MIN = 60e3, NOW = Date.now();
const dataOf = (s, perTurn, turns) => storyDevice(s.id, { turns: turns || s.turns || 30, perTurn, side: 200, seed: s.seed, title: s.title, extra: !turns && !!s.extra });   // s.extra: the current version has one more character than every history version
// s = { id, title, age, active, dirty, turns, rev, hist: [{ kind, rev, turns, ago }] }
function world(list, perTurn) {
  const dev = {}, srv = {}, hist = {}, meta = [];
  list.forEach((s, i) => { s.seed = s.seed || (i + 1);
    const d = dataOf(s, perTurn), rev = s.rev || 5, cur = serverOf(d, s.id, rev); cur.j.updatedAt = NOW - (s.age || HOUR);
    srv[s.id] = cur;
    hist[s.id] = (s.hist || []).map(h => { const x = serverOf(dataOf(s, perTurn, h.turns), s.id, h.rev); return { kind: h.kind, rev: h.rev, savedAt: NOW - h.ago, turnCount: h.turns, hash: x.j.serverHash, j: x.j }; });
    for (const k in d) if (k !== 'chr6_slots_meta') dev[k] = d[k];
    const t = new Date(NOW - s.age).toISOString(); meta.push({ id: s.id, name: s.title, key: BODY(s.id), updatedAt: t, createdAt: new Date(NOW - 400 * HOUR).toISOString(), lastOpenedAt: t });
    dev[MARK(s.id)] = JSON.stringify({ v: 1, storyId: s.id, state: s.dirty ? 'DIRTY' : 'CLEAN', localGeneration: 2, lastConfirmed: { serverRev: rev, fingerprint: cur.j.serverHash }, inFlightSave: null });
    if (s.active) dev.chr6_active_slot = s.id; });
  dev.chr6_slots_meta = JSON.stringify(meta);
  dev.v292Dfix837_sess = JSON.stringify({ sid: 'cookie', acct: ACCT, ent: 'owner', ts: Date.now() });
  dev.v292DfixSTORE1Log = JSON.stringify({ v: 1, runs: [], evAuto: { v: 1, lastTry: Date.now(), q: [], last: null } });   // keep the automatic eviction quiet
  return { dev, srv, hist };
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
let patchCount = 0;
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function mkServer(w0) {   // one server shared by every context of a scenario
  const W = { srv: w0.srv, hist: w0.hist, api: [], blocked: [], writes: [], puts: [], restores: 0, cons: [], me: { accountId: ACCT, entitlement: 'owner' }, vault: false /* false | 'locked' | 'unlocked' */, hidden: new Set(), fail: {} };
  const hid = id => W.vault === 'locked' && W.hidden.has(String(id));
  const gone = id => !W.srv[id] || hid(id);
  W.handle = async route => {
    const req = route.request(), u = new URL(req.url());
    if (u.hostname !== HOST) { W.blocked.push(u.hostname); return route.abort(); }
    if (u.pathname === '/__seed.html') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><meta charset="utf-8"><title>seed</title>' });
    if (u.pathname.indexOf('/api/') === 0) {
      let op = null, body = null; try { body = JSON.parse(req.postData() || 'null'); op = body && body.op; } catch (e) {}
      const rec = { p: u.pathname, op: op || null, id: body && body.id || null, kind: body && body.kind || null, rev: body && body.rev, status: 0, t: Date.now() }; W.api.push(rec);
      const send = (status, j) => { rec.status = status; return route.fulfill({ status, contentType: 'application/json', headers: { Date: new Date().toUTCString() }, body: JSON.stringify(j) }); };
      const NF = () => send(404, { ok: false, shadow: true, error: 'story shadow not found', errorCode: 'not-found' });
      if (u.pathname === '/api/auth/me') return send(200, { ok: true, accountId: W.me.accountId, entitlement: W.me.entitlement, status: 'active', features: {} });
      if (u.pathname === '/api/save' && op === 'getstory') { const s = W.srv[body.id]; if (W.fail.slowReadback && W.puts.length) await sleep(W.fail.slowReadback); return (s && !hid(body.id)) ? send(200, s.j) : NF(); }
      const row = id => { const s = W.srv[id].j; return { id, title: s.record.title, rev: s.rev, serverHash: s.serverHash, authority: 'canonical', deleted: false, locked: false, updatedAt: s.updatedAt || NOW - 1000, turnCount: s.record.body.turns.length }; };
      if (u.pathname === '/api/save' && op === 'listshadow') return send(200, { ok: true, stories: Object.keys(W.srv).filter(id => !hid(id)).map(row) });
      if (u.pathname === '/api/save' && op === 'vault2visible') { const ids = Array.isArray(body.ids) ? body.ids.slice(0, 1000) : []; const vis = ids.filter(i => !hid(i));
        return send(200, W.vault ? { ok: true, hasVault: true, visible: vis, acct: W.me.accountId, maxIds: 1000, judged: ids.length } : { ok: true, hasVault: false, visible: ids, acct: W.me.accountId }); }
      if (u.pathname === '/api/save' && op === 'vault2status') return send(200, W.vault === 'unlocked' ? { ok: true, vault2: true, hasVault: true, unlocked: true, hiddenIds: [...W.hidden], hiddenComplete: true } : W.vault ? { ok: true, vault2: true, hasVault: true, unlocked: false } : { ok: true, vault2: true, hasVault: false, unlocked: false });
      if (u.pathname === '/api/save' && op === 'meta') return send(200, { ok: true, meta: null });
      // ---- CLOUDHIST1 read ops (owner): same gate as getstory ----
      if (u.pathname === '/api/save' && op === 'listhistory') { if (gone(body.id)) return NF();
        return send(200, { ok: true, shadow: true, id: body.id, history: (W.hist[body.id] || []).slice().sort((a, b) => b.savedAt - a.savedAt).map(h => ({ kind: h.kind, rev: h.rev, hash: h.hash, savedAt: h.savedAt, turnCount: h.turnCount, size: JSON.stringify(h.j.record).length })) }); }
      if (u.pathname === '/api/save' && op === 'gethistory') { if (gone(body.id)) return NF();
        if (W.fail.gethistory) return send(W.fail.gethistory, { ok: false, error: 'boom', errorCode: 'INTERNAL' });
        const h = (W.hist[body.id] || []).find(x => x.kind === body.kind && x.rev === body.rev);
        if (!h) return send(404, { ok: false, shadow: true, error: 'history version not found', errorCode: 'history-not-found' });
        const r = clone(h.j.record); if (W.fail.badRecord) delete r.body.turns;
        return send(200, { ok: true, shadow: true, id: body.id, kind: h.kind, rev: h.rev, savedAt: h.savedAt, turnCount: h.turnCount, serverHash: h.j.serverHash, recordSchema: 2, record: r }); }
      // ---- putcanonical: strict CAS; a normal save moves the replaced version to 'last'; restoreFrom moves it to 'prerestore' (Worker v46.59-restore1) ----
      if (u.pathname === '/api/save' && op === 'putcanonical') { W.puts.push(clone(body));
        if (W.fail.put === 'abort') return route.abort();
        if (W.fail.put && typeof W.fail.put === 'number') return send(W.fail.put, { ok: false, shadow: true, canonicalWrite: true, error: 'expectedHash != current stored hash', errorCode: 'hash-mismatch', retryable: false });
        const s = W.srv[body.id]; if (!s || hid(body.id)) return NF();
        const cur = s.j, r = body.record;
        const rf = (body.restoreFrom && !W.fail.oldWorker) ? body.restoreFrom : null;
        if (rf) {
          if (W.fail.restoreErr) return send(W.fail.restoreErr === 'restore-unavailable' ? 404 : 409, { ok: false, shadow: true, canonicalWrite: true, errorCode: W.fail.restoreErr });
          const h = (W.hist[body.id] || []).find(x => x.kind === rf.kind && x.rev === rf.rev);
          if (!h) return send(404, { ok: false, shadow: true, canonicalWrite: true, errorCode: 'restore-unavailable' });
          if (h.hash !== rf.hash || stable(h.j.record) !== stable(r) || hashOf(body.id, r) !== h.hash) return send(409, { ok: false, shadow: true, canonicalWrite: true, errorCode: 'restore-mismatch' });
          if (body.expectedRev !== cur.rev || body.expectedHash !== cur.serverHash) return send(409, { ok: false, shadow: true, canonicalWrite: true, errorCode: 'rev-mismatch', serverRev: cur.rev });
          if (!W.fail.noPrerestore) { const pre = (W.hist[body.id] || []).filter(x => x.kind === 'prerestore').sort((a, b) => b.savedAt - a.savedAt);
            const keep = new Set(pre.slice(0, 1));   // newest 2 kept (the one added now + the newest old one)
            W.hist[body.id] = (W.hist[body.id] || []).filter(x => x.kind !== 'prerestore' || keep.has(x)).concat([{ kind: 'prerestore', rev: cur.rev, savedAt: Date.now(), turnCount: cur.record.body.turns.length, hash: cur.serverHash, j: clone(cur) }]); }
          W.srv[body.id] = { status: 200, j: { ok: true, id: body.id, authority: 'canonical', locked: false, deleted: false, rev: cur.rev + 1, recordSchema: 2, serverHash: h.hash, record: clone(r), updatedAt: Date.now() } };
          W.restores++;
          if (W.fail.put === 'applyAbort') return route.abort();
          if (W.fail.put === 'applyDelay') { await sleep(W.fail.delay || 30000); return route.abort().catch(() => {}); }
          return send(200, { ok: true, shadow: true, canonicalWrite: true, restored: true, prerestoreRev: cur.rev, id: body.id, rev: cur.rev + 1, serverHash: h.hash, authority: 'canonical', deleted: false }); }
        const nr = { schema: 2, title: r.title, deleted: false, body: r.body, sidecar: r.sidecar }, nh = hashOf(body.id, nr);
        if (nh === cur.serverHash) return send(200, { ok: true, shadow: true, canonicalWrite: true, noop: true, id: body.id, rev: cur.rev, serverHash: cur.serverHash });
        if (body.expectedRev !== cur.rev || body.expectedHash !== cur.serverHash) return send(409, { ok: false, shadow: true, canonicalWrite: true, errorCode: 'rev-mismatch', serverRev: cur.rev });
        W.hist[body.id] = (W.hist[body.id] || []).filter(h => h.kind !== 'last').concat([{ kind: 'last', rev: cur.rev, savedAt: cur.updatedAt || NOW, turnCount: cur.record.body.turns.length, hash: cur.serverHash, j: clone(cur) }]);
        W.srv[body.id] = { status: 200, j: { ok: true, id: body.id, authority: 'canonical', locked: false, deleted: false, rev: cur.rev + 1, recordSchema: 2, serverHash: nh, record: nr, updatedAt: Date.now() } };
        return send(200, { ok: true, shadow: true, canonicalWrite: true, id: body.id, rev: cur.rev + 1, serverHash: nh, authority: 'canonical', deleted: false }); }
      if (u.pathname === '/api/' || u.pathname === '/api') return send(200, { ok: true, workerBuild: 'qa-fake-worker', capabilities: {} });
      W.writes.push(op || u.pathname);
      return send(404, { ok: false, error: 'not implemented in the test server', errorCode: 'NOT_FOUND' });
    }
    const f = path.join(site, decodeURIComponent(u.pathname === '/' ? '/home.html' : u.pathname));
    if (!f.startsWith(site) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' });
    let buf = fs.readFileSync(f);
    if (path.basename(f) === 'v292DfixRESTORE1-restore.js') {   // served copy only: --mode=owner -> stage open (true); default mode -> stage closed (false, key tests)
      const t = buf.toString('utf8'), want = MODE === 'owner' ? 'true' : 'false', other = MODE === 'owner' ? 'false' : 'true';
      if (t.split('var RS_OWNER_GO = ' + other + ';').length === 2) { buf = Buffer.from(t.replace('var RS_OWNER_GO = ' + other + ';', 'var RS_OWNER_GO = ' + want + ';'), 'utf8'); if (MODE === 'owner') patchCount++; }
      else if (t.split('var RS_OWNER_GO = ' + want + ';').length === 2) { if (MODE === 'owner') patchCount++; }
      else throw new Error('RS_OWNER_GO line not found exactly once'); }
    return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', headers: { 'Cache-Control': 'no-store' }, body: buf });
  };
  return W;
}
const dumpLS = p => p.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
const R = []; let TAG = '';
const A = (name, ok, d) => { R.push({ tag: TAG, name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + '[' + TAG + '] ' + name + (d !== undefined && (!ok || VERBOSE) ? '  -> ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')); };
const INFO = (name, d) => console.log('INFO [' + TAG + '] ' + name + '  -> ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 1200));
const storyKeys = (d, id) => Object.keys(d).filter(k => k.indexOf(id) >= 0);
const metaRow = (d, id) => { try { return JSON.stringify(JSON.parse(d.chr6_slots_meta || '[]').find(r => String(r.id) === id) || null); } catch (e) { return 'unreadable'; } };
const sameStory = (a, b, id) => { const ks = [...new Set(storyKeys(a, id).concat(storyKeys(b, id)))]; const diff = ks.filter(k => a[k] !== b[k]); return { ok: diff.length === 0, diff: diff.slice(0, 5) }; };
const turnsOf = raw => { try { return JSON.parse(raw).turns; } catch (e) { return null; } };
const hcalls = (W, id) => W.api.filter(a => (a.op === 'listhistory' || a.op === 'gethistory') && (!id || a.id === id));
async function waitIndex(page, ms) {   // waits for fix705 of the story page to end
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
async function selectCard(page, id) {   // the 「ⓘ 詳細」 button selects without opening (UI4d)
  const sel = '#grid .card[data-id="' + id + '"] [data-ui4-det]';
  if (await page.$(sel)) await page.click(sel); else await page.evaluate(id => { const c = document.querySelector('#grid .card[data-id="' + id + '"]'); if (c) c.click(); }, id);
}
async function waitBtn(page, id, ms) {   // the detail panel shows 「前の版に戻す」 for the selected story
  const t0 = Date.now(); let tries = 0;
  while (Date.now() - t0 < ms) { if (tries++ % 8 === 0) await selectCard(page, id).catch(() => {}); if (await page.$('#detail #rs1Btn')) return true; await sleep(250); }
  return false;
}
const sheetText = page => page.evaluate(() => { const s = document.getElementById('rs1sheet'); return s ? s.textContent : null; });
async function waitSheet(page, pred, ms) { const t0 = Date.now(); let t = null; while (Date.now() - t0 < ms) { t = await page.evaluate(() => { const s = document.getElementById('rs1sheet'); if (!s) return null; return { text: s.textContent, rows: s.querySelectorAll('.rs1row').length, go: !!s.querySelector('[data-rs1="go"]'), running: /戻しています|確認しています/.test(s.textContent), msg: (s.querySelector('#rs1msg') || {}).textContent || '', kind: (s.querySelector('#rs1msg') || { className: '' }).className }; }).catch(() => null); if (t && pred(t)) return t; await sleep(150); } return t; }
async function pickRow(page, turns) {   // click the row whose label ends with 「・<turns>ターン」
  return page.evaluate(n => { const b = [...document.querySelectorAll('#rs1sheet .rs1row')].find(x => x.firstChild && /・(\d+)ターン/.exec(x.firstChild.textContent) && /・(\d+)ターン/.exec(x.firstChild.textContent)[1] === String(n)); if (!b) return false; b.click(); return true; }, turns);
}
async function pickHint(page, h) {   // click the row whose hint reads h (e.g. 「戻す前の版」)
  return page.evaluate(h => { const b = [...document.querySelectorAll('#rs1sheet .rs1row')].find(x => { const s = x.querySelector('.h'); return s && s.textContent === h; }); if (!b) return false; b.click(); return true; }, h);
}
async function seedCtx(ctx, W, dev, extra) {
  await ctx.route('**/*', W.handle);
  const insp = await ctx.newPage(); await insp.goto(ORIGIN + '/__seed.html');
  await insp.evaluate(e => { localStorage.clear(); for (const k in e) localStorage.setItem(k, e[k]); }, Object.assign({}, dev, extra || {}));
  return insp;
}
async function newPage(ctx, W) { const p = await ctx.newPage(); p.on('pageerror', e => W.cons.push('PAGEERROR ' + String(e && e.message || e).slice(0, 160))); p.on('dialog', d => { W.cons.push('DIALOG ' + d.message().slice(0, 120)); d.dismiss().catch(() => {}); }); return p; }
const KEYON = MODE === 'key' ? { v292DfixRESTORE1On: '1' } : {};
const ST = (id, title, age, o) => Object.assign({ id, title, age }, o || {});
const HIST = [{ kind: 'last', rev: 4, turns: 28, ago: 1 * HOUR }, { kind: 'spaced', rev: 4, turns: 28, ago: 1 * HOUR }, { kind: 'preshrink', rev: 3, turns: 26, ago: 3 * HOUR }, { kind: 'spaced', rev: 2, turns: 20, ago: 5 * HOUR }];
const STORY_WRITE = /^(putcanonical|putstory|promote|delete|forceput|put$|save$)/;

// ============================== scenarios ==============================
async function r1(browser, perTurn) {
  const X = 'sqrsmain01', Y = 'sqrsothr02';
  const w = world([ST(X, '港町の物語', 2 * MIN, { active: true, hist: HIST }), ST(Y, 'ほかの物語', 50 * HOUR)], perTurn), W = mkServer(w);
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const insp = await seedCtx(ctx, W, w.dev, KEYON), page = await newPage(ctx, W); await home(page);
    const who = await page.evaluate(() => window.__v292DfixRESTORE1 && window.__v292DfixRESTORE1.who()); INFO('who', who);
    A('RESTORE1 is on (' + (MODE === 'key' ? 'test key' : 'owner stage') + ')', who && who.on === true && who.why === (MODE === 'key' ? 'key' : 'owner'), who);
    A('r1: the detail panel shows 「前の版に戻す」 for a synced story opened 2 min ago (also the active slot)', await waitBtn(page, X, 20000));
    A('r1: nothing asked about versions before the button is pressed', hcalls(W).length === 0, hcalls(W));
    const before = await dumpLS(insp), srv0 = clone(W.srv[X].j);
    await page.click('#detail #rs1Btn');
    const L = await waitSheet(page, t => t.rows > 0 || /ありません|戻せません/.test(t.text), 20000); INFO('sheet', L);
    A('r1: the sheet lists 3 versions (rev 4 in two kinds = one row)', L && L.rows === 3, L);
    const labels = await page.evaluate(() => [...document.querySelectorAll('#rs1sheet .rs1row')].map(b => b.firstChild.textContent));
    A('r1: each row reads 「◯月◯日 ◯:◯◯・◯ターン」, newest first', labels.length === 3 && labels.every(l => /^\d{1,2}月\d{1,2}日 \d{1,2}:\d{2}・\d+ターン$/.test(l)) && /・28ターン$/.test(labels[0]) && /・20ターン$/.test(labels[2]), labels);
    A('r1: one listhistory, no gethistory yet', hcalls(W, X).filter(a => a.op === 'listhistory').length === 1 && hcalls(W).filter(a => a.op === 'gethistory').length === 0, hcalls(W));
    A('r1: picked the 20-turn version', await pickRow(page, 20));
    const C = await waitSheet(page, t => t.go, 5000);
    A('r1: confirmation in the app sheet (no browser dialog), with the version\'s title and 「戻す前の版」 wording', C && C.go && /20ターン/.test(C.text) && /題名: 「港町の物語」/.test(C.text) && /いまの版は『戻す前の版』としてクラウドに残ります（最大 2 つ）/.test(C.text) && !W.cons.some(c => /DIALOG/.test(c)), C && C.text);
    A('r1: one gethistory when the version is picked (read only, before the confirmation), nothing sent yet', hcalls(W).filter(a => a.op === 'gethistory').length === 1 && W.puts.length === 0, hcalls(W));
    await page.click('#rs1sheet [data-rs1="go"]');
    for (let i = 0; i < 80 && !W.puts.length; i++) await sleep(100);
    const mid = await dumpLS(insp);
    const h2 = W.hist[X].find(h => h.kind === 'spaced' && h.rev === 2);
    A('r1: exactly one putcanonical, expected = current rev / hash, restoreFrom = { rev 2, spaced, history hash }, the gethistory record unchanged', W.puts.length === 1 && W.puts[0].expectedRev === 5 && W.puts[0].expectedHash === srv0.serverHash && stable(W.puts[0].record) === stable(h2.j.record) && stable(W.puts[0].restoreFrom) === stable({ rev: 2, kind: 'spaced', hash: h2.hash }) && /^rs1:/.test(W.puts[0].mid) && W.puts[0].clientCanonicalSchemaMax === 2,
      W.puts.map(p => ({ r: p.expectedRev, rf: p.restoreFrom, n: p.record && p.record.body && p.record.body.turns.length, mid: p.mid })));
    A('r1: one listhistory after the send (the 「戻す前の版」 row was verified before opening)', hcalls(W, X).filter(a => a.op === 'listhistory').length === 2, hcalls(W, X));
    A('r1: still one gethistory in total (spaced, rev 2; the picked record was reused)', hcalls(W).filter(a => a.op === 'gethistory').length === 1 && hcalls(W).find(a => a.op === 'gethistory').kind === 'spaced' && hcalls(W).find(a => a.op === 'gethistory').rev === 2, hcalls(W));
    A('r1: the server is at rev 6 with the 20-turn version', W.srv[X].j.rev === 6 && W.srv[X].j.record.body.turns.length === 20);
    const pre = (W.hist[X] || []).filter(h => h.kind === 'prerestore'), last = (W.hist[X] || []).find(h => h.kind === 'last');
    A('r1: the replaced version (rev 5, 30 turns) is now a \'prerestore\' row - nothing lost; \'last\' untouched (rev 4)', pre.length === 1 && pre[0].rev === 5 && stable(pre[0].j.record) === stable(srv0.record) && last && last.rev === 4, { pre: pre.map(h => h.rev), last: last && last.rev });
    A('r1: HOME itself wrote nothing for the story (before the story opened)', sameStory(before, mid, X).ok && metaRow(before, X) === metaRow(mid, X), sameStory(before, mid, X));
    // the story opens; the normal import (fix705) materializes the restored version
    for (let i = 0; i < 100 && !/index\.html/.test(page.url()); i++) await sleep(100);
    A('r1: the story page opens by itself after the restore', /index\.html\?.*story=sqrsmain01/.test(page.url()), page.url());
    let s1 = await waitIndex(page, 60000); await sleep(3000); s1 = (await waitIndex(page, 30000)) || s1; INFO('index', s1);
    const after = await dumpLS(insp);
    A('r1: the device story now equals the restored version (turns identical to the server)', stable(turnsOf(after[BODY(X)])) === stable(W.srv[X].j.record.body.turns), { n: (turnsOf(after[BODY(X)]) || []).length });
    INFO('marker after open', after[MARK(X)]);
    A('r1: the import ended same-hash (device = server rev 6)', s1 && s1.verdict === 'CANONICAL_SAME_HASH', s1);
    A('r1: the other story is untouched', sameStory(before, after, Y).ok, sameStory(before, after, Y));
    A('r1: one story write so far (the putcanonical), no page error, no dialog', W.puts.length === 1 && !W.writes.some(x => STORY_WRITE.test(String(x))) && !W.cons.length, { puts: W.puts.length, writes: W.writes, cons: W.cons });
    // undo: back to HOME, restore from 「戻す前の版」
    await home(page);
    A('r1 undo: the entry shows again after the import', await waitBtn(page, X, 20000));
    await page.click('#detail #rs1Btn');
    const L2 = await waitSheet(page, t => t.rows > 0, 20000);
    A('r1 undo: the list shows 「戻す前の版」', L2 && /戻す前の版/.test(L2.text), L2 && L2.text);
    A('r1 undo: picked 「戻す前の版」', await pickHint(page, '戻す前の版'));
    const C2 = await waitSheet(page, t => t.go, 10000);
    A('r1 undo: confirmation shows 30 turns', C2 && /30ターン/.test(C2.text), C2 && C2.text);
    await page.click('#rs1sheet [data-rs1="go"]');
    for (let i = 0; i < 100 && W.puts.length < 2; i++) await sleep(100);
    A('r1 undo: one more putcanonical with restoreFrom kind prerestore rev 5', W.puts.length === 2 && W.puts[1].restoreFrom && W.puts[1].restoreFrom.kind === 'prerestore' && W.puts[1].restoreFrom.rev === 5 && W.puts[1].expectedRev === 6, W.puts.map(p => p.restoreFrom));
    A('r1 undo: the server is back at the 30-turn version (rev 7, same record as before the first restore)', W.srv[X].j.rev === 7 && stable(W.srv[X].j.record) === stable(srv0.record), { rev: W.srv[X].j.rev });
    const pre2 = (W.hist[X] || []).filter(h => h.kind === 'prerestore').map(h => h.rev).sort();
    A('r1 undo: two 「戻す前の版」 rows are kept (rev 5 and rev 6)', stable(pre2) === stable([5, 6]), pre2);
    for (let i = 0; i < 100 && !/index\.html/.test(page.url()); i++) await sleep(100);
    let s2 = await waitIndex(page, 60000); await sleep(3000); s2 = (await waitIndex(page, 30000)) || s2; INFO('index after undo', s2);
    const after2 = await dumpLS(insp);
    A('r1 undo: the story opens and the device equals the 30-turn version again', /index\.html/.test(page.url()) && stable(turnsOf(after2[BODY(X)])) === stable(srv0.record.body.turns) && s2 && s2.verdict === 'CANONICAL_SAME_HASH', s2);
    A('r1 undo: the other story is untouched; no page error, no dialog', sameStory(before, after2, Y).ok && !W.cons.length, W.cons);
  } finally { await ctx.close(); }
}

async function failOnce(browser, perTurn, label, setup, expect) {
  const X = 'sqrsfail01', Y = 'sqrsothr02';
  const w = world([ST(X, '失敗の物語', 30 * MIN, { hist: HIST }), ST(Y, 'ほかの物語', 50 * HOUR)], perTurn), W = mkServer(w); setup(W, w, X);
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const insp = await seedCtx(ctx, W, w.dev, KEYON), page = await newPage(ctx, W); await home(page);
    if (!(await waitBtn(page, X, 20000))) { A('r2 ' + label + ': entry shown', false); return; }
    const before = await dumpLS(insp), srv0 = clone(W.srv[X].j);
    await page.click('#detail #rs1Btn'); await waitSheet(page, t => t.rows > 0, 20000);
    await pickRow(page, 20);
    if (expect.at !== 'pick') { await waitSheet(page, t => t.go, 10000); await page.click('#rs1sheet [data-rs1="go"]'); }   /* at 'pick': gethistory runs when the version is picked (before the confirmation) */
    const D = await waitSheet(page, t => !t.running && !t.go && /ng|ok/.test(t.kind), 30000); INFO(label + ' message', D && D.msg);
    await sleep(1500);
    const after = await dumpLS(insp);
    A('r2 ' + label + ': a message in the sheet (' + expect.msg + ')', D && /ng/.test(D.kind) && new RegExp(expect.msg).test(D.msg), D && D.msg);
    A('r2 ' + label + ': the device story is unchanged (every key and the meta row)', sameStory(before, after, X).ok && metaRow(before, X) === metaRow(after, X), sameStory(before, after, X));
    if (expect.changed) A('r2 ' + label + ': the server took the version (rev 6) but the story was not opened', W.srv[X].j.rev === 6, W.srv[X].j.rev);
    else A('r2 ' + label + ': the server is unchanged (rev 5, same hash, no \'last\' replaced, no prerestore)', W.srv[X].j.rev === 5 && W.srv[X].j.serverHash === srv0.serverHash && (W.hist[X].find(h => h.kind === 'last') || {}).rev === 4 && !W.hist[X].some(h => h.kind === 'prerestore'));
    A('r2 ' + label + ': putcanonical sent ' + expect.puts + ' time(s); the story did not open', W.puts.length === expect.puts && /home\.html/.test(page.url()), { puts: W.puts.length, url: page.url() });
    A('r2 ' + label + ': no page error, no dialog', !W.cons.length, W.cons);
  } finally { await ctx.close(); }
}
async function r2(browser, perTurn) {
  await failOnce(browser, perTurn, 'gethistory 500 (at pick)', W => { W.fail.gethistory = 500; }, { msg: 'うまくいきませんでした', puts: 0, at: 'pick' });
  await failOnce(browser, perTurn, 'broken history record (at pick)', W => { W.fail.badRecord = true; }, { msg: 'うまくいきませんでした', puts: 0, at: 'pick' });
  await failOnce(browser, perTurn, 'putcanonical 409', W => { W.fail.put = 409; }, { msg: 'ほかの端末で更新', puts: 1 });
  await failOnce(browser, perTurn, 'putcanonical lost on the network (not applied)', W => { W.fail.put = 'abort'; }, { msg: '確かめた時点では、クラウドの版は変わっていませんでした。自動では送り直しません', puts: 1 });
  // the import after the restore fails (fix705 fault injection): the device keeps its copy; the next open imports
  { const X = 'sqrsimpf01';
    const w = world([ST(X, '取り込み失敗の物語', 30 * MIN, { hist: HIST }), ST('sqrsothr02', 'ほかの物語', 50 * HOUR)], perTurn), W = mkServer(w);
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    try {
      const insp = await seedCtx(ctx, W, w.dev, Object.assign({ v292Dfix781dQaThrow: '1' }, KEYON)), page = await newPage(ctx, W); await home(page);
      if (!(await waitBtn(page, X, 20000))) { A('r2 import failure: entry shown', false); return; }
      const before = await dumpLS(insp);
      await page.click('#detail #rs1Btn'); await waitSheet(page, t => t.rows > 0, 20000); await pickRow(page, 20); await waitSheet(page, t => t.go, 5000); await page.click('#rs1sheet [data-rs1="go"]');
      for (let i = 0; i < 100 && !/index\.html/.test(page.url()); i++) await sleep(100);
      const s = await waitIndex(page, 60000); await sleep(2500); INFO('import with fault', s);
      const after = await dumpLS(insp), sk = storyKeys(before, X).filter(k => k !== MARK(X));
      A('r2 import failure: restored on the server (rev 6), fix705 stopped (fail-closed)', W.srv[X].j.rev === 6 && s && s.phase === 'stopped', s);
      A('r2 import failure: the device story keys are unchanged (the old version stays on the device; it is also the \'prerestore\' row on the server)', sk.every(k => after[k] === before[k]) && (W.hist[X].find(h => h.kind === 'prerestore') || {}).rev === 5, sk.filter(k => after[k] !== before[k]).slice(0, 4));
      INFO('marker after the stopped import', after[MARK(X)]);
      await insp.evaluate(() => localStorage.removeItem('v292Dfix781dQaThrow'));
      await page.goto(ORIGIN + '/index.html?story=' + X, { waitUntil: 'commit', timeout: 60000 });
      let s2 = await waitIndex(page, 60000); await sleep(3000); s2 = (await waitIndex(page, 30000)) || s2; INFO('reopen', s2);
      const a2 = await dumpLS(insp);
      A('r2 import failure: without the fault the next open imports the restored version', stable(turnsOf(a2[BODY(X)])) === stable(W.srv[X].j.record.body.turns), s2);
      A('r2 import failure: one putcanonical in total (the retry is a normal open that only re-fetches)', W.puts.length === 1, W.puts.length);
    } finally { await ctx.close(); }
  }
}

async function r3(browser, perTurn) {
  const X = 'sqrsvlt001', Y = 'sqrsvlt002';
  for (const mode of ['unlocked', 'locked']) {
    const w = world([ST(X, '隠した物語', 3 * MIN, { hist: HIST }), ST(Y, '隠していない物語', 50 * HOUR, { hist: HIST })], perTurn), W = mkServer(w); W.vault = mode; W.hidden.add(X);
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    try {
      const insp = await seedCtx(ctx, W, w.dev, KEYON), page = await newPage(ctx, W); await home(page, 4000);
      const listed = await page.evaluate(id => !!document.querySelector('#grid .card[data-id="' + id + '"]'), X);
      if (mode === 'unlocked') A('r3 ' + mode + ': fixture: the hidden story is listed while unlocked', listed);
      else A('r3 ' + mode + ': fixture: the hidden story is not listed while locked', !listed);
      if (listed) { await selectCard(page, X); await sleep(2500); await selectCard(page, X); await sleep(800); }
      A('r3 ' + mode + ': no 「前の版に戻す」 for the hidden story', !(listed && await page.$('#detail #rs1Btn')) && (await page.evaluate(id => window.__v292DfixRESTORE1.entry(id), X)) === false);
      const o = await page.evaluate(id => window.__v292DfixRESTORE1.openSheet(id), X); await sleep(500);
      A('r3 ' + mode + ': openSheet on the hidden story is refused (vault)', o && o.code === 'refused' && /^vault/.test(o.why), o);
      const rr = await page.evaluate(id => window.__v292DfixRESTORE1.restore(id, { kind: 'spaced', rev: 2 }), X);
      A('r3 ' + mode + ': restore() on the hidden story is refused (vault)', rr && rr.code === 'refused' && /^vault/.test(rr.why), rr);
      A('r3 ' + mode + ': no listhistory / gethistory / putcanonical for the hidden story', hcalls(W, X).length === 0 && W.puts.length === 0, hcalls(W, X));
      await page.evaluate(() => window.__v292DfixRESTORE1.closeSheet());
      A('r3 ' + mode + ': the visible story of the same Vault account shows the entry', await waitBtn(page, Y, 20000));
    } finally { await ctx.close(); }
  }
}

async function r4(browser, perTurn) {
  const X = 'sqrsacc001';
  const runs = [['non-owner with the key', W => { W.me.entitlement = 'beta'; }, Object.assign({ v292DfixRESTORE1On: '1' }), 'not-owner'],
                ['kill v292DfixRESTORE1Off', () => {}, Object.assign({ v292DfixRESTORE1Off: '1', v292DfixRESTORE1On: '1' }), 'absent']];
  if (MODE === 'key') runs.push(['owner without the key (stage closed)', () => {}, {}, 'not-enabled']);
  for (const [label, setup, keys, why] of runs) {
    const w = world([ST(X, 'アカウントの物語', 3 * MIN, { hist: HIST })], perTurn), W = mkServer(w); setup(W);
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    try {
      await seedCtx(ctx, W, w.dev, keys); const page = await newPage(ctx, W); await home(page, 4000);
      await selectCard(page, X); await sleep(2500);
      const g = await page.evaluate(() => window.__v292DfixRESTORE1 ? window.__v292DfixRESTORE1.who() : 'absent');
      A('r4 ' + label + ': off (' + why + ')', why === 'absent' ? g === 'absent' : (g && g.on === false && g.why === why), g);
      A('r4 ' + label + ': no entry in the detail panel', !(await page.$('#detail #rs1Btn')));
      if (why !== 'absent') { const o = await page.evaluate(id => window.__v292DfixRESTORE1.openSheet(id), X); A('r4 ' + label + ': openSheet answers off', o && o.code === 'off', o); }
      A('r4 ' + label + ': no history request, no putcanonical, no page error', hcalls(W).length === 0 && W.puts.length === 0 && !W.cons.length, { h: hcalls(W), cons: W.cons });
    } finally { await ctx.close(); }
  }
}

async function r5(browser, perTurn) {
  const X = 'sqrstab001';
  // (a) open in another tab before the sheet
  { const w = world([ST(X, '別のタブの物語', 30 * MIN, { hist: HIST })], perTurn), W = mkServer(w), ctx = await browser.newContext({ serviceWorkers: 'block' });
    try {
      await seedCtx(ctx, W, w.dev, KEYON);
      const lockPage = await newPage(ctx, W); await lockPage.goto(ORIGIN + '/__seed.html'); await lockPage.evaluate(id => { navigator.locks.request('chronicle:story-open:' + id, { mode: 'shared' }, () => new Promise(() => {})); }, X);
      const page = await newPage(ctx, W); await home(page);
      if (!(await waitBtn(page, X, 20000))) { A('r5 other tab: entry shown', false); return; }
      await page.click('#detail #rs1Btn'); const D = await waitSheet(page, t => /ng/.test(t.kind), 35000);   // r5: a held lock is re-checked for up to 20 s before refusing
      A('r5 other tab: refused before listing (別のタブ)', D && /別のタブ/.test(D.msg) && hcalls(W).length === 0, { msg: D && D.msg, h: hcalls(W) });
    } finally { await ctx.close(); } }
  // (b) the other tab opens the story after the list was shown
  { const w = world([ST(X, '別のタブの物語', 30 * MIN, { hist: HIST })], perTurn), W = mkServer(w), ctx = await browser.newContext({ serviceWorkers: 'block' });
    try {
      const insp = await seedCtx(ctx, W, w.dev, KEYON), page = await newPage(ctx, W); await home(page);
      if (!(await waitBtn(page, X, 20000))) { A('r5 late tab: entry shown', false); return; }
      const before = await dumpLS(insp);
      await page.click('#detail #rs1Btn'); await waitSheet(page, t => t.rows > 0, 20000); await pickRow(page, 20); await waitSheet(page, t => t.go, 5000);
      const lockPage = await newPage(ctx, W); await lockPage.goto(ORIGIN + '/__seed.html'); await lockPage.evaluate(id => { navigator.locks.request('chronicle:story-open:' + id, { mode: 'shared' }, () => new Promise(() => {})); }, X); await sleep(300);
      const g0 = hcalls(W).filter(a => a.op === 'gethistory').length;
      await page.click('#rs1sheet [data-rs1="go"]'); const D = await waitSheet(page, t => /ng/.test(t.kind), 20000); await sleep(800);
      A('r5 late tab: refused at 「この版に戻す」, no further gethistory (only the one at pick), no putcanonical, device unchanged', D && /別のタブ/.test(D.msg) && W.puts.length === 0 && g0 === 1 && hcalls(W).filter(a => a.op === 'gethistory').length === 1 && sameStory(before, await dumpLS(insp), X).ok, { msg: D && D.msg, puts: W.puts.length, g0 });
    } finally { await ctx.close(); } }
  // (c) unsynced (DIRTY marker)
  { const w = world([ST(X, '未同期の物語', 30 * MIN, { dirty: true, hist: HIST })], perTurn), W = mkServer(w), ctx = await browser.newContext({ serviceWorkers: 'block' });
    try {
      await seedCtx(ctx, W, w.dev, KEYON); const page = await newPage(ctx, W); await home(page);
      if (!(await waitBtn(page, X, 20000))) { A('r5 unsynced: entry shown (the check runs on press)', false); return; }
      await page.click('#detail #rs1Btn'); const D = await waitSheet(page, t => /ng/.test(t.kind), 20000);
      A('r5 unsynced: refused before listing (まだクラウドへ送っていない変更)', D && /まだクラウドへ送っていない/.test(D.msg) && hcalls(W).length === 0 && W.puts.length === 0, { msg: D && D.msg });
    } finally { await ctx.close(); } }
  // (d) sending (marker has an in-flight save)
  { const w = world([ST(X, '送信中の物語', 30 * MIN, { hist: HIST })], perTurn), W = mkServer(w), ctx = await browser.newContext({ serviceWorkers: 'block' });
    const mk = JSON.parse(w.dev[MARK(X)]); mk.inFlightSave = { opId: 'qa', at: Date.now() }; w.dev[MARK(X)] = JSON.stringify(mk);
    try {
      await seedCtx(ctx, W, w.dev, KEYON); const page = await newPage(ctx, W); await home(page);
      if (!(await waitBtn(page, X, 20000))) { A('r5 sending: entry shown (the check runs on press)', false); return; }
      await page.click('#detail #rs1Btn'); const D = await waitSheet(page, t => /ng/.test(t.kind), 20000);
      A('r5 sending: refused before listing (送っている最中)', D && /送っている最中/.test(D.msg) && hcalls(W).length === 0 && W.puts.length === 0, { msg: D && D.msg });
    } finally { await ctx.close(); } }
  // (e) SOL1 kill on this device -> refused (cannot know whether another tab has the story open)
  { const w = world([ST(X, 'SOL1 停止の物語', 30 * MIN, { hist: HIST })], perTurn), W = mkServer(w), ctx = await browser.newContext({ serviceWorkers: 'block' });
    try {
      await seedCtx(ctx, W, w.dev, Object.assign({ v292DfixSOL1Off: '1' }, KEYON)); const page = await newPage(ctx, W); await home(page);
      if (!(await waitBtn(page, X, 20000))) { A('r5 SOL1 kill: entry shown', false); return; }
      await page.click('#detail #rs1Btn'); const D = await waitSheet(page, t => /ng/.test(t.kind), 20000);
      A('r5 SOL1 kill: refused before listing, nothing sent', D && /別のタブで開いているかを確かめられない/.test(D.msg) && hcalls(W).length === 0 && W.puts.length === 0, { msg: D && D.msg });
    } finally { await ctx.close(); } }
}

async function r6(browser, perTurn) {   // narrow screen: the card 「…」 menu
  const X = 'sqrsnar001';
  const w = world([ST(X, '狭い画面の物語', 30 * MIN, { hist: HIST })], perTurn), W = mkServer(w);
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  try {
    await seedCtx(ctx, W, w.dev, KEYON); const page = await newPage(ctx, W); await home(page, 4000);
    const more = '#grid .card[data-id="' + X + '"] .v2uiMore';
    let ok = false; for (let i = 0; i < 40 && !ok; i++) { ok = !!(await page.$(more)) && await page.isVisible(more); if (!ok) await sleep(250); }
    A('r6: the card shows 「…」 on a narrow screen', ok);
    let item = false;
    for (let i = 0; i < 12 && !item; i++) { await page.click(more); await sleep(400); item = !!(await page.$('#v2uiSheet [data-v2="rs1"]')); if (!item) { await page.evaluate(() => { const b = document.querySelector('#v2uiSheet [data-v2="close"]'); if (b) b.click(); }); await sleep(800); } }
    A('r6: the 「…」 menu has 「前の版に戻す」', item);
    if (item) { await page.click('#v2uiSheet [data-v2="rs1"]'); const L = await waitSheet(page, t => t.rows > 0, 20000);
      A('r6: it opens the same sheet with the versions', L && L.rows === 3, L);
      const box = await page.evaluate(() => { const c = document.querySelector('#rs1sheet .rs1card'); const r = c.getBoundingClientRect(); return { w: r.width, sw: document.documentElement.scrollWidth, vw: innerWidth }; });
      A('r6: the sheet fits the phone width (no horizontal scroll)', box.w <= box.vw && box.sw <= box.vw, box); }
    A('r6: nothing restored, no page error', W.puts.length === 0 && !W.cons.length, W.cons);
  } finally { await ctx.close(); }
}

async function r7(browser, perTurn) {
  // J5: the device copy differs from the last confirmed hash (marker CLEAN, body edited outside the save path)
  await failOnce(browser, perTurn, 'J5 device differs from the last confirmed version', (W, w, X) => { const b = JSON.parse(w.dev[BODY(X)]); b.turns[b.turns.length - 1].narrative += '（端末だけの書き足し）'; w.dev[BODY(X)] = JSON.stringify(b); },
    { msg: '最後にクラウドと確かめた内容と違います', puts: 0 });
  for (const code of ['restore-unavailable', 'restore-mismatch', 'restore-incompatible', 'restore-current-not-keepable'])
    await failOnce(browser, perTurn, 'server ' + code, W => { W.fail.restoreErr = code; }, { msg: '何も変わっていません', puts: 1 });
  await failOnce(browser, perTurn, 'restored but no prerestore row', W => { W.fail.noPrerestore = true; }, { msg: '「戻す前の版」がクラウドに残ったことを確かめられませんでした', puts: 1, changed: true });
  await failOnce(browser, perTurn, 'old Worker (no restored:true)', W => { W.fail.oldWorker = true; }, { msg: '「戻す」の確認を返しませんでした', puts: 1, changed: true });
  // the server applied it but the answer was lost -> no resend; the readback verifies it and the story opens
  for (const [label, fail] of [['answer lost after the server applied it', { put: 'applyAbort' }], ['real 25 s timeout after the server applied it', { put: 'applyDelay', delay: 30000, slowReadback: 1500 }]]) {
    const X = 'sqrslost01';
    const w = world([ST(X, '答えが来ない物語', 30 * MIN, { hist: HIST }), ST('sqrsothr02', 'ほかの物語', 50 * HOUR)], perTurn), W = mkServer(w); Object.assign(W.fail, fail);
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    try {
      const insp = await seedCtx(ctx, W, w.dev, KEYON), page = await newPage(ctx, W); await home(page);
      if (!(await waitBtn(page, X, 20000))) { A('r7 ' + label + ': entry shown', false); continue; }
      await page.click('#detail #rs1Btn'); await waitSheet(page, t => t.rows > 0, 20000); await pickRow(page, 20); await waitSheet(page, t => t.go, 10000);
      await page.click('#rs1sheet [data-rs1="go"]');
      let sawConfirming = false, sawNothingChanged = false;
      for (let i = 0; i < 400 && !/index\.html/.test(page.url()); i++) { const s = await sheetText(page).catch(() => null); if (s && /結果を確かめています/.test(s)) sawConfirming = true; if (s && /何も変わっていません/.test(s)) sawNothingChanged = true; await sleep(100); }
      A('r7 ' + label + ': exactly one putcanonical (no resend)', W.puts.length === 1, W.puts.length);
      if (fail.put === 'applyDelay') A('r7 ' + label + ': the sheet said the result is being confirmed (not "nothing changed")', sawConfirming && !sawNothingChanged, { sawConfirming, sawNothingChanged });
      A('r7 ' + label + ': the readback verified it and the story opened', /index\.html\?.*story=sqrslost01/.test(page.url()) && W.srv[X].j.rev === 6, page.url());
      let s1 = await waitIndex(page, 60000); await sleep(2500); s1 = (await waitIndex(page, 30000)) || s1;
      const after = await dumpLS(insp);
      A('r7 ' + label + ': the device equals the restored version', stable(turnsOf(after[BODY(X)])) === stable(W.srv[X].j.record.body.turns), s1);
      A('r7 ' + label + ': no page error, no dialog', !W.cons.length, W.cons);
    } finally { await ctx.close(); }
  }
}

async function r8(browser, perTurn) {   // r4 (independent review): legacy-shape cast grew -> refused before sending; sheet closed before the open -> no navigation
  { const X = 'sqrscast01';
    const w = world([ST(X, '人が増えた物語', 30 * MIN, { hist: HIST, extra: true }), ST('sqrsothr02', 'ほかの物語', 50 * HOUR)], perTurn), W = mkServer(w);
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    try {
      const insp = await seedCtx(ctx, W, w.dev, KEYON), page = await newPage(ctx, W); await home(page);
      if (!(await waitBtn(page, X, 20000))) { A('r8 cast grew: entry shown', false); return; }
      const before = await dumpLS(insp), srv0 = clone(W.srv[X].j);
      A('r8 cast grew: fixture: legacy shape (no asset v2), the current version has 新顔の男, the history versions do not', !srv0.record.body.assetSchema && JSON.stringify(srv0.record.body.cast).includes('新顔の男') && !JSON.stringify(W.hist[X][0].j.record.body.cast).includes('新顔の男'));
      await page.click('#detail #rs1Btn'); await waitSheet(page, t => t.rows > 0, 20000); await pickRow(page, 20); await waitSheet(page, t => t.go, 10000);
      await page.click('#rs1sheet [data-rs1="go"]');
      const D = await waitSheet(page, t => !t.running && !t.go && /ng|ok/.test(t.kind), 30000); await sleep(1500);
      A('r8 cast grew: plain message (登場人物 … 何も変わっていません), no code', D && /ng/.test(D.kind) && /登場人物/.test(D.msg) && /何も変わっていません/.test(D.msg) && !/[A-Z_]{6,}|server:/.test(D.msg), D && D.msg);
      A('r8 cast grew: no putcanonical, server unchanged, device unchanged, story not opened', W.puts.length === 0 && W.srv[X].j.rev === 5 && W.srv[X].j.serverHash === srv0.serverHash && sameStory(before, await dumpLS(insp), X).ok && /home\.html/.test(page.url()), { puts: W.puts.length, url: page.url() });
      A('r8 cast grew: no page error, no dialog', !W.cons.length, W.cons);
    } finally { await ctx.close(); } }
  { const X = 'sqrsclos01';
    const w = world([ST(X, '閉じる物語', 30 * MIN, { hist: HIST })], perTurn), W = mkServer(w);
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    try {
      await seedCtx(ctx, W, w.dev, KEYON); const page = await newPage(ctx, W); await home(page);
      if (!(await waitBtn(page, X, 20000))) { A('r8 close: entry shown', false); return; }
      await page.click('#detail #rs1Btn'); await waitSheet(page, t => t.rows > 0, 20000); await pickRow(page, 20); await waitSheet(page, t => t.go, 10000);
      await page.click('#rs1sheet [data-rs1="go"]');
      const D = await waitSheet(page, t => /ok/.test(t.kind), 30000);
      const closed = await page.evaluate(() => { const b = document.querySelector('#rs1sheet [data-rs1="close"]'); if (b) { b.click(); return true; } window.__v292DfixRESTORE1.closeSheet(); return !document.getElementById('rs1sheet'); });
      await sleep(3000);
      A('r8 close: restored on the server, the sheet closed within 0.9 s of the success message', D && /ok/.test(D.kind) && W.srv[X].j.rev === 6 && closed, { msg: D && D.msg, rev: W.srv[X].j.rev });
      A('r8 close: the story page did not open (still HOME)', /home\.html/.test(page.url()) && !(await page.evaluate(() => document.getElementById('rs1sheet'))), page.url());
      A('r8 close: no page error, no dialog', !W.cons.length, W.cons);
    } finally { await ctx.close(); } }
}

const RUN = { r1, r2, r3, r4, r5, r6, r7, r8 };
for (const [bname, bt] of [['chromium', pw.chromium], ['webkit', pw.webkit]]) {
  if (ONLY && ONLY !== bname) continue;
  for (const sc of SCS) {
    TAG = bname + '/' + sc; const t0 = Date.now();
    const browser = await bt.launch(bname === 'chromium' ? { args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>'] } : {});
    try {
      const perTurn = 600;
      const p0 = patchCount; await RUN[sc](browser, perTurn);
      if (MODE === 'owner') A('mode owner: the served RESTORE1 had RS_OWNER_GO = true', patchCount > p0, patchCount - p0);
    } catch (e) { A('scenario ran', false, String(e && e.stack || e)); }
    finally { await browser.close(); INFO('time', Math.round((Date.now() - t0) / 1000) + ' s'); }
  }
}
const by = {}; for (const r of R) { const k = r.tag; by[k] = by[k] || { p: 0, f: 0 }; r.ok ? by[k].p++ : by[k].f++; }
console.log('\nSUMMARY (mode ' + MODE + ')'); for (const k of Object.keys(by)) console.log('  ' + k.padEnd(18) + ' ' + by[k].p + ' PASS / ' + by[k].f + ' FAIL');
const fails = R.filter(r => !r.ok); console.log((R.length - fails.length) + ' PASS / ' + fails.length + ' FAIL');
process.exit(fails.length ? 1 : 0);
