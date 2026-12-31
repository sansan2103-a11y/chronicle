// Chronicle minimal regression set (public-safe).
// - no network, no secrets, no real saves: only reads the files of a site tree and runs pure functions on synthetic data.
// usage: node tests/run_all.mjs [site_dir]        (default: the repository root = the parent of tests/)
//        node tests/run_all.mjs [site_dir] --json  (machine-readable summary)
// exit code: 0 = all PASS, 1 = at least one FAIL, 2 = bad usage.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync as spawnSync0 } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { orderProblems } from './gateorder1.test.mjs';
import { recorder, judge } from './registry1.test.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const { spawn: spawnSync, ran } = recorder(spawnSync0, here);   // every start of a file in tests/ is recorded (name and exit code)
const args = process.argv.slice(2);
const asJson = args.includes('--json');
const site = path.resolve(args.find(a => !a.startsWith('--')) || path.join(here, '..'));
if (!fs.existsSync(path.join(site, 'index.html'))) { console.error('not a Chronicle site tree (index.html missing): ' + site); process.exit(2); }

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, detail: detail || '' }); };
const read = f => fs.readFileSync(path.join(site, f), 'utf8');

// ---------- 1. script tags (HTML comments excluded; same rule as docs/FIX_INDEX.md appendix A) ----------
function scripts(html) {
  const out = [];
  let i = 0;
  while (i < html.length) {
    if (html.startsWith('<!--', i)) { const j = html.indexOf('-->', i + 4); i = j < 0 ? html.length : j + 3; continue; }
    if (html.startsWith('<script', i) && /[\s>]/.test(html[i + 7] || '')) {
      const gt = html.indexOf('>', i), end = html.indexOf('</script>', gt);
      const tag = html.slice(i, gt + 1), m = tag.match(/\bsrc=["']([^"']+)["']/);
      if (m) { const src = m[1]; out.push({ file: src.split('?')[0], cb: (src.split('cb=')[1] || '') }); }
      i = end < 0 ? html.length : end + 9; continue;
    }
    i++;
  }
  return out;
}
const pages = {};
for (const p of ['index.html', 'home.html']) pages[p] = fs.existsSync(path.join(site, p)) ? scripts(read(p)) : null;
check('home.html exists', pages['home.html'] !== null);

const local = s => !/^https?:\/\//.test(s.file) && !s.file.startsWith('//');
const loaded = new Set();
for (const [p, list] of Object.entries(pages)) {
  if (!list) continue;
  const files = list.filter(local).map(s => s.file);
  files.forEach(f => loaded.add(f));
  const missing = files.filter(f => !fs.existsSync(path.join(site, f)));
  check(`${p}: every <script src> file exists (${files.length})`, missing.length === 0, missing.join(', '));
  const dup = files.filter((f, k) => files.indexOf(f) !== k);
  check(`${p}: no file loaded twice`, dup.length === 0, dup.join(', '));
  const html = files.filter(f => fs.existsSync(path.join(site, f)) && /^\s*<(!doctype|html)/i.test(fs.readFileSync(path.join(site, f), 'utf8').slice(0, 200)));
  check(`${p}: no loaded .js is actually HTML (SPA-fallback copy)`, html.length === 0, html.join(', '));
  const gp = orderProblems(read(p));
  check(`${p}: only the two listed parts (STORYOBS1, NDI1) are read before the Vault send gate`, gp.length === 0, gp.join(', '));
}

// ---------- 2. version label consistency (version.txt == BUILT in index.html == home build label) ----------
const ver = fs.existsSync(path.join(site, 'version.txt')) ? read('version.txt').trim() : '';
check('version.txt is present and non-empty', !!ver, ver);
const idx = read('index.html'), home = pages['home.html'] ? read('home.html') : '';
check('index.html contains the version label', !!ver && idx.includes(ver), ver);
check('home.html contains the version label', !!ver && home.includes(ver), ver);

// ---------- 3. syntax of every loaded .js (node --check) ----------
const bad = [];
for (const f of [...loaded].sort()) {
  const r = spawnSync(process.execPath, ['--check', path.join(site, f)], { encoding: 'utf8' });
  if (r.status !== 0) bad.push(f + ': ' + (r.stderr || '').split('\n').find(l => /Error/.test(l)));
}
check(`syntax: node --check over ${loaded.size} loaded .js files`, bad.length === 0, bad.slice(0, 5).join(' | '));

// ---------- 4. unit: EDIT-01 reconcile() on a synthetic turn ----------
try {
  const require = createRequire(import.meta.url);
  const f = path.join(site, 'v292DfixEDIT01-edit-reconcile.js');
  const api = require(f);
  const turn = { inputType: 'DO', _convSays: [{ who: 'A', say: 'こんにちは、旅の人' }, { who: 'B', say: 'ここは危ない' }] };
  const old = 'Aは笑った。「こんにちは、旅の人」\nBが言う。「ここは危ない」';
  const same = api.reconcile(turn, old, { oldNarr: old });
  check('EDIT-01: unchanged text keeps every card', same.changed === false && same.kept === 2 && same.dropped.length === 0, JSON.stringify({ changed: same.changed, kept: same.kept }));
  const cut = api.reconcile(turn, 'Aは笑った。「こんにちは、旅の人」', { oldNarr: old });
  check('EDIT-01: a line removed from the text drops only its card', cut.changed === true && cut.kept === 1 && cut.dropped.length === 1 && cut.says.length === 1 && cut.says[0].who === 'A', JSON.stringify({ kept: cut.kept, dropped: cut.dropped.length }));
} catch (e) {
  check('EDIT-01: module loads in node', false, String(e && e.message || e).slice(0, 160));
}

