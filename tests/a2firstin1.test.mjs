// A2FIRSTIN1: the first input the player sends in a new story (turn 0) reaches the narrator request once; the text of "▶ 物語を始める" does not.
// Runs the real LEAN1 and A2SEND1 files in a sandbox with made-up data (no network, no browser): what is checked is the request body that leaves both of them.
// Two groups (GPT #COWORK-3190 Q4-1): SPEC = what must hold (red on the version before the fix); KEEP = what must stay as it was (green on both).
// usage: node tests/a2firstin1.test.mjs [site_dir]
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const site = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..')), src = f => fs.readFileSync(path.join(site, f), 'utf8');
const LEAN = src('v292DfixLEAN1-lean-sys.js'), A2 = src('v292DfixA2SEND1-a2-send.js'), index = src('index.html'), FIX = 'この物語の始まりの場面を書いてください。', ACCT = 'a'.repeat(32);
const startSrc = (/\n  startScene\(\) \{[\s\S]*?\n  \},\n/.exec(index) || [''])[0].trim().replace(/,$/, '');   // the real startScene of index.html (it writes the opening text)
let bad = 0, n = 0; const A = (ok, m) => { n++; if (!ok) { bad++; console.log('FAIL ' + m); } };
A(startSrc.startsWith('startScene()'), 'KEEP: index.html still has startScene()');

