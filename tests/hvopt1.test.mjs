// HVOPT1 (2026-12-22): "主人公はどれくらい喋る？" offers A and B only. A story that has C stored is read as B; the stored value is never rewritten.
// C stays as an internal value (HEROVOICE1Off, HVA1Off, Force). kill v292DfixHVOPT1Off='1' = C can be chosen and a stored C is C again.
// Runs the real HEROVOICE1 file with a small stand-in for the page (no network, no browser, made-up text).
// Two groups: SPEC = new behaviour (red on the version before); KEEP = what must stay as it was (green on both).  usage: node tests/hvopt1.test.mjs [site_dir]
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const site = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..')), src = f => fs.readFileSync(path.join(site, f), 'utf8');
const HV = src('v292DfixHEROVOICE1-hero-voice.js'), K = 'v292DfixHEROVOICE1:chr6_slot_', KEY = K + 't1', C_LABEL = '入力したときだけ';
let bad = 0, n = 0; const A = (ok, m, d) => { n++; if (!ok) { bad++; console.log('FAIL ' + m + (d === undefined ? '' : ' | ' + JSON.stringify(d).slice(0, 200))); } };

class El {   // only what the settings row uses
  constructor(tag, doc) { this.tag = tag; this.doc = doc; this.kids = []; this.at = {}; this.on = {}; this.parentNode = null; this.className = ''; this._t = ''; this.value = ''; const has = () => this.className.split(' '); this.classList = { contains: c => has().includes(c), add: c => { if (!has().includes(c)) this.className += ' ' + c; }, toggle: (c, v) => { this.className = has().filter(x => x !== c).concat(v ? [c] : []).join(' '); } }; }
  set id(v) { this.at.id = v; } get id() { return this.at.id || ''; } set textContent(v) { this._t = v; } get textContent() { return this._t + this.kids.map(k => k.textContent).join(''); }
  setAttribute(k, v) { this.at[k] = String(v); } getAttribute(k) { return k in this.at ? this.at[k] : null; } removeAttribute(k) { delete this.at[k]; }
  insertBefore(e, r) { if (e.parentNode) e.parentNode.removeChild(e); const i = r ? this.kids.indexOf(r) : -1; this.kids.splice(i < 0 ? this.kids.length : i, 0, e); e.parentNode = this; } appendChild(e) { this.insertBefore(e, null); } removeChild(e) { this.kids = this.kids.filter(k => k !== e); e.parentNode = null; } get nextSibling() { const s = this.parentNode.kids; return s[s.indexOf(this) + 1] || null; }
  addEventListener(t, f) { this.on[t] = f; } all() { return this.kids.flatMap(k => [k, ...k.all()]); }
  querySelectorAll(q) { return this.all().filter(e => q === 'select' ? e.tag === 'select' : q === '.hv1-note' ? e.className === 'hv1-note' : q === 'li[data-hv1-mode]' ? e.tag === 'li' : false); } querySelector(q) { return this.querySelectorAll(q)[0] || null; }
}
function world(ls = {}, story = 't1') {
  const L = new Map(Object.entries(ls)), writes = [], ticks = [], doc = { readyState: 'complete', activeElement: null }; doc.head = new El('head', doc); doc.body = new El('body', doc); doc.createElement = t => new El(t, doc); doc.getElementById = i => [...doc.head.all(), ...doc.body.all()].find(e => e.id === i) || null;
  const bar = new El('div', doc), tg = new El('b', doc), kn = new El('div', doc); bar.id = 'topbar'; tg.id = 'v243-toggle'; doc.body.appendChild(bar); bar.appendChild(tg); doc.body.appendChild(kn); doc.querySelector = q => q === '#v880-detail .v880-knobs' ? kn : null;
  const w = { console: { log() {}, warn() {} }, document: doc, location: { search: '' }, setInterval: f => ticks.push(f), setTimeout: () => 0, clearTimeout() {}, addEventListener() {}, __chronicleDocumentStoryKey: 'chr6_slot_' + story, localStorage: { getItem: k => L.has(k) ? L.get(k) : null, setItem: (k, v) => { writes.push(k); L.set(k, String(v)); }, removeItem: k => { writes.push(k); L.delete(k); } } };
  w.window = w; vm.createContext(w); vm.runInContext(HV, w);
  const row = id => { const e = doc.getElementById(id); return e && { opts: e.querySelector('select').kids.map(o => o.value).join(''), val: e.querySelector('select').value, li: e.querySelectorAll('li[data-hv1-mode]').map(x => x.getAttribute('data-hv1-mode')).join(''), all: e.title + e.textContent, el: e }; };
  return { w, H: w.__v292DfixHEROVOICE1, L, writes, tick: () => ticks.forEach(f => f()), row };
}
const OLD = world().H.OLD, SYS = '＜あなたの役割＞\n【出力の形式（これだけは形式として守る）】\n' + OLD.S417 + '\n' + OLD.SAG + '\n' + OLD.SAGS + '\n' + OLD.SMONO + '\n' + 'あ'.repeat(2500);
const BODY = JSON.stringify({ model: 'm', messages: [{ role: 'system', content: SYS }, { role: 'user', content: '{"currentInput":{"type":"SAY","text":"頼む"}}' }] });
const NARR = ['蓮は「この棚は全部おれが運ぶから心配しなくていい」と言った。', '美羽は蓮を見て、その手首を握った。「離さないでよ」', '拓真が笑った。「忘れるなよ」'], lock = H => H.lockFilter(NARR.slice(), { mode: H.lockMode(), hero: '蓮', npcs: ['美羽', '拓真'], inputType: 'SAY', inputText: '頼む', heroDesc: '' }).join('\n');

