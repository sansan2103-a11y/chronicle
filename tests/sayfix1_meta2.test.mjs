// SAYFIX1: a speaker tag whose name alone is garbled is turned back into <say> before parsing. META2: output-about lines are counted only (text never changed).
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function boot(keys){ const store = Object.assign({}, keys); const win = { localStorage: { getItem: k => (k in store ? store[k] : null) }, console: { log(){} } }; win.window = win;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'v292DfixLEAK1-nonstory-lines.js'), 'utf8'), win); return win.__v292DfixLEAK1; }
let fail = 0; const A = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } };
const story = '紬が紙と律の顔を見比べた。\n';
{ const L = boot({});
  const r = { text: story + '<さよ who="渡瀬 紬">律さん、どっちから行くつもりなんですか</さよ>\n<state who="渡瀬 紬" からだ="座っている"/>' };
  L.pre(r, 'main');
  A(r.text.indexOf('<say who="渡瀬 紬">律さん、どっちから行くつもりなんですか</say>') >= 0 && r.text.indexOf('さよ') < 0, 'garbled name -> say');
  A(r.text.indexOf('<state who="渡瀬 紬" からだ="座っている"/>') >= 0, 'state tag untouched');
  A(L.status().sayfix === 1, 'counted once'); }
{ const L = boot({});
  const keep = ['<say who="冴">行きます</say>', '<react who="冴" 反応="頷く" 声="<say who=\'冴\'>はい</say>"/>', '<b who="x">y</b>', '<summary who="a">b</summary>', '<さよ who="冴">二行に\nまたがる</さよ>', '<さよ who="冴" 声="x">行きます</さよ>', '<さよ who="冴">行きます</say>', '彼は<あ>と言った。'];
  for (const k of keep){ const r = { text: story + k }; L.pre(r, 'main'); A(r.text === story + k, 'unchanged: ' + k); }
  for (const t of ['says', 'sya', 'セイ', '言']){ const r = { text: story + '<' + t + ' who="冴">行きます</' + t + '>' }; L.pre(r, 'main'); A(r.text === story + '<say who="冴">行きます</say>', 'typo fixed: ' + t); } }
{ const L = boot({ v292DfixSAYFIX1Off: '1' }); const t = story + '<さよ who="冴">行きます</さよ>'; const r = { text: t }; L.pre(r, 'main'); A(r.text === t, 'kill key: unchanged'); }
{ const L = boot({ v292DfixLEAK1Off: '1' }); const r = { text: story + '<さよ who="冴">行きます</さよ>' }; L.pre(r, 'main'); A(r.text === story + '<say who="冴">行きます</say>', 'works with LEAK1 off (independent)'); }
{ const L = boot({}); const M = L.core.metaMarks;
  const body = '律は紬を抱え上げた。砂利が爪先から離れる。\n「車に戻る。全員だ」\n冴は男の手首を離さないまま、半身だけ振り返った。';
  for (const t of ['（修正：状態タグ）', '（補足：出力タグのみ）', '（次の行動をお聞かせください）']){ const m = M((body + '\n' + t).split('\n')); A(m.tail === 1 && m.note === 0, 'tail: ' + t); }
  for (const t of ['（雨の音だけが残った）', '（……怖い）', '「（修正：状態タグ）」', '（修正：状態タグ）と冴は書いた。']){ const m = M((body + '\n' + t).split('\n')); A(m.tail === 0, 'not tail: ' + t); }
  A(M(('（修正：状態タグ）\n' + body).split('\n')).tail === 0, 'not at the end -> not tail');
  const d = M((body + '\n失礼しました。タグ記法のみ整えて再掲します\n' + body).split('\n')); A(d.note === 1 && d.dup === 1, 'apology + doubled body');
  const n = M((body + '\n失礼しました。タグ記法のみ整えて再掲します\n早瀬は開けた救急箱の蓋を閉じ、抱えて車の方へ先に歩き出した。振り返らずに後部座席を倒しておくと告げた。').split('\n')); A(n.note === 1 && n.dup === 0, 'apology without doubling');
  A(M((body + '\n「失礼しました。すぐに書き直します」').split('\n')).note === 0, 'dialogue line is not a note');
  // gate never changes the text for these
  const g1 = body + '\n（修正：状態タグ）'; A(L.gate(g1, null, null) === g1 && L.status().mtail === 1, 'gate: count only (tail)');
  const g2 = body + '\n失礼しました。タグ記法のみ整えて再掲します\n' + body; A(L.gate(g2, null, null) === g2 && L.status().mnote === 1 && L.status().mdup === 1, 'gate: count only (note/dup)'); }
console.log(fail ? ('FAILED ' + fail) : 'OK sayfix1_meta2'); process.exit(fail ? 1 : 0);
