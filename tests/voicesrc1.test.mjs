// VOICESRC1 (2026-12-22, GPT #COWORK-3198 L5-1, #COWORK-3205 U1/U2): fix377 learns a first-person word and picks the voice sample only from lines whose
// speaker is confirmed: a hand correction whose latest target is the current label; a <say who> tag of the recorder / narrator that still names that person
// (same string, or names that resolve to one registered person) and is still in the text; the player's SAY input on the hero's card; a react voice.
// Guessed speakers (fix464 promotion, bare-quote inference, harvest, a label changed afterwards, no provenance record) are left out.
// fix464: only a narrator reply writes the promotion log that fix616 reads; replies to other requests and late narrator replies do not touch it.
// kill v292DfixVOICESRC1Off='1' = both as before. Stored voices are never rewritten. Runs the real files in a sandbox, made-up text, no network.
// Two groups: SPEC = new behaviour (red on the version before); KEEP = what must stay as it was (green on both).  usage: node tests/voicesrc1.test.mjs [site_dir]
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const site = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..')), src = f => fs.readFileSync(path.join(site, f), 'utf8');
const F377 = src('v292Dfix377-voice-anchor.js'), F462 = src('v292Dfix462-bare-speaker.js'), F464 = src('v292Dfix464-say-promote.js'), F606 = src('v292Dfix606-speaker-provenance.js');
let bad = 0, n = 0; const A = (ok, m, d) => { n++; if (!ok) { bad++; console.log('FAIL ' + m + (d === undefined ? '' : ' | ' + JSON.stringify(d).slice(0, 240))); } };
const KILL = { v292DfixVOICESRC1Off: '1' }, CAST = [['蓮', '男性'], ['美羽', '女性'], ['拓真', '男性']];
const M = (kind, o = {}) => ({ sourceKind: kind, promotedBy: null, sourceWhoRaw: null, tagMappingConfidence: 'none', speakerRevision: 0, ...o });
const TAG = who => M('say-tag', { sourceWhoRaw: who, tagMappingConfidence: 'exact' }), PROM = who => M('say-tag-promoted', { promotedBy: 'fix464', sourceWhoRaw: who, tagMappingConfidence: 'exact' });
// a turn: cards [who, say, extra]; the stored text gets a <say who> tag for every card whose record names a tag (as the real turns have)
const turn = (cards, meta, extra = {}) => ({ inputType: 'DO', playerText: 'x', narrative: cards.map(c => '「' + c[1] + '」').join('\n'), plan: { narrative: cards.map((c, j) => meta && meta[j] && meta[j].sourceWhoRaw ? `<say who="${meta[j].sourceWhoRaw}">${c[1]}</say>` : '「' + c[1] + '」') },
  _convSays: cards.map(c => ({ who: c[0], say: c[1], ...(c[2] || {}) })), ...(meta ? { _convSayMeta: meta } : {}), ...extra });
function world(turns, { ls = {}, voice = {}, alias = null, pad = 3, cast = CAST, f606 = true, before = null } = {}) {
  const L = new Map(Object.entries(ls)), saves = [], P = cast.map(([name, gender]) => ({ name, gender, ...(voice[name] ? { voice: voice[name] } : {}) }));
  const S = { cast: { hero: P[0], npcs: P.slice(1) }, turns: turns.concat(Array.from({ length: pad }, () => turn([], []))), save() { saves.push(1); } };
  const w = { console: { log() {}, warn() {} }, S, Response, document: { hidden: false, getElementById: () => null, querySelectorAll: () => [] }, setTimeout() {}, setInterval() {}, clearInterval() {}, localStorage: { getItem: k => L.has(k) ? L.get(k) : null, setItem: (k, v) => L.set(k, String(v)) } };
  if (alias) w.__v292AliasFix = x => alias[x] || x; w.window = w; vm.createContext(w); vm.runInContext(F462, w); if (f606) vm.runInContext(F606, w); if (before) before(w); vm.runInContext(F377, w);
  const X = w.__v292Dfix377x; X.learn(); return { w, X, S, saves, v: name => P.find(p => p.name === name).voice || null, block: () => X.block(), n: (name, fp) => (X.fpCounts(name) || {})[fp] || 0 };
}
const Q1 = '俺が持つよ、その箱', Q2 = '俺も一緒に行くから', W1 = '私が先に行くね', W2 = '私も手伝うから', two = (who, m1, m2, x, a = Q1, b = Q2) => [turn([[who, a]], m1 === undefined ? undefined : [m1], x), turn([[who, b]], m2 === undefined ? undefined : [m2], x)];
const no = (name, turns, who, fp, opt) => { const w = world(turns, opt); A(w.v(who) === null && w.n(who, fp) === 0 && w.saves.length === 0, 'SPEC: ' + name + ': not learned', [w.v(who), w.n(who, fp)]); A(!new RegExp(who + '(\\(主人公\\))?=一人称「' + fp + '」').test(w.block()), 'SPEC: ' + name + ': does not reach the voice lines of the request', w.block()); return w; };
const yes = (name, turns, who, fp, opt) => { const w = world(turns, opt), k = world(turns, { ...(opt || {}), ls: KILL }); A(w.v(who) && w.v(who).fp === fp && w.v(who).auto === 1 && w.saves.length === 1, 'KEEP: ' + name + ': learned', w.v(who)); A(w.block() === k.block() && /例:「/.test(w.block()), 'KEEP: ' + name + ': the voice lines are the same as with the kill', [w.block(), k.block()]); };

