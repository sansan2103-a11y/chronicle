// REACT2 (the scream rule, mode '8' of REACT1) — synthetic body only, no network.
// usage: node tests/react2.test.mjs [site] [baseFile]   (baseFile = the previous v292DfixLEAN1-lean-sys.js; when given, the '4' output must be byte-identical to it)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)); const SITE = process.argv[2] || path.join(HERE, '..'); const BASE = process.argv[3] || '';
let n = 0, fail = 0; const A = (c, name, d) => { n++; if (!c) { fail++; console.log('FAIL ' + name, d === undefined ? '' : JSON.stringify(d).slice(0, 300)); } };
function load(file, ls) { const store = Object.assign({}, ls); const w = { localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } }, console: { log() {}, warn() {}, error() {} } };
  w.window = w; new Function('window', 'self', fs.readFileSync(file, 'utf8'))(w, w); return w.__v292DfixLEAN1; }
const SYS = '＜あなたの役割＞\nあなたは物語の語り手。\n\n【出力の形式】\n台詞は <say who="名前">…</say> に書く。\n\n【文体の基本ルール】\n外される見出し。\n\n【状態の出力】\n<state who="名前" からだ="…"/>';
const U = { cast: { protagonist: { name: 'ソラ' }, npcs: [{ name: 'ハル' }] }, currentInput: { type: 'DO', text: '支柱を押さえる' }, deltaInstruction: '上記入力「支柱を押さえる」の直後から描写してください。' };
const body = () => JSON.stringify({ model: 'x', messages: [{ role: 'system', content: SYS }, { role: 'user', content: JSON.stringify(U, null, 2) + '\n\n━━━\n【プレイヤー入力の逐語反映 — 厳守】' }] });
const F = path.join(SITE, 'v292DfixLEAN1-lean-sys.js');
const out = (file, ls) => { const m = load(file, ls); const j = JSON.parse(m.fromBody(body())); return { sys: j.messages[0].content, user: j.messages[1].content, raw: JSON.stringify(j) }; };
const R4 = 'その人物の最初の反応を声で書く', R8 = '痛み・恐怖・絶望を受けるときの声について', OLD = '（息、短い音、一語、途切れ、無言）', NEW = '（息、短い音、一語、途切れ、沈黙。体を壊されるほどの痛みや絶望の最初の一瞬だけは叫びになる）';
const d = out(F, {}), m4 = out(F, { v292DfixREACT1On: '4' }), m8 = out(F, { v292DfixREACT1On: '8' }), off = out(F, { v292DfixREACT1Off: '1' });
A(m4.user.includes(R4) && !m4.user.includes(R8) && m4.sys.includes(OLD) && !m4.sys.includes(NEW), "'4' = the previous sentence + the previous bracket");
A(m8.user.includes(R8) && !m8.user.includes(R4) && m8.sys.includes(NEW) && !m8.sys.includes(OLD), "'8' = the new sentence + the new bracket");
A(!/かぎかっこ/.test(m8.user.slice(m8.user.indexOf(R8) - 20)) && /台詞（<say>）/.test(m8.user), "'8' names the <say> form, not かぎかっこ");
A(!/大きく長く/.test(m8.user) && /一度だけ/.test(m8.user) && /こらえる性格の人物は叫ばないが、唸りや短い声を必ず台詞に書く/.test(m8.user), "'8' wording: once, no 'louder and longer', the stoic figure still voices");
{ const a = m4.user.replace(/（今回の本文で、誰かが斬られる[\s\S]*?この注意を当てない。）/, '@'), b = m8.user.replace(/（今回の本文で誰かが痛み[\s\S]*?この注意を当てない。）/, '@'); A(a === b && a.includes('@'), "user: '4' and '8' differ only in the one sentence"); }
A(m4.sys.replace(OLD, NEW) === m8.sys, "system: '4' and '8' differ only in the one bracket");
A(m8.user.length < m4.user.length && (m8.sys.length + m8.user.length) < (m4.sys.length + m4.user.length), "'8' is shorter in total", [m4.sys.length + m4.user.length, m8.sys.length + m8.user.length]);
A(!off.user.includes(R4) && !off.user.includes(R8) && off.sys.includes(OLD), 'kill v292DfixREACT1Off: no sentence, the previous bracket');
A(d.raw === m4.raw || d.raw === m8.raw, 'the default is one of the two forms');
{ const j = JSON.parse(m8.raw); const head = j.messages[1].content.split('\n\n━')[0]; let ok = false; try { ok = typeof JSON.parse(head).deltaInstruction === 'string'; } catch (e) {} A(ok, "'8': the user JSON still parses"); }
if (BASE) { const b0 = out(BASE, {}); A(b0.raw === m4.raw, "'4' is byte-identical to the previous module's default"); A(out(BASE, { v292DfixREACT1Off: '1' }).raw === off.raw, 'kill is byte-identical to the previous module'); }
console.log(fail ? 'FAIL react2 ' + fail + '/' + n : 'OK react2 ' + n + ' checks'); process.exit(fail ? 1 : 0);
