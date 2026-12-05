// RECUR1 (test-only key): one sentence near the input naming up to 3 phrasings that recur in the recent narration. Synthetic body only, no network.
// usage: node tests/recur1.test.mjs [site] [baseFile]   (baseFile = the previous v292DfixLEAN1-lean-sys.js; when given, without the key the output must be byte-identical to it)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)); const SITE = process.argv[2] || path.join(HERE, '..'); const BASE = process.argv[3] || '';
let n = 0, fail = 0; const A = (c, name, d) => { n++; if (!c) { fail++; console.log('FAIL ' + name, d === undefined ? '' : JSON.stringify(d).slice(0, 400)); } };
function load(file, ls) { const store = Object.assign({}, ls); const w = { localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } }, console: { log() {}, warn() {}, error() {} }, setTimeout, clearTimeout, Date, JSON, Math };
  w.window = w; new Function('window', 'self', fs.readFileSync(file, 'utf8'))(w, w); return w.__v292DfixLEAN1; }
const SYS = '＜あなたの役割＞\nあなたは物語の語り手。\n\n【出力の形式】\n台詞は <say who="名前">…</say> に書く。';
const T1 = 'ゴウは板から肩を抜かないまま、首だけ伸ばした。\n<say who="ゴウ">早くしろ、板がもたない</say>\nナギの四本の腕が軋み、支える三本に力がこもる。\n風が段の下から上がってきた。';
const T2 = 'ゴウは板から肩を抜かないまま、声だけ落とした。\n<say who="ゴウ">早くしろ、板がもたない</say>\nナギの四本の腕が軋み、支える三本に力が戻った。\nハルは紙の端に指を伸ばした。';
const T3 = '「早くしろ、板がもたない」\nゴウは板から肩を抜かないまま、首だけ回した。ナギの四本の腕が軋み、一本が宙で止まる。\nユキは台車の取っ手から手を離さず、灯りだけを寄せた。';
const mk = (scenes, input, extra) => { const U = Object.assign({ cast: { protagonist: { name: 'ハル' }, npcs: [{ name: 'ゴウ' }, { name: 'ナギ' }, { name: 'ユキ' }] }, currentInput: { type: 'DO', text: input || '紙を拾い上げる' }, recentScenes: scenes.map((t) => ({ input: { type: 'DO', text: 'x' }, narrative: t })), deltaInstruction: '上記入力の直後から描写してください。' }, extra || {});
  return JSON.stringify({ model: 'x', messages: [{ role: 'system', content: SYS }, { role: 'user', content: JSON.stringify(U, null, 2) + '\n\n━━━\n【プレイヤー入力の逐語反映 — 厳守】' }] }); };
const F = path.join(SITE, 'v292DfixLEAN1-lean-sys.js'); const K = { v292DfixRECUR1On: '1' };
const run = (file, ls, body) => { const m = load(file, ls); const raw = m.fromBody(body); const j = JSON.parse(raw); const head = j.messages[1].content.split('\n\n━')[0]; let o = null; try { o = JSON.parse(head); } catch (e) {} return { raw, o, sys: j.messages[0].content, m }; };
const seg = (o) => ((o && o.deltaInstruction.match(/（直近の回で同じ言い回しが続いている: (.*?)。今回の本文では/) || [])[1] || ''); const phs = (o) => (seg(o).match(/「([^」]+)」/g) || []).map((p) => p.slice(1, -1));
const B3 = mk([T1, T2, T3]);
const off = run(F, {}, B3), on = run(F, K, B3);
A(!/直近の回で同じ言い回しが続いている/.test(off.raw), 'without the key: no sentence');
A(on.o && /（直近の回で同じ言い回しが続いている: 「[^」]+」/.test(on.o.deltaInstruction) && /今回の本文ではこの言い回しを使わない。その人物や物に変化が無いなら、今回は書かなくてよい。）$/.test(on.o.deltaInstruction), 'with the key: one sentence at the end of the instruction next to the input', on.o && on.o.deltaInstruction);
{ const ph = phs(on.o); A(ph.length >= 2 && ph.length <= 3, '2-3 phrasings', ph); A(ph.some((p) => p.indexOf('板から肩を抜かないまま') >= 0), 'the posture restated in all three turns is named', ph); A(ph.some((p) => p.indexOf('四本の腕が軋み') >= 0), 'the second recurring phrasing is named', ph);
  A(!ph.some((p) => /早くしろ/.test(p)), 'dialogue is not counted (tagged or in 「」)', ph); A(!ph.some((p) => /取っ手から手を離さず/.test(p)), 'a phrasing that appears once is not named', ph); A(ph.every((p) => p.length >= 8 && p.length <= 18), '8-18 characters each', ph); }
A(on.sys === off.sys && on.o && JSON.stringify(Object.assign({}, on.o, { deltaInstruction: off.o.deltaInstruction })) === JSON.stringify(off.o), 'only deltaInstruction changes');
A(on.m.recur.stats().add === 1 && on.m.stats().last.recur >= 2, 'stats count it');
{ const r = run(F, K, mk([T1, '風が強くなった。紙が舞い上がって、廊下の奥へ飛んでいく。', 'ユキは靴の紐を結び直してから、階段を一段ずつ下りていった。'])); A(!/直近の回で同じ言い回し/.test(r.raw), 'nothing recurs in the latest turn: no sentence'); }
{ const r = run(F, K, mk([T3])); A(!/直近の回で同じ言い回し/.test(r.raw), 'one recent turn only: no sentence'); }
{ const r = run(F, K, mk([T1, T2, T3], 'ゴウは板から肩を抜かないまま、こちらを見る')); const ph = seg(r.o); A(!/板から肩を抜かないまま/.test(ph), "a phrasing that is in the player's own input is not named", ph); }
{ const r = run(F, K, mk([T1 + T1, T2, T3])); const again = load(F, K).fromBody(r.raw); A((again.match(/直近の回で同じ言い回しが続いている/g) || []).length === 1, 'a second pass does not add the sentence again'); }
{ const many = ['赤い旗が風に鳴っている、青い旗が柱に巻きついた、白い旗が床に落ちている、黒い旗が窓に貼りついた、', '赤い旗が風に鳴っている、青い旗が柱に巻きついた、白い旗が床に落ちている、黒い旗が窓に貼りついた、']; const r = run(F, K, mk(many)); A(phs(r.o).length === 3, 'at most 3 phrasings', phs(r.o)); }
{ const r = run(F, K, mk([T1, T2, T3], '', { recentScenes: 'x' })); A(!/直近の回で同じ言い回し/.test(r.raw), 'an unexpected shape is left alone'); }
if (BASE) { A(run(BASE, {}, B3).raw === off.raw, 'without the key: byte-identical to the previous module'); A(run(BASE, { v292DfixSLIM2Off: '1' }, B3).raw === run(F, { v292DfixSLIM2Off: '1' }, B3).raw, 'without the key (SLIM2 kill): byte-identical to the previous module'); }
console.log(fail ? 'FAIL recur1 ' + fail + '/' + n : 'OK recur1 ' + n + ' checks'); process.exit(fail ? 1 : 0);
