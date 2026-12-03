// AV2-CO1 (FORK1 review H1): v292Dav2-data.js keeps clone_origin_character_id when it gives an entry back a character id.
// A copied story (FORK1 copyhistory = Worker C5 "create") carries clone_origin_character_id on every cast entry; the Worker (CO rule)
// refuses a save in which an existing id comes without its stored value (409 CLONE_ORIGIN_IMMUTABLE, forever). The three places that
// give an entry an id are checked here, in a vm sandbox, with synthetic data only (no network):
//   (1) push F5b: an id-less entry whose bound name is a DEPARTED id takes that id back -> the value from the retired / known snapshot
//   (2) adoptReappeared: the same id written back into the local entry -> the same value
//   (3) the registrar's applyAdopt: a local id-less entry adopts a server id registered by another device -> the server entry's value
// and the control (a story that was never copied): no clone_origin_character_id appears anywhere (never invented).
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = fs.readFileSync(path.join(process.argv[2] ? path.resolve(process.argv[2]) : root, 'v292Dav2-data.js'), 'utf8');
let fail = 0, n = 0; const A = (c, m, d) => { n++; if (!c) { fail++; console.log('FAIL', m, d === undefined ? '' : JSON.stringify(d).slice(0, 500)); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SID = 'sav2co0001';
const ID = { hero: 'ch_heroAAAAAAAAAAAA', mio: 'ch_mioBBBBBBBBBBBBB', hii: 'ch_hiiCCCCCCCCCCCCC', nao: 'ch_naoDDDDDDDDDDDDD' };
const OLD = { hero: 'ch_oldHeroXXXXXXXX', mio: 'ch_oldMioYYYYYYYYY', hii: 'ch_oldHiiZZZZZZZZZ', nao: 'ch_oldNaoWWWWWWWWW' };
const clone = o => JSON.parse(JSON.stringify(o));
const stable = o => JSON.stringify(o, Object.keys(o).sort());

function sandbox(o) {
  o = o || {};
  const data = new Map(Object.entries(o.ls || {}));
  const ls = { getItem: k => (data.has(String(k)) ? data.get(String(k)) : null), setItem: (k, v) => data.set(String(k), String(v)), removeItem: k => data.delete(String(k)) };
  const w = { localStorage: ls, console: { log() {}, warn() {}, error() {} }, JSON, Math, Date, Object, Array, String, Number, Promise,
    setTimeout: (f, ms) => setTimeout(f, ms || 0), clearTimeout, navigator: { userAgent: 'unit' },
    document: { body: null, getElementById: () => null, createElement() { throw new Error('no DOM'); }, addEventListener() {}, visibilityState: 'visible' }, addEventListener() {} };
  w.window = w; vm.createContext(w);
  Object.assign(w, o.globals || {});
  vm.runInContext(SRC, w, { filename: 'v292Dav2-data.js' });
  return { w, M: w.__v292Dav2Map, data };
}
/* a local (hydrated) S2 cast: hero + 柊 present; 澪 retired DEPARTED; 直 only in known (removed by legacy code since the last pull) */
function localCast(withCO) {
  const co = k => (withCO ? { clone_origin_character_id: OLD[k] } : {});
  return {
    hero: Object.assign({ character_id: ID.hero, name: 'ヒロ' }, co('hero')),
    npcs: [Object.assign({ character_id: ID.hii, name: '柊', desc: '漁師' }, co('hii'))],
    av2: { assetSchema: 2, sid: SID, bindings: { ヒロ: ID.hero, 澪: ID.mio, 柊: ID.hii, 直: ID.nao },
      known: { [ID.hero]: Object.assign({ name: 'ヒロ' }, co('hero')), [ID.hii]: Object.assign({ name: '柊', desc: '漁師' }, co('hii')), [ID.nao]: Object.assign({ name: '直' }, co('nao')) },
      retired: [Object.assign({ character_id: ID.mio, name: '澪', desc: '灯台守の娘', status: 'DEPARTED' }, co('mio'))] }
  };
}
const byName = (npcs, nm) => npcs.filter(x => x && x.name === nm);

// ---------- (1) push F5b ----------
for (const withCO of [true, false]) {
  const { M } = sandbox(); const tag = withCO ? 'copy' : 'never-copied';
  const c = localCast(withCO); c.npcs.push({ name: '澪', desc: '灯台守の娘' }); c.npcs.push({ name: '直' });
  const out = M.push({ cast: c, turns: [] }, SID);
  const mio = byName(out.cast.npcs, '澪'), nao = byName(out.cast.npcs, '直');
  A(mio.length === 1 && mio[0].character_id === ID.mio && mio[0].status === undefined, tag + ' push F5b: re-added 澪 takes its DEPARTED id back (one entry, not re-emitted DEPARTED)', out.cast.npcs);
  A(nao.length === 1 && nao[0].character_id === ID.nao, tag + ' push F5b: re-added 直 takes its known id back', nao);
  if (withCO) {
    A(mio[0].clone_origin_character_id === OLD.mio, 'copy push F5b: the retired snapshot\'s clone_origin_character_id is carried', mio[0]);
    A(nao[0].clone_origin_character_id === OLD.nao, 'copy push F5b: the known snapshot\'s clone_origin_character_id is carried', nao[0]);
    A(out.cast.hero.clone_origin_character_id === OLD.hero && byName(out.cast.npcs, '柊')[0].clone_origin_character_id === OLD.hii, 'copy push: entries that kept their id keep their value');
  } else {
    A(JSON.stringify(out).indexOf('clone_origin_character_id') < 0, 'never-copied push F5b: no clone_origin_character_id anywhere (never invented)', out.cast);
  }
  A(c.npcs[1].character_id === undefined && c.npcs[1].clone_origin_character_id === undefined, tag + ' push: the local entry object is not mutated by push', c.npcs[1]);
}
{ /* a stray value on an id-less entry is not sent with an id whose snapshot has none (the Worker would refuse it) */
  const { M } = sandbox(); const c = localCast(false); c.npcs.push({ name: '澪', clone_origin_character_id: 'ch_strayVVVVVVVVVV' });
  const out = M.push({ cast: c }, SID); const mio = byName(out.cast.npcs, '澪')[0];
  A(mio.character_id === ID.mio && !('clone_origin_character_id' in mio), 'push F5b: the snapshot has none -> the entry is sent without one', mio); }
{ /* not bound / DELETED: unchanged behaviour (no id, nothing added) */
  const { M } = sandbox(); const c = localCast(true); c.av2.retired[0].status = 'DELETED'; c.npcs.push({ name: '澪' });
  const out = M.push({ cast: c }, SID); const fresh = out.cast.npcs.filter(x => x.name === '澪' && x.status !== 'DELETED');
  A(fresh.length === 1 && fresh[0].character_id === undefined && fresh[0].clone_origin_character_id === undefined, 'push: a DELETED id is never revived (no id, no clone origin)', fresh); }

// ---------- (2) adoptReappeared (through holdCanonical) ----------
for (const withCO of [true, false]) {
  const tag = withCO ? 'copy' : 'never-copied';
  const S = { cast: localCast(withCO), saves: 0, save() { this.saves++; } };
  S.cast.npcs.push({ name: '澪', desc: '灯台守の娘' });
  const { M } = sandbox({ globals: { __chronicleGetState: () => S } });
  const body = M.push({ cast: S.cast }, SID);
  M.holdCanonical(SID, { body });
  await sleep(20);
  const e = byName(S.cast.npcs, '澪')[0];
  A(e.character_id === ID.mio && S.saves >= 1, tag + ' adoptReappeared: the local entry gets the DEPARTED id back and the state is saved', { e, saves: S.saves });
  if (withCO) A(e.clone_origin_character_id === OLD.mio, 'copy adoptReappeared: the local entry also gets clone_origin_character_id', e);
  else A(!('clone_origin_character_id' in e), 'never-copied adoptReappeared: no clone_origin_character_id', e);
  const again = M.push({ cast: S.cast }, SID), m2 = byName(again.cast.npcs, '澪');
  A(m2.length === 1 && m2[0].character_id === ID.mio && m2[0].clone_origin_character_id === (withCO ? OLD.mio : undefined), tag + ' adoptReappeared: the next push sends the same entry (id + value from the local entry itself)', m2);
}

// ---------- (3) registrar applyAdopt (another device registered the same character first) ----------
for (const withCO of [true, false]) {
  const tag = withCO ? 'copy' : 'never-copied';
  /* local: hero + 柊 (ids); a new local 凪 without id; the local sidecar has not seen 凪 yet */
  const S = { cast: localCast(withCO), saves: 0, save() { this.saves++; } };
  S.cast.av2.retired = []; delete S.cast.av2.known[ID.nao]; delete S.cast.av2.bindings['直']; delete S.cast.av2.bindings['澪']; delete S.cast.av2.known[ID.mio];
  S.cast.npcs.push({ name: '凪', desc: '舟大工' });
  /* server: 凪 registered by another device with an id (and, on a copy, a clone origin: e.g. 凪 existed in the source story) */
  const NAGI = 'ch_nagiEEEEEEEEEEEE', NAGI_OLD = 'ch_oldNagiQQQQQQQQ';
  const srvBody = { assetSchema: 2, bindings: { ヒロ: ID.hero, 柊: ID.hii, 凪: NAGI }, turns: [],
    cast: { hero: Object.assign({ character_id: ID.hero, name: 'ヒロ' }, withCO ? { clone_origin_character_id: OLD.hero } : {}),
      npcs: [Object.assign({ character_id: ID.hii, name: '柊', desc: '漁師' }, withCO ? { clone_origin_character_id: OLD.hii } : {}),
        Object.assign({ character_id: NAGI, name: '凪', desc: '舟大工' }, withCO ? { clone_origin_character_id: NAGI_OLD } : {})] } };
  const calls = { get: 0, put: 0 };
  let M = null;
  const F697 = { status: () => ({ storyId: SID }), getStoryV2Once: (id, cb) => { calls.get++; setTimeout(() => cb({ status: 200, j: { ok: true, id, rev: 7, serverHash: 'f'.repeat(64), authority: 'canonical', deleted: false, recordSchema: 2, record: { id, schema: 2, title: 't', body: clone(srvBody) } } }, null), 0); },
    putCanonicalOnce: (p, cb) => { calls.put++; setTimeout(() => cb({ status: 500, j: {} }, null), 0); } };
  const CC2 = { buildSchema2Record: (o2, id) => ({ record: { id, schema: 2, title: 't', body: M.push({ cast: clone(S.cast), turns: [] }, id) } }) };
  ({ M } = sandbox({ globals: { __chronicleGetState: () => S, __v292Dfix697: F697, __v292DfixCC2: CC2 } }));
  const body = CC2.buildSchema2Record(null, SID).record.body;
  A(M.idlessPaths(body).length === 1, tag + ' registrar: one id-less entry (凪) to register', M.idlessPaths(body));
  M.holdCanonical(SID, { body });
  for (let i = 0; i < 100 && byName(S.cast.npcs, '凪')[0].character_id === undefined; i++) await sleep(5);
  await sleep(10);
  const e = byName(S.cast.npcs, '凪')[0];
  A(e.character_id === NAGI && calls.put === 0 && calls.get >= 1, tag + ' applyAdopt: 凪 adopts the server id without a write', { e, calls });
  if (withCO) A(e.clone_origin_character_id === NAGI_OLD, 'copy applyAdopt: the server entry\'s clone_origin_character_id is carried', e);
  else A(!('clone_origin_character_id' in e), 'never-copied applyAdopt: no clone_origin_character_id', e);
  const out = M.push({ cast: S.cast, turns: [] }, SID), sent = byName(out.cast.npcs, '凪');
  A(sent.length === 1 && stable(sent[0]) === stable(srvBody.cast.npcs[1]), tag + ' applyAdopt: the next ordinary push sends 凪 exactly as the server holds it (same fields, any key order)', { sent, srv: srvBody.cast.npcs[1] });
}

console.log(fail ? fail + ' FAIL / ' + n : 'OK av2co1 ' + n + ' checks'); process.exit(fail ? 1 : 0);
