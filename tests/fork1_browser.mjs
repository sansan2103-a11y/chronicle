// FORK1 (「この版を新しい物語として開く」・GPT #127-ZS 案 B / #127-ZT) on HOME in real browsers (Chromium and WebKit; optional, needs Playwright ->
// NOT registered in run_all.mjs). Same rig as tests/restore1_browser.mjs (copied helpers): real site files served from disk on a made-up
// https://*.pages.dev origin, /api/* answered by an in-memory server, everything else aborted. Synthetic stories only. Nothing on disk is changed.
// The in-memory server also answers op 'copyhistory' like Worker v46.64-fork1 (contract of the orchestrator): the history row (id, kind, rev, hash)
// becomes a new canonical story newId at rev 1 with the sent title (memoryV1 dropped); same mid = the same answer; a taken newId / a missing row
// = refusal and nothing written; the root JSON says copyHistory: 'ch1' (W.cap). Error codes and lost answers can be injected.
// FORK1 is switched on with the test key v292DfixFORK1On='1' (or --mode=owner: served copy with FK_OWNER_GO = true, no key).
// Scenarios (--sc=f1,...):
//   f1  from the RESTORE1 confirmation: 「この版を新しい物語として開く」 -> FORK1 sheet (title 「元の題名（M月D日 H:MM の版）」, the three notes)
//       -> one copyhistory (whitelisted fields) -> getstory(newId) -> HOME list refreshed -> the new story opens and the normal import (fix705)
//       puts the chosen version on the device; the original story (device and server) and its history are unchanged; HOME lists both.
//   f2  from the cast-changed refusal (the current version has one more character): the button is there; the fork opens the old version.
//   f3  lost answers: not applied -> 「自動では送り直しません」, one copyhistory, getstory(newId) only, pending { newId, mid, title } in the one
//       localStorage key; the tab is CLOSED and HOME opened again -> the sheet says the last result is unconfirmed -> the same newId + mid +
//       title once -> opens. Applied but the answer lost -> getstory(newId) finds it -> opens, one copyhistory.
//   f4  off: shipped (no key) / old Worker without copyHistory -> no button and no root read by FORK1; Vault-hidden story (unlocked) -> FORK1.on
//       false, openSheet off, run refused, no copyhistory; kill v292DfixFORK1Off -> no global; the RESTORE1 screens look as before.
//   f5  Worker refusal (copy-history-not-found): plain message, nothing created, nothing opened, no retry button, no pending.
// usage: node tests/fork1_browser.mjs [--only=chromium|webkit] [--sc=f1,f2] [--mode=owner] [--verbose]
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import crypto from 'node:crypto';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), site = path.join(here, '..');
const args = process.argv.slice(2), opt = n => { const a = args.find(x => x === '--' + n || x.startsWith('--' + n + '=')); return a === undefined ? null : (a.includes('=') ? a.split('=').slice(1).join('=') : true); };
const VERBOSE = !!opt('verbose'), ONLY = opt('only');
const MODE = opt('mode') === 'owner' ? 'owner' : 'key';
const ALL_SC = ['f1', 'f2', 'f3', 'f4', 'f5'];
const SCS = opt('sc') ? String(opt('sc')).split(',') : ALL_SC;
let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch (e) { console.log('SKIP: playwright is not installed'); process.exit(3); }