const c = world({ [KEY]: 'C' }), b = world({ [KEY]: 'B' });
for (let i = 0; i < 3; i++) { c.tick(); c.H.rewriteBody(BODY); lock(c.H); }
A(c.H.mode() === 'B' && c.H.lockMode() === 'B' && c.row('hv1-adj').val === 'B' && c.row('hv1-set').val === 'B', 'SPEC: a stored C is B on the screen, in the request and in the clean-up after the reply', [c.H.mode(), c.H.lockMode()]);
A(c.L.get(KEY) === 'C' && c.writes.length === 0, 'KEEP: reading, sending and drawing never write the stored value', c.writes);
A(c.H.rewriteBody(BODY) === b.H.rewriteBody(BODY) && c.H.rewriteBody(BODY) !== BODY, 'SPEC: the request with a stored C is the request of B, byte for byte');
A(lock(c.H) === lock(b.H) && lock(c.H).includes(NARR[1]) && lock(c.H).includes(NARR[2]), 'SPEC: the clean-up with a stored C is the clean-up of B; the lines of the other people stay', lock(c.H));
A(['hv1-adj', 'hv1-set'].every(i => c.row(i).opts === 'AB' && !c.row(i).all.includes(C_LABEL)) && c.row('hv1-set').li === 'AB', 'SPEC: two choices, and no trace of C in the text of either row');
A(world().row('hv1-adj').opts === 'AB' && world().row('hv1-set').opts === 'AB', 'SPEC: two choices in a story with nothing stored');
A(c.H.setMode('C') === false && c.L.get(KEY) === 'C', 'SPEC: C cannot be chosen any more');
const pick = world({ [KEY]: 'C' }), sel = pick.row('hv1-set').el.querySelector('select'); sel.value = 'A'; sel.on.change(); A(pick.H.mode() === 'A' && !pick.L.has(KEY), 'KEEP: choosing A from there works (default = no key)'); sel.value = 'B'; sel.on.change(); A(pick.H.mode() === 'B' && pick.L.get(KEY) === 'B', 'KEEP: choosing B stores B');
A(world({ [KEY]: 'C' }, 't2').H.mode() === 'A', 'KEEP: another story is not affected (default A)');
A(world({ [K + 't2']: 'C', [KEY]: 'A' }, 't1').H.mode() === 'A', 'KEEP: a C stored for another story does not leak here');
for (const m of ['A', 'B']) { const x = world({ [KEY]: m }); A(x.H.mode() === m && x.H.lockMode() === m && x.L.get(KEY) === m && x.H.rewriteBody(BODY) !== BODY, 'KEEP: a stored ' + m + ' is ' + m); }
const old = (x, t) => { A(x.H.mode() === 'C' && x.H.lockMode() === 'C' && x.H.rewriteBody(BODY) === BODY, t + ': mode C, the request is not touched', x.H.mode()); };
const kill = world({ [KEY]: 'C', v292DfixHVOPT1Off: '1' }); old(kill, 'KEEP: kill HVOPT1Off'); A(kill.row('hv1-adj').opts === 'ABC' && kill.row('hv1-set').li === 'ABC' && kill.H.setMode('C') === true, 'KEEP: kill: three choices, C can be chosen');
old(world({ [KEY]: 'C', v292DfixHVA1Off: '1' }), 'KEEP: HVA1Off with a stored C'); old(world({ v292DfixHVA1Off: '1' }), 'KEEP: HVA1Off with nothing stored'); A(world({ v292DfixHVA1Off: '1' }).row('hv1-adj').opts === 'ABC', 'KEEP: HVA1Off: three choices, because its default is C');
old(world({ [KEY]: 'B', v292DfixHEROVOICE1Force: 'C' }), 'KEEP: Force C'); const off = world({ [KEY]: 'C', v292DfixHEROVOICE1Off: '1' }); old(off, 'KEEP: HEROVOICE1Off'); A(!off.row('hv1-adj') && !off.row('hv1-set'), 'KEEP: HEROVOICE1Off: no row on the screen');
const live = world({ [KEY]: 'C' }); live.L.set('v292DfixHVOPT1Off', '1'); live.tick(); const l1 = live.row('hv1-adj'); live.L.delete('v292DfixHVOPT1Off'); live.tick(); const l2 = live.row('hv1-adj'); A(l1.opts === 'ABC' && l1.val === 'C', 'KEEP: the kill works without a reload'); A(l2.opts === 'AB' && l2.val === 'B', 'SPEC: and so does taking it back');
// the other files that ask for the mode go through mode() / lockMode(); none of them reads the stored key by itself
for (const [f, re] of [['v292DfixACTOR1-input-actor.js', /H\.mode\(\) === 'C'/], ['v292DfixPRUNE3-sys-prune3.js', /\? H\.mode\(\) : 'C'/], ['v292DfixA2SEND1-a2-send.js', /H\.mode\(\) === 'B'/], ['index.html', /\? H\.lockMode\(\) : 'C'/]]) A(re.test(src(f)), 'KEEP: ' + f + ' asks HEROVOICE1 for the mode');
const direct = fs.readdirSync(site).filter(f => /\.(js|html)$/.test(f) && f !== 'v292DfixHEROVOICE1-hero-voice.js' && /(getItem|setItem|ls)\(\s*['"]v292DfixHEROVOICE1:/.test(src(f))); A(!direct.length, 'KEEP: no other file reads or writes the stored key', direct);
console.log(bad ? `NG hvopt1 ${bad}/${n}` : `OK hvopt1 ${n} checks`); process.exit(bad ? 1 : 0);