// ---- SPEC: a guessed speaker teaches nothing and gives no sample; with the kill it does, as before ----
for (const [name, mk] of [['a fix464 promotion', () => PROM('拓真')], ['a bare-quote inference', () => M('bare-inferred')], ['a harvest', () => M('harvest')], ['a card not found in the text', () => M('unmatched')],
  ['a tag that named someone else', () => M('say-tag-renamed', { sourceWhoRaw: '蓮', tagMappingConfidence: 'exact' })], ['a tag whose speaker was changed afterwards', () => ({ ...TAG('拓真'), speakerRevision: 1 })],
  ['an inferred card that carries stray tag fields', () => M('bare-inferred', { sourceWhoRaw: '拓真', tagMappingConfidence: 'exact' })], ['a tag matched ambiguously', () => ({ ...TAG('拓真'), tagMappingConfidence: 'ambiguous' })],
  ['a tag matched only as a part of a longer line', () => ({ ...TAG('拓真'), tagMappingConfidence: 'contains' })], ['a tag whose record names another person', () => TAG('蓮')]]) {
  no(name, two('拓真', mk(), mk()), '拓真', '俺'); const k = world(two('拓真', mk(), mk()), { ls: KILL });
  A(k.v('拓真') && k.v('拓真').fp === '俺' && k.block().includes('拓真=一人称「俺」 例:「' + Q2 + '」'), 'KEEP: kill: ' + name + ' is learned as before', [k.v('拓真'), k.block()]);
}
no('lines without a provenance record', two('拓真', undefined, undefined), '拓真', '俺');
no('a record that does not line up with the cards', [turn([['拓真', Q1], ['拓真', Q2]], [TAG('拓真')])], '拓真', '俺');
{ const w = world([turn([['拓真', Q1]], [TAG('拓真')]), turn([['拓真', Q2]], [PROM('拓真')])]); A(w.v('拓真') === null && w.n('拓真', '俺') === 1, 'SPEC: one confirmed and one guessed line are not enough (2 confirmed are needed)', w.n('拓真', '俺')); }
// the record says "tag", but the stored text does not back it (a record that slid onto another card, or was rebuilt)
{ const t = two('拓真', TAG('拓真'), TAG('拓真')); t.forEach(x => { x.plan.narrative = x.plan.narrative.map(l => l.replace('who="拓真"', 'who="蓮"')); }); no('a record whose tag in the stored text names another person', t, '拓真', '俺'); }
{ const t = two('拓真', TAG('拓真'), TAG('拓真')); t.forEach(x => { x.plan.narrative = x.narrative.split('\n'); }); no('a record whose tag is no longer in the stored text', t, '拓真', '俺'); }
{ const t = two('拓真', TAG('拓真'), TAG('拓真')); t.forEach(x => { x.plan.narrative.push(x.plan.narrative[0].replace('who="拓真"', 'who="蓮"')); }); no('a line tagged twice in the text with two speakers', t, '拓真', '俺'); }
{ const t = two('拓真', TAG('拓真'), TAG('拓真')), w = world(t, { f606: false }); A(w.v('拓真') && w.v('拓真').fp === '俺', 'KEEP: when the text cannot be read (fix606 absent) the record alone decides', w.v('拓真')); }

// ---- M1 (#3205): names are the same person only as the same string, or when both resolve to one registered person ----
no('M1: 美羽 and 美羽子 are two registered people', two('美羽', TAG('美羽子'), TAG('美羽子'), {}, W1, W2), '美羽', '私', { cast: [['蓮', '男性'], ['美羽', '女性'], ['美羽子', '女性']] });
no('M1: 美羽子 and 美羽 (the other way round)', two('美羽子', TAG('美羽'), TAG('美羽'), {}, W1, W2), '美羽子', '私', { cast: [['蓮', '男性'], ['美羽', '女性'], ['美羽子', '女性']] });
no('M1: 田中 and 田中太郎 are two registered people', two('田中', TAG('田中太郎'), TAG('田中太郎')), '田中', '俺', { cast: [['蓮', '男性'], ['田中', '男性'], ['田中太郎', '男性']] });
no('M1: an unregistered 田中 is not taken for the registered 田中太郎', two('田中太郎', TAG('田中'), TAG('田中')), '田中太郎', '俺', { cast: [['蓮', '男性'], ['田中太郎', '男性']] });
no('M1: a given name shared by two registered people', two('白石澪', TAG('澪'), TAG('澪'), {}, W1, W2), '白石澪', '私', { cast: [['蓮', '男性'], ['白石澪', '女性'], ['黒木澪', '女性']] });
yes('a given name that only one registered person has (澪 → 白石澪)', two('白石澪', M('say-tag-renamed', { sourceWhoRaw: '澪', tagMappingConfidence: 'exact' }), M('say-tag-renamed', { sourceWhoRaw: '澪', tagMappingConfidence: 'exact' }), {}, W1, W2), '白石澪', '私', { cast: [['蓮', '男性'], ['白石澪', '女性'], ['拓真', '男性']] });
yes('a part of a spaced name (杏子 → 氷川 杏子)', two('氷川 杏子', M('say-tag-renamed', { sourceWhoRaw: '杏子', tagMappingConfidence: 'exact' }), TAG('氷川 杏子'), {}, W1, W2), '氷川 杏子', '私', { cast: [['蓮', '男性'], ['氷川 杏子', '女性']] });
yes('a nickname folded into the registered name by the alias table', [turn([['タク', Q1]], [TAG('タク')]), turn([['拓真', Q2]], [TAG('拓真')])], '拓真', '俺', { alias: { タク: '拓真' } });
no('M1: the same, when the stored text cannot be read (the record alone must not let 美羽子 pass as 美羽)', two('美羽', TAG('美羽子'), TAG('美羽子'), {}, W1, W2), '美羽', '私', { cast: [['蓮', '男性'], ['美羽', '女性'], ['美羽子', '女性']], f606: false });
no('M1: a registered name that the alias table also folds into another registered person is not resolved', [turn([['拓真', Q1]], [M('say-tag-renamed', { sourceWhoRaw: 'タク', tagMappingConfidence: 'exact' })]), turn([['拓真', Q2]], [M('say-tag-renamed', { sourceWhoRaw: 'タク', tagMappingConfidence: 'exact' })])], '拓真', '俺', { cast: [['蓮', '男性'], ['タク', '男性'], ['拓真', '男性']], alias: { タク: '拓真' } });

