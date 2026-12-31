// SN1c: flushForNav (🏠 leave) waits for a save that is still in flight and sends a rescheduled save once, in node.
// The real sn1Marker + flushForNav are cut from v292Dfix697-shadow-story-commit.js and run in a vm sandbox with a virtual clock and a small
// model of the save pipeline in place of fix697's closure: commit(why) -> (async) inFlight + marker DIRTY_LOCAL / inFlightSave -> after the
// flight: marker CLEAN, or, if a late write arrived during the flight, marker stays DIRTY and the 12 s pushTimer is rescheduled (fix781c).
// Synthetic data only; no network.
// Not covered here (the model stands in for them): the real commit / canonicalCommit2 round trips, fix781 marker writes, the hash no-op skip,
// fix527's button and navigation, and real browser timers / page teardown.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fail = 0, n = 0; const A = (c, m, d) => { n++; if (!c) { fail++; console.log('FAIL', m, d === undefined ? '' : JSON.stringify(d).slice(0, 400)); } };

const t = fs.readFileSync(path.join(root, 'v292Dfix697-shadow-story-commit.js'), 'utf8');
const a = t.indexOf('  function sn1Marker(id){'), b = t.indexOf('// ---- トリガ1: S.save 相乗り ----');
if (a < 0 || b < 0 || b < a) throw new Error('sn1Marker / flushForNav block not found');
const CUT_SHIP = t.slice(a, b);
if (CUT_SHIP.split('var SN1C_GO = true;').length !== 2) throw new Error('SN1C_GO = true not found exactly once (shipped default ON)');
const CUT = CUT_SHIP.replace('var SN1C_GO = true;', 'var SN1C_GO = false;');   /* most cases run with the stage closed + test key, as before */
A(/★SN1c/.test(CUT) && /v292DfixSN1cOff/.test(CUT), 'the cut block carries SN1c and its kill key');

