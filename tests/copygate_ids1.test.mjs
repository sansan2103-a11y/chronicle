// IDS1 r2 (CopyGate): a tombstone this device keeps nothing of ("slow" id) is asked every 5 min instead of every 15 s.
// Synthetic stories only. Checks: which ids are on which side, the request count, that every reader keeps the value it had
// (a slow id is never "unknown" or "visible" by omission), new data / a failed full probe suspend authority, the first probe
// of a page and of an account asks every id, nothing new is written, kill = the committed file.
import { boot, baselineSrc, AUTH_KEY, sid, tomb, live, expectedIds, batches } from './copygate_rig.mjs';
let fail = 0; const A = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const OLD = baselineSrc();
const TICK = 15000, MIN5 = 300000;
const body = ids => batches(ids).map(b => JSON.stringify({ op: 'vault2visible', ids: b, expectAcct: 'acct-A' }));
const newKeyOf = id => 'chr6_relations_' + id;

/* ---------- 1. which ids are asked every 15 s, which every 5 min ---------- */
const T = {};   // name -> id
['clean', 'body', 'side', 'gen', 'bk', 'snap', 'snapd', 'sync', 'journal', 'stash', 'rescue', 'sess', 'sessLs', 'odd', 'title', 'name', 'text', 'list', 'dup', 'pending', 'conflict', 'blocked', 'mat', 'txn', 'active', 'v1', 'stored', 'prior', 'clean2'].forEach((n, i) => { T[n] = sid(i, 't'); });
const L = [sid(1, 'l'), sid(2, 'l'), sid(3, 'l')];
const LONG = T.clean + '9';          // another story whose id starts with the id of 'clean' (a key of LONG is not a key of clean)
function device1() {
  const rows = L.map(id => live(id));
  for (const n of Object.keys(T)) {
    if (n === 'title') rows.push(tomb(T[n], { title: 'ひみつの物語' }));
    else if (n === 'name') rows.push(tomb(T[n], { name: 'x' }));
    else if (n === 'text') rows.push(tomb(T[n], { memo: '自由な 文' }));
    else if (n === 'list') rows.push(tomb(T[n], { tags: [] }));
    else if (n === 'dup') { rows.push(tomb(T[n])); rows.push(live(T[n])); }
    else rows.push(tomb(T[n]));
  }
  rows.push(tomb('a')); rows.push(tomb('legacy_one')); rows.push(live(LONG));
  const ls = { chr6_slots_meta: JSON.stringify(rows), chr6: '{"turns":[]}' };
  L.forEach(id => { ls['chr6_slot_' + id] = '{"turns":[1]}'; });
  ls['chr6_slot_' + LONG] = '{"turns":[1]}';
  ls['chr6_slot_' + T.body] = '{"turns":[1]}';
  ls['chr6_relations_' + T.side] = '{}';
  ls['__gen_chr6_slot_' + T.gen] = '[]';
  ls['chr6_bk_guard_1790000000000_chr6_slot_' + T.bk] = '{}';
  ls['chr6_snap_' + T.snap + '_1790000000000'] = '{}';
  ls['chr6_snapd_' + T.snapd + '_1790000000000_2'] = '{}';
  ls['v292Dfix402_f781g_' + T.sync] = '{"state":"DIRTY_LOCAL"}';
  ls['v292Dfix402_f697p_' + T.journal] = '{}';
  ls['v292Dfix402_f911_' + T.stash] = '{}';
  ls['v292Dfix945_rescue_' + T.rescue] = '{}';
  ls['chr6_storysess_' + T.sessLs] = 'x';
  ls['zz.unknown:' + T.odd + ':shape'] = '1';
  ls['v292Dfix587_pending'] = JSON.stringify([{ slotId: T.pending, sdTerminal: false }]);
  ls['v292Dfix587_dl2conflict'] = JSON.stringify({ [T.conflict]: { at: 1 } });
  ls['v292Dfix587_blocked'] = JSON.stringify([T.blocked]);
  ls['v292Dfix750_matTxn'] = JSON.stringify({ storyId: T.mat });
  ls['v292Dfix721_txn'] = JSON.stringify({ slotId: T.txn, state: 'PREPARED' });
  ls['chr6_active_slot'] = JSON.stringify(T.active);
  ls['chr6_vault_hidden'] = JSON.stringify({ hidden: [T.v1], visible: [] });
  const ss = { ['chr6_storysess_' + T.sess]: 'x' };
  return { ls, ss };
}
{ const D = device1(), X = boot({ ls: D.ls, ss: D.ss }); await X.settle();
  const exp = expectedIds(D.ls), st0 = X.status();
  A(st0.scope === 'IN_SCOPE' && st0.effective === 'vault', '1: authority after boot: ' + st0.scope + '/' + st0.effective);
  A(X.asks().length === 1 && same(X.lastAsk().ids, exp), '1: the first probe of a page asks every id, in the previous order');
  await X.advance(TICK);
  const ask = X.lastAsk(), asked = new Set(ask.ids);
  const SLOW = [T.clean, T.clean2, T.stored, T.prior];   // on this device these four are tombstones with no key, no text, no record, no history
  A(SLOW.every(x => !asked.has(x)), '1: 15 s probe: a tombstone with no key and no text is not asked');
  for (const n of Object.keys(T)) if (!SLOW.includes(T[n])) A(asked.has(T[n]), '1: 15 s probe still asks the tombstone with ' + n);
  for (const id of L.concat([LONG, 'a', 'legacy_one', 'default'])) A(asked.has(id), '1: 15 s probe still asks ' + id);
  A(same(ask.ids, exp.filter(x => !SLOW.includes(x))), '1: the remaining ids keep the previous order');
  A(X.status().ids1.slow === 4 && X.status().ids1.on === true, '1: status reports 4 slow ids: ' + JSON.stringify(X.status().ids1));
  const n0 = X.server.calls.length; await X.advance(MIN5);
  const a = X.asks(n0), fulls = a.filter(p => p.ids.includes(T.clean));
  A(a.length === 20 && fulls.length === 1 && fulls[0].t === 1800000000000 + MIN5 && same(fulls[0].ids, exp), '1: in 5 min: 19 probes without the slow ids and one probe of every id at the 5 min mark: ' + a.length + '/' + fulls.length);
  A(X.status().effective === 'vault' && X.status().ids1.holds === 0, '1: authority was never suspended');
  A(same([...new Set(X.writes.map(w => w[0] + ':' + w[1]))], ['ls:' + AUTH_KEY]), '1: nothing is written except the stored answer (as before): ' + JSON.stringify([...new Set(X.writes.map(w => w[1]))]));
  A(X.LS.getItem('chr6_slots_meta') === D.ls.chr6_slots_meta, '1: meta (tombstones) is untouched');
  A(X.errors.length === 0, '1: no error: ' + X.errors.map(String).join(' | ')); }
