// INPEDIT1: edit one's own past input (DO / SAY / STORY). Synthetic data only, no browser, no network.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), F = 'v292DfixINPEDIT1-input-edit.js';
const file = process.env.INPEDIT_FILE || [path.join(here, '..', F), path.join(here, F)].find(p => fs.existsSync(p));
let n = 0, fail = 0; const A = (c, m) => { n++; if (!c) { fail++; console.log('FAIL', m); } };
const OPEN = '物語の幕開け。港町の景色と空気を遠景から描き、ゆっくりハルのいる場面へズームインする（冒頭からハルを出さなくてよい）';
const turns = () => [
  { inputType: 'STORY', playerText: OPEN, narrative: '港。', _convSays: [] },
  { inputType: 'DO', playerText: '箱を開ける', narrative: '箱は空だ。', plan: { narrative: ['箱は空だ。'] }, _convSays: [] },
  { inputType: 'SAY', playerText: '「おはよう、ユキ」', narrative: 'ユキが笑う。「おはよう」', _convSays: [{ who: 'ハル', say: 'おはよう、ユキ', _sid: 's1' }, { who: 'ユキ', say: 'おはよう' }], _convSayMeta: [{ sourceKind: 'hero-utterance' }, { sourceKind: 'say-tag' }] },
  { inputType: 'STORY', playerText: '続きを自然に進めてください。', narrative: '風。', _convSays: [] },
  { inputType: 'STORY', playerText: '雨が降り出す', narrative: '雨。', _convSays: [] }];