// ★MEMTALLY・MEMTRIAL（GPT #127-WF (3)）: 記憶の試験（5〜9）のサンドボックスに、試用の間だけの条件が見る Owner の /auth/me の答え（fix893 serverMe）を置く。
//   fix135 だけを読む試験には、条件の 1 か所（MEM2 の __v292DfixMEMTrial）が無いので、Owner と同じ答えを返す置き換えを置く（MEM2 を読む試験では MEM2 の本物が上書きする）。本物の条件は 10 の項目と t_memtally.cjs で見る。
const __mtOwner = (sb) => { const me = { accountId: 'acc1', entitlement: 'owner', status: 'active' }; if (!sb.__v292Dfix893) sb.__v292Dfix893 = { me: () => me, serverMe: () => me }; if (!sb.__v292DfixMEMTrial) sb.__v292DfixMEMTrial = { ok: () => true }; };
// ---------- 5. unit: MEM2 (long-term memory wiring, default OFF) on synthetic data ----------
try {
  const vm = (await import('node:vm')).default;
  const mk = (withMem2, ls, opt) => {
    const L = new Map(Object.entries(ls || {}));
    const P = { _extensions: [], _userExtensions: [], _parseExtensions: [] };
    const sb = { console: { log() {}, warn() {} }, setTimeout: () => 0, setInterval: () => 0, clearTimeout() {}, JSON, Math, Date,
      localStorage: { getItem: k => L.has(k) ? L.get(k) : null, setItem: (k, v) => L.set(k, String(v)), removeItem: k => L.delete(k) } };
    sb.window = sb; sb.Planner = P; vm.createContext(sb); __mtOwner(sb);
    sb.__chronicleDocumentStoryKey = (opt && opt.dk) || 'chr6_slot_mem2a'; sb.__v292Dfix246 = 1;
    sb.__v292Dfix697 = { status: () => ({ storyId: (opt && opt.sidNull) ? null : ((opt && opt.sid) || 'mem2a') }) };
    if (withMem2) vm.runInContext(read('v292DfixMEM2-longmem-wire.js'), sb);
    vm.runInContext(read('v292Dfix58-prompt-rebuild.js'), sb);
    return { sb, L, ext: P._userExtensions[P._userExtensions.length - 1] };
  };
  const turns = Array.from({ length: 6 }, (_, i) => ({ inputType: 'DO', playerText: '行動' + (i + 1), narrative: '本文' + (i + 1) + 'の場面。' }));
  const state = { turns, scene: { loc: '港' }, cast: { hero: { name: '凪' }, npcs: [] } };
  const user = JSON.stringify({ currentInput: { type: 'DO', text: '扉を開ける' }, storySoFar: 'x' });
  const longEv = Array.from({ length: 30 }, (_, i) => ({ turnIdx: i % 6, importance: 3, event: '出来事' + i + 'が起きた。'.repeat(3) }));
  const MEM = { 'chr6_v292Dfix135_last_slot_mem2a': '3', 'chr6_v292Dfix135_sum_slot_mem2a': '凪は港に着いた。<react who="千代">驚き</react> react who=千代 あらすじの文。', 'chr6_v292Dfix137_ev_slot_mem2a': JSON.stringify(longEv.concat([{ turnIdx: 5, importance: 3, event: '最新の出来事<state who="凪">' }])) };
  /* r2: the memory is written after the page loaded (as fix135 does), so MEM2 sees it built from empty in this session; opt.pre = it already existed at load */
  const run1 = (withMem2, ls, opt) => { opt = opt || {}; const keys = Object.assign({}, ls); const mem = {}; for (const k of Object.keys(keys)) if (/^chr6_v292Dfix13/.test(k)) { mem[k] = keys[k]; if (!opt.pre) delete keys[k]; } const x = mk(withMem2, keys, opt); for (const k of Object.keys(mem)) x.L.set(k, mem[k]); return { out: x.ext({ user, state }), sb: x.sb }; };
  const off0 = run1(false, MEM), off1 = run1(true, Object.assign({ v292DfixMEM2cOff: '1' }, MEM));   /* rec4: arm C is default ON now; these checks isolate arm A with the C kill key */
  check('MEM2: keys off — the user sent is byte-identical with and without the module', off0.out === off1.out && !/memoryNotes/.test(off1.out) && JSON.parse(off1.out).recentScenes.length === 2, '');
  const mis = run1(true, Object.assign({ v292DfixMEM2aOn: '1', v292DfixMEM2cOff: '1' }, MEM), { sid: 'other' });
  check('MEM2-A: story id mismatch adds nothing (skip ID_MISMATCH)', mis.out === off0.out && mis.sb.__v292DfixMEM2.stats().a.skip.ID_MISMATCH === 1, JSON.stringify(mis.sb.__v292DfixMEM2.stats().a));
  const a = run1(true, Object.assign({ v292DfixMEM2aOn: '1', v292DfixMEM2cOff: '1' }, MEM)); const pa = JSON.parse(a.out); const t = pa.memoryNotes && pa.memoryNotes.text || '';
  check('MEM2-A: memoryNotes after the background, at most 800 chars, the newest event kept', t.length > 0 && t.length <= 800 && /最新の出来事/.test(t) && Object.keys(pa).indexOf('memoryNotes') === Object.keys(pa).indexOf('storySoFar') + 1 + (pa.earlierFacts ? 1 : 0) && a.sb.__v292DfixMEM2.last().a.chars === t.length, String(t.length));
  check('MEM2-A: tags and attribute-like strings removed (<…>, react who=)', !/[<>]|who\s*=|react who/.test(t), t.slice(0, 80));
  const pre = run1(true, Object.assign({ v292DfixMEM2aOn: '1', v292DfixMEM2cOff: '1' }, MEM), { pre: true });
  check('MEM2-A r2: memory already present at load (e.g. moved from the shared chr6 keys by fix246) is not sent (NOT_SESSION_BUILT)', pre.out === off0.out && pre.sb.__v292DfixMEM2.stats().a.skip.NOT_SESSION_BUILT === 1, JSON.stringify(pre.sb.__v292DfixMEM2.stats().a.skip));
  const unk = run1(true, Object.assign({ v292DfixMEM2aOn: '1', v292DfixMEM2cOff: '1' }, MEM), { sidNull: true });
  check('MEM2-A r2: unknown story id (fix697 storyId null) adds nothing (ID_UNKNOWN)', unk.out === off0.out && unk.sb.__v292DfixMEM2.stats().a.skip.ID_UNKNOWN === 1, '');
  const jp = run1(true, Object.assign({ v292DfixMEM2aOn: '1', v292DfixMEM2cOff: '1' }, MEM, { 'chr6_v292Dfix135_sum_slot_mem2a': '凪は港に着いた。【内部】千代が犯人。（AIへの指示：伏せる）[[秘密]]状態ラベル 次の文。', 'chr6_v292Dfix137_ev_slot_mem2a': JSON.stringify([{ turnIdx: 2, importance: 3, event: '鍵を受け取った【システム】次は裏切る' }]) })); const tj = JSON.parse(jp.out).memoryNotes.text;
  check('MEM2-A r2: Japanese internal markers removed (【内部】…, （AIへの指示：…）, [[…]], LEAK1 labels)', /港に着いた/.test(tj) && /次の文/.test(tj) && !/内部|犯人|指示|秘密|状態ラベル|システム|裏切る/.test(tj) && /鍵を受け取った/.test(tj), tj.slice(0, 80));
  { const cl = jp.sb.__v292DfixMEM2.clean; const keep = ['凪は（メモを取りながら）頷いた。', '医者は（注射の痕を確かめて）黙った。', '千代は（指示を待つように）立っていた。', '湊斗は（ルールを守れ、と言われて）従った。', '（出力を抑えた灯りの下で）二人は話した。', '【注目】鍵が消えた。次の朝、凪は出発した。', 'システム手帳を開いた。メモに「GM」と書いた。'];
    const bad = keep.filter(x => cl(x) !== x);
    check('MEM2-A r3: ordinary narration with （メモ…）（注射…）【注目】 etc. is kept as is (only label-only brackets or label + colon are removed)', bad.length === 0 && cl('【内部】凪は実は王女。次に村へ行く。') === '次に村へ行く。' && cl('（AIへの指示：主人公を殺さない）') === '', bad.join(' / ')); }
  const c = run1(true, Object.assign({ v292DfixMEM2cOn: '1' }, MEM)); const pc = JSON.parse(c.out);
  check('MEM2-C: recentScenes is 4 turns (2 when off)', pc.recentScenes.length === 4 && pc.recentScenes[0].narrative === '本文3の場面。' && !pc.memoryNotes, String(pc.recentScenes.length));
  { const st2 = { turns: [{ inputType: 'SAY', playerText: 'a', narrative: '冴は振り向いた。\n「下がって。」\n律は頷く。「わかった」と言い、「看板」を見た。', dialogues: [{ speaker: '霧島 冴', text: '下がって。' }, { speaker: '瀬名 律', text: 'わかった' }, { speaker: '???', text: '看板' }] }], scene: { loc: '港' }, cast: { hero: { name: '律' }, npcs: [] } };
    const xo = mk(true, { v292DfixRSTAG1Off: '1' }, {}), xn = mk(true, {}, {});   /* ym10: default ON */
    const o1 = JSON.parse(xo.ext({ user, state: st2 })), n1 = JSON.parse(xn.ext({ user, state: st2 }));
    check('RSTAG1: kill key — narrative unchanged; default — confirmed speakers are wrapped as say tags, unknown speaker stays bare', o1.recentScenes[0].narrative === st2.turns[0].narrative && n1.recentScenes[0].narrative === '冴は振り向いた。\n<say who="霧島 冴">下がって。</say>\n律は頷く。<say who="瀬名 律">わかった</say>と言い、「看板」を見た。', n1.recentScenes[0].narrative); }
  { const d0 = JSON.parse(run1(true, Object.assign({}, MEM)).out), k0 = JSON.parse(run1(true, Object.assign({ v292DfixMEM2cOff: '1' }, MEM)).out);
    check('MEM2-C rec4: default is 4 turns; kill v292DfixMEM2cOff gives 2', d0.recentScenes.length === 4 && k0.recentScenes.length === 2, d0.recentScenes.length + '/' + k0.recentScenes.length); }
} catch (e) {
  check('MEM2: fixtures run in node', false, String(e && e.stack || e).slice(0, 200));
}

