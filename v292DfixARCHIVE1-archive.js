/*
 * v292DfixARCHIVE1-archive.js — 端末だけの控えを IndexedDB へ移す（IndexedDB 移行の第 1 段・GPT #127-ZE GO・2026-12-02）
 *
 * 目的: iPhone の localStorage（約 5MB）の空きを増やす。Owner の iPhone の内訳（CENSUS1）では、端末だけの控え
 *   （上書き前の控え chr6_bk_guard_／saveto_ と、開いていない物語の世代 __gen_chr6_slot_）が数えた分の 67%。
 *   これらは遊ぶたびには読まない（戻しはコンソールの手作業だけ）ので、IndexedDB（容量が大きい）へ移す。
 *
 * 移すもの（これだけ）:
 *   - chr6_bk_guard_chr6_slot_<id>_<ts> / chr6_bk_saveto_chr6_slot_<id>_<ts>（fix490。作られて 10 分以上）
 *   - __gen_chr6_slot_<id>（fix228。いちばん新しい世代が 10 分以上前）
 *   物語の分からない控え（chr6_bk_cloudsync_* など）・物語の本体・同期の印・目録・側のキーは動かさない。
 * 移してよい物語（STORE1b archiveCheck・値は読まない）: Vault で隠していない・判定待ちでない・いまのアカウントのもの・
 *   生きた行がちょうど 1 行・開いていない・10 分以内に開いていない・同期の印が CLEAN・送信中や計画中でない。
 * 移し方（HOME だけ・ひまなとき・1 回の HOME で最大 AR_MAX 件・1 件ずつ）:
 *   値を読む → IndexedDB に書く（世代は前に移した分と合わせて新しい 3 つ＝fix228 と同じ数）→ 読み戻して sha256 と中身を照合
 *   → 原本が読んだ時のまま → fix562 archive1Arm（proof）→ deletePolicy('archive-move') → fix569 tryDeleteExact（長さと fnv）で原本を消す。
 *   どこで止まっても原本は消えない（IndexedDB に書けない・照合が違う・原本が変わった → 何も消さない）。
 * 控えの数: 上書き前の控えは物語と種類ごとに localStorage と合わせて新しい 2 つ（fix490 の trimBackups と同じ）を超えた古い分を IndexedDB から外す。
 * 削除した物語: 一覧で削除の印（deletedAt）が 24 時間より前で、本体が端末に無い物語の記録は IndexedDB から外す（「消した＝消えた」）。
 * 読む側: get(key)（今のアカウント・Vault の判定を通ったときだけ）・restoreToLocal(key)（コンソール用・localStorage に無いときだけ書き戻す）。
 * 観測: status()（件数・字数・最後の結果。id は出さない）。
 *
 * 誰に効くか: 試験の鍵 v292DfixARCHIVE1On='1'、または AR_OWNER_GO（owner のアカウント）・AR_ALL（全アカウント）。既定は鍵のときだけ。
 * kill: v292DfixARCHIVE1Off='1'（移すのを止める。読む側 get は残る）/ v292DfixSTORE1Off='1'。
 * iOS が IndexedDB を消すことがある（GPT #127-ZE (b) 許容）: 中身は端末だけの過去の控えで、物語の正本はクラウドにある。
 */