function world({ ls = {}, owner = true, turns = [] } = {}) {
  const store = new Map(Object.entries(ls)), on = {}, sent = [], box = { id: 'inp', value: '' };
  const S = { cast: { hero: { name: '透', desc: '園芸部の一年生' }, npcs: [{ name: '灯里', desc: '園芸部の先輩' }] }, scene: { loc: '学校の温室', a2send: 1 }, turns, mode: 'DO', cfg: {} };
  const doc = { readyState: 'complete', body: null, getElementById: id => (id === 'inp' ? box : null), querySelector: () => null, querySelectorAll: () => [], addEventListener: (t, f) => { (on[t] = on[t] || []).push(f); } };
  const w = { console: { log() {}, warn() {}, error() {} }, document: doc, localStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, location: { href: 'https://made-up.invalid/index.html?story=made0001', search: '?story=made0001' }, URL, Response, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, addEventListener() {}, dispatchEvent() {},
    __chronicleDocumentStoryKey: 'chr6_slot_made0001', __chronicleGetState: () => S, __v292DfixOWNERON1: { owner: () => ({ on: owner }), member: () => ({ on: false }) }, __v292Dfix893: { serverMe: () => ({ accountId: ACCT, entitlement: owner ? 'owner' : 'none', status: 'active' }), flagsSnap: () => null },
    fetch: (u, o) => { const b = JSON.parse(o.body); if (String(b.messages[0].content).startsWith('＜')) sent.push(o.body); return Promise.resolve(new Response(JSON.stringify({ choices: [{ message: { content: 'x' } }] }), { status: 200 })); } };
  w.window = w; w.S = S; vm.createContext(w); vm.runInContext('var UI = {}; var G = { submit() { return __submit(); }, setMode(m) { S.mode = m; }, ' + (startSrc || 'startScene() {}') + ' };', w);
  const plan = () => { const text = box.value.trim(); if (!text) return null; box.value = ''; return JSON.stringify({ model: 'm', messages: [{ role: 'system', content: '＜あなたの役割＞\n（旧い形）\n\n【キャラ属性】\n・透\n・灯里' }, { role: 'user', content: JSON.stringify({ cast: { protagonist: S.cast.hero, npcs: S.cast.npcs }, scene: S.scene, currentInput: { type: S.mode, text } }) }] }); };
  const submit = async () => { const b = plan(); if (b) await w.fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', body: b }); }; let last = null; w.__submit = () => (last = submit());
  vm.runInContext(LEAN, w); vm.runInContext(A2, w);
  const H = { S, w, sent, box, own: vm.runInContext('G.submit', w), type: t => { box.value = t; (on.input || []).forEach(f => f({ isTrusted: true, target: box })); }, put: t => { box.value = t; (on.input || []).forEach(f => f({ isTrusted: false, target: box })); }, // put: the program (a sample button, a restored draft) fills the box
    send: async (mode, how) => { S.mode = mode; const k = sent.length; how(); await vm.runInContext('G.submit()', w); return tail(sent[k]); }, resend: async (mode, t) => H.send(mode, () => { box.value = t; }), start: async () => { const k = sent.length; vm.runInContext('G.startScene()', w); await last; return tail(sent[k]); }, startText: () => { const keep = box.value; let t = ''; const o = w.__submit; w.__submit = () => { t = box.value; }; vm.runInContext('G.startScene()', w); w.__submit = o; box.value = keep; return t; } };
  return H; }
const tail = b => { if (!b) return null; const j = JSON.parse(b), u = j.messages[1].content; return u.slice(u.indexOf('――――――――\n\n') + 10); };
const with1 = line => FIX + '\n\n' + line;

// ---- SPEC: the player's own input reaches the request once, in the usual form ----
{ const h = world(); A(await h.send('DO', () => h.type('割れたガラスを集める')) === with1('> あなたは割れたガラスを集める。'), 'SPEC: typed DO');
  A(await h.resend('DO', '割れたガラスを集める') === with1('> あなたは割れたガラスを集める。'), 'SPEC: typed DO, sent again (regenerate / after a failure)');
  A(await h.send('SAY', () => h.type('「先輩、割れてます」')) === with1('> あなたは言う。「先輩、割れてます」'), 'SPEC: typed SAY');
  A(await h.send('STORY', () => h.type('灯里は指を切った。')) === with1('> 灯里は指を切った。'), 'SPEC: typed STORY');
  const m = '一行目「鍵は『温室』」。\n\n> 二行目 <b>&amp; "x" \\ ${y} $& 【掟】\n三行目'; A(await h.send('STORY', () => h.type(m)) === with1('> ' + m), 'SPEC: several lines, quotes, signs, a leading ">"');
  A(await h.send('STORY', () => h.type(FIX)) === with1('> ' + FIX), 'SPEC: the player types the fixed sentence itself');
  A(await h.send('DO', () => h.put('周囲を見渡す')) === with1('> あなたは周囲を見渡す。'), 'SPEC: a sample button (F2), not edited'); A(await h.resend('DO', '周囲を見渡す') === with1('> あなたは周囲を見渡す。'), 'SPEC: a sample button, sent again'); }
{ const h = world(), t = h.startText(); A(/^物語の幕開け。/.test(t) && await h.send('STORY', () => h.type(t)) === with1('> ' + t.trim()), 'SPEC: the player types the same text as the opening');
  A(await h.start() === FIX, 'KEEP: "start" after that adds nothing'); A(await h.send('STORY', () => h.type(t)) === with1('> ' + t.trim()), 'SPEC: typed again after a "start"');
  A(await h.send('STORY', () => h.type(t.replace('温室', '屋上'))) === with1('> ' + t.trim().replace('温室', '屋上')), 'SPEC: the opening text, edited by the player'); }
// ---- KEEP: everything else as before ----
{ const h = world(), t = h.startText(); A(await h.start() === FIX, 'KEEP: "start"'); A(await h.resend('STORY', t) === FIX, 'KEEP: "start", sent again (regenerate / after a failure)'); A(vm.runInContext('G.submit', h.w) === h.own, 'KEEP: G.submit is the same function after "start"'); }
{ const h = world(), t = world().startText(); A(await h.send('STORY', () => h.put(t)) === FIX, 'KEEP: the opening text put back by the program (a restored draft) is not typing'); }
{ const h = world(); A(await h.resend('STORY', world().startText()) === FIX, 'KEEP: a text of the opening form with no record in this page (reopened) adds nothing'); const k = h.sent.length; h.type('   '); await vm.runInContext('G.submit()', h.w); A(h.sent.length === k, 'KEEP: blank input sends nothing'); }
{ const h = world({ ls: { v292DfixA2FIRSTIN1Off: '1' } }), t = h.startText(); A(await h.send('DO', () => h.type('割れたガラスを集める')) === FIX, 'KEEP: kill = the request before the fix'); A(await h.start() === FIX, 'KEEP: kill, "start"');
  h.type(t); h.w.localStorage.removeItem('v292DfixA2FIRSTIN1Off'); A(await h.resend('STORY', t) === FIX, 'KEEP: under the kill neither the typing nor "start" is recorded'); }
{ const h = world(), t = world().startText(), O = h.w.__v292DfixOWNERON1.owner; h.w.__v292DfixOWNERON1.owner = () => ({ on: false }); h.type(t); h.w.__v292DfixOWNERON1.owner = O; A(await h.resend('STORY', t) === FIX, 'KEEP: nothing is recorded in a story that is not A2'); }
{ const h = world({ turns: [{ inputType: 'DO', playerText: 'a', narrative: 'b' }] }), t = h.startText(); h.type(t); h.S.turns.length = 0; A(await h.resend('STORY', t) === FIX, 'KEEP: nothing is recorded from the second turn on'); }
{ const h = world({ owner: false }); const k = h.sent.length; h.S.mode = 'DO'; h.type('割れたガラスを集める'); const b0 = h.box.value; await vm.runInContext('G.submit()', h.w); const b = JSON.parse(h.sent[k]); A(b.messages[1].content.includes('"currentInput"') && b.messages[1].content.includes(b0), 'KEEP: not an A2 story = the usual request is passed on'); }
{ const T = [{ inputType: 'DO', playerText: '水をくむ', narrative: '透は如雨露に水をくんだ。灯里が振り向いて、静かに笑った。' }], h = world({ turns: T }); const x = await h.send('DO', () => h.type('灯里に渡す')); A(x === '> あなたは水をくむ。\n\n' + T[0].narrative + '\n\n> あなたは灯里に渡す。', 'KEEP: from the second turn on'); }
console.log(bad ? `NG a2firstin1 ${bad}/${n}` : `OK a2firstin1 ${n} checks`); process.exit(bad ? 1 : 0);