function boot(keys, o = {}) {
  const store = Object.assign({}, keys), writes = [], asked = [], S = { turns: turns(), cast: { hero: { name: 'ハル' } }, inFlight: false };
  const w = { localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { writes.push(k); store[k] = v; } }, __chronicleDocumentStoryKey: 'chr6_slot_a', __chronicleGetState: () => S, console, __v292Dfix893: { me: () => ({ accountId: o.acct || 'acc1' }) }, __v292DfixVAULTGATE2: o.gate === null ? undefined : { authorize: async id => { asked.push(id); if (o.during) o.during(w, S); return o.gate || 'visible'; } } };
  S.saves = []; S.saveD = async who => { if (o.wait) await o.wait; const r = o.res ? o.res() : { ran: true }; if (r instanceof Error) throw r; if (r.ran && !(r.result && r.result.hold)) S.saves.push(JSON.stringify(S.turns)); return r; };
  w.window = w; vm.runInNewContext(fs.readFileSync(file, 'utf8'), w); return { asked, w, S, store, writes, I: w.__v292DfixINPEDIT1 };
}
const ON = { v292DfixINPEDIT1On: '1' }, req = (b, i, to) => ({ story: 'chr6_slot_a', acct: 'acc1|', idx: i, turn: b.S.turns[i], type: b.S.turns[i].inputType, narr: String(b.S.turns[i].narrative), hist: b.I.history ? b.I.history(b.S) : null, from: b.S.turns[i].playerText, to });
const T0 = JSON.stringify(turns());
{ const b = boot({}); A(b.I.on() === true, 'default on'); }
{ const b = boot({ ...ON, v292DfixINPEDIT1Off: '1' }); A(b.I.on() === false, 'kill wins'); const r = await b.I.commit(req(b, 1, 'x')); A(!r.ok && JSON.stringify(b.S.turns) === T0 && !b.S.saves.length, 'kill: nothing happens'); }
{ const b = boot(ON); A(b.S.turns.map((t, i) => b.I.editable(t, i)).join() === 'false,true,true,false,true', 'app-made inputs are not editable');
  const t = b.S.turns[1], r = await b.I.commit(req(b, 1, '棚を開ける')); const e = turns(); e[1].playerText = '棚を開ける';
  A(r.ok && b.S.saves.length === 1 && b.S.saves[0] === JSON.stringify(e), 'DO: only playerText changes, one save'); A(b.S.turns[1] === t, 'same turn object (undo snapshot identity)');
  const u = await b.I.commit(r.undo); A(u.ok && JSON.stringify(b.S.turns) === T0 && b.S.saves.length === 2, 'undo restores every byte'); A(b.writes.length === 0, 'no storage key written'); }
{ const b = boot(ON), r = await b.I.commit(req(b, 2, '「こんばんは」')), e = turns(); e[2].playerText = '「こんばんは」'; e[2]._convSays[0].say = 'こんばんは';
  A(r.ok && r.card && b.S.saves[0] === JSON.stringify(e), 'SAY: input and the hero card change in the same save; sid, meta, others stay');
  await b.I.commit(r.undo); A(JSON.stringify(b.S.turns) === T0, 'SAY undo restores every byte'); }
{ const b = boot(ON); b.S.turns[2]._convSays[0].who = 'ユキ'; const r = await b.I.commit(req(b, 2, 'やあ')); A(r.ok && !r.card && b.S.turns[2]._convSays[0].say === 'おはよう、ユキ', 'a card given to someone else by hand is not touched'); }
{ const b = boot(ON), r = await b.I.commit(req(b, 1, '箱を開ける')); A(r.ok && r.same && !b.S.saves.length, 'same text: no save'); }
for (const [m, v] of [['empty', ''], ['spaces', ' 　\n']]) { const b = boot(ON), r = await b.I.commit(req(b, 1, v)); A(!r.ok && !b.S.saves.length && JSON.stringify(b.S.turns) === T0, m + ': refused'); }
for (const [m, res] of [['ran:false', () => ({ ran: false })], ['hold (old tab)', () => ({ ran: true, result: { hold: true, code: 'XTAB_STALE' } })], ['reject', () => new Error('x')]]) {
  const b = boot(ON, { res }), r = await b.I.commit(req(b, 2, 'やあ')); A(!r.ok && r.msg && JSON.stringify(b.S.turns) === T0, m + ': memory goes back'); }
{ const b = boot(ON); let bad = false; b.w.__v292Dfix543 = { off: () => false, unsaved: () => ({ active: bad }) }; const s = b.S.saveD; b.S.saveD = async w => { const x = await s(w); bad = true; return x; };
  const r = await b.I.commit(req(b, 1, 'x')); A(!r.ok && JSON.stringify(b.S.turns) === T0, 'storage full: memory goes back'); const q2 = req(b, 1, 'y'), r2 = await b.I.commit(q2); A(r2.why === 'unsaved', 'unsaved state: refused'); }
{ const b = boot(ON); b.S.inFlight = true; A((await b.I.commit(req(b, 1, 'x'))).why === 'busy', 'generating: refused'); }
{ const b = boot(ON), q = req(b, 1, 'x'); b.w.__chronicleDocumentStoryKey = 'chr6_slot_b'; A((await b.I.commit(q)).why === 'changed' && JSON.stringify(b.S.turns) === T0, 'another story: refused'); }
{ const b = boot(ON), q = req(b, 4, 'x'); b.S.turns.pop(); A((await b.I.commit(q)).why === 'changed', 'turn was undone: refused'); }
{ const b = boot(ON), q = req(b, 1, 'x'); b.S.turns[1] = turns()[1]; A((await b.I.commit(q)).why === 'changed', 'turn was replaced: refused'); }
{ const b = boot(ON), q = req(b, 1, 'x'), [x, y] = await Promise.all([b.I.commit(q), b.I.commit(q)]); A(x.ok && !y.ok && b.S.saves.length === 1, 'pressed twice: one save'); }
for (const [g, why] of [['hidden', 'locked'], ['unknown', 'unknown'], [null, 'unknown']]) { const b = boot(ON, { gate: g }), r = await b.I.commit(req(b, 2, 'やあ')); A(!r.ok && r.why === why && !b.S.saves.length && JSON.stringify(b.S.turns) === T0, 'vault ' + g + ': nothing written'); }
{ const b = boot(ON, { gate: 'open' }), r = await b.I.commit(req(b, 1, 'x')); A(r.ok && b.asked.join() === 'a,a', 'hidden but unlocked story: allowed, asked before the write and again before anything is shown'); }
{ const o = {}, b = boot(ON, o), q = req(b, 1, 'x'); o.acct = 'acc2'; A((await b.I.commit(q)).why === 'account' && !b.S.saves.length, 'another account: refused'); }
{ const b = boot(ON), q = req(b, 1, 'x'); b.store.v292Dfix837_sess = JSON.stringify({ sid: 'cookie', acct: 'acc2' }); A((await b.I.commit(q)).why === 'account', 'account changed in another tab: refused'); }
{ const b = boot(ON, { during: (w, S) => { S.turns[1] = turns()[1]; } }), r = await b.I.commit(req(b, 1, 'x')); A(r.why === 'changed' && !b.S.saves.length, 'turn replaced while the lock is being asked: refused'); }
{ const b = boot(ON), q = req(b, 1, 'x'); b.S.turns[1].narrative = '別の本文'; A((await b.I.commit(q)).why === 'changed', 'the text of that turn changed after opening: refused'); }
{ const b = boot(ON), q = req(b, 1, 'x'); q.dead = true; A(!(await b.I.commit(q)).ok && !b.S.saves.length, 'closed by a lock while saving: not written'); }
for (const [i, t] of [[1, '一行目\n二行目\n> 三行目'], [4, '> 風が止む「しん」と<静か>『音』…！？"&\''], [1, 'あ'.repeat(3000)], [2, '「やあ」と「ね」\n次の行']]) { const b = boot(ON), r = await b.I.commit(req(b, i, t)), e = turns(); e[i].playerText = t; if (i === 2) e[2]._convSays[0].say = 'やあ」と「ね」\n次の行'; A(r.ok && b.S.saves[0] === JSON.stringify(e), 'text is kept as typed: ' + t.slice(0, 12)); await b.I.commit(r.undo); A(JSON.stringify(b.S.turns) === T0, 'and undone'); }