// ---- M2 (#3205): a hand correction counts only when it is in effect and its latest target is the current label ----
const MAN = to => M('manual', { manual: { to, from: 'x', ts: 1 }, speakerRevision: 1 });
no('M2: the record says "corrected to 美羽" but the label is 拓真', two('拓真', MAN('美羽'), MAN('美羽')), '拓真', '俺');
no('M2: the ledger says 美羽, the label and its tag say 拓真', [turn([['拓真', Q1, { _sid: 's1' }]], [TAG('拓真')], { _sflCorrections: [{ sid: 's1', to: '美羽', eff: true, ts: 5 }] }), turn([['拓真', Q2, { _sid: 's2' }]], [TAG('拓真')], { _sflCorrections: [{ sid: 's2', to: '美羽', eff: true, ts: 5 }] })], '拓真', '俺');
no('M2: corrected to 拓真 first and to 美羽 later, the label is 拓真', [turn([['拓真', Q1, { _sid: 's1' }]], [MAN('拓真')], { _sflCorrections: [{ sid: 's1', to: '拓真', eff: true, ts: 1 }, { sid: 's1', to: '美羽', eff: true, ts: 2 }] }), turn([['拓真', Q2, { _sid: 's2' }]], [MAN('拓真')], { _sflCorrections: [{ sid: 's2', to: '美羽', eff: true, ts: 2 }, { sid: 's2', to: '拓真', eff: true, ts: 1 }] })], '拓真', '俺');
no('M2: a correction that was withdrawn', [turn([['蓮', Q1, { _sid: 's1' }]], [MAN('蓮')], { _sflCorrections: [{ sid: 's1', to: '蓮', eff: false }] }), turn([['蓮', Q2, { _sid: 's2' }]], [PROM('拓真')], { _sflCorrections: [{ sid: 's2', to: '蓮', eff: false }] })], '蓮', '俺');
no('M2: a record marked "manual" with no target', two('拓真', M('manual'), M('manual')), '拓真', '俺');
yes('a hand correction (ledger of SFL1, card first guessed)', [turn([['蓮', Q1, { _sid: 's1' }]], [PROM('拓真')], { _sflCorrections: [{ sid: 's1', to: '蓮', eff: true }] }), turn([['蓮', Q2, { _sid: 's2' }]], undefined, { _sflCorrections: [{ sid: 's2', to: '蓮', eff: true }] })], '蓮', '俺');
yes('a hand correction (record and ledger)', [turn([['蓮', Q1, { _sid: 's1' }]], [MAN('蓮')], { _sflCorrections: [{ sid: 's1', to: '蓮', eff: true, ts: 3 }] }), turn([['蓮', Q2, { _sid: 's2' }]], [MAN('蓮')], { _sflCorrections: [{ sid: 's2', to: '拓真', eff: true, ts: 1 }, { sid: 's2', to: '蓮', eff: true, ts: 2 }] })], '蓮', '俺');
yes('a hand correction (record only, no ledger id)', two('蓮', MAN('蓮'), MAN('蓮')), '蓮', '俺');
yes('a withdrawn correction on a line whose tag still names the speaker', [turn([['蓮', Q1, { _sid: 's1' }]], [TAG('蓮')], { _sflCorrections: [{ sid: 's1', to: '拓真', eff: false }] }), turn([['蓮', Q2]], [TAG('蓮')])], '蓮', '俺');

