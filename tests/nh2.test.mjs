// NH2 (2026-12-05): an unknown creature of the roster gets a 「姿：…」 draft for the auto icon — only when the Worker says it knows it (root nh2: 'nh2').
// Synthetic data only, vm sandbox, no network (the root probe is a fake fetch).
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fail = 0, n = 0; const A = (c, m, d) => { n++; if (!c) { fail++; console.log('FAIL', m, d === undefined ? '' : JSON.stringify(d).slice(0, 500)); } };
function box(ls0, o) { return boxDir(root, ls0, o); }
function boxDir(dir, ls0, o) {
  o = o || {}; const ls = Object.assign({}, ls0 || {}); const fetched = [];
  const ctx = { console: { log() {}, warn() {}, error() {} }, localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: k => { delete ls[k]; } },
    document: { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, getElementById() { return null; }, readyState: 'loading', createElement() { return { style: {}, setAttribute() {}, appendChild() {} }; }, body: { appendChild() {} } },
    setTimeout() {}, setInterval() {}, clearTimeout() {}, navigator: { userAgent: 'unit' }, location: { href: '', search: '' }, Promise, Date };
  ctx.window = ctx; ctx.__v292DfixADMF1 = { gate: k => (k === 'nh1' ? o.nh1 !== false : k === 'midicon1' || k === 'mxgen1') };
  ctx.__v292Dfix893 = { serverMe: () => ({ accountId: 'a1', status: 'active', entitlement: o.ent || 'owner' }) };
  ctx.__v292DfixVAULTGATE2 = { hidden: () => o.vault === true, state: () => 'visible', authorize: () => 'visible' };
  if (o.rootJson !== undefined) { ctx.__v292Dfix697 = { endpointBase: () => 'https://worker.test/' };
    ctx.fetch = (u) => { fetched.push(u); return o.rootJson === 'fail' ? Promise.reject(new Error('net')) : Promise.resolve({ status: 200, json: () => Promise.resolve(o.rootJson) }); }; }
  vm.createContext(ctx);
  for (const f of ['v292DfixNH1-nonhuman.js', 'v292DfixMIDICON-auto-icon.js']) vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx);
  if (o.cap !== undefined) ctx.__v292DfixNH1.nh2Cap(o.cap, o.capc === undefined ? null : o.capc);
  ctx.__fetched = fetched; return ctx;
}
function boxAt(dir, ls0, o) { const keep = root; try { return boxDir(dir, ls0, o); } finally { void keep; } }
const COCOON = '人の背丈ほどの銅色の繭型の存在で、楕円の殻に縦の筋があり、底から黒い六本の脚が出ている。';
const TAILOR = '紺色の上着を着た痩せた人型の存在で、背中から細い腕が四本伸び、白い陶器のような面には目も鼻も口もない。';
const WORM = '青く透けた節が長く連なった人型ならぬ虫型の存在で、両側に針金のような脚が何十本も生えている。';
const S = { cast: { hero: { character_id: 'ch_h', name: '神崎 悠真' }, npcs: [] }, turns: [
  { narrative: '廊下の奥に銅繭が現れた。銅色の殻に縦の筋が走っている。' }, { narrative: '銅繭は黒い六本の脚で床を掻いた。' }, { narrative: '銅繭がこちらへ向きを変えた。' }] };
const ros = [{ handle: '銅繭', importance: '高', kind: '怪異', appr: COCOON }];
const rec = () => ({ v: 1, day: 'x', acct: 0, st: {} });
const sel = c => c.__v292DfixMIDICON.__t.select(S, rec(), 's1', ros);
// 1) the Worker does not know nh2 (unknown / old) → exactly the previous result (the creature has no look → no request)
for (const cap of [undefined, false]) { const c = box({}, cap === undefined ? {} : { cap }); const o = sel(c);
  A(c.__v292DfixNH1.nh2On() === false && !o.picked && o.considered[0].why === 'NO_LOOK', 'NH2 off (cap ' + cap + '): as before', o.considered); }