/* ---- GPT #COWORK-3197 J2 ---- */
const K = (sourceKind, x) => Object.assign({ sourceKind, tagMappingConfidence: 'exact', speakerRevision: 0 }, x || {}), J = JSON.stringify;
const say = (b, text, cards, meta, x) => { const t = Object.assign({ inputType: 'SAY', playerText: text, narrative: '本文。', _convSays: cards.map(([who, s]) => ({ who, say: s })) }, meta ? { _convSayMeta: meta } : {}, x || {}); b.S.turns[2] = t; return J(b.S.turns); };
const H0 = [['ハル', 'おはよう、ユキ'], ['ユキ', 'おはよう']], M0 = [K('hero-utterance'), K('say-tag')];
/* M1: symbols only, spaces only different, brackets, and a second and third edit; undo by the button and by hand; with and without the record of origin */
for (const [nm, meta] of [['with origin', M0], ['no origin', null]]) for (const to of ['……', '！？', '「」…', 'おはよう ユキ', 'お は よ う', '「……」', 'あ']) {
  const b = boot(ON), t0 = say(b, 'おはよう、ユキ', H0, meta), r = await b.I.commit(req(b, 2, to)), c = b.S.turns[2]._convSays; A(r.ok && c[0].say === to.replace(/^[「『]|[」』]$/g, '') && c[1].say === 'おはよう', `M1 ${nm}: card follows ${to}`);
  await b.I.commit(r.undo); A(J(b.S.turns) === t0, `M1 ${nm}: undo of ${to} leaves no difference`);
  const amb = !meta && to === 'お は よ う';   /* no origin record and an NPC card that is the same without spaces: from the second edit on, the card cannot be told apart and is left alone (N1) */
  await b.I.commit(req(b, 2, to)); const r2 = await b.I.commit(req(b, 2, '次の文')); await b.I.commit(req(b, 2, 'おはよう、ユキ'));
  if (amb) A(r2.ok && r2.kept && b.S.turns[2].playerText === 'おはよう、ユキ' && J(b.S.turns[2]._convSays) === J([{ who: 'ハル', say: 'お は よ う' }, { who: 'ユキ', say: 'おはよう' }]), `M1 ${nm}: ${to}: look-alike NPC card -> the card is left alone and the user is told`);
  else A(J(b.S.turns) === t0, `M1 ${nm}: ${to} -> another -> back by hand leaves no difference`); }
{ const b = boot(ON), t0 = say(b, 'おはよう、ユキ', H0, M0), r = await b.I.commit(req(b, 2, '……')); b.S.turns[2]._convSays = b.S.turns[2]._convSays.slice(1); b.S.turns[2]._convSayMeta = [M0[1]]; const u = await b.I.commit(r.undo); A(u.ok && b.S.turns[2].playerText === 'おはよう、ユキ' && J(b.S.turns[2]._convSays) === J([{ who: 'ユキ', say: 'おはよう' }]), 'M1: card deleted before undo: only the input goes back'); }
/* M2 and look-alikes: which card is the copy of the input */
const man = K('manual', { manual: { to: 'ユキ', from: 'ハル', prevKind: 'hero-utterance' } });
for (const [nm, cards, meta, want, x] of [
  ['given to someone else by hand, hero has the same line elsewhere', [['ユキ', '行こう'], ['ハル', '行こう']], [man, K('say-tag')], -1],
  ['same, no origin record, ledger only', [['ユキ', '行こう'], ['ハル', '行こう']], null, -1, { _sflCorrections: [{ sid: 'a' }] }],
  ['same, no origin record, no ledger', [['ユキ', '行こう'], ['ハル', '行こう']], null, -1],
  ['hero says it twice: the copy is known by origin', [['ハル', '行こう'], ['ユキ', 'うん'], ['ハル', '行こう']], [K('hero-utterance'), K('say-tag'), K('say-tag')], 0],
  ['hero says it twice, copy moved to the end', [['ハル', '行こう'], ['ハル', '行こう']], [K('say-tag'), K('hero-utterance')], 1],
  ['hero says it twice, no origin record', [['ハル', '行こう'], ['ハル', '行こう']], null, -1],
  ['two cards claim to be the copy', [['ハル', '行こう'], ['ハル', '行こう']], [K('hero-utterance'), K('hero-utterance')], -1],
  ['copy was deleted, the same line from the text remains', [['ハル', '行こう']], [K('say-tag')], -1],
  ['NPC repeats the line', [['ハル', '行こう'], ['ユキ', '行こう']], [K('hero-utterance'), K('say-tag')], 0],
  ['origin record of another length is not trusted', [['ハル', '行こう'], ['ユキ', '行こう']], [K('hero-utterance')], -1],
  ['given back to the hero by hand', [['ハル', '行こう']], [K('manual', { manual: { to: 'ハル', prevKind: 'hero-utterance' } })], 0],
  ['card reworded through the text, no longer the input', [['ハル', 'まったく別の台詞']], [K('hero-utterance')], -1]]) {
  const b = boot(ON), t0 = say(b, '行こう', cards, meta, x), was = JSON.parse(t0)[2]._convSays, r = await b.I.commit(req(b, 2, '戻ろう')), now = b.S.turns[2]._convSays;
  A(r.ok && now.every((c, i) => J(c) === J(i === want ? { who: 'ハル', say: '戻ろう' } : was[i])), 'M2 ' + nm); A(!!r.kept === (want < 0), 'M2 notice only when a look-alike card is left: ' + nm); await b.I.commit(r.undo); A(J(b.S.turns) === t0, 'M2 undo: ' + nm); }
