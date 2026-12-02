// IDS1 (CopyGate): a tombstone this device keeps nothing of is left out of the periodic probe (op vault2visible).
// Synthetic stories only. Checks: what is left out / what is never left out, the request count, kill = the committed file,
// nothing written, and that an id that was left out is never treated as visible by the guards.
import { boot, baselineSrc, AUTH_KEY, sid, tomb, live, expectedIds, batches } from './copygate_rig.mjs';
let fail = 0; const A = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const OLD = baselineSrc();
const metaOf = rows => JSON.stringify(rows);

/* ---------- 1. what is left out, what is not ---------- */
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
  const ls = { chr6_slots_meta: metaOf(rows), chr6: '{"turns":[]}' };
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
  /* an old stored answer (past the TTL: not restored as authority) that listed two stories as hidden */
  ls[AUTH_KEY] = JSON.stringify({ state: 'vault', hidden: [T.stored], at: 1700000000000, acct: '0123456789abcdef', prior: { 'fedcba9876543210': [T.prior] } });
  const ss = { ['chr6_storysess_' + T.sess]: 'x' };
  return { ls, ss };
}
{ const D = device1(), X = boot({ ls: D.ls, ss: D.ss });
  await X.settle();
  const st = X.status(); A(st.scope === 'IN_SCOPE' && st.effective === 'vault', '1: authority after boot: ' + st.scope + '/' + st.effective);
  const ask = X.lastAsk(), asked = new Set(ask.ids);
  A(!asked.has(T.clean) && !asked.has(T.clean2), '1: a tombstone with no key and no text is not asked');
  for (const n of Object.keys(T)) if (n !== 'clean' && n !== 'clean2') A(asked.has(T[n]), '1: still asked: tombstone with ' + n);
  for (const id of L.concat([LONG, 'a', 'legacy_one', 'default'])) A(asked.has(id), '1: still asked: ' + id);
  const exp = expectedIds(D.ls);
  /* ids already known as hidden in the stored answer but with no slot (OD) follow the local ids exactly as before */
  A(same(ask.ids.filter(x => exp.includes(x)), exp.filter(x => x !== T.clean && x !== T.clean2)), '1: the remaining ids keep the previous order');
  A(st.ids1.leftOut === 2 && st.ids1.on === true, '1: status reports 2 left out: ' + JSON.stringify(st.ids1));
  A(same([...new Set(X.writes.map(w => w[0] + ':' + w[1]))], ['ls:' + AUTH_KEY]), '1: nothing is written except the stored answer (as before): ' + JSON.stringify([...new Set(X.writes.map(w => w[1]))]));
  A(X.LS.getItem('chr6_slots_meta') === D.ls.chr6_slots_meta, '1: meta (tombstones) is untouched');
  A(X.errors.length === 0, '1: no error: ' + X.errors.map(String).join(' | ')); }

/* ---------- 2. the check cannot be made -> nothing is left out ---------- */
{ const D = device1(); const X = boot({ ls: D.ls, ss: D.ss }); X.LS.__c.failKey = true;
  await X.settle(); A(new Set(X.lastAsk().ids).has(T.clean), '2: key names cannot be listed -> asked'); A(X.status().ids1.leftOut === 0, '2: left out 0 (key list)'); }
{ const D = device1(); D.ls[AUTH_KEY] = '{{{not json'; const X = boot({ ls: D.ls, ss: D.ss });
  await X.settle(); A(new Set(X.lastAsk().ids).has(T.clean), '2: stored answer unreadable -> asked'); }
{ const D = device1(); D.ls[AUTH_KEY] = JSON.stringify({ state: 'vault', at: 1 }); const X = boot({ ls: D.ls, ss: D.ss });
  await X.settle(); A(new Set(X.lastAsk().ids).has(T.clean), '2: stored answer without a hidden list -> asked'); }
{ const D = device1(); const X = boot({ ls: D.ls, ss: D.ss }); X.LS.__c.failGet = k => k === 'v292Dfix587_pending';
  await X.settle(); A(new Set(X.lastAsk().ids).has(T.clean), '2: a state record cannot be read -> asked'); }
{ const D = device1(); const X = boot({ ls: D.ls, ss: D.ss, href: 'https://chronicle-test.pages.dev/index.html?story=' + T.clean });
  await X.settle(); A(new Set(X.lastAsk().ids).has(T.clean) && !new Set(X.lastAsk().ids).has(T.clean2), '2: the open document story is always asked'); }