(function (root) {
  'use strict';
  if (!root || root.__v292DfixARCHIVE1) return;
  var VERSION = 'ARCHIVE1-r2c', DBN = 'chronicle-archive1', IDX = 'idx', VAL = 'val', ON = 'v292DfixARCHIVE1On', OFF = 'v292DfixARCHIVE1Off';
  var AR_OWNER_GO = false, AR_ALL = false;   /* 段階: 鍵 → owner → 全員（GPT #127-ZE (c)）。★r2c（2026-12-02 23:10・GPT #127-ZG G3）: 端末だけの控えは唯一の戻し点なので新しく移すのは HOLD＝Owner のアカウントでも OFF に戻した（移した分は IndexedDB に残し、整理・削除もしない＝この回は動かない）。読む側（get・restoreToLocal）は残す。再開は CLOUDHIST1（戻し点をクラウドへ）の後 */
  var AGE_MS = 10 * 60 * 1000, AR_MAX = 6, GAP_MS = 1200, DELAY_MS = 60000, RETRY_MS = 15000, TRIES = 6, BK_KEEP = 2, GEN_KEEP = 3,
      DEL_GRACE_MS = 24 * 3600 * 1000, IDB_TIMEOUT_MS = 8000;
  var LASTK = 'v292DfixARCHIVE1Last';
  var BK_RE = /^chr6_bk_(guard|saveto)_chr6_slot_([0-9a-z]+)_(\d{10,16})$/, GEN_RE = /^__gen_chr6_slot_([0-9a-z]+)$/, ID_RE = /^s[0-9a-z]{8,10}$/;
  var st = { version: VERSION, on: false, why: null, runs: 0, moved: 0, movedChars: 0, pruned: 0, removedDeleted: 0, skipped: {}, last: null, idb: null, count: null, chars: null, otherAcct: null, busy: false };

  function lsg(k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } }
  function bump(o, k) { o[k] = (o[k] || 0) + 1; }
  function me() { try { var A = root.__v292Dfix893; return (A && typeof A.serverMe === 'function') ? A.serverMe() : null; } catch (e) { return null; } }
  function acct() { var m = me(); return (m && m.accountId != null && String(m.accountId) !== '' && m.status === 'active') ? String(m.accountId) : null; }
  function killed() { return lsg(OFF) === '1' || lsg('v292DfixSTORE1Off') === '1'; }
  /* 移す処理が効くか: { on, why } */
  function who() {
    if (killed()) return { on: false, why: 'kill' };
    var m = me(); if (!m || m.accountId == null || m.status !== 'active') return { on: false, why: 'no-account' };
    if (lsg(ON) === '1') return { on: true, why: 'key' };
    if (AR_ALL === true) return { on: true, why: 'all' };
    if (AR_OWNER_GO === true && m.entitlement === 'owner') return { on: true, why: 'owner' };
    return { on: false, why: 'not-enabled' };
  }

  /* ---- IndexedDB（失敗・時間切れはすべて null / false＝何もしない） ---- */
  var dbP = null;
  function timed(p, ms) { return new Promise(function (res) { var done = false, t = root.setTimeout(function () { if (!done) { done = true; res(null); } }, ms); p.then(function (v) { if (!done) { done = true; root.clearTimeout(t); res(v); } }, function () { if (!done) { done = true; root.clearTimeout(t); res(null); } }); }); }
  function openDb() {
    if (dbP) return dbP;
    dbP = timed(new Promise(function (res, rej) {
      var idb = null; try { idb = root.indexedDB; } catch (e) { idb = null; }
      if (!idb || typeof idb.open !== 'function') { rej(new Error('no-idb')); return; }
      var rq; try { rq = idb.open(DBN, 1); } catch (e2) { rej(e2); return; }
      rq.onupgradeneeded = function () { try { var db = rq.result; if (!db.objectStoreNames.contains(IDX)) db.createObjectStore(IDX, { keyPath: 'key' }); if (!db.objectStoreNames.contains(VAL)) db.createObjectStore(VAL, { keyPath: 'key' }); } catch (e3) {} };
      rq.onsuccess = function () { var db = rq.result; try { db.onversionchange = function () { try { db.close(); } catch (e4) {} dbP = null; }; } catch (e5) {} res(db); };
      rq.onerror = function () { rej(rq.error || new Error('open-failed')); };
      rq.onblocked = function () { rej(new Error('blocked')); };
    }), IDB_TIMEOUT_MS).then(function (db) { st.idb = db ? 'ok' : 'unavailable'; if (!db) dbP = null; return db; });
    return dbP;
  }
  /* ★r2（独立レビュー M2）: 記録は 2 つの store に分ける。idx＝{ key, storyId, acct, kind, chars, sha256, movedAt, v }（中身なし）／ val＝{ key, storyId, value }。
     数える・整理する・一覧は idx だけを読む。中身（val）は get()（今のアカウント・Vault の判定の後）と、移す直前・直後の読み戻しだけが読む。
     ★r2（M6）: 書き込みは durability 'strict'（使えない環境では指定なし）。 */
  function tx(stores, mode, fn) {   /* fn(t, box) で box.v に返したい値を入れる。トランザクションの完了まで待つ */
    return openDb().then(function (db) {
      if (!db) return { ok: false };
      return timed(new Promise(function (res, rej) {
        var t, box = {};
        try { try { t = mode === 'readwrite' ? db.transaction(stores, mode, { durability: 'strict' }) : db.transaction(stores, mode); } catch (eD) { t = db.transaction(stores, mode); }
          fn(t, box); } catch (e) { rej(e); return; }
        t.oncomplete = function () { res({ ok: true, v: box.v }); };
        t.onerror = function () { rej(t.error || new Error('tx-error')); };
        t.onabort = function () { rej(t.error || new Error('tx-abort')); };
      }), IDB_TIMEOUT_MS).then(function (r) { return r || { ok: false }; });
    });
  }
  /* 中身を含めて 1 件 → { idx, value } / 無い → null / 読めない → undefined */
  function idbGet(k) { return tx([IDX, VAL], 'readonly', function (t, box) { var a = {}; box.v = a;
      t.objectStore(IDX).get(k).onsuccess = function (e) { a.idx = e.target.result || null; };
      t.objectStore(VAL).get(k).onsuccess = function (e) { a.val = e.target.result || null; }; })
    .then(function (r) { if (!r.ok) return undefined; var a = r.v || {}; if (!a.idx || !a.val || typeof a.val.value !== 'string') return null; return { idx: a.idx, value: a.val.value }; }); }
  function idbIdxAll() { return tx([IDX], 'readonly', function (t, box) { var rq = t.objectStore(IDX).getAll(); rq.onsuccess = function () { box.v = rq.result; }; }).then(function (r) { return r.ok && Array.isArray(r.v) ? r.v : null; }); }
  function idbPut(ix, value) { return tx([IDX, VAL], 'readwrite', function (t) { t.objectStore(VAL).put({ key: ix.key, storyId: ix.storyId, value: value }); t.objectStore(IDX).put(ix); }).then(function (r) { return !!r.ok; }); }
  function idbDel(k) { return tx([IDX, VAL], 'readwrite', function (t) { t.objectStore(VAL).delete(k); t.objectStore(IDX).delete(k); }).then(function (r) { return !!r.ok; }); }

  function sha256(str) {
    try {
      var C = root.crypto && root.crypto.subtle; if (!C || typeof root.TextEncoder !== 'function') return Promise.resolve(null);
      return C.digest('SHA-256', new root.TextEncoder().encode(str)).then(function (b) { var a = new Uint8Array(b), h = ''; for (var i = 0; i < a.length; i++) h += (a[i] < 16 ? '0' : '') + a[i].toString(16); return h; }, function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }

  /* ---- 世代（fix228 の形 [{t, turns, data}]）の合わせ方: 同じ t・turns・data は 1 つ。新しい順に GEN_KEEP まで ---- */
  function genParse(s) { var a = null; try { a = JSON.parse(s); } catch (e) { a = null; } if (!Array.isArray(a)) return null;
    for (var i = 0; i < a.length; i++) { var g = a[i]; if (!g || typeof g !== 'object' || typeof g.t !== 'number' || typeof g.data !== 'string') return null; } return a; }
  /* ★r2（独立レビュー M3）: localStorage の世代は全部残す（fix228 が 3 つまでにしている）。残りの枠だけ、IndexedDB の世代のうち同じでないものを
     新しい順に足す。2 つの場所の時刻を比べて localStorage の世代を落とすことはしない（端末の時計が戻っても新しい控えを失わない）。 */
  function genSame(a, b) { return a.t === b.t && a.turns === b.turns && a.data === b.data; }
  function genMerge(oldA, newA) {
    var out = (newA || []).slice(), rest = (oldA || []).filter(function (g) { return !out.some(function (x) { return genSame(x, g); }); });
    rest.sort(function (a, b) { return b.t - a.t; });
    for (var i = 0; i < rest.length && out.length < GEN_KEEP; i++) out.push(rest[i]);
    return out;
  }
  /* 原本の世代が、書いた値の先頭に同じ順番で全部ある */
  function genCovered(raw, kept) {
    if (!raw || !kept || kept.length < raw.length) return false;
    for (var i = 0; i < raw.length; i++) if (!genSame(raw[i], kept[i])) return false;
    return true;
  }

  /* ---- 候補（キーの名前だけ） ---- */
  function lsKeys() { var out = []; try { var L = root.localStorage; for (var i = 0; i < L.length; i++) { var k = L.key(i); if (k) out.push(k); } } catch (e) {} return out; }
  function shapeOf(k) {
    var m = BK_RE.exec(k); if (m && ID_RE.test(m[2])) return { key: k, sid: m[2], kind: 'bk', pre: m[1], ts: +m[3] };
    m = GEN_RE.exec(k); if (m && ID_RE.test(m[1])) return { key: k, sid: m[1], kind: 'gen' };
    return null;
  }

  function gates() {
    var S = root.__v292DfixSTORE1b, I = root.__v292Dfix562, G = root.__v292Dfix569;
    if (!S || typeof S.archiveCheck !== 'function' || typeof S.archiveIdle !== 'function' || typeof S.archiveVault !== 'function') return null;
    if (!I || typeof I.archive1Arm !== 'function' || typeof I.archive1Disarm !== 'function' || typeof I.deletePolicy !== 'function' || typeof I._a1Fnv !== 'function') return null;
    if (!G || typeof G.tryDeleteExact !== 'function') return null;
    if (lsg('v292DfixP0BOff') === '1') return null;   /* ★r2（L8）: P0B を止めた端末では fix569 が全部の控えを読む古い道になるので、移さない */
    return { S: S, I: I, G: G };
  }

  /* ★r2（独立レビュー M1）: その物語を別のタブが開いている（物語画面の Web Lock 'chronicle:story-open:<id>' を持っている・待っている）なら移さない */
  function openElsewhere(sid) {
    try { var L = root.navigator && root.navigator.locks; if (!L || typeof L.query !== 'function') return Promise.resolve('locks-unavailable');
      return L.query().then(function (q) { var nm = 'chronicle:story-open:' + sid, a = [].concat((q && q.held) || [], (q && q.pending) || []);
        for (var i = 0; i < a.length; i++) if (a[i] && a[i].name === nm) return 'open-elsewhere'; return null; }, function () { return 'locks-query-failed'; });
    } catch (e) { return Promise.resolve('locks-query-failed'); }
  }
  /* 1 件移す → Promise<{ code, chars }>。★r2（M5）: 1 件ごとに、値を読む前にアカウント・Vault・ほかのタブを確かめ直す */
  function moveOne(c, a, X) {
    if (acct() !== a) return Promise.resolve({ code: 'account-changed' });
    return X.S.archiveVault(c.sid).then(function (vw) {
      if (vw) return { code: 'vault-' + vw };
      return openElsewhere(c.sid).then(function (ow) { if (ow) return { code: ow }; return moveOne2(c, a, X); });
    }, function () { return { code: 'vault-threw' }; });
  }
  function moveOne2(c, a, X) {
    var raw = lsg(c.key); if (raw == null) return Promise.resolve({ code: 'gone' });
    var p0 = c.kind === 'gen' ? idbGet(c.key) : Promise.resolve(null);
    return p0.then(function (old) {
      if (old === undefined) return { code: 'idb-read-failed' };
      var val = raw;
      if (c.kind === 'gen') {
        var ra = genParse(raw); if (!ra || !ra.length) return { code: 'gen-unreadable' };
        var newest = 0; for (var i = 0; i < ra.length; i++) newest = Math.max(newest, ra[i].t);
        if (!(Date.now() - newest >= AGE_MS)) return { code: 'gen-recent' };
        var oa = null;
        if (old) { if (old.idx.acct !== a || old.idx.storyId !== c.sid) return { code: 'idb-record-foreign' }; oa = genParse(old.value); if (!oa) return { code: 'idb-record-unreadable' }; }
        var kept = genMerge(oa, ra); if (!genCovered(ra, kept)) return { code: 'gen-merge-mismatch' };
        val = JSON.stringify(kept);
      }
      return Promise.all([sha256(raw), sha256(val)]).then(function (hs) {
        if (!hs[0] || !hs[1]) return { code: 'no-sha256' };
        var ix = { key: c.key, sha256: hs[1], chars: val.length, storyId: c.sid, acct: a, kind: c.kind, movedAt: Date.now(), v: 2 };
        return idbPut(ix, val).then(function (ok) {
          if (!ok) return { code: 'idb-write-failed' };
          return idbGet(c.key).then(function (rb) {
            if (!rb || rb.value !== val || rb.idx.acct !== a || rb.idx.storyId !== c.sid || rb.idx.sha256 !== hs[1]) return { code: 'readback-mismatch' };
            return sha256(rb.value).then(function (h2) {
              if (h2 !== hs[1]) return { code: 'readback-mismatch' };
              if (c.kind === 'gen' && !genCovered(genParse(raw), genParse(rb.value))) return { code: 'readback-mismatch' };
              var cur = lsg(c.key); if (cur !== raw) return { code: cur == null ? 'gone' : 'changed' };   /* 原本が読んだ時のまま */
              if (!X.S.archiveIdle() || acct() !== a) return { code: 'not-idle' };
              var fnv = X.I._a1Fnv(raw), armed = null, out = null;
              try {
                armed = X.I.archive1Arm({ v: 1, kind: 'ARCHIVE1', storyId: c.sid, key: c.key, bytes: raw.length, fnv: fnv, sha256: hs[0], idbSha256: h2, idbVerified: true, accountId: a, armedAt: Date.now() });
                if (!armed) return { code: 'arm-refused' };
                var pol = null; try { pol = X.I.deletePolicy({ key: c.key, value: raw, intent: 'archive-move', archive1Proof: armed }); } catch (eP) { pol = null; }
                if (!pol || pol.allow !== true) { out = { code: 'policy-' + String(pol && (pol.archiveWhy || pol.code) || 'threw') }; return out; }
                var rr = null; try { rr = X.G.tryDeleteExact({ key: c.key, expectedBytes: raw.length, expectedHash: fnv, intent: 'archive-move', path: 'ARCHIVE1', reason: 'archive-move ' + c.kind }); } catch (eG) { rr = null; }
                out = (rr && rr.deleted === true) ? { code: 'moved', chars: c.key.length + raw.length } : { code: 'gate-' + String(rr && rr.code || 'threw') };
                return out;
              } finally { try { X.I.archive1Disarm(); } catch (eD) {} }
            });
          });
        });
      });
    }, function () { return { code: 'threw' }; });
  }

  /* 上書き前の控え: 物語と種類ごとに localStorage と IndexedDB を合わせて新しい BK_KEEP を超えた古い分を IndexedDB から外す */
  function pruneBk(recs, a) {
    var groups = {}, ls = lsKeys(), i, dels = [];
    function add(sid, pre, ts, rec) { var g = sid + '|' + pre; (groups[g] = groups[g] || []).push({ ts: ts, rec: rec }); }
    for (i = 0; i < recs.length; i++) { var r = recs[i]; if (!r || r.acct !== a || r.kind !== 'bk') continue; var s = shapeOf(String(r.key)); if (s && s.kind === 'bk' && s.sid === r.storyId) add(s.sid, s.pre, s.ts, r); }
    for (i = 0; i < ls.length; i++) { var s2 = shapeOf(ls[i]); if (s2 && s2.kind === 'bk' && groups[s2.sid + '|' + s2.pre]) add(s2.sid, s2.pre, s2.ts, null); }
    for (var g in groups) { if (!Object.prototype.hasOwnProperty.call(groups, g)) continue; var arr = groups[g].sort(function (x, y) { return y.ts - x.ts; });
      for (i = BK_KEEP; i < arr.length; i++) if (arr[i].rec) dels.push(arr[i].rec.key); }
    return dels.reduce(function (p, k) { return p.then(function (n) { return idbDel(k).then(function (ok) { return n + (ok ? 1 : 0); }); }); }, Promise.resolve(0));
  }
  /* 削除した物語（削除の印が 24 時間より前・本体が端末に無い・生きた行が無い）の記録を外す。一覧が読めなければ何もしない */
  function tOf(v) { if (typeof v === 'number' && isFinite(v)) return v; var t = Date.parse(String(v || '')); return isFinite(t) ? t : 0; }
  function pruneDeleted(recs, a) {
    var meta = null; try { meta = JSON.parse(lsg('chr6_slots_meta') || 'null'); } catch (e) { meta = null; } if (!Array.isArray(meta)) return Promise.resolve(0);
    var live = {}, delAt = {}, i;
    for (i = 0; i < meta.length; i++) { var e = meta[i]; if (!e || e.id == null) continue; var id = String(e.id);
      if (e.deleted === true || e.deletedAt != null || e.deleteOpId != null || e.serverTombstone != null) { var t = tOf(e.deletedAt); if (t && e.serverTombstone != null) delAt[id] = Math.max(delAt[id] || 0, t); else delAt[id] = -1; }   /* ★r2（L4）: サーバーで確定した削除（serverTombstone）だけ */
      else live[id] = 1; }
    var dels = [];
    for (i = 0; i < recs.length; i++) { var r = recs[i]; if (!r || r.acct !== a) continue; var sid = String(r.storyId || '');
      if (live[sid] || !(delAt[sid] > 0) || !(Date.now() - delAt[sid] >= DEL_GRACE_MS) || lsg('chr6_slot_' + sid) != null) continue;
      if (lsg('v292Dfix945_rescue_' + sid) != null || String(lsg('v292Dfix587_pending') || '').indexOf(sid) >= 0 || String(lsg('v292Dfix587_blocked') || '').indexOf(sid) >= 0) continue;   /* 削除の途中・救出中は外さない */
      dels.push(r.key); }
    return dels.reduce(function (p, k) { return p.then(function (n) { return idbDel(k).then(function (ok) { return n + (ok ? 1 : 0); }); }); }, Promise.resolve(0));
  }
  function summarize(recs, a) { var n = 0, ch = 0, other = 0; for (var i = 0; i < (recs || []).length; i++) { var r = recs[i]; if (!r) continue; if (r.acct === a) { n++; ch += String(r.key).length + (+r.chars || 0); } else other++; } st.count = n; st.chars = ch; st.otherAcct = other; }

  /* 1 回分（HOME で 1 回）→ Promise<{ code, moved, chars, skipped }> */
  function runOnce(opt) {
    opt = opt || {};
    var w = who(); st.on = w.on; st.why = w.why;
    if (!w.on) return Promise.resolve({ code: 'off', why: w.why });
    if (st.busy) return Promise.resolve({ code: 'busy' });
    var X = gates(); if (!X) return Promise.resolve({ code: 'not-ready' });
    var a = acct(); if (!a) return Promise.resolve({ code: 'no-account' });
    if (!opt.force && !X.S.archiveIdle()) return Promise.resolve({ code: 'not-idle' });
    st.busy = true; st.runs++;
    var res = { code: 'done', moved: 0, chars: 0, skipped: {}, pruned: 0, removedDeleted: 0 };
    var cands = [], sids = {}, ks = lsKeys(), now = Date.now(), i;
    for (i = 0; i < ks.length; i++) { var c = shapeOf(ks[i]); if (!c) continue; if (c.kind === 'bk' && !(now - c.ts >= AGE_MS)) { bump(res.skipped, 'bk-recent'); continue; } cands.push(c); sids[c.sid] = 1; }
    var ids = Object.keys(sids);
    return openDb().then(function (db) {
      if (!db) { res.code = 'idb-unavailable'; return res; }
      return X.S.archiveCheck(ids).then(function (ok) {
        var pass = []; for (var j = 0; j < cands.length; j++) { var why = ok[cands[j].sid]; if (why === undefined) why = 'unchecked'; if (why) { bump(res.skipped, String(why)); continue; } pass.push(cands[j]); }
        pass.forEach(function (p) { var v = lsg(p.key); p.len = v == null ? 0 : v.length; });   /* 確かめた物語の控えだけ大きさを見る */
        pass.sort(function (x, y) { return y.len - x.len; });
        var max = Math.max(1, Math.min(opt.max || AR_MAX, AR_MAX));
        var step = function (k) {
          if (k >= pass.length || res.moved >= max) return Promise.resolve();
          if (k > 0 && !opt.force && !X.S.archiveIdle()) { res.code = 'stopped-not-idle'; return Promise.resolve(); }
          return moveOne(pass[k], a, X).then(function (r) {
            if (r.code === 'moved') { res.moved++; res.chars += r.chars || 0; } else bump(res.skipped, r.code);
            if (r.code === 'idb-write-failed' || r.code === 'no-sha256') { res.code = r.code; return; }   /* 書けない端末ではそれ以上試さない */
            return new Promise(function (z) { root.setTimeout(z, opt.gapMs != null ? opt.gapMs : GAP_MS); }).then(function () { return step(k + 1); });
          });
        };
        return step(0).then(function () { return idbIdxAll(); }).then(function (recs) {
          if (!recs) return res;
          return pruneBk(recs, a).then(function (n1) { res.pruned = n1; return pruneDeleted(recs, a); }).then(function (n2) { res.removedDeleted = n2; return idbIdxAll(); })
            .then(function (r2) { if (r2) summarize(r2, a); return res; });
        });
      });
    }).then(function (r) { st.busy = false; st.moved += r.moved || 0; st.movedChars += r.chars || 0; st.pruned += r.pruned || 0; st.removedDeleted += r.removedDeleted || 0;
      for (var q in r.skipped) if (Object.prototype.hasOwnProperty.call(r.skipped, q)) st.skipped[q] = (st.skipped[q] || 0) + r.skipped[q];
      st.last = { at: Date.now(), code: r.code, moved: r.moved, chars: r.chars, pruned: r.pruned, removedDeleted: r.removedDeleted };
      try { root.localStorage.setItem(LASTK, JSON.stringify({ at: st.last.at, code: r.code, moved: r.moved || 0, skipped: r.skipped || {} })); } catch (eL) {}   /* ★r2b: 前回の回の結果（件数と理由コードだけ・id なし・200 字ほど）。?census=1 の行に出す */
      return r; },
      function () { st.busy = false; st.last = { at: Date.now(), code: 'threw' }; return { code: 'threw' }; });
  }

  /* ---- 読む側（いまのアカウント・Vault の判定を通ったときだけ値を返す） ---- */
  function get(key) {
    key = String(key == null ? '' : key); var s = shapeOf(key), a = acct(), X = gates();
    if (!s || !a || !X) return Promise.resolve(null);
    return X.S.archiveVault(s.sid).then(function (why) { if (why) return null; return idbGet(key).then(function (r) { return (r && r.idx.acct === a && r.idx.storyId === s.sid) ? r.value : null; }); }, function () { return null; });
  }
  /* コンソール用: 移した控え（世代）を localStorage に書き戻す（localStorage に同じキーが無いときだけ）。戻した後は __v292Restore などの今までの手順が使える */
  function restoreToLocal(key) {
    return get(key).then(function (v) { if (v == null) return { ok: false, code: 'not-found' }; if (lsg(key) != null) return { ok: false, code: 'local-exists' };
      try { root.localStorage.setItem(key, v); } catch (e) { return { ok: false, code: 'local-write-failed' }; }
      return { ok: lsg(key) === v, code: lsg(key) === v ? 'restored' : 'local-write-failed' }; });
  }
  /* 物語ごとの、移した控えの名前の一覧（コンソール用・その物語が Vault を通ったときだけ） */
  function listFor(sid) {
    sid = String(sid || ''); var a = acct(), X = gates(); if (!ID_RE.test(sid) || !a || !X) return Promise.resolve([]);
    return X.S.archiveVault(sid).then(function (why) { if (why) return []; return idbIdxAll().then(function (recs) { var out = []; (recs || []).forEach(function (r) { if (r && r.acct === a && r.storyId === sid) out.push({ key: r.key, kind: r.kind, chars: r.chars, movedAt: r.movedAt }); }); return out; }); });
  }
  function refreshCount() { var a = acct(); if (!a) return Promise.resolve(null); return idbIdxAll().then(function (recs) { if (recs) summarize(recs, a); return { count: st.count, chars: st.chars, otherAcct: st.otherAcct }; }); }

  /* ---- HOME での自動（ひまなとき・この表示で 1 回） ---- */
  var kicked = false, tries = 0;
  function onHome() { try { var p = String(root.location.pathname || ''); return !/[?&]story=/.test(String(root.location.search || '')) && /home\.html$|\/home$|\/$/.test(p); } catch (e) { return false; } }
  function kick() {
    if (kicked) return;
    var w = who(); st.on = w.on; st.why = w.why;
    if (!w.on) { if (w.why === 'no-account' && ++tries <= TRIES) root.setTimeout(kick, RETRY_MS); return; }
    var X = gates(); var hidden = false; try { hidden = !!root.document.hidden; } catch (e) {}
    if (!X || hidden || !X.S.archiveIdle()) { if (++tries <= TRIES) root.setTimeout(kick, RETRY_MS); return; }
    kicked = true;
    runOnce({});
  }
  function boot() { if (!onHome()) return; var d = +lsg('v292DfixARCHIVE1DelayMs'); root.setTimeout(kick, d > 0 ? d : DELAY_MS); }

  root.__v292DfixARCHIVE1 = {
    version: VERSION,
    who: who,
    runOnce: function (opt) { return runOnce(opt); },
    get: get, restoreToLocal: restoreToLocal, listFor: listFor, refreshCount: refreshCount,
    status: function () { return JSON.parse(JSON.stringify(st)); },
    lastRun: function () { try { var o = JSON.parse(lsg(LASTK) || 'null'); return o && typeof o === 'object' ? o : null; } catch (e) { return null; } },
    _t: { genMerge: genMerge, genCovered: genCovered, genParse: genParse, shapeOf: shapeOf, sha256: sha256, idbIdxAll: idbIdxAll, idbGet: idbGet, openElsewhere: openElsewhere, idbPut: idbPut, idbDel: idbDel, consts: { AGE_MS: AGE_MS, AR_MAX: AR_MAX, BK_KEEP: BK_KEEP, GEN_KEEP: GEN_KEEP, DEL_GRACE_MS: DEL_GRACE_MS, AR_OWNER_GO: AR_OWNER_GO, AR_ALL: AR_ALL } }
  };
  try { if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', boot); else boot(); } catch (e) {}
})(typeof window !== 'undefined' ? window : null);
