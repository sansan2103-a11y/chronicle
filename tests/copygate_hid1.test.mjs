// HID1 (CopyGate): a hidden, idle page does not probe; shown again it trusts no earlier answer until a probe started after
// the return is answered. Synthetic stories only; fake clock, fake server.
import { boot, baselineSrc, SRC, sid, tomb, live } from './copygate_rig.mjs';
let fail = 0; const A = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const OLD = baselineSrc();
/* HID1 is not active in this build (HID1_BUILD = false): its behaviour is tested on the same file with the constant turned on */
const ON = SRC.replace('HID1_BUILD = false;', 'HID1_BUILD = true;');
if (ON === SRC) { console.log('FAIL the HID1 build constant is not where the test expects it (or HID1 is already on)'); process.exit(1); }
const L1 = sid(1, 'l'), L2 = sid(2, 'l'), T1 = sid(1, 't');
function device(extra) {
  const ls = Object.assign({ chr6_slots_meta: JSON.stringify([live(L1), live(L2), tomb(T1)]) }, extra || {});
  ls['chr6_slot_' + L1] = '{"turns":[1]}'; ls['chr6_slot_' + L2] = '{"turns":[1]}'; ls['chr6_slot_' + T1] = '{"turns":[1]}';
  return ls;
}
const newKey = (X, id, n) => X.set(X.LS, 'chr6_snap_' + id + '_' + (1790000000000 + (n || 0)), '{}');

/* 1. hidden and idle: no probe; shown again: one probe at once; the answer brings authority back */
{ const X = boot({ ls: device(), src: ON }); await X.settle();
  A(X.status().effective === 'vault' && newKey(X, L1, 1) === 'ok', '1: authority and a normal write after boot');
  X.setHidden(true); const n0 = X.server.calls.length;
  await X.advance(20000);
  A(X.server.calls.length === n0 && X.status().hid1.paused === true, '1: no request while hidden (20 s)');
  A(X.status().effective === 'vault', '1: inside the TTL the last answer still stands while hidden (unchanged rule)');
  await X.advance(100000);
  A(X.server.calls.length === n0, '1: no request while hidden (2 min): ' + (X.server.calls.length - n0));
  A(X.status().effective === 'unknown' && newKey(X, L1, 2) === 'SecurityError', '1: past the TTL while hidden = unknown, new story key refused');
  X.setHidden(false);
  A(X.status().effective === 'unknown', '1: shown again, before the answer -> unknown');
  await X.settle();
  A(X.probes(n0).length === 1 && X.probes(n0)[0].t === X.clock.t, '1: shown again -> one probe at once: ' + X.probes(n0).length);
  A(X.status().effective === 'vault' && X.status().hid1.gated === false && newKey(X, L1, 3) === 'ok', '1: answered -> authority back');
  const n1 = X.server.calls.length; await X.advance(60000);
  A(X.probes(n1).length === 4, '1: visible again -> the 15 s tick as before: ' + X.probes(n1).length);
  A(X.errors.length === 0, '1: no error: ' + X.errors.map(String).join(' | ')); }

/* 2. back after 20 s (one tick skipped, the last answer is younger than the TTL): the old "visible" is NOT used before the new answer */
{ const X = boot({ ls: device(), src: ON }); await X.settle();
  X.setHidden(true); await X.advance(20000);
  A(X.status().effective === 'vault', '2 pre: still inside the TTL while hidden');
  X.server.mode = 'hold'; X.server.hidden.add(L1);            // locked on another device meanwhile; the answer is not here yet
  X.setHidden(false);
  A(X.status().effective === 'unknown' && X.status().hid1.gated === true, '2: shown again, answer pending -> unknown (old answer not used)');
  A(newKey(X, L1, 1) === 'SecurityError' && newKey(X, L2, 1) === 'SecurityError', '2: new story keys refused before the answer');
  const st = new X.win.IDBObjectStore(); st.put({ slotId: L2 }); A(X.idb.puts === 0, '2: story IDB record refused before the answer');
  let threw = ''; try { new X.win.Blob(['{"ls":{"a":"1"}}'], { type: 'application/json' }); } catch (e) { threw = e.message; } A(/書き出せません/.test(threw), '2: export refused before the answer');
  A(X.set(X.LS, 'chr6_slot_' + L2, '{"turns":[1,2]}') === 'ok', '2: overwriting the story body it already holds still passes (unchanged rule)');
  X.server.mode = 'ok'; X.release(); await X.settle();
  A(X.status().effective === 'vault' && X.status().hidden.includes(L1) && !X.status().hidden.includes(L2), '2: the new answer (locked elsewhere) is applied');
  A(newKey(X, L1, 2) === 'SecurityError' && newKey(X, L2, 2) === 'ok', '2: hidden story refused, visible story written'); }