/* ---------- 3. 900 ids (14 live + 886 tombstones, 800 of them cleared): 18 requests -> 2; kill and "nothing to leave out" = the committed file ---------- */
function device3(cleared) {
  const rows = [], ls = {};
  for (let i = 0; i < 14; i++) { rows.push(live(sid(i, 'l'))); ls['chr6_slot_' + sid(i, 'l')] = '{"turns":[1]}'; }
  for (let i = 0; i < 886; i++) { rows.push(tomb(sid(i, 't'))); if (i >= cleared) ls['chr6_slot_' + sid(i, 't')] = '{"turns":[1]}'; }
  ls.chr6_slots_meta = metaOf(rows); return ls;
}
{ const ls = device3(800), exp = expectedIds(ls);
  A(exp.length === 900 && batches(exp).length === 18, '3: fixture is 900 ids = 18 requests');
  const X = boot({ ls }); await X.settle();
  A(X.lastAsk().n === 2 && X.lastAsk().ids.length === 100, '3: 18 -> 2 requests (100 ids): ' + X.lastAsk().n + '/' + X.lastAsk().ids.length);
  const before = X.probes().length; await X.advance(15000 * 8);
  A(X.probes().length - before === 2 * 8, '3: 2 requests per 15 s over 2 min: ' + (X.probes().length - before));
  A(X.status().ids1.keyPasses <= 3, '3: key names are listed at most once a minute, not every tick: ' + X.status().ids1.keyPasses);
  A(same([...new Set(X.writes.map(w => w[1]))], [AUTH_KEY]), '3: only the stored answer is written');
  /* kill = every id again, same order, same request bodies */
  const K = boot({ ls: Object.assign({ v292DfixCGIDS1Off: '1' }, ls) }); await K.settle();
  const kb = K.lastAsk().bodies, want = batches(expectedIds(ls)).map(b => JSON.stringify({ op: 'vault2visible', ids: b, expectAcct: 'acct-A' }));
  A(K.lastAsk().n === 18 && same(kb, want), '3: kill sends the 18 previous request bodies');
  A(K.status().ids1.on === false && K.status().ids1.leftOut === 0, '3: kill: status off');
  if (OLD) { const O = boot({ ls: Object.assign({ v292DfixCGIDS1Off: '1' }, ls), src: OLD }); await O.settle();
    A(same(O.lastAsk().bodies, kb), '3: kill equals the committed file (request bodies)');
    A(O.LS.getItem(AUTH_KEY) === K.LS.getItem(AUTH_KEY) && O.writes.length === K.writes.length, '3: kill equals the committed file (stored answer, write count)');
    await O.advance(60000); await K.advance(60000);
    A(same(O.probes().map(c => c.raw), K.probes().map(c => c.raw)) && O.server.calls.length === K.server.calls.length, '3: kill equals the committed file over 60 s'); }
  /* nothing to leave out (every tombstone still has its body) = the committed file */
  const ls0 = device3(0), Z = boot({ ls: ls0 }); await Z.settle();
  A(Z.lastAsk().n === 18 && same(Z.lastAsk().bodies, batches(expectedIds(ls0)).map(b => JSON.stringify({ op: 'vault2visible', ids: b, expectAcct: 'acct-A' }))), '3: nothing to leave out -> the previous request bodies');
  if (OLD) { const O = boot({ ls: ls0, src: OLD }); await O.settle(); await O.advance(45000); await Z.advance(45000);
    A(same(O.probes().map(c => c.raw), Z.probes().map(c => c.raw)) && O.LS.getItem(AUTH_KEY) === Z.LS.getItem(AUTH_KEY) && O.writes.length === Z.writes.length, '3: nothing to leave out equals the committed file over 45 s'); }
}

