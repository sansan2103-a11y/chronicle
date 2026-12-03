/*
 * v292DfixRESTORE1-restore.js — 物語を「前の版に戻す」（CLOUDHIST1 の復元・HOME だけ・2026-12-03・作業用の枝）
 *
 * 目的: Worker v46.58-cloudhist1 がクラウドに残す過去の版（D1 story_history・Owner のアカウントだけ）から、1 つを選んで物語を戻す。
 *   GPT: 「履歴が残っている」と「戻せる」は別の関門。端末だけの控えを減らす前に、戻せることを確かめる。
 *
 * 流れ（新しい Worker の書き込み op は使わない・新しい取り込み処理も作らない）:
 *   1. HOME の詳細欄（PC）／カードの「…」メニュー（狭い画面・v292Dvault2-ui）に「前の版に戻す」。出すのは、この部品が効くアカウントで、
 *      端末に本体のある・Vault で隠していないと分かっている物語だけ（☁ の行には出さない）。
 *   2. 押すと確認（STORE1b.restoreCheck: Vault・判定待ち・持ち主・同期の印 CLEAN・送信中や控え／計画なし → VAULTGATE2.authorize で
 *      その場の答えが visible → 別のタブで開いていない〔Web Lock chronicle:story-open:<id> の query〕）。全部通ったときだけ op listhistory
 *      （本文なし）を 1 回送り、版を「◯月◯日 ◯:◯◯・◯ターン」で並べる。
 *   3. 版を選ぶ → 同じシートで確認 →「この版に戻す」:
 *      story-open の Lock を exclusive・ifAvailable で取り（取れなければ別のタブで開いている＝断る）、その中で確認をやり直し、
 *      getstory（いまの版の rev・hash）→ gethistory（選んだ版の正本）→ putcanonical（fix697.putCanonicalOnce＝通常の保存と同じ 1 本の実装・
 *      strict CAS: expected = いまの rev / hash）を 1 回だけ送る。サーバーはいまの版を 'last' に移してから更新する（CLOUDHIST1）＝何も失わない。
 *      題名はいまの題名のまま（版の中身だけを戻す。題名を戻すと端末の題名と合わず fix705 が取り込みを止めるため）。
 *   4. 送れたら、HOME の openStory で物語を開く。端末への取り込みは今までの取り込み（fix705 の CLEAN_CROSS_DEVICE_PULL・HYDRB1 の巻き戻しつき）
 *      がそのまま行う＝新しい materializer は作らない。
 *   この部品は localStorage / sessionStorage / IndexedDB に 1 バイトも書かない。途中で失敗したら端末は何も変わらない
 *   （サーバーへの書き込みは最後の 1 回だけで、CAS に負けた・断られた・送れなかったときはサーバーも変わらない）。
 *
 * 誰に効くか: サーバーが答えた entitlement が 'owner' のアカウントで、かつ（試験の鍵 v292DfixRESTORE1On='1' または RS_OWNER_GO）。既定はどちらも無し＝OFF。
 * kill: v292DfixRESTORE1Off='1'（読み込み時に入口を作らない・途中でも次の操作から止まる）。STORE1b の kill（v292DfixSTORE1Off）でも確認ができないので止まる。
 * 通常のプレイ: 通信・AI の呼び出しは増えない（listhistory 以降は利用者がシートを開いたときだけ）。
 * 観測: __v292DfixRESTORE1.status()（数と理由コードだけ。物語の id・題名・本文は持たない）。
 */