/* 2b. hidden for less than one tick: nothing was skipped, nothing changes */
{ const X = boot({ ls: device(), src: ON }); await X.settle(); await X.advance(1000);
  X.setHidden(true); await X.advance(5000); X.server.mode = 'hold'; X.setHidden(false);
  A(X.status().effective === 'vault' && X.status().hid1.gated === false, '2b: no tick skipped -> as before'); }

/* 3. the probe on return fails / the account changed / the session is another one: stays unknown (nothing is shown) */
{ const X = boot({ ls: device(), src: ON }); await X.settle();
  X.setHidden(true); await X.advance(20000); X.server.mode = 'fail'; X.setHidden(false); await X.settle();
  A(X.status().effective === 'unknown' && newKey(X, L2, 1) === 'SecurityError', '3: network failure on return -> unknown');
  await X.advance(31000); A(X.status().effective === 'unknown', '3: still unknown while it keeps failing');
  X.server.mode = 'http500'; await X.advance(15000); A(X.status().effective === 'unknown', '3: HTTP 500 -> unknown');
  X.server.mode = 'ok'; await X.advance(15000); A(X.status().effective === 'vault' && newKey(X, L2, 2) === 'ok', '3: answered on a later tick -> authority back'); }
{ const X = boot({ ls: device(), src: ON }); await X.settle();
  X.setHidden(true); await X.advance(20000); X.server.acct = 'acct-B'; X.setHidden(false); await X.settle();
  A(X.status().effective === 'unknown' && newKey(X, L2, 1) === 'SecurityError', '3: the answer is for another account -> not applied, unknown');
  await X.advance(45000); A(X.status().effective === 'unknown', '3: another account: stays unknown on later ticks'); }
{ const X = boot({ ls: device(), src: ON }); await X.settle();
  X.setHidden(true); await X.advance(200000); X.server.hidden.add(L2); X.setHidden(false);
  A(X.status().effective === 'unknown', '3: long hidden, back, before the answer -> unknown'); await X.settle();
  A(X.status().hidden.includes(L2) && newKey(X, L2, 1) === 'SecurityError', '3: locked elsewhere while hidden -> hidden after the answer'); }

/* 4. a probe that was already on its way when the page came back does not count; a new one is sent */
{ const X = boot({ ls: device(), src: ON }); await X.settle();
  X.setHidden(true); await X.advance(20000);
  X.server.mode = 'hold'; X.set(X.LS, 'chr6_slot_' + L1, '{"turns":[1,2]}'); await X.advance(1);     // activity while paused -> probe (held)
  const n0 = X.probes().length; A(X.server.held.length === 1, '4 pre: activity while paused sends one probe');
  X.setHidden(false); A(X.probes().length === n0, '4: the return joins the probe in flight');
  X.release(); await X.settle();
  A(X.status().effective === 'unknown' && X.server.held.length === 1 && X.probes().length === n0 + 1, '4: the earlier probe does not lift the gate; a new probe is sent');
  X.server.mode = 'ok'; X.release(); await X.settle();
  A(X.status().effective === 'vault' && X.status().hid1.gated === false, '4: the new probe lifts it'); }

/* 5. shown again without a visibilitychange event (pageshow / focus / only the tick) */
for (const how of ['pageshow', 'focus', 'tick']) {
  const X = boot({ ls: device(), src: ON }); await X.settle();
  X.setHidden(true); await X.advance(20000);
  X.server.mode = 'hold'; X.document.hidden = false;           // no event
  A(X.status().effective === 'unknown', '5 ' + how + ': visible again -> unknown even before any event');
  const n0 = X.probes().length;
  if (how === 'tick') await X.advance(15000); else { X.fireWin(how, { type: how }); await X.settle(); }
  A(X.probes().length === n0 + 1 && X.status().effective === 'unknown', '5 ' + how + ': a probe is sent; still unknown until it is answered');
  X.server.mode = 'ok'; X.release(); await X.settle();
  A(X.status().effective === 'vault', '5 ' + how + ': authority back after the answer');
}