// 2) the Worker knows nh2 → the creature is a candidate with a 姿 draft
{ const c = box({}, { cap: true }), o = sel(c), N = c.__v292DfixNH1;
  A(N.nh2On() === true && o.picked && o.picked.nk === '銅繭' && o.picked.kind === 'spirit', 'NH2 on: picked', o.considered);
  A(o.picked && o.picked.appearance === '【人外（怪異）】姿：人の背丈ほどの銅色の繭型の存在で・楕円の殻に縦の筋があり・底から黒い六本の脚が出ている', 'NH2 draft (non-humanoid)', o.picked && o.picked.appearance);
  A(N.nh2Draft(TAILOR, '怪異').app.indexOf('【混合（怪異）】姿：紺色の上着を着た痩せた人型の存在で・') === 0, 'NH2 draft (human-shaped = 混合)');
  A(N.nh2Draft(WORM, '怪異').app.indexOf('【人外（怪異）】姿：') === 0, 'NH2 draft (人型ならぬ = 人外)');
  { const d = N.nh2Draft('銅繭は神崎 悠真を追う繭型の存在で、楕円の殻に縦の筋がある。', '怪異', ['銅繭', '神崎 悠真']); A(d && !/銅繭|神崎|悠真/.test(d.app) && /楕円の殻/.test(d.app), 'names are removed from the 姿 text', d && d.app); }
  A(N.nh2Draft('長い黒髪の女の幽霊で、白い着物を着ている。', '怪異') === null, 'a species the dictionary knows keeps the old path');
  A(N.nh2Draft('白い髭に濃紺のコートを着た老人。', '怪異') === null && N.nh2Draft(COCOON, '人物') === null, 'no creature words / a person → null');
  const sh = N.nh2ShapeOf(o.picked.appearance); A(sh && sh.ja === '人の背丈ほどの銅色の繭型の存在で、楕円の殻に縦の筋があり、底から黒い六本の脚が出ている' && sh.vals.length === 3, 'nh2ShapeOf', sh);
  A(Object.keys(N.nh2Tokens('季節の変わり目に関節が痛む')).length === 0 && N.nh2Tokens('節が連なる').segments === 1 && N.nh2Tokens('脚が何十本も')['legs:何十'] === 1 && N.nh2Tokens('目も鼻も口もない').noface === 1 && N.nh2Tokens('硝子の瓶')['material:ガラス'] === 1, 'nh2Tokens');
  const E = N.nh2Evidence;
  A(E('\u0001は黒い六本の脚で床を掻いた', '楕円の殻、底から黒い六本の脚').ok === true, 'evidence: same count');
  A(E('\u0001は四本の脚で立つ。殻が鳴る', '楕円の殻、黒い六本の脚').why === 'CONFLICT_LEGS', 'evidence: a count the text contradicts');
  /* r4: a count contradicts only as a total of this figure, in a clause that names it */
  { const W = '透明な節が長く連なった虫型の存在、硬い脚が何十本も生え、節の内側に緑の光を閉じ込めている';
    A(E('白い面は\u0001の方へも向かない。銅繭は六本の脚を折って床に沈んだ。\u0001の透明な節が光った', W).ok === true, 'r4: another figure\'s legs in the next sentence are not this figure\'s');
    A(E('\u0001の脚が三本、四本と上へ曲がり始める。\u0001の透明な節が光った', W).ok === true, 'r4: some of the legs (三本、四本と) are not a total');
    A(E('銅繭の六本の脚の横で、\u0001の透明な節が光った', W).ok === true, 'r4: a count in a clause without the name');
    A(E('\u0001は六本の脚で壁を登った。\u0001の透明な節が光った', W).why === 'CONFLICT_LEGS', 'r4: a total of this figure that the 姿 text contradicts');
    A(E('\u0001の腕が六本伸びている。白い面', '背中から細い腕が四本伸び、白い陶器のような継ぎ目のある面').why === 'CONFLICT_ARMS', 'r4: arms total');
    A(E('\u0001の四本の腕のうち、一本が上がったままだ', '背中から細い腕が四本伸び、白い陶器のような継ぎ目のある面').ok === true, 'r4: the same total'); }
  A(E('机の上に陶器がある', '真鍮の殻').why === 'FEW' && E('\u0001が現れた', '硝子の殻の蛹型').why === 'FEW', 'evidence: another thing\'s material / the name alone = no clue');
  A(o.picked.appearance.length <= 400, 'draft ≤ 400'); }