const __mtIndex = read('index.html');
const __mtApi = (vm, sb) => {
  sb.TextEncoder = TextEncoder;
  const begin = __mtIndex.indexOf('background(url,key,payload,kind,cb){');
  const stop = __mtIndex.indexOf('normalize(raw)', begin);
  if (begin < 0 || stop <= begin) throw Error('Api.background missing');
  vm.runInContext('const Api = {' + __mtIndex.slice(begin, stop) + '};', sb);
};
// ---------- 6. unit: MEM3 (long-term memory rebuild prompt; MEM3b notes order), default OFF ----------
try {
  const vm = (await import('node:vm')).default;
  const lm = (ls) => {
    const L = new Map(Object.entries(Object.assign({ chr6: JSON.stringify({ cfg: { orKey: 'k' } }) }, ls || {}))); const sent = [];
    class XHR { open() {} setRequestHeader() {} send(b) { sent.push(b); } }
    const sb = { console: { log() {}, warn() {} }, setTimeout: () => 0, setInterval: () => 0, JSON, Math, Date, XMLHttpRequest: XHR, addEventListener() {}, document: { hidden: false, addEventListener() {} },
      localStorage: { getItem: k => L.has(k) ? L.get(k) : null, setItem: (k, v) => L.set(k, String(v)), removeItem: k => L.delete(k) } };
    sb.window = sb; vm.createContext(sb); __mtOwner(sb); sb.__CHR_MODEL_REGISTRY = { primary: () => 'm/x' };
    sb.S = { turns: [0, 1, 2, 3].map(i => ({ playerText: '入力' + i, narrative: '本文' + i + '。高瀬和也は市役所の福祉課のケアマネだと名乗った。' })), scene: { loc: '店' } };
    __mtApi(vm, sb); vm.runInContext(read('v292Dfix135-longmem.js'), sb); sb.__longmem.rebuild(); return { sb, sent };
  };
  const off = lm({}), on = lm({ v292DfixMEM3On: '1' }), kill = lm({ v292DfixMEM3On: '1', v292DfixMEM3Off: '1' });
  const pOff = JSON.parse(off.sent[0]).messages[0].content, pOn = JSON.parse(on.sent[0]).messages[0].content, pKill = JSON.parse(kill.sent[0]).messages[0].content;
  check('MEM3: off and kill — the rebuild prompt is unchanged (MEM3 returns the same string)', pOff === pKill && off.sb.__v292DfixMEM3.prompt(pOff) === pOff && !/確定：/.test(pOff), '');
  const wiLine = (p) => (p.match(/ {2}"worldinfo": [^\n]*\n/) || [''])[0];
  check('MEM3: on — summary/events/rules rewritten (確定/未定), the worldinfo spec line and its rule are byte-identical', /確定：/.test(pOn) && /未定：/.test(pOn) && !/Update\/replace previous summary entirely/.test(pOn) && wiLine(pOn) === wiLine(pOff) && wiLine(pOff).length > 0 && /Merge new worldinfo entries with old/.test(pOn) && on.sb.__v292DfixMEM3.stats().applied === 1, String(pOn.length - pOff.length));
  check('MEM3: on — a prompt whose text changed elsewhere is sent unchanged (mismatch counted)', on.sb.__v292DfixMEM3.prompt('other text') === 'other text' && on.sb.__v292DfixMEM3.stats().mismatch === 1, '');
} catch (e) {
  check('MEM3: fixtures run in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- 7. unit: MEM3 r4 (memory-notes rule explains how to read events, only with MEM3b), default OFF ----------
try {
  const vm = (await import('node:vm')).default;
  const mk = (ls) => {
    const L = new Map(Object.entries(ls || {})); const P = { _extensions: [], _userExtensions: [], _parseExtensions: [] };
    const sb = { console: { log() {}, warn() {} }, setTimeout: () => 0, setInterval: () => 0, clearTimeout() {}, JSON, Math, Date,
      localStorage: { getItem: k => L.has(k) ? L.get(k) : null, setItem: (k, v) => L.set(k, String(v)), removeItem: k => L.delete(k) } };
    sb.window = sb; sb.Planner = P; vm.createContext(sb); __mtOwner(sb); sb.__chronicleDocumentStoryKey = 'chr6_slot_r4'; sb.__v292Dfix246 = 1; sb.__v292Dfix697 = { status: () => ({ storyId: 'r4' }) };
    vm.runInContext(read('v292DfixMEM2-longmem-wire.js'), sb); vm.runInContext(read('v292Dfix58-prompt-rebuild.js'), sb);
    L.set('chr6_slot_r4', JSON.stringify({ scene: { loc: '店' } }));
    L.set('chr6_v292Dfix135_sum_slot_r4', '確定：受け取りは来週金曜の十八時。'); L.set('chr6_v292Dfix137_ev_slot_r4', JSON.stringify([{ turnIdx: 1, importance: 2, event: '受け取りは三日後と決まる' }, { turnIdx: 3, importance: 2, event: '受け取りが来週金曜十八時に変わる' }])); L.set('chr6_v292Dfix135_last_slot_r4', '4');
    const st = { turns: Array.from({ length: 6 }, (_, i) => ({ inputType: 'DO', playerText: 'p', narrative: 'n' + i })), scene: { loc: '店' }, cast: { hero: { name: 'h' }, npcs: [] } };
    return JSON.parse(P._userExtensions[P._userExtensions.length - 1]({ user: JSON.stringify({ currentInput: { type: 'DO', text: 'x' }, storySoFar: 'y' }), state: st })).memoryNotes;
  };
  const off = mk({ v292DfixMEM2aOn: '1' }), on = mk({ v292DfixMEM2aOn: '1', v292DfixMEM3bOn: '1' });
  check('MEM3 r4: with MEM3b the notes rule adds how to read events (later line = current value); without MEM3b the rule is unchanged', /番号の大きい（後の）行が今の値/.test(on.rule) && on.rule.indexOf(off.rule) === 0 && !/後の）行/.test(off.rule) && /T2 受け取りは三日後/.test(on.text) && /T4 受け取りが来週金曜/.test(on.text), on.rule);
  { const L = new Map(Object.entries({ chr6: JSON.stringify({ cfg: { orKey: 'k' } }), v292DfixMEM3On: '1' })); const sent = [];
    const sb = { console: { log() {}, warn() {} }, setTimeout: () => 0, setInterval: () => 0, JSON, Math, Date, XMLHttpRequest: class { open() {} setRequestHeader() {} send(b) { sent.push(b); } }, addEventListener() {}, document: { hidden: false, addEventListener() {} },
      localStorage: { getItem: k => L.has(k) ? L.get(k) : null, setItem: (k, v) => L.set(k, String(v)), removeItem: k => L.delete(k) } };
    sb.window = sb; vm.createContext(sb); __mtOwner(sb); sb.__CHR_MODEL_REGISTRY = { primary: () => 'm/x' }; sb.S = { turns: [0, 1, 2].map(i => ({ playerText: 'p', narrative: 'n' + i })), scene: { loc: 'x' } };
    __mtApi(vm, sb); vm.runInContext(read('v292Dfix135-longmem.js'), sb); sb.__longmem.rebuild(); const pr = JSON.parse(sent[0]).messages[0].content;
  check('MEM3 r5: the summary forbids assumed feelings, separates facts from plot, and assigns uncertain facts to 未定 only', /確定：lasting facts/.test(pr) && /経過：brief completed plot/.test(pr) && /未定：open questions/.test(pr) && /One part per fact; when unsure use 未定\./.test(pr) && /No assumed feelings, momentary positions or partial actions\./.test(pr) && !/Do not decide the protagonist/.test(pr), ''); }
} catch (e) {
  check('MEM3 r4: fixtures run in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- 8. unit: MEM3 r7 (settings excerpt without GM/secret parts, nothing for Vault stories), default OFF ----------
try {
  const vm = (await import('node:vm')).default;
  const lm7 = (ls, hidden) => { const L = new Map(Object.entries(Object.assign({ chr6: JSON.stringify({ cfg: { orKey: 'k' } }), v292DfixLORE1On: '1' }, ls))); const sent = [];
    const sb = { console: { log() {}, warn() {} }, setTimeout: () => 0, setInterval: () => 0, JSON, Math, Date, XMLHttpRequest: class { open() {} setRequestHeader() {} send(b) { sent.push(b); } }, addEventListener() {}, document: { hidden: false, addEventListener() {}, readyState: 'complete' },
      localStorage: { getItem: k => L.has(k) ? L.get(k) : null, setItem: (k, v) => L.set(k, String(v)), removeItem: k => L.delete(k) } };
    sb.window = sb; vm.createContext(sb); __mtOwner(sb); sb.__CHR_MODEL_REGISTRY = { primary: () => 'm/x' }; sb.__v292Dfix697 = { status: () => ({ storyId: 'r7s' }) }; sb.__v292Dfix889 = { isHidden: () => !!hidden }; sb.__v292DfixVAULTGATE2 = { hidden: (id) => !!sb.__v292Dfix889.isHidden(id) };   /* ★ACCT1 r2: MEM3 の Vault 判定は VAULTGATE2 の hidden() を読む */ sb.__f379reg = [];
    sb.S = { turns: [0, 1, 2].map(i => ({ playerText: 'p', narrative: 'n' + i })), scene: { loc: 'x', lore: '離島の診療所。鍵はよろず屋の千代が預かる。\n【GM専用】千代は昔の院長の娘で、地下室の鍵も持っている。\nただしこの世界の底には、死者は潮とともに戻る——という隠された理がある。' }, cast: { hero: { name: '朔也', desc: '新任の医師' }, npcs: [{ name: '千代', desc: 'よろず屋の店主。\nGM: 実は院長殺しの犯人。' }, { name: '茂', desc: '漁師。実は千代の兄。無口' }] } };
    vm.runInContext(read('v292DfixLORE1-world-lore.js'), sb); __mtApi(vm, sb); vm.runInContext(read('v292Dfix135-longmem.js'), sb); sb.__longmem.rebuild(); return { p: JSON.parse(sent[0]).messages[0].content, sb }; };
  const on = lm7({ v292DfixMEM3On: '1' }), hid = lm7({ v292DfixMEM3On: '1' }, true), off = lm7({});
  check('MEM3 r7 (r9: no cast lines at all): settings excerpt drops GM sections, cast descriptions, 実は… sentences and the omakase hidden-law sentence; nothing for a Vault-hidden story; off has no block', /- 世界: 離島の診療所。鍵はよろず屋の千代が預かる。/.test(on.p) && !/院長の娘|地下室|犯人|潮とともに|隠された理|千代の兄/.test(on.p) && !/- 千代:|- 茂:|よろず屋の店主|漁師。無口/.test(on.p) && !/ESTABLISHED SETTINGS \(the story setup/.test(hid.p) && hid.sb.__v292DfixMEM3.stats().lastSettings === 0 && !/ESTABLISHED SETTINGS/.test(off.p), on.p.slice(on.p.indexOf('ESTABLISHED SETTINGS ('), on.p.indexOf('ESTABLISHED SETTINGS (') + 160));
} catch (e) {
  check('MEM3 r7: fixtures run in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- 8b. unit: MEM3 r9 (only the public lore is passed — no cast descriptions; output copying lore text absent from the story is dropped from worldinfo desc and summary 確定 only), default OFF ----------
try {
  const vm = (await import('node:vm')).default;
  const SECRETS = ['裏設定：真犯人は千代。', '【秘密】真犯人は千代。', '【真相】千代は既に死んでいる。', 'プレイヤーには秘密だが、千代は亡霊である。'];
  const NSEC = ['千代は朔也の生みの母。', '表向きは店主、裏では密売人。', '店主で、実は朔也の実母。', '本当は朔也の実母。', '正体は十年前に死んだ娘。', '朔也の実母であることを隠している。', '（秘密）朔也の実母。'];
  const run9 = async () => { const L = new Map(Object.entries({ chr6: JSON.stringify({ cfg: { orKey: 'k' } }), v292DfixMEM3On: '1', v292DfixLORE1On: '1' })); let prompt = '';
    class XHR { open() {} setRequestHeader() {} send(b) { prompt = JSON.parse(b).messages[0].content; const set = (prompt.match(/ESTABLISHED SETTINGS \(the story setup[^\n]*\n((?:- [^\n]*\n)+)/) || [, ''])[1].split('\n').filter(Boolean).map(l => l.slice(l.indexOf(': ') + 2));
      const echo = set;   /* 抽出 AI が、見えた設定の要点をそのまま書き写した場合（最悪の形）を真似る */ const out = { summary: '確定：' + echo.join('') + '朔也は診療所に着いた。', worldinfo: [{ name: '千代', type: 'character', desc: 'よろず屋の店主。' + echo.join('') }], events: echo.map((e, i) => ({ turnIdx: 1, event: e, importance: 2 })).concat([{ turnIdx: 2, event: '朔也が診療所の鍵を受け取った', importance: 2 }]) };
      const self = this; Promise.resolve().then(() => { self.status = 200; self.responseText = JSON.stringify({ choices: [{ finish_reason:'stop', message: { content: JSON.stringify(out) } }] }); self.onload(); }); } }
    const sb = { console: { log() {}, warn() {} }, setTimeout: () => 0, setInterval: () => 0, JSON, Math, Date, Promise, XMLHttpRequest: XHR, addEventListener() {}, document: { hidden: false, addEventListener() {}, readyState: 'complete' },
      localStorage: { getItem: k => L.has(k) ? L.get(k) : null, setItem: (k, v) => L.set(k, String(v)), removeItem: k => L.delete(k) } };
    sb.window = sb; vm.createContext(sb); __mtOwner(sb); sb.__CHR_MODEL_REGISTRY = { primary: () => 'm/x' }; sb.__v292Dfix697 = { status: () => ({ storyId: 'r8s' }) }; sb.__v292Dfix889 = { isHidden: () => false }; sb.__v292DfixVAULTGATE2 = { hidden: () => false };   /* ★ACCT1 r2 */ sb.__f379reg = [];
    sb.S = { turns: [0, 1, 2].map(i => ({ playerText: 'p', narrative: '朔也は診療所に着いた。千代が診療所の鍵を渡した。' })), scene: { loc: 'x', lore: '離島の診療所。地下室の鍵は井戸の底に沈んでいる。' + SECRETS.join('\n') }, cast: { hero: { name: '朔也', desc: '新任の医師' }, npcs: [{ name: '千代', desc: 'よろず屋の店主。' + NSEC.join('') }] } };
    vm.runInContext(read('v292DfixLORE1-world-lore.js'), sb); __mtApi(vm, sb); vm.runInContext(read('v292Dfix135-longmem.js'), sb); sb.__longmem.rebuild(); for (let i = 0; i < 6; i++) await new Promise(r => setTimeout(r, 2));
    return { prompt, L, saved: [L.get('chr6_v292Dfix135_sum'), L.get('chr6_v292Dfix136_wi'), L.get('chr6_v292Dfix137_ev')].join('\n'), st: sb.__v292DfixMEM3.stats() }; };
  const r = await run9();
  const leak9 = /真犯人|既に死んで|亡霊|実母|十年前に死んだ|隠している/, leak = /真犯人|既に死んで|亡霊|実母|十年前に死んだ|隠している|井戸の底/;
  const setPart = r.prompt.slice(r.prompt.indexOf('ESTABLISHED SETTINGS ('), r.prompt.indexOf('NEW TURNS:')); const sum = r.L.get('chr6_v292Dfix135_sum') || '', wi = r.L.get('chr6_v292Dfix136_wi') || '', ev = r.L.get('chr6_v292Dfix137_ev') || '';
  check('MEM3 r9: no cast description is passed (only the public lore); marked secrets are not passed; lore text absent from the story is dropped from worldinfo desc and summary 確定 only (events kept and counted); story facts stay', !leak9.test(setPart) && !/生みの母|密売人|よろず屋|新任の医師|- 千代|- 朔也/.test(setPart) && /- 世界: 離島の診療所。地下室の鍵は井戸の底/.test(setPart) && !/井戸の底/.test(sum) && !/井戸の底/.test(wi) && /"name":"千代"/.test(wi) && /よろず屋の店主/.test(wi) && /朔也は診療所に着いた/.test(sum) && /朔也が診療所の鍵を受け取った/.test(ev) && /井戸の底/.test(ev) && r.st.filtered.events === 0 && r.st.seenKept.events >= 1 && r.st.filtered.worldinfo >= 1 && r.st.filtered.summary >= 1, JSON.stringify([r.st.filtered, r.st.seenKept]));
} catch (e) {
  check('MEM3 r9: fixtures run in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- 8c. unit: MEM3 r10 (settings only while LORE1 actually sends the lore; normalization ignores punctuation/brackets/quotes), default OFF ----------
try {
  const vm = (await import('node:vm')).default;
  const run10 = async (ls, lore, narr, out) => { const L = new Map(Object.entries(Object.assign({ chr6: JSON.stringify({ cfg: { orKey: 'k' } }), v292DfixMEM3On: '1' }, ls))); let prompt = '';
    class XHR { open() {} setRequestHeader() {} send(b) { prompt = JSON.parse(b).messages[0].content; const self = this; Promise.resolve().then(() => { self.status = 200; self.responseText = JSON.stringify({ choices: [{ finish_reason:'stop', message: { content: JSON.stringify(out) } }] }); self.onload(); }); } }
    const sb = { console: { log() {}, warn() {} }, setTimeout: () => 0, setInterval: () => 0, JSON, Math, Date, Promise, XMLHttpRequest: XHR, addEventListener() {}, document: { hidden: false, addEventListener() {}, readyState: 'complete' },
      localStorage: { getItem: k => L.has(k) ? L.get(k) : null, setItem: (k, v) => L.set(k, String(v)), removeItem: k => L.delete(k) } };
    sb.window = sb; vm.createContext(sb); __mtOwner(sb); sb.__CHR_MODEL_REGISTRY = { primary: () => 'm/x' }; sb.__v292Dfix697 = { status: () => ({ storyId: 'r10s' }) }; sb.__v292Dfix889 = { isHidden: () => false }; sb.__v292DfixVAULTGATE2 = { hidden: () => false };   /* ★ACCT1 r2 */ sb.__f379reg = [];
    sb.S = { turns: [0, 1, 2].map(i => ({ playerText: 'p', narrative: narr })), scene: { loc: 'x', lore }, cast: { hero: { name: '朔也' }, npcs: [] } };
    vm.runInContext(read('v292DfixLORE1-world-lore.js'), sb); __mtApi(vm, sb); vm.runInContext(read('v292Dfix135-longmem.js'), sb); sb.__longmem.rebuild(); for (let i = 0; i < 6; i++) await new Promise(r => setTimeout(r, 2));
    return { prompt, L, st: sb.__v292DfixMEM3.stats() }; };
  const out = { summary: '確定：図書館は夜九時に閉まる。', worldinfo: [{ name: '図書館', type: 'place', desc: '夜九時に閉まる。' }], events: [] };
  const sh = await run10({}, '図書館は夜九時に閉まる。', '司書が「図書館は夜九時に閉まるよ」と言った。', out);
  const on = await run10({ v292DfixLORE1On: '1' }, '図書館は夜九時に閉まる。', '司書が「図書館は夜九時に閉まるよ」と言った。', out);
  check('MEM3 r10: no settings while LORE1 is in shadow mode (reason LORE1_SHADOW); with LORE1 on, a public fact said as 閉まるよ in the story is kept in 確定 and worldinfo (punctuation-insensitive match)', !/ESTABLISHED SETTINGS \(the story setup/.test(sh.prompt) && sh.st.lastSettingsWhy === 'LORE1_SHADOW' && sh.st.skipWhy.LORE1_SHADOW === 1 && /- 世界: 図書館は夜九時に閉まる。/.test(on.prompt) && /図書館は夜九時に閉まる/.test(on.L.get('chr6_v292Dfix135_sum') || '') && /夜九時に閉まる/.test(on.L.get('chr6_v292Dfix136_wi') || '') && on.st.filtered.summary === 0 && on.st.filtered.worldinfo === 0, JSON.stringify([sh.st.lastSettingsWhy, on.st.filtered]));
} catch (e) {
  check('MEM3 r10: fixtures run in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- 9. unit: MEM4 r5 (r5: a stamp that no longer describes the memory is removed with its sequence row while untrusted; r4: r4: the story check also compares the turn count and the last turn; memory provenance stamp, plan A; trust only an observed fix135 rebuild of this story saved as intended; per-device version sequence), default OFF ----------
try {
  const vm = (await import('node:vm')).default;
  const boot = (L, acct) => { const Pl = { _extensions: [], _userExtensions: [], _parseExtensions: [] };
    const sb = { console: { log() {}, warn() {} }, setTimeout: () => 0, setInterval: () => 0, clearTimeout() {}, JSON, Math, Date, Uint8Array, crypto: { getRandomValues: (a) => { for (let i = 0; i < a.length; i++) a[i] = (i * 37 + 11) & 255; return a; } },
      localStorage: { getItem: k => L.has(k) ? L.get(k) : null, setItem: (k, v) => L.set(k, String(v)), removeItem: k => L.delete(k) } };
    const TT = Array.from({ length: 9 }, (_, i) => ({ inputType: 'DO', playerText: 'p', narrative: 'n' + i }));
    sb.window = sb; sb.Planner = Pl; vm.createContext(sb); __mtOwner(sb); sb.S = { turns: TT, scene: { loc: '店' }, cast: { hero: { name: 'h' }, npcs: [] } }; sb.__chronicleDocumentStoryKey = 'chr6_slot_m4s'; sb.__v292Dfix246 = 1; sb.__v292Dfix697 = { status: () => ({ storyId: 'm4s' }) }; sb.__v292Dfix893 = { me: () => (acct ? { accountId: acct, entitlement: 'owner', status: 'active' } : null), serverMe: () => (acct ? { accountId: acct, entitlement: 'owner', status: 'active' } : null) };   /* ★MEMTRIAL: Owner の答え */
    vm.runInContext(read('v292DfixSPKCHK1-speaker-check.js'), sb);
  vm.runInContext(read('v292DfixMEMSPK1-memory-speaker.js'), sb);
  vm.runInContext(read('v292DfixMEM2-longmem-wire.js'), sb); vm.runInContext(read('v292Dfix58-prompt-rebuild.js'), sb);
    const st = sb.S;
    return { sb, send: () => JSON.parse(Pl._userExtensions[Pl._userExtensions.length - 1]({ user: JSON.stringify({ currentInput: { type: 'DO', text: 'x' }, storySoFar: 'y' }), state: st })) }; };
  const MEM = (sum, lb) => ({ 'chr6_v292Dfix135_sum_slot_m4s': sum || '凪は港に着いた。', 'chr6_v292Dfix137_ev_slot_m4s': JSON.stringify([{ turnIdx: 2, importance: 3, event: '鍵を受け取った' }]), 'chr6_v292Dfix135_last_slot_m4s': String(lb || 2) });
  const put = (L, m) => { for (const k of Object.keys(m)) L.set(k, m[k]); };
  const basis = (s, lb) => s.sb.__v292DfixMEM2.readBasis(s.sb.S, lb, '_slot_m4s').b;
  const fin = (s, L, m) => { const b=basis(s,+m['chr6_v292Dfix135_last_slot_m4s']); put(L, m); s.sb.__v292DfixMEM4Done({ sfx: '_slot_m4s', loc: '店', lb: +m['chr6_v292Dfix135_last_slot_m4s'], basis:b, ok: true, r: { summary: m['chr6_v292Dfix135_sum_slot_m4s'], worldinfo: [], events: JSON.parse(m['chr6_v292Dfix137_ev_slot_m4s']) } }); };   /* fix135 が保存の直後に知らせるのと同じ順 */
  const ON = { chr6_slot_m4s: JSON.stringify({ scene: { loc: '店' }, turns: Array.from({ length: 9 }, (_, i) => ({ inputType: 'DO', playerText: 'p', narrative: 'n' + i })) }), v292DfixMEM2aOn: '1', v292DfixMEM4On: '1' };
  const L = new Map(Object.entries(ON)); const s1 = boot(L, 'acc1'); fin(s1, L, MEM()); const o1 = s1.send();
  const s2 = boot(L, 'acc1'); const o2 = s2.send();
  check('MEM4: an observed fix135 rebuild from empty is stamped; after a reload the stamp verifies and the notes are sent', !!o1.memoryNotes && L.has('v292DfixMEM4_slot_m4s') && L.has('v292DfixMEM4Seq') && !!o2.memoryNotes && s2.sb.__v292DfixMEM2.stats().m4.counts.verified === 1, JSON.stringify(s2.sb.__v292DfixMEM2.stats().m4));
  const LA = new Map(Object.entries(ON)); const sa = boot(LA, 'acc1'); sa.send(); put(LA, MEM()); const oa = sa.send();
  check('MEM4 r2 (leak A): memory written after the empty state without a fix135 completion signal (restore / another tab) is not trusted (M4_UNSEEN_WRITER), no stamp', !oa.memoryNotes && sa.sb.__v292DfixMEM2.stats().a.skip.M4_UNSEEN_WRITER === 1 && !LA.has('v292DfixMEM4_slot_m4s'), '');
  const LB = new Map(Object.entries(ON)); const sb1 = boot(LB, 'acc1'); fin(sb1, LB, MEM()); sb1.send(); const snap = new Map([...LB].filter(([k]) => /_slot_m4s$/.test(k) && k !== 'chr6_slot_m4s'));
  fin(sb1, LB, MEM('二回目', 5)); sb1.send(); fin(sb1, LB, MEM('三回目', 8)); sb1.send(); for (const [k, v] of snap) LB.set(k, v); const sb2 = boot(LB, 'acc1'); const ob = sb2.send();
  check('MEM4 r2 (leak B): a snapshot restored to the same slot (old memory + old stamp) after two rebuilds is not trusted after a reload (M4_SEQ_MISMATCH)', !ob.memoryNotes && sb2.sb.__v292DfixMEM2.stats().a.skip.M4_SEQ_MISMATCH === 1, JSON.stringify(sb2.sb.__v292DfixMEM2.stats().a.skip));
  const L3 = new Map(Object.entries(Object.assign({}, ON, MEM()))); const s3 = boot(L3, 'acc1'); const o3 = s3.send();
  check('MEM4: memory already present without a stamp (e.g. moved from the shared chr6 keys by fix246) is not sent (M4_NO_STAMP)', !o3.memoryNotes && s3.sb.__v292DfixMEM2.stats().a.skip.M4_NO_STAMP === 1, '');
  const L4 = new Map(L); L4.set('chr6_v292Dfix135_sum_slot_m4s', '別の中身'); const o4 = boot(L4, 'acc1').send();
  const L5 = new Map(L); const o5 = boot(L5, 'acc2').send();
  const L6 = new Map(L); L6.set('v292DfixMEM4Dev', 'ffffffffffffffffffffffff'); const o6 = boot(L6, 'acc1').send();
  check('MEM4: hash mismatch / another account / another device id are not sent', !o4.memoryNotes && !o5.memoryNotes && !o6.memoryNotes, '');
  const L0 = new Map(Object.entries(Object.assign({}, ON, { v292DfixMEM4On: '0' }))); const s0 = boot(L0, 'acc1'); fin(s0, L0, MEM()); const o0 = s0.send();
  check('MEM4: off — no stamp, device id or sequence key is written even with a completion signal; the notes follow MEM2 r3 (memory built during this page is sent)', !L0.has('v292DfixMEM4_slot_m4s') && !L0.has('v292DfixMEM4Dev') && !L0.has('v292DfixMEM4Seq') && !!o0.memoryNotes && !s0.sb.__v292DfixMEM2.stats().m4, '');
  // Exercise fix135 and the real Api.background with only the local storage and XHR transports replaced.
  const observedSave = async (failKey, finish='stop') => {
    const L = new Map(Object.entries(ON)), { sb } = boot(L, 'acc1'), sfx = '_slot_m4s';
    const keys = ['chr6_v292Dfix135_sum', 'chr6_v292Dfix136_wi', 'chr6_v292Dfix137_ev', 'chr6_v292Dfix135_last'];
    const resolve = k => keys.includes(k) ? k+sfx : k;
    const values = () => keys.map(k => L.get(resolve(k)));
    const saved = [], notes = [];
    const lb = sb.S.turns.length - 1;
    const result = { summary:'確定：店に鍵がある。', worldinfo:[{name:'店',type:'place',desc:'鍵を預かっている。'}], events:[{turnIdx:2, importance:3, event:'鍵を受け取った'}] };
    const expect = [result.summary,JSON.stringify(result.worldinfo),JSON.stringify(result.events),String(lb)];
    sb.localStorage = {
      getItem(k) { return L.get(resolve(k)) ?? null; },
      setItem(k,v) { if(keys.includes(k)){saved.push(k); if(k===keys[failKey])throw Error('quota');} L.set(resolve(k),String(v)); },
      removeItem(k) { L.delete(resolve(k)); }
    };
    L.set('chr6'+sfx,JSON.stringify({...sb.S,cfg:{orKey:'fixture'}}));
    sb.__chr6Key = () => 'chr6'+sfx;
    sb.__CHR_MODEL_REGISTRY = { primary: () => 'm/x' };
    sb.document = { hidden:false, addEventListener() {} };
    sb.addEventListener = () => {};
    let calls=0;
    sb.XMLHttpRequest = class {
      open() {} setRequestHeader() {}
      send() { calls++; this.status=200; this.responseText=JSON.stringify({choices:[{finish_reason:finish,message:{content:JSON.stringify(result)}}]}); this.onload(); }
    };
    const done=sb.__v292DfixMEM4Done, source=basis({sb},lb);
    sb.__v292DfixMEM4Done = o => { notes.push({o, state:values()}); done(o); };
    __mtApi(vm,sb);
    vm.runInContext(read('v292Dfix135-longmem.js'),sb);
    sb.__longmem.rebuild();
    await Promise.resolve();
    if (calls!==1) return false;
    if (failKey>=0 || finish!=='stop') return !notes.length && values().every(v=>v===undefined) &&
      (failKey>=0 ? saved.includes(keys[failKey]) : saved.length===0) && !L.has('v292DfixMEM4_slot_m4s');
    const {o,state}=notes[0]||{};
    return notes.length===1 && o.ok && o.sfx===sfx && o.lb===lb && o.loc==='店' && o.basis===source &&
      JSON.stringify(o.r)===JSON.stringify(result) && JSON.stringify(state)===JSON.stringify(expect) && JSON.stringify(values())===JSON.stringify(expect);
  };
  const phases=await Promise.all([observedSave(-1),...[0,1,2,3].map(k=>observedSave(k)),observedSave(-1,'length')]);
  check('MEM4 r2/r3: completion follows all four saved fields and the matching source. Failed writes roll back and incomplete answers never signal completion', phases.every(Boolean), JSON.stringify(phases));
  { const LO = new Map(Object.entries(Object.assign({}, ON, { chr6_slot_m4s: JSON.stringify({ scene: {}, turns: [{ narrative: '別の物語' }] }) }))); const so = boot(LO, 'acc1'); so.send(); fin(so, LO, MEM()); const oo = so.send();
    const LP = new Map(Object.entries(ON)); const sp = boot(LP, 'acc1'); sp.send(); put(LP, MEM()); sp.sb.__v292DfixMEM4Done({ sfx: '_slot_m4s', loc: '店', lb: 2, basis:basis(sp,2), ok: true, r: { summary: '保存しようとした別の版', worldinfo: [], events: [] } }); const op = sp.send();
    check('MEM4 r3 (#127-VX 2/3): a signal whose story does not match the slot body (first turn differs) or whose result was not saved as intended is not used (M4_NOTIFY_OTHER_STORY / M4_NOTIFY_PARTIAL_SAVE), no stamp', !oo.memoryNotes && so.sb.__v292DfixMEM2.stats().a.skip.M4_NOTIFY_OTHER_STORY === 1 && !LO.has('v292DfixMEM4_slot_m4s') && !op.memoryNotes && sp.sb.__v292DfixMEM2.stats().a.skip.M4_NOTIFY_PARTIAL_SAVE === 1 && !LP.has('v292DfixMEM4_slot_m4s'), ''); }
  { const t7 = Array.from({ length: 5 }, (_, i) => ({ inputType: 'DO', playerText: 'p', narrative: 'n' + i })); const LR = new Map(Object.entries(Object.assign({}, ON, { chr6_slot_m4s: JSON.stringify({ scene: {}, turns: t7 }) }))); const sr = boot(LR, 'acc1'); sr.send(); fin(sr, LR, MEM()); const or = sr.send();
    const t8 = Array.from({ length: 9 }, (_, i) => ({ inputType: 'DO', playerText: 'p', narrative: i === 8 ? '別の最後' : 'n' + i })); const LS = new Map(Object.entries(Object.assign({}, ON, { chr6_slot_m4s: JSON.stringify({ scene: {}, turns: t8 }) }))); const ss = boot(LS, 'acc1'); ss.send(); fin(ss, LS, MEM()); const os = ss.send();
    check('MEM4 r4: same first turn but a different turn count or a different last turn (two stories from the same start) is not used (M4_NOTIFY_OTHER_STORY), no stamp', !or.memoryNotes && sr.sb.__v292DfixMEM2.stats().a.skip.M4_NOTIFY_OTHER_STORY === 1 && !LR.has('v292DfixMEM4_slot_m4s') && !os.memoryNotes && ss.sb.__v292DfixMEM2.stats().a.skip.M4_NOTIFY_OTHER_STORY === 1 && !LS.has('v292DfixMEM4_slot_m4s'), ''); }
  { const LW = new Map(Object.entries(ON)); const sw = boot(LW, 'acc1'); fin(sw, LW, MEM()); sw.send(); const snap = new Map([...LW].filter(([k]) => /_slot_m4s$/.test(k) && k !== 'chr6_slot_m4s'));
    put(LW, MEM('認証されない版', 5)); sw.send(); put(LW, MEM('認証されない次の版', 8)); sw.send(); const gone = !LW.has('v292DfixMEM4_slot_m4s');
    for (const [k, v] of snap) LW.set(k, v); const sw2 = boot(LW, 'acc1'); const ow = sw2.send();
    check('MEM4 r5 (#127-VX 4/5): after unauthenticated rebuilds the stale stamp and its sequence row are removed; restoring the last authenticated snapshot is not trusted (M4_SEQ_UNKNOWN)', gone && !ow.memoryNotes && sw2.sb.__v292DfixMEM2.stats().a.skip.M4_SEQ_UNKNOWN === 1, JSON.stringify(sw2.sb.__v292DfixMEM2.stats().a.skip)); }
} catch (e) {
  check('MEM4: fixtures run in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- 10. unit: MEMTALLY (per-day device counts, numbers only) and MEMTRIAL (trial-only owner condition, fail-closed), default OFF ----------
try {
  const vm = (await import('node:vm')).default;
  const boot = (L, me) => { const Pl = { _extensions: [], _userExtensions: [], _parseExtensions: [] };
    const sb = { console: { log() {}, warn() {} }, setTimeout: () => 0, setInterval: () => 0, clearTimeout() {}, JSON, Math, Date, Uint8Array, crypto: { getRandomValues: (a) => a },
      localStorage: { getItem: k => L.has(k) ? L.get(k) : null, setItem: (k, v) => L.set(k, String(v)), removeItem: k => L.delete(k) } };
    sb.window = sb; sb.Planner = Pl; vm.createContext(sb); sb.S = { turns: [0, 1, 2, 3].map(i => ({ inputType: 'DO', playerText: 'p', narrative: 'n' + i })), scene: { loc: '店' }, cast: { hero: { name: 'h' }, npcs: [] } };
    sb.__chronicleDocumentStoryKey = 'chr6_slot_mt'; sb.__v292Dfix246 = 1; sb.__v292Dfix697 = { status: () => ({ storyId: 'mt' }) }; sb.__v292Dfix893 = { me: () => me, serverMe: () => me };
    vm.runInContext(read('v292DfixMEM2-longmem-wire.js'), sb); vm.runInContext(read('v292Dfix58-prompt-rebuild.js'), sb);
    return { sb, send: () => JSON.parse(Pl._userExtensions[Pl._userExtensions.length - 1]({ user: JSON.stringify({ currentInput: { type: 'DO', text: 'x' }, storySoFar: 'y' }), state: sb.S })) }; };
  const MEMK = { chr6_v292Dfix135_sum_slot_mt: '凪は港に着いた。', chr6_v292Dfix137_ev_slot_mt: JSON.stringify([{ turnIdx: 2, importance: 3, event: '鍵を受け取った' }]), chr6_v292Dfix135_last_slot_mt: '2' };
  const ON = { chr6_slot_mt: JSON.stringify({ scene: { loc: '店' }, turns: [0, 1, 2, 3].map(i => ({ inputType: 'DO', playerText: 'p', narrative: 'n' + i })) }), v292DfixMEM2aOn: '1' };
  const OWNER = { accountId: 'acc1', entitlement: 'owner', status: 'active' };
  const L = new Map(Object.entries(ON)); const a = boot(L, OWNER); a.send(); for (const k in MEMK) L.set(k, MEMK[k]); const o = a.send(); const t = L.get('v292DfixMEMTally') || '';
  check('MEMTALLY: the owner device adds per-day numbers at the event (one skip, one injection); no story id, account id or text in the key', !!o.memoryNotes && /"inj":1/.test(t) && /"NOT_BUILT_YET":1/.test(t) && !/mt|acc1|凪/.test(t.replace(/"skip"|"inj"/g, '')), t);
  const LU = new Map(Object.entries(ON)); const u = boot(LU, { accountId: 'acc9', entitlement: 'user', status: 'active' }); u.send(); for (const k in MEMK) LU.set(k, MEMK[k]); const ou = u.send();
  const LN = new Map(Object.entries(ON)); const n = boot(LN, null); n.send(); for (const k in MEMK) LN.set(k, MEMK[k]); const on = n.send();
  check('MEMTRIAL: with the keys ON in the same browser, a non-owner account or an unknown /auth/me answer gets no memory notes and no tally (fail-closed, reason counted)', !ou.memoryNotes && !LU.has('v292DfixMEMTally') && u.sb.__v292DfixMEMTrial.stats().a.NOT_OWNER === 2 && !on.memoryNotes && !LN.has('v292DfixMEMTally') && n.sb.__v292DfixMEMTrial.stats().a.NO_SERVER_ME === 2, '');
  const LK = new Map(Object.entries(Object.assign({}, ON, { v292DfixMEMTallyOff: '1' }))); const k = boot(LK, OWNER); k.send(); for (const kk in MEMK) LK.set(kk, MEMK[kk]); const ok2 = k.send();
  check('MEMTALLY: kill v292DfixMEMTallyOff — notes still work, the tally key is never written', !!ok2.memoryNotes && !LK.has('v292DfixMEMTally'), '');
} catch (e) {
  check('MEMTALLY: fixtures run in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- CONT2 r5 (ongoing action / held item / clothes kept in the per-character state store), default OFF ----------
try {
  const r5 = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'cont2_r5.cjs')], { encoding: 'utf8' });
  const o5 = String(r5.stdout || '');
  check('CONT2 r5: recorder line → capture into the state store → block / ask / end / ttl / scene filter / off is byte-identical', /ALL PASS \d+/.test(o5), (o5.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300) || String(r5.stderr || '').slice(0, 200));
} catch (e) {
  check('CONT2 r5: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- PREIMG1 (fix750 drops its own completed preimage snapshot), default OFF ----------
try {
  const rp = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'preimg1_drop.test.mjs')], { encoding: 'utf8' });
  const op = String(rp.stdout || '');
  check('PREIMG1: fix750 drops only its own completed preimage (key on, journal cleared, reason and story match); off is a no-op', /^PASS PREIMG1/m.test(op) && rp.status === 0, (op.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300) || String(rp.stderr || '').slice(0, 200));
} catch (e) {
  check('PREIMG1: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- RETRYKEEP1 (regenerate keeps the popped turn in memory until a new turn lands), default ON ----------
try {
  const rk = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'retrykeep1.test.mjs')], { encoding: 'utf8' });
  const ok = String(rk.stdout || '');
  check('RETRYKEEP1: popped turn is held in memory; notice only when idle; restore on press; silent let-go on a new turn / other story; kill is a no-op', /^PASS RETRYKEEP1/m.test(ok) && rk.status === 0, (ok.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300) || String(rk.stderr || '').slice(0, 200));
} catch (e) {
  check('RETRYKEEP1: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- SAYFIX1 (garbled speaker-tag name -> <say>) + META2 (output-about lines: count only) ----------
try {
  const sx = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'sayfix1_meta2.test.mjs')], { encoding: 'utf8' });
  const ok = String(sx.stdout || '');
  check('SAYFIX1/META2: garbled speaker-tag name is repaired before parsing (regular tags untouched, kill is a no-op); output-about lines are counted and the text is never changed', /^OK sayfix1_meta2/m.test(ok) && sx.status === 0, (ok.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300));
} catch (e) {
  check('SAYFIX1/META2: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- PLOT1 (test-only scene material: present characters' wants + earlier threads, right before deltaInstruction) ----------
try {
  const px = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'plot1.test.mjs')], { encoding: 'utf8' });
  const ok = String(px.stdout || '');
  check('PLOT1: key off is byte-identical (same object; fix58 output equals the previous fix58); key on adds sceneMaterial right before deltaInstruction within 4 lines / 200 chars and touches nothing else', /^OK plot1/m.test(ok) && px.status === 0, (ok.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300));
} catch (e) {
  check('PLOT1: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- EVICT1 (default OFF: device copy of a live, server-identical story is removed; no tombstone, no server write) ----------
try {
  const ev = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'evict1.test.mjs')], { encoding: 'utf8' });
  const ok = String(ev.stdout || '');
  check('EVICT1: key off / kill answer "off" and equal the previous files; tombstoned, unsynced, Vault (no value read), differing turns/content/hash/revision are refused; on a pass only the proven KEY1 keys and the one live meta row go (no tombstone, other stories byte-identical, no server write); the permission never passes without the armed proof', /^OK evict1/m.test(ok) && ev.status === 0, (ok.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300) || String(ev.stderr || '').slice(0, 200));
} catch (e) {
  check('EVICT1: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- EVCOOL1 (2026-12-20): stories the server check turned down take turns at the back of the line ----------
try {
  const ec = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'evcool1.test.mjs')], { encoding: 'utf8' });
  check('EVCOOL1: today\'s file asks the same three stories every run; with the change a turned-down story goes to the back (also after a 10-day gap), stories that never pass take turns, the limits (3 per run, 6 per day, 1 story) hold, no room for the memory keeps today\'s record, the memory is per account, drops a story moved to the Vault, is not used by open runs, and the kill key removes it', ec.status === 0, String(ec.stdout || '').trim().split('\n').filter(l => /^FAIL/.test(l)).slice(0, 4).join(' / ') + String(ec.stderr || '').slice(0, 300));
} catch (e) {
  check('EVCOOL1: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}
// ---------- EVICT1 stage 2 (automatic on HOME, decided by the account: owner on, others off; only when the device is short of space) ----------
try {
  const ea = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'evict1auto.test.mjs')], { encoding: 'utf8' });
  const ok = String(ea.stdout || '');
  check('EVICT1 auto: no key and not the owner (or no server answer) equals the stage-1 files; owner with enough space only measures (no network, no record, no probe key left); short of space removes the least recently opened first, at most two, keeps the newest two and the last 24 hours, stops at max(400KB, 1.2 x); 10-minute gap and 6 getstory a day; whitelisted settings in range pass (others refused); keep record written first or nothing is removed; createdAt restored with the rest of the meta byte-identical; test overrides read only with the test key; kill wins', /^OK evict1auto/m.test(ok) && ea.status === 0, (ok.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300) || String(ea.stderr || '').slice(0, 200));
} catch (e) {
  check('EVICT1 auto: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- EVICT1 stage 3, HOME side (keep record v2, its clean-up, the space check before a re-fetch is opened, rows without a body) ----------
try {
  const ek = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'evict1keep.test.mjs')], { encoding: 'utf8' });
  const ok = String(ek.stdout || '');
  check('EVICT1 keep: the record v2 has fixed fields, whitelisted settings in range only (never a key, provider, model, text or title), at most 400 chars; it is read back before anything is removed; earlier records are carried over; it is dropped on HOME only after a confirmed re-fetch; before a re-fetch is opened the free space is checked (enough: opened as before; short: one automatic run when available, else not opened with a notice; no record: unchanged); a row without a body shows the cloud turn count', /^OK evict1keep/m.test(ok) && ek.status === 0, (ok.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300) || String(ek.stderr || '').slice(0, 200));
} catch (e) {
  check('EVICT1 keep: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- HYDRB1 + EVKEEP (fix705: a re-fetch that fails in the middle is rolled back; the keep record restores device-only settings and the scenario stamp) ----------
try {
  const hb = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'hydrb1.test.mjs')], { encoding: 'utf8' });
  const ok = String(hb.stdout || '');
  check('HYDRB1/EVKEEP: a successful re-fetch is byte-identical to the previous file; a write that runs out of space puts every key this run wrote back (device as before the open, next open succeeds; kill equals the previous file; a failed roll-back stops with a warning); with a matching keep record (story id + account) the rebuilt body gets artStyle / the switches / the scenario stamp back without changing the content hash; no record, other id, other account, kill or a body on the device equal the previous file', /^OK hydrb1/m.test(ok) && hb.status === 0, (ok.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300) || String(hb.stderr || '').slice(0, 200));
} catch (e) {
  check('HYDRB1/EVKEEP: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- LOWWARN2 (default ON: the low-space notice is not repeated until the free space has halved) ----------
try {
  const lw = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'lowwarn2.test.mjs')], { encoding: 'utf8' });
  const ok = String(lw.stdout || '');
  check('LOWWARN2: one notice, repeated only below half; danger zone and kill keep the 10-minute cadence; cleared on recovery; nothing written to localStorage', /^OK lowwarn2/m.test(ok) && lw.status === 0, (ok.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300));
} catch (e) {
  check('LOWWARN2: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- SAVECNT1 (default ON: POSTs to /save are counted per op in memory; nothing else changes) ----------
try {
  const sc = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'savecnt1.test.mjs')], { encoding: 'utf8' });
  const ok = String(sc.stdout || '');
  check('SAVECNT1: /save POSTs counted per op in memory only; other URLs not counted; nothing written to localStorage; kill turns it off', /^OK savecnt1/m.test(ok) && sc.status === 0, (ok.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300));
} catch (e) {
  check('SAVECNT1: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- VBATCH1 (default ON: the vault2visible probe is sent in batches of the size the Worker reports; kill = 50 as before) ----------
try {
  const vb = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'vbatch1.test.mjs')], { encoding: 'utf8', timeout: 120000 });   // a retry loop must fail the suite, not hang it
  const ok = String(vb.stdout || '');
  check('VBATCH1: same ids / tick / result in fewer requests; incomplete or old-Worker answers are not adopted and are re-asked 50 at a time; kill, an old Worker, or 50 ids or fewer = the requests of the file before VBATCH1', /^OK vbatch1/m.test(ok) && vb.status === 0, (ok.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300));
} catch (e) {
  check('VBATCH1: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}
// ---------- ARCHIVE1 (IndexedDB stage 1: the fix562 'archive-move' permission and the fix569 gate) ----------
try {
  const ar = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'archive1.test.mjs')], { encoding: 'utf8', timeout: 120000 });
  const ok = String(ar.stdout || '');
  check('ARCHIVE1: only an armed proof for that exact backup / generation key of a live story (value as read, 60 s, same active account, IndexedDB verified) lets fix569 delete; kill keys, other keys, other shapes and a changed value are refused; other intents unchanged', /^OK archive1/m.test(ok) && ar.status === 0, (ok.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300));
} catch (e) {
  check('ARCHIVE1: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}
// ---------- RESTORE1 (CLOUDHIST1 restore: 「前の版に戻す」 on HOME; default OFF) ----------
try {
  const rs = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'restore1.test.mjs')], { encoding: 'utf8', timeout: 120000 });
  const ok = String(rs.stdout || '');
  check('RESTORE1: on only for the owner account with the test key (or the owner stage); entry only for a device story known not hidden; the list never carries content; a restore is one putcanonical (fresh CAS, current title, chosen version); every refusal / failure sends nothing more and writes nothing to the device; Vault hidden / unknown never asks for history; the fix697 read port passes only listhistory / gethistory', /^OK restore1/m.test(ok) && rs.status === 0, (ok.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300));
} catch (e) {
  check('RESTORE1: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- SN1c (default ON: 🏠 leave waits for a save in flight up to 8 s and sends a rescheduled save once; kill v292DfixSN1cOff = SN1(a) as before) ----------
try {
  const sn = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'sn1c.test.mjs')], { encoding: 'utf8', timeout: 120000 });
  const ok = String(sn.stdout || '');
  check('SN1c: flushForNav waits for a save in flight (once, up to 8 s total, 10 s cap kept); a save rescheduled by a late write during the flight is sent once more (never twice) and ends CLEAN; fast saves / NOTHING_PENDING / NOT_SENT unchanged; kill = TIMEOUT at 3 s / NOT_CONFIRMED as before', /^OK sn1c/m.test(ok) && sn.status === 0, (ok.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300));
} catch (e) {
  check('SN1c: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- BKLESS1 (release on proof, GPT #127-ZO; default OFF: test key v292DfixBKLESS1On or BK_OWNER_GO, owner account only; kill v292DfixBKLESS1Off) ----------
try {
  const bk = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'bkless1.test.mjs')], { encoding: 'utf8', timeout: 120000 });
  const ok = String(bk.stdout || '');
  check('BKLESS1: fix228 adds h to a generation only when the raw it saves was last observed CLEAN, not in flight, with contentHashV2 = lastConfirmed.fingerprint (and only when on); onSaved removes only generations whose h equals histSaved.hash (non-empty kinds), in place on the same key; off / kill / non-owner / no or other hash / empty kinds / main slot missing or shorter / bad id / Vault / passcode do nothing; no other key is written; fix697 calls onSaved only for 200 ok putcanonical / putstory with histSaved', /^OK bkless1/m.test(ok) && bk.status === 0, (ok.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300));
} catch (e) {
  check('BKLESS1: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- BKLESS1B (stage B dry-run, GPT #127-ZQ; HOME only; same people as BKLESS1; real deletion HOLD: BKB_DELETE_GO = false; kill v292DfixBKLESS1BOff) ----------
try {
  const bb = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'bkless1b.test.mjs')], { encoding: 'utf8', timeout: 120000 });
  const ok = String(bb.stdout || '');
  check('BKLESS1B: an old backup (generation without h / fix490 guard / saveto) of a live story is counted as covered only when its device V2 hash (fix743 builder + fix697 projectionV2From, = the Worker content_hash domain) equals a listhistory serverHash or the CLEAN marker fingerprint, nothing outside the record would be lost and the main slot is present and not shorter; deleted / Vault (default) / passcode / off / kill are skipped without reading values; the dry-run writes nothing and reports counts only; deletion is off in the shipped file and, when on in tests, deletes exactly the covered backups through the fix562 bkless1b-release permission + fix569 gate after re-reading the raw value', /^OK bkless1b/m.test(ok) && bb.status === 0, (ok.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300));
} catch (e) {
  check('BKLESS1B: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- FORK1 (「この版を新しい物語として開く」, GPT #127-ZS 案 B / #127-ZT; HOME only; default OFF: test key v292DfixFORK1On or FK_OWNER_GO, owner account only; kill v292DfixFORK1Off) ----------
try {
  const fk = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'fork1.test.mjs')], { encoding: 'utf8', timeout: 120000 });
  const ok = String(fk.stdout || '');
  check('FORK1: on only for the owner account with the test key (shipped FK_OWNER_GO = false), a Worker root with copyHistory ch1 and a Vault-visible story; one copyhistory (whitelisted fields, title 「元の題名（M月D日 H:MM の版）」 within 40) then getstory(newId) before opening through the HOME open path; refusals keep nothing pending; no answer = no resend, only getstory(newId), the manual retry reuses newId + mid; only one fixed localStorage key holds the pending { newId, mid, title, account fingerprint } (reused by every HOME tab of this account until the outcome is definite; the pending of another account is cleared); RESTORE1 shows the button only when FORK1 is on (confirmation, cast-changed, title-differs)', /^OK fork1/m.test(ok) && fk.status === 0, (ok.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300));
} catch (e) {
  check('FORK1: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- AV2-CO1 (FORK1 review H1): v292Dav2-data.js keeps clone_origin_character_id when it gives an entry back an id ----------
try {
  const co = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'av2co1.test.mjs'), site], { encoding: 'utf8', timeout: 120000 });
  const ok = String(co.stdout || '');
  check('AV2-CO1: push F5b (re-appearance), adoptReappeared and the registrar applyAdopt carry clone_origin_character_id from the retired / known snapshot or the server entry (a copied story stays savable: no 409 CLONE_ORIGIN_IMMUTABLE); a never-copied story gets none', /^OK av2co1/m.test(ok) && co.status === 0, (ok.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300));
} catch (e) {
  check('AV2-CO1: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}
// ---------- LP1 (水守町 長期プレイ 2026-12-04): naming, auto-icon look text, state-memo lines, わし ----------
try {
  const lp = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'lp1.test.mjs'), site], { encoding: 'utf8', timeout: 120000 });
  const ok = String(lp.stdout || '');
  check('LP1: a bare leading word is no self-naming (段差) while 名字／所属＋です are; auto-icon look text drops negated / other people\'s features, keeps longer look words, the last garment and the next sentence, and does not count absence; 「名前|姿勢:…|感情:…」 lines are removed; hiragana わし is counted; every kill restores the old output', /^OK lp1/m.test(ok) && lp.status === 0, (ok.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300));
} catch (e) {
  check('LP1: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}
// ---------- NH2 (2026-12-05): an unknown creature of the roster → 「姿：…」 draft for the auto icon ----------
try {
  const n2 = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'nh2.test.mjs'), site], { encoding: 'utf8', timeout: 120000 });
  const ok = String(n2.stdout || '');
  check('NH2: without the Worker capability (root nh2) / not the Owner / hidden story / kill = the previous selection; with it an unknown creature of the roster becomes a candidate with a 姿 draft; the evidence check (name removed, same count / material) and the pre-send root re-read work', /^OK nh2/m.test(ok) && n2.status === 0, (ok.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300));
} catch (e) {
  check('NH2: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}
// ---------- REACT2 (2026-12-05): the scream rule — one sentence + one bracket replaced, '4' = the previous bytes ----------
try {
  const r2 = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'react2.test.mjs'), site], { encoding: 'utf8', timeout: 120000 });
  const ok = String(r2.stdout || '');
  check("REACT2: '8' replaces the one sentence and the one bracket (shorter in total, names <say>), '4' is the previous form, the kill removes the sentence", /^OK react2/m.test(ok) && r2.status === 0, (ok.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300));
} catch (e) {
  check('REACT2: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}
// ---------- SLIM2 (2026-12-05): 9 duplicate lines + 1 section dropped from the outgoing system prompt; without the key = the previous bytes ----------
try {
  const s2 = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'slim2.test.mjs'), site], { encoding: 'utf8', timeout: 120000 });
  const ok = String(s2.stdout || '');
  check('SLIM2: with the key exactly 9 lines and the priority section are dropped (near-miss lines, the speaker-tag section, the seed section and the cross-turn motif line stay); the kill key wins', /^OK slim2/m.test(ok) && s2.status === 0, (ok.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300));
} catch (e) {
  check('SLIM2: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}
// ---------- RECUR1 (2026-12-05, test-only key): one sentence next to the input naming up to 3 phrasings that recur in the recent narration ----------
try {
  const r1 = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'recur1.test.mjs'), site], { encoding: 'utf8', timeout: 120000 });
  const ok = String(r1.stdout || '');
  check('RECUR1: without the key nothing is added; with it, up to 3 recurring narration phrasings (not dialogue, not the player\'s own words) are named once next to the input', /^OK recur1/m.test(ok) && r1.status === 0, (ok.match(/^FAIL.*$/gm) || []).join(' | ').slice(0, 300));
} catch (e) {
  check('RECUR1: fixture runs in node', false, String(e && e.stack || e).slice(0, 200));
}

