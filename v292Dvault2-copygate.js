/* ============================================================================
 * v292Dvault2-copygate — Vault v2 CopyGate (lane B OFFLINE CANDIDATE, NOT FOR DEPLOY)
 * GPT VAULT_V2_LANEB_20260930_01 Q2 (L0+) / _05 Q25(a):
 *   "既存平文を消すのではなく、hide 後に新しい複製を増やさない" — limited to Chronicle's story-bearing
 *   storage / producers (no global IndexedDB block):
 *     K5 localStorage / sessionStorage : a write that CREATES a new key holding a hidden story's data
 *        (key names the story, or the value is / contains that story's body or id) is dropped.
 *        Overwriting a key whose OLD value already carried that same hidden story passes (no copy is added);
 *        an overwrite that brings a hidden story into a key for the first time is dropped. Removals always pass.
 *        Covers: generation ring, snapshots, backups (guard / hero / repair / meta), side-store forks, drafts in sessionStorage.
 *     K6 IndexedDB (story-bearing records only): put/add whose record or key carries a hidden story id fails
 *        with an error event (recovery drafts, Memory Engine rows, candidates carrying slotId).
 *     K7 exports (device backup HOME / in-game full export / story export): JSON map exports lose every entry
 *        of a hidden story; any other JSON download naming a hidden story is refused. A vault account whose
 *        state is unknown right now cannot export (fail-closed).
 *   Hidden set = this device's stories that the server currently answers as hidden-locked (op vault2visible,
 *   batches of 50, no metadata). Refreshed at load, every 30 s for vault accounts, on focus / visibility, and
 *   immediately when the ExternalSendGate kills a document (event chr:vault2-blocked).
 *   Local writes are synchronous, so K5/K6 use the latest answer (bounded staleness; kill events are immediate).
 *   r2 (_06): kill events add the story synchronously; an overwrite may carry hidden story X only when the old value
 *   under that key already carried X (R-COPY-EXISTING, old-value-aware). Probe failure / timeout = no answer.
 *   r3 (_07 Q32/Q33): authority has a finite TTL (30 s from the last fully answered refresh; refreshed every 15 s,
 *   on focus / visibility and on kill). Past the TTL the state is UNKNOWN: no hidden list is trusted, so NO new
 *   story-bearing copy (any local story), snapshot, story IDB record or export is made; overwrites of values that
 *   already carried the same stories and all removals still pass; nothing is deleted and normal reading is untouched.
 *   A refused storage write throws DOMException SecurityError (callers' fail-closed paths engage; never silent).
 *   r5 (_18 Q74/Q75, OFFLINE ONLY): whenAuthority(storyId, epoch) — one Promise bound to (story, tab epoch). It resolves
 *   only from a fully answered refresh (never from a timeout or a TTL downgrade) with the same verdict the write rules
 *   use ({effective:'novault'|'visible'|'hidden'}); if the open document story (captured at the call) or the tab epoch
 *   changed while waiting it
 *   resolves {effective:'stale', reason:'STALE_AUTHORITY_WAIT'} and the caller must not write. No answer = stays pending.
 *   r5.1 (_19 Q77): epoch is required (null / undefined = BAD_ARGS); storyId must be the open document story
 *   (otherwise BAD_CONTEXT, never a write permission); waiters whose story / epoch changed are released as stale on
 *   every refresh attempt, even while authority never resolves.
 *   r5.2 (2026-10-01, BOOT_UNKNOWN local evidence): a refused IndexedDB put/add ABORTS its transaction synchronously.
 *   Before r5.2 the refusal was a detached fake request: the real transaction still completed, so a caller that commits
 *   progress on tx complete (fix670 Memory Engine) advanced processedCount / chain over writes that never happened
 *   (ME_FALSE_PROGRESS). Now the whole transaction fails as a unit (no partial mutation, no false success); the fake
 *   request still fires its error event. Synchronous because a transaction with no live request auto-commits at the
 *   end of the task. Stricter than native: preventDefault on the fake error cannot keep the transaction alive.
 *   Build mode: V2_CLIENT_MODE 'compat' (PRE_ACTIVATION only: a worker's explicit bad-op = no vault) or 'strict'
 *   (bad-op = no answer). The client that ships with ARM must be strict.
 * r5.3-scope (Session A, GPT VAULT_V2_LANEB_20261001_29 Q112 / D-2 / D-3): thin applicability gate.
 *   strict authority applies only when SUPPORTED_AUTH_HOST (https *.pages.dev with fix893 on) && the server says the
 *   principal is acct (GET /api/auth/me 200 with accountId, or fix893 serverMe()). Other hosts / fix893 off = the gate is
 *   not installed at all (= current behavior). 401 NO_SESSION (no cookie) from /auth/me = OUT_OF_SCOPE (anon: no probe,
 *   effective novault). r5.3b: 401 with any other code (SESSION_INVALID = cookie present but revoked / expired, worker r3a+)
 *   = SESSION_INVALID scope: fail-closed (effective unknown, no probe), never OUT_OF_SCOPE (no silent downgrade on reload).
 *   Transport errors / other statuses = scope PENDING (fail-closed, retried each tick). IN_SCOPE is latched for the page:
 *   a later 401 / revoke never downgrades it. No probe (vault2visible) is sent until IN_SCOPE. localStorage is never used
 *   to decide the principal.
 * r5.3c (GPT COPYGATE_K5_FIX889_MARKER_EXCEPTION = GO / NARROW_ALLOWLIST_ONLY): while authority is UNKNOWN, K5 lets through
 *   exactly fix889's two boot reload markers in sessionStorage — `v889rel:<id>` (value = decimal ms timestamp) and
 *   `v889relN:<id>` (value = {"n":<int>,"at":<ms>}) — where <id> is exactly the story this document is opening. Nothing else:
 *   not localStorage / IndexedDB, not another story id, not lookalike keys, not any other value shape, not a known-hidden story.
 * r5.3d (GPT COPYGATE_K5_F697P_JOURNAL_EXCEPTION = GO / NARROW_ALLOWLIST_ONLY): while authority is UNKNOWN, K5 also lets
 *   through fix697's ambiguous-commit PREPARED_LOCAL journal in localStorage — key exactly `v292Dfix402_f697p_<id>` for
 *   the story this document is opening, value = the exact v3 PREPARED_LOCAL schema (fixed key set, typed fields, hash /
 *   rev / counters only, <= 1024 bytes). No other state, no other key, no other story, not sessionStorage / IDB, not a
 *   known-hidden story. Later in-place updates of an existing journal stay under the unchanged K5 old-value rule.
 * IDS1 r3 (2026-12-02, GPT #127-YZ / #127-ZA, traffic only): a story this device keeps nothing of is asked about every 5 min
 *   instead of every 15 s. WHO: only while the server says this account is the owner (entitlement 'owner', status 'active',
 *   from /api/auth/me or fix893 serverMe(); unknown = off); IDS1_ALL=true turns it on for every account. Off = every probe
 *   asks every id = the previous file.
 *   Such a story ("slow" id): every meta row of the id is a tombstone (deleted:true) with no title / name and only the known
 *   tombstone fields (ids, times, counters, flags: no free text), the id has the current shape (s + 8-10 [0-9a-z]), NO key
 *   name in localStorage or sessionStorage contains the id as a whole word (body, side stores, __gen_, chr6_bk_, snapshots,
 *   sync marks, journals, rescue, pass-code session, unknown shapes), NO IndexedDB record is keyed or indexed by it (every
 *   database of this origin is listed and its primary keys / story-id indexes are read, never a value; a database or store
 *   that cannot be checked that way = nobody is slow), the id is not named in the state records (chr6_active_slot, fix587
 *   pending / dl2conflict / blocked, fix750 matTxn, fix721 txn, chr6_vault_hidden, chr6_vaultsess), it is not the open
 *   document, it has NO hidden history (st.hidden, kill events, this page's history, the stored answer and its per-account
 *   'prior' lists: those stay on the 15 s side), it was never met by a write on this page (below), and the server answered
 *   it as visible in a probe of this page since the last full probe. Whenever a check cannot be made every id is asked.
 *   Every reader keeps the same value: a slow id is absent from st.hidden because the server said "visible" at most
 *   5 min + 1 min ago (never because it was not asked), so status().hidden, hiddenRe, K5 / K6 / K7 and whenAuthority read what
 *   they read before; the UNKNOWN guard (allLocalRe), OD, GK and F1 keep the full id list. The state itself (vault or not,
 *   account, the ids on the 15 s side) keeps the 30 s TTL and the 15 s tick. status().answeredAt is the time of the last
 *   answer about the STATE and the 15 s ids; the answers of slow ids date from status().fullAt.
 *   Full probe (every id): the first one of a page (also of a page that took over a stored answer), 5 min after the last one
 *   or after 20 probes without one (a clock that is set back cannot postpone it), after an account switch, on a kill event
 *   or any explicit refresh(), and at once when a 15 s answer shows a change (hidden set / vault state).
 *   New data for a slow id (the id is from then on asked every 15 s for the rest of the page):
 *   - a NEW carrier written by this tab — a key not yet holding the id whose VALUE contains it (the same notion K5 uses: key
 *     name or value, old-value-aware) — is refused (SecurityError) and every id is asked at once; nothing was created, so the
 *     other answers stand;
 *   - a key NAMING the id written by this tab, a story IDB record naming it, such a key changed by another tab, its meta row
 *     no longer a text-free tombstone, the id becoming the open document: authority is SUSPENDED (state UNKNOWN: every guard
 *     and every reader of status() refuses, as at boot; the write itself is judged by the UNKNOWN rule) until a full probe
 *     STARTED afterwards is answered.
 *   Authority is also suspended when a full probe that was due (5 min / 20 probes / a change seen) is not answered, when the
 *   last full answer is older than 5 min + 1 min, or when a vault appears on the 15 s side; an unanswered full probe is
 *   tried again after 1, 2, 4 and 8 s, then by the tick.
 *   The stored answer of a 15 s probe keeps `at` (its own time) and adds `fullAt` (time of the full answer its slow ids date
 *   from; never moved by a 15 s probe) and `ids` (a one-way tag of the device's id list). Another page takes it over only
 *   when `at` is inside the TTL (as before) AND fullAt is inside 5 min + 1 min AND the id list is the same; until its own
 *   first (full) answer every text-free tombstone counts as slow there (new data / expiry as above). A stored answer
 *   without fullAt is one of a full probe (the previous format): taken over as before. No new key is written; tombstones are
 *   never touched. Kill: localStorage v292DfixCGIDS1Off='1' or build constant IDS1_BUILD=false.
 * HID1 (2026-12-02, GPT #127-YY (b), traffic only): while the page is hidden (document.hidden) and idle — this page has an
 *   answer of its own, no authority wait is pending, and no story body write / story IDB write / export / authority wait
 *   happened in the last 3 min — the 15 s tick does not probe. A page that skipped a tick trusts NO earlier answer once it is
 *   shown again: the state is UNKNOWN (fail-closed, like boot) until a probe STARTED after the return is fully answered; the
 *   return itself probes at once (visibilitychange / focus / pageshow / the next tick). While hidden the unchanged TTL (30 s)
 *   already turns the last answer into UNKNOWN. Activity while paused probes at once. Kill: localStorage v292DfixCGHID1Off='1'.
 *   NOT ACTIVE in this build: HID1_BUILD=false (GPT #127-YZ: shipped separately, later). The file behaves as without it.
 * Load position: right after v292Dvault2-sendgate.js (first in <head>).
 * Kill (QA only): localStorage v292Dvault2CopyGateOff='1'.
 * ========================================================================== */
