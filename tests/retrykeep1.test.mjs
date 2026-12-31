// RETRYKEEP1: the watcher holds the popped turn in memory, shows the "restore" notice only when nothing is running, and lets go when a new turn lands.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function boot(keys){
  const store = Object.assign({}, keys), els = {}, toasts = [];
  const mkEl = () => ({ style: {}, children: [], setAttribute(){}, appendChild(c){ this.children.push(c); c.parentNode = this; }, removeChild(c){ if (c.id) delete els[c.id]; }, parentNode: null });
  const body = mkEl(); body.appendChild = function(c){ if (c.id) els[c.id] = c; c.parentNode = body; };
  const doc = { getElementById: id => els[id] || null, createElement: mkEl, body };
  els.sendBtn = { disabled: false };
  let now = 1000000; const ivs = [];
  const win = { localStorage: { getItem: k => (k in store ? store[k] : null) }, document: doc, setInterval: (f) => { ivs.push(f); return ivs.length; }, clearInterval(){}, Date: { now: () => now }, Promise, JSON,
    showToast: (m, e) => toasts.push([m, !!e]), __v292Dfix697: { status: () => ({ storyId: win.__sid }) }, __sid: 'storyA',
    __v292DfixLAT1: { status: () => ({ pending: win.__lat }) }, __lat: false, __v292Dfix912: { status: () => ({ preflightBusy: win.__pf, pending: null }) }, __pf: false, __v292Dfix892: { holdKind: () => '' } };
  win.window = win;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'v292DfixRETRYKEEP1-retry-keep.js'), 'utf8'), win);
  return { win, els, toasts, K: win.__v292DfixRETRYKEEP1, adv: ms => { now += ms; } };
}
let fail = 0; const A = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } };
const mkStory = () => { const t1 = { id: 1 }, t2 = { id: 2 }; const S = { turns: [t1], inFlight: false }; let restored = 0;
  const o = { len: 1, prev: t1, playerText: '入力', inputType: 'DO', getLen: () => S.turns.length, getPrev: () => S.turns[S.turns.length - 1] || null, inFlight: () => S.inFlight,
              restore: async () => { if (S.turns.length !== 1) return { ok: false, why: 'changed' }; S.turns.push(t2); restored++; return { ok: true }; } };
  return { S, o, t2, n: () => restored }; };
{ const b = boot({ v292DfixRETRYKEEP1Off: '1' }); const s = mkStory(); A(b.K.on() === false && b.K.arm(s.o) === false && b.K.pending() === null, 'kill: arm refused, nothing pending'); }
{ const b = boot({}); A(b.K.on() === true, 'on by default'); }
{ const b = boot({ v292DfixRETRYKEEP1On: '1', v292DfixRETRYKEEP1Off: '1' }); A(b.K.on() === false, 'kill wins'); }
{ // nothing happens → notice after quiet ticks → restore
  const b = boot({ v292DfixRETRYKEEP1On: '1' }); const s = mkStory();
  A(b.K.arm(s.o) === true && b.K.status().armed, 'armed');
  b.K._tick(); A(!b.els['v292DfixRETRYKEEP1-note'], 'no notice on the first tick');
  b.adv(1000); b.K._tick(); A(!b.els['v292DfixRETRYKEEP1-note'], 'no notice before 3 s');
  A(b.K.pending() && b.K.pending().playerText === '入力', 'pending: a second regenerate would only resend');
  b.win.__lat = true; A(b.K.pending() && b.K.pending().playerText === '入力', 'pending ignores the LAT1 mark of the press itself'); b.win.__lat = false;
  b.adv(1000); b.K._tick(); b.adv(1000); b.K._tick();
  b.adv(2500); b.K._tick(); A(!!b.els['v292DfixRETRYKEEP1-note'], 'notice once nothing is running');
  b.els.sendBtn.disabled = true; b.K._tick(); A(!b.els['v292DfixRETRYKEEP1-note'] && b.K.status().armed && b.K.pending().busy === true, 'generation started: notice hidden, still held, pending says busy');
  b.els.sendBtn.disabled = false; b.K._tick(); b.K._tick(); A(!!b.els['v292DfixRETRYKEEP1-note'], 'generation ended without a turn: notice again');
  b.els.inp = { value: '入力' };
  b.K._restore(); await new Promise(r => setTimeout(r, 5));
  // Retry now uses the previous turn directly. Even an identical line in the box belongs to the player.
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  A(html.includes("continuation=retry||choice==='cont'") && html.includes('retry?retry.playerText:') &&
    html.includes("if(!continuation){inputEl.value=''") && b.els.inp.value === '入力', 'retry keeps an identical unsent draft on restore');
  A(s.n() === 1 && s.S.turns.length === 2 && s.S.turns[1] === s.t2 && !b.K.status().armed && b.K.status().stats.restored === 1, 'restore: same turn object back, let go');
  A(b.toasts.some(t => t[0] === '前の文章を戻しました。'), 'said so only after the restore resolved ok');
}
{ // new turn lands → let go silently
  const b = boot({ v292DfixRETRYKEEP1On: '1' }); const s = mkStory(); b.K.arm(s.o); s.S.turns.push({ id: 9 }); b.adv(5000); b.K._tick();
  A(!b.K.status().armed && !b.els['v292DfixRETRYKEEP1-note'] && b.K.status().stats.disarmed['new-turn'] === 1 && s.n() === 0 && b.toasts.length === 0, 'new turn: silent let-go');
}
{ // busy by LAT1 / preflight / inFlight keeps the notice away; story switch / other turn lets go
  const b = boot({ v292DfixRETRYKEEP1On: '1' }); const s = mkStory(); b.K.arm(s.o); b.adv(5000);
  b.win.__lat = true; b.K._tick(); b.K._tick(); A(!b.els['v292DfixRETRYKEEP1-note'], 'LAT1 pending: no notice');
  b.win.__lat = false; b.win.__pf = true; b.K._tick(); b.K._tick(); A(!b.els['v292DfixRETRYKEEP1-note'], 'preflight: no notice');
  b.win.__pf = false; s.S.inFlight = true; b.K._tick(); b.K._tick(); A(!b.els['v292DfixRETRYKEEP1-note'], 'in flight: no notice');
  s.S.inFlight = false; b.K._tick(); b.K._tick(); A(!!b.els['v292DfixRETRYKEEP1-note'], 'quiet: notice');
  b.els.sendBtn.disabled = true; b.K._restore(); A(s.n() === 0 && b.K.status().stats.refused === 1, 'restore pressed while busy: refused');
  b.els.sendBtn.disabled = false; b.win.__sid = 'storyB'; b.K._tick(); A(!b.K.status().armed && b.K.status().stats.disarmed['other-story'] === 1, 'other story: let go');
  const s2 = mkStory(); b.win.__sid = 'storyA'; b.K.arm(s2.o); s2.S.turns[0] = { id: 7 }; b.K._tick(); A(b.K.status().stats.disarmed['other-turn'] === 1, 'other last turn: let go');
  const s3 = mkStory(); b.K.arm(s3.o); s3.S.turns.pop(); A(b.K.pending() === null && b.K.status().stats.disarmed['shorter'] === 1, 'shorter (undo): let go');
}
console.log(fail ? 'FAIL retrykeep1' : 'PASS RETRYKEEP1: popped turn is held in memory; notice only when idle; restore on press; silent let-go on a new turn / other story; kill is a no-op');
process.exit(fail ? 1 : 0);