const HOST = 'fork1-qa.pages.dev', ORIGIN = 'https://' + HOST, ACCT = 'acc_qa_fork1';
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
  const W = { srv: w0.srv, hist: w0.hist, api: [], blocked: [], writes: [], puts: [], copies: [], idem: {}, cap: 'ch1', restores: 0, cons: [], me: { accountId: ACCT, entitlement: 'owner' }, vault: false /* false | 'locked' | 'unlocked' */, hidden: new Set(), fail: {} };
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
      // ---- copyhistory (Worker v46.64-fork1 contract): one new canonical story (rev 1) from a history row; same mid = same answer; nothing written on refusal ----
      if (u.pathname === '/api/save' && op === 'copyhistory') { W.copies.push(clone(body));
        if (W.fail.copy === 'abort') { W.fail.copy = W.fail.copyOnce ? null : W.fail.copy; return route.abort(); }
        if (W.fail.copyErr) return send(W.fail.copyErr[0], { ok: false, shadow: true, errorCode: W.fail.copyErr[1], requestId: 'rq' });
        if (W.idem[body.mid]) { const rp = W.idem[body.mid]; return send(rp.status, rp.j); }
        const s = W.srv[body.id]; if (!s || hid(body.id)) return NF();
        if (W.vault && W.hidden.has(String(body.id))) return send(409, { ok: false, shadow: true, errorCode: 'copy-vault-hold' });
        const h = (W.hist[body.id] || []).find(x => x.kind === body.kind && x.rev === body.rev && x.hash === body.hash);
        if (!h) return send(409, { ok: false, shadow: true, errorCode: 'copy-history-not-found' });
        if (!/^s[0-9a-z]{8,10}$/.test(String(body.newId)) || body.newId === body.id) return send(400, { ok: false, shadow: true, errorCode: 'bad-new-id' });
        if (W.srv[body.newId]) return send(409, { ok: false, shadow: true, errorCode: 'copy-newid-taken' });
        const t = String(body.title || '').trim(); if (!t || Array.from(t).length > 40 || /[\u0000-\u001f]/.test(t)) return send(400, { ok: false, shadow: true, errorCode: 'bad-title' });
        const rec = clone(h.j.record); rec.title = t; if (rec.sidecar && rec.sidecar.memoryV1) delete rec.sidecar.memoryV1;
        const sh = hashOf(body.newId, rec);
        W.srv[body.newId] = { status: 200, j: { ok: true, id: body.newId, authority: 'canonical', locked: false, deleted: false, rev: 1, recordSchema: 2, serverHash: sh, record: rec, updatedAt: Date.now() } };
        const ans = { status: 200, j: { ok: true, shadow: true, id: body.newId, srcId: body.id, rev: 1, serverHash: sh, castIdMap: { count: 5 }, imagesCopied: 0, memoryDropped: false, requestId: 'rq' } };
        W.idem[body.mid] = ans;
        if (W.fail.copy === 'applyAbort') { W.fail.copy = null; return route.abort(); }
        return send(ans.status, ans.j); }
      if (u.pathname === '/api/' || u.pathname === '/api') return send(200, Object.assign({ ok: true, workerBuild: 'qa-fake-worker', capabilities: {} }, W.cap ? { copyHistory: W.cap } : {}));
      W.writes.push(op || u.pathname);
      return send(404, { ok: false, error: 'not implemented in the test server', errorCode: 'NOT_FOUND' });
    }
    const f = path.join(site, decodeURIComponent(u.pathname === '/' ? '/home.html' : u.pathname));
    if (!f.startsWith(site) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' });
    let buf = fs.readFileSync(f);
    if (path.basename(f) === 'v292DfixFORK1-copy.js' && MODE === 'owner') {   // served copy only: --mode=owner -> FK_OWNER_GO = true (no key)
      const t = buf.toString('utf8'); if (t.split('var FK_OWNER_GO = false;').length !== 2) throw new Error('FK_OWNER_GO = false not found exactly once');
      buf = Buffer.from(t.replace('var FK_OWNER_GO = false;', 'var FK_OWNER_GO = true;'), 'utf8'); patchCount++; }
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
const KEYON = MODE === 'key' ? { v292DfixFORK1On: '1' } : {};   // RESTORE1 ships its owner stage open (RS_OWNER_GO = true)
const ST = (id, title, age, o) => Object.assign({ id, title, age }, o || {});
const HIST = [{ kind: 'last', rev: 4, turns: 28, ago: 1 * HOUR }, { kind: 'spaced', rev: 4, turns: 28, ago: 1 * HOUR }, { kind: 'preshrink', rev: 3, turns: 26, ago: 3 * HOUR }, { kind: 'spaced', rev: 2, turns: 20, ago: 5 * HOUR }];
const STORY_WRITE = /^(putcanonical|putstory|promote|delete|forceput|put$|save$)/;


// ============================== FORK1 helpers ==============================
const NEWID_RE = /^s[0-9a-z]{8,10}$/;
const verLabel = t => { const d = new Date(t); return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); };
const fkText = page => page.evaluate(() => { const s = document.getElementById('fk1sheet'); if (!s) return null; return { text: s.textContent, go: !!s.querySelector('[data-fk1="go"]'), goText: (s.querySelector('[data-fk1="go"]') || {}).textContent || '', running: !!s.querySelector('button[disabled]'), msg: (s.querySelector('#fk1msg') || {}).textContent || '', kind: (s.querySelector('#fk1msg') || { className: '' }).className }; }).catch(() => null);
async function waitFk(page, pred, ms) { const t0 = Date.now(); let t = null; while (Date.now() - t0 < ms) { t = await fkText(page); if (t && pred(t)) return t; await sleep(150); } return t; }
const pendOf = page => page.evaluate(() => { try { return localStorage.getItem('v292DfixFORK1Pending'); } catch (e) { return 'ERR'; } }).catch(() => 'NAV');
async function toConfirm(page, X, turns) {   // HOME -> RESTORE1 sheet -> pick the version -> confirmation
  if (!(await waitBtn(page, X, 20000))) return null;
  await page.click('#detail #rs1Btn'); await waitSheet(page, t => t.rows > 0, 20000);
  if (!(await pickRow(page, turns))) return null;
  return waitSheet(page, t => t.go, 10000);
}
const hasFork = page => page.evaluate(() => !!document.querySelector('#rs1sheet [data-rs1="fork"]'));
async function waitFork(page, ms) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await hasFork(page)) return true; await sleep(150); } return false; }
async function waitUrl(page, re, ms) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (re.test(page.url())) return true; await sleep(100); } return false; }
const copyCalls = W => W.api.filter(a => a.op === 'copyhistory');