/* M3 */
for (const [i, to] of [[4, '続きを自然に進めてください。'], [4, '続きを自然に進めてください'], [4, '続きを 自然に\n進めてください。'], [1, '続きを自然に進めてください。'], [2, '続きを自然に進めてください。'], [4, OPEN], [1, OPEN], [4, '物語の幕開け。雨の町。']]) { const b = boot(ON), r = await b.I.commit(req(b, i, to)); A(!r.ok && !b.S.saves.length && J(b.S.turns) === T0, 'M3 refused: ' + i + ' ' + to.slice(0, 14)); }
for (const to of ['話の続きを進めて', '続きを読む', '物語の幕開けのように空が明るむ', '「続きを自然に進めてください」と先生が言う']) { const b = boot(ON), r = await b.I.commit(req(b, 4, to)), u = r.ok && await b.I.commit(r.undo); A(r.ok && u.ok && J(b.S.turns) === T0, 'M3 normal text is allowed and can be undone: ' + to); }
{ const b = boot(ON); b.S.turns[4].inputType = 'DO'; b.S.turns[4].playerText = '続きを自然に進めてくださいと頼む'; const t0 = J(b.S.turns), r = await b.I.commit(req(b, 4, '黙って待つ')), u = await b.I.commit(r.undo); A(r.ok && u.ok && J(b.S.turns) === t0, 'M3 a text the player really typed can always be undone'); }
/* M4 */
for (const [nm, f] of [['a later turn is gone', S => S.turns.pop()], ['a turn was added', S => S.turns.push(turns()[1])], ['an earlier turn was changed', S => { S.turns[0].narrative = '別'; }], ['a later input was changed', S => { S.turns[4].playerText = '別'; }], ['undone and made again with the same count', S => { S.turns[4] = Object.assign({}, S.turns[4], { narrative: '別の雨。' }); }]]) {
  { const b = boot(ON), q = req(b, 1, 'x'); f(b.S); const t0 = J(b.S.turns), r = await b.I.commit(q); A(!r.ok && r.why === 'changed' && !b.S.saves.length && J(b.S.turns) === t0, 'M4 after opening, ' + nm); }
  { const b = boot(ON, { during: (w, S) => f(S) }), r = await b.I.commit(req(b, 1, 'x')); A(!r.ok && !b.S.saves.length, 'M4 while the lock is asked, ' + nm); }
  { const b = boot(ON), r = await b.I.commit(req(b, 1, 'x')); f(b.S); const t0 = J(b.S.turns), u = await b.I.commit(r.undo); A(!u.ok && J(b.S.turns) === t0, 'M4 undo button after ' + nm); } }
{ const b = boot(ON, { res: () => { b.S.turns.splice(1); return { ran: true }; } }), t = b.S.turns[4], r = await b.I.commit(req(b, 4, 'x')); A(!r.ok && r.why === 'changed' && t.playerText === '雨が降り出す', 'M4 the turn itself was undone while saving: not called saved, the removed turn keeps its text'); }
{ const b = boot(ON), r = await b.I.commit(req(b, 1, 'x')); A(r.ok && !r.kept, 'DO: no card notice'); }
{ const b = boot(ON); b.S.turns[2]._convSays = [{ who: 'ユキ', say: 'おはよう' }]; b.S.turns[2]._convSayMeta = [{ sourceKind: 'say-tag' }]; const r = await b.I.commit(req(b, 2, 'やあ')); A(r.ok && !r.card && !r.kept, 'SAY whose copy was deleted and nothing like it is left: no card notice'); }
/* ---- TURNKEEP1: while a delivered reply is being kept, nothing of the past turns may change (it would be dropped) ---- */
{ const b = boot(ON), r0 = await b.I.commit(req(b, 4, '雪が降り出す')), q = req(b, 1, 'x'); let wait = true; b.w.__v292DfixTURNKEEP1 = { waiting: () => wait }; const t0 = J(b.S.turns), n0 = b.S.saves.length;
  const r = await b.I.commit(q), u = await b.I.commit(r0.undo); A(!r.ok && r.why === 'busy' && !u.ok && u.why === 'busy' && J(b.S.turns) === t0 && b.S.saves.length === n0, 'TURNKEEP1 waiting: edit and undo are refused, nothing written');
  wait = false; const u2 = await b.I.commit(r0.undo); A(u2.ok && b.S.turns[4].playerText === '雨が降り出す', 'TURNKEEP1 done: undo works again');
  b.w.__v292DfixTURNKEEP1 = { waiting: () => { throw new Error('x'); } }; A((await b.I.commit(req(b, 1, 'y'))).why === 'busy', 'TURNKEEP1 cannot be asked: refused'); }
{ let n = 0; const o = {}, b = boot(ON, o); o.during = w => { if (!n++) w.__v292DfixTURNKEEP1 = { waiting: () => true }; }; const r = await b.I.commit(req(b, 1, 'x')); A(!r.ok && r.why === 'busy' && !b.S.saves.length && J(b.S.turns) === T0, 'TURNKEEP1 starts waiting while the lock is asked: refused'); }