(function (root) {
  'use strict';
  if (!root || !root.document || root.__v292DfixRESTORE1) return;
  var ON = 'v292DfixRESTORE1On', OFF = 'v292DfixRESTORE1Off';
  var RS_OWNER_GO = false;   /* 段階: 試験の鍵 → Owner のアカウント（PC・iPhone 共通）。この枝では false */
  var VERSION = 'RESTORE1-r1', ID_RE = /^s[0-9a-z]{8,10}$/, LOCK_PRE = 'chronicle:story-open:', AUTH_MS = 10000;
  function lsg(k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } }
  function killed() { return lsg(OFF) === '1'; }
  if (killed()) return;   /* kill: このキー 1 本を読んだだけ。入口も global も作らない */
  var st = { version: VERSION, entries: 0, opened: 0, lists: 0, runs: 0, restored: 0, refused: {}, last: null, busy: false };
  function bump(k) { k = String(k || 'x').slice(0, 40); st.refused[k] = (st.refused[k] || 0) + 1; }

  function me() { try { var A = root.__v292Dfix893; return (A && typeof A.serverMe === 'function') ? A.serverMe() : null; } catch (e) { return null; } }
  /* 効くか: { on, why }。Owner 以外は鍵があっても OFF（サーバーは Owner の版しか残さない） */
  function who() {
    if (killed()) return { on: false, why: 'kill' };
    var m = me(); if (!m || m.accountId == null || String(m.accountId) === '' || m.status !== 'active') return { on: false, why: 'no-account' };
    if (m.entitlement !== 'owner') return { on: false, why: 'not-owner' };
    if (lsg(ON) === '1') return { on: true, why: 'key' };
    if (RS_OWNER_GO === true) return { on: true, why: 'owner' };
    return { on: false, why: 'not-enabled' };
  }
  function vg2() { try { var G = root.__v292DfixVAULTGATE2; return (G && typeof G.state === 'function' && typeof G.authorize === 'function') ? G : null; } catch (e) { return null; } }
  function hasBody(id) { try { return root.localStorage.getItem('chr6_slot_' + id) != null; } catch (e) { return false; } }
  function titleOf(id) {
    try { var m = JSON.parse(lsg('chr6_slots_meta') || '[]'); if (!Array.isArray(m)) return '';
      for (var i = 0; i < m.length; i++) if (m[i] && String(m[i].id) === id && !m[i].deleted) return String(m[i].name == null ? '' : m[i].name); } catch (e) {}
    return '';
  }

  /* ---- 入口を出すか（同期・通信なし）。'visible' と分かっているときだけ。分からない間は出さず、分かったら HOME に描き直してもらう ---- */
  var nudge = {};
  function entry(id) {
    try {
      id = String(id || ''); if (!ID_RE.test(id)) return false;
      if (!who().on) return false;
      if (!hasBody(id)) return false;                       /* ☁ の行（端末に本体が無い）は出さない */
      var G = vg2(); if (!G) return false;
      var s = G.state(id);
      if (s === 'visible') { st.entries++; return true; }
      if (s === 'unknown') scheduleNudge(id);
      return false;
    } catch (e) { return false; }
  }
  function scheduleNudge(id) {
    var n = nudge[id] || (nudge[id] = { n: 0, t: null }); if (n.t || n.n >= 6) return;
    n.n++; n.t = root.setTimeout(function () { n.t = null;
      try { var G = vg2(); if (G && G.state(id) === 'visible' && root.__v292DhomeRS1 && typeof root.__v292DhomeRS1.render === 'function') root.__v292DhomeRS1.render(); } catch (e) {} }, 1500);
  }

  /* ---- 確認（読むだけ）。null = 通過 / 理由コード ---- */
  function timed(p, ms, dflt) { return new Promise(function (res) { var done = false, t = root.setTimeout(function () { if (!done) { done = true; res(dflt); } }, ms);
    Promise.resolve(p).then(function (v) { if (!done) { done = true; root.clearTimeout(t); res(v); } }, function () { if (!done) { done = true; root.clearTimeout(t); res(dflt); } }); }); }
  function lockHeld(id) {
    try { var L = root.navigator && root.navigator.locks; if (!L || typeof L.query !== 'function') return Promise.resolve('locks-unavailable');
      var nm = LOCK_PRE + id;
      return L.query().then(function (q) { var a = [].concat((q && q.held) || [], (q && q.pending) || []);
        for (var i = 0; i < a.length; i++) if (a[i] && a[i].name === nm) return 'open-elsewhere'; return null; }, function () { return 'locks-query-failed'; });
    } catch (e) { return Promise.resolve('locks-query-failed'); }
  }
  function precheck(id, inLock) {   /* inLock: 自分が story-open の Lock を持っている（query では自分が見えるので見ない） */
    var w = who(); if (!w.on) return Promise.resolve('off:' + w.why);
    if (!ID_RE.test(id)) return Promise.resolve('id-shape');
    var S = root.__v292DfixSTORE1b; if (!S || typeof S.restoreCheck !== 'function') return Promise.resolve('no-store1b');
    var G = vg2(); if (!G) return Promise.resolve('vault-unavailable');
    if (G.state(id) === 'hidden') return Promise.resolve('vault');           /* 隠した物語は端末の値も読まない */
    return Promise.resolve(S.restoreCheck(id)).then(function (why) {
      if (why) return String(why);
      return timed(G.authorize(id), AUTH_MS, 'unknown').then(function (a) {
        if (a !== 'visible') return a === 'unknown' ? 'vault-unknown' : 'vault';
        if (!who().on) return 'off:changed';
        return inLock ? null : lockHeld(id);
      });
    }, function () { return 'check-threw'; });
  }

  /* ---- 通信（fix697 の狭い口だけ。Promise<{ r, e }>） ---- */
  function W() { try { var x = root.__v292Dfix697; return (x && typeof x.historyReadOnce === 'function' && typeof x.getStoryV2Once === 'function' && typeof x.putCanonicalOnce === 'function') ? x : null; } catch (e) { return null; } }
  function call(fn) { return new Promise(function (res) { try { fn(function (r, e) { res({ r: r || null, e: e || null }); }); } catch (ex) { res({ r: null, e: 'THREW' }); } }); }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  var KIND_ORDER = { last: 0, spaced: 1, preshrink: 2 };
  function listOnce(id) {
    var X = W(); if (!X) return Promise.resolve({ why: 'no-transport' });
    st.lists++;
    return call(function (cb) { X.historyReadOnce('listhistory', id, null, cb); }).then(function (o) {
      var r = o.r, j = r && r.j;
      if (o.e || !r) return { why: 'net:' + (o.e || 'none') };
      if (r.status === 404) return { why: 'not-found' };
      if (r.status !== 200 || !j || j.ok !== true || !Array.isArray(j.history)) return { why: 'http:' + r.status + (j && j.errorCode ? ':' + String(j.errorCode).slice(0, 30) : '') };
      if (j.id != null && String(j.id) !== id) return { why: 'id-mismatch' };
      var by = {}, out = [];
      for (var i = 0; i < j.history.length; i++) { var h = j.history[i];
        if (!h || KIND_ORDER[h.kind] === undefined || typeof h.rev !== 'number' || !(h.rev >= 0) || Math.floor(h.rev) !== h.rev) continue;
        var row = { kind: String(h.kind), rev: h.rev, savedAt: +h.savedAt || 0, turnCount: Math.max(0, +h.turnCount || 0), size: Math.max(0, +h.size || 0) };
        var k = String(row.rev), p = by[k];   /* 同じ版（rev）が 2 つの種類にあるときは 1 行（last を優先） */
        if (!p) { by[k] = row; out.push(row); } else if (KIND_ORDER[row.kind] < KIND_ORDER[p.kind]) { p.kind = row.kind; }
      }
      out.sort(function (a, b) { return (b.savedAt - a.savedAt) || (b.rev - a.rev); });
      return { rows: out };
    });
  }

  /* ---- 戻す（Lock の中で確認をやり直し → getstory → gethistory → putcanonical 1 回） ---- */
  function withLock(id, work) {
    try { var L = root.navigator && root.navigator.locks; if (!L || typeof L.request !== 'function') return Promise.resolve({ code: 'refused', why: 'locks-unavailable' });
      return L.request(LOCK_PRE + id, { mode: 'exclusive', ifAvailable: true }, function (lock) {
        if (!lock) return { code: 'refused', why: 'open-elsewhere' };
        return work();
      }).then(function (v) { return v; }, function () { return { code: 'refused', why: 'lock-failed' }; });
    } catch (e) { return Promise.resolve({ code: 'refused', why: 'lock-failed' }); }
  }
  function curOf(r) {   /* getstory の答え → いまの版 { rev, hash, title } / { why } */
    var j = r && r.j;
    if (!r) return { why: 'net' };
    if (r.status === 404) return { why: 'not-found' };
    if (r.status !== 200 || !j || j.ok !== true) return { why: 'http:' + r.status };
    if (String(j.authority || 'shadow') !== 'canonical') return { why: 'not-canonical' };
    if (j.deleted) return { why: 'deleted' };
    var sc = (typeof j.recordSchema === 'number') ? j.recordSchema : ((j.record && j.record.schema === 2) ? 2 : 1);
    if (sc !== 2) return { why: 'not-schema2' };
    if (typeof j.rev !== 'number' || !(j.rev >= 1) || typeof j.serverHash !== 'string' || !j.serverHash) return { why: 'no-rev-hash' };
    if (!isObj(j.record)) return { why: 'no-record' };
    return { rev: j.rev, hash: j.serverHash, title: (j.record.title == null) ? '' : String(j.record.title) };
  }
  function histOf(r, row) {   /* gethistory の答え → 送る中身 { body, sidecar } / { why } */
    var j = r && r.j;
    if (!r) return { why: 'net' };
    if (r.status === 404) return { why: (j && j.errorCode === 'history-not-found') ? 'history-gone' : 'not-found' };
    if (r.status !== 200 || !j || j.ok !== true) return { why: 'http:' + r.status };
    if (j.rev !== row.rev || String(j.kind) !== row.kind) return { why: 'history-mismatch' };
    var rec = j.record, sc = (typeof j.recordSchema === 'number') ? j.recordSchema : -1;
    if (sc !== 2 || !isObj(rec) || rec.schema !== 2) return { why: 'history-not-schema2' };
    if (!isObj(rec.body) || !Array.isArray(rec.body.turns)) return { why: 'history-no-body' };
    if (rec.sidecar != null && !isObj(rec.sidecar)) return { why: 'history-bad-sidecar' };
    return { body: rec.body, sidecar: rec.sidecar == null ? null : rec.sidecar };
  }
  function restore(id, row, opt) {
    opt = opt || {};
    id = String(id || '');
    if (st.busy) return Promise.resolve({ code: 'refused', why: 'busy' });
    if (!row || KIND_ORDER[row.kind] === undefined || typeof row.rev !== 'number') return Promise.resolve({ code: 'refused', why: 'bad-row' });
    var X = W(); if (!X) return Promise.resolve({ code: 'refused', why: 'no-transport' });
    st.busy = true; st.runs++;
    var p = withLock(id, function () {
      return precheck(id, true).then(function (why) {
        if (why) return { code: 'refused', why: why };
        return call(function (cb) { X.getStoryV2Once(id, cb); }).then(function (g) {
          var cur = curOf(g.r); if (cur.why) return { code: 'refused', why: 'current:' + cur.why };
          return call(function (cb) { X.historyReadOnce('gethistory', id, { kind: row.kind, rev: row.rev }, cb); }).then(function (h) {
            var hv = histOf(h.r, row); if (hv.why) return { code: 'refused', why: 'history:' + hv.why };
            var rec = { schema: 2, title: cur.title, deleted: false, body: hv.body, sidecar: hv.sidecar };   /* 通常の保存（canonicalCommit2）と同じ形。題名はいまのまま */
            if (rec.sidecar == null) delete rec.sidecar;
            if (!who().on) return { code: 'refused', why: 'off:changed' };
            var mid = 'rs1:' + id + ':' + cur.rev + ':' + row.kind + ':' + row.rev;   /* 決定的（同じ要求の再送はサーバーの冪等の答え） */
            return call(function (cb) { X.putCanonicalOnce({ id: id, expectedRev: cur.rev, expectedHash: cur.hash, record: rec, mid: mid,
                                                              clientMeta: { device: String((root.navigator && root.navigator.userAgent) || '').slice(0, 60), build: VERSION } }, cb); })
              .then(function (pc) { return settle(X, id, cur, pc); });
          });
        });
      });
    });
    return p.then(function (res) {
      st.busy = false; res = res || { code: 'refused', why: 'no-result' };
      st.last = { code: res.code, why: res.why || null, at: Date.now() };
      if (res.code === 'restored') st.restored++; else bump(res.why || res.code);
      return res;
    }, function () { st.busy = false; bump('threw'); st.last = { code: 'refused', why: 'threw', at: Date.now() }; return { code: 'refused', why: 'threw' }; });
  }
  /* putcanonical の答えを決める。送れなかった（通信）ときは 1 回だけ読み直して、サーバーが変わっていないか確かめる */
  function settle(X, id, cur, pc) {
    var r = pc.r, j = r && r.j;
    if (r && r.status === 200 && j && j.ok === true) {
      if (j.noop === true) return { code: 'same', rev: cur.rev };
      return { code: 'restored', rev: (typeof j.rev === 'number') ? j.rev : null, fromRev: cur.rev };
    }
    if (r && r.status === 409) {
      var c = String((j && j.errorCode) || '');
      if (c === 'rev-mismatch' || c === 'hash-mismatch' || c === 'cas-lost') return { code: 'refused', why: 'conflict' };
      return { code: 'refused', why: 'server:' + (c || '409').slice(0, 40) };
    }
    if (r) return { code: 'refused', why: 'server:' + r.status + (j && j.errorCode ? ':' + String(j.errorCode).slice(0, 30) : '') };
    return call(function (cb) { X.getStoryV2Once(id, cb); }).then(function (g) {
      var now = curOf(g.r);
      if (!now.why && now.rev === cur.rev && now.hash === cur.hash) return { code: 'refused', why: 'send-failed' };
      return { code: 'unsettled', why: now.why ? 'readback:' + now.why : 'changed' };
    });
  }

  /* ================================================================ シート（DL2 の確認シートと同じ見た目・window.confirm は使わない） */
  var SHEET = 'rs1sheet', STY = 'rs1style', M = null;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function label(row) { var d = new Date(row.savedAt || 0); return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + d.getHours() + ':' + p2(d.getMinutes()) + '・' + row.turnCount + 'ターン'; }
  function hint(row) { return row.kind === 'last' ? 'ひとつ前の保存' : (row.kind === 'preshrink' ? 'ターンが大きく減る前' : ''); }
  var WHY_TEXT = {
    'vault': 'この物語は戻せません。', 'vault-v2-pending': '隠した物語かどうかを確かめられませんでした。少し待ってから、もう一度開いてください。',
    'vault-unknown': '隠した物語かどうかを確かめられませんでした。少し待ってから、もう一度開いてください。',
    'open-elsewhere': 'この物語を別のタブ（または画面）で開いています。閉じてから、もう一度お試しください。',
    'unsynced': 'この端末に、まだクラウドへ送っていない変更があります。物語を開いて保存が終わってから、もう一度お試しください。',
    'in-flight': 'この物語の保存を送っている最中です。少し待ってから、もう一度お試しください。',
    'journal': 'この物語の保存の確認が終わっていません。物語を一度開いてから、もう一度お試しください。',
    'no-marker': 'この物語の同期の状態を確かめられないため、いまは戻せません。物語を一度開いてから、もう一度お試しください。',
    'protected': 'この物語は保護されているため、ここからは戻せません。',
    'passcode': 'パスコードのある物語は、ここからは戻せません。',
    'not-found': 'クラウドにこの物語の版が見つかりませんでした。',
    'conflict': '物語がほかの端末で更新されました。何も変えていません。もう一度開き直してお試しください。',
    'send-failed': '送れませんでした。何も変わっていません。通信を確かめて、もう一度お試しください。',
    'no-local-body': 'この端末に物語がありません。一度開いて取り込んでから、お試しください。'
  };
  function whyText(why) {
    why = String(why || '');
    if (WHY_TEXT[why]) return WHY_TEXT[why];
    if (why.indexOf('off:') === 0) return 'いまはこの操作を使えません。';
    if (why.indexOf('current:') === 0 || why.indexOf('history:') === 0 || why.indexOf('server:') === 0 || why.indexOf('net') === 0 || why.indexOf('http:') === 0)
      return 'クラウドとのやり取りがうまくいきませんでした。何も変わっていません。（' + why.slice(0, 48) + '）';
    return 'いまは戻せません。何も変わっていません。（' + why.slice(0, 40) + '）';
  }
  function ensureStyle() {
    if (root.document.getElementById(STY)) return;
    var s = root.document.createElement('style'), S = '#' + SHEET; s.id = STY;
    s.textContent =
      S + '{position:fixed;inset:0;z-index:100002;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.72);padding:16px;box-sizing:border-box}' +
      S + ' .rs1card{background:#1b1b20;color:#f2f2f4;border:1px solid #3a3a44;border-radius:12px;width:100%;max-width:520px;padding:18px;box-sizing:border-box;font-size:14px;line-height:1.7;max-height:calc(100vh - 32px);overflow:auto}' +
      S + ' h2{margin:0 0 8px;font-size:17px}' + S + ' p{margin:0 0 8px;font-size:13px;color:#c8c8d0}' +
      S + ' .rs1soft{color:#ffcf7a;background:#2a2318;border:1px solid #574524;border-radius:8px;padding:8px 10px;font-size:12.5px;margin:0 0 10px}' +
      S + ' .rs1msg{font-size:13px;margin:8px 0;color:#e8e8ee;min-height:1.2em}' + S + ' .rs1msg.ok{color:#9be3a8}' + S + ' .rs1msg.ng{color:#ff9d9d}' +
      S + ' .rs1row{display:block;width:100%;text-align:left;border:1px solid #33333c;border-radius:8px;padding:10px 12px;margin:6px 0;min-height:44px}' +
      S + ' .rs1row .h{display:block;font-size:12px;color:#a8a8b4}' +
      S + ' .rs1btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}' +
      S + ' button{font:inherit;border-radius:8px;border:1px solid #4a4a56;background:#2a2a32;color:#f2f2f4;padding:8px 12px;cursor:pointer;min-height:44px}' +
      S + ' button.rs1go{background:#2d4a7a;border-color:#4064a0}' + S + ' button:disabled{opacity:.45;cursor:default}';
    (root.document.head || root.document.documentElement).appendChild(s);
  }
  function closeSheet() { if (M && M.phase === 'running') return; var e = root.document.getElementById(SHEET); if (e && e.parentNode) e.parentNode.removeChild(e); M = null; }
  function draw() {
    if (!M) return; ensureStyle();
    var box = root.document.getElementById(SHEET);
    if (!box) { box = root.document.createElement('div'); box.id = SHEET; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', '前の版に戻す');
      box.addEventListener('click', onClick); root.document.body.appendChild(box); }
    var h = '<div class="rs1card"><h2>前の版に戻す</h2>';
    if (M.title) h += '<p>「' + esc(M.title) + '」</p>';
    h += '<div class="rs1msg' + (M.kind ? ' ' + M.kind : '') + '" id="rs1msg">' + esc(M.msg || '') + '</div>';
    if (M.phase === 'list') {
      if (!M.rows.length) h += '<p>戻せる前の版は、まだありません。保存のたびに、クラウドに前の版が残ります。</p>';
      else { h += '<p>戻したい版を選んでください（保存された日時とターン数）。</p>';
        for (var i = 0; i < M.rows.length; i++) { var r = M.rows[i], ht = hint(r);
          h += '<button type="button" class="rs1row" data-rs1pick="' + i + '">' + esc(label(r)) + (ht ? '<span class="h">' + esc(ht) + '</span>' : '') + '</button>'; } }
      h += '<div class="rs1btns"><button type="button" data-rs1="close">閉じる</button></div>';
    } else if (M.phase === 'confirm') {
      var c = M.rows[M.pick];
      h += '<div class="rs1soft" role="note"><b>' + esc(label(c)) + '</b> の版に戻します。<br>いまの版はクラウドに残ります（この画面から、また戻せます）。戻したあと、物語を開いてこの端末へ取り込みます。</div>' +
           '<div class="rs1btns"><button type="button" class="rs1go" data-rs1="go">この版に戻す</button><button type="button" data-rs1="back">ほかの版を選ぶ</button><button type="button" data-rs1="close">やめる</button></div>';
    } else if (M.phase === 'loading' || M.phase === 'running') {
      h += '<div class="rs1btns"><button type="button" disabled>' + (M.phase === 'running' ? '戻しています…' : '確認しています…') + '</button></div>';
    } else {
      h += '<div class="rs1btns"><button type="button" data-rs1="close">閉じる</button></div>';   /* 開く前の空きの確認で開かなかったときも閉じられるように、いつも出す */
    }
    box.innerHTML = h + '</div>';
  }
  function onClick(e) {
    var t = e.target; if (!t || !t.closest) return;
    if (t === root.document.getElementById(SHEET)) { closeSheet(); return; }
    var pk = t.closest('[data-rs1pick]'); if (pk && M && M.phase === 'list') { M.pick = +pk.getAttribute('data-rs1pick'); M.phase = 'confirm'; M.msg = ''; M.kind = ''; draw(); return; }
    var b = t.closest('[data-rs1]'); if (!b || !M) return; var k = b.getAttribute('data-rs1');
    if (k === 'close') { closeSheet(); return; }
    if (k === 'back' && M.phase === 'confirm') { M.phase = 'list'; M.pick = null; draw(); return; }
    if (k === 'go' && M.phase === 'confirm') go();
  }
  function go() {
    var m = M, row = m.rows[m.pick]; m.phase = 'running'; m.msg = ''; draw();
    restore(m.id, row).then(function (res) {
      if (M !== m) return;
      m.phase = 'done';
      if (res.code === 'restored') {
        m.kind = 'ok'; m.msg = '前の版に戻しました。物語を開いて、この端末へ取り込みます…'; m.openAfter = !m.noOpen; draw();
        if (m.openAfter) root.setTimeout(function () { try { var H = root.__v292DhomeRS1; if (H && typeof H.open === 'function') H.open(m.id); else root.location.href = 'index.html?story=' + encodeURIComponent(m.id); } catch (e) {} }, 900);
        return;
      }
      if (res.code === 'same') { m.kind = 'ok'; m.msg = 'いまの版と同じ内容でした。何も変えていません。'; draw(); return; }
      if (res.code === 'unsettled') { m.kind = 'ng'; m.msg = '結果を確かめられませんでした。ホームを開き直して、物語の内容を確かめてください。'; draw(); return; }
      m.kind = 'ng'; m.msg = whyText(res.why); draw();
    });
  }
  /* シートを開く（入口のボタン・「…」メニューから）。Promise<{ code, why?, n? }> */
  function openSheet(id, opt) {
    id = String(id || ''); opt = opt || {};
    if (M && M.phase === 'running') return Promise.resolve({ code: 'busy' });
    var w = who(); if (!w.on) return Promise.resolve({ code: 'off', why: w.why });
    if (!ID_RE.test(id)) return Promise.resolve({ code: 'refused', why: 'id-shape' });
    closeSheet();
    var m = M = { id: id, title: titleOf(id), phase: 'loading', rows: [], pick: null, msg: '確認しています…', kind: '', noOpen: opt.noOpen === true };
    st.opened++; draw();
    return precheck(id).then(function (why) {
      if (M !== m) return { code: 'closed' };
      if (why) { m.phase = 'done'; m.kind = 'ng'; m.msg = whyText(why); bump(why); draw(); return { code: 'refused', why: why }; }
      return listOnce(id).then(function (L) {
        if (M !== m) return { code: 'closed' };
        if (L.why) { m.phase = 'done'; m.kind = 'ng'; m.msg = whyText(L.why); bump(L.why); draw(); return { code: 'refused', why: L.why }; }
        m.rows = L.rows; m.phase = 'list'; m.msg = ''; draw(); return { code: 'list', n: L.rows.length };
      });
    }, function () { if (M === m) { m.phase = 'done'; m.kind = 'ng'; m.msg = whyText('check-threw'); draw(); } return { code: 'refused', why: 'check-threw' }; });
  }

  root.__v292DfixRESTORE1 = {
    version: VERSION, who: who, entry: entry, openSheet: openSheet, closeSheet: closeSheet,
    /* 試験・コンソール用（どれも入口と同じ確認を通る） */
    precheck: function (id) { return precheck(String(id || '')); },
    list: function (id) { id = String(id || ''); return precheck(id).then(function (why) { return why ? { why: why } : listOnce(id); }); },
    restore: function (id, row) { return restore(String(id || ''), row); },
    label: label,
    status: function () { return JSON.parse(JSON.stringify({ version: VERSION, who: who(), entries: st.entries, opened: st.opened, lists: st.lists, runs: st.runs, restored: st.restored, refused: st.refused, last: st.last, busy: st.busy, sheet: M ? M.phase : null })); }
  };
})(typeof window !== 'undefined' ? window : null);