// ---- M3 (#3205): "the player's SAY input" counts only on the hero's own card, in a SAY turn, with the typed words ----
const HU = M('hero-utterance'), say = t => ({ inputType: 'SAY', playerText: '「' + t + '」' });
no('M3: a "SAY input" record on a card labelled 拓真', [turn([['拓真', Q1]], [HU], say(Q1)), turn([['拓真', Q2]], [HU], say(Q2))], '拓真', '俺');
no('M3: a "SAY input" record in a turn that was not SAY', two('蓮', HU, HU, { inputType: 'DO', playerText: Q1 }), '蓮', '俺');
no('M3: a "SAY input" record whose words are not the typed words', [turn([['蓮', Q1]], [HU], say('ありがとう')), turn([['蓮', Q2]], [HU], say('また明日'))], '蓮', '俺');
yes('the player\'s SAY input on the hero\'s card', [turn([['蓮', Q1]], [HU], say(Q1)), turn([['蓮', Q2]], [HU], say(Q2))], '蓮', '俺');
no('a "react voice" record on a card without the react mark', two('拓真', M('react-voice'), M('react-voice')), '拓真', '俺');
yes('a react voice', [turn([['拓真', Q1, { _rv: 1 }]], [M('react-voice')]), turn([['拓真', Q2, { _rv: 1 }]], [M('react-voice')])], '拓真', '俺');

// ---- M4 (#3208): a registered name is not folded into another registered person by the alias table when the line is learned ----
{ const cast = [['蓮', '男性'], ['タク', '男性'], ['拓真', '男性']], alias = { タク: '拓真' }, t = () => two('タク', TAG('タク'), TAG('タク')), w = world(t(), { cast, alias }), k = world(t(), { cast, alias, ls: KILL });
  A(w.v('拓真') === null && w.n('拓真', '俺') === 0 && !/拓真=一人称「俺」/.test(w.block()), 'SPEC (M4): lines of the registered タク are not learned as 拓真\'s (learning, sample and stored value)', [w.v('拓真'), w.block()]);
  A(w.v('タク') && w.v('タク').fp === '俺' && w.block().includes('タク=一人称「俺」 例:「' + Q2 + '」') && w.saves.length === 1, 'SPEC (M4): they are learned as タク\'s own', [w.v('タク'), w.block()]);
  A(k.v('拓真') && k.v('拓真').fp === '俺', 'KEEP: kill: the alias table folds them into 拓真 as before', k.v('拓真')); }
// ---- M5 (#3208): the SAY input confirms a line only when the whole line is the typed text (or the first quoted part of it) ----
no('M5: typed "い", card "俺はいいよ"', [turn([['蓮', '俺はいいよ']], [HU], say('い')), turn([['蓮', '俺はいいから']], [HU], say('い'))], '蓮', '俺');
no('M5: the card is only a part of the typed text', [turn([['蓮', '俺が持つ']], [HU], say('俺が持つよ、その箱')), turn([['蓮', '俺も一緒']], [HU], say('俺も一緒に行くから'))], '蓮', '俺');
yes('the typed text has words around the quoted line', [turn([['蓮', Q1]], [HU], { inputType: 'SAY', playerText: '箱を指して「' + Q1 + '」と言う' }), turn([['蓮', Q2]], [HU], { inputType: 'SAY', playerText: Q2 + '。' })], '蓮', '俺');
// ---- M6 (#3208): what is learned is the line that was checked (say / who), not another field of the card ----
{ const t = () => [turn([['拓真', 'うん、わかった', { text: Q1 }]], [TAG('拓真')]), turn([['拓真', 'そうだね、行こう', { text: Q2 }]], [TAG('拓真')])], w = world(t()), k = world(t(), { ls: KILL });
  A(w.v('拓真') === null && w.n('拓真', '俺') === 0 && w.saves.length === 0 && !/拓真=一人称「俺」/.test(w.block()), 'SPEC (M6): a different "text" field on a checked card is not what is learned (learning, sample and stored value)', [w.v('拓真'), w.n('拓真', '俺')]);
  A(k.v('拓真') && k.v('拓真').fp === '俺', 'KEEP: kill: the "text" field is read first, as before'); }
{ const t = () => [turn([['拓真', Q1, { name: '蓮' }]], [TAG('拓真')]), turn([['拓真', Q2, { name: '蓮' }]], [TAG('拓真')])], w = world(t()); A(w.v('拓真') && w.v('拓真').fp === '俺' && w.v('蓮') === null, 'KEEP: the label that was checked (who) is the one that learns', [w.v('拓真'), w.v('蓮')]); }
{ const t = two('拓真', TAG('拓真'), TAG('拓真')); t.forEach(x => { x.convSays = x._convSays; delete x._convSays; }); no('M6: cards kept only in the old "convSays" field (nothing was checked)', t, '拓真', '俺'); }
no('M6: a card with no "say" (only a "text" field)', [turn([['拓真', '', { text: Q1 }]], [TAG('拓真')]), turn([['拓真', '', { text: Q2 }]], [TAG('拓真')])], '拓真', '俺');