/* ---- GPT #COWORK-3203 T1: N1-N4 ---- */
for (const [nm, cards, meta, want] of [
  ['N1 origin record of another length, one card with the text', [['ハル', '行こう'], ['ユキ', 'うん']], [K('hero-utterance')], -1],
  ['N1 origin record longer than the cards', [['ハル', '行こう']], [K('hero-utterance'), K('say-tag')], -1],
  ['N1 origin record is not a list', [['ハル', '行こう']], { 0: K('hero-utterance') }, -1],
  ['N1 no origin, NPC says the same with a mark', [['ユキ', '行こう！'], ['ハル', '行こう']], null, -1],
  ['N1 no origin, NPC says the same with spaces and brackets', [['ハル', '行こう'], ['ユキ', '「行 こ う」…']], null, -1],
  ['N1 no origin, NPC line only contains it', [['ハル', '行こう'], ['ユキ', 'い、行こうよ']], null, 0],
  ['N1 origin known, NPC says the same with a mark', [['ユキ', '行こう！'], ['ハル', '行こう']], [K('say-tag'), K('hero-utterance')], 1],
  ['N2 the card only contains the input', [['ハル', '行こうとは言わない']], [K('hero-utterance')], -1],
  ['N2 the input only contains the card', [['ハル', '行こ']], [K('hero-utterance')], -1],
  ['N2 no origin, the only hero card only contains the input', [['ハル', '行こうとは言わない']], null, -1],
  ['N2 same apart from marks is a match', [['ハル', '行こう！']], [K('hero-utterance')], 0]]) {
  const b = boot(ON), t0 = say(b, '行こう', cards, meta), was = JSON.parse(t0)[2]._convSays, r = await b.I.commit(req(b, 2, '戻ろう')), now = b.S.turns[2]._convSays;
  A(r.ok && now.every((c, i) => J(c) === J(i === want ? { who: 'ハル', say: '戻ろう' } : was[i])) && J(b.S.turns[2]._convSayMeta) === J(JSON.parse(t0)[2]._convSayMeta), nm); const u = await b.I.commit(r.undo); A(u.ok && J(b.S.turns) === t0, nm + ': undone'); }