/* hidden history in the stored answer (any account, however old): stays on the 15 s side */
{ const D = device1(); D.ls[AUTH_KEY] = JSON.stringify({ state: 'vault', hidden: [T.stored], at: 1700000000000, acct: '0123456789abcdef', prior: { 'fedcba9876543210': [T.prior] } });
  delete D.ls['chr6_vault_hidden'];
  const X = boot({ ls: D.ls, ss: D.ss }); await X.settle(); await X.advance(TICK * 3);
  /* (the stored answer is rewritten by this page's own answers; the two ids were seen in it when the first 15 s probe was cut) */
  A(X.asks().slice(1).every(p => p.ids.includes(T.stored) && p.ids.includes(T.prior) && !p.ids.includes(T.clean)), '1: ids of the stored answer (hidden / prior) are asked by every 15 s probe'); }

/* ---------- 2. the check cannot be made -> every id is asked on every tick ---------- */
{ const D = device1(); const X = boot({ ls: D.ls, ss: D.ss }); await X.settle(); X.LS.__c.failKey = true;
  await X.advance(TICK); A(new Set(X.lastAsk().ids).has(T.clean) && X.status().ids1.slow === 0, '2: key names cannot be listed -> asked'); }
{ const D = device1(); const X = boot({ ls: D.ls, ss: D.ss }); await X.settle(); X.LS.__m.set(AUTH_KEY, '{{{not json');
  await X.advance(1); X.LS.__m.set(AUTH_KEY, '{{{not json'); const n0 = X.server.calls.length; await X.advance(TICK - 1);
  A(X.asks(n0).length === 1 && new Set(X.asks(n0)[0].ids).has(T.clean), '2: stored answer unreadable -> asked'); }
{ const D = device1(); const X = boot({ ls: D.ls, ss: D.ss }); await X.settle(); X.LS.__c.failGet = k => k === 'v292Dfix587_pending';
  await X.advance(TICK); A(new Set(X.lastAsk().ids).has(T.clean), '2: a state record cannot be read -> asked'); }
{ const D = device1(); const X = boot({ ls: D.ls, ss: D.ss, href: 'https://chronicle-test.pages.dev/index.html?story=' + T.clean }); await X.settle();
  await X.advance(TICK); A(new Set(X.lastAsk().ids).has(T.clean) && !new Set(X.lastAsk().ids).has(T.clean2), '2: the open document story is asked every 15 s'); }

