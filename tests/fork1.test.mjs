import { PanelClick, panel } from './helpers/story-reopen.mjs';
async function manualResume(X,name='fk1',stale=false){
  const sheet=name+'sheet',button='data-'+name,box=X.dom.byId.get(sheet)
  for(let i=0;i<100&&!box.innerHTML.includes(button+'="resume"');i++)await sleep(10)
  A(!X.calls.open.length&&X.calls.refresh===1&&box.innerHTML.includes(button+'="resume"'),'After refresh the story awaits a manual resume')
  A(click(X.dom,sheet,button,'resume',false)&&!X.calls.open.length,'A scripted resume leaves the result on screen')
  if(stale)X.list.stories=X.list.stories.slice()
  const pressed=click(X.dom,sheet,button,'resume',true)
  if(stale)A(pressed&&!X.calls.open.length&&X.dom.byId.has(sheet)&&!box.innerHTML.includes(button+'="resume"'),'A superseded list invalidates resume')
  else A(pressed&&!X.dom.byId.has(sheet),'An explicit resume opens the selected story and closes the sheet')
  return box.innerHTML
}
async function restoreSheet(){
  const X=await ready(mk({ls:KEY,putResp:{status:200,j:{ok:true,restored:true,prerestoreRev:5,rev:6}}}))
  await rsTo(X,'confirm')
  X.w.__v292Dfix697.historyReadOnce=(op,id,_,cb)=>{
    A(op==='listhistory'&&id===SID,'Verifies that the version before restore still exists')
    cb({status:200,j:{ok:true,id,history:[{kind:'prerestore',rev:5,hash:HH('a'),savedAt:SAVED,turnCount:20}]}})
  }
  A(click(X.dom,'rs1sheet','data-rs1','go',false)&&X.R.status().sheet==='confirm'&&!X.calls.put.length,'A scripted restore cannot submit')
  click(X.dom,'rs1sheet','data-rs1','go')
  const html=await manualResume(X,'rs1')
  A(X.calls.put.length===1&&X.calls.put[0].restoreTicket&&X.calls.open.length===1&&X.calls.open[0]===SID&&
    html.includes('戻す前の版'),'The clicked restore keeps the previous version and resumes the selected story')
  const Y=await ready(mk({ls:KEY}))
  await Y.F.openSheet({...ROW,srcId:SID,title:TITLE})
  click(Y.dom,'fk1sheet','data-fk1','go')
  await manualResume(Y,'fk1',true)
}
// FORK1 (「この版を新しい物語として開く」・GPT #127-ZS 案 B / #127-ZT): the decision logic of v292DfixFORK1-copy.js, its entry in
// v292DfixRESTORE1-restore.js (r8) and the fix697 narrow write port copyHistoryOnce, in node.
// The real FORK1 and RESTORE1 files run in a vm sandbox with stubs for fix893 (account), VAULTGATE2, STORE1b, fix697 (transport + a fake
// Worker for copyhistory / getstory), Web Locks, fix757 / __v292DhomeRS1 (HOME list + open), a tiny fake DOM, and fake storages that record
// every write. Synthetic data only; no network.
// Checks: who it is on for (owner + test key; shipped FK_OWNER_GO = false; kill; root capability copyHistory 'ch1'; Vault visible only);
// the title (「元の題名（M月D日 H:MM の版）」 within 40); one copyhistory with whitelisted fields, then getstory(newId); every refusal sends
// nothing more and keeps nothing pending; no answer = no resend, getstory(newId) only, the manual retry reuses the same newId + mid;
// only one fixed localStorage key holds { newId, mid, title, f, a } (no source id; a = account fingerprint, not the id), shared by every HOME
// tab of the device, cleared only on a definite outcome (never replaced by a new id because time passed: GPT #127-ZU), and ignored + cleared
// for another account; RESTORE1 shows the button only when FORK1 is on, on the confirmation
// and on the cast-changed / title-differs refusal screens; the success path refreshes the HOME list and opens through __v292DhomeRS1.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fail = 0, n = 0; const A = (c, m, d) => { n++; if (!c) { fail++; console.log('FAIL', m, d === undefined ? '' : JSON.stringify(d).slice(0, 400)); } };
const SRC_FK = fs.readFileSync(path.join(root, 'v292DfixFORK1-copy.js'), 'utf8');
const SRC_RS_SHIP = fs.readFileSync(path.join(root, 'v292DfixRESTORE1-restore.js'), 'utf8');
A(SRC_FK.split('var FK_OWNER_GO = false;').length === 2, 'shipped FORK1: FK_OWNER_GO = false exactly once');
A(SRC_FK.split('var FK_VAULT_GO = false;').length === 2, 'shipped FORK1: FK_VAULT_GO = false exactly once');
/* RESTORE1 ships its owner stage open (RS_OWNER_GO = true); here it is on through its own test key in every case */
const SRC_RS = SRC_RS_SHIP;
const SID = 'sunitfk001', TITLE = '港町の物語', SS_KEY = 'v292DfixFORK1Pending', NEWID_RE = /^s[0-9a-z]{8,10}$/;
const HH = c => c.repeat(64);
const SAVED = new Date(2026, 11, 1, 9, 5).getTime();   // 12月1日 9:05 (local time)
const ROW = { kind: 'spaced', rev: 2, hash: HH('2'), savedAt: SAVED, turnCount: 20 };
const tick = f => Promise.resolve().then(f);
const sleep = ms => new Promise(r => setTimeout(r, ms));

function fakeDom() {
  const byId = new Map();
  const mkEl = tag => { const e = { tag, id: '', attrs: {}, children: [], innerHTML: '', textContent: '', parentNode: null, listeners: {}, style: {},
    setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k]; }, addEventListener(t, f) { this.listeners[t] = f; },
    appendChild(c) { c.parentNode = this; this.children.push(c); if (c.id) byId.set(c.id, c); return c; },
    removeChild(c) { this.children = this.children.filter(x => x !== c); c.parentNode = null; if (c.id && byId.get(c.id) === c) byId.delete(c.id); } }; return e; };
  return { byId, doc: { getElementById: id => byId.get(id) || null, createElement: mkEl, body: mkEl('body'), head: mkEl('head'), documentElement: mkEl('html') } };
}
/* click a button by its data attribute inside a sheet (the sheet's own click listener, like a real click) */
function click(dom, sheetId, attr, val, trusted=true) {
  const box = dom.byId.get(sheetId); if (!box) return false;
  if (box.innerHTML.indexOf(attr + '="' + val + '"') < 0) return false;
  const btn = { getAttribute: k => (k === attr ? val : null) };
  box.listeners.click(new PanelClick({closest:s=>s==='['+attr+']'||s==='['+attr+'="'+val+'"]'?btn:null},trusted));
  return true;
}