const ON = { v292DfixSN1cOn: '1' };
const SID = 'sunitsn1c01', MK = 'v292Dfix402_f781g_' + SID;
const DEBOUNCE = 12000;
function mk(o) {
  o = o || {};
  let now = 0, seq = 0; const timers = new Map();
  const setT = (f, ms) => { const id = ++seq; timers.set(id, { at: now + Math.max(0, +ms || 0), f, id }); return id; };
  const clrT = id => { timers.delete(id); };
  const ls = new Map(Object.entries(o.ls || ON));   /* stage closed in the shipped file: the 'on' cases set the test key */
  const W = { commits: [], puts: 0, notes: [], flights: 0, late: o.late || [], ls };
  const setMarker = m => ls.set(MK, JSON.stringify(Object.assign({ v: 1, storyId: SID }, m)));
  setMarker(o.marker || { state: 'DIRTY_LOCAL', localGeneration: 3, inFlightSave: null });
  const sb = { setTimeout: setT, clearTimeout: clrT, Date: { now: () => now }, Promise, JSON, Math, String, Number, Object };
  sb.env = {
    lsg: k => (ls.has(k) ? ls.get(k) : null), on: () => o.off !== true, id: () => (o.noId ? null : SID), note: r => W.notes.push(JSON.parse(JSON.stringify(r))),
    commit(why, S) {
      W.commits.push({ why, t: now });
      if (o.throwNth && why === 'nav-flush' && W.commits.filter(c => c.why === 'nav-flush').length === o.throwNth) throw new Error('commit threw (test)');
      if (S.inFlight) return;                                              // fix781c: folded into "later" (not modelled further)
      const k = W.commits.length - 1, flight = (o.flights || [])[W.flights];
      if (flight === undefined || flight === 'none') return;               // no send (hash no-op / authority pending ...)
      setT(() => {                                                         // hashing + getstory before the flight is visible
        W.flights++; S.inFlight = true; let late = false;
        setMarker({ state: 'DIRTY_LOCAL', localGeneration: 3 + k, inFlightSave: { generation: 3 + k } });
        W.late.filter(x => x.flight === W.flights).forEach(x => setT(() => { late = true; }, x.at));
        setT(() => { W.puts++; }, Math.min(50, flight));                   // the putcanonical goes out early in the flight
        setT(() => {
          S.inFlight = false;
          if (late) { setMarker({ state: 'DIRTY_LOCAL', localGeneration: 4 + k, inFlightSave: null });
                      S.pushTimer = setT(() => { S.pushTimer = null; sb.env.commit('debounce', S); }, DEBOUNCE); }   // f781cDrain -> markDirty
          else setMarker({ state: 'CLEAN', localGeneration: 3 + k, inFlightSave: null });
        }, flight);
      }, o.hashMs == null ? 30 : o.hashMs);
    }
  };
  vm.createContext(sb);
  const F = vm.runInContext(`(function(env){
    var editMode = 'legacy', inFlight = false, pushTimer = null, firstDirtyTs = 0;
    function lsg(k){ return env.lsg(k); } function on(){ return env.on(); } function storyId(){ return env.id(); } function note(r){ env.note(r); }
    var S = { get inFlight(){ return inFlight; }, set inFlight(v){ inFlight = v; }, get pushTimer(){ return pushTimer; }, set pushTimer(v){ pushTimer = v; } };
    function commit(why){ env.commit(why, S); }
${o.src || CUT}
    return { flushForNav: flushForNav, S: S };
  })(env)`, sb, { filename: 'sn1c-cut.js' });
  if (o.pending) F.S.pushTimer = setT(() => { F.S.pushTimer = null; sb.env.commit('debounce', F.S); }, DEBOUNCE);
  W.F = F; W.marker = () => JSON.parse(ls.get(MK));
  W.startFlight = async () => { sb.env.commit('debounce', F.S); await W.run(100); };   // a save already running before 🏠
  W.now = () => now;
  W.run = async (maxMs, pred) => {                                         // advance the virtual clock, timer by timer
    const end = now + maxMs;
    for (;;) {
      await Promise.resolve(); await Promise.resolve();
      if (pred && pred()) return;
      let nx = null; for (const x of timers.values()) if (!nx || x.at < nx.at || (x.at === nx.at && x.id < nx.id)) nx = x;
      if (!nx || nx.at > end) { now = end; return; }
      timers.delete(nx.id); now = nx.at; nx.f();
    }
  };
  W.flush = async (maxMs, after) => {                                      // call flushForNav like fix527 and run until it resolves (+ 'after' ms)
    let res = null; W.F.flushForNav(maxMs).then(r => { res = r; res.at = now; W.atResolve = { marker: W.marker(), inFlight: W.F.S.inFlight, pushTimer: !!W.F.S.pushTimer, commits: W.commits.length, puts: W.puts }; });
    await W.run(30000, () => res !== null); await Promise.resolve();
    if (after) await W.run(after);
    return res;
  };
  return W;
}
const OFF = { v292DfixSN1cOff: '1' };
const navs = W => W.commits.filter(c => c.why === 'nav-flush').length;

// ---------- stage: SN1C_GO=false -> without the test key it behaves like the kill; kill beats the key ----------
A(/var SN1C_GO = false;/.test(CUT), 'stage closed in this file (SN1C_GO = false)');
{ const W = mk({ ls: { x: '1' }, pending: true, flights: [4000] }); const r = await W.flush(3000);
  A(r.ok === false && r.why === 'TIMEOUT' && r.ms < 3500 && !W.notes.some(x => x.kind === 'SN1C_NAV_RETRY'), 'stage closed, no key: previous behaviour (timeout at 3 s, no extension)', r); }
{ const W = mk({ ls: { v292DfixSN1cOn: '1', v292DfixSN1cOff: '1' }, pending: true, flights: [4000] }); const r = await W.flush(3000);
  A(r.ok === false && r.why === 'TIMEOUT' && r.ms < 3500, 'key + kill: kill wins (previous behaviour)', r); }
{ const W = mk({ src: CUT_SHIP, ls: { x: '1' }, pending: true, flights: [4000] }); const r = await W.flush(3000);
  A(r.ok === true && r.why === 'ACK' && r.ms > 3000 && r.ms < 8300, 'shipped (SN1C_GO = true), no key: waits for the 4 s save and ends CLEAN', r); }
{ const W = mk({ src: CUT_SHIP, ls: { v292DfixSN1cOff: '1' }, pending: true, flights: [4000] }); const r = await W.flush(3000);
  A(r.ok === false && r.why === 'TIMEOUT' && r.ms < 3500, 'shipped, kill: previous behaviour', r); }
