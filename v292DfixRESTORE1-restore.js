/*
 * v292DfixRESTORE1-restore.js — 物語を「前の版に戻す」（CLOUDHIST1 の復元・HOME だけ・2026-12-03・作業用の枝）
 *
 * 目的: クラウドに残る過去の版（D1 story_history・Owner のアカウントだけ）から、1 つを選んで物語を戻す。
 *   GPT: 「履歴が残っている」と「戻せる」は別の関門。端末だけの控えを減らす前に、戻せることを確かめる。
 *
 * r2（GPT #127-ZJ ＋ 別の目のレビュー）: Worker v46.59-restore1 の「戻す」約束に合わせた。
 *   ・putcanonical に restoreFrom = { rev, kind, hash } を付け、gethistory の record を **1 文字も変えずに** 送る（題名も版のまま戻る）。
 *     サーバーは hash を確かめ（restore-mismatch）、省略できる sidecar を補わず、いまの版を 'prerestore'（新しい 2 つ・通常の保存では消えない）に残す。
 *   ・成功の答えは restored:true ＋ prerestoreRev。送れた後、listhistory で「prerestore・rev = 戻す前の rev」の行があることを確かめてから開く。
 *     無ければ開かない（理由コードだけ記録・id は残さない）。
 *   ・J5: 送る前に、この端末の写し＝最後にクラウドと確かめた版（同期の印 lastConfirmed の hash）を STORE1b.restoreProof で確かめる。違う／確かめられない → 送らない。
 *     いまのサーバーの版も同じ rev・hash でなければ送らない（ほかの端末で進んでいる）。
 *   ・J6: 編集中・送信中・未同期（印・控え・journal・rescue・計画）は STORE1b.restoreCheck で断る。別タブは Web Lock。SOL1 の kill（または Web Lock が無い）は断る。
 *   ・J1: 送るのは 1 回だけ。答えが来ない（通信断・25 秒の時間切れ）ときは送り直さず、getstory と listhistory で読み直して報告する。
 *     戻した後の取り込みの失敗は、普通に開き直す（取り込み直す）だけで、送り直さない。
 *   ・題名: 版の record に入っている（hash にも入る）ので、版と一緒に戻る。確認の画面に出す。いまの題名と違う版は断る
 *     （端末の題名と合わず fix705 が取り込みを止める＝TITLE_CONTRACT のため。設計メモ参照）。
 *
 * r3（tests/restore1_integration.mjs: 本物の Worker v46.59-restore1 を node で動かし、本物の HOME で照合）:
 *   ・Worker の asset v2 契約が復元を断る（この版のあとで登場人物が増えた＝CHARACTER_ID_REMOVED など・409・何も書かない）→ 平易な文 'cast-changed'。
 *   ・古い保存の形（schema 1）の版を選んだとき（listhistory は形を返さないので一覧には出る）→ 平易な文。
 *   ・版の rev は 1 以上だけ扱う（Worker の restoreFrom と同じ境界）。
 * r7（BKLESS1B 段階 B2・GPT #127-ZR）: kind 'devold'（端末にあった古い控えをクラウドへ預けた版）を一覧に出し「端末にあった古い版」と添える。
 *   戻し方はほかの版と同じ（gethistory → putcanonical restoreFrom・fix697 の口は devold を通す）。
 * r8（FORK1・GPT #127-ZS 案 B・#127-ZT）: 版の確認画面と、断った画面（cast-changed・title-differs）に「この版を新しい物語として開く」
 *   （v292DfixFORK1-copy.js のシートを開くだけ）。出すのは __v292DfixFORK1.on(id) のときだけ（部品が無い・kill・段階が閉じている → 今までと同じ画面）。
 *   この部品が送るものは変わらない（複製の通信は FORK1 だけが行う）。
 * r4（独立レビュー・裁定 #127-ZK K1）: いまのクラウドの版にいる登場人物が選んだ版にいなければ、どの形の物語でも送らずに断る（'cast-changed'）。
 *   戻した後の表示から 0.9 秒で開くとき、その間にシートを閉じていたら開かない。
 *
 * 流れ（新しい取り込み処理は作らない）:
 *   1. HOME の詳細欄（PC）／カードの「…」メニュー（狭い画面・v292Dvault2-ui）に「前の版に戻す」。出すのは、この部品が効くアカウントで、
 *      端末に本体のある・Vault で隠していないと分かっている物語だけ（☁ の行には出さない）。
 *   2. 押すと確認（STORE1b.restoreCheck → VAULTGATE2.authorize がその場で visible → 別のタブで開いていない）。全部通ったときだけ
 *      listhistory（本文なし）を 1 回送り、版を「◯月◯日 ◯:◯◯・◯ターン」で並べる。題名はこの確認を通るまで出さない。
 *   3. 版を選ぶ → gethistory（その版の正本・読むだけ）→ 確認（題名と日時）→「この版に戻す」:
 *      story-open の Lock を exclusive・ifAvailable で取り、その中で確認をやり直し → J5 → getstory → putcanonical（restoreFrom つき）を 1 回。
 *   4. 送れたら listhistory で prerestore を確かめ、HOME の openStory で開く。取り込みは fix705（CLEAN_CROSS_DEVICE_PULL・HYDRB1 の巻き戻しつき）。
 *   この部品は localStorage / sessionStorage / IndexedDB に 1 バイトも書かない。
 *
 * 誰に効くか: サーバーが答えた entitlement が 'owner' のアカウントで、かつ（試験の鍵 v292DfixRESTORE1On='1' または RS_OWNER_GO）。既定はどちらも無し＝OFF。
 * kill: v292DfixRESTORE1Off='1'（読み込み時に入口を作らない・途中でも次の操作から止まる）。STORE1b の kill（v292DfixSTORE1Off）でも確認ができないので止まる。
 * 観測: __v292DfixRESTORE1.status()（数と理由コードだけ。物語の id・題名・本文は持たない）。
 */