function mk(o) {
  o = o || {};
  const data = (o.shared && o.shared.data) || new Map();   /* o.shared = two HOME tabs of one device (same localStorage, same Worker) */
  for (const [k, v] of Object.entries(Object.assign(o.shared && o.shared.data ? {} : { ['chr6_slot_' + SID]: '{"turns":[]}', chr6_slots_meta: JSON.stringify([{ id: SID, name: TITLE }]) }, o.ls || {}))) data.set(k, v);
  const writes = [], lsSets = [], ssWrites = [], ss = new Map();
  const ls = { getItem: k => (data.has(String(k)) ? data.get(String(k)) : null), setItem: (k, v) => { writes.push('set:' + k); lsSets.push([String(k), String(v)]); data.set(String(k), String(v)); }, removeItem: k => { writes.push('rem:' + k); data.delete(String(k)); }, key: i => [...data.keys()][i] || null, get length() { return data.size; } };
  const sst = { getItem: k => (ss.has(String(k)) ? ss.get(String(k)) : null), setItem: (k, v) => { ssWrites.push('set:' + k + '=' + v); ss.set(String(k), String(v)); }, removeItem: k => { ssWrites.push('rem:' + k); ss.delete(String(k)); } };
  if (o.ss) for (const k in o.ss) ss.set(k, o.ss[k]);
  const calls = { copy: [], getstory: [], probe: 0, auth: 0, list: 0, get: [], put: [], open: [], refresh: 0 };
  /* fake Worker: copyhistory creates newId once per mid; same mid replays; another mid with a taken newId -> copy-newid-taken */
  const created = (o.shared && o.shared.created) || new Map(); for (const [k, v] of Object.entries(o.created || {})) created.set(k, v);   // newId -> { mid }
  const W697 = {
    endpointBase: () => 'https://worker.example',
    copyHistoryOnce(p, cb) {
      calls.copy.push(JSON.parse(JSON.stringify(p)));
      const k = calls.copy.length;
      const plan = (o.copyPlan && o.copyPlan[k - 1] !== undefined) ? o.copyPlan[k - 1] : (o.copyResp !== undefined ? o.copyResp : 'ok');
      const apply = () => { if (!created.has(p.newId)) created.set(p.newId, { mid: p.mid }); };
      if (plan === 'ok') {
        const c = created.get(p.newId);
        if (c && c.mid !== p.mid) return tick(() => cb({ status: 409, j: { ok: false, errorCode: 'copy-newid-taken' } }, null));
        apply(); return tick(() => cb({ status: 200, j: { ok: true, shadow: true, id: p.newId, srcId: p.id, rev: 1, serverHash: HH('f'), castIdMap: { count: 3 }, imagesCopied: 2, memoryDropped: true, requestId: 'rq' } }, null));
      }
      if (plan === 'lost') return tick(() => cb(null, 'NETWORK_FAILED'));                       // never arrived
      if (plan === 'hold') { o.release = () => { apply(); cb({ status: 200, j: { ok: true, shadow: true, id: p.newId, rev: 1, imagesCopied: 0, memoryDropped: false } }, null); }; return; }   // in flight until released
      if (plan === 'lostApplied') { apply(); return tick(() => cb(null, 'NETWORK_FAILED')); }     // applied, answer lost
      if (plan === '500') return tick(() => cb({ status: 500, j: { ok: false, errorCode: 'INTERNAL' } }, null));
      if (plan === 'okNoVerify') { return tick(() => cb({ status: 200, j: { ok: true, shadow: true, id: p.newId, rev: 1 } }, null)); }
      if (plan === 'okWrongId') { apply(); return tick(() => cb({ status: 200, j: { ok: true, shadow: true, id: 'sother0000', rev: 1 } }, null)); }
      return tick(() => cb({ status: plan.status, j: Object.assign({ ok: false, shadow: true }, plan.j) }, null));
    },
    getStoryV2Once(id, cb) {
      calls.getstory.push(id);
      if (o.getstoryNet) return tick(() => cb(null, 'NETWORK_FAILED'));
      if (id === SID) return tick(() => cb({ status: 200, j: { ok: true, id, rev: 5, serverHash: HH('a'), authority: 'canonical', deleted: false, recordSchema: 2, record: { schema: 2, title: o.curTitle || TITLE, body: { turns: [], cast: o.curCast } } } }, null));
      if (created.has(id)) return tick(() => cb({ status: 200, j: { ok: true, id, rev: 1, serverHash: HH('f'), authority: o.newAuthority || 'canonical', deleted: false, recordSchema: 2, record: { schema: 2, title: 'x', body: { turns: [] } } } }, null));
      return tick(() => cb({ status: 404, j: { ok: false, errorCode: 'not-found' } }, null));
    },
    historyReadOnce(op, id, a, cb) {
      if (op === 'listhistory') { calls.list++; return tick(() => cb({ status: 200, j: { ok: true, id, history: [{ kind: 'spaced', rev: 2, hash: HH('2'), savedAt: SAVED, turnCount: 20, size: 9 }] } }, null)); }
      calls.get.push(a);
      return tick(() => cb({ status: 200, j: { ok: true, id, kind: a.kind, rev: a.rev, recordSchema: 2, serverHash: HH('2'), record: { schema: 2, title: o.histTitle || TITLE, deleted: false, body: { turns: [{ n: 1 }], cast: o.histCast }, sidecar: {} } } }, null));
    },
    putCanonicalOnce(p, cb) { calls.put.push(p); return tick(() => cb(o.putResp || { status: 409, j: { ok: false, errorCode: 'CHARACTER_ID_REMOVED' } }, null)); }
  };
  const locks = { query: () => Promise.resolve({ held: [], pending: [] }), request: (name, opt, cb) => Promise.resolve().then(() => cb({ name })) };
  const me = Object.assign({ accountId: 'acc1', entitlement: 'owner', status: 'active' }, o.me || {});
  const dom = fakeDom();
  const status757 = { code: 'OK' };
  const w = { localStorage: ls, sessionStorage: sst, console: { log() {}, warn() {} }, setTimeout: (f, ms) => setTimeout(f, Math.min(ms || 0, 5)), clearTimeout,
    Promise, JSON, Date, Math, String, Number, Array, Object, location: { href: 'https://x.pages.dev/home.html' }, navigator: { userAgent: 'unit', locks },
    document: dom.doc, addEventListener() {},
    fetch: (u, opt) => { calls.probe++; calls.probeUrl = String(u); calls.probeOpt = opt; if (o.rootFail) return Promise.reject(new Error('x'));
      return Promise.resolve({ status: 200, json: () => Promise.resolve(Object.assign({ ok: true, workerBuild: 'qa' }, o.noCap ? {} : { copyHistory: o.capVal || 'ch1' })) }); },
    confirm: () => { calls.confirm = (calls.confirm || 0) + 1; return true; }, alert: () => { calls.alert = (calls.alert || 0) + 1; }, prompt: () => { calls.prompt = (calls.prompt || 0) + 1; return ''; },
    __v292Dfix893: { serverMe: () => me }, __v292Dfix697: o.no697 ? undefined : W697,
    __v292DfixVAULTGATE2: { state: () => o.vgState || 'visible', authorize: () => { calls.auth++; return Promise.resolve(o.vgAuth || 'visible'); } },
    __v292DfixSTORE1b: { restoreCheck: () => Promise.resolve(null), restoreProof: () => Promise.resolve({ rev: 5, fp: HH('a') }) },
    __v292Dfix757: { refresh: () => { calls.refresh++; status757.code = 'REFRESH'; setTimeout(() => { status757.code = 'OK'; }, 10); return true; }, status: () => ({ code: status757.code }) },
    __v292DhomeRS1: null };
  w.window = w; const list=panel(root,SID,w,calls,created); vm.createContext(w);
  if (!o.noRestore) vm.runInContext(SRC_RS, w, { filename: 'v292DfixRESTORE1-restore.js' });
  vm.runInContext(o.src || SRC_FK, w, { filename: 'v292DfixFORK1-copy.js' });
  return { w, list, F: w.__v292DfixFORK1, R: w.__v292DfixRESTORE1, calls, writes, lsSets, ssWrites, ss, data, created, dom, o };
}
const KEY = { v292DfixFORK1On: '1', v292DfixRESTORE1On: '1' };
const ready = async X => { await X.F.prime(); return X; };

