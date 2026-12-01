// PLOT1 (test-only): scene material (present characters' wants + earlier threads) is placed right before deltaInstruction only when the key is set.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function boot(keys, store){ const ks = Object.assign({}, keys); const win = { localStorage: { getItem: k => (k in ks ? ks[k] : null) }, console: { log(){} }, __v292Dfix77Store: store || {} }; win.window = win;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'v292DfixPLOT1-scene-material.js'), 'utf8'), win); return win.__v292DfixPLOT1; }
let fail = 0; const A = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } };
const CONT = '続きを自然に進めてください。';
const turns = [
  { inputType: 'DO', playerText: '律は早瀬に命じた。『裏口の鍵を確かめてこい。戻ったら報告しろ』', narrative: '早瀬は頷き、廊下へ出ていった。' },
  { inputType: 'DO', playerText: '律は冴に封筒を渡した。『これは預かっておけ。まだ開けるな』', narrative: '冴は封筒を内ポケットにしまった。' },
  { inputType: 'STORY', playerText: CONT, inputKind: 'cont', narrative: '雨の音が強くなった。' },
  { inputType: 'DO', playerText: '律は紬に地図を見せた', narrative: ['紬は地図に顔を寄せた。', '冴が窓の外を見ている。'] },
  { inputType: 'SAY', playerText: 'この印の意味が分かるか', narrative: '紬は地図の印を指でなぞった。冴は黙って窓辺に立っている。' }
];
const mk = (text) => ({ cast: { protagonist: { name: '久遠 律' }, npcs: [{ name: '渡瀬 紬', desc: 'x' }, { name: '霧島 冴', desc: 'y' }, { name: '早瀬', desc: 'z' }] }, currentInput: { type: 'DO', text }, nowScene: { text: 'n' }, deltaInstruction: 'D' });
const store = { '渡瀬 紬': { honno: '律の役に立って、ここに置いてもらいたい' }, '霧島 冴': { mokuteki: '外の気配の正体を確かめたい', mikaiketsu: '先代を守れなかった負い目' }, '早瀬': { mokuteki: '指示を待つ' }, '久遠 律': { mokuteki: '主人公の目的' } };
{ const P = boot({}, store); const p = mk('律は立ち上がった'); const r = P.apply(p, { turns });
  A(r === p && !('sceneMaterial' in r), 'key off: same object, nothing added');
  const l = P.status().log[0]; A(l.wants === 2 && l.past >= 1 && l.items === undefined && l.mode === '', 'key off: counts only, no text kept'); }
{ const P = boot({ v292DfixPLOT1On: '1', v292DfixPLOT1Off: '1' }, store); const p = mk('x'); A(P.apply(p, { turns }) === p, 'kill wins'); }
{ const P = boot({ v292DfixPLOT1On: '1' }, store); const p = mk('律は立ち上がった'); const r = P.apply(p, { turns });
  const keys = Object.keys(r); A(keys.indexOf('sceneMaterial') === keys.indexOf('deltaInstruction') - 1, 'placed right before deltaInstruction');
  A(r.deltaInstruction === 'D' && r !== p && !('sceneMaterial' in p), 'deltaInstruction untouched, input object not mutated');
  const it = r.sceneMaterial.items;
  A(it.indexOf('冴がいま望んでいること：外の気配の正体を確かめたい') >= 0, 'want from state (purpose): ' + JSON.stringify(it));
  A(it.indexOf('紬がいま望んでいること：律の役に立って、ここに置いてもらいたい') >= 0, 'want from instinct when no purpose');
  A(!it.some(x => /早瀬がいま/.test(x)) && !it.some(x => /律がいま|主人公の目的/.test(x)), 'absent character, waiting value and the protagonist are not listed');
  A(it.some(x => x.indexOf('前にあったこと（5 回前）：律は早瀬に命じた。『裏口の鍵を確かめてこい。戻ったら報告しろ』') === 0), 'older request is nominated: ' + JSON.stringify(it));
  A(it.some(x => x.indexOf('前にあったこと（4 回前）：律は冴に封筒を渡した') === 0), 'older handed-over item is nominated');
  A(!it.some(x => /地図/.test(x)), 'what is active in the last turn is not nominated');
  A(it.join('').length <= 200 && it.length <= 4, 'within 4 lines / 200 chars');
  A(r.sceneMaterial.rule === P.core.RULE, 'normal turn: base rule only'); }
{ const P = boot({ v292DfixPLOT1On: '1' }, store); const p = mk(CONT); p.currentInput.type = 'STORY'; const r = P.apply(p, { turns });
  A(r.sceneMaterial.rule === P.core.RULE + P.core.RULE_CONT, 'continue turn: one more sentence in the rule'); }
{ const P = boot({ v292DfixPLOT1On: '1' }, {}); const p = mk('x'); const r = P.apply(p, { turns: turns.slice(3) });
  A(r === p, 'no material -> key not added, same object'); }
{ const P = boot({ v292DfixPLOT1On: '1' }, { '霧島 冴': { mikaiketsu: '先代を守れなかった負い目' } }); const p = mk('x'); const r = P.apply(p, { turns: turns.slice(3) });
  A(r.sceneMaterial && r.sceneMaterial.items.length === 1 && r.sceneMaterial.items[0] === '冴が抱えていること：先代を守れなかった負い目', 'unresolved item from state fills the thread slot'); }
{ const P = boot({ v292DfixPLOT1On: '1' }, store); const p = mk('x'); A(P.apply(p, { turns: [] }) === p && P.apply(p, null) === p, 'no turns / no state: unchanged'); }
// fix58 with the key off: byte-identical to the previous fix58 (git HEAD)
import { execSync } from 'node:child_process';
{ const prev = execSync('git show HEAD:v292Dfix58-prompt-rebuild.js', { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
  const run = (src, keys, withPlot) => { const ks = Object.assign({}, keys); const P = { _userExtensions: [], _sysExtensions: [], _parseExtensions: [] };
    const noop = () => {}; const win = { localStorage: { getItem: k => (k in ks ? ks[k] : null), setItem: noop, removeItem: noop }, console: { log: noop, warn: noop, error: noop },
      document: { addEventListener: noop, getElementById: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, appendChild: noop, setAttribute: noop }), head: { appendChild: noop }, documentElement: { appendChild: noop } },
      Planner: P, setTimeout: noop, setInterval: noop, addEventListener: noop, __v292Dfix77Store: store };
    win.window = win; win.self = win;
    if (withPlot) vm.runInNewContext(fs.readFileSync(path.join(root, 'v292DfixPLOT1-scene-material.js'), 'utf8'), win);
    vm.runInNewContext(src, win);
    const ext = P._userExtensions[P._userExtensions.length - 1]; if (!ext) return null;
    return ext({ user: JSON.stringify(mk('律は立ち上がった'), null, 2), state: { turns } }); };
  const cur = fs.readFileSync(path.join(root, 'v292Dfix58-prompt-rebuild.js'), 'utf8');
  const a = run(prev, {}, false), b = run(cur, {}, true), c = run(cur, { v292DfixPLOT1On: '1' }, true), d = run(cur, { v292DfixPLOT1On: '1' }, false);
  A(typeof a === 'string' && a.length > 100, 'fix58 harness ran');
  A(a === b, 'fix58 + PLOT1 loaded, key off: byte-identical to the previous fix58');
  A(a === d, 'fix58 without the PLOT1 file: byte-identical');
  if (typeof c === 'string') { const o = JSON.parse(c), k = Object.keys(o); A(o.sceneMaterial && k.indexOf('sceneMaterial') === k.indexOf('deltaInstruction') - 1, 'fix58 + key on: sceneMaterial right before deltaInstruction');
    const strip = x => { const y = JSON.parse(x); delete y.sceneMaterial; return JSON.stringify(y); }; A(strip(c) === strip(a), 'fix58 + key on: everything else identical'); } else A(false, 'fix58 + key on ran'); }
console.log(fail ? ('FAILED ' + fail) : 'OK plot1'); process.exit(fail ? 1 : 0);