// 2b) the evidence is the Worker's: name-only clue / contradicted count = no request; a figure the Worker could not translate waits
{ const c = box({}, { cap: true }), T = c.__v292DfixMIDICON.__t;
  const S2 = { cast: S.cast, turns: [{ narrative: '廊下の奥に硝子蛹が現れた。' }, { narrative: '硝子蛹は動かない。' }, { narrative: '硝子蛹が近づく。' }] };
  const o2 = T.select(S2, rec(), 's1', [{ handle: '硝子蛹', importance: '高', kind: '怪異', appr: '硝子の殻に覆われた蛹型の存在で、殻の中に光を閉じ込めている。' }]);
  A(!o2.picked && o2.considered[0].why === 'FEW_FEATURES_NAMED:NH2', 'name-only clue → no request', o2.considered);
  const S3 = { cast: S.cast, turns: [{ narrative: '銅繭は四本の脚で立っている。' }, { narrative: '銅繭は殻を鳴らした。' }, { narrative: '銅繭が向きを変えた。' }] };
  const o3 = T.select(S3, rec(), 's1', ros); A(!o3.picked && o3.considered[0].why === 'APPEARANCE_CONFLICT:NH2_CONFLICT_LEGS', 'contradicted leg count → no request', o3.considered);
  const r4 = rec(); const o4a = T.select(S, r4, 's1', ros); A(o4a.picked && o4a.picked.nh2 === 1, 'picked carries nh2');
  const hk = Object.keys; const r5 = { v: 1, day: 'x', acct: 0, st: {} }; T.select(S, r5, 's1', ros);
  const so = r5.st && r5.st[Object.keys(r5.st)[0]]; A(!!so, 'record has the story entry', r5); if (so) { /* the record shape is the module's; mark every hash as waiting */ so.nw = new Proxy({}, { get: () => Date.now() + 60000 }); const o5 = T.select(S, r5, 's1', ros); globalThis.__waitRan = 1; A(!o5.picked && o5.considered[0].why === 'NH2_WAIT', 'NH2_WAIT while the Worker failure memory lasts', o5.considered); } }
// 2c) the Owner's account only; never in a hidden (Vault) story
{ const b = box({}, { cap: true, ent: 'beta' }); A(b.__v292DfixNH1.nh2On() === false && !sel(b).picked, 'not the Owner → as before');
  const v = box({}, { cap: true, vault: true }); A(v.__v292DfixNH1.nh2On() === true && !sel(v).picked && sel(v).considered[0].why === 'NO_LOOK', 'hidden story → as before', sel(v).considered); }
// 3) kills: this device (v292DfixNH2Off) / the account key nh1 OFF
{ const k = box({ v292DfixNH2Off: '1' }, { cap: true }), o = sel(k); A(k.__v292DfixNH1.nh2On() === false && !o.picked && k.__v292DfixNH1.status().nh2 === 'killed', 'kill v292DfixNH2Off', o.considered);
  const k2 = box({}, { cap: true, nh1: false }); A(k2.__v292DfixNH1.nh2On() === false && !sel(k2).picked, 'nh1 OFF'); }