// ---------- who / on ----------
{ const X = await ready(mk({ ls: KEY })); A(X.F.who().on === true && X.F.who().why === 'key', 'owner + test key -> on (key)', X.F.who()); A(X.F.on(SID) === true && X.F.on() === true, 'on(id): key + root copyHistory ch1 + Vault visible -> true');
  A(X.calls.probe === 1 && X.calls.probeUrl === 'https://worker.example/' && X.calls.probeOpt.method === 'GET' && !X.calls.probeOpt.headers && !X.calls.probeOpt.body, 'root capability: one plain GET of <endpoint>/ (no headers, no body)', { u: X.calls.probeUrl, o: X.calls.probeOpt }); }
{ const X = mk(); A(X.F.who().on === false && X.F.who().why === 'not-enabled' && X.F.on(SID) === false, 'shipped: owner without the key -> off (not-enabled), on() false', X.F.who());
  await sleep(20); A(X.calls.probe === 0, 'shipped (off): the root is never read (no request at all)', X.calls.probe); }
{ const X = mk({ src: SRC_FK.replace('var FK_OWNER_GO = false;', 'var FK_OWNER_GO = true;') }); await X.F.prime(); A(X.F.who().why === 'owner' && X.F.on(SID) === true, 'FK_OWNER_GO = true -> on for the owner without the key', X.F.who()); }
{ const X = mk({ ls: KEY, me: { entitlement: 'beta' } }); A(X.F.who().why === 'not-owner' && X.F.on(SID) === false, 'non-owner + key -> off'); }
{ const X = mk({ ls: KEY, me: { status: 'disabled' } }); A(X.F.who().why === 'no-account', 'inactive account -> off'); }
{ const X = mk({ ls: Object.assign({ v292DfixFORK1Off: '1' }, KEY) }); A(X.F === undefined, 'kill at load -> no global'); }
{ const X = await ready(mk({ ls: KEY })); X.data.set('v292DfixFORK1Off', '1'); A(X.F.who().why === 'kill' && X.F.on(SID) === false, 'kill set later -> off from the next call'); }
{ const X = mk({ ls: KEY }); A(X.F.on(SID) === false, 'capability not read yet -> on() false (and starts reading the root)'); await sleep(20); A(X.F.on(SID) === true && X.calls.probe === 1, 'after the root answered ch1 -> on() true; one root read', X.calls.probe); }
{ const X = await ready(mk({ ls: KEY, noCap: true })); A(X.F.on(SID) === false && X.F.status().cap === false, 'old Worker (no copyHistory in the root) -> off'); }
{ const X = await ready(mk({ ls: KEY, capVal: 'ch2' })); A(X.F.on(SID) === false, "root copyHistory other than 'ch1' -> off"); }
{ const X = await ready(mk({ ls: KEY, rootFail: true })); A(X.F.on(SID) === false && X.F.status().cap === null, 'root read failed -> off, not remembered (null)'); }
{ const X = await ready(mk({ ls: KEY, vgState: 'hidden' })); A(X.F.on(SID) === false, 'Vault hidden -> no entry'); }
{ const X = await ready(mk({ ls: KEY, vgState: 'unknown' })); A(X.F.on(SID) === false, 'Vault unknown -> no entry'); }
{ const X = await ready(mk({ ls: KEY })); A(X.F.on('default') === false && X.F.on('s1') === false, 'legacy / bad id -> no entry'); }

// ---------- title ----------
{ const X = mk({ ls: KEY });
  const t = X.F.title(TITLE, SAVED); A(t === '港町の物語（12月1日 9:05 の版）', 'title: 「元の題名（M月D日 H:MM の版）」', t);
  const long = 'あ'.repeat(60), tl = X.F.title(long, SAVED);
  A(tl.length === 40 && /…（12月1日 9:05 の版）$/.test(tl) && tl.startsWith('あああ'), 'title: a long title is cut to 40 with 「…」 before the suffix', tl);
  const emo = '😀'.repeat(30), te = X.F.title(emo, SAVED);
  A(te.length <= 40 && Array.from(te).length <= 40 && !/[\ud800-\udbff](?![\udc00-\udfff])/.test(te) && /…（/.test(te), 'title: surrogate pairs are never split; within 40 by UTF-16 length too', { len: te.length, cp: Array.from(te).length });
  A(X.F.title('a\u0000b\nc\u0085d\u2028e', SAVED) === 'abcde（12月1日 9:05 の版）', 'title: control characters (Worker set incl. U+0080-9F, U+2028/9) removed');
  A(X.F.title('   ', SAVED) === '無題（12月1日 9:05 の版）' && X.F.title(null, SAVED) === '無題（12月1日 9:05 の版）', 'title: empty -> 無題');
  A(X.F.title(TITLE, 0) === '港町の物語（前の版）', 'title: no time -> （前の版）'); }

// ---------- run: success ----------
{ const X = await ready(mk({ ls: KEY })); const r = await X.F.run(SID, ROW, { baseTitle: TITLE }); const p = X.calls.copy[0];
  A(r.code === 'copied' && NEWID_RE.test(r.newId) && r.newId !== SID && r.imagesCopied === 2 && r.memoryDropped === true, 'run: copied with a new id', r);
  A(X.calls.copy.length === 1 && p.id === SID && p.kind === 'spaced' && p.rev === 2 && p.hash === HH('2') && p.newId === r.newId && p.mid === 'fk1:' + r.newId && p.title === '港町の物語（12月1日 9:05 の版）', 'run: one copyhistory (source id, kind, rev, history hash, newId, title, mid fk1:<newId>)', p);
  A(JSON.stringify(Object.keys(p).sort()) === JSON.stringify(['hash', 'id', 'kind', 'mid', 'newId', 'rev', 'title']), 'run: the port gets only the whitelisted fields', Object.keys(p));
  A(X.calls.getstory.length === 1 && X.calls.getstory[0] === r.newId, 'run: one getstory(newId) after the 200 (canonical verified)', X.calls.getstory);
  A(X.calls.auth === 1, 'run: a fresh Vault answer before sending');
  A(X.ssWrites.length === 0, 'run: nothing written to sessionStorage', X.ssWrites);
  A(X.writes.join() === 'set:' + SS_KEY + ',rem:' + SS_KEY && !X.data.has(SS_KEY), 'run: localStorage = the one pending key set before sending, removed after the verified success', X.writes);
  const pv = JSON.parse(X.lsSets[0][1]);
  A(pv.v === 2 && pv.newId === r.newId && pv.mid === 'fk1:' + r.newId && pv.title === '港町の物語（12月1日 9:05 の版）' && X.lsSets[0][1].indexOf(SID) < 0 && X.lsSets[0][1].indexOf('acc1') < 0 && /^[0-9a-f]{16}$/.test(pv.a) && /^[0-9a-f]{16}$/.test(pv.f)
    && JSON.stringify(Object.keys(pv).sort()) === JSON.stringify(['a', 'at', 'f', 'mid', 'newId', 'title', 'v']), 'pending value: newId, mid, the NEW title, version + account fingerprints, time (no source id, no account id)', pv);
  A(!X.calls.confirm && !X.calls.alert && !X.calls.prompt, 'run: no window.confirm / alert / prompt');
  const s = X.F.status(); A(s.copied === 1 && s.sends === 1 && JSON.stringify(s).indexOf(SID) < 0 && JSON.stringify(s).indexOf(r.newId) < 0 && JSON.stringify(s).indexOf('港町') < 0, 'status: counts only (no ids, no title)', s); }
{ const X = await ready(mk({ ls: KEY })); const r = await X.F.run(SID, ROW, { title: '指定の題名' }); A(r.code === 'copied' && X.calls.copy[0].title === '指定の題名', 'run: opt.title is sent as is'); }
{ const X = await ready(mk({ ls: KEY })); const [a, b] = await Promise.all([X.F.run(SID, ROW, {}), X.F.run(SID, ROW, {})]);
  A(a.code === 'copied' && b.code === 'refused' && b.why === 'busy' && X.calls.copy.length === 1, 'run: a second press while running -> busy, one copyhistory', [a, b]); }