// ---------- (v) normal fast save: same result with and without SN1c ----------
for (const ls of [ON, OFF]) { const L = ls.v292DfixSN1cOff ? 'kill' : 'on';
  const W = mk({ ls, pending: true, flights: [400] }); const r = await W.flush(3000, 20000);
  A(r.ok === true && r.why === 'ACK' && r.ms < 1000 && W.atResolve.marker.state === 'CLEAN', `(v) ${L}: fast save -> ACK under 1 s, marker CLEAN`, r);
  A(W.commits.length === 1 && W.puts === 1, `(v) ${L}: one commit, one putcanonical, nothing more afterwards`, { c: W.commits, p: W.puts });
  A(!W.notes.some(x => x.kind === 'SN1C_NAV_RETRY'), `(v) ${L}: no SN1c retry note`); }

// ---------- (i) slow save (4 s flight) ----------
{ const W = mk({ pending: true, flights: [4000] }); const r = await W.flush(3000);
  A(r.ok === true && r.why === 'ACK' && r.ms > 3000 && r.ms < 8000, '(i) on: waits past 3 s for the slow save and resolves ACK', r);
  A(W.atResolve.marker.state === 'CLEAN' && !W.atResolve.marker.inFlightSave && W.atResolve.inFlight === false, '(i) on: at resolve (= before navigation) the marker is CLEAN, no inFlightSave', W.atResolve);
  A(W.commits.length === 1 && W.puts === 1, '(i) on: no extra commit', W.commits);
  const nr = W.notes.filter(x => x.kind === 'SN1_NAV_FLUSH').pop(); A(nr && nr.ok === true && nr.sn1cExt === 1 && nr.sn1cRetry === 0, '(i) on: the existing note carries sn1cExt 1 / sn1cRetry 0', nr); }
// ---------- (iii) the same with the kill key: navigates at ~3 s, marker DIRTY + inFlight (exact previous behaviour) ----------
{ const W = mk({ ls: OFF, pending: true, flights: [4000] }); const r = await W.flush(3000);
  A(r.ok === false && r.why === 'TIMEOUT' && r.ms >= 3000 && r.ms < 3200, '(iii) kill: TIMEOUT at ~3 s', r);
  A(W.atResolve.marker.state === 'DIRTY_LOCAL' && !!W.atResolve.marker.inFlightSave && W.atResolve.inFlight === true, '(iii) kill: marker DIRTY_LOCAL with inFlightSave, still in flight', W.atResolve);
  const nr = W.notes.filter(x => x.kind === 'SN1_NAV_FLUSH').pop(); A(nr && !('sn1cExt' in nr) && !('sn1cRetry' in nr), '(iii) kill: the note has no SN1c fields', nr); }

// ---------- (ii) + (iv) a late write during the flight -> exactly one extra commit, ends CLEAN ----------
{ const W = mk({ pending: true, flights: [1000, 1000], late: [{ flight: 1, at: 500 }] }); const r = await W.flush(3000, 20000);
  A(r.ok === true && r.why === 'ACK' && W.atResolve.marker.state === 'CLEAN' && W.atResolve.pushTimer === false, '(ii) on: late write -> the rescheduled save is sent now and the marker ends CLEAN', { r, at: W.atResolve });
  A(navs(W) === 2 && W.commits.length === 2 && W.atResolve.puts === 2 && W.puts === 2, '(iv) on: exactly one extra commit / putcanonical, and the 12 s timer does not fire afterwards', { c: W.commits, p: W.puts });
  A(W.notes.filter(x => x.kind === 'SN1C_NAV_RETRY').length === 1, '(ii) on: one SN1C_NAV_RETRY note'); }
{ const W = mk({ ls: OFF, pending: true, flights: [1000, 1000], late: [{ flight: 1, at: 500 }] }); const r = await W.flush(3000);
  A(r.ok === false && r.why === 'NOT_CONFIRMED' && r.ms < 1500 && W.atResolve.pushTimer === true && W.commits.length === 1, '(iii) kill: late write -> NOT_CONFIRMED right after the flight, the rescheduled save left pending', { r, at: W.atResolve }); }
