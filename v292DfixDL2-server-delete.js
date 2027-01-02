/* =====================================================================
 * v292DfixDL2-server-delete.js — S-2「物語を一覧から削除する」（サーバの版を基準にした削除）
 *   GPT #127-FJ（D1〜D8 条件付き GO・client 実装のみ。production は HOLD）
 * ---------------------------------------------------------------------
 * 2 つの役割（読み込み位置の script タグの data-dl2 で決まる）:
 *   data-dl2="home"  … HOME（home.html）の削除の入口・確認シート・止まっている削除の一覧・受け取り側の片づけ
 *   data-dl2="index" … ゲーム画面とギャラリーの削除の入口を「削除はホームから」に振り向けるだけ（D8）
 *
 * ■HOME の削除（D1/D2）
 *   1. 確認シート（画面内。window.confirm / alert は使わない）を開く前に、/api/auth/me の accountId（A0）と
 *      listshadow を 1 回読む。サーバの rev / serverHash / authority を「表示基準」としてメモリだけに持つ（保存しない）。
 *   2. Owner が選んで「一覧から削除する」を押したら、accountId をもう一度確かめ（A0 と違えば何も送らない）、
 *      1 件ずつ deletestory2（fix697 の狭い口）を送る。サーバが墓標を作ってから（D2）、この端末の一覧を変える
 *      （fix587.acceptServerTombstone。サーバを読み直して確定を確かめる・物理削除なし）。
 *   3. 409 の版ずれ（別の端末で更新）は何もしない。自動で取り直して送らない。Owner が「確認し直す」を押すと
 *      新しい状態でシートを開き直す（チェックは外れた状態）。
 *   4. 応答を取り逃したら getstory を 1 回だけ読む。削除済みかつ rev が基準+1 → 成功。基準のまま → 「届きませんでした」
 *      （同じ deleteOpId で「もう一度送る」を押せる）。それ以外 → 「結果を確認できません」。自動で再送しない。
 * ■受け取り側（D3）: HOME の fix757 が listshadow を読み終えたら、deleted:true の行で、この端末に生きた行
 *   （または古い計画）がある物語だけを fix587.acceptServerTombstone に渡す（サーバが確定したものだけ。本文は残す。
 *   未保存の変更がある物語は墓標を立てず競合として一覧に残す）。前後の accountId が同じときだけ。iso2 の帰属が
 *   別のアカウントを示す物語には触らない。
 * ■止まっている削除（D4）: fix587 が隔離した古い計画を一覧にし、最初は全部チェックなし。Owner が選んだものだけ、
 *   そのときのサーバの状態から新しい要求を作って送る。
 * ■断るもの: 保護 3 件（Worker が最終の関所。ここは表示だけ）、Vault で隠した物語（D5・解錠中も）、パスコード付き、
 *   サーバの一覧に無い物語（隠した物語と区別できないため。旧 v1 経路へも渡さない）、fix933 が owner と判定しない利用者（D7）。
 * ■百鬼夜行の 2 件に専用の扱いは無い（Owner が選んだときだけ、ほかと同じ経路で消える）。
 * ■★SD1（laneSAVEDEL・GPT #127-TL Q4 → laneSAVE1・GPT #127-TN で既定 ON。kill v292DfixSD1Off='1'）
 *   「遊んだ直後に削除すると、クラウドの墓標が端末より少ないターンしか持たない」を止める。
 *   実測（Local Chromium・本物のモジュール＋LIM1 Worker）: 物語画面を 🏠 以外（URL・タブを閉じる・ブックマーク）で離れると、
 *   fix697 の 12 秒の保存予約が送られないまま HOME へ来る。DL2 はサーバーの rev / hash（＝古い本文）を基準に deletestory2 を送り、
 *   Worker はその古い本文をそのまま墓標にする（端末 4 ターン・クラウド墓標 0 ターン → STORE1b server-body-not-held）。
 *   シートは「ターン 0」と注意を出すだけで、削除はそのまま通っていた（DL2 buildRow・fix587 dl2ApplyLocked allowDirty）。
 *   SD1 が足すこと（読むだけ・新しい書き込み 0・自動の保存 0・自動の再送 0）:
 *     ① シートを開いたとき: この端末の本文のターン数 ＞ サーバーの一覧の turnCount → その行を選べなくし、理由を出す（通信なし）。
 *     ② 送る直前（1 件ずつ）: getstory を 1 回読み、rev・serverHash が表示基準と同じ（違えば「別の端末で更新」＝従来の 409 と同じ扱い）、
 *        かつ この端末の本文の各ターンがサーバーの同じ位置のターンと canonical 文字列（キー順・undefined 落とし＝STORE1b R1② と同じ）で
 *        1 文字も違わないことを確かめる。端末の方が多い → 'device-ahead'、違う → 'device-differs' で送らない（何も変わらない）。
 *        この端末に写しが無ければクラウドの基準で照合する。端末の読取失敗や保存結果不明は保留。
 *     ③ 送らなかった行は「物語を開いて保存が終わってから、もう一度削除してください」と出す（開くと既存の起動時の照合・保存が送る）。
 *   変えないもの: Worker・fix587・fix697・墓標の形・削除の契約（deletestory2 の CAS はそのまま最終の関所）・ほかの行の判断・文言。
 *   OFF のときは 1 バイトも同じ判断（SD1 の関数は呼ばれない・getstory も増えない）。
 * kill: localStorage v292DfixDL2Off='1' → HOME は従来の削除に戻る（古い計画の隔離は fix587 側で常に効く）。
 * 観測: window.__v292DfixDL2.status()
 * ===================================================================== */