/* ---------- 4. an id that was left out is never treated as visible ---------- */
function device4() {
  const rows = [live(L[0]), live(L[1]), tomb(T.clean), tomb(T.clean2), tomb(T.stored), tomb(T.title, { title: 'ひみつ' })];
  const ls = { chr6_slots_meta: metaOf(rows) }; ls['chr6_slot_' + L[0]] = '{"turns":[1]}'; ls['chr6_slot_' + L[1]] = '{"turns":[1]}';
  return ls;
}
/* 4a. vault state: a NEW key naming the id is refused, every id is asked at once, and the retry is decided by the server */
{ const ls = device4(), X = boot({ ls }); await X.settle();
  A(X.status().effective === 'vault' && !X.lastAsk().ids.includes(T.clean), '4a: left out while the state is vault');
  A(X.set(X.LS, 'chr6_slot_' + L[0], '{"turns":[1,2]}') === 'ok' && X.set(X.LS, 'chr6_snap_' + L[0] + '_1790000000001', '{}') === 'ok', '4a: a live, visible story is written as before');
  const n0 = X.probes().length;
  A(X.set(X.LS, 'chr6_slot_' + T.clean, '{"turns":[1]}') === 'SecurityError' && X.LS.getItem('chr6_slot_' + T.clean) === null, '4a: new localStorage key naming a left-out id is refused');
  A(X.set(X.SS, 'v889rel:' + T.clean, '1790000000000') === 'SecurityError', '4a: new sessionStorage key naming a left-out id is refused');
  A(X.set(X.LS, 'chr6_slots_meta', ls.chr6_slots_meta + ' ') === 'ok', '4a: meta itself (already holds the row) is written as before');
  await X.advance(10);
  A(X.probes().length > n0 && X.lastAsk().ids.includes(T.clean) && X.lastAsk().ids.includes(T.clean2), '4a: every id is asked right after the refusal');
  A(X.status().ids1.leftOut === 0 && X.status().ids1.undecided === 0, '4a: nothing undecided after the full answer');
  A(X.set(X.LS, 'chr6_slot_' + T.clean, '{"turns":[1]}') === 'ok', '4a: the retry passes when the server answers visible (as before)');
  await X.advance(15000 * 6);
  A(X.lastAsk().ids.includes(T.clean) && !X.lastAsk().ids.includes(T.clean2), '4a: an id that has a key again stays asked; the other one is left out again after the 60 s window'); }
/* 4b. the server says the left-out story is hidden: the retry is refused by the usual rule and the id stays asked and hidden */
{ const ls = device4(), X = boot({ ls, serverHidden: [T.clean] }); await X.settle();
  A(!X.status().hidden.includes(T.clean), '4b: not learnt while left out (the id is not asked)');
  A(X.set(X.LS, 'chr6_slot_' + T.clean, 'x') === 'SecurityError', '4b: refused while undecided');
  await X.advance(10);
  A(X.status().hidden.includes(T.clean), '4b: learnt as hidden after the refusal');
  A(X.set(X.LS, 'chr6_slot_' + T.clean, 'x') === 'SecurityError' && X.set(X.LS, 'other', '"' + T.clean + '"') === 'SecurityError', '4b: key and value naming the hidden story are refused (usual rule)');
  await X.advance(15000 * 6); A(X.lastAsk().ids.includes(T.clean), '4b: a story answered as hidden is asked on every later probe');
  X.server.hidden.clear(); await X.advance(15000 * 6);
  A(!X.status().hidden.includes(T.clean) && X.lastAsk().ids.includes(T.clean), '4b: answered visible later (unlock): still asked for the rest of this page'); }
