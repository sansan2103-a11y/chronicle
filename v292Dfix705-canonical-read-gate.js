// =====================================================================
// v292Dfix705 — STEP3E: canonical read authority（既知 storyId 限定）
//   ★fix706 改訂: meta を HOLD しない / title hydration を行わない / title 不一致は fail-closed
//   ★fix707 改訂: LEGACY EMPTY-TITLE **SAME-HASH ONLY** COMPATIBILITY（serverHash 一致必須）
//                legacy diff hydration は採用しない（OVERBROAD として REJECT）
//   ★★fix757 追加: PROVISIONAL AUTHORITY RESOLUTION（FRESH_DEVICE_SCHEMA2_ACCESS）
//                fix694 が **暫定** authority を与えた document（= local meta にも body にも
//                無い well-formed ?story=<id>）の決着をここで付ける。
//                  CANONICAL_*      → 従来どおり（fix755d/f の bootstrap hydrate → reload）
//                  NOT_FOUND/SHADOW → **HOLD を解除せず** local write 0 のまま home.html へ戻す
//                  STOP（AUTH / NETWORK / HASH / …）→ 同上（HOLD 継続 = local write 0）
//                これは fix694 が従来 boot 時に即やっていた redirect を、
//                「server を 1 回だけ見た後」へ移したもの。新しい判定は増やさない。
// ---------------------------------------------------------------------
// 役割:
//   ・story document を開いた時点（head）で **WRITE HOLD** を張る。
//   ・server に op:'getstory' を **document あたり1回**だけ投げて authority を分類する。
//       authority = 'canonical' → server を正本として扱う（same-hash なら無書込）
//       authority = 'shadow'    → HOLD 解除。現行 shadow/local 経路へ戻す
//       row なし / 404          → HOLD 解除。現行経路へ戻す
//       network/auth/parse/hash/classification 失敗
//                               → KEEP LOCAL DATA + HOLD 継続 + 明示エラー + STOP
//   ・「fetch 失敗したので local を正本として書く」は**実装しない**。
//
// 設計上の必須事実（実測）:
//   F1 起動時の最初の body 書込は index.html:2424（fixProviderCfg / 2429 で同期呼出）で、
//      S.save を経由しない直書き。→ HOLD は storage 境界に、かつ head で張る必要がある。
//   F2 S は boot で一度だけ hydrate され以後 localStorage を読み直さない。
//      → apply 後は location.reload() が必須（fix399/fix402 の既存 pull と同じ）。
//   F3 __v292Dfix654._native('setItem') は全 wrapper 装着前に捕獲された native。
//      → canonical hydration をこれで書けば fix698 layer1 / fix402 / fix527 が発火しない。
//
// 禁止（コードで担保）:
//   ・legacy pkg apply（fix399 applySave / fix402 applyPkg）を呼ばない
//   ・fix587 filterIncoming を通さない（fix702 mask と衝突させない）
//   ・chr6_slots_meta / genderMap_* / account 設定 / 他 story を書かない
//   ・canonical marker を削除しない
//   ・canonical → shadow の downgrade をしない
//   ・owner global（__chronicleStoryLifecycle 等）を先行生成しない
//
// 既定: OFF（v292Dfix705On === '1' かつ v292Dfix705Off !== '1' のときだけ有効）
// 検証口: window.__v292Dfix705 = { status, stats, classify, release, on, off, __armed }
// =====================================================================
(function(){
  'use strict';
  if (window.__v292Dfix705) return;                 /* 冪等（自 namespace のみ） */
  var TAG = '[v292Dfix705:canonical-read-gate]';
  var BUILD = 'fix705+719merge+721gate+723auth+724flags+755v2read+755b+755d+755e+755f+757prov';
  var TIMEOUT_MS = 25000;
  var APPLIED_KEY = 'v292Dfix705_applied';          /* ★sessionStorage（localStorage ではない） */

  // ---- localStorage 薄いアクセサ（読みのみ。書きは applyWrite だけ） ----
  function lsg(k){ try { return localStorage.getItem(k); } catch(e){ return null; } }
  /* ★★v292Dfix871 SCENARIO_PROVENANCE_V1: body.origin の whitelist。
     worker v42 chrCanonicalStoryOrigin / fix697 f871Origin / fix819 f871Origin と **同一規約**。
     ここは server record を local へ写すだけなので kill switch は見ない
     （kill は「新しく書かない」ための switch であって、既に server にある値を
       取りこぼしてよい理由ではない。取りこぼすと parity が壊れる）。 */
  var F871_ID_RE = /^[A-Za-z0-9_-]+$/;
  function f871OriginOf(raw){
    if (!raw || typeof raw !== 'object' || Object.prototype.toString.call(raw) === '[object Array]') return null;
    var id = raw.scenarioId;
    if (typeof id !== 'string' || id.length < 1 || id.length > 64) return null;
    if (!F871_ID_RE.test(id)) return null;
    var rv = raw.scenarioRev;
    if (typeof rv !== 'number' || !isFinite(rv) || Math.floor(rv) !== rv) return null;
    if (rv < 0 || rv > 2147483647) return null;
    return { scenarioId: id, scenarioRev: rv };
  }
  function off(){ return lsg('v292Dfix705Off') === '1'; }
  /* ★fix838: 409 分類の kill switch。'1' で本 fix の分岐を全部無効化し、従来挙動へ完全復帰する。 */
  function f838Off(){ return lsg('v292Dfix838Off') === '1'; }
  /* ★★fix840 TRANSIENT_NETWORK_CLASSIFY_RETRY_V1（②GPT 裁定 2026-09-09: (a)+(c) 採用 / (b) 不採用）
     ■何を直すか
       classify() は document あたり 1 回しか走らない。その 1 回が **一過性の通信断**で失敗すると、
       通信が完全復旧してもそのページは **リロードするまで永久に write HOLD** になる。
       隔離再現 9/9 PASS 済み（qa_p0_4_singleshot.mjs）。
     ■契約（ここを外さない）
       ・**releaseHold の条件は 1 ミリも変えない。** 再試行は「もう一度分類させる」だけ。
       ・再試行するのは **NETWORK 系 STOP のときだけ**。AUTH / PARSE / HASH / TOMBSTONE 等は 1 回で確定。
       ・**上限付き**（4 回）＋指数バックオフ。無限再試行しない。
       ・single-shot guard の解除は **この内部スケジューラからのみ**。外部から classify() を呼んでも
         従来どおり ALREADY_RAN で拒否される（read gate の一般契約は変えない = 裁定 (b) 不採用の趣旨）。
       ・使い切っても直らなければ **1 行だけ告知**する（裁定 (c)）。UI はそれ以上作らない。
     ■kill switch = v292Dfix840Off='1' で再試行も告知も止まり、従来挙動へ完全復帰する。
     ■注記: fix838 未 deploy の現時点では 409 も NETWORK に丸められているため、
       409 でも最大 4 回の無害な再試行が起きうる。fix838 が入れば 409 は CAPABILITY_409 へ分離され再試行しない。 */
  var F840_BACKOFF_MS = [2000, 6000, 15000, 40000];
  var F840_NOTICE_ID  = 'v292Dfix840-notice';
  var f840Tries = 0, f840Timer = null, f840Exhausted = false;
  function f840Off(){ return lsg('v292Dfix840Off') === '1'; }
  function f840Notice(){
    try {
      if (f840Off() || document.getElementById(F840_NOTICE_ID)) return;
      var d = document.createElement('div');
      d.id = F840_NOTICE_ID;
      d.textContent = '⚠ 通信が回復しないため、安全のためこの物語の保存を止めています。'
                    + 'ページを再読み込みすると再開します。';
      d.setAttribute('style', 'position:fixed;left:0;right:0;top:0;z-index:99997;'
        + 'background:#5a2b2b;color:#ffdede;font-size:12px;line-height:1.6;padding:6px 10px;'
        + 'text-align:center;pointer-events:none;font-family:system-ui,sans-serif;');
      (document.body || document.documentElement).appendChild(d);
    } catch (e) {}
  }
  /* NETWORK 系 STOP からのみ呼ぶ。ここでは HOLD を触らない。 */
  function f840Schedule(){
    try {
      if (f840Off() || f840Timer) return;
      if (f840Tries >= F840_BACKOFF_MS.length){ f840Exhausted = true; f840Notice(); return; }
      var wait = F840_BACKOFF_MS[f840Tries];
      f840Tries++;
      f840Timer = setTimeout(function(){
        f840Timer = null;
        try {
          /* ★内部再試行のときだけ single-shot guard を解ける。外部呼出には効かない。 */
          classifyStarted = false;
          state.phase = 'classifying'; state.error = null;
          note({ f840: 'retry', attempt: f840Tries, waitedMs: wait });
          classify(function(){});
        } catch (e) {}
      }, wait);
    } catch (e) {}
  }
  /* ★★fix724(RULING37 §15/§24): FLAG 2-STATE CONTRACT。
     Off==='1' → OFF / それ以外 → DEFAULT ON。これだけ。
     legacy の v292Dfix705On は '1' でも '0' でも effective state に影響させない
     （fix723 の 3 値契約は STALE_EXPLICIT_ZERO_FLAG_SUPPRESSES_DEFAULT_ON のため撤回）。
     storage migration は行わない（残っている On キーを削除しない）。 */
  function on(){ return !off(); }

  /* ★★fix721.2(STEP4F.2/RULING32 §2): INDEX PRE-RECOVERY SIDE EFFECT GAP 封鎖。
     restore journal(v292Dfix721_txn)が PREPARED/APPLYING の間は、fix705 は
     getstory / classify / apply / body write を一切開始しない（読取のみのgate。
     journal を localStorage から直読するので fix721 の load 前でも有効）。
     journal 不在/壊れ = hold 無し（従来挙動）。第二markerは作らない。 */
  function restoreHold721(){
    try {
      var j = JSON.parse(lsg('v292Dfix721_txn') || 'null');
      return !!(j && (j.phase === 'PREPARED' || j.phase === 'APPLYING'));
    } catch(e){ return false; }
  }

  /* ■fix781(Phase 2.5A / UNSYNCED_LOCAL_PROGRESS_OVERWRITE) — 入口 gate。
     restoreHold721 と **完全同型**（読取のみ / localStorage 直読 / 第二 marker を作らない）。
     v292Dfix781 の marker が terminal hold（DIVERGED / BOOTSTRAP_HOLD）を主張している間は
     getstory / classify / apply / body write を一切開始しない。
       ・fix781 未 load / marker 不在 / 壊れている = hold 無し（＝従来挙動・fail-open しない側は下の resolve781 が担う）
       ・kill: localStorage v292Dfix781Off='1' で完全に従来へ戻る
       ・marker prefix が v292Dfix402_ 配下なのは fix697:74 と同じ collectLS 除外枠に同居させるため */
  var F781_MPRE = 'v292Dfix402_f781g_';
  function f781Off(){ return lsg('v292Dfix781Off') === '1'; }

  /* ■■fix896: CROSS_DEVICE_APPLY_MARKER_STALE（GPT ACCOUNT_IDENTITY_P2_20260927_16 GO_WITH_FIXES）
     他端末の正当な Cloud 更新を fix705 が apply → reload → CANONICAL_SAME_HASH で取り込んでも、
     fix781 marker.lastConfirmed が apply 前の rev に残る（→ 次 turn + 離脱で偽 DIVERGED）。
     SAME_HASH（この document で fix705 が計測した localHash === serverHash）の 1 点でだけ、
     既存 fix781 confirm() に authoritative serverRev/serverHash を渡して lastConfirmed を前進させる。
     ・story data / sidecar data への write = 0（書くのは guard marker だけ・fix781 自身が書く）。
     ・state は変えない：confirm() は inFlightSave 一致時しか CLEAN にしない。fix896 は inFlightSave
       がある時は呼ばないので、DIRTY_* はそのまま残る（独自 CLEAN 判定を持たない）。
     ・rev 単調：srev > lc.rev（または lc 無し）だけ前進。== かつ fp 同一は no-op、== で fp 違い / < は SKIP。
     ・DIVERGED / BOOTSTRAP_HOLD / inFlight / f697p journal / schema != 2 / kill は SKIP。
     ・■fix896b: marker 無し（初回端末）は同じ SAME_HASH 条件 + journal/inFlight 無しの時だけ confirm() で
       canonical baseline（CLEAN・lastConfirmed=現 Cloud）を作る（ledger F896_BASELINE_CONFIRMED）。
     kill: localStorage.v292Dfix896Off = '1' → 呼ばれても即 return（旧挙動と byte 同一）。 */
  var F896_JPRE = 'v292Dfix402_f697p_';
  var f896Last = null;
  function f896Off(){ return lsg('v292Dfix896Off') === '1'; }
  function f927On(){ return lsg('v292Dfix927Off') !== '1'; }   /* ■fix927（GPT #127-CV） */
  /* ■fix916（B1 ME_HYDRATE_MEMORYV1_INMEMORY_STALE・GPT 裁定 2026-09-29 GO_WITH_FIXES）:
     schema2 apply は native key を書くが、fix743.buildSchema2Record の memoryV1 は fix793 の
     in-memory state（saveGate）から取られる。ME ON の端末では起動時に読んだ古い memoryV1 が残り、
     post-apply V2 hash が server hash と一致せず APPLY_NOT_CONVERGED で止まっていた。
     native write plan の後・V2 再計算の前に fix793.hydrateFromServerRecord(STORY_ID, rec, {noWrite:true}) で
     in-memory state も server record に揃える（network 0 / write 0 / markDirty 0）。
     helper 不在・throw・story 不一致・key 不一致 → release しない（APPLY_PARTIAL・fail-closed）。
     kill: v292Dfix916Off='1' → 従来（hydrate しない）。 */
  function f916Off(){ return lsg('v292Dfix916Off') === '1'; }
  function hydrate916(rec){
    var M = null; try { M = window.__v292Dfix793 || null; } catch(e){ M = null; }
    if (!M || typeof M.hydrateFromServerRecord !== 'function') return { ok: false, reason: 'NO_FIX793_HELPER' };
    var rid = rec ? (rec.id != null ? rec.id : rec.storyId) : null;
    if (rid != null && String(rid) !== String(STORY_ID)) return { ok: false, reason: 'STORY_MISMATCH' };
    var r = null;
    try { r = M.hydrateFromServerRecord(STORY_ID, rec, { noWrite: true }); }
    catch(e){ return { ok: false, reason: 'HYDRATE_THREW', detail: String(e && e.message || e) }; }
    if (!r || r.ok !== true) return { ok: false, reason: (r && r.reason) || 'HYDRATE_FAILED' };
    if (r.wrote) return { ok: false, reason: 'HYDRATE_WROTE' };
    return { ok: true, state: r.state };
  }
  function f896Skip(why, extra){
    var row = { f896: 'SKIP', why: why, canonicalDataWrites: 0, markerReconcile: 0 };
    if (extra) for (var k in extra) row[k] = extra[k];
    f896Last = row; note(row); return false;
  }
  function f896Reconcile(){
    if (f896Off()) { f896Last = { f896: 'OFF' }; return false; }
    if (f781Off()) return f896Skip('F781_OFF');
    if (!STORY_ID) return f896Skip('NO_STORY');
    /* ■S1A（2026-10-11, GPT #125-DA SCHEMA1_FIX896_EXTENSION, kill: v292DfixS1AOff='1' → 従来の schema 2 限定）
       schema 1 の物語にも同じ reconcile を許す。根拠: schema 1 では fix705 の localHash（fix697.contentHash = canonicalString の SHA-256）、
       fix697 の schema 1 commit が送る hash、Worker の serverHash（parity 検査）、fix781 の fingerprint がすべて同じ V1 の領域。
       server row の schema は 1→2 にしか進まないので、server が今 schema 1 なら、この物語の marker の fingerprint は V1 だけ。
       条件は schema 2 と同じ（この document での新鮮な SAME_HASH・serverRev あり・rev 単調・journal / inFlight なし・
       DIVERGED / BOOTSTRAP_HOLD は SKIP）。動かすのは marker の lastConfirmed だけ（story data の書込 0、送信の許可ではない）。 */
    if (state.schema !== 2 && !(state.schema === 1 && lsg('v292DfixS1AOff') !== '1')) return f896Skip('SCHEMA_NOT_V2');
    var lh = state.localHash ? String(state.localHash) : null;
    var sh = state.serverHash ? String(state.serverHash) : null;
    var srev = (typeof state.serverRev === 'number') ? state.serverRev : null;
    if (!lh || !sh || lh !== sh) return f896Skip('NOT_SAME_HASH');
    if (srev == null || !(srev >= 0)) return f896Skip('NO_SERVER_REV');
    var G = null; try { G = window.__v292Dfix781 || null; } catch(e){ G = null; }
    if (!G || typeof G.confirm !== 'function') return f896Skip('NO_F781_API');
    var m = f781Marker();
    if (!m){
      /* ■fix896b（GPT _17 GO）: marker 未存在の初回端末 = canonical baseline establishment。
         「marker 無し」だけでは confirm しない：ここへ来るのは上で lh===sh（この document の SAME_HASH）
         と serverRev を確認済みの時だけ。journal があれば既存 recovery に任せる。
         raw marker が存在するのに読めない（未知 version 等）時は作らない（fail-closed）。 */
      try { if (lsg(F781_MPRE + STORY_ID) != null) return f896Skip('MARKER_UNREADABLE'); } catch(e){ return f896Skip('MARKER_READ_FAIL'); }
      try {
        var jr0 = lsg(F896_JPRE + STORY_ID);
        if (jr0 != null){ var jj0 = null; try { jj0 = JSON.parse(jr0); } catch(e){ jj0 = null; }
          if (!(jj0 && jj0.cleared === true)) return f896Skip('BASELINE_JOURNAL_PRESENT'); }
      } catch(e){ return f896Skip('JOURNAL_READ_FAIL'); }
      try { var W7 = window.__v292Dfix697; var st7 = W7 && typeof W7.status === 'function' ? W7.status() : null;
            if (st7 && st7.inFlight) return f896Skip('BASELINE_IN_FLIGHT'); } catch(e){}
      var okb = false;
      try { okb = !!G.confirm(STORY_ID, srev, sh); } catch(e){ okb = false; }
      var mb = f781Marker();
      var rowb = { f896: okb ? 'F896_BASELINE_CONFIRMED' : 'BASELINE_WRITE_FAIL', canonicalDataWrites: 0, markerReconcile: okb ? 1 : 0,
                   fromRev: null, toRev: srev, stateBefore: null, stateAfter: mb ? mb.state : null };
      f896Last = rowb; note(rowb);
      return okb;
    }
    if (String(m.storyId || '') !== String(STORY_ID)) return f896Skip('MARKER_STORY_MISMATCH');
    if (m.state === 'DIVERGED' || m.state === 'BOOTSTRAP_HOLD') return f896Skip('TERMINAL_' + m.state);
    if (m.inFlightSave) {
      /* ■S1A（schema 1 のみ）: 送信が ACK を受け取れないまま残った inFlightSave の内容が、この document で実測した
         SAME_HASH の server 内容そのもの（fingerprint === serverHash、V1 領域）で、server rev が lastConfirmed より進んでいる
         なら、それは fix781 resolve781 の (e) LOST ACK と同じ「送った内容が server に載った」事実。既存の G.confirm に渡し、
         CLEAN にするかは confirm 自身が inFlightSave と generation で決める（二重実装しない）。schema 2 は既存 journal に任せる。 */
      var lcRevI = (m.lastConfirmed && typeof m.lastConfirmed.serverRev === 'number') ? m.lastConfirmed.serverRev : null;
      if (state.schema === 1 && lsg('v292DfixS1AOff') !== '1' && m.state !== 'DIVERGED' && m.state !== 'BOOTSTRAP_HOLD'
          && m.inFlightSave.fingerprint != null && String(m.inFlightSave.fingerprint) === sh && (lcRevI == null || srev > lcRevI)){
        var okI = false; try { okI = !!G.confirm(STORY_ID, srev, sh); } catch(eI){ okI = false; }
        var afI = f781Marker();
        var rowI = { f896: okI ? 'S1A_LOST_ACK_CONFIRMED' : 'S1A_LOST_ACK_WRITE_FAIL', canonicalDataWrites: 0, markerReconcile: okI ? 1 : 0,
                     fromRev: lcRevI, toRev: srev, stateBefore: m.state, stateAfter: afI ? afI.state : null };
        f896Last = rowI; note(rowI);
        return okI;
      }
      return f896Skip('IN_FLIGHT');
    }
    try {
      var jr = lsg(F896_JPRE + STORY_ID);
      if (jr != null){ var jj = null; try { jj = JSON.parse(jr); } catch(e){ jj = null; }
        if (!(jj && jj.cleared === true)) return f896Skip('JOURNAL_PRESENT'); }
    } catch(e){ return f896Skip('JOURNAL_READ_FAIL'); }
    var lcRev = (m.lastConfirmed && typeof m.lastConfirmed.serverRev === 'number') ? m.lastConfirmed.serverRev : null;
    var lcFp  = (m.lastConfirmed && m.lastConfirmed.fingerprint != null) ? String(m.lastConfirmed.fingerprint) : null;
    if (lcRev != null){
      if (srev < lcRev) return f896Skip('REV_REGRESSION', { lcRev: lcRev, serverRev: srev });
      if (srev === lcRev){
        if (lcFp === sh) return f896Skip('NOOP_ALREADY_CONFIRMED', { lcRev: lcRev });
        return f896Skip('SAME_REV_FP_MISMATCH', { lcRev: lcRev });
      }
    }
    var ok = false;
    try { ok = !!G.confirm(STORY_ID, srev, sh); } catch(e){ ok = false; }
    var after = f781Marker();
    var row = { f896: ok ? 'RECONCILE' : 'RECONCILE_WRITE_FAIL', canonicalDataWrites: 0, markerReconcile: ok ? 1 : 0,
                fromRev: lcRev, toRev: srev, stateBefore: m.state, stateAfter: after ? after.state : null };
    f896Last = row; note(row);
    return ok;
  }
  function f781Marker(){
    try {
      if (f781Off() || !STORY_ID) return null;
      var raw = lsg(F781_MPRE + STORY_ID);
      if (raw == null) return null;
      var m = JSON.parse(raw);
      if (!m || typeof m !== 'object' || m.v !== 1) return null;
      if (typeof m.localGeneration !== 'number') return null;
      return m;
    } catch(e){ return null; }
  }
  function unsyncedHold781(){
    var m = f781Marker();
    if (!m) return false;
    if (m.state !== 'DIVERGED' && m.state !== 'BOOTSTRAP_HOLD') return false;
    if(m.state==='BOOTSTRAP_HOLD'&&m.intake)return true;
    /* hold 中はユーザーが選べるように banner を出す（storage write 0 / network 0） */
    try { var G = window.__v292Dfix781; if (G && typeof G.banner === 'function') G.banner(STORY_ID, m.state); } catch(eb){}
    return true;
  }

  // ---- sessionStorage（apply → reload の収束記録） ----
  function ssGet(k){ try { return sessionStorage.getItem(k); } catch(e){ return null; } }
  function ssSet(k,v){ try { sessionStorage.setItem(k, v); return true; } catch(e){ return false; } }
  function ssDel(k){ try { sessionStorage.removeItem(k); return true; } catch(e){ return false; } }

  // =====================================================================
  // storyId の導出（T0: head。fix694 はまだ走っていないので URL から独立に導く）
  //   ・?story=<id> のみを見る。chr6_active_slot（mirror）は読まない。
  //   ・T1 で __chronicleDocumentStoryKey が確定したら **必ず突合**し、
  //     食い違ったら KEY_DIVERGENCE として HOLD 継続 + STOP。
  // =====================================================================
  function urlStoryId(){
    try {
      var m = String(location.search || '').match(/[?&]story=([^&#]*)/);
      if (!m) return null;
      var v = decodeURIComponent(m[1] || '');
      v = v.replace(/^"+|"+$/g, '');
      if (!v) return null;
      if (!/^[A-Za-z0-9_-]{1,80}$/.test(v)) return null;   /* 一意に取れないなら hold しない */
      return v;
    } catch(e){ return null; }
  }
  function bodyKeyOf(id){ return (id === 'default') ? 'chr6' : ('chr6_slot_' + id); }
  function aiKeyOf(id){ return (id === 'default') ? 'v292aiInstr' : ('v292aiInstr_slot_' + id); }

  var STORY_ID = urlStoryId();
  function av2PullCast(body){
    if (!body || (body.assetSchema !== 2 && body.assetIdPrep !== 1)) return (body.cast === undefined ? null : body.cast);   /* ★av2d: S9a prepared body too */
    var M = window.__v292Dav2Map;
    if (!M || typeof M.pullCast !== 'function') throw new Error('AV2_MAP_MISSING');   // caught by the apply try → fail recorded, no silent downgrade
    return M.pullCast(body, STORY_ID);
  }
  var BODY_KEY = STORY_ID ? bodyKeyOf(STORY_ID) : null;
  var AI_KEY   = STORY_ID ? aiKeyOf(STORY_ID) : null;

  /* ★書込許可リスト（コード固定・この2つだけ）。native body writer はこれ以外を書けない。
     ★fix706: chr6_slots_meta はこの list にも WRITE HOLD にも入れない（title hydration を行わないため）。 */
  function allowList(){ return BODY_KEY ? (AI_KEY ? [BODY_KEY, AI_KEY] : [BODY_KEY]) : []; }
  /* ★★fix706(POST-CANARY SAFETY REVISION)
     WRITE HOLD の対象は「body / aiInstr」だけに戻す。
     ・chr6_slots_meta は **HOLD しない**。
       現行 canonical hash 規約では meta.name / lastOpenedAt 等は hash 入力ではないため、
       分類前に meta 全体を DROP する必要がない。
       fix705 では DROP していたため通常起動の lastOpenedAt 更新が失われていた
       （META_HOLD_LASTOPENED_LOSS / MEDIUM / CONFIRMED）。
     ・current document からの write を止めるだけ。他 tab を制御する仕組みは持たない。 */
  function heldKeys(){ return allowList().slice(); }
  function isHeld(k){
    var a = heldKeys();
    for (var i = 0; i < a.length; i++) if (a[i] === String(k)) return true;
    return false;
  }

  // =====================================================================
  // state / stats
  // =====================================================================
  var chosenDraft;
  var state = {
    build: BUILD, storyId: STORY_ID, bodyKey: BODY_KEY, aiKey: AI_KEY,
    held: false, holdInstalled: false, resolved: false,
    phase: 'init',            /* init / held / classifying / applied / released / stopped */
    verdict: null,            /* CANONICAL_SAME_HASH / CANONICAL_APPLIED / SHADOW / NOT_FOUND / … */
    error: null,              /* NETWORK / AUTH / PARSE / HASH / APPLY_PARTIAL / … */
    errorCode: null,          /* ★fix838: 409 のときだけ Worker の errorCode を載せる（観測用） */
    serverRev: null,          /* ★document runtime live authority（共有 rev map には書かない） */
    serverHash: null,
    localHash: null,
    markerAuthority: null,
    keyDivergence: null,
    serverTitle: null, localTitle: null, freshLocal: false,
    legacy: false, legacyHashComputed: false,
    provisionalHome: null,    /* ★fix757: home へ返した理由（返していなければ null） */
    schema: null              /* ★fix755: fresh 分類が確定した row の schema（1/2）。未分類は null */
  };
  var stats = {
    holdBlockedSet: 0, holdBlockedRemove: 0, lastBlockedKey: null,
    getstory: 0, netFail: 0,
    sameHash: 0, applies: 0, reloads: 0, partial: 0, stops: 0,
    titleUnresolved: 0, legacySameHash: 0, legacyUnsupported: 0,
    provisionalHome: 0,          /* ★fix757: 暫定 authority を home へ返した回数（document あたり最大1） */
    f781LocalAhead: 0, f781Holds: 0, f781Errors: 0,   /* ■fix781: apply を止めた回数（local 先行 / terminal hold） */
    /* ★意図的に迂回したことを観測可能にする（裁定要件） */
    bypass: { nativeWrites: 0, keys: [], bypassed: ['fix698:layer1-setItem', 'fix402:wrapSetItem', 'fix527:mirror-lock', 'fix706:write-hold'] }
  };
  var LEDGER = [], LEDGER_CAP = 30;
  function note(row){ try { row.t = Date.now(); LEDGER.push(row); while (LEDGER.length > LEDGER_CAP) LEDGER.shift(); } catch(e){} }

  // =====================================================================
  // ★★fix757: PROVISIONAL AUTHORITY RESOLUTION
  //   fix694 が「暫定」authority を与えた document（local meta にも body にも無い id）は、
  //   server canonical row が確認できなかった時点で **home へ返す**のが正しい終端。
  //   ・HOLD は解除しない（＝body / aiInstr の local write は 0 のまま）
  //   ・local を 1 バイトも書かない / server へ追加の request を出さない
  //   ・document あたり 1 回だけ（went757）
  //   ・fix694 が本 authority を与えた document（provisional=false）の挙動は 1 つも変えない
  // =====================================================================
  function provisional757(){
    try { var F = window.__v292Dfix694; return !!(F && F.provisional === true); } catch(e){ return false; }
  }
  var went757 = false;
  function toHome757(why){
    if (went757) return false;
    went757 = true;
    stats.provisionalHome++;
    state.provisionalHome = String(why || '');
    note({ provisional: 'home', why: String(why || '') });
    try { console.warn(TAG, 'provisional authority unresolved (' + why + ') — local write 0 のまま home へ戻す'); } catch(e){}
    try { location.replace('home.html'); } catch(e){}
    return true;
  }

  function stop(code, extra){
    state.phase = 'stopped'; state.error = code; stats.stops++;
    var r = { stop: code }; if (extra) for (var k in extra) r[k] = extra[k];
    note(r);
    try { console.warn(TAG, 'STOP:', code, '（local データは保持。write hold は継続）'); } catch(e){}
    /* ★fix757: 暫定 authority の document は STOP のまま留まってはいけない（未登録 id の
       ページに居座ると、以後の write は HOLD で全部落ちるだけ）。HOLD 継続のまま home へ戻す。 */
    if (provisional757()) toHome757('STOP:' + code);
    /* ★★fix859/fix860 STORY_PASSCODE: 「この物語は passcode で保護されている」ときだけ、
       UI へ 1 回通知する。★HOLD も write も retry も **1 行も変えない**（裁定: client 側に
       追加の HOLD patch は作らない）。hook が居なければ完全に従来どおり。
       ★404 や他の STOP を STORY_LOCKED として扱わない（errorCode を厳密に見る）。 */
    try {
      if (code === 'CAPABILITY_409' && state.errorCode === 'STORY_LOCKED'
          && typeof window.__chronicleStoryLockedHook === 'function') {
        window.__chronicleStoryLockedHook(STORY_ID, { reason: (extra && extra.reason) || null,
                                                      errorCode: state.errorCode });
      }
    } catch (e) {}
    return r;
  }

  // =====================================================================
  // (1) WRITE HOLD — storage 境界・document scoped
  //   ・対象は **この document の story の 2 key だけ**。他 story / 他 key は素通し。
  //   ・block = 「捨てる」。既存値は書き換えない（KEEP LOCAL DATA）。
  //   ・marker(v292Dfix702_storyAuth) の有無に関係なく張る（裁定 Q2）。
  // =====================================================================
  function installHold(){
    if (state.holdInstalled || !BODY_KEY) return false;
    var f654 = window.__v292Dfix654;
    if (!f654 || typeof f654.wrap !== 'function') { state.error = 'NO_STORAGE_TRAP'; return false; }
    var prevSet = f654.wrap('setItem', function(k, v){
      try {
        if (state.held && isHeld(k)){
          stats.holdBlockedSet++; stats.lastBlockedKey = String(k);
          return;                                     /* ★捨てる。既存値は無変更 */
        }
      } catch(e){}
      return prevSet ? prevSet.call(this, k, v) : undefined;
    });
    var prevRem = f654.wrap('removeItem', function(k){
      try {
        if (state.held && isHeld(k)){
          stats.holdBlockedRemove++; stats.lastBlockedKey = String(k);
          return;                                     /* ★KEEP DATA: 削除も止める */
        }
      } catch(e){}
      return prevRem ? prevRem.call(this, k) : undefined;
    });
    state.holdInstalled = true; state.held = true; state.phase = 'held';
    note({ hold: 'installed', keys: heldKeys() });
    return true;
  }
  function releaseHold(why){
    state.held = false; state.resolved = true; state.phase = 'released';
    note({ hold: 'released', why: why });
    /* ■fix895: 判定確定の通知だけ（state / storage / network 変更 0）。受け手は fix697 の re-entry resume。 */
    try { window.dispatchEvent(new Event('chr:f705-released')); } catch(e){}
  }

  // =====================================================================
  // (2) canonical hydration 専用 native writer
  //   ★fix705 内部からのみ / apply window 中のみ / allowlist の key のみ。
  //   ★汎用 writer として export しない（window へ出さない）。
  // =====================================================================
  var applyWindow = false;
  /* ★fix755: schema2 hydrate の書込先は fix743.keysFor(STORY_ID) の固定集合
     （body + sidecar 13 keys）。新しい key mapping をここに作らない。
     schema1 のときは従来どおり body / aiInstr の 2 key のみ。 */
  function applyAllowedKeys(){
    if (state.schema === 2){
      try {
        var C = window.__v292DfixCC2;
        if (C && typeof C.keysFor === 'function' && STORY_ID){
          var K = C.keysFor(STORY_ID), out = [];
          for (var f in K){ if (Object.prototype.hasOwnProperty.call(K, f)) out.push(String(K[f])); }
          return out;
        }
      } catch(e){}
      return [];                                   /* builder 不在 = 書込 0（fail-closed） */
    }
    return allowList();
  }
  function isApplyAllowed(k){
    var a = applyAllowedKeys();
    for (var i = 0; i < a.length; i++) if (a[i] === String(k)) return true;
    return false;
  }
  function applyWrite(k, v){
    if (!applyWindow) return { ok: false, reason: 'NOT_IN_APPLY_WINDOW' };
    if (!isApplyAllowed(k)) return { ok: false, reason: 'KEY_NOT_ALLOWED' };
    var f654 = window.__v292Dfix654;
    var nat = (f654 && typeof f654._native === 'function') ? f654._native('setItem') : null;
    if (typeof nat !== 'function') return { ok: false, reason: 'NO_NATIVE_SETITEM' };
    try {
      nat.call(localStorage, String(k), String(v));
      stats.bypass.nativeWrites++;
      if (stats.bypass.keys.indexOf(String(k)) < 0) stats.bypass.keys.push(String(k));
      return { ok: true };
    } catch(e){ return { ok: false, reason: 'QUOTA_OR_THROW', detail: String(e && e.message || e) }; }
  }
  /* ★fix755: schema2 hydrate 専用の remove（server 側 null の sidecar を exact に反映する）。
     apply window 中 / 許可キーのみ / fix654 native removeItem 経由。export しない。 */
  function applyRemove(k){
    if (!applyWindow) return { ok: false, reason: 'NOT_IN_APPLY_WINDOW' };
    if (!isApplyAllowed(k)) return { ok: false, reason: 'KEY_NOT_ALLOWED' };
    var f654 = window.__v292Dfix654;
    var nat = (f654 && typeof f654._native === 'function') ? f654._native('removeItem') : null;
    if (typeof nat !== 'function') return { ok: false, reason: 'NO_NATIVE_REMOVEITEM' };
    try {
      nat.call(localStorage, String(k));
      stats.bypass.nativeWrites++;
      if (stats.bypass.keys.indexOf(String(k)) < 0) stats.bypass.keys.push(String(k));
      return { ok: true };
    } catch(e){ return { ok: false, reason: 'REMOVE_THROW', detail: String(e && e.message || e) }; }
  }

  /* ★★fix706: title hydration は **実行しない**（裁定 (c) ADOPT / (b) HOLD）。
     applyTitleMeta は削除した。理由:
       ・chr6_slots_meta の表示名 field は name であり title ではない
         （CANONICAL_TITLE_SOURCE_CONTRACT / HIGH / CONFIRMED MISMATCH / OPEN）
       ・server canonical title は現行 client 由来 row では実質 '' なので、
         それを local へ hydrate すると表示名を空にする危険がある
       ・migration / compatibility 設計なしに me.title → me.name へ変えることも禁止
     したがって fix706 は「title が一致する場合だけ body / aiInstr を apply する」
     fail-closed 方針にする（下記 doApply の TITLE_CONTRACT_UNRESOLVED）。 */

  // =====================================================================
  // (3) 通信（fix697/fix700 と同一規約・独立実装）
  // =====================================================================
  function proxyUrl(){
    try {
      var u = (lsg('v292ProxyUrl') || '').replace(/\s+/g, '');
      if (u) return u.replace(/\/+$/, '');
      if (window.__v292Dfix247bapi && window.__v292Dfix247bapi.DEFAULT_PROXY_URL) return window.__v292Dfix247bapi.DEFAULT_PROXY_URL;
    } catch(e){}
    return 'https://novel-proxy.sansan2103.workers.dev';
  }
  function authHeaders(payload){
    var h = { 'Content-Type': 'application/json' };
    try { var g = (window.__chronicleGoogleId && window.__chronicleGoogleId()) || ''; if (g) h['x-google-id'] = g; } catch(e){}
    try { var p = (lsg('v292ProxyPass') || '').replace(/^\s+|\s+$/g, ''); if (p) h['x-chronicle-pass'] = p; } catch(e){}
    /* ★fix837: Google トークンは 1 時間で失効し refresh 経路が無い。長寿命 session を併送して cloud write を止めない。
       **x-google-id は従来どおり併送する**（CLIENT_MUST_KEEP_SENDING_GOOGLE_ID）。
       supplier(fix328) が無いページ（home.html）だけ fix697 と同じ read-only の localStorage fallback を使う。 */
    try {
      var s837 = '';
      if (typeof window.__chronicleSessionId === 'function') { try { s837 = window.__chronicleSessionId() || ''; } catch(e){ s837 = ''; } }
      else if (localStorage.getItem('v292Dfix837Off') !== '1') {
        var o837 = JSON.parse(localStorage.getItem('v292Dfix837_sess') || 'null');
        if (o837 && o837.sid && o837.ts && (Date.now() - o837.ts) < 604800000) s837 = o837.sid;
      }
      if (s837) h['x-chronicle-session'] = s837;
    } catch(e){}
    /* ★★fix859 STORY_PASSCODE: story 単位の unlock token を付ける。
       供給元は v292Dfix859-story-session.js **1 つだけ**（fix837 と同じ supplier パターン）。
       ここは「payload を渡して、返ってきたら載せる」だけで、★token 管理は一切しない。
       supplier が居ない / kill switch ON / その sid の token が無い → 何も足さない＝従来どおり。 */
    try {
      var t859 = (typeof window.__chronicleStorySessionFor === 'function')
                 ? (window.__chronicleStorySessionFor(payload) || '') : '';
      if (t859) h['x-chronicle-story-session'] = t859;
    } catch (e) {}
    return h;
  }
  function isLoggedIn(){ var h = authHeaders(); return !!(h['x-google-id'] || h['x-chronicle-pass'] || h['x-chronicle-session']); }
  function post(payload, cb){
    var ac = null, timer = null;
    try { ac = new AbortController(); timer = setTimeout(function(){ try { ac.abort(); } catch(e){} }, TIMEOUT_MS); } catch(e){}
    var opts = { method: 'POST', headers: authHeaders(payload), body: JSON.stringify(payload) };
    if (ac) opts.signal = ac.signal;
    fetch(proxyUrl() + '/save', opts).then(function(res){
      return res.json().then(function(j){ return { status: res.status, j: j }; },
                             function(){ return { status: res.status, j: null }; });
    }).then(function(r){ if (timer) clearTimeout(timer); cb(null, r); })
    ['catch'](function(e){ if (timer) clearTimeout(timer); cb(e, null); });
  }

  // =====================================================================
  // (4) local canonical hash
  //   ★fix697 の projection / canonicalString を **再実装しない**（規約分岐を作らない）。
  //     fix697.contentHash は on() を見ないので OFF でも使える。
  //     fix697 が居ない場合は HASH_UNAVAILABLE として STOP（local を正本にしない）。
  // =====================================================================
  function localHash(cb){
    var W = window.__v292Dfix697;
    if (!W || typeof W.contentHash !== 'function') return cb(null, 'HASH_UNAVAILABLE');
    try { W.contentHash(function(h){ cb(h || null, h ? null : 'HASH_NULL'); }); }
    catch(e){ cb(null, 'HASH_THROW'); }
  }
  /* ★fix755: schema2 row 用の local hash。fix697.contentHashV2（= fix743 builder +
     既存 canonicalString の単一実装）を使う。fix705 に serializer を作らない。 */
  function localHashV2(cb){
    var W = window.__v292Dfix697;
    if (!W || typeof W.contentHashV2 !== 'function') return cb(null, 'HASH_V2_UNAVAILABLE');
    try { W.contentHashV2(STORY_ID, function(h, err){ cb(h || null, h ? null : (err || 'HASH_V2_NULL')); }); }
    catch(e){ cb(null, 'HASH_V2_THROW'); }
  }
  /* ★fix755: 分類済み schema に応じた hash 経路（schema1 は従来と byte 同一の経路） */
  function localHashForSchema(cb){
    if (state.schema === 2) return localHashV2(cb);
    return localHash(cb);
  }

  // =====================================================================
  // ■fix781(Phase 2.5A) — UNSYNCED LOCAL PROGRESS RESOLUTION
  //   serverHash / serverRev / localHash が揃った 1 点でだけ呼ばれる **read-only 判定**。
  //   ・fix705 は localStorage へ書かない契約（このファイル冒頭 L52）なので、
  //     marker の永続化は必ず window.__v292Dfix781 へ委譲する。guard 不在でも
  //     判定（block するかどうか）は成立させる = fail-closed を guard 依存にしない。
  //   ・turn 数は使わない（旧新の単調性チェックは入れない）。hash と rev と generation だけ。
  //   ・auto merge 0 / silent overwrite 0 / server への追加 request 0。
  //   判定順（裁定）: x(adopt) → y(keep-local) → e(lost ACK) → f(stale intent)
  //                   → d(clean) → a(bootstrap) → b(server at base) → c(diverged)
  // =====================================================================
  /* ■fix911 v2 helpers（S2 boot 経路） */
  var F911_SPRE = 'v292Dfix402_f911_';
  var f911Asked = false, f911Res = null;
  function f911Off(){ return lsg('v292Dfix911Off') === '1'; }
  function f911Need(j){
    try {
      if (f911Off() || f781Off() || state.schema !== 2 || !j || !j.record) return false;
      var W = window.__v292Dfix697; if (!W || typeof W.s2Proof !== 'function') return false;
      var m = f781Marker(); if (!m) return false;
      if (m.state !== 'DIRTY_INTENT' && m.state !== 'DIRTY_LOCAL') return false;
      var lcRev = (m.lastConfirmed && typeof m.lastConfirmed.serverRev === 'number') ? m.lastConfirmed.serverRev : null;
      var srev = (typeof state.serverRev === 'number') ? state.serverRev : null;
      return (lcRev != null && srev != null && srev !== lcRev);
    } catch(e){ return false; }
  }
  function lss911(k, v){
    try { var W = window.__v292Dfix654; var nat = (W && typeof W._native === 'function') ? W._native('setItem') : null;
          if (typeof nat === 'function'){ nat.call(localStorage, k, v); return lsg(k) === v; } } catch(e){}
    try { Storage.prototype.setItem.call(localStorage, k, v); return lsg(k) === v; } catch(e2){ return false; }
  }
  function resolve781(j){
    if(chosenDraft)return {action:'ALLOW',reason:'USER_ADOPT_SERVER'}
    if (f781Off()) return null;
    /* ■fix781d ★QA専用 fault injection（fixture/実機受入で「意図的throw→fail-closed」を実測するための検証口。
       本番では立てない。fix476.__rng と同系の作法。 */
    if (lsg('v292Dfix781dQaThrow') === '1') throw new Error('fix781d-qa-fault-injection');
    var G = null; try { G = window.__v292Dfix781 || null; } catch(e){ G = null; }
    var m  = f781Marker();
    var lh = state.localHash ? String(state.localHash) : null;
    var sh = state.serverHash ? String(state.serverHash) : null;
    var srev = (typeof state.serverRev === 'number') ? state.serverRev : null;
    var gen  = m ? (+m.localGeneration || 0) : 0;
    var lcRev = (m && m.lastConfirmed && typeof m.lastConfirmed.serverRev === 'number') ? m.lastConfirmed.serverRev : null;
    var lcFp  = (m && m.lastConfirmed && m.lastConfirmed.fingerprint != null) ? String(m.lastConfirmed.fingerprint) : null;
    var infl  = (m && m.inFlightSave) ? m.inFlightSave : null;
    function isDirtyState(s){ return s === 'DIRTY_INTENT' || s === 'DIRTY_LOCAL'; }

    /* HOLD の共通終端: marker を terminal 状態にし、Recovery Draft を作り、banner を出す。 */
    function toHold(nextState, reason){
      var out = { action:'HOLD', state: nextState, reason: reason,
                  lastConfirmedRev: lcRev, gen: gen };
      try {
        if (G && typeof G.transition === 'function'){
          G.transition(STORY_ID, nextState, { pendingServerRev: srev, pendingServerHash: sh,
                                              reason: reason, detectedAt: Date.now() });
        }
        if (G && typeof G.draftCreate === 'function'){
          G.draftCreate(STORY_ID, { schema: (state.schema === 2 ? 2 : 1), serverRev: srev, serverHash: sh,
                                    reason: reason,
                                    /* CASE F は server 側 record も畳む（local を選んでも server 内容が失われないように） */
                                    serverRecord: (nextState === 'DIVERGED' && j && j.record) ? j.record : null },
            function(ok, err){
              if (!ok) { try { console.warn(TAG, 'fix781: Recovery Draft を作れなかった:', err); } catch(e){} }
            });
        }
        if (G && typeof G.banner === 'function') G.banner(STORY_ID, nextState);
      } catch(e){}
      return out;
    }
    /* marker の in-place 更新（G があるときだけ永続化。無ければ判定だけ進める）。 */
    function patch(nextState, extra){
      if (m) { m.state = nextState; if (extra) for (var k in extra) m[k] = extra[k]; }
      try { if (G && typeof G.transition === 'function') G.transition(STORY_ID, nextState, extra || null); } catch(e){}
    }

    /* (x) ADOPT_SERVER — banner ①「ローカルを退避してクラウド版を開く」を押した後の boot。
           押した時点の serverRev と今回の serverRev が同じときだけ apply を許す。 */
    if (m && m.adopt && m.adopt.serverRev != null && srev != null && +m.adopt.serverRev === srev){
      /* ■fix927（GPT #127-CV A）: 同じ rev なのに hash が押したときと違う＝矛盾 → 止める（apply しない） */
      if (f927On() && m.adopt.serverHash && sh && String(m.adopt.serverHash) !== String(sh)) return toHold('DIVERGED', 'ADOPT_SAME_REV_HASH_MISMATCH');
      return { action:'ALLOW', reason:'USER_ADOPT_SERVER' };
    }
    /* ■fix927（GPT #127-CV A）: 「ローカルを退避してクラウド版を開く」は、押した後に server が進んでいても、
       今回の boot で取得した最新の正本を 1 回で開く。条件：退避（draftId・押した時点で読み戻し確認済み）があり、
       今の server rev が押した時点の rev 以上（巻き戻りは止める）。apply は従来の経路（PUT 0）。lastConfirmed は apply 後の
       SAME_HASH boot（fix896）でだけ更新される。kill: v292Dfix927Off='1'。 */
    if (f927On() && m && m.adopt && m.adopt.draftId && m.adopt.serverRev != null && srev != null && srev > +m.adopt.serverRev){
      note({ f927: 'ADOPT_LATEST', fromRev: +m.adopt.serverRev, toRev: srev });
      return { action:'ALLOW', reason:'USER_ADOPT_SERVER_LATEST' };
    }

    /* (y) KEEP_LOCAL — banner ②「このままローカルで続ける」を押した後の boot。
           明示同意なので auto merge ではない。押した時点の serverRev と同じときだけ有効。 */
    if (m && m.userChoice && m.userChoice.kind === 'KEEP_LOCAL' &&
        m.userChoice.atServerRev != null && srev != null && +m.userChoice.atServerRev === srev)
      return { action:'LOCAL_AHEAD', reason:'USER_KEEP_LOCAL', lastConfirmedRev: lcRev, gen: gen };

    /* (e) LOST ACK RECONCILE — 送信は落ちたが server には載っていた。
           server の現在内容が「自分が送った内容」そのものなら、それは confirm 済みと同義。 */
    if (m && infl && sh && infl.fingerprint != null && String(infl.fingerprint) === sh){
      var sameGen = ((+gen || 0) === (+infl.generation || 0));
      lcRev = srev; lcFp = sh;
      if (m) { m.lastConfirmed = { serverRev: srev, fingerprint: sh }; m.inFlightSave = null; }
      infl = null;
      try {
        if (G && typeof G.confirm === 'function'){
          /* confirm は inFlightSave / generation を見て CLEAN 可否を自分で決める（二重実装しない） */
          G.confirm(STORY_ID, srev, sh);
        }
      } catch(e){}
      if (sameGen && m) m.state = 'CLEAN';
      /* → 以下の (f)/(d)/(b)/(c) で再評価する（ここでは return しない） */
    }

    /* (f) STALE DIRTY_INTENT — dirty を立てたが local は lastConfirmed と同一内容だった
           （false positive。prevSet throw 容認や同値上書きで起こる）。安全に CLEAN へ。 */
    if (m && isDirtyState(m.state) && lcFp && lh && lh === lcFp){
      patch('CLEAN', { inFlightSave: null });
      if (m) m.inFlightSave = null;
      infl = null;
    }

    /* (d) CLEAN — local は lastConfirmed そのもの＝未同期の作業が無い。
           server 側が違う内容なのは他端末の正当な更新。従来どおり apply する（回帰させない）。 */
    if (m && m.state === 'CLEAN' && !infl && lcFp && lh && (lh === lcFp || window.__v292Dfix697?.confirmedHead?.(STORY_ID,m.lastConfirmed,j)))
      return { action:'ALLOW', reason:'CLEAN_CROSS_DEVICE_PULL' };

    /* (a) BOOTSTRAP — marker が無い（fix781 導入前から在る端末の初回 boot）。
           local に本文が実在して hash が食い違う = 実事故と同じ形なので必ず止める。
           local に本文が無い（新端末 bootstrap）は従来どおり通す。 */
    if (!m){
      var hasBody781 = false;
      try { hasBody781 = (lsg(BODY_KEY) != null); } catch(e){ hasBody781 = false; }
      if (hasBody781 && lh && sh && lh !== sh) return toHold('BOOTSTRAP_HOLD', 'NO_GUARD_MARKER_LOCAL_BODY_PRESENT');
      return null;                                   /* 従来どおり（fix755d/f の新端末 hydrate を壊さない） */
    }

    /* (b) SERVER AT BASE — local は dirty だが server は自分の lastConfirmed から 1 歩も動いていない。
           = 単に未送信なだけ。apply は不要かつ有害。local を保持して保存フローに追い付かせる。 */
    if (isDirtyState(m.state) && lcRev != null && srev != null && srev === lcRev)
      return { action:'LOCAL_AHEAD', reason:'SERVER_AT_LAST_CONFIRMED_REV', lastConfirmedRev: lcRev, gen: gen };

    /* (c) TRUE DIVERGENCE — local が dirty かつ server rev が lastConfirmed から進んでいる。
           どちらも捨てられないので Draft を作って止め、ユーザーに選ばせる。 */
    if (isDirtyState(m.state)){
      /* ■fix911 v2（SA-3 S2）: exact 証明が成立したときだけ、remote（別端末の新 turn）を apply し、
         local roster307 は stash して apply 後（reload 後）に fix697 が書き戻す。それ以外は従来どおり DIVERGED。 */
      if (f911Res && f911Res.ok === true && typeof f911Res.localRosterRaw === 'string' && lcRev != null){
        try {
          var okS = lss911(F911_SPRE + STORY_ID, JSON.stringify({ v: 2, storyId: String(STORY_ID), roster: f911Res.localRosterRaw,
                    remoteRosterV: f911Res.remoteRosterV, serverRev: srev, serverHash: sh, lcRev: lcRev, createdAt: Date.now() }));
          /* local の差分は roster307 だけ（exact 証明済み）で、その raw は stash に readback 済み。
             Recovery Draft は apply と競合して作れない（FINGERPRINT_RECHECK_MISMATCH）ので作らない。 */
          if (okS){
            note({ f911: 'S2_ROSTER_REBASE', lcRev: lcRev, serverRev: srev });
            return { action:'ALLOW', reason:'S2_ROSTER_REBASE' };
          }
        } catch(e911){}
      }
      return toHold('DIVERGED', (lcRev == null) ? 'DIRTY_WITH_NO_LAST_CONFIRMED' : 'SERVER_REV_ADVANCED');
    }

    /* 上のどれにも当てはまらない（CLEAN なのに lh != lastConfirmed.fingerprint 等）。
       marker の外で local が書き換わった可能性があり安全側を判定できないので fail-closed。 */
    return toHold('DIVERGED', 'UNRESOLVED_GUARD_STATE');
  }

  // =====================================================================
  // (5) marker（fix702 の cache を **読むだけ**。分類の高速化用。HOLD の条件にはしない） 
  // =====================================================================
  function markerOf(id){
    try {
      var m = JSON.parse(lsg('v292Dfix702_storyAuth') || '{}');
      if (m && typeof m === 'object' && m[id]) return m[id];
    } catch(e){}
    return null;
  }

  // =====================================================================
  // (6) applied record（sessionStorage・収束判定）
  // =====================================================================
  function readApplied(){
    try {
      var r = JSON.parse(ssGet(APPLIED_KEY) || 'null');
      if (!r || typeof r !== 'object') return null;
      if (String(r.storyId) !== String(STORY_ID)) return null;      /* ★別 story の record は使わない */
      return r;
    } catch(e){ return null; }
  }
  function writeApplied(rec){ return ssSet(APPLIED_KEY, JSON.stringify(rec)); }
  function consumeApplied(){ ssDel(APPLIED_KEY); }

  // =====================================================================
  // (7) 分類 → same-hash / apply / 解除 / STOP
  // =====================================================================
  var classifyStarted = false;
  function classify(cb){
    cb = (typeof cb === 'function') ? cb : function(){};
    if (!on()) return cb({ skipped: 'OFF' });
    if (!STORY_ID) return cb({ skipped: 'NO_STORY_ID' });
    if (classifyStarted) return cb({ skipped: 'ALREADY_RAN' });    /* ★document あたり1回 */
    /* ★fix721.2: restore-hold 中は開始しない（classifyStarted を消費しない = hold 解除後に実行可能） */
    if (restoreHold721()) return cb({ skipped: 'restore-hold' });
    /* ■fix781: unsynced terminal hold 中も開始しない（classifyStarted を消費しない） */
    if (unsyncedHold781()) return cb({ skipped: 'unsynced-hold-781' });
    classifyStarted = true;
    state.phase = 'classifying';

    if (!isLoggedIn()) return cb(stop('AUTH', { detail: 'not logged in' }));

    var mk = markerOf(STORY_ID);
    state.markerAuthority = mk ? String(mk.authority || '') : null;

    stats.getstory++;
    /* ★★fix755(裁定 BLOCKER#12): current document の authoritative read を
       **schema2-capable** にする。fix697.getStoryV2Once（op:'getstory' 固定 /
       clientCanonicalSchemaMax:2 内部固定）を使う。汎用 shadowRequest には触らない。
       ★fix697 契約: cb(result, errorCode)（fix705 の post とは引数順が逆。罠#3）。 */
    var W755 = window.__v292Dfix697;
    if (!W755 || typeof W755.getStoryV2Once !== 'function')
      { var r840a = cb(stop('NETWORK', { detail: 'NO_V2_READ_PATH' })); f840Schedule(); return r840a; }
    W755.getStoryV2Once(STORY_ID, function(r, e, choice){
      chosenDraft=choice||null
      if(e==='EDIT_HOLD'||e==='EDIT_REOPEN'||e==='EDIT_STALE')return cb(stop(e));
      if (e === 'NOT_LOGGED_IN') { stats.netFail++; return cb(stop('AUTH', { detail: e })); }
      if (e || !r) { stats.netFail++; var r840b = cb(stop('NETWORK', { detail: e ? String(e) : 'no response' })); f840Schedule(); return r840b; }
      if (r.status === 404) {
        consumeApplied(); state.verdict = 'NOT_FOUND';
        /* ★fix757: 暫定 authority なら server に row が無い＝この端末が開いてよい物語ではない。
           HOLD を解除せずに home へ返す（local write 0 / fix756 も起動しない）。 */
        if (provisional757()){ toHome757('NOT_FOUND'); return cb({ verdict: 'NOT_FOUND', provisionalHome: true }); }
        releaseHold('not-found'); return cb({ verdict: 'NOT_FOUND' });
      }
      if (r.status === 401 || r.status === 403) { stats.netFail++; return cb(stop('AUTH', { status: r.status })); }
      /* ★★fix838 NON_TRANSIENT_409_CLASSIFICATION_V1（②GPT ACCEPT 2026-09-08）
         409 は通信障害ではない。CLIENT_SCHEMA_TOO_OLD / CANONICAL_WRITE_DISABLED /
         SHADOW_DELETED のように **再試行しても永久に直らない** 契約・状態の拒否である。
         これを NETWORK に丸めると「無言 write-hold」になり、利用者にも運用にも見えない。
         ★書くかどうかの判断は 1 行も変えない。HOLD は従来どおり **解除しない**（fail-closed 維持）。
           変えるのは verdict 名と counter と観測口だけ。kill = v292Dfix838Off='1'。
         ★fix840 との合成: 409 はここで捕まるので f840Schedule() へ落ちず、再試行されない。 */
      if (r.status === 409 && !f838Off()) {
        stats.capabilityFail = (stats.capabilityFail || 0) + 1;
        state.errorCode = (r.j && r.j.errorCode) || null;
        return cb(stop('CAPABILITY_409', { status: 409, errorCode: state.errorCode }));
      }
      if (r.status !== 200 || !r.j || !r.j.ok) { stats.netFail++;
        var r840c = cb(stop('NETWORK', { status: r.status,
                                    errorCode: (r.j && r.j.errorCode) || null }));
        f840Schedule(); return r840c; }

      var j = r.j;
      var auth = String(j.authority || 'shadow');
      state.serverRev = (typeof j.rev === 'number') ? j.rev : null;
      state.serverHash = j.serverHash || null;
      /* ★fix755: row schema を確定（Worker getstory は recordSchema を返す） */
      state.schema = (typeof j.recordSchema === 'number') ? j.recordSchema
                   : ((j.record && j.record.schema === 2) ? 2 : 1);

      if (auth === 'shadow') {
        /* ★downgrade 禁止: marker が canonical なのに server が shadow → 競合として STOP */
        if (state.markerAuthority === 'canonical') {
          return cb(stop('AUTHORITY_CONFLICT', { markerAuthority: 'canonical', serverAuthority: 'shadow' }));
        }
        consumeApplied(); state.verdict = 'SHADOW';
        /* ★fix757: 暫定 authority + shadow row は「この端末に本文が無い legacy 状態」。
           local を書かずに home へ返す（shadow の hydrate 経路はここには無い）。 */
        if (provisional757()){ toHome757('SHADOW'); return cb({ verdict: 'SHADOW', provisionalHome: true }); }
        releaseHold('shadow'); return cb({ verdict: 'SHADOW' });
      }
      if (auth !== 'canonical') {
        return cb(stop('UNKNOWN_AUTHORITY', { serverAuthority: auth }));
      }
      if (j.deleted) {
        /* live delete は STEP3E スコープ外。触らずに STOP（KEEP DATA） */
        return cb(stop('SERVER_TOMBSTONE', {}));
      }
      if (!j.record || typeof j.record !== 'object') return cb(stop('PARSE', { detail: 'no record' }));
      if (!state.serverHash) return cb(stop('PARSE', { detail: 'no serverHash' }));

      localHashForSchema(function(lh, herr){
        if (!lh) {
          /* ★fix755d(実機 iPhone E2E で観測): schema2 + local body 不在 = 新端末 bootstrap。
             local に守るべき本文が無いので HASH 失敗で止めず、server canonical の
             hydrate(apply)へ進む。fix694 が authority を与えた document（= meta 登録済み）
             だけがここへ来る。schema1 と「body があるのに hash 失敗」は従来どおり STOP。 */
          var freshLocal755 = false;
          try {
            /* ★fix755f: meta 登録が無い端末（旧パッケージ同期が body だけ配った状態を実機で観測）
               も bootstrap 対象。local に「title の主張」が存在しないため、server canonical を
               正として hydrate + meta 登録する。それ以外の hash 失敗は従来どおり STOP。 */
            freshLocal755 = (state.schema === 2 &&
                             (lsg(BODY_KEY) == null || localMetaName755() === null));
          } catch(e755d){}
          if (!freshLocal755) return cb(stop('HASH', { detail: herr }));
          state.freshLocal = true;
        }
        state.localHash = lh || null;

        /* ---- same-hash（新 contract）: 1バイトも書かない ---- */
        if (lh === state.serverHash) {
          stats.sameHash++;
          consumeApplied();
          state.verdict = 'CANONICAL_SAME_HASH';
          try { var Mk = window.__v292Dav2Map; if (Mk && typeof Mk.confirmedCanonical === 'function') Mk.confirmedCanonical(STORY_ID, j.record.body, 'f705-same-hash'); } catch(eKnw){}   /* ★fixKNW: confirmed canonical → av2 known refresh (memory only, write 0) */
          try { f896Reconcile(); } catch(e896){}      /* ■fix896: marker の lastConfirmed を Cloud rev へ（story data write 0） */
          releaseHold('same-hash');
          return cb({ verdict: 'CANONICAL_SAME_HASH', serverRev: state.serverRev });
        }

        var srvTitle0 = (j.record && j.record.title != null) ? String(j.record.title) : '';
        /* ---- ★fix707: legacy empty-title row の判定（server.title === '' のときだけ試す）
           ★fix755: schema2 row は fix750 の新契約でのみ作られる（legacy 旧契約 row は存在しない）
                    ため schema1 のときだけ。schema2 は通常 diff 経路へ。 ---- */
        if (srvTitle0 === '' && state.schema !== 2) {
          return legacyEmptyTitleHash(function(lgh){
            state.legacyHashComputed = !!lgh;
            if (lgh && lgh === state.serverHash) {
              /* ★serverHash 一致を確認できた場合のみ legacy と認める */
              stats.legacySameHash++;
              state.legacy = true;
              consumeApplied();
              state.verdict = 'CANONICAL_LEGACY_TITLE_EMPTY';
              releaseHold('legacy-empty-title-same-hash');
              return cb({ verdict: 'CANONICAL_LEGACY_TITLE_EMPTY', serverRev: state.serverRev });
            }
            /* ★★fix707 FINAL SAFETY CUT
               legacy hash も不一致。この時点では
                 ・旧 contract（title を '' として commit した）row なのか
                 ・新 contract で local meta.name が本当に空の row なのか
               を server.title === '' だけからは判定できない。
               したがって **body を hydrate しない**（LEGACY_EMPTY_TITLE_DIFF_HYDRATION = REJECTED）。
               local title も '' のときだけ、新 contract の blank-title row として
               通常の diff 経路へ進む（title は一致しているので契約違反ではない）。 */
            var lt0 = localProjectionTitle();
            if (lt0 === null) return cb(stop('TITLE_CONTRACT_UNRESOLVED', { reason: 'NO_LOCAL_PROJECTION' }));
            if (lt0 !== '') {
              stats.legacyUnsupported++;
              return cb(stop('LEGACY_TITLE_DIFF_UNSUPPORTED', {
                reason: 'SERVER_EMPTY_TITLE_WITH_LOCAL_TITLE_AND_HASH_MISMATCH',
                serverTitleLen: 0, localTitleLen: lt0.length,
                note: 'body/aiInstr/meta write 0 / reload 0 / HOLD 継続（旧契約かを証明できない）'
              }));
            }
            return afterHash();
          });
        }
        return afterHash();

        function afterHash(){
        /* ■fix911 v2（S2・kill v292Dfix911Off）: DIRTY かつ Cloud が lastConfirmed から進んでいるときだけ、
           resolve781 の前に fix697 の exact 証明（非同期・書込 0・network 0）を 1 回だけ求める。 */
        if (!chosenDraft && !f911Asked && f911Need(j)){
          f911Asked = true;
          try {
            window.__v292Dfix697.s2Proof(STORY_ID, j.record, f781Marker(), function(r){
              f911Res = r || { ok: false, why: 'NO_RESULT' };
              try { note({ f911: 'PROOF', ok: !!f911Res.ok, why: f911Res.why || null }); } catch(eN){}
              afterHash();
            });
            return;
          } catch(eP){ f911Res = { ok: false, why: 'PROOF_THREW' }; }
        }

        /* ■fix781(Phase 2.5A): ここが破壊的 apply の唯一の入口。
           serverHash / serverRev / localHash が全部揃った **この 1 点** で
           「local が未同期のまま先行していないか」を marker から判定する。
           ・LOCAL_AHEAD … apply 0 / body write 0 / HOLD 解除。local を正本のまま
                           保存フロー(fix697 canonicalCommit*)に追い付かせる。
           ・HOLD        … apply 0 / body write 0 / HOLD 継続。Recovery Draft を作り
                           banner の 2 択でユーザーが決める（auto merge 0 / silent overwrite 0）。
           ・null/ALLOW  … 従来どおり（CLEAN な pull は 1 バイトも挙動を変えない）。 */
        var g781 = null;
        /* ■fix781d(2026-09-01 / GPT裁定): resolve781 の throw / 不正結果は **fail-closed**。
           旧実装は catch で null=従来 hydrate へ落ちており（fail-open）、guard にバグがあった場合
           「CLEAN と証明できない local へ server canonical を破壊的に apply しない」という
           2.5A の最重要不変条件が破れる。ERROR ≠ CLEAN。
           ・null は resolve781 の**設計された**「guard 対象外＝従来どおり」返値なので通す。
           ・throw / null 以外の未知の形は判定不能＝apply 0 / body write 0 / HOLD（stop）。
           ・UX は最小の text-only 通知のみ（既存 banner の 2 ボタンは draft/marker 前提のため使わない）。
           ・kill は fix781 と共通（v292Dfix781Off → resolve781 が先頭で null を返す＝この分岐に来ない）。 */
        var g781err = false;
        try { g781 = resolve781(j); } catch(e781){ g781err = true; }
        if (!g781err && g781 !== null){
          var a781 = g781 && g781.action;
          if (a781 !== 'ALLOW' && a781 !== 'LOCAL_AHEAD' && a781 !== 'HOLD') g781err = true;
        }
        if (g781err){
          stats.f781Errors++;
          try { console.warn(TAG, 'fix781d: guard 判定不能（throw/invalid）— fail-closed: server canonical を apply しません（ローカル保持）'); } catch(e){}
          try {
            if (document && document.body && !document.getElementById('v781derr')){
              var ed = document.createElement('div');
              ed.id = 'v781derr';
              ed.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:100000;'
                + 'background:#2a2438;color:#e8dfff;border:1px solid #6a5ba0;border-radius:10px;'
                + 'padding:8px 14px;font-size:13px;max-width:92vw;box-shadow:0 4px 16px rgba(0,0,0,.5)';
              ed.textContent = '同期状態を確認できないため、ローカルデータを保持しました（クラウドからの上書きは行いません）';
              document.body.appendChild(ed);
            }
          } catch(e){}
          return cb(stop('UNSYNCED_GUARD_ERROR', {
            note: 'resolve781 threw or returned invalid result — destructive apply 0 / local retained (fail-closed)' }));
        }
        if (g781 && g781.action === 'LOCAL_AHEAD'){
          stats.f781LocalAhead++;
          consumeApplied();
          state.verdict = 'CANONICAL_LOCAL_AHEAD';
          note({ f781: 'local-ahead', reason: g781.reason, serverRev: state.serverRev,
                 lastConfirmedRev: g781.lastConfirmedRev, gen: g781.gen });
          try { console.warn(TAG, 'fix781: local が未同期のまま先行 — server canonical を apply しない（local 保持 / 保存フローに任せる）'); } catch(e){}
          releaseHold('fix781-local-ahead');
          if (f927On() && g781.reason === 'USER_KEEP_LOCAL'){ try { var G927 = window.__v292Dfix781; if (G927 && typeof G927.keepLocalNotice === 'function') G927.keepLocalNotice(STORY_ID); } catch(e927){} }   /* ■fix927 */
          return cb({ verdict: 'CANONICAL_LOCAL_AHEAD', serverRev: state.serverRev,
                      unsynced: true, reason: g781.reason });
        }
        if (g781 && g781.action === 'HOLD'){
          stats.f781Holds++;
          return cb(stop('UNSYNCED_LOCAL_PROGRESS', {
            guardState: g781.state, reason: g781.reason,
            serverRev: state.serverRev, lastConfirmedRev: g781.lastConfirmedRev, gen: g781.gen,
            note: 'body/aiInstr/sidecar write 0 / reload 0 / HOLD 継続。Recovery Draft を作成し banner で選択させる' }));
        }
        /* ■fix781 end（以下は従来どおり・1 バイト不変） */

        /* ---- 収束保護: 同じ serverHash で apply 済みなのにまだ一致しない ---- */
        var prev = readApplied();
        if (prev && String(prev.serverHash) === String(state.serverHash)) {
          consumeApplied();
          var diag = { serverTitleLen: (j.record.title == null ? 0 : String(j.record.title).length),
                       localTitleLen: (localProjectionTitle() == null ? -1 : localProjectionTitle().length),
                       legacyHashComputed: state.legacyHashComputed };
          return cb(stop('APPLY_NOT_CONVERGED', diag));      /* ★再 apply しない = reload ループ禁止 */
        }

        /* ---- dedicated apply ---- */
        /* ★fix745: call site で呼び分ける（1関数の runtime-dependent return type を作らない）。
           afterHash の戻り値は caller(classify) で使われないため、どちらの分岐でも影響しない。 */
        /* ★EVKEEP: 控えがあるのに /api/auth/me の答えがまだ無いときだけ、少し待ってから（控えが無ければ今までと同じ順・同じ呼び方） */
        if (evkNeedWait()){ evkWaitMe(function(){ if (gwsRequired()){ doApplyGws(j, cb); return; } doApplyInner(j, cb); }); return; }
        if (gwsRequired()){ doApplyGws(j, cb); return; }
        return doApplyInner(j, cb);
        }
      });
    });
  }

  /* local canonical projection の title（fix697 の projection をそのまま使う） */
  /* ★★fix707: LEGACY EMPTY-TITLE COMPATIBILITY（READ / HYDRATION 限定）
     旧 contract（title を常に '' として commit していた）で作られた server row を
     **server を書き換えずに** 読めるようにする。
     ・legacy 判定は server.title === '' だけでは行わない。**serverHash 一致を必須**とする。
     ・serializer は fix697 の canonicalString をそのまま使う（規約分岐を作らない）。
     ・putstory / promotestory では使用しない（この module は書込 op を持たない）。 */
  function sha256hex(str, cb){
    try {
      crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(str))).then(function(buf){
        var a = new Uint8Array(buf), h = '';
        for (var i = 0; i < a.length; i++){ var x = a[i].toString(16); h += (x.length < 2 ? '0' : '') + x; }
        cb(h);
      })['catch'](function(){ cb(null); });
    } catch(e){ cb(null); }
  }
  function legacyEmptyTitleHash(cb){
    var W = window.__v292Dfix697;
    if (!W || typeof W.projection !== 'function' || typeof W.canonicalString !== 'function') return cb(null, 'NO_FIX697');
    var pj = null;
    try { pj = W.projection(); } catch(e){ return cb(null, 'PROJECTION_THROW'); }
    if (!pj) return cb(null, 'NO_PROJECTION');
    var copy = {};
    for (var k in pj) if (Object.prototype.hasOwnProperty.call(pj, k)) copy[k] = pj[k];
    copy.title = '';                       /* ★title だけを '' に強制。他 field は触らない */
    var str = null;
    try { str = W.canonicalString(copy); } catch(e){ return cb(null, 'CANONICAL_THROW'); }
    sha256hex(str, function(h){ cb(h || null, h ? null : 'HASH_FAIL'); });
  }

  function localProjectionTitle(){
    try {
      var W = window.__v292Dfix697;
      if (!W || typeof W.projection !== 'function') return null;
      var pj = W.projection();
      if (!pj) return null;
      return (pj.title == null) ? '' : String(pj.title);
    } catch(e){ return null; }
  }

  /* ★fix755d: 新端末 bootstrap 用の title 正本（fix750 と同一契約:
     SERVER StoryRecord.title ↔ LOCAL chr6_slots_meta[].name。読取のみ）。 */
  function localMetaName755(){
    try {
      var m = JSON.parse(lsg('chr6_slots_meta') || '[]');
      if (Object.prototype.toString.call(m) !== '[object Array]') return null;
      for (var i755 = 0; i755 < m.length; i755++){ var e755 = m[i755];
        if (e755 && String(e755.id) === STORY_ID) return (e755.name == null) ? '' : String(e755.name); }
      return null;
    } catch(e){ return null; }
  }

  /* ★fix755f: bootstrap 用 meta 登録（append-only・native 直書き・readback 検証）。
     既存 entry の変更/削除はしない。異常（配列でない・既に登録済み・native 無し・
     readback 不一致）はすべて書込 0 で失敗を返す。 */
  function registerMetaEntry755(srvTitle){
    try {
      var f654m = window.__v292Dfix654;
      var raw = lsg('chr6_slots_meta');
      var m = [];
      if (raw != null){
        try { m = JSON.parse(raw); } catch(eP){ return { ok: false, reason: 'META_PARSE_ERROR' }; }
        if (Object.prototype.toString.call(m) !== '[object Array]') return { ok: false, reason: 'META_NOT_ARRAY' };
      }
      for (var i = 0; i < m.length; i++){ var e = m[i];
        if (e && String(e.id) === STORY_ID) return { ok: false, reason: 'META_ALREADY_PRESENT' }; }
      m.push({ id: STORY_ID, name: String(srvTitle == null ? '' : srvTitle),
               key: BODY_KEY, updatedAt: Date.now() });
      var out = JSON.stringify(m);
      var nat = (f654m && typeof f654m._native === 'function') ? f654m._native('setItem') : null;
      if (typeof nat !== 'function') return { ok: false, reason: 'NO_NATIVE_SETITEM' };
      nat.call(localStorage, 'chr6_slots_meta', out);
      if (lsg('chr6_slots_meta') !== out) return { ok: false, reason: 'META_READBACK_MISMATCH' };
      return { ok: true, pre: raw, out: out };   /* ★HYDRB1: 書く前の値と書いた値（巻き戻しで、いまの値が out のままのときだけ pre へ戻す）。既存の呼び手は ok しか見ない */
    } catch(e){ return { ok: false, reason: 'META_REGISTER_THREW' } }
  }

  /* ★★fix719(STEP4E): HYDRATION CFG MERGE — server canonical body.cfg を local body.cfg 全体へ
     丸ごと上書きしない。server が権威を持つのは allowlist を通った story cfg だけで、
     local の provider runtime / secret-capable / UI-device cfg（=非 allowlist field）は保持する。
     merge 規約はこの1本のみ（fix705 特殊 merge を増やさない）。 */
  var HY_CFG_ALLOW = ['authorNote','bannedPhrases','creepyMode','dialogueLevel',
    'dramaLevel','engineMode','genrePresets','outLen','reactionLevel','toneKey',
    'artPreset'];   /* ★FG-3 (GPT #127-FR): fix697 CANONICAL_CFG_ALLOW・fix743・Worker と同じ 11 本 */
  function hydrateMergedCfg(localRaw, serverStoryCfg){
    var loc = (localRaw && typeof localRaw === 'object' && Object.prototype.toString.call(localRaw) !== '[object Array]') ? localRaw : null;
    var srv = (serverStoryCfg && typeof serverStoryCfg === 'object' && Object.prototype.toString.call(serverStoryCfg) !== '[object Array]') ? serverStoryCfg : null;
    if (!loc && !srv) return null;
    var out = {};
    var k;
    if (loc){ for (k in loc){ if (Object.prototype.hasOwnProperty.call(loc, k) && HY_CFG_ALLOW.indexOf(k) < 0) out[k] = loc[k]; } }
    if (srv){ for (k in srv){ if (Object.prototype.hasOwnProperty.call(srv, k) && HY_CFG_ALLOW.indexOf(k) >= 0) out[k] = srv[k]; } }
    /* ★server 側に無い allowlist field は server 権威に従い落とす（out には local 非 allowlist 分と srv 通過分だけが残る） */
    return out;
  }
  /* ★★EVKEEP（EVICT1 第 3 段 B-lite・GPT #127-YX）: 外した物語の取り直しで、端末だけの小さな設定と筋書きの印を戻す。
     STORE1b（HOME）は物語の端末の写しを外す直前に、控え v292Dfix402_evkeep_<id> = { v:2, at, acct, sid, rev, hash, chars, createdAt, origin, cfg } を書く
     （cfg は白リストの 4 本だけ: artStyle 0〜9 の整数・showInner / simpleMode / aiAvatar の真偽）。schema 2 の正本には cfg のこの 4 本も body.origin も
     入らないので、取り直した本体からは消える。ここでは、次の全部が成り立つときだけ、これから書く本体（fix743 の書込計画の 1 本目）に足す:
       ・この取り込みの時点で端末に本体が無い（state.freshLocal かつ本体のキーが無い）＝外した物語か、まっさらな端末
       ・控えが読める v2 で、sid がこの document の物語・acct がいまのアカウント（fix893.serverMe()＝この page の /api/auth/me の答え。読めなければ戻さない）
       ・足すのは、白リストの 4 本のうち「作り直す本体の cfg にもサーバーの cfg にも無い鍵」だけ（型と範囲を再検査）と、本体に origin が無いときの
         控えの origin（f871OriginOf＝既存の whitelist と同じ検査）だけ。既にある値は上書きしない。ほかは 1 文字も変えない
         （計画の文字列が JSON.parse → JSON.stringify で同じ文字列に戻るときだけ手を入れる）。
     控えが無い・読めない・一致しない・kill → 計画に触らない（今までと byte 同一）。控えはここでは消さない（途中で失敗して再実行しても同じ結果。消すのは HOME）。
     足す値は正本の hash に入らない（fix743 buildSchema2Record は cfg を 11 本の allowlist に絞り、body は cfg / cast / scene / turns / mode だけ）ので、
     取り込み後の V2 hash・同期の印（fix781）・parity は変わらない。
     kill: v292DfixEVICT1Off='1'（STORE1 の kill v292DfixSTORE1Off='1' も）。localStorage へは書かない（読むだけ）。 */
  var EVK_PRE = 'v292Dfix402_evkeep_', EVK_CFG = ['artStyle', 'showInner', 'simpleMode', 'aiAvatar'], EVK_WAIT_MS = 3000;
  function evkOff(){ return lsg('v292DfixEVICT1Off') === '1' || lsg('v292DfixSTORE1Off') === '1'; }
  function evkPlain(v){ return !!v && typeof v === 'object' && Object.prototype.toString.call(v) !== '[object Array]'; }
  function evkHas(o, k){ return Object.prototype.hasOwnProperty.call(o, k); }
  function evkCfgOk(k, v){
    if (k === 'artStyle') return typeof v === 'number' && isFinite(v) && Math.floor(v) === v && v >= 0 && v <= 9;
    return (k === 'showInner' || k === 'simpleMode' || k === 'aiAvatar') && typeof v === 'boolean';
  }
  /* 控え（v2・この document の物語のもの）。それ以外は null */
  function evkRead(){
    try {
      if (evkOff() || !STORY_ID) return null;
      var raw = lsg(EVK_PRE + STORY_ID); if (raw == null) return null;
      var o = JSON.parse(raw);
      if (!evkPlain(o) || o.v !== 2) return null;
      if (typeof o.sid !== 'string' || o.sid !== String(STORY_ID)) return null;
      if (typeof o.acct !== 'string' || !o.acct) return null;
      return o;
    } catch(e){ return null; }
  }
  /* いまのアカウント（サーバーが答えたもの・メモリだけ。印の写しは使わない）。読めなければ null */
  function evkMe(){
    try {
      var A = window.__v292Dfix893;
      if (!A || A.active !== true || typeof A.serverMe !== 'function') return null;
      var me = A.serverMe();
      return (me && me.accountId != null && String(me.accountId) !== '') ? String(me.accountId) : null;
    } catch(e){ return null; }
  }
  function evkFresh(){ return state.schema === 2 && state.freshLocal === true && lsg(BODY_KEY) == null; }
  /* 書込計画の本体（1 本目）に、控えの値を足す。足した数を返す（0 = 計画に触っていない） */
  function evkPatchPlan(plan, rec){
    try {
      if (!evkFresh()) return 0;
      var keep = evkRead(); if (!keep) return 0;
      var acct = evkMe(); if (!acct || acct !== keep.acct) return 0;
      var it = plan[0];
      if (!it || it.field !== 'body' || it.key !== BODY_KEY || typeof it.newValue !== 'string') return 0;
      var b = JSON.parse(it.newValue);
      if (!evkPlain(b) || JSON.stringify(b) !== it.newValue) return 0;      /* 同じ文字列に戻らない形には手を入れない */
      var n = 0, srvCfg = (rec && rec.body && evkPlain(rec.body.cfg)) ? rec.body.cfg : null;
      if (evkPlain(keep.cfg) && evkPlain(b.cfg)){
        for (var i = 0; i < EVK_CFG.length; i++){ var k = EVK_CFG[i];
          if (!evkHas(keep.cfg, k) || !evkCfgOk(k, keep.cfg[k])) continue;
          if (evkHas(b.cfg, k) || (srvCfg && evkHas(srvCfg, k))) continue;   /* 既にある・サーバーが持つ → 上書きしない */
          b.cfg[k] = keep.cfg[k]; n++; }
      }
      if (!evkHas(b, 'origin')){ var o871 = f871OriginOf(keep.origin); if (o871){ b.origin = o871; n++; } }
      if (!n) return 0;
      var out = JSON.stringify(b);
      it.newValue = out;
      return n;
    } catch(e){ return 0; }
  }
  /* 控えがあるのに /api/auth/me の答えがまだ届いていないときだけ、取り込みの開始を少し待つ（最大 EVK_WAIT_MS。HOLD は掛かったまま・書込 0）。
     届かなければ、そのまま進む（戻さない）。控えが無い物語は 1 回も待たない */
  function evkNeedWait(){
    try { if (!evkFresh() || !evkRead()) return false;
      var A = window.__v292Dfix893; if (!A || A.active !== true || typeof A.serverMe !== 'function') return false;
      return evkMe() == null; } catch(e){ return false; }
  }
  function evkWaitMe(fn){
    var t0 = Date.now();
    (function tick(){
      var done = false; try { done = (evkMe() != null) || (Date.now() - t0 >= EVK_WAIT_MS) || evkOff(); } catch(e){ done = true; }
      if (done){ note({ evkeep: 'WAIT_ME', ms: Date.now() - t0, got: evkMe() != null }); return fn(); }
      setTimeout(tick, 100);
    })();
  }

  /* ★★HYDRB1（GPT #127-YX・P0）: schema 2 の取り込みが書込の途中で失敗したら、この取り込みが書いたキーだけを書く前の値へ戻す。
     今まで: 本体を書いた後、サイドの途中で容量不足になると APPLY_PARTIAL で止まり、書いた分はそのまま残った。次に開くと
       「同期の印なし・本体あり・hash 不一致」で fix781 が BOOTSTRAP_HOLD にする（取り直しをやり直せない）。
     ここ: 書く直前の値（無ければ null）をキーごとに覚え、失敗したら逆順に戻す（新しく作ったキーは消す・上書きしたキーは元の値へ・戻ったことを読み戻す）。
       全部戻せて、この取り込みが meta の行を登録していた（fix755f）なら、meta もいまの値が自分の書いた値のままのときだけ書く前へ戻す。
       → まっさらな端末・外した物語では「端末に本体が無い」状態に戻り、次に開けば取り直しを最初からやり直せる。サーバーへは何も送らない。
     戻す処理が 1 キーでも失敗したら、戻せた分はそのままにして止め、画面に知らせる（HOLD は継続＝この document からは保存しない）。
     成功した取り込み・書く前に止まった取り込みの動きは変えない（覚えるだけ）。stop の名前は APPLY_PARTIAL のまま（rolledBack / rollback を足すだけ）。
     kill: v292DfixHYDRB1Off='1' → 覚えない・戻さない・知らせない（今までと byte 同一）。 */
  var HYDRB1_NOTE = 'v292DfixHYDRB1_note', HYDRB1_NOTICE_ID = 'v292DfixHYDRB1-notice';
  function hydrb1Off(){ return lsg('v292DfixHYDRB1Off') === '1'; }
  function hydrb1Notice(text){
    try {
      if (document.getElementById(HYDRB1_NOTICE_ID)) return;
      var d = document.createElement('div');
      d.id = HYDRB1_NOTICE_ID;
      d.textContent = String(text);
      d.setAttribute('style', 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:100000;'
        + 'background:#2a2438;color:#e8dfff;border:1px solid #6a5ba0;border-radius:10px;'
        + 'padding:8px 14px;font-size:13px;line-height:1.6;max-width:92vw;box-shadow:0 4px 16px rgba(0,0,0,.5);font-family:system-ui,sans-serif;');
      (document.body || document.documentElement).appendChild(d);
    } catch (e) {}
  }
  /* meta の登録（fix755f）を戻す。いまの値が自分の書いた値のままのときだけ。'undone' / 'changed' / 'failed' / 'no-native' / 'threw' */
  function hydrb1MetaUndo(mr){
    try {
      if (lsg('chr6_slots_meta') !== mr.out) return 'changed';
      var f654 = window.__v292Dfix654;
      if (!f654 || typeof f654._native !== 'function') return 'no-native';
      if (mr.pre == null){
        var nr = f654._native('removeItem'); if (typeof nr !== 'function') return 'no-native';
        nr.call(localStorage, 'chr6_slots_meta');
        return (lsg('chr6_slots_meta') == null) ? 'undone' : 'failed';
      }
      var ns = f654._native('setItem'); if (typeof ns !== 'function') return 'no-native';
      ns.call(localStorage, 'chr6_slots_meta', String(mr.pre));
      return (lsg('chr6_slots_meta') === mr.pre) ? 'undone' : 'failed';
    } catch(e){ return 'threw'; }
  }
  /* list = [{ key, pre }]（書いた順）。mr = この取り込みの meta 登録の結果（無ければ null）。fail = 止まった理由。{ ok, undone, failed, meta } */
  function hydrb1Rollback(list, mr, fail){
    var out = { ok: false, undone: 0, failed: 0, meta: null };
    applyWindow = true;
    try {
      for (var i = list.length - 1; i >= 0; i--){
        var e = list[i], cur = lsg(e.key);
        if (cur === e.pre) continue;                                  /* 書けなかったキー（値は元のまま） */
        var r = (e.pre === null) ? applyRemove(e.key) : applyWrite(e.key, e.pre);
        if (r && r.ok && lsg(e.key) === e.pre) out.undone++; else out.failed++;
      }
    } catch(e1){ out.failed++; }
    applyWindow = false;
    out.ok = (out.failed === 0);
    if (out.ok && mr && mr.ok === true && typeof mr.out === 'string') out.meta = hydrb1MetaUndo(mr);
    stats.hydrb1 = stats.hydrb1 || { rolledBack: 0, failed: 0 };
    if (out.ok) stats.hydrb1.rolledBack++; else stats.hydrb1.failed++;
    note({ hydrb1: out.ok ? 'ROLLED_BACK' : 'ROLLBACK_FAILED', undone: out.undone, failed: out.failed, meta: out.meta });
    var quota = !!(fail && fail.reason === 'QUOTA_OR_THROW');
    if (out.ok){
      /* HOME へ戻ったとき（暫定 authority の document は stop でホームへ戻る）に 1 回だけ知らせるための印。sessionStorage・数と真偽だけ（id・題名は書かない） */
      ssSet(HYDRB1_NOTE, JSON.stringify({ at: Date.now(), quota: quota }));
      hydrb1Notice(quota ? 'この端末の空きが足りないため、この物語をいま取り込めません。物語はクラウドに保存されています。'
                         : 'この物語の取り込みが途中で止まりました。物語はクラウドに保存されています。ホームからもう一度開いてください。');
    } else {
      hydrb1Notice('⚠ この物語の取り込みが途中で止まり、元に戻せませんでした。安全のため、この物語の保存を止めています。物語はクラウドに保存されています。');
    }
    return out;
  }

  /* ★★fix745(GWS Phase B): doApply は **applyWindow 開始〜readback/収束判定〜reload 予約**までが
     1つの logical transaction。read-compare(dedupe) → native setItem → 再読取hash照合 が
     ひとつづきでなければ TOCTOU になるため、**transaction 全体**を shared lock で囲う。
       ・native setItem semantics は維持する（applyWrite 内の
         `__v292Dfix654._native('setItem')` は一切触らない。fix246 wrapper へは戻さない）。
       ・lock は setItem 単位ではなく doApply 単位。
       ・呼び出し元(afterHash)は既に network response 取得後の callback なので、
         lock 保持中に network を待たない。
       ・Class A(REPLAYABLE_REMOTE_APPLY) / BUSY = DROP_AND_REFETCH:
         **apply 0 / body write 0 / applied 記録 0 / reload 0** で STOP する。
         applied 記録を残さないので次 load で再取得・再適用できる。
       ・serialization 不要（C1 OFF・journal無し ＝ production の通常状態）は **完全素通し**。 */
  /* ★裁定(Phase B review §3): 1関数が sync/Promise を切り替える契約は REJECT。
       doApplyInner … 既存の callback 形式のまま（**常に同じ戻り値契約**・legacy 不変）
       doApplyGws   … **常に Promise**（結果は cb で受ける）
     呼び分けは同期の gwsRequired() で call site が行う。 */
  function gwsApi(){
    try {
      var G = window.__v292DfixGWS || null;
      if (G && typeof G.runExclusive === 'function' && typeof G.serializationRequired === 'function') return G;
    } catch(e){}
    return null;
  }
  function gwsRequired(){ var G = gwsApi(); return !!(G && G.serializationRequired()); }
  function doApplyGws(j, cb){
    var G = gwsApi();
    if (!G) return Promise.resolve(doApplyInner(j, cb));
    return G.runExclusive('A', function(){
      return new Promise(function(res){
        var settled = false;
        function once(out){ if (settled) return; settled = true; res(out); }
        try { doApplyInner(j, once); }
        catch(e){ once(stop('APPLY_THREW', { detail: String(e && e.message || e) })); }
      });
    }).then(function(x){
      if (x && x.ran) return cb(x.result);
      return cb(stop('GWS_BUSY_DROP_AND_REFETCH', {
        policy: (x && x.policy) || 'DROP_AND_REFETCH', reason: (x && x.reason) || 'BUSY',
        wrote: 0, applied: 0, reloaded: 0 }));
    }, function(e){
      return cb(stop('GWS_THREW', { detail: String(e && e.message || e), wrote: 0 }));
    });
  }
  function doApplyInner(j, cb){
    var rec = j.record;
    var body = rec && rec.body;
    if (!body || typeof body !== 'object') return cb(stop('PARSE', { detail: 'no record.body' }));

    /* ★★fix706: TITLE CONTRACT GATE（fail-closed）
       server title と local canonical projection title が一致しない場合、
       body も aiInstr も meta も書かず、reload もせず、HOLD を継続して STOP する。
       server title を name / title へ勝手に反映しない。 */
    var srvTitle = (rec.title == null) ? '' : String(rec.title);
    var locTitle = localProjectionTitle();
    /* ★fix755d: 新端末 bootstrap（schema2 + local body 不在）は projection が存在しないため、
       fix750 と同一の title 正本契約（meta[].name）で照合する。不一致は従来どおり fail-closed。 */
    if (locTitle === null && state.schema === 2 && state.freshLocal === true) locTitle = localMetaName755();
    /* ★fix755f: bootstrap かつ meta 登録自体が無い場合、local には title の主張が存在しない。
       server canonical の title を正として meta entry を **append-only** で登録する
       （既存 entry の変更・削除はしない。配列でない/登録済み等の異常は書込 0 で中止）。
       同期処理のみ（この間に await は無い）なので read-modify-write は割り込まれない。 */
    var needMetaRegister755 = false;
    if (state.schema === 2 && state.freshLocal === true && localMetaName755() === null){
      needMetaRegister755 = true;
      locTitle = srvTitle;   /* 照合対象が存在しない = server title を採用（登録後は恒久に一致） */
    }
    state.serverTitle = srvTitle; state.localTitle = locTitle;
    if (locTitle === null) return cb(stop('TITLE_CONTRACT_UNRESOLVED', { reason: 'NO_LOCAL_PROJECTION' }));
    /* ★fix707 FINAL: title 不一致の例外は無い。legacy 特例で body を書く経路は存在しない。 */
    if (srvTitle !== locTitle) {
      stats.titleUnresolved++;
      return cb(stop('TITLE_CONTRACT_UNRESOLVED', {
        reason: 'SERVER_LOCAL_TITLE_MISMATCH',
        serverTitleLen: srvTitle.length, localTitleLen: locTitle.length,
        note: 'body/aiInstr/meta write 0 / reload 0 / HOLD 継続'
      }));
    }

    /* ★★fix755(裁定 BLOCKER#12): schema2 row は body だけでなく sidecar 13 keys も
       **exact** に hydrate する。書込計画は fix743.buildWritePlan（既存 C1-b の
       key/serialization mapping）をそのまま使う。新 mapping をここに作らない。
       newValue === null は remove（server 側 null を local へ exact 反映。残すと
       post-apply の V2 hash が収束せず APPLY_NOT_CONVERGED で止まるため）。 */
    if (state.schema === 2){
      var C755 = null;
      try { C755 = window.__v292DfixCC2 || null; } catch(e755){}
      if (!C755 || typeof C755.buildWritePlan !== 'function')
        return cb(stop('APPLY_PARTIAL', { fail: { stage: 'plan', reason: 'NO_FIX743_BUILDER' } }));
      if (needMetaRegister755){
        var mr755 = registerMetaEntry755(srvTitle);
        if (!mr755.ok)
          return cb(stop('APPLY_PARTIAL', { fail: { stage: 'meta-register', reason: mr755.reason } }));
      }
      /* validateServerRecord（既存 contract）で record を先に検証（書込 0 で判定） */
      if (typeof C755.validateServerRecord === 'function'){
        var verr755 = null;
        try { verr755 = C755.validateServerRecord(rec); } catch(e756){ verr755 = 'VALIDATOR_THREW'; }
        if (verr755) return cb(stop('APPLY_PARTIAL', { fail: { stage: 'validate', reason: verr755 } }));
      }
      var plan755 = null;
      try { plan755 = C755.buildWritePlan(STORY_ID, rec, { nativeGet: lsg }); }
      catch(e757){ return cb(stop('APPLY_PARTIAL', { fail: { stage: 'plan', reason: String(e757 && e757.message || e757) } })); }
      if (!plan755 || Object.prototype.toString.call(plan755) !== '[object Array]' || !plan755.length)
        return cb(stop('APPLY_PARTIAL', { fail: { stage: 'plan', reason: 'EMPTY_PLAN' } }));
      /* ★EVKEEP: 外した物語の取り直し（端末に本体が無い・控えの sid と acct が一致）のときだけ、本体に端末だけの設定と筋書きの印を足す。それ以外は計画に触らない */
      var evk755 = evkPatchPlan(plan755, rec);
      if (evk755){ stats.evkeep = (stats.evkeep || 0) + evk755; note({ evkeep: 'RESTORED', fields: evk755 }); }
      var hy1 = hydrb1Off() ? null : [];   /* ★HYDRB1: この取り込みが書くキーの、書く前の値（kill のときは覚えない） */
      if(chosenDraft&&(!hy1||!chosenDraft.start(rec)))return cb(stop('EDIT_HOLD'))
      applyWindow = true;
      var wrote755 = 0, skipped755 = 0, fail755 = null;
      try {
        for (var pi = 0; pi < plan755.length; pi++){
          var it = plan755[pi];
          var cur755 = lsg(it.key);
          if (it.newValue === null){
            if (cur755 === null) { skipped755++; continue; }        /* 既に absent */
            if (hy1) hy1.push({ key: it.key, pre: cur755 });
            var wr = applyRemove(it.key);
            if (!wr.ok){ fail755 = { stage: it.field, reason: wr.reason, detail: wr.detail || null }; break; }
            wrote755++;
          } else {
            if (cur755 === String(it.newValue)) { skipped755++; continue; }
            if (hy1) hy1.push({ key: it.key, pre: cur755 });
            var ww = applyWrite(it.key, String(it.newValue));
            if (!ww.ok){ fail755 = { stage: it.field, reason: ww.reason, detail: ww.detail || null }; break; }
            wrote755++;
          }
        }
      } catch(e758){ fail755 = { stage: 'throw', reason: String(e758 && e758.message || e758) }; }
      applyWindow = false;
      if (fail755){
        stats.partial++;
        if (hy1){   /* ★HYDRB1: 書いた分を書く前へ戻してから止める */
          var rb1 = hydrb1Rollback(hy1, (needMetaRegister755 && mr755) ? mr755 : null, fail755);
          return cb(stop('APPLY_PARTIAL', { schema: 2, wrote: wrote755, skipped: skipped755, fail: fail755, rolledBack: rb1.ok, rollback: rb1 }));
        }
        return cb(stop('APPLY_PARTIAL', { schema: 2, wrote: wrote755, skipped: skipped755, fail: fail755 }));
      }
      /* ■fix916: fix793 の in-memory memoryV1 を server record に揃えてから V2 hash を取る */
      if (!f916Off()){
        var h916 = hydrate916(rec);
        stats.f916 = stats.f916 || { hydrated: 0, failed: 0, last: null };
        if (!h916.ok){
          stats.f916.failed++; stats.f916.last = h916.reason;
          stats.partial++;
          return cb(stop('APPLY_PARTIAL', { schema: 2, wrote: wrote755, skipped: skipped755,
                                            fail: { stage: 'fix916-hydrate', reason: h916.reason, detail: h916.detail || null } }));
        }
        stats.f916.hydrated++; stats.f916.last = 'ok:' + h916.state;
      }
      writeApplied({ storyId: STORY_ID, serverHash: state.serverHash, serverRev: state.serverRev });
      return localHashV2(function(lhV2, herrV2){
        if (!lhV2) return cb(stop('HASH', { detail: herrV2, stage: 'post-apply-v2' }));
        state.localHash = lhV2;
        if (lhV2 !== state.serverHash){
          return cb(stop('APPLY_NOT_CONVERGED', {
            stage: 'post-apply-v2', schema: 2,
            wrote: wrote755, skipped: skipped755
          }));                                        /* ★reload しない / 再 apply しない */
        }
        if(chosenDraft&&!chosenDraft.done())return cb(stop('EDIT_HOLD'))
        return applied(cb, { apply: 'ok', schema: 2, keys: stats.bypass.keys.slice(),
               wrote: wrote755, skipped: skipped755, serverRev: state.serverRev });
      });
    }

    applyWindow = true;
    var wroteBody = false, wroteAi = false, fail = null;
    var skippedBody = false, skippedAi = false;
    try {
      var __locBody = null; try { __locBody = JSON.parse(lsg(BODY_KEY) || 'null'); } catch(e2){ __locBody = null; }
      var __locCfg = (__locBody && typeof __locBody === 'object') ? __locBody.cfg : null;
      /* ★★v292Dfix871 SCENARIO_PROVENANCE_V1: canonical apply は server record から local body を
         **作り直す**ので、ここで origin を写さないと「cloud を取り込んだ瞬間に provenance が消える」。
         しかも消えた直後の projection は origin を持たないのに server blob は持ったままなので、
         **その Story だけ parity 不一致で HOLD** する（= 取り込むほど壊れる）。
         ★worker v42 / fix697 / fix819 と **同一の whitelist**。2 key 以外は 1 つも写さない。
         ★server record に origin が無ければ key を作らない（= 従来と byte 同一）。 */
      var __f871body = {
        cfg:   hydrateMergedCfg(__locCfg, (body.cfg === undefined ? null : body.cfg)),
        cast:  av2PullCast(body),          /* ★av2(GPT 904 D1): schema-2 なら cast.av2 sidecar へ。それ以外は従来と同一 */
        scene: (body.scene === undefined ? null : body.scene),
        turns: (Object.prototype.toString.call(body.turns) === '[object Array]') ? body.turns : [],
        mode:  (body.mode  === undefined ? null : body.mode)
      };
      var __f871o = f871OriginOf(body && body.origin);
      if (__f871o) __f871body.origin = __f871o;
      var bodyStr = JSON.stringify(__f871body);
      /* ★条件 D の精神: 同じ内容なら書き直さない（field 単位でも無駄な write を出さない） */
      if (lsg(BODY_KEY) === bodyStr) { skippedBody = true; }
      else {
        var w1 = applyWrite(BODY_KEY, bodyStr);
        if (!w1.ok) fail = { stage: 'body', reason: w1.reason, detail: w1.detail || null };
        else wroteBody = true;
      }

      if (!fail) {
        var ai = rec.sidecar && rec.sidecar.aiInstr;
        if (ai != null && ai !== '') {
          if (lsg(AI_KEY) === String(ai)) { skippedAi = true; }
          else {
            var w2 = applyWrite(AI_KEY, String(ai));
            if (!w2.ok) fail = { stage: 'aiInstr', reason: w2.reason, detail: w2.detail || null };
            else wroteAi = true;
          }
        }
        /* ★sidecar.aiInstr が null のときは触らない（削除もしない） */
      }
    } catch(e){ fail = { stage: 'throw', reason: String(e && e.message || e) }; }
    applyWindow = false;

    if (fail) {
      stats.partial++;
      /* ★APPLY_PARTIAL: reload しない / HOLD 継続 / 自動 forceput なし / legacy apply なし */
      return cb(stop('APPLY_PARTIAL', { wroteBody: wroteBody, wroteAi: wroteAi, fail: fail }));
    }

    /* ★裁定: body + aiInstr + title を含む local canonical content を再計算し、
       serverHash と一致する状態で reload する。一致しなければ reload しない。 */
    /* ★applied 記録は「書込を実行した」時点で残す。
       収束しなかった場合でも記録が残るので、同一 session の次の boot は
       write 0 のまま APPLY_NOT_CONVERGED を返す（apply の反復を防ぐ）。 */
    writeApplied({ storyId: STORY_ID, serverHash: state.serverHash, serverRev: state.serverRev });
    localHash(function(lh2, herr2){
      if (!lh2) return cb(stop('HASH', { detail: herr2, stage: 'post-apply' }));
      state.localHash = lh2;
      if (lh2 !== state.serverHash) {
        return cb(stop('APPLY_NOT_CONVERGED', {
          stage: 'post-apply',
          serverTitleLen: srvTitle.length, localTitleLen: locTitle.length,
          wroteBody: wroteBody, wroteAi: wroteAi
        }));                                            /* ★reload しない / 再 apply しない */
      }
      return applied(cb, { apply: 'ok', keys: stats.bypass.keys.slice(),
             skippedBody: skippedBody, skippedAi: skippedAi, serverRev: state.serverRev });
    });
  }

  // =====================================================================
  // (8) boot: T0 で HOLD → fix694 と突合 → 分類を1回起動
  // =====================================================================
  if (on() && STORY_ID) {
    installHold();
  } else {
    state.phase = on() ? 'no-story-id' : 'off';
  }

  var bootN = 0;
  /* ★fix755e(実機 iPhone E2E で観測): __chronicleGoogleId() は fix328 の Worker probe
     (workerReady)完了まで同期的に '' を返すため、boot 直後に分類を始めると
     NOT_LOGGED_IN → stop('AUTH') で誤 STOP する（遅い回線で確実に発生。fix402 は
     起動が遅いので同じ load で「ログイン済み」に見え、非対称になる）。
     auth が読める状態になるまで分類開始を待つ。合言葉(v292ProxyPass)があれば即 ready。
     どちらも無いまま待機上限に達したら AUTH で fail-closed STOP（hold 維持・従来と同じ終端）。 */
  /* ★★fix841 AUTH_SESSION_READINESS_V1: fix837 の long-lived session も auth 可能と見なす。
     これが無いと pass 無し・Google 失効・session 生存の端末で classify が始まらず、
     bootN>120 で stop('AUTH', AUTH_NOT_READY_TIMEOUT) = 恒久 write HOLD になる（隔離実測）。
     ★HOLD/release の条件そのものは 1 行も変えない。変えるのは「auth が使えるか」の判定だけ。
     kill = v292Dfix841Off='1' で従来どおり pass || google のみに戻る。 */
  function f841Off755(){ try { return lsg('v292Dfix841Off') === '1'; } catch(e){ return false; } }
  function f841Sess755(){
    try {
      if (f841Off755()) return '';
      if (typeof window.__chronicleSessionId === 'function') { try { return window.__chronicleSessionId() || ''; } catch(e){ return ''; } }
      if (lsg('v292Dfix837Off') === '1') return '';
      var o = JSON.parse(lsg('v292Dfix837_sess') || 'null');
      if (o && o.sid && o.ts && (Date.now() - o.ts) < 604800000) return String(o.sid);
    } catch(e){}
    return '';
  }
  function authReady755(){
    // A cached login can precede /auth/me. Wait before consuming the one-time HOME open.
    if (window.__v292Dfix893?.active && !evkMe() && window.__v292Dfix697?.qaHeads?.opening?.(STORY_ID)) return false;
    try { if ((lsg('v292ProxyPass') || '').replace(/^\s+|\s+$/g,'')) return true; } catch(e){}
    try { if (typeof window.__chronicleGoogleId === 'function' && window.__chronicleGoogleId()) return true; } catch(e){}
    try { if (f841Sess755()) return true; } catch(e){}          /* ★fix841 */
    return false;
  }

  /* ■fix705bd(FIX705_BOOT_DEFER_RACE_NO_FRESH_AUTHORITY, offline candidate — 未出荷・GPT 裁定待ち):
     fix889 が BOOT_DEFER（window.__chrBootDefer === true）で engine の最初の起動を server probe の後まで止めている間は、
     fix694 の document key（__chronicleDocumentStoryKey）がまだ決まっていないだけで「story authority の無い document」ではない。
     この間は restoreHold721 / unsyncedHold781 と同じく **bootN を消費せず待つ**（hold は掛かったまま = 書込は fail-closed）。
     待つのは: defer 要求あり・engine 未起動（__chrEngineBoot.__ran !== true）・fix889 gate が armed で終端理由でない間だけ。
     終端（HIDDEN / RELOAD_CAPPED / BOOT_BARRIER_MISSING、および鍵の開いていない CACHED_HIDDEN = この document では engine が起動しない）・gate 不明・上限超過のときは従来どおり数える。
     上限 BD_MAX_MS（10 分）を超えたら従来の判定に戻る（永久待ちにしない）。releaseHold / stop の条件そのものは変えない。
     kill = localStorage v292Dfix705bdOff='1'（従来と byte 同等の挙動）。 */
  /* 終端 = この document で engine が起動し得ない理由だけ。UNCONFIRMED / NO_AUTH は利用者の「もう一度確認する」/ ログインで同じ document のまま
     openWithBoot() へ進み得るので終端にしない（fixture: 45 s probe 遅延 → UNCONFIRMED → 再確認 → 同じ document で engine 起動）。 */
  var BD_TERMINAL = { HIDDEN: 1, RELOAD_CAPPED: 1, BOOT_BARRIER_MISSING: 1 };
  var BD_MAX_MS = 600000, bdSince = 0, bdWaits = 0;
  function bootDeferPending705(){
    try {
      if (lsg('v292Dfix705bdOff') === '1') return false;
      if (window.__chrBootDefer !== true) return false;
      var B = window.__chrEngineBoot; if (B && B.__ran === true) return false;
      if (typeof window.__chronicleDocumentStoryKey === 'string' && window.__chronicleDocumentStoryKey) return false;
      var V = window.__v292Dfix889; var g = (V && typeof V.gate === 'function') ? V.gate() : null;
      try { state.bootDeferLast = { reason: g && g.reason, armed: g && g.armed, at: Date.now() }; } catch(e0){}
      if (!g || g.armed !== true || BD_TERMINAL[String(g.reason || '')]) return false;
      /* ■fix705bd v2（fixture 実測: vault2 で隠された物語を鍵が掛かった端末で開くと gate 理由は CACHED_HIDDEN のまま gateLocked になり、
         この document では engine が起動しない）。鍵が開いていない CACHED_HIDDEN も終端として扱う。
         鍵が開いている（vault session あり）CACHED_HIDDEN は fix889 が probe をやり直し、同じ document で開き得るので待つ。 */
      if (String(g.reason || '') === 'CACHED_HIDDEN') { var unl = false; try { unl = !!(V && typeof V.unlocked === 'function' && V.unlocked()); } catch(e1){ unl = false; } if (!unl) return false; }
      if (!bdSince) bdSince = Date.now();
      if (Date.now() - bdSince > BD_MAX_MS) return false;
      return true;
    } catch(e){ return false; }
  }
  (function bootPoll(){
    /* ★fix721.2: restore journal PREPARED/APPLYING 中は分類を開始せず待機だけ続ける
       （getstory 0 / apply 0 / body write 0。bootN も消費しない）。 */
    try { if (restoreHold721()) { setTimeout(bootPoll, 250); return; } } catch(e){}
    /* ■fix781: unsynced terminal hold 中は分類を開始せず待機だけ続ける
       （getstory 0 / apply 0 / body write 0。bootN も消費しない。banner でユーザーが決める）。 */
    try { if (unsyncedHold781()) { setTimeout(bootPoll, 250); return; } } catch(e){}
    try { if (bootDeferPending705()) { bdWaits++; state.bootDefer = { waits: bdWaits, since: bdSince }; setTimeout(bootPoll, 250); return; } } catch(e){}
    bootN++;
    try {
      if (!on() || !STORY_ID || state.phase === 'stopped') return;

      /* fix694 authority との突合（食い違ったら HOLD 継続 + STOP） */
      var dk = window.__chronicleDocumentStoryKey;
      if (typeof dk === 'string' && dk) {
        if (dk !== BODY_KEY) {
          state.keyDivergence = { fix694: dk, fix705: BODY_KEY };
          stop('KEY_DIVERGENCE', state.keyDivergence);
          return;
        }
        /* 突合 OK。fix697（hash 提供元）が来たら分類を始める */
        /* ★fix755.2(実機 E2E で観測): fix743 は index の末尾近くで load されるため、
           fix697 だけ待って分類を始めると schema2 の localHashV2 が
           __v292DfixCC2 不在 → HASH_FAILED で誤 STOP する boot 競合がある。
           schema は server を読むまで分からないので、schema1/2 共通で fix743 も待つ。
           （fix743 は静的 script tag。万一 load しない場合は既存の bootN>120 で
             STOP('HASH') し write-hold は維持される = fail-closed のまま。） */
        if (!classifyStarted && authReady755() && window.__v292Dfix697 &&
            typeof window.__v292Dfix697.contentHash === 'function' &&
            typeof window.__v292Dfix697.getStoryV2Once === 'function' &&
            window.__v292DfixCC2 &&
            typeof window.__v292DfixCC2.buildSchema2Record === 'function' &&
            typeof window.__v292DfixCC2.buildWritePlan === 'function' &&
            typeof window.__v292DfixCC2.validateServerRecord === 'function' &&
            typeof window.__v292DfixCC2.keysFor === 'function') {
          classify(function(){});
          return;
        }
      }
      /* fix694 が出ない document（= story authority なし）は対象外 */
      if (bootN > 40 && typeof dk !== 'string') { releaseHold('no-fix694-authority'); return; }
      if (bootN > 120 && !classifyStarted) {
        if (!authReady755()) { stop('AUTH', { detail: 'AUTH_NOT_READY_TIMEOUT' }); return; }
        stop('HASH', { detail: 'fix697 not present' }); return;
      }
    } catch(e){}
    setTimeout(bootPoll, 250);
  })();

  // =====================================================================
  // 検証口（自 namespace のみ）
  // =====================================================================
  // =====================================================================
  // ★★fix723(STEP4H/RULING36): DOCUMENT AUTHORITY ACCESSOR（read-only contract）
  //   ・fix697 が write transport（putstory / putcanonical）を選ぶための **唯一の公開 evidence**。
  //   ・storage write 0 / network 追加 0 / LS authority cache 参照 0。
  //     すでに取得済みの fresh getstory 応答（state.serverRev/serverHash/verdict）だけを写す。
  //   ・現在 document の storyId と完全一致する fresh classification だけを返す。
  //   ・authority として返すのは 'canonical' / 'shadow' のみ。
  //   ・STOP / 分類失敗（NETWORK / AUTH / PARSE / HASH / SERVER_TOMBSTONE /
  //     AUTHORITY_CONFLICT / APPLY_PARTIAL / KEY_DIVERGENCE / …）は
  //     **authority を返さず unsafe:true** を立てる。
  //     呼び手は unsafe を default shadow へ fallback してはならない（FAILED CLASSIFICATION != SHADOW）。
  //   ・generic な内部 state を素通しで漏らさない（固定 field のみ・deep copy 不要な primitive のみ）。
  // =====================================================================
  function docAuthority(){
    if (!on() || !STORY_ID) return null;
    var out = { id: String(STORY_ID), present: false, authority: null,
                rev: null, hash: null, deleted: false, schema: null,
                phase: String(state.phase || ''), fresh: false, unsafe: false, build: BUILD };
    /* STOP は必ず phase='stopped' を立てる。error だけが立つ非 STOP（NO_STORAGE_TRAP 等）も
       分類の健全性を保証できないので unsafe 扱いにする。 */
    if (state.phase === 'stopped' || state.error){ out.unsafe = true; return out; }
    var v = state.verdict;
    if (v === 'NOT_FOUND'){
      /* server canonical row が確認されなかった状態。既存 shadow / new-story path へ進めてよい
         （RULING36 §NOT_FOUND）。delete 契約の 404 != CLOUD_FULLY_ABSENT とは無関係。 */
      out.present = false; out.fresh = true; return out;
    }
    if (v === 'SHADOW'){
      out.present = true; out.authority = 'shadow'; out.fresh = true;
      out.rev = (typeof state.serverRev === 'number') ? state.serverRev : null;
      out.hash = state.serverHash || null;
      return out;
    }
    /* ■fix781: CANONICAL_LOCAL_AHEAD も「fresh に確認できた canonical row」である点は
       上の 3 verdict と同じ（getstory は 200 で完了し、rev / hash / schema が確定している）。
       違うのは **apply を意図的に行わなかった** ことだけなので、authority contract としては
       同じものを返す。こうしないと fix697 の docAuthorityRoute が 'hold' へ落ち、
       未同期の local 進行を server へ押し上げる唯一の経路（canonicalCommit*）が塞がる。 */
    if (v === 'CANONICAL_SAME_HASH' || v === 'CANONICAL_APPLIED' || v === 'CANONICAL_LEGACY_TITLE_EMPTY'
        || v === 'CANONICAL_LOCAL_AHEAD'){
      out.present = true; out.authority = 'canonical'; out.fresh = true;
      out.rev = (typeof state.serverRev === 'number') ? state.serverRev : null;
      out.hash = state.serverHash || null;
      /* ★fix755: fresh 分類が確定した row の schema（1/2）。fix697 の write 経路選択が使う。 */
      out.schema = (state.schema === 2) ? 2 : 1;
      return out;
    }
    /* 未分類（verdict null / 分類中）: fresh=false・unsafe=false。呼び手は下流の判定へ落としてよい。 */
    return out;
  }

  function applied(cb, event) {
    stats.applies++;
    state.verdict = 'CANONICAL_APPLIED'; state.phase = 'applied';
    note(event);
    stats.reloads++;
    try { setTimeout(function(){ try { location.reload(); } catch(e){} }, 300); } catch(e){}
    var result = { verdict: state.verdict, serverRev: state.serverRev, reload: true };
    if (event.schema === 2) result.schema = 2;
    return cb(result);
  }
  window.__v292Dfix705 = {
    // A replacement document runs its own boot reads after applying the canonical record.
    bootRead: function(fn, ms){ return setTimeout(function(){ if(state.phase !== 'applied') fn(); }, ms); },
    __armed: true, on: on, off: off, docAuthority: docAuthority,
    status: function(){
      return { on: on(), off: off(), build: BUILD, loggedIn: isLoggedIn(),
               storyId: STORY_ID, bodyKey: BODY_KEY, aiKey: AI_KEY,
               provisional: provisional757(),                    /* ★fix757 */
               provisionalHome: state.provisionalHome,           /* ★fix757 */
               allowList: allowList(), heldKeys: heldKeys(), metaHeld: false,
               state: JSON.parse(JSON.stringify(state)),
               stats: JSON.parse(JSON.stringify(stats)),
               applied: readApplied() };
    },
    stats: function(){ return JSON.parse(JSON.stringify(stats)); },
    f840: function(){ return { off: f840Off(), tries: f840Tries, max: F840_BACKOFF_MS.length,
                               pending: !!f840Timer, exhausted: f840Exhausted,
                               notice: !!document.getElementById(F840_NOTICE_ID) }; },
    classify: classify,
    release: function(why){ releaseHold(why || 'manual'); return true; },
    ledger: function(){ return LEDGER.slice(); },
    f896: function(){ return { off: f896Off(), last: f896Last ? JSON.parse(JSON.stringify(f896Last)) : null }; },
    /* ■fix781: 観測口（read-only）。__resolve781 は fixture 専用で production の呼び手は
       afterHash の 1 箇所だけ。state を渡さず内部 state を使うので副作用は本番と同一。 */
    f781: { off: f781Off, marker: f781Marker, hold: unsyncedHold781 },
    __resolve781: resolve781
  };
  try { console.log(TAG, 'loaded (canonical read authority / default ON / kill=v292Dfix705Off=1)'); } catch(e){}
})();