(function (root) {
  'use strict';
  if (!root || !root.document || root.__v292DfixRESTORE1) return;
  var ON = 'v292DfixRESTORE1On', OFF = 'v292DfixRESTORE1Off', SOL1_OFF = 'v292DfixSOL1Off';
  var RS_OWNER_GO = true;    /* 段階: 試験の鍵 → Owner のアカウント（PC・iPhone 共通）。12-03 PC の実機の関門を通ったので true（kill v292DfixRESTORE1Off） */
  var VERSION = 'RESTORE1-r8', LOCK_WAIT_MS = 20000, ID_RE = /^s[0-9a-z]{8,10}$/, LOCK_PRE = 'chronicle:story-open:', AUTH_MS = 10000, HEX64 = /^[0-9a-f]{64}$/;
  function lsg(k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } }
  function killed() { return lsg(OFF) === '1'; }
  if (killed()) return;   /* kill: このキー 1 本を読んだだけ。入口も global も作らない */
  var st = { version: VERSION, entries: 0, opened: 0, lists: 0, peeks: 0, runs: 0, sends: 0, restored: 0, readbacks: 0, refused: {}, last: null, busy: false };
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
  function locksApi() { try { var L = root.navigator && root.navigator.locks; return (L && typeof L.query === 'function' && typeof L.request === 'function') ? L : null; } catch (e) { return null; } }
  function lockHeld(id) {
    try { var L = locksApi(); if (!L) return Promise.resolve('locks-unavailable');
      var nm = LOCK_PRE + id;
      /* ★r5（PC 実機 12-03）: 物語画面からホームへ戻った直後は、閉じた画面の印（Web Lock）が 1〜20 秒ほど残ることがある
         → 印があれば 1 秒ごとに見直し、LOCK_WAIT_MS まで消えるのを待つ。消えなければ「別のタブで開いています」 */
      var tries = 0;   /* 回数で数える（1 秒ごと × LOCK_WAIT_MS/1000 回） */
      var once = function () {
        return L.query().then(function (q) { var a = [].concat((q && q.held) || [], (q && q.pending) || []);
          for (var i = 0; i < a.length; i++) if (a[i] && a[i].name === nm) {
            if (++tries > LOCK_WAIT_MS / 1000) return 'open-elsewhere';
            return new Promise(function (r) { root.setTimeout(r, 1000); }).then(once);
          }
          return null; }, function () { return 'locks-query-failed'; });
      };
      return once();
    } catch (e) { return Promise.resolve('locks-query-failed'); }
  }
  function precheck(id, inLock) {   /* inLock: 自分が story-open の Lock を持っている（query では自分が見えるので見ない） */
    var w = who(); if (!w.on) return Promise.resolve('off:' + w.why);
    if (!ID_RE.test(id)) return Promise.resolve('id-shape');
    /* J6: 物語画面が「開いている」印（SOL1 の Web Lock）を持たない設定・Web Lock が無い端末では、別のタブで開いているかを確かめられない → 断る */
    if (lsg(SOL1_OFF) === '1') return Promise.resolve('open-lock-off');
    if (!locksApi()) return Promise.resolve('locks-unavailable');
    var S = root.__v292DfixSTORE1b; if (!S || typeof S.restoreCheck !== 'function' || typeof S.restoreProof !== 'function') return Promise.resolve('no-store1b');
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
  function hashOfRow(h) { var x = (h && (h.hash != null ? h.hash : h.serverHash)); return (typeof x === 'string' && HEX64.test(x)) ? x : null; }
  var KIND_ORDER = { prerestore: 0, last: 1, spaced: 2, preshrink: 3, devold: 4 };   /* 同じ版が 2 つの種類にあるときに見せる名前の順。★r7: devold（BKLESS1B B2 が預けた「端末にあった古い版」・Worker v46.63-devold） */
  /* listhistory を 1 回。{ hist: [そのままの行] } / { why } */
  function listRaw(id) {
    var X = W(); if (!X) return Promise.resolve({ why: 'no-transport' });
    st.lists++;
    return call(function (cb) { X.historyReadOnce('listhistory', id, null, cb); }).then(function (o) {
      var r = o.r, j = r && r.j;
      if (o.e || !r) return { why: 'net:' + (o.e || 'none') };
      if (r.status === 404) return { why: 'not-found' };
      if (r.status !== 200 || !j || j.ok !== true || !Array.isArray(j.history)) return { why: 'http:' + r.status + (j && j.errorCode ? ':' + String(j.errorCode).slice(0, 30) : '') };
      if (j.id != null && String(j.id) !== id) return { why: 'id-mismatch' };
      return { hist: j.history };
    });
  }
  function listOnce(id) {
    return listRaw(id).then(function (L) {
      if (L.why) return L;
      var by = {}, out = [];
      for (var i = 0; i < L.hist.length; i++) { var h = L.hist[i];
        if (!h || KIND_ORDER[h.kind] === undefined || typeof h.rev !== 'number' || !(h.rev >= 1) || Math.floor(h.rev) !== h.rev) continue;   /* r3: rev 1 以上（Worker の restoreFrom と同じ境界） */
        var row = { kind: String(h.kind), rev: h.rev, hash: hashOfRow(h), savedAt: +h.savedAt || 0, turnCount: Math.max(0, +h.turnCount || 0), size: Math.max(0, +h.size || 0) };
        /* ★r5（PC 実機 12-03）: 中身が同じ版（hash が同じ）は rev が違っても 1 行（戻す・戻し直すを繰り返すと同じ中身が何行も並ぶため）。
           残す行は種類の順（戻す前の版 → ひとつ前の保存 → …）、同じ種類なら新しい方。送るのはその行の rev・kind・hash そのまま */
        var k = row.hash ? ('h:' + row.hash) : ('r:' + row.rev), p = by[k];
        if (p === undefined) { by[k] = out.length; out.push(row); }
        else { var q0 = out[p]; if (KIND_ORDER[row.kind] < KIND_ORDER[q0.kind] || (KIND_ORDER[row.kind] === KIND_ORDER[q0.kind] && row.savedAt > q0.savedAt)) out[p] = row; }
      }
      out.sort(function (a, b) { return (b.savedAt - a.savedAt) || (b.rev - a.rev); });
      /* ★r6（Worker v46.61-hist3 で 'last' が直近 3 つに）: 「ひとつ前の保存」と出すのは一番新しい 'last' だけ */
      var top = null; for (var j = 0; j < out.length; j++) if (out[j].kind === 'last' && (!top || out[j].rev > top.rev)) top = out[j];
      if (top) top.lastTop = true;
      return { rows: out };
    });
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
    return { rev: j.rev, hash: j.serverHash, title: (j.record.title == null) ? '' : String(j.record.title), record: j.record };
  }
  /* ★r4（独立レビュー medium・裁定 #127-ZK K1）: 登場人物の照合。asset v2 でない物語（古い形）では Worker が登場人物を比べないので、
     どの形の物語でもここで比べる。正本の record が持つ人物の一覧（body.cast の hero・npcs・characters、または cast が配列ならその全部、
     body.characters / body.npcs が配列ならそれも）を全部見る。人物の鍵は、決まった id（character_id）があればそれ、無ければ名前（name → display_name・NFC・前後の空白なし）。
     いまのクラウドの版にいる人物が 1 人でも選んだ版にいなければ、送らずに断る（'cast-changed'＝ Worker の av2 の断りと同じ平易な文）。 */
  function castEntries(rec) {
    var out = [], b = (rec && isObj(rec.body)) ? rec.body : null; if (!b) return out;
    function add(e) { if (isObj(e)) out.push(e); }
    function addAll(a) { if (Array.isArray(a)) for (var i = 0; i < a.length; i++) add(a[i]); }
    var c = b.cast;
    if (Array.isArray(c)) addAll(c);
    else if (isObj(c)) { add(c.hero); addAll(c.npcs); addAll(c.characters); }
    addAll(b.characters); addAll(b.npcs);
    return out;
  }
  function nameKey(e) { var n = (e.name !== undefined && e.name !== null && e.name !== '') ? e.name : e.display_name; if (typeof n !== 'string') return '';
    try { n = n.normalize('NFC'); } catch (x) {} return n.trim(); }
  function idKey(e) { return (typeof e.character_id === 'string' && e.character_id) ? e.character_id : ''; }
  /* null = 選んだ版に全員いる / 'cast-changed' */
  function castMissing(curRec, verRec) {
    var cur = castEntries(curRec), ver = castEntries(verRec), ids = {}, names = {}, i;
    for (i = 0; i < ver.length; i++) { var vi = idKey(ver[i]), vn = nameKey(ver[i]); if (vi) ids[vi] = 1; if (vn) names[vn] = 1; }
    for (i = 0; i < cur.length; i++) {
      var ci = idKey(cur[i]);
      if (ci) { if (ids[ci] !== 1) return 'cast-changed'; continue; }
      var cn = nameKey(cur[i]); if (cn && names[cn] !== 1) return 'cast-changed';
    }
    return null;
  }
  /* gethistory の答え → { record（そのまま・変えない）, hash, title, kind, rev } / { why } */
  function histOf(r, row) {
    var j = r && r.j;
    if (!r) return { why: 'net' };
    if (r.status === 404) return { why: (j && j.errorCode === 'history-not-found') ? 'history-gone' : 'not-found' };
    if (r.status !== 200 || !j || j.ok !== true) return { why: 'http:' + r.status };
    if (j.rev !== row.rev || String(j.kind) !== row.kind) return { why: 'history-mismatch' };
    var rec = j.record, sc = (typeof j.recordSchema === 'number') ? j.recordSchema : -1;
    if (sc !== 2 || !isObj(rec) || rec.schema !== 2) return { why: 'history-not-schema2' };
    if (!isObj(rec.body) || !Array.isArray(rec.body.turns)) return { why: 'history-no-body' };
    if (rec.sidecar != null && !isObj(rec.sidecar)) return { why: 'history-bad-sidecar' };
    var hh = hashOfRow(j); if (!hh) return { why: 'history-no-hash' };
    if (row.hash && row.hash !== hh) return { why: 'history-hash-mismatch' };   /* 一覧の hash と違う */
    return { record: rec, hash: hh, title: rec.title == null ? '' : String(rec.title), kind: row.kind, rev: row.rev };
  }
  function getHist(id, row) {
    var X = W(); if (!X) return Promise.resolve({ why: 'no-transport' });
    return call(function (cb) { X.historyReadOnce('gethistory', id, { kind: row.kind, rev: row.rev }, cb); }).then(function (h) { return histOf(h.r, row); });
  }
  /* 版を選んだとき（読むだけ・Lock の外）: 確認をやり直し → gethistory。確認の画面に題名を出すため */
  function peek(id, row) {
    st.peeks++;
    return precheck(id).then(function (why) {
      if (why) return { why: why };
      return getHist(id, row).then(function (hv) {
        if (hv.why) return { why: 'history:' + hv.why };
        if (hv.title !== titleOf(id)) return { why: 'title-differs', hv: hv };
        return { hv: hv };
      });
    });
  }

  /* ---- 戻す（Lock の中で確認をやり直し → J5 → getstory → putcanonical restoreFrom を 1 回） ---- */
  function withLock(id, work) {
    try { var L = locksApi(); if (!L) return Promise.resolve({ code: 'refused', why: 'locks-unavailable' });
      return L.request(LOCK_PRE + id, { mode: 'exclusive', ifAvailable: true }, function (lock) {
        if (!lock) return { code: 'refused', why: 'open-elsewhere' };
        return work();
      }).then(function (v) { return v; }, function () { return { code: 'refused', why: 'lock-failed' }; });
    } catch (e) { return Promise.resolve({ code: 'refused', why: 'lock-failed' }); }
  }
  var RESTORE_ERR = { 'restore-unavailable': 1, 'restore-mismatch': 1, 'restore-incompatible': 1, 'restore-current-not-keepable': 1 };
  /* ★r3（integration 試験で実 Worker v46.59-restore1 と照合）: 復元の版を Worker の asset v2 契約（chrAv2StoryContract）が断ったときの errorCode（409・何も書かない）。
     例: この版のあとで登場人物が増えた → CHARACTER_ID_REMOVED、画像の仕組みが新しくなる前の版 → ASSET_SCHEMA_DOWNGRADE_FORBIDDEN。
     どれも「登場人物の記録が今と合わない」ので、生のコードではなく 1 つの平易な文（'cast-changed'）で伝える。 */
  var AV2_ERR = { PREV_UNREADABLE: 1, ASSET_SCHEMA_DOWNGRADE_FORBIDDEN: 1, AV2_PREPARED_ID_REMOVAL_FORBIDDEN: 1, AV2_SWITCH_UNAVAILABLE: 1, AV2_PREPARE_REQUIRED: 1,
    BAD_CAST: 1, BAD_STATUS: 1, BAD_CHARACTER_ID: 1, ALIASES_ON_EXISTING_ID: 1, DUPLICATE_CHARACTER_ID: 1, CHARACTER_ID_NOT_SERVER_MINTED: 1, UNKNOWN_CHARACTER_ID: 1,
    DELETED_IS_FINAL: 1, CLONE_ORIGIN_IMMUTABLE: 1, CHARACTER_ID_REMOVED: 1, BAD_BINDINGS: 1, BAD_BINDING_KEY: 1, BINDING_UNKNOWN_ID: 1, BINDING_REBIND: 1,
    BINDING_TO_DELETED: 1, BINDING_REMOVED: 1, BINDING_CONFLICT: 1, BAD_ALIASES: 1 };
  function restore(id, row, opt) {
    opt = opt || {};
    id = String(id || '');
    if (st.busy) return Promise.resolve({ code: 'refused', why: 'busy' });
    if (!row || KIND_ORDER[row.kind] === undefined || typeof row.rev !== 'number' || !(row.rev >= 1) || Math.floor(row.rev) !== row.rev) return Promise.resolve({ code: 'refused', why: 'bad-row' });
    var X = W(); if (!X) return Promise.resolve({ code: 'refused', why: 'no-transport' });
    var S = root.__v292DfixSTORE1b;
    var onPhase = typeof opt.onPhase === 'function' ? opt.onPhase : function () {};
    st.busy = true; st.runs++;
    var p = withLock(id, function () {
      return precheck(id, true).then(function (why) {
        if (why) return { code: 'refused', why: why };
        /* J5（必須）: 端末の写し＝最後にクラウドと確かめた版か */
        return Promise.resolve(S.restoreProof(id)).then(function (pf) {
          if (!pf || pf.why || typeof pf.rev !== 'number' || !HEX64.test(String(pf.fp || ''))) return { code: 'refused', why: 'device:' + String((pf && pf.why) || 'unproven').slice(0, 30) };
          return call(function (cb) { X.getStoryV2Once(id, cb); }).then(function (g) {
            var cur = curOf(g.r); if (cur.why) return { code: 'refused', why: 'current:' + cur.why };
            if (cur.rev !== pf.rev || cur.hash !== pf.fp) return { code: 'refused', why: 'server-moved' };   /* ほかの端末で進んでいる → 開いて取り込んでから */
            var hp = (opt.hv && opt.hv.kind === row.kind && opt.hv.rev === row.rev && (!row.hash || row.hash === opt.hv.hash)) ? Promise.resolve(opt.hv) : getHist(id, row);
            return hp.then(function (hv) {
              if (hv.why) return { code: 'refused', why: 'history:' + hv.why };
              if (hv.title !== cur.title) return { code: 'refused', why: 'title-differs' };
              if (castMissing(cur.record, hv.record)) return { code: 'refused', why: 'cast-changed' };   /* ★r4 K1: 送らない */
              if (hv.hash === cur.hash) return { code: 'same', rev: cur.rev };   /* いまの版と同じ中身 → 送らない */
              if (!who().on) return { code: 'refused', why: 'off:changed' };
              var mid = 'rs1:' + id + ':' + cur.rev + ':' + row.kind + ':' + row.rev;   /* 決定的（同じ要求はサーバーの冪等の答え） */
              st.sends++;
              return call(function (cb) { X.putCanonicalOnce({ restoreTicket:opt.ticket, id: id, expectedRev: cur.rev, expectedHash: cur.hash, record: hv.record, mid: mid,
                                                                restoreFrom: { rev: row.rev, kind: row.kind, hash: hv.hash },
                                                                clientMeta: { device: String((root.navigator && root.navigator.userAgent) || '').slice(0, 60), build: VERSION } }, cb); })
                .then(function (pc) { return settle(X, id, cur, hv, pc, onPhase); });
            });
          });
        }, function () { return { code: 'refused', why: 'device:threw' }; });
      });
    });
    return p.then(function (res) {
      st.busy = false; res = res || { code: 'refused', why: 'no-result' };
      st.last = { code: res.code, why: res.why || null, at: Date.now() };   /* 理由コードだけ（id・題名は持たない） */
      if (res.code === 'restored') st.restored++; else bump(res.why || res.code);
      return res;
    }, function () { st.busy = false; bump('threw'); st.last = { code: 'refused', why: 'threw', at: Date.now() }; return { code: 'refused', why: 'threw' }; });
  }
  /* 「戻す前の版」（prerestore・rev = 戻す前の rev）がクラウドにあるか。null = ある / 理由コード */
  function verifyPre(id, fromRev) {
    return listRaw(id).then(function (L) {
      if (L.why) return 'prerestore-list:' + String(L.why).slice(0, 24);
      for (var i = 0; i < L.hist.length; i++) { var h = L.hist[i]; if (h && h.kind === 'prerestore' && h.rev === fromRev) return null; }
      return 'prerestore-missing';
    });
  }
  /* putcanonical の答えを決める。送るのは 1 回だけ。答えが来ないときは送り直さず、読み直して報告する */
  function settle(X, id, cur, hv, pc, onPhase) {
    var r = pc.r, j = r && r.j;
    if (r && r.status === 200 && j && j.ok === true) {
      if (j.noop === true) return { code: 'same', rev: cur.rev };
      if (j.restored !== true) return { code: 'unconfirmed', why: 'restore-not-acknowledged' };   /* 「戻す」に対応していない Worker が普通の保存として受けた可能性 */
      if (typeof j.prerestoreRev === 'number' && j.prerestoreRev !== cur.rev) return { code: 'unconfirmed', why: 'prerestore-rev-differs' };
      var nrev = (typeof j.rev === 'number') ? j.rev : null;
      return verifyPre(id, cur.rev).then(function (v) {
        if (v) return { code: 'unverified', why: v, rev: nrev };
        return { code: 'restored', rev: nrev, fromRev: cur.rev };
      });
    }
    var c = String((j && j.errorCode) || '');
    if (r && RESTORE_ERR[c] === 1) return { code: 'refused', why: c };
    if (r && r.status === 409 && AV2_ERR[c] === 1) return { code: 'refused', why: 'cast-changed', detail: c };   /* ★r3 */
    if (r && r.status === 409) {
      if (c === 'rev-mismatch' || c === 'hash-mismatch' || c === 'cas-lost') return { code: 'refused', why: 'conflict' };
      return { code: 'refused', why: 'server:' + (c || '409').slice(0, 40) };
    }
    if (r) return { code: 'refused', why: 'server:' + r.status + (c ? ':' + c.slice(0, 30) : '') };
    /* 答えが来なかった（通信断・時間切れ）。届いたかどうか分からない → 送り直さない。getstory と listhistory で読み直す */
    st.readbacks++;
    try { onPhase('confirming'); } catch (e) {}
    return call(function (cb) { X.getStoryV2Once(id, cb); }).then(function (g) {
      var now = curOf(g.r);
      if (now.why) return { code: 'unsettled', why: 'readback:' + now.why };
      if (now.rev === cur.rev && now.hash === cur.hash) return { code: 'unsettled', why: 'readback-unchanged' };
      if (now.hash === hv.hash && now.rev > cur.rev) {
        return verifyPre(id, cur.rev).then(function (v) {
          if (v) return { code: 'unverified', why: v, rev: now.rev };
          return { code: 'restored', rev: now.rev, fromRev: cur.rev, readback: true };
        });
      }
      return { code: 'unsettled', why: 'readback-changed' };
    });
  }

  /* ================================================================ シート（DL2 の確認シートと同じ見た目・window.confirm は使わない） */
  var SHEET = 'rs1sheet', STY = 'rs1style', M = null;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function label(row) { var d = new Date(row.savedAt || 0); return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + d.getHours() + ':' + p2(d.getMinutes()) + '・' + row.turnCount + 'ターン'; }
  function hint(row) { return row.kind === 'prerestore' ? '戻す前の版' : (row.kind === 'last' ? (row.lastTop ? 'ひとつ前の保存' : '') : (row.kind === 'preshrink' ? 'ターンが大きく減る前' : (row.kind === 'devold' ? '端末にあった古い版' : ''))); }
  var NC = '何も変わっていません。';
  var WHY_TEXT = {
    'vault': 'この物語は戻せません。', 'vault-v2-pending': '隠した物語かどうかを確かめられませんでした。少し待ってから、もう一度開いてください。',
    'vault-unknown': '隠した物語かどうかを確かめられませんでした。少し待ってから、もう一度開いてください。',
    'open-elsewhere': 'この物語を別のタブ（または画面）で開いています。閉じてから、もう一度お試しください。（閉じたばかりのときは、少し待ってからもう一度お試しください）',
    'open-lock-off': 'この端末では、物語を別のタブで開いているかを確かめられない設定になっているため、戻せません。',
    'locks-unavailable': 'このブラウザでは、物語を別のタブで開いているかを確かめられないため、戻せません。',
    'unsynced': 'この端末に、まだクラウドへ送っていない変更があります。物語を開いて保存が終わってから、もう一度お試しください。',
    'in-flight': 'この物語の保存を送っている最中です。少し待ってから、もう一度お試しください。',
    'journal': 'この物語の保存の確認が終わっていません。物語を一度開いてから、もう一度お試しください。',
    'stash': 'この物語に、まだ送っていない保存の控えがあります。物語を一度開いてから、もう一度お試しください。',
    'rescue': 'この物語に、まだ送っていない保存の控えがあります。物語を一度開いてから、もう一度お試しください。',
    'no-marker': 'この物語の同期の状態を確かめられないため、いまは戻せません。物語を一度開いてから、もう一度お試しください。',
    'protected': 'この物語は保護されているため、ここからは戻せません。',
    'passcode': 'パスコードのある物語は、ここからは戻せません。',
    'not-found': 'クラウドにこの物語の版が見つかりませんでした。',
    'conflict': '物語がほかの端末で更新されました。何も変えていません。もう一度開き直してお試しください。',
    'server-moved': 'この物語はほかの端末で先に進んでいます。何も変えていません。一度物語を開いて取り込んでから、もう一度お試しください。',
    'device:device-differs': 'この端末の物語が、最後にクラウドと確かめた内容と違います。何も変えていません。物語を一度開いて保存が終わってから、もう一度お試しください。',
    'device:device-unproven': 'この端末の物語が、最後にクラウドと確かめた内容と同じかを確かめられませんでした。何も変えていません。',
    'title-differs': 'この版は、いまと題名が違います。題名の違う版は、いまはここから戻せません。何も変えていません。',
    'restore-unavailable': 'この版はクラウドにもう無いか、いまは戻せません。' + NC,
    'restore-mismatch': '選んだ版の中身が、クラウドに残っている版と合いませんでした。' + NC,
    'restore-incompatible': 'この版は、いまのアプリでは戻せない形です。' + NC,
    'restore-current-not-keepable': 'いまの版をクラウドに残せないため、戻しませんでした。' + NC,
    'cast-changed': 'この版のあとで登場人物が増えたり変わったりしたため、この版には戻せません（登場人物の記録を消さないためです）。' + NC,
    'history:history-not-schema2': 'この版は古い保存の形のため、ここからは戻せません。ほかの版を選んでください。' + NC,
    'no-local-body': 'この端末に物語がありません。一度開いて取り込んでから、お試しください。'
  };
  function whyText(why) {
    why = String(why || '');
    if (WHY_TEXT[why]) return WHY_TEXT[why];
    if (why.indexOf('device:') === 0) return 'この端末の物語の同期の状態を確かめられないため、いまは戻せません。何も変えていません。物語を一度開いてから、もう一度お試しください。（' + why.slice(0, 40) + '）';
    if (why.indexOf('off:') === 0) return 'いまはこの操作を使えません。';
    if (why.indexOf('current:') === 0 || why.indexOf('history:') === 0 || why.indexOf('server:') === 0 || why.indexOf('net') === 0 || why.indexOf('http:') === 0)
      return 'クラウドとのやり取りがうまくいきませんでした。何も変わっていません。（' + why.slice(0, 48) + '）';
    return 'いまは戻せません。何も変わっていません。（' + why.slice(0, 40) + '）';
  }
  var DONE_TEXT = {
    unverified: '戻しましたが、「戻す前の版」がクラウドに残ったことを確かめられませんでした。念のため物語は開きません。少し待ってから「前の版に戻す」の一覧を開き直して確かめてください。',
    unconfirmed: 'クラウドが「戻す」の確認を返しませんでした。念のため物語は開きません。少し待ってから「前の版に戻す」の一覧を開き直して確かめてください。',
    'readback-unchanged': '通信が途中で切れました。確かめた時点では、クラウドの版は変わっていませんでした。自動では送り直しません。少し待ってから一覧を開き直し、必要ならもう一度お試しください。',
    unsettled: '通信が途中で切れ、結果を確かめられませんでした。自動では送り直しません。少し待ってから「前の版に戻す」の一覧を開き直して確かめてください。'
  };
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
    if (M.title && M.checked) h += '<p>「' + esc(M.title) + '」</p>';   /* 題名は確認（Vault ほか）を通った後だけ出す */
    h += '<div class="rs1msg' + (M.kind ? ' ' + M.kind : '') + '" id="rs1msg">' + esc(M.msg || '') + '</div>';
    if (M.phase === 'list') {
      if (!M.rows.length) h += '<p>戻せる前の版は、まだありません。保存のたびに、クラウドに前の版が残ります。</p>';
      else { h += '<p>戻したい版を選んでください（保存された日時とターン数）。</p>';
        for (var i = 0; i < M.rows.length; i++) { var r = M.rows[i], ht = hint(r);
          h += '<button type="button" class="rs1row" data-rs1pick="' + i + '">' + esc(label(r)) + (ht ? '<span class="h">' + esc(ht) + '</span>' : '') + '</button>'; } }
      h += '<div class="rs1btns"><button type="button" data-rs1="close">閉じる</button></div>';
    } else if (M.phase === 'confirm') {
      var c = M.rows[M.pick], vt = M.hv ? M.hv.title : '';
      h += '<div class="rs1soft" role="note"><b>' + esc(label(c)) + '</b>' + (hint(c) ? '（' + esc(hint(c)) + '）' : '') + ' の版に戻します。<br>' +
           '題名: 「' + esc(vt) + '」（題名も版と一緒に戻ります）<br>' +
           'いまの版は『戻す前の版』としてクラウドに残ります（最大 2 つ）。戻したあと、物語を開いてこの端末へ取り込みます。</div>' +
           '<div class="rs1btns"><button type="button" class="rs1go" data-rs1="go">この版に戻す</button>' + forkBtn() + '<button type="button" data-rs1="back">ほかの版を選ぶ</button><button type="button" data-rs1="close">やめる</button></div>';
    } else if (M.phase === 'loading' || M.phase === 'running') {
      h += '<div class="rs1btns"><button type="button" disabled>' + (M.phase === 'running' ? (M.confirming ? '結果を確かめています…' : '戻しています…') : '確認しています…') + '</button></div>';
    } else {
      h += '<div class="rs1btns">' + (M.resume ? '<button type="button" data-rs1="resume">この物語を開く</button>' : '') + (M.forkWhy ? forkBtn() : '') + (M.back ? '<button type="button" data-rs1="back">ほかの版を選ぶ</button>' : '') + '<button type="button" data-rs1="close">閉じる</button></div>';
    }
    box.innerHTML = h + '</div>';
  }
  function onClick(e) {
    var t = e.target; if (!t || !t.closest) return;
    if (t === root.document.getElementById(SHEET)) { closeSheet(); return; }
    var pk = t.closest('[data-rs1pick]'); if (pk && M && M.phase === 'list') { pick(+pk.getAttribute('data-rs1pick')); return; }
    var b = t.closest('[data-rs1]'); if (!b || !M) return; var k = b.getAttribute('data-rs1');
    if (k === 'close') { closeSheet(); return; }
    if(k==='resume'&&e.isTrusted&&M.phase==='done'&&M.resume){
      if(M.resume(e))return closeSheet()
      M.resume=null
      M.msg+=' 一覧を確認して、物語を選び直してください。'
      draw()
      return
    }
    if (k === 'back' && (M.phase === 'confirm' || (M.phase === 'done' && M.back))) { M.phase = 'list'; M.pick = null; M.hv = null; M.back = false; M.forkWhy = null; M.msg = ''; M.kind = ''; draw(); return; }
    if (k === 'go' && M.phase === 'confirm' && e.isTrusted) go(e);
    if (k === 'fork' && (M.phase === 'confirm' || (M.phase === 'done' && M.forkWhy)) && forkOk()) fork();
  }
  /* ★r8 FORK1: 「この版を新しい物語として開く」。FORK1 が効く（on(id)）ときだけ。版の hash は gethistory で確かめた値 */
  function fk() { try { var F = root.__v292DfixFORK1; return (F && typeof F.on === 'function' && typeof F.openSheet === 'function') ? F : null; } catch (e) { return null; } }
  function forkOk() {
    try { var F = fk(); if (!F || !M || !M.hv || !HEX64.test(String(M.hv.hash || '')) || M.pick == null || !M.rows[M.pick]) return false; return F.on(M.id) === true; } catch (e) { return false; }
  }
  function forkBtn() { return forkOk() ? '<button type="button" data-rs1="fork">この版を新しい物語として開く</button>' : ''; }
  function fork() {
    var F = fk(), m = M; if (!F || !m) return;
    var row = m.rows[m.pick], hv = m.hv;
    Promise.resolve(F.openSheet({ srcId: m.id, kind: hv.kind || row.kind, rev: hv.rev || row.rev, hash: hv.hash, savedAt: row.savedAt, turnCount: row.turnCount, title: m.title || hv.title }))
      .then(function (r) { if (r && r.code === 'confirm' && M === m) closeSheet(); }, function () {});
  }
  function pick(i) {
    var m = M, row = m.rows[i]; if (!row) return;
    m.pick = i; m.hv = null; m.phase = 'loading'; m.msg = '選んだ版を確かめています…'; m.kind = ''; draw();
    peek(m.id, row).then(function (x) {
      if (M !== m) return;
      if (x.why) { m.phase = 'done'; m.back = true; m.kind = 'ng'; m.msg = whyText(x.why); bump(x.why);
        if (x.why === 'title-differs' && x.hv) { m.hv = x.hv; m.forkWhy = x.why; }   /* ★r8: FORK1 の入口に使う（読んだ版をそのまま） */
        draw(); return; }
      m.hv = x.hv; m.phase = 'confirm'; m.msg = ''; draw();
    }, function () { if (M === m) { m.phase = 'done'; m.back = true; m.kind = 'ng'; m.msg = whyText('check-threw'); draw(); } });
  }
  function go(e) {
    const ticket=root.__v292DhomeRS1?.beginRestore?.(M.id,e)
    const prepare=root.__v292DhomeRS1?.prepare?.()
    var m = M, row = m.rows[m.pick]; m.phase = 'running'; m.msg = ''; m.confirming = false; draw();
    restore(m.id, row, { ticket, hv: m.hv, onPhase: function (ph) { if (M === m && ph === 'confirming') { m.confirming = true; m.msg = '通信が途中で切れました（時間切れ）。結果を確かめています…（自動では送り直しません）'; draw(); } } }).then(function (res) {
      if (M !== m) return;
      m.phase = 'done'; m.confirming = false;
      if (res.code === 'restored') {
        m.kind='ok'
        const result='前の版に戻しました（いまの版は「戻す前の版」としてクラウドに残っています）。'
        m.msg=result
        m.resume=null
        draw()
        if(!m.noOpen){
          const show=open=>{
            if(M!==m)return
            m.resume=open
            m.msg=result+(open?'':' ホームの一覧を更新してから開いてください。')
            draw()
          }
          Promise.resolve(prepare?.(m.id,res.rev)).then(show,()=>show(null))
        }
        return;
      }
      if (res.code === 'same') { m.kind = 'ok'; m.msg = 'いまの版と同じ内容でした。何も変えていません。'; draw(); return; }
      if (res.code === 'unverified') { m.kind = 'ng'; m.msg = DONE_TEXT.unverified; draw(); return; }
      if (res.code === 'unconfirmed') { m.kind = 'ng'; m.msg = DONE_TEXT.unconfirmed; draw(); return; }
      if (res.code === 'unsettled') { m.kind = 'ng'; m.msg = res.why === 'readback-unchanged' ? DONE_TEXT['readback-unchanged'] : DONE_TEXT.unsettled; draw(); return; }
      if (res.why === 'cast-changed' || res.why === 'title-differs') m.forkWhy = res.why;   /* ★r8: FORK1 の入口 */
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
    var m = M = { id: id, title: '', checked: false, phase: 'loading', rows: [], pick: null, hv: null, msg: '確認しています…', kind: '', noOpen: opt.noOpen === true };
    st.opened++; draw();
    try { var F = fk(); if (F && typeof F.prime === 'function') Promise.resolve(F.prime()).then(function () { if (M === m && M.phase !== 'running') draw(); }, function () {}); } catch (eF) {}   /* ★r8: FORK1 が Worker のルートを読み終えたら描き直す */
    return precheck(id).then(function (why) {
      if (M !== m) return { code: 'closed' };
      if (why) { m.phase = 'done'; m.kind = 'ng'; m.msg = whyText(why); bump(why); draw(); return { code: 'refused', why: why }; }
      m.checked = true; m.title = titleOf(id);   /* 確認を通ってから題名を読む */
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
    peek: function (id, row) { return peek(String(id || ''), row); },
    restore: function (id, row) { return restore(String(id || ''), row); },
    label: label, hint: hint, whyText: whyText,
    status: function () { return JSON.parse(JSON.stringify({ version: VERSION, who: who(), entries: st.entries, opened: st.opened, lists: st.lists, peeks: st.peeks, runs: st.runs, sends: st.sends, restored: st.restored, readbacks: st.readbacks, refused: st.refused, last: st.last, busy: st.busy, sheet: M ? M.phase : null })); }
  };
})(typeof window !== 'undefined' ? window : null);