for (const [nm, meta, want] of [['N1 symbols only, no origin, NPC card is symbols too', null, -1], ['N1 symbols only, origin known', [K('hero-utterance'), K('say-tag')], 0]]) { const b = boot(ON), t0 = say(b, '……', [['ハル', '……'], ['ユキ', '…！']], meta), r = await b.I.commit(req(b, 2, 'やあ')); A(r.ok && (b.S.turns[2]._convSays[0].say === (want === 0 ? 'やあ' : '……')) && b.S.turns[2]._convSays[1].say === '…！', nm); }
/* N3: what happened to the card after the edit decides whether undo may touch it */
for (const [nm, f] of [['speaker given to an NPC in place', t => { t._convSays[0].who = 'ユキ'; }], ['speaker given to an NPC, origin marked manual', t => { t._convSays[0].who = 'ユキ'; t._convSayMeta[0] = K('manual', { manual: { to: 'ユキ', prevKind: 'hero-utterance' } }); }],
  ['origin changed, speaker the same', t => { t._convSayMeta[0] = K('manual', { manual: { to: 'ハル', prevKind: 'hero-utterance' } }); }], ['text changed again by another edit', t => { t._convSays[0].say = '別の台詞'; }],
  ['card replaced by a new one with the same content', t => { t._convSays[0] = Object.assign({}, t._convSays[0]); }], ['a card was put before it and the origin record no longer fits', t => { t._convSays.unshift({ who: 'ユキ', say: 'え？' }); }]]) {
  const b = boot(ON); say(b, 'おはよう、ユキ', H0, M0.slice()); const r = await b.I.commit(req(b, 2, 'こんばんは')), t = b.S.turns[2]; f(t); const cards = J(t._convSays), metas = J(t._convSayMeta), u = await b.I.commit(r.undo);
  A(u.ok && u.kept && t.playerText === 'おはよう、ユキ' && J(t._convSays) === cards && J(t._convSayMeta) === metas, 'N3 undo leaves the card alone: ' + nm); }
{ const b = boot(ON), t0 = say(b, 'おはよう、ユキ', H0, M0.slice()), r = await b.I.commit(req(b, 2, 'こんばんは')); b.S.turns[2]._convSays[1].who = 'ハル'; b.S.turns[2]._convSays[1].who = 'ユキ'; const u = await b.I.commit(r.undo); A(u.ok && !u.kept && J(b.S.turns) === t0, 'N3 untouched card: undo restores it, no notice'); }
/* N4 */
for (const to of ['「」', '『』', '「　」', '「「」」', ' 「」 ', '「\n」']) { const b = boot(ON), r = await b.I.commit(req(b, 2, to)); A(!r.ok && r.why === 'empty' && !b.S.saves.length && J(b.S.turns) === T0 && b.I.blank('SAY', to), 'N4 refused for a line: ' + JSON.stringify(to)); }
for (const to of ['……', '！？', '「……」', '「」と笑う', '「！」']) { const b = boot(ON), r = await b.I.commit(req(b, 2, to)); A(r.ok && b.S.turns[2]._convSays[0].say.length > 0 && !b.I.blank('SAY', to), 'N4 allowed: ' + to); }
{ const b = boot(ON), r = await b.I.commit(req(b, 1, '「」')); A(r.ok && !b.I.blank('DO', '「」') && b.I.blank('DO', ' \n'), 'N4 is about lines only: an action may be brackets'); }
/* history is compared again when the save is done (#3203) */
{ const b = boot(ON, { res: () => { b.S.turns.pop(); return { ran: true }; } }), r = await b.I.commit(req(b, 1, 'x')); A(r.ok && r.drift && !r.undo && b.S.turns[1].playerText === 'x' && b.S.turns.length === 4, 'a later turn went away while saving: saved, told as changed, no undo offered'); }
{ const b = boot(ON, { res: () => { b.S.turns[0].narrative = '別'; return { ran: true }; } }), r = await b.I.commit(req(b, 1, 'x')); A(r.ok && r.drift && !r.undo, 'an earlier turn changed while saving: no undo offered'); }
{ const b = boot(ON), r = await b.I.commit(req(b, 1, 'x')); A(r.ok && !r.drift && !!r.undo, 'nothing else changed: undo offered'); }
/* ---- GPT #COWORK-3221 J1: what happens to the card while the save is pending is never lost ---- */
const PEND = [['speaker given to an NPC', t => { t._convSays[0].who = 'ユキ'; }], ['line changed to a third text', t => { t._convSays[0].say = '第三の文'; }], ['origin marked manual', t => { t._convSayMeta[0] = K('manual', { manual: { to: 'ハル', prevKind: 'hero-utterance' } }); }],
  ['card replaced by a corrected one', t => { t._convSays[0] = Object.assign({}, t._convSays[0], { who: 'ユキ' }); }], ['the whole list replaced, speaker given to an NPC', t => { t._convSays = t._convSays.map((c, i) => Object.assign({}, c, i ? {} : { who: 'ユキ' })); }], ['card removed', t => { t._convSays.splice(0, 1); t._convSayMeta.splice(0, 1); }]];