// ---------- GATEORDER1 (2026-12-22): nothing that runs before the Vault send gate sends anything by itself ----------
// ---------- A2FIRSTIN1 (2026-12-22): the first input of a new story reaches the narrator ----------
// ---------- HVOPT1 (2026-12-22): two choices for how much the hero talks; a stored C is read as B ----------
// ---------- LORECAP1 / OPENTAG1: unit tests that existed but were not run from here ----------
for (const [f, mark, name] of [
  ['gateorder1.test.mjs', /^OK gateorder1/m, 'GATEORDER1: the parts and inline scripts before the Vault send gate send nothing at load, in their timers or on page events; an added part, another host or a part that sends is caught'],
  ['registry1.test.mjs', /^OK registry1/m, 'REGISTRY1: a test counts as run only when it was really started; a name in a comment, a syntax check, a failing or a cut-off start do not pass'],
  ['a2firstin1.test.mjs', /^OK a2firstin1/m, 'A2FIRSTIN1: the first input of a new story (typed, or picked from the sample buttons) reaches the request once, also when it is sent again; the opening text of "start", blank input, the kill, a story that is not A2 and the later turns are as before'],
  ['hvopt1.test.mjs', /^OK hvopt1/m, 'HVOPT1: "how much does the hero talk" offers two choices; a stored C is read as B on the screen, in the request and in the clean-up after the reply, the stored value is never rewritten; the kill, HVA1Off, Force and HEROVOICE1Off give C back'],
  ['a4set1.test.mjs', /^OK a4set1/m, 'A4SET1: the world rules, the setting cards and the opening scene the player wrote reach the request of an A2 story once, as written; the cards are the text fix313 added in that build, never a heading found in the text: a part of another text, a copy of the cards in the player\'s own text (same names, lengths and notice), a stale record and a cut notice for GM-only cards do not remove, replace or leak anything; without settings, with only extra instructions and with the kill the request is as before'],
  ['cardmark1.test.mjs', /^OK cardmark1/m, 'CARDMARK1: the setting cards are added once also when the player\'s own text (extra instructions, notes, input) contains the words of the cards heading; without such words, without cards, with two fix313 wrappers and with the kill the request is as before; the record A4SET1 reads stays right'],
  ['a4instr1.test.mjs', /^OK a4instr1/m, 'A4INSTR1: the extra instructions reach the request of an A2 story once, in their own section, the last of the settings; their text is never taken for a memory section, setting cards, a GM-only card or an input line, and no real section is removed; blank, the kills and the switch of the instructions leave the request as before; a duplicate is left out only when the same whole text really stays in the request'],
  ['beat1.test.mjs', /^OK beat1/m, 'BEAT1: on a "continue" turn of a listed story on the owner\'s device with the key, the narrator memo is added once at the end of the user message, with the wording and the six types of the 12-13 comparison; ordinary input, turn 0, carried rewrites, "regenerate" (told apart by the app\'s own record, also when G.retry was replaced), other stories, no key, the kill, a non-owner or an owner answer without status "active" leave the request byte-identical; BEAT1 wraps no function and starts no timer; past continue turns are counted by their real form, with no cap; the type of a turn is the same after a reload; nothing is stored, nothing is sent'],
  // ---------- TURNKEEP1 (2026-12-22, GPT #COWORK-3187 A2): an arrived reply is not thrown away by the save-order gates ----------
  ['turnkeep1.test.mjs', /^PASS TURNKEEP1/m, 'TURNKEEP1: an arrived reply refused by a save-order gate is kept in memory and confirmed once by the same gate; dropped with a reason when the account, story or turns changed; nothing stored; the kill = as before'],
  // ---------- ONENOTE1 (2026-12-22, GPT #COWORK-3202 S5): one save notice at a time ----------
  ['onenote1.test.mjs', /^PASS ONENOTE1/m, 'ONENOTE1: the stop note and the waiting banner are never shown together; after the note is closed the banner does not say "avoid reloading" and the unsaved fact stays; a hidden note element does not count; a confirmed save clears it; no storage write, no request; the kill = as before; #3214: a second stop after a save is handled like the first, no marker = no "not synced" claim'],
  ['inpedit1.test.mjs', /^OK inpedit1/m, 'INPEDIT1: editing a past input changes that text (and the hero card of a SAY turn, only when it is known to be the copy of the input) in one save and nothing else; off, kill, a lock, another account, a changed history, a kept reply, a refused or failed save write nothing'],
  ['snap1follow1.test.mjs', /^OK snap1follow1/m, 'SNAP1FOLLOW1: after a past turn was edited (input or the head of the text) and the page reloaded, undo restores the state; a regenerated turn, another version, another story or account is never followed; kill and no edit are as before'],
  // ---------- VOICESRC1 (2026-12-22, GPT #COWORK-3198 L5-1, #COWORK-3205 U1/U2, #COWORK-3208 M4-M7): a guessed speaker does not teach a first-person word or give a voice sample ----------
  ['voicesrc1.test.mjs', /^OK voicesrc1/m, 'VOICESRC1: fix377 learns the first-person word and picks the voice sample only from lines with a confirmed speaker (a tag that still names the person in the text, a hand correction whose latest target is the label, the SAY input typed in full on the hero\'s card, a react voice; 美羽 is not 美羽子; a registered name is not folded into another registered person; the checked say/who is what is learned); only a narrator reply writes the promotion log of fix464 and its per-turn memory (not other requests, not a late reply); stored voices are not rewritten; the kill gives the old behaviour'],
  ['lorecap1.test.mjs', /^OK lorecap1/m, 'LORECAP1: its own unit test passes'],
  ['opentag1.test.mjs', /^OK opentag1/m, 'OPENTAG1: its own unit test passes']]) {
  const t = spawnSync(process.execPath, [path.join(here, f), site], { encoding: 'utf8', timeout: 120000 }), o = String(t.stdout || '');
  check(name, mark.test(o) && t.status === 0, (o.match(/^(FAIL|NG).*$/gm) || []).join(' | ').slice(0, 300) || String(t.stderr || '').slice(0, 200));
}
// ---------- the list of test files, compared with what was really started above; browser / Worker tests are named as NOT RUN (never counted as PASS) ----------
const testFiles = fs.readdirSync(here).filter(f => /\.(mjs|cjs|js)$/.test(f) && f !== 'run_all.mjs').sort();
const { notRun, leftOut, notOk } = judge(testFiles, ran);
check('every unit test file in tests/ was really started from here', leftOut.length === 0, leftOut.join(', '));
check('every started test file ended with exit code 0', notOk.length === 0, notOk.join(', '));

// ---------- report ----------
const fail = results.filter(r => !r.ok);
const summary = { site, version: ver, loaded_js: loaded.size, pass: results.length - fail.length, fail: fail.length, not_run: notRun, started: Object.fromEntries(ran), results };
if (asJson) console.log(JSON.stringify(summary, null, 1));
else {
  for (const r of results) console.log((r.ok ? 'PASS ' : 'FAIL ') + r.name + (r.detail && !r.ok ? '  -> ' + r.detail : ''));
  console.log(`\nNOT RUN here: ${notRun.length} (need a browser or a Worker copy; run them on their own): ${notRun.join(', ')}`);
  console.log(`\n${summary.pass} PASS / ${summary.fail} FAIL  (version ${ver}, ${loaded.size} loaded .js)`);
}
process.exit(fail.length ? 1 : 0);