// ============================== scenarios ==============================
async function f1(browser, perTurn) {
  const X = 'sqfkmain01', Y = 'sqfkothr02', TITLE = '港町の物語';
  const w = world([ST(X, TITLE, 2 * MIN, { active: true, hist: HIST }), ST(Y, 'ほかの物語', 50 * HOUR)], perTurn), W = mkServer(w);
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const insp = await seedCtx(ctx, W, w.dev, KEYON), page = await newPage(ctx, W); await home(page);
    const who = await page.evaluate(() => window.__v292DfixFORK1 && window.__v292DfixFORK1.who()); INFO('who', who);
    A('FORK1 is on (' + (MODE === 'key' ? 'test key' : 'owner stage') + ')', who && who.on === true && who.why === (MODE === 'key' ? 'key' : 'owner'), who);
    const C = await toConfirm(page, X, 20);
    A('f1: RESTORE1 confirmation reached (20-turn version)', !!C, C);
    A('f1: the confirmation has 「この版を新しい物語として開く」', await waitFork(page, 10000));
    const before = await dumpLS(insp), srv0 = clone(W.srv[X].j), hist0 = stable(W.hist[X]), h2 = W.hist[X].find(h => h.kind === 'spaced' && h.rev === 2);
    const want = TITLE + '（' + verLabel(h2.savedAt) + ' の版）';
    await page.click('#rs1sheet [data-rs1="fork"]');
    const F = await waitFk(page, t => t.go, 10000); INFO('fork sheet', F && F.text);
    A('f1: the FORK1 sheet shows the new title 「' + want + '」 and the three notes; the RESTORE1 sheet is closed', F && F.text.indexOf('新しい物語の題名: 「' + want + '」') >= 0 && /元の物語は変わりません/.test(F.text) && /長期記憶は引き継がれません。新しい物語が、最近のターンからあらためて作ります/.test(F.text) && /人物の絵を写すのは、新しい形式の絵（asset v2）を使っている物語だけです/.test(F.text) && /いつもどおり絵を作り直します/.test(F.text) && !(await page.$('#rs1sheet')), F && F.text);
    A('f1: nothing sent before 「新しい物語として開く」', copyCalls(W).length === 0 && W.puts.length === 0);
    await page.click('#fk1sheet [data-fk1="go"]');
    A('f1: the new story page opens by itself', await waitUrl(page, /index\.html\?.*story=s/, 20000), page.url());
    const c = W.copies[0] || {}, newId = c.newId;
    A('f1: exactly one copyhistory: source id, kind spaced, rev 2, the history hash, newId, title, cap 2, mid fk1:<newId> (no other field)', W.copies.length === 1 && c.op === 'copyhistory' && c.id === X && c.kind === 'spaced' && c.rev === 2 && c.hash === h2.hash && NEWID_RE.test(newId) && newId !== X && c.title === want && c.clientCanonicalSchemaMax === 2 && c.mid === 'fk1:' + newId && stable(Object.keys(c).sort()) === stable(['clientCanonicalSchemaMax', 'hash', 'id', 'kind', 'mid', 'newId', 'op', 'rev', 'title']), c);
    const ops = W.api.map(a => a.op + (a.id === newId ? ':new' : ''));
    const ic = ops.indexOf('copyhistory'), ig = ops.indexOf('getstory:new', ic), il = ops.indexOf('listshadow', ic);
    A('f1: after the 200: getstory(newId) (canonical check), then the HOME list (listshadow) is read again', ic >= 0 && ig > ic && il > ig, ops.slice(Math.max(0, ic - 2), ic + 6));
    A('f1: the URL is the new story', page.url().indexOf('story=' + newId) >= 0, page.url());
    let s1 = await waitIndex(page, 60000); await sleep(3000); s1 = (await waitIndex(page, 30000)) || s1; INFO('index', s1);
    const after = await dumpLS(insp);
    A('f1: the device now has the new story = the chosen version (20 turns, same as the server copy)', stable(turnsOf(after[BODY(newId)])) === stable(W.srv[newId].j.record.body.turns) && turnsOf(after[BODY(newId)]).length === 20, { n: (turnsOf(after[BODY(newId)]) || []).length });
    A('f1: the import ended same-hash', s1 && s1.verdict === 'CANONICAL_SAME_HASH', s1);
    A('f1: the new story\'s meta row carries the new title', /港町の物語（/.test(metaRow(after, newId)), metaRow(after, newId));
    A('f1: the original story is unchanged on the server (rev 5, same hash, same history rows)', W.srv[X].j.rev === 5 && W.srv[X].j.serverHash === srv0.serverHash && stable(W.hist[X]) === hist0);
    A('f1: the original story is unchanged on the device; the other story too', sameStory(before, after, X).ok && sameStory(before, after, Y).ok, [sameStory(before, after, X), sameStory(before, after, Y)]);
    A('f1: no putcanonical / other story write, no page error, no dialog', W.puts.length === 0 && !W.writes.some(x => STORY_WRITE.test(String(x))) && !W.cons.length, { puts: W.puts.length, writes: W.writes, cons: W.cons });
    A('f1: no pending left in localStorage', (await pendOf(page)) === null);
    await home(page, 3000);
    const cards = await page.evaluate(ids => ids.map(id => !!document.querySelector('#grid .card[data-id="' + id + '"]')), [X, newId]);
    A('f1: HOME lists both the original and the new story', cards[0] && cards[1], cards);
  } finally { await ctx.close(); }
}