/* ---------- 3. 900 ids (14 live + 886 tombstones, 800 of them cleared): requests; kill and "no slow id" = the committed file ---------- */
function device3(cleared) {
  const rows = [], ls = {};
  for (let i = 0; i < 14; i++) { rows.push(live(sid(i, 'l'))); ls['chr6_slot_' + sid(i, 'l')] = '{"turns":[1]}'; }
  for (let i = 0; i < 886; i++) { rows.push(tomb(sid(i, 't'))); if (i >= cleared) ls['chr6_slot_' + sid(i, 't')] = '{"turns":[1]}'; }
  ls.chr6_slots_meta = JSON.stringify(rows); return ls;
}
{ const ls = device3(800), exp = expectedIds(ls);
  A(exp.length === 900 && batches(exp).length === 18, '3: fixture is 900 ids = 18 requests');
  const X = boot({ ls }); await X.settle();
  A(X.lastAsk().n === 18 && same(X.lastAsk().bodies, body(exp)), '3: first probe = the 18 previous request bodies');
  const n0 = X.probes().length; await X.advance(MIN5);
  const a = X.asks().slice(1);
  A(a.length === 20 && a.filter(p => p.n === 2 && p.ids.length === 100).length === 19 && a[19].n === 18 && same(a[19].bodies, body(exp)), '3: per 5 min: 19 probes of 2 requests (100 ids) + 1 probe of 18 requests: ' + a.map(p => p.n).join(','));
  A(X.probes().length - n0 === 19 * 2 + 18, '3: 56 requests per 5 min instead of 360: ' + (X.probes().length - n0));
  A(X.status().ids1.keyPasses <= 6, '3: key names are listed at most once a minute, not every tick: ' + X.status().ids1.keyPasses);
  A(same([...new Set(X.writes.map(w => w[1]))], [AUTH_KEY]), '3: only the stored answer is written');
  /* kill = every id on every tick, same order, same request bodies, same stored answer */
  const K = boot({ ls: Object.assign({ v292DfixCGIDS1Off: '1' }, ls) }); await K.settle(); await K.advance(TICK * 22);
  A(K.asks().length === 23 && K.asks().every(p => same(p.bodies, body(exp))), '3: kill: every probe is the 18 previous request bodies');
  A(K.status().ids1.on === false && K.status().ids1.slow === 0, '3: kill: status off');
  if (OLD) { const O = boot({ ls: Object.assign({ v292DfixCGIDS1Off: '1' }, ls), src: OLD }); await O.settle(); await O.advance(TICK * 22);
    A(same(O.server.calls.map(c => [c.t, c.url, c.raw || '']), K.server.calls.map(c => [c.t, c.url, c.raw || ''])), '3: kill equals the committed file (every request, 5.5 min)');
    A(O.LS.getItem(AUTH_KEY) === K.LS.getItem(AUTH_KEY) && O.writes.length === K.writes.length, '3: kill equals the committed file (stored answer, write count)'); }
  /* no slow id (every tombstone still has its body) = the committed file */
  const ls0 = device3(0), Z = boot({ ls: ls0 }); await Z.settle(); await Z.advance(TICK * 22);
  A(Z.asks().length === 23 && Z.asks().every(p => same(p.bodies, body(expectedIds(ls0)))), '3: no slow id -> every probe is the previous request bodies');
  if (OLD) { const O = boot({ ls: ls0, src: OLD }); await O.settle(); await O.advance(TICK * 22);
    A(same(O.server.calls.map(c => [c.t, c.url, c.raw || '']), Z.server.calls.map(c => [c.t, c.url, c.raw || ''])) && O.LS.getItem(AUTH_KEY) === Z.LS.getItem(AUTH_KEY) && O.writes.length === Z.writes.length, '3: no slow id equals the committed file (requests, stored answer, write count; 5.5 min)'); }
}