// late writes during both flights -> still only one extra commit, then NOT_CONFIRMED (the timer stays for the next open / LSF1)
{ const W = mk({ pending: true, flights: [800, 800, 800], late: [{ flight: 1, at: 300 }, { flight: 2, at: 300 }] }); const r = await W.flush(3000);
  A(r.ok === false && r.why === 'NOT_CONFIRMED' && W.atResolve.commits === 2 && W.atResolve.puts === 2 && W.atResolve.pushTimer === true, '(iv) on: a second late write -> no second retry, NOT_CONFIRMED', { r, at: W.atResolve }); }
// late write + slow flights (2.5 s + 2.5 s) -> the extension lets the retry finish within 8 s
{ const W = mk({ pending: true, flights: [2500, 2500], late: [{ flight: 1, at: 1000 }] }); const r = await W.flush(3000);
  A(r.ok === true && r.why === 'ACK' && r.ms > 5000 && r.ms <= 8000 && W.atResolve.commits === 2, '(ii) on: late write on a slow save -> retry finished, ACK within 8 s', { r, at: W.atResolve }); }
// the retry sends nothing (e.g. hash no-op) -> NOT_CONFIRMED after the 600 ms grace, no further commit
{ const W = mk({ pending: true, flights: [800, 'none'], late: [{ flight: 1, at: 300 }] }); const r = await W.flush(3000);
  A(r.ok === false && r.why === 'NOT_CONFIRMED' && r.ms >= 800 + 600 && r.ms < 2200 && W.atResolve.commits === 2, '(ii) on: a retry that sends nothing -> NOT_CONFIRMED after the grace', { r, at: W.atResolve }); }

// ---------- (A2) the extension is once, to 8 s total; the 10 s cap stays ----------
{ const W = mk({ pending: true, flights: [9000] }); const r = await W.flush(3000);
  A(r.ok === false && r.why === 'TIMEOUT' && r.ms >= 8000 && r.ms < 8200 && W.commits.length === 1, 'A2 on: a 9 s flight -> TIMEOUT at ~8 s (one extension)', r); }
{ const W = mk({ pending: true, flights: [12000] }); const r = await W.flush(9000);
  A(r.ok === false && r.why === 'TIMEOUT' && r.ms >= 9000 && r.ms < 9200, 'A2 on: maxMs above 8 s is not extended', r); }
{ const W = mk({ pending: true, flights: [12000] }); const r = await W.flush(60000);
  A(r.ok === false && r.why === 'TIMEOUT' && r.ms >= 10000 && r.ms < 10200, 'A2 on: the 10 s cap stays', r); }
// a flight already running when 🏠 is pressed (no pushTimer) -> waited for too
{ const W = mk({ flights: [4000] }); await W.startFlight(); const r = await W.flush(3000);
  A(W.commits[0].why === 'debounce' && r.ok === true && r.why === 'ACK' && r.ms > 3000 && W.commits.length === 1, 'A2 on: a save already in flight at the press (no pushTimer) is waited for', { r, c: W.commits }); }
{ const W = mk({ ls: OFF, flights: [4000] }); await W.startFlight(); const r = await W.flush(3000);
  A(r.ok === false && r.why === 'TIMEOUT' && r.ms < 3200, '(iii) kill: a save already in flight -> TIMEOUT at ~3 s as before', r); }