async function f2(browser, perTurn) {   // from the cast-changed refusal
  const X = 'sqfkcast01', TITLE = '人が増えた物語';
  const w = world([ST(X, TITLE, 30 * MIN, { hist: HIST, extra: true })], perTurn), W = mkServer(w);
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const insp = await seedCtx(ctx, W, w.dev, KEYON), page = await newPage(ctx, W); await home(page);
    const C = await toConfirm(page, X, 20); A('f2: confirmation reached', !!C);
    await page.click('#rs1sheet [data-rs1="go"]');
    const D = await waitSheet(page, t => !t.running && !t.go && /ng|ok/.test(t.kind), 30000);
    A('f2: RESTORE1 refuses (cast-changed, plain message), nothing sent', D && /登場人物/.test(D.msg) && W.puts.length === 0, D && D.msg);
    A('f2: the refusal screen has 「この版を新しい物語として開く」', await waitFork(page, 5000));
    await page.click('#rs1sheet [data-rs1="fork"]'); await waitFk(page, t => t.go, 10000);
    await page.click('#fk1sheet [data-fk1="go"]');
    A('f2: the new story opens', await waitUrl(page, /index\.html\?.*story=s/, 20000), page.url());
    const newId = (W.copies[0] || {}).newId;
    let s = await waitIndex(page, 60000); await sleep(3000); s = (await waitIndex(page, 30000)) || s;
    const after = await dumpLS(insp), body = (() => { try { return JSON.parse(after[BODY(newId)]); } catch (e) { return null; } })();
    A('f2: the device has the old version (20 turns, without 新顔の男); the original keeps 新顔の男 on the server', body && body.turns.length === 20 && JSON.stringify(W.srv[newId].j.record.body.cast).indexOf('新顔の男') < 0 && JSON.stringify(W.srv[X].j.record.body.cast).indexOf('新顔の男') >= 0 && W.srv[X].j.rev === 5, { n: body && body.turns.length, verdict: s && s.verdict });
    A('f2: one copyhistory, no putcanonical, no page error, no dialog', W.copies.length === 1 && W.puts.length === 0 && !W.cons.length, W.cons);
  } finally { await ctx.close(); }
}