/* 4c. a story the stored answer lists as hidden (fresh answer, same account) is asked, stays hidden, and its guards work */
{ const ls = device4(); const X0 = boot({ ls, serverHidden: [T.stored] }); await X0.settle();
  A(!X0.status().hidden.includes(T.stored), '4c pre: without history the cleared tombstone is not asked');
  const ls2 = device4(); ls2['chr6_slot_' + T.stored] = '{"turns":[1]}';
  const P = boot({ ls: ls2, serverHidden: [T.stored] }); await P.settle();           // an earlier page: the story still had its body
  A(P.status().hidden.includes(T.stored), '4c pre: learnt as hidden while it had a body');
  const ls3 = device4(); ls3[AUTH_KEY] = P.LS.getItem(AUTH_KEY);                     // body cleared later; the stored answer remains
  const X = boot({ ls: ls3, serverHidden: [T.stored], now: P.clock.t + 3600000 }); await X.settle();
  A(X.lastAsk().ids.includes(T.stored) && X.status().hidden.includes(T.stored), '4c: asked and hidden because of the stored answer');
  A(X.set(X.LS, 'chr6_slot_' + T.stored, 'x') === 'SecurityError', '4c: new key of the hidden story is refused');
  const store = new X.win.IDBObjectStore(); store.put({ slotId: T.stored, v: 1 });
  A(X.idb.puts === 0 && X.idb.aborts === 1, '4c: story IDB record of the hidden story is refused');
}
/* 4c'. JSON download: it names the left-out T.clean -> refused once; after the full answer the hidden row is dropped as before */
{ const ls = device4(); ls[AUTH_KEY] = JSON.stringify({ state: 'vault', hidden: [T.stored], at: 1700000000000 });
  const X = boot({ ls, serverHidden: [T.stored] }); await X.settle();
  const txt = JSON.stringify({ ls: { chr6_slots_meta: ls.chr6_slots_meta, other: '1' }, keys: 2 });
  let threw = ''; try { new X.win.Blob([txt], { type: 'application/json' }); } catch (e) { threw = String(e && e.message); }
  A(/書き出せません/.test(threw), '4c: a JSON download naming a left-out id is refused (not now): ' + threw);
  await X.advance(10);
  let out = null; try { out = await new X.win.Blob([txt], { type: 'application/json' }).text(); } catch (e) { out = 'THREW ' + e.message; }
  const rowsOut = (() => { try { return JSON.parse(JSON.parse(out).ls.chr6_slots_meta).map(r => r.id); } catch (e) { return null; } })();
  A(rowsOut && !rowsOut.includes(T.stored) && rowsOut.includes(T.clean) && rowsOut.includes(L[0]), '4c: after the full answer the export drops the hidden row and keeps the others (as before): ' + String(out).slice(0, 80));
  if (OLD) { const O = boot({ ls, serverHidden: [T.stored], src: OLD }); await O.settle();
    const o2 = await new O.win.Blob([txt], { type: 'application/json' }).text(); A(o2 === out, '4c: the export equals the committed file'); } }
/* 4d. story IDB record naming a left-out id: refused, transaction aborted, then decided by the server */
{ const X = boot({ ls: device4() }); await X.settle();
  const s1 = new X.win.IDBObjectStore(); s1.put({ storyId: T.clean, v: 1 });
  A(X.idb.puts === 0 && X.idb.aborts === 1, '4d: record naming a left-out id is refused and its transaction aborted');
  const s2 = new X.win.IDBObjectStore(); s2.put({ storyId: L[0], v: 1 }); A(X.idb.puts === 1, '4d: record of a live story passes');
  await X.advance(10); const s3 = new X.win.IDBObjectStore(); s3.add({ id: 'mem:' + T.clean + ':1' }, undefined);
  A(X.idb.puts === 2, '4d: after the full answer (visible) the record passes'); }
