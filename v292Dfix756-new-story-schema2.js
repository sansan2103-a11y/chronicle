// =====================================================================
// v292Dfix756 — NEW_STORY_SCHEMA2_DEFAULT（M1 / 裁定47 SCHEMA2_MIGRATION_ROLLOUT 派生）
//
//   目的:
//     **server row が存在しない story**（fix705 verdict = NOT_FOUND）を、ユーザー操作なしに
//     schema2 canonical として D1 へ作り、以後の保存を fix697.canonicalCommit2 経路に乗せる。
//     ＝「新規 story は最初から schema2」を製品既定にする。
//
//   ★fix810（既定 ON・kill v292Dfix810Off）: MATERIALIZED 成功後・reload 前に fix781.confirm を 1 回呼ぶ
//     （fix781 への委譲による marker 間接 write のみ。localStorage への直接 write は引き続き 0）。
//   ★このモジュールは **状態機械を持たない**。
//     materialization の実体は既存 fix750（prepare → commitSchema2）そのまま。
//     fix756 がやるのは
//       (1) 起動条件の判定（read-only）
//       (2) fix750 の narrow auto permit を1回だけ arm して prepare→commit を順に呼ぶ
//       (3) 失敗時に **自分が作った** pre-irreversible journal を畳む（abandon）
//       (4) 成功時に 1 回だけ reload して fix705 に再分類させる
//     の 4 つだけ。
//
//   新しく作らないもの（裁定31/47 の禁止事項をそのまま維持）:
//     batch 機構 / all-story scan / 配列 / 自動 next / background migration /
//     新 Worker op / 新 endpoint / 新 auth / 新 token / 新 lock 名 / 新 serializer /
//     caller supplied projection / 新しい recovery 機構 / blind retry / force write
//
//   ── 起動条件（全部 AND。1つでも欠けたら write 0 で何もしない）────────────────
//     A. kill switch OFF          : localStorage v292Dfix756Off !== '1'
//     B. story document である     : window.__chronicleDocumentStoryKey が 'chr6_slot_<id>'
//                                    （'chr6' = default story は対象外。fix750 と同一契約）
//     C. fix705 の分類が NOT_FOUND : docAuthority() が {id 一致, unsafe:false, fresh:true, present:false}
//                                    ＝ auth-ready 済み・getstory 1回完了・server row 不在を確認済み。
//                                    ★fix756 は独自の getstory を **1本も出さない**。
//                                      auth 待ちも fix705 の authReady755 に完全に委ねる（二重実装しない）。
//     D. 進行中 transaction が無い  : __v292Dfix750.journal() === null
//     E. local に材料がある        : fix697.projectionOf(id) が schema1 projection を返し、
//                                    fix697.projectionV2(id) が非 null（= fix743 が schema2 record を
//                                    組める＝body/meta が揃っている）。**read-only の事前確認**で、
//                                    「2回 server へ書いてから BUILD hold で畳む」を構造的に避ける。
//     F. 依存が揃っている          : fix750 / fix697 / fix743 / fix564 / GWS(runMaterialization)
//     G. この tab session で未実行  : sessionStorage 'v292Dfix756_att:<id>' が無い
//
//   ── 状態遷移 ────────────────────────────────────────────────────
//     ROW_ABSENT ──prepare──> SHADOW_S1 ──prepare──> CANONICAL_S1 ──prepare──> READY_FOR_SCHEMA2
//                                                    ──commitSchema2──> CANONICAL_S2 ──> reload
//     ★fix402/fix697 の legacy shadow push が先に row を作っていた場合（race）は
//       prepare が fresh getstory で SHADOW_S1 と分類し、promotion から再開する（吸収される）。
//     ★prepare が **1 step も書かずに** READY_FOR_SCHEMA2 になった場合
//       （＝開始時点で既に CANONICAL_S1 = server row のある既存 schema1 story）は
//       commitSchema2 を **呼ばずに** abandon する。COHORT 手順（backup 先行）の対象を横取りしない。
//
//   ── fail-closed 方針 ────────────────────────────────────────────
//     ・getstory / putstory / promotestory が失敗したら **local を正本として書かない**。
//       server 実状態は fix750 の fresh readback だけが決める（fix756 は判定に参加しない）。
//     ・失敗時は「既存 legacy 経路へ戻す」を選ぶ（HOLD 継続ではなく abandon）。理由:
//       fix750 の journal(v292Dfix750_matTxn) が残ると fix745 の
//       matRecoveryActive() → MATERIALIZATION_RECONCILE_REQUIRED / BOOT_RECOVERY_BARRIER により
//       **通常プレイの 13-key mutation が全部止まる**（＝ユーザーが物語を進められなくなる）。
//       自動既定 ON の機能がその状態を残してはならない。
//     ・ただし abandon してよいのは **不可逆 putcanonical を 1 バイトも送っていないこと**が
//       journal から確定できる場合だけ（裁定44 の契約: persisted phase < COMMITTING_SCHEMA2
//       ⇒ putcanonical attempt 0）。加えて自分が作った journal であることを
//       （事前 null 観測 + storyId 一致 + startedAt >= 自分の T0）で確認する。
//       serverWriteAttempted / serverMutationState が立っていたら **絶対に触らない**
//       ＝ 裁定43 の明示 reconcile（__v292Dfix750.reconcileAmbiguousCommit）へ委ねる。
//     ・abandon 後の server は ROW_ABSENT / SHADOW_S1 / CANONICAL_S1（＝すべて schema1 の
//       既存 legacy 状態）。local は 1 バイトも変わっていない。次回 load で fix705 が
//       正しく再分類し、従来経路で通常プレイが続く。
//
//   ── reload が要る理由（no-reload は構造的に不可）──────────────────────────
//     prepare は fix702.promoteForC1Materialization を通る。fix702 は promotestory を
//     **attempt した時点で** fix697.invalidateDocRevAuthority(..., typeA=true) を呼ぶ（fix733/RULING90 §13）。
//     以後この document は authorityReloadRequired = true になり、
//     「reload して fix705 に再分類させる」まで body write 0 が **設計上の正**。
//     さらに fix705 の verdict は document あたり 1 回で確定（classifyStarted）なので、
//     同一ページ内では docAuthority() が NOT_FOUND のまま = fix697 は schema2 route を選べない。
//     よって MATERIALIZED 後に 1 回だけ location.reload() する（fix705 の CANONICAL_APPLIED と同じ作法・同じ 300ms）。
//     reload 後: fix705 が CANONICAL_SAME_HASH / schema:2 と分類 → fix697 が canonicalCommit2 を選ぶ。
//
//   ── 書かないもの ────────────────────────────────────────────────
//     他 story のキー / chr6_slots_meta / genderMap / aiInstr / account 設定 / canonical marker /
//     localStorage（fix756 自身の永続キーを 1 本も持たない）。
//     書くのは sessionStorage 'v292Dfix756_att:<id>' と 'v292Dfix756_done:<id>' の 2 本だけ
//     （tab session 限定の 1 回性ガード。reload ループ・多重 attempt を構造的に禁止する）。
//     canonical marker の削除 0 / canonical→shadow downgrade 0（fix750/fix697 側の契約のまま）。
//
//   既定 ON。kill switch = localStorage v292Dfix756Off === '1'。
//   検証口: window.__v292Dfix756 = { status, stats, state, gate, ledger, on, off }
// =====================================================================
(function(){
  'use strict';
  if (window.__v292Dfix756) return;                 /* 二重install防止（自 namespace のみ） */
  var TAG = '[v292Dfix756:new-story-schema2]';
  var BUILD = 'fix756+757prov+810confirm-on+jr1epoch';
  var ATT_PREFIX  = 'v292Dfix756_att:';
  var DONE_PREFIX = 'v292Dfix756_done:';
  /* ★裁定44: putcanonical を 1 バイトも送っていないことが phase から確定できる集合。
     COMMITTING_SCHEMA2 / COMPLETE は **含めない**（送信済みの可能性がある）。 */
  var SAFE_ABANDON_PHASES = ['PREPARING', 'SHADOW_VERIFIED', 'CANONICAL_S1_VERIFIED', 'READY_FOR_SCHEMA2'];

  function lsg(k){ try { return localStorage.getItem(k); } catch(e){ return null; } }
  function ssGet(k){ try { return sessionStorage.getItem(k); } catch(e){ return null; } }
  function ssSet(k, v){ try { sessionStorage.setItem(k, v); return true; } catch(e){ return false; } }
  function off(){ return lsg('v292Dfix756Off') === '1'; }
  function on(){ return !off(); }

  function f750(){ try { return window.__v292Dfix750 || null; } catch(e){ return null; } }
  function f705(){ try { return window.__v292Dfix705 || null; } catch(e){ return null; } }
  function f697(){ try { return window.__v292Dfix697 || null; } catch(e){ return null; } }
  function f743(){ try { return window.__v292DfixCC2 || null; } catch(e){ return null; } }
  function f564(){ try { return window.__v292Dfix564 || null; } catch(e){ return null; } }
  function gws(){  try { return window.__v292DfixGWS || null; } catch(e){ return null; } }

  /* ★fix697 L89-97 / fix702 / fix750 と **同一の authority-key 契約**。
     window.__chronicleDocumentStoryKey は body key であって bare storyId ではない。 */
  function docStoryKey(){
    try { var k = window.__chronicleDocumentStoryKey; return (typeof k === 'string' && k) ? k : null; }
    catch(e){ return null; }
  }
  /* ★★fix757: fix694 が与えたのが **暫定** authority（= local meta にも body にも無い
     well-formed ?story=<id>。新端末から共有 URL を開いた状態）なら、この document で
     new-story materialize を起動してはならない。
     理由: 未登録 id は「この端末で作られた新しい物語」ではない。server row が無ければ
     fix705 が home へ返す（fix757）ので、fix756 がそれを prepare→putstory で
     **勝手に新規 story として作ってしまう**ことだけを止める。判定は read-only。 */
  function provisional694(){
    try { var F = window.__v292Dfix694; return !!(F && F.provisional === true); } catch(e){ return false; }
  }
  function docStoryId(){
    var k = docStoryKey();
    if (!k) return null;
    if (k === 'chr6') return 'default';
    if (k.indexOf('chr6_slot_') === 0) return k.slice(10);
    return null;
  }

  var LEDGER = [], LEDGER_CAP = 40;
  function note(row){
    try { row.t = Date.now(); LEDGER.push(row); while (LEDGER.length > LEDGER_CAP) LEDGER.shift(); } catch(e){}
  }
  var stats = { polls: 0, gateChecks: 0, triggered: 0, prepared: 0, committed: 0,
                abandoned: 0, holds: 0, reloads: 0, manualReconcileRequired: 0,
                confirm810Calls: 0, confirm810Skipped: 0, confirm810MarkerCreated: 0 };   /* fix810 */
  var state = { build: BUILD, phase: 'idle', storyId: null, verdict: null, code: null,
                detail: null, startedAt: null, finishedAt: null, reloadScheduled: false,
                abandon: null, steps: null, confirm781: null };                             /* fix810 */

  var RAN = false;                 /* この document で 1 回だけ */
  var RUN_P = null;                /* 実行中/実行済みの Promise（診断・fixture 用。再実行はしない） */
  var T0 = 0;                      /* 実行開始時刻（journal 所有権判定に使う） */
  var JOURNAL_BEFORE_NULL = false; /* 実行直前に journal() === null を観測したか */

  // =====================================================================
  // (1) 起動条件（read-only。storage write 0 / 通信 0）
  // =====================================================================
  function gate(){
    stats.gateChecks++;
    if (!on())  return { ok: false, code: 'OFF' };
    if (RAN)    return { ok: false, code: 'ALREADY_RAN' };
    var id = docStoryId();
    if (!id) return { ok: false, code: 'NO_DOCUMENT_STORY' };
    if (id === 'default') return { ok: false, code: 'DEFAULT_STORY_UNSUPPORTED' };
    if (provisional694()) return { ok: false, code: 'PROVISIONAL_AUTHORITY', storyId: id };   /* ★fix757 */
    if (ssGet(ATT_PREFIX + id) != null) return { ok: false, code: 'ATTEMPTED_THIS_SESSION', storyId: id };

    var F750 = f750();
    if (!F750 || typeof F750.autoNewStoryPermit !== 'function' ||
        typeof F750.journal !== 'function' || typeof F750.journalClear !== 'function')
      return { ok: false, code: 'NO_FIX750' };
    var F697 = f697();
    if (!F697 || typeof F697.projectionOf !== 'function' || typeof F697.projectionV2 !== 'function')
      return { ok: false, code: 'NO_FIX697' };
    var C = f743();
    if (!C || typeof C.buildSchema2Record !== 'function') return { ok: false, code: 'NO_FIX743' };
    var S = f564();
    if (!S || typeof S.create !== 'function' || typeof S.verify !== 'function')
      return { ok: false, code: 'NO_FIX564' };
    var G = gws();
    if (!G || typeof G.runMaterialization !== 'function') return { ok: false, code: 'NO_GWS' };

    /* ★C: 権威判定は fix705 の read-only contract **だけ**を読む。
       unsafe（STOP / 分類失敗）は絶対に「row が無い」と解釈しない（FAILED CLASSIFICATION != NOT_FOUND）。 */
    var F5 = f705();
    if (!F5 || typeof F5.docAuthority !== 'function') return { ok: false, code: 'NO_FIX705' };
    var a5 = null;
    try { a5 = F5.docAuthority(); } catch(e){ return { ok: false, code: 'FIX705_THREW' }; }
    if (!a5) return { ok: false, code: 'FIX705_NO_AUTHORITY' };
    if (String(a5.id) !== String(id)) return { ok: false, code: 'FIX705_ID_MISMATCH' };
    if (a5.unsafe === true) return { ok: false, code: 'FIX705_UNSAFE', phase: a5.phase || null };
    if (a5.fresh !== true) return { ok: false, code: 'AWAITING_CLASSIFICATION', phase: a5.phase || null };
    if(a5.present===false&&!F697.fromDevice?.(id))return {ok:false,code:'OPEN_FROM_HOME'}
    if (a5.present !== false) return { ok: false, code: 'SERVER_ROW_PRESENT',
                                       authority: a5.authority || null, schema: a5.schema || null };

    /* ★JR1(#127-HC): この document の recovery release epoch が古い（別の処理が journal を片づけた直後）なら
       始めない。GWS が MATERIALIZATION_RELOAD_REQUIRED で必ず断るので、ここで始めると session の 1 回性ガード
       （v292Dfix756_att）だけを消費して、読み込み直した後も新しい物語が昇格しなくなる。read-only。 */
    try { if (typeof G.releaseEpochStale === 'function' && G.releaseEpochStale()) return { ok: false, code: 'RELOAD_REQUIRED' }; }
    catch(eJR1){ return { ok: false, code: 'EPOCH_UNKNOWN' }; }
    /* ★D: 進行中/残留 transaction があれば触らない（recovery は fix750 の明示 API の仕事）。 */
    var j = null;
    try { j = F750.journal(); } catch(e){ return { ok: false, code: 'JOURNAL_READ_THREW' }; }
    if (j != null) return { ok: false, code: 'PREEXISTING_JOURNAL',
                            phase: (j && !j.__corrupt) ? (j.phase || null) : 'CORRUPT' };

    /* ★E: local 材料の read-only 事前確認。 */
    var p1 = null;
    try { p1 = F697.projectionOf(id); } catch(e){ p1 = null; }
    if (!p1 || p1.schema !== 1 || String(p1.id) !== String(id))
      return { ok: false, code: 'NO_LOCAL_SCHEMA1_PROJECTION' };
    var p2 = null;
    try { p2 = F697.projectionV2(id); } catch(e){ p2 = null; }
    if (!p2 || p2.schema !== 2 || String(p2.id) !== String(id))
      return { ok: false, code: 'NO_LOCAL_SCHEMA2_PROJECTION' };

    return { ok: true, storyId: id };
  }

  // =====================================================================
  // (2) journal abandon（自分が作った pre-irreversible transaction だけを畳む）
  //   ★これは recovery ではない。crash 後の未知 transaction を扱わない。
  //     「自分がこのフレームで開始し、putcanonical を送る前に失敗した」ものだけ。
  //   ★server へ 1 バイトも送らない / local 本体キーを 1 バイトも触らない /
  //     snapshot を消さない（destructive cleanup 禁止）。
  // =====================================================================
  function abandonIfOurs(id){
    var F750 = f750();
    if (!F750) return { abandoned: false, reason: 'NO_FIX750' };
    var j = null;
    try { j = F750.journal(); } catch(e){ return { abandoned: false, reason: 'JOURNAL_READ_THREW' }; }
    if (j == null) return { abandoned: false, reason: 'NO_JOURNAL' };
    if (j.__corrupt) return { abandoned: false, reason: 'JOURNAL_CORRUPT' };
    if (!JOURNAL_BEFORE_NULL) return { abandoned: false, reason: 'PREEXISTING_JOURNAL' };
    if (String(j.storyId) !== String(id)) return { abandoned: false, reason: 'STORY_MISMATCH' };
    if (typeof j.startedAt !== 'number' || !(j.startedAt >= T0))
      return { abandoned: false, reason: 'NOT_OURS' };
    /* ★裁定44: 不可逆 putcanonical の送信可能性が 1 ビットでもあれば触らない。 */
    if (j.serverWriteAttempted === true) return { abandoned: false, reason: 'SERVER_WRITE_ATTEMPTED' };
    if (j.serverMutationState) return { abandoned: false, reason: 'MUTATION_STATE_' + String(j.serverMutationState) };
    var okPhase = false;
    for (var i = 0; i < SAFE_ABANDON_PHASES.length; i++)
      if (j.phase === SAFE_ABANDON_PHASES[i]) { okPhase = true; break; }
    if (!okPhase) return { abandoned: false, reason: 'PHASE_' + String(j.phase) };
    var cleared = false;
    try { cleared = !!F750.journalClear(); } catch(e){ cleared = false; }
    if (!cleared) return { abandoned: false, reason: 'JOURNAL_CLEAR_FAILED', phase: j.phase };
    stats.abandoned++;
    return { abandoned: true, phase: j.phase, hold: j.hold || null };
  }

  // =====================================================================
  // (3) 終了処理
  // =====================================================================
  /* ■fix810: MATERIALIZED 成功後の confirm（fix697:97 g781Confirm と同型・confirm-only・transition 直呼び 0） */
  var F810_DEFAULT_ON = true;   /* GPT 裁定 深夜213: FIX810_DEFAULT_ON = GO（kill v292Dfix810Off は残す・v292Dfix810On は互換のため受理） */
  function on810(){ return lsg('v292Dfix810Off') !== '1' && (F810_DEFAULT_ON || lsg('v292Dfix810On') === '1'); }
  function confirm810(id, r){
    var rec = { on: on810(), code: r ? r.code : null, called: false, ok: null, rev: null, fp16: null,
                markerBefore: null, skip: null };
    try {
      if (!rec.on){ rec.skip = 'OFF'; }
      else if (!r || r.code !== 'MATERIALIZED' || r.serverMutationState !== 'APPLIED'){ rec.skip = 'NOT_MATERIALIZED_APPLIED'; }
      else {
        var sv = r.server || null;
        var rev = sv ? sv.rev : null, fp = sv ? sv.serverHash : null;
        if (typeof rev !== 'number' || !(rev >= 0)){ rec.skip = 'NO_SERVER_REV'; }
        else if (typeof fp !== 'string' || !fp){ rec.skip = 'NO_SERVER_HASH'; }
        else {
          var G = null; try { G = window.__v292Dfix781 || null; } catch(e){ G = null; }
          if (!G || typeof G.confirm !== 'function'){ rec.skip = 'NO_FIX781'; }
          else {
            try { rec.markerBefore = (typeof G.marker === 'function') ? (G.marker(id) ? 'PRESENT' : 'ABSENT') : null; } catch(e){}
            rec.rev = rev; rec.fp16 = String(fp).slice(0, 16);
            rec.called = true; stats.confirm810Calls++;
            rec.ok = !!G.confirm(id, rev, String(fp));       /* fix781 OFF → false（no-op） */
            if (rec.ok && rec.markerBefore === 'ABSENT') stats.confirm810MarkerCreated++;
          }
        }
      }
    } catch(e810){ rec.skip = 'THREW'; rec.ok = false; }
    if (!rec.called) stats.confirm810Skipped++;
    state.confirm781 = rec;
    note({ kind: 'CONFIRM781', storyId: id, called: rec.called, ok: rec.ok, rev: rec.rev, fp16: rec.fp16, skip: rec.skip, markerBefore: rec.markerBefore });
    return rec;
  }
  function scheduleReload(why){
    if (state.reloadScheduled) return;
    state.reloadScheduled = true;
    stats.reloads++;
    note({ kind: 'RELOAD_SCHEDULED', why: why });
    /* fix705 CANONICAL_APPLIED と同じ作法（300ms 後に 1 回だけ）。 */
    try { setTimeout(function(){ try { location.reload(); } catch(e){} }, 300); } catch(e){}
  }
  function finish(verdict, code, detail, extra){
    state.phase = 'done';
    state.verdict = verdict; state.code = code || null; state.detail = detail || null;
    state.finishedAt = Date.now();
    if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) state[k] = extra[k];
    note({ kind: 'FINISH', verdict: verdict, code: code || null, storyId: state.storyId });
    return state;
  }

  // =====================================================================
  // (4) 実行（permit 1 回 / prepare → commitSchema2）
  // =====================================================================
  function run(id){
    RAN = true;
    T0 = Date.now();
    state.phase = 'running'; state.storyId = id; state.startedAt = T0;
    stats.triggered++;
    /* ★server write より **前** に session guard を立てる。
       途中で crash / reload しても同じ tab session では二度と自動起動しない。 */
    ssSet(ATT_PREFIX + id, String(T0));
    JOURNAL_BEFORE_NULL = true;                    /* gate() で journal()===null を観測済み */
    note({ kind: 'START', storyId: id });

    var F750 = f750();
    return F750.autoNewStoryPermit(id, function(ops){
      return ops.prepare({}).then(function(pr){
        stats.prepared++;
        note({ kind: 'PREPARE_RESULT', ok: !!(pr && pr.ok), code: pr ? pr.code : null,
               wrote: pr ? pr.wrote : null, hold: pr ? pr.hold : null });
        if (!pr || pr.ok !== true) return { stage: 'PREPARE', result: pr || null };
        if (pr.code === 'ALREADY_COMPLETE') return { stage: 'ALREADY', result: pr };
        if (pr.code !== 'READY_FOR_SCHEMA2') return { stage: 'PREPARE', result: pr };
        /* ★scope: 1 step も書いていない = 開始時点で既に CANONICAL_S1（server row のある
           既存 schema1 story）。COHORT 手順の対象なので **自動では触らない**。 */
        var steps = (pr.steps && pr.steps.length) || 0;
        if (steps < 1) return { stage: 'SCOPE', result: pr };
        return ops.commitSchema2({}).then(function(cr){
          stats.committed++;
          note({ kind: 'COMMIT_RESULT', ok: !!(cr && cr.ok), code: cr ? cr.code : null,
                 hold: cr ? cr.hold : null, serverWriteAttempted: cr ? !!cr.serverWriteAttempted : null,
                 serverMutationState: cr ? (cr.serverMutationState || null) : null });
          return { stage: 'COMMIT', result: cr || null, prepare: pr };
        });
      });
    }).then(function(out){
      var r = out && out.result;
      state.steps = (out && out.prepare && out.prepare.steps) ||
                    (r && r.steps) || null;

      if (!out || !out.stage) { stats.holds++; return finish('HOLD', 'NO_RESULT', null,
                                                             { abandon: abandonIfOurs(id) }); }

      if (out.stage === 'ALREADY'){
        /* prepare 開始時点で既に CANONICAL_S2（fix705 の read 後に他 tab / 他端末が作った）。
           fix750 が journal を clear 済み。分類を最新化するため reload だけ行う。 */
        scheduleReload('ALREADY_SCHEMA2');
        return finish('ALREADY_SCHEMA2', r ? r.code : null, null, { abandon: abandonIfOurs(id) });
      }

      if (out.stage === 'SCOPE'){
        var ab0 = abandonIfOurs(id);
        return finish('REFUSED_EXISTING_SERVER_STORY', r ? r.code : null,
                      { reason: 'PREPARE_WROTE_0_STEPS_SERVER_ROW_PREEXISTED' }, { abandon: ab0 });
      }

      if (out.stage === 'PREPARE'){
        stats.holds++;
        var ab1 = abandonIfOurs(id);
        return finish('PREPARE_HOLD', r ? (r.hold || r.code) : null,
                      r ? { code: r.code, hold: r.hold || null, wrote: r.wrote } : null,
                      { abandon: ab1 });
      }

      /* out.stage === 'COMMIT' */
      if (r && r.ok === true && (r.code === 'MATERIALIZED' || r.code === 'ALREADY_COMPLETE')){
        ssSet(DONE_PREFIX + id, String(Date.now()));
        /* ■fix810(FRESH_STORY_MATERIALIZE_CONFIRM_GAP・経路 B・GPT 裁定 深夜204/207 d1 GO・既定 OFF):
           materialize 成功（MATERIALIZED ＝ putcanonical 送信 → authoritative readback g3 ＝ r.server）の直後、
           reload の **前** に fix781.confirm(id, r.server.rev, r.server.serverHash) を 1 回だけ呼ぶ。
           これが無いと lastConfirmed=null のまま次 boot へ入り、W3 窓（disarm〜reload 300ms）や
           boot#2 same-hash 後の write が resolve781 (c) DIRTY_WITH_NO_LAST_CONFIRMED → DIVERGED を作る。
           fingerprint は Worker 側で確定した readback の serverHash（client 再計算を authority にしない）。
           ALREADY_COMPLETE（今回 write 0）／rev 非 number／hash 欠落／APPLIED でない → confirm 0（fail-open）。
           fix781 不在・OFF は G.confirm が false を返すだけ（no-op）。localStorage への直接 write 0（fix781 委譲）。
           既定 ON（GPT 深夜213）／ kill: v292Dfix810Off='1'（優先）／ v292Dfix810On は互換受理。 */
        confirm810(id, r);
        if(f697()?.fromDevice?.(id)&&r.code==='MATERIALIZED')location.replace('home.html')
        else scheduleReload(r.code);
        return finish('MATERIALIZED', r.code, { serverRev: (r.server && r.server.rev) || null });
      }
      stats.holds++;
      if (r && r.serverWriteAttempted === true){
        /* ★不可逆 putcanonical を送った後の HOLD。journal は **絶対に触らない**。
           解決は裁定43 の明示 reconcile（__v292Dfix750.reconcileAmbiguousCommit）/
           裁定39 の completeAppliedRecovery で、authoritative read を根拠に人間が行う。 */
        if(r.checkApplied&&f697()?.sameLocalReader?.(id)&&window.confirm('保存後に通信が途切れました。保存し直さず、クラウドと端末の記録が一致するか確認しますか？\n一致するとホームに戻ります。同じ物語をもう一度選んでください。')){
          return Promise.resolve(r.checkApplied()).catch(()=>null).then(result=>{
            if(result?.completed&&result.journalCleared&&result.journalClearedOk){
              location.replace('home.html')
              return finish('MATERIALIZED',result.code)
            }
            stats.manualReconcileRequired++
            window.alert('一致を確認できませんでした。端末のデータは消さずに残してください。')
            return finish('HOLD_MANUAL_RECONCILE_REQUIRED',result?.code||r.hold)
          })
        }
        stats.manualReconcileRequired++;
        try { console.error(TAG, 'HOLD after canonical write — manual reconcile required',
                            { storyId: id, hold: r.hold || null,
                              serverMutationState: r.serverMutationState || null }); } catch(e){}
        return finish('HOLD_MANUAL_RECONCILE_REQUIRED', r.hold || r.code,
                      { serverMutationState: r.serverMutationState || null,
                        authoritativeReadbackRequired: !!r.authoritativeReadbackRequired },
                      { abandon: { abandoned: false, reason: 'SERVER_WRITE_ATTEMPTED' } });
      }
      var ab2 = abandonIfOurs(id);
      return finish('COMMIT_HOLD', r ? (r.hold || r.code) : null,
                    r ? { code: r.code, hold: r.hold || null } : null, { abandon: ab2 });
    }, function(e){
      stats.holds++;
      var ab3 = abandonIfOurs(id);
      return finish('THREW', String(e && e.message || e), null, { abandon: ab3 });
    });
  }


  // =====================================================================
  // ★★fix756r SHADOW_PROMOTION_RESUME（GPT #125-N 案 A、2026-10-08）
  //   症状: 新規物語の fix750 prepare が shadow r1 を書いた直後、engine の初回保存（cfg allowlist 項目・scene.laws 等）が
  //     local を変え、fix702 promote() が HASH_MISMATCH で request 0 → PROMOTION_DID_NOT_TAKE_EFFECT で hold →
  //     上の gate は ROW_ABSENT でしか起動しないので、以後どの open でも昇格されず永久に shadow。
  //   対処: **初回 prepare の再実行ではなく、既存 shadow を保ったままの昇格ステップの再開**。
  //     prepare() は開始時点の fresh 分類が SHADOW_S1 なら shadow 書込（preimage での上書き）をせず
  //     stepPromotion から進む（fix750 既存契約）。ここではその入口を安全条件つきで 1 回だけ開く。
  //   条件（全部）: fix756 ON・kill v292Dfix756rOff 以外 / document story（default・暫定 authority 除外）/
  //     この session で再開を開始していない（未開始の見送りは何度でも再評価）/ fix705 fresh 分類 = present・shadow・schema1・非 tombstone /
  //     fix750 由来（fix564 snapshot の reason 'fix750 C1 prepare preimage' が当該 slot に在る）/ fix750 journal なし /
  //     fix697 commit pending・inFlight なし / fix945 STALE なし / fix781 marker inFlight なし /
  //     local schema1 hash（fix697.contentHashOf）= server hash（boot は fix705 分類値、保存確定後は confirm の値）。
  //   評価の契機: boot の分類完了時と、fix697 の shadow 保存確定（fix781.confirm）だけ。polling・timer 追加なし。
  //   作用: 既存の run()（autoNewStoryPermit → prepare → commitSchema2）をそのまま呼ぶ。新 op / 新 permit / 新 Worker なし。
  //     promote() 自身も送信直前に fresh getstory と local hash を照合する（不一致なら request 0）。
  // =====================================================================
  var R_STARTED = 'v292Dfix756r_started:';
  var rstats = { checks: 0, started: 0, skips: {}, last: null, hooked: false };
  function rOff(){ return lsg('v292Dfix756rOff') === '1'; }
  function rSkip(code, extra){ rstats.skips[code] = (rstats.skips[code] || 0) + 1; rstats.last = { at: Date.now(), code: code, extra: extra || null }; return { ok: false, code: code }; }
  function fix750Origin(id){
    try {
      var pre = 'chr6_snap_' + id + '_';
      for (var i = 0; i < localStorage.length; i++){
        var k = localStorage.key(i); if (!k || k.indexOf(pre) !== 0) continue;
        var m = null; try { m = JSON.parse(lsg(k)); } catch(e){ m = null; }
        if (m && m.reason === 'fix750 C1 prepare preimage' && String(m.slotId) === String(id)) return (typeof m.createdAt === 'number') ? m.createdAt : 0;
      }
    } catch(e){}
    return null;
  }
  /* ★既存の shadow（常世百鬼夜行 2 件・Shadow D 行など、この版より前に作られた物語）には **自動では作用しない**（GPT #125-N）。
     対象は R_EPOCH 以降に fix750 が作った物語だけ。既存 shadow を昇格させるときは、別裁定の上で
     localStorage['v292Dfix756rAllow'] にその story id を明示（カンマ区切り）した端末だけが対象になる。 */
  var R_EPOCH = Date.UTC(2026, 9, 8, 15, 0, 0);   /* 2026-10-09 00:00 JST */
  function rAllowed(id){ try { return String(lsg('v292Dfix756rAllow') || '').split(',').map(function(x){ return x.trim(); }).indexOf(String(id)) >= 0; } catch(e){ return false; } }
  function rGate(srv){
    if (!on() || rOff()) return rSkip('OFF');
    /* この document で初回 run が走った場合は、『昇格要求を送らずに終わった hold』（PROMOTION_DID_NOT_TAKE_EFFECT /
       PROMOTION_REFUSED = 未実行）のときだけ再評価してよい。それ以外（実行中・成功・canonical 書込後の hold 等）は触らない。 */
    var sameDocHold = RAN && state.phase === 'done' && state.verdict === 'PREPARE_HOLD' &&
                      (state.code === 'PROMOTION_DID_NOT_TAKE_EFFECT' || state.code === 'PROMOTION_REFUSED');
    if (RAN && !sameDocHold) return rSkip('ALREADY_RAN_THIS_DOCUMENT');
    var id = docStoryId();
    if (!id || id === 'default') return rSkip('NO_DOCUMENT_STORY');
    if (provisional694()) return rSkip('PROVISIONAL_AUTHORITY');
    if (ssGet(R_STARTED + id) != null) return rSkip('RESUME_STARTED_THIS_SESSION');
    if (ssGet(DONE_PREFIX + id) != null) return rSkip('DONE_THIS_SESSION');
    var F750 = f750(), F697 = f697(), C = f743(), S = f564(), G = gws(), F5 = f705();
    if (!F750 || typeof F750.autoNewStoryPermit !== 'function' || typeof F750.journal !== 'function') return rSkip('NO_FIX750');
    if (!F697 || typeof F697.contentHashOf !== 'function' || typeof F697.projectionV2 !== 'function') return rSkip('NO_FIX697');
    if (!C || typeof C.buildSchema2Record !== 'function') return rSkip('NO_FIX743');
    if (!S || typeof S.create !== 'function') return rSkip('NO_FIX564');
    if (!G || typeof G.runMaterialization !== 'function') return rSkip('NO_GWS');
    if (!F5 || typeof F5.docAuthority !== 'function') return rSkip('NO_FIX705');
    var a5 = null; try { a5 = F5.docAuthority(); } catch(e){ return rSkip('FIX705_THREW'); }
    if (!a5 || String(a5.id) !== String(id)) return rSkip('FIX705_NO_AUTHORITY');
    if (a5.unsafe === true || a5.fresh !== true) return rSkip('FIX705_NOT_FRESH');
    if (!sameDocHold){
      /* 別 document（reload 後・再訪）: fix705 の fresh 分類が shadow であること（shadow lane は Worker 契約で schema1 固定。
         分類は shadow の schema を持たないので null を許し、2 だけを拒否する）。 */
      if (a5.present !== true) return rSkip('SERVER_ROW_ABSENT');                /* ROW_ABSENT は上の通常経路の担当 */
      if (String(a5.authority || '') !== 'shadow') return rSkip('NOT_SHADOW');
      if (a5.schema === 2) return rSkip('NOT_SCHEMA1');
      if (a5.deleted === true) return rSkip('SERVER_TOMBSTONE');
    } else if (!srv){
      return rSkip('SAME_DOC_NEEDS_CONFIRM');    /* 同じ document の再評価は保存確定（confirm の rev / hash）でだけ行う */
    }
    /* どちらの場合も prepare() が開始時に fresh getstory で SHADOW_S1 を再確認し、promote() が送信直前に
       fresh getstory と local hash を再照合する（不一致・shadow 以外なら request 0）。 */
    try { if (typeof G.releaseEpochStale === 'function' && G.releaseEpochStale()) return rSkip('RELOAD_REQUIRED'); } catch(eJR1){ return rSkip('EPOCH_UNKNOWN'); }   /* ★JR1 */
    var oAt = fix750Origin(id);
    if (oAt == null) return rSkip('NOT_FIX750_ORIGIN');
    if (!(oAt >= R_EPOCH) && !rAllowed(id)) return rSkip('PRE_EPOCH_SHADOW_NOT_ALLOWED');
    var j = null; try { j = F750.journal(); } catch(e){ return rSkip('JOURNAL_READ_THREW'); }
    if (j != null) return rSkip('PREEXISTING_JOURNAL');
    try { var f9 = (typeof F697.f909 === 'function') ? F697.f909() : null; if (f9 && (f9.pushTimer || f9.inFlight)) return rSkip('COMMIT_PENDING'); } catch(e){ return rSkip('F909_THREW'); }
    try { var X = window.__v292Dfix945; if (X && typeof X.state === 'function'){ var xs = X.state(); if (!xs || (xs.stale && xs.stale[id])) return rSkip('XTAB_STALE'); } } catch(e){ return rSkip('XTAB_UNKNOWN'); }
    try { var mk = JSON.parse(lsg('v292Dfix402_f781g_' + id) || 'null'); if (mk && mk.inFlightSave) return rSkip('MARKER_IN_FLIGHT'); } catch(e){ return rSkip('MARKER_UNREADABLE'); }
    var sh = (srv && srv.hash) ? String(srv.hash) : (a5.hash ? String(a5.hash) : '');
    if (!/^[0-9a-f]{64}$/.test(sh)) return rSkip('NO_SERVER_HASH');
    return { ok: true, storyId: id, serverHash: sh };
  }
  function rCheck(src, srv){
    rstats.checks++;
    var g = rGate(srv); if (!g.ok) return;
    var F697 = f697();
    try {
      F697.contentHashOf(g.storyId, function(h){
        try {
          if (!h || h !== g.serverHash){ rSkip('LOCAL_NE_SERVER', { src: src }); return; }   /* 未開始: 次の保存確定で再評価 */
          var g2 = rGate(srv); if (!g2.ok || g2.storyId !== g.storyId || g2.serverHash !== g.serverHash) return;
          ssSet(R_STARTED + g.storyId, String(Date.now()));
          rstats.started++; rstats.last = { at: Date.now(), code: 'STARTED', extra: { src: src } };
          note({ kind: 'RESUME_START', storyId: g.storyId, src: src });
          try { console.log(TAG, 'fix756r: shadow 物語の昇格を再開します（' + src + '）'); } catch(e){}
          RUN_P = run(g.storyId);
        } catch(e){ rSkip('THREW'); }
      });
    } catch(e){ rSkip('HASH_THREW'); }
  }
  function rHook(){
    if (rstats.hooked) return;
    try {
      var G = window.__v292Dfix781;
      if (!G || typeof G.confirm !== 'function' || G.__f756rHooked) return;
      var orig = G.confirm;
      G.confirm = function(id, rev, fp){
        var r = orig.apply(this, arguments);
        try { if (!rOff() && String(id) === String(docStoryId()) && r){ var srv = { rev: rev, hash: fp }; setTimeout(function(){ rCheck('confirm', srv); }, 0); } } catch(e){}
        return r;
      };
      G.__f756rHooked = true; rstats.hooked = true;
    } catch(e){}
  }

  /* boot 時の 1 回評価: 既存 bootPoll は document story 未確定（NO_DOCUMENT_STORY）で終わることがあるので、
     同じ上限（POLL_MS × POLL_MAX、既存と同じ有界待ち）で「document story と fix705 の fresh 分類」が揃うのを待ち、1 回だけ rCheck する。 */
  var rBootDone = false;
  function rBoot(){
    var n = 0;
    (function tick(){
      try {
        if (rBootDone || rOff() || !on()) return;
        n++;
        var id = docStoryId(), F5 = f705(), a5 = null;
        try { a5 = (id && F5 && typeof F5.docAuthority === 'function') ? F5.docAuthority() : null; } catch(e){ a5 = null; }
        if (id && a5 && String(a5.id) === String(id) && (a5.fresh === true || a5.unsafe === true)){
          rBootDone = true;
          if (a5.present === true && RAN === false) rCheck('boot', null);
          return;
        }
        if (n >= 200){ rBootDone = true; rSkip('BOOT_WAIT_TIMEOUT'); return; }
      } catch(e){ rBootDone = true; return; }
      try { setTimeout(tick, 250); } catch(e){}
    })();
  }

  // =====================================================================
  // (5) boot poll — fix705 の分類完了（auth-ready 込み）を待つだけ
  //   ★独自の auth 判定・独自の getstory を持たない。
  //   ★上限に達したら黙って諦める（write 0 / 既存経路そのまま）。
  // =====================================================================
  var NG2 = { waits: 0, ok: 0, timeout: 0, ms: 0, t0: 0, unknownAtRun: 0, long: 0, shown: false, boot: Date.now() };
  function ng2Note(text){ try { var d = document.getElementById('ng2Note'); if (!d){ if (!text) return; d = document.createElement('div'); d.id = 'ng2Note'; d.setAttribute('role', 'status');
      d.style.cssText = 'position:fixed;left:50%;bottom:72px;transform:translateX(-50%);max-width:86vw;background:#2a2a3a;color:#fff;-webkit-text-fill-color:#fff;padding:10px 14px;border-radius:10px;font-size:13px;z-index:99999;box-shadow:0 4px 14px rgba(0,0,0,.35);pointer-events:none';
      (document.body || document.documentElement).appendChild(d); } d.textContent = text; d.style.display = text ? 'block' : 'none'; } catch(e){} }
  var POLL_MS = 250, POLL_MAX = 200;               /* 最大 ≒ 50 秒（fix705 の boot 上限より長い） */
  var pollN = 0;
  (function bootPoll(){
    try {
      if (RAN) return;
      if (!on()) return;
      pollN++; stats.polls++;
      var g = gate();
      /* ★NEWGATE2（2026-11-24・既定 OFF・鍵 v292DfixNEWGATE2On・kill v292DfixNEWGATE2Off）:
         新しい物語の最初の準備（run）は、最初に控え（スナップショット）を書く。その瞬間に Vault の CopyGate の答えがまだ無い（effective 'unknown'）と、
         CopyGate が控えの書き込みを断り（SecurityError）、SNAPSHOT_CREATE_FAILED → PREPARE_HOLD になる。run はタブごとに 1 回きりなので、
         その物語はクラウドへ確定せず、削除シートも「保存が終わってから」で押せなくなる（実機 11-24・試験用の物語 1 本）。
         ON のとき: 準備の条件がそろっても、CopyGate の答えが 'unknown' の間は run を始めずに待つ（読み直しを頼む）。関門の規則・保存の手順は変えない。
         OFF のときも「unknown のまま run した回数」だけ数える（動きは変えない）。 */
      if (g.ok){
        var ng2e = null; try { var ng2G = window.__v292Dvault2CopyGate, ng2S = (ng2G && typeof ng2G.status === 'function') ? ng2G.status() : null; if (ng2S && ng2S.scope !== 'OUT_OF_SCOPE') ng2e = ng2S.effective; } catch(eN2){ ng2e = null; }
        /* r2（GPT #127-XK (b)）: 'unknown' のまま run しない。答えが届くまで同じページで待ち続ける（run の「タブごと 1 回」は使わない）。
           15 秒を超えたら小さく知らせる。届いたら知らせを消して run。試験用: sessionStorage v292DfixNEWGATE2TestUnknownMs = ミリ秒（その間だけ、この待ちの判定を 'unknown' とみなす。CopyGate 本体には触れない） */
        var ng2On = false; try { ng2On = localStorage.getItem('v292DfixNEWGATE2Off') !== '1'; } catch(eN3){}   /* 20261124-newgate2on: 全員 既定 ON（実機: すぐ回復 4.5 秒・遅れて回復 25 秒・通常 2 本とも run → CLEAN。待っている間は run の権利を使わない）。止めるのは kill v292DfixNEWGATE2Off='1' */
        if (ng2On){ try { var ng2T = parseInt(sessionStorage.getItem('v292DfixNEWGATE2TestUnknownMs') || '0', 10); if (ng2T > 0 && ng2e != null && (Date.now() - NG2.boot) < ng2T) ng2e = 'unknown'; } catch(eN6){} }
        if (ng2e === 'unknown'){
          if (ng2On){
            if (!NG2.t0){ NG2.t0 = Date.now(); NG2.waits++; try { if (typeof ng2G.refresh === 'function') ng2G.refresh('newstory-run'); } catch(eN4){} note({ kind: 'NG2_WAIT' }); }
            var ng2W = Date.now() - NG2.t0;
            if (ng2W >= 15000 && !NG2.shown){ NG2.shown = true; NG2.long++; ng2Note('保存の準備を確認しています…');   /* 実機 C3: 待ちの間も通常の保存は届くことがあるので「保存されていません」とは言わない */ note({ kind: 'NG2_LONG' });
              try { if (typeof ng2G.refresh === 'function') ng2G.refresh('newstory-run-long'); } catch(eN7){} }
            state.phase = 'waiting'; state.code = 'COPYGATE_UNKNOWN';
            pollN--; stats.polls--;                       /* 待ちは boot の上限（50 秒）に数えない */
            try { setTimeout(bootPoll, ng2W < 15000 ? POLL_MS : 2000); } catch(eN5){}
            return;
          }
          NG2.unknownAtRun++;
        } else if (NG2.t0 && !NG2.ms){ NG2.ms = Date.now() - NG2.t0; NG2.ok++; if (NG2.shown) ng2Note(''); note({ kind: 'NG2_OK', ms: NG2.ms }); }
        RUN_P = run(g.storyId); return;
      }
      state.phase = 'waiting'; state.code = g.code;
      /* 恒久的に成立しない条件は待たずに終える（poll を無駄に回さない） */
      if (g.code === 'OFF' || g.code === 'NO_DOCUMENT_STORY' || g.code === 'DEFAULT_STORY_UNSUPPORTED' ||
          g.code === 'PROVISIONAL_AUTHORITY' ||                       /* ★fix757: document 不変の条件 */
          g.code === 'ATTEMPTED_THIS_SESSION' || g.code === 'SERVER_ROW_PRESENT' ||
          g.code === 'FIX705_UNSAFE' || g.code === 'PREEXISTING_JOURNAL' || g.code === 'RELOAD_REQUIRED' ||
          g.code === 'FIX705_ID_MISMATCH'){
        state.phase = 'skipped'; note({ kind: 'SKIP', code: g.code }); return;
      }
      if (pollN >= POLL_MAX){ state.phase = 'timeout'; note({ kind: 'TIMEOUT', code: g.code }); return; }
    } catch(e){ try { note({ kind: 'POLL_THREW', detail: String(e && e.message || e) }); } catch(e2){} }
    try { setTimeout(bootPoll, POLL_MS); } catch(e){}
  })();

  // =====================================================================
  // 検証口（自 namespace のみ・read-only）
  // =====================================================================
  window.__v292Dfix756 = {
    __armed: true, BUILD: BUILD, ENABLED_BY_DEFAULT: true,
    ng2: function(){ return { r: 2, waits: NG2.waits, ok: NG2.ok, timeout: NG2.timeout, long: NG2.long, ms: NG2.ms, waiting: !!(NG2.t0 && !NG2.ms), waitedMs: NG2.t0 ? (NG2.ms || (Date.now() - NG2.t0)) : 0, unknownAtRun: NG2.unknownAtRun }; },   /* ★NEWGATE2: 数だけ */
    SAFE_ABANDON_PHASES: SAFE_ABANDON_PHASES.slice(),
    on: on, off: off,
    /* なぜ起動した/しなかったのかを、副作用なしで説明する（実機受入で使う） */
    gate: gate,
    state: function(){ return JSON.parse(JSON.stringify(state)); },
    /* 実行が settle するまでの Promise（read-only。呼んでも実行を起動しない）。 */
    whenSettled: function(){ return RUN_P ? RUN_P : Promise.resolve(JSON.parse(JSON.stringify(state))); },
    stats: function(){ return JSON.parse(JSON.stringify(stats)); },
    ledger: function(){ return LEDGER.slice(); },
    resume: function(){ return { off: rOff(), stats: JSON.parse(JSON.stringify(rstats)) }; },
    status: function(){
      return { build: BUILD, on: on(), off: off(),
               documentStoryKey: docStoryKey(), documentStory: docStoryId(),
               ran: RAN, polls: pollN,
               state: JSON.parse(JSON.stringify(state)),
               stats: JSON.parse(JSON.stringify(stats)),
               deps: { f750: !!f750(), f705: !!f705(), f697: !!f697(),
                       f743: !!f743(), f564: !!f564(), gws: !!gws() },
               log: LEDGER.slice(-8) };
    }
  };
  try { if (on() && !rOff()){ rHook(); rBoot(); } } catch(e){}   /* ★fix756r */
  try { console.log(TAG, 'loaded (new-story schema2 default ON / kill=v292Dfix756Off=1)'); } catch(e){}
})();