async function f3(browser, perTurn) {   // lost answers
  { const X = 'sqfklost01';
    const w = world([ST(X, '通信が切れる物語', 30 * MIN, { hist: HIST })], perTurn), W = mkServer(w); W.fail.copy = 'abort'; W.fail.copyOnce = true;
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    try {
      const insp = await seedCtx(ctx, W, w.dev, KEYON); let page = await newPage(ctx, W); await home(page);
      await toConfirm(page, X, 20); await waitFork(page, 10000);
      await page.click('#rs1sheet [data-rs1="fork"]'); await waitFk(page, t => t.go, 10000);
      await page.click('#fk1sheet [data-fk1="go"]');
      const D = await waitFk(page, t => !t.running && /ng|ok/.test(t.kind), 40000); INFO('lost message', D && D.msg);
      const newId = (W.copies[0] || {}).newId;
      A('f3 lost: message 「自動では送り直しません」 + 「もう一度試す」', D && /自動では送り直しません/.test(D.msg) && D.goText === 'もう一度試す', D);
      A('f3 lost: one copyhistory, one getstory(newId), no story created', W.copies.length === 1 && W.api.filter(a => a.op === 'getstory' && a.id === newId).length === 1 && !W.srv[newId], W.api.map(a => a.op));
      const pend = await pendOf(page); let pv = null; try { pv = JSON.parse(pend); } catch (e) {}
      A('f3 lost: the one localStorage key holds the pending { newId, mid, the new title, fingerprints } (no source id, no account id)', pv && pv.v === 2 && pv.newId === newId && pv.mid === 'fk1:' + newId && pv.title === (W.copies[0] || {}).title && pend.indexOf(X) < 0 && pend.indexOf(ACCT) < 0 && /^[0-9a-f]{16}$/.test(pv.a), pend);
      const ls = await dumpLS(insp); A('f3 lost: nothing about the new story in localStorage', !Object.keys(ls).some(k => k.indexOf(newId) >= 0) && String(ls.chr6_slots_meta || '').indexOf(newId) < 0);
      await sleep(3000); A('f3 lost: nothing sent by itself afterwards', W.copies.length === 1);
      /* M1: the tab is closed (or discarded by iOS); HOME is opened again in a new tab -> the pending is still there */
      await page.close(); const page2 = await newPage(ctx, W); await home(page2);
      await toConfirm(page2, X, 20); await waitFork(page2, 10000);
      await page2.click('#rs1sheet [data-rs1="fork"]'); const F2 = await waitFk(page2, t => t.go, 10000);
      A('f3 new tab: the sheet says the last result is not confirmed yet and shows the stored title', F2 && /前回の操作の結果を、まだ確かめられていません/.test(F2.text) && F2.text.indexOf('「' + (W.copies[0] || {}).title + '」') >= 0, F2 && F2.text);
      A('f3 new tab: nothing sent by opening the sheet', W.copies.length === 1);
      page = page2;
      await page.click('#fk1sheet [data-fk1="go"]');
      A('f3 retry: the new story opens', await waitUrl(page, /index\.html\?.*story=s/, 20000), page.url());
      A('f3 retry: one more copyhistory with the same newId + mid + title; one story created', W.copies.length === 2 && W.copies[1].newId === newId && W.copies[1].mid === W.copies[0].mid && W.copies[1].title === W.copies[0].title && !!W.srv[newId] && page.url().indexOf(newId) >= 0, W.copies.map(c => [c.newId, c.mid]));
      let s = await waitIndex(page, 60000); await sleep(2500); s = (await waitIndex(page, 30000)) || s;
      const after = await dumpLS(insp);
      A('f3 retry: imported (20 turns), pending cleared, no page error / dialog', (turnsOf(after[BODY(newId)]) || []).length === 20 && (await pendOf(page)) === null && !W.cons.length, { s, cons: W.cons });
    } finally { await ctx.close(); } }
  { const X = 'sqfkappl01';
    const w = world([ST(X, '届いていた物語', 30 * MIN, { hist: HIST })], perTurn), W = mkServer(w); W.fail.copy = 'applyAbort';
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    try {
      const insp = await seedCtx(ctx, W, w.dev, KEYON), page = await newPage(ctx, W); await home(page);
      await toConfirm(page, X, 20); await waitFork(page, 10000);
      await page.click('#rs1sheet [data-rs1="fork"]'); await waitFk(page, t => t.go, 10000);
      await page.click('#fk1sheet [data-fk1="go"]');
      A('f3 applied+lost: the new story opens after getstory(newId) found it', await waitUrl(page, /index\.html\?.*story=s/, 40000), page.url());
      const newId = (W.copies[0] || {}).newId;
      A('f3 applied+lost: one copyhistory only (no resend)', W.copies.length === 1 && page.url().indexOf(newId) >= 0, W.copies.length);
      let s = await waitIndex(page, 60000); await sleep(2500); s = (await waitIndex(page, 30000)) || s;
      A('f3 applied+lost: imported (20 turns), no page error / dialog', (turnsOf((await dumpLS(insp))[BODY(newId)]) || []).length === 20 && !W.cons.length, { s, cons: W.cons });
    } finally { await ctx.close(); } }
}