const OUT = [['ran:false', () => ({ ran: false })], ['hold', () => ({ ran: true, result: { hold: true, code: 'XTAB_STALE' } })], ['reject', () => new Error('x')]];
for (const [nm, f] of PEND) {
  { const b = boot(ON, { res: () => { f(b.S.turns[2]); return { ran: true }; } }); say(b, 'おはよう、ユキ', H0, M0.slice()); const r = await b.I.commit(req(b, 2, 'こんばんは')), t = b.S.turns[2], cards = J(t._convSays), metas = J(t._convSayMeta); b.S.saveD = async () => ({ ran: true }); const u = await b.I.commit(r.undo);
    A(r.ok && u.ok && u.kept && t.playerText === 'おはよう、ユキ' && J(t._convSays) === cards && J(t._convSayMeta) === metas, 'J1 saved, then undo: ' + nm + ' while waiting is kept'); }
  for (const [how, res] of OUT) { let want = null; const b = boot(ON, { res: () => { f(b.S.turns[2]); want = J([b.S.turns[2]._convSays, b.S.turns[2]._convSayMeta]); return res(); } }); say(b, 'おはよう、ユキ', H0, M0.slice()); const r = await b.I.commit(req(b, 2, 'こんばんは')), t = b.S.turns[2];
    A(!r.ok && t.playerText === 'おはよう、ユキ' && J([t._convSays, t._convSayMeta]) === want && /会話ログの台詞は変更していません/.test(r.msg) && /保存できませんでした/.test(r.msg), 'J1 ' + how + ': input goes back, ' + nm + ' while waiting is kept, and it is said'); }
  { const b = boot(ON); say(b, 'おはよう、ユキ', H0, M0.slice()); let want = null; b.S.saveD = () => { f(b.S.turns[2]); want = J([b.S.turns[2]._convSays, b.S.turns[2]._convSayMeta]); throw new Error('sync'); }; const r = await b.I.commit(req(b, 2, 'こんばんは')), t = b.S.turns[2]; A(!r.ok && t.playerText === 'おはよう、ユキ' && J([t._convSays, t._convSayMeta]) === want, 'J1 saveD throws at once: ' + nm + ' is kept'); }
  for (const [how, res] of OUT) { let arm = false, want = null; const b = boot(ON, { res: () => { if (!arm) return { ran: true }; f(b.S.turns[2]); want = J([b.S.turns[2]._convSays, b.S.turns[2]._convSayMeta]); return res(); } }); say(b, 'おはよう、ユキ', H0, M0.slice()); const r = await b.I.commit(req(b, 2, 'こんばんは')); arm = true; const u = await b.I.commit(r.undo), t = b.S.turns[2];
    A(!u.ok && t.playerText === 'こんばんは' && J([t._convSays, t._convSayMeta]) === want, 'J1 undo that fails (' + how + '): ' + nm + ' while waiting is kept'); } }