/* ---------- 4. every reader keeps the value it had ---------- */
const OFFDEV = 'soffdev0001';
function device4() {
  const rows = [live(L[0]), live(L[1]), tomb(T.clean), tomb(T.clean2), tomb(T.stored), tomb(T.title, { title: 'ひみつ' })];
  const ls = { chr6_slots_meta: JSON.stringify(rows) }; ls['chr6_slot_' + L[0]] = '{"turns":[1]}'; ls['chr6_slot_' + L[1]] = '{"turns":[1]}';
  return ls;
}
const exportText = ls => JSON.stringify({ ls: { chr6_slots_meta: ls.chr6_slots_meta, other: '1' }, keys: 2 });
/* what a reader can observe at one moment: the public status, a new key / a value / an IDB record naming each id, the export */
async function readers(X, ls, n) {
  const s = X.status(), out = { effective: s.effective, hidden: s.hidden.slice().sort() };
  for (const id of [L[0], T.clean, T.clean2, T.stored]) {
    out['val:' + id] = X.set(X.LS, 'probe_value_' + n, 'see ' + id + ' x' + n); X.LS.removeItem('probe_value_' + n);
    const p0 = X.idb.puts; new X.win.IDBObjectStore().put({ id: 'mem:' + n, note: id }, 'k:' + n); out['idbval:' + id] = X.idb.puts - p0;
  }
  try { out.export = await new X.win.Blob([exportText(ls)], { type: 'application/json' }).text(); } catch (e) { out.export = 'REFUSED ' + e.message; }
  return out;
}
/* 4a. the readers answer the same as the committed file at every tick for 6 min: a hidden cleared tombstone (T.stored) stays hidden,
       a visible one stays visible, nothing is ever unknown, the export is never refused */
{ const run = async src => { const ls = device4(), X = boot({ ls, src, serverHidden: [T.stored] }); await X.settle(); const seq = [];
    for (let i = 0; i < 24; i++) { seq.push(await readers(X, ls, i)); await X.advance(TICK); } return { X, seq }; };
  const N = await run();
  A(N.seq.every(r => r.effective === 'vault'), '4a: never unknown in 6 min');
  A(N.seq.every(r => same(r.hidden, [T.stored])), '4a: the hidden cleared tombstone is in status().hidden at every tick; the visible ones never are');
  A(N.seq.every(r => r['val:' + T.stored] === 'SecurityError' && r['val:' + T.clean] === 'ok' && r['val:' + L[0]] === 'ok'), '4a: a value naming the hidden one is refused, naming a visible slow one passes (as before)');
  A(N.seq.every(r => !/^REFUSED/.test(r.export) && !JSON.parse(JSON.parse(r.export).ls.chr6_slots_meta).some(x => x.id === T.stored) && JSON.parse(JSON.parse(r.export).ls.chr6_slots_meta).some(x => x.id === T.clean)), '4a: the export is never refused; it drops the hidden row and keeps the slow visible rows');
  A(N.X.asks().slice(1, 20).every(p => p.ids.includes(T.stored) && !p.ids.includes(T.clean)), '4a: the hidden one is asked every 15 s (lock / unlock is followed at 15 s), the visible cleared ones are not');
  if (OLD) { const O = await run(OLD); A(same(O.seq, N.seq), '4a: every reader value equals the committed file at every tick'); } }
/* 4b. locked on another device at 100 s (a live story and a slow tombstone become hidden): seen on the 15 s side -> every id asked at once */
{ const run = async src => { const ls = device4(), X = boot({ ls, src }); await X.settle(); const seq = [];
    for (let i = 0; i < 24; i++) { if (i === 7) { X.server.hidden.add(L[1]); X.server.hidden.add(T.clean2); } if (i === 15) X.server.hidden.clear(); seq.push(await readers(X, ls, i)); await X.advance(TICK); } return { X, seq }; };
  const N = await run();
  A(same(N.seq[8].hidden, [L[1], T.clean2].sort()) && N.seq[8].effective === 'vault', '4b: lock seen at the next tick, the slow tombstone learnt in the same tick: ' + JSON.stringify(N.seq[8].hidden));
  A(N.seq[16].hidden.length === 0, '4b: unlock seen at the next tick');
  A(N.X.asks().slice(-3).every(p => p.ids.includes(T.clean2) && !p.ids.includes(T.clean)), '4b: once answered as hidden, asked every 15 s for the rest of the page');
  if (OLD) { const O = await run(OLD); A(same(O.seq, N.seq), '4b: every reader value equals the committed file at every tick (lock and unlock)'); } }
/* 4c. only a slow id changes on the server (nothing on the 15 s side moves): learnt at the next 5 min probe (the agreed limit), never later */
{ const ls = device4(), X = boot({ ls }); await X.settle(); await X.advance(TICK * 2); X.server.hidden.add(T.clean);
  await X.advance(MIN5 - TICK * 3); A(!X.status().hidden.includes(T.clean), '4c: (limit) not yet known before the 5 min probe');
  await X.advance(TICK); A(X.status().hidden.includes(T.clean) && X.clock.t === 1800000000000 + MIN5, '4c: known at the 5 min probe');
  await X.advance(TICK * 3); A(X.lastAsk().ids.includes(T.clean) && X.status().hidden.includes(T.clean), '4c: then asked every 15 s'); }