async function f4(browser, perTurn) {   // off paths
  const X = 'sqfkoff001';
  const runs = [['old Worker (no copyHistory in the root)', W => { W.cap = null; }, KEYON, 'cap'],
                ['kill v292DfixFORK1Off', () => {}, Object.assign({ v292DfixFORK1Off: '1' }, KEYON), 'absent']];
  if (MODE === 'key') runs.unshift(['shipped (no key)', () => {}, {}, 'not-enabled']);
  for (const [label, setup, keys, why] of runs) {
    const w = world([ST(X, '使えない物語', 30 * MIN, { hist: HIST })], perTurn), W = mkServer(w); setup(W);
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    try {
      await seedCtx(ctx, W, w.dev, keys); const page = await newPage(ctx, W); await home(page);
      const C = await toConfirm(page, X, 20); await sleep(1500);
      const st = await page.evaluate(() => window.__v292DfixFORK1 ? window.__v292DfixFORK1.status() : 'absent');
      INFO(label, st);
      A('f4 ' + label + ': the RESTORE1 confirmation is there without the fork button', C && C.go && !(await hasFork(page)));
      if (why === 'absent') A('f4 ' + label + ': no FORK1 global', st === 'absent');
      if (why === 'not-enabled') A('f4 ' + label + ': off (not-enabled) and the root was never read by FORK1', st && st.who.why === 'not-enabled' && st.probes === 0, st);
      if (why === 'cap') A('f4 ' + label + ': on for the account but the capability is false', st && st.who.on === true && st.cap === false, st);
      A('f4 ' + label + ': no copyhistory, no page error', W.copies.length === 0 && !W.cons.length, W.cons);
    } finally { await ctx.close(); }
  }
  { const H = 'sqfkvlt001', V = 'sqfkvlt002';
    const w = world([ST(H, '隠した物語', 3 * MIN, { hist: HIST }), ST(V, '隠していない物語', 50 * HOUR, { hist: HIST })], perTurn), W = mkServer(w); W.vault = 'unlocked'; W.hidden.add(H);
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    try {
      await seedCtx(ctx, W, w.dev, KEYON); const page = await newPage(ctx, W); await home(page, 4000);
      await page.evaluate(() => window.__v292DfixFORK1.prime()); await sleep(500);
      const r = await page.evaluate(async id => { const F = window.__v292DfixFORK1; const o = await F.openSheet({ srcId: id, kind: 'spaced', rev: 2, hash: 'a'.repeat(64), savedAt: Date.now(), title: 'x' });
        const run = await F.run(id, { kind: 'spaced', rev: 2, hash: 'a'.repeat(64), savedAt: Date.now() }, {}); return { on: F.on(id), o, run, sheet: !!document.getElementById('fk1sheet') }; }, H);
      INFO('vault hidden', r);
      A('f4 Vault hidden (unlocked): on false, openSheet off, run refused (vault), no sheet', r.on === false && r.o.code === 'off' && r.run.code === 'refused' && /^vault/.test(r.run.why) && !r.sheet, r);
      const v = await page.evaluate(id => window.__v292DfixFORK1.on(id), V);
      A('f4 Vault: the visible story of the same Vault account is on', v === true);
      A('f4 Vault: no copyhistory, no page error', W.copies.length === 0 && !W.cons.length, W.cons);
    } finally { await ctx.close(); } }
}