(function () {
  'use strict';
  if (window.__v292Dvault2CopyGate) return;
  var SP = Storage.prototype;
  var nGet = SP.getItem, nSet = SP.setItem, nKey = SP.key;
  var lenDesc = Object.getOwnPropertyDescriptor(SP, 'length');
  var LS = null, SS = null; try { LS = window.localStorage; } catch (e) {} try { SS = window.sessionStorage; } catch (e) {}
  function g(k) { try { return LS ? nGet.call(LS, k) : null; } catch (e) { return null; } }
  if (g('v292Dvault2CopyGateOff') === '1') return;
  /* r5.3-scope: unsupported host (github.io etc.) or fix893 off = Vault v2 OUT_OF_SCOPE: do not install (current behavior) */
  var hostOk = false; try { hostOk = location.protocol === 'https:' && /\.pages\.dev$/.test(location.hostname); } catch (e) {}
  if (!hostOk || g('v292Dfix893Off') === '1') { try { window.__v292Dvault2CopyGateScope = { scope: 'OUT_OF_SCOPE', reason: hostOk ? 'fix893-off' : 'unsupported-host' }; } catch (e) {} return; }

  var V2_CLIENT_MODE = 'strict';   /* build constant: 'compat' (PRE_ACTIVATION_COMPAT_ONLY) | 'strict' */
  var AUTH_TTL = 30000, AUTH_SKEW = 5000, TICK = 15000, AUTH_KEY = 'v292Dvault2_auth';
  var WORKER = 'https://novel-proxy.sansan2103.workers.dev';
  var nativeFetch = window.fetch.bind(window);
  var st = { state: 'unknown', hidden: [], lastAt: 0, answeredAt: 0, refreshes: 0, unknownDenied: 0, denied: { ls: 0, idb: 0, exportEntries: 0, exportRefused: 0 }, allowedExisting: 0, log: [] };
  function note(k, d) { try { st.log.push([Date.now(), k, d]); if (st.log.length > 200) st.log.shift(); } catch (e) {} }
  var ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
  var waiters = [];   /* r5: authority waits (declared before the first refresh runs) */
  var scope = { s: 'PENDING', why: null, at: 0, checks: 0, inflight: false, last: null };   /* r5.3-scope */

  /* ---- local story ids on this device ---- */
  function localIds() {
    var set = {};
    try { var meta = JSON.parse(g('chr6_slots_meta') || '[]'); if (Array.isArray(meta)) meta.forEach(function (m) { if (m && ID_RE.test(String(m.id))) set[String(m.id)] = 1; }); } catch (e) {}
    try { var n = lenDesc.get.call(LS); for (var i = 0; i < n; i++) { var k = nKey.call(LS, i); var m = /^chr6_slot_([A-Za-z0-9_-]{1,80})$/.exec(k || ''); if (m) set[m[1]] = 1; } } catch (e) {}
    try { if (g('chr6') !== null) set['default'] = 1; } catch (e) {}
    return Object.keys(set);
  }
  function onPagesDev() { try { return location.protocol === 'https:' && /\.pages\.dev$/.test(location.hostname); } catch (e) { return false; } }
  function probeBatch(ids) {
    var url = onPagesDev() ? '/api/save' : WORKER + '/save';
    var headers = { 'Content-Type': 'application/json' }; if (onPagesDev()) headers['x-chronicle-csrf'] = '1';
    var ac = null; try { ac = new AbortController(); setTimeout(function () { try { ac.abort(); } catch (e) {} }, 8000); } catch (e) {}
    return nativeFetch(url, { method: 'POST', credentials: 'same-origin', headers: headers, body: JSON.stringify(scope.acctId && !abOff() ? { op: 'vault2visible', ids: ids, expectAcct: scope.acctId } : { op: 'vault2visible', ids: ids }), signal: ac ? ac.signal : undefined })
      .then(function (r) {
        if (r.status === 400) return r.json().then(function (j) { return (V2_CLIENT_MODE === 'compat' && j && j.errorCode === 'bad-op') ? { ok: true, hasVault: false, visible: ids } : null; }, function () { return null; });
        return r.ok ? r.json().then(function (j) { return (j && j.ok && Array.isArray(j.visible)) ? { ok: true, hasVault: j.hasVault === true, visible: j.visible, acct: typeof j.acct === 'string' ? j.acct : null } : null; }, function () { return null; }) : null;
      }, function () { return null; });
  }
  /* ---- IDS1 r3: tombstones this device keeps nothing of are asked every 5 min, not every 15 s (see the header) ---- */
  var IDS1_SHAPE = /^s[0-9a-z]{8,10}$/, IDS1_TOK = /[A-Za-z0-9]+/g, IDS1_TTL = 60000, IDS1_EVERY = 300000, IDS1_MARGIN = 60000, IDS1_LIGHTS = 20;
  var IDS1_LIGHT = { tick: 1, visible: 1, focus: 1, pageshow: 1, 'hid-activity': 1 };   /* only these probes may leave slow ids out; any other reason asks every id */
  var IDS1_PINS = ['chr6_active_slot', 'v292Dfix587_pending', 'v292Dfix587_dl2conflict', 'v292Dfix587_blocked', 'v292Dfix750_matTxn', 'v292Dfix721_txn', 'chr6_vault_hidden', 'chr6_vaultsess'];
  /* tombstone rows: the only fields that may hold a string, and what it may look like (an id, an op id, an ISO time, a hash, a state word) */
  var IDS1_ROW_STR = { id: 1, deleteOpId: 1, recoverySnapshotId: 1, updatedAt: 1, createdAt: 1, lastOpenedAt: 1, deletedAt: 1 };
  var IDS1_ST_STR = { authority: 1, source: 1, localState: 1, dp1: 1, hash: 1, serverHash: 1 };
  /* IndexedDB: a record names its story in one of these fields; stores read by key only whose records carry no story id / carry it in the key (audited 2026-12-02) */
  var IDS1_IDB_FIELDS = ['storyId', 'slotId', 'sid', 'story', 'storyKey', 'slot', 'story_id'];
  var IDS1_IDB_KEYED = { 'chr6av/imgs': 1, 'chr6av_q/imgs': 1, 'chr6mem/meta': 1, 'chr6_unsynced_recovery/drafts': 1 };
  /* slow = ids the answer in force did not ask (their answer is the earlier "visible"); flight = the same for the probe on its way;
     seen = ids answered on this page since the last full probe; fullAt = when the full answer the slow ids date from arrived;
     own = this page has had a full answer of its own; lightN = probes sent since then; stick = ids met by a write on this page;
     hold = authority suspended until a full probe numbered above holdN is answered. Memory only. */
  var ids1 = { metaRaw: null, cand: null, ok: null, okAt: 0, slow: {}, slowN: 0, flight: null, seen: {}, fullAt: 0, own: false, lightN: 0, wantFull: false, hold: false, holdN: 0, ever: {}, stick: {},
    kick: false, retryN: 0, retryT: false, triedAt: 0, idb: { state: 'none', why: '', at: 0, ids: {}, busy: false, seq: 0, scans: 0 },
    passes: 0, lastCut: 0, fulls: 0, lights: 0, holds: 0, valueDenied: 0, retries: 0 };
  var IDS1_BUILD = true, IDS1_ALL = false, HID1_BUILD = false;   /* build constants. IDS1_BUILD false = off for everyone; IDS1_ALL false = only the owner account; HID1_BUILD false = HID1 off */
  function ids1Owner() { var m = scope.me; return !!(m && scope.acctId && m.acct === scope.acctId && m.ent === 'owner' && m.status === 'active'); }   /* server answers only; unknown = no */
  function ids1Off() { return !IDS1_BUILD || g('v292DfixCGIDS1Off') === '1' || !(IDS1_ALL || ids1Owner()); }
  /* every maximal [A-Za-z0-9]+ run of s that has the id shape -> into (the same word boundary as hiddenRe / KEY1 mentions) */
  function ids1Words(s, into) { if (typeof s !== 'string' || !s) return; var m = s.match(IDS1_TOK); if (m) for (var i = 0; i < m.length; i++) if (IDS1_SHAPE.test(m[i])) into[m[i]] = 1; }
  function ids1IsSlow(id) { return ids1.slow[id] === 1 || !!(ids1.flight && ids1.flight[id] === 1); }
  /* the slow ids a (possibly long) value contains as whole words, or null. One pass; nothing is collected for other words. */
  function ids1InValue(v) {
    if (typeof v !== 'string' || v.length < 9) return null;
    var re = /(^|[^A-Za-z0-9])(s[0-9a-z]{8,10})(?![A-Za-z0-9])/g, m, out = null;
    while ((m = re.exec(v))) { if (ids1IsSlow(m[2])) (out = out || {})[m[2]] = 1; }
    return out;
  }
  function ids1Tok(v) { return typeof v === 'string' && v.length <= 120 && /^[A-Za-z0-9:._+\-]*$/.test(v); }
  function ids1Row(r) {   /* a tombstone row that holds nothing but the known tombstone fields */
    if (!r || typeof r !== 'object' || Array.isArray(r) || r.deleted !== true) return false;
    for (var k in r) {
      if (!Object.prototype.hasOwnProperty.call(r, k)) continue; var v = r[k];
      if (k === 'title' || k === 'name') { if (!(v == null || v === '')) return false; continue; }
      if (v == null || typeof v === 'boolean' || typeof v === 'number') continue;
      if (typeof v === 'string') { if (IDS1_ROW_STR[k] !== 1 || !ids1Tok(v)) return false; continue; }
      if (k !== 'serverTombstone' || typeof v !== 'object' || Array.isArray(v)) return false;
      for (var k2 in v) { if (!Object.prototype.hasOwnProperty.call(v, k2)) continue; var v2 = v[k2];
        if (v2 == null || typeof v2 === 'boolean' || typeof v2 === 'number') continue;
        if (typeof v2 !== 'string' || IDS1_ST_STR[k2] !== 1 || !ids1Tok(v2)) return false; }
    }
    return true;
  }
  /* { c: ids whose EVERY meta row is a text-free tombstone, bad: ids with any other row }. Throws when meta is not a list. */
  function ids1Cand(raw) {
    var meta = JSON.parse(raw), c = {}, bad = {}; if (!Array.isArray(meta)) throw new Error('meta-not-a-list');
    for (var i = 0; i < meta.length; i++) { var m = meta[i]; if (!m || typeof m !== 'object' || m.id == null) continue; var id = String(m.id); if (typeof m.id !== 'string' || !IDS1_SHAPE.test(id) || !ids1Row(m)) bad[id] = 1; else c[id] = 1; }
    for (var b in bad) delete c[b];
    return { c: c, bad: bad };
  }
  /* id-shaped words of every key NAME in localStorage and sessionStorage (no value is read). Throws = cannot tell. */
  function ids1Keys() {
    var seen = {}, stores = [LS, SS]; if (!LS) throw new Error('no-localstorage');
    for (var s = 0; s < stores.length; s++) { var S0 = stores[s]; if (!S0) continue; var n = lenDesc.get.call(S0); for (var i = 0; i < n; i++) { var k = nKey.call(S0, i); if (typeof k !== 'string') throw new Error('key-list-moved'); ids1Words(k, seen); } }
    return seen;
  }
  /* ---- IDS1 / IndexedDB: which ids have a record (keys and story-id indexes only; never a value). Any doubt = state 'fail' = nobody is slow ---- */
  function ids1StoryPath(kp) { var a = Array.isArray(kp) ? kp : [kp]; for (var i = 0; i < a.length; i++) if (typeof a[i] === 'string' && IDS1_IDB_FIELDS.indexOf(a[i].split('.').pop()) >= 0) return true; return false; }
  function ids1IdbOne(idb, name, ids) {
    return new Promise(function (res, rej) {
      var rq, gone = false; try { rq = idb.open(name); } catch (e) { return rej(new Error('open:' + name)); }
      rq.onupgradeneeded = function () { gone = true; try { rq.transaction.abort(); } catch (e) {} };   /* it does not exist (any more): never create it */
      rq.onblocked = function () { rej(new Error('blocked:' + name)); };
      rq.onerror = function (ev) { try { if (ev && ev.preventDefault) ev.preventDefault(); } catch (e) {} if (gone) res(); else rej(new Error('open-failed:' + name)); };
      rq.onsuccess = function () {
        var db = rq.result, bad = null, closed = false, names = [];
        function end() { if (closed) return; closed = true; try { db.close(); } catch (e) {} if (bad) rej(new Error(bad)); else res(); }
        function word(k) { var t = ''; try { t = typeof k === 'string' ? k : JSON.stringify(k); } catch (e) { bad = bad || 'key:' + name; } ids1Words(t, ids); }
        function on(r, ok) { r.onsuccess = function () { try { ok(r.result); } catch (e) { bad = bad || 'read:' + name; } }; r.onerror = function () { bad = bad || 'read-failed:' + name; }; }
        try {
          db.onversionchange = function () { bad = bad || 'versionchange:' + name; end(); };   /* never hold up an upgrade */
          for (var i = 0; i < db.objectStoreNames.length; i++) names.push(db.objectStoreNames[i]);
          if (!names.length) return end();
          var tx = db.transaction(names, 'readonly');
          tx.oncomplete = end; tx.onerror = tx.onabort = function () { bad = bad || 'tx-failed:' + name; end(); };
          names.forEach(function (sn) {
            var os = tx.objectStore(sn), byKey = ids1StoryPath(os.keyPath) || IDS1_IDB_KEYED[name + '/' + sn] === 1, best = null;
            for (var j = 0; j < os.indexNames.length; j++) { var ix = os.index(os.indexNames[j]); if (ids1StoryPath(ix.keyPath) && (!best || (Array.isArray(best.keyPath) && !Array.isArray(ix.keyPath)))) best = ix; }   /* one story-id index is enough: the plain one if there is one */
            if (byKey) on(os.getAllKeys(), function (ks) { for (var a = 0; a < ks.length; a++) word(ks[a]); });
            if (best) on(best.openKeyCursor(null, 'nextunique'), function (cur) { if (cur) { word(cur.key); cur.continue(); } });
            if (!byKey && !best) on(os.count(), function (n) { if (n > 0) bad = bad || 'uncovered:' + name + '/' + sn; });   /* records whose story cannot be read from a key or an index */
          });
        } catch (e) { bad = bad || 'scan:' + name; end(); }
      };
    });
  }
  function ids1IdbScan() {
    var I = ids1.idb; if (I.busy) return; I.busy = true; var seq = ++I.seq, ids = {}, timer = null;
    function fin(state, why) { if (seq !== I.seq || !I.busy) return; I.busy = false; try { clearTimeout(timer); } catch (e) {} I.state = state; I.why = why || ''; I.ids = state === 'ok' ? ids : {}; I.at = Date.now(); I.scans++; note('ids1-idb', state + (why ? ':' + why : '')); }
    timer = setTimeout(function () { fin('fail', 'timeout'); }, 10000);
    try {
      var idb = window.indexedDB; if (!idb || typeof idb.databases !== 'function') return fin('fail', 'no-databases-api');
      Promise.resolve(idb.databases()).then(function (list) {
        if (!Array.isArray(list)) throw new Error('list');
        var p = Promise.resolve();
        list.forEach(function (d) { p = p.then(function () { if (!d || typeof d.name !== 'string' || !d.name) throw new Error('unnamed-database'); return ids1IdbOne(idb, d.name, ids); }); });
        return p;
      }).then(function () { fin('ok', ''); }, function (e) { fin('fail', String(e && e.message || e).slice(0, 60)); });
    } catch (e) { fin('fail', 'threw'); }
  }
  function ids1IdbOk() { var I = ids1.idb, now = Date.now(); return I.state === 'ok' && now >= I.at && now - I.at <= IDS1_EVERY + IDS1_MARGIN; }
  /* the ids of `ids` (= localIds()) this probe leaves out: { map, n, due }. n === 0 = a full probe = exactly the previous file's probe.
     due = it is full because the slow answers need renewing (5 min / 20 probes / a change / suspended): not answered -> they are expired. */
  function ids1Cut(ids, why) {
    var none = { map: null, n: 0, due: false };
    try {
      if (ids1Off()) return none;
      var now = Date.now();
      if (ids1.hold || ids1.wantFull || !ids1.own || now - ids1.fullAt >= IDS1_EVERY || now < ids1.fullAt || ids1.lightN >= IDS1_LIGHTS) { none.due = ids1.slowN > 0; return none; }   /* no own full answer yet / 5 min / 20 probes */
      if (IDS1_LIGHT[why] !== 1) return none;
      if (!ids1IdbOk()) { ids1IdbScan(); return none; }   /* IndexedDB not checked (yet / any more): nobody is slow */
      var raw = nGet.call(LS, 'chr6_slots_meta'); if (typeof raw !== 'string') return none;
      if (raw !== ids1.metaRaw) { ids1.cand = null; ids1.ok = null; ids1.metaRaw = raw; ids1.cand = ids1Cand(raw).c; }
      var cand = ids1.cand; if (!cand) return none;
      var pin = {};
      for (var p = 0; p < IDS1_PINS.length; p++) ids1Words(nGet.call(LS, IDS1_PINS[p]), pin);
      var ar = nGet.call(LS, AUTH_KEY);
      if (ar != null) { var pa = JSON.parse(ar); if (!pa || typeof pa !== 'object' || Array.isArray(pa) || !Array.isArray(pa.hidden)) return none; ids1Words(ar, pin); }   /* a stored answer that cannot be read = every story may be hidden */
      if (!ids1.ok || now - ids1.okAt > IDS1_TTL || now < ids1.okAt) { ids1.ok = null; var seen = ids1Keys(), ok = {}; for (var c in cand) if (seen[c] !== 1) ok[c] = 1; ids1.ok = ok; ids1.okAt = now; ids1.passes++; }
      (st.hidden || []).forEach(function (x) { pin[x] = 1; });   /* hidden now or ever: stays on the 15 s side */
      for (var kx in (st.killed || {})) pin[kx] = 1;
      for (var ex in ids1.ever) pin[ex] = 1;
      for (var sx in ids1.stick) pin[sx] = 1;                    /* met by a write on this page: 15 s side for the rest of the page */
      for (var dx in ids1.idb.ids) pin[dx] = 1;                  /* has an IndexedDB record */
      var cur = curStory(); if (cur) pin[cur] = 1;
      var map = {}, n = 0;
      for (var i = 0; i < ids.length; i++) { var x = ids[i]; if (cand[x] === 1 && ids1.ok[x] === 1 && ids1.seen[x] === 1 && pin[x] !== 1 && map[x] !== 1) { map[x] = 1; n++; } }
      return n ? { map: map, n: n, due: false } : none;
    } catch (e) { note('ids1-ask-all', String(e && e.message || e).slice(0, 40)); return none; }
  }
  /* every id is asked by the next probe, which is sent at once (after the one on its way, if any) */
  function ids1Ask() {
    ids1.wantFull = true; if (ids1.kick) return; ids1.kick = true;
    setTimeout(function () {
      ids1.kick = false; if (!ids1.hold && !ids1.wantFull) return;
      var joined = !!refreshing, p = refresh('ids1');
      if (joined && p && typeof p.then === 'function') p.then(function () { if (ids1.hold || ids1.wantFull) refresh('ids1-again'); }, function () {});
    }, 0);
  }
  function ids1Stick(m) { if (m && ids1.own) for (var id in m) ids1.stick[id] = 1; }   /* (before the own first full answer "slow" is only a guess: nothing is fixed) */
  /* the earlier answer of a slow id may no longer be used: authority is suspended (UNKNOWN) until a full probe started from now on is answered */
  function ids1Recheck(why) {
    ids1.holdN = st.refreshes;
    if (!ids1.hold) { ids1.hold = true; ids1.holds++; note('ids1-hold', why); }
    hidAct(); ids1Ask();
  }
  /* a full probe was not answered. If it was due, the slow answers are expired (suspended). While suspended / a full probe is
     wanted, it is tried again after 1, 2, 4, 8 s (then the tick goes on trying): never a tight loop. */
  function ids1Miss(cut, myN) {
    if (cut.n !== 0) return;
    if (cut.due && !ids1.hold && st.state === 'vault') { ids1.hold = true; ids1.holdN = myN; ids1.holds++; note('ids1-hold', 'full-unanswered'); }
    if ((ids1.hold || ids1.wantFull) && !ids1.retryT && ids1.retryN < 4) {
      var wait = 1000 << ids1.retryN; ids1.retryN++; ids1.retryT = true; ids1.retries++;
      setTimeout(function () { ids1.retryT = false; if ((ids1.hold || ids1.wantFull) && Math.abs(Date.now() - ids1.triedAt) >= 500) refresh('ids1-retry'); }, wait);   /* (the tick has just tried: not twice) */
    }
  }
  function ids1Held() {
    if (ids1.hold) return true;
    if (!ids1.slowN || st.state !== 'vault') return false;
    var now = Date.now();
    if (now - ids1.fullAt > IDS1_EVERY + IDS1_MARGIN || now < ids1.fullAt - AUTH_SKEW) { ids1Recheck('expired'); return true; }
    var cur = curStory(); if (cur && ids1.slow[cur] === 1) { ids1.stick[cur] = 1; ids1Recheck('doc'); return true; }   /* the open document is never a slow id */
    return false;
  }
  /* s names ids (a key name / record fields): their "nothing is kept" verdict is dropped until the next key pass. Returns the slow ones (map) or null */
  function ids1Touch(s) {
    if (typeof s !== 'string' || (!ids1.ok && !ids1.slowN && !ids1.flight)) return null;
    var w = {}, hit = null; ids1Words(s, w);
    for (var id in w) { if (ids1.ok && ids1.ok[id] === 1) delete ids1.ok[id]; if (ids1IsSlow(id)) (hit = hit || {})[id] = 1; }
    return hit;
  }
  /* meta is being changed to v: the slow ids whose row is no longer a text-free tombstone (map), or null. Unreadable = every slow id */
  function ids1Meta(v) {
    if (!ids1.slowN && !ids1.flight) return null; if (typeof v === 'string' && v === ids1.metaRaw) return null;
    var out = null, id, all = function () { var o = {}, k; for (k in ids1.slow) o[k] = 1; if (ids1.flight) for (k in ids1.flight) o[k] = 1; return o; };
    if (typeof v !== 'string') return all();
    try { var r = ids1Cand(v); for (id in ids1.slow) if (r.bad[id] === 1) (out = out || {})[id] = 1; if (ids1.flight) for (id in ids1.flight) if (r.bad[id] === 1) (out = out || {})[id] = 1; return out; } catch (e) { return all(); }
  }
  /* K5, before the usual rules: new data for a slow id written by this tab (see the header). May throw the K5 refusal. */
  function ids1Write(store, k, v) {
    var ks = String(k), named = ids1Touch(ks);
    if (st.state !== 'vault' || (!ids1.slowN && !ids1.flight)) return;
    var rows = (store === LS && ks === 'chr6_slots_meta') ? ids1Meta(String(v)) : null;
    if (named || rows) { ids1Stick(named); ids1Stick(rows); ids1Recheck(named ? 'k5-key' : 'k5-meta'); return; }   /* suspended: the caller judges this write by the UNKNOWN rule */
    if (effState() !== 'vault') return;   /* already UNKNOWN: the usual rule refuses every new carrier of every story of the device */
    var old = null; try { old = nGet.call(store, k); } catch (e) {}
    if (store === LS && ks === 'chr6_slots_meta' && old !== null && old === ids1.metaRaw && ids1.cand) {   /* meta already holds every slow id (they were read from this very value): no scan */
      var inMeta = true, q; for (q in ids1.slow) if (ids1.cand[q] !== 1) { inMeta = false; break; } if (inMeta && ids1.flight) for (q in ids1.flight) if (ids1.cand[q] !== 1) { inMeta = false; break; }
      if (inMeta) return;
    }
    var inv = ids1InValue(String(v)); if (!inv) return;
    var had = old === null ? null : ids1InValue(old), fresh = null, id;
    for (id in inv) if (!had || had[id] !== 1) (fresh = fresh || {})[id] = 1;   /* old-value rule: what the key already held is not a new copy */
    if (!fresh) return;
    ids1Stick(fresh); ids1Ask(); st.denied.ls++; ids1.valueDenied++; note('ids1-deny-value', ks.slice(0, 60));
    throw new DOMException('この控えはいま保存できません', 'SecurityError');
  }
  function ids1Reset() { ids1.slow = {}; ids1.slowN = 0; ids1.flight = null; ids1.seen = {}; ids1.fullAt = 0; ids1.own = false; ids1.lightN = 0; ids1.wantFull = false; ids1.hold = false; }   /* another account: nothing answered yet */
  function ids1Sig(ids) { return acctTag(ids.slice().sort().join(',')); }   /* one-way tag of the device's id list */
  /* may this page take over the stored answer pa? An answer of a 15 s probe (it has fullAt) only while its slow part is inside
     5 min + 1 min and the id list is unchanged; then every text-free tombstone counts as slow here until this page's own full answer. */
  function ids1Inherit(pa) {
    if (pa.fullAt === undefined && pa.ids === undefined) return true;   /* an answer of a full probe (the previous format) */
    try {
      if (!IDS1_BUILD || g('v292DfixCGIDS1Off') === '1') return false;
      var now = Date.now(), f = pa.fullAt;
      if (typeof f !== 'number' || !isFinite(f) || !(f > 0) || typeof pa.ids !== 'string' || f > +pa.at || now - f > IDS1_EVERY + IDS1_MARGIN || f > now + AUTH_SKEW) return false;
      if (ids1Sig(localIds()) !== pa.ids) return false;
      var raw = nGet.call(LS, 'chr6_slots_meta'), c = typeof raw === 'string' ? ids1Cand(raw).c : {}, n = 0, k; for (k in c) n++;
      ids1.slow = c; ids1.slowN = n; ids1.fullAt = f; ids1.own = false;
      return true;
    } catch (e) { return false; }
  }
  /* ---- HID1: a hidden, idle page does not probe; shown again it trusts nothing until a new probe is answered (see the header) ---- */
  var HID_ACT = 180000;
  var hid = { skipped: false, gate: false, gateN: 0, actAt: 0, kick: false, skips: 0, resumes: 0 };
  function hidOff() { return !HID1_BUILD || g('v292DfixCGHID1Off') === '1'; }
  function docHidden() { try { return document.hidden === true; } catch (e) { return false; } }
  function hidGated() { return (hid.gate || (hid.skipped && !docHidden())) && !hidOff(); }
  function hidPause() { return !hidOff() && docHidden() && scope.s === 'IN_SCOPE' && st.answeredHere === true && !waiters.length && Date.now() - hid.actAt > HID_ACT && !ids1.hold && !ids1.wantFull; }
  /* the page works on a story (body write, story IDB write, export, authority wait, a refusal): keep / resume probing */
  function hidAct() {
    hid.actAt = Date.now();
    if (!hid.skipped || hid.kick || !docHidden() || hidOff()) return; hid.kick = true;
    setTimeout(function () { hid.kick = false; if (hid.skipped && docHidden()) refresh('hid-activity'); }, 0);   /* shown again meanwhile: the return has probed */
  }
  /* the page is shown again after a skipped tick: no earlier answer is authority; only a probe started from now on clears it */
  function hidResume() { if (!hid.skipped || docHidden()) return; hid.skipped = false; if (hidOff()) return; hid.gate = true; hid.gateN = st.refreshes; hid.resumes++; note('hid1-resume', ''); }
  function hidWake(why) {
    hidResume(); var joined = !!refreshing, p = refresh(why);
    if (joined && hid.gate && p && typeof p.then === 'function') p.then(function () { if (hid.gate && !docHidden()) refresh(why + '-again'); }, function () {});
    return p;
  }
  /* OD (#125-CE OFF_DEVICE_HIDDEN_SCOPE): stories this device knows as hidden but holds no slot/meta for (kill event, or the
     last persisted vault answer) are included in the probe, so the server decides them; leaving them out made the next
     answer drop them (not asked != visible). Ids only, no new store. Kill v292Dvault2ODOff='1'. */
  function odKnownHidden(local) {
    try { if (g('v292Dvault2ODOff') === '1') return []; } catch (e) {}
    var u = {}, out = [];
    (st.hidden || []).forEach(function (x) { if (typeof x === 'string') u[x] = 1; });
    try { var pa = JSON.parse(nGet.call(LS, AUTH_KEY) || 'null'); if (pa && pa.state === 'vault' && Array.isArray(pa.hidden) && (abOff() || (scope.tag && pa.acct === scope.tag))) pa.hidden.forEach(function (x) { if (typeof x === 'string') u[x] = 1; }); if (!abOff() && scope.tag) (abReadPrior(pa)[scope.tag] || []).forEach(function (x) { u[x] = 1; }); } catch (e) {}
    Object.keys(u).forEach(function (x) { if (ID_RE.test(x) && x !== 'default' && local.indexOf(x) < 0) out.push(x); });
    return out;
  }
  var refreshing = null;
  function refresh(why) {
    try { sweepStale(); } catch (e) {}
    if (scope.s !== 'IN_SCOPE') { if (scope.s === 'PENDING' || scope.s === 'SESSION_INVALID') scopeCheck(why); return Promise.resolve(); }   /* r5.3-scope: no probe before acct is confirmed */
    if (refreshing) return refreshing;
    st.refreshes++;
    var ids = localIds(), odAll = [], reqTag = scope.tag, killSeq0 = st.killSeq || 0, myN = st.refreshes;
    try { odAll = odKnownHidden(ids); } catch (e) {}
    var cut = ids1Cut(ids, why), allIds = ids; ids1.flight = cut.map; if (cut.n) ids1.lightN++; else ids1.triedAt = Date.now();   /* IDS1: decided against the FULL list; OD above and the UNKNOWN guard keep the full list */
    refreshing = abRecheck(odAll.length > 0).then(function (ok) {
      if (scope.tag !== reqTag) { try { odAll = odKnownHidden(ids); } catch (e) { odAll = []; } cut = { map: null, n: 0, due: false }; ids1.flight = null; }   // account switched: the previous account's ids are not this account's (IDS1: this probe asks every id)
      reqTag = scope.tag;
      var send = ok ? odAll : [];
      if (cut.n) ids = ids.filter(function (x) { return cut.map[x] !== 1; });   /* IDS1: n === 0 -> the same ids, order and batches as before */
      ids = ids.concat(send.slice(0, 200)); var batches = []; for (var i = 0; i < ids.length; i += 50) batches.push(ids.slice(i, i + 50)); if (!batches.length) batches.push([]);
      return Promise.all(batches.map(probeBatch));
    }).then(function (res) {
      refreshing = null; ids1.flight = null;
      if (!abOff() && scope.tag !== reqTag) { note('ab-late-answer-dropped', why); ids1Miss(cut, myN); return; }
      /* AB6: (1) when the Worker names the principal of the answer (acct), it must be the account this request was made
         for; the client tag alone is never treated as proof. (2) an answer that was in flight while this page received
         a hide (kill event) is stale and is not applied; a fresh refresh follows. */
      if (!abOff() && res.some(function (r) { return r && r.acct != null && acctTag(r.acct) !== reqTag; })) { note('ab-answer-other-principal', why); ids1Miss(cut, myN); return; }
      if (!abOff() && (st.killSeq || 0) !== killSeq0) { note('ab-answer-stale-after-hide', why); ids1Miss(cut, myN); setTimeout(function () { refresh('after-hide'); }, 0); return; }   // AB: an answer for another account never lands
      if (res.some(function (r) { return !r; })) { note('refresh-unanswered', why); ids1Miss(cut, myN); return; }   // keep the deny-list; the TTL decides when authority is lost
      var hasVault = res.some(function (r) { return r.hasVault; });
      var was = st.state, wasHid = st.hidden.slice().sort().join(',');
      if (!hasVault) { st.state = 'novault'; setHidden([]); }
      else {
        st.state = 'vault';
        var vis = {}; res.forEach(function (r) { r.visible.forEach(function (x) { vis[x] = 1; }); });
        setHidden(ids.filter(function (x) { return !vis[x]; }).concat(st.hidden.concat(odAll).filter(function (x) { return ids.indexOf(x) < 0; })));   /* OD: ids beyond the probe cap are kept, never assumed visible */
      }
      st.lastAt = st.answeredAt = Date.now(); note('refresh', why + ':' + st.state + ':' + st.hidden.length);
      st.answeredHere = true;
      /* IDS1: ids this answer did not ask keep their earlier answer ("visible", from a probe since the last full one) */
      var full = cut.n === 0;
      if (full) ids1.seen = {};
      for (var q1 = 0; q1 < ids.length; q1++) ids1.seen[ids[q1]] = 1;
      ids1.slow = cut.map || {}; ids1.slowN = cut.n; ids1.lastCut = cut.n;
      if (full) {
        ids1.fulls++;
        if (!(ids1.hold && myN <= ids1.holdN)) {   /* only a full probe started after the hold lifts it */
          ids1.fullAt = st.answeredAt; ids1.own = true; ids1.lightN = 0; ids1.wantFull = false; ids1.retryN = 0; if (ids1.hold) note('ids1-answered', why); ids1.hold = false;
          if (!ids1Off()) ids1IdbScan();          /* IndexedDB is looked at again for the next 5 min */
        }
      } else {
        ids1.lights++;
        if (st.state === 'vault' && was !== 'vault') ids1Recheck('vault-appeared');   /* answers taken while there was no vault say nothing about it */
        else if (was !== st.state || wasHid !== st.hidden.slice().sort().join(',')) { note('ids1-changed', why); ids1Ask(); }   /* lock / unlock / hide seen on the 15 s side: ask every id now */
      }
      if (hid.gate && myN > hid.gateN) { hid.gate = false; note('hid1-answered', why); }   /* HID1: only a probe started after the return counts */
      try { var rec = { state: st.state, hidden: st.hidden, at: st.answeredAt }; if (scope.tag && !abOff()) { rec.acct = scope.tag; var pr = abPrior(); if (pr) rec.prior = pr; }
        if (!full) { rec.fullAt = ids1.fullAt; rec.ids = ids1Sig(allIds); }   /* IDS1: an answer of a 15 s probe says what its slow ids date from (never moved by a 15 s probe) */ nSet.call(LS, AUTH_KEY, JSON.stringify(rec)); } catch (e) {}
      flushWaiters();
    });
    return refreshing;
  }
  /* ---- r5.3-scope: applicability (server-authoritative principal) ---- */
  /* AB (#125-CG CROSS_ACCOUNT_HIDDEN_ID_QUERY): the persisted answer carries a short one-way tag of the account that got it
     (never the account id). Ids from a persisted answer are sent to the server (OD) only when its tag equals the account
     confirmed on this page; an answer restored at boot that turns out to belong to another (or an untagged) account is
     dropped as authority when the account is confirmed (UNKNOWN until this account answers). Deny-only uses (F1 / GK) are
     unchanged. Kill v292Dvault2ABOff='1'. */
  /* AB: hidden ids learned under another (or an unknown, 'legacy') account are kept per account tag in 'prior': never
     sent while a different account is signed in, used only as deny reasons while UNKNOWN (F1 / GK), and sent again
     (attributed) when that account is the confirmed one, after which its list is merged into the fresh answer. */
  function abReadPrior(pa) { var o = {}; if (pa && pa.prior && typeof pa.prior === 'object' && !Array.isArray(pa.prior)) Object.keys(pa.prior).slice(-4).forEach(function (t) { var l = pa.prior[t]; if (/^[0-9a-f]{16}$|^legacy$/.test(t) && Array.isArray(l)) o[t] = l.filter(function (x) { return typeof x === 'string' && ID_RE.test(x) && x !== 'default'; }).slice(0, 200); }); return o; }
  function abPrior() {
    var prev = null; try { prev = JSON.parse(nGet.call(LS, AUTH_KEY) || 'null'); } catch (e) {}
    var o = abReadPrior(prev);
    if (prev && prev.state === 'vault' && Array.isArray(prev.hidden) && prev.acct !== scope.tag) {
      var t = (typeof prev.acct === 'string' && /^[0-9a-f]{16}$/.test(prev.acct)) ? prev.acct : 'legacy', u = {};
      prev.hidden.concat(o[t] || []).forEach(function (x) { if (typeof x === 'string' && ID_RE.test(x) && x !== 'default') u[x] = 1; });
      delete o[t]; o[t] = Object.keys(u).slice(0, 200);   // most recent account last, its newest ids first
    }
    delete o[scope.tag];
    var ks = Object.keys(o).filter(function (t) { return o[t].length; }); if (!ks.length) return null;
    var r = {}; ks.slice(-4).forEach(function (t) { r[t] = o[t]; }); return r;
  }
  function abPriorAll(pa) { var o = abReadPrior(pa), out = []; Object.keys(o).forEach(function (t) { out = out.concat(o[t]); }); return out; }
  function abOff() { try { return g('v292Dvault2ABOff') === '1'; } catch (e) { return false; } }
  function acctTag(id) { var h1 = 0x811c9dc5, h2 = 0x01000193; id = String(id); for (var i = 0; i < id.length; i++) { var c = id.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619) >>> 0; h2 = Math.imul(h2 ^ c, 2246822519) >>> 0; } return ('0000000' + h1.toString(16)).slice(-8) + ('0000000' + h2.toString(16)).slice(-8); }
  /* AB-R1: before off-device ids are sent, the signed-in account is confirmed again with the existing /api/auth/me
     (only right before a send that carries off-device ids; no new polling). A different account is treated as
     a switch: authority -> UNKNOWN, the previous account's ids stay in the stored answer (later moved to prior, deny-only).
     Unconfirmed (network / 401) -> off-device ids are not sent this round. Resolves true only when it is safe to send. */
  var abLast = { at: 0, ok: false };
  function abRecheck(need) {
    if (!need || abOff()) return Promise.resolve(true);
    /* AB7 (#125-CI): no cache — re-confirmed right before every send that carries off-device ids. */
    var ac = null; try { ac = new AbortController(); setTimeout(function () { try { ac.abort(); } catch (e) {} }, 8000); } catch (e) {}
    return nativeFetch('/api/auth/me', { method: 'GET', credentials: 'same-origin', headers: { 'x-chronicle-csrf': '1' }, signal: ac ? ac.signal : undefined })
      .then(function (r) { return r.ok ? r.json().catch(function () { return null; }) : null; }, function () { return null; })
      .then(function (j) {
        if (!j || !j.ok || !j.accountId) { abLast = { at: 0, ok: false }; note('ab-recheck-unconfirmed', ''); return false; }
        var t = acctTag(j.accountId); scope.acctId = String(j.accountId); scope.me = { acct: String(j.accountId), ent: j.entitlement, status: j.status };
        if (t !== scope.tag) { scope.tag = t; st.state = 'unknown'; st.answeredAt = 0; st.killed = {}; setHidden([]); ids1Reset(); note('ab-account-switched', ''); }
        abLast = { at: Date.now(), ok: true }; return true;
      }, function () { return false; });
  }
  function abConfirm(accountId) {
    try {
      if (!accountId) return; scope.tag = acctTag(accountId); scope.acctId = String(accountId); if (abOff()) return;
      if (st.restored && st.restoredTag === scope.tag && !st.answeredHere && authFresh(st.restored.at)) { st.state = st.restored.state; st.answeredAt = st.restored.at; note('ab-restored-same-account', st.state); }
      st.restored = null;
      if (st.restoredTag !== undefined && st.restoredTag !== scope.tag && !st.answeredHere) { st.state = 'unknown'; st.answeredAt = 0; setHidden(st.hidden.filter(function (x) { return st.killed && st.killed[x]; })); note('ab-restored-other-account', 'dropped'); }
    } catch (e) {}
  }
  function setScope(v, why) {
    if (scope.s === v || scope.s === 'IN_SCOPE') return;   /* IN_SCOPE is latched: never downgrade */
    if (scope.s === 'SESSION_INVALID' && v === 'OUT_OF_SCOPE') return;   /* r5.3b: an invalid acct session never becomes anon on this page */
    scope.s = v; scope.why = why; scope.at = Date.now(); note('scope', v + ':' + why);
    if (v === 'IN_SCOPE') refresh('scope-in');
    else if (v === 'OUT_OF_SCOPE') flushWaiters();
  }
  function scopeCheck(why) {
    if ((scope.s !== 'PENDING' && scope.s !== 'SESSION_INVALID') || scope.inflight) return; scope.inflight = true; scope.checks++;
    var ac = null; try { ac = new AbortController(); setTimeout(function () { try { ac.abort(); } catch (e) {} }, 8000); } catch (e) {}
    nativeFetch('/api/auth/me', { method: 'GET', credentials: 'same-origin', headers: { 'x-chronicle-csrf': '1' }, signal: ac ? ac.signal : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { st: r.status, j: j }; }); }, function () { return { st: 'network', j: null }; })
      .then(function (x) {
        scope.inflight = false; scope.last = x.st;
        if (x.st === 200 && x.j && x.j.ok && x.j.accountId) { scope.me = { acct: String(x.j.accountId), ent: x.j.entitlement, status: x.j.status }; if (scope.s !== 'IN_SCOPE') abConfirm(x.j.accountId); setScope('IN_SCOPE', 'auth-me'); }
        else if (x.st === 401 && x.j && x.j.errorCode === 'NO_SESSION') setScope('OUT_OF_SCOPE', 'auth-me-401-no-session');
        else if (x.st === 401) setScope('SESSION_INVALID', 'auth-me-401-' + String(x.j && x.j.errorCode || 'unknown').slice(0, 24));
        else note('scope-pending', String(x.st) + ':' + why);
      });
  }
  window.addEventListener('chr:account-me', function () { try { var F = window.__v292Dfix893; var m = F && typeof F.serverMe === 'function' ? F.serverMe() : null; if (m && m.accountId) { scope.me = { acct: String(m.accountId), ent: m.entitlement, status: m.status }; if (scope.s !== 'IN_SCOPE') abConfirm(m.accountId); setScope('IN_SCOPE', 'fix893'); } } catch (e) {} });
  var hiddenRe = [];
  function esc(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function setHidden(list) {
    var u = {}; list.forEach(function (x) { if (ID_RE.test(String(x))) u[x] = 1; });
    st.hidden = Object.keys(u);
    for (var e1 = 0; e1 < st.hidden.length; e1++) ids1.ever[st.hidden[e1]] = 1;   /* IDS1: once hidden on this page, always asked */
    hiddenRe = st.hidden.map(function (h) { return { h: h, re: new RegExp('(^|[^A-Za-z0-9])' + esc(h) + '($|[^A-Za-z0-9])') }; });
    allCache = null;   // GK: the UNKNOWN guard set follows hidden-list changes at once
  }
  function effState() { if (scope.s === 'OUT_OF_SCOPE') return 'novault'; if (scope.s === 'SESSION_INVALID') return 'unknown'; if (hidGated()) return 'unknown'; if (ids1Held()) return 'unknown'; return authFresh(st.answeredAt) ? st.state : 'unknown'; }
  /* O-1 (#125-CE): an answer is authority only while 0 - AUTH_SKEW <= age <= AUTH_TTL. A stamp more than AUTH_SKEW in the
     future (clock set back, or a stored stamp ahead of this clock) or a non-numeric stamp is not authority (UNKNOWN);
     AUTH_SKEW = the 5 s already used for the focus-refresh throttle. Kill v292Dvault2O1Off='1'. */
  function authFresh(at) { var age = Date.now() - at; try { if (g('v292Dvault2O1Off') === '1') return age <= AUTH_TTL; } catch (e) {} return age >= -AUTH_SKEW && age <= AUTH_TTL; }
  /* UNKNOWN: every story on this device is treated as possibly hidden (no new copies of any of them) */
  var allCache = null, allAt = 0;
  /* GK (#125-CF OFF_DEVICE_HIDDEN_GENERIC_WRITE): while UNKNOWN, stories this device already knows as hidden (kept in memory
     across the TTL, or in the last persisted vault answer) are guarded like local stories even when no slot/meta of theirs
     is on the device, so a NEW story-bearing key for them is refused (old-value rule unchanged). Used only as a reason to
     deny; an answered refresh that lists the story as visible removes it. Kill v292Dvault2GKOff='1'. */
  function gkKnownHidden() {
    try { if (g('v292Dvault2GKOff') === '1') return []; } catch (e) {}
    var u = {};
    (st.hidden || []).forEach(function (x) { if (typeof x === 'string') u[x] = 1; });
    try { var pa = JSON.parse(nGet.call(LS, AUTH_KEY) || 'null'); if (pa && pa.state === 'vault' && Array.isArray(pa.hidden)) pa.hidden.forEach(function (x) { if (typeof x === 'string') u[x] = 1; }); abPriorAll(pa).forEach(function (x) { u[x] = 1; }); } catch (e) {}
    return Object.keys(u).filter(function (x) { return ID_RE.test(x) && x !== 'default'; });
  }
  function allLocalRe() {
    if (allCache && Date.now() - allAt < 2000) return allCache;
    var ids = localIds(); try { gkKnownHidden().forEach(function (h) { if (ids.indexOf(h) < 0) ids.push(h); }); } catch (e) {}
    allCache = ids.map(function (h) { return { h: h, re: new RegExp('(^|[^A-Za-z0-9])' + esc(h) + '($|[^A-Za-z0-9])') }; }); allAt = Date.now();
    return allCache;
  }
  function guardSet() { return effState() === 'unknown' ? allLocalRe() : hiddenRe; }
  function addHidden(id) { if (id && ID_RE.test(String(id)) && st.hidden.indexOf(id) < 0) { setHidden(st.hidden.concat([id])); note('hidden+', id); } }

  /* ---- classification ---- */
  function keyHidden(k) {
    if (!hiddenRe.length) return null; k = String(k);
    for (var i = 0; i < hiddenRe.length; i++) { var x = hiddenRe[i]; if (x.h === 'default' ? k === 'chr6' : x.re.test(k)) return x.h; }
    return null;
  }
  function bodyOf(h) { return h === 'default' ? g('chr6') : g('chr6_slot_' + h); }
  function inValue(v, x) {
    if (v == null) return false; v = String(v);
    if (x.h !== 'default' && v.indexOf(x.h) >= 0 && x.re.test(v)) return true;
    if (v.length >= 64) { var b = bodyOf(x.h); if (b && (v === b || (b.length >= 64 && v.indexOf(b) >= 0))) return true; }
    return false;
  }
  function valueHidden(v) {
    if (!hiddenRe.length || v == null) return null;
    for (var i = 0; i < hiddenRe.length; i++) if (inValue(v, hiddenRe[i])) return hiddenRe[i].h;
    return null;
  }
  /* every hidden story a (key, value) pair carries: the key names it, or the value is / contains its body or id */
  function carried(k, v, set) {
    var out = []; set = set || hiddenRe;
    for (var i = 0; i < set.length; i++) { var x = set[i]; if ((x.h === 'default' ? String(k) === 'chr6' : x.re.test(String(k))) || inValue(v, x)) out.push(x); }
    return out;
  }

  /* ---- K5 Storage: no NEW key carrying hidden story data ---- */
  /* r2 (_06 Q27/Q29): old-value-aware. A write may carry hidden story X only if the OLD value under the same key
     already carried X (same key naming X with an existing value, or old value containing X's body / id).
     New keys and overwrites that bring X into a key for the first time are dropped. Removals always pass. */
  /* F1 (GPT VAULT_V2_LANEB _32 F1_KNOWN_HIDDEN_AFTER_TTL / #125-BZ COPYGATE_F1 OFFLINE_GO, kill v292Dvault2F1Off='1'):
     the two UNKNOWN-only exceptions below (fix889 markers, fix697 journal) must not open for a story this device
     already knows to be hidden. "Known hidden" = in st.hidden (kept across the TTL downgrade; only an answered refresh
     that lists the story as visible, or a novault answer, removes it) or in the last persisted answer (AUTH_KEY,
     state 'vault') even if that answer is older than the TTL. An unreadable persisted answer counts as known-hidden
     (fail-closed). UNKNOWN is never treated as visible; nothing else in CopyGate changes.
     R-1 (#125-CC): three outcomes for those exact keys while UNKNOWN: DENY_KNOWN_HIDDEN (f1Final true -> setItem
     throws SecurityError itself, so the later generic check, which only knows stories with a local slot/meta, can
     not let it through), ALLOW_EXCEPTION (the unchanged r5.3c/r5.3d checks), NOT_APPLICABLE (generic CopyGate,
     including an overwrite of an already existing key, which the r2 old-value rule keeps deciding). */
  function f1KnownHidden(cur) {
    try { if (g('v292Dvault2F1Off') === '1') return null; } catch (e) {}
    if (st.hidden && st.hidden.indexOf(cur) >= 0) return 'session';
    var raw = null; try { raw = nGet.call(LS, AUTH_KEY); } catch (e) { return 'unreadable'; }
    if (raw == null) return null;
    try { var pa = JSON.parse(raw); if (!pa || typeof pa !== 'object' || Array.isArray(pa) || (pa.state !== 'vault' && pa.state !== 'novault') || !Array.isArray(pa.hidden)) return 'unreadable';
      if ((pa.state === 'vault' && pa.hidden.indexOf(cur) >= 0) || abPriorAll(pa).indexOf(cur) >= 0) return 'persisted'; return null; }
    catch (e) { return 'unreadable'; }
  }
  function f1Deny(cur, which) { var w = f1KnownHidden(cur); if (!w) return false; st.f1Denied = (st.f1Denied || 0) + 1; note('f1-deny-' + which, cur + ':' + w); return true; }
  function f1Final(store, k) {
    try {
      if (store !== LS && store !== SS) return false;
      var cur = curStory(); if (!cur || cur === 'default' || !ID_RE.test(cur)) return false;
      k = String(k);
      var which = (store === LS && k === 'v292Dfix402_f697p_' + cur) ? 'f697p' : (store === SS && (k === 'v889rel:' + cur || k === 'v889relN:' + cur)) ? 'f889' : null;
      if (!which || effState() !== 'unknown') return false;
      var old = null; try { old = nGet.call(store, k); } catch (e) {}
      if (old !== null) return f1KnownHidden(cur) ? 'generic' : false;   // existing key of a known-hidden story: no exception, r2 old-value rule decides
      return f1Deny(cur, which) ? 'deny' : false;
    } catch (e) {}
    return false;
  }
  /* r5.3c: fix889 boot reload markers (exact key, exact serialization, sessionStorage, current document story, UNKNOWN only) */
  var F889_TS = /^[0-9]{10,16}$/, F889_N = /^\{"n":[0-9]{1,3},"at":[0-9]{10,16}\}$/;
  function fix889Marker(store, k, v, set) {
    try {
      if (store !== SS || set === hiddenRe) return false;
      var cur = curStory(); if (!cur || cur === 'default' || !ID_RE.test(cur)) return false;
      k = String(k); v = String(v);
      if (k === 'v889rel:' + cur) return F889_TS.test(v);
      if (k === 'v889relN:' + cur) return F889_N.test(v);
    } catch (e) {}
    return false;
  }
  /* AB8 (2026-10-11, Session A): fix527 mirror of the CURRENT document story (exact key, exact serialization,
     localStorage, UNKNOWN only, not a known-hidden story). AB6 lengthened the boot UNKNOWN window (PENDING), so the
     generic rule refused fix527's mirror write; features.js fix205 then booted the STALE pointer's story into this
     document (wrong story shown / sent / saved under this document's key). The pointer copies no story content.
     kill: localStorage v292Dvault2AB8Off='1'. */
  function activePointer(store, k, v, set) {
    try {
      if (store !== LS || set === hiddenRe || String(k) !== 'chr6_active_slot') return false;
      if (g('v292Dvault2AB8Off') === '1') return false;
      var cur = curStory(); if (!cur || cur === 'default' || !ID_RE.test(cur)) return false;
      if (String(v) !== JSON.stringify(cur)) return false;
      return !f1KnownHidden(cur);
    } catch (e) {}
    return false;
  }
  /* r5.3d: fix697 PREPARED_LOCAL journal (exact key, exact schema, localStorage, current document story, UNKNOWN only) */
  var F697P_KEYS = ['build', 'commitBinding', 'createdAt', 'holdCount', 'intendedCanonicalHash', 'lastConfirmedHash', 'lastConfirmedRev', 'lastVerdict', 'resumeCount', 'state', 'storyId', 'updatedAt', 'v'].join(',');
  var F697P_CB = ['build', 'epoch', 'generation', 'route', 'schema'].join(',');
  function isInt(n, max) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n && n >= 0 && n <= max; }
  function isMs(n) { return isInt(n, 9999999999999) && n >= 1000000000000; }
  var F697P_BUILD = /^[A-Za-z0-9+._-]{1,40}$/, F697P_FP = /^[A-Za-z0-9:._-]{8,160}$/, F697P_H = /^[0-9a-f]{64}$/, F697P_VERDICT = /^[A-Z_]{1,40}$/;
  function fix697Journal(store, k, v, set) {
    try {
      if (store !== LS || set === hiddenRe) return false;
      var cur = curStory(); if (!cur || cur === 'default' || !ID_RE.test(cur)) return false;
      if (String(k) !== 'v292Dfix402_f697p_' + cur) return false;
      v = String(v); if (v.length > 1024) return false;
      var r = JSON.parse(v); if (!r || typeof r !== 'object' || Object.prototype.toString.call(r) === '[object Array]') return false;
      if (Object.keys(r).sort().join(',') !== F697P_KEYS) return false;
      if (r.v !== 3 || r.state !== 'PREPARED_LOCAL' || r.storyId !== cur) return false;
      if (!isInt(r.lastConfirmedRev, 1e9) || typeof r.lastConfirmedHash !== 'string' || !F697P_FP.test(r.lastConfirmedHash)) return false;
      if (typeof r.intendedCanonicalHash !== 'string' || !F697P_H.test(r.intendedCanonicalHash)) return false;
      var cb = r.commitBinding; if (!cb || typeof cb !== 'object' || Object.prototype.toString.call(cb) === '[object Array]') return false;
      if (Object.keys(cb).sort().join(',') !== F697P_CB || cb.route !== 'canonicalCommit2' || cb.schema !== 2) return false;
      if (!isInt(cb.generation, 1e9) || !isInt(cb.epoch, 1e9) || typeof cb.build !== 'string' || !F697P_BUILD.test(cb.build)) return false;
      if (!isInt(r.resumeCount, 999) || !isInt(r.holdCount, 999)) return false;
      if (!(r.lastVerdict === null || (typeof r.lastVerdict === 'string' && F697P_VERDICT.test(r.lastVerdict)))) return false;
      if (!isMs(r.createdAt) || !isMs(r.updatedAt) || typeof r.build !== 'string' || !F697P_BUILD.test(r.build)) return false;
      return true;
    } catch (e) {}
    return false;
  }
  SP.setItem = function (k, v) {
    if ((this === LS || this === SS) && k !== AUTH_KEY) {
      var ks = String(k);
      if (this === LS && (ks === 'chr6' || ks.lastIndexOf('chr6_slot_', 0) === 0)) hidAct();   /* HID1: the page is working on a story */
      ids1Write(this, k, v);   /* IDS1: new data for a slow id -> refused here (a new carrier by value) or authority suspended (judged as UNKNOWN below) */
    }
    var set = (this === LS || this === SS) ? guardSet() : null;
    var f1 = (set && k !== AUTH_KEY) ? f1Final(this, k) : false;
    if (f1 === 'deny') { st.denied.ls++; st.unknownDenied++; note('unknown-f1-deny', String(k).slice(0, 60)); throw new DOMException('この控えはいま保存できません', 'SecurityError'); }
    if (f1 !== 'generic' && set && set.length && k !== AUTH_KEY && fix697Journal(this, k, v, set)) { st.f697pAllowed = (st.f697pAllowed || 0) + 1; note('unknown-f697p-journal', String(k).slice(0, 60)); return nSet.apply(this, arguments); }
    if (f1 !== 'generic' && set && set.length && k !== AUTH_KEY && activePointer(this, k, v, set)) { st.ab8Allowed = (st.ab8Allowed || 0) + 1; note('unknown-ab8-pointer', String(v).slice(0, 40)); return nSet.apply(this, arguments); }
    if (f1 !== 'generic' && set && set.length && k !== AUTH_KEY && fix889Marker(this, k, v, set)) { st.f889Allowed = (st.f889Allowed || 0) + 1; note('unknown-f889-marker', String(k).slice(0, 60)); return nSet.apply(this, arguments); }
    if (set && set.length && k !== AUTH_KEY) {
      var now = carried(k, v, set);
      if (now.length) {
        var old = null; try { old = nGet.call(this, k); } catch (e) {}
        var fresh = now.filter(function (x) { return old === null || !(((x.h === 'default' ? String(k) === 'chr6' : x.re.test(String(k)))) || inValue(old, x)); });
        if (fresh.length) {
          st.denied.ls++; if (set !== hiddenRe) { st.unknownDenied++; hidAct(); } note((set !== hiddenRe ? 'unknown-' : '') + (old === null ? 'ls-deny-new' : 'ls-deny-overwrite'), String(k).slice(0, 60) + ':' + fresh[0].h);
          /* r3: refuse LOUDLY. A silent drop defeats callers' fail-closed backups (fix526 treats a successful setItem
             as "backup taken" and then renames). SecurityError (not QuotaExceededError, which triggers backup GC). */
          throw new DOMException('この控えはいま保存できません', 'SecurityError');
        }
        st.allowedExisting++;
      }
    }
    return nSet.apply(this, arguments);
  };

  /* ---- K6 IndexedDB: story-bearing records only ---- */
  var FIELDS = ['storyId', 'slotId', 'sid', 'story', 'storyKey', 'slot'];
  function recHidden(value, key) {
    if (effState() === 'unknown') {        // any story-bearing record is refused while authority is unknown
      try {
        if (value && typeof value === 'object') for (var j = 0; j < FIELDS.length; j++) { var fv = value[FIELDS[j]]; if (typeof fv === 'string' && fv) return 'UNKNOWN:' + fv; }
        var all = allLocalRe(); var ks = [typeof key === 'string' ? key : null, value && typeof value === 'object' && typeof value.id === 'string' ? value.id : null];
        for (var a = 0; a < all.length; a++) for (var b = 0; b < ks.length; b++) if (ks[b] && all[a].re.test(ks[b])) return 'UNKNOWN:' + all[a].h;
      } catch (e) {}
      return null;
    }
    if (!hiddenRe.length) return null;
    try {
      if (value && typeof value === 'object') for (var i = 0; i < FIELDS.length; i++) { var f = value[FIELDS[i]]; if (typeof f === 'string') { var h = keyHidden(f) || (st.hidden.indexOf(f) >= 0 ? f : null); if (h) return h; } }
      if (typeof key === 'string') { var hk = keyHidden(key); if (hk) return hk; }
      if (value && typeof value === 'object' && typeof value.id === 'string') { var hi = keyHidden(value.id); if (hi) return hi; }
    } catch (e) {}
    return null;
  }
  function deniedRequest(store) {
    var req = new EventTarget(); var err = new DOMException('この記録はいま保存できません', 'ConstraintError');
    Object.defineProperties(req, { result: { value: undefined }, error: { value: err }, source: { value: store }, transaction: { value: store && store.transaction }, readyState: { value: 'done' } });
    req.onsuccess = null; req.onerror = null;
    setTimeout(function () { try { var ev = new Event('error', { cancelable: true }); if (typeof req.onerror === 'function') req.onerror.call(req, ev); req.dispatchEvent(ev); } catch (e) {} }, 0);
    return req;
  }
  ['put', 'add'].forEach(function (m) {
    var orig = IDBObjectStore.prototype[m];
    IDBObjectStore.prototype[m] = function (value, key) {
      try { if (value && typeof value === 'object') for (var a0 = 0; a0 < FIELDS.length; a0++) if (typeof value[FIELDS[a0]] === 'string' && value[FIELDS[a0]]) { hidAct(); break; } } catch (e) {}   /* HID1: story record = the page is working */
      try {   /* IDS1: a story record naming a slow id is new data for it -> authority suspended (this record is then refused as UNKNOWN), every id asked */
        if (ids1.slowN || ids1.flight) { var nm = typeof key === 'string' ? key : ''; if (value && typeof value === 'object') { for (var a1 = 0; a1 < IDS1_IDB_FIELDS.length; a1++) if (typeof value[IDS1_IDB_FIELDS[a1]] === 'string') nm += ' ' + value[IDS1_IDB_FIELDS[a1]]; if (typeof value.id === 'string') nm += ' ' + value.id; }
          var hitR = nm ? ids1Touch(nm) : null; if (hitR && st.state === 'vault') { ids1Stick(hitR); ids1Recheck('k6'); } }
      } catch (e) {}
      var h = recHidden(value, key);
      if (h) {
        st.denied.idb++; note('idb-deny', (this.name || '') + ':' + h);
        var dtx = null; try { dtx = this.transaction; } catch (e) {}
        try { if (dtx) { dtx.abort(); st.denied.idbTxAborted = (st.denied.idbTxAborted || 0) + 1; } } catch (e) { note('idb-abort-failed', String(e && e.name)); }
        return deniedRequest(this);
      }
      return orig.apply(this, arguments);
    };
  });

  /* ---- K7 exports: JSON downloads ---- */
  var NBlob = window.Blob;
  function filterExport(text) {
    hidAct();
    if (effState() === 'unknown') { st.denied.exportRefused++; note('export-refused', 'unknown'); try { refresh('export'); } catch (e) {} throw new Error('いまは書き出せません。少し待ってからもう一度お試しください'); }
    if (!hiddenRe.length) return text;
    var o; try { o = JSON.parse(text); } catch (e) { return text; }
    var map = o && typeof o === 'object' ? (o.ls && typeof o.ls === 'object' ? 'ls' : (o.data && typeof o.data === 'object' ? 'data' : null)) : null;
    if (map) {
      var m = o[map], removed = 0;
      Object.keys(m).forEach(function (k) {
        if (keyHidden(k)) { delete m[k]; removed++; return; }
        var v = m[k]; if (!valueHidden(v)) return;
        /* list-shaped values (e.g. chr6_slots_meta): drop only the hidden rows, keep the visible ones */
        try { var arr = JSON.parse(v); if (Array.isArray(arr)) { var kept = arr.filter(function (r) { return !(r && typeof r === 'object' && (st.hidden.indexOf(String(r.id)) >= 0 || st.hidden.indexOf(String(r.slotId)) >= 0)); }); var nv = JSON.stringify(kept); if (!valueHidden(nv)) { m[k] = nv; removed += arr.length - kept.length; return; } } } catch (e) {}
        delete m[k]; removed++;
      });
      if (removed) {
        st.denied.exportEntries += removed; note('export-filtered', map + ':' + removed);
        if (typeof o.keys === 'number') o.keys = Object.keys(m).length;
        if (typeof o.count === 'number') o.count = Object.keys(m).length;
        return JSON.stringify(o);
      }
      return text;
    }
    if (valueHidden(text)) { st.denied.exportRefused++; note('export-refused', 'story'); throw new Error('いまは書き出せません'); }
    return text;
  }
  function CBlob(parts, opts) {
    try {
      if (Array.isArray(parts) && parts.length === 1 && typeof parts[0] === 'string' && opts && /json/i.test(String(opts.type || '')) && parts[0].length > 2) parts = [filterExport(parts[0])];
    } catch (e) { if (e && /書き出せません/.test(e.message)) throw e; }
    return Reflect.construct(NBlob, [parts, opts], new.target || CBlob);
  }
  CBlob.prototype = NBlob.prototype;
  try { Object.setPrototypeOf(CBlob, NBlob); } catch (e) {}
  window.Blob = CBlob;

  /* ---- refresh schedule ---- */
  window.addEventListener('chr:vault2-blocked', function (ev) {
    try { var d = ev && ev.detail; if (d && d.storyId) { addHidden(d.storyId); st.killed = st.killed || {}; st.killed[String(d.storyId)] = 1; st.killSeq = (st.killSeq || 0) + 1; } } catch (e) {}
    refresh('kill');
  });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') hidWake('visible'); });
  window.addEventListener('focus', function () { if (hid.skipped && !docHidden()) hidWake('focus'); else if (Date.now() - st.lastAt > 5000) refresh('focus'); });
  window.addEventListener('pageshow', function () { if (hid.skipped && !docHidden()) hidWake('pageshow'); });   /* HID1: shown again without a visibilitychange */
  /* IDS1: another tab changed a key naming an id / a meta row (or cleared the storage): checked again; new data for a slow id suspends authority */
  window.addEventListener('storage', function (ev) {
    try {
      if (!ev || ev.key == null) { ids1.ok = null; return; }
      var k = String(ev.key), hit = ids1Touch(k); if (ev.newValue === null) hit = null;   /* a removal is not new data */
      if (!hit && k === 'chr6_slots_meta' && ev.newValue !== null && (ev.storageArea == null || ev.storageArea === LS)) hit = ids1Meta(typeof ev.newValue === 'string' ? ev.newValue : nGet.call(LS, k));
      if (hit && st.state === 'vault') { ids1Stick(hit); ids1Recheck('storage'); }
    } catch (e) {}
  });
  /* last answer from this device (any tab) is reused only while it is inside the TTL */
  try { var pa = JSON.parse(g(AUTH_KEY) || 'null'); if (pa && (pa.state === 'vault' || pa.state === 'novault') && authFresh(+pa.at || 0) && ids1Inherit(pa)) { st.restoredTag = typeof pa.acct === 'string' ? pa.acct : null; if (abOff()) { st.state = pa.state; st.answeredAt = +pa.at; } else st.restored = { state: pa.state, at: +pa.at }; setHidden(Array.isArray(pa.hidden) ? pa.hidden : []); note('auth-restored', pa.state); } } catch (e) {}
  (function tick() {
    if (hidPause()) { hid.skipped = true; hid.skips++; }   /* HID1: hidden and idle -> no probe this tick */
    else if (hid.skipped && !docHidden()) hidWake('tick');
    else refresh('tick');
    setTimeout(tick, TICK);
  })();

  /* ---- r5: authority wait (story + epoch bound). Consumers: persistent producers that must not write while UNKNOWN ---- */
  function curStory() {
    try {
      var k = window.__chronicleDocumentStoryKey;
      if (typeof k === 'string') { if (k === 'chr6') return 'default'; if (k.indexOf('chr6_slot_') === 0) return k.slice(10); }
      var q = new URL(location.href).searchParams.get('story');
      if (q && ID_RE.test(q)) return q;
    } catch (e) {}
    return null;
  }
  function isStale(w) {
    if (curStory() !== w.doc) return true;   /* the document this wait was made for is no longer open */
    var we = window.__chrEpoch; if (typeof we !== 'number' || we !== w.ep) return true;
    var le = +(g('chr6_epoch') || 0); if (le > w.ep) return true;   /* another tab reset this device's game */
    return false;
  }
  function verdictFor(sid) { var e = effState(); if (e === 'unknown') return null; if (e === 'novault') return 'novault'; return st.hidden.indexOf(sid) >= 0 ? 'hidden' : 'visible'; }
  function settle(w) {
    if (isStale(w)) { note('authority-stale', w.sid); w.resolve({ effective: 'stale', reason: 'STALE_AUTHORITY_WAIT', storyId: w.sid, epoch: w.ep, answeredAt: st.answeredAt }); return; }
    var v = verdictFor(w.sid);
    if (v === null) { waiters.push(w); return; }   /* authority lapsed again before settling: keep waiting */
    note('authority-resolved', w.sid + ':' + v);
    w.resolve({ effective: v, storyId: w.sid, epoch: w.ep, answeredAt: st.answeredAt });
  }
  function sweepStale() {   /* runs on every refresh attempt, answered or not */
    if (!waiters.length) return; var keep = [];
    waiters.forEach(function (w) { if (isStale(w)) { note('authority-stale-swept', w.sid); w.resolve({ effective: 'stale', reason: 'STALE_AUTHORITY_WAIT', storyId: w.sid, epoch: w.ep, answeredAt: st.answeredAt }); } else keep.push(w); });
    waiters = keep;
  }
  function flushWaiters() { if (!waiters.length || effState() === 'unknown') return; var list = waiters; waiters = []; list.forEach(settle); }
  function whenAuthority(storyId, epoch) {
    return new Promise(function (resolve) {
      var w = { sid: String(storyId), doc: curStory(), ep: (typeof epoch === 'number') ? epoch : NaN, resolve: resolve, at: Date.now() };
      if (!ID_RE.test(w.sid) || !isFinite(w.ep)) { resolve({ effective: 'stale', reason: 'BAD_ARGS', storyId: w.sid, epoch: epoch, answeredAt: 0 }); return; }
      if (w.sid !== w.doc) { note('authority-bad-context', w.sid); resolve({ effective: 'stale', reason: 'BAD_CONTEXT', storyId: w.sid, epoch: w.ep, answeredAt: 0 }); return; }
      hidAct();
      if (effState() !== 'unknown') { Promise.resolve().then(function () { settle(w); }); return; }
      waiters.push(w); note('authority-wait', w.sid);
    });
  }

  window.__v292Dvault2CopyGate = {
    status: function () { return { mode: V2_CLIENT_MODE, f1Denied: st.f1Denied || 0, f889Allowed: st.f889Allowed || 0, f697pAllowed: st.f697pAllowed || 0, scope: scope.s, scopeWhy: scope.why, scopeChecks: scope.checks, scopeLast: scope.last, state: st.state, effective: effState(), answeredAt: st.answeredAt, unknownDenied: st.unknownDenied, hidden: st.hidden.slice(), lastAt: st.lastAt, refreshes: st.refreshes, denied: JSON.parse(JSON.stringify(st.denied)), allowedExisting: st.allowedExisting, log: st.log.slice(-40),
      /* answeredAt = the last answer about the state and the ids asked every 15 s; fullAt = the answer the slow ids (ids1.slow of them) date from */
      fullAt: ids1.slowN ? ids1.fullAt : st.answeredAt,
      ids1: { on: !ids1Off(), owner: ids1Owner(), slow: ids1.slowN, lastCut: ids1.lastCut, fullAt: ids1.fullAt, own: ids1.own, sinceFull: ids1.lightN, fulls: ids1.fulls, lights: ids1.lights, hold: ids1.hold, holds: ids1.holds, wantFull: ids1.wantFull,
        valueDenied: ids1.valueDenied, retries: ids1.retries, stuck: (function () { var n = 0; for (var k in ids1.stick) n++; return n; })(), keyPasses: ids1.passes,
        idb: { state: ids1.idb.state, why: ids1.idb.why, at: ids1.idb.at, scans: ids1.idb.scans, ids: (function () { var n = 0; for (var k in ids1.idb.ids) n++; return n; })() } },
      hid1: { on: !hidOff(), hidden: docHidden(), paused: hid.skipped, gated: hidGated(), skips: hid.skips, resumes: hid.resumes, actAt: hid.actAt } }; },
    refresh: refresh,
    whenAuthority: whenAuthority,
    pendingAuthorityWaits: function () { return waiters.length; }
  };
})();