// ---- KEEP: confirmed speakers are learned as before; stored voices are not touched ----
yes('a <say who> tag (recorder or narrator)', two('蓮', TAG('蓮'), TAG('蓮')), '蓮', '俺');
yes('a tag matched after dropping punctuation', two('蓮', { ...TAG('蓮'), tagMappingConfidence: 'normalized' }, TAG('蓮')), '蓮', '俺');
{ const mk = ls => world(two('拓真', PROM('拓真'), PROM('拓真')), { ls, voice: { 拓真: { fp: '俺', auto: 1 } } }), w = mk({}), k = mk(KILL);
  A(JSON.stringify(w.v('拓真')) === '{"fp":"俺","auto":1}' && w.saves.length === 0, 'KEEP: a stored first-person word is not rewritten or removed', w.v('拓真'));
  A(w.block().includes('拓真=一人称「俺」 例:「俺は…」') && !w.block().includes(Q1) && !w.block().includes(Q2), 'SPEC: with a stored word, a guessed line is not used as the sample (the neutral sample is used)', w.block());
  A(k.block().includes('例:「' + Q2 + '」'), 'KEEP: kill: the sample is chosen as before'); }
{ const w = world([turn([['拓真', Q1]], [PROM('拓真')]), turn([['拓真', '俺は校門っす']], [TAG('拓真')])], { voice: { 拓真: { fp: '俺', auto: 1 } } }); A(w.block().includes('拓真=一人称「俺」 例:「俺は校門っす」'), 'SPEC: the sample comes from the confirmed line, not from the guessed one', w.block()); }
{ const t = two('美羽', TAG('美羽'), TAG('美羽')), w = world(t), k = world(t, { ls: KILL }); A(w.v('美羽') === null && k.v('美羽') === null, 'KEEP: a first-person word that does not fit the registered gender is not learned'); }
{ const w = world(two('蓮', TAG('蓮'), TAG('蓮')), { voice: { 蓮: { raw: '僕・丁寧', manual: 1 } } }); A(w.v('蓮').raw === '僕・丁寧' && w.block().includes('蓮(主人公)=僕・丁寧'), 'KEEP: a voice typed by the player wins and is not touched', w.block()); }
{ const w = world([]), k = world([], { ls: KILL }); A(w.block() === k.block() && w.block().includes('【口調】'), 'KEEP: a story with no lines: the voice block is the same'); }

// ---- fix464 (#3205 U1): only a narrator reply writes the promotion log; it stays bound to its turn ----
function f464(ls, turns = 3) {
  const L = new Map(Object.entries(ls)), S = { cast: { hero: { name: '蓮' }, npcs: [{ name: '美羽' }, { name: '拓真' }] }, turns: Array.from({ length: turns }, () => ({})) }, pend = [];
  const w = { console: { log() {}, warn() {} }, S, Response, document: { hidden: true, querySelectorAll: () => [] }, setTimeout() {}, setInterval() {}, localStorage: { getItem: k => L.has(k) ? L.get(k) : null }, fetch: () => new Promise(r => pend.push(r)) };
  w.window = w; vm.createContext(w); vm.runInContext(F462, w); vm.runInContext(F464, w);
  const send = sys => { const p = w.fetch('https://x.workers.dev/api', { method: 'POST', body: JSON.stringify({ messages: [{ role: 'system', content: sys }, { role: 'user', content: 'u ＜あなたの役割＞ は本文の依頼の印' }] }) }), k = pend.length - 1; return { answer: async c => { pend[k](new Response(JSON.stringify({ choices: [{ message: { content: c } }] }), { status: 200 })); return (await (await p).json()).choices[0].message.content; } }; };
  return { w, S, send, call: (sys, c) => send(sys).answer(c), F: w.__v292Dfix464, last: () => w.__v292Dfix464.stats().last };
}
const STORY = '＜あなたの役割＞\n物語を書く', LONGQ = 'ここから先は足元が悪いから、ゆっくり歩いて。急がなくていいよ', BODY = '「' + LONGQ + '」\n美羽が振り返って言った。', BODY2 = '「行こう、もう時間だ」\n拓真が短く言った。', OTHER = 'あなたは発話帰属の判定器です。', NONE = '窓の外は暗い。誰も何も言わなかった。';
{ const x = f464({}), k = f464(KILL), ox = await x.call(STORY, BODY), ok = await k.call(STORY, BODY);
  A(ox === ok && ox.includes('<say who="美羽">' + LONGQ + '</say>'), 'KEEP: a bare line with a strong clue is promoted, and the reply text is the same as with the kill', ox);
  A(k.last().length === 1 && k.last()[0].say === LONGQ.slice(0, 14) && k.last()[0].who === '美羽', 'KEEP: kill: the log holds the first 14 characters, as before', k.last());
  A(x.last().length === 1 && x.last()[0].say === LONGQ && x.last()[0].who === '美羽' && x.last()[0].score >= 4, 'SPEC: the log holds the line itself (up to 80 characters), so fix616 matches the promoted card and no other', x.last());
  await x.call(OTHER, '[]'); await k.call(OTHER, '[]');
  A(x.last().length === 1 && x.last()[0].who === '美羽', 'SPEC: a reply to another request does not erase the narrator\'s log', x.last()); A(k.last().length === 0, 'KEEP: kill: it is erased as before', k.last());
  const o2 = await x.call(OTHER, BODY2), k2 = await k.call(OTHER, BODY2);
  A(o2 === k2 && o2.includes('<say who="拓真">'), 'KEEP: a bare line in another reply is still promoted in that reply');
  A(x.last().length === 1 && x.last()[0].who === '美羽' && (x.F.stats().lastOther || []).length === 1 && x.F.stats().lastOther[0].who === '拓真', 'SPEC: a promotion in another reply does not overwrite the narrator\'s log (it is kept apart)', [x.last(), x.F.stats().lastOther]);
  A(k.last().length === 1 && k.last()[0].who === '拓真', 'KEEP: kill: it overwrites as before', k.last());
  const pa = (f, q) => typeof f.promotedAs === 'function' ? JSON.stringify(f.promotedAs(q)) : 'none';
  A(pa(x.F, '「' + LONGQ + '」') === '["美羽"]' && pa(x.F, '別の台詞') === '[]' && pa(k.F, LONGQ) === '[]', 'SPEC: promotedAs() names who a line was promoted to by a narrator reply in this page (nothing with the kill)');
  A(pa(x.F, '行こう、もう時間だ') === '[]', 'SPEC (M7): a promotion in a reply to another request is not remembered for promotedAs()', pa(x.F, '行こう、もう時間だ'));
  await x.call(STORY, NONE); A(x.last().length === 0, 'SPEC: the next narrator reply without a promotion empties the log', x.last());
  await x.call(STORY, BODY); await x.call(STORY, '[]'); A(x.last().length === 0, 'SPEC: a narrator reply with nothing to promote empties the log too'); }