async function f5(browser, perTurn) {   // Worker refusal
  const X = 'sqfkrefu01';
  const w = world([ST(X, '断られる物語', 30 * MIN, { hist: HIST })], perTurn), W = mkServer(w); W.fail.copyErr = [409, 'copy-history-not-found'];
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const insp = await seedCtx(ctx, W, w.dev, KEYON), page = await newPage(ctx, W); await home(page);
    const before = await dumpLS(insp);
    await toConfirm(page, X, 20); await waitFork(page, 10000);
    await page.click('#rs1sheet [data-rs1="fork"]'); await waitFk(page, t => t.go, 10000);
    await page.click('#fk1sheet [data-fk1="go"]');
    const D = await waitFk(page, t => !t.running && /ng|ok/.test(t.kind), 30000); await sleep(1500);
    A('f5: plain message (この版はクラウドにもう残っていません … 何も作っていません), no retry button', D && /もう残っていません/.test(D.msg) && /何も作っていません/.test(D.msg) && !D.go, D);
    A('f5: one copyhistory, no getstory of a new id, nothing created, still on HOME', W.copies.length === 1 && Object.keys(W.srv).length === 1 && /home\.html/.test(page.url()), { n: Object.keys(W.srv).length, url: page.url() });
    A('f5: no pending, device unchanged, no page error / dialog', (await pendOf(page)) === null && sameStory(before, await dumpLS(insp), X).ok && !W.cons.length, W.cons);
  } finally { await ctx.close(); }
}

const RUN = { f1, f2, f3, f4, f5 };
for (const [bname, bt] of [['chromium', pw.chromium], ['webkit', pw.webkit]]) {
  if (ONLY && ONLY !== bname) continue;
  for (const sc of SCS) {
    TAG = bname + '/' + sc; const t0 = Date.now();
    const browser = await bt.launch(bname === 'chromium' ? { args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>'] } : {});
    try {
      const perTurn = 600;
      const p0 = patchCount; await RUN[sc](browser, perTurn);
      if (MODE === 'owner') A('mode owner: the served FORK1 had FK_OWNER_GO = true', patchCount > p0, patchCount - p0);
    } catch (e) { A('scenario ran', false, String(e && e.stack || e)); }
    finally { await browser.close(); INFO('time', Math.round((Date.now() - t0) / 1000) + ' s'); }
  }
}
const by = {}; for (const r of R) { const k = r.tag; by[k] = by[k] || { p: 0, f: 0 }; r.ok ? by[k].p++ : by[k].f++; }
console.log('\nSUMMARY (mode ' + MODE + ')'); for (const k of Object.keys(by)) console.log('  ' + k.padEnd(18) + ' ' + by[k].p + ' PASS / ' + by[k].f + ' FAIL');
const fails = R.filter(r => !r.ok); console.log((R.length - fails.length) + ' PASS / ' + fails.length + ' FAIL');
process.exit(fails.length ? 1 : 0);