// ---------- run: refusals (nothing sent / nothing pending) ----------
for (const [label, o, why] of [['not on (no key)', {}, 'off:not-enabled'], ['non-owner', { ls: KEY, me: { entitlement: 'beta' } }, 'off:not-owner'], ['old Worker (no capability)', { ls: KEY, noCap: true }, 'copy-unavailable'],
  ['Vault hidden (state)', { ls: KEY, vgState: 'hidden' }, 'vault'], ['Vault authorize hidden', { ls: KEY, vgAuth: 'hidden' }, 'vault'], ['Vault hidden but unlocked (open, FK_VAULT_GO false)', { ls: KEY, vgAuth: 'open' }, 'vault'],
  ['Vault unknown', { ls: KEY, vgAuth: 'unknown' }, 'vault-unknown'], ['no fix697 port', { ls: KEY, no697: true }, 'no-transport']]) {
  const X = mk(o); await X.F.prime(); const r = await X.F.run(SID, ROW, {});
  A(r.code === 'refused' && r.why === why && X.calls.copy.length === 0 && X.calls.getstory.length === 0 && X.writes.length === 0 && X.ssWrites.length === 0, 'refused before sending: ' + label, { r, copy: X.calls.copy.length, w: X.writes }); }
{ const X = await ready(mk({ ls: KEY })); for (const bad of [{ kind: 'other', rev: 2, hash: HH('2') }, { kind: 'spaced', rev: 0, hash: HH('2') }, { kind: 'spaced', rev: 1.5, hash: HH('2') }, { kind: 'spaced', rev: 2, hash: 'abc' }, null]) { const r = await X.F.run(SID, bad, {}); A(r.code === 'refused' && r.why === 'bad-row', 'bad row refused', bad); }
  A(X.calls.copy.length === 0 && X.calls.auth === 0, 'bad rows: nothing asked'); }
const CODES = [[409, 'copy-unavailable'], [404, 'not-found'], [409, 'not-canonical'], [409, 'copy-protected'], [409, 'copy-vault-hold'], [409, 'copy-history-not-found'], [409, 'copy-not-schema2'],
  [409, 'copy-newid-taken'], [400, 'bad-new-id'], [400, 'bad-title'], [409, 'copy-incompatible'], [409, 'copy-foreign-id'], [409, 'cas-lost']];
for (const [status, code] of CODES) {
  const X = await ready(mk({ ls: KEY, copyResp: { status, j: { errorCode: code } } })); const r = await X.F.run(SID, ROW, {});
  A(r.code === 'refused' && r.why === code && X.calls.copy.length === 1 && X.calls.getstory.length === 0 && !X.data.has(SS_KEY) && X.writes.join() === 'set:' + SS_KEY + ',rem:' + SS_KEY, 'Worker refuses ' + status + ' ' + code + ' -> refused, no getstory, nothing pending', { r, w: X.writes });
  A(X.F.whyText(code).indexOf('何も作っていません') >= 0, 'plain message for ' + code + ' says nothing was made', X.F.whyText(code)); }