/* ---------- 5. new data for a slow id: authority is suspended until a full probe started afterwards is answered ---------- */
async function slowPage(o) { const ls = device4(), X = boot(Object.assign({ ls }, o || {})); await X.settle(); await X.advance(TICK); A(X.status().ids1.slow >= 2 && X.status().effective === 'vault', '5 pre: slow ids exist'); return X; }
/* 5a. this tab writes a key naming it */
{ const X = await slowPage(); X.server.mode = 'hold'; const n0 = X.server.calls.length;
  A(X.set(X.LS, newKeyOf(L[0]), '{}') === 'ok', '5a pre: a live story is written as before');
  A(X.set(X.LS, 'chr6_slot_' + T.clean, '{"turns":[1]}') === 'SecurityError' && X.LS.getItem('chr6_slot_' + T.clean) === null, '5a: a new key naming a slow id is refused');
  A(X.status().effective === 'unknown' && X.status().ids1.hold === true, '5a: authority suspended at once');
  A(X.set(X.LS, newKeyOf(L[1]), '{}') === 'SecurityError' && X.set(X.LS, 'chr6_slot_' + L[0], '{"turns":[1,2]}') === 'ok', '5a: while suspended: no new story key at all; overwriting a held body passes (the unknown rule)');
  let threw = ''; try { new X.win.Blob([exportText(device4())], { type: 'application/json' }); } catch (e) { threw = e.message; } A(/書き出せません/.test(threw), '5a: export refused while suspended');
  await X.advance(1);
  A(X.asks(n0).length === 1 && X.asks(n0)[0].ids.includes(T.clean) && X.asks(n0)[0].ids.includes(T.clean2), '5a: every id is asked at once');
  A(X.status().effective === 'unknown', '5a: still suspended until that probe is answered');
  X.server.mode = 'ok'; X.release(); await X.settle();
  A(X.status().effective === 'vault' && X.status().ids1.hold === false, '5a: answered -> authority back');
  A(X.set(X.LS, 'chr6_slot_' + T.clean, '{"turns":[1]}') === 'ok', '5a: the retry passes when the server answers visible (as before)');
  await X.advance(TICK * 2); A(X.lastAsk().ids.includes(T.clean) && !X.lastAsk().ids.includes(T.clean2), '5a: an id that has a key again is asked every 15 s'); }
{ const X = await slowPage(); X.server.hidden.add(T.clean);
  A(X.set(X.LS, 'chr6_slot_' + T.clean, 'x') === 'SecurityError', '5a2: refused'); await X.advance(1);
  A(X.status().effective === 'vault' && X.status().hidden.includes(T.clean) && X.set(X.LS, 'chr6_slot_' + T.clean, 'x') === 'SecurityError', '5a2: the server says hidden -> hidden, the retry is refused by the usual rule'); }
/* 5b. a probe that was already on its way does not lift the suspension */
{ const X = await slowPage(); X.server.mode = 'hold'; await X.advance(TICK); A(X.server.held.length === 1, '5b pre: a 15 s probe is on its way');
  A(X.set(X.SS, 'v889rel:' + T.clean, '1790000000000') === 'SecurityError' && X.status().effective === 'unknown', '5b: sessionStorage key naming a slow id: refused, suspended');
  await X.advance(1); X.release(); await X.settle();
  A(X.status().effective === 'unknown' && X.server.held.length === 1, '5b: the earlier probe is answered: still suspended, a new probe is sent');
  A(X.lastAsk().ids.includes(T.clean), '5b: the new probe asks every id');
  X.server.mode = 'ok'; X.release(); await X.settle(); A(X.status().effective === 'vault', '5b: lifted by the new probe'); }
/* 5b2. a FULL probe that was already on its way (the 5 min one) does not lift it either */
{ const ls = device4(), X = boot({ ls }); await X.settle(); await X.advance(MIN5 - TICK); X.server.mode = 'hold'; await X.advance(TICK);
  A(X.server.held.length === 1 && X.lastAsk().ids.includes(T.clean) && X.status().effective === 'vault', '5b2 pre: the 5 min probe is on its way; the earlier answers still stand while it is');
  A(X.set(X.LS, 'chr6_slot_' + T.clean, 'x') === 'SecurityError' && X.status().effective === 'unknown', '5b2: new key naming a slow id: refused, suspended');
  await X.advance(1); X.release(); await X.settle();
  A(X.status().effective === 'unknown' && X.server.held.length === 1, '5b2: the full probe sent before the write does not lift it; a new one is sent');
  X.server.mode = 'ok'; X.release(); await X.settle(); A(X.status().effective === 'vault', '5b2: lifted by the new probe'); }
