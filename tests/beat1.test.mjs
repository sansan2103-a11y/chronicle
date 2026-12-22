// BEAT1: on a "continue" turn of a listed story (owner's device, trial key), the narrator memo is added once at the end of the user message of an A2 request.
// r2 (GPT #COWORK-3213 B1-B3): the owner needs entitlement 'owner' AND status 'active'; BEAT1 wraps nothing on the page (G.retry stays the same function, its promise the same object);
// "regenerate" is told apart by the app's own regenerate record (RETRYKEEP1), also when another part replaced G.retry later; past continue turns are counted by their real form only.
// Runs the real LEAN1 / A2SEND1 / RETRYKEEP1 / BEAT1 files in a sandbox with made-up data (no network, no browser); what is checked is the request body that leaves them.
// SPEC = the memo is there once, with the wording, the six types and the choice of the 12-13 comparison; KEEP = byte-identical to the request without BEAT1;
// BROKEN = the same checks are run against deliberately broken copies and must fail there (a test that cannot fail proves nothing).
// usage: node tests/beat1.test.mjs [site_dir]
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const site = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..')), src = f => fs.readFileSync(path.join(site, f), 'utf8');
const REAL = { lean: src('v292DfixLEAN1-lean-sys.js'), a2: src('v292DfixA2SEND1-a2-send.js'), rk: src('v292DfixRETRYKEEP1-retry-keep.js'), beat: src('v292DfixBEAT1-continue-beat.js') };
const CONT = '続きを自然に進めてください。', SEP = '――――――――\n\n', HEAD = '【この回の進め方（語り手へのメモ・本文には書かない）】', ID = 'made0001', cnt = (t, s) => t.split(s).length - 1;
// the wording of the 12-13 comparison, written out here in full (not computed from the part under test)
const MEMO = {
  arrive: HEAD + '\n今回は世界か人物の側が一つ動く番。候補：来訪・登場（誰か、または何かがこの場に来る・姿を見せる）。場面に自然でなければ別の形でよい。確定した事実・人物の状態・その場の条件と矛盾させない。',
  find: HEAD + '\n今回は世界か人物の側が一つ動く番。候補：発見（何かが見つかる・明らかになる）。場面に自然でなければ別の形でよい。確定した事実・人物の状態・その場の条件と矛盾させない。',
  npc: HEAD + '\n今回は世界か人物の側が一つ動く番。候補：NPC の決断と行動（その場の人物の誰かが、自分で決めて動く）。場面に自然でなければ別の形でよい。確定した事実・人物の状態・その場の条件と矛盾させない。',
  threat: HEAD + '\n今回は世界か人物の側が一つ動く番。候補：脅威が近づく（危険や不穏なものが近づいてくる）。場面に自然でなければ別の形でよい。確定した事実・人物の状態・その場の条件と矛盾させない。',
  deadline: HEAD + '\n今回は世界か人物の側が一つ動く番。候補：約束・期限が迫る（約束や期限、時間の制約が迫ってくる）。場面に自然でなければ別の形でよい。確定した事実・人物の状態・その場の条件と矛盾させない。',
  thread: HEAD + '\n今回は世界か人物の側が一つ動く番。候補：前に出た糸が戻る（これまでの本文に出たことが、もう一度関わってくる。本文に出ていない過去は作らない）。場面に自然でなければ別の形でよい。確定した事実・人物の状態・その場の条件と矛盾させない。' };