// ---------- no answer: no resend, getstory(newId) only; the manual retry reuses newId + mid ----------
{ const X = await ready(mk({ ls: KEY, copyPlan: ['lost', 'ok'] }));
  const r1 = await X.F.run(SID, ROW, {});
  A(r1.code === 'unsettled' && r1.why === 'readback-absent' && X.calls.copy.length === 1 && X.calls.getstory.length === 1 && X.calls.getstory[0] === X.calls.copy[0].newId, 'lost: no resend; one getstory(newId) -> absent -> unsettled', { r1, gs: X.calls.getstory });
  A(X.data.has(SS_KEY) && JSON.parse(X.data.get(SS_KEY)).newId === X.calls.copy[0].newId, 'lost: the pending { newId, mid } stays in localStorage');
  await sleep(30); A(X.calls.copy.length === 1, 'lost: nothing is sent by itself later');
  const r2 = await X.F.run(SID, ROW, {});
  A(r2.code === 'copied' && X.calls.copy.length === 2 && X.calls.copy[1].newId === X.calls.copy[0].newId && X.calls.copy[1].mid === X.calls.copy[0].mid, 'manual retry: getstory(newId) first, then the same newId + mid once', { r2, c: X.calls.copy.map(c => [c.newId, c.mid]) });
  A(X.calls.getstory.length === 3 && !X.data.has(SS_KEY) && X.created.size === 1, 'manual retry: verified, pending removed, one story created', { gs: X.calls.getstory.length, created: X.created.size }); }
{ const X = await ready(mk({ ls: KEY, copyPlan: ['lostApplied'] }));
  const r = await X.F.run(SID, ROW, {});
  A(r.code === 'copied' && r.readback === true && X.calls.copy.length === 1 && !X.data.has(SS_KEY), 'lost after the Worker applied it: getstory(newId) finds it -> copied, no resend', r);
  const r2 = await X.F.run(SID, ROW, {}); A(r2.code === 'copied' && X.calls.copy[1].newId !== X.calls.copy[0].newId, 'a later fresh press makes a new id (the pending was cleared)'); }
{ /* pending from a previous page / a closed tab (localStorage) and the story already exists -> no send, copied */
  const X0 = await ready(mk({ ls: KEY, copyPlan: ['lost'] })); await X0.F.run(SID, ROW, {}); const pend = X0.data.get(SS_KEY), nid = JSON.parse(pend).newId;
  const X = await ready(mk({ ls: Object.assign({ [SS_KEY]: pend }, KEY), created: { [nid]: { mid: 'fk1:' + nid } } }));
  const r = await X.F.run(SID, ROW, {});
  A(r.code === 'copied' && r.newId === nid && X.calls.copy.length === 0 && !X.data.has(SS_KEY), 'after a reload: pending found, getstory(newId) shows it exists -> copied without sending', { r, copy: X.calls.copy.length });
  const Y = await ready(mk({ ls: Object.assign({ [SS_KEY]: pend }, KEY) }));
  const ry = await Y.F.run(SID, ROW, {});
  A(ry.code === 'copied' && Y.calls.copy.length === 1 && Y.calls.copy[0].newId === nid && Y.calls.copy[0].mid === 'fk1:' + nid, 'after a reload: pending found, absent -> the same newId + mid once', Y.calls.copy);
  const Z = await ready(mk({ ls: Object.assign({ [SS_KEY]: pend }, KEY) }));
  const rz = await Z.F.run(SID, Object.assign({}, ROW, { rev: 3 }), {});
  A(rz.code === 'refused' && rz.why === 'other-pending' && Z.calls.copy.length === 0 && Z.calls.getstory.join() === nid && Z.data.get(SS_KEY) === pend, 'another version while a pending is unsettled (absent): nothing sent, no new id, the pending kept (GPT #127-ZU)', { rz, gs: Z.calls.getstory });
  A(/まだ確かめられていません/.test(Z.F.whyText('other-pending')) && /何も作っていません/.test(Z.F.whyText('other-pending')), 'other-pending: plain message');
  const Z2 = await ready(mk({ ls: Object.assign({ [SS_KEY]: pend }, KEY), created: { [nid]: { mid: 'fk1:' + nid } } }));
  const rz2 = await Z2.F.run(SID, Object.assign({}, ROW, { rev: 3 }), {});
  A(rz2.code === 'copied' && Z2.calls.copy.length === 1 && Z2.calls.copy[0].newId !== nid && !Z2.data.has(SS_KEY), 'another version while the old pending turns out to exist: settled (cleared), then the new copy with a new id', { rz2, c: Z2.calls.copy.map(c => c.newId) }); }
{ const X = await ready(mk({ ls: KEY, copyPlan: ['500'] })); const r = await X.F.run(SID, ROW, {});
  A(r.code === 'unsettled' && X.calls.copy.length === 1 && X.calls.getstory.length === 1 && X.data.has(SS_KEY), '5xx: treated like no answer (readback only, pending kept)', r); }
{ const X = await ready(mk({ ls: KEY, copyPlan: [{ status: 409, j: { errorCode: 'idem-processing', retryable: true } }, 'ok'] }));
  const r = await X.F.run(SID, ROW, {}); A(r.code === 'pending' && r.why === 'idem-processing' && X.data.has(SS_KEY) && X.calls.getstory.length === 0, 'idem-processing (retryable) -> pending kept, no readback, no resend', r);
  const r2 = await X.F.run(SID, ROW, {}); A(r2.code === 'copied' && X.calls.copy[1].newId === X.calls.copy[0].newId && X.calls.copy[1].mid === X.calls.copy[0].mid, 'idem-processing: the manual retry reuses newId + mid'); }
{ const X = await ready(mk({ ls: KEY, copyPlan: ['okNoVerify', 'ok'] }));
  const r = await X.F.run(SID, ROW, {}); A(r.code === 'unverified' && /^verify:absent/.test(r.why) && X.data.has(SS_KEY), '200 but getstory(newId) does not show it -> unverified (not opened), pending kept', r);
  const r2 = await X.F.run(SID, ROW, {}); A(r2.code === 'copied' && X.calls.copy.length === 2 && X.calls.copy[1].newId === X.calls.copy[0].newId, 'unverified: the retry checks then sends the same newId + mid'); }
{ const X = await ready(mk({ ls: KEY, copyPlan: ['ok'], newAuthority: 'shadow' })); const r = await X.F.run(SID, ROW, {}); A(r.code === 'unverified' && r.why === 'verify:not-canonical', '200 but the new row is not canonical -> unverified', r); }
{ const X = await ready(mk({ ls: KEY, copyPlan: ['okWrongId'] })); const r = await X.F.run(SID, ROW, {}); A(r.code === 'unverified' && r.why === 'answer-id-mismatch' && X.calls.getstory.length === 0, '200 with another id -> unverified', r); }
{ const X0 = await ready(mk({ ls: KEY, copyPlan: ['lost'] })); await X0.F.run(SID, ROW, {}); const pend = X0.data.get(SS_KEY), nid = JSON.parse(pend).newId;
  const X = await ready(mk({ ls: Object.assign({ [SS_KEY]: pend }, KEY), copyPlan: [{ status: 409, j: { errorCode: 'idem-key-reuse' } }] }));
  const r = await X.F.run(SID, ROW, {}); A(r.code === 'refused' && r.why === 'idem-key-reuse' && !X.data.has(SS_KEY) && X.calls.getstory.length === 2, 'retry answered idem-key-reuse and the story is absent -> refused, pending removed (next press = new id)', r); }
{ const X = await ready(mk({ ls: KEY, getstoryNet: true, copyPlan: ['lost'] })); const r = await X.F.run(SID, ROW, {});
  A(r.code === 'unsettled' && r.why === 'readback:net' && X.calls.copy.length === 1 && X.data.has(SS_KEY), 'lost and the readback fails too -> unsettled, pending kept, no resend', r); }

// ---------- M1 / L1 / GPT #127-ZU: the pending survives the tab, keeps its title, is per account, is shared by HOME tabs, never re-minted by time ----------
const lostPend = async (o) => { const X0 = await ready(mk(Object.assign({ ls: KEY, copyPlan: ['lost'] }, o || {}))); await X0.F.run(SID, ROW, { baseTitle: TITLE }); return X0.data.get(SS_KEY); };
{ /* L1: the retry sends the stored title even when the title computed now differs (the HOME title changed meanwhile) */
  const pend = await lostPend(); const pv = JSON.parse(pend);
  const X = await ready(mk({ ls: Object.assign({ [SS_KEY]: pend }, KEY) }));
  const o = await X.F.openSheet({ srcId: SID, kind: 'spaced', rev: 2, hash: HH('2'), savedAt: SAVED, turnCount: 20, title: '改題した物語' });
  const h = X.dom.byId.get('fk1sheet').innerHTML;
  A(o.code === 'confirm' && h.indexOf('新しい物語の題名: 「' + pv.title + '」') >= 0 && /前回の操作の結果を、まだ確かめられていません/.test(h), 'L1 sheet: with a pending, the stored title is shown (not the one computed from today\'s HOME title)', h.slice(0, 300));
  const r = await X.F.run(SID, ROW, { title: '改題した物語（12月1日 9:05 の版）' });
  A(r.code === 'copied' && X.calls.copy.length === 1 && X.calls.copy[0].title === pv.title && X.calls.copy[0].newId === pv.newId && X.calls.copy[0].mid === pv.mid, 'L1 run: the retry sends the stored title with the same newId + mid', X.calls.copy[0]); }
{ /* account separation: another account on the same device neither uses nor keeps the pending */
  const pend = await lostPend(); const pv = JSON.parse(pend);
  const X = await ready(mk({ ls: Object.assign({ [SS_KEY]: pend }, KEY), me: { accountId: 'acc2' } }));
  const o = await X.F.openSheet({ srcId: SID, kind: 'spaced', rev: 2, hash: HH('2'), savedAt: SAVED, turnCount: 20, title: TITLE });
  A(o.code === 'confirm' && !/前回の操作の結果/.test(X.dom.byId.get('fk1sheet').innerHTML) && !X.data.has(SS_KEY) && X.writes.join() === 'rem:' + SS_KEY, 'account: another account\'s pending is not offered and is cleared on first read', X.writes);
  X.F.closeSheet();
  const r = await X.F.run(SID, ROW, {});
  A(r.code === 'copied' && X.calls.copy.length === 1 && X.calls.copy[0].newId !== pv.newId && X.calls.getstory.indexOf(pv.newId) < 0, 'account: the other account mints its own id; the first account\'s newId is never read or sent', { c: X.calls.copy[0], gs: X.calls.getstory });
  A(X.F.status().refused['pend-other-account'] === 1, 'account: counted as pend-other-account (code only)', X.F.status().refused);
  const Y = await ready(mk({ ls: Object.assign({ [SS_KEY]: pend }, KEY) }));
  const ry = await Y.F.run(SID, ROW, {});
  A(ry.code === 'copied' && Y.calls.copy[0].newId === pv.newId && Y.calls.copy[0].mid === pv.mid, 'account: the same account still reuses its pending', Y.calls.copy[0]);
  A(pv.a && pend.indexOf('acc1') < 0 && pend.indexOf('acc2') < 0, 'account: the record stores a fingerprint, not the account id', pv.a); }
{ /* no time-based re-mint (GPT #127-ZU): an old pending (2 h / 3 days) answered idem-processing keeps the same newId + mid */
  for (const age of [2 * 3600e3, 3 * 86400e3]) {
    const pv = JSON.parse(await lostPend()); pv.at = Date.now() - age; const pend = JSON.stringify(pv);
    const X = await ready(mk({ ls: Object.assign({ [SS_KEY]: pend }, KEY), copyPlan: [{ status: 409, j: { errorCode: 'idem-processing', retryable: true } }, { status: 409, j: { errorCode: 'idem-processing', retryable: true } }, 'ok'] }));
    const r1 = await X.F.run(SID, ROW, {}), r2 = await X.F.run(SID, ROW, {}), r3 = await X.F.run(SID, ROW, {});
    A(r1.code === 'pending' && r2.code === 'pending' && r3.code === 'copied' && X.calls.copy.length === 3 && X.calls.copy.every(c => c.newId === pv.newId && c.mid === pv.mid && c.title === pv.title) && X.created.size === 1,
      'no time-based mint (age ' + Math.round(age / 3600e3) + ' h): idem-processing keeps the pending; every retry uses the same newId + mid + title until it settles', { r: [r1.code, r2.code, r3.code], ids: X.calls.copy.map(c => c.newId) });
    A(!X.data.has(SS_KEY), 'no time-based mint: settled -> pending removed'); } }
{ /* a record of another shape (e.g. r1) is dropped, then a normal first send */
  const X = await ready(mk({ ls: Object.assign({ [SS_KEY]: JSON.stringify({ v: 1, newId: 'sold000001', mid: 'fk1:sold000001', f: 'x', at: Date.now() }) }, KEY) }));
  const r = await X.F.run(SID, ROW, {}); A(r.code === 'copied' && X.calls.copy[0].newId !== 'sold000001' && X.writes[0] === 'rem:' + SS_KEY, 'old-shape record: removed, not used', X.writes); }