// a late reply: narrator request A is sent, then B; B is answered first, A arrives afterwards
for (const [ls, name] of [[{}, 'SPEC'], [KILL, 'KEEP: kill']]) { const x = f464(ls), a = x.send(STORY), b = x.send(STORY); await b.answer(BODY2); const oa = await a.answer(BODY);
  A(oa.includes('<say who="美羽">'), 'KEEP: the late reply itself is still promoted');
  if (name === 'SPEC') A(x.last().length === 1 && x.last()[0].who === '拓真' && x.F.stats().lateDrop === 1, 'SPEC: a narrator reply that arrives after a newer one does not replace the newer log', x.last()); else A(x.last().length === 1 && x.last()[0].who === '美羽', 'KEEP: kill: the late reply replaces it as before', x.last()); }
// the log belongs to the turn that the reply becomes: usable while that turn is the newest, not after another turn was added
{ const x = f464({}, 3); await x.call(STORY, BODY); x.S.turns.push({}); A(x.last().length === 1, 'KEEP: the log is there when the reply\'s turn is added'); x.S.turns.push({}); A(x.last().length === 0, 'SPEC: after one more turn the log is no longer offered', x.last());
  const k = f464(KILL, 3); await k.call(STORY, BODY); k.S.turns.push({}); k.S.turns.push({}); A(k.last().length === 1, 'KEEP: kill: the log stays, as before'); }
// a request that only mentions the marker in the user text is not a narrator request
{ const x = f464({}); await x.call(STORY, BODY); await x.call('あなたは記録係です。', NONE); A(x.last().length === 1, 'SPEC: a request whose system text is not the narrator\'s does not touch the log, even if the marker appears elsewhere in it', x.last()); }
// a narrator reply in a story where nothing can be promoted (one registered name) still ends the previous log
{ const x = f464({}); await x.call(STORY, BODY); x.S.cast.npcs = []; await x.call(STORY, BODY2); A(x.last().length === 0, 'SPEC: a narrator reply that cannot be promoted at all still empties the log', x.last()); }
// fix377 and fix464 together: a line promoted in this page is not confirmed even if its record was rebuilt later without the promotion mark
{ const before = w => { vm.runInContext(F464, w); }, t = two('拓真', TAG('拓真'), TAG('拓真')), w0 = world(t, { before });
  A(w0.v('拓真') && w0.v('拓真').fp === '俺', 'KEEP: with fix464 loaded and nothing promoted, tagged lines are learned');
  const before2 = w => { w.fetch = async () => new Response(JSON.stringify({ choices: [{ message: { content: '「' + Q1 + '」\n拓真が荷物を受け取りながら言った。' } }] }), { status: 200 }); vm.runInContext(F464, w); };
  const w1 = world([], { before: before2, pad: 0 }); await w1.w.fetch('https://x.workers.dev/api', { method: 'POST', body: JSON.stringify({ messages: [{ role: 'system', content: STORY }] }) });
  w1.S.turns.push(...two('拓真', TAG('拓真'), TAG('拓真')), turn([], []), turn([], []), turn([], []));
  A(w1.n('拓真', '俺') === 1 && typeof w1.X.confirmedSay === 'function' && w1.X.confirmedSay(w1.S.turns[0], 0) === false && w1.X.confirmedSay(w1.S.turns[1], 0) === true, 'SPEC: a line promoted in this page is not confirmed even when its record says "tag"', w1.n('拓真', '俺')); }
