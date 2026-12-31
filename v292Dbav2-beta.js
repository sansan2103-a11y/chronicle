/* =====================================================================
 * v292Dbav2-beta.js — 招待者（beta）を最初から Asset v2 で始める（GPT #127-DV・Local 候補・未配信）
 * ---------------------------------------------------------------------
 * 正本はサーバー：/auth/me の features.assetV2Beta（entitlement beta かつ CHR_ASSET_V2_ALLOW・env CHR_AV2_BETA）。
 * 安全（旧画像の書込・公開 /img・旧生成の遮断）は Worker が行う。この client は「使い勝手」だけを受け持つ。
 *   1. features.assetV2Beta===true の端末では Asset v2 の local flag（v292Dav2On）を ON にする（自分で ON にした印 v292DbAv2 を残す）。
 *      false に変わったら、自分が ON にした分だけ戻す（Owner が手で ON にした flag には触らない）。
 *   2. 新しい物語を作る瞬間（home の newStory・シナリオの fix819 instantiate が本文を最初に書く前）に cast.av2 = schema 2 の印を付ける
 *      → 最初の保存で S2 の物語として作られる（サーバーの既存契約 none→S2）。サーバーの答えが true のときだけ。既存の物語には触らない。
 *   3. home で、まだ判定が分からない（/auth/me 未取得）うちは「新しい物語」「シナリオを作る」を保留する（旧形式に落とさない）。
 * kill: localStorage v292Dbav2Off = '1'   観測口: window.__v292Dbav2.status()
 * ===================================================================== */