/* two HOME tabs on one device (same localStorage, same Worker) */
const shared = () => ({ data: new Map(Object.entries(Object.assign({ ['chr6_slot_' + SID]: '{"turns":[]}', chr6_slots_meta: JSON.stringify([{ id: SID, name: TITLE }]) }, KEY))), created: new Map() });
{ /* tab A lost the answer; tab B presses the same version -> B reuses A's newId + mid */
  const sh = shared(); const TA = await ready(mk({ shared: sh, copyPlan: ['lost'] })), TB = await ready(mk({ shared: sh }));
  const ra = await TA.F.run(SID, ROW, { baseTitle: TITLE }); const pv = JSON.parse(sh.data.get(SS_KEY));
  const o = await TB.F.openSheet({ srcId: SID, kind: 'spaced', rev: 2, hash: HH('2'), savedAt: SAVED, turnCount: 20, title: TITLE });
  A(ra.code === 'unsettled' && /前回の操作の結果/.test(TB.dom.byId.get('fk1sheet').innerHTML), 'two tabs: tab B\'s sheet sees tab A\'s pending');
  TB.F.closeSheet();
  const rb = await TB.F.run(SID, ROW, { baseTitle: TITLE });
  A(rb.code === 'copied' && TB.calls.copy.length === 1 && TB.calls.copy[0].newId === pv.newId && TB.calls.copy[0].mid === pv.mid && sh.created.size === 1 && !sh.data.has(SS_KEY) && TB.calls.getstory[0] === pv.newId,
    'two tabs: tab B checks then sends tab A\'s newId + mid (no second id); one story; pending cleared', { c: TB.calls.copy, created: sh.created.size }); }
{ /* tab A still in flight; tab B presses -> same newId + mid (Worker: idem-processing) -> pending; A lands; B's next press settles by readback */
  const sh = shared(); const TA = await ready(mk({ shared: sh, copyPlan: ['hold'] })), TB = await ready(mk({ shared: sh, copyPlan: [{ status: 409, j: { errorCode: 'idem-processing', retryable: true } }] }));
  const pa = TA.F.run(SID, ROW, { baseTitle: TITLE }); for (let i = 0; i < 100 && !TA.o.release; i++) await sleep(2);
  const pv = JSON.parse(sh.data.get(SS_KEY));
  const rb = await TB.F.run(SID, ROW, { baseTitle: TITLE });
  A(rb.code === 'pending' && TB.calls.copy.length === 1 && TB.calls.copy[0].newId === pv.newId && TB.calls.copy[0].mid === pv.mid && sh.data.has(SS_KEY), 'two tabs in flight: tab B sends the same newId + mid, gets idem-processing, keeps the pending', { rb, c: TB.calls.copy });
  TA.o.release(); const ra = await pa;
  A(ra.code === 'copied' && ra.newId === pv.newId && sh.created.size === 1 && !sh.data.has(SS_KEY), 'two tabs in flight: tab A lands; one story', ra);
  /* a stale same-version record from tab B's memory is not used after tab A cleared the key: nothing pending anywhere */
  A(TB.F.status().pending === false, 'two tabs: tab B sees no pending after tab A settled', TB.F.status()); }
{ /* both tabs press at the same moment with nothing pending: the second writer wins, the first adopts it before sending */
  const sh = shared(); const TA = await ready(mk({ shared: sh })), TB = await ready(mk({ shared: sh }));
  const [ra, rb] = await Promise.all([TA.F.run(SID, ROW, { baseTitle: TITLE }), TB.F.run(SID, ROW, { baseTitle: TITLE })]);
  const ids = TA.calls.copy.concat(TB.calls.copy).map(c => c.newId);
  A(ra.code === 'copied' && rb.code === 'copied' && new Set(ids).size === 1 && sh.created.size === 1 && ra.newId === rb.newId, 'two tabs pressed together: one newId between them, one story', { ids, created: sh.created.size }); }