// ---- M7 (#3208): promotedAs() remembers only the promotions of the narrator reply that was recorded, for the turn that reply becomes ----
{ const mkW = () => { let next = null; const before = w => { w.fetch = async () => new Response(JSON.stringify({ choices: [{ message: { content: next } }] }), { status: 200 }); vm.runInContext(F464, w); }; const W0 = world([], { before, pad: 0 });
    W0.ask = async (sys, c) => { next = c; await W0.w.fetch('https://x.workers.dev/api', { method: 'POST', body: JSON.stringify({ messages: [{ role: 'system', content: sys }] }) }); }; return W0; };
  const P1 = '「' + Q1 + '」\n拓真が荷物を受け取りながら言った。', P2 = '「' + Q2 + '」\n拓真が笑って言った。';
  // (a) a reply to another request promotes the same two lines; later the narrator really tags them
  const a = mkW(); await a.ask(OTHER, P1); await a.ask(OTHER, P2); a.S.turns.push(...two('拓真', TAG('拓真'), TAG('拓真')), turn([], []), turn([], []), turn([], []));
  A(a.n('拓真', '俺') === 2 && (a.X.learn(), a.v('拓真')) && a.v('拓真').fp === '俺', 'SPEC (M7): lines promoted only in a reply to another request do not block the narrator\'s own tags (learning and stored value)', [a.n('拓真', '俺'), a.v('拓真')]);
  // (b) the narrator promoted the line for turn 0; the same words, really tagged, in turn 2 are another line
  const b = mkW(); await b.ask(STORY, P1); b.S.turns.push(turn([['拓真', Q1]], [TAG('拓真')]), turn([], []), turn([['拓真', Q1]], [TAG('拓真')]), turn([['拓真', Q2]], [TAG('拓真')]), turn([], []), turn([], []), turn([], []));
  const cf = (t, j) => typeof b.X.confirmedSay === 'function' ? b.X.confirmedSay(t, j) : 'none', pA = (W0, q, i) => typeof W0.w.__v292Dfix464.promotedAs === 'function' ? W0.w.__v292Dfix464.promotedAs(q, i).length : -1;
  A(cf(b.S.turns[0], 0) === false && cf(b.S.turns[2], 0) === true && b.n('拓真', '俺') === 2, 'SPEC (M7): the promoted line of its own turn is left out; the same words tagged in another turn are counted', [cf(b.S.turns[0], 0), cf(b.S.turns[2], 0), b.n('拓真', '俺')]);
  A(pA(b, Q1, 0) === 1 && pA(b, Q1, 2) === 0, 'SPEC (M7): promotedAs() answers for the turn it is asked about');
  // (c) the turn is written again: the narrator answers a second time for the same turn number, now with the line tagged by itself
  const c = mkW(); await c.ask(STORY, P1); await c.ask(STORY, '<say who="拓真">' + Q1 + '</say>\n拓真が荷物を受け取った。'); { const t0 = turn([['拓真', Q1]], [TAG('拓真')]); t0.narrative += '\n拓真が荷物を受け取った。'; c.S.turns.push(t0, turn([['拓真', Q2]], [TAG('拓真')]), turn([], []), turn([], []), turn([], [])); }
  A(pA(c, Q1, 0) === 0 && c.n('拓真', '俺') === 2, 'SPEC (M7): a newer narrator reply for the same turn drops what the replaced reply had promoted', [pA(c, Q1, 0), c.n('拓真', '俺')]); }
// (e) the turn is asked twice (too short, a repeat, a broken reply) and the FIRST reply is the one that is kept: its promotions count, not the second one's
{ const A1 = '「' + LONGQ + '」\n美羽が振り返って言った。廊下の灯りが一つ消えた。', B1 = '「' + LONGQ + '」\n風の音だけがした。雨も降り始めている。';
  const mk = kept => { const x = f464({}, 0); return (async () => { await x.call(STORY, A1); await x.call(STORY, B1); await x.call(OTHER, '[]'); x.S.turns.push({ narrative: kept, plan: { narrative: kept.split('\n') } }); return x; })(); };
  const k1 = await mk(A1), k2 = await mk(B1), pa = (f, i) => typeof f.promotedAs === 'function' ? f.promotedAs(LONGQ, i).length : -1;
  A(k1.last().length === 1 && k1.last()[0].who === '美羽' && pa(k1.F, 0) === 1, 'SPEC (M8): the first of two replies is kept → fix616 and fix377 see its promotions', [k1.last(), pa(k1.F, 0)]);
  A(k2.last().length === 0 && pa(k2.F, 0) === 0, 'SPEC (M8): the second is kept → the first one\'s promotions are not used', [k2.last(), pa(k2.F, 0)]);
  // undone and written again: the turn count goes back, the new reply is the turn
  const u = f464({}, 0); await u.call(STORY, A1); u.S.turns.push({ narrative: A1 }); u.S.turns.pop(); await u.call(STORY, B1); u.S.turns.push({ narrative: B1 }); A(u.last().length === 0 && pa(u.F, 0) === 0, 'SPEC (M8): after an undo, the promotions of the undone reply are not used for the new turn', [u.last(), pa(u.F, 0)]); }