/* 5b3. the id is being left out by the probe on its way (not yet by an answered one): the write is refused all the same */
{ const ls = device4(), X = boot({ ls }); await X.settle(); X.server.mode = 'hold'; await X.advance(TICK);
  A(X.server.held.length === 1 && X.status().ids1.slow === 0 && !X.lastAsk().ids.includes(T.clean), '5b3 pre: the first 15 s probe (without the tombstone) is on its way');
  A(X.set(X.LS, 'chr6_slot_' + T.clean, 'x') === 'SecurityError' && X.status().effective === 'unknown', '5b3: refused, suspended');
  X.server.mode = 'ok'; await X.advance(1); X.release(); await X.settle(); await X.settle();
  A(X.status().effective === 'vault' && X.lastAsk().ids.includes(T.clean), '5b3: every id asked and answered'); }
/* 5b4. a tombstone that appears already cleared (another tab's meta) is asked once before it is left out */
{ const ls = device4(), X = boot({ ls }); await X.settle(); await X.advance(TICK);
  const NEWT = sid(77, 't'), rows = JSON.parse(X.LS.getItem('chr6_slots_meta')); rows.push(tomb(NEWT)); X.LS.__m.set('chr6_slots_meta', JSON.stringify(rows));
  await X.advance(TICK); A(X.lastAsk().ids.includes(NEWT) && !X.lastAsk().ids.includes(T.clean), '5b4: a never-answered id is asked');
  await X.advance(TICK); A(!X.lastAsk().ids.includes(NEWT) && X.status().effective === 'vault', '5b4: answered visible -> left out from the next probe'); }
/* 5c. another tab wrote a key naming it (storage event) */
{ const X = await slowPage(); X.server.mode = 'hold'; const n0 = X.server.calls.length;
  X.LS.__m.set('chr6_relations_' + T.clean, '{}'); X.LS.__c.keys = null; X.fireWin('storage', { key: 'chr6_relations_' + T.clean, newValue: '{}' });
  A(X.status().effective === 'unknown', '5c: suspended at once'); await X.advance(1);
  A(X.asks(n0).length === 1 && X.asks(n0)[0].ids.includes(T.clean), '5c: every id asked at once');
  X.server.mode = 'ok'; X.release(); await X.settle(); A(X.status().effective === 'vault', '5c: answered -> back');
  X.fireWin('storage', { key: 'chr6_relations_' + T.clean2, newValue: null }); A(X.status().effective === 'vault', '5c: a removal is not new data'); }
/* 5d. the meta row of a slow id gets text / becomes a live row (this tab, another tab) */
{ const X = await slowPage(); const rows = JSON.parse(X.LS.getItem('chr6_slots_meta'));
  rows.find(r => r.id === L[0]).turns = 9; A(X.set(X.LS, 'chr6_slots_meta', JSON.stringify(rows)) === 'ok' && X.status().effective === 'vault', '5d: an ordinary meta write (a live row changed) changes nothing');
  rows.find(r => r.id === T.clean).title = 'もどった題名';
  A(X.set(X.LS, 'chr6_slots_meta', JSON.stringify(rows)) === 'ok', '5d: the meta write itself passes (the row was there)');
  A(X.status().effective === 'unknown', '5d: the row of a slow id got a title -> suspended'); await X.advance(1);
  A(X.status().effective === 'vault' && X.lastAsk().ids.includes(T.clean), '5d: every id asked, answered');
  await X.advance(TICK); A(X.lastAsk().ids.includes(T.clean) && !X.lastAsk().ids.includes(T.clean2), '5d: the id with a title is asked every 15 s from now on'); }
{ const X = await slowPage(); const rows = JSON.parse(X.LS.getItem('chr6_slots_meta')); rows.push(live(T.clean2)); const nv = JSON.stringify(rows);
  X.server.mode = 'hold'; X.LS.__m.set('chr6_slots_meta', nv); X.fireWin('storage', { key: 'chr6_slots_meta', newValue: nv });
  A(X.status().effective === 'unknown', '5d: another tab made a live row for a slow id -> suspended'); X.server.mode = 'ok'; await X.advance(1); X.release(); await X.settle();
  A(X.status().effective === 'vault', '5d: answered -> back'); }