// ---------- sheet (own UI) ----------
{ const X = await ready(mk({ ls: KEY }));
  const o = await X.F.openSheet({ srcId: SID, kind: 'spaced', rev: 2, hash: HH('2'), savedAt: SAVED, turnCount: 20, title: TITLE });
  const box = X.dom.byId.get('fk1sheet'), h = box ? box.innerHTML : '';
  A(o.code === 'confirm' && box && /新しい物語の題名: 「港町の物語（12月1日 9:05 の版）」/.test(h) && /12月1日 9:05・20ターン/.test(h), 'sheet: confirmation with the version and the new title', h.slice(0, 300));
  A(/元の物語は変わりません/.test(h) && /長期記憶は引き継がれません。新しい物語が、最近のターンからあらためて作ります/.test(h) && /人物の絵を写すのは、新しい形式の絵（asset v2）を使っている物語だけです/.test(h) && /それ以外の物語では、いつもどおり絵を作り直します/.test(h) && /この版のころの絵と違うことがあります/.test(h) && /新しい物語として開く/.test(h), 'sheet (L4): original unchanged; long-term memory not carried, rebuilt from recent turns; portraits copied only for asset v2 stories, otherwise made again');
  A(X.calls.copy.length === 0 && X.calls.auth === 0, 'sheet: opening it sends nothing');
  A(click(X.dom, 'fk1sheet', 'data-fk1', 'go'), 'sheet: 「新しい物語として開く」 pressed');
  const resultHTML=await manualResume(X);
  A(X.calls.copy.length === 1 && X.calls.refresh === 1 && X.calls.open.length === 1 && X.calls.open[0] === X.calls.copy[0].newId, 'sheet: one copyhistory, then the HOME list refreshed, then opened only on an explicit click', { copy: X.calls.copy.length, refresh: X.calls.refresh, open: X.calls.open });
  A(/新しい物語「港町の物語（12月1日 9:05 の版）」を作りました/.test(resultHTML), 'sheet: success message'); }
{ const X = await ready(mk({ ls: KEY }));
  await X.F.openSheet({ srcId: SID, kind: 'spaced', rev: 2, hash: HH('2'), savedAt: SAVED, turnCount: 20, title: TITLE });
  click(X.dom, 'fk1sheet', 'data-fk1', 'go'); for (let i = 0; i < 100 && X.F.status().sheet !== 'done'; i++) await sleep(2);
  click(X.dom, 'fk1sheet', 'data-fk1', 'close'); await sleep(80);
  A(X.calls.copy.length === 1 && X.calls.open.length === 0, 'sheet closed right after the success message -> the story does not open', X.calls.open); }
{ const X = await ready(mk({ ls: KEY, copyPlan: ['lost', 'ok'] }));
  await X.F.openSheet({ srcId: SID, kind: 'spaced', rev: 2, hash: HH('2'), savedAt: SAVED, turnCount: 20, title: TITLE });
  click(X.dom, 'fk1sheet', 'data-fk1', 'go'); for (let i = 0; i < 100 && X.F.status().sheet !== 'done'; i++) await sleep(5);
  const h = X.dom.byId.get('fk1sheet').innerHTML;
  A(/自動では送り直しません/.test(h) && /もう一度試す/.test(h) && X.calls.copy.length === 1, 'sheet lost: message + 「もう一度試す」, no resend', h.slice(0, 400));
  click(X.dom, 'fk1sheet', 'data-fk1', 'go'); const resultHTML=await manualResume(X);
  A(X.calls.copy.length === 2 && X.calls.copy[1].newId === X.calls.copy[0].newId && X.calls.copy[1].mid === X.calls.copy[0].mid && X.calls.open[0] === X.calls.copy[0].newId, 'sheet 「もう一度試す」: same newId + mid once, then opens', X.calls.copy.map(c => c.mid)); }
{ const X = await ready(mk({ ls: KEY, copyResp: { status: 409, j: { errorCode: 'copy-incompatible' } } }));
  await X.F.openSheet({ srcId: SID, kind: 'spaced', rev: 2, hash: HH('2'), savedAt: SAVED, turnCount: 20, title: TITLE });
  click(X.dom, 'fk1sheet', 'data-fk1', 'go'); for (let i = 0; i < 100 && X.F.status().sheet !== 'done'; i++) await sleep(5);
  const h = X.dom.byId.get('fk1sheet').innerHTML;
  A(/登場人物の記録の形/.test(h) && !/もう一度試す/.test(h) && X.calls.open.length === 0, 'sheet refusal: plain message, no retry button, nothing opened', h.slice(0, 300)); }
{ const X = mk(); const o = await X.F.openSheet({ srcId: SID, kind: 'spaced', rev: 2, hash: HH('2'), savedAt: SAVED, title: TITLE });
  A(o.code === 'off' && !X.dom.byId.get('fk1sheet'), 'sheet: off -> not opened'); }
{ const X = await ready(mk({ ls: KEY, vgState: 'hidden' })); const o = await X.F.openSheet({ srcId: SID, kind: 'spaced', rev: 2, hash: HH('2'), savedAt: SAVED, title: TITLE });
  A(o.code === 'off' && !X.dom.byId.get('fk1sheet'), 'sheet: Vault hidden -> not opened'); }

// ---------- RESTORE1 r8: the button ----------
async function rsTo(X, phaseWanted) { await X.R.openSheet(SID); for (let i = 0; i < 200 && X.R.status().sheet !== 'list'; i++) await sleep(2);
  const box = X.dom.byId.get('rs1sheet'); box.listeners.click({ target: { closest: sel => (sel === '[data-rs1pick]' ? { getAttribute: () => '0' } : null) } });
  for (let i = 0; i < 300 && X.R.status().sheet !== phaseWanted; i++) await sleep(2); return X.dom.byId.get('rs1sheet'); }
{ const X = await ready(mk({ ls: KEY })); const box = await rsTo(X, 'confirm');
  A(box && /data-rs1="fork"/.test(box.innerHTML) && /この版を新しい物語として開く/.test(box.innerHTML) && /data-rs1="go"/.test(box.innerHTML), 'RESTORE1 confirmation: 「この版を新しい物語として開く」 next to 「この版に戻す」 when FORK1 is on', box && box.innerHTML.slice(0, 200));
  A(click(X.dom, 'rs1sheet', 'data-rs1', 'fork'), 'RESTORE1: fork pressed'); await sleep(20);
  const fk = X.dom.byId.get('fk1sheet');
  A(fk && /港町の物語（12月1日 9:05 の版）/.test(fk.innerHTML) && !X.dom.byId.get('rs1sheet') && X.calls.put.length === 0 && X.calls.copy.length === 0, 'RESTORE1 fork: the FORK1 sheet opens with the version (RESTORE1 sheet closed, nothing sent)', fk && fk.innerHTML.slice(0, 200));
  click(X.dom, 'fk1sheet', 'data-fk1', 'go'); const resultHTML=await manualResume(X);
  const p = X.calls.copy[0];
  A(p && p.id === SID && p.kind === 'spaced' && p.rev === 2 && p.hash === HH('2') && X.calls.open.length === 1, 'RESTORE1 fork: the copyhistory carries the gethistory hash of the picked version', p); }
{ const X = mk({ ls: { v292DfixRESTORE1On: '1' } }); const box = await rsTo(X, 'confirm');
  A(box && !/data-rs1="fork"/.test(box.innerHTML) && /data-rs1="go"/.test(box.innerHTML), 'RESTORE1 confirmation: no fork button when FORK1 is off (shipped)'); }
{ const X = await ready(mk({ ls: KEY, noCap: true })); const box = await rsTo(X, 'confirm'); A(box && !/data-rs1="fork"/.test(box.innerHTML), 'RESTORE1 confirmation: no fork button with an old Worker'); }
{ const X = mk({ ls: KEY, src: '/* FORK1 absent */' }); const box = await rsTo(X, 'confirm'); A(box && !/data-rs1="fork"/.test(box.innerHTML), 'RESTORE1 confirmation: no fork button when the FORK1 file is absent'); }
{ const X = await ready(mk({ ls: KEY, histTitle: '昔の題名' })); const box = await rsTo(X, 'done');
  A(box && /題名の違う版/.test(box.innerHTML) && /data-rs1="fork"/.test(box.innerHTML), 'RESTORE1 title-differs refusal: the fork button is there', box && box.innerHTML.slice(0, 300));
  click(X.dom, 'rs1sheet', 'data-rs1', 'fork'); await sleep(20); const fk = X.dom.byId.get('fk1sheet');
  A(fk && /新しい物語の題名: 「港町の物語（12月1日 9:05 の版）」/.test(fk.innerHTML), 'title-differs fork: the new title is from the HOME title of the story', fk && fk.innerHTML.slice(0, 200)); }
{ const X = await ready(mk({ ls: KEY, curCast: { hero: { name: '凪' }, npcs: [{ name: '千代' }, { name: '新顔' }] }, histCast: { hero: { name: '凪' }, npcs: [{ name: '千代' }] } }));
  const box = await rsTo(X, 'confirm'); click(X.dom, 'rs1sheet', 'data-rs1', 'go'); for (let i = 0; i < 300 && X.R.status().sheet !== 'done'; i++) await sleep(2);
  const b2 = X.dom.byId.get('rs1sheet');
  A(b2 && /登場人物が増えたり変わったり/.test(b2.innerHTML) && /data-rs1="fork"/.test(b2.innerHTML) && X.calls.put.length === 0, 'RESTORE1 cast-changed refusal: the fork button is there (no putcanonical sent)', b2 && b2.innerHTML.slice(0, 300)); }
{ const X = await ready(mk({ ls: KEY, putResp: { status: 409, j: { ok: false, errorCode: 'CHARACTER_ID_REMOVED' } } }));
  await rsTo(X, 'confirm'); click(X.dom, 'rs1sheet', 'data-rs1', 'go'); for (let i = 0; i < 300 && X.R.status().sheet !== 'done'; i++) await sleep(2);
  const b2 = X.dom.byId.get('rs1sheet');
  A(b2 && /data-rs1="fork"/.test(b2.innerHTML) && X.calls.put.length === 1, 'RESTORE1 cast-changed from the Worker (av2 409): the fork button is there', b2 && b2.innerHTML.slice(0, 300)); }
{ const X = await ready(mk({ ls: KEY, putResp: { status: 409, j: { ok: false, errorCode: 'rev-mismatch' } } }));
  await rsTo(X, 'confirm'); click(X.dom, 'rs1sheet', 'data-rs1', 'go'); for (let i = 0; i < 300 && X.R.status().sheet !== 'done'; i++) await sleep(2);
  const b2 = X.dom.byId.get('rs1sheet'); A(b2 && !/data-rs1="fork"/.test(b2.innerHTML), 'RESTORE1 other refusal (conflict): no fork button', b2 && b2.innerHTML.slice(0, 200)); }
{ const X = mk({ ls: { v292DfixRESTORE1On: '1' }, histTitle: '昔の題名' }); const box = await rsTo(X, 'done'); A(box && /題名の違う版/.test(box.innerHTML) && !/data-rs1="fork"/.test(box.innerHTML), 'RESTORE1 title-differs with FORK1 off: same screen as before (no fork button)'); }