(function () {
  'use strict';
  if (window.__v292Dbav2) return;
  function g(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function s(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function r(k) { try { localStorage.removeItem(k); } catch (e) {} }
  if (g('v292Dbav2Off') === '1') return;
  var st = { mode: null, flagSet: 0, flagCleared: 0, sidecar: null, held: 0 };
  function mode() {   /* true / false / null(unknown) — server answer only */
    try { var F = window.__v292Dfix893; if (!F || typeof F.serverMe !== 'function' || typeof F.features !== 'function') return null;
      var me = F.serverMe(), f = F.features(); if (!me || !f) return null; return f.assetV2Beta === true || f.assetV2New === true; } catch (e) { return null; }   /* ★FG-1c (GPT #127-FJ): Owner の新しい物語も S2 で始める（server の features.assetV2New）。旧画像の経路を閉じるのは server 側で beta だけ */
  }
  function applyFlag() {
    var m = mode(); st.mode = m; if (m === null) return m;
    if (m) { if (g('v292Dav2On') !== '1') { s('v292Dav2On', '1'); s('v292DbAv2', '1'); st.flagSet++; } }   /* ★FG-1c: 自分が ON にしたときだけ印を付ける（Owner が前から ON にしていた flag を、後で false になったときに消さない） */
    else if (g('v292DbAv2') === '1') { r('v292DbAv2'); r('v292Dav2On'); st.flagCleared++; }
    return m;
  }
  /* 2. new story → schema 2: stamped at creation (stampNew below, called by home newStory and fix819 instantiate) BEFORE the body is
     first written. No later fallback on the story page: a story whose first save already reached the server as legacy must stay legacy
     (LEG→S2 is refused by the server and would block saves). */
  /* 4. ★S2 初期昇格ガード（GPT #127-DX (b)）：新しく作った S2 の物語（URL new=1・本文に schema 2 の印）は、fix756 の初回の昇格
        （shadow → canonical schema 2）が終わるまで、物語の中身を変える操作（設定・送信）を止める。表示はそのまま。
        理由：昇格の途中で local の投影が変わると fix750 が HASH_MISMATCH で昇格を諦め、S2 の shadow は fix756r の救済の対象外なので
        以後の保存がサーバーへ届かなくなる（実測）。保存の門番・hash には触れない。
        解除：fix756 が MATERIALIZED。昇格できなかった・時間切れ：止めたまま、再試行できる案内（ホームへ）を出す。 */
  var isIndex = /\/index(\.html)?$/.test(location.pathname) || location.pathname === '/';
  var qs = null; try { qs = new URLSearchParams(location.search); } catch (e) {}
  var docId = qs ? qs.get('story') : null, isNew = !!(qs && qs.get('new') === '1');
  var prep = { on: false, done: false, verdict: null, t0: 0, refused: 0 };
  function slotS2(id) { try { var b = JSON.parse(localStorage.getItem('chr6_slot_' + id) || 'null'); return !!(b && b.cast && b.cast.av2 && b.cast.av2.assetSchema === 2); } catch (e) { return false; } }
  var OV_ID = 'v292Dbav2-prep';
  function stopped(){ return !!(prep.failed || (p2 && p2.failed) || window.__v292Dfix892?.holdKind?.()==='stop'); }
  function overlay(msg, withHome) {
    try { var o = document.getElementById(OV_ID);
      if (!o) { o = document.createElement('div'); o.id = OV_ID;
        o.setAttribute('style', 'position:fixed;inset:0;z-index:2147483000;background:rgba(10,10,14,.72);display:flex;align-items:center;justify-content:center;pointer-events:auto');
        var c = document.createElement('div'); c.setAttribute('data-bav2', 'card'); c.setAttribute('style', 'background:#1c1c24;color:#eee;padding:18px 20px;border-radius:10px;max-width:86%;font-size:14px;line-height:1.7;text-align:center');
        // この全面表示がある間だけ、背後の停止案内とその操作を隠す。
        var cover=document.createElement('style');
        cover.textContent='#v292Dfix892-notice,#v292Dfix840-notice{display:none!important}';
        o.appendChild(cover);
        var text=document.createElement('span'); text.setAttribute('role','status'); c.appendChild(text);
        o.appendChild(c); ['click', 'mousedown', 'touchstart', 'keydown', 'input'].forEach(function (t) { o.addEventListener(t, function (ev) { if (!(ev.target && ev.target.getAttribute && ev.target.getAttribute('data-bav2') === 'home')) { ev.stopPropagation(); } }, true); });
        (document.body || document.documentElement).appendChild(o); }
      var card=o.querySelector('[data-bav2="card"]'), end=stopped();
      o.toggleAttribute('data-stopped',end);
      card.firstChild.textContent=end ? FAIL_MSG() : msg;
      if(end)withHome=true;
      if (withHome && !o.querySelector('[data-bav2="home"]')) { var b = document.createElement('button'); b.setAttribute('data-bav2', 'home'); b.textContent = 'ホームへ戻る'; b.setAttribute('style', 'display:block;margin:12px auto 0;padding:6px 14px'); b.onclick = function () { location.href = 'home.html'; }; card.appendChild(b); }
    } catch (e) {}
  }
  function unOverlay() { try { var o = document.getElementById(OV_ID); if (o) o.parentNode.removeChild(o); } catch (e) {} }
  function wrapG() {
    try { var G = window.G; if (!G || G.__bav2) return !!(G && G.__bav2);
      ['submit', 'cont', 'retry'].forEach(function (k) { var f = G[k]; if (typeof f !== 'function') return;
        G[k] = function () { if (prep.on && !prep.done) { prep.refused++; overlay('物語を準備しています。少し待ってから、もう一度送信してください。'); return; }
          if (prep.failed && ph1On()) { prep.refusedAfterFail = (prep.refusedAfterFail || 0) + 1; overlay(FAIL_MSG(prep.verdict), true); return; }   /* ★PREPHOLD1 */
          return f.apply(this, arguments); }; });
      G.__bav2 = true; return true; } catch (e) { return false; }
  }
  var MAT = 'v292Dbav2_mat:';
  function curAcct() { try { var F = window.__v292Dfix893; var m = F && typeof F.me === 'function' ? F.me() : null; return (m && m.accountId) ? String(m.accountId) : null; } catch (e) { return null; } }
  function writeMat() { try { sessionStorage.setItem(MAT + docId, JSON.stringify({ acct: curAcct(), t: Date.now() })); } catch (e) {} }
  function readMat() {   /* この tab・この物語・このアカウントの印だけを使う（#127-DZ） */
    try { var v = sessionStorage.getItem(MAT + docId); if (!v) return null; var o = JSON.parse(v); var a = curAcct();
      if (!o || !o.acct || !a || o.acct !== a) return null; return o; } catch (e) { return null; }
  }
  function canonicalNow() {   /* fix705 の分類で、この document の物語がサーバーで canonical か（true / false / null=まだ分からない） */
    try { var F5 = window.__v292Dfix705; if (!F5 || typeof F5.docAuthority !== 'function') return null; var a = F5.docAuthority();
      if (!a || String(a.id) !== String(docId) || a.fresh !== true) return null; return !!(a.present === true && String(a.authority || '') === 'canonical'); } catch (e) { return null; }
  }
  var SEND = { on: false, label: null };
  function sendState() {   /* #127-DY Q3: 送信の準備（fix892 の判定そのもの）をボタンに映す。タイマーで送信可能にはしない・自動送信しない */
    try { var btn = document.getElementById('sendBtn'); if (!btn) return; var F = window.__v292Dfix892; var k = (F && typeof F.holdKind === 'function') ? F.holdKind() : null;
      var hold = !!k || (prep.on && !prep.done) || (prep.failed && ph1On()) || (typeof p2 === 'object' && p2 && ph1On() && p2On() && (p2.busy || p2.failed || p2.soft));   /* ★PREPHOLD1 ★PREPHOLD2 r2 */
      if (hold && !SEND.on) { SEND.on = true; SEND.label = btn.textContent; btn.disabled = true; btn.setAttribute('data-bav2-hold', '1'); }
      if (hold) {
        var end=stopped(), o=document.getElementById(OV_ID), label=end?'送信停止中':'保存準備中…';
        if(btn.textContent!==label)btn.textContent=label;
        if(o&&o.hasAttribute('data-stopped')!==end)overlay('物語を準備しています…',true);
      }
      else if (!hold && SEND.on) { SEND.on = false; btn.disabled = false; btn.removeAttribute('data-bav2-hold'); if (SEND.label != null) btn.textContent = SEND.label; }
    } catch (e) {}
  }
  function release(v) { prep.done = true; prep.verdict = v; unOverlay(); writeMat(); }
  /* ★PREPHOLD1（2026-11-24・既定 OFF・鍵 v292DfixPREPHOLD1On・kill v292DfixPREPHOLD1Off）: 上の 4. の意図は「昇格できなかった・時間切れ：止めたまま」だが、
     fail() が prep.done を立てるので、送信の門（wrapG）と送信ボタン（sendState）が解除されていた。画面の覆いは残るが、キーボードやプログラムからの送信は通る。
     実機（試験用の物語）: 準備が 60 秒で終わらず CLIENT_TIMEOUT → そのまま 1 ターン送る → 通常の保存でサーバーに shadow の行ができる → 開き直すと
     fix756 は SERVER_ROW_PRESENT・fix756r は NOT_FIX750_ORIGIN で昇格せず、端末とサーバーの食い違い（BOOTSTRAP_CONTENT_DIVERGENCE）で以後の保存が止まる。
     ON: 失敗の後も送信を止めたままにする（設定・送信・続き・やり直し）。案内は「まだ 1 ターンも保存していないので、ホームへ戻って開き直せば準備をやり直せる」。 */
  function ph1On() { try { return localStorage.getItem('v292DfixPREPHOLD1Off') !== '1'; } catch (e) { return false; } }   /* 20261124-prephold1on: 全員 既定 ON（実機: 準備中・失敗後とも Enter で送信 0 回・開き直しで run → canonical・CLEAN・通常の物語は影響なし。GPT #127-XM）。kill v292DfixPREPHOLD1Off='1' */
  function FAIL_MSG() { return '保存の準備ができませんでした。ホームに戻り、この物語を開き直してください。'; }
  function fail(v) { prep.done = true; prep.failed = true; prep.verdict = v; overlay(FAIL_MSG(v), true); }
  /* ★PREPHOLD1 r2（実機 F1）: 入力欄の Enter は G.submit を呼ぶが、後から読み込まれる部品が G.submit を差し替えるので、上の wrapG の門を通らずに送信が始まった
     （ボタンは disabled で止まっていただけ）。fix892 と同じ作法で、capture の段で Enter と送信まわりのクリックを止める。
     止めるのは「準備中（まだ終わっていない）」と「準備が失敗した後」。鍵 OFF では何もしない。 */
  /* ★PREPHOLD2 (2026-11-25, default OFF: localStorage v292DfixPREPHOLD2On='1'): 「新しい物語」の印なしで開いた、まだ昇格していない物語
     （ホームから開き直した未完了の物語）では prep.on にならず、fix756 が走っている間も送信できた（実機 GATE_QA2 の Y）。
     fix756 が実行中（running）か CopyGate 待ち（waiting / COPYGATE_UNKNOWN）の間は同じ覆いと同じ止めを掛け、
     PREPARE_HOLD で終わったら失敗の案内（ホームへ戻る）にする。それ以外で終わったら覆いを外す。あわせて、準備の待ちが 15 秒を超えたら覆いに「ホームへ戻る」を出す。 */
  var p2 = { busy: false, failed: false, shown: 0, last: null, soft: false, softN: 0 };
  /* ★PREPHOLD3 (2026-11-25, GPT #127-XP 優先 1, default OFF: localStorage v292DfixPREPHOLD3On='1'): fix756 が「分類待ち」（waiting で COPYGATE_UNKNOWN 以外）の間、
     送信ボタンが約 350ms 押せた（実機: 2,926ms に押せる → 3,273ms に PREPHOLD2 の止め）。分類が出るまで覆いなしで送信だけ止める（ボタンは「保存準備中…」）。
     昇格済みの物語は 5〜6 秒で skipped になり、ボタンが押せるのはもともとその後（8〜9 秒）なので待ちは増えない。読み込みから 12 秒を超えたら外す（分類が来ない物語を止め続けない）。 */
  var P3_T0 = Date.now();
  function p3On() { try { return localStorage.getItem('v292DfixPREPHOLD3Off') !== '1'; } catch (e) { return false; } }   /* 20261125-prephold3on: 実機（未昇格の開き直しで soft 1 回・見えた範囲で隙間なし／昇格済み 3 回は soft 0・押せるまで 8.1〜8.6 秒で増えず）→ 既定 ON */
  function p2On() { try { return localStorage.getItem('v292DfixPREPHOLD2Off') !== '1'; } catch (e) { return false; } }   /* 20261125-prephold2on: 実機 PASS（r2）→ 既定 ON。kill v292DfixPREPHOLD2Off */
  function p2State() { try { var F = window.__v292Dfix756; var s = F && typeof F.state === 'function' ? F.state() : null; if (!s) return null;
    if (s.storyId && docId && String(s.storyId) !== String(docId)) return null; return s; } catch (e) { return null; } }
  function p2Tick() {
    try {
      if (!isIndex || !docId || !ph1On() || !p2On()) return;
      if (prep.on) { if (!prep.done && !prep.homeShown && Date.now() - prep.t0 > 15000) { prep.homeShown = true; overlay('物語を準備しています…', true); } return; }
      var s = p2State(); var busy = !!s && (s.phase === 'running' || (s.phase === 'waiting' && s.code === 'COPYGATE_UNKNOWN'));
      var soft = !busy && !p2.busy && p3On() && !!s && s.phase === 'waiting' && (Date.now() - P3_T0) < 12000;
      if (soft !== p2.soft) { p2.soft = soft; if (soft) p2.softN++; }
      if (busy) { if (!p2.busy) { p2.busy = true; p2.shown++; p2.t0 = Date.now(); overlay('物語を準備しています…'); }
        else if (!p2.homeShown && Date.now() - p2.t0 > 15000) { p2.homeShown = true; overlay('物語を準備しています…', true); }
        p2.last = s.phase; sendState(); return; }
      if (p2.busy) {
        p2.last = s ? (s.phase + '/' + (s.verdict || s.code || '')) : 'none';
        if (s && s.phase === 'done' && s.verdict === 'PREPARE_HOLD') { p2.busy = false; p2.failed = true; overlay(FAIL_MSG(s.code || 'PREPARE_HOLD'), true); }
        else if (s && s.phase === 'done') {   /* r2: 完了（MATERIALIZED など）の後は読み込み直しが来る。その間（実機で約 9 秒）も止めたままにし、20 秒たっても来なければ外す */
          if (!p2.doneAt) p2.doneAt = Date.now();
          if (Date.now() - p2.doneAt > 20000) { p2.busy = false; p2.released = 'no-reload'; unOverlay(); }
        }
        else { p2.busy = false; if (!p2.failed) unOverlay(); }
      }
      sendState();
    } catch (e) {}
  }
  try { setInterval(p2Tick, 150); } catch (e) {}
  /* ★DRAFT1 (2026-11-25, GPT #127-XP 優先 2, default OFF: localStorage v292DfixDRAFT1On='1'): 保存の準備の読み込み直し・「ホームへ戻る」で、入力欄に書いた文が消える。
     準備の止めが掛かっている間（ph1Block）にページを離れるときだけ、入力欄の文をこのタブの sessionStorage に控え（物語 id ごと・2000 字まで・10 分で無効）、
     同じ物語を同じタブで開いたとき入力欄が空なら戻して控えを消す。隠した物語（Vault）では控えない。送信はしない。 */
  var DR = { saved: 0, restored: 0, skipped: null };
  function drOn() { try { return localStorage.getItem('v292DfixDRAFT1Off') !== '1'; } catch (e) { return false; } }   /* 20261125-draft1on: 実機 r3（読み込み直し 2 回をまたいで残る・送った文は蘇らない・別の物語へ混ざらない）→ 既定 ON */
  function drHidden() { try { var V = window.__v292DfixVAULTGATE2; return !!(V && typeof V.hidden === 'function' && V.hidden(docId)); } catch (e) { return true; } }
  /* 同じタブの入力控えを再読込の前に確認する。従来と同じ形式・期限・上限だけを使う。 */
  var primed = null;
  function drRaw(v){ return JSON.stringify({ t: Date.now(), v: v.slice(0, 2000) }); }
  function reserveChoiceInput(id, checkOnly){
    if (!isIndex || !docId || id !== docId || window.__chronicleDocumentStoryKey !== 'chr6_slot_' + id || !drOn() || drHidden()) return null;
    var v = document.getElementById('inp').value, key = drKey();
    if (!v.trim() || v.length > 2000 || sessionStorage.getItem(key) !== null) return null;
    if (checkOnly) return true;
    var raw = drRaw(v);
    function cancel(){
      primed = null;
      try { if (sessionStorage.getItem(key) === raw) sessionStorage.removeItem(key); } catch (e) {}
    }
    try {
      sessionStorage.setItem(key, raw);
      if (sessionStorage.getItem(key) === raw){ primed = { v: v, raw: raw, cancel: cancel }; return cancel; }
    } catch (e) {}
    cancel(); return null;
  }
  function drKey() { return 'v292Dbav2_draft:' + docId; }
  try {
    if (isIndex && docId) {
      window.addEventListener('pagehide', function () { try {
        if (primed && (!drOn() || drHidden() || primed.v !== (document.getElementById('inp') || {}).value)) primed.cancel();
        if (!drOn()) return; var el = document.getElementById('inp');   /* r3: 止めの有無に関係なく控える（開くたびに入る自動の読み込み直しは止めが無い時に起きる。実機: 8.3 秒目・hidden false） */ var v = el ? String(el.value || '') : '';
        if (!v.trim()) return; if (drHidden()) { DR.skipped = 'vault'; return; }
        if (!primed) sessionStorage.setItem(drKey(), drRaw(v)); else if (sessionStorage.getItem(drKey()) !== primed.raw) return; DR.saved++; } catch (e) {} });
      var drN = 0; (function drTry() { try {
        if (!drOn()) return; var raw = sessionStorage.getItem(drKey()); if (!raw) return;
        var el = document.getElementById('inp'); if (!el) { if (++drN < 40) setTimeout(drTry, 250); return; }
        var o = null; try { o = JSON.parse(raw); } catch (e2) { o = null; }
        if (!o || typeof o.v !== 'string' || Date.now() - (+o.t || 0) > 600000) { sessionStorage.removeItem(drKey()); return; }
        if (drHidden()) {   /* r2: 読み込み直後 1〜9 秒は Vault の答えがまだ無く hidden() が true（V2_PENDING）。答えが出るまで待つ（最大 20 秒）。出なければ戻さず消す */
          if (++drN < 80) { setTimeout(drTry, 250); return; } sessionStorage.removeItem(drKey()); DR.skipped = 'vault-restore'; return; }
        sessionStorage.removeItem(drKey());
        if (!String(el.value || '').trim()) { el.value = o.v; try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (e3) {} DR.restored++; }
      } catch (e) {} })();
    }
  } catch (e) {}
  function ph1Block() { return ph1On() && ((prep.on && (!prep.done || prep.failed)) || (p2On() && (p2.busy || p2.failed || p2.soft))); }
  function ph1Stop(ev, how) { try { ev.preventDefault(); ev.stopImmediatePropagation(); ev.stopPropagation(); } catch (e) {}
    prep.capBlocked = (prep.capBlocked || 0) + 1; prep.capLast = how;
    var _f = prep.failed || p2.failed; overlay(_f ? FAIL_MSG(prep.verdict || p2.last) : '物語を準備しています。少し待ってから、もう一度送信してください。', !!_f); }
  try {
    document.addEventListener('keydown', function (ev) { try { var t = ev.target;
      if (ph1Block() && t && t.id === 'inp' && ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing && ev.keyCode !== 229) ph1Stop(ev, 'enter'); } catch (e) {} }, true);
    document.addEventListener('click', function (ev) { try { var t = ev.target, b = t && t.closest ? t.closest('#sendBtn,#contBtn,#retryBtn') : null;
      if (ph1Block() && b) ph1Stop(ev, 'click'); } catch (e) {} }, true);
  } catch (e) {}
  function prepTick() {
    if (!isIndex || !isNew || !docId) return;
    if (!prep.on) {
      if (!slotS2(docId)) return;
      prep.on = true; prep.t0 = Date.now();
      if (readMat()) prep.verify = true;   /* r5 (#127-EA): the mark never releases by itself — the overlay stays until fix705 confirms canonical */
      overlay('物語を準備しています…');
    }
    wrapG(); sendState();
    if (prep.done) return;
    if (prep.verify) {   /* 印がある＝この tab で昇格を見た物語。fix705 の分類で canonical を確かめてから解放する（分類前は解放しない） */
      var cv = canonicalNow();
      if (cv === true) return release('MARK_AND_SERVER_CANONICAL');
      if (cv === false) return fail('NOT_CANONICAL_AFTER_MARK');
      if (Date.now() - prep.t0 > 60000) return fail('CLIENT_TIMEOUT');
      return;
    }
    var cn = canonicalNow();
    if (cn === true) return release('SERVER_CANONICAL');   /* 昇格後の再読込・別の経路で既に canonical */
    var st = null; try { st = window.__v292Dfix756 && window.__v292Dfix756.status(); } catch (e) {}
    var s756 = st && st.state;
    if (s756 && s756.phase === 'done' && (s756.verdict === 'MATERIALIZED' || s756.verdict === 'ALREADY_SCHEMA2')) {
      /* 昇格の直後は、この document がすぐ再読込される（fix750/fix756 の materialize → reload）。その前に触らせると操作が再読込で消えるので、
         印だけ付けてオーバーレイは保つ。再読込が来なければ 3 秒後にこの document で解除する。 */
      if (!prep.matAt) { prep.matAt = Date.now(); writeMat(); }
      if (Date.now() - prep.matAt > 3000) return release(s756.verdict + '_NO_RELOAD');
      return;
    }
    var ended = s756 && (s756.phase === 'done' || s756.phase === 'skipped' || s756.phase === 'timeout');
    if (ended && cn === false) return fail((s756.phase === 'done' ? s756.verdict : s756.phase) + ':' + (s756.code || ''));   /* 分類済みで canonical でない＋昇格の試みが終わった */
    if (Date.now() - prep.t0 > 60000) return fail('CLIENT_TIMEOUT');
  }
  /* 3. home: hold creation while the server answer is unknown */
  var isHome = /\/home(\.html)?$/.test(location.pathname);
  function holdMsg(t) {
    try { var id = 'v292Dbav2-hold'; var d = document.getElementById(id); if (!d) { d = document.createElement('div'); d.id = id;
        d.setAttribute('style', 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#222;color:#eee;padding:10px 14px;border-radius:8px;font-size:13px;z-index:99999;max-width:90%');
        (document.body || document.documentElement).appendChild(d); }
      d.textContent = 'アカウントの確認中です。少し待ってからもう一度押してください。'; clearTimeout(d.__t); d.__t = setTimeout(function () { try { d.parentNode.removeChild(d); } catch (e) {} }, 3000); } catch (e) {}
  }
  if (isHome) {
    document.addEventListener('click', function (ev) {
      var t = ev.target && ev.target.closest ? ev.target.closest('#newBtn, #scBtn') : null; if (!t) return;
      var F = window.__v292Dfix893; if (!F || !F.active) return;            /* not the account (Pages) mode → unchanged */
      if (applyFlag() === null) { st.held++; ev.preventDefault(); ev.stopImmediatePropagation(); holdMsg(); try { F.refreshMe && F.refreshMe(); } catch (e) {} }
    }, true);
  }
  var n = 0;
  (function tick() { n++; try { applyFlag(); } catch (e) {} try { prepTick(); } catch (e) {} if (n < 300 || (prep.on && n < 3000)) setTimeout(tick, n < 100 ? 100 : (prep.on ? 250 : 1000)); })();
  try { window.addEventListener('chr:account-me', function () { try { applyFlag(); } catch (e) {} }); } catch (e) {}
  /* creation hook (home newStory / fix819 instantiate): stamp the schema-2 sidecar into the body BEFORE it is first written,
     only when the server said true (never on the provisional mark). Returns the same object. */
  function artOk() { try { var F = window.__v292Dfix893; var f = F && typeof F.features === 'function' ? F.features() : null; return !!(f && f.artPresetV1 === true); } catch (e) { return false; } }   /* ★FG-3 */
  function stampNew(body, id) {
    try { if (mode() !== true || !body || typeof body !== 'object' || !id) return body;
      if (!body.cast || typeof body.cast !== 'object' || Array.isArray(body.cast)) body.cast = {};
      if (!body.cast.av2) { body.cast.av2 = { assetSchema: 2, sid: String(id), bindings: {}, known: {}, retired: [] }; st.stamped = (st.stamped || 0) + 1;
        /* ★FG-3 (GPT #127-FR): 新しい S2 の物語は画風「デフォルト」(beautiful) を作成時に明示して保存する。server が artPresetV1 を
           名乗るときだけ（未対応の Worker へ送ると canonical の hash が合わなくなるため）。既存の物語には触らない（key 無し＝dark）。 */
        if (artOk()) { if (!body.cfg || typeof body.cfg !== 'object' || Array.isArray(body.cfg)) body.cfg = {}; if (body.cfg.artPreset === undefined) { body.cfg.artPreset = 'beautiful'; st.artStamped = (st.artStamped || 0) + 1; } } }
    } catch (e) {}
    return body;
  }
  window.__v292Dbav2 = { stampNew: stampNew, reserveChoiceInput: reserveChoiceInput,
    /* ★PREPHOLD1 r3: index.html の G.submit／cont／retry の入口が読む（処理側の関門）。capture の段の止めは二重の守りとして残す */
    sendHeld: function () { try { return ph1Block() && localStorage.getItem('v292DfixPREPHOLD1GateOff') !== '1';   /* 20261125-prephold2on: 実機 PASS（GPT #127-XO の 3 条件）→ 既定 ON */ } catch (e) { return false; } },   /* 処理側の関門は既定 OFF（鍵 v292DfixPREPHOLD1GateOn）→ 実機確認 → ON */
    notifyHeld: function (how) { try { prep.gateBlocked = (prep.gateBlocked || 0) + 1; prep.gateLast = String(how || ''); var _f = prep.failed || p2.failed; overlay(_f ? FAIL_MSG(prep.verdict || p2.last) : '物語を準備しています。少し待ってから、もう一度送信してください。', !!_f); } catch (e) {} }, p2: function () { return JSON.parse(JSON.stringify(p2)); }, draft: function () { return JSON.parse(JSON.stringify(DR)); }, preparing: function () { return prep.on && !prep.done; }, prep: function () { return JSON.parse(JSON.stringify(prep)); }, status: function () { return { mode: mode(), flag: g('v292Dav2On'), mine: g('v292DbAv2'), flagSet: st.flagSet, flagCleared: st.flagCleared, held: st.held, stamped: st.stamped || 0, artStamped: st.artStamped || 0 }; } };
})();