// ---------- unchanged: NOTHING_PENDING / NOT_SENT / OFF / no story ----------
for (const ls of [ON, OFF]) { const L = ls.v292DfixSN1cOff ? 'kill' : 'on';
  { const W = mk({ ls, marker: { state: 'CLEAN', inFlightSave: null } }); const r = await W.flush(3000); A(r.ok === true && r.why === 'NOTHING_PENDING' && r.ms === 0 && W.commits.length === 0, `${L}: NOTHING_PENDING unchanged`, r); }
  { const W = mk({ ls, pending: true, flights: ['none'] }); const r = await W.flush(3000); A(r.ok === false && r.why === 'NOT_SENT' && r.ms >= 600 && r.ms < 800 && W.commits.length === 1, `${L}: NOT_SENT unchanged`, r); }
  { const W = mk({ ls: Object.assign({ v292DfixSN1aOff: '1' }, ls), pending: true, flights: [400] }); const r = await W.flush(3000); A(r.ok === false && r.why === 'OFF' && W.commits.length === 0, `${L}: SN1a kill unchanged`, r); }
  { const W = mk({ ls, noId: true }); const r = await W.flush(3000); A(r.ok === false && r.why === 'NO_STORY', `${L}: no story unchanged`, r); } }

if (fail) { console.log('FAILED', fail, 'of', n); process.exit(1); } 
// ---------- review medium 1: the retry commit throws -> the wait still ends (no hang), nothing marked CLEAN, no extra send ----------
{ const W = mk({ pending: true, flights: [1000, 1000], late: [{ flight: 1, at: 500 }], throwNth: 2 }); const r = await W.flush(3000);
  A(r && r.ok === false && r.at <= 8300 && W.atResolve.marker.state !== 'CLEAN' && W.puts === 1, 'retry commit throws: flushForNav still resolves within 8.3 s, not ok, marker stays DIRTY (unsynced kept), one putcanonical', { r, m: W.atResolve && W.atResolve.marker, puts: W.puts }); }

// ---------- review medium 1: fix527 safety net — a flushForNav that never resolves still navigates home at 11 s; kill turns the net off ----------
{ const src = fs.readFileSync(path.join(root, 'v292Dfix527-story-url.js'), 'utf8');
  const a5 = src.indexOf('  var sn1Going = false;'), b5 = src.indexOf('  function injectHomeButton(){');
  if (a5 < 0 || b5 < 0) throw new Error('sn1GoHome block not found');
  const CUT5 = src.slice(a5, b5);
  const run527 = async (lsObj, flushImpl) => {
    let now = 0, seq = 0; const timers = new Map(); const nav = [];
    const setT = (f, ms) => { const id = ++seq; timers.set(id, { at: now + Math.max(0, +ms || 0), f, id }); return id; };
    const ls = new Map(Object.entries(lsObj));
    const sb = { setTimeout: setT, clearTimeout: id => timers.delete(id), console: { log() {} }, Promise, JSON,
      localStorage: { getItem: k => (ls.has(k) ? ls.get(k) : null) }, sessionStorage: { setItem() {} },
      location: { set href(v) { nav.push({ v, t: now }); }, get href() { return ''; } }, window: { __v292Dfix697: { flushForNav: flushImpl } } };
    vm.createContext(sb);
    const go = vm.runInContext(`(function(){ var TAG='t', HOME='home.html'; var window = this.window; ${CUT5}; return sn1GoHome; })`, sb).call(sb);
    go({ disabled: false, textContent: '' });
    for (let i = 0; i < 1000; i++) { await Promise.resolve(); let nx = null; for (const x of timers.values()) if (!nx || x.at < nx.at) nx = x; if (!nx || nx.at > 20000) break; timers.delete(nx.id); now = nx.at; nx.f(); }
    return nav; };
  const never = () => new Promise(() => {});
  const n1 = await run527({}, never);
  A(n1.length === 1 && n1[0].t === 11000 && n1[0].v === 'home.html', 'fix527: flushForNav never resolves -> one navigation to home at 11 s', n1);
  const n2 = await run527({}, () => Promise.resolve({ ok: true, why: 'ACK', ms: 10 }));
  A(n2.length === 1 && n2[0].t === 150, 'fix527: a normal ACK navigates once at once (the 11 s net does not navigate again)', n2);
  const n3 = await run527({ v292DfixSN1cOff: '1' }, never);
  A(n3.length === 0, 'fix527: kill v292DfixSN1cOff -> no safety net (previous behaviour)', n3); }
console.log('OK sn1c (' + n + ' checks)');