// ---------- fix697 narrow write port (cut from the file, run with a stub transport) ----------
{ const t = fs.readFileSync(path.join(root, 'v292Dfix697-shadow-story-commit.js'), 'utf8');
  const m = /\n    copyHistoryOnce: (function\(payload, cb\)\{[\s\S]*?\n    \}),\n/.exec(t);
  A(!!m, 'fix697: copyHistoryOnce found');
  if (m) {
    const sent = []; const f = vm.runInNewContext('(' + m[1] + ')', { postSaveOnce: (b, cb) => { sent.push(b); cb({ status: 200, j: {} }, null); }, isFinite, Math, Array });
    const res = []; const cb = (r, e) => res.push(e || 'ok');
    const base = { id: SID, kind: 'spaced', rev: 2, hash: HH('2'), newId: 'snewfk0001', title: ' 新しい題名 ', mid: 'fk1:snewfk0001' };
    f(Object.assign({ op: 'putcanonical', record: { schema: 2 }, expectedRev: 1, extra: 1 }, base), cb);
    f(Object.assign({}, base, { kind: 'other' }), cb); f(Object.assign({}, base, { rev: 0 }), cb); f(Object.assign({}, base, { rev: 1.5 }), cb); f(Object.assign({}, base, { hash: 'ab' }), cb);
    f(Object.assign({}, base, { newId: 'bad' }), cb); f(Object.assign({}, base, { newId: SID }), cb); f(Object.assign({}, base, { title: '' }), cb); f(Object.assign({}, base, { title: 'x'.repeat(41) }), cb);
    f(Object.assign({}, base, { title: 'a\u0001b' }), cb); f(Object.assign({}, base, { mid: '' }), cb); f(Object.assign({}, base, { id: '' }), cb); f(null, cb);
    f(Object.assign({}, base, { kind: 'devold', title: '😀'.repeat(20) }), cb); f(Object.assign({}, base, { title: '😀'.repeat(21) }), cb); f(Object.assign({}, base, { title: 'a\u2028b' }), cb);
    A(JSON.stringify(sent[0]) === JSON.stringify({ op: 'copyhistory', id: SID, kind: 'spaced', rev: 2, hash: HH('2'), newId: 'snewfk0001', title: '新しい題名', clientCanonicalSchemaMax: 2, mid: 'fk1:snewfk0001' }), 'fix697: copyhistory body = op, id, kind, rev, hash, newId, trimmed title, cap 2, mid only', sent[0]);
    A(sent.length === 2 && sent[1].kind === 'devold' && res.join() === 'ok,BAD_KIND,BAD_REV,BAD_REV,BAD_HASH,BAD_NEW_ID,BAD_NEW_ID,BAD_TITLE,BAD_TITLE,BAD_TITLE,BAD_MID,BAD_STORY_ID,BAD_PAYLOAD,ok,BAD_TITLE,BAD_TITLE', 'fix697: malformed fields refused without a request; devold and 40 UTF-16 units accepted, 42 / U+2028 refused (= Worker chrForkTitle)', res);
  }
  const code = t.replace(/\/\*[\s\S]*?\*\//g, '');
  A(!/copyhistory\s*:\s*1/.test(code), 'fix697: copyhistory is not in the side-port invalidate tables (it does not touch the open document)'); }

// ---------- static: the file and the page ----------
{ const code = SRC_FK.replace(/\/\*[\s\S]*?\*\//g, '');
  A((code.match(/localStorage\.setItem\(/g) || []).length === 1 && (code.match(/\blsSet\(/g) || []).length === 2 && /lsSet\(SS_KEY,/.test(code) && (code.match(/localStorage\.removeItem\(/g) || []).length === 1 && (code.match(/lsDel\(SS_KEY\)/g) || []).length === (code.match(/\blsDel\(/g) || []).length - 1
    && !/localStorage\.clear/.test(code) && !/sessionStorage/.test(code) && !/indexedDB/i.test(code), 'FORK1: writes only the one localStorage key (the pending); no sessionStorage, no IndexedDB');
  A(!/\b(confirm|alert|prompt)\s*\(/.test(code.replace(/closeSheet|onClick/g, '')), 'FORK1: no window.confirm / alert / prompt');
  A(!/\bcopyHistoryOnce\b[\s\S]{0,40}\bsetTimeout/.test(code) && (code.match(/copyHistoryOnce\(/g) || []).length === 1, 'FORK1: one call site of copyHistoryOnce (no automatic resend)');
  const home = fs.readFileSync(path.join(root, 'home.html'), 'latin1'), idx = fs.readFileSync(path.join(root, 'index.html'), 'latin1');
  const tags=[...home.matchAll(/<script src="(v292Dfix(?:697-shadow-story-commit|RESTORE1-restore|FORK1-copy)\.js)\?cb=([0-9a-z-]+)"><\/script>/g)];
  A(tags.map(t=>t[1]).join(',')==='v292Dfix697-shadow-story-commit.js,v292DfixRESTORE1-restore.js,v292DfixFORK1-copy.js'&&tags.every(t=>t[2]===tags[0][2]),'home.html loads fix697, RESTORE1 and FORK1 exactly once in order from the same release');
  A(idx.indexOf('v292DfixFORK1-copy.js') < 0, 'index.html does not load FORK1 (HOME only)'); }

await restoreSheet();
console.log(fail ? fail + ' FAIL / ' + n : 'OK fork1 ' + n + ' checks'); process.exit(fail ? 1 : 0);
