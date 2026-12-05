// SLIM2 (drop 6 duplicate lines + 1 section from the outgoing system prompt; on by default, the kill key = the previous bytes) — synthetic body only, no network.
// usage: node tests/slim2.test.mjs [site] [baseFile]   (baseFile = the previous v292DfixLEAN1-lean-sys.js; when given, with the kill key the output must be byte-identical to it)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)); const SITE = process.argv[2] || path.join(HERE, '..'); const BASE = process.argv[3] || '';
let n = 0, fail = 0; const A = (c, name, d) => { n++; if (!c) { fail++; console.log('FAIL ' + name, d === undefined ? '' : JSON.stringify(d).slice(0, 400)); } };
function load(file, ls) { const store = Object.assign({}, ls); const w = { localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } }, console: { log() {}, warn() {}, error() {} }, setTimeout, clearTimeout, Date, JSON, Math };
  w.window = w; new Function('window', 'self', fs.readFileSync(file, 'utf8'))(w, w); return w.__v292DfixLEAN1; }
/* a system prompt in the shape the page builds it (headings + bullet lines). Scene and names are made up. */
const L = {
  say2: '・キャラの発話は必ず <say who="名前"> で囲む。裸の「」だけのセリフを地の文に置かない。',
  word: '・同じ語や同じフレーズを機械的に連続で繰り返さない(強調でも2回まで)。',
  plain: '・平易で自然な日本語の小説の文体。難解な語彙・凝った比喩・翻訳調を避け、一文は短めに区切る。緊張感や情景は損なわない。',
  subj: '・主語と述語が実際に噛み合う組合せに（物理的に起きない主語-動詞や無理な使役/受身を避ける）。各文は述語で言い切り、原則1文1情報。',
  para: '・地の文は1段落1〜3文。情景・行動・心理・結果を1段落に詰め込まない。',
  short: '・セリフは短く生で、その人物固有の機微を出す。状況説明をセリフで代弁させない。' };
const PRIO = '【★最終判断の優先順位（指示が衝突したら必ずこの順で決める）★】\nこのメッセージには多くの指示がある。\n①破綻させない\n②連続性\n③前進\n④文体\n他のブロックが「最優先」と書いていても、衝突時はこの①〜④の順位を上位とする。';
const KEEP = { dash: '・ダッシュ「——」は原則つかわない（多くても1ターンに1回）。間や余韻は句点・短い一文・改行で作る。「……」は2回まで。体言止めを続けない。', each: '・各存在のセリフは性格・口調・核心欲求/恐怖から生まれる固有の言い回しにし、複数体で被らせない。', pain: '・激痛の最中は流暢に喋れず、声は途切れ単語になる。毎回同じ型・同じ絶叫にせず、その人物・その傷に固有の反応を書く。傷を受けた当事者の反応を最も濃く正面から描く。', motif: '・直前のターンと同じモチーフ（同じ物音・同じ台詞・同じ小道具）の繰り返しで場面を埋めない。', seed: '【プレイヤーの種】プレイヤーがDO/SAY/STORYで書き込む内容は、この物語の種である。', tag: '【話者タグの徹底（最優先）】声に出された発話はすべて <say who="登録名">セリフ</say> で囲む。',
  near1: '・セリフは短く、生で。', near2: '　・平易で自然な日本語の小説の文体。（字下げあり）', near3: '・キャラの発話は必ず <say who="名前"> で囲む。' };
const SYS = ['＜あなたの役割＞\nあなたは物語の語り手。', '【出力の形式（これだけは形式として守る）】\n台詞は <say who="名前">…</say> に書く。', '【プレイヤーの種】プレイヤーがDO/SAY/STORYで書き込む内容は、この物語の種である。',
  '【読ませ方】\n・重要な結果はセリフだけに置かず、地の文にも1文で残す。\n' + L.para + '\n・同じ描写を繰り返さない。', '【表記】\n・ルビ記法《…》を使わない。\n' + L.word,
  '【出力の掟】\n・状態ラベルは本文に書かない。\n' + L.say2 + '\n' + KEEP.near3 + '\n・語り部に徹する。', '【展開】\n・毎ターン、場面を一つ動かす。\n' + KEEP.motif,
  '【文体】\n' + L.plain + '\n' + KEEP.near2 + '\n・出来事は説明・要約で片づけず"見せる"。\n' + L.short + '\n' + KEEP.near1 + '\n' + KEEP.dash + '\n・地の文にMarkdownを使わない。',
  '【場にいる者は“生きている”】\n・場にいる全存在は意志を持ち、自分から考え動く。\n' + KEEP.each, '【描写の芯（具体・五感・反応）】\n・身体に出る兆候で見せる。\n' + L.subj + '\n' + KEEP.pain,
  PRIO, KEEP.tag].join('\n\n');