// the choice of the 12-13 harness (pickBeat), written out here independently: seed = FNV-1a of the story id, chain number 0
const ORDER = ['arrive', 'find', 'npc', 'threat', 'deadline', 'thread'];
function rng(seed) { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function fnv(s) { let a = 0x811c9dc5; for (let i = 0; i < s.length; i++) { a ^= s.charCodeAt(i); a = Math.imul(a, 0x01000193); } return a >>> 0; }
function seqOf(id, n) { const seed = fnv(id), beats = []; for (let i = 0; i < n; i++) { const recent = beats.slice(-3), c = ORDER.filter(k => !recent.includes(k)); beats.push(c[Math.floor(rng(seed + 7919 * 1 + 104729 * (beats.length + 1))() * c.length)]); } return beats; }
const RW216 = '\n\n【重要・書き直し】直前のあなたの出力は前ターンの内容のほぼ再掲だった。同じ場面・同じ文を繰り返さず、時間と状況を必ず前へ進めて、新しい出来事・発見・反応を描くこと。';
const T = (inputType, playerText, narrative) => ({ inputType, playerText, narrative, _convSays: [] });
const BASE_TURNS = () => [T('STORY', '温室で鉢を並べている。', '透は鉢を一つずつ棚に並べた。灯里が如雨露を手に、入口から中をのぞいている。\n「手伝おうか」'), T('DO', '如雨露を受け取る', 'あなたは如雨露を受け取った。水は半分ほど入っている。灯里は棚の奥の、布をかぶせた鉢に目をやった。')];
const KEYS = { v292DfixBEAT1On: '1', v292DfixBEAT1Stories: ID };

// The sandbox app object does what index.html does around a request: G.cont raises the "continue button" mark for the time of the request;
// G.retry takes the last turn away, hands it to RETRYKEEP1 (the app's record of a running "regenerate") and sends the same input again
// (with SCENE1 part c on, it raises the same mark as the button for a regenerated continue turn: scene1c).
function world(F, { ls = KEYS, turns = BASE_TURNS(), id = ID, me = { entitlement: 'owner', status: 'active' }, acctId = 'a'.repeat(32), a2 = true, beta = false, noRK = false, scene1c = false, noBeat = false, beatFirst = false, evmem = null, url = null } = {}) {
  if (beta) me = { entitlement: 'beta', status: 'active' };
  const store = new Map(Object.entries(ls)), sent = [], all = [], quiet = { log() {}, warn() {}, error() {} }; let writes = 0, timers = 0;
  class Storage { getItem(k) { return store.has(k) ? store.get(k) : null; } setItem(k, v) { writes++; store.set(k, String(v)); } removeItem(k) { writes++; store.delete(k); } }
  const S = { cast: { hero: { name: '透', desc: '園芸部の一年生' }, npcs: [{ name: '灯里', desc: '園芸部の先輩' }] }, scene: Object.assign({ loc: '学校の温室', cards: [] }, a2 ? { a2send: 1 } : {}), turns, mode: 'DO', cfg: {} };
  const el = () => ({ style: {}, appendChild() {}, addEventListener() {}, setAttribute() {}, classList: { add() {}, remove() {} } }), doc = { readyState: 'complete', body: el(), head: el(), documentElement: el(), createElement: el, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
  const w = { console: quiet, document: doc, Storage, localStorage: new Storage(), sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, location: { href: url || ('https://made-up.invalid/index.html?story=' + id), search: '?story=' + id }, URL, Response, MutationObserver: class { observe() {} }, setTimeout: () => (timers++, 0), clearTimeout() {}, setInterval: () => (timers++, 0), clearInterval() {}, addEventListener() {}, dispatchEvent() {},
    S, __chronicleDocumentStoryKey: 'chr6_slot_' + id, __chronicleGetState: () => S, __v292Dfix953: { active: () => true }, __v292DfixOWNERON1: { owner: () => ({ on: a2 && !beta }), member: () => ({ on: beta }) },
    __v292Dfix893: { serverMe: () => (me ? Object.assign(acctId === null ? {} : { accountId: acctId }, me) : null), flagsSnap: () => (beta ? { acct: 'a'.repeat(32), st: 'ok', flags: { a2all1: 1 }, src: { a2all1: 'row' } } : null) },
    fetch: (u, o) => { all.push(String(u)); const b = JSON.parse(o.body); if (String(b.messages[0].content).startsWith('＜')) sent.push(o.body); return Promise.resolve(new Response(JSON.stringify({ choices: [{ message: { content: 'x' } }] }), { status: 200 })); } };
  if (evmem) w.__v292DfixEVMEM1 = evmem;
  w.window = w; vm.createContext(w);
  vm.runInContext(`var G = { submit() {}, setMode() {}, startScene() {},
    cont: async function () { window.__v292DfixSCENE1Kind = 'cont'; try { return await window.__doSend('STORY', '${CONT}'); } finally { window.__v292DfixSCENE1Kind = ''; } },
    retry: function () { return window.__doRetry(); } };`, w);
  if (beatFirst && !noBeat) vm.runInContext(F.beat, w);   /* load order: BEAT1 before every part it reads from */
  vm.runInContext(F.lean, w); vm.runInContext(F.a2, w); if (!noRK) vm.runInContext(F.rk, w); const timersBefore = timers, retry0 = vm.runInContext('G.retry', w), cont0 = vm.runInContext('G.cont', w), fetch0 = w.fetch, json0 = [vm.runInContext('JSON.stringify', w), vm.runInContext('JSON.parse', w)]; if (!noBeat && !beatFirst) vm.runInContext(F.beat, w); const loadTimers = timers - timersBefore;
  const pre = (mode, text, extra = '') => JSON.stringify({ model: 'm', messages: [{ role: 'system', content: '＜あなたの役割＞\n（旧い形）\n\n【キャラ属性】\n・透\n・灯里' }, { role: 'user', content: JSON.stringify({ cast: { protagonist: S.cast.hero, npcs: S.cast.npcs }, scene: { loc: S.scene.loc }, currentInput: { type: mode, text } }) + extra }] });
  const H = { S, w, store, sent, writes: () => writes, calls: () => all.length, G: () => vm.runInContext('G', w),
    untouched: () => vm.runInContext('G.retry', w) === retry0 && vm.runInContext('G.cont', w) === cont0 && w.fetch === fetch0 && vm.runInContext('JSON.stringify', w) === json0[0] && vm.runInContext('JSON.parse', w) === json0[1] && loadTimers === 0, timers: () => timers, globals: () => Object.keys(w).filter(k => k !== '__v292DfixBEAT1').sort().join(),
    send: async (mode = 'STORY', text = CONT, extra = '') => { const k = sent.length; await w.fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', body: pre(mode, text, extra) }); if (sent.length !== k + 1) throw new Error('sends: ' + (sent.length - k)); const j = JSON.parse(sent[k]); return { body: sent[k], sys: j.messages[0].content, user: j.messages[1].content, j }; },
    cont: () => H.G().cont(), push: (text, type = 'STORY', input = CONT) => { S.turns.push(T(type, input, text)); }, tick: () => { try { w.__v292DfixRETRYKEEP1._tick(); } catch (e) {} } };
  w.__doSend = (m, t) => H.send(m, t);
  /* what index.html's retry does: roll back, hand the turn to RETRYKEEP1, send the same input; when the reply is confirmed the turn is there again */
  H.retryBody = async (confirm = true) => { const last = S.turns.pop(), len = S.turns.length, prev = len ? S.turns[len - 1] : null, R = w.__v292DfixRETRYKEEP1;
    if (R && R.on()) R.arm({ len, prev, playerText: last.playerText, inputType: last.inputType, getLen: () => S.turns.length, getPrev: () => (S.turns.length ? S.turns[S.turns.length - 1] : null), inFlight: () => false, restore: () => ({ ok: true }) });
    const mark = scene1c && last.inputType === 'STORY' && last.playerText === CONT; if (mark) w.__v292DfixSCENE1Kind = 'cont';
    try { const r = await H.send(last.inputType, last.playerText); if (confirm) S.turns.push(T(last.inputType, last.playerText, '（生成し直した本文）')); return r; } finally { if (mark) w.__v292DfixSCENE1Kind = ''; } };
  w.__doRetry = () => (w.__retryP = H.retryBody());
  return H;
}
// every check as { name, ok }. The same list is used for the real files and for the broken copies.
async function suite(F) {
  const R = [], A = (ok, name) => R.push({ name, ok: !!ok }), base = async (o, f) => f(world(F, Object.assign({}, o, { noBeat: true }))), same = async (name, o, f) => { let a, b; try { a = await f(world(F, o)); b = await base(o, f); } catch (e) { A(false, name + ' (threw ' + String(e.message).slice(0, 60) + ')'); return; } A(a === b && typeof a === 'string' && a.length > 50, name); };
  const seq = seqOf(ID, 12), body = h => h.cont().then(r => r.body), N = h => cnt(h.sent[h.sent.length - 1], HEAD);
  // ---- SPEC
  { const h = world(F), r = await h.cont(), b = await world(F, { noBeat: true }).cont(), memo = MEMO[seq[0]];
    A(r.user === b.user + '\n\n' + memo, 'SPEC: on a continue turn the user message is the request without BEAT1 plus the memo, once, at the very end');
    A(r.sys === b.sys, 'SPEC: the system message is unchanged'); A(JSON.stringify({ ...r.j, messages: 0 }) === JSON.stringify({ ...b.j, messages: 0 }), 'SPEC: model and generation settings are unchanged');
    A(cnt(r.body, HEAD) === 1 && r.j.messages.length === 2, 'SPEC: the memo heading is in the request exactly once'); A(h.sent.length === 1 && h.calls() === 1, 'SPEC: one request, no extra AI call');
    A(h.writes() === 0 && JSON.stringify([...h.store]) === JSON.stringify(Object.entries(KEYS)), 'SPEC: nothing is written to localStorage'); A(JSON.stringify(h.S.turns) === JSON.stringify(BASE_TURNS()) && Object.keys(h.S.scene).sort().join() === 'a2send,cards,loc', 'SPEC: the story (turns, scene) is not changed');
    A(h.w.__v292DfixBEAT1.stats().added === 1 && h.w.__v292DfixBEAT1.stats().last.type === seq[0], 'SPEC: the diagnostics count one memo and name its type'); }
  { const B = world(F).w.__v292DfixBEAT1; A(ORDER.every(k => B.text(k) === MEMO[k]) && B.types().join() === ORDER.join(), 'SPEC: the six types and the wording are those of the 12-13 comparison, letter for letter'); }
  { const h = world(F), got = []; for (let i = 0; i < 12; i++) { const r = await h.cont(), m = ORDER.find(k => r.user.endsWith('\n\n' + MEMO[k])); got.push(cnt(r.user, HEAD) === 1 ? m : 'x'); h.push(`（続きの本文 ${i}）雨が強くなった。灯里は窓を閉めた。`); }
    A(got.join() === seq.join(), 'SPEC: twelve continues in a row get the types of the 12-13 choice for this story id, one memo each (earlier memos do not stay in the history)');
    A(got.every((k, i) => !got.slice(Math.max(0, i - 3), i).includes(k)), 'SPEC: a type is not used again within the next three continues'); }
  { const h = world(F); h.push('一回目の続き。'); h.S.turns.push(T('SAY', '灯里、その鉢は？', '「これ？ 先生の預かり物」')); h.S.turns.push(T('DO', '布をめくる', 'あなたは布の端をめくった。')); h.push('二回目の続き。'); const r = await h.cont();
    A(r.user.endsWith('\n\n' + MEMO[seq[2]]), 'SPEC: the type depends only on how many continue turns came before (ordinary turns in between do not shift it)'); }
  { const mk = () => { const h = world(F); h.push('一回目の続き。'); h.push('二回目の続き。'); return h; }, a = await mk().cont(), b = await mk().cont(); A(a.body === b.body && a.user.endsWith(MEMO[seq[2]]), 'SPEC: after a reload (a fresh page with the same saved turns) the same turn gets the same type and the same request'); }
  { const o = seqOf('made0002', 12), h = world(F, { id: 'made0002', ls: { ...KEYS, v292DfixBEAT1Stories: 'made0002' } }), r = await h.cont(); A(r.user.endsWith('\n\n' + MEMO[o[0]]) && o.join() !== seq.join(), 'SPEC: the order of types comes from the story id (another story, another order)'); }
  { const h = world(F, { ls: { ...KEYS, v292DfixBEAT1Stories: ' other0001, chr6_slot_' + ID + '\n\tthird0003 ,' } }), r = await h.cont(); A(cnt(r.user, HEAD) === 1, 'SPEC: the story list may hold several ids (commas, spaces, tabs, new lines, also at both ends; with or without the slot prefix)'); }
  { const h = world(F), r1 = await h.cont(), r2 = await h.cont(); A(r1.body === r2.body && cnt(r2.user, HEAD) === 1, 'SPEC: the same turn sent again (same state, no rewrite text) is the same request, the memo still once'); }
  { const h = world(F), r = await h.cont(); h.w.__v292DfixSCENE1Kind = 'cont'; A(h.w.__v292DfixBEAT1.after(r.body, { kind: 'CONT', turns: 2, rw: 0 }, []) === null && h.w.__v292DfixBEAT1.stats().skip.already === 1, 'SPEC: a body that already ends with the memo is not given a second one'); }
  // ---- B3 (#3213): past continue turns are counted by their real form; no cap that would repeat one type
  { const h = world(F); h.push('通常の DO の本文。', 'DO', CONT + '窓を開ける'); h.push('通常の SAY の本文。', 'SAY', CONT); h.push('長い STORY の本文。', 'STORY', CONT + 'そして朝になった。'); const r = await h.cont();
    A(r.user.endsWith('\n\n' + MEMO[seq[0]]), 'B3: ordinary DO / SAY / longer STORY inputs that only begin with the continue sentence are not counted as continue turns'); }
  { const h = world(F); h.push('一回目の続き。', 'STORY', '  ' + CONT + '\n'); h.push('二回目の続き。', 'story', CONT); const r = await h.cont(); A(r.user.endsWith('\n\n' + MEMO[seq[2]]), 'B3: a continue turn is one whose type is STORY and whose input is exactly the continue sentence (spaces around it aside)'); }
  { const B = world(F).w.__v292DfixBEAT1, far = []; for (let n = 4990; n < 5030; n++) far.push(B.typeAt('chr6_slot_' + ID, n)); const want = seqOf(ID, 5030).slice(4990);
    A(far.join() === want.join() && far.every((k, i) => !far.slice(Math.max(0, i - 3), i).includes(k)) && new Set(far.slice(12)).size > 3, 'B3: beyond 5,000 continue turns the types keep changing (no cap that repeats one type)');
    A([-1, 1.5, NaN, '3', null, undefined, 1e9].every(n => B.typeAt(ID, n) === null), 'B3: a turn count that is not a whole number from 0 up gives no type (and so no memo), never a fixed one'); }
  { const h = world(F); await h.w.fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', body: JSON.stringify({ model: 'm', messages: [{ role: 'system', content: '＜あなたの役割＞\n（旧い形）\n\n【キャラ属性】\n・透' }, { role: 'user', content: JSON.stringify({ cast: { protagonist: h.S.cast.hero, npcs: [] }, scene: {}, currentInput: { type: 'DO', text: CONT + '窓を開ける' } }) }] }) });
    A(cnt(h.sent[0], HEAD) === 0 && h.w.__v292DfixBEAT1.stats().skip['not-button'] === 1, 'B3: an input typed into the box that begins with the continue sentence (not the button) gets no memo'); }
  // ---- B2 (#3213): BEAT1 wraps nothing; "regenerate" gets no memo, also when G.retry was replaced by another part
  for (const [nm, o] of [['trial on', {}], ['no keys', { ls: {} }], ['the kill', { ls: { ...KEYS, v292DfixBEAT1Off: '1' } }], ['a friend\'s account', { beta: true }]]) { const ops = async h => { await h.cont(); h.push('一回目の続き。'); const p1 = h.G().retry(); await p1; await h.cont(); return [p1]; }, h = world(F, o), [p1] = await ops(h), b = world(F, { ...o, noBeat: true }); await ops(b);
    A(h.untouched() && p1 === h.w.__retryP && h.timers() === b.timers() && h.globals() === b.globals(), `B2: ${nm}: G.retry and G.cont are the same functions as before BEAT1 was loaded, the promise G.retry returns is the app's own, no timer and no new global besides __v292DfixBEAT1`); }
  await same('B2: "regenerate" of a continue turn is byte-identical', {}, async h => { h.push('一回目の続き。'); return (await h.G().retry()).body; });
  await same('B2: "regenerate" of a continue turn is byte-identical also when the app raises the continue mark for it (SCENE1 part c on)', { scene1c: true }, async h => { h.push('一回目の続き。'); return (await h.G().retry()).body; });
  { const h = world(F, { scene1c: true }); h.push('一回目の続き。'); const G = h.G(); await h.cont(); G.retry = function () { return h.w.__doRetry(); };   /* another part puts its own function in place of G.retry after BEAT1 was loaded and used; it calls the app's original (GPT's counter-example in #3213) */
    const r = await G.retry(); A(cnt(r.user, HEAD) === 0 && h.w.__v292DfixBEAT1.stats().skip.retry === 1, 'B2: when another part replaced G.retry later, the first "regenerate" after that still gets no memo'); }
  { const h = world(F, { scene1c: true }); h.push('一回目の続き。'); await h.G().retry(); const mid = await h.cont(); h.tick(); const r = await h.cont();
    A(cnt(mid.user, HEAD) === 0 && cnt(r.user, HEAD) === 1 && h.w.__v292DfixBEAT1.retrying() === 'no', 'B2: once the regenerated turn is confirmed and RETRYKEEP1 has let go of its record (within a second), the next continue gets its memo again'); }
  { const h = world(F, { scene1c: true }); h.push('一回目の続き。'); await h.retryBody(false); const r = await h.cont(); A(cnt(r.user, HEAD) === 0, 'B2: while a "regenerate" is not confirmed (stalled), a continue gets no memo'); }
  await same('B2: without RETRYKEEP1 a "regenerate" cannot be told apart, so nothing is added at all', { noRK: true }, body);
  await same('B2: with RETRYKEEP1 switched off (its kill) nothing is added at all', { ls: { ...KEYS, v292DfixRETRYKEEP1Off: '1' } }, body);
  { const h = world(F); h.w.__v292DfixRETRYKEEP1.status = () => ({ on: true }); await h.cont(); const a = N(h); h.w.__v292DfixRETRYKEEP1.status = () => { throw new Error('x'); }; await h.cont(); A(a === 0 && N(h) === 0, 'B2: if RETRYKEEP1 does not answer clearly (no "armed" yes/no, or an error), nothing is added'); }
  // ---- B1 (#3213): the owner needs entitlement 'owner' AND status 'active' AND an account id
  for (const [nm, me, extra] of [['status missing', { entitlement: 'owner' }], ['status empty', { entitlement: 'owner', status: '' }], ['status null', { entitlement: 'owner', status: null }], ['status "Active"', { entitlement: 'owner', status: 'Active' }], ['status suspended', { entitlement: 'owner', status: 'suspended' }], ['entitlement "Owner"', { entitlement: 'Owner', status: 'active' }], ['entitlement missing', { status: 'active' }], ['member', { entitlement: 'member', status: 'active' }]]) {
    const h = world(F, { me }); h.w.__v292DfixSCENE1Kind = 'cont'; const b = await world(F, { noBeat: true, me: { entitlement: 'owner', status: 'active' } }).cont();
    A(h.w.__v292DfixBEAT1.on() === false && h.w.__v292DfixBEAT1.after(b.body, { kind: 'CONT', turns: 2, rw: 0 }, []) === null, `B1: ${nm}: BEAT1 is off and adds nothing even when it is handed a continue request directly`); }
  { const h = world(F, { acctId: null }); A(h.w.__v292DfixBEAT1.on() === false, 'B1: an owner answer without an account id is not taken as the owner'); }
  { const h = world(F, { acctId: '' }); A(h.w.__v292DfixBEAT1.on() === false, 'B1: an owner answer with an empty account id is not taken as the owner'); }
  await same('B1: a friend\'s account (not the owner; the A2 way is on for it) with the key and the story listed is byte-identical', { beta: true }, body);
  { const r = await world(F, { beta: true, noBeat: true }).cont(); A(String(r.sys.split('\n')[1]).startsWith('あなたはテキストアドベンチャーの語り手です'), 'B1: (the friend\'s request above really is an A2 request)'); }
  await same('B1: account unknown is byte-identical', { me: null }, h => h.cont().then(r => r.body).catch(e => 'ERR ' + e.message + ' '.repeat(60)));
  { const h = world(F); let who = { entitlement: 'owner', status: 'active', accountId: 'a'.repeat(32) }; h.w.__v292Dfix893.serverMe = () => who; await h.cont(); const a = N(h); who = { entitlement: 'owner', status: 'active', accountId: 'a'.repeat(32) }; who.status = 'suspended'; h.w.__v292DfixSCENE1Kind = 'cont'; const off = h.w.__v292DfixBEAT1.on(); A(a === 1 && off === false, 'B1: the account is read at every request (when the answer changes later, BEAT1 follows)'); }
  // ---- KEEP: byte-identical to the request without the BEAT1 file
  for (const [m, t] of [['DO', '棚を見る'], ['SAY', '灯里、手伝って'], ['STORY', '夕方になり、温室の灯りがついた。']]) await same(`KEEP: ordinary input (${m}) is byte-identical`, {}, h => h.send(m, t).then(r => r.body));
  await same('KEEP: turn 0 (the opening) is byte-identical', { turns: [] }, h => h.send('STORY', '物語を始める').then(r => r.body));
  await same('KEEP: turn 0 is byte-identical even when the continue button could be pressed', { turns: [] }, body);
  await same('KEEP: a carried rewrite (the app asks again, fix216/235) is byte-identical', {}, async h => { await h.cont(); h.w.__v292DfixSCENE1Kind = 'cont'; const r = await h.send('STORY', CONT, RW216); h.w.__v292DfixSCENE1Kind = ''; return r.body + '|' + cnt(r.user, '【重要・書き直し】'); });
  { const h = world(F); await h.cont(); h.w.__v292DfixSCENE1Kind = 'cont'; const r = await h.send('STORY', CONT, RW216); A(cnt(r.user, '【重要・書き直し】') === 1 && cnt(r.user, HEAD) === 0 && h.w.__v292DfixBEAT1.stats().skip.rewrite === 1, 'KEEP: the rewrite request carries the rewrite text once and no memo'); }
  await same('KEEP: a story that is not in the list is byte-identical', { ls: { ...KEYS, v292DfixBEAT1Stories: 'other0001' } }, body);
  await same('KEEP: an id that only starts like a listed one, or contains it, is byte-identical (exact match)', { ls: { ...KEYS, v292DfixBEAT1Stories: ID + 'x, ' + ID.slice(0, 6) + ' x' + ID + ' *' } }, body);
  await same('KEEP: ids joined by anything but spaces, new lines or commas do not match (full-width comma, semicolon)', { ls: { ...KEYS, v292DfixBEAT1Stories: ID + '、other0001;' + ID + '；x' } }, body);
  await same('KEEP: an empty story list is byte-identical', { ls: { v292DfixBEAT1On: '1' } }, body); await same('KEEP: a story list of spaces only is byte-identical', { ls: { ...KEYS, v292DfixBEAT1Stories: ' \n, ' } }, body);
  await same('KEEP: without the trial key it is byte-identical', { ls: { v292DfixBEAT1Stories: ID } }, body);
  for (const v of ['true', ' 1', '1 ', '１', '01', 'on', '']) await same(`KEEP: a trial key that is not exactly 1 (${JSON.stringify(v)}) is byte-identical`, { ls: { ...KEYS, v292DfixBEAT1On: v } }, body);
  for (const v of ['1', ' 1', 'true', '0', '']) await same(`KEEP: the kill wins over the trial key, whatever is written in it (${JSON.stringify(v)})`, { ls: { ...KEYS, v292DfixBEAT1Off: v } }, body);
  await same('KEEP: when the story in the address bar is not the open story, nothing is added', { url: 'https://made-up.invalid/index.html?story=other0001' }, body);
  await same('KEEP: a story that is not sent the A2 way is byte-identical', { a2: false }, body);
  { const h = world(F), b = await world(F, { noBeat: true }).cont(); h.w.__v292DfixSCENE1Kind = 'cont'; const B = h.w.__v292DfixBEAT1, info = { kind: 'CONT', turns: 2, rw: 0 }, legacy = JSON.stringify({ model: 'm', messages: [{ role: 'system', content: '＜あなたの役割＞\n（旧い形）' }, { role: 'user', content: 'x' }] });
    A(typeof B.after(b.body, info, []) === 'string' && B.after(legacy, info, []) === null && B.after(b.body, { kind: 'CONT', turns: 3, rw: 0 }, []) === null && B.after(b.body, info, ['x']) === null && B.after(b.body, { kind: 'CONT', turns: 2, rw: 1 }, null) === null && B.after('not json', info, []) === null && B.after(null, info, []) === null && B.after(b.body, null, []) === null, 'KEEP: handed anything but an A2 continue request of the open story (old-style body, wrong turn count, a rewrite, broken text), BEAT1 gives nothing'); }
  { const h = world(F, { evmem: { on: () => true } }), r = await h.cont(), b = await world(F, { noBeat: true, evmem: { on: () => true } }).cont(); A(r.body === b.body && h.w.__v292DfixBEAT1.stats().skip.evmem1 === 1, 'KEEP: when EVMEM1 (the event memory trial) is on for the same story, nothing is added'); }
  { const h = world(F, { evmem: { on: () => false } }); A(cnt((await h.cont()).user, HEAD) === 1, 'KEEP: (EVMEM1 present but off for this story does not stop BEAT1)'); }
  { const h = world(F); h.w.__v292DfixBEAT1.after = () => { throw new Error('made-up'); }; const r = await h.cont(), b = await world(F, { noBeat: true }).cont(); A(r.body === b.body, 'KEEP: if BEAT1 fails, the request goes out as without it'); }
  { const h = world(F); h.w.__v292DfixBEAT1.after = () => 12345; const r = await h.cont(), b = await world(F, { noBeat: true }).cont(); A(r.body === b.body, 'KEEP: anything but a text from BEAT1 is ignored'); }
  { const h = world(F, { ls: { ...KEYS, v292DfixBEAT1Off: '1' } }); await h.cont(); h.store.delete('v292DfixBEAT1Off'); const r = await h.cont(); h.store.set('v292DfixBEAT1Off', '1'); const q = await h.cont(); A(cnt(r.user, HEAD) === 1 && cnt(q.user, HEAD) === 0, 'KEEP: the kill and the key are read at every request (no reload needed)'); }
  { const h = world(F, { beatFirst: true }), r = await h.cont(), b = await world(F, { noBeat: true }).cont(); h.push('一回目の続き。'); const g = await h.G().retry(); A(r.user === b.user + '\n\n' + MEMO[seq[0]] && cnt(g.user, HEAD) === 0, 'KEEP: the order in which the files are loaded does not matter (BEAT1 first: same memo, "regenerate" still without)'); }
  { const h = world(F); const B1 = h.w.__v292DfixBEAT1; vm.runInContext(F.beat, h.w); A(h.w.__v292DfixBEAT1 === B1 && cnt((await h.cont()).user, HEAD) === 1 && vm.runInContext('G.retry', h.w) === h.G().retry, 'KEEP: the BEAT1 file loaded twice is one BEAT1 (one memo, nothing wrapped)'); }
  return R;
}
const real = await suite(REAL);
{ // the text of the part itself: outside its comments there is no timer, no listener, no assignment to an app function, to fetch or to JSON, and no write to storage
  const code = REAL.beat.replace(/\/\*[\s\S]*?\*\//g, ''), bad = code.match(/setTimeout|setInterval|addEventListener|MutationObserver|\.(?:retry|cont|submit|startScene|fetch|stringify|parse)\s*=(?!=)|\b(?:setItem|removeItem|clear)\s*\(|XMLHttpRequest|sendBeacon|\bfetch\s*\(|\beval\b|document\./g);
  real.push({ name: 'B2: the text of the part has no timer, no listener, no assignment to an app function / fetch / JSON, no storage write, no request, no DOM access' + (bad ? ' (' + [...new Set(bad)].join(', ') + ')' : ''), ok: !bad }); }
const fails = real.filter(r => !r.ok); for (const f of fails) console.log('FAIL ' + f.name);
// ---- BROKEN: each broken copy must be caught by the check(s) named
const rep = (s, a, b) => { if (s.split(a).length !== 2) throw new Error('mutation anchor not unique: ' + a.slice(0, 50)); return s.replace(a, () => b); };
const HOOK = "var __B = G.__v292DfixBEAT1, __bb = (__B && typeof __B.after === 'function') ? __B.after(b.body, b.info, rwx) : null; if (typeof __bb === 'string' && __bb) b = { body: __bb, info: b.info };";
const OWNER = "me.entitlement === 'owner' && me.status === 'active' && me.accountId != null && String(me.accountId) !== '';", LIST = 'return L.length > 0 && (L.indexOf(k) >= 0 || L.indexOf(storyId(k)) >= 0); }', ADD = 'st.added++; st.last = { turn: turns.length, n: n, type: t.k };';
const WRAP = "\n  (function(){ try { var A = (0, eval)('G'), o = A.retry; A.retry = function(){ var r = o.apply(this, arguments); return (r && r.then) ? r.then(function(v){ return v; }) : r; }; } catch(e){} })();\n  G.__v292DfixBEAT1 = ";
const BROKEN = [
  ['B1 as before: the owner passes with the status missing or empty', { beat: rep(REAL.beat, OWNER, "me.entitlement === 'owner' && (!me.status || me.status === 'active');") }, /B1: status (missing|empty)/],
  ['B1: the status is not looked at', { beat: rep(REAL.beat, OWNER, "me.entitlement === 'owner' && me.accountId != null && String(me.accountId) !== '';") }, /B1: status suspended/],
  ['B1: the account id is not needed', { beat: rep(REAL.beat, OWNER, "me.entitlement === 'owner' && me.status === 'active';") }, /without an account id/],
  ['B1: the owner check is gone', { beat: rep(REAL.beat, "return ls('v292DfixBEAT1On') === '1' && owner() && inQa();", "return ls('v292DfixBEAT1On') === '1' && inQa();") }, /a friend's account/],
  ['B2 as before: G.retry is wrapped when the part is loaded', { beat: rep(REAL.beat, '\n  G.__v292DfixBEAT1 = ', WRAP) }, /B2: (no keys|the kill|trial on|a friend's account): G\.retry and G\.cont are the same/],
  ['B2: BEAT1 starts a timer', { beat: rep(REAL.beat, '\n  G.__v292DfixBEAT1 = ', '\n  try { G.setTimeout(function(){}, 250); } catch(e){}\n  G.__v292DfixBEAT1 = ') }, /no timer and no new global/],
  ['B2: the regenerate record is not looked at', { beat: rep(REAL.beat, "var rk = retrying(); if (rk !== 'no') { note(rk === 'yes' ? 'retry' : 'no-retry-signal'); return null; }", '') }, /SCENE1 part c on|replaced G\.retry later/],
  ['B2: without a clear answer about "regenerate" the memo is added anyway', { beat: rep(REAL.beat, "if (rk !== 'no') {", "if (rk === 'yes') {") }, /without RETRYKEEP1|does not answer clearly/],
  ['B2: the continue button mark is not looked at', { beat: rep(REAL.beat, "if (G.__v292DfixSCENE1Kind !== 'cont') { note('not-button'); return null; }", '') }, /typed into the box|"regenerate" of a continue turn is byte-identical$/],
  ['B3 as before: every input that begins with the continue sentence is counted', { beat: rep(REAL.beat, "String(t.inputType || '').toUpperCase() === 'STORY' && String(t.playerText == null ? '' : t.playerText).replace(/^\\s+|\\s+$/g, '') === CONT_TEXT;", "/^続きを自然に進めてください/.test(String(t.playerText || '').replace(/^\\s+/, ''));") }, /B3: ordinary DO/],
  ['B3 as before: the count is capped at 5,000', { beat: rep(REAL.beat, 'var seed = hash(storyId(key)), beats = []; for (var i = 0; i <= n; i++)', 'var seed = hash(storyId(key)), beats = []; n = Math.min(n, 5000); for (var i = 0; i <= n; i++)') }, /beyond 5,000/],
  ['B3: the input type of past turns is not looked at', { beat: rep(REAL.beat, "String(t.inputType || '').toUpperCase() === 'STORY' && ", '') }, /B3: ordinary DO/],
  ['the memo also on ordinary input', { beat: rep(rep(REAL.beat, "if (!info || info.kind !== 'CONT') { note('not-cont'); return null; }", ''), "if (G.__v292DfixSCENE1Kind !== 'cont') { note('not-button'); return null; }", '') }, /ordinary input \(DO\)/],
  ['the memo also on a carried rewrite', { beat: rep(REAL.beat, "if ((rwx && rwx.length) || info.rw) { note('rewrite'); return null; }", '') }, /carried rewrite .* is byte-identical/],
  ['the story list is ignored', { beat: rep(REAL.beat, LIST, 'return true; }') }, /not in the list/],
  ['a story id is matched by its beginning', { beat: rep(REAL.beat, LIST, 'return L.some(function(x){ return storyId(k).indexOf(x) === 0; }); }') }, /only starts like a listed one/],
  ['a story id is matched anywhere in the list text', { beat: rep(REAL.beat, LIST, 'return v.indexOf(storyId(k)) >= 0; }') }, /only starts like a listed one|joined by anything/],
  ['the kill only works with the value 1', { beat: rep(REAL.beat, "if (ls('v292DfixBEAT1Off') !== null) return false;", "if (ls('v292DfixBEAT1Off') === '1') return false;") }, /the kill wins over the trial key, whatever is written in it \(" 1"\)/],
  ['the kill is gone', { beat: rep(REAL.beat, "if (ls('v292DfixBEAT1Off') !== null) return false;", '') }, /the kill wins/],
  ['the trial key is not needed', { beat: rep(REAL.beat, "return ls('v292DfixBEAT1On') === '1' && owner() && inQa();", 'return owner() && inQa();') }, /without the trial key/],
  ['the trial key is read loosely', { beat: rep(REAL.beat, "return ls('v292DfixBEAT1On') === '1' && owner() && inQa();", "return String(ls('v292DfixBEAT1On') || '').trim() == 1 && owner() && inQa();") }, /not exactly 1/],
  ['the address bar is not compared', { beat: rep(REAL.beat, 'if (!k || !storyId(k) || !urlOk(k)) return false;', 'if (!k || !storyId(k)) return false;') }, /address bar/],
  ['EVMEM1 is not looked at', { beat: rep(REAL.beat, "if (evmemOn()) { note('evmem1'); return null; }", '') }, /EVMEM1 \(the event memory trial\) is on/],
  ['the shape of the request is not checked', { beat: rep(REAL.beat, " || String(ms[0].content.split('\\n')[1] || '').indexOf(A2_LINE) !== 0", '') }, /old-style body/],
  ['one letter of the memo changed', { beat: rep(REAL.beat, '今回は世界か人物の側が一つ動く番。', '今回は世界か人物の側がひとつ動く番。') }, /letter for letter/],
  ['a type removed', { beat: rep(REAL.beat, "    { k: 'arrive', label: '来訪・登場', gloss: '誰か、または何かがこの場に来る・姿を見せる' },\n", '') }, /letter for letter/],
  ['the type is picked from the clock, not from the story', { beat: rep(REAL.beat, 'var seed = hash(storyId(key)), beats = [];', 'var seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0, beats = [];') }, /after a reload|types of the 12-13 choice/],
  ['the memo is put in front of the user message', { beat: rep(REAL.beat, "ms[1].content = u + '\\n\\n' + memo;", "ms[1].content = memo + '\\n\\n' + u;") }, /at the very end/],
  ['the memo is put into the system message', { beat: rep(REAL.beat, "ms[1].content = u + '\\n\\n' + memo;", "ms[0].content += '\\n\\n' + memo;") }, /system message is unchanged/],
  ['BEAT1 writes the type to localStorage', { beat: rep(REAL.beat, ADD, ADD + " G.localStorage.setItem('v292DfixBEAT1Last', t.k);") }, /nothing is written/],
  ['BEAT1 marks the turn', { beat: rep(REAL.beat, ADD, ADD + ' turns[turns.length - 1].beat = t.k;') }, /story \(turns, scene\) is not changed/],
  ['A2SEND1 does not call BEAT1', { a2: rep(REAL.a2, HOOK, '') }, /plus the memo, once/],
  ['A2SEND1 calls BEAT1 twice and the guard is gone', { a2: rep(REAL.a2, HOOK, HOOK + ' ' + HOOK), beat: rep(REAL.beat, "if (u.slice(-memo.length) === memo || u.slice(u.lastIndexOf('\\n\\n') + 2).indexOf(HEAD) === 0) { note('already'); return null; }", '') }, /exactly once|plus the memo, once/],
  ['A2SEND1 lets a BEAT1 failure stop the request', { a2: rep(REAL.a2, HOOK + ' } catch(_bt){}', HOOK + ' } catch(_bt){ throw _bt; }') }, /if BEAT1 fails/] ];
let caught = 0; const missed = [];
for (const [name, patch, re] of BROKEN) { let r; try { r = await suite({ ...REAL, ...patch }); } catch (e) { r = [{ name: 'threw: ' + e.message, ok: false }]; } const f = r.filter(x => !x.ok); if (f.some(x => re.test(x.name) || /^threw/.test(x.name) || / \(threw /.test(x.name))) caught++; else missed.push(name + ' -> ' + (f.map(x => x.name.slice(0, 40)).join(' | ') || 'nothing failed')); }
{ const twice = { ...REAL, a2: rep(REAL.a2, HOOK, HOOK + ' ' + HOOK) }; let ok = false; try { const r = await world(twice).cont(), b = await world(REAL, { noBeat: true }).cont(); ok = cnt(r.user, HEAD) === 1 && r.user === b.user + '\n\n' + MEMO[seqOf(ID, 1)[0]]; } catch (e) {} if (!ok) missed.push('with the guard in place, a second call must not add a second memo'); }
for (const m of missed) console.log('FAIL BROKEN not caught: ' + m);
const bad = fails.length + missed.length;
console.log(bad ? `NG beat1: ${fails.length} of ${real.length} checks failed, ${missed.length} broken copies not caught` : `OK beat1: ${real.length} checks, ${caught} of ${BROKEN.length} broken copies caught, guard against a second memo holds`);
process.exit(bad ? 1 : 0);