/* 6. not idle -> keeps probing while hidden: a story body was written in the last 3 min / an authority wait is pending / no own answer yet */
{ const X = boot({ ls: device(), src: ON }); await X.settle(); await X.advance(1000);
  X.set(X.LS, 'chr6_slot_' + L1, '{"turns":[1,2]}'); X.setHidden(true);
  const n0 = X.probes().length; await X.advance(180000);
  A(X.probes().length - n0 === 12 && X.status().effective === 'vault' && newKey(X, L1, 1) === 'ok', '6: body written -> the tick keeps probing for 3 min (authority stays): ' + (X.probes().length - n0));
  const n1 = X.probes().length; await X.advance(60000); A(X.probes().length === n1, '6: idle after that -> paused');
  X.set(X.LS, 'chr6_slot_' + L1, '{"turns":[1,2,3]}'); await X.advance(1);
  A(X.probes().length === n1 + 1 && X.status().effective === 'vault', '6: activity while paused -> a probe at once'); }
{ const X = boot({ ls: device(), src: ON, href: 'https://chronicle-test.pages.dev/index.html?story=' + L1 }); X.win.__chrEpoch = 1; await X.settle();
  X.server.mode = 'fail'; await X.advance(45000); A(X.status().effective === 'unknown', '6 pre: authority lost');
  let got = null; X.api().whenAuthority(L1, 1).then(v => { got = v; }); X.setHidden(true);
  await X.advance(200000);                                       // longer than the 3 min activity window: only the pending wait keeps it going
  const n0 = X.probes().length; await X.advance(30000);
  A(X.probes().length - n0 >= 2 && got === null && X.api().pendingAuthorityWaits() === 1, '6: a pending authority wait keeps the tick probing while hidden: ' + (X.probes().length - n0));
  X.server.mode = 'ok'; await X.advance(15000);
  A(got && got.effective === 'visible', '6: the wait is answered while hidden: ' + JSON.stringify(got)); }
{ const X = boot({ ls: device(), src: ON, hidden: true }); await X.settle();
  A(X.status().effective === 'vault' && X.probes().length === 1, '6: a page opened in the background still gets its first answer');
  const n0 = X.probes().length; await X.advance(60000); A(X.probes().length === n0, '6: then pauses'); }
{ const X = boot({ ls: device(), src: ON, hidden: true }); X.server.mode = 'fail'; await X.settle();
  await X.advance(60000); A(X.status().effective === 'unknown' && X.probes().length >= 4, '6: opened in the background, no answer yet -> keeps trying every tick: ' + X.probes().length);
  X.server.mode = 'ok'; await X.advance(15000); A(X.status().effective === 'vault', '6: ... and gets its first answer while hidden');
  const n0 = X.probes().length; await X.advance(60000); A(X.probes().length === n0, '6: ... then pauses'); }

/* 7. kill: probes while hidden as before, no gate on return; equals the committed file */
{ const ls = device({ v292DfixCGHID1Off: '1' });
  const run = async src => { const X = boot({ ls, src }); await X.settle(); X.setHidden(true); await X.advance(60000); const eff1 = X.status().effective; X.server.mode = 'hold'; X.setHidden(false); const eff2 = X.status().effective; X.server.mode = 'ok'; X.release(); await X.advance(30000);
    return { X, calls: X.server.calls.map(c => [c.t - 1800000000000, c.url, c.raw || '']), eff1, eff2 }; };
  const K = await run(ON);
  A(K.X.probes().filter(c => c.t > 1800000000000 && c.t <= 1800000060000).length === 4 && K.eff1 === 'vault' && K.eff2 === 'vault', '7: kill: 4 probes in 60 s hidden, no gate on return');
  A(K.X.status().hid1.on === false && K.X.status().hid1.skips === 0, '7: kill: status off');
  if (OLD) { const O = await run(OLD); A(same(O.calls, K.calls) && O.eff1 === K.eff1 && O.eff2 === K.eff2, '7: kill equals the committed file (every request, same times)'); } }
/* 7b. a visible page is the committed file with or without the kill (same requests at the same times) */
if (OLD) { const ls = device(); const run = async src => { const X = boot({ ls, src }); await X.settle(); await X.advance(90000); return X.server.calls.map(c => [c.t, c.url, c.raw || '']); };
  A(same(await run(ON), await run(OLD)), '7b: visible page equals the committed file over 90 s'); }

/* 8. as built (HID1_BUILD = false): hidden or shown, the file probes and answers as the committed file */
{ const ls = device();
  const run = async src => { const X = boot({ ls, src }); await X.settle(); X.setHidden(true); await X.advance(50000); const e1 = X.status().effective; X.server.mode = 'hold'; X.setHidden(false); const e2 = X.status().effective; X.server.mode = 'ok'; X.release(); await X.advance(40000);
    const r = [X.set(X.LS, 'chr6_snap_' + L1 + '_1', '{}')];
    return { calls: X.server.calls.map(c => [c.t, c.url, c.raw || '']), auth: X.LS.getItem('v292Dvault2_auth'), writes: X.writes.length, r, e1, e2, st: [X.status().hid1 ? X.status().hid1.skips : 0] }; };
  const N = await run(SRC);
  A(N.calls.filter(c => c[1] === '/api/save').length === 8 && N.e1 === 'vault' && N.e2 === 'vault' && N.r.join() === 'ok', '8: as built: probes every tick while hidden, no gate on return: ' + N.calls.length + '/' + N.e1 + '/' + N.e2);
  if (OLD) A(same(await run(OLD), N), '8: as built equals the committed file (hidden and shown)'); }

if (fail) { console.log('FAILED', fail); process.exit(1); } console.log('OK copygate_hid1' + (OLD ? '' : ' (no committed file to compare with)'));
