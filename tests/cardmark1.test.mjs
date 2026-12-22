// CARDMARK1 (fix313): the setting cards are added also when the player's own text contains the words of the cards heading ("【設定カード").
// Before, fix313 took any "【設定カード" in the request for its own block and added no cards at all in that build.
// Runs the real fix313 / fix822 / fix297 / LEAN1 / A2SEND1 files in a sandbox with made-up data (no network, no browser).
// SPEC = red on the version before the fix; KEEP = as before (also the record A4SET1 reads: __v292Dfix951.lastBlock()).
// usage: node tests/cardmark1.test.mjs [site_dir]
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const site = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..')), src = f => fs.readFileSync(path.join(site, f), 'utf8');
const F = { lean: src('v292DfixLEAN1-lean-sys.js'), a2: src('v292DfixA2SEND1-a2-send.js'), f313: src('v292Dfix313-story-cards.js'), f822: src('v292Dfix822-start-rules-block.js'), f297: src('v292Dfix297-ai-instructions.js') };
let bad = 0, n = 0; const red = []; const A = (ok, m) => { n++; if (!ok) { bad++; console.log('FAIL ' + m); } }, cnt = (t, s) => t.split(s).length - 1, SEP = '――――――――\n\n';
const HEAD = '【設定カード（常に効く確定設定・事典。参照用。本文に説明書きを混ぜない）】', RULEH = '【世界のきまり】';