// 4) the root probe: nh2: 'nh2' → on; no nh2 → off (remembered); failure → unknown (asked again later, never on)
{ const c = box({}, { rootJson: { workerBuild: 'v46.65-nh2', nh2: 'nh2' } }), N = c.__v292DfixNH1; A(N.nh2On() === false, 'probe: off until the answer');
  await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r));
  A(N.nh2On() === true && c.__fetched.length === 1 && c.__fetched[0] === 'https://worker.test/', 'probe: on after root nh2', c.__fetched);
  const d = box({}, { rootJson: { workerBuild: 'v46.62-hist4' } }); d.__v292DfixNH1.nh2On(); await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r));
  A(d.__v292DfixNH1.nh2On() === false && d.__v292DfixNH1.status().nh2 === 'worker-old' && d.__fetched.length === 1, 'probe: old worker = off, asked once');
  const e = box({}, { rootJson: 'fail' }); e.__v292DfixNH1.nh2On(); await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r));
  A(e.__v292DfixNH1.nh2On() === false && e.__v292DfixNH1.status().nh2 === 'unknown' && e.__fetched.length === 1, 'probe: failure = unknown, not asked again within a minute'); }
// 5) nh2Fresh: right before a send the root is read again (a Worker rolled back / killed after the tab was opened)
{ const c = box({}, { rootJson: { workerBuild: 'v46.62-hist4' }, cap: true }), N = c.__v292DfixNH1; let got = null; N.nh2Fresh(v => { got = v; });
  await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r));
  A(got === false && N.nh2On() === false, 'nh2Fresh: an old Worker now → false, and the kept answer follows', got);
  const d = box({}, { rootJson: { nh2: 'nh2' } }); let g2 = null; d.__v292DfixNH1.nh2Fresh(v => { g2 = v; }); await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r)); A(g2 === true, 'nh2Fresh: true');
  const e = box({}, { rootJson: 'fail', cap: true }); let g3 = null; e.__v292DfixNH1.nh2Fresh(v => { g3 = v; }); await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r)); A(g3 === false, 'nh2Fresh: no answer → false (not sent)'); }