/* 5e. a story IDB record naming it */
{ const X = await slowPage(); X.server.mode = 'hold';
  new X.win.IDBObjectStore().put({ storyId: T.clean, v: 1 });
  A(X.idb.puts === 0 && X.idb.aborts === 1 && X.status().effective === 'unknown', '5e: refused, transaction aborted, suspended');
  X.server.mode = 'ok'; await X.advance(1); X.release(); await X.settle();
  new X.win.IDBObjectStore().put({ storyId: T.clean, v: 1 }); A(X.idb.puts === 1 && X.status().effective === 'vault', '5e: after the answer (visible) the record passes'); }
/* 5f. a slow id becomes the open document */
{ const X = await slowPage(); X.win.__chronicleDocumentStoryKey = 'chr6_slot_' + T.clean; X.server.mode = 'hold';
  A(X.status().effective === 'unknown', '5f: suspended as soon as it is the open document'); X.server.mode = 'ok'; await X.advance(1); X.release(); await X.settle();
  A(X.status().effective === 'vault', '5f: answered -> back'); await X.advance(TICK); A(X.lastAsk().ids.includes(T.clean), '5f: the open document is asked every 15 s'); }
/* 5g. an account without a vault: nothing can be hidden, the write passes as before, no suspension; a vault appearing suspends */
{ const ls = device4(), X = boot({ ls }); X.server.hasVault = false; await X.settle(); await X.advance(TICK);
  A(X.status().effective === 'novault' && X.status().ids1.slow >= 2, '5g pre: novault, slow ids exist');
  A(X.set(X.LS, 'chr6_slot_' + T.clean, 'x') === 'ok' && X.status().effective === 'novault', '5g: novault: written as before, no suspension');
  await X.advance(TICK); A(X.lastAsk().ids.includes(T.clean), '5g: the id has a key again -> asked on the next tick');
  X.server.hasVault = true; X.server.hidden.add(T.clean2); X.server.mode = 'hold'; await X.advance(TICK);
  A(X.status().effective === 'novault' , '5g pre: the 15 s answer is still on its way');
  X.release(); await X.settle();
  A(X.status().effective === 'unknown', '5g: a vault appeared on the 15 s side -> suspended (slow answers predate it)');
  X.server.mode = 'ok'; X.release(); await X.settle(); await X.advance(1);
  A(X.status().effective === 'vault' && X.status().hidden.includes(T.clean2), '5g: every id asked -> the slow hidden one is known'); }

/* ---------- 6. the 5 min probe is not answered: slow answers are expired (refuse side); the next tick asks every id again ---------- */
{ const ls = device4(), X = boot({ ls }); await X.settle(); await X.advance(MIN5 - TICK);
  A(X.status().effective === 'vault' && X.lastAsk().t === 1800000000000 + MIN5 - TICK && !X.lastAsk().ids.includes(T.clean), '6 pre: 15 s probe answered at 4:45');
  X.server.mode = 'fail'; await X.advance(TICK);
  A(X.lastAsk().ids.includes(T.clean), '6: the 5 min probe asked every id');
  A(X.status().effective === 'unknown', '6: not answered -> unknown at once (the 15 s answer of 4:45 is still inside its TTL)');
  A(X.set(X.LS, 'chr6_slot_' + T.clean, 'x') === 'SecurityError' && X.set(X.LS, newKeyOf(L[0]), '{}') === 'SecurityError', '6: refuse side');
  X.server.mode = 'http500'; await X.advance(TICK); A(X.lastAsk().ids.includes(T.clean) && X.status().effective === 'unknown', '6: the next tick asks every id again; still unknown');
  X.server.mode = 'ok'; await X.advance(TICK); A(X.lastAsk().ids.includes(T.clean) && X.status().effective === 'vault', '6: answered -> back');
  await X.advance(TICK); A(!X.lastAsk().ids.includes(T.clean), '6: then 15 s probes without the slow ids again'); }
/* 6b. no answer at all: unknown by the TTL; the UNKNOWN guard holds every id of the device, slow or not */
{ const X = boot({ ls: device4() }); await X.settle(); await X.advance(TICK);
  X.server.mode = 'fail'; await X.advance(45000);
  A(X.status().effective === 'unknown', '6b: unknown after the TTL without an answer');
  const d0 = X.status().unknownDenied;
  A(X.set(X.LS, 'chr6_slot_' + T.clean, 'x') === 'SecurityError' && X.set(X.LS, 'k2', 'see ' + T.clean2 + ' here') === 'SecurityError', '6b: UNKNOWN refuses a new key / value naming a slow id (allLocalRe keeps the full list)');
  A(X.status().unknownDenied === d0 + 2, '6b: counted as unknown refusals'); }