function world({ scene = {}, turns, instr = '', ls = {}, order = 'cardsLast', canary = true, edit = null } = {}) {
  const store = new Map(Object.entries(ls)), sent = [], iv313 = [], ivAll = [], quiet = { log() {}, warn() {}, error() {} };
  class Storage { getItem(k) { return store.has(k) ? store.get(k) : null; } setItem(k, v) { store.set(k, String(v)); } removeItem(k) { store.delete(k); } }
  if (instr) store.set('v292aiInstr_slot_made0001', instr);
  const S = { cast: { hero: { name: '透', desc: '園芸部の一年生' }, npcs: [{ name: '灯里', desc: '園芸部の先輩' }] }, scene: { loc: '学校の温室', a2send: 1, cards: [], ...scene }, turns: turns || [{ inputType: 'DO', playerText: '水をくむ', narrative: '透は如雨露に水をくんだ。灯里が振り向いて、静かに笑った。' }], mode: 'DO', cfg: {} };
  const el = () => ({ style: {}, appendChild() {}, addEventListener() {}, setAttribute() {}, classList: { add() {}, remove() {} } }), doc = { readyState: 'complete', body: el(), head: el(), documentElement: el(), createElement: el, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
  const w = { console: quiet, document: doc, Storage, localStorage: new Storage(), sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, location: { href: 'https://made-up.invalid/index.html?story=made0001', search: '?story=made0001' }, URL, Response, MutationObserver: class { observe() {} }, setTimeout: () => 0, clearTimeout() {}, setInterval: f => (ivAll.push(f), 0), clearInterval() {}, addEventListener() {}, dispatchEvent() {},
    S, __f379reg: [], __chronicleDocumentStoryKey: 'chr6_slot_made0001', __chronicleGetState: () => S, __v292Dfix953: { active: () => canary }, __v292DfixOWNERON1: { owner: () => ({ on: true }), member: () => ({ on: false }) }, __v292Dfix893: { serverMe: () => ({ accountId: 'a'.repeat(32), entitlement: 'owner', status: 'active' }), flagsSnap: () => null },
    fetch: (u, o) => { const b = JSON.parse(o.body); if (String(b.messages[0].content).startsWith('＜')) sent.push(b); return Promise.resolve(new Response(JSON.stringify({ choices: [{ message: { content: 'x' } }] }), { status: 200 })); } };
  w.window = w; vm.createContext(w); vm.runInContext('var G = { submit() {}, setMode() {}, startScene() {} };', w);
  w.Planner = { build: (m, t) => ({ sys: '＜あなたの役割＞\n（旧い形）\n\n【キャラ属性】\n・透\n・灯里' + (S.scene.lore ? '\n\n【世界設定・参照データ】以下はこの物語で設定された世界観。\n' + S.scene.lore + '\n【世界設定ここまで】' : '') + (S.scene.memoryNote ? '\n\n【記憶】\n' + S.scene.memoryNote : ''), user: JSON.stringify({ cast: { protagonist: S.cast.hero, npcs: S.cast.npcs }, scene: { loc: S.scene.loc }, currentInput: { type: m, text: t } }) }) }; w.Planner.build.__v292NewEngine = true;
  for (const f of order === 'cardsLast' ? ['f822', 'f297', 'f313'] : ['f822', 'f313', 'f297']) { const k = ivAll.length; vm.runInContext(F[f], w); if (f === 'f313') iv313.push(...ivAll.slice(k)); }
  const inner = w.Planner.build; w.Planner.build = function () { const r = inner.apply(this, arguments); w.__f379reg.forEach(x => { const t = x.text(); if (t) r.sys += t; }); return r; };
  vm.runInContext(F.lean, w); vm.runInContext(F.a2, w);
  const H = { S, w, store, sys: '', cards: () => w.__v292DfixA2SEND1.stats().a4.cards, rewrap313: mid => { const o = w.Planner.build; w.Planner.build = mid ? mid(o) : function () { return o.apply(this, arguments); }; iv313.forEach(f => { try { f(); } catch (e) {} }); }, send: async (mode = 'DO', text = '棚を見る') => { const r = w.Planner.build(mode, text); H.sys = edit ? edit(r.sys) : r.sys; const k = sent.length; await w.fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', body: JSON.stringify({ model: 'm', messages: [{ role: 'system', content: H.sys }, { role: 'user', content: r.user }] }) }); const m = sent[k].messages; return { sys: m[0].content, user: m[1].content, all: m[0].content + '\n' + m[1].content }; } };
  return H;
}
const C = (name, entry, always = true, triggers = '') => ({ name, entry, always, triggers }), CARD = C('掟', '写真は奇数枚で並べる（祭の夜は除く）。'), GM = C('真相', '【GM専用】鉢を割ったのは灯里である。'), WORDS = '書き方の例。\n【設定カード（例）】\n■ 例：にせもの', KILL = { v292DfixCARDMARK1Off: '1' };
const sysOf = h => h.w.Planner.build('DO', '棚を見る').sys, blk = h => h.w.__v292Dfix951.lastBlock();
// ---- SPEC: the words in the player's text no longer stop the cards
for (const [nm, o] of [['the extra instructions (they are in the request before fix313 runs)', { instr: WORDS, order: 'cardsLast' }], ['the memory note', { scene: { memoryNote: WORDS } }], ['the world notes', { scene: { lore: WORDS } }], ['only the first words, in the middle of a line', { scene: { memoryNote: '札は【設定カードの欄に書いた。' } }]]) {
  const sc = { cards: [CARD, GM], ...(o.scene || {}) }, h = world({ ...o, scene: sc }), s = sysOf(h), b = blk(h);
  A(cnt(s, '■ 掟（常時）：' + CARD.entry) === 1 && cnt(s, HEAD + '\n') === 1 && !!b && b.added === true && s.endsWith(b.text), 'SPEC: the cards are added once when the words are in ' + nm);
  const r = await h.send(); A(cnt(r.user, '■ 掟（常時）：' + CARD.entry) === 1 && cnt(r.user, '■ GM専用：真相：') === 1, 'SPEC: and they reach the A2 request once (' + nm + ')');
  const k = world({ ...o, scene: sc, ls: KILL }), ks = sysOf(k); A(!ks.includes(CARD.entry) && blk(k).added === false, 'KEEP: the kill = the cards are not added, as before (' + nm + ')'); }
// ---- KEEP: without such words nothing changes
for (const o of [{ scene: { cards: [CARD, GM] } }, { scene: { cards: [CARD] }, instr: '比喩を使わない。' }, { scene: { cards: [] }, instr: WORDS }, { scene: { cards: [C('灯台', '灯は点かない。', false, '灯台')] } }, { scene: { cards: [CARD, GM] }, ls: { v292Dfix951Off: '1' } }, { scene: { cards: [CARD] }, canary: false }, { scene: { cards: [CARD] }, ls: { v292Dfix313Off: '1' } }]) {
  const a = sysOf(world(o)), b = sysOf(world({ ...o, ls: { ...(o.ls || {}), ...KILL } })); A(a === b, 'KEEP: the same request as before: ' + JSON.stringify({ cards: o.scene.cards.length, instr: !!o.instr, ls: o.ls || null, canary: o.canary })); }
{ const h = world({ scene: { cards: [] }, instr: WORDS, order: 'cardsLast' }), s = sysOf(h); A(!s.includes(HEAD) && blk(h) === null, 'KEEP: no cards = nothing is added, whatever the player wrote'); }
// ---- KEEP: two fix313 wrappers still add the cards once (this is what the old check was for)
for (const o of [{}, { instr: WORDS, order: 'cardsLast' }, { scene: { memoryNote: WORDS } }, { ls: { v292Dfix951Off: '1' } }]) { const h = world({ ...o, scene: { cards: [CARD, GM], ...(o.scene || {}) } }); h.rewrap313(); const s = sysOf(h), b = blk(h); A(cnt(s, CARD.entry) === 1 && cnt(s, HEAD) === 1 && b.added === true && cnt(s, b.text) === 1, 'KEEP: two wrappers = the cards once ' + JSON.stringify({ instr: !!o.instr, memo: !!(o.scene && o.scene.memoryNote), legacy: !!o.ls })); h.rewrap313(); const s3 = sysOf(h); A(cnt(s3, CARD.entry) === 1, 'KEEP: three wrappers = the cards once'); }
// two wrappers, a part between them rebuilds the request (the cards of the inner one are gone): the outer one adds them
{ const h = world({ scene: { cards: [CARD] }, instr: WORDS, order: 'cardsLast' }); h.rewrap313(o => function () { const r = o.apply(this, arguments); r.sys = r.sys.slice(0, r.sys.indexOf(HEAD)).replace(/\s+$/, ''); return r; }); const s = sysOf(h); A(cnt(s, CARD.entry) === 1 && blk(h).added === true, 'KEEP: the inner cards were dropped by a part between the wrappers = the outer wrapper adds them once'); }
// ---- KEEP: the record A4SET1 reads
{ const h = world({ scene: { cards: [CARD] }, instr: WORDS, order: 'cardsLast' }); sysOf(h); A(blk(h).added === true, 'KEEP: record after a build'); h.store.set('v292Dfix313Off', '1'); sysOf(h); A(blk(h) === null, 'KEEP: no record once the cards part is stopped'); h.store.delete('v292Dfix313Off'); h.S.scene.cards = []; sysOf(h); A(blk(h) === null, 'KEEP: no record without cards');
  h.S.scene.cards = [CARD]; const err = new Error('boom'); let boom = true; h.rewrap313(o => function () { const r = o.apply(this, arguments); if (boom) throw err; return r; }); let got = null; try { sysOf(h); } catch (e) { got = e; } A(got === err && blk(h) === null, 'KEEP: a failed build leaves no record and the same error'); boom = false; A(cnt(sysOf(h), CARD.entry) === 1, 'KEEP: the next build adds the cards once'); }
// a text of the same shape as the cards (same heading, notice, names) in the player's note: the real cards are added, the copy is not taken for them
{ const real = world({ scene: { cards: [CARD] } }), s0 = sysOf(real), BLOCK = s0.slice(s0.indexOf(HEAD)), FAKE = BLOCK.replace('奇数', '偶数'), h = world({ scene: { cards: [CARD], memoryNote: '前置き。\n' + FAKE } }), r = await h.send();
  A(cnt(h.sys, BLOCK) === 1 && blk(h).added === true && cnt(r.user, BLOCK) === 1 && h.cards() === 1, 'KEEP: a copy in the memory note = the real cards are added and only they are used as cards'); }
console.log(bad ? `NG cardmark1 ${bad}/${n}` : `OK cardmark1 ${n} checks`); process.exit(bad ? 1 : 0);
