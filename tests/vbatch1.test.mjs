// VBATCH1 (CopyGate, transport only; default ON, kill v292DfixVBATCH1Off): after the Worker reports maxIds and judged, the vault2visible probe is sent in
// batches of that size instead of 50. What is asked, how often, and what an answer means do not change. An answer to a
// request of more than 50 ids is adopted only when every id sent was judged. Synthetic ids only; fake clock and server.
import { boot, baselineSrc, SRC, AUTH_KEY, sid, live, tomb } from './copygate_rig.mjs';
let fail = 0, n = 0; const A = (c, m) => { n++; if (!c) { fail++; console.log('FAIL', m); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const OLD = baselineSrc();
const ON = {};                                   // default ON since 20261202-vbatch2 (the trial key is no longer read)
const KILL = { v292DfixVBATCH1Off: '1' };
/* a device with `count` stories: the first `liveN` are live rows with a body, the rest are purged tombstone rows */
function device(count, extra, liveN) {
  liveN = liveN === undefined ? Math.min(count, 14) : liveN;
  const rows = [], ls = {};
  for (let i = 0; i < count; i++) { const id = sid(i, 'v'); if (i < liveN) { rows.push(live(id)); ls['chr6_slot_' + id] = '{"turns":[1]}'; } else rows.push(tomb(id)); }
  ls.chr6_slots_meta = JSON.stringify(rows);
  return Object.assign(ls, extra || {});
}
const idsOf = count => Array.from({ length: count }, (_, i) => sid(i, 'v'));
const newKey = (X, id, k) => X.set(X.LS, 'chr6_snap_' + id + '_' + (1790000000000 + (k || 0)), '{}');
const sorted = a => a.slice().sort();
const core = st => { const o = Object.assign({}, st); delete o.vb; return o; };
const sizes = a => a.bodies ? a.n : 0;
/* requests of every probe since call index `from`: [[ids per request...], ...] */
function shape(X, from) { const out = []; let cur = null, b = null; for (const c of X.probes(from)) { if (b !== c.burst) { out.push(cur = []); b = c.burst; } cur.push(c.ids.length); } return out; }

/* 0. the fix is where the test expects it; without the key the file behaves as the shipped one */
A(/VBATCH1/.test(SRC) && /v292DfixVBATCH1Off/.test(SRC) && !/g\('v292DfixVBATCH1On'\)/.test(SRC), '0: VBATCH1 is in the file with its kill key; the trial key is not read');
A(OLD !== null, '0: the shipped file (0ee6d2b) is available for comparison');

/* 1. kill (with or without the old trial key): 50 per request for ever, against the old and the new Worker; state and stored answer equal the file before VBATCH1 */
for (const [name, extra] of [['kill', KILL], ['kill + old trial key', { v292DfixVBATCH1On: '1', v292DfixVBATCH1Off: '1' }]]) for (const vbServer of [false, true]) {
  const run = async src => { const X = boot({ ls: device(120, extra), src, serverHidden: [sid(3, 'v'), sid(70, 'v'), sid(115, 'v')] });
    X.server.vb = vbServer; X.server.cap = vbServer ? 1000 : 50; await X.settle(); await X.advance(45000);
    X.server.hidden.add(sid(5, 'v')); X.server.hidden.delete(sid(70, 'v')); await X.advance(15000);
    return { X, shape: shape(X), st: core(X.status()), rec: X.LS.getItem(AUTH_KEY), asked: X.probes().map(c => c.raw) }; };
  const N = await run(SRC), tag = '1 ' + name + (vbServer ? ' / new Worker' : ' / old Worker');
  A(N.shape.length === 5 && N.shape.every(p => same(p, [50, 50, 20])), tag + ': 3 requests of 50 / 50 / 20 on every probe: ' + JSON.stringify(N.shape));
  A(N.X.status().vb.on === false && N.X.status().vb.cap === 50 && N.X.status().vb.fallbacks === 0, tag + ': batch size stays 50');
  A(same(sorted(N.st.hidden), sorted([sid(3, 'v'), sid(5, 'v'), sid(115, 'v')])), tag + ': hidden set follows the server');
  if (OLD) { const O = await run(OLD);
    A(same(N.asked, O.asked), tag + ': every request body equals the shipped file');
    A(same(Object.assign({}, N.st, { log: 0 }), Object.assign({}, core(O.st), { log: 0 })) && N.rec === O.rec, tag + ': status and stored answer equal the shipped file'); }
  A(N.X.errors.length === 0, tag + ': no error'); }

/* 1b. default (no key at all): against the old Worker, and on a device with 50 ids or fewer against the new Worker, every request body and the stored answer equal the file before VBATCH1 */
if (OLD) for (const [name, count, vbServer] of [['120 ids / old Worker', 120, false], ['50 ids / new Worker', 50, true], ['10 ids / new Worker', 10, true], ['0 ids / new Worker', 0, true]]) {
  const run = async src => { const X = boot({ ls: device(count), src, serverHidden: count ? [sid(3, 'v')] : [] }); X.server.vb = vbServer; X.server.cap = vbServer ? 1000 : 50; await X.settle(); await X.advance(45000);
    if (count) { X.server.hidden.add(sid(5, 'v')); X.server.hidden.delete(sid(3, 'v')); } await X.advance(15000);
    return { st: core(X.status()), rec: X.LS.getItem(AUTH_KEY), asked: X.probes().map(c => c.raw), errs: X.errors.length }; };
  const N = await run(SRC), O = await run(OLD);
  A(same(N.asked, O.asked) && N.asked.length > 0, '1b default, ' + name + ': every request body equals the file before VBATCH1 (' + N.asked.length + ' requests)');
  A(same(Object.assign({}, N.st, { log: 0 }), Object.assign({}, core(O.st), { log: 0 })) && N.rec === O.rec && N.errs === 0, '1b default, ' + name + ': status and stored answer equal'); }

/* 2. default + new Worker: first probe 50 at a time, then one request; same ids, same order, same account field; same result as the shipped file */
{ const hid = [sid(3, 'v'), sid(70, 'v'), sid(115, 'v')];
  const X = boot({ ls: device(120, ON), serverHidden: hid }); X.server.vb = true; X.server.cap = 1000; await X.settle();
  A(same(shape(X), [[50, 50, 20]]), '2: the first probe does not know the cap yet: 50 / 50 / 20');
  A(X.status().vb.cap === 1000 && X.status().effective === 'vault', '2: cap learned from the answers: ' + X.status().vb.cap);
  A(same(sorted(X.status().hidden), sorted(hid)), '2: first answer applied');
  const n0 = X.server.calls.length; await X.advance(15000);
  const p = X.probes(n0);
  A(p.length === 1 && p[0].ids.length === 120, '2: the next probe is ONE request with all 120 ids: ' + JSON.stringify(shape(X, n0)));
  A(same(p[0].ids, X.probes(0).slice(0, 3).flatMap(c => c.ids)), '2: same ids in the same order as the 50-at-a-time probe');
  A(p[0].expectAcct === X.probes(0)[0].expectAcct && p[0].expectAcct === 'acct-A' && p[0].op === 'vault2visible', '2: same op and same expected-account field');
  A(same(sorted(X.status().hidden), sorted(hid)) && X.status().vb.lastReqs === 1 && X.status().vb.lastIds === 120, '2: hidden set unchanged after the single request');
  A(newKey(X, sid(70, 'v'), 1) === 'SecurityError' && newKey(X, sid(115, 'v'), 1) === 'SecurityError' && newKey(X, sid(71, 'v'), 1) === 'ok', '2: hidden ids beyond the 50th are still refused, visible ones still pass');
  /* lock / unhide changes arrive with the single request exactly as with three */
  X.server.hidden.add(sid(118, 'v')); X.server.hidden.delete(sid(70, 'v')); await X.advance(15000);
  A(same(sorted(X.status().hidden), sorted([sid(3, 'v'), sid(115, 'v'), sid(118, 'v')])), '2: a story hidden elsewhere and one unhidden are both reflected on the next tick');
  const n1 = X.server.calls.length; await X.advance(60000);
  A(same(shape(X, n1), [[120], [120], [120], [120]]), '2: 15 s tick unchanged (4 probes per minute), 1 request each: ' + JSON.stringify(shape(X, n1)));
  A(X.status().vb.fallbacks === 0 && X.errors.length === 0, '2: no fallback, no error');
  if (OLD) { const O = boot({ ls: device(120, ON), src: OLD, serverHidden: hid }); O.server.vb = true; O.server.cap = 1000; await O.settle(); await O.advance(15000);
    O.server.hidden.add(sid(118, 'v')); O.server.hidden.delete(sid(70, 'v')); await O.advance(75000);
    A(same(sorted(O.status().hidden), sorted(X.status().hidden)) && O.status().effective === X.status().effective, '2: same hidden set and state as the shipped file after the same sequence');
    A(O.LS.getItem(AUTH_KEY) === X.LS.getItem(AUTH_KEY), '2: the stored answer is byte-identical to the shipped file');
    A(O.probes().length === 21 && X.probes().length === 3 + 6, '2: requests in 90 s: shipped ' + O.probes().length + ' -> ' + X.probes().length); } }

/* 3. key on + old Worker (no maxIds / judged): stays at 50 for ever, nothing else changes */
{ const X = boot({ ls: device(120, ON), serverHidden: [sid(70, 'v')] }); await X.settle(); await X.advance(60000);
  A(shape(X).length === 5 && shape(X).every(p => same(p, [50, 50, 20])), '3: old Worker -> 50 / 50 / 20 on every probe');
  A(X.status().vb.cap === 50 && X.status().vb.fallbacks === 0 && same(X.status().hidden, [sid(70, 'v')]), '3: cap 50, no fallback, hidden set right'); }
/* 3b. mixed Worker versions inside ONE probe (a rollout: some requests reach the new Worker, some the old): the size stays 50 */
function mixed(X, pattern) { let k = 0, cur = true;
  Object.defineProperty(X.server, 'cap', { get() { cur = pattern(k++); return cur ? 1000 : 50; }, set() {}, configurable: true });
  Object.defineProperty(X.server, 'vb', { get() { return cur; }, set() {}, configurable: true }); }
for (const [name, pat] of [['new/old/new', k => k % 2 === 0], ['old/new/old', k => k % 2 === 1], ['new/new/old', k => k % 3 !== 2], ['old/new/new', k => k % 3 !== 0]]) {
  const hid = [sid(3, 'v'), sid(70, 'v'), sid(115, 'v')];
  const X = boot({ ls: device(120, ON), serverHidden: hid }); mixed(X, pat); await X.settle();
  A(X.status().vb.cap === 50, '3b ' + name + ': one answer without the cap in a probe -> size stays 50 (got ' + X.status().vb.cap + ')');
  await X.advance(60000);
  A(shape(X).every(p => same(p, [50, 50, 20])), '3b ' + name + ': 50 / 50 / 20 on every probe');
  A(same(sorted(X.status().hidden), sorted(hid)) && X.status().effective === 'vault' && X.status().vb.fallbacks === 0, '3b ' + name + ': hidden set right, authority kept, no fallback'); }
/* 3c. the whole Worker changes between two probes: learned, then an answer without the cap -> 50 */
{ const X = boot({ ls: device(40, ON) }); X.server.vb = true; X.server.cap = 1000; await X.settle(); A(X.status().vb.cap === 1000, '3c pre: learned');
  X.server.vb = false; X.server.cap = 50; await X.advance(15000); A(X.status().vb.cap === 50 && X.status().effective === 'vault', '3c: back to 50 when the answer has no cap (40 ids: adopted as before)'); }

/* 4. Worker rolled back while this tab has learned 1000: the short answer is NOT adopted; asked again 50 at a time at once */
{ const hid = [sid(3, 'v')];
  const X = boot({ ls: device(120, ON), serverHidden: hid }); X.server.vb = true; X.server.cap = 1000; await X.settle(); await X.advance(15000);
  A(X.status().vb.cap === 1000 && same(X.status().hidden, hid), '4 pre: learned, one request per probe');
  X.server.vb = false; X.server.cap = 50; X.server.hidden.add(sid(60, 'v'));     // old Worker again; meanwhile a story was hidden elsewhere
  const n0 = X.server.calls.length, t0 = X.clock.t + 15000; await X.advance(15000);
  const sh = shape(X, n0);
  A(same(sh, [[120], [50, 50, 20]]), '4: one request of 120 (answered short), then at once 50 / 50 / 20: ' + JSON.stringify(sh));
  A(X.probes(n0).every(c => c.t === t0), '4: the repeat happens at the same moment (no 15 s wait)');
  A(same(sorted(X.status().hidden), sorted([sid(3, 'v'), sid(60, 'v')])), '4: result = the full 50-at-a-time answer (ids 51+ are NOT turned hidden by the short answer): ' + X.status().hidden.length);
  A(X.status().vb.cap === 50 && X.status().vb.fallbacks === 1 && X.status().effective === 'vault', '4: cap back to 50, one fallback, authority kept');
  A(newKey(X, sid(60, 'v'), 1) === 'SecurityError' && newKey(X, sid(61, 'v'), 1) === 'ok', '4: the newly hidden story is refused, its neighbour passes');
  const n1 = X.server.calls.length; await X.advance(30000);
  A(same(shape(X, n1), [[50, 50, 20], [50, 50, 20]]), '4: stays 50 at a time against the old Worker'); }
/* 4b. while the short answer is the only one (the repeat fails): nothing from it is adopted, the earlier deny-list stays, authority ends with the TTL */
{ const X = boot({ ls: device(120, ON), serverHidden: [sid(3, 'v')] }); X.server.vb = true; X.server.cap = 1000; await X.settle(); await X.advance(15000);
  X.server.vb = false; X.server.cap = 50; X.server.hidden.add(sid(110, 'v')); X.server.hidden.delete(sid(3, 'v'));
  const before = X.status().answeredAt; let seen = 0;
  const of = X.win.fetch; void of;
  X.server.mode = 'ok'; const n0 = X.server.calls.length;
  /* let the 120-request be answered (short), then make the repeat fail */
  const origPush = X.server.calls.push.bind(X.server.calls); X.server.calls.push = c => { const r = origPush(c); if (c.op === 'vault2visible' && ++seen === 1) queueMicrotask(() => { X.server.mode = 'fail'; }); return r; };
  await X.advance(15000);
  A(X.status().answeredAt === before, '4b: the short answer did not renew the authority');
  A(same(X.status().hidden, [sid(3, 'v')]), '4b: the earlier deny-list stays (nothing dropped, nothing invented): ' + JSON.stringify(X.status().hidden));
  A(newKey(X, sid(3, 'v'), 1) === 'SecurityError', '4b: a story the short answer called visible is still refused (answer not adopted)');
  await X.advance(31000);
  A(X.status().effective === 'unknown' && newKey(X, sid(110, 'v'), 1) === 'SecurityError' && newKey(X, sid(20, 'v'), 1) === 'SecurityError', '4b: no complete answer -> unknown after the TTL, every new story key refused');
  X.server.mode = 'ok'; await X.advance(15000);
  A(X.status().effective === 'vault' && same(X.status().hidden, [sid(110, 'v')]), '4b: recovered with a complete 50-at-a-time answer'); void n0; }

/* 5. partial / broken answers from a Worker that reports the fields */
{ /* judged smaller than sent (cap advertised 1000, really 100) */
  const X = boot({ ls: device(120, ON), serverHidden: [sid(110, 'v')] }); X.server.vb = true; X.server.cap = 100; X.server.maxIds = 1000; await X.settle();
  A(X.status().vb.cap === 1000, '5 pre: advertised cap learned');
  const n0 = X.server.calls.length; await X.advance(15000);
  A(same(shape(X, n0), [[120], [50, 50, 20]]) && X.status().vb.fallbacks === 1, '5: judged 100 of 120 -> not adopted, repeated 50 at a time: ' + JSON.stringify(shape(X, n0)));
  A(same(X.status().hidden, [sid(110, 'v')]) && newKey(X, sid(110, 'v'), 1) === 'SecurityError', '5: the unjudged hidden id (110th) never becomes visible');
  /* the advertised cap is learned again from the complete answers -> it would flap; bounded: at most 1 extra probe per tick */
  const n1 = X.server.calls.length; await X.advance(60000);
  A(X.probes(n1).length <= 4 * 4, '5: a lying cap costs at most one repeat per tick (no loop): ' + X.probes(n1).length); }
{ /* judged larger than sent / not a whole number / negative: never adopted for a big request */
  for (const j of [121, 119.5, -1, 0]) { const X = boot({ ls: device(120, ON), serverHidden: [sid(110, 'v')] }); X.server.vb = true; X.server.cap = 1000; await X.settle();
    X.server.judged = j; const at = X.status().answeredAt, n0 = X.server.calls.length; await X.advance(15000);
    A(X.status().answeredAt === at && X.status().vb.cap === 50, '5: judged=' + j + ' with 120 sent -> not adopted, cap 50');
    A(X.probes(n0).filter(c => c.t === X.clock.t).length <= 4, '5: judged=' + j + ' -> one repeat only, no loop: ' + X.probes(n0).length); } }
{ /* a broken judged on a small request: not adopted, and NO immediate repeat (next tick asks again) */
  const X = boot({ ls: device(10, ON) }); X.server.vb = true; X.server.cap = 1000; X.server.judged = 3; await X.settle();
  A(X.probes().length === 1 && X.status().effective !== 'vault' && X.status().vb.fallbacks === 1, '5: judged 3 of 10 -> not adopted, no immediate repeat: ' + X.probes().length);
  X.server.judged = undefined; await X.advance(15000);
  A(X.status().effective === 'vault', '5: adopted on the next tick once the answer is complete'); }

/* 6. cap values: clamp to 1000; nonsense -> 50 */
for (const [m, want] of [[5000, 1000], [1000, 1000], [200, 200], [50, 50], [49, 50], [0, 50], [-5, 50], [1.5, 50], ['1000', 50], [null, 50], [NaN, 50], [Infinity, 50]]) {
  const X = boot({ ls: device(60, ON) }); X.server.vb = true; X.server.cap = 5000; X.server.maxIds = m; await X.settle();
  A(X.status().vb.cap === want, '6: maxIds=' + String(m) + ' -> batch size ' + want + ' (got ' + X.status().vb.cap + ')'); }

/* 7. sizes around the cap: 50 / 1000 / 1001 / 1100 ids */
for (const [count, want] of [[50, [50]], [51, [51]], [1000, [1000]], [1001, [1000, 1]], [1100, [1000, 100]]]) {
  const hid = [sid(count - 1, 'v'), sid(0, 'v')];
  const X = boot({ ls: device(count, ON), serverHidden: hid }); X.server.vb = true; X.server.cap = 1000; await X.settle();
  const n0 = X.server.calls.length; await X.advance(15000);
  A(same(shape(X, n0), [want]), '7: ' + count + ' ids -> requests ' + JSON.stringify(want) + ' (got ' + JSON.stringify(shape(X, n0)) + ')');
  A(same(sorted(X.status().hidden), sorted(hid)) && X.status().vb.fallbacks === 0, '7: ' + count + ' ids -> first and last id judged correctly'); }
/* 7b. no story at all: one empty request, adopted */
{ const X = boot({ ls: Object.assign({}, ON) }); X.server.vb = true; X.server.cap = 1000; await X.settle(); await X.advance(15000);
  A(same(shape(X), [[0], [0]]) && X.status().effective === 'vault' && X.status().vb.fallbacks === 0, '7b: empty device -> one empty request per probe, adopted'); }

/* 8. the account rules are unchanged with one big request */
{ const X = boot({ ls: device(120, ON), serverHidden: [sid(3, 'v')] }); X.server.vb = true; X.server.cap = 1000; await X.settle(); await X.advance(15000);
  const at = X.status().answeredAt; X.server.answerAcct = 'acct-B'; X.server.hidden.clear(); await X.advance(15000);
  A(X.status().answeredAt === at && same(X.status().hidden, [sid(3, 'v')]), '8: an answer naming another account is not adopted (big request)');
  X.server.answerAcct = undefined; X.server.mode = 'http500'; await X.advance(15000);
  A(X.status().answeredAt === at, '8: an error answer is not adopted');
  await X.advance(15000); A(X.status().effective === 'unknown' && newKey(X, sid(50, 'v'), 1) === 'SecurityError', '8: no answer inside the TTL -> unknown, new story keys refused (unchanged rule)');
  X.server.mode = 'ok'; await X.advance(15000);
  A(X.status().effective === 'vault' && same(X.status().hidden, []), '8: recovers with the next complete answer'); }
{ /* no vault on the account */
  const X = boot({ ls: device(120, ON) }); X.server.vb = true; X.server.cap = 1000; X.server.hasVault = false; await X.settle(); await X.advance(15000);
  A(X.status().state === 'novault' && same(X.status().hidden, []) && X.status().vb.cap === 1000, '8: account without a vault -> novault as before, one request'); }

/* 9. kill while running: back to 50 on the next probe */
{ const X = boot({ ls: device(120, ON) }); X.server.vb = true; X.server.cap = 1000; await X.settle(); await X.advance(15000);
  A(X.status().vb.cap === 1000, '9 pre');
  A(X.set(X.LS, 'v292DfixVBATCH1Off', '1') === 'ok', '9: the kill key can be written');
  const n0 = X.server.calls.length; await X.advance(30000);
  A(same(shape(X, n0), [[50, 50, 20], [50, 50, 20]]) && X.status().vb.on === false, '9: kill -> 50 / 50 / 20 from the next probe: ' + JSON.stringify(shape(X, n0))); }

/* 9b. kill set while a big request is in flight to an old Worker: the short answer is still NOT adopted; re-asked 50 at a time */
{ const X = boot({ ls: device(120, ON), serverHidden: [sid(3, 'v')] }); X.server.vb = true; X.server.cap = 1000; await X.settle(); await X.advance(15000);
  X.server.vb = false; X.server.cap = 50; X.server.hidden.add(sid(60, 'v')); X.server.mode = 'hold'; const n0 = X.server.calls.length;
  await X.advance(15000); A(same(shape(X, n0), [[120]]), '9b pre: one request of 120 in flight');
  X.set(X.LS, 'v292DfixVBATCH1Off', '1'); X.server.mode = 'ok'; X.release(); await X.settle(); await X.advance(1);
  A(same(shape(X, n0), [[120], [50, 50, 20]]), '9b: short answer not adopted after the kill, re-asked 50 / 50 / 20: ' + JSON.stringify(shape(X, n0)));
  A(same(sorted(X.status().hidden), sorted([sid(3, 'v'), sid(60, 'v')])) && X.status().vb.cap === 50, '9b: ids 51+ are not turned hidden; result = the complete answer');
  A(newKey(X, sid(61, 'v'), 1) === 'ok' && newKey(X, sid(60, 'v'), 1) === 'SecurityError', '9b: visible neighbour passes, hidden story refused'); }
/* 9c. kill between probes forgets the learned size (status shows 50); un-kill against an old Worker starts at 50 */
{ const X = boot({ ls: device(120, ON) }); X.server.vb = true; X.server.cap = 1000; await X.settle(); await X.advance(15000);
  X.set(X.LS, 'v292DfixVBATCH1Off', '1'); await X.advance(15000); A(X.status().vb.cap === 50, '9c: after a kill the status shows 50');
  X.server.vb = false; X.server.cap = 50; X.LS.removeItem('v292DfixVBATCH1Off'); const n0 = X.server.calls.length; await X.advance(15000);
  A(same(shape(X, n0), [[50, 50, 20]]) && X.status().vb.fallbacks === 0, '9c: un-kill against an old Worker -> 50 at a time, no fallback needed'); }
/* 9d. whoever awaits refresh() during a fallback gets the complete answer, not the unadopted short one */
{ const X = boot({ ls: device(120, ON), serverHidden: [sid(3, 'v')] }); X.server.vb = true; X.server.cap = 1000; await X.settle(); await X.advance(15000);
  X.server.vb = false; X.server.cap = 50; X.server.hidden.add(sid(100, 'v'));
  if (typeof X.api().refresh === 'function') { await X.api().refresh('test'); A(X.status().hidden.includes(sid(100, 'v')) && X.status().vb.fallbacks === 1, '9d: awaited refresh resolves after the 50-at-a-time repeat was applied'); }
  else A(true, '9d: refresh is not exported (skipped)'); }

/* 10. nothing new is stored: only the keys the shipped file writes */
{ const X = boot({ ls: device(120, ON) }); X.server.vb = true; X.server.cap = 1000; await X.settle(); await X.advance(60000);
  const keys = Array.from(new Set(X.writes.map(w => w[0] + ':' + w[1])));
  A(keys.every(k => k === 'ls:' + AUTH_KEY), '10: no new storage key written: ' + keys.join(', ')); }

console.log((fail ? 'FAIL' : 'OK') + ' vbatch1 ' + (n - fail) + '/' + n);
process.exit(fail ? 1 : 0);