(function () {
  'use strict';
  function ui4bOff(){ try { return localStorage.getItem('v292DfixUI4bOff') === '1'; } catch(e){ return true; } }   /* ★UI4b */
  if (window.__v292DfixDL2) return;
  var VERSION = 'DL2-sd1-hold';   /* ★DELALL: stuck list scoped to the current account's server list */   /* r1n (BUNDLE34): narrow-screen entry label + 44px target (T1) */
  var TAG = '[v292DfixDL2]';
  var cs = null; try { cs = document.currentScript; } catch (e) { cs = null; }
  var MODE = (cs && cs.getAttribute && cs.getAttribute('data-dl2') === 'index') ? 'index' : 'home';
  function lsg(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function off() { return lsg('v292DfixDL2Off') === '1'; }
  /* ★SD1: 既定 ON（laneSAVE1・GPT #127-TN「SD1 条件付き GO・既定 ON」。Worker deletestory2 は rev+hash+authority+deleted=0 を
     1 本の UPDATE の WHERE で照合する＝確認と書き込みの間に保存が着地しても墓標は書かれない。v46.45-lim1 で確認済み）。
     kill: localStorage v292DfixSD1Off='1' → HEAD と同じ判断（v292DfixSD1On はもう使わない）。 */
  function sd1On() { return lsg('v292DfixSD1Off') !== '1'; }
  var SD1_AHEAD = 'この端末に、まだクラウドへ保存されていないターンがあります（この端末 {L} ターン・クラウド {S} ターン）。物語を開いて保存が終わってから、もう一度削除してください。何も変わっていません。';
  var SD1_DIFF = 'この端末の物語の内容が、クラウドの内容と違います（保存がまだ終わっていない可能性があります）。物語を開いて保存が終わってから、もう一度削除してください。何も変わっていません。';
  var sd1 = { rowsBlocked: 0, checks: 0, ahead: 0, differs: 0, changed: 0, readFail: 0, passed: 0, noLocal: 0, unreadable: 0, last: null };
  var SD1_HOLD = 'この端末の保存状態を確認できないため削除を保留しました。保存や復元を確認してから、もう一度お試しください。';
  function sd1Local(id, prior) {
    try {
      var why = W697().legacyHold(id, true);
      if (why && !(M && M.kind === 'stuck' && (why === 'blocked' || why === 'pending'))) return { body: 'hold' };
      if (localStorage.getItem('v292Dfix402_f697p_' + id) !== null || localStorage.getItem('v292Dfix945_rescue_' + id) !== null) return { body: 'hold' };
      var marker = svc().dl2LocalUnsynced(id), raw = localStorage.getItem('chr6_slot_' + id);
      if (marker && (marker !== 'DIRTY_LOCAL' || raw == null)) return { body: 'hold' };
    } catch (e) { return { body: 'unreadable' }; }
    if (prior && prior.raw === raw && prior.dirty === !!marker) return prior;
    if (raw == null) return { body: 'absent' };
    var d = null; try { d = JSON.parse(raw); } catch (e) { d = null; }
    if(d?.turns?.cloudTurns===1){
      const t=d.turns
      if(marker||t.length!==t.count||t.prefix!==t.count||t.suffix!==0||!Array.isArray(t.turns)||t.turns.length)return {body:'hold'}
      return {body:'folded',turns:t,raw,dirty:false}
    }
    if(!Array.isArray(d?.turns))return {body:'unreadable'};
    return { body: 'present', turns: d.turns, raw: raw, dirty: !!marker };
  }
  /* 送る直前の確認。cb(null) = 送ってよい / cb({ code, text, recheck }) = 送らない */
  function sd1Verify(r, cb) {
    sd1.checks++;
    function hold() { cb({ code: 'sd1-local-hold', text: SD1_HOLD, recheck: true }); }
    var loc = sd1Local(r.id);
    if (loc.body === 'unreadable') { sd1.unreadable++; sd1.last = { code: 'local-unreadable', t: Date.now() }; return hold(); }
    if (loc.body !== r.localBody || !!loc.dirty !== r.localDirty || loc.body === 'hold') return hold();
    if (loc.body === 'absent') { sd1.noLocal++; sd1.last = { code: 'no-local', t: Date.now() }; cb(null); return; }
    var W0 = W697(); if (!W0 || typeof W0.getStoryV2Once !== 'function') { sd1.readFail++; cb({ code: 'sd1-no-port', text: '削除の前の確認ができませんでした。何も変わっていません。少し待ってから「確認し直す」を押してください。', recheck: true }); return; }
    try {
      W0.getStoryV2Once(r.id, async function (x, err) {
        try {
          var j = (x && x.j) || {};
          if (err || !x || x.status !== 200 || j.ok !== true) { sd1.readFail++; sd1.last = { code: 'read-fail', status: x && x.status, t: Date.now() }; cb({ code: 'sd1-read-fail', text: '削除の前にクラウドの内容を確認できませんでした。何も変わっていません。少し待ってから「確認し直す」を押してください。', recheck: true }); return; }
          if (j.deleted === true || +j.rev !== r.basis.rev || String(j.serverHash || '') !== String(r.basis.serverHash || '')) {
            sd1.changed++; sd1.last = { code: 'changed', t: Date.now() }; cb({ code: 'sd1-changed', text: '別の端末で更新されています。何も変わっていません。「確認し直す」でもう一度確認してください。', recheck: true }); return; }
          var rec = j.record, b = rec && rec.body, st = (b && Object.prototype.toString.call(b.turns) === '[object Array]') ? b.turns : [];
          if(loc.body==='folded'){
            if(j.id!==r.id||j.deleted!==false||j.authority!=='canonical'||!Array.isArray(b?.turns)||
               loc.turns.count!==st.length||!await W0.validSnapshot(r.id,j))return hold()
            const proof=await window.__v292DfixSTORE1b?.restoreProof(r.id)
            if(proof?.rev!==j.rev||proof.fp!==j.serverHash||sd1Local(r.id,loc)!==loc)return hold()
            sd1.passed++;sd1.last={code:'pass',local:st.length,server:st.length,t:Date.now()}
            return cb(null)
          }
          if (sd1Local(r.id, loc) !== loc) return hold();
          var lt = loc.turns;
          if (lt.length > st.length) { sd1.ahead++; sd1.last = { code: 'device-ahead', local: lt.length, server: st.length, t: Date.now() }; cb({ code: 'sd1-device-ahead', text: SD1_AHEAD.replace('{L}', lt.length).replace('{S}', st.length), recheck: true }); return; }
          for (var i = 0; i < lt.length; i++) {
            if (W0.canonicalString(lt[i]) !== W0.canonicalString(st[i])) { sd1.differs++; sd1.last = { code: 'device-differs', at: i, t: Date.now() }; cb({ code: 'sd1-device-differs', text: SD1_DIFF, recheck: true }); return; }
          }
          sd1.passed++; sd1.last = { code: 'pass', local: lt.length, server: st.length, t: Date.now() };
          if (free2On()) r.sd1Pass = { title: (rec && typeof rec.title === 'string') ? rec.title : null, mem: !!(rec && rec.sidecar && typeof rec.sidecar === 'object' && Object.prototype.hasOwnProperty.call(rec.sidecar, 'memoryV1')) };   /* ★FREE2d: サーバーの行が memoryV1 を持つか */   /* ★FREE2: 確認が通った行の印（メモリだけ） */
          cb(null);
        } catch (e2) { sd1.readFail++; cb({ code: 'sd1-threw', text: '削除の前の確認ができませんでした。何も変わっていません。', recheck: true }); }
      });
    } catch (e) { sd1.readFail++; cb({ code: 'sd1-threw', text: '削除の前の確認ができませんでした。何も変わっていません。', recheck: true }); }
  }
  /* ★FREE2（laneFREE2・既定 OFF: localStorage v292DfixFREE2On='1' のときだけ。kill v292DfixFREE2Off='1' が勝つ。OFF は何も読まない・書かない）
     公式の削除（SD1 の確認が通り、deletestory2 が 200 で成立し、この端末の墓標も立った）の直後に、同期の印が DIRTY_INTENT / DIRTY_LOCAL の物語だけ:
     この端末の全体（fix697.projectionV2＋deleted＋サーバーの title）の SHA-256 が、Worker が返した墓標の hash と 1 文字も違わないとき、
     証明 v292DfixFREE2_proofs[id] = { v:1, h, rev, at, mk, jr } を残す（h = 墓標の hash、mk = その時の印の指紋、jr = 送信の記録 f697p の指紋か null。題名・本文は入れない）。
     STORE1b（空き容量のシート）がこの証明と、消す時点のサーバーの墓標・端末の全体をもう一度突き合わせる。ここでは何も消さない。
     印が CLEAN の物語は証明が要らない（従来どおりシートに出る）。違った・作れなかった物語は証明なし＝従来どおり対象外。通信は増えない。 */
  var F2_KEY = 'v292DfixFREE2_proofs', F2_MAX = 100;
  function acNote() { try { var A = window.__v292DfixSTORE1b, ac = (A && typeof A.autoclean === 'function') ? A.autoclean() : null;
    if (!ac || ac.on !== true || !(+ac.days >= 0) || ac.days === null || ac.days === '') return '';   /* ★AUTOCLEAN1 r5: 日数の鍵で 0 日もあり得る（0 のとき行を隠さない） */
    return '<p id="dl2auto">' + (+ac.days === 0 ? '削除の後' : '削除から ' + (+ac.days) + ' 日たった後') + '、この端末でホームを開いたときに、この端末に残る写しと巻き戻し用の控えを順に自動で消します（サーバーで削除済みと確認できた物語だけ。確認できないときは消しません）。</p>'; } catch (e) { return ''; } }
  function free2On() { return lsg('v292DfixFREE2Off') !== '1'; }   /* ★FREE2c (GPT #127-TV 2): 既定 ON。kill v292DfixFREE2Off='1'。v292DfixFREE2On は読まない */
  var free2 = { tried: 0, recorded: 0, clean: 0, differs: 0, skipped: 0, last: null };
  function free2Note(id, code) { free2.last = { code: code, t: Date.now() }; if (code === 'recorded') free2.recorded++; else if (code === 'clean-no-proof-needed') free2.clean++; else if (code === 'content-differs') free2.differs++; else free2.skipped++; }
  function free2Record(r, j, a) {
    try {
      if (!free2On()) return Promise.resolve();
      free2.tried++;
      if (!r || !r.sd1Pass || typeof r.sd1Pass.title !== 'string') { free2Note(r && r.id, 'no-sd1-pass'); return Promise.resolve(); }
      if (!a || a.ok !== true || a.code !== 'tombstoned') { free2Note(r.id, 'no-local-tombstone'); return Promise.resolve(); }
      var h = String((j && j.serverHash) || ''), rev = j && +j.rev;
      if (!/^[0-9a-f]{64}$/.test(h) || !(rev >= 1) || j.recordSchema !== 2) { free2Note(r.id, 'no-server-hash'); return Promise.resolve(); }
      var raw = lsg('v292Dfix402_f781g_' + r.id), mo = null; try { mo = raw == null ? null : JSON.parse(raw); } catch (e0) { mo = null; }
      if (raw == null || (mo && mo.state === 'CLEAN' && !mo.inFlightSave)) { free2Note(r.id, 'clean-no-proof-needed'); return Promise.resolve(); }
      if (!mo || (mo.state !== 'DIRTY_INTENT' && mo.state !== 'DIRTY_LOCAL')) { free2Note(r.id, 'marker-state'); return Promise.resolve(); }
      var S = null; try { S = window.__v292DfixSTORE1b; } catch (e1) { S = null; }
      if (!S || typeof S.free2Hash !== 'function') { free2Note(r.id, 'no-store1b'); return Promise.resolve(); }
      return Promise.resolve(S.free2Hash(r.id, r.sd1Pass.title, r.sd1Pass.mem ? { mem: true } : undefined)).then(function (x) {   /* ★FREE2d */
        if (!x || !x.h) { free2Note(r.id, 'no-hash'); return; }
        if (x.h !== h) { free2Note(r.id, 'content-differs'); return; }
        if (x.same !== true || typeof x.mk !== 'string' || lsg('v292Dfix402_f781g_' + r.id) !== raw) { free2Note(r.id, 'marker-moved'); return; }
        var all = null; try { all = JSON.parse(lsg(F2_KEY) || '{}'); } catch (e2) { all = null; }
        if (!all || typeof all !== 'object' || Object.prototype.toString.call(all) === '[object Array]') all = {};
        all[r.id] = { v: 1, h: h, rev: rev, at: Date.now(), mk: x.mk, jr: (typeof x.jr === 'string') ? x.jr : null };   /* jr = その時に残っていた送信の記録（f697p）の指紋 */
        var ks = Object.keys(all);
        if (ks.length > F2_MAX) { ks.sort(function (p, q) { return (+(all[p] && all[p].at) || 0) - (+(all[q] && all[q].at) || 0); }); for (var i = 0; i < ks.length - F2_MAX; i++) delete all[ks[i]]; }
        try { localStorage.setItem(F2_KEY, JSON.stringify(all)); free2Note(r.id, 'recorded'); } catch (e3) { free2Note(r.id, 'write-failed'); }
      }, function () { free2Note(r.id, 'threw'); });
    } catch (e) { return Promise.resolve(); }
  }
  var PROTECT = { smv6r10s7u9: 1 };   /* Owner 2026-11-11: smv82tjjai8・smv92e8vv1f の保護を外した（Worker v46.44b） */ //   /* 表示用。最終の関所は Worker（env で外せない） */
  var st = { version: VERSION, mode: MODE, opened: 0, sends: 0, accepted: 0, reconciles: 0, results: [],
             receive: { runs: 0, applied: 0, resolved: 0, conflicts: 0, skipped: 0, last: null },
             guardRefused: 0, guardClicks: 0, wrapped: false, lastWhy: null };
  function note(o) { try { o.t = Date.now(); st.results.push(o); if (st.results.length > 40) st.results.shift(); } catch (e) {} }
  function svc() { try { return window.__chronicleStoryLifecycle || null; } catch (e) { return null; } }
  function W697() { try { return window.__v292Dfix697 || null; } catch (e) { return null; } }
  function A893() { try { return window.__v292Dfix893 || null; } catch (e) { return null; } }
  function bridge() { try { return window.__v292DhomeDL2 || null; } catch (e) { return null; } }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function allowed() {
    var F = null; try { F = window.__v292Dfix933; } catch (e) { F = null; }
    if (!F || typeof F.status !== 'function') return false;          /* 判定できない = 使わせない（fail-closed） */
    try { return F.status().allowed === true; } catch (e) { return false; }
  }
  function active() {
    if (off() || MODE !== 'home') return false;
    var A = A893(); if (!(A && A.active)) return false;               /* アカウント方式（cookie session）の画面だけ */
    var W = W697();
    if (!W || typeof W.deleteStory2Once !== 'function' || typeof W.listShadowBasisOnce !== 'function' || typeof W.getStoryV2Once !== 'function') return false;
    var s = svc(); if (!s || typeof s.acceptServerTombstone !== 'function' || typeof s.dl2QuarantinedPlans !== 'function') return false;
    return true;
  }
  function who() {
    return fetch('/api/auth/me', { method: 'GET', credentials: 'same-origin', cache: 'no-store', headers: { 'x-chronicle-csrf': '1' } })
      .then(function (r) { return r.ok ? r.json() : null; }, function () { return null; })
      .then(function (j) { return (j && j.ok === true && j.accountId) ? String(j.accountId) : null; }, function () { return null; });
  }
  /* ★VDEL1（GPT #127-VB 6 の先に塞げる部分・既定 ON・kill v292DfixVDEL1Off='1'）: Vault v2 を解錠している間は fix889 の隠し一覧から外れるため、
     この一般の削除シートが Vault で隠した物語を断れず、SD1 の送信前の確認が getstory で本文を取り寄せていた（そのあと Worker の deletestory2 は 409 で断る）。
     そこで VAULTGUARD1 と同じ情報源（vault2status の hiddenIds・本文なし・id だけ）を、シートを開くときと送る直前の両方で読み、隠した id は getstory より前で断る。
     解錠中なのに隠した id が分からない・不完全・応答の形が違う → 全部断る（fail-closed）。Vault v2 を使っていない（応答が ok でなく、金庫なし）→ 今までどおり。
     施錠中: 隠した物語はサーバーの一覧に出ないので、今までどおり「一覧に無い物語は削除しない」で断る。隠した id はメモリだけ（記録・画面には出さない）。 */
  var VD_OFF = 'v292DfixVDEL1Off', VD_MSG = 'Vault で隠した物語は、隠すのをやめてから削除してください。何も変わっていません。', VD_UNK = 'Vault の状態を確認できないため、削除できません（何も送っていません）。';
  function vdOn() { return lsg(VD_OFF) !== '1'; }
  function vdUiHasVault() { try { var U = window.__v292Dvault2Ui, s = (U && typeof U.status === 'function') ? U.status() : null; return !!(s && s.hasVault === true); } catch (e) { return true; } }
  function vdFetch() {
    if (!vdOn()) return Promise.resolve(null);
    function mk(state, ids) { var o = null; if (ids) { o = {}; for (var i = 0; i < ids.length; i++) if (ids[i] != null) o[String(ids[i])] = 1; } return { state: state, ids: o }; }
    return Promise.resolve().then(function () {
      return fetch('/api/save', { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'x-chronicle-csrf': '1' }, body: JSON.stringify({ op: 'vault2status' }) });
    }).then(function (r) { return r && r.ok ? r.json() : null; }).then(function (j) {
      if (!j || j.ok !== true) return mk(vdUiHasVault() ? 'unknown' : 'none', null);
      if (typeof j.unlocked !== 'boolean') return mk('unknown', null);
      if (j.unlocked !== true) return mk(j.hasVault === true ? 'locked' : 'none', null);
      if (!Array.isArray(j.hiddenIds) || j.hiddenComplete === false) return mk('unknown', null);
      return mk('unlocked', j.hiddenIds);
    }, function () { return mk(vdUiHasVault() ? 'unknown' : 'none', null); });
  }
  function vdWhy(id, V) { if (!V) return null; if (V.state === 'unknown') return VD_UNK; if (V.state === 'unlocked' && V.ids && V.ids[String(id)] === 1) return VD_MSG; return null; }
  function listBasis() {
    return new Promise(function (res) {
      var W = W697();
      if (!W || typeof W.listShadowBasisOnce !== 'function') { res({ ok: false, code: 'NO_PORT' }); return; }
      try { W.listShadowBasisOnce(function (rows, err, status) { res(rows ? { ok: true, rows: rows } : { ok: false, code: err || 'LIST_FAIL', status: status || 0 }); }); }
      catch (e) { res({ ok: false, code: 'THREW' }); }
    });
  }
  function readMeta() {
    try {
      var raw = localStorage.getItem('chr6_slots_meta'), rows = raw === null ? [] : JSON.parse(raw);
      return Array.isArray(rows) ? rows : null;
    } catch (e) { return null; }
  }
  function indexMeta(rows) {
    var byId = Object.create(null);
    for (var m of rows) if (m && m.id != null && !byId[m.id]) byId[m.id] = m;
    return byId;
  }
  function localTurns(id) { try { var d = JSON.parse(lsg('chr6_slot_' + id) || 'null'); return (d && Array.isArray(d.turns)) ? d.turns.length : 0; } catch (e) { return 0; } }
  /* ★VAULTUNI1: VAULTGATE2 の共通判定。隠した物語は今までどおり断る。分からない → シートを開く前と送る直前に待ってから確かめ直し、まだ分からなければ断る（何も送らない） */
  var DL_HOLD = 'Vault の状態をまだ確認できないため、いまは削除できません（何も送っていません）。少し待ってから「確かめ直す」を押してください。';
  function dlUni() { try { var U = window.__v292DfixVAULTUNI1; return (U && U.on()) ? U : null; } catch (e) { return null; } }
  function vaultHidden(id) {
    try { var U = dlUni(); if (U && U.del(id, 'dl2') === 'vault') return true; } catch (eU) { return true; }
    try { var F = window.__v292Dfix889; if (F && typeof F.isHidden === 'function' && F.isHidden(id)) return true; } catch (e) { return true; }
    try { var o = JSON.parse(lsg('chr6_vault_hidden') || 'null'); var a = (o && Array.isArray(o.hidden)) ? o.hidden : []; for (var i = 0; i < a.length; i++) if (String(a[i]) === String(id)) return true; } catch (e) {}
    return false;
  }
  function dt(ms) { return ms ? new Date(ms).toLocaleString('ja-JP', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'; }

  /* ================================================================ sheet (in-page) */
  var SHEET = 'dl2sheet', STY = 'dl2style';
  function ensureStyle() {
    if (document.getElementById(STY)) return;
    var s = document.createElement('style'); s.id = STY;
    s.textContent =
      '#' + SHEET + '{position:fixed;inset:0;z-index:100002;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.72);padding:16px;box-sizing:border-box}' +
      '#' + SHEET + ' .dl2card{background:#1b1b20;color:#f2f2f4;border:1px solid #3a3a44;border-radius:12px;width:100%;max-width:520px;padding:18px;box-sizing:border-box;font-size:14px;line-height:1.7;max-height:calc(100vh - 32px);overflow:auto}' +
      '#' + SHEET + ' h2{margin:0 0 8px;font-size:17px}' +
      '#' + SHEET + ' p{margin:0 0 8px;font-size:13px;color:#c8c8d0}' +
      '#' + SHEET + ' .dl2soft{color:#ffcf7a;background:#2a2318;border:1px solid #574524;border-radius:8px;padding:8px 10px;font-size:12.5px;margin:0 0 10px}' +
      '#' + SHEET + ' .dl2msg{font-size:13px;margin:8px 0;color:#e8e8ee;min-height:1.2em}' +
      '#' + SHEET + ' .dl2row{border:1px solid #33333c;border-radius:8px;padding:8px 10px;margin:6px 0;display:flex;gap:10px;align-items:flex-start}' +
      '#' + SHEET + ' .dl2row.off{opacity:.62}' +
      '#' + SHEET + ' .dl2row .t{font-weight:600}' +
      '#' + SHEET + ' .dl2row .s{font-size:12px;color:#a8a8b4}' +
      '#' + SHEET + ' .dl2row .w{font-size:12px;color:#ffcf7a}' +
      '#' + SHEET + ' .dl2row .r{font-size:12.5px;margin-top:2px}' +
      '#' + SHEET + ' .dl2row .r.ok{color:#9be3a8}#' + SHEET + ' .dl2row .r.ng{color:#ff9d9d}' +
      '#' + SHEET + ' .dl2btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}' +
      '#' + SHEET + ' button{font:inherit;border-radius:8px;border:1px solid #4a4a56;background:#2a2a32;color:#f2f2f4;padding:8px 12px;cursor:pointer}' +
      '#' + SHEET + ' button.dl2go{background:#7a2d2d;border-color:#a04040}' +
      '#' + SHEET + ' button:disabled{opacity:.45;cursor:default}' +
      '#' + SHEET + ' a.dl2home{display:inline-block;border-radius:8px;border:1px solid #4a4a56;background:#2a2a32;color:#f2f2f4;padding:8px 12px;text-decoration:none}' +
      '#dl2-bar{position:fixed;left:0;right:0;bottom:0;z-index:9999;padding:9px 14px;background:#12283a;color:#cfe4f3;font-size:13px;line-height:1.6;border-top:1px solid #285a7a;text-align:center}' +
      '#dl2-bar button{margin-left:8px;background:transparent;border:1px solid #4d7fa0;border-radius:6px;color:inherit;cursor:pointer;font-size:12.5px;padding:2px 8px}' +
      '#dl2BulkBtn{margin-left:10px;font-size:12px;padding:3px 9px;border-radius:6px;border:1px solid #555;background:transparent;color:inherit;cursor:pointer;vertical-align:middle}' +
      '@media(max-width:980px){#dl2BulkBtn{min-height:44px;min-width:44px;padding:8px 14px;font-size:14px;border-radius:8px}}';   /* ★T1: iPhone touch target */
    (document.head || document.documentElement).appendChild(s);
  }
  var M = null;   /* 開いているシートの model（メモリだけ。表示基準は保存しない） */
  function closeSheet() { var e = document.getElementById(SHEET); if (e && e.parentNode) e.parentNode.removeChild(e); M = null; }
  function checkedRows() { return M ? M.rows.filter(function (r) { return r.checked && r.ready && !r.done; }) : []; }
  function renderSheet() {
    if (!M) return;
    ensureStyle();
    var box = document.getElementById(SHEET);
    if (!box) { box = document.createElement('div'); box.id = SHEET; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); document.body.appendChild(box); box.addEventListener('click', onSheetClick); box.addEventListener('change', onSheetChange); }
    var h = '<div class="dl2card">';
    if (M.kind === 'index') {
      h += '<h2>物語の削除はホームから</h2><p>ゲーム画面とギャラリーからは物語を削除できません。ホーム（物語の一覧）の「一覧から削除」を使ってください。</p>' +
           '<div class="dl2btns"><a class="dl2home" href="home.html">ホームを開く</a><button data-dl2="close">閉じる</button></div></div>';
      box.innerHTML = h; return;
    }
    h += '<h2>物語を一覧から削除する</h2>' +
         '<div class="dl2soft" id="dl2warn" role="note">この操作で物語は一覧から削除されます。現在、一覧へ戻す機能はありません。サーバー上のデータを直ちに完全消去する操作ではありません。</div>' +   /* ★T2 (GPT #127-GL): required warning, exact text */
         '<p>選んだ物語を、この端末・ほかの端末・クラウドの物語の一覧から外します。</p>' +
         acNote() +   /* ★AUTOCLEAN1: この端末に残る写しと控えの自動の片づけ（STORE1b の AUTOCLEAN1 が有効なときだけ・kill → 何も足さない＝土台の文面） */
         /* ★UI4b (2026-11-12 Owner): 2 枚目の注意（裁定なし）は #dl2warn と同じ内容で、「控えはこの端末に残ります」は STORE1b 以後いつも正しいとは限らないため外す。
            #dl2warn（#127-GL）と #dl2undo（#127-SC）は変えない。kill: localStorage v292DfixUI4bOff='1' → 従来どおり出す。 */
         (ui4bOff() ? '<div class="dl2soft">これは一覧から外す操作です。データを完全に消すものではありません（本文の控えはクラウドとこの端末に残ります）。一覧へ戻す画面はまだありません。</div>' : '');
    if (M.kind === 'stuck') h += '<p>以前に削除しようとして止まっている物語です。いまのサーバーの状態を表示しています。削除するものだけを選んでください。</p>';
    if (M.kind === 'bulk') h += '<p>削除する物語だけを選んでください。1件だけ選んで削除することもできます。</p>';
    if (M.kind === 'picked' && M.phase === 'ready') {
      var held = M.rows.filter(r => !r.ready).length;
      h += '<p>選択 ' + M.rows.length + '件　削除対象 ' + checkedRows().length + '件' + (held ? '　保留 ' + held + '件' : '') + '</p>';
    }
    h += '<div class="dl2msg" id="dl2msg">' + esc(M.msg || '') + '</div>';
    for (var i = 0; i < M.rows.length; i++) {
      var r = M.rows[i], can = r.ready && !r.done && M.phase === 'ready';
      h += '<div class="dl2row' + (r.ready ? '' : ' off') + '" data-row="' + esc(r.id) + '">' +
           '<input type="checkbox" data-dl2chk="' + esc(r.id) + '"' + (r.checked && r.ready && !r.done ? ' checked' : '') + (can ? '' : ' disabled') + ' aria-label="選ぶ">' +
           '<div style="flex:1;min-width:0"><div class="t">' + esc(r.title) + '</div>' +
           '<div class="s">ターン ' + esc(r.turns) + '・最終更新 ' + esc(dt(r.updatedAt)) + '</div>';
      if (r.reason) h += '<div class="w">' + esc(r.reason) + '</div>';
      for (var w = 0; w < r.warn.length; w++) h += '<div class="w">' + esc(r.warn[w]) + '</div>';
      if (r.result) h += '<div class="r ' + (r.result.ok ? 'ok' : 'ng') + '" data-dl2res="' + esc(r.id) + '">' + esc(r.result.text) + '</div>';
      if (r.retryable && M.phase === 'done') h += '<div><button data-dl2retry="' + esc(r.id) + '">もう一度送る</button></div>';
      h += '</div></div>';
    }
    var n = checkedRows().length;
    if (M.phase === 'ready' && n) {   /* ★DELALL r2 (GPT #127-SC): 送る直前に、消す物語の名前と「元に戻せない」をはっきり出す（owner も知人も同じ表示） */
      var cr = checkedRows(), nm = [];
      for (var q = 0; q < cr.length && q < 5; q++) nm.push('「' + esc(cr[q].title) + '」');
      h += '<div class="dl2soft" id="dl2undo" role="note"><b>削除する物語：</b>' + nm.join('') + (cr.length > 5 ? ' ほか ' + (cr.length - 5) + ' 件' : '') +
           '<br>削除した物語は、ご自身では元に戻せません。名前を確かめてから削除してください。</div>';
    }
    h += '<div class="dl2btns">';
    if (M.phase === 'ready') h += '<button class="dl2go" data-dl2="go"' + (n ? '' : ' disabled') + '>選んだ ' + n + ' 件を一覧から削除する</button><button data-dl2="close">やめる</button>';
    else if (M.phase === 'sending' || M.phase === 'loading') h += '<button disabled>' + (M.phase === 'sending' ? '送信中…' : '確認中…') + '</button>';
    else {
      if (M.rows.some(function (x) { return x.recheck; })) h += '<button data-dl2="recheck">' + (M.kind === 'picked' ? '閉じて選び直す' : '確認し直す') + '</button>';
      h += '<button data-dl2="close">閉じる</button>';
    }
    h += '</div></div>';
    box.innerHTML = h;
  }
  function onSheetChange(e) {
    var t = e.target; if (!M || !t || !t.getAttribute) return;
    var id = t.getAttribute('data-dl2chk'); if (id == null) return;
    for (var i = 0; i < M.rows.length; i++) if (M.rows[i].id === id && M.rows[i].ready && M.phase === 'ready') M.rows[i].checked = !!t.checked;
    renderSheet();
  }
  function onSheetClick(e) {
    var t = e.target; if (!t || !t.getAttribute) return;
    var a = t.getAttribute('data-dl2');
    if (a === 'close') return dismiss();
    if (a === 'go') { confirmSend(); return; }
    if (a === 'recheck') { if (M.kind === 'picked') return dismiss(); var k = M.kind, ids = M.rows.map(function (r) { return r.id; }); var ch = M.changed; closeSheet(); if (ch) afterChange(); openFlow(k, ids, false); return; }
    var rid = t.getAttribute('data-dl2retry');
    if (rid != null) { retryOne(rid); return; }
  }

  /* ================================================================ rows */
  function buildRow(id, srv, preCheck, m) {
    var tomb = !!(m && m.deleted === true);
    var r = { id: String(id), title: (srv && srv.title) || (m && (m.name || m.title)) || '（無題）',
              turns: srv ? srv.turnCount : localTurns(id), updatedAt: srv ? srv.updatedAt : (m && m.updatedAt ? Date.parse(m.updatedAt) || 0 : 0),
              srv: srv || null, kind: 'server', ready: false, reason: null, warn: [], checked: false, basis: null,
              deleteOpId: null, result: null, retryable: false, recheck: false, done: false };
    if (PROTECT[r.id] === 1) r.reason = '保護されている物語のため削除できません。';
    else if (vaultHidden(r.id)) r.reason = '隠している物語は削除できません。先に「隠すのをやめる」を行ってください。';
    else if (dlUni() && dlUni().del(r.id, 'dl2') === 'hold') { r.reason = DL_HOLD; st.vuHold = (st.vuHold || 0) + 1; }   /* ★VAULTUNI1 */
    else if (M && vdWhy(r.id, M.vd)) { r.reason = vdWhy(r.id, M.vd); st.vdRefused = (st.vdRefused || 0) + 1; }   /* ★VDEL1 */
    /* ★サーバの一覧に無い物語は削除しない。Vault v2 で隠した物語は施錠中の一覧に出ず、getstory も「無い」と同じ形で答えるので、
       「この端末だけの物語」と区別できない（D5）。端末の推測では消さない（D3）。 */
    else if (!srv) r.reason = 'クラウドでこの物語を確認できないため、ここでは削除できません（隠している物語の可能性もあります）。';
    else if (srv.deleted) {
      /* ★★DP3（BUNDLE35b・GPT #127-GS・既定 OFF / 有効化 v292DfixDP3On='1'）: サーバーではもう削除済みなのに、この端末の一覧にだけ残っている物語
         （受け取り側で「未保存の変更がある」として残したもの）を、Owner がこの端末で選んだときだけ、この端末の一覧からも外せるようにする。
         ・サーバーへ削除の要求は送らない（fix587.acceptServerTombstone が getstory を 1 回読み、削除済みを確かめてから meta に墓標を立てる）。
         ・本文・サイドストアはこの端末に残す（従来の「この端末で削除」と同じ allowDirty の扱い）。
         ・以前は「サーバーではすでに削除されています。」と出るだけで選べず、一覧から外す方法が無かった。
         ・#127-GS: 未保存の変更を戻す道（復旧の経路）が確かめられていないので、既定では OFF（従来どおり選べない）。 */
      var dp3on = false; try { dp3on = localStorage.getItem('v292DfixDP3On') === '1'; } catch (e3) { dp3on = false; }
      if (dp3on && m && !tomb && !srv.locked) {
        r.ready = true; r.kind = 'localOnly';
        r.basis = Object.freeze({ rev: srv.rev, serverHash: srv.serverHash, authority: srv.authority });
        r.warn.push('この物語は、ほかの端末ですでに削除されています。この端末の一覧からも外します（サーバーへは何も送りません）。');
        var s3 = svc(), u3 = null;
        try { u3 = (s3 && typeof s3.dl2LocalUnsynced === 'function') ? s3.dl2LocalUnsynced(r.id) : null; } catch (e4) { u3 = 'MARKER_UNREADABLE'; }
        if (u3) r.warn.push('この端末に、まだクラウドへ保存されていない変更があります。一覧から外すとその変更も見えなくなります（この端末の控えには残ります）。');
      } else r.reason = 'サーバーではすでに削除されています。';
    }
    else if (srv.locked) r.reason = 'パスコード付きの物語は削除できません。先にパスコードを外してください。';
    else if ((srv.authority !== 'shadow' && srv.authority !== 'canonical') || !srv.serverHash) r.reason = 'この物語はいまは削除できない状態です。';
    else {
      var loc = sd1On() ? sd1Local(r.id) : null;
      if (loc && (loc.body === 'hold' || loc.body === 'unreadable')) r.reason = SD1_HOLD;
      else if (loc && loc.turns && loc.turns.length > srv.turnCount) {
        sd1.rowsBlocked++;
        r.reason = SD1_AHEAD.replace('{L}', loc.turns.length).replace('{S}', srv.turnCount); r.sd1 = 'device-ahead';
      } else {
        r.ready = true;
        r.basis = Object.freeze({ rev: srv.rev, serverHash: srv.serverHash, authority: srv.authority });
        r.localBody = loc && loc.body;
        r.localDirty = !!(loc && loc.dirty);
        if (loc ? loc.dirty : (m && !tomb && svc().dl2LocalUnsynced(r.id))) r.warn.push('この端末に、まだクラウドへ保存されていない変更があります。削除するとその変更も一覧から見えなくなります（この端末の控えには残ります）。');
      }
    }
    r.checked = !!(r.ready && preCheck);
    return r;
  }
  function blocked(msg) { if (!M) return; M.phase = 'done'; M.msg = msg; st.lastWhy = msg; renderSheet(); }
  function openFlow(kind, ids, preCheck, choice) {
    st.opened++;
    var uniq = [], seen = {};
    for (var i = 0; i < ids.length; i++) { var s0 = String(ids[i]); if (s0 && !seen[s0]) { seen[s0] = 1; uniq.push(s0); } }
    M = { kind: kind, rows: [], phase: 'loading', msg: 'サーバーの状態を確認しています…', a0: null, changed: false, ids: uniq };
    renderSheet();
    if (!active()) { blocked('この画面では、いまは物語を一覧から削除できません。物語はそのまま残っています。'); return Promise.resolve(false); }
    if (!allowed()) { blocked('いまは物語の削除を使えません。作った物語は保存されたままです。'); return Promise.resolve(false); }
    var mine = M;
    return Promise.all([who(), listBasis(), vdFetch(), dlUni() ? dlUni().wait(uniq, 8000) : null]).then(function (x) {   /* ★VDEL1 */   /* ★VAULTUNI1: 判定が取れるまで少し待つ */
      if (M !== mine) return false;
      var a0 = x[0], L = x[1]; M.vd = x[2];
      if (!a0) { blocked('ログインの状態を確認できないため、削除できません（何も送っていません）。'); return false; }
      if (!L.ok) { blocked('サーバーの状態を確認できないため、削除できません（何も送っていません）。'); return false; }
      if (choice && (choice.account !== a0 || !choice.current())) {
        blocked('一覧が更新されました。もう一度、物語を選んでください。'); return false;
      }
      M.a0 = a0;
      var byId = {}; for (var j = 0; j < L.rows.length; j++) byId[L.rows[j].id] = L.rows[j];
      if (kind === 'stuck') uniq = uniq.filter(function (id) { return !!byId[id]; });   /* ★DELALL: a stuck plan whose story is not on this account's server list is not shown */
      var meta = readMeta();
      if (!meta && sd1On()) { blocked(SD1_HOLD); return false; }
      var index = indexMeta(meta || []);
      M.rows = uniq.map(function (id) {
        const r = buildRow(id, byId[id] || null, preCheck, index[id]);
        if (choice && r.ready) {
          const before = choice.rows.get(id);
          if (r.kind !== 'server' || !before || before.rev !== r.basis.rev || before.serverHash !== r.basis.serverHash)
            r.reason = '選択後に保存状態が変わりました。いったん閉じて、一覧を確認してください。';
          else if (r.localDirty) r.reason = SD1_HOLD;
          if (r.reason) r.ready = r.checked = false;
        }
        return r;
      });
      M.phase = 'ready';
      M.msg = M.rows.some(function (r) { return r.ready; }) ? '' : '削除できる物語がありません。';
      renderSheet();
      return true;
    });
  }

  /* ================================================================ send */
  function W() { return W697(); }
  function setRes(r, ok, text, extra) { r.result = { ok: !!ok, text: text }; if (extra) for (var k in extra) r[k] = extra[k]; note({ id: r.id, ok: !!ok, text: text, code: (extra && extra.code) || null }); }
  function accept(r, how, j) {
    var s = svc();
    return Promise.resolve(s.acceptServerTombstone(r.id, { source: 'dl2-delete', allowDirty: true })).then(function (a) {
      if (j && free2On()) { var a0 = a; return free2Record(r, j, a0).then(function () { return a0; }, function () { return a0; }); }   /* ★FREE2 */
      return a;
    }).then(function (a) {
      st.accepted++; r.done = true; r.retryable = false; M && (M.changed = true);
      var t = (how === 'already') ? '別の端末ですでに削除されていました。この端末の一覧からも外しました。' : '一覧から削除しました。';
      if (!a || !a.ok) t += '（この端末の一覧はまだ更新できていません。次にホームを開いたときにもう一度確かめます）';
      setRes(r, true, t, { code: how, local: a && a.code });
    }, function () { r.done = true; M && (M.changed = true); setRes(r, true, '一覧から削除しました（この端末の一覧は次にホームを開いたときに更新します）。', { code: how }); });
  }
  function reconcile(r) {
    st.reconciles++;
    return new Promise(function (res) {
      W().getStoryV2Once(r.id, function (x, err) {
        var j = (x && x.j) || {};
        if (err || !x || x.status !== 200 || j.ok !== true) {
          setRes(r, false, '削除の結果を確認できませんでした。何も変わっていない可能性があります。「確認し直す」で状態を見直してください。', { code: 'unknown', recheck: true }); res(); return;
        }
        if (j.deleted === true && (+j.rev === r.basis.rev + 1)) { accept(r, 'deleted').then(res); return; }
        if (j.deleted === true) { accept(r, 'already').then(res); return; }
        if (+j.rev === r.basis.rev && j.serverHash === r.basis.serverHash) {
          var t5 = r.last5xx ? 'サーバーが一時的に使えないか、まだこの削除に対応していません。何も変わっていません。少し待ってから「もう一度送る」を押せます。'
                             : '削除の要求がサーバーに届きませんでした。何も変わっていません。「もう一度送る」で同じ削除をもう一度送れます。';
          setRes(r, false, t5, { code: r.last5xx ? ('5xx:' + r.last5xx) : 'not-arrived', retryable: true }); res(); return;
        }
        setRes(r, false, '別の端末で更新されています。何も変わっていません。「確認し直す」でもう一度確認してください。', { code: 'changed', recheck: true }); res();
      });
    });
  }
  function handle(r, x, err) {
    if (err === 'NOT_LOGGED_IN') { setRes(r, false, 'ログインが切れています。何も送っていません。', { code: err }); return Promise.resolve(); }
    if (err || !x) { r.last5xx = null; return reconcile(r); }                     /* 応答を取り逃した → 読むだけで判定 */
    var j = x.j || {}, s = x.status, c = j.errorCode || null;
    if (s === 200 && j.ok === true && j.deleted === true) return accept(r, 'deleted', j);   /* ★FREE2: j = 成立した削除の応答（墓標の hash・rev） */
    if (s === 409 && c === 'already-deleted') return accept(r, (j.serverRev === r.basis.rev + 1) ? 'deleted' : 'already');
    if (s === 409 && /^(rev-mismatch|hash-mismatch|authority-mismatch|cas-lost|authority-unsupported)$/.test(String(c))) {
      setRes(r, false, '別の端末で更新されています。何も変わっていません。「確認し直す」でもう一度確認してください。', { code: c, recheck: true }); return Promise.resolve();
    }
    var msg = null;
    if (s === 409 && c === 'STORY_PROTECTED') msg = '保護されている物語のため削除できません。何も変わっていません。';
    else if (s === 409 && c === 'STORY_LOCKED') msg = 'パスコード付きの物語のため削除できません。何も変わっていません。';
    else if (s === 409 && c === 'STORY_UNAVAILABLE') msg = 'この物語は削除できません。何も変わっていません。';
    else if (s === 409 && c === 'CLIENT_SCHEMA_TOO_OLD') msg = 'この画面の版が古いため削除できません。ページを再読み込みしてください。何も変わっていません。';
    else if ((s === 409 && /^(TOMBSTONE_INVALID|blob-unparsable|tombstone-hash-degenerate)$/.test(String(c))) || s === 413) msg = 'サーバーでこの物語を安全に削除できない状態です。何も変わっていません。';
    else if (s === 409 && /^idem-/.test(String(c))) { setRes(r, false, 'サーバーで処理中か、確認が必要です。少し待ってから「確認し直す」を押してください。', { code: c, recheck: true }); return Promise.resolve(); }
    else if (s === 403) msg = 'いまは物語の削除を使えません。何も変わっていません。';
    else if (s === 503 && c === 'DELETE2_DISABLED') msg = '物語の削除は一時停止中です。何も変わっていません。';
    else if (s === 429) msg = '操作が続いたため、少し待ってからもう一度お試しください。何も変わっていません。';
    else if (s === 400 && c === 'bad-op') msg = 'サーバーがまだこの削除に対応していません。何も変わっていません。';
    else if (s === 404) msg = 'サーバーにこの物語が見つかりません。何も変わっていません。';
    else if (s === 401) msg = 'ログインが切れています。何も変わっていません。';
    if (msg) { setRes(r, false, msg, { code: c || String(s) }); return Promise.resolve(); }
    if (s >= 500) { r.last5xx = c || String(s); return reconcile(r); }           /* 結果が分からない → 読むだけで判定 */
    setRes(r, false, '削除できませんでした（' + (c || s) + '）。何も変わっていません。', { code: c || String(s) });
    return Promise.resolve();
  }
  function sendOne(r) {   /* ★VAULTUNI1: 送る直前に共通判定を確かめ直す（分からなければ待ち、それでも分からなければ送らない） */
    var U = dlUni(); if (!U) return sendOne1(r);
    var mine1 = M; if (M) { M.msg = '確認しています…'; renderSheet(); }   /* ★VAULTUNI1 r2: 待つ間は「確認しています」 */
    return U.wait([r.id], 8000).then(function () { return who(); }).then(function (a1) {
      if (!M || M !== mine1 || !a1 || a1 !== M.a0) { st.vuAcct = (st.vuAcct || 0) + 1; setRes(r, false, 'ログイン中のアカウントが変わったため、削除しませんでした（何も送っていません）。', { code: 'vaultuni1-account' }); return; }   /* ★VAULTUNI1 r2 (Fix 1): 待った後にアカウントを読み直す */
      if (M) { M.msg = '送信しています…'; renderSheet(); }
      var u = U.del(r.id, 'dl2'); if (u !== 'ok') { st.vuRefused = (st.vuRefused || 0) + 1; setRes(r, false, u === 'vault' ? VD_MSG : DL_HOLD, { code: 'vaultuni1-' + u }); return; } return sendOne1(r); });
  }
  function sendOne1(r) {
    if (vdOn()) return vdFetch().then(function (V) { var w = vdWhy(r.id, V); if (w) { st.vdRefused = (st.vdRefused || 0) + 1; setRes(r, false, w, { code: (V && V.state === 'unknown') ? 'vdel1-unknown' : 'vdel1-hidden' }); return; } return sendOne0(r); });   /* ★VDEL1: 送る直前にもう一度（使い回さない） */
    return sendOne0(r);
  }
  function sendOne0(r) {
    if (sd1On() && r.kind === 'server' && r.basis) {   /* ★SD1 ②: 送る直前に、端末のターンが全部クラウドにあることを確かめる */
      return new Promise(function (res0) {
        sd1Verify(r, function (no) {
          if (no) { setRes(r, false, no.text, { code: no.code, recheck: !!no.recheck }); res0(); return; }
          sendOneRaw(r).then(res0, res0);
        });
      });
    }
    return sendOneRaw(r);
  }
  function sendOneRaw(r) {
    if (!r.deleteOpId) r.deleteOpId = 'dl2_' + r.id + '_' + Date.now();
    st.sends++;
    return new Promise(function (res) {
      try { W().deleteStory2Once(r.id, r.basis, r.deleteOpId, function (x, err) { handle(r, x, err).then(res, res); }); }
      catch (e) { setRes(r, false, '削除できませんでした。何も変わっていません。', { code: 'threw' }); res(); }
    });
  }
  function confirmSend() {
    if (!M || M.phase !== 'ready') return;
    var sel = checkedRows(); if (!sel.length) return;
    M.phase = 'sending'; M.msg = '確認しています…'; renderSheet();
    var mine = M;
    return who().then(function (a1) {
      if (M !== mine) return;
      if (!a1 || a1 !== M.a0) { M.phase = 'done'; M.msg = 'ログイン中のアカウントが変わったため、削除を中止しました（何も送っていません）。'; renderSheet(); return; }
      if (!allowed()) { M.phase = 'done'; M.msg = 'いまは物語の削除を使えません（何も送っていません）。'; renderSheet(); return; }
      M.msg = '送信しています…'; renderSheet();
      var chain = Promise.resolve();
      sel.forEach(function (r) { chain = chain.then(function () { return r.kind === 'localOnly' ? accept(r, 'already') : sendOne(r); }).then(function () { renderSheet(); }); });   /* ★DP3: localOnly は送らない（既定 OFF なので通常は現れない） */
      return chain.then(function () {
        var ok = sel.filter(function (r) { return r.result && r.result.ok; }).length;
        M.phase = 'done'; M.msg = (ok === sel.length) ? (ok + ' 件を一覧から削除しました。') : (sel.length + ' 件のうち ' + ok + ' 件を削除しました。残りは下の理由をご確認ください。');
        if (M.kind === 'picked') {
          const held = M.rows.filter(r => !r.ready && !r.result).length;
          M.msg = ok + '件を一覧から削除しました。' + (held ? '保留 ' + held + '件。' : '') +
            (sel.length > ok ? '未完了 ' + (sel.length - ok) + '件。下の理由をご確認ください。' : '');
        }
        renderSheet(); afterChange();
      });
    });
  }
  function retryOne(id) {
    if (!M || M.phase !== 'done') return;
    var r = null; for (var i = 0; i < M.rows.length; i++) if (M.rows[i].id === id) r = M.rows[i];
    if (!r || !r.retryable || !r.deleteOpId) return;
    r.retryable = false; M.phase = 'sending'; M.msg = '確認しています…'; renderSheet();
    var mine = M;
    return who().then(function (a1) {
      if (M !== mine) return;
      if (!a1 || a1 !== M.a0) { M.phase = 'done'; M.msg = 'ログイン中のアカウントが変わったため、送りませんでした。'; renderSheet(); return; }
      return sendOne(r).then(function () { M.phase = 'done'; M.msg = r.result && r.result.ok ? '一覧から削除しました。' : ''; renderSheet(); afterChange(); });
    });
  }
  function afterChange() {
    try { var F = window.__v292Dfix757; if (F && typeof F.refresh === 'function') F.refresh(); } catch (e) {}
    try { var B = bridge(); if (B && typeof B.render === 'function') B.render(); } catch (e) {}
    renderBar();
  }

  /* ================================================================ receive (other devices) */
  var BAR = { applied: 0, conflicts: 0, closed: false };
  function iso2Foreign(id) {
    try {
      var I = window.__v292Diso2; if (!I || typeof I.stampOf !== 'function' || typeof I.owner !== 'function') return false;
      var me = I.owner().now, sp = I.stampOf(id, 's');
      if (!sp) return false;
      return !!((sp.c && sp.c !== me) || (sp.w && sp.w !== me));
    } catch (e) { return true; }                                                /* 判定できない = 触らない */
  }
  /* ★DELALL: the last listshadow this HOME read, with the account it was read for (memory only). Used to scope the stuck list. */
  var SEEN = { who: null, ids: null, gen: 0 };
  function curAcct() { try { var A = A893(); var m = A && typeof A.serverMe === 'function' ? A.serverMe() : null; return (m && m.accountId) ? String(m.accountId) : null; } catch (e) { return null; } }
  function stuckPlans() {
    var s = svc(), plans = [];
    try { plans = (s && typeof s.dl2QuarantinedPlans === 'function') ? s.dl2QuarantinedPlans() : []; } catch (e) { plans = []; }
    var me = curAcct();
    if (!plans.length || !SEEN.ids || !SEEN.who || !me || SEEN.who !== me) return [];   /* not known for this account yet = show none */
    return plans.filter(function (p) { var id = String(p.storyId); return SEEN.ids[id] === 1 && !iso2Foreign(id); });
  }
  function onListshadow(stories, who0p) {
    if (who0p && Object.prototype.toString.call(stories) === '[object Array]') {
      var g = ++SEEN.gen, ids0 = {};
      for (var q = 0; q < stories.length; q++) if (stories[q] && stories[q].id != null) ids0[String(stories[q].id)] = 1;
      Promise.resolve(who0p).then(function (a) { if (g !== SEEN.gen) return; SEEN.who = a ? String(a) : null; SEEN.ids = a ? ids0 : null; try { renderBar(); } catch (e) {} }, function () {});
    }
    if (!active()) return;
    if (!who0p || Object.prototype.toString.call(stories) !== '[object Array]') { st.receive.skipped++; return; }
    var s = svc(), meta = readMeta() || [], live = {}, i;
    for (i = 0; i < meta.length; i++) if (meta[i] && meta[i].id != null && meta[i].deleted !== true) live[String(meta[i].id)] = 1;
    var planIds = {};
    try { var pend = s.pendingDeletes() || []; for (i = 0; i < pend.length; i++) { var p = pend[i]; if (p && !s.dl2IsResolved(p)) planIds[String(p.storyId || p.slotId)] = 1; } } catch (e) {}
    var cand = [];
    for (i = 0; i < stories.length; i++) {
      var r = stories[i]; if (!r || r.deleted !== true || r.id == null) continue;
      var id = String(r.id);
      if (live[id] === 1 || planIds[id] === 1) cand.push(id);
    }
    if (!cand.length) return;
    st.receive.runs++;
    Promise.all([Promise.resolve(who0p), who()]).then(function (x) {
      if (!x[0] || x[0] !== x[1]) { st.receive.skipped++; st.receive.last = 'STALE_PRINCIPAL'; return; }
      var chain = Promise.resolve(), applied = 0, conflicts = 0, resolved = 0;
      cand.forEach(function (id) {
        if (iso2Foreign(id)) { st.receive.skipped++; return; }
        chain = chain.then(function () {
          return Promise.resolve(s.acceptServerTombstone(id, { source: 'dl2-receive', dp1Principal: x[0] })).then(function (a) {   /* ★DP1: 受け取りの前後で確かめた accountId */
            if (a && a.code === 'tombstoned') applied++;
            else if (a && a.code === 'local-unsynced-conflict') conflicts++;
            else if (a && a.ok && a.resolvedPlans) resolved++;
          }, function () {});
        });
      });
      return chain.then(function () {
        st.receive.applied += applied; st.receive.conflicts += conflicts; st.receive.resolved += resolved; st.receive.last = { applied: applied, conflicts: conflicts, resolved: resolved, at: Date.now() };
        BAR.applied += applied; BAR.conflicts = conflicts;
        if (applied || conflicts || resolved) { try { var B = bridge(); if (B && typeof B.render === 'function') B.render(); } catch (e) {} }
        renderBar();
      });
    });
  }

  /* ================================================================ bar + bulk button */
  function stuckCount() { try { return stuckPlans().length; } catch (e) { return 0; } }   /* ★DELALL: this account's plans only */
  function renderBar() {
    if (MODE !== 'home' || !active()) { var o = document.getElementById('dl2-bar'); if (o && o.parentNode) o.parentNode.removeChild(o); return; }
    ensureStyle();
    var n = stuckCount(), parts = [];
    if (n && allowed()) parts.push('<span id="dl2-stuck">削除が止まっている物語が ' + n + ' 件あります。</span><button data-dl2bar="stuck">確認する</button>');
    if (!review && BAR.applied) parts.push('<span id="dl2-recv">別の端末で削除された物語 ' + BAR.applied + ' 件を一覧から外しました（この端末の控えは残しています）。</span>');
    if (!review && BAR.conflicts) parts.push('<span id="dl2-conf">サーバーで削除された物語のうち ' + BAR.conflicts + ' 件は、この端末にまだ保存されていない変更があるため一覧に残しています。</span>');
    var bar = document.getElementById('dl2-bar');
    if (!parts.length || BAR.closed) { if (bar && bar.parentNode) bar.parentNode.removeChild(bar); return; }
    if (!bar) {
      bar = document.createElement('div'); bar.id = 'dl2-bar'; document.body.appendChild(bar);
      bar.addEventListener('click', function (e) { var a = e.target && e.target.getAttribute && e.target.getAttribute('data-dl2bar'); if (a === 'stuck') openStuck(); if (a === 'x') { BAR.closed = true; renderBar(); } });
    }
    bar.innerHTML = parts.join(' ') + '<button data-dl2bar="x" aria-label="閉じる">×</button>';
  }
  // HOME: keep the visible list as the only source for both sections. Nothing is written here.
  var picking = null, review = null;
  function pickUI() {
    return MODE === 'home' && document.getElementById('dl2PickBar') && lsg('v292DhomePickOff') !== '1';
  }
  function organize(rows, deleted) {
    var box = document.getElementById('dl2Review'), kept = [], rest = [];
    if (!box) return rows;
    box.hidden = true;
    box.querySelector('ul').replaceChildren();
    review = null;
    if (!pickUI() || !active() || !deleted || lsg('v292DfixDP4Off') === '1') return rows;
    var conflicts = svc().dl2Conflicts();
    for (const x of rows) {
      const id = String(x.id);
      if (x.meta && deleted.has(id) && conflicts[id]?.serverDeleted === true &&
          !iso2Foreign(id) && !vaultHidden(id) && !window.__v292Dvault2Ui?.denied?.(id)) kept.push(x);
      else rest.push(x);
    }
    if (kept.length) {
      box.querySelector('b').textContent = kept.length + '件';
      box.querySelector('ul').innerHTML = kept.map(x => '<li><button type="button" data-open="' + esc(x.id) + '">' +
        esc(x.name) + '<small>この端末　' + esc(x.turns) + 'ターン　' + esc(dt(x.updated)) + '</small></button></li>').join('');
      box.hidden = false;
    }
    review = box;
    return rest;
  }
  function endPick() {
    if (!picking) return;
    for (const panel of picking.panels) panel.inert = false;
    picking = null;
    document.body.classList.remove('dl2Picking');
    document.getElementById('dl2PickBar').hidden = true;
    for (const c of document.querySelectorAll('#grid .card[role=checkbox]')) {
      c.removeAttribute('role'); c.removeAttribute('aria-checked'); c.removeAttribute('aria-disabled');
    }
  }
  function syncPick(one) {
    if (!picking) return;
    if (!pickUI() || !active() || !allowed() || !picking.current() || document.body.classList.contains('v2uiMsMode')) return endPick();
    const seen = new Set(), ids = picking.ids;
    for (const c of one ? [one] : document.querySelectorAll('#grid .card[data-id]')) {
      const id = c.dataset.id, row = picking.rows.get(id);
      const ok = row && !PROTECT[id] && !c.classList.contains('v2uiHid') &&
        !window.__v292Dvault2Ui?.denied?.(id) && !vaultHidden(id) && !iso2Foreign(id);
      if (ok) seen.add(id); else ids.delete(id);
      c.setAttribute('role','checkbox');
      c.setAttribute('aria-disabled',String(!ok));
      c.setAttribute('aria-checked',String(!!ok && ids.has(id)));
    }
    if (!one) for (const id of ids) if (!seen.has(id)) ids.delete(id);
    document.querySelector('#dl2PickBar span').textContent = ids.size ? ids.size + '件選択中' : '削除する物語を選択';
    document.getElementById('dl2ReviewPick').disabled = !ids.size;
  }
  function beginPick() {
    if (!pickUI() || !bridge()?.pick) return openBulk();
    if (M || picking || !allowed() || !active() || document.body.classList.contains('v2uiMsMode')) return;
    const data = bridge().pick(), account = curAcct();
    if (!account || !data.current()) return;
    const panels = document.querySelectorAll('#detail:not([inert]),#recent:not([inert])');
    picking = { ...data, ids: new Set(), account, panels };
    for (const panel of panels) panel.inert = true;
    document.getElementById('dl2PickBar').hidden = false;
    document.body.classList.add('dl2Picking');
    syncPick();
  }
  function pickEvent(e) {
    if (!picking || !e.target.closest) return;
    const key = e.type === 'keydown';
    if (key && e.key === 'Escape') { endPick(); return; }
    if (key && (e.isComposing || (e.key !== 'Enter' && e.key !== ' '))) return;
    const card = e.target.closest('#grid .card[data-id]');
    if (!card && (key || !e.target.closest('#dl2PickBar'))) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat) return;
    if (e.target.id === 'dl2Cancel') return endPick();
    if (card && card.getAttribute('aria-disabled') === 'false') {
      const id = card.dataset.id, ids = picking.ids;
      if (ids.has(id)) ids.delete(id); else ids.add(id);
      syncPick(card);
    } else if (e.target.id === 'dl2ReviewPick' && !M) {
      syncPick();
      if (!picking?.ids.size) return;
      const choice = picking;
      endPick();
      openFlow('picked', Array.from(choice.ids), true, choice);
    }
  }
  if (MODE === 'home') {
    document.addEventListener('click', pickEvent, true);
    document.addEventListener('keydown', pickEvent, true);
    window.addEventListener('pagehide', endPick);
    document.getElementById('dl2Check')?.addEventListener('click', async function () {
      this.disabled = true;
      const msg = this.nextElementSibling;
      msg.textContent = '確認中…';
      try { msg.textContent = await bridge().recheck() ? '最新の一覧を確認しました。' : '確認できませんでした。端末の控えは残ります。'; }
      catch (_) { msg.textContent = '確認できませんでした。'; }
      finally { this.disabled = false; }
    });
  }
  /* ★T1 (BUNDLE34): on narrow screens HOME has no per-story delete button (the detail panel is hidden at <= 980px),
     so this button is the only entry. Its label says what it does there; PC keeps 「まとめて削除」. Label only. */
  var NARROW_Q = '(max-width: 980px)', nqHooked = false;
  function bulkLabel() { if (pickUI()) return '選択して削除'; var n = false; try { n = !!(window.matchMedia && window.matchMedia(NARROW_Q).matches); } catch (e) {} return n ? '物語を削除' : 'まとめて削除'; }
  function decorate() {
    if (MODE !== 'home') return;
    if (!nqHooked) { nqHooked = true; try { var mq = window.matchMedia(NARROW_Q); var fn = function () { try { decorate(); } catch (e) {} };
      if (mq.addEventListener) mq.addEventListener('change', fn); else if (mq.addListener) mq.addListener(fn); } catch (e) {} }
    var on = active() && allowed();
    var b = document.getElementById('dl2BulkBtn'), lt = document.getElementById('listTitle');
    if (on && !b && lt && lt.parentNode) {
      ensureStyle();
      b = document.createElement('button'); b.id = 'dl2BulkBtn'; b.type = 'button'; b.textContent = bulkLabel();
      b.addEventListener('click', function (e) { e.stopPropagation(); beginPick(); });
      lt.parentNode.insertBefore(b, lt.nextSibling);
    } else if (!on && b && b.parentNode) b.parentNode.removeChild(b);
    if (on && b && b.parentNode) { var L = bulkLabel(); if (b.textContent !== L) b.textContent = L; }
    if (on && b) b.disabled = !!pickUI() && !bridge()?.ready?.();
    renderBar();
    if (!review) markConflicts();
    syncPick();
  }
  /* ★★DP4（BUNDLE35b・GPT #127-GS「本当の未保存は残して競合として見せる」・kill v292DfixDP4Off='1'）: サーバーでは削除済みなのに、この端末に未保存の変更があるため一覧に残した物語
     （fix587 の競合の記録 v292Dfix587_dl2conflict があり、この端末の meta はまだ生きている物語）を、カードの上ではっきり示す。
     ・それまでは帯の件数だけで、カードには「この端末のみ」（fix889: lastConfirmed が無い）と出ていた = 実際の状態（サーバーで削除済み・端末に未保存の変更）と違う。
     ・表示だけ。読むのは競合の記録と meta だけ。書込 0・通信 0。カードは home の render のたびに作り直されるので、render の最後（decorate）で毎回付け直す。 */
  function markConflicts() {
    if (MODE !== 'home') return;
    var off4 = false; try { off4 = localStorage.getItem('v292DfixDP4Off') === '1'; } catch (e0) { off4 = true; }
    var s = svc(), conf = {};
    try { conf = (!off4 && s && typeof s.dl2Conflicts === 'function') ? (s.dl2Conflicts() || {}) : {}; } catch (e1) { conf = {}; }
    var cards = document.querySelectorAll('.card[data-id]'), index;
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i], id = c.getAttribute('data-id'), rec = conf[id];
      if (rec && !index) index = indexMeta(readMeta() || []);
      var m = rec && index[id];
      var want = !!(rec && rec.serverDeleted === true && m && m.deleted !== true);
      var cur = c.querySelector('[data-dl2conf]'), cov = c.querySelector('.cover') || c;
      if (want && !cur) {
        var bs = cov.querySelectorAll('.badge');
        for (var j = 0; j < bs.length; j++) if (/この端末のみ/.test(bs[j].textContent || '')) { bs[j].setAttribute('data-dl2hid', '1'); bs[j].style.display = 'none'; }
        var d = document.createElement('div'); d.className = 'badge'; d.setAttribute('data-dl2conf', '1');
        d.setAttribute('title', 'この物語はほかの端末で削除されています。この端末には、まだクラウドへ保存されていない変更が残っています（この端末の控えは消していません）。');
        d.style.cssText = 'z-index:2;top:auto;bottom:8px;background:#6a3a10;color:#ffe2b0;border:1px solid #c07a2a';
        d.textContent = 'サーバーで削除済み・この端末に未保存の変更';
        cov.appendChild(d);
      } else if (!want && cur) {
        if (cur.parentNode) cur.parentNode.removeChild(cur);
        var hs = c.querySelectorAll('[data-dl2hid]');
        for (var k = 0; k < hs.length; k++) { hs[k].style.display = ''; hs[k].removeAttribute('data-dl2hid'); }
      }
    }
  }
  function openDelete(ids, opts) { return openFlow('single', Array.isArray(ids) ? ids : [ids], true); }
  function openBulk() {
    var B = bridge(), rows = [];
    try { rows = (B && typeof B.all === 'function') ? B.all() : []; } catch (e) { rows = []; }
    return openFlow('bulk', rows.map(function (x) { return x.id; }), false);
  }
  function openStuck() {
    var plans = stuckPlans();   /* ★DELALL: this account's plans only */
    return openFlow('stuck', plans.map(function (p) { return p.storyId; }), false);
  }

  /* ================================================================ entry guards */
  /* HOME: DL2 が有効なあいだ、旧経路（requestDelete）を直接呼ぶ入口は断る（D8。旧経路の送信を止める） */
  function wrapHome() {
    var s = svc(); if (!s || typeof s.requestDelete !== 'function') return false;
    if (s.requestDelete.__dl2) return true;
    var orig = s.requestDelete;
    var w = function (id, opts) {
      if (active()) {
        st.guardRefused++;
        return Promise.resolve({ ok: false, code: 'USE_DL2_SHEET', message: '物語の削除は「一覧から削除」の確認画面から行います。' });
      }
      return orig.apply(this, arguments);
    };
    w.__dl2 = true; w.__orig = orig; if (orig.__v933) w.__v933 = true;
    try { s.requestDelete = w; } catch (e) { return false; }
    st.wrapped = (s.requestDelete === w); return st.wrapped;
  }
  /* index: ゲーム画面のスロット一覧の「削除」・ギャラリーの「セーブを削除」は、ホームの案内だけを出す（D8） */
  function showIndexSheet() { M = { kind: 'index', rows: [], phase: 'done', msg: '' }; renderSheet(); }
  function wrapIndex() {
    var ok = false;
    var s = svc();
    if (s && typeof s.requestDelete === 'function' && !s.requestDelete.__dl2) {
      var orig = s.requestDelete;
      var w = function () { st.guardRefused++; try { showIndexSheet(); } catch (e) {} return Promise.resolve({ ok: false, code: 'USE_HOME_DELETE', message: '物語の削除はホームから行います。' }); };
      w.__dl2 = true; w.__orig = orig; w.__v933 = true;     /* fix933 はここを包み直さない（どの利用者もここでは削除しない） */
      try { s.requestDelete = w; ok = true; } catch (e) {}
    } else if (s && s.requestDelete && s.requestDelete.__dl2) ok = true;
    var g = null; try { g = window.__v292Dfix577; } catch (e) { g = null; }
    if (g && typeof g.requestDelete === 'function' && !g.requestDelete.__dl2) {
      var w2 = function () { st.guardRefused++; try { showIndexSheet(); } catch (e) {} return false; };
      w2.__dl2 = true;
      try { g.requestDelete = w2; } catch (e) {}
    }
    st.wrapped = ok; return ok;
  }
  var GUARD_SEL = '.v30-btn-danger[data-act="clear"], .v310-menu .v30-btn-danger';
  function onIndexClick(e) {
    if (off()) return;
    var t = e.target; var b = (t && t.closest) ? t.closest(GUARD_SEL) : null;
    if (!b) return;
    e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    st.guardClicks++;
    showIndexSheet();
  }

  /* ================================================================ boot */
  if (!off()) {
    if (MODE === 'index') {
      wrapIndex();
      var n = 0; (function tick() { n++; try { wrapIndex(); } catch (e) {} if (n < 50) setTimeout(tick, 200); })();
      try { window.addEventListener('click', onIndexClick, true); } catch (e) {}
    } else {
      wrapHome();
      var n2 = 0; (function tick2() { n2++; try { wrapHome(); } catch (e) {} try { decorate(); } catch (e) {} if (n2 < 30) setTimeout(tick2, 300); })();
    }
  }
  function dismiss() {
    if (!M || M.phase === 'sending') return;
    var changed = M.changed; closeSheet(); if (changed) afterChange();
  }
  window.__v292DfixDL2 = {
    dismiss: dismiss,
    version: VERSION, mode: MODE,
    active: active, allowed: allowed,
    openDelete: openDelete, openBulk: openBulk, openStuck: openStuck,
    onListshadow: onListshadow, decorate: decorate, organize: organize,
    pendingText: function () { return ''; },
    status: function () { return { vdel1: { on: vdOn(), refused: st.vdRefused || 0 }, version: VERSION, mode: MODE, off: off(), active: active(), allowed: allowed(), sheetOpen: !!M, sheetKind: M ? M.kind : null, phase: M ? M.phase : null,
      rows: M ? M.rows.map(function (r) { return { id: r.id, ready: r.ready, checked: r.checked, kind: r.kind, reason: r.reason, warn: r.warn.slice(), result: r.result, retryable: r.retryable, done: r.done }; }) : null,
      msg: M ? M.msg : null, stuck: stuckCount(), opened: st.opened, sends: st.sends, accepted: st.accepted, reconciles: st.reconciles, receive: JSON.parse(JSON.stringify(st.receive)),
      guardRefused: st.guardRefused, guardClicks: st.guardClicks, wrapped: st.wrapped, log: st.results.slice(),
      sd1: { on: sd1On(), stats: JSON.parse(JSON.stringify(sd1)) }, free2: { on: free2On(), stats: JSON.parse(JSON.stringify(free2)) } }; }
  };
  try { console.log(TAG, 'loaded', MODE, off() ? '(off)' : ''); } catch (e) {}
})();
