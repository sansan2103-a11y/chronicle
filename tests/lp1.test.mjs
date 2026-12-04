// LP1 (水守町 長期プレイ 2026-12-04, Codex / Astra reproductions): synthetic data only, vm sandbox, no network.
//   LP1a fix277 NAMING1: a bare leading word (「段差、あるよ」) is no self-naming; 名字だけど／所属の 〜です are; the 段差 chain no longer links.
//   LP1f MIDICON: negation, owner of a look phrase (た-form vs て-form), longer look words, last garment wins, the next sentence, absence.
//   LP1g LEAK1 (r2): 「名前|姿勢:…|感情:…」 lines are counted only by default; removed with the test key v292DfixLP1gOn (not quotes, not a table, not when the text would be empty).
//   LP1e fix377: hiragana わし is counted (not こわしは).
//   Every kill switch restores the old output.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fail = 0, n = 0; const A = (c, m, d) => { n++; if (!c) { fail++; console.log('FAIL', m, d === undefined ? '' : JSON.stringify(d).slice(0, 400)); } };
function box(file, ls0, extra) {
  const ls = Object.assign({}, ls0 || {});
  const ctx = Object.assign({ console: { log() {}, warn() {}, error() {} }, localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: k => { delete ls[k]; } },
    document: { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, getElementById() { return null; }, readyState: 'loading', createElement() { return { style: {}, setAttribute() {}, appendChild() {} }; }, body: { appendChild() {} } },
    setTimeout() {}, setInterval() {}, clearTimeout() {}, MutationObserver: function () { this.observe = () => {}; }, navigator: { userAgent: 'unit' }, location: { href: '', search: '' } }, extra || {});
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx); return ctx;
}
// ---- LP1a
{
  const names = (c, off) => box('v292Dfix277-quasi-pack.js', off ? { v292DfixLP1aOff: '1' } : {}).__v292Dfix277Naming1.names(c).map(o => o.w);
  A(names('段差、あるよ').length === 0, 'LP1a bare leading word', names('段差、あるよ'));
  A(names('段差、あるよ', true).indexOf('段差') >= 0, 'LP1a kill = old');
  A(JSON.stringify(names('……ああ。名字だけど、志賀です')) === '["志賀"]', 'LP1a myoji', names('……ああ。名字だけど、志賀です'));
  A(JSON.stringify(names('町内会の佐伯です')) === '["佐伯"]', 'LP1a affiliation', names('町内会の佐伯です'));
  A(names('あの人は町内会の佐伯です').length === 0, 'LP1a other person');
  A(names('森田です。この公民館の管理をしてます').indexOf('森田') >= 0, 'LP1a 森田です');
  A(names('……みお。三田みお。').indexOf('みお') >= 0, 'LP1a restated');
  A(names('み、美咲。').length === 0, 'LP1a r2: a stutter alone is no self-naming', names('み、美咲。'));
  A(names('あ、段差').length === 0 && names('志賀ですか？').length === 0, 'LP1a interjection / question');
  const S = () => ({ cast: { hero: { name: '篠原 澪' }, npcs: [{ name: '柊 真白' }] }, turns: [
    { narrative: '作業着の年配の女性が保健室の奥から顔を出した。', playerText: '', _convSays: [{ who: '作業着の年配の女性', say: '先生？ あたしは用務員。' }] },
    { narrative: '作業着の年配の女性は台車を押す。段差の手前で止まった。', playerText: '段差で台車が揺れないよう押す', _convSays: [{ who: '作業着の年配の女性', say: '段差、あるよ' }] }], save() {} });
  const on = box('v292Dfix277-quasi-pack.js', {}, { S: S() }), off = box('v292Dfix277-quasi-pack.js', { v292DfixLP1aOff: '1' }, { S: S() });
  A(on.__v292Dfix277Naming1.turn(on.S.turns[1], 1) === 0, 'LP1a chain: no link');
  A(off.__v292Dfix277Naming1.turn(off.S.turns[1], 1) === 1, 'LP1a chain: kill reproduces the old link');
  // r2: "asked" = the question is put to the speaker of the line (player's input for the first line of the turn / the line just before by someone else)
  const G = (t1) => ({ cast: { hero: { name: '篠原 澪' }, npcs: [{ name: '柊 真白' }] }, turns: [
    { narrative: '夜間警備の若い男が懐中電灯を向けた。', playerText: '', _convSays: [{ who: '夜間警備の若い男', say: 'そこで止まって' }] }, t1], save() {} });
  const run = (t1) => { const c = box('v292Dfix277-quasi-pack.js', {}, { S: G(t1) }); return c.__v292Dfix277Naming1.turn(c.S.turns[1], 1); };
  const NAR = '夜間警備の若い男は名札を指で叩いた。志賀は懐中電灯を下げた。';
  A(run({ narrative: NAR, playerText: 'あなたの名前は？', _convSays: [{ who: '夜間警備の若い男', say: '志賀。' }] }) === 1, 'LP1a r2: asked by the player → the bare answer links');
  A(run({ narrative: NAR, playerText: '名前なんて知らない', _convSays: [{ who: '夜間警備の若い男', say: '志賀。' }] }) === 0, 'LP1a r2: 名前なんて知らない is no question');
  A(run({ narrative: NAR, playerText: '廊下を進む', _convSays: [{ who: '夜間警備の若い男', say: '志賀。' }] }) === 0, 'LP1a r2: not asked → no link');
  A(run({ narrative: NAR, playerText: '', _convSays: [{ who: '柊 真白', say: 'あの、お名前は？' }, { who: '夜間警備の若い男', say: '志賀。' }] }) === 1, 'LP1a r2: asked by the line just before (another speaker, the only two speakers of the turn)');
  A(run({ narrative: NAR, playerText: '', _convSays: [{ who: '美優', say: '寒い' }, { who: '柊 真白', say: 'あの、お名前は？' }, { who: '夜間警備の若い男', say: '志賀。' }] }) === 0, 'LP1a r3: three speakers in the turn → the addressee is not clear → no link');
  A(run({ narrative: '夜間警備の若い男は名札を指で叩き、志賀と名乗った。志賀は懐中電灯を下げた。', playerText: '廊下を進む', _convSays: [{ who: '美優', say: '寒い' }, { who: '夜間警備の若い男', say: '志賀。' }] }) === 1, 'LP1a r3: the narration says 「W と名乗った」 → links without a question');
  A(run({ narrative: NAR, playerText: 'あなたの名前は？', _convSays: [{ who: '柊 真白', say: '寒いね' }, { who: '夜間警備の若い男', say: '志賀。' }] }) === 0, 'LP1a r2: the question is not right before this line → no link');
  const A2 = box('v292Dfix277-quasi-pack.js', {}).__v292Dfix277Naming1; if (typeof A2.asks === 'function') A(A2.asks('君は誰だ？') && A2.asks('なんて呼べばいい') && !A2.asks('名前を忘れたんだ') && !A2.asks('いい天気だ'), 'LP1a r2: asks()');
}
// ---- LP1f
{
  const T = off => box('v292DfixMIDICON-auto-icon.js', off ? { v292DfixLP1fOff: '1' } : {}).__v292DfixMIDICON.__t;
  const t = T(false), o = T(true);
  A(t.appearanceFrom(['右眉に切れ目のある短髪の制服姿の少年で、片耳に補聴器をつけている']) === '眉に切れ目、短髪、制服、補聴器', 'LP1f words 1', t.appearanceFrom(['右眉に切れ目のある短髪の制服姿の少年で、片耳に補聴器をつけている']));
  A(t.appearanceFrom(['白い髭に濃紺のレインコートを着た老人']) === '白い髭、濃紺のレインコート、老人', 'LP1f words 2');
  A(o.appearanceFrom(['白い髭に濃紺のレインコートを着た老人']) === 'コート、老人', 'LP1f kill words');
  A(t.appearanceFrom(['青柳は眼鏡を掛けていない。黒髪だ']) === '黒髪' && t.appearanceFrom(['青柳は眼鏡を掛けている']) === '眼鏡', 'LP1f negation');
  A(t.appearanceFrom(['二本の角はない。翼を持たない。長い黒髪']) === '長い黒髪', 'LP1f negation 2');
  A(o.appearanceFrom(['二本の角はない。翼を持たない。長い黒髪']) === '二本の角、翼、長い黒髪', 'LP1f kill negation');
  A(t.appearanceFromOwn(['佐伯は丸眼鏡を掛けた森田に鍵を渡した'], ['佐伯'], false, ['森田'], '') === '' && t.appearanceFromOwn(['佐伯は丸眼鏡を掛けて森田に鍵を渡した'], ['佐伯'], false, ['森田'], '') === '丸眼鏡', 'LP1f owner');
  A(t.appearanceFromOwn(['青柳は赤いコートを着ていた', '青柳は白いコートに着替えた'], ['青柳'], false, [], '') === '白いコート', 'LP1f last garment');
  A(t.lp1fAbsent('志賀はまだ来ていないよ', 0, '志賀') && !t.lp1fAbsent('志賀は入口に立った', 0, '志賀') && t.lp1fAbsent('古い写真に志賀が写っていた', 2, '志賀'), 'LP1f absent');
  const S = { cast: { hero: { character_id: 'ch_h', name: '篠原 澪' }, npcs: [{ character_id: 'ch_m', name: '森田' }] }, turns: [
    { narrative: '青柳は入口に立った。黒いジャケットを着ている。' }, { narrative: '青柳は丸眼鏡を掛けた森田に鍵を渡した。' }, { narrative: '志賀はまだ来ていない。青柳が頷いた。短髪が揺れる。' }] };
  const r = () => ({ v: 1, day: 'x', acct: 0, st: {} });
  const p1 = t.select(S, r(), 's1', [{ handle: '青柳', importance: '高', kind: '人物', appr: '' }]).picked, p0 = o.select(S, r(), 's1', [{ handle: '青柳', importance: '高', kind: '人物', appr: '' }]).picked;
  A(p1 && p1.appearance === '黒いジャケット、短髪', 'LP1f select', p1); A(p0 && p0.appearance === '眼鏡', 'LP1f select kill', p0);
  const S2 = { cast: { hero: { character_id: 'ch_h', name: '篠原 澪' }, npcs: [] }, turns: [{ narrative: '志賀は短髪だ。' }, { narrative: '志賀は短髪を掻いた。' }, { narrative: '志賀はまだ来ていない。' }] };
  A(t.select(S2, r(), 's2', [{ handle: '志賀', importance: '高', kind: '人物', appr: '' }]).considered[0].why === 'NOT_IN_LATEST', 'LP1f absent select');
}
// ---- LP1g
{
  const g = off => box('v292DfixLEAK1-nonstory-lines.js', off ? { v292DfixLP1gOff: '1' } : {}).__v292DfixLEAK1.gate;
  const nar = '澪は台車を押した。\n篠原澪|姿勢:台車越しに前方を見ている|感情:早く離れたい\n柊真白|姿勢:左足を浮かせている|感情:不安\n「……平気」と真白が言った。\n時刻表|発車:22時|到着:23時';
  const gOn = box('v292DfixLEAK1-nonstory-lines.js', { v292DfixLP1gOn: '1' }).__v292DfixLEAK1.gate;
  A(g(false)(nar, null, null) === nar, 'LP1g r2: default = count only (the text is not changed)');
  A(gOn(nar, null, null) === '澪は台車を押した。\n「……平気」と真白が言った。\n時刻表|発車:22時|到着:23時', 'LP1g r2: removed only with the test key', gOn(nar, null, null));
  A(box('v292DfixLEAK1-nonstory-lines.js', { v292DfixLP1gOn: '1', v292DfixLP1gOff: '1' }).__v292DfixLEAK1.gate(nar, null, null) === nar, 'LP1g kill');
  A(gOn('篠原澪|姿勢:立っている|感情:怖い', null, null) === '篠原澪|姿勢:立っている|感情:怖い', 'LP1g never empty');
  A(gOn('「篠原澪|姿勢:立つ|感情:怖い」と書かれていた', null, null) === '「篠原澪|姿勢:立つ|感情:怖い」と書かれていた', 'LP1g quote kept');
}
// ---- LP1e
{
  const src = fs.readFileSync(path.join(root, 'v292Dfix377-voice-anchor.js'), 'utf8');
  for (const off of [false, true]) {
    const ls = off ? { v292DfixLP1eOff: '1' } : {}; const localStorage = { getItem: k => ls[k] || null };   // eslint-disable-line
    const RE = new Function('return ' + src.match(/var FP_RE = (\/.*\/g);/)[1])();
    const lp1eSkip = new Function('localStorage', src.match(/function lp1eSkip[^\n]*/)[0] + '; return lp1eSkip;')(localStorage);
    const c = t => { const o = []; let m; RE.lastIndex = 0; while ((m = RE.exec(t))) { if (lp1eSkip(m[1], t, m.index)) continue; o.push(m[1]); } return o.join(','); };
    if (!off) A(c('台車はわしが押す') === 'わし' && c('わしの店だ') === 'わし' && c('こわしは駄目') === '' && c('わしづかみ') === '' && c('わたしは') === 'わたし', 'LP1e わし');
    else A(c('台車はわしが押す') === '' && c('わたしは') === 'わたし', 'LP1e kill');
  }
}
console.log(fail ? 'FAIL lp1 ' + fail + '/' + n : 'OK lp1 ' + n + ' checks');
process.exit(fail ? 1 : 0);