// (f) M8b (#3228): a short reply that was NOT kept must not win because all of its few words are in the turn
{ const TG = q => '<say who="拓真">' + q + '</say>', A1 = '「' + Q1 + '」\n拓真が荷物を受け取りながら言った。\n「ちょっと待って」', B1 = TG(Q1), B2 = TG(Q1) + '\n拓真は箱を床に下ろした。雨の音が強くなっている。', kept = '「' + Q1 + '」\n拓真が荷物を受け取りながら言った。';
  const mk = async (replies, text) => { const x = f464({}, 0); for (const r of replies) await x.call(STORY, r); await x.call(OTHER, '[]'); x.S.turns.push({ narrative: text, plan: { narrative: text.split('\n') } }); return { last: x.last(), pa: typeof x.F.promotedAs === 'function' ? x.F.promotedAs(Q1, 0) : 'none' }; }, has = r => r.last.filter(e => e.say === Q1 && e.who === '拓真').length === 1 && r.pa.length === 1 && r.pa[0] === '拓真', none = r => r.last.length === 0 && r.pa.length === 0;
  let r = await mk([A1, B1], kept); A(has(r), 'SPEC (M8b): the first reply is kept and one of its lines was removed; the short second reply does not win', r);
  r = await mk([A1, A1, A1, B1, B1, B1], kept); A(has(r), 'SPEC (M8b): the same, with each reply asked three times (one record, not three)', r);
  r = await mk([B1, A1], kept); A(has(r), 'SPEC (M8b): the same, with the short reply first', r);
  r = await mk([A1, B2], '「' + Q1 + '」\n拓真は箱を床に下ろした。雨の音が強くなっている。'); A(none(r), 'SPEC (M8b): the second reply is kept: the first one\'s promotion is not used', r);
  r = await mk([A1, B2], '「' + Q1 + '」\n雨の音が強くなっている。'); A(none(r), 'SPEC (M8b): the second is kept and one of its sentences was removed: still decided', r);
  r = await mk([A1, B1], '「' + Q1 + '」'); A(has(r), 'SPEC (M8b): when the kept reply cannot be told, the guess is remembered (the safe side)', r); }
// (g) M9 (#3228): a promoted line longer than 80 characters is recognised on the card (normalise first, cut afterwards, on both sides)
{ const LQ = 'ねえ、' + '俺が持つよ、その箱。'.repeat(8) + '終わり', x = f464({}, 0); await x.call(STORY, '「' + LQ + '」\n拓真が荷物を受け取りながら言った。'); const pa = q => typeof x.F.promotedAs === 'function' ? x.F.promotedAs(q, 0).length : -1;
  A(LQ.length > 80 && pa(LQ) === 1 && pa('「' + LQ + '」') === 1, 'SPEC (M9): a promoted line of ' + LQ.length + ' characters with punctuation is found', [LQ.length, pa(LQ)]); A(pa(LQ.slice(0, 60)) === 0, 'SPEC (M9): a shorter line with the same beginning is another line'); }
// (d) a late narrator reply is not remembered either
{ const x = f464({}), a = x.send(STORY), b2 = x.send(STORY); await b2.answer(NONE); await a.answer(BODY); A(typeof x.F.promotedAs === 'function' && x.F.promotedAs(LONGQ).length === 0 && x.last().length === 0, 'SPEC (M7): a narrator reply that arrives after a newer one is not remembered for promotedAs()', x.last()); }
// ---- fix616 attach (#3208 Y2, #3228 X2): the known hazard, kept as a specimen, and a check that nobody opened that way ----
{ const F616 = src('v292Dfix616-say-provenance-persist.js'), t = () => two('拓真', TAG('拓真'), TAG('拓真')).map(x => { delete x._convSayMeta; return x; }), fresh = world(t(), { before: w => { vm.runInContext(F464, w); } });
  A(fresh.v('拓真') === null && fresh.n('拓真', '俺') === 0, 'SPEC: turns without a provenance record are not learned (the usual path after a reload)');
  vm.runInContext(F616, fresh.w); fresh.S.turns.forEach(x => fresh.w.__v292Dfix616.attach(x, '蓮'));
  A(fresh.S.turns[0]._convSayMeta && fresh.S.turns[0]._convSayMeta[0].sourceKind === 'say-tag' && fresh.S.turns[0]._convSayMeta[0].promotedBy === null, 'KEEP: SPECIMEN: attach() on an old turn in a fresh page records a fix464 label as a plain tag (it cannot know better) - never rebuild the record of an old turn this way', fresh.S.turns[0]._convSayMeta);
  const files = fs.readdirSync(site).filter(f => /\.(js|html)$/.test(f)), callers = files.filter(f => f !== 'v292Dfix616-say-provenance-persist.js' && /__v292Dfix616\b[^;\n]{0,80}\.\s*attach\s*\(/.test(src(f))), adds = files.flatMap(f => (src(f).match(/^[ \t]*(?:if\(retry[^;]*;else )?UI\.appendTurn\(/gm) || []).map(() => f));
  const page=src('index.html'), a=page.indexOf('__v292Dfix616?.attach(turn,hero)'),
      b=page.indexOf('speaker?.beforeSave?.(turn,S)'), c=page.indexOf('S.save(',a);
  A(callers.length===1 && callers[0]==='index.html' && b>0 && b<a && a<c && c<page.indexOf('UI.appendTurn(',a) &&
    (page.match(/__v292Dfix616\b[^;\n]{0,80}\.\s*attach\s*\(/g)||[]).length===1,
    'KEEP: only the new turn after speaker verification gets metadata before initial save', callers); A(adds.length === 1 && adds[0] === 'index.html', 'KEEP: a turn is added to the page (where attach runs) from one place only', adds); }
console.log(bad ? `NG voicesrc1 ${bad}/${n}` : `OK voicesrc1 ${n} checks`); process.exit(bad ? 1 : 0);