if (!globalThis.__waitRan) { fail++; console.log('FAIL NH2_WAIT did not run'); }
// 7) NH2c (2026-12-05): a creature described by what it wears and carries, whose name holds a look word (synthetic: 銀鈴 — 鈴 is an accessory word)
{ const LOCK = '色あせた緑の作業着と革の前掛けを着けた小柄な人型の存在で、顔の代わりに赤い布を巻いた錠前が下がり、腰に鍵束を提げている。';
  const SL = { cast: S.cast, turns: [{ narrative: '戸口に銀鈴が立った。銀鈴の作業着の裾が揺れた。' }, { narrative: '銀鈴の顔のあるはずの場所で、錠前が小さく鳴った。' }, { narrative: '銀鈴は鍵束を鳴らして近づいた。' }] };
  const rl = [{ handle: '銀鈴', importance: '高', kind: '怪異', appr: LOCK }];
  const c = box({}, { cap: true, capc: true }), T = c.__v292DfixMIDICON.__t, N = c.__v292DfixNH1, o = T.select(SL, rec(), 's1', rl);
  A(T.isDesc('銀鈴') === true && T.nh2cShape('銀鈴') === true && N.nh2cOn() === true, 'the name is read as a description because it holds a look word');
  A(o.picked && o.picked.nk === '銀鈴' && o.picked.nh2 === 1 && o.picked.desc === true && o.picked.appearance.indexOf('【混合（怪異）】姿：') === 0, 'NH2c: picked with a 姿 draft (still a description name: 3 turns, the description cap)', o.considered);
  /* kill / a Worker that does not say nh2c = the result as before */
  const k = box({ v292DfixNH2cOff: '1' }, { cap: true, capc: true }), ok = k.__v292DfixMIDICON.__t.select(SL, rec(), 's1', rl);
  const w = box({}, { cap: true }), ow = w.__v292DfixMIDICON.__t.select(SL, rec(), 's1', rl), w0 = box({}, { cap: true, capc: false }), ow0 = w0.__v292DfixMIDICON.__t.select(SL, rec(), 's1', rl);
  A(!ok.picked && ok.considered[0].desc === true && k.__v292DfixNH1.nh2cOn() === false, 'kill v292DfixNH2cOff: no request', ok.considered);
  A(!ow.picked && w.__v292DfixNH1.nh2cOn() === false && JSON.stringify(ow) === JSON.stringify(ok) && JSON.stringify(ow0) === JSON.stringify(ok), 'a Worker without nh2c (unknown / 0): the same as the kill', ow.considered);
  if (process.argv[3]) { const b0 = boxAt(path.resolve(process.argv[3]), {}, { cap: true }), ob = b0.__v292DfixMIDICON.__t.select(SL, rec(), 's1', rl);
    A(JSON.stringify(ob.considered) === JSON.stringify(ok.considered) && !ob.picked, 'kill = the previous module\'s rows', [ob.considered, ok.considered]);
    for (const [nm, SS, RR] of [['clue words', S, ros], ['human look', SL, [{ handle: '銀鈴', importance: '高', kind: '怪異', appr: '白い髭に濃紺のコートを着た老人。' }]], ['kind 人物', SL, [{ handle: '銀鈴', importance: '高', kind: '人物', appr: LOCK }]]])
      A(JSON.stringify(b0.__v292DfixMIDICON.__t.select(SS, rec(), 's1', RR)) === JSON.stringify(T.select(SS, rec(), 's1', RR)), nm + ': the same result as the previous module'); }
  /* a description name keeps its rules: two turns are not enough (three are needed), the description cap counts */
  const S2t = { cast: S.cast, turns: SL.turns.slice(1) }; const o2t = T.select(S2t, rec(), 's1', rl);
  A(!o2t.picked && /^EVIDENCE:2\/3/.test(o2t.considered[0].why), 'two turns only: not yet (a description name needs three)', o2t.considered);
  /* one word of the 姿 text in the sentences about the figure is not enough */
  const S1 = { cast: S.cast, turns: [{ narrative: '戸口に銀鈴が立った。' }, { narrative: '銀鈴は動かない。' }, { narrative: '銀鈴は鍵束を鳴らして近づいた。' }] };
  const o1 = T.select(S1, rec(), 's1', rl); A(!o1.picked && o1.considered[0].why === 'FEW_FEATURES_NAMED:NH2', 'one word only → no request', o1.considered);
  /* the words are someone else's clothes and things → no request (the other figure is a registered character / a roster figure) */
  const CAST2 = { hero: S.cast.hero, npcs: [{ character_id: 'ch_n', name: '相沢' }] };
  const S3 = { cast: CAST2, turns: [{ narrative: '戸口に銀鈴が立った。相沢の作業着の裾が揺れた。' }, { narrative: '銀鈴の前で、相沢は鍵束を握りしめた。' }, { narrative: '銀鈴は動かない。相沢の錠前が鳴った。' }] };
  const o3 = T.select(S3, rec(), 's1', rl); A(!o3.picked && o3.considered.filter(x => x.nk === '銀鈴')[0].why === 'FEW_FEATURES_NAMED:NH2', 'another person\'s clothes and things are not this figure\'s', o3.considered);
  const S4 = { cast: S.cast, turns: [{ narrative: '戸口に銀鈴が立った。守衛の作業着の裾が揺れた。' }, { narrative: '銀鈴の前で、守衛は鍵束を握りしめた。' }, { narrative: '銀鈴は動かない。守衛の錠前が鳴った。' }] };
  const o4 = T.select(S4, rec(), 's1', rl.concat([{ handle: '守衛', importance: '中', kind: '人物', appr: '紺の制服の男。' }]));
  A(!o4.picked && o4.considered.filter(x => x.nk === '銀鈴')[0].why === 'FEW_FEATURES_NAMED:NH2', 'a roster figure\'s things are not this figure\'s', o4.considered);
  /* which names: kanji only, 2–4 letters, not a role, not 「〜女／影／鬼…」, something left after the look words */
  A(['白鈴', '銀鈴', '黒鈴'].every(x => T.nh2cShape(x) === true), 'names that hold a look word and something else', ['白鈴', '銀鈴', '黒鈴'].map(x => T.nh2cShape(x)));
  A(['白衣', '黒髪', '白い影', '赤いコート', '黒服', '白影', '赤鬼', '白い女', 'アカジョウ', '銀鈴堂の番人', '隊長'].every(x => T.nh2cShape(x) === false), 'descriptions stay descriptions', ['白衣', '黒髪', '白い影', '赤いコート', '黒服', '白影', '赤鬼', '白い女', 'アカジョウ', '銀鈴堂の番人', '隊長'].map(x => T.nh2cShape(x)));
  const E = N.nh2Evidence, H = N.nh2WordHits, SH = '色あせた緑の作業着と革の前掛けを着けた小柄な人型の存在で、顔の代わりに赤い布を巻いた錠前が下がり、腰に鍵束を提げている';
  A(E('\u0001の作業着の裾が揺れた。\u0001は鍵束を鳴らした', SH).ok === true && E('\u0001の作業着の裾が揺れた。\u0001は鍵束を鳴らした', SH).words.join() === '作業着,鍵束', 'r5: two words of the 姿 text');
  A(E('\u0001の作業着の裾が揺れた。\u0001は鍵束を鳴らした', SH, true).why === 'FEW', 'r5 switched off = r4');
  A(E('\u0001は鍵束を鳴らした', SH).why === 'FEW' && E('\u0001の代わりに存在が動く。全身が揺れた', '顔の代わりに存在する全身').why === 'FEW', 'r5: one word / general words do not count');
  A(H('\u0001の看護服が揺れた', '青い看護服、看護の名札').join() === '看護服', 'r5: a word inside a longer word is not a second word');
  A(H('\u0002の作業着の袖を\u0001が掴んだ。\u0002は鍵束を鳴らした', SH).length === 0 && H('\u0001の前で、\u0002は作業着の裾を握った。錠前が鳴る', SH).join() === '錠前', 'r5: 「(another)の作業着」 / a sentence about someone else only');
  A(E('\u0001は四本の脚で立っている。楕円の殻に縦の筋がある', '楕円の殻に縦の筋があり、黒い六本の脚').why === 'CONFLICT_LEGS', 'r5: a contradicted count is refused even with two words');
  A(N.nh2Words('看護服と琺瑯のナース帽、顔の代わりにベル').join() === 'ナース,ベル,琺瑯,看護服', 'nh2Words', N.nh2Words('看護服と琺瑯のナース帽、顔の代わりにベル')); }
// 7b) the root answer: nh2c: 1 → NH2c on; no nh2c → off
{ const c = box({}, { rootJson: { workerBuild: 'v46.68-nh2c', nh2: 'nh2', nh2c: 1 } }), N = c.__v292DfixNH1; N.nh2On(); await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r));
  A(N.nh2On() === true && N.nh2cOn() === true, 'root nh2c: 1 → on');
  const d = box({}, { rootJson: { workerBuild: 'v46.66-nh2b', nh2: 'nh2' } }), M = d.__v292DfixNH1; M.nh2On(); await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r));
  A(M.nh2On() === true && M.nh2cOn() === false, 'root without nh2c → NH2 on, NH2c off');
  const e = box({}, { rootJson: { workerBuild: 'v46.68-nh2c', nh2: 'nh2', nh2c: 0 } }), L = e.__v292DfixNH1; L.nh2On(); await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r));
  A(L.nh2cOn() === false, 'root nh2c: 0 (Worker kill) → off'); }
console.log(fail ? 'FAIL nh2 ' + fail + '/' + n : 'OK nh2 ' + n + ' checks');
process.exit(fail ? 1 : 0);