const U = { cast: { protagonist: { name: 'ソラ' }, npcs: [{ name: 'ハル' }] }, currentInput: { type: 'DO', text: '支柱を押さえる' }, deltaInstruction: '上記入力「支柱を押さえる」の直後から描写してください。' };
const body = (sys) => JSON.stringify({ model: 'x', messages: [{ role: 'system', content: sys || SYS }, { role: 'user', content: JSON.stringify(U, null, 2) + '\n\n━━━\n【プレイヤー入力の逐語反映 — 厳守】' }] });
const F = path.join(SITE, 'v292DfixLEAN1-lean-sys.js');
const out = (file, ls, sys) => { const m = load(file, ls); const j = JSON.parse(m.fromBody(body(sys))); return { sys: j.messages[0].content, user: j.messages[1].content, raw: JSON.stringify(j), st: m.stats() }; };
const on = out(F, {}), d = out(F, { v292DfixSLIM2Off: '1' }), kill = out(F, { v292DfixSLIM2On: '1', v292DfixSLIM2Off: '1' });
A(d.raw === kill.raw, 'the kill key wins over the on key');
A(on.raw !== d.raw && on.user === d.user, 'by default only the system text changes against the kill form');
A(out(F, { v292DfixSLIM2On: '1' }).raw === on.raw, 'the old on key changes nothing (already the default)');
{ let x = d.sys; for (const k of Object.keys(L)) { A(x.split(L[k] + '\n').length === 2 || x.endsWith(L[k]) || x.split(L[k]).length === 2, 'fixture has the line once: ' + k); x = x.replace(L[k] + '\n', '').replace('\n' + L[k], ''); }
  const i = x.indexOf('【★最終判断の優先順位'), m = /\n+(?=【[^】\n]{1,90}】)/.exec(x.slice(i + 1)); const cutTo = i + 1 + m.index; const lead = x.slice(0, i).match(/\n+$/)[0].length; x = x.slice(0, i - lead) + x.slice(cutTo);
  A(x === on.sys, 'the result is exactly: the previous text minus the 6 lines and the one section', [x.length, on.sys.length]); }
for (const k of Object.keys(L)) A(!on.sys.includes(L[k]), 'removed: ' + k);
A(!on.sys.includes('最終判断の優先順位'), 'removed: the priority section');
for (const k of Object.keys(KEEP)) A(on.sys.includes(KEEP[k]), 'kept: ' + k);
A(!/【[^】\n]{1,90}】\n*(?=【|$)/.test(on.sys.replace(/【プレイヤーの種】[^\n]*/, '').replace(/【話者タグの徹底（最優先）】[^\n]*/, '')), 'no heading is left without a line under it');
A(on.st.last && on.st.last.slim2 === 6 && !('slim2' in d.st.last), 'stats: 6 lines counted by default, nothing recorded with the kill key', [on.st.last, d.st.last]);
{ const part = out(F, {}, SYS.replace(L.plain, '・平易で、自然な日本語の小説の文体。')); A(part.st.last.slim2 === 5 && part.sys.includes('・平易で、自然な日本語の小説の文体。'), 'a line whose wording differs is left as it is (5 removed)'); }
A(JSON.parse(on.raw).messages.length === 2 && JSON.parse(on.raw).model === 'x', 'the request shape is unchanged');
if (BASE) { A(out(BASE, {}).raw === d.raw, 'kill key: byte-identical to the previous module'); A(out(BASE, { v292DfixREACT1On: '4' }).raw === out(F, { v292DfixREACT1On: '4', v292DfixSLIM2Off: '1' }).raw, "kill key ('4'): byte-identical to the previous module"); }
console.log(fail ? 'FAIL slim2 ' + fail + '/' + n : 'OK slim2 ' + n + ' checks'); process.exit(fail ? 1 : 0);