/* ---------- 7. first probe of a page / of an account asks every id; the stored answer ---------- */
{ const P = boot({ ls: device4() }); await P.settle();
  const fullRec = JSON.parse(P.LS.getItem(AUTH_KEY)); A(fullRec.at === P.clock.t, '7: stored answer of a full probe carries its own time');
  /* a page starting within 30 s of that full answer takes it over (as before) and still asks every id first */
  const ls1 = device4(); ls1[AUTH_KEY] = P.LS.getItem(AUTH_KEY);
  const X1 = boot({ ls: ls1, now: P.clock.t + 5000 }); X1.server.mode = 'hold'; await X1.settle();
  A(X1.status().effective === 'vault' && X1.lastAsk().ids.includes(T.clean) && X1.lastAsk().ids.includes(T.clean2), '7: taken over inside the TTL; the first probe asks every id');
  /* later the stored answer comes from 15 s probes: its time stays the time of the last full answer -> not taken over */
  await P.advance(TICK * 4);
  const lightRec = JSON.parse(P.LS.getItem(AUTH_KEY)); A(lightRec.at === fullRec.at && P.status().ids1.slow >= 2, '7: stored answer of a 15 s probe keeps the time of the last full answer');
  const ls2 = device4(); ls2[AUTH_KEY] = P.LS.getItem(AUTH_KEY);
  const X2 = boot({ ls: ls2, now: P.clock.t + 1000 }); X2.server.mode = 'hold'; await X2.settle();
  A(X2.status().effective === 'unknown' && X2.lastAsk().ids.includes(T.clean), '7: a 15 s answer of another tab is not taken over; the first probe asks every id');
  X2.server.mode = 'ok'; X2.release(); await X2.settle(); A(X2.status().effective === 'vault', '7: own answer -> authority'); }
/* account switch (found right before a probe that carries an off-device id): that probe asks every id; nothing of the old account is kept */
{ const X = boot({ ls: device4(), serverHidden: [OFFDEV] }); await X.settle();
  X.fireWin('chr:vault2-blocked', { detail: { storyId: OFFDEV } }); await X.settle(); await X.advance(TICK * 2);
  A(X.status().ids1.slow >= 2 && !X.lastAsk().ids.includes(T.clean), '7 pre: 15 s probes without the slow ids');
  X.server.acct = 'acct-B'; const nS = X.server.calls.length; await X.advance(TICK);
  A(X.asks(nS).length === 1 && X.asks(nS)[0].ids.includes(T.clean) && X.asks(nS)[0].ids.includes(T.clean2) && X.asks(nS)[0].bodies.every(b => JSON.parse(b).expectAcct === 'acct-B'), '7: the one probe right after the account switch asks every id (for the new account): ' + X.asks(nS).length);
  A(X.status().ids1.slow === 0 && X.status().effective === 'vault', '7: answered for the new account: ' + X.status().effective);
  await X.advance(TICK); A(!X.lastAsk().ids.includes(T.clean), '7: then 15 s probes without the slow ids again'); }
/* a story reported hidden by another gate (kill event): hidden at once, every id asked, asked every 15 s from then on */
{ const X = boot({ ls: device4(), serverHidden: [T.clean2] }); await X.settle(); X.server.hidden.delete(T.clean2); await X.advance(MIN5);
  A(!X.status().hidden.includes(T.clean2) && X.lastAsk().ids.includes(T.clean2) && !X.lastAsk().ids.includes(T.clean), '7: once hidden on this page -> still asked every 15 s after the unlock');
  const Y = boot({ ls: device4() }); await Y.settle(); await Y.advance(TICK); Y.server.hidden.add(T.clean2);
  Y.fireWin('chr:vault2-blocked', { detail: { storyId: T.clean2 } });
  A(Y.status().hidden.includes(T.clean2), '7: reported hidden -> hidden at once'); await Y.settle();
  A(Y.lastAsk().ids.includes(T.clean) && Y.lastAsk().ids.includes(T.clean2), '7: every id asked after the report');
  await Y.advance(TICK * 2); A(Y.lastAsk().ids.includes(T.clean2) && !Y.lastAsk().ids.includes(T.clean) && Y.status().hidden.includes(T.clean2), '7: asked every 15 s and hidden from then on'); }

if (fail) { console.log('FAILED', fail); process.exit(1); } console.log('OK copygate_ids1' + (OLD ? '' : ' (no committed file to compare with: compared with the expectation only)'));