/* a correction of ANOTHER card, or another field of the same card, while waiting survives a failed save; the own change goes back */
for (const [how, res] of OUT) {
  { const b = boot(ON, { res: () => { b.S.turns[2]._convSays[1] = { who: 'ハル', say: '直した別の札' }; return res(); } }); say(b, 'おはよう、ユキ', H0, M0.slice()); const r = await b.I.commit(req(b, 2, 'こんばんは')); A(!r.ok && J(b.S.turns[2]._convSays) === J([{ who: 'ハル', say: 'おはよう、ユキ' }, { who: 'ハル', say: '直した別の札' }]) && !/会話ログ/.test(r.msg), 'J1 ' + how + ': another card corrected while waiting is kept, the own card goes back'); }
  { const b = boot(ON, { res: () => { b.S.turns[2]._convSays[0]._sid = 'new'; return res(); } }); say(b, 'おはよう、ユキ', H0, M0.slice()); await b.I.commit(req(b, 2, 'こんばんは')); A(J(b.S.turns[2]._convSays[0]) === J({ who: 'ハル', say: 'おはよう、ユキ', _sid: 'new' }), 'J1 ' + how + ': a field added to the own card while waiting is kept'); }
  { const b = boot(ON, { res: () => { b.S.turns[4].narrative = '別の直し'; return res(); } }), t0 = say(b, 'おはよう、ユキ', H0, M0.slice()), e = JSON.parse(t0); e[4].narrative = '別の直し'; await b.I.commit(req(b, 2, 'こんばんは')); A(J(b.S.turns) === J(e), 'J1 ' + how + ': nothing else changes'); } }
/* ---- J3 / S8: when the save is done, story, account, lock and switch are asked again ---- */
const later = (f, x = {}) => { const o = { res: () => { f(b, o); return { ran: true }; } }, b = boot(ON, o); b.fol = []; b.w.__v292Dfix302api = { snap1Follow: y => { b.fol.push(y); return 1; } }; return b; };
{ const b = later(() => {}), r = await b.I.commit(req(b, 1, 'x')); A(r.ok && !!r.undo && b.fol.join() === 'inpedit1', 'J3 nothing happened: followed once'); }
for (const [nm, f] of [['account (answer)', (b, o) => { o.acct = 'acc2'; }], ['account (mark of another tab)', b => { b.store.v292Dfix837_sess = J({ sid: 'cookie', acct: 'acc2' }); }], ['switched off', b => { b.store.v292DfixINPEDIT1Off = '1'; }], ['another story', b => { b.w.__chronicleDocumentStoryKey = 'chr6_slot_b'; }],
  ['locked', (b, o) => { o.gate = 'hidden'; }], ['lock cannot be asked', (b, o) => { o.gate = 'unknown'; }]]) { const b = later(f), r = await b.I.commit(req(b, 1, 'x')); A(r.ok && r.stale && !r.undo && b.fol.length === 0 && b.S.saves.length === 1 && b.S.turns[1].playerText === 'x', 'J3 ' + nm + ' while saving: saved, but no follow, no undo, no second save'); }
{ const b = later(b => { b.q.dead = true; }); b.q = req(b, 1, 'x'); const r = await b.I.commit(b.q); A(r.stale && !r.undo && !b.fol.length, 'J3 the editor was closed by a lock while saving: no follow, no undo'); }
{ let ok = true; const b = later(() => { ok = false; }), q = req(b, 1, 'x'); q.live = () => ok; const r = await b.I.commit(q); A(r.stale && !r.undo && !b.fol.length, 'J3 the screen moved on while saving: no follow, no undo'); const q2 = req(b, 1, 'y'); q2.live = () => false; A((await b.I.commit(q2)).why === 'account' && b.S.turns[1].playerText === 'x', 'J3 the screen moved on before the write: refused'); }
{ const b = later(b => { b.S.turns.splice(1); }), r = await b.I.commit(req(b, 1, 'x')); A(!r.ok && r.why === 'changed' && !b.fol.length && b.S.turns.length === 1, 'S8 the edited turn went away while saving: not a success, not brought back, no follow'); }
{ const b = later(b => { b.S.turns[1] = turns()[1]; }), r = await b.I.commit(req(b, 1, 'x')); A(!r.ok && r.why === 'changed' && !b.fol.length && b.S.turns[1].playerText === '箱を開ける', 'S8 the edited turn was replaced while saving: not a success, the new one is not touched'); }
{ let k = 0; const o = { during: (w, S) => { if (++k === 2) S.turns.splice(1); } }, b = boot(ON, o), r = await b.I.commit(req(b, 1, 'x')); A(!r.ok && r.why === 'changed', 'S8 the turn went away while the lock was asked again: not a success'); }
for (const [how, res] of OUT) { const b = boot(ON, { res }); let fol = 0; b.w.__v292Dfix302api = { snap1Follow: () => { fol++; } }; await b.I.commit(req(b, 1, 'x')); A(fol === 0, 'J3 ' + how + ': no follow'); }
console.log(fail ? `FAILED ${fail}/${n}` : `OK inpedit1 ${n}`); process.exit(fail ? 1 : 0);