/* 4e. UNKNOWN (no answer within the TTL): the guard set still holds every id of the device, left out or not */
{ const X = boot({ ls: device4() }); await X.settle();
  X.server.mode = 'fail'; await X.advance(45000);
  A(X.status().effective === 'unknown', '4e: unknown after the TTL without an answer');
  const d0 = X.status().unknownDenied;
  A(X.set(X.LS, 'chr6_slot_' + T.clean, 'x') === 'SecurityError' && X.set(X.LS, 'k2', 'see ' + T.clean2 + ' here') === 'SecurityError', '4e: UNKNOWN refuses a new key / value naming a left-out id (allLocalRe keeps the full list)');
  A(X.status().unknownDenied === d0 + 2, '4e: counted as unknown refusals');
  let threw = ''; try { new X.win.Blob(['{"ls":{"a":"1"}}'], { type: 'application/json' }); } catch (e) { threw = e.message; } A(/書き出せません/.test(threw), '4e: export refused while unknown'); }
/* 4f. kill event (another gate saw the story as hidden): hidden at once, asked from then on */
{ const X = boot({ ls: device4(), serverHidden: [T.clean2] }); await X.settle();
  X.fireWin('chr:vault2-blocked', { detail: { storyId: T.clean2 } }); await X.settle();
  A(X.status().hidden.includes(T.clean2) && X.lastAsk().ids.includes(T.clean2), '4f: reported hidden -> hidden and asked');
  A(X.set(X.LS, 'chr6_slot_' + T.clean2, 'x') === 'SecurityError', '4f: guarded');
  await X.advance(30000); A(X.lastAsk().ids.includes(T.clean2) && X.status().hidden.includes(T.clean2), '4f: still asked and hidden on later ticks'); }
/* 4g. an account without a vault: nothing is hidden, writes pass as before, the tombstone stays left out */
{ const X = boot({ ls: device4() }); X.server.hasVault = false; await X.settle();
  A(X.status().effective === 'novault' && X.set(X.LS, 'chr6_slot_' + T.clean, 'x') === 'ok', '4g: novault: written as before');
  await X.advance(15000); A(X.lastAsk().ids.includes(T.clean), '4g: the id has a key again -> asked on the next tick'); }
/* 4h. another tab writes a key of a left-out id (storage event) / meta changes: checked again on the next probe */
{ const X = boot({ ls: device4() }); await X.settle();
  X.LS.__m.set('chr6_relations_' + T.clean, '{}'); X.LS.__c.keys = null; X.fireWin('storage', { key: 'chr6_relations_' + T.clean });
  await X.advance(15000); A(X.lastAsk().ids.includes(T.clean) && !X.lastAsk().ids.includes(T.clean2), '4h: storage event -> asked on the next tick');
  const rows = JSON.parse(X.LS.getItem('chr6_slots_meta')); rows.push(live(T.clean2)); X.LS.__m.set('chr6_slots_meta', JSON.stringify(rows));
  await X.advance(15000); A(X.lastAsk().ids.includes(T.clean2), '4h: meta changed (a live row for the id) -> asked on the next tick'); }
/* 4i. a page that starts from another tab's stored answer (inside the TTL): text-free tombstones are undecided until it has its own answer */
{ const P = boot({ ls: device4() }); await P.settle();
  const ls = device4(); ls[AUTH_KEY] = P.LS.getItem(AUTH_KEY);
  const X = boot({ ls, now: P.clock.t + 1000 }); X.server.mode = 'hold';
  await X.settle();
  A(X.status().effective === 'vault' && X.status().ids1.undecided >= 2, '4i: authority restored from the stored answer; tombstones undecided: ' + X.status().effective + '/' + X.status().ids1.undecided);
  A(X.set(X.LS, 'chr6_slot_' + T.clean, 'x') === 'SecurityError', '4i: new key naming such a tombstone is refused before the first own answer');
  A(X.set(X.LS, 'chr6_slot_' + L[0], '{"turns":[1,2]}') === 'ok', '4i: live story written as before'); }

if (fail) { console.log('FAILED', fail); process.exit(1); } console.log('OK copygate_ids1' + (OLD ? '' : ' (no committed file to compare with: compared with the expectation only)'));
