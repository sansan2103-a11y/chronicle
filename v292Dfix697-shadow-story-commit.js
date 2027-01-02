// =====================================================================
// Chronicle v292Dfix697: SHADOW_NONAUTHORITATIVE_WRITE（STEP2・非権威影コミット）
// ---------------------------------------------------------------------
// ■これは何か（GPT裁定 STEP2 CONDITIONAL GO）
//   per-story canonical 検証のため、この document が権限を持つ story だけを
//   Worker v29 の別表 story_shadow へ「影」としてコミットする。
//   **影は canonical ではない**。成功しても production の正にしない。
//   失敗/409/timeout のすべてで現行 pkg sync（fix399/fix402）へ副作用 0。
//
// ■絶対条件（裁定の写し）
//   ・shadow success → production canonical 扱いしない
//   ・shadow failure → 現行 pkg save を止めない
//   ・shadow 409     → 現行 fork UI を発火させない
//   ・production read path から story_shadow 参照 0（このファイルは読み経路を持たない）
//   ・fix402 の baseRev / dirtyTs / pushedTs / fork banner / send eligibility に触れない
//
// ■storyId の出所（裁定: fix694 authority のみ / chr6_active_slot 使用禁止）
//   window.__chronicleDocumentStoryKey('chr6' → 'default' / 'chr6_slot_X' → 'X')。
//   null（bare index 等・権限なし document）は影コミット 0。
//
// ■canonical projection（裁定 BLOCKER3/4/5 反映）
//   content = { schema, id, title, deleted, body{cfg,cast,scene,turns,mode},
//               sidecar{aiInstr, genderMap}, turnCount, snippet }
//   ・device/build は content に入れない（clientMeta として送る audit metadata）
//   ・hash は stableStringify(content) の SHA-256。Worker 側 chrCanonicalStoryString と
//     同一規約（契約試験で fixture 群の完全一致を検証）
//   ・★STEP3C 裁定: sidecar.genderMap = **null 固定**（全 story 共通）。
//       GENDER_SOURCE_CONTRACT_001 の確定により、gender の canonical source は
//       body.cast.hero.gender / body.cast.npcs[].gender のみ。
//       projection は genderMap_<id> / genderMap_"<id>" / chr6_v292Dfix54_genderMap_* を
//       **一切読まない**（legacy genderMap を canonical hash / source から除外）。
//       schema shape は変えない（sidecar.genderMap キーは残し値だけ null 固定）。
//       Worker serializer 側の物理削除は STEP3D〜3E 境界の課題として据置。
//   ・aiInstr: slot story = 'v292aiInstr_slot_<id>' / default story = 'v292aiInstr'
//     （fix297 KEY() = 'v292aiInstr' + slotSfx() と同じ導出）
//
// ■baseStoryRev（★裁定 DOCUMENT-SCOPED STORY REV）
//   v292Dfix402_storyRevs = { "<storyId>": rev } は **shared device-local BOOT CACHE**。
//   commit 時の live authority として毎回読み直してはいけない。
//   各 story document は非永続の runtime 値 documentShadowBaseRev を持ち、
//   **モジュール初期化時に一度だけ** storyRevs[storyId] からコピーする。
//   以後の commit は documentShadowBaseRev のみを baseStoryRev として使う。
//   shared map が他 document から更新されても、開いている document の
//   documentShadowBaseRev は変わらない（storage event 追従もしない）。
//   documentShadowBaseRev を進めるのは:
//     この document 自身の 200 normal / 200 noop / 409 SEED_EQUIVALENT のみ。
//   SHADOW_CONFLICT 409 では進めない。
//   進めたときは shared map も bootstrap cache として同時更新してよい。
//
// ■mid（BLOCKER2）
//   'ps:' + storyId + ':' + baseStoryRev + ':' + contentHash
//   同一 commit の通信再送 = 同一 mid（Worker idem2 が replay）。
//   内容が A→B→A と戻っても baseRev が違うため別 mid（旧 ps:<id>:<hash> の衝突を回避）。
//
// ■409 semantics（裁定どおり）
//   serverHash === localContentHash → SEED_EQUIVALENT: marker = serverRev / retry 0 / UI 0
//   serverHash !== localContentHash → SHADOW_CONFLICT: marker 不変 / retry 0 / UI 0 / 記録のみ
//
// ■トリガ
//   S.save 相乗り（fix402 と同型・独立 wrap）＋ sidecar 指紋 20 秒 poll（read-only）。
//   debounce 12s / maxwait 45s（fix402 と同じ定数・別タイマー）。
//   deleted(墓標) story は commit しない（STEP2 は live のみ）。
//   title は body/sidecar commit 時に現在値を projection（title 専用 hook は作らない）。
//
// ■スイッチ
//   有効 = v292Dfix697On === '1' かつ v292Dfix697Off !== '1'（★既定 OFF = 明示 opt-in）
// 検証口: window.__v292Dfix697 = { status, stats, ledger, flush, projection, contentHash, off,
//                                  journal, journalStats }  ★fix697p は read-only 口のみ追加
// ■fix697p Rev3(CANONICAL_LANDED_NOCONFIRM_FIX697P): 二段 journal（PREPARED_LOCAL → ARMED_CAS）＋
//   send projection single-source（hash 対象 = PUT body）＋ 200/serverHash 不一致を捨てず
//   bounded readback 1 回で content deep-equal なら sanctioned confirm（LANDED_CONTENT_EQUAL）＋
//   boot reconcile を content-first 化（CLEARED_STALE_LANDED）＋ hash 規約の READ-ONLY 診断。
// ■fix697p Rev2(PRODUCT_SAVE_STRANDING_FIX697): P2 = startLazyRefresh の getstory に
//   clientCanonicalSchemaMax:2 / P1 = canonicalCommit2 入口の PREPARED_LOCAL journal
//   （storyId / lastConfirmedRev / lastConfirmedHash / intendedCanonicalHash / 最小 binding）
//   ＋ reload 後 fresh GET reconcile（Case A CONVERGED / Case B strict CAS を 1 回だけ /
//   Case C HOLD・HOLD_CONFLICT は自動 resume 禁止）。
//   kill = v292Dfix697pOff='1'（本体 OFF でも停止・そのとき挙動は base と byte 同一）。
// =====================================================================
(function(){
  'use strict';
  if (window.__v292Dfix697) return;
  var TAG = '[v292Dfix697:shadow-story-commit]';
  var DEBOUNCE_MS = 12000, MAXWAIT_MS = 45000, SIDE_POLL_MS = 20000, TIMEOUT_MS = 25000;
  var MARKER_KEY = 'v292Dfix402_storyRevs';   // ★collectLS 除外 prefix に同居（pkg baseline 不変）
  var BUILD = 'fix725+781';

  /* ■fix781(Phase 2.5A): UnsyncedGuard への最小フック。
     ここは「送信を開始した / ACK を受けた」という **既に存在する事実** を durable に写すだけ。
     ・fix697 の判定・送信・CAS・retry 方針は 1 バイトも変えない。
     ・guard 不在（home.html など fix781 を読まない document）では全部 no-op。
     ・kill: v292Dfix781Off='1'（guard 側で live 評価。ここは guard の API を呼ぶだけ）。 */
  function g781(){ try { return window.__v292Dfix781 || null; } catch(e){ return null; } }
  function g781InFlight(id, fp){ try { var G = g781(); if (G) G.noteInFlight(id, fp); } catch(e){} }
  function g781Refine(id, fp){   try { var G = g781(); if (G) G.refineInFlight(id, fp); } catch(e){} }
  function g781Clear(id){
    try {g781()?.clearInFlight(id)}catch{}
    if(typeof UI!=='undefined'&&id===storyId()&&!pushTimer)UI.changeResult?.(sn1Marker(id)?.state==='CLEAN')
  }
  function g781Confirm(id, rev, fp){ try { var G = g781(); if (G) G.confirm(id, rev, fp); } catch(e){} }
  /* ■fix781: response handler の **同期本体が終わってから** 後片付けする。
     先に clear すると g781Confirm が inFlightSave.generation と突き合わせられず
     CLEAN 判定（裁定の CLEAN 遷移条件）が成立しなくなるため microtask へ回す。 */
  function g781Settle(id){
    var run = function(){ try { g781Clear(id); } catch(e){} try { f781cDrain(); } catch(e){} };
    try {
      if (typeof Promise === 'function' && Promise.resolve){ Promise.resolve().then(run); return; }
    } catch(e){}
    try { setTimeout(run, 0); } catch(e){ run(); }
  }
  function f781bOff(){ return lsg('v292Dfix781bOff') === '1'; }
  function f781cOff(){ return lsg('v292Dfix781cOff') === '1'; }

  function lsg(k){ try { return localStorage.getItem(k); } catch(e){ return null; } }
  function lss(k,v){ try { localStorage.setItem(k, v); return true; } catch(e){ return false; } }
  function off(){ return lsg('v292Dfix697Off') === '1'; }
  /* ★fix838: 409 分類の kill switch（fix705 と同一キー）。'1' で従来挙動へ完全復帰。 */
  function f838Off(){ return lsg('v292Dfix838Off') === '1'; }
  /* ■fix909（2026-09-28・SA-3 CANONICAL_SIDECAR_DIRTY_WITHOUT_SCHEDULE）kill:
       v292Dfix909Off=1  … V2 sidecar-only probe（commit の V1 no-op skip 補正）を停止 = ac10 と同一
       v292Dfix909bOff=1 … fix781 layer1 → commit scheduler bridge だけ停止 */
  function f909Off(){ return lsg('v292Dfix909Off') === '1'; }
  /* ■fix910（2026-09-28・SA-3 STALE_BASE_CANONICAL_OVERWRITE）kill: v292Dfix910Off=1 → ac10 と同一（fresh server を CAS base にして書く）。
     canonical save が「この端末が最後に確認した Cloud（fix781 lastConfirmed）」より Cloud が進んでいるのに気付かず、
     fresh の rev を CAS base にして上書きしていた（別端末の turn が Cloud から消え、その端末の reopen で local からも消える）。
     boot 時の fix705 resolve781 (c) TRUE DIVERGENCE と同じ規則を save 時にも適用する:
       marker が DIRTY かつ lastConfirmed.serverRev があり、fresh server rev がそれと違い、server 内容 != 送る内容
       → write 0 / Recovery Draft（server record 同梱）/ marker DIVERGED / banner（fix705 toHold と同じ 3 点）/ この document は hold。 */
  function f910Off(){ return lsg('v292Dfix910Off') === '1'; }
  /* ■fix910c（GPT #127-CK・P0 候補：何も変更していない古い端末が、新しい canonical を古い内容で上書きする）
     従来の f910Check は marker が DIRTY のときしか働かず、CLEAN だと素通し → canonicalCommit が直前の fresh getstory の
     rev／hash で CAS を送るため、「古い local で最新を上書き」になっていた（Local 模擬 hs5 idle で再現）。
     CLEAN（＝この端末には未送信の変更が無い）でも、最後に確かめた正本（lastConfirmed）・今のサーバ・今の local の 3 つで判定する：
       サーバが lastConfirmed のまま        ＋ local 変更なし → ここには来ない（収束済みで write 0）
       サーバが lastConfirmed から進んだ    ＋ local 変更なし → write 0（古い本文を書き戻さない。lastConfirmed は更新しない）
       サーバが lastConfirmed から進んだ    ＋ local 変更あり → 書込停止・DIVERGED・Draft（従来の hold と同じ）
       サーバが lastConfirmed のまま        ＋ local 変更あり → 従来どおり CAS 保存へ進む
       CLEAN で lastConfirmed が無い／不明  → 推測で PUT しない（write 0）
     kill: localStorage v292Dfix910cOff='1'（従来の DIRTY だけの判定へ戻る）。
     ■fix910c r2（GPT #127-CL：marker の有無に依存しない最終 PUT 前の鮮度チェック）
     boot で baseline marker が作られなかった document（fix896b の skip：journal 残り・in-flight・SAME_HASH 以外の判定など）では、
     local を変更すると markIntent が lastConfirmed の無い DIRTY marker を作り、従来は「新端末 bootstrap」扱いで素通し
     → 直前の fresh getstory を CAS base にして、別端末が進めた最新を上書きしていた（Local 模擬 hs5 nomarker case 2 で再現）。
     lastConfirmed が無いときは、この document が boot 時に fix705 で実測した server（rev／hash）を基準にする：
       fresh server rev == boot rev ＋ boot 時 local == boot server hash（SAME_HASH で開いた）→ 従来どおり CAS
       fresh server rev == boot rev ＋ boot 時 local != boot server hash                       → 書込停止・DIVERGED・Draft
         （GPT #127-CM：rev が動いていないことは「boot 時の local が server と同じだった」証明にならない。
           lastConfirmed なしで、boot 時点ですでに違っていた local を CAS で送らない＝fail-closed）
       fresh server rev != boot rev ＋ local == boot hash → write 0（送るものが無い）
       fresh server rev != boot rev ＋ local != boot hash → 書込停止・DIVERGED・Draft（従来の hold と同じ）
       boot の実測が無い                                   → 推測で PUT しない（write 0・local は保持）
     marker 自体が読めない（書込失敗など）ときも同じ規則。fix781 が off のときと v292Dfix910cOff='1' のときは従来どおり。 */
  function f910BootBase(id){
    try {
      var F5 = window.__v292Dfix705; var st = (F5 && typeof F5.status === 'function') ? F5.status() : null; var s5 = st && st.state;
      if (!s5) return null;
      if (String(st.storyId == null ? (s5.storyId == null ? '' : s5.storyId) : st.storyId) !== String(id)) return null;
      if (typeof s5.serverRev !== 'number') return null;
      return { rev: s5.serverRev, hash: (s5.serverHash ? String(s5.serverHash) : null), lhash: (s5.localHash ? String(s5.localHash) : null), verdict: s5.verdict || null };
    } catch(e){ return null; }
  }
  function f910NoBase(id, srvRev, localHash, m, why){
    f910.noBaseChecks++;
    var b = f910BootBase(id);
    if (!b){ f910.noBaseNoBoot++; return { noProgress: true, lcRev: null, why910c: why + '_NO_BOOT_BASE' }; }
    if (b.rev === srvRev){
      if (b.hash != null && b.lhash != null && b.lhash === b.hash){ f910.noBaseAtBoot++; return null; }
      f910.noBaseBootDiff++;
      return { lcRev: b.rev, lcFp: b.hash, gen: (m ? m.localGeneration : null), clean: false, why910c: why + '_BOOT_NOT_SAME_HASH' };
    }
    if (b.hash != null && localHash != null && String(localHash) === b.hash){
      f910.noBaseNoWrite++; return { noProgress: true, lcRev: b.rev, why910c: why + '_LOCAL_AT_BOOT' }; }
    f910.noBaseHold++;
    return { lcRev: b.rev, lcFp: b.hash, gen: (m ? m.localGeneration : null), clean: false, why910c: why + '_SERVER_AHEAD_OF_BOOT' };
  }
  function f910cOff(){ return lsg('v292Dfix910cOff') === '1'; }
  var f910 = { checks: 0, holds: 0, noLc: 0, atBase: 0, noProgress: 0, lastHold: null, lastNoProgress: null,
               cleanChecks: 0, cleanNoLc: 0, cleanAheadNoWrite: 0, cleanAheadHold: 0,
               noBaseChecks: 0, noBaseNoBoot: 0, noBaseAtBoot: 0, noBaseBootDiff: 0, noBaseNoWrite: 0, noBaseHold: 0 };
  function f910Check(id, srvRev, localHash, srvHash){
    try {
      if (f910Off()) return null;
      f910.checks++;
      var G = g781(); var m = (G && typeof G.marker === 'function') ? G.marker(id) : null;
      /* ■fix927（GPT #127-CV B）: 「このままローカルで続ける」の間は canonical へ PUT しない。
         server が利用者の判断したときの版のままなら、DIVERGED に戻さず write 0（この端末だけで続ける）。
         server がその後さらに進んでいたら、無断で同期せず、新しい競合判断（従来の hold・Draft）へ戻す。 */
      try {
        var K927 = (G && typeof G.keepLocalState === 'function') ? G.keepLocalState(id, srvRev, srvHash) : null;
        if (K927){
          if (K927.sameAsChoice){
            f910.keepPause = (f910.keepPause || 0) + 1;
            try { if (typeof G.keepLocalNotice === 'function') G.keepLocalNotice(id); } catch(eN){}
            return { noProgress: true, lcRev: K927.atServerRev, why910c: 'KEEP_LOCAL_PAUSED', keep: true };
          }
          f910.keepAdvanced = (f910.keepAdvanced || 0) + 1;
          return { lcRev: K927.atServerRev, lcFp: null, gen: (m ? m.localGeneration : null), clean: false, why910c: 'KEEP_LOCAL_SERVER_ADVANCED' };
        }
      } catch(e927){}
      if (!m){
        /* ■fix910c r2: marker が読めない＝基準が無い。fix781 off（完全従来）と kill のときだけ従来どおり素通し */
        if (f910cOff() || !G || (typeof G.off === 'function' && G.off())) return null;
        return f910NoBase(id, srvRev, localHash, null, 'NO_MARKER');
      }
      var dirty = (m.state === 'DIRTY_INTENT' || m.state === 'DIRTY_LOCAL');
      var clean = (m.state === 'CLEAN' && !f910cOff());
      if (!dirty && !clean) return null;
      if (clean) f910.cleanChecks++;
      var lc = m.lastConfirmed;
      if (!lc || typeof lc.serverRev !== 'number'){
        if (clean){ f910.cleanNoLc++; return { noProgress: true, lcRev: null, clean: true, why910c: 'CLEAN_NO_BASE' }; }
        f910.noLc++;
        if (f910cOff()) return null;                                                 /* kill: 従来どおり（新端末 bootstrap 等） */
        return f910NoBase(id, srvRev, localHash, m, 'DIRTY_NO_LC');                  /* ■fix910c r2 */
      }
      if (lc.serverRev === srvRev){ f910.atBase++; return null; }
      /* ■fix910b: local の canonical 内容が lastConfirmed そのまま（canonical 外 field の書込で DIRTY になっただけ）なら、
         送るものは無い。上書きもしないし、衝突（DIVERGED）にもしない（write 0 だけ。marker は fix898 が CLEAN に戻す）。 */
      if (lc.fingerprint != null && localHash != null && String(localHash) === String(lc.fingerprint)){
        if (clean) f910.cleanAheadNoWrite++;
        return { noProgress: true, lcRev: lc.serverRev, clean: clean };
      }
      if (clean){
        f910.cleanAheadHold++;
        /* CLEAN なのに local が lastConfirmed と違い、しかもサーバが進んでいる：どちらが正しいか決められない → 書かずに守る */
        if (lc.fingerprint == null) return { noProgress: true, lcRev: lc.serverRev, clean: true, why910c: 'CLEAN_NO_FP' };
      }
      return { lcRev: lc.serverRev, lcFp: (lc.fingerprint == null ? null : String(lc.fingerprint)), gen: m.localGeneration, clean: clean };
    } catch(e){ return null; }
  }
  /* ■fix911 v2（SA-3 S2・roster307 限定、kill v292Dfix911Off）— GPT 裁定: 弱い hash を merge の根拠にしない。
     ・base = fix781 CLEAN confirm 時に保存した base roster307 の canonical 値そのもの（m.lcRoster.v）。
     ・roster-only の証明 = 現在の local V2 projection の roster307 を base に戻した仮想 V2 の sha256 が
       lastConfirmed.fingerprint と完全一致すること。
     ・remote roster 未変更の証明 = fresh remote record の roster307 canonical 値 == base（exact）。
     ・分からない時は merge しない（どれか欠ければ not ok）。 */
  function f911Off(){ return lsg('v292Dfix911Off') === '1'; }
  var F911_SPRE = 'v292Dfix402_f911_';                 /* collectLS 除外 prefix（同期に載らない） */
  var F911_MAX = 32768;                                /* base roster の保存上限（超えたら S2 無効 = 従来 DIVERGED） */
  var f911 = { proofs: 0, proofOk: 0, proofNo: {}, stashSeen: 0, applied: 0, waits: {}, lastApply: null, lastProof: null,
               inSession: 0, reloads: 0, reloadWaits: {} };
  function rosterCanon911(sc){
    var v = (sc && typeof sc === 'object' && Object.prototype.hasOwnProperty.call(sc, 'roster307')) ? sc.roster307 : null;
    if (v == null) v = [];
    return canonicalString(v);
  }
  function baseRoster911(id){
    try { var p2 = projectionV2(id); if (!p2) return null; var v = rosterCanon911(p2.sidecar);
          return (v.length > F911_MAX) ? { tooLarge: true } : { v: v }; } catch(e){ return null; }
  }
  function f911No(why, cb){ f911.proofNo[why] = (f911.proofNo[why] || 0) + 1; f911.lastProof = { ok: false, why: why, t: Date.now() }; cb({ ok: false, why: why }); }
  /* cb({ok, why, localRosterRaw, remoteRosterV}) — 書込 0 / network 0 */
  function s2Proof911(id, remoteRec, m, cb){
    try {
      f911.proofs++;
      if (f911Off()) return f911No('OFF', cb);
      if (!m || !m.lastConfirmed) return f911No('NO_LC', cb);
      var lc = m.lastConfirmed, b = m.lcRoster;
      if (!b || typeof b.v !== 'string' || b.tooLarge) return f911No('NO_BASE', cb);
      if (b.rev !== lc.serverRev || String(b.fp) !== String(lc.fingerprint)) return f911No('BASE_NOT_AT_LC', cb);
      if (!remoteRec || typeof remoteRec !== 'object') return f911No('NO_REMOTE_RECORD', cb);
      var remoteV = rosterCanon911(remoteRec.sidecar);
      if (remoteV !== b.v) return f911No('REMOTE_ROSTER_CHANGED', cb);
      var p2 = projectionV2(id); if (!p2) return f911No('NO_LOCAL_PROJECTION', cb);
      var localV = rosterCanon911(p2.sidecar);
      if (localV === b.v) return f911No('LOCAL_ROSTER_UNCHANGED', cb);
      var baseVal = null; try { baseVal = JSON.parse(b.v); } catch(eP){ return f911No('BASE_PARSE', cb); }
      var sc2 = {}, k; for (k in p2.sidecar){ if (Object.prototype.hasOwnProperty.call(p2.sidecar, k)) sc2[k] = p2.sidecar[k]; }
      sc2.roster307 = baseVal;
      var virt = {}; for (k in p2){ if (Object.prototype.hasOwnProperty.call(p2, k)) virt[k] = p2[k]; }
      virt.sidecar = sc2;
      var vs = null; try { vs = canonicalString(virt); } catch(eS){ return f911No('VIRT_SERIALIZE', cb); }
      sha256hex(vs, function(vh){
        if (!vh) return f911No('VIRT_HASH_FAIL', cb);
        if (vh !== String(lc.fingerprint)) return f911No('LOCAL_NON_ROSTER_CHANGED', cb);
        var rk = null; try { rk = String(window.__v292DfixCC2.keysFor(String(id)).roster307); } catch(eK){ rk = null; }
        var raw = rk ? lsg(rk) : null;
        if (raw == null) return f911No('NO_LOCAL_ROSTER_RAW', cb);
        f911.proofOk++; f911.lastProof = { ok: true, t: Date.now(), lcRev: lc.serverRev };
        cb({ ok: true, localRosterRaw: raw, remoteRosterV: remoteV, localRosterV: localV });
      });
    } catch(e){ f911No('THREW', cb); }
  }
  function f911Wait(r){ f911.waits[r] = (f911.waits[r] || 0) + 1; f913LastWait = r; return false; }
  /* ■fix913（SA-4a S2_BOOT_RECONCILE_RACE）: boot S2 の roster stash がまだ書き戻されていない間は
     「RECONCILE_IN_PROGRESS」。新しい commit を始めず（lastConfirmed が先に進むと stash が永久に書き戻せなくなる）、
     書き戻しを先に試みる。書き戻せない状態が確定した（local が Cloud record から動いた・形が壊れた・lc が stash を追い越した）
     ときは止め続けない（deadlock 防止）: F913_STASH_ORPHANED を記録し stash は消さずに残す。
     kill = localStorage v292Dfix913Off='1'（従来どおり）。 */
  function f913Off(){ return lsg('v292Dfix913Off') === '1'; }
  var f913 = { commitWaits: 0, releaseApplies: 0, orphaned: 0, lastOrphan: null };
  var F913_TERMINAL = { STASH_PARSE: 1, STASH_SHAPE: 1, LOCAL_ROSTER_NOT_REMOTE: 1, LOCAL_NOT_AT_SERVER: 1, NO_ROSTER_KEY: 1, MARKER_DIVERGED: 1, MARKER_BOOTSTRAP_HOLD: 1 };
  var f913LastWait = null;
  function f913StashInProgress(id){
    try {
      if (f913Off() || f911Off() || !id) return false;
      var raw = lsg(F911_SPRE + id); if (raw == null) return false;
      var st = null; try { st = JSON.parse(raw); } catch(e1){ st = null; }
      if (!st || st.v !== 2 || String(st.storyId) !== String(id)) return false;
      var G = g781(); var m = (G && typeof G.marker === 'function') ? G.marker(id) : null;
      var lc = m && m.lastConfirmed;
      if (lc && typeof lc.serverRev === 'number' && typeof st.serverRev === 'number' && lc.serverRev > st.serverRev){ f913Orphan(id, 'LC_PASSED_STASH'); return false; }
      if (f913LastWait && F913_TERMINAL[f913LastWait]){ f913Orphan(id, f913LastWait); return false; }
      return true;
    } catch(e){ return false; }
  }
  function f913Orphan(id, why){
    if (f913.lastOrphan && f913.lastOrphan.id === String(id) && f913.lastOrphan.why === String(why)) return;
    f913.orphaned++; f913.lastOrphan = { id: String(id), why: String(why), t: Date.now() };
    try { note({ kind: 'F913_STASH_ORPHANED', id: String(id), why: String(why) }); } catch(e){}
  }
  /* boot で S2 rebase（fix705 apply + reload）が選ばれた後、local が Cloud record そのものに
     なったこと（V2 hash == lastConfirmed.fp、roster == remote）を確かめてから退避した roster だけを書き戻す。 */
  var f911ApplyBusy = false;
  function f911ApplyStash(src){
    try {
      if (f911Off() || !on() || f911ApplyBusy) return false;
      var id = storyId(); if (!id) return false;
      var raw = lsg(F911_SPRE + id); if (raw == null) return false;
      f911.stashSeen++;
      var st = null; try { st = JSON.parse(raw); } catch(e1){ return f911Wait('STASH_PARSE'); }
      if (!st || st.v !== 2 || String(st.storyId) !== String(id) || typeof st.roster !== 'string' || typeof st.remoteRosterV !== 'string') return f911Wait('STASH_SHAPE');
      try { var F5 = window.__v292Dfix705; var s5 = F5 && F5.status && F5.status().state;
            if (!s5 || s5.phase !== 'released' || s5.held !== false) return f911Wait('F705_NOT_RELEASED'); } catch(e2){ return f911Wait('F705_UNKNOWN'); }
      var G = g781(); var m = (G && typeof G.marker === 'function') ? G.marker(id) : null;
      if (!m) return f911Wait('NO_MARKER');
      if (m.state === 'DIVERGED' || m.state === 'BOOTSTRAP_HOLD') return f911Wait('MARKER_' + m.state);
      var lc = m.lastConfirmed;
      if (!lc || lc.serverRev !== st.serverRev || String(lc.fingerprint) !== String(st.serverHash)) return f911Wait('LC_NOT_AT_STASH');
      if (inFlight || f697pRead(id)) return f911Wait('BUSY');
      var p2 = projectionV2(id); if (!p2) return f911Wait('NO_LOCAL_PROJECTION');
      if (rosterCanon911(p2.sidecar) !== st.remoteRosterV) return f911Wait('LOCAL_ROSTER_NOT_REMOTE');
      f911ApplyBusy = true;
      sha256hex(canonicalString(p2), function(h){
        try {
          if (!h || h !== String(st.serverHash)){ f911ApplyBusy = false; return f911Wait('LOCAL_NOT_AT_SERVER'); }
          var rk = null; try { rk = String(window.__v292DfixCC2.keysFor(String(id)).roster307); } catch(e3){ rk = null; }
          if (!rk){ f911ApplyBusy = false; return f911Wait('NO_ROSTER_KEY'); }
          localStorage.setItem(rk, st.roster);            /* ★layer1 経由（DIRTY → bridge → 既存 markDirty） */
          try { localStorage.removeItem(F911_SPRE + id); } catch(e4){}
          f911.applied++; f911.lastApply = { id: String(id), serverRev: st.serverRev, src: src || null, t: Date.now() }; f913LastWait = null;
          note({ kind: 'F911_ROSTER_REAPPLIED', id: id, serverRev: st.serverRev, src: src || null });
          if (!pushTimer && !inFlight) markDirty();
        } catch(e5){}
        f911ApplyBusy = false;
      });
      return true;
    } catch(e){ f911ApplyBusy = false; return false; }
  }
  /* ■fix911 v2 in-session: exact 証明が成立したら PUT せず fix912（S2_RECONCILE_PENDING → idle で自動 reload → boot S2）へ渡す。
     fix912 が無い / kill / loop guard に当たった → false（呼び手は従来の fail-closed 経路を続ける）。 */
  function f911RequestInSession(id, srvRev, src){
    try { var R = window.__v292Dfix912; if (!R || typeof R.request !== 'function') return false;
          var ok = R.request(String(id), srvRev, src) === true;
          if (ok){ f911.inSession++; note({ kind: 'F911_INSESSION_S2', id: id, srvRev: srvRev, src: src }); }
          return ok; } catch(e){ return false; }
  }
  function f912Pending(id){ try { var R = window.__v292Dfix912; return !!(R && typeof R.pending === 'function' && R.pending(String(id))); } catch(e){ return false; } }
  function s2PreflightNeeded911(id){
    try {
      if (f911Off() || !on() || !id || storyId() !== String(id)) return false;
      var G = g781(); var m = (G && typeof G.marker === 'function') ? G.marker(id) : null;
      if (!m || (m.state !== 'DIRTY_INTENT' && m.state !== 'DIRTY_LOCAL')) return false;
      var lc = m.lastConfirmed, b = m.lcRoster;
      return !!(lc && typeof lc.serverRev === 'number' && b && typeof b.v === 'string' && !b.tooLarge &&
                b.rev === lc.serverRev && String(b.fp) === String(lc.fingerprint));
    } catch(e){ return false; }
  }
  /* send 前の one-shot fresh getstory（書込 0）。cb({error}|{remoteAhead:false}|{remoteAhead:true,safe,why,srvRev,srvHash,j,lcRev}) */
  function s2Preflight911(id, cb){
    try {
      if (!s2PreflightNeeded911(id)) return cb({ skip: true });
      var G = g781(); var m = G.marker(id); var lc = m.lastConfirmed;
      postSaveOnce({ op: 'getstory', id: String(id), clientCanonicalSchemaMax: 2 }, function(g, gerr){
        try {
          if (gerr || !g || g.status !== 200 || !(g.j && g.j.ok)) return cb({ error: gerr || ('HTTP_' + (g && g.status)) });
          var j = g.j; var srvRev = (typeof j.rev === 'number') ? j.rev : 0; var srvHash = String(j.serverHash || '');
          if (String(j.authority || 'shadow') !== 'canonical' || j.deleted) return cb({ error: 'NOT_CANONICAL' });
          if (srvRev === lc.serverRev) return cb({ remoteAhead: false });
          /* ■fixHK1（GPT #127-HW・BUNDLE39・kill v292DfixHK1Off='1'）: 自分の保存（fix697 commit / title CAS）が送信中、または
             この getstory の往復中に自分の保存の ACK で lastConfirmed が進んだときは「別端末が進めた」と判定しない。
             ・送信中 → 判定できないので error（呼び手 fix912 は既存の「取得失敗 → 通常送信」へ。保存時の f910Check / CAS が守る）
             ・lastConfirmed を読み直して server と同じ rev / hash → remoteAhead:false */
          if (lsg('v292DfixHK1Off') !== '1'){
            if (inFlight) return cb({ error: 'OWN_COMMIT_IN_FLIGHT' });
            var lcNow = null; try { var mNow = G.marker(id); lcNow = mNow && mNow.lastConfirmed; } catch(eN){ lcNow = null; }
            if (lcNow && typeof lcNow.serverRev === 'number' && lcNow.serverRev === srvRev &&
                lcNow.fingerprint != null && String(lcNow.fingerprint) === srvHash) return cb({ remoteAhead: false });
          }
          var m2 = G.marker(id);
          s2Proof911(id, j.record, m2, function(r){
            cb({ remoteAhead: true, safe: !!(r && r.ok), why: r && r.why, srvRev: srvRev, srvHash: srvHash, j: j, lcRev: lc.serverRev });
          });
        } catch(e2){ cb({ error: 'THREW' }); }
      });
    } catch(e){ cb({ error: 'THREW' }); }
  }
  function s2HoldNow911(id, r, why){
    try { if (!r || r.srvRev == null) return false;
          canonHold[id] = true;
          f910Hold(id, 2, r.srvRev, r.srvHash, r.j, { lcRev: r.lcRev }, why || 'preflight'); return true; } catch(e){ return false; }
  }
  function f910NoProgress(id, schema, srvRev, info, why){
    f910.noProgress++;
    f910.lastNoProgress = { id: String(id), srvRev: srvRev, lcRev: info.lcRev, why: String(why || ''), t: Date.now() };
    note({ kind: 'F910_NO_LOCAL_PROGRESS', id: id, srvRev: srvRev, lcRev: info.lcRev, why: why, schema: schema, why910c: info.why910c || null });
  }
  function f910Hold(id, schema, srvRev, srvHash, j, info, why){
    /* ■fix927: KEEP_LOCAL 中で、server が判断したときの版のままなら DIVERGED に戻さない（どの経路から呼ばれても同じ） */
    try { var G0 = g781(); var K0 = (G0 && typeof G0.keepLocalState === 'function') ? G0.keepLocalState(id, srvRev, srvHash) : null;
          if (K0 && K0.sameAsChoice){ f910.keepPause = (f910.keepPause || 0) + 1;
            note({ kind: 'F927_KEEP_LOCAL_PAUSED', id: id, srvRev: srvRev, why: why, schema: schema });
            try { if (typeof G0.keepLocalNotice === 'function') G0.keepLocalNotice(id); } catch(eN){} return; } } catch(e0){}
    f910.holds++;
    f910.lastHold = { id: String(id), srvRev: srvRev, lcRev: info.lcRev, why: String(why || ''), t: Date.now() };
    canonHold[id] = true;
    note({ kind: 'F910_REMOTE_AHEAD_HOLD', id: id, srvRev: srvRev, lcRev: info.lcRev, why: why, schema: schema, why910c: info.why910c || null });
    try {
      var G = g781();
      if (G && typeof G.transition === 'function')
        G.transition(id, 'DIVERGED', { pendingServerRev: srvRev, pendingServerHash: srvHash,
                                       reason: 'SAVE_TIME_SERVER_REV_ADVANCED', detectedAt: Date.now() });
      if (G && typeof G.draftCreate === 'function')
        G.draftCreate(id, { schema: schema, serverRev: srvRev, serverHash: srvHash, reason: 'SAVE_TIME_SERVER_REV_ADVANCED',
                            serverRecord: (j && j.record) ? j.record : null },
          function(ok, err){ if (!ok){ try { console.warn(TAG, 'fix910: Recovery Draft を作れなかった:', err); } catch(e){} } });
      if (G && typeof G.banner === 'function') G.banner(id, 'DIVERGED');
    } catch(e){}
  }
  /* ■fix924（GPT #127-CO・BUNDLE24・S-5 P1）409 の CAS 競合で local の変更を守る。
     従来：putcanonical が 409（rev-mismatch／hash-mismatch／cas-lost）→ readback 1 回 → server が自分の内容でなければ
           CANONICAL_WRITE_CONFLICT・canonHold だけ（Recovery Draft も 2 択のバナーも無く、「クラウド保存を待っています」が続く）。
     修正：その場合だけ、F910 の hold と同じ 3 点（marker DIVERGED・Recovery Draft（server record を同梱）・差分バナー）を行う。
           送信 0・自動の再送 0・server は 1 byte も変えない（readback の内容を Draft に畳むだけ）。
           CAS 以外の 409（持ち主の関所・送信停止・schema の契約など）は対象外（従来どおり）。
     kill: localStorage v292Dfix924Off='1'。 */
  function f924Off(){ return lsg('v292Dfix924Off') === '1'; }
  var F924_CAS = { 'rev-mismatch': 1, 'hash-mismatch': 1, 'cas-lost': 1 };
  var f924 = { protects: 0, skips: 0, last: null };
  var f924LastCode = null;
  function f924Protect(id, schema, j2, code){
    try {
      if (f924Off()){ f924.skips++; return false; }
      if (!F924_CAS[String(code || '')]){ f924.skips++; note({ kind: 'F924_SKIP', id: id, errorCode: code || null, schema: schema }); return false; }
      var G = g781(); if (!G) return false;
      var srvRev = (j2 && typeof j2.rev === 'number') ? j2.rev : null;
      var srvHash = String((j2 && j2.serverHash) || '');
      f924.protects++; f924.last = { id: String(id), srvRev: srvRev, code: String(code), schema: schema, t: Date.now() };
      note({ kind: 'F924_CONFLICT_PROTECTED', id: id, srvRev: srvRev, errorCode: code, schema: schema });
      if (typeof G.transition === 'function')
        G.transition(id, 'DIVERGED', { pendingServerRev: srvRev, pendingServerHash: srvHash,
                                       reason: 'SAVE_TIME_CAS_CONFLICT', detectedAt: Date.now() });
      if (typeof G.draftCreate === 'function')
        G.draftCreate(id, { schema: schema, serverRev: srvRev, serverHash: srvHash, reason: 'SAVE_TIME_CAS_CONFLICT',
                            serverRecord: (j2 && j2.record) ? j2.record : null },
          function(ok, err){ if (!ok){ try { console.warn(TAG, 'fix924: Recovery Draft を作れなかった:', err); } catch(e){} } });
      if (typeof G.banner === 'function') G.banner(id, 'DIVERGED');
      return true;
    } catch(e){ return false; }
  }
  /* ★HOLDNOTE1: canonHold に入ったが fix924 が守らなかった（CAS 以外の 409 = F924_SKIP 等）ときだけ、画面に知らせを 1 回。表示だけ・送信 0。kill: v292DfixHOLDNOTE1Off='1' */
  function holdNote1(id, code){ try { var H = (typeof window !== 'undefined') ? window.__v292DfixHOLDNOTE1 : null; if (H && typeof H.hold === 'function') H.hold('canon', id, code); } catch(eH){} }
  /* ★HOLDNOTE2: 状態のために canonHold に入ったとき（404・authority の食い違い・削除済み）、状態ごとの知らせを 1 回。表示だけ・送信 0。kill: v292DfixHOLDNOTE2Off='1' */
  function holdNote2(kind, id, code){ try { var H = (typeof window !== 'undefined') ? window.__v292DfixHOLDNOTE2 : null; if (H && typeof H.hold === 'function') H.hold(kind, id, code); } catch(eH){} }
  function f909bOff(){ return lsg('v292Dfix909bOff') === '1'; }
  var f909 = { probes: 0, v2Same: 0, notCanonical2: 0, notDirty: 0, noLc: 0, journal: 0, busy: 0, fires: 0,
               remoteAhead: 0, bridgeCalls: 0, bridgeScheduled: 0, bridgeDup: 0, bridgeInFlight: 0,
               bridgeSkip: {} };
  /* ★★fix724(RULING37 §15/§24): FLAG 2-STATE CONTRACT。
     Off==='1' → OFF / それ以外 → DEFAULT ON。これだけ。
     legacy の v292Dfix697On は '1' でも '0' でも effective state に影響させない
     （fix723 の 3 値契約は STALE_EXPLICIT_ZERO_FLAG_SUPPRESSES_DEFAULT_ON のため撤回）。
     storage migration は行わない（残っている On キーを削除しない）。 */
  function on(){ return !off(); }

  // ---- storyId（fix694 authority のみ・chr6_active_slot 不使用） ----
  function authorityKey(){
    try { var k = window.__chronicleDocumentStoryKey; return (typeof k === 'string' && k) ? k : null; } catch(e){ return null; }
  }
  function storyId(){
    var k = authorityKey();
    if (!k) return null;
    if (k === 'chr6') return 'default';
    if (k.indexOf('chr6_slot_') === 0) return k.slice(10);
    return null;
  }

  // ---- meta（表示名 name / deleted 読み取り専用。★fix707: title ではなく name） ----
  function metaEntry(id){
    try {
      var a = JSON.parse(lsg('chr6_slots_meta') || '[]');
      if (!Array.isArray(a)) return null;
      for (var i = 0; i < a.length; i++){ if (a[i] && String(a[i].id) === String(id)) return a[i]; }
    } catch(e){}
    return null;
  }

  // ---- sidecar 読み取り（BLOCKER5 の正規化） ----
  function readAiInstr(id){
    var k = (id === 'default') ? 'v292aiInstr' : ('v292aiInstr_slot_' + id);
    var v = lsg(k);
    return (v == null || v === '') ? null : String(v);
  }
  /* ★STEP3C: legacy genderMap を canonical から除外。
     genderMap_<id> / genderMap_"<id>" / chr6_v292Dfix54_genderMap_* を読まず、常に null。
     引数 id は schema 互換のため残すが未使用。 */
  function readGenderMap(id){ return null; }

  // ---- canonical projection（Worker chrCanonicalStoryString と同一規約） ----
  function stableStringify(v){
    if (v === undefined) return 'null';
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Object.prototype.toString.call(v) === '[object Array]'){
      var s = '[';
      for (var i = 0; i < v.length; i++) s += (i ? ',' : '') + stableStringify(v[i]);
      return s + ']';
    }
    var ks = []; for (var k in v){ if (Object.prototype.hasOwnProperty.call(v, k)) ks.push(k); }
    ks.sort();
    var out = '';
    for (var j = 0; j < ks.length; j++){
      var kk = ks[j];
      if (v[kk] === undefined) continue;
      out += (out ? ',' : '') + JSON.stringify(kk) + ':' + stableStringify(v[kk]);
    }
    return '{' + out + '}';
  }
  function snippetOf(body){
    try {
      var t = body && body.turns;
      if (!t || !t.length) return '';
      var last = t[t.length - 1] || {};
      var txt = String(last.narrative || last.text || last.n || '');
      return txt.slice(0, 200);
    } catch(e){ return ''; }
  }
  /* ★★fix708(STEP3F): 任意 story の **read-only** projection を出せるようにする。
     なぜ必要か: 削除トランザクションは「まだ live のうちに」canonical hash を確定させる必要がある
     （墓標を立てた後に projection を作り直すのは禁止＝別物の hash になる）。
     独自 serializer を作ると contract が二重化するので、**必ずこの owner の実装を通す**。
     ★ここは読むだけ。書込・通信・commit・marker 更新を一切しない。
     ★deleted:true の meta を持つ story は従来どおり null（live のみ）＝ null 保護は壊さない。 */
  function keyOf(id){ return (String(id) === 'default') ? 'chr6' : ('chr6_slot_' + String(id)); }
  /* ★★fix719(STEP4E): CANONICAL CFG OWNERSHIP — story canonical に入る cfg の ALLOWLIST。
     ・secret-capable（key/naiKey/orKey/pollKey）・provider runtime（provider/orModel/model）・
       UI/device 設定（debug/showInner/simpleMode/aiAvatar/artStyle）・未知 field は **既定で除外**。
     ・Worker v34 の chrCanonicalStoryCfg と同一規約（別 serializer 禁止）。
     ・local body.cfg は一切書き換えない（projection 時にのみ濾過する read-only sanitize）。 */
  /* ==================================================================
     ★★v292Dfix871 SCENARIO_PROVENANCE_V1 — body.origin を canonical projection に載せる。
     ------------------------------------------------------------------
     ★載せてよいのは「server が origin を canonical 契約として受け取る build のとき」だけ。
       v41.4 以前の worker は body.origin を **黙って落とす**ので、client が先に載せると
       server record と local projection が食い違い、**parity 不一致で HOLD**（cloud 保存が
       止まる）。worker v42 は getstory / listshadow の envelope に originSupported:true を
       足したので、それを受け取るまでは **載せない**（fail-closed）。
     ★flag は postSaveOnce が **getstory / listshadow の応答を受けた瞬間だけ**更新する。
       ・true を受けた → true
       ・key が無い応答（= v41.4 / kill switch ON）→ false へ戻す（stale な true を残さない）
       ・他の op（putstory 等）の応答では **触らない**（marker を載せない契約なので）
     ★whitelist は worker v42 chrCanonicalStoryOrigin と同一。別実装を増やさない・緩めない。
     kill: v292Dfix871Off='1' → 常に載せない（worker が v42 でも sp6 と同じ projection）。
     ================================================================== */
  var F871_ID_RE = /^[A-Za-z0-9_-]+$/;
  var f871WorkerOrigin = false;                 /* 既定 false = 未確認は「非対応」と読む */
  var f871Learned = false;                      /* ★fixORGF: この document で成功 envelope を 1 度でも見たか（診断・fix750 用） */
  function f871Off(){ try { return lsg('v292Dfix871Off') === '1'; } catch(e){ return false; } }
  function f871Supported(){ return f871WorkerOrigin === true && !f871Off(); }
  function f871NoteEnvelope(op, j, status){
    if (op !== 'getstory' && op !== 'listshadow') return;      /* marker を載せる op だけ */
    /* ★fixORGF（GPT #125-Q 限定調査）: not-found / error の envelope（Worker の bad() = 404 等）は どの build でも
       originSupported を持たない = capability について何も言っていない。それで false へ戻すと、新規物語で
       listshadow(true) → getstory 404(false) → 初回 shadow write は origin 抜き → readback getstory 200(true) → promote の
       local projection は origin 入り = HASH_MISMATCH になる。成功応答（HTTP 200）だけで flag を更新する。
       kill: v292DfixOrgfOff='1' → 従来どおり全応答で更新。 */
    var orgfOff = false; try { orgfOff = lsg('v292DfixOrgfOff') === '1'; } catch(eF){}
    if (!orgfOff && status !== 200) return;
    f871WorkerOrigin = !!(j && j.originSupported === true);
    if (status === 200) f871Learned = true;
  }
  function f871Origin(raw){
    if (!f871Supported()) return null;
    if (!raw || typeof raw !== 'object' || Object.prototype.toString.call(raw) === '[object Array]') return null;
    var id = raw.scenarioId;
    if (typeof id !== 'string' || id.length < 1 || id.length > 64) return null;
    if (!F871_ID_RE.test(id)) return null;
    var rv = raw.scenarioRev;
    if (typeof rv !== 'number' || !isFinite(rv) || Math.floor(rv) !== rv) return null;
    if (rv < 0 || rv > 2147483647) return null;
    return { scenarioId: id, scenarioRev: rv };
  }
  var CANONICAL_CFG_ALLOW = ['authorNote','bannedPhrases','creepyMode','dialogueLevel',
    'dramaLevel','engineMode','genrePresets','outLen','reactionLevel','toneKey',
    'artPreset'];   /* ★FG-3 (GPT #127-FR): 物語ごとの画風。Worker CHR_CANONICAL_CFG_ALLOW・fix705 / fix743 の HY_CFG_ALLOW と同じ版・同じ 11 本 */
  function canonicalStoryCfg(raw){
    if (raw == null || typeof raw !== 'object' || Object.prototype.toString.call(raw) === '[object Array]') return null;
    var out = {};
    for (var i = 0; i < CANONICAL_CFG_ALLOW.length; i++){
      var k = CANONICAL_CFG_ALLOW[i];
      if (raw[k] !== undefined) out[k] = raw[k];
    }
    return out;
  }
  function projectFrom(id, key){
    if (!id || !key) return null;
    var bodyRaw = lsg(key);
    if (bodyRaw == null) return null;
    var d = null;
    try { d = JSON.parse(bodyRaw); } catch(e){ return null; }
    if (!d || typeof d !== 'object' || Object.prototype.toString.call(d) === '[object Array]') return null;
    if(d.turns?.cloudTurns===1)return null;
    var me = (id === 'default') ? null : metaEntry(id);
    if (me && me.deleted === true) return null;             // ★STEP2 は live のみ
    var turns = (d.turns && Object.prototype.toString.call(d.turns) === '[object Array]') ? d.turns : [];
    var body = { cfg: canonicalStoryCfg(d.cfg === undefined ? null : d.cfg), cast: (d.cast === undefined ? null : d.cast),
                 scene: (d.scene === undefined ? null : d.scene), turns: turns,
                 mode: (d.mode === undefined ? null : d.mode) };
    /* ★fix871: server が origin 対応を名乗っているときだけ載せる。載せないときは key ごと作らない
       （= sp6 以前と byte 同一の projection）。worker v42 も同じ条件で同じ 2 key だけを残す。 */
    var f871o = f871Origin(d.origin);
    if (f871o) body.origin = f871o;
    /* ★av2(GPT 904 D1): local cast.av2 sidecar → canonical body.assetSchema / body.bindings（無ければ同一 object） */
    body = av2Push(body, id);
    if (!body) return null;                                   // fail-closed: never project a half-mapped schema-2 body
    return {
      schema: 1,
      id: String(id),
      /* ★★fix707(CANONICAL_TITLE_SOURCE_CONTRACT)
         正式 contract: SERVER StoryRecord.title  <->  LOCAL chr6_slots_meta[].name
         ・live entry の表示名 field は **name**（title は fix579 の tombstone 専用 field で、
           tombstone は上の me.deleted 判定で既に null 返ししているため到達不能だった）。
         ・したがって me.title を読む旧実装では title が常に '' になっていた。
         ・default story は現行の 'default' 特例を**変更しない**（既存挙動維持）。 */
      title: (id === 'default') ? 'default' : ((me && me.name != null) ? String(me.name) : ''),
      deleted: false,
      body: body,
      sidecar: { aiInstr: readAiInstr(id), genderMap: readGenderMap(id) },
      turnCount: turns.length,
      snippet: snippetOf(body)
    };
  }
  function av2Push(b, id){
    var M = null; try { M = window.__v292Dav2Map || null; } catch(e){ M = null; }
    if (!M || typeof M.push !== 'function') return (b && b.cast && typeof b.cast === 'object' && b.cast.av2 !== undefined) ? null : b;
    try { return M.push(b, id); } catch(e){ return null; }
  }
  /* ★av2(GPT 904 D2): schema-2 で id の無い entry があれば通常の canonical push を HOLD（dirty は保持）。 */
  function av2Hold(id, content){
    try { var M = window.__v292Dav2Map; return !!(M && typeof M.holdCanonical === 'function' && M.holdCanonical(id, content)); }
    catch(e){ return false; }
  }
  function projection(){
    var id = storyId();
    if (!id) return null;
    return projectFrom(id, authorityKey());          /* ★従来と完全に同じ経路 */
  }
  /* ★fix708: document authority に依存しない read-only projection。 */
  function projectionOf(id){
    var s = (id == null) ? '' : String(id);
    if (!s) return null;
    return projectFrom(s, keyOf(s));
  }
  function canonicalString(content){ return stableStringify(content); }
  /* ★★fix755(裁定 BLOCKER#12 / OPTION_B_MINIMAL_RUNTIME_PATH):
     schema2 の **server-parity content**（Worker chrCanonicalStoryContentV2 と同一形）を
     client 側で 1 箇所だけ合成する。
       ・record 本体は fix743.buildSchema2Record（既存 schema2 builder）をそのまま使う。
         新しい 13-key mapping をここに作らない。
       ・derived field（id / turnCount / snippet）は Worker と同じ導出:
         turnCount = body.turns.length / snippet = snippetOf(body)（V1 と同一実装を共有）。
       ・serializer は既存 canonicalString（stableStringify）のみ。duplicate 実装 0。
     read-only（storage write 0 / 通信 0 / commit 0）。 */
  function projectionV2(id){ return projectionV2From(id, lsg); }
  /* ★BKLESS1B（GPT #127-ZQ）: 同じ導出を、読む口（nativeGet）だけ差し替えて使う（端末の古い控えを chr6_slot_<id> として読ませ、その版の V2 hash を端末の中だけで出す）。
     projectionV2(id) は projectionV2From(id, lsg) と同じ＝今までと 1 バイトも変わらない。読むだけ（書かない・送らない）。 */
  function projectionV2From(id, nativeGet){
    var sid = (id == null) ? '' : String(id);
    if (!sid || typeof nativeGet !== 'function') return null;
    var C = null;
    try { C = window.__v292DfixCC2 || null; } catch(e){ return null; }
    if (!C || typeof C.buildSchema2Record !== 'function') return null;
    if(homeDocument()){
      const v=nativeGet(keyOf(sid))
      if(v?.includes('"cloudTurns":1')&&JSON.parse(v)?.turns?.cloudTurns===1)return null
    }
    var built;
    try { built = C.buildSchema2Record({ nativeGet: nativeGet }, sid); }
    catch(e){ return null; }
    if (!built || built.hold || !built.record || built.record.schema !== 2) return null;
    var r = built.record;
    var turns = (r.body && Object.prototype.toString.call(r.body.turns) === '[object Array]') ? r.body.turns : [];
    return { schema: 2, id: sid,
             title: (r.title == null) ? '' : String(r.title),
             deleted: r.deleted === true,
             body: r.body, sidecar: r.sidecar,
             turnCount: turns.length, snippet: snippetOf(r.body) };
  }
  function contentHashV2(id, cb){
    var c = projectionV2(id);
    if (!c) return cb(null, 'NO_V2_PROJECTION');
    sha256hex(canonicalString(c), function(h){ cb(h || null, h ? null : 'HASH_FAILED'); });
  }
  function sha256hex(str, cb){
    try {
      var enc = new TextEncoder().encode(String(str));
      crypto.subtle.digest('SHA-256', enc).then(function(buf){
        var a = new Uint8Array(buf), h = '';
        for (var i = 0; i < a.length; i++){ var x = a[i].toString(16); h += (x.length < 2 ? '0' : '') + x; }
        cb(h);
      })['catch'](function(){ cb(null); });
    } catch(e){ cb(null); }
  }

  // ---- 通信（fix402 と独立・fire-and-forget） ----
  function proxyUrl(){
    try {
      var u = (lsg('v292ProxyUrl') || '').replace(/\s+/g,'');
      if (u) return u.replace(/\/+$/, '');
      if (window.__v292Dfix247bapi && window.__v292Dfix247bapi.DEFAULT_PROXY_URL) return window.__v292Dfix247bapi.DEFAULT_PROXY_URL;
    } catch(e){}
    return 'https://novel-proxy.sansan2103.workers.dev';
  }
  /* ★★fix709(STEP3F canary で発見・HOME_SHADOW_TRANSPORT_AUTH_MISSING / GPT裁定 = APPROVED with 1 cut):
     window.__chronicleGoogleId を定義しているのは fix328 だが、**fix328 は index.html にしか script tag が無い**。
     home.html は fix663 が独自に Google ログインを持ち、**同じ保存キー v292GoogleToken・同じ形式**で保存し、
     認証ヘッダ相当は毎回 localStorage を読む方式になっている。
     そのため fix697 の authHeaders は HOME で常に空になり、shadowRequest が NOT_LOGGED_IN で止まっていた
     （＝削除の実入口である HOME で、fix708 のサーバ削除段が一度も到達できない）。

     ★裁定で確定した契約（ここを広げてはいけない）:
       A. window.__chronicleGoogleId が **function として存在する** ページ（index.html）
          ・helper が credential を返す      → 従来どおり認証
          ・helper が空 / null を返す        → 認証なし。**localStorage fallback しない**
          ・helper が throw する             → fail closed。**localStorage fallback しない**
          ＝ index の認証挙動を fix708 以前から 1 ミリも変えない。
       B. window.__chronicleGoogleId が **存在しない** ページ（home.html）だけ
          ・localStorage v292GoogleToken を **read-only fallback** として使ってよい。
     ★token 検証は fix328 / fix601 / fix663 と同一契約: exp は**秒** / 30 秒の余裕 / 期限切れは使わない /
       JSON schema を拡張しない / 新しい storage key を作らない / 書込をしない。 */
  function googleTokenFromLS(){
    try {
      var j = JSON.parse(lsg('v292GoogleToken') || 'null');
      if (j && j.token && j.exp && (j.exp * 1000) > (Date.now() + 30000)) return String(j.token);
    } catch(e){}
    return '';
  }
  function authHeaders(payload){
    var h = { 'Content-Type': 'application/json' };
    var g = '';
    if (typeof window.__chronicleGoogleId === 'function'){
      /* ★A: helper があるページでは helper だけ。空でも throw でも fallback しない（fail closed）。 */
      try { g = window.__chronicleGoogleId() || ''; } catch(e){ g = ''; }
    } else {
      /* ★B: helper 自体が無いページ（home.html）だけ read-only fallback。 */
      g = googleTokenFromLS();
    }
    if (g) h['x-google-id'] = g;
    try { var p = (lsg('v292ProxyPass') || '').replace(/^\s+|\s+$/g,''); if (p) h['x-chronicle-pass'] = p; } catch(e){}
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

  // ---- rev 管理（★DOCUMENT-SCOPED: shared map は boot cache のみ） ----
  function revMap(){
    try { var m = JSON.parse(lsg(MARKER_KEY) || '{}'); return (m && typeof m === 'object') ? m : {}; }
    catch(e){ return {}; }
  }
  /* ★★fix733(RULING83 §15-§16 / §40 / §55-§59 ・ RULING88 §5-§7 ・ RULING89) — DOCUMENT REV AUTHORITY
     ■旧実装の欠陥（型エラー）
       docBaseRev = +revMap()[id] || 0
       は **UNKNOWN（cache に entry が無い）と KNOWN_REV_0（server に row が無い）を同一視**していた。
       server row が実在するのに cache が無い document は baseRev 0 で putstory し、
       409 SHADOW_CONFLICT（advance 0 / retry 0）へ落ちて **永久に同期できない**。
     ■3 状態
       UNKNOWN … authority 未確定。**rev 0 として送らない**（write 0 / commit intent は保持）
       KNOWN_0 … authoritative NOT_FOUND を確認したときだけ（server 不在の新規 story）
       KNOWN_N … fresh authoritative read の rev、または自 document の成功 CAS 結果
       v292Dfix402_storyRevs は **hint / cache であって write authority ではない**（RULING83 §40）。
     ■AUTHORITY EPOCH（RULING89 §12-§15）
       fix705 の docAuthority() は **document あたり one-shot**。side-port 等で server rev が進んだ後に
       同じ snapshot を再採用すると STALE_ONE_SHOT_AUTHORITY_RECONSUMPTION になる。
       そこで epoch を持ち、**epoch 0 でだけ fix705 snapshot を bootstrap authority として採用**する。
       invalidate すると epoch++ され、以後その snapshot は二度と authority にならない。
       epoch>0 で write 需要が出たときだけ **lazy authoritative getstory** を 1 epoch 1 回だけ行う。
     ■fix705 の safety switch は迂回しない（RULING89 §9-§10）
       OFF（docAuthority() が null）/ unsafe / STOP は lazy GET でも回復させない。write 0 を維持する。 */
  /* ★fix733 */
  var REV_UNKNOWN = 'UNKNOWN', REV_KNOWN = 'KNOWN';
  var docRevState = REV_UNKNOWN;     // 'UNKNOWN' | 'KNOWN'
  var docBaseRev = null;             // KNOWN のときだけ数値。UNKNOWN では null（0 へ落とさない）
  var docRevSource = null;           // どの証拠で KNOWN / なぜ UNKNOWN か
  var docRevId = null;
  var docBaseRevInit = false;        // 互換: status().docRevInit
  /* ★fix733 */
  var authorityEpoch = 0;            // ★invalidate のたびに ++
  var refreshInFlightEpoch = -1;     // ★1 epoch につき最大 1 in-flight GET
  var initialLocalHash = null;       // document bind 時の local canonical hash（read-only capture）
  var initialLocalHashAt = null;
  /* ★fix733 */
  var lineageBaseHash = null;        // 「この local が base にしている server content」の証明済み hash
  var pendingIntent = false;         // ★AUTHORITY_PENDING の commit intent（poll budget 切れでも捨てない）
  /* ★fix733(RULING90) ROUTE COHERENCE
     rev だけでなく **authority 種別**も coherent でなければ送ってはいけない。
     TYPE A（authority / lifecycle を変える side-port）が current document へ attempt されたら
     以後この document では body write 0 にし、reload で fix705 に再分類させる。 */
  var authorityReloadRequired = false;
  var bootstrapAuthority = null;     // epoch0 で確定した authority class（'shadow' | 'canonical' | null=absent）
  var bootstrapPresent = null;       // epoch0 で server row が在ったか
  /* ★fix733 */
  var revStats = { knownFromAbsent: 0, knownFromPresent: 0, unknownBlocks: 0, divergenceBlocks: 0,
                   pendingRechecks: 0, invalidations: 0, lazyReads: 0, staleRefreshDiscarded: 0,
                   pendingUnresolved: 0 };

  /* ★fix733 */
  function setDocRevKnown(id, rev, source){
    docRevState = REV_KNOWN; docBaseRev = (+rev || 0); docRevId = String(id);
    docRevSource = source; docBaseRevInit = true; recheckTries = 0;
    /* cache は「次回 boot のための hint」として更新するだけ。write authority には使わない。 */
    try { var m = revMap(); m[String(id)] = docBaseRev; lss(MARKER_KEY, JSON.stringify(m)); } catch(e){}
  }
  /* ★fix733 */
  function setDocRevUnknown(reason){
    docRevState = REV_UNKNOWN; docBaseRev = null; docRevSource = reason || null;
  }
  /* side-port / 409 で server rev が進んだ（または base が古いと確定した）とき。
     **current document への操作のときだけ**無効化する。非 current story は current authority を変えない。
     無効化は必ず UNKNOWN へ落とすだけで、rev を進めることは決してしない（fail-closed）。 */
  /* ★fix733 */
  function invalidateDocRevAuthority(reason, id, typeA){
    var cur = storyId();
    if (!cur) return false;
    if (id != null && String(id) !== String(cur)) return false;
    if (typeA === true){
      /* ★★fix733(RULING90 §13): authority / lifecycle を変え得る side-port。
         rev を取り直しても route（shadow / canonical / deleted）が変わっている可能性があるので
         **lazy refresh で復活させない**。reload して fix705 に再分類させる。 */
      authorityReloadRequired = true;
      try { note({ kind: 'AUTHORITY_RELOAD_REQUIRED', id: cur, reason: String(reason || 'type-a') }); } catch(e){}
    }
    authorityEpoch++;                       /* ★stale snapshot の再消費を構造的に禁止 */
    setDocRevUnknown('INVALIDATED:' + (reason || 'side-port'));
    lineageBaseHash = null;
    revStats.invalidations++;
    try { note({ kind: 'DOC_REV_AUTHORITY_INVALIDATED', id: cur, reason: String(reason || 'side-port'),
                 epoch: authorityEpoch }); } catch(e){}
    return true;
  }
  /* 互換: boot 時の一括初期化は行わない（UNKNOWN のまま始める）。 */
  function advanceDocRev(id, rev){
    // ★この document 自身の 200 normal / 200 noop / SEED_EQUIVALENT からのみ呼ばれる
    setDocRevKnown(id, rev, 'COMMIT_OK');
  }

  /* ---- lineage gate（RULING83 §55-§59 / RULING89 §21・§23） ----
     CASE A  server absent                      → KNOWN_REV_0
     CASE B  server hash == 現在の local         → KNOWN_N（送るものが無い / seed 相当）
     CASE B' server hash == bind 時 local        → KNOWN_N（local は server current の子孫）
     CASE B'' server hash == 証明済み lineage    → KNOWN_N
     CASE C  上記いずれでもない                   → BOOTSTRAP_CONTENT_DIVERGENCE / write 0
     **fresh read 成功 ≠ 自動送信。必ずこのゲートを通す。** */
  /* ★fix733 */
  function adoptAuthority(id, present, deleted, rev, hash, localHash, source, authorityClass){
    if (authorityEpoch === 0){                     /* ★fix733: bootstrap の route を記録して以後の比較基準にする */
      bootstrapPresent = (present === true);
      bootstrapAuthority = (present === true) ? String(authorityClass || '') : null;
    }
    if (present === false){
      revStats.knownFromAbsent++;
      setDocRevKnown(id, 0, source + ':SERVER_ABSENT');
      try { note({ kind: 'DOC_REV_KNOWN_0_SERVER_ABSENT', id: id, source: source }); } catch(e){}
      return true;
    }
    if (deleted === true){ setDocRevUnknown('SERVER_DELETED'); return false; }
    if (typeof rev !== 'number'){ setDocRevUnknown('NO_SERVER_REV'); return false; }
    var sh = hash || null;
    if (!sh){ setDocRevUnknown('NO_SERVER_HASH'); return false; }
    if (sh === localHash || (initialLocalHash && sh === initialLocalHash)
                         || (lineageBaseHash && sh === lineageBaseHash)){
      revStats.knownFromPresent++;
      setDocRevKnown(id, rev, source + ':SERVER_PRESENT');
      if (!lineageBaseHash) lineageBaseHash = sh;
      try { note({ kind: 'DOC_REV_KNOWN_N', id: id, rev: rev, source: source }); } catch(e){}
      return true;
    }
    revStats.divergenceBlocks++;
    setDocRevUnknown('BOOTSTRAP_CONTENT_DIVERGENCE');
    try { note({ kind: 'BOOTSTRAP_CONTENT_DIVERGENCE', id: id, serverRev: rev, serverHash: sh,
                 localHash: localHash, initialLocalHash: initialLocalHash, source: source }); } catch(e){}
    return false;
  }

  /* fix705 の公開 contract のみを読む。内部 state は解釈しない。追加 network 0。 */
  /* ★fix733 */
  function fresh705(id){
    var F5 = null;
    try { F5 = window.__v292Dfix705; } catch(e){ F5 = null; }
    if (!F5 || typeof F5.docAuthority !== 'function') return { err: 'NO_FIX705_MODULE' };
    var a5 = null;
    try { a5 = F5.docAuthority(); } catch(e){ return { err: 'FIX705_THREW' }; }
    if (a5 === null) return { err: 'AUTHORITY_DISABLED' };        /* OFF / STORY_ID 無し */
    if (!a5 || String(a5.id) !== String(id)) return { err: 'AUTHORITY_ID_MISMATCH' };
    if (a5.unsafe === true) return { err: 'AUTHORITY_UNSAFE' };   /* STOP / 分類失敗は迂回しない */
    return { a5: a5 };
  }

  /* ---- post-bootstrap lazy authoritative refresh（RULING89 §7-§8・§11-§15・§19） ----
     ・fix705 を置き換えない。epoch 0 の bootstrap は必ず fix705 が担う。
     ・epoch>0（= 一度 safe な authority を得た後に invalidate された document）でだけ使う。
     ・1 epoch につき最大 1 in-flight。開始時の epoch を保持し、応答時に epoch が変わっていたら破棄。 */
  /* ★fix733 */
  function startLazyRefresh(id){
    if (refreshInFlightEpoch === authorityEpoch) return;      /* GET storm を作らない */
    refreshInFlightEpoch = authorityEpoch;
    var myEpoch = authorityEpoch;
    revStats.lazyReads++;
    try { note({ kind: 'LAZY_AUTHORITY_REFRESH_START', id: id, epoch: myEpoch }); } catch(e){}
    /* ★★fix697p(P2 / GPT 裁定 3C-2 §4・REVISE でも ADOPT 維持): この getstory は schema2
       canonical document に対しても走るのに capability を宣言していなかった。Worker v39/v40 の
       OLD CLIENT READ GATE は stored blob が schema2 のとき clientCanonicalSchemaMax >= 2 を
       宣言しない client へ 409 CLIENT_SCHEMA_TOO_OLD を返すため、下の :510 相当が
       LAZY_REFRESH_HTTP_409 になり **epoch>0 の lazy authority 復帰が schema2 では構造的に
       成功しない**（live 実測）。
       ・capability は caller から受け取らず内部で 2 固定（fix751 getStoryV2Once と同じ規約）。
       ・request 数 / retry / 応答検証は 1 つも変えない（増える field はこの 1 個だけ）。
       ・kill（v292Dfix697pOff='1' / 本体 OFF）のとき body は base と **byte 同一**。
       ・memoryV1 sidecar は read 側で strip しない（応答をそのまま検証するだけ）。 */
    var f697pLazyBody = { op: 'getstory', id: id };
    if (f697pEnabled()) f697pLazyBody.clientCanonicalSchemaMax = 2;
    postSaveOnce(f697pLazyBody, function(r, err){
      if (myEpoch !== authorityEpoch){                        /* ★stale response は破棄 */
        revStats.staleRefreshDiscarded++;
        try { note({ kind: 'LAZY_AUTHORITY_REFRESH_DISCARDED', id: id, epoch: myEpoch,
                     currentEpoch: authorityEpoch }); } catch(e){}
        return;
      }
      refreshInFlightEpoch = -1;
      if (err || !r){ setDocRevUnknown('LAZY_REFRESH_FAILED'); return; }
      /* ★★fix733(RULING90 §16-§18) — lazy GET response validation。
         fix705 を再実装はしない。Stage B の refresh に必要な最小条件だけを課す:
           response OK / expected story id / recognized authority / not deleted /
           numeric rev / full hash / TYPE R では bootstrap と同じ authority class。
         いずれか欠けたら fresh base 不成立 = write 0。deleted / tombstone は絶対に KNOWN_0 にしない。 */
      var j = r.j || {};
      if (r.status === 404){
        /* server row が消えている。bootstrap で present だった document を KNOWN_0 へ戻すのは
           story resurrection になるので禁止（RULING90 §16）。 */
        if (bootstrapPresent === false){
          try { adoptAuthority(id, false, false, null, null, null, 'LAZY_REFRESH', null); } catch(e){}
          setDocRevUnknown('LAZY_REFRESH_ABSENT_NEEDS_LOCAL_HASH');
        }
        authorityReloadRequired = true;
        setDocRevUnknown('LAZY_REFRESH_SERVER_GONE');
        try { note({ kind: 'AUTHORITY_RELOAD_REQUIRED', id: id, reason: 'lazy-refresh-404' }); } catch(e){}
        return;
      }
      if (r.status !== 200 || !j.ok){ setDocRevUnknown('LAZY_REFRESH_HTTP_' + r.status); return; }
      if (String(j.id != null ? j.id : id) !== String(id)){ setDocRevUnknown('LAZY_REFRESH_ID_MISMATCH'); return; }
      if (j.deleted === true){
        authorityReloadRequired = true;
        setDocRevUnknown('LAZY_REFRESH_TOMBSTONE');
        try { note({ kind: 'AUTHORITY_RELOAD_REQUIRED', id: id, reason: 'lazy-refresh-tombstone' }); } catch(e){}
        return;                                                  /* resurrection 禁止 */
      }
      if (typeof j.rev !== 'number'){ setDocRevUnknown('LAZY_REFRESH_NO_REV'); return; }
      if (!j.serverHash){ setDocRevUnknown('LAZY_REFRESH_NO_HASH'); return; }
      var freshAuth = String(j.authority || 'shadow');
      if (freshAuth !== 'shadow' && freshAuth !== 'canonical'){
        setDocRevUnknown('LAZY_REFRESH_UNKNOWN_AUTHORITY'); return;
      }
      if (bootstrapAuthority != null && freshAuth !== bootstrapAuthority){
        /* ★rev / hash が正しくても route が違えば送らない（RULING90 §15）。 */
        authorityReloadRequired = true;
        setDocRevUnknown('AUTHORITY_ROUTE_CHANGED');
        try { note({ kind: 'AUTHORITY_RELOAD_REQUIRED', id: id, reason: 'authority-route-changed',
                     bootstrap: bootstrapAuthority, fresh: freshAuth }); } catch(e){}
        return;
      }
      var c = null;
      try { c = projection(); } catch(e){ c = null; }
      if (!c){ setDocRevUnknown('LAZY_REFRESH_NO_PROJECTION'); return; }
      sha256hex(canonicalString(c), function(lh){
        if (myEpoch !== authorityEpoch){ revStats.staleRefreshDiscarded++; return; }
        if (!lh){ setDocRevUnknown('LAZY_REFRESH_HASH_FAILED'); return; }
        var okAdopt = adoptAuthority(id, true, false, j.rev, j.serverHash, lh, 'LAZY_REFRESH', freshAuth);
        /* refresh 成功後も pending intent があるときだけ commit を再評価する。 */
        if (okAdopt && pendingIntent){ try { commit('lazy-refresh'); } catch(e){} }
      });
    });
  }

  /* ★fix733 */
  function resolveDocRev(id, localHash){
    if (docRevState === REV_KNOWN && String(docRevId) === String(id)) return true;
    if (authorityReloadRequired){                 /* ★fix733(RULING90): reload するまで body write 0 */
      setDocRevUnknown('AUTHORITY_RELOAD_REQUIRED'); return false;
    }
    var f = fresh705(id);
    if (f.err){ setDocRevUnknown(f.err); return false; }       /* OFF / unsafe / 不在は迂回しない */
    var a5 = f.a5;
    if (a5.fresh !== true){ setDocRevUnknown('AUTHORITY_PENDING'); return false; }
    if (authorityEpoch === 0){                                  /* epoch0 = bootstrap */
      return adoptAuthority(id, a5.present, a5.deleted, a5.rev, a5.hash, localHash,
                            'FIX705_BOOTSTRAP', a5.authority);
    }
    /* ★epoch>0: fix705 の one-shot snapshot は既に stale。二度と authority にしない。 */
    startLazyRefresh(id);
    setDocRevUnknown('AWAITING_LAZY_REFRESH');
    return false;
  }

  /* ---- AUTHORITY_PENDING: commit intent を落とさない（RULING89 §22） ----
     network retry ではなく local authority の再評価。poll budget が尽きても intent は残し、
     新しい authority event（invalidate / refresh 完了）や次の markDirty で再 arm できるようにする。 */
  /* ★fix733 */
  var recheckTimer = null, recheckTries = 0;
  var RECHECK_MS = 3000, RECHECK_MAX = 20;
  /* ★fix733 */
  function scheduleAuthorityRecheck(){
    if (recheckTimer) return;
    if (recheckTries >= RECHECK_MAX){
      if (pendingIntent){
        revStats.pendingUnresolved++;
        try { note({ kind: 'PENDING_UNRESOLVED', id: storyId(), tries: recheckTries }); } catch(e){}
      }
      return;                                   /* intent は残したまま poll だけ止める */
    }
    try {
      recheckTimer = setTimeout(function(){
        recheckTimer = null; recheckTries++; revStats.pendingRechecks++;
        try { if (on()) commit('authority-pending-recheck'); } catch(e){}
      }, RECHECK_MS);
    } catch(e){}
  }

  /* ---- document bind 時の local canonical hash を read-only capture ----
     lineage gate の base。projection() が使えるようになった最初の周回で 1 回だけ。書込 0 / 通信 0。
     取得できなくても UNKNOWN 側へ倒れるだけで、誤って送信することはない。 */
  /* ★fix733 */
  var initHashTries = 0;
  /* ★fix733 */
  function captureInitialLocalHash(){
    if (initialLocalHash) return;
    initHashTries++;
    var c = null;
    try { c = projection(); } catch(e){ c = null; }
    if (!c){ if (initHashTries < 120){ try { setTimeout(captureInitialLocalHash, 250); } catch(e){} } return; }
    try {
      sha256hex(canonicalString(c), function(h){
        if (!h){ if (initHashTries < 120){ try { setTimeout(captureInitialLocalHash, 250); } catch(e){} } return; }
        initialLocalHash = h; initialLocalHashAt = Date.now();
      });
    } catch(e){}
  }

  // ---- 記録（メモリのみ・永続キー追加なし） ----
  var stats = { commits: 0, ok: 0, noop: 0, parityPass: 0, parityFail: 0,
                seedEquivalent: 0, shadowConflict: 0, netFail: 0, skipped: 0 };
  var LEDGER = [], LEDGER_CAP = 50;
  function note(row){ row.t = Date.now(); LEDGER.push(row); while (LEDGER.length > LEDGER_CAP) LEDGER.shift();
    try { f928OnNote(row); } catch(e928){}   /* ■fix928: 通信失敗／成功／競合を見て、限られた再試行を予約・解除する */
  }
  /* ★STEP3C SUCCESS LEDGER（裁定: canary observability 目的のみ）
     in-memory only / 永続化しない / localStorage に書かない / network 追加なし /
     canonical payload に混ぜない / 本文・aiInstr 実内容は記録しない（hash と長さのみ）。 */
  /* replayed は Worker の idemReserve が replay 応答へ付ける authoritative flag（j.replayed）。
     client 側で推測しない。 */

  // =====================================================================
  // ★★fix718(STEP4B): CANONICAL NORMAL SAVE ROUTING — document authority で write path を分離
  //   契約（GPT裁定 RULING22）:
  //     ・shadow document → 既存 putstory 経路（下の commit() 本体はバイト不変 / fresh getstory 追加なし）
  //     ・canonical document → canonicalCommit()（fresh-server-state-before-write / strict CAS / KEEP DATA）
  //     ・unknown / hold → どちらにも送らない（write 0、dirty は保持）
  //     ・LS の共有 cache (v292Dfix702_storyAuth) を canonical write authority にしない。
  //       cache が canonical を主張しても、in-memory の fresh 確認が無ければ unknown（送信 0）。
  //     ・account-global rev 参照 0 / force 0 / storage delete 0 / 新 endpoint ・新 auth 0。
  // =====================================================================
  var canonCtx = null;                       // ★document-scoped runtime: {id, rev, hash}（この document 自身の fresh 応答のみが更新）
  var canonHold = {};                        // ★terminal hold（CANONICAL_WRITE_CONFLICT / AUTHORITY_DRIFT / ALREADY_DELETED）
  var cstats = { routedCanonical: 0, routedShadow: 0, routedUnknown: 0, holds: 0,
                 convergedNoWrite: 0, sent: 0, ok: 0, noop: 0, convergedAfterConflict: 0,
                 confirmedByReadback: 0, conflicts: 0, ambiguous: 0, localChanged: 0,
                 drift: 0, deletedStop: 0, rowMissing: 0, parityFail: 0, netFail: 0 };
  function markerAuthorityHint(id){
    /* cache は「shadow へ送ってよいか」の否定側にだけ使う（canonical を与えない） */
    try { var m = JSON.parse(lsg('v292Dfix702_storyAuth') || '{}'); var e = m && m[String(id)];
          return !!(e && e.authority === 'canonical'); } catch(er){ return false; }
  }
  function docAuthorityRoute(id){
    if (canonHold[id]) return 'hold';
    if (canonCtx && canonCtx.id === id) return 'canonical';            // (1) この document 自身の canonical runtime
    /* ★★fix723(STEP4H/RULING36): (2) fix705 の read-only document authority contract。
       ・fix705 が boot で取得済みの fresh getstory 結果を **公開 contract 経由でのみ** 読む
         （内部 state を解釈しない・新規 network 0・LS cache 参照 0）。
       ・unsafe（STOP / 分類失敗）は **default shadow へ fallback せず 'hold'**。
         FAILED CLASSIFICATION != SHADOW（RULING36）。
       ・fresh かつ present かつ deleted:false のときだけ authority を採用する。
       ・NOT_FOUND（present:false / fresh:true）は判定せず下流へ落とす＝従来の new-story path。 */
    try {
      var F5 = window.__v292Dfix705;
      if (F5 && typeof F5.docAuthority === 'function'){
        var a5 = F5.docAuthority();
        if (a5 && String(a5.id) === String(id)){
          if (a5.unsafe === true) return 'hold';
          if (a5.fresh === true && a5.present === true){
            if (a5.deleted === true) return 'hold';
            if (a5.authority === 'canonical') return 'canonical';
            if (a5.authority === 'shadow') return 'shadow';
          }
        }
      }
    } catch(e){}
    try {                                                              // (3) fix702 の in-memory fresh accessor（あれば）
      var F2 = window.__v292Dfix702;
      if (F2 && typeof F2.docAuthority === 'function'){
        var a = F2.docAuthority();
        if (a && a.id === id && a.present === true){
          if (a.deleted) return 'unknown';
          if (a.authority === 'canonical') return 'canonical';
          if (a.authority === 'shadow') return 'shadow';
        }
      }
    } catch(e){}
    if (markerAuthorityHint(id)) return 'unknown';                     // (4) cache 単独は昇格させない＝送信 0
    return 'shadow';                                                   // (5) 既定（従来挙動）
  }
  function currentHashOf(id, cb){
    var c = null;
    try { c = projection(); } catch(e){ c = null; }
    if (!c || String(c.id) !== String(id)) return cb(null, null);
    var s = canonicalString(c);
    sha256hex(s, function(h){ cb(h || null, c); });
  }
  function sendPutCanonicalRaw(id, xr, xh, record, mid, cb){
    postSaveOnce({ op: 'putcanonical', id: id, expectedRev: xr, expectedHash: xh,
                   record: record, mid: mid,
                   clientMeta: { device: (navigator.userAgent || '').slice(0, 60), build: BUILD } }, cb);
  }
  function canonicalCommit(id, content, intendedLocalHash, why){
    if (titleLock){ tlStats.deferredCommits++; if (!f781cOff()) f781cPending = true; note({ kind: 'COMMIT_DEFERRED_TITLE_LOCK', id: id, why: why }); return; }   /* ■fix729t-L */
    if (av2Hold(id, content)){ cstats.av2Held = (cstats.av2Held || 0) + 1; note({ kind: 'AV2_CANONICAL_HELD', id: id, why: why }); return; }
    inFlight = true; cstats.routedCanonical++;
    g781InFlight(id, intendedLocalHash);                    /* ■fix781: 送信開始を durable 化 */
    var fin = function(){ inFlight = false; g781Clear(id); f781cDrain(); };   /* ■fix781 / ■fix781c */
    var condClearDirty = function(then){
      /* 送信 snapshot 以降に local mutation が無い場合のみ dirty 解消（後発入力を落とさない） */
      currentHashOf(id, function(h2){
        if (h2 && h2 === intendedLocalHash){ lastSentHash = intendedLocalHash; }
        /* ■fix781: ACK 済み事実の durable 化。canonCtx は直前に必ず設定されているので
           「server に載った rev と hash」をそのまま lastConfirmed にする。
           CLEAN へ落とすかは guard 側が inFlightSave.generation と突き合わせて決める。 */
        try { if (canonCtx && canonCtx.id === id) g781Confirm(id, canonCtx.rev, canonCtx.hash); } catch(e781){}
        then();
      });
    };
    /* ---- fresh getstory exactly 1（この応答だけを CAS authority にする） ---- */
    postSaveOnce({ op: 'getstory', id: id }, function(g, gerr){
      if (gerr || !g){ cstats.netFail++; note({ kind: 'C_GETSTORY_FAIL', id: id, why: why }); return fin(); }
      var j = g.j || {};
      if (g.status === 404){ cstats.rowMissing++; canonHold[id] = true;
        note({ kind: 'CANONICAL_ROW_MISSING', id: id }); holdNote2('missing', id, (j && j.errorCode) || null); return fin(); }   /* ★HOLDNOTE2 */
      if (g.status !== 200 || !j.ok){ cstats.netFail++; note({ kind: 'C_GETSTORY_HTTP_' + g.status, id: id }); return fin(); }
      if (String(j.authority || 'shadow') !== 'canonical'){
        cstats.drift++; canonHold[id] = true;
        note({ kind: 'CANONICAL_AUTHORITY_DRIFT', id: id, serverAuthority: j.authority || 'shadow' }); holdNote2('drift', id, String(j.authority || 'shadow')); return fin(); }   /* ★HOLDNOTE2 */
      if (j.deleted){ cstats.deletedStop++; canonHold[id] = true;
        note({ kind: 'CANONICAL_ALREADY_DELETED', id: id }); holdNote2('deleted', id, null); return fin(); }   /* ★HOLDNOTE2 */
      var srvRev = (typeof j.rev === 'number') ? j.rev : 0;
      var srvHash = String(j.serverHash || '');
      /* ---- POST 前の local 再確認（連続入力競合対策） ---- */
      currentHashOf(id, function(hNow){
        if (!hNow){ cstats.netFail++; note({ kind: 'C_LOCAL_HASH_FAIL', id: id }); return fin(); }
        if (hNow !== intendedLocalHash){
          cstats.localChanged++; note({ kind: 'LOCAL_CHANGED_DURING_PREFLIGHT', id: id }); return fin(); }
        if (srvHash && srvHash === intendedLocalHash){
          /* 既に収束済み → write 0 */
          cstats.convergedNoWrite++; canonCtx = { id: id, rev: srvRev, hash: srvHash };
          note({ kind: 'CANONICAL_CONVERGED_NO_WRITE', id: id, rev: srvRev });
          return condClearDirty(fin);
        }
        /* ■fix910: schema1 も同じ規則（rev だけで判定。fingerprint の domain は V1）。 */
        var i910s1 = f910Check(id, srvRev, intendedLocalHash, srvHash);
        if (i910s1 && i910s1.noProgress){ f910NoProgress(id, 1, srvRev, i910s1, why); return fin(); }
        if (i910s1){ f910Hold(id, 1, srvRev, srvHash, j, i910s1, why); return fin(); }
        /* ---- 異内容 → fresh 値で strict CAS 1回（force 禁止） ---- */
        var mid = 'pc:' + id + ':' + srvRev + ':' + intendedLocalHash;   // ★決定的（retry で新 mid を作らない）
        cstats.sent++;
        sendPutCanonicalRaw(id, srvRev, srvHash, content, mid, function(r, err){
          var readbackConverge = function(kindOk, kindKeep){
            postSaveOnce({ op: 'getstory', id: id }, function(g2, ge2){
              if (ge2 || !g2 || g2.status !== 200 || !(g2.j && g2.j.ok)){
                cstats.ambiguous++; note({ kind: 'CANONICAL_WRITE_AMBIGUOUS', id: id }); return fin(); }
              var j2 = g2.j;
              if (String(j2.serverHash || '') === intendedLocalHash){
                canonCtx = { id: id, rev: (typeof j2.rev === 'number' ? j2.rev : null), hash: intendedLocalHash };
                if (kindOk === 'CANONICAL_CONVERGED_AFTER_CONFLICT') cstats.convergedAfterConflict++;
                else cstats.confirmedByReadback++;
                note({ kind: kindOk, id: id, rev: j2.rev });
                return condClearDirty(fin);
              }
              if (kindKeep === 'CANONICAL_WRITE_CONFLICT'){
                cstats.conflicts++; canonHold[id] = true;
                note({ kind: 'CANONICAL_WRITE_CONFLICT', id: id, serverRev: j2.rev,
                       serverHash: String(j2.serverHash || '').slice(0, 16) });
                { var c924 = f924LastCode; f924LastCode = null; if (!f924Protect(id, 1, j2, c924)) holdNote1(id, c924); }   /* ■fix924 / ★HOLDNOTE1 */
              } else {
                cstats.ambiguous++; note({ kind: kindKeep, id: id, serverRev: j2.rev });
              }
              return fin();
            });
          };
          if (err || !r){ /* network / 不明瞭 → readback 最大 1 回 */
            return readbackConverge('CANONICAL_COMMIT_CONFIRMED_BY_READBACK', 'CANONICAL_WRITE_UNSETTLED'); }
          var jj = r.j || {};
          if (r.status === 200 && jj.ok){
            if (String(jj.serverHash || '') !== intendedLocalHash){
              cstats.parityFail++; note({ kind: 'CANONICAL_PARITY_FAIL', id: id }); return fin(); }
            canonCtx = { id: id, rev: (typeof jj.rev === 'number' ? jj.rev : null), hash: intendedLocalHash };
            if (jj.noop) cstats.noop++; else cstats.ok++;
            note({ kind: 'CANONICAL_COMMIT_OK', id: id, rev: jj.rev, noop: !!jj.noop, why: why });
            return condClearDirty(fin);
          }
          if (r.status === 409){ /* rev/hash mismatch ・cas-lost 等 → readback 最大 1 回で収束判定 */
            f924LastCode = (jj && jj.errorCode) ? String(jj.errorCode) : null;   /* ■fix924 */
            /* ★fix838: 収束判定は従来どおり必ず実行する。理由コードを捨てないだけ。 */
            if (!f838Off() && jj && jj.errorCode){
              cstats.contractFail = (cstats.contractFail || 0) + 1;
              note({ kind: 'CANONICAL_409', id: id, errorCode: jj.errorCode });
            }
            return readbackConverge('CANONICAL_CONVERGED_AFTER_CONFLICT', 'CANONICAL_WRITE_CONFLICT'); }
          cstats.netFail++; note({ kind: 'C_HTTP_' + r.status, id: id, errorCode: jj.errorCode || null });
          return fin();
        });
      });
    });
  }
  /* ═══════════════════════════════════════════════════════════════════
     ★★fix755(裁定 BLOCKER#12 / OPTION_B_MINIMAL_RUNTIME_PATH)
     canonicalCommit2 — **canonical schema2 row 専用**の通常 save 経路。
       ・canonical schema1 は従来の canonicalCommit のまま（byte 不変・経路も不変）。
       ・fresh read / post-write readback は V2-capable getstory
         （clientCanonicalSchemaMax:2。**この canonical-save 内部読取だけ**。
          汎用 shadowRequest へは capability を足さない）。
       ・outgoing record は既存 schema2 builder（fix743.buildSchema2Record 経由の
         projectionV2）。legacy V1 projection を schema2 row へ書かない。
       ・hash 比較も既存 schema2 content contract（projectionV2 + canonicalString）。
       ・write は既存 putCanonicalOnceImpl（whitelist / cap2 自動付与）。
       ・CAS / readback / hold の意味論は canonicalCommit と同一（strict CAS 1回 /
         force 禁止 / readback 最大 1 回 / conflict は canonHold）。
     dirty 追跡（lastSentHash）は従来どおり V1 projection hash で行う:
       V1 hash は body/turns/title の変化を検出でき、schema2 save の成功後に
       「送信 snapshot 以降 local 変化なし」を確認する用途には従来契約のまま使える。 */
  let joined=null
  function header(rec){
    return {...rec,body:{...rec.body,turns:[]},turnCount:0,snippet:''}
  }
  async function reference(j){
    const [seal,name]=await Promise.all([copyHash([j.rev,j.serverHash,canonicalString(header({...j.record,title:null}))]),copyHash([j.record.title])])
    if(!name)throw Error('name')
    if(!seal)throw Error('reference')
    return {cloudTurns:1,rev:j.rev,hash:j.serverHash,seal,name,count:j.record.turnCount}
  }
  function pack(doc,base){
    const {prefix,suffix,turns}=rangeOf(base.record.body.turns,doc.turns)
    return JSON.stringify({...doc,turns:{...base.ref,prefix,suffix,turns,length:doc.turns.length}})
  }
  async function foldInstalled(r,raw){
    const doc=JSON.parse(raw)
    if(!stampOK(r)||!Array.isArray(doc?.turns)||canonicalString(r.record?.body?.turns)!==canonicalString(doc.turns))throw Error('projection')
    return pack(doc,{record:r.record,ref:await reference(r)})
  }
  function materialize(doc,record){
    const t=doc.turns,a=record.body.turns,{prefix:n,suffix:m,turns}=t
    if(![n,m,t.count,t.length].every(x=>Number.isSafeInteger(x)&&x>=0)||t.count!==a.length||
       n+m>a.length||!Array.isArray(turns)||t.length!==n+m+turns.length)throw Error('invalid-reference')
    return JSON.stringify({...doc,turns:a.slice(0,n).concat(turns,a.slice(a.length-m))})
  }
  function bindTurns(id,key,raw,full,base){
    const a=window.__v292Dfix654
    const slot={id,key,base,full,size:()=>a.openSize(key)}
    if(!a?.openTurns?.(key,raw,full,(v)=>{
      const doc=JSON.parse(v)
      if(!Array.isArray(doc?.turns))throw Error('invalid turns')
      return pack(doc,slot.base)
    }))throw Error('story changed')
    joined=slot
    return slot
  }
  // A clean, unchanged local header and an exact cloud revision are both required by Home.
  async function foldedProof(id,mk){
    const no={why:'device-unproven'}, key=keyOf(id),raw=lsg(key),doc=JSON.parse(raw),t=doc?.turns
    if(!homeDocument()||t?.cloudTurns!==1||!mk?.fp||mk.rev!==t.rev||mk.fp!==t.hash||
       !Number.isSafeInteger(t.count)||t.count<0||t.prefix!==t.count||t.suffix!==0||t.count!==t.length||
       !Array.isArray(t.turns)||t.turns.length||legacyHold(id))return no
    const old=JSON.stringify({...doc,turns:[]}),read=k=>k===key?old:lsg(k)
    const r=projectionV2From(id,read)
    if(!r||r.deleted||r.id!==id)return no
    const memkey='v292Dmem1_slot_'+id,m=lsg(memkey),c=canonicalString(r)
    async function matches(record){
      const x=await reference({rev:t.rev,serverHash:t.hash,record})
      return t.seal===x.seal&&t.name===x.name
    }
    const mem=await matches({...r,sidecar:{...r.sidecar,memoryV1:JSON.parse(m)}})
    if(!mem&&(m!==null||!await matches(r)))return {why:'device-differs'}
    if(lsg(key)!==raw||lsg(memkey)!==m||canonicalString(projectionV2From(id,read))!==c)return no
    return {rev:t.rev,fp:t.hash,mem}
  }
  function updateConfirmedName(id,from,to){
    if(from===to)return true
    const key='chr6_slots_meta',raw=lsg(key),all=JSON.parse(raw)
    if(!Array.isArray(all)||typeof to!=='string'||!to)return false
    const found=all.filter(x=>x?.id===id)
    if(found.length!==1||found[0].name!==from||found[0].deleted)return false
    found[0].name=to
    const next=JSON.stringify(all)
    if(lsg(key)!==raw)return false
    localStorage.setItem(key,next)
    return lsg(key)===next
  }
  async function joinTurns(id,key,raw,doc,visible){
    const t=doc.turns,iso=window.__v292Diso2,g=g781()
    const own=()=>{
      const o=iso?.owner(),stamp=iso?.stampOf(id)
      return visible()&&o?.doc&&!o.bad&&o.doc===o.now&&stamp?.c===o.doc&&stamp.w===o.doc&&
        !iso.check({op:'putcanonical',id},'refresh')
    }
    if(!own()||!g?.on()||key!=='chr6_slot_'+id||!stampOK({rev:t.rev,serverHash:t.hash,editEpoch:0}))return
    const get=body=>new Promise(done=>postSaveOnce({...body,id,clientCanonicalSchemaMax:2},(r,e)=>done(!e&&r?.status===200&&r.j)))
    const j=await get({op:'getstory'})
    if(!j?.ok||j.id!==id||j.locked||j.deleted!==false||j.authority!=='canonical'||j.migration!=='owned'||
       !j.originSupported||j.recordSchema!==2||!stampOK(j)||j.rev<t.rev||!await validSnapshot(id,j)||!own())return
    const ref=await reference(j)
    let full,base={record:j.record,ref},advance=false
    if(j.rev===t.rev){
      if(t.hash!==j.serverHash||t.seal!==ref.seal||t.name!==ref.name)return
      full=materialize(doc,j.record)
    }else{
      const marker=g.marker(id),lc=marker?.lastConfirmed
      if(marker?.state==='CLEAN'&&lc?.fingerprint===t.hash&&lc.serverRev===t.rev&&
         !marker.inFlightSave&&!marker.adopt&&!marker.draftId&&!marker.userChoice&&!marker.intake&&
         t.prefix===t.count&&!t.suffix&&t.turns.length===0&&t.count===t.length&&!f697pRead(id)){
        // No previous plaintext is needed. Confirm every retained field before the usual cross-device pull.
        const old=JSON.stringify({...doc,turns:[]})
        const read=()=>projectionV2From(id,k=>k===key?old:lsg(k)),rec=read()
        if(!rec)return
        const seal=await reference({rev:t.rev,serverHash:t.hash,record:rec})
        if(t.seal!==seal.seal||t.name!==seal.name&&rec.title!==j.record.title||!own()||
           canonicalString(g.marker(id))!==canonicalString(marker)||canonicalString(rec)!==canonicalString(read())||
           !updateConfirmedName(id,rec.title,j.record.title))return
        full=JSON.stringify({...doc,turns:j.record.body.turns})
        advance=true
      }else if(marker?.inFlightSave?.fingerprint===j.serverHash&&j.rev===t.rev+1&&t.length===j.record.turnCount){
        // Lost acknowledgement. Only reconstruct from the exact committed version.
        const check=materialize({...doc,turns:{...t,count:t.length}},j.record)
        const r=projectionV2From(id,k=>k===key?check:lsg(k))
        if(!r||canonicalString(r)!==canonicalString(j.record))return
        full=check
      }else{
        const list=await get({op:'listhistory'})
        const link=list?.ok&&list.id===id&&list.history?.find(h=>h.rev===t.rev&&h.serverHash===t.hash)
        if(!link||!own())return
        const prev=await get({op:'gethistory',kind:link.kind,rev:t.rev})
        if(!prev?.ok||prev.id!==id||prev.kind!==link.kind||prev.rev!==t.rev||prev.serverHash!==t.hash||!await validSnapshot(id,prev))return
        full=materialize(doc,prev.record)
        base={record:prev.record,ref:await reference(prev)}
      }
    }
    if(!own())return
    const x=bindTurns(id,key,raw,full,base)
    if(advance)x.advance={rev:t.rev,hash:t.hash,target:j.serverHash,check:canonicalString(header(projectionV2From(id,k=>k===key?full:lsg(k))))}
    x.lookup={status:200,j}
    return true
  }
  function confirmedHead(id,lc,j){
    const a=joined?.advance
    return !!(a&&joined.id===id&&j?.id===id&&lc?.serverRev===a.rev&&lc.fingerprint===a.hash&&
      a.target===j.serverHash&&j.rev>a.rev&&joined.full===lsg(joined.key)&&
      canonicalString(header(projectionV2(id)))===a.check)
  }
  async function foldClean(id,base){
    try{
      const key='chr6_slot_'+id,store=window.__v292Dfix654,g=g781(),a=editLease
      if(!a||a.saved!==base||!store?.openTurns)return
      const {rev,hash,record}=base
      const ref=await reference({rev,serverHash:hash,record})
      if(a!==editLease||a.saved!==base||!deltaReady(id)||!g?.on()||legacyHold(id))return
      const raw=lsg(key),lc=localClean(id,g)
      if(!raw||lc?.serverRev!==rev||lc?.fingerprint!==hash||
         canonicalString(projectionV2(id))!==canonicalString(record))return
      const item={record,ref}
      if(joined?.id===id){joined.base=item;joined.advance=null}
      else bindTurns(id,key,raw,raw,item)
      store._native('setItem').call(localStorage,key,raw)
    }catch{}
  }
  function rangeOf(before, after) {
    const n=Math.min(before.length,after.length)
    const same=(a,b)=>a===b||canonicalString(a)===canonicalString(b)
    let prefix=0,suffix=0
    while(prefix<n&&same(before[prefix],after[prefix]))prefix++
    while(suffix<n-prefix&&same(before[before.length-1-suffix],after[after.length-1-suffix]))suffix++
    return {prefix,suffix,turns:after.slice(prefix,after.length-suffix)}
  }
  function deltaReady(id,a=editLease){
    return !!(a&&a===editLease&&a.id===id&&a.saved&&a.account&&accountNow()===a.account&&editable(id))
  }
  function checkBase(id,cb){
    const a=editLease,saved=deltaReady(id)&&a.saved
    const request={op:'getstory',id,clientCanonicalSchemaMax:2}
    if(saved)request.have={rev:saved.rev,hash:saved.hash}
    postSaveOnce(request,(r,e)=>{
      const j=r?.j
      if(j?.unchanged){
        if(!saved||e||r.status!==200||!j.ok||j.id!==id||j.turnDelta!==1||j.recordSchema!==2||
           j.authority!=='canonical'||j.migration!=='owned'||j.deleted!==false||j.originSupported!==true||
           j.editEpoch!==a.epoch||j.rev!==saved.rev||j.serverHash!==saved.hash||'record' in j||
           !deltaReady(id,a)||saved!==a.saved)return cb(null,'STALE_BASE')
        j.record=saved.record
      }
      cb(r,e)
    })
  }
  function canonicalCommit2(id, intendedLocalHash, why, opt909){
    if (titleLock){ tlStats.deferredCommits++; if (!f781cOff()) f781cPending = true; note({ kind: 'COMMIT_DEFERRED_TITLE_LOCK', id: id, why: why }); return; }   /* ■fix729t-L */
    if (av2Hold(id, projectionOf(id))){ cstats.av2Held = (cstats.av2Held || 0) + 1; note({ kind: 'AV2_CANONICAL_HELD', id: id, why: why }); return; }
    inFlight = true; cstats.routedCanonical++;
    g781InFlight(id, intendedLocalHash);                    /* ■fix781: まず V1 hash で記録（v2hash は後で refine） */
    var fin = function(){ inFlight = false; g781Clear(id); f781cDrain(); };   /* ■fix781 / ■fix781c */
    var condClearDirty = function(then){
      currentHashOf(id, function(h2){
        if (h2 && h2 === intendedLocalHash){ lastSentHash = intendedLocalHash; }
        /* ■fix781: schema2 の canonCtx.hash は v2hash（= server の content_hash と同一 domain）。 */
        try { if (canonCtx && canonCtx.id === id) g781Confirm(id, canonCtx.rev, canonCtx.hash); } catch(e781){}
        then();
      });
    };
    /* ★★fix697p Rev2(P1 / GPT REVISE 2): **CAS へ到達し得ない分岐より前**に
       PREPARED_LOCAL journal を書く。ここは
         ・intendedCanonicalHash（いまの local の schema2 canonical hash）
         ・lastConfirmedRev / lastConfirmedHash（fix781 marker の証明済み server pre-state）
       の両方が揃えられる最初の地点であり、この後の fresh getstory 失敗 / 404 / drift /
       schema1 / preflight 変化 / CAS 直前の unload のどれで落ちても reload 後に reconcile できる。
       ★4 field が揃わなければ **書かない**（blind write 禁止）。kill 時は同期で素通し。 */
    f697pPrepare(id, function(){
    /* ---- fresh getstory exactly 1（V2-capable。この応答だけを CAS authority にする） ---- */
    checkBase(id, function(g, gerr){
      if (gerr || !g){ cstats.netFail++; note({ kind: 'C2_GETSTORY_FAIL', id: id, why: why }); return fin(); }
      var j = g.j || {};
      if (g.status === 404){ cstats.rowMissing++; canonHold[id] = true;
        note({ kind: 'CANONICAL_ROW_MISSING', id: id }); holdNote2('missing', id, (j && j.errorCode) || null); return fin(); }   /* ★HOLDNOTE2 */
      if (g.status !== 200 || !j.ok){ cstats.netFail++; note({ kind: 'C2_GETSTORY_HTTP_' + g.status, id: id }); return fin(); }
      if (String(j.authority || 'shadow') !== 'canonical'){
        cstats.drift++; canonHold[id] = true;
        note({ kind: 'CANONICAL_AUTHORITY_DRIFT', id: id, serverAuthority: j.authority || 'shadow' }); holdNote2('drift', id, String(j.authority || 'shadow')); return fin(); }   /* ★HOLDNOTE2 */
      if (j.deleted){ cstats.deletedStop++; canonHold[id] = true;
        note({ kind: 'CANONICAL_ALREADY_DELETED', id: id }); holdNote2('deleted', id, null); return fin(); }   /* ★HOLDNOTE2 */
      var srvSchema = (typeof j.recordSchema === 'number') ? j.recordSchema
                    : ((j.record && j.record.schema === 2) ? 2 : 1);
      if (srvSchema !== 2){
        /* ★V2 経路へ入ったのに server は schema1 へ戻っている＝分類が古い。write 0 で戻す。
           次の commit で docAuthority から再 route される（downgrade write は絶対にしない）。 */
        note({ kind: 'C2_SERVER_NOT_SCHEMA2', id: id, recordSchema: srvSchema }); return fin(); }
      var srvRev = (typeof j.rev === 'number') ? j.rev : 0;
      var srvHash = String(j.serverHash || '');
      /* ■fix909(S1a): sidecar-only commit は「Cloud が最後に確認した状態のまま」のときだけ書く。
         別端末が先に進めていたら（remote ahead）write 0 で dirty を保持する（上書きしない / merge しない）。 */
      if (opt909 && opt909.lc && (srvRev !== opt909.lc.rev || srvHash !== opt909.lc.hash)){
        f909.remoteAhead++;
        note({ kind: 'F909_REMOTE_AHEAD', id: id, srvRev: srvRev, lcRev: opt909.lc.rev });
        f697pClear(id, 'F909_REMOTE_AHEAD');
        if (f911Off()) return fin();
        var G909 = g781(); var m909 = (G909 && typeof G909.marker === 'function') ? G909.marker(id) : null;
        return s2Proof911(id, j.record, m909, function(r909){
          if (r909 && r909.ok) f911RequestInSession(id, srvRev, 'f909');   /* 失敗しても従来どおり write 0・DIRTY 保持 */
          fin();
        });
      }
      f697pHashProbe(id, j, 'cas-preflight');            /* ★fix697p Rev3(P0-5): READ-ONLY 診断のみ */
      /* ★★fix697p Rev3(P0-1 / P0-2 SEND PROJECTION SINGLE-SOURCE)
         Rev2 の欠陥（T23 実測 CANONICAL_LANDED_NOCONFIRM の直接原因）:
           journal の intendedCanonicalHash は f697pPrepare 時点の projectionV2() から、
           実際に送る body の hash は **getstory 1 往復を挟んだ別の projectionV2()** から
           計算されており、その間の local 変化（V2-only sidecar / memoryV1）を
           V1 preflight が素通しするため hash と body が乖離し得た。
         Rev3 の契約:
           ・**この 1 箇所でだけ** send object を作る（canonicalSend）。
           ・serialization も 1 回だけ（canonicalSendStr）。hash はそれを sha したもの。
           ・PUT body（rec）は canonicalSend の部分参照だけで組む。
           ・ARMED_CAS を書いた後に projectionV2() を呼び直すことは **禁止**。
             （readback の deep-equal も canonicalSendStr と比較する） */
      var sentMarks = wrapStats.marks, canonicalSend = projectionV2(id);
      if (!canonicalSend){ cstats.netFail++; note({ kind: 'C2_BUILD_FAILED', id: id }); return fin(); }
      var canonicalSendStr = null;
      try { canonicalSendStr = canonicalString(canonicalSend); } catch(eCS){ canonicalSendStr = null; }
      if (canonicalSendStr === null){ cstats.netFail++; note({ kind: 'C2_BUILD_FAILED', id: id, reason: 'SERIALIZE' }); return fin(); }
      sha256hex(canonicalSendStr, function(v2hash){
        if (!v2hash){ cstats.netFail++; note({ kind: 'C2_LOCAL_HASH_FAIL', id: id }); return fin(); }
        /* ■fix781: server と比較可能な指紋が確定したので inFlightSave.fingerprint だけを差し替える
           （generation / startedAt は保つ = lost ACK reconcile が schema2 でも成立する）。 */
        g781Refine(id, v2hash);
        /* ---- POST 前の local 再確認（従来どおり V1 hash で mutation 検出） ---- */
        currentHashOf(id, function(hNow){
          if (!hNow){ cstats.netFail++; note({ kind: 'C2_LOCAL_V1_HASH_FAIL', id: id }); return fin(); }
          if (hNow !== intendedLocalHash){
            cstats.localChanged++; note({ kind: 'LOCAL_CHANGED_DURING_PREFLIGHT', id: id }); return fin(); }
          if (srvHash && srvHash === v2hash){
            /* 既に収束済み → write 0 */
            cstats.convergedNoWrite++; canonCtx = { id: id, rev: srvRev, hash: srvHash };
            note({ kind: 'CANONICAL_CONVERGED_NO_WRITE', id: id, rev: srvRev, schema: 2, savedMarks: sentMarks });
            f697pClear(id, 'CONVERGED_NO_WRITE');            /* ★fix697p: server 側が最新 = journal 完了 */
            f697kLanded(id, canonicalSend, 'f697-converged');
            f697pNotifyLanded(id, srvRev, srvHash, (canonicalSend && canonicalSend.body && canonicalSend.body.turns) ? canonicalSend.body.turns.length : null);   /* ★fix802 Rev2: 4 番目の LANDED 境界（CONVERGED_NO_WRITE） */
            return condClearDirty(fin);
          }
          /* ■fix910: 別端末が lastConfirmed から Cloud を進めている → 上書きしない（fix705 (c) と同じ HOLD）。 */
          var i910 = f910Check(id, srvRev, v2hash, srvHash);
          if (i910 && i910.noProgress){ f910NoProgress(id, 2, srvRev, i910, why); f697pClear(id, 'F910_NO_LOCAL_PROGRESS'); return fin(); }
          if (i910){
            f697pClear(id, 'F910_REMOTE_AHEAD_HOLD');
            if (f911Off()){ f910Hold(id, 2, srvRev, srvHash, j, i910, why); return fin(); }
            var G910 = g781(); var m910 = (G910 && typeof G910.marker === 'function') ? G910.marker(id) : null;
            return s2Proof911(id, j.record, m910, function(r910){
              if (!(r910 && r910.ok && f911RequestInSession(id, srvRev, 'f910'))) f910Hold(id, 2, srvRev, srvHash, j, i910, why);
              fin();
            });
          }
          /* ---- 異内容 → fresh 値で strict CAS 1回（force 禁止） ---- */
          /* ★★fix697p Rev3(P0-1): **PUT の直前**に ARMED_CAS を durable 化する。
             ここに載る outgoingV2Hash は上の canonicalSendStr（= これから送る body の
             serialization）そのものの sha であり、PUT body と定義上一致する。 */
          f697pArm(id, srvRev, srvHash, v2hash, canonicalSend, canonicalSendStr);
          /* ★★fix697p Rev3b(Q1): **deleted も同一 object から取る**。
             Rev2 / Rev3 は `deleted:false` 固定で、hash 対象（canonicalSend）と PUT body が
             1 field だけずれ得た（P0-2「同一 object / serialization」契約の穴）。
             これで rec は canonicalSend の **部分参照のみ**で構成され、field 単位で同一になる。 */
          var rec = { schema: 2, title: canonicalSend.title, deleted: canonicalSend.deleted === true,
                      body: canonicalSend.body, sidecar: canonicalSend.sidecar };
          const grant=editLease,link=grant&&typeof G!=='undefined'?G.qaLink:null,ticket=link?.receipt
          var mid = 'pc2:' + id + ':' + srvRev + ':' + v2hash;    /* ★決定的（retry で新 mid を作らない） */
          cstats.sent++;
          const base=j.turnDelta===1&&deltaReady(id,grant)&&j.record?.body?.turns
          const change=Array.isArray(base)&&rangeOf(base,rec.body.turns)
          putCanonicalOnceImpl({ id: id, expectedRev: srvRev, expectedHash: srvHash,
                                 record: rec, mid: mid, change, v2hash,
                                 clientMeta: { device: (navigator.userAgent || '').slice(0, 60), build: BUILD } },
            function(r, err){
            const current=()=>ticket&&ticket===link.receipt&&grant===editLease&&editable(id)
            const stop=()=>{if(current())link.settle(ticket,false);return fin()}
            const done=()=>{
              if(!ticket)return condClearDirty(fin)
              if(!current())return stop()
              return condClearDirty(()=>{fin();link.settle(ticket,current())})
            }
            var readbackConverge = function(kindOk, kindKeep){
              const request={op:'getstory',id,clientCanonicalSchemaMax:2}
              if(grant)request.checkCommit=[grant.epoch,grant.holder,srvRev,...(ticket||[])]
              postSaveOnce(request, async function(g2, ge2){
                if (ge2 || !g2 || g2.status !== 200 || !(g2.j && g2.j.ok)){
                  cstats.ambiguous++; note({ kind: 'CANONICAL_WRITE_AMBIGUOUS', id: id }); return stop(); }
                var j2 = g2.j;
              if(editMode==='owned'){
                try{
                  if(!editable(id)||j2.id!==id||j2.migration!=='owned'||j2.deleted||j2.authority!=='canonical'||
                     j2.editEpoch!==editLease.epoch||j2.rev!==srvRev+1||
                     !await validSnapshot(id,j2)||grant!==editLease||!grant.account||accountNow()!==grant.account||
                     JSON.stringify(j2.checkedCommit)!==JSON.stringify(request.checkCommit)||!editable(id)){
                    cstats.ambiguous++;return stop()
                  }
                                 if(j2.serverHash!==v2hash){
                   const a=j2.record, b=canonicalSend.body
                   const expected={...canonicalSend,body:{...b,cast:a.body.cast,bindings:a.body.bindings}}
                   if(canonicalString(expected)!==canonicalString(a)||
                      canonicalString(projectionV2(id))!==canonicalSendStr||
                      !window.__v292Dav2Map?.acceptAssigned(id,b,a.body)||
                      canonicalString(projectionV2(id))!==canonicalString(a))return stop()
                   canonicalSend=a
                   v2hash=j2.serverHash
                   g781Refine(id,v2hash)
                 }
                }catch(e){cstats.ambiguous++;return stop()}
              }
                if (String(j2.serverHash || '') === v2hash){
                  canonCtx = { id: id, rev: (typeof j2.rev === 'number' ? j2.rev : null), hash: v2hash };
                  if (kindOk === 'CANONICAL_CONVERGED_AFTER_CONFLICT') cstats.convergedAfterConflict++;
                  else cstats.confirmedByReadback++;
                  note({ kind: kindOk, id: id, rev: j2.rev, schema: 2, savedMarks: sentMarks });
                  f697pClear(id, kindOk);                    /* ★fix697p: readback で着地確認 = journal 完了 */
                  f697kLanded(id, canonicalSend, 'f697-readback');
                  f697pNotifyLanded(id, canonCtx.rev, canonCtx.hash, (canonicalSend && canonicalSend.body && canonicalSend.body.turns) ? canonicalSend.body.turns.length : null);   /* ★fix802 */
                  return done();
                }
                if (kindKeep === 'CANONICAL_WRITE_CONFLICT'){
                  cstats.conflicts++; canonHold[id] = true;
                  note({ kind: 'CANONICAL_WRITE_CONFLICT', id: id, serverRev: j2.rev,
                         serverHash: String(j2.serverHash || '').slice(0, 16) });
                  /* ★fix697p Rev2(GPT REVISE 3-(2)): journal を消さず HOLD_CONFLICT にする。
                     自動 resume は永久に禁止。fresh GET で CONVERGED になったときだけ clear。 */
                  f697pMarkConflict(id, j2.rev, String(j2.serverHash || ''));
                  { var c924b = f924LastCode; f924LastCode = null; if (!f924Protect(id, 2, j2, c924b)) holdNote1(id, c924b); }   /* ■fix924 / ★HOLDNOTE1 */
                } else {
                  cstats.ambiguous++; note({ kind: kindKeep, id: id, serverRev: j2.rev });
                }
                return stop();
              });
            };
            if (err || !r || editMode==='owned' && r.status>=500 && r.status<600){ /* network / 不明瞭 → readback 最大 1 回（V2-capable） */
              return readbackConverge('CANONICAL_COMMIT_CONFIRMED_BY_READBACK', 'CANONICAL_WRITE_UNSETTLED'); }
            var jj = r.j || {};
            if (r.status === 200 && jj.ok){
              if(ticket&&(!current()||JSON.stringify(jj.checkedCommit)!==JSON.stringify([grant.epoch,grant.holder,srvRev,...ticket])||jj.id!==id||jj.authority!=='canonical'||jj.deleted!==false||jj.rev!==srvRev+1||jj.serverHash!==v2hash))
                return readbackConverge('CANONICAL_COMMIT_CONFIRMED_BY_READBACK','CANONICAL_WRITE_UNSETTLED')
              var ackHash = String(jj.serverHash || '');
              if (ackHash !== v2hash){
              if(grant)return readbackConverge('CANONICAL_COMMIT_CONFIRMED_BY_READBACK','CANONICAL_WRITE_UNSETTLED')
                /* ★★fix697p Rev3(P0-3 本丸): 200 で着地しているのに serverHash が一致しない。
                   Rev2 はここで黙って fin() していたため「server は rev を進めたのに client は
                   confirm も journal clear もしない」= CANONICAL_LANDED_NOCONFIRM になった（T23 実測）。
                   Rev3 は journal を HOLD_PARITY にし、**bounded fresh readback 1 回**で
                   server の canonical content が送信 object と deep-equal かどうかだけを判定する。
                   serverHash 欠落（空文字）も同じ経路で扱う（!== v2hash が成立するため）。 */
                cstats.parityFail++;
                note({ kind: 'CANONICAL_PARITY_FAIL', id: id, schema: 2,
                       ackRev: (typeof jj.rev === 'number' ? jj.rev : null),
                       ackHash: ackHash.slice(0, 16), outgoing: String(v2hash).slice(0, 16),
                       ackHashMissing: !ackHash });
                f697pMarkParity(id, (typeof jj.rev === 'number' ? jj.rev : null), ackHash, v2hash);
                return f697pParityReadback(id, canonicalSend, canonicalSendStr, v2hash, fin, condClearDirty);
              }
              canonCtx = { id: id, rev: (typeof jj.rev === 'number' ? jj.rev : null), hash: v2hash };
              if (jj.noop) cstats.noop++; else cstats.ok++;
              note({ kind: 'CANONICAL_COMMIT_OK', id: id, rev: jj.rev, noop: !!jj.noop, why: why, schema: 2, savedMarks: sentMarks });
              f697pClear(id, 'CANONICAL_COMMIT_OK');         /* ★fix697p: ACK 確定 = journal 完了 */
              f697kLanded(id, canonicalSend, 'f697-ack');
              if (grant && grant===editLease && jj.id===id && jj.authority==='canonical' && jj.deleted===false &&
                  jj.rev===srvRev+1 && j.id===id && j.record?.schema===2 && j.record.id===id && j.record.deleted===false){
                const history=jj.histSaved?.rev===srvRev && jj.histSaved.hash===srvHash &&
                  Array.isArray(jj.histSaved.kinds) && jj.histSaved.kinds.includes('last')
                const append=change && change.prefix===j.record.turnCount && !change.suffix &&
                  change.turns.length===1 && canonicalSend.turnCount===j.record.turnCount+1
                if(history||append){
                  const saved=previousBody={grant,rev:jj.rev,hash:v2hash,body:j.record.body,history,append}
                  setTimeout(()=>{if(previousBody===saved)previousBody=null},10000)
                  if(history)setTimeout(()=>window.__v292Dfix490?.releaseNew?.(id),250)
                }
              }
              f697pNotifyLanded(id, canonCtx.rev, canonCtx.hash, (canonicalSend && canonicalSend.body && canonicalSend.body.turns) ? canonicalSend.body.turns.length : null);   /* ★fix802 */
              return done();
            }
            if (r.status === 409){
              f924LastCode = (jj && jj.errorCode) ? String(jj.errorCode) : null;   /* ■fix924 */
              /* ★fix838: 収束判定は従来どおり必ず実行する。理由コードを捨てないだけ。 */
              if (!f838Off() && jj && jj.errorCode){
                cstats.contractFail = (cstats.contractFail || 0) + 1;
                note({ kind: 'CANONICAL_409', id: id, errorCode: jj.errorCode, schema: 2 });
              }
              return readbackConverge('CANONICAL_CONVERGED_AFTER_CONFLICT', 'CANONICAL_WRITE_CONFLICT'); }
            cstats.netFail++; note({ kind: 'C2_HTTP_' + r.status, id: id, errorCode: jj.errorCode || null });
            return stop();
          });
        });
      });
    });
    });                                            /* ★fix697p Rev2: f697pPrepare の callback 終端 */
  }
  /* ★fix755: route が canonical のとき、fix705 の fresh 分類が schema2 なら V2 save 経路へ。
     docAuthority に schema が無い（旧分類 / schema1）は従来経路（変更 0）。 */
  function docAuthoritySchema2(id){
    try {
      var F5 = window.__v292Dfix705;
      if (!F5 || typeof F5.docAuthority !== 'function') return false;
      var a5 = F5.docAuthority();
      return !!(a5 && String(a5.id) === String(id) && a5.unsafe !== true &&
                a5.fresh === true && a5.present === true &&
                a5.authority === 'canonical' && a5.schema === 2);
    } catch(e){ return false; }
  }

  /* ═══════════════════════════════════════════════════════════════════
     ★★fix697p Rev2(P1) — PRODUCT_SAVE_STRANDING_FIX697
     PREPARED_LOCAL JOURNAL + RELOAD RECONCILE（GPT REVISE 裁定 2026-09-03）

     ■観測 defect（CC_FIX799_LIVE_ACCEPT_20260902.md §4）
       putcanonical（F733_SIDEPORT_TYPE_A・:1200-1207）は **attempt 時点**で authority を
       invalidate する（`authorityReloadRequired = true`）。以後この page session では
         ・:546-550 resolveDocRev が AUTHORITY_RELOAD_REQUIRED で body write 0
         ・pendingIntent（:366）は **in-memory** なので reload で消える
         ・reload 後は S.save が発火しないので markDirty も立たない

     ■Rev1 → Rev2 の変更（GPT REVISE §2 / §3）
       Rev1 は journal を **strict CAS の直前 1 点**でしか書かなかった。
       → 「CAS へ到達する前に return した commit」（getstory 失敗 / route hold /
          AUTHORITY_RELOAD_REQUIRED / preflight 失敗 / CAS 直前の unload）が
          journal 無しのまま stranded になる。**この設計は REJECT された。**
       Rev2 は **canonicalCommit2 の入口**（fresh getstory より前・= CAS へ到達し得ない
       分岐より前）で **PREPARED_LOCAL** journal を書く。書ける条件は
         (a) intendedCanonicalHash … いまの local の schema2 canonical hash が計算できる
         (b) lastConfirmedRev / lastConfirmedHash … fix781 marker の lastConfirmed
             （= **証明済みの server pre-state**）が読める
       の両方が揃ったときだけ。**揃わなければ書かない**（blind write 禁止）。

     ■journal（story scoped 単一キー journal・形は fix721/fix750/fix781 と同一）
       key = `v292Dfix402_f697p_<storyId>`
       ★prefix AUDIT（live bytes・Rev2 で実施）:
         ・live 全 module で `v292Dfix402_` を **prefix 列挙**しているのは
           `v292Dfix402-invisible-sync.js:276` の `collectLS()` **1 箇所だけ**で、
           意味は「cloud-sync package から除外する」＝ skip。delete / migrate / clear は 0。
         ・削除ループが列挙する prefix は `^chr6_slot_` / `^chr6_bk_cloudsync_del_` /
           `^chr6_bk_cloudsync_(\d+)$` のみ。`v292Dfix402_` を消す経路は live に存在しない。
         ・fix705(:80) / fix781(:42,:69) が同じ理由で同 prefix に marker を同居させている。
         ・逆に専用 prefix（例 `v292Dfix697p_<storyId>`）にすると collectLS の
           `k.indexOf(slotId) >= 0` に **一致して package へ収集され**、他端末へ複製される。
           per-device journal を cross-device 複製するのは新事故源なので **不可**。
         → 互換 alias として `v292Dfix402_f697p_` を採用する（GPT REVISE §3(5) の許容条件を満たす）。
       record（v:2。v:1 = Rev1 record は「無し」扱いで fail-closed）:
         { v:2, state:'PREPARED_LOCAL'|'HOLD_CONFLICT', storyId,
           lastConfirmedRev, lastConfirmedHash, intendedCanonicalHash,
           commitBinding{route,schema,generation,epoch,build},
           resumeCount, holdCount, lastVerdict, createdAt, updatedAt, build }

     ■reload 後 reconcile（fresh GET は clientCanonicalSchemaMax:2 の read op）
       Case A  serverHash == intendedCanonicalHash → CONVERGED → clear → **write 0**
       Case B  serverHash/rev == lastConfirmed pre-state
               **かつ 現在の local canonical hash == intendedCanonicalHash**
               → 未着地かつ local も動いていない → strict CAS を **1 回だけ** resume
       Case C  それ以外（server 前進 / local 前進 / 404 / tombstone / drift / schema1 /
               HOLD_CONFLICT）→ **auto write 禁止** → HOLD
       ★HOLD_CONFLICT（in-session の CANONICAL_WRITE_CONFLICT）は journal を消さず保持し、
         **自動 resume を永久に禁止**する。fresh GET で CONVERGED になったときだけ clear。
       ★boot 1 回だけ reconcile する。live index.html の
         `window.__chronicleDocumentStoryKey = K;` （コメントに「非永続・document scoped・immutable」）
         が示すとおり story 切替は必ず document reload なので、
         同一 document 内での activation 再 reconcile は不要（GPT REVISE §3(6) の条件を満たす）。

     ■resume の意味（★blind retry ではない）
       保存した payload を再送しない。**既存の commit() 経路**を 1 回だけ起動し、
       fresh GET → strict CAS で改めて評価し直す。
       ・`__v292Dfix781.transition()/confirm()` は **呼ばない**。fix781 へは read だけ。
       ・fix705 の safety switch（OFF / unsafe / not fresh / route≠canonical）は迂回しない。
       ・barrier（fix745/748/798）は fix793 と同一述語で読むだけ。
         **NOT_REQUIRED / RESOLVED を明示的に返したときだけ** resume。
         待機は非 blocking の bounded poll（2s×15）で、story 切替 / pagehide で cancel、
         timeout したら **HOLD のまま**（auto write 0・budget も消費しない）。
       ・budget は **撃つ前に durable 化**する（crash 中断でも 2 回目は撃たない）。
       ・cross-story: key が story scoped な上に record.storyId を照合し、不一致は無視。
     ■kill: v292Dfix697pOff='1' → P1/P2 とも完全停止（storage read/write 0・GET 0・resume 0・
       startLazyRefresh の body も base と byte 同一）。v292Dfix697Off='1'（本体 OFF）でも同じ。
     ═══════════════════════════════════════════════════════════════════ */
  var F697P_PRE = 'v292Dfix402_f697p_';    /* ★prefix AUDIT 済み（上記）。collectLS 除外枠に同居 */
  var F697P_VER = 3;                       /* ★Rev3。書込は v:3 */
  /* ★Rev3: v:2(Rev2) の record も **読み取りは受け入れる**。
     P0-4 の CLEARED_STALE_LANDED で救う必要があるため。v:1(Rev1) は従来どおり無視。 */
  var F697P_VER_ACCEPT = { 2: 1, 3: 1 };
  var F697P_PREPARED = 'PREPARED_LOCAL';   /* prepare 時 snapshot（CAS 未到達でも残す） */
  var F697P_ARMED    = 'ARMED_CAS';        /* ★Rev3: これから PUT する body の指紋を確定した状態 */
  var F697P_PARITY   = 'HOLD_PARITY';      /* ★Rev3: 200 だが serverHash 不一致（content 未判定/不一致） */
  var F697P_CONFLICT = 'HOLD_CONFLICT';
  var F697P_RESUME_MAX = 1;                /* ★「1 回だけ」= journal 1 件につき resume 1 回 */
  var F697P_HOLD_MAX = 3;                  /* Case C を無限に GET し続けない */
  var F697P_WAIT_MS = 2000, F697P_WAIT_TRIES = 15;   /* barrier / readiness の bounded 待機（最大 30s） */
  var F697P_BOOT_MS = 250, F697P_BOOT_TRIES = 120;   /* storyId / login の bounded 待機（最大 30s） */
  /* ★Rev3e(GPT 追補 2): boot 時 projectionV2()==null の **bounded** retry。
     大きな boot scheduler は作らない（この 1 箇所・GET 再送 0・write 0）。 */
  var F697P_PROJ_RETRY_MS = 500, F697P_PROJ_RETRY_MAX = 6;

  var f697pStats = { prepares: 0, prepareSkipped: 0, arms: 0, clears: 0, clearFails: 0, conflicts: 0,
                     reconciles: 0, convergedA: 0, resumedB: 0, holdC: 0, localMoved: 0,
                     crossStoryIgnored: 0, barrierBlocked: 0, waitCancelled: 0,
                     budgetExhausted: 0, getFails: 0, skipped: 0,
                     /* ★Rev3 */
                     parityMismatch: 0, parityReadbacks: 0, parityReadbackFailed: 0,
                     holdParity: 0, landedContentEqual: 0, clearedStaleLanded: 0,
                     hashProbes: 0, hashContractMismatch: 0,
                     /* ★Rev3c(OPTIONAL_SIDECAR_PARITY_SEMANTICS) */
                     compareSkipped: 0, contentDiffers: 0, optionalExcluded: 0, cappedRescues: 0,
                     /* ★Rev3e(RECOVERY_LANDED_BASE_BOOKKEEPING) */
                     landedBaseConfirmed: 0, landedBaseRejected: 0, projRetries: 0, projRetryTimeouts: 0 };
  var f697pLastHashProbe = null;           /* ★Rev3(P0-5): READ-ONLY 診断の直近結果 */
  var f697pProjRetryTimer = null;          /* ★Rev3e: projection bounded retry の timer（cancel 対象） */
  var f697pLast = null;                    /* 直近 verdict（read-only 可視化） */
  /* ■fix914（SA-4b）: journal resume の authority 未確定待ち。kill = localStorage v292Dfix914Off='1'（従来の RESUME_HELD_AUTHORITY へ戻る） */
  function f914Off(){ return lsg('v292Dfix914Off') === '1'; }
  function f914NotReady(a5){ var ph = String((a5 && a5.phase) || ''); return ph === '' || ph === 'init' || ph === 'held' || ph === 'classifying'; }
  var f914Armed = false, f914 = { waits: 0, rearmed: 0 };
  var f697pResumeFired = false;            /* この page session で resume を撃ったか（多重発火の構造的禁止） */
  var f697pReconciled = false;
  var f697pWaitTimer = null;               /* barrier / readiness の待機 timer（cancel 可能） */

  function f697pOff(){ return lsg('v292Dfix697pOff') === '1'; }
  function f697pEnabled(){ return on() && !f697pOff(); }

  /* journal の読み書きは fix781 と同じく fix654 の native accessor を優先する
     （自分の wrapper へ再入しない / fix402・fix490・fix543 の観測を汚さない）。 */
  function f697pNat(m){
    try { var F = window.__v292Dfix654;
          var f = (F && typeof F._native === 'function') ? F._native(m) : null;
          return (typeof f === 'function') ? f : null; } catch(e){ return null; }
  }
  function f697pGet(k){
    try { var f = f697pNat('getItem'); if (f) return f.call(localStorage, String(k)); } catch(e){}
    return lsg(k);
  }
  function f697pSet(k, v){
    try { var f = f697pNat('setItem'); if (f){ f.call(localStorage, String(k), String(v)); return true; } } catch(e){}
    return lss(k, v);
  }
  function f697pDel(k){
    try { var f = f697pNat('removeItem'); if (f){ f.call(localStorage, String(k)); return true; } } catch(e){}
    try { localStorage.removeItem(String(k)); return true; } catch(e){ return false; }
  }
  function f697pKey(id){ return F697P_PRE + String(id); }

  /* fix781 marker を **読むだけ**（書込 0 / 遷移 0）。
     lastConfirmed = 「server 側に載ったことを ACK で確認済みの rev / content hash」
     ＝ blind ではない pre-state。これが無ければ journal を書かない。 */
  function f697pLastConfirmed(id){
    try {
      var G = g781();
      if (!G || typeof G.marker !== 'function') return null;
      var m = G.marker(id);
      if (!m || !m.lastConfirmed) return null;
      var r = m.lastConfirmed.serverRev, h = m.lastConfirmed.fingerprint;
      if (typeof r !== 'number' || typeof h !== 'string' || !h) return null;
      return { rev: r, hash: h, generation: (+m.localGeneration) || 0 };
    } catch(e){ return null; }
  }

  function f697pRead(id){
    if (!f697pEnabled() || !id) return null;      /* ★OFF / kill では storage を 1 バイトも読まない */
    try {
      var raw = f697pGet(f697pKey(id));
      if (raw == null) return null;
      var r = JSON.parse(raw);
      if (!r || typeof r !== 'object' || Object.prototype.toString.call(r) === '[object Array]') return null;
      if (!F697P_VER_ACCEPT[r.v]) return null;                  /* v:1(Rev1) / 未知 version は「無し」扱い */
      if (r.cleared === true) return null;                      /* tombstone */
      if (r.state !== F697P_PREPARED && r.state !== F697P_ARMED &&
          r.state !== F697P_PARITY && r.state !== F697P_CONFLICT) return null;
      if (String(r.storyId || '') !== String(id)){              /* ★cross-story replay の構造的禁止 */
        f697pStats.crossStoryIgnored++;
        try { note({ kind: 'F697P_CROSS_STORY_IGNORED', id: String(id),
                     recordStoryId: String(r.storyId || '') }); } catch(e){}
        return null;
      }
      if (typeof r.intendedCanonicalHash !== 'string' || !r.intendedCanonicalHash) return null;
      if (typeof r.lastConfirmedRev !== 'number') return null;
      if (typeof r.lastConfirmedHash !== 'string' || !r.lastConfirmedHash) return null;
      /* ■BCJ①（BASE-COMMIT-JOURNAL・GPT #127-KY）: 読んだ時点の生バイトを **列挙されない** property で持たせる。
         JSON.stringify には載らない（journal の形は 1 byte も変わらない）。古い record を書き戻す前の照合にだけ使う。 */
      try { Object.defineProperty(r, '__f697pRaw', { value: raw, enumerable: false, writable: true, configurable: true }); } catch(eD){}
      return r;
    } catch(e){ return null; }
  }

  /* ■BCJ②: この document の commit 経路（prepare / arm / conflict / parity）が最後に書いた journal の生バイト。
     in-memory のみ（永続化しない・document が変われば空）。boot reconcile が「同じ document で作った journal」を
     横取りしないための作成 provenance（時刻比較は使わない）。 */
  var f697pDocRaw = {};
  function f697pSave(id, rec){
    try { rec.updatedAt = Date.now(); var s0 = JSON.stringify(rec); var ok0 = f697pSet(f697pKey(id), s0);
          if (ok0) f697pDocRaw[String(id)] = s0;
          return ok0; }
    catch(e){ return false; }
  }

  /* ■■BCJ①（BASE-COMMIT-JOURNAL・GPT #127-KY 修正①・kill: v292DfixBCJ1Off='1'）STALE JOURNAL RECORD GUARD
     起きていたこと（J1・ledger 実測）: boot reconcile が読んだ record（rec）を、GET や 2 s 待ちの後に
     そのまま f697pSave していた。その間に同じ document の commit が journal を書き換え・着地・消去していると、
     消えた journal が古い内容（CASE_B_RESUME・resumeCount 1）で復活し、続く commit は no-op なので誰も消さない。
     ここでは「古い record を書く直前に、いまの journal を読み直す」だけを足す。
       ・読んだ時点の生バイト（f697pRead が付ける __f697pRaw）と、いまの生バイトが **完全一致** のときだけ書く。
       ・一致しないときは理由を分類して書かない: JOURNAL_GONE（消去済み）/ REPLACED（作成時刻・保存対象 hash・
         lastConfirmed のどれかが違う＝別 commit）/ STATE_CHANGED（状態・送信 hash・resumeCount が違う）/
         REWRITTEN（同じ intent を別の書き手が書き直した）/ STORY_MISMATCH（record・document の story が違う）。
       ・作成時刻だけで同一性を決めない（storyId・lastConfirmed・intended/outgoing hash・state・resumeCount・生バイト）。
       ・判定は同期・storage read 1 回。server への通信 0・新しい待ち 0・新しい retry 0。
     kill 時は従来どおり（照合なしで書く）。 */
  function bcj1Off(){ return lsg('v292DfixBCJ1Off') === '1'; }
  function f697pStaleWhy(id, rec){
    if (bcj1Off()) return null;
    try {
      if (!rec || typeof rec !== 'object') return 'NO_RECORD';
      if (String(rec.storyId || '') !== String(id)) return 'STORY_MISMATCH';
      if (String(storyId() || '') !== String(id)) return 'STORY_MISMATCH';
      var raw = f697pGet(f697pKey(id));
      if (raw == null) return 'JOURNAL_GONE';
      var cur = null; try { cur = JSON.parse(raw); } catch(eP){ return 'JOURNAL_UNREADABLE'; }
      if (!cur || typeof cur !== 'object' || cur.cleared === true) return 'JOURNAL_GONE';
      if (String(cur.storyId || '') !== String(id)) return 'STORY_MISMATCH';
      var snap = rec.__f697pRaw, base = null;
      if (typeof snap === 'string'){
        if (raw === snap) return null;                                     /* 誰も書いていない = この record がいまの journal */
        try { base = JSON.parse(snap); } catch(eS){ base = null; }
      }
      if (!base) base = rec;                                               /* 生バイトが無い record（想定外）は field で照合 */
      if (cur.createdAt !== base.createdAt ||
          String(cur.intendedCanonicalHash || '') !== String(base.intendedCanonicalHash || '') ||
          cur.lastConfirmedRev !== base.lastConfirmedRev ||
          String(cur.lastConfirmedHash || '') !== String(base.lastConfirmedHash || '')) return 'REPLACED';
      if (cur.state !== base.state ||
          String(cur.outgoingV2Hash || '') !== String(base.outgoingV2Hash || '') ||
          ((+cur.resumeCount) || 0) !== ((+base.resumeCount) || 0)) return 'STATE_CHANGED';
      if (typeof snap === 'string') return 'REWRITTEN';
      return null;
    } catch(e){ return 'CHECK_FAILED'; }
  }
  /* 照合を通った record を書く（f697pSave と同じ bytes・書いた生バイトを record に持たせ直す）。 */
  function f697pSaveSnap(id, rec){
    try {
      rec.updatedAt = Date.now();
      var s = JSON.stringify(rec);
      var ok = f697pSet(f697pKey(id), s);
      if (ok){ try { Object.defineProperty(rec, '__f697pRaw', { value: s, enumerable: false, writable: true, configurable: true }); } catch(eD){} }
      return ok;
    } catch(e){ return false; }
  }
  function f697pStaleDrop(id, where, why, verdict, extra){
    f697pStats.staleDropped = (f697pStats.staleDropped || 0) + 1;
    try { note({ kind: 'F697P_STALE_WRITE_SKIPPED', id: String(id), where: String(where), reason: String(why),
                 wanted: String(verdict || '') }); } catch(e){}
    var o = { reason: String(why), where: String(where), wanted: String(verdict || '') };
    if (extra){ for (var k in extra){ if (Object.prototype.hasOwnProperty.call(extra, k)) o[k] = extra[k]; } }
    f697pFinish(id, 'STALE_RECORD_DROPPED', o);
  }
  /* ★★Rev2: PREPARED_LOCAL を canonicalCommit2 の入口で書く。
     4 field（storyId / lastConfirmedRev / lastConfirmedHash / intendedCanonicalHash）が
     揃わなければ **書かない**。next() は必ず 1 回だけ呼ぶ（save 経路を止めない）。 */
  function f697pPrepare(id, next){
    var done = false;
    var go = function(){ if (done) return; done = true; try { next(); } catch(e){} };
    if (!f697pEnabled()){ go(); return; }          /* ★kill: 同期で素通し = base と byte 同一 */
    var lc = null, c2 = null;
    try { lc = f697pLastConfirmed(id); } catch(e){ lc = null; }
    if (!lc){
      f697pStats.prepareSkipped++;
      try { note({ kind: 'F697P_PREPARE_SKIPPED', id: String(id), reason: 'NO_LAST_CONFIRMED' }); } catch(e){}
      go(); return;                                 /* ★blind write 禁止 */
    }
    try { c2 = projectionV2(id); } catch(e){ c2 = null; }
    if (!c2){
      f697pStats.prepareSkipped++;
      try { note({ kind: 'F697P_PREPARE_SKIPPED', id: String(id), reason: 'NO_V2_PROJECTION' }); } catch(e){}
      go(); return;
    }
    try {
      sha256hex(canonicalString(c2), function(h){
        if (!h){
          f697pStats.prepareSkipped++;
          try { note({ kind: 'F697P_PREPARE_SKIPPED', id: String(id), reason: 'HASH_FAILED' }); } catch(e){}
          go(); return;
        }
        f697pWritePrepared(id, lc, h);
        go();
      });
    } catch(e){ f697pStats.prepareSkipped++; go(); }
  }

  function f697pWritePrepared(id, lc, intendedHash){
    if (!f697pEnabled() || !id) return false;
    try {
      var prev = f697pRead(id);
      /* HOLD_CONFLICT は上書きしない（自動 resume 禁止の状態を保持する）。
         ★★Rev3b(Q2): **HOLD_PARITY も同じく粘着**させる。GPT R2「journal 保持」の趣旨は
         「次の commit の PREPARED_LOCAL で証跡を消さない」ことまで含む。出口は
         CONVERGED_NO_WRITE / COMMIT_OK / readback 収束 / CLEARED_STALE_LANDED の f697pClear だけ。
         （自動 resume 禁止は f697pReconcile 側で維持。save 自体は従来どおり止めない） */
      if (prev && (prev.state === F697P_CONFLICT || prev.state === F697P_PARITY)){
        try { note({ kind: 'F697P_PREPARE_SKIPPED', id: String(id),
                     reason: (prev.state === F697P_PARITY) ? 'HOLD_PARITY_KEPT' : 'HOLD_CONFLICT_KEPT' }); } catch(e){}
        return false;
      }
      var same = !!(prev && prev.intendedCanonicalHash === String(intendedHash)
                         && prev.lastConfirmedRev === lc.rev
                         && prev.lastConfirmedHash === String(lc.hash));
      /* ★Rev3d: `lastConfirmedHash` は **client fingerprint（contentHashV2 domain）**。
         serverHash との比較には二度と使わない（Case B は rev と client hash で判定する）。 */
      var rec = { v: F697P_VER, state: F697P_PREPARED, storyId: String(id),
                  lastConfirmedRev: lc.rev, lastConfirmedHash: String(lc.hash),
                  intendedCanonicalHash: String(intendedHash),
                  commitBinding: { route: 'canonicalCommit2', schema: 2,
                                   generation: lc.generation, epoch: authorityEpoch, build: BUILD },
                  resumeCount: same ? ((+prev.resumeCount) || 0) : 0,   /* ★別 intent なら budget を作り直す */
                  holdCount: same ? ((+prev.holdCount) || 0) : 0,
                  lastVerdict: same ? (prev.lastVerdict || null) : null,
                  createdAt: same ? (prev.createdAt || Date.now()) : Date.now(),
                  updatedAt: Date.now(), build: BUILD };
      var okw = f697pSave(id, rec);
      if (okw) f697pStats.prepares++;
      try { note({ kind: 'F697P_PREPARED_LOCAL', id: String(id), lastConfirmedRev: lc.rev,
                   lastConfirmedHash: String(lc.hash).slice(0, 16),
                   intended: String(intendedHash).slice(0, 16), ok: !!okw }); } catch(e){}
      return okw;
    } catch(e){ return false; }
  }

  /* ★in-session の CANONICAL_WRITE_CONFLICT: journal を消さず HOLD_CONFLICT にする。
     以後この journal からの **自動 resume は永久に禁止**（Case A の clear だけが出口）。 */
  function f697pMarkConflict(id, serverRev, serverHash){
    if (!f697pEnabled() || !id) return false;
    try {
      var rec = f697pRead(id);
      if (!rec) return false;
      rec.state = F697P_CONFLICT;
      rec.lastVerdict = 'IN_SESSION_CONFLICT';
      rec.conflictServerRev = (typeof serverRev === 'number') ? serverRev : null;
      rec.conflictServerHash = serverHash ? String(serverHash).slice(0, 64) : null;
      f697pStats.conflicts++;
      try { note({ kind: 'F697P_HOLD_CONFLICT', id: String(id), serverRev: rec.conflictServerRev }); } catch(e){}
      return f697pSave(id, rec);
    } catch(e){ return false; }
  }

  /* ★★fix697p Rev3(P0-1): ARMED_CAS — 「いま実際に PUT する body」の指紋を durable 化する。
     outgoingV2Hash は PUT body と同一 serialization（canonicalSendStr）の sha であることが契約。
     outgoingFingerprint は content の構造指紋（診断用・deep-equal の代替ではない）。 */
  function f697pArm(id, preRev, preHash, outHash, sendObj, sendStr){
    if (!f697pEnabled() || !id) return false;
    try {
      var rec = f697pRead(id);
      /* ★★Rev3b(Q2): HOLD_CONFLICT / HOLD_PARITY は ARM でも上書きしない（証跡の粘着）。
         この journal は「server に載ったか未判定」の状態なので、次の CAS が成功して
         f697pClear が走るまで保持する。 */
      if (rec && (rec.state === F697P_CONFLICT || rec.state === F697P_PARITY)){
        try { note({ kind: 'F697P_ARM_SKIPPED', id: String(id), reason: rec.state + '_KEPT' }); } catch(e){}
        return false;
      }
      if (!rec){
        /* prepare が skip された（lastConfirmed 無し）場合は ARMED も書かない = blind write 禁止 */
        f697pStats.prepareSkipped++;
        try { note({ kind: 'F697P_ARM_SKIPPED', id: String(id), reason: 'NO_PREPARED_JOURNAL' }); } catch(e){}
        return false;
      }
      var turns = null;
      try { turns = (sendObj && sendObj.body && Object.prototype.toString.call(sendObj.body.turns) === '[object Array]')
                    ? sendObj.body.turns.length : null; } catch(e){ turns = null; }
      var skeys = [];
      try { var sc = sendObj && sendObj.sidecar;
            if (sc && typeof sc === 'object'){ for (var kk in sc){
              if (Object.prototype.hasOwnProperty.call(sc, kk) && sc[kk] != null) skeys.push(kk); } }
            skeys.sort(); } catch(e){ skeys = []; }
      /* ★★Rev3f(GPT REVISE 1): **actual outgoing payload に own-property として存在した optional key を
         値に関わらず全部**記録する（object / string / **null** のいずれでも「送った」）。
         `sentOptionalNullKeys` は そのうち **明示 null（= clear を送った）** 部分集合。
         Worker は null=clear なので「送った null」は server 側で **key ごと消える**。
         その 2 つが揃って初めて LANDED_BASE の正規化が送信 domain を正確に復元できる。
         ★optional 契約が読めないときは **null**（空配列ではない）を記録し、LANDED_BASE を fail-closed にする。 */
      var sentOpt = null, sentOptNull = null;
      try {
        var OPTa = f697pOptionalNames();
        var sc2 = sendObj && sendObj.sidecar;
        if (OPTa && sc2 && typeof sc2 === 'object'){
          sentOpt = []; sentOptNull = [];
          for (var oi = 0; oi < OPTa.length; oi++){
            var ok2 = OPTa[oi];
            if (!Object.prototype.hasOwnProperty.call(sc2, ok2)) continue;
            sentOpt.push(ok2);
            if (sc2[ok2] === null) sentOptNull.push(ok2);
          }
          sentOpt.sort(); sentOptNull.sort();
        }
      } catch(e){ sentOpt = null; sentOptNull = null; }
      rec.state = F697P_ARMED;
      rec.preServerRev = (typeof preRev === 'number') ? preRev : null;
      rec.preServerHash = String(preHash || '');
      rec.outgoingV2Hash = String(outHash);
      rec.outgoingFingerprint = { len: (sendStr == null ? null : String(sendStr).length),
                                  turnCount: turns, sidecarKeys: skeys,
                                  /* ★Rev3f: LANDED_BASE の正規化はこの 2 つだけを使う */
                                  sentOptionalKeys: sentOpt, sentOptionalNullKeys: sentOptNull,
                                  title: (sendObj && sendObj.title != null) ? String(sendObj.title).slice(0, 40) : null };
      rec.armedAt = Date.now();
      rec.lastVerdict = null;
      f697pStats.arms++;
      try { note({ kind: 'F697P_ARMED_CAS', id: String(id), preServerRev: rec.preServerRev,
                   preServerHash: rec.preServerHash.slice(0, 16),
                   outgoing: rec.outgoingV2Hash.slice(0, 16),
                   sentOptionalKeys: sentOpt, sentOptionalNullKeys: sentOptNull,
                   len: rec.outgoingFingerprint.len, turnCount: turns }); } catch(e){}
      return f697pSave(id, rec);
    } catch(e){ return false; }
  }

  /* ★★fix697p Rev3b(Q3): **sanctioned confirm が実際に成立した時点でだけ** ledger へ
     CANONICAL_COMMIT_OK{via} を積む。fix758 は既存の監視 kind（CANONICAL_COMMIT_OK）で消灯するので
     **fix758 側の変更は不要**。成立判定は fix781 marker の lastConfirmed が
     server 実 rev / 実 hash に前進したことの再読み取りで行う（捏造禁止・fail-closed）。 */
  function f697pNoteCommitOk(id, rev, hash, via){
    try {
      var want = (typeof rev === 'number') ? rev : null;
      if (want === null) return false;
      var lc = f697pLastConfirmed(id);
      if (!lc || lc.rev !== want || String(lc.hash) !== String(hash)) return false;
      note({ kind: 'CANONICAL_COMMIT_OK', id: String(id), rev: want, noop: false, schema: 2,
             via: String(via || ''), confirmed: true });
      return true;
    } catch(e){ return false; }
  }

  /* ★★fix697p Rev3(P0-3): 200 ＋ serverHash 不一致 → HOLD_PARITY（まだ判定していない状態）。 */
  function f697pMarkParity(id, ackRev, ackHash, outHash){
    if (!f697pEnabled() || !id) return false;
    try {
      var rec = f697pRead(id);
      if (!rec) return false;
      if (rec.state === F697P_CONFLICT) return false;
      rec.state = F697P_PARITY;
      rec.lastVerdict = 'PARITY_MISMATCH';
      rec.ackServerRev = (typeof ackRev === 'number') ? ackRev : null;
      rec.ackServerHash = ackHash ? String(ackHash).slice(0, 64) : null;
      rec.outgoingV2Hash = String(outHash);
      f697pStats.parityMismatch++;
      return f697pSave(id, rec);
    } catch(e){ return false; }
  }

  /* server の canonical record を **projectionV2 と同一の wrap** に組み直す。
     ここで client の serializer を使うのは「hash 規約」ではなく「content 同一性」を見るため。 */
  function f697pServerWrap(id, j){
    try {
      var r = j && j.record;
      if (!r || typeof r !== 'object' || r.schema !== 2) return null;
      var turns = (r.body && Object.prototype.toString.call(r.body.turns) === '[object Array]') ? r.body.turns : [];
      return { schema: 2, id: String(id),
               title: (r.title == null) ? '' : String(r.title),
               deleted: r.deleted === true,
               body: r.body, sidecar: r.sidecar,
               turnCount: turns.length, snippet: snippetOf(r.body) };
    } catch(e){ return null; }
  }

  /* ★★fix697p Rev3c(OPTIONAL_SIDECAR_PARITY_SEMANTICS / P0-6): **pure comparator 1 本**。
     R1（P0-3 parity readback）と boot（P0-4）が **これだけ**を使う。

     契約（GPT 裁定 2026-09-03 §1）:
       ・必須 domain は **常に**比較する（1 つも除外しない）。
       ・optional field は **client が今回の outgoing payload に property を持っていた field だけ**比較する。
         Worker が omit=preserve 契約を持つ optional field を client が送らなかった場合、
         server に存在していても parity 差分にしない（= server-only optional を除外）。
       ・**explicit null 送信は比較対象**（property が存在する = 送った）。
       ・**unknown / non-optional の server-only は不一致**（除外しない）。
       ・PUT payload（canonicalSend / rec）は **1 バイトも変更しない**。server wrap も変更しない
         （shallow copy のみ）。comparator は state を持たない pure 関数。

     optional 名の単一ソース = fix743 の `S2_OPTIONAL_NAMES`（fix697 のソースに optional field 名の
     literal を 1 つも書かない）。取得できない = ownership 判定不能 → **fail-closed で ok:false**。 */
  function f697pOptionalNames(){
    try {
      var C = window.__v292DfixCC2;
      if (!C) return null;
      var a = C.S2_OPTIONAL_NAMES;
      if (Object.prototype.toString.call(a) !== '[object Array]') return null;
      var out = [];
      for (var i = 0; i < a.length; i++){ if (typeof a[i] === 'string' && a[i]) out.push(a[i]); }
      return out;
    } catch(e){ return null; }
  }
  var F697E_MEM_KEY = 'memoryV1';   /* ★fix697E: semantic normalization を適用する唯一の optional key */
  function f697pHasOwn(o, k){
    try { return !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k); }
    catch(e){ return false; }
  }
  /* sendWrap = client が送った（または今作れる）projectionV2 形 / serverWrap = f697pServerWrap の戻り。
     戻り: { ok, reason?, equal, excluded:[key], diffKeys:[key] } — 値は一切載せない。 */
  function f697pContentEqual(sendWrap, serverWrap){
    if (!sendWrap || !serverWrap) return { ok: false, reason: 'NO_WRAP', equal: false, excluded: [], diffKeys: [] };
    var OPT = f697pOptionalNames();
    if (!OPT) return { ok: false, reason: 'NO_OPTIONAL_CONTRACT', equal: false, excluded: [], diffKeys: [] };
    var ss = serverWrap.sidecar, ls = sendWrap.sidecar;
    var excluded = [];
    /* ★★fix697E Rev2(PARITY_SEMANTIC_NORMALIZATION / ②C1 最新裁定 3):
       **memoryV1 のみ** 下表で判定する。storage 表現・Worker・canonical schema・stored null 表現は不変。
       他の optional key は従来の omit=preserve（excluded）semantics を 1 バイトも変えない。
         client / server
         absent   / absent   → equal
         absent   / null     → equal（両側から外す）
         absent   / non-null → **preserve（excluded）**  ← ME OFF の非所有はサーバ値を保全する
         null     / absent   → equal（両側から外す）
         null     / null     → equal
         null     / non-null → mismatch
         non-null / absent   → mismatch
         non-null / null     → mismatch
         non-null / non-null → 通常の値比較 */
    var memVerdict = null;   /* null | 'EMPTY_EQUAL' | 'MISMATCH' | 'COMPARE' */
    try {
      for (var i = 0; i < OPT.length; i++){
        var k = OPT[i];
        if (k === F697E_MEM_KEY){
          var cHas = f697pHasOwn(ls, k), sHas = f697pHasOwn(ss, k);
          var cNull = cHas && (ls[k] === null), sNull = sHas && (ss[k] === null);
          if (!cHas){
            if (!sHas)        memVerdict = 'EMPTY_EQUAL';        /* absent / absent */
            else if (sNull)   memVerdict = 'EMPTY_EQUAL';        /* absent / null   */
            else { excluded.push(k); memVerdict = 'PRESERVED'; } /* absent / non-null → 従来 preserve */
          } else if (cNull){
            if (!sHas || sNull) memVerdict = 'EMPTY_EQUAL';      /* null / absent, null / null */
            else                memVerdict = 'MISMATCH';         /* null / non-null */
          } else {
            if (!sHas || sNull) memVerdict = 'MISMATCH';         /* non-null / absent, non-null / null */
            else                memVerdict = 'COMPARE';          /* non-null / non-null */
          }
          continue;
        }
        /* 3 条件積: optional domain ∩ server が持つ ∩ **client が送っていない**。
           client が送っていれば（値が null でも）除外しない。 */
        if (f697pHasOwn(ss, k) && !f697pHasOwn(ls, k)) excluded.push(k);
      }
    } catch(e){ return { ok: false, reason: 'OWNERSHIP_THREW', equal: false, excluded: [], diffKeys: [] }; }
    if (memVerdict === 'MISMATCH'){
      return { ok: true, equal: false, excluded: excluded, diffKeys: [F697E_MEM_KEY], memVerdict: memVerdict };
    }
    var s2 = null, sStr = null, lStr = null;
    try {
      s2 = {}; for (var a1 in serverWrap){ if (Object.prototype.hasOwnProperty.call(serverWrap, a1)) s2[a1] = serverWrap[a1]; }
      var dropMem = (memVerdict === 'EMPTY_EQUAL');   /* ★fix697E: 両側 empty のときだけ両側から外す */
      if (excluded.length || dropMem){
        var sc = {};
        for (var a2 in ss){ if (Object.prototype.hasOwnProperty.call(ss, a2)) sc[a2] = ss[a2]; }
        for (var a3 = 0; a3 < excluded.length; a3++) delete sc[excluded[a3]];
        if (dropMem) delete sc[F697E_MEM_KEY];
        s2.sidecar = sc;                       /* ★元 serverWrap.sidecar は触らない */
      }
      var l2 = sendWrap;
      if (dropMem){                            /* ★client 側も同じ正規化。元 sendWrap.sidecar は触らない */
        l2 = {}; for (var b1 in sendWrap){ if (Object.prototype.hasOwnProperty.call(sendWrap, b1)) l2[b1] = sendWrap[b1]; }
        var lc = {};
        for (var b2 in ls){ if (Object.prototype.hasOwnProperty.call(ls, b2)) lc[b2] = ls[b2]; }
        delete lc[F697E_MEM_KEY];
        l2.sidecar = lc;
      }
      sStr = canonicalString(s2);
      lStr = canonicalString(l2);
    } catch(e){ return { ok: false, reason: 'SERIALIZE_FAILED', equal: false, excluded: excluded, diffKeys: [] }; }
    if (sStr === lStr) return { ok: true, equal: true, excluded: excluded, diffKeys: [], localStr: lStr };
    /* 不一致: **キー名だけ**を出す（値は載せない） */
    var diffKeys = [];
    try {
      var top = { schema: 1, id: 1, title: 1, deleted: 1, turnCount: 1, snippet: 1 };
      for (var t in top){ if (JSON.stringify(s2[t]) !== JSON.stringify(sendWrap[t])) diffKeys.push(t); }
      var bk = { cfg: 1, cast: 1, scene: 1, turns: 1, mode: 1 };
      var sb = s2.body || {}, lb = sendWrap.body || {};
      for (var b1 in bk){ if (JSON.stringify(sb[b1]) !== JSON.stringify(lb[b1])) diffKeys.push('body.' + b1); }
      var seen = {}, kk;
      var scS = s2.sidecar || {}, scL = ls || {};
      for (kk in scS){ if (Object.prototype.hasOwnProperty.call(scS, kk)) seen[kk] = 1; }
      for (kk in scL){ if (Object.prototype.hasOwnProperty.call(scL, kk)) seen[kk] = 1; }
      for (kk in seen){
        var hs = f697pHasOwn(scS, kk), hl = f697pHasOwn(scL, kk);
        if (hs !== hl || JSON.stringify(scS[kk]) !== JSON.stringify(scL[kk])) diffKeys.push('sidecar.' + kk);
      }
      diffKeys.sort();
    } catch(e){ diffKeys = ['<UNKNOWN>']; }
    return { ok: true, equal: false, excluded: excluded, diffKeys: diffKeys, localStr: lStr };
  }
  /* ★★Rev3e(GPT 追補 2): boot で projectionV2() が null（fix793/fix743 の hold 等）のときの
     **bounded retry**。契約:
       ・null のまま「同値扱い」に倒すことは **絶対にしない**（fail-closed 維持）。
       ・retry 中に server write 0 / PUT 0 / confirm 0 / **getstory 再送 0**（既存応答 j を使い回す）。
       ・500ms × 6 の bounded。story / page 切替で cancel（f697pCancelProjRetry）。
       ・上限到達なら従来どおり HOLD へ落とし、retry 回数を telemetry に残す。 */
  function f697pWithProjection(id, tries, cb){
    var lnow = null;
    try { lnow = projectionV2(id); } catch(e){ lnow = null; }
    if (lnow) return cb(lnow, tries);
    if (tries >= F697P_PROJ_RETRY_MAX){
      f697pStats.projRetryTimeouts++;
      return cb(null, tries);
    }
    f697pStats.projRetries++;
    try { note({ kind: 'F697P_CONTENT_COMPARE_RETRY', id: String(id), n: (tries + 1),
                 max: F697P_PROJ_RETRY_MAX, reason: 'NO_V2_PROJECTION' }); } catch(e){}
    try {
      f697pProjRetryTimer = setTimeout(function(){
        f697pProjRetryTimer = null;
        try { f697pWithProjection(id, tries + 1, cb); } catch(e){}
      }, F697P_PROJ_RETRY_MS);
    } catch(e){ return cb(null, tries); }
  }

  /* 比較結果の note（キー名だけ・値 0）。skipped は救済しない = fail-closed。 */
  function f697pNoteCompare(id, where, cmp){
    try {
      if (!cmp || cmp.ok !== true){
        f697pStats.compareSkipped++;
        note({ kind: 'F697P_CONTENT_COMPARE_SKIPPED', id: String(id), where: String(where),
               reason: String((cmp && cmp.reason) || 'UNKNOWN'),
               retries: ((cmp && typeof cmp.retries === 'number') ? cmp.retries : 0) });
        return;
      }
      if (cmp.excluded && cmp.excluded.length) f697pStats.optionalExcluded++;
      note({ kind: 'F697P_CONTENT_COMPARE', id: String(id), where: String(where),
             equal: !!cmp.equal, excluded: (cmp.excluded || []).slice(0),
             optionalPreserved: !!(cmp.excluded && cmp.excluded.length) });
      if (!cmp.equal){
        f697pStats.contentDiffers++;
        note({ kind: 'F697P_CONTENT_DIFFERS', id: String(id), where: String(where),
               fields: (cmp.diffKeys || []).slice(0, 24) });
      }
    } catch(e){}
  }

  /* ★★fix697p Rev3(P0-5): READ-ONLY 診断。GET した server canonical を client 側で再 hash し
     Worker の serverHash と突き合わせるだけ。**write 0 / network 0 / 判定に使わない**。 */
  function f697pHashProbe(id, j, where){
    if (!f697pEnabled()) return;
    try {
      var w = f697pServerWrap(id, j);
      var sh = String((j && j.serverHash) || '');
      if (!w || !sh) return;
      f697pStats.hashProbes++;
      sha256hex(canonicalString(w), function(h){
        if (!h || h === sh) return;
        f697pStats.hashContractMismatch++;
        f697pLastHashProbe = { where: String(where || ''), serverHash: sh.slice(0, 16),
                               clientRehash: String(h).slice(0, 16), at: Date.now() };
        try { note({ kind: 'F697P_HASH_CONTRACT_PROBE', id: String(id), where: String(where || ''),
                     serverHash: sh.slice(0, 16), clientRehash: String(h).slice(0, 16) }); } catch(e){}
      });
    } catch(e){}
  }

  function f697pNoteVerdictById(id, verdict, extra){
    var rec = null; try { rec = f697pRead(id); } catch(e){ rec = null; }
    f697pNoteVerdict(id, rec, verdict, extra);
  }

  /* ★★fix697p Rev3(P0-3): parity mismatch の bounded readback（**GET 1 回だけ・retry 0**）。
       R1 content deep-equal → LANDED_CONTENT_EQUAL → 既存 sanctioned confirm 経路 → journal clear → CLEAN
       R2 content differs    → HOLD_PARITY 維持・confirm 0・retry 0・write 0
       R3 readback 失敗       → HOLD_PARITY_READBACK_FAILED・confirm 0・retry 0・write 0 */
  function f697pParityReadback(id, sendWrap, sendStr, outHash, fin, condClearDirty){
    f697pStats.parityReadbacks++;
    try { note({ kind: 'F697P_PARITY_READBACK_START', id: String(id),
                 outgoing: String(outHash).slice(0, 16) }); } catch(e){}
    postSaveOnce({ op: 'getstory', id: id, clientCanonicalSchemaMax: 2 }, function(g2, ge2){
      if (ge2 || !g2 || g2.status !== 200 || !(g2.j && g2.j.ok)){
        f697pStats.parityReadbackFailed++;
        f697pNoteVerdictById(id, 'HOLD_PARITY_READBACK_FAILED',
                             { status: g2 ? g2.status : null, err: ge2 || null });
        return fin();
      }
      var j2 = g2.j;
      f697pHashProbe(id, j2, 'parity-readback');
      var w = f697pServerWrap(id, j2);
      var srvStr = null;
      if (w){ try { srvStr = canonicalString(w); } catch(e){ srvStr = null; } }
      if (srvStr === null){
        f697pStats.parityReadbackFailed++;
        f697pNoteVerdictById(id, 'HOLD_PARITY_READBACK_FAILED', { reason: 'NO_SERVER_RECORD' });
        return fin();
      }
      /* ★★Rev3c: 文字列直比較をやめ、**pure comparator 1 本**に委ねる。
         optional preserve semantics（Worker の omit=preserve）を理解した上での equivalence。 */
      var cmp = f697pContentEqual(sendWrap, w);
      f697pNoteCompare(id, 'parity-readback', cmp);
      if (cmp.ok !== true){
        /* ownership 判定不能 / serialize 不能 → **救済しない**（fail-closed・HOLD_PARITY 維持） */
        f697pStats.holdParity++;
        f697pNoteVerdictById(id, 'HOLD_PARITY_COMPARE_SKIPPED',
          { serverRev: j2.rev, reason: String(cmp.reason || '') });
        return fin();
      }
      if (!cmp.equal){
        /* R2: 内容が違う = 着地していない（または別内容） → STOP */
        f697pStats.holdParity++;
        f697pNoteVerdictById(id, 'HOLD_PARITY',
          { serverRev: j2.rev, serverHash: String(j2.serverHash || '').slice(0, 16), contentEqual: false,
            diffFields: (cmp.diffKeys || []).slice(0, 12) });
        return fin();
      }
      /* R1: content equivalent → **着地している**。server の実 rev で正式 confirm する。 */
      var sRev = (typeof j2.rev === 'number') ? j2.rev : null;
      var sHash = String(j2.serverHash || '');
      f697pStats.landedContentEqual++;
      cstats.confirmedByReadback++;
      try { note({ kind: 'HASH_CONTRACT_MISMATCH_CONTENT_EQUAL', id: String(id), serverRev: sRev,
                   serverHashSeen: sHash.slice(0, 16), outgoing: String(outHash).slice(0, 16),
                   excluded: (cmp.excluded || []).slice(0) }); } catch(e){}
      /* ★★Rev3c(GPT 裁定 §3): fingerprint は **client contentHashV2 domain**（= outHash）に統一する。
         serverHash を lastConfirmed.fingerprint に入れると fix705 の `lh`（client 域）と永久に
         一致せず、CLEAN 直後の reload で resolve781 が UNRESOLVED_GUARD_STATE → DIVERGED を自作する。
         server 実 hash は `serverHashSeen` として note / verdict に **別 field** で残す。
         inFlightSave.fingerprint は既に v2hash（= outHash）に refine 済みなので触らない。 */
      canonCtx = { id: id, rev: sRev, hash: String(outHash) };
      f697pClear(id, 'LANDED_CONTENT_EQUAL');
      f697pNotifyLanded(id, sRev, String(outHash), (sendWrap && sendWrap.body && sendWrap.body.turns) ? sendWrap.body.turns.length : null);   /* ★fix802 A: 5 番目の LANDED 境界（LANDED_CONTENT_EQUAL）。landing semantics は変えず通知欠落のみを修正 */
      f697pFinish(id, 'LANDED_CONTENT_EQUAL', { serverRev: sRev, serverHashSeen: sHash.slice(0, 16),
                                                fingerprint: String(outHash).slice(0, 16),
                                                excluded: (cmp.excluded || []).slice(0) });
      /* ★Rev3b(Q3): confirm が成立した **後** に CANONICAL_COMMIT_OK{via:'content-equal'} を積む。 */
      return condClearDirty(function(){
        f697pNoteCommitOk(id, sRev, String(outHash), 'content-equal');
        fin();
      });
    });
  }

  /* ★★fix697p Rev3(P0-4): boot reconcile で「hash は違うが content は同一」= 既に着地していた
     ケースを救う。**server へは 1 バイトも書かない**。confirm は既存 hook のペアのみ。 */
  /* ★★fix697p Rev3e(RECOVERY_LANDED_BASE_BOOKKEEPING / GPT 裁定 Rev3e)
     「PUT は着地したが confirm できないまま local が先へ進んだ」ケースの **bookkeeping 収束**。
     turn-prefix 推論は使わない（GPT: 弱い）。使うのは **durable journal の landed payload provenance**:
       ・journal が ARM 済み（preServerRev N / outgoingV2Hash X / outgoingFingerprint）
       ・fresh GET の rev が **ちょうど N+1**（複数進んでいたら不成立）
       ・server canonical を **client の送信 domain へ正規化**（optional omit=preserve を、ARM 時に
         durable 化した `outgoingFingerprint.sidecarKeys`＝実際に送った非 null optional key で判定）
       ・その正規化 content の hash が **X と完全一致** = 「server が保持しているのは我々が PUT した payload そのもの」
     証明できたときだけ lastConfirmed を server rev（＋client fingerprint domain = X）へ前進させる。
     **現在の local 全体が server と一致する必要は無い**（PUT 後に local が先へ進んでいてよい）。
     契約: CLEAN にしない・state は触らない・server write 0・userChoice 書換 0・transition() 0。
       → `g781InFlight` を **呼ばず** に `g781Confirm` だけを使う。fix781 の confirm は
         inFlightSave が無いと canClean=false（ACK_DIRTY_KEPT）なので **lastConfirmed だけが前進**する。 */
  function f697pMarkerHasInFlight(id){
    try {
      var G = g781();
      if (!G || typeof G.marker !== 'function') return null;      /* 判定不能 */
      var m = G.marker(id);
      if (!m) return null;
      return !!m.inFlightSave;
    } catch(e){ return null; }
  }
  /* server wrap を「ARM 時に送った domain」へ正規化する（server / rec は 1 バイトも変更しない）。 */
  function f697pServerAsSent(serverWrap, rec){
    var OPT = f697pOptionalNames();
    if (!OPT) return { ok: false, reason: 'NO_OPTIONAL_CONTRACT' };
    var fp = rec && rec.outgoingFingerprint;
    var isArr = function(x){ return Object.prototype.toString.call(x) === '[object Array]'; };
    /* ★★Rev3f(GPT REVISE 1): 除外判定は **sentOptionalKeys**（値に関わらず送った optional key 全部）
       だけを使う。旧 `sidecarKeys`（非 null のみ）は使わない。無い journal は fail-closed。 */
    var sent = (fp && isArr(fp.sentOptionalKeys)) ? fp.sentOptionalKeys : null;
    if (!sent) return { ok: false, reason: 'NO_SENT_OPTIONAL_KEYS' };
    var sentNull = (fp && isArr(fp.sentOptionalNullKeys)) ? fp.sentOptionalNullKeys : [];
    var has = {}, wasNull = {};
    for (var i = 0; i < sent.length; i++) has[String(sent[i])] = 1;
    for (var n = 0; n < sentNull.length; n++) wasNull[String(sentNull[n])] = 1;
    var ss = serverWrap.sidecar, excluded = [], restoredNull = [];
    try {
      for (var o = 0; o < OPT.length; o++){
        var k = OPT[o], sHas = f697pHasOwn(ss, k);
        /* (1) server が持つ ∩ 送っていない → Worker の omit=preserve で残ったもの → 送信 domain から除外 */
        if (sHas && !has[k]) { excluded.push(k); continue; }
        /* (2) server に無い ∩ **null を送った** → 明示 clear が着地した形 → 送信 domain では null で存在した */
        if (!sHas && has[k] && wasNull[k]) { restoredNull.push(k); continue; }
        /* (3) それ以外（送った key が server にある / 送った非 null が server に無い）は素のまま比較する。 */
      }
    } catch(e){ return { ok: false, reason: 'OWNERSHIP_THREW' }; }
    var w = {};
    try {
      for (var a in serverWrap){ if (Object.prototype.hasOwnProperty.call(serverWrap, a)) w[a] = serverWrap[a]; }
      if (excluded.length || restoredNull.length){
        var sc = {};
        for (var b in ss){ if (Object.prototype.hasOwnProperty.call(ss, b)) sc[b] = ss[b]; }
        for (var c = 0; c < excluded.length; c++) delete sc[excluded[c]];
        for (var d2 = 0; d2 < restoredNull.length; d2++) sc[restoredNull[d2]] = null;
        w.sidecar = sc;
      }
      return { ok: true, wrap: w, str: canonicalString(w), excluded: excluded, restoredNull: restoredNull };
    } catch(e){ return { ok: false, reason: 'SERIALIZE_FAILED' }; }
  }
  /* provenance の事前条件（同期・安価）。満たさないなら null を返して従来経路へ。 */
  function f697pLandedBaseEligible(rec, j){
    if (!rec || !j) return null;
    if (rec.state !== F697P_PARITY && rec.state !== F697P_ARMED) return null;
    if (typeof rec.preServerRev !== 'number') return null;
    if (!rec.outgoingV2Hash) return null;
    if (typeof j.rev !== 'number') return null;
    if (j.rev !== rec.preServerRev + 1) return { reject: 'REV_NOT_EXACTLY_PLUS_ONE' };
    return { ok: true };
  }
  /* 成立したときの bookkeeping（server write 0 / CLEAN 化 0 / transition 0）。 */
  function f697pLandedBaseConfirm(id, rec, j, norm){
    var infl = f697pMarkerHasInFlight(id);
    if (infl !== false){
      f697pStats.landedBaseRejected++;
      try { note({ kind: 'F697P_LANDED_BASE_REJECTED', id: String(id),
                   reason: (infl === null ? 'MARKER_UNREADABLE' : 'IN_FLIGHT_SAVE_PRESENT') }); } catch(e){}
      return false;
    }
    f697pStats.landedBaseConfirmed++;
    try { note({ kind: 'F697P_LANDED_BASE_CONFIRMED', id: String(id), serverRev: j.rev,
                 preServerRev: rec.preServerRev,
                 fingerprint: String(rec.outgoingV2Hash).slice(0, 16),
                 serverHashSeen: String(j.serverHash || '').slice(0, 16),
                 excluded: (norm.excluded || []).slice(0),
                 restoredNull: (norm.restoredNull || []).slice(0), from: String(rec.state) }); } catch(e){}
    /* ★sanctioned hook は confirm だけ（noteInFlight は呼ばない）。
       fix781:315-336 → infl==null なので canClean=false → **lastConfirmed のみ前進 / state 不変**。 */
    try { g781Confirm(id, j.rev, String(rec.outgoingV2Hash)); } catch(e){}
    /* landed が証明できたので journal の役目（未着地 PUT の復旧）は終了 → clear。
       ★canonCtx は **設定しない**（local は server より先行しており write authority を与えない）。 */
    var crLB = f697pClearIfCurrent(id, rec, 'LANDED_BASE_CONFIRMED', j.rev);   /* ■BCJ① / r2: 結果名 */
    f697pNotifyLanded(id, j.rev, String(rec.outgoingV2Hash), (rec.outgoingFingerprint && typeof rec.outgoingFingerprint.turnCount === 'number') ? rec.outgoingFingerprint.turnCount : null);   /* ★fix802 */
    f697pFinish(id, f697pClearVerdict('LANDED_BASE_CONFIRMED', crLB), { serverRev: j.rev, preServerRev: rec.preServerRev,
                                               fingerprint: String(rec.outgoingV2Hash).slice(0, 16),
                                               excluded: (norm.excluded || []).slice(0), journalClear: crLB });
    return true;
  }

  /* ★★Rev3c: fingerprint は **client contentHashV2 domain**（localHash）。serverHash は
     `serverHashSeen` として別 field に残すだけ（GPT 裁定 §3）。 */
  function f697pClearedStaleLanded(id, rec, rev, serverHash, localHash, excluded, capped){
    if (!localHash){
      /* fingerprint を client 域で確定できないなら **救済しない**（fail-closed・捏造禁止） */
      f697pStats.compareSkipped++;
      try { note({ kind: 'F697P_CONTENT_COMPARE_SKIPPED', id: String(id), where: 'boot-reconcile',
                   reason: 'NO_LOCAL_FINGERPRINT' }); } catch(e){}
      return f697pNoteVerdict(id, rec, 'CLEARED_STALE_LANDED_SKIPPED', { reason: 'NO_LOCAL_FINGERPRINT' });
    }
    f697pStats.clearedStaleLanded++;
    if (capped) f697pStats.cappedRescues++;
    try { note({ kind: 'F697P_CLEARED_STALE_LANDED', id: String(id), serverRev: rev,
                 serverHashSeen: String(serverHash).slice(0, 16),
                 fingerprint: String(localHash).slice(0, 16),
                 excluded: (excluded || []).slice(0), capped: !!capped,
                 from: String((rec && rec.state) || '') }); } catch(e){}
    /* ■sanctioned hook のペア（noteInFlight → confirm）。transition() は呼ばない。 */
    try { g781InFlight(id, String(localHash)); } catch(e){}
    try { g781Confirm(id, (typeof rev === 'number' ? rev : null), String(localHash)); } catch(e){}
    /* ★Rev3b(Q3): boot 救済でも confirm 成立時にだけ CANONICAL_COMMIT_OK{via:'boot-cleared-stale'}。 */
    f697pNoteCommitOk(id, rev, localHash, 'boot-cleared-stale');
    canonCtx = { id: id, rev: (typeof rev === 'number' ? rev : null), hash: String(localHash) };
    var crSL = f697pClearIfCurrent(id, rec, 'CLEARED_STALE_LANDED', (typeof rev === 'number' ? rev : null));   /* ■BCJ① / r2: 結果名 */
    f697pFinish(id, f697pClearVerdict('CLEARED_STALE_LANDED', crSL), { serverRev: rev, serverHashSeen: String(serverHash).slice(0, 16),
                                              fingerprint: String(localHash).slice(0, 16),
                                              excluded: (excluded || []).slice(0), capped: !!capped, journalClear: crSL });
  }

  function f697pClear(id, reason, freshRev){
    if (!f697pEnabled() || !id) return false;
    try {
      var k = f697pKey(id);
      if (f697pGet(k) == null) return true;
      var okd = f697pDel(k);
      if (!okd){
        /* removeItem が通らない環境では tombstone を書いて resume を構造的に不能にする */
        okd = f697pSet(k, JSON.stringify({ v: F697P_VER, storyId: String(id), cleared: true,
                                           reason: String(reason || ''), updatedAt: Date.now() }));
      }
      if (okd) f697pStats.clears++; else f697pStats.clearFails++;
      /* ■BCJ r2（GPT #127-LE・レビュー指摘 3）: 消した / 消せなかった を別の記録名にする（挙動は不変）。
         消した時の kind は従来の F697P_JOURNAL_CLEAR のまま（outcome=JOURNAL_CLEARED）、消せなかった時は F697P_JOURNAL_CLEAR_FAILED。 */
      try { note(okd ? { kind: 'F697P_JOURNAL_CLEAR', outcome: 'JOURNAL_CLEARED', id: String(id), reason: String(reason || ''), ok: true }
                     : { kind: 'F697P_JOURNAL_CLEAR_FAILED', outcome: 'JOURNAL_CLEAR_FAILED', id: String(id), reason: String(reason || ''), ok: false }); } catch(e){}
      if (okd){ try { f895OnJournalClear(id, reason, freshRev); } catch(eJ){} }   /* ■BCJ③: 既存の journal-clear に相乗り（新 poller なし） */
      return okd;
    } catch(e){ f697pStats.clearFails++; return false; }
  }
  /* ■BCJ①: reconcile が読んだ record を根拠に journal を消すときも、いまの journal がその record のままかを確かめる
     （着地前に読んだ判断で、その後に別 commit が書いた新しい journal を消さない）。照合を通らなければ消さない。 */
  /* ■BCJ r2: 戻り値を結果名にする（'JOURNAL_CLEARED' / 'JOURNAL_CLEAR_SKIPPED_STALE' / 'JOURNAL_CLEAR_FAILED'）。消す・消さないの判断は r1 と同じ。 */
  function f697pClearIfCurrent(id, rec, reason, freshRev){
    var stale4 = f697pStaleWhy(id, rec);
    if (stale4){
      f697pStats.staleDropped = (f697pStats.staleDropped || 0) + 1;
      f697pStats.clearSkippedStale = (f697pStats.clearSkippedStale || 0) + 1;
      try { note({ kind: 'F697P_JOURNAL_CLEAR_SKIPPED_STALE', outcome: 'JOURNAL_CLEAR_SKIPPED_STALE', id: String(id), where: 'clear',
                   reason: String(stale4), wanted: String(reason || '') }); } catch(e){}
      return 'JOURNAL_CLEAR_SKIPPED_STALE';
    }
    return f697pClear(id, reason, freshRev) ? 'JOURNAL_CLEARED' : 'JOURNAL_CLEAR_FAILED';
  }
  /* 消去を見送った時だけ verdict に印を付ける（消した時・消せなかった時の verdict 名は従来どおり）。 */
  function f697pClearVerdict(v, cr){ return (cr === 'JOURNAL_CLEAR_SKIPPED_STALE') ? (String(v) + '_CLEAR_SKIPPED_STALE') : String(v); }
  /* ★fixKNW: a pc2 landing (ACK hash == sent / readback == sent / converged no-write) confirms canonicalSend.body → av2 known refresh (memory only) */
  function f697kLanded(id, cs, src){
    if(deltaReady(id)&&cs?.schema===2&&cs.id===id&&canonCtx?.id===id&&canonCtx.rev>editLease.saved.rev)
      editLease.saved={rev:canonCtx.rev,hash:canonCtx.hash,record:cs}
    if(editLease?.saved)setTimeout(()=>foldClean(id,editLease?.saved),0)
    // Account only for the confirmed snapshot. A timer for a later edit is separate.
    try {
      if (editMode==='owned' && id===storyId() && editable(id) && cs &&
          canonicalString(projectionV2(id))===canonicalString(cs)) {
        const now=fp();
        if (now!=null) {
          lastFp=now;
          if (pushTimer && pushTimer===pollTimer) {
            clearTimeout(pushTimer); pushTimer=pollTimer=null; firstDirtyTs=0;
          }
        }
      }
    } catch {} try { var Mk = window.__v292Dav2Map; if (Mk && typeof Mk.confirmedCanonical === 'function' && cs && cs.body) Mk.confirmedCanonical(id, cs.body, src); } catch(_){} }
  function f697pNotifyLanded(id, rev, hash, turnCount){ try{ var o=window.__v292Dfix802; o && o.onLanded && o.onLanded(id, rev, hash, turnCount); }catch(_){} }   /* ★fix802: REFRESH_SETTLED one-line notify（Orchestrator 不在なら no-op・判断ロジック 0） */

  /* ■fix745/748/798 barrier: fix793(:344-351) と同一の read-only 述語。
     fix745 / fix748 は 1 バイトも変えない。判定不能はすべて fail-closed。 */
  function f697pBarrierState(){
    var g; try { g = window.__v292DfixGWS; } catch(e){ return 'API_UNAVAILABLE'; }
    if (!g || typeof g.barrier !== 'function') return 'API_UNAVAILABLE';
    var s; try { s = g.barrier(); } catch(e){ return 'API_THREW'; }
    return (s == null) ? 'API_UNAVAILABLE' : String(s);
  }
  function f697pBarrierAllows(s){ return s === 'NOT_REQUIRED' || s === 'RESOLVED'; }

  /* ★待機の cancel（story 切替 / pagehide）。cancel 後に自動 write は起きない。 */
  /* ★Rev3e: projection retry の cancel（story 切替 / pagehide）。write は元々 0。 */
  function f697pCancelProjRetry(reason){
    if (f697pProjRetryTimer == null) return false;
    try { clearTimeout(f697pProjRetryTimer); } catch(e){}
    f697pProjRetryTimer = null;
    try { note({ kind: 'F697P_CONTENT_COMPARE_RETRY_CANCELLED', reason: String(reason || '') }); } catch(e){}
    return true;
  }
  function f697pCancelWait(reason){
    try { f697pCancelProjRetry(reason); } catch(e){}
    if (f697pWaitTimer == null) return false;
    try { clearTimeout(f697pWaitTimer); } catch(e){}
    f697pWaitTimer = null;
    f697pStats.waitCancelled++;
    try { note({ kind: 'F697P_WAIT_CANCELLED', reason: String(reason || '') }); } catch(e){}
    return true;
  }

  var openingProof;
  function f697pFinish(id, verdict, extra){
    openingProof?.(id,verdict,extra)
    f697pLast = { verdict: String(verdict), id: String(id || ''), at: Date.now() };
    if (extra){ for (var k in extra){ if (Object.prototype.hasOwnProperty.call(extra, k)) f697pLast[k] = extra[k]; } }
    try { note({ kind: 'F697P_' + String(verdict), id: String(id || ''),
                 detail: JSON.parse(JSON.stringify(f697pLast)) }); } catch(e){}
  }
  /* HOLD: holdCount を進める（Case C の cap 用） */
  function f697pHold(id, rec, verdict, extra){
    var stale1 = f697pStaleWhy(id, rec);                         /* ■BCJ①: 古い record で journal を書き戻さない */
    if (stale1) return f697pStaleDrop(id, 'hold', stale1, verdict, extra);
    f697pStats.holdC++;
    try {
      rec.holdCount = ((+rec.holdCount) || 0) + 1;
      rec.lastVerdict = String(verdict);
      f697pSaveSnap(id, rec);
    } catch(e){}
    var o = { reason: String(verdict), holdCount: ((+rec.holdCount) || 0) };
    if (extra){ for (var k in extra){ if (Object.prototype.hasOwnProperty.call(extra, k)) o[k] = extra[k]; } }
    f697pFinish(id, 'CASE_C_HOLD', o);
  }
  /* 判定不能で終わったときの記録（holdCount は進めない = 次 load で再挑戦できる） */
  function f697pNoteVerdict(id, rec, verdict, extra){
    var stale2 = rec ? f697pStaleWhy(id, rec) : null;          /* ■BCJ①: 古い record で journal を書き戻さない */
    if (stale2) return f697pStaleDrop(id, 'verdict', stale2, verdict, extra);
    try { if (rec){ rec.lastVerdict = String(verdict); f697pSaveSnap(id, rec); } } catch(e){}
    f697pFinish(id, verdict, extra);
  }

  /* resume を撃てる状態か（撃てないうちは budget を消費しない）。 */
  function f697pNotReady(id){
    if (!isLoggedIn()) return 'NOT_LOGGED_IN';
    var c = null; try { c = projection(); } catch(e){ c = null; }
    if (!c || String(c.id) !== String(id)) return 'NO_PROJECTION';
    if (inFlight) return 'IN_FLIGHT';
    return null;
  }

  function f697pResume(id, rec, serverRev, tries){
    tries = tries || 0;
    if (f697pResumeFired){ return f697pFinish(id, 'RESUME_ALREADY_FIRED'); }
    if (!f697pEnabled()){ f697pStats.skipped++; return f697pFinish(id, 'RESUME_SKIPPED_OFF'); }
    /* ■BCJ①: 待機（2 s / fix914 / 非同期 hash）から戻るたびに、いまの journal が reconcile で読んだ record のままかを確かめる。
       この関数は ここから commit() まで同期なので、この照合が「budget を書く直前」の照合になる。
       消去済み・別 commit による置換・状態不一致・story 不一致なら何も書かず・送らずに終える。 */
    var stale3 = f697pStaleWhy(id, rec);
    if (stale3){
      f697pStats.resumeAbortedStale = (f697pStats.resumeAbortedStale || 0) + 1;
      return f697pStaleDrop(id, 'resume', stale3, 'CASE_B_RESUME', { serverRev: serverRev, tries: tries });
    }
    if (rec.state === F697P_CONFLICT){                          /* ★HOLD_CONFLICT は永久に resume 禁止 */
      return f697pHold(id, rec, 'HOLD_CONFLICT_NO_RESUME');
    }
    if (rec.state === F697P_PARITY){                            /* ★Rev3: HOLD_PARITY も resume 禁止 */
      return f697pHold(id, rec, 'HOLD_PARITY_NO_RESUME');
    }
    if (((+rec.resumeCount) || 0) >= F697P_RESUME_MAX){          /* ★1 journal = 1 resume（reload を跨いでも） */
      f697pStats.budgetExhausted++;
      return f697pHold(id, rec, 'RESUME_BUDGET_EXHAUSTED');
    }
    /* ★story 切替（document scoped なので通常起きないが、起きたら待機を捨てる） */
    if (String(storyId() || '') !== String(id)){
      f697pCancelWait('STORY_CHANGED');
      return f697pNoteVerdict(id, rec, 'RESUME_ABORTED_STORY_CHANGED');
    }
    var bs = f697pBarrierState();
    var nr = f697pNotReady(id);
    if (!f697pBarrierAllows(bs) || nr){
      if (tries < F697P_WAIT_TRIES){
        try {
          f697pWaitTimer = setTimeout(function(){
            f697pWaitTimer = null;
            try { f697pResume(id, rec, serverRev, tries + 1); } catch(e){}
          }, F697P_WAIT_MS);
        } catch(e){}
        return;                                                  /* ★非 blocking */
      }
      /* ★timeout は HOLD のまま。auto write 0・budget も消費しない。 */
      if (!f697pBarrierAllows(bs)){
        f697pStats.barrierBlocked++;
        return f697pNoteVerdict(id, rec, 'BARRIER_TIMEOUT_HOLD', { barrier: bs });
      }
      f697pStats.skipped++;
      return f697pNoteVerdict(id, rec, 'RESUME_NOT_READY_HOLD', { notReady: nr });
    }
    /* ■fix705 の safety switch は迂回しない（OFF / unsafe / not fresh / route≠canonical は resume 0）。 */
    var f = fresh705(id);
    /* ■fix914（SA-4b JOURNAL_RESUME_BEFORE_AUTHORITY_READY）: fix705 がまだ判定途中
       （phase init / held / classifying・unsafe でない・fresh でない）なのは「HOLD と確定」ではなく
       「authority 未確定」。ここで失敗終了せず、既存の fix705 release 通知（chr:f705-released）に
       1 回だけ相乗りして、同じ journal resume を最初からやり直す（新しい poller は作らない）。
       STOP / error（unsafe）・release 後の not fresh・route≠canonical は従来どおり resume 0。 */
    if (!f914Off() && !f.err && f.a5 && f.a5.unsafe !== true && f.a5.fresh !== true && f914NotReady(f.a5)){
      if (!f914Armed){
        f914Armed = { id, rec, serverRev }; f914.waits++;
        try { note({ kind: 'F914_RESUME_WAIT_AUTHORITY', id: String(id), phase: String(f.a5.phase || '') }); } catch(eN){}
        try {
          var h914 = function(){
            try { window.removeEventListener('chr:f705-released', h914, false); } catch(eR){}
            f914.rearmed++;
            setTimeout(function(){ try { f914Armed = false; f697pResume(id, rec, serverRev, 0); } catch(e9){} }, 0);
          };
          window.addEventListener('chr:f705-released', h914, false);
          openingProof?.(id, 'WAIT_AUTHORITY');
        } catch(eL){}
      }
      return;                                                   /* ★verdict を書かない（journal は不変・budget 消費 0） */
    }
    if (f.err || !f.a5 || f.a5.fresh !== true || f.a5.unsafe === true){
      return f697pNoteVerdict(id, rec, 'RESUME_HELD_AUTHORITY', { err: (f && f.err) || null });
    }
    var rt = docAuthorityRoute(id);
    if (rt !== 'canonical'){ return f697pNoteVerdict(id, rec, 'RESUME_HELD_ROUTE', { route: String(rt) }); }
    /* ★budget を **先に** durable 化してから撃つ（crash 中断でも 2 回目は撃たない）。 */
    rec.resumeCount = ((+rec.resumeCount) || 0) + 1;
    rec.lastVerdict = 'CASE_B_RESUME';
    rec.resumedAt = Date.now();
    f697pSaveSnap(id, rec);
    f697pResumeFired = true;
    f697pStats.resumedB++;
    f697pFinish(id, 'CASE_B_RESUME', { serverRev: serverRev, barrier: bs,
                                       resumeCount: ((+rec.resumeCount) || 0) });
    /* ★blind retry ではない: 保存 payload の再送 0。既存 commit 経路で strict CAS をやり直すだけ。 */
    try { commit('fix697p-journal-resume'); } catch(e){}
  }

  /* ★Case B の追加条件（Rev3d): 現在の local client hash（contentHashV2 domain）が
     **その journal state の期待値**と一致すること。
       PREPARED_LOCAL → intendedCanonicalHash ／ ARMED_CAS → outgoingV2Hash
     一致しない = prepare/arm 以降に local が進んだ → **resume しない**（Case C HOLD）。 */
  function f697pVerifyLocalThenResume(id, rec, serverRev, expectHash, fromState){
    var want = String(expectHash == null ? rec.intendedCanonicalHash : expectHash);
    var c2 = null;
    try { c2 = projectionV2(id); } catch(e){ c2 = null; }
    if (!c2) return f697pHold(id, rec, 'NO_V2_PROJECTION');
    try {
      sha256hex(canonicalString(c2), function(h){
        if (!h) return f697pHold(id, rec, 'LOCAL_HASH_FAILED');
        if (h !== want){
          f697pStats.localMoved++;
          return f697pHold(id, rec, 'LOCAL_MOVED_SINCE_PREPARE',
                           { localHash: h.slice(0, 16), expected: want.slice(0, 16),
                             from: String(fromState || rec.state || '') });
        }
        try { note({ kind: 'F697P_CASE_B_RESUME_ELIGIBLE', id: String(id),
                     from: String(fromState || rec.state || ''), serverRev: serverRev,
                     localHash: h.slice(0, 16) }); } catch(e2){}
        f697pResume(id, rec, serverRev, 0);
      });
    } catch(e){ f697pHold(id, rec, 'LOCAL_HASH_THREW'); }
  }

  /* ★★Rev3c(GPT 裁定 §4): capped=true は「holdCount cap 到達後でも **safe content-equivalence**
     だけは試す」モード。holdCount の reset も cap 除外もしない。equivalence 以外の判定
     （Case A / B / C・resume）は一切行わず、journal も書かない（read-only 証明のみ）。 */
  function f697pReconcile(id, rec, capped){
    f697pStats.reconciles++;
    /* capped 中は holdCount を進めない（cap は既に適用済み・journal write 0） */
    var capStop = function(reason, extra){
      f697pStats.skipped++;
      var o = { holdCount: ((+rec.holdCount) || 0), reason: String(reason || '') };
      if (extra){ for (var k in extra){ if (Object.prototype.hasOwnProperty.call(extra, k)) o[k] = extra[k]; } }
      return f697pFinish(id, 'HOLD_CAP_REACHED', o);
    };
    var holdX = function(verdict, extra){
      if (capped) return capStop(verdict, extra);
      return f697pHold(id, rec, verdict, extra);
    };
    try { note({ kind: 'F697P_RECONCILE_START', id: String(id), state: String(rec.state),
                 lastConfirmedRev: rec.lastConfirmedRev,
                 intended: String(rec.intendedCanonicalHash).slice(0, 16) }); } catch(e){}
    /* ★read op（getstory）なので side-port 分類（TYPE_R/TYPE_A）に該当せず authority を汚さない。
       capability は caller 値を通さず内部で 2 固定（fix751 getStoryV2Once と同じ規約）。 */
    postSaveOnce({ op: 'getstory', id: id, clientCanonicalSchemaMax: 2 }, function(g, gerr){
      if (gerr || !g){ f697pStats.getFails++;
        return f697pNoteVerdict(id, rec, 'RECONCILE_GET_FAILED'); }
      var j = g.j || {};
      if (g.status === 404) return holdX('ROW_MISSING');       /* resurrection 禁止 */
      if (g.status !== 200 || !j.ok){ f697pStats.getFails++;
        return f697pNoteVerdict(id, rec, 'RECONCILE_GET_HTTP_' + g.status); }
      if (String(j.id != null ? j.id : id) !== String(id)) return holdX('ID_MISMATCH');
      if (j.deleted === true) return holdX('TOMBSTONE');
      if (String(j.authority || 'shadow') !== 'canonical')
        return holdX('AUTHORITY_DRIFT', { serverAuthority: String(j.authority || 'shadow') });
      var srvSchema = (typeof j.recordSchema === 'number') ? j.recordSchema
                    : ((j.record && j.record.schema === 2) ? 2 : 1);
      if (srvSchema !== 2) return holdX('SERVER_NOT_SCHEMA2', { recordSchema: srvSchema });
      if (typeof j.rev !== 'number') return holdX('NO_SERVER_REV');
      var sh = String(j.serverHash || '');
      if (!sh) return holdX('NO_SERVER_HASH');
      /* ★★fix697p Rev3(P0-4): hash だけで A/B/C を決めない。**最優先で content 同一性**を見る。
         比較対象は projectionV2 全体（turns ＋ sidecar 13key ＋ memoryV1）の canonical serialization。
         これで「Worker の content_hash 規約が client と違うだけで、実際は着地していた」
         （= T23 実測 CANONICAL_LANDED_NOCONFIRM）を救う。**server へは write 0**。 */
      f697pHashProbe(id, j, 'boot-reconcile');
      /* ★★Rev3c: boot も **同じ pure comparator 1 本**。boot には過去の actual PUT payload が
         無いので「現在 client が作れる effective local projection / ownership set」を基準にする
         （GPT 裁定 §2）。projection 不能 / ownership 判定不能 / serialize 不能 は
         CONTENT_COMPARE_SKIPPED で **救済しない・CLEAN にしない**（fail-closed）。 */
      var swrap = f697pServerWrap(id, j);
      /* ★★Rev3e: projectionV2()==null は **bounded retry**（500ms×6・GET 再送 0・write 0）。
         null のまま同値扱いにすることは絶対にしない。 */
      return f697pWithProjection(id, 0, function(lnow, retries){
      var cmp = (swrap && lnow)
        ? f697pContentEqual(lnow, swrap)
        : { ok: false, equal: false, excluded: [], diffKeys: [],
            reason: (!swrap ? 'NO_SERVER_RECORD' : 'NO_V2_PROJECTION') };
      cmp.retries = retries;
      f697pNoteCompare(id, 'boot-reconcile', cmp);
      if (cmp.ok === true && cmp.equal === true){
        /* fingerprint は client contentHashV2 domain（= 比較に使った local serialization の sha）。 */
        return sha256hex(cmp.localStr, function(lh){
          f697pClearedStaleLanded(id, rec, j.rev, sh, lh || null, cmp.excluded, !!capped);
        });
      }
      /* ★★Rev3e(RECOVERY_LANDED_BASE_BOOKKEEPING): local 全体が一致しなくても、
         **journal provenance**（ARM 時に固定した outgoing payload の指紋）で
         「server が保持しているのは我々が PUT したものそのもの」を証明できるなら
         lastConfirmed だけを server rev へ前進させる（CLEAN 化 0 / server write 0）。
         equivalence 救済と同じく **read-only 証明**なので cap 判定より前に置く。 */
      /* ★Rev3e(GPT 追補 2): projection が取れていない間は LANDED_BASE にも進まない（fail-closed）。 */
      var elig = lnow ? f697pLandedBaseEligible(rec, j) : null;
      if (elig && elig.reject){
        f697pStats.landedBaseRejected++;
        try { note({ kind: 'F697P_LANDED_BASE_REJECTED', id: String(id), reason: String(elig.reject),
                     serverRev: j.rev, preServerRev: rec.preServerRev }); } catch(e){}
      } else if (elig && elig.ok && swrap && lnow){
        var norm = f697pServerAsSent(swrap, rec);
        if (norm.ok !== true){
          f697pStats.landedBaseRejected++;
          try { note({ kind: 'F697P_LANDED_BASE_REJECTED', id: String(id),
                       reason: String(norm.reason || 'NORMALIZE_FAILED') }); } catch(e){}
        } else {
          return sha256hex(norm.str, function(nh){
            if (nh && nh === String(rec.outgoingV2Hash)){
              if (f697pLandedBaseConfirm(id, rec, j, norm)) return;
            } else {
              f697pStats.landedBaseRejected++;
              try { note({ kind: 'F697P_LANDED_BASE_REJECTED', id: String(id), reason: 'PROVENANCE_MISMATCH',
                           serverAsSent: String(nh || '').slice(0, 16),
                           outgoing: String(rec.outgoingV2Hash).slice(0, 16),
                           excluded: (norm.excluded || []).slice(0) }); } catch(e){}
            }
            return f697pReconcileTail(id, rec, j, sh, cmp, capped, capStop, holdX);
          });
        }
      }
      return f697pReconcileTail(id, rec, j, sh, cmp, capped, capStop, holdX);
      });
    });
  }

  /* reconcile の後半（Case A / HOLD 保持 / Case B / Case C）。Rev3e の非同期分岐から
     2 箇所で呼ぶために切り出しただけで、判定順序は Rev3d から 1 行も変えていない。 */
  function f697pReconcileTail(id, rec, j, sh, cmp, capped, capStop, holdX){
      /* ★Rev3c(GPT 裁定 §4): equivalent でない / 比較不能なら capped は従来どおり cap 適用。 */
      if (capped) return capStop(cmp.ok === true ? 'CONTENT_DIFFERS' : String(cmp.reason || 'COMPARE_SKIPPED'),
                                 { serverRev: j.rev });
      /* ---- Case A: intended / outgoing content が既に server へ着地している ---- */
      if (sh === String(rec.intendedCanonicalHash) ||
          (rec.outgoingV2Hash && sh === String(rec.outgoingV2Hash))){
        f697pStats.convergedA++;
        var crA = f697pClearIfCurrent(id, rec, 'CASE_A_CONVERGED', j.rev);   /* ■BCJ① / r2: 結果名 */
        return f697pFinish(id, f697pClearVerdict('CASE_A_CONVERGED', crA), { serverRev: j.rev, from: String(rec.state), journalClear: crA });
      }
      /* ---- HOLD_CONFLICT / HOLD_PARITY: 収束していない限り保持して HOLD（自動 resume 禁止） ---- */
      if (rec.state === F697P_CONFLICT){
        return holdX('HOLD_CONFLICT_KEPT', { serverRev: j.rev, serverHash: sh.slice(0, 16) });
      }
      if (rec.state === F697P_PARITY){
        /* ★Rev3: parity readback で content 不一致だった journal は自動 resume しない（GPT: STOP）。 */
        return holdX('HOLD_PARITY_KEPT', { serverRev: j.rev, serverHash: sh.slice(0, 16) });
      }
      /* ---- Case B 候補: server は lastConfirmed pre-state のまま = 未着地 ---- */
      /* ★★fix697p Rev3d(GPT 裁定 2026-09-03 / Case B REVISE): PREPARED_LOCAL と ARMED_CAS で
         resume 規則を分ける。**`lastConfirmedHash` は client fingerprint（contentHashV2 domain）であり、
         serverHash と比較してはならない**（Rev3c で fingerprint domain を統一した結果、
         optional 非対称 story では serverHash と永久に一致せず Case B が死んでいた）。

           PREPARED_LOCAL: `server.rev === lastConfirmedRev`（**rev が CAS authority**）
                           AND 現在 local の client hash === intendedCanonicalHash
                           → strict CAS を 1 回だけ resume。serverHash は要求しない。
           ARMED_CAS     : fresh GET が ARM 時の pre-state と完全一致
                           （`server.rev === preServerRev` AND `server.hash === preServerHash`）
                           AND 現在 local の client hash === outgoingV2Hash → resume once（強い規則を維持）。
         いずれも server.rev が進んでいれば HOLD / local が intended(outgoing) から動いていれば HOLD。 */
      if (rec.state === F697P_ARMED){
        var armedHash = String(rec.outgoingV2Hash || '');
        if (!armedHash) return holdX('ARMED_WITHOUT_OUTGOING_HASH', { serverRev: j.rev });
        if (j.rev === rec.preServerRev && sh === String(rec.preServerHash || '')){
          return f697pVerifyLocalThenResume(id, rec, j.rev, armedHash, 'ARMED_CAS');
        }
        return holdX('SERVER_MOVED', { serverRev: j.rev, serverHash: sh.slice(0, 16),
                                       preServerRev: (rec.preServerRev == null ? null : rec.preServerRev),
                                       from: 'ARMED_CAS' });
      }
      if (rec.state === F697P_PREPARED && j.rev === rec.lastConfirmedRev){
        return f697pVerifyLocalThenResume(id, rec, j.rev, String(rec.intendedCanonicalHash), 'PREPARED_LOCAL');
      }
      /* ---- Case C: server が別の rev/hash へ進んだ → auto write 禁止 ---- */
      return holdX('SERVER_MOVED', { serverRev: j.rev, serverHash: sh.slice(0, 16),
                                                  lastConfirmedRev: rec.lastConfirmedRev });
  }

  function f697pBoot(tries){
    tries = tries || 0;
    if (!f697pEnabled()) return;                    /* ★OFF / kill: storage 0 / GET 0 / resume 0 */
    if (f697pReconciled) return;
    var again = function(){
      if (tries < F697P_BOOT_TRIES){
        try { setTimeout(function(){ try { f697pBoot(tries + 1); } catch(e){} }, F697P_BOOT_MS); } catch(e){}
      }
    };
    var id = storyId();
    if (!id) return again();                        /* document bind 前 */
    var rec = f697pRead(id);
    if (!rec) return;                               /* journal 無し = 従来挙動（read 1 回・write 0・GET 0） */
    /* ■■BCJ②（BASE-COMMIT-JOURNAL・GPT #127-KY 修正②・kill: v292DfixBCJ2Off='1'）
       いま読めた journal が **この document の commit 経路が書いたもの（生バイト一致）** なら、boot reconcile はそれを扱わない。
       その journal はこの document の通常 commit（ACK / readback / HOLD）が片づける。前の document から残った journal は
       この document が 1 度も書いていないので一致せず、従来どおり reconcile する（別タブが書いた journal も同じ）。 */
    if (lsg('v292DfixBCJ2Off') !== '1' && typeof rec.__f697pRaw === 'string' && f697pDocRaw[String(id)] === rec.__f697pRaw){
      f697pStats.bootSameDocSkipped = (f697pStats.bootSameDocSkipped || 0) + 1;
      try { note({ kind: 'F697P_BOOT_SAME_DOCUMENT_SKIP', id: String(id), state: String(rec.state), inFlight: !!inFlight, tries: tries }); } catch(e){}
      return;
    }
    if (!isLoggedIn()) return again();               /* 未 login では authoritative GET を撃たない */
    /* ★★Rev3c(GPT 裁定 §4): holdCount cap に達していても **safe content-equivalence reconcile**
       だけは cap 判定より前に実施する（holdCount reset 禁止・cap 除外禁止のまま）。
       fresh GET が取れて optional-preserve semantics 込みで equivalent と証明できたときだけ
       CLEARED_STALE_LANDED → sanctioned confirm → journal clear（server write 0 の bookkeeping 収束）。
       differs / compare skipped / GET 失敗は従来どおり cap 適用（journal write 0・resume 0）。 */
    var capped = (((+rec.holdCount) || 0) >= F697P_HOLD_MAX);
    f697pReconciled = true;
    f697pReconcile(id, rec, capped);
  }

  // ---- commit（完全 fire-and-forget） ----
  var inFlight = false, lastSentHash = null;
  /* ■fix781c(サブfix・kill=v292Dfix781cOff): DROPPED COMMIT INTENT の 1 回だけ再スケジュール。
     旧実装は `if (!on() || inFlight) return;` で **in-flight 中に来た commit intent を黙って捨てて**
     いた（再スケジュール 0）。fix697 は自動再送を一切持たない（TIMEOUT_MS=25000 で abort → note のみ）
     ため、捨てられた intent は次の markDirty が来るまで永久に送られない。
     ・fin() 到達時にフラグが立っていれば **既存の markDirty(debounce) 経路へ 1 回だけ**戻す。
     ・network retry ではない（同じ payload の再送ではなく、現在の local を改めて評価し直す）。
     ・無限ループ防止に document 単位の上限を置く。 */
  var f781cPending = false, f781cCount = 0, F781C_MAX = 20;
  /* ■fix729t-L(#125-BW GO_WITH_FIXES 候補・kill v292Dfix729tOff='1'): この document の story の
     title CAS（fix729）と本文 commit を、既存の inFlight / f781cPending の直列化でお互いに待たせる。
     ・title 側は titleLockAcquire で inFlight を取る（本文送信中なら、本文の後片付け〔f781cDrain〕で順番が来る）。
     ・title 送信中に来た本文 commit は、既存どおり f781cPending に回り、title の release 後に 1 回だけ再発火する。
     ・ポーリングはしない。時間で lock を外すことはしない（#125-BX: title の通信が未確定のまま本文を再開させない）。
       title 側の通信（getstory / setstorytitle / readback）はすべて postSaveOnce を通り、既存の TIMEOUT_MS（25 s）で
       abort されて必ず callback が返るので、done → release は必ず 1 回だけ来る。
       それでも release が来ない（想定外の例外など）ときは解放せず安全停止する（本文は local に DIRTY のまま残り、
       次の読み込みで通常どおり commit される）。120 s を超えたら診断用に TITLE_LOCK_STUCK を 1 回だけ記録する。
     ・別 story（セーブ管理で開いていない slot の改名）は lock しない（この document の commit とは無関係）。 */
  var titleLock = null, titleWaiters = [], tlStats = { acquired: 0, queued: 0, granted: 0, released: 0, doubleRelease: 0, stuck: 0, deferredCommits: 0 };
  function tlOff(){ return lsg('v292Dfix729tOff') === '1'; }
  function tlGrant(id, cb){
    var me = { id: String(id), t: Date.now(), done: false, timer: null };
    titleLock = me; inFlight = true; tlStats.acquired++;
    var release = function(why){
      if (me.done){ tlStats.doubleRelease = (tlStats.doubleRelease || 0) + 1; return; }
      me.done = true;
      try { if (me.timer) clearTimeout(me.timer); } catch(e){}
      if (titleLock === me){ titleLock = null; inFlight = false; }
      tlStats.released++;
      note({ kind: 'TITLE_LOCK_RELEASE', id: me.id, why: why || 'done', heldMs: Date.now() - me.t });
      f781cDrain();
    };
    /* 診断のみ（解放しない）。 */
    try { me.timer = setTimeout(function(){ if (!me.done){ tlStats.stuck = (tlStats.stuck || 0) + 1; note({ kind: 'TITLE_LOCK_STUCK', id: me.id, heldMs: Date.now() - me.t }); } }, 120000); } catch(e){}
    note({ kind: 'TITLE_LOCK_ACQUIRE', id: me.id });
    try { cb(release); } catch(e){ release('throw'); }
  }
  function titleLockAcquire(id, cb){
    try {
      if (off() || tlOff() || id == null || String(id) !== String(storyId())) { cb(null); return; }
      if (!inFlight && !titleLock){ tlGrant(id, cb); return; }
      tlStats.queued++; titleWaiters.push({ id: String(id), cb: cb });
      note({ kind: 'TITLE_LOCK_QUEUED', id: String(id), bodyInFlight: !!inFlight && !titleLock });
    } catch(e){ try { cb(null); } catch(_){} }
  }
  function tlDrain(){
    try {
      if (inFlight || titleLock || !titleWaiters.length) return false;
      var w = titleWaiters.shift(); tlStats.granted++;
      tlGrant(w.id, w.cb); return true;
    } catch(e){ return false; }
  }
  function f781cDrain(){
    try {
      if (tlDrain()) return;                                 /* ■fix729t-L: 待っている title を先に通す（本文は release 後に再発火） */
      if(!inFlight&&pendingView){
        Promise.resolve().then(pendingView).catch(()=>{})
        pendingView=null
      }
      if (!f781cPending) return;
      f781cPending = false;                                  /* ★consume してから発火（1 回のみ） */
      if (f781cOff()) return;
      if (f781cCount >= F781C_MAX){ note({ kind: 'F781C_CAP_REACHED', count: f781cCount }); return; }
      f781cCount++;
      note({ kind: 'F781C_RESCHEDULE', count: f781cCount });
      markDirty();
    } catch(e){}
  }
  /* ■fix909(S1a): V1 no-op skip の後段。canonical schema2 document で、marker が DIRTY かつ
     current V2 canonical hash != lastConfirmed fingerprint のときだけ、既存 canonicalCommit2 へ 1 回渡す。
     書く条件は canonicalCommit2 側で「fresh server == lastConfirmed（rev と hash）」に限定する（remote ahead では write 0）。 */
  function f909Probe(id, v1Hash, why){
    try {
      f909.probes++;
      if (inFlight){ f909.busy++; if (!f781cOff()) f781cPending = true; return; }
      if (docAuthorityRoute(id) !== 'canonical' || !docAuthoritySchema2(id)){ f909.notCanonical2++; return; }
      var G = g781(); var m = (G && typeof G.marker === 'function') ? G.marker(id) : null;
      if (!m || (m.state !== 'DIRTY_INTENT' && m.state !== 'DIRTY_LOCAL')){ f909.notDirty++; return; }
      var lc = m.lastConfirmed;
      if (!lc || lc.fingerprint == null || typeof lc.serverRev !== 'number'){ f909.noLc++; return; }
      if (f697pRead(id)){ f909.journal++; return; }        /* active journal は既存 reconcile 経路に任せる */
      var p2 = projectionV2(id); if (!p2) return;
      var s2 = null; try { s2 = canonicalString(p2); } catch(e2){ s2 = null; }
      if (s2 == null) return;
      sha256hex(s2, function(v2){
        try {
          if (!v2) return;
          if (v2 === String(lc.fingerprint)){ f909.v2Same++; return; }
          if (inFlight){ f909.busy++; if (!f781cOff()) f781cPending = true; return; }
          f909.fires++;
          note({ kind: 'F909_V2_SIDECAR_DIRTY', id: id, why: why, lcRev: lc.serverRev, v2: String(v2).slice(0, 16) });
          canonicalCommit2(id, v1Hash, 'f909:' + why, { lc: { rev: lc.serverRev, hash: String(lc.fingerprint) } });
        } catch(e3){}
      });
    } catch(e){}
  }
  /* ■fix909b(S1b): fix781 layer1 が「exact document story の canonical key（body + fix743 sidecar）」への
     local write と判定した直後にだけ呼ばれる。既存 markDirty（debounce）へ 1 回予約するだけ。
     fix705 hydrate / fix721 restore / import は native 書込で layer1 を通らないので、ここへ来ない。 */
  function f909bSkip(r){ f909.bridgeSkip[r] = (f909.bridgeSkip[r] || 0) + 1; return false; }
  function canonicalMutation909(id, key){
    try {
      f909.bridgeCalls++;
      if (f909bOff()) return f909bSkip('OFF');
      if (!on()) return f909bSkip('F697_OFF');
      if (!id || storyId() !== String(id)) return f909bSkip('NOT_DOCUMENT_STORY');
      try { var rj = JSON.parse(lsg('v292Dfix721_txn') || 'null');
            if (rj && (rj.phase === 'PREPARED' || rj.phase === 'APPLYING')) return f909bSkip('RESTORE_TXN'); } catch(e1){}
      try { var F5 = window.__v292Dfix705; var st5 = F5 && F5.status && F5.status().state;
            if (!st5 || st5.phase !== 'released' || st5.held !== false) return f909bSkip('F705_NOT_RELEASED'); }
      catch(e2){ return f909bSkip('F705_UNKNOWN'); }
      var G = g781(); var m = (G && typeof G.marker === 'function') ? G.marker(id) : null;
      if (m && (m.state === 'DIVERGED' || m.state === 'BOOTSTRAP_HOLD')) return f909bSkip('MARKER_' + m.state);
      if (inFlight){ f909.bridgeInFlight++; if (!f781cOff()) f781cPending = true; return true; }
      if (pushTimer){ f909.bridgeDup++; return true; }      /* 予約済み: 重複予約しない */
      f909.bridgeScheduled++;
      markDirty();
      return true;
    } catch(e){ return false; }
  }
  function commit(why){
    /* ■fix911 v2: S2_RECONCILE_PENDING 中は新しい save を始めない（自動 reload → boot S2 で収束させる）。 */
    try { var sid912 = storyId(); if (sid912 && f912Pending(sid912)){ f911.reloadWaits.COMMIT_DEFERRED = (f911.reloadWaits.COMMIT_DEFERRED || 0) + 1; return; } } catch(e912){}
    /* ■fix913: boot S2 の roster 書き戻し前は commit を始めない（先に書き戻しを試みる。書き戻し後の markDirty で commit される）。 */
    try { var sid913 = storyId(); if (sid913 && f913StashInProgress(sid913)){ f913.commitWaits++; try { f911ApplyStash('commit'); } catch(eA){} return; } } catch(e913){}
    /* ★★fix721.1(STEP4F.1/RULING31): restore transaction中はshadow/canonical writeを発火させない（読取のみ） */
    try { var __rj = JSON.parse(lsg('v292Dfix721_txn') || 'null');
          if (__rj && (__rj.phase === 'PREPARED' || __rj.phase === 'APPLYING')) return; } catch(e){}
    if (!on()) return;
    /* ■fix781c: in-flight 中の intent は捨てずに「あとで 1 回だけ」へ回す */
    if (inFlight){ if (!f781cOff()) f781cPending = true; return; }
    if (!isLoggedIn()) { stats.skipped++; return; }
    var content = projection();
    if (!content) { stats.skipped++; return; }
    var id = content.id;
    var str = canonicalString(content);
    sha256hex(str, function(localHash){
      if (!localHash) { stats.netFail++; return; }
      if (localHash === lastSentHash){                     // 端末側 no-op skip
        /* ■fix909(S1a): lastSentHash は V1 projection（body + aiInstr）の hash。schema2 の canonical content は
           sidecar 13key を含むので、sidecar だけが変わった commit intent はここで黙って捨てられていた
           （ROSTER307_POST_COMMIT_DIRTY の root cause）。V1 が同じときだけ、V2 hash と fix781 lastConfirmed を 1 回比べる。 */
        if (!f909Off()) f909Probe(id, localHash, why);
        return;
      }
      /* ★★fix718(STEP4B): document authority で write path を分離。
         shadow は以下の既存経路のまま（fresh getstory 追加なし・バイト不変）。 */
      var route = docAuthorityRoute(id);
      if (route === 'canonical'){
        /* ★fix755: schema2 row だけ V2 保存経路。schema1 canonical は従来のまま。 */
        if (docAuthoritySchema2(id)){ canonicalCommit2(id, localHash, why); return; }
        canonicalCommit(id, content, localHash, why); return;
      }
      if (route !== 'shadow'){
        if (route === 'hold') cstats.holds++; else cstats.routedUnknown++;
        note({ kind: 'CANONICAL_AUTHORITY_UNCONFIRMED', id: id, route: route });
        /* ★★fix733: ここも authority 未確定と同じ状態。debounce timer は既に消費されているため
           何もしないと commit intent が silent drop になる。再評価を予約する（network retry ではない）。 */
        revStats.unknownBlocks++;
        pendingIntent = true;
        setDocRevUnknown('ROUTE_' + String(route).toUpperCase());   /* ★fix733: 理由を残して診断可能にする */
        note({ kind: 'AUTHORITY_PENDING', id: id, reason: 'ROUTE_' + String(route).toUpperCase(), localHash: localHash });
        scheduleAuthorityRecheck();
        return;                                            /* 送信 0、dirty は保持 */
      }
      cstats.routedShadow++;
      /* ★★fix733: authority が確定していないなら **送らない**（rev 0 として送らない）。
         commit intent は捨てず AUTHORITY_PENDING として再評価を予約する。 */
      if (!resolveDocRev(id, localHash)){
        revStats.unknownBlocks++;
        pendingIntent = true;
        note({ kind: 'AUTHORITY_PENDING', id: id, reason: docRevSource, epoch: authorityEpoch, localHash: localHash });
        scheduleAuthorityRecheck();
        return;                                            /* write 0 */
      }
      pendingIntent = false;
      var baseRev = docBaseRev;                            // ★KNOWN のときだけ数値（cache は再読しない）
      var mid = 'ps:' + id + ':' + baseRev + ':' + localHash;   // ★BLOCKER2
      var payload = { op: 'putstory', id: id, baseStoryRev: baseRev,
                      record: content, shadow: true, mid: mid,
                      clientMeta: { device: (navigator.userAgent || '').slice(0, 60), build: BUILD } };
      if (titleLock){ tlStats.deferredCommits++; if (!f781cOff()) f781cPending = true; return; }   /* ■fix729t-L */
      inFlight = true; stats.commits++;
      g781InFlight(id, localHash);                           /* ■fix781: 送信開始を durable 化（shadow 経路） */
      var ac = null, timer = null;
      try { ac = new AbortController(); timer = setTimeout(function(){ try { ac.abort(); } catch(e){} }, TIMEOUT_MS); } catch(e){}
      var opts = { method: 'POST', headers: authHeaders(payload), body: JSON.stringify(payload) };
      if (ac) opts.signal = ac.signal;
      sz1Send(payload, opts, function(){ return fetch(proxyUrl() + '/save', opts); }).then(function(res){   /* ★STORYSIZE1 */
        return res.json().then(function(j){ return { status: res.status, j: j }; });
      }).then(function(r){
        inFlight = false; if (timer) clearTimeout(timer);
        g781Settle(id);                                        /* ■fix781 / ■fix781c: 後片付けは microtask（confirm の後） */
        var j = r.j || {};
        if (r.status === 200 && j.ok){
          lastSentHash = localHash;
          lineageBaseHash = localHash;                     /* ★fix733: server 側に載ったことが確定した内容 */
          if (j.noop) stats.noop++; else stats.ok++;
          if (j.serverHash && j.serverHash === localHash){ stats.parityPass++; }
          else { stats.parityFail++; note({ kind: 'PARITY_FAIL', id: id, rev: j.rev, localHash: localHash, serverHash: j.serverHash || null, why: why }); }
          /* ★STEP3C SUCCESS LEDGER: 成功も1行だけ記録（type/why/baseRev/serverRev/hash のみ） */
          note({ kind: 'SUCCESS', type: (j.noop ? 'NOOP' : 'OK'), id: id, why: why,
                 baseRev: baseRev, serverRev: (typeof j.rev === 'number' ? j.rev : null),
                 localHash: localHash, serverHash: j.serverHash || null, replayed: (j.replayed === true) });
          if (typeof j.rev === 'number') advanceDocRev(id, j.rev);   // 200 normal / 200 noop
          /* ■fix781: ACK 済み事実の durable 化（shadow 200 / noop） */
          g781Confirm(id, (typeof j.rev === 'number' ? j.rev : null), localHash);
          try { bk1Saved(payload, r.status, j); } catch(eB){}   /* ★BKLESS1: shadow の putstory（postSaveOnce を通らない）も同じ口へ */
          return;
        }
        if (r.status === 409 && j.conflict){
          if (j.serverHash && j.serverHash === localHash){
            stats.seedEquivalent++;                         // ★SEED_EQUIVALENT: doc rev 採用可・retry 0・UI 0
            if (typeof j.serverRev === 'number') advanceDocRev(id, j.serverRev);
            lastSentHash = localHash;
            lineageBaseHash = localHash;                    /* ★fix733: server と同一内容が確定 */
            /* ■fix781: SEED_EQUIVALENT も「server 側に同一内容が載っている」確定事実 */
            g781Confirm(id, (typeof j.serverRev === 'number' ? j.serverRev : null), localHash);
            note({ kind: 'SEED_EQUIVALENT', id: id, serverRev: j.serverRev });
          } else {
            stats.shadowConflict++;                         // ★SHADOW_CONFLICT: marker 不変・retry 0・UI 0
            /* ★★fix733(RULING89 §20): blind rev seed 0 / same payload retry 0 は維持。
               ただし「今持っている base が古い」ことは確定したので authority は invalidate してよい。
               次の write 需要で fresh authority を取り直す（rev だけ更新して stale local を送ることはしない）。 */
            invalidateDocRevAuthority('409-shadow-conflict', id);
            note({ kind: 'SHADOW_CONFLICT', id: id, baseRev: baseRev,
                   serverRev: (typeof j.serverRev === 'number' ? j.serverRev : null),
                   localHash: localHash, serverHash: j.serverHash || null });
          }
          return;
        }
        /* ★fix838: conflict が付かない 409 は「契約 / 状態の恒久的な拒否」であって通信障害ではない。
           netFail に混ぜると「再試行で直る障害」と区別できなくなる。分類と counter だけ分ける。
           送るか送らないかの判断・retry 方針・UI は 1 つも変えない。 */
        if (r.status === 409 && !f838Off()){
          stats.contractFail = (stats.contractFail || 0) + 1;
          note({ kind: 'CONTRACT_409', id: id, errorCode: j.errorCode || null });
          return;
        }
        stats.netFail++;
        note({ kind: 'HTTP_' + r.status, id: id, errorCode: j.errorCode || null });
      })['catch'](function(e){
        inFlight = false; if (timer) clearTimeout(timer);
        g781Settle(id);                                        /* ■fix781 / ■fix781c: 後片付けは microtask（confirm の後） */
        stats.netFail++;
        note({ kind: 'NET_FAIL', id: id, msg: String((e && e.message) || e).slice(0, 60) });
      });
    });
  }

  // ---- debounce（fix402 と別タイマー・同定数） ----
  var pushTimer = null, firstDirtyTs = 0;
  function markDirty(){
    if (!on()) return;
    var now = Date.now();
    if (!firstDirtyTs) firstDirtyTs = now;
    if (pushTimer) clearTimeout(pushTimer);
    var wait = DEBOUNCE_MS;
    if (now - firstDirtyTs >= MAXWAIT_MS) wait = 0;
    pushTimer = setTimeout(function(){ pushTimer = null; firstDirtyTs = 0; commit('debounce'); }, wait);
  }

  /* ■fix928（BUNDLE26・GPT #127-CX、kill: v292Dfix928Off='1'）オフライン復帰の自動保存。
     いままで：オフライン中の保存失敗（getstory が届かない等）の後、debounce の予約は消費済みで、
       次の内容変更か再読込まで送られなかった（hs5 OF3b）。
     ここでは新しい送信経路を作らない。次の契機で **既存の commit('online-resume') を 1 回**呼ぶだけ：
       ① window 'online'　② visibilitychange（visible）　③ 通信失敗の後の限られた再試行（15s → 60s → 5min・最大 3 回）
     送る・送らないの判断は、既存の commit（fix781 marker・fix705 authority・f910Check・CAS・fix924）がそのまま行う。
     呼ばない条件：marker が DIRTY 以外（CLEAN・DIVERGED・BOOTSTRAP_HOLD）／KEEP_LOCAL 中／409・canonHold／
       fix705 が released でない／送信中・debounce 予約中／ログインしていない／navigator.onLine === false。
     409（CAS 競合）・hold の後は再試行を予約しない（予約済みのものも取り消す）。成功で回数を戻す。 */
  function f928Off(){ return lsg('v292Dfix928Off') === '1'; }
  var F928_DELAYS = [15000, 60000, 300000];
  var F928_NETFAIL = { C_GETSTORY_FAIL: 1, C2_GETSTORY_FAIL: 1, CANONICAL_WRITE_AMBIGUOUS: 1, NET_FAIL: 1 };
  var F928_OK = { CANONICAL_COMMIT_OK: 1, CANONICAL_COMMIT_CONFIRMED_BY_READBACK: 1, CANONICAL_CONVERGED_AFTER_CONFLICT: 1, SUCCESS: 1, SEED_EQUIVALENT: 1,
                  CANONICAL_CONVERGED_NO_WRITE: 1, F910_NO_LOCAL_PROGRESS: 1, F927_KEEP_LOCAL_PAUSED: 1 };   /* 収束・write 0 で解決 */
  var F928_STOP = { CANONICAL_WRITE_CONFLICT: 1, CANONICAL_409: 1, CONTRACT_409: 1, SHADOW_CONFLICT: 1, F924_CONFLICT_PROTECTED: 1,
                    CANONICAL_ROW_MISSING: 1, CANONICAL_AUTHORITY_DRIFT: 1, CANONICAL_WRITE_UNSETTLED: 1,
                    F697P_HOLD_CONFLICT: 1, BOOTSTRAP_CONTENT_DIVERGENCE: 1, AV2_CANONICAL_HELD: 1 };
  var f928 = { tries: 0, timer: null, timerId: null, scheduled: 0, fired: {}, skipped: {}, stops: 0, resets: 0, last: null,
              netFail: false,      /* 未解決のネットワーク失敗がある（online／visible はこのときだけ動く） */
              busyUntil: 0 };      /* f928 が呼んだ commit の結果待ち（重複した契機を 1 本にまとめる） */
  function f928Cancel(why){
    if (f928.timer){ try { clearTimeout(f928.timer); } catch(e){} f928.timer = null; f928.timerId = null; f928.last = { cancel: why, t: Date.now() }; }
  }
  function f928OnNote(row){
    if (!row || !row.kind || f928Off()) return;
    var k = String(row.kind);
    if (F928_OK[k]){ if (f928.tries || f928.timer){ f928.resets++; } f928.tries = 0; f928.netFail = false; f928.busyUntil = 0; f928Cancel('OK:' + k); return; }
    if (F928_STOP[k] || /^F910_.*HOLD/.test(k) || /^C2?_HTTP_4\d\d$/.test(k) || /^C2?_GETSTORY_HTTP_4\d\d$/.test(k) || /^HTTP_4\d\d$/.test(k)){ f928.stops++; f928.netFail = false; f928.busyUntil = 0; f928Cancel('STOP:' + k); return; }
    var net = !!F928_NETFAIL[k] || /^C2?_HTTP_(5\d\d|0)$/.test(k) || /^C2?_GETSTORY_HTTP_(5\d\d|0)$/.test(k) || /^HTTP_(5\d\d|0)$/.test(k);
    if (!net) return;
    f928.netFail = true; f928.busyUntil = 0;
    if (f928.timer) return;                                      /* 予約済み：重ねない */
    if (f928.tries >= F928_DELAYS.length){ f928.skipped.BUDGET = (f928.skipped.BUDGET || 0) + 1; return; }
    var d = F928_DELAYS[f928.tries]; f928.tries++; f928.scheduled++;
    var sid = null; try { sid = storyId(); } catch(e){}
    f928.timerId = sid;
    f928.timer = setTimeout(function(){ f928.timer = null; var t = f928.timerId; f928.timerId = null;
      try { if (t && storyId() !== t){ f928Skip('STORY_CHANGED', 'retry'); return; } } catch(e){}
      f928Fire('retry'); }, d);
    f928.last = { scheduled: d, n: f928.tries, after: k, t: Date.now() };
    try { LEDGER.push({ kind: 'F928_RETRY_SCHEDULED', id: row.id || sid, n: f928.tries, ms: d, after: k, t: Date.now() }); while (LEDGER.length > LEDGER_CAP) LEDGER.shift(); } catch(e){}
  }
  function f928Skip(why, src){
    f928.skipped[why] = (f928.skipped[why] || 0) + 1; f928.last = { skip: why, src: src, t: Date.now() };
    return false;
  }
  function f928Fire(src){
    try {
      if (f928Off()) return f928Skip('OFF', src);
      if (!f928.netFail) return f928Skip('NO_NET_FAIL', src);                 /* 直前の commit がネットワーク失敗のときだけ */
      if (Date.now() < f928.busyUntil) return f928Skip('BUSY', src);           /* online・visible・timer の重複は 1 本に */
      if (!on()) return f928Skip('ENGINE_OFF', src);
      try { if (navigator.onLine === false) return f928Skip('NAVIGATOR_OFFLINE', src); } catch(e0){}
      var id = storyId(); if (!id) return f928Skip('NO_STORY', src);
      if (!isLoggedIn()) return f928Skip('NOT_LOGGED_IN', src);
      try { var rj = JSON.parse(lsg('v292Dfix721_txn') || 'null');
            if (rj && (rj.phase === 'PREPARED' || rj.phase === 'APPLYING')) return f928Skip('RESTORE_TXN', src); } catch(e1){}
      try { var F5 = window.__v292Dfix705; var st5 = F5 && F5.status && F5.status().state;
            if (!st5 || st5.phase !== 'released' || st5.held !== false) return f928Skip('F705_NOT_RELEASED', src); }
      catch(e2){ return f928Skip('F705_UNKNOWN', src); }
      if (canonHold[id]) return f928Skip('CANON_HOLD', src);
      var G = g781(); var m = (G && typeof G.marker === 'function') ? G.marker(id) : null;
      if (!m) return f928Skip('NO_MARKER', src);
      if (m.userChoice && m.userChoice.kind === 'KEEP_LOCAL') return f928Skip('KEEP_LOCAL', src);
      if (m.state !== 'DIRTY_INTENT' && m.state !== 'DIRTY_LOCAL') return f928Skip('MARKER_' + m.state, src);
      if (inFlight) return f928Skip('IN_FLIGHT', src);
      if (pushTimer) return f928Skip('DEBOUNCE_PENDING', src);
      f928.fired[src] = (f928.fired[src] || 0) + 1; f928.last = { fire: src, t: Date.now() }; f928.busyUntil = Date.now() + 30000;
      try { LEDGER.push({ kind: 'F928_RESUME', id: id, src: src, t: Date.now() }); while (LEDGER.length > LEDGER_CAP) LEDGER.shift(); } catch(e3){}
      commit('online-resume');
      return true;
    } catch(e){ return f928Skip('ERROR', src); }
  }
  try {
    window.addEventListener('online', function(){ setTimeout(function(){ try { f928Fire('online'); } catch(e){} }, 300); }, false);
    document.addEventListener('visibilitychange', function(){
      try { if(document.hidden){openFrame=false;relay.away();openingProof?.()} viewLease() } catch(e){}
      try { if (document.visibilityState === 'visible') setTimeout(function(){ try { f928Fire('visible'); } catch(e){} }, 300); } catch(e){}
    }, false);
  } catch(e){}

  /* ■LSF1（laneSAVE1・GPT #127-TN P1 B1、kill: v292DfixLSF1Off='1'）画面を離れる時の保存の前倒し。
     いままで: 🏠 以外（URL・タブの切り替え・アプリの切り替え・タブを閉じる）で離れると、fix697 の 12 秒の保存予約（pushTimer）が
       送られないまま残った（laneSAVEDEL の実測: 4 ターン遊んで URL でホーム → クラウド 0 ターン）。
     ここでは visibilitychange（hidden）と pagehide を「補助の契機」としてだけ使う: 保存の予約があれば、その予約を今すぐ既存の
       commit 経路で始める（flushForNav と同じ。新しいタイマー・新しい送信経路・sendBeacon・keepalive は使わない）。
       予約が無い（送信中・送るものが無い）なら何もしない。送れたかどうかは既存の marker が持つ（届かなければ DIRTY のまま。
       次に開いた時に fix895 が送る）。端末の本文には触らない。 */
  function lsf1Off(){ return lsg('v292DfixLSF1Off') === '1'; }
  var lsf1 = { fired: 0, skipped: 0, last: null };
  function lsf1Flush(src){
    try {
      if (lsf1Off() || !on()) return false;
      if (!pushTimer){ lsf1.skipped++; return false; }
      try { clearTimeout(pushTimer); } catch(e0){} pushTimer = null; firstDirtyTs = 0;
      lsf1.fired++; lsf1.last = { src: src, t: Date.now() };
      try { LEDGER.push({ kind: 'LSF1_FLUSH', id: storyId(), src: src, t: Date.now() }); while (LEDGER.length > LEDGER_CAP) LEDGER.shift(); } catch(e1){}
      commit('lifecycle-' + src);
      return true;
    } catch(e){ return false; }
  }
  try {
    document.addEventListener('visibilitychange', function(){ try { if (document.visibilityState === 'hidden') lsf1Flush('hidden'); } catch(e){} }, false);
    window.addEventListener('pagehide', function(){ lsf1Flush('pagehide'); }, false);
  } catch(e){}

  /* ■SN1(a)（2026-10-11, GPT #125-CY, kill: v292DfixSN1aOff='1'）flushForNav(maxMs) → Promise<{ok, why, ms}>
     アプリ内の物語切替・HOME 遷移の直前に呼ぶ。予約中（pushTimer）の commit を既存の commit 経路ですぐ始め、
     server の ACK（fix781 marker が CLEAN になる = g781Confirm）を最大 maxMs 待つ。
     ・保存先は今の document の story（storyId()）。遷移先へは切り替わらない（遷移は待ちの後）。
     ・authority 未確定・DIVERGED・409 などは既存 commit の判定のまま（ここで迂回しない）→ ok:false。
     ・maxMs を超えたら ok:false（timeout）。保存完了とはみなさない。marker は DIRTY のまま残り、再訪時に fix895 が拾う。
     ・新しいキュー・Store・retry は作らない。in-flight 中の intent は既存 fix781c がまとめる。 */
  function sn1Marker(id){ try { var m = JSON.parse(lsg('v292Dfix402_f781g_' + id) || 'null'); return (m && typeof m === 'object') ? m : null; } catch(e){ return null; } }
  /* ★SN1c（2026-12-03, kill: v292DfixSN1cOff='1' → SN1(a) のまま）🏠 で離れる時の「保存の途中切れ」対策。
     いままで: (1) 送信中（getstory → putcanonical → 読み戻し）でも 3 s で打ち切って遷移していた → 保存の途中で document が
       消え、marker が DIRTY_LOCAL + inFlightSave のまま残った（次に開くまでクラウドが古い・ホームは IN_FLIGHT_SAVE で止まる）。
       (2) 送信中に後から書込（sidecar / S.save）があると、確定後も DIRTY のまま fix781c が 12 s の予約（pushTimer）を
       作り直すが、flushForNav はそれを送らずに NOT_CONFIRMED で返していた。
     ここでは: (A1) 送信が終わって CLEAN でなく、作り直された予約（pushTimer）があるときだけ、その予約を今すぐ既存の
       commit('nav-flush') で始める（1 回の flushForNav につき最大 1 回。予約の前倒しであって新しい送信ではない）。
       (A2) 期限に達した時点で送信中（または A1 の再送を始めた）なら、期限を 1 回だけ合計 8 s まで延ばす（上限 10 s は維持）。
     新しいキュー・retry・送信経路・CAS の変更は無い。NOTHING_PENDING / NOT_SENT の判定は変えない。 */
  var SN1C_EXT_MS = 8000;
  /* ★SN1c 段階（保存の経路の変更なので実機の関門の後に既定 ON）: SN1C_GO=false の間は試験の鍵 v292DfixSN1cOn='1' の端末だけ。kill が最優先。 */
  var SN1C_GO = true;    /* 12-03 GPT #127-ZN N1 条件付き GO（例外時の 11 秒の安全網・二重送信なし・未同期の保持を最終版で確認）→ 全端末・全アカウント既定 ON */
  function sn1cActive(){ if (lsg('v292DfixSN1cOff') === '1') return false; return SN1C_GO === true || lsg('v292DfixSN1cOn') === '1'; }
  function flushForNav(maxMs){
    var t0 = Date.now(); maxMs = Math.max(500, Math.min(10000, +maxMs || 3000));
    return new Promise(function(resolve){
      var id = null; try { id = storyId(); } catch(e){}
      if (lsg('v292DfixSN1aOff') === '1' || !on() || !id) { resolve({ ok: false, why: !id ? 'NO_STORY' : 'OFF', ms: 0 }); return; }
      var m0 = sn1Marker(id);
      if (!pushTimer && !inFlight && (!m0 || m0.state === 'CLEAN')) { resolve({ ok: true, why: 'NOTHING_PENDING', ms: 0 }); return; }
      if (pushTimer) { try { clearTimeout(pushTimer); } catch(e){} pushTimer = null; firstDirtyTs = 0; commit('nav-flush'); }
      var sawFlight = inFlight, reconciled=false;
      var c = sn1cActive() ? { retry: 0, tR: 0, sawR: false, ext: 0 } : null;   /* ★SN1c: null = 従来どおり（kill・段階の外） */
      var nt = function(row){ if (c){ row.sn1cRetry = c.retry; row.sn1cExt = c.ext; } note(row); };
      (function poll(){
        var m = sn1Marker(id), ms = Date.now() - t0;
        if (inFlight) { sawFlight = true; if (c && c.retry) c.sawR = true; }
        if (!inFlight && !pushTimer && m && m.state === 'CLEAN') { nt({ kind: 'SN1_NAV_FLUSH', id: id, ok: true, ms: ms }); resolve({ ok: true, why: 'ACK', ms: ms }); return; }
        if (sawFlight && !reconciled && !inFlight && !pushTimer && editMode==='owned' && editable(id) && m && m.state==='DIRTY_LOCAL' && m.lastConfirmed && !m.inFlightSave) {
          reconciled=true; f898Eval('ack-same'); setTimeout(poll,100); return;
        }
        if (!inFlight && !pushTimer && ms >= 600 && !sawFlight) { nt({ kind: 'SN1_NAV_FLUSH', id: id, ok: false, why: 'NOT_SENT', state: m && m.state, ms: ms }); resolve({ ok: false, why: 'NOT_SENT', state: m && m.state, ms: ms }); return; }
        /* ★SN1c A1: 送信は終わったが CLEAN でなく、fix781c が予約を作り直した → その予約を今すぐ 1 回だけ送る */
        if (c && !c.retry && !inFlight && sawFlight && pushTimer && !(m && m.state === 'CLEAN')) {
          try { clearTimeout(pushTimer); } catch(e){} pushTimer = null; firstDirtyTs = 0;
          c.retry = 1; c.tR = Date.now();
          note({ kind: 'SN1C_NAV_RETRY', id: id, state: m && m.state, ms: ms });
          try { commit('nav-flush'); } catch(eR){}   /* ★SN1c（独立レビュー 中1）: 例外で poll が止まり遷移しなくなるのを防ぐ */
          setTimeout(poll, 100); return;
        }
        /* ★SN1c: 再送を始めた直後は、送信が始まるまで（最大 600 ms）NOT_CONFIRMED と判定しない（NOT_SENT と同じ猶予） */
        var rWait = !!(c && c.retry && !c.sawR && !inFlight && (Date.now() - c.tR) < 600);
        if (!inFlight && sawFlight && ms >= 200 && !rWait && !(m && m.state === 'CLEAN')) { nt({ kind: 'SN1_NAV_FLUSH', id: id, ok: false, why: 'NOT_CONFIRMED', state: m && m.state, ms: ms }); resolve({ ok: false, why: 'NOT_CONFIRMED', state: m && m.state, ms: ms }); return; }
        if (ms >= maxMs) {
          /* ★SN1c A2: 期限の時点で送信中（または再送を始めた）なら、1 回だけ合計 8 s まで待つ（上限 10 s は維持） */
          if (c && !c.ext && (inFlight || c.retry) && maxMs < SN1C_EXT_MS) { c.ext = 1; maxMs = SN1C_EXT_MS; setTimeout(poll, 100); return; }
          nt({ kind: 'SN1_NAV_FLUSH', id: id, ok: false, why: 'TIMEOUT', ms: ms }); resolve({ ok: false, why: 'TIMEOUT', state: m && m.state, ms: ms }); return;
        }
        setTimeout(poll, 100);
      })();
    });
  }

  // ---- トリガ1: S.save 相乗り ----
  /* ★★fix724(RULING37 §21-C): SAVE_CHAIN_TRUNCATED_AT_FEATURES_JS_FOR_NAMED_SLOTS 対策。
     ■何が起きていたか（RULING37 で確定した root cause）
       features.js(fix30) の S.save wrapper は named slot（chr6_slot_*）のとき
       inner を呼ばずに自分で lsSet して return する。
       → features.js より **内側** に install された層は、実 story の save で丸ごと飛ばされる。
       fix697 は内側に居たため markDirty が一度も発火しなかった（production 実測）。
     ■修正方針（fix444 world-law と同型・実績のある方式）
       (1) 冪等ガードを S 側フラグ → **関数側マーカー S.save.__f697** へ移す。
       (2) 低頻度 interval で「マーカーが消えていたら再 wrap」する。
           → 後から誰かが上に被せても、fix697 は必ず **最外殻へ戻る**＝truncation の外へ出る。
       (3) 内側関数の own props を全継承する（fix419c 教訓。__f444 等を隠さない）。
       (4) **多重 wrap しても markDirty は 1 save につき 1 回だけ**にする（depth ガード）。
           GPT裁定 §22 の「markDirty 二重発火 0 / commit storm 0」を構造で保証する。
     ■やらないこと
       ・features.js を書き換えない（named slot の保存経路には一切触れない）
       ・S.__f697wrapped は後方互換で書き続けるが **判定には使わない**
       ・bind しない（fix444 と同じく this を素通しする） */
  var REARM_MS = 2000;                    /* GPT裁定 RULING38 §Q3: 2000ms APPROVED（5000 へ落とさない） */
  var saveDepth = 0;
  var myWrapper = null;                   /* ★identity。marker だけに頼らない（後述） */
  var wrapStats = { installs: 0, rearmChecks: 0, marks: 0, skippedNoChange: 0, retitleCalls: 0, retitled: 0 };   /* fix809 */

  /* ★★fix724(RULING38 §STOP): BLOCKED SAVE で false-dirty を作らない。
     fix600/fix635 の new-story-guard は「保存を通さない」= inner が body を書かずに return する。
     最外殻の fix697 が無条件に markDirty すると、書かれていない保存で commit が走ってしまう。
     → **この save で story body が実際に変化したときだけ** markDirty する。
     読むのは current document の body key 1 本だけ（storage write 0 / network 0）。 */
  function bodySnapshot(){
    try { var id = storyId(); if (!id) return null; return lsg(keyOf(id)); } catch(e){ return null; }
  }

  function wrapSave(){
    try {
      var S = (typeof window.__chronicleGetState === 'function') ? window.__chronicleGetState('fix697')
            : (window.S || null);
      if (!S || typeof S.save !== 'function') return false;
      /* ★★identity ガード（marker ガードでは不十分）:
         fix444/fix445 は inner の own props を全継承するため、__f697 マーカーだけを見ると
         「fix444 の wrapper に複写された __f697」を自分だと誤認し、fix697 層が内側に埋まったまま
         再装着されない。したがって **関数 identity** で判定する。 */
      if (S.save === myWrapper) return true;
      var os = S.save;
      var w = function(){
        var top = (saveDepth === 0);
        var before = top ? bodySnapshot() : null;
        saveDepth++;
        try { return os.apply(this, arguments); }
        finally {
          saveDepth--;
          if (saveDepth === 0){                 /* ★最外殻の層でだけ判定。層が二重でも 1 回 */
            try {
              var after = bodySnapshot();
              if (after !== before){
                /* ■fix809(FRESH_STORY_TITLE_CANONICAL_MISMATCH A 型・GPT 裁定 深夜201 GO_A-I):
                   fresh story の placeholder title（'新しい物語'）を、body 付き初回 commit より **前** に確定させる。
                   fix526.retitle(false) は boot で毎回走っている純関数由来・冪等・placeholder 0 件なら meta 1 回の
                   JSON.parse で即 return。title が最初の body 付き PUT に同乗するので server write +0・hash authority 変更 0。
                   失敗/不在/kill は無視（従来どおり markDirty のみ）。kill = v292Dfix809Off=1（v292Dfix526Off=1 でも停止）。 */
                try { if (lsg('v292Dfix809Off') !== '1'){ var R809 = window.__v292Dfix526;
                      if (R809 && typeof R809.retitle === 'function'){ wrapStats.retitleCalls++; var r809 = R809.retitle(false);
                        if (r809 && r809.renamed > 0) wrapStats.retitled += r809.renamed; } } } catch(e809){}
                wrapStats.marks++; markDirty();
              }
              else { wrapStats.skippedNoChange++; }
            } catch(e){}
          }
        }
      };
      /* ★★fix724(RULING38 §STOP: wrapper ping-pong 防止) MARKER UNION。
         fix419c の教訓どおり inner の own props を全継承するが、それだけでは足りない。
         ・fix444 の再装着条件は `S.save.__f444` の有無（関数側マーカー）。
         ・自分より外に「props を継承しない wrapper」（fix399/fix402/fix427/… ）が
           1 枚でも挟まると __f444 が消え、fix444 が再 wrap → 自分が埋没 → 自分も再 wrap …
           と 2 秒ごとに層が増え続ける（実測で再現した）。
         → **一度でも見たマーカーは落とさない**（os の props ∪ 直前の自分の props）。
           これで fix444 の guard は満たされ続け、ping-pong が止まる。 */
      try { var ks = Object.keys(os); for (var i = 0; i < ks.length; i++){ try { w[ks[i]] = os[ks[i]]; } catch(e2){} } } catch(e3){}
      try { if (myWrapper){ var pk = Object.keys(myWrapper);
              for (var j = 0; j < pk.length; j++){ try { if (w[pk[j]] === undefined) w[pk[j]] = myWrapper[pk[j]]; } catch(e4){} } } } catch(e5){}
      w.__f697 = true;                          /* 観測用マーカー（判定には使わない） */
      myWrapper = w;
      S.save = w;
      S.__f697wrapped = true;                   /* 後方互換のみ。判定に使わない */
      wrapStats.installs++;
      try { console.log(TAG, 'S.save wrapped (shadow trigger, re-armable)'); } catch(e){}
      return true;
    } catch(e){ return false; }
  }
  wrapSave();
  try { setInterval(function(){ wrapStats.rearmChecks++; try { wrapSave(); } catch(e){} }, REARM_MS); } catch(e){}

  // ---- トリガ2: sidecar 指紋 poll（read-only・aiInstr/genderMap 変更を拾う） ----
  var lastFp = null, pollTimer = null;
  function f697qOff(){ try { return lsg('v292Dfix697qOff') === '1'; } catch(e){ return false; } }
  function fnv1a32(str){ var h = 0x811c9dc5; for (var i = 0; i < str.length; i++){ h ^= str.charCodeAt(i); h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0; } return h.toString(16); }
  function fp(){
    var id = storyId(); if (!id) return null;
    var a = readAiInstr(id) || '';          /* ★STEP3C: genderMap は projection に入らないので指紋対象外 */
    var base = a.length + ':' + a.slice(0, 80);
    /* ■fix781b(サブfix・kill=v292Dfix781bOff): SIDECAR DIRTY TRIGGER GAP の最小手当。
       schema2 の canonical content は sidecar 13key（fix743 S2_FIELDS）を含むのに、
       この poll は aiInstr 1 本しか指紋化していなかった。残り 12key
       （relations / charStates / charFlags / pendingDice / states77 / roster307 /
        turnSummaryOverrides / chapterTitles / sceneBreaks / sceneSummaries / coverSeed）
       は content_hash を動かすのに専用トリガが無く、次の S.save に相乗りしない限り
       永久に commit されなかった（= 「turn 同数で sidecar だけ先行」が送信すらされない）。
       ・key mapping は fix743.keysFor を **読むだけ**（新 serializer を作らない）。
       ・指紋の作り方は既存 base と同じ「長さ + 先頭数十文字」だけ（canonical hash ではない）。
       ・781bOff='1' のとき戻り値は従来と byte 同一。 */
    /* ■fix697q（2026-09-27・kill=v292Dfix697qOff）: BODY DIRTY TRIGGER GAP。
       body（chr6_slot_<id>）の変更は S.save 相乗り（トリガ1）だけが拾っていたが、S.save は多数の module が
       時間差で包み直すため、起動直後の 1 手目の保存がその瞬間 fix697 の層を通らないことがある
       （offline E2E で実測: 表示から 210 秒以上 cloud 0。3 回中 1 回。旧 origin でも同型）。以後保存が無いと永久に commit されない。
       → body も poll の指紋に入れる（長さ + 全体の FNV-1a 32bit。canonical hash ではない＝変化検知専用）。
         commit の判定・CAS・authority は markDirty → commit の既存経路のまま（新しい送信経路は作らない）。 */
    if (!f697qOff()){
      var bv = null; try { bv = lsg(keyOf(id)); } catch(eq){ bv = null; }
      base += '|body=' + (bv == null ? 'n' : (bv.length + ':' + fnv1a32(bv)));
    }
    if (f781bOff()) return base;
    var K = null;
    try { var C = window.__v292DfixCC2; if (C && typeof C.keysFor === 'function') K = C.keysFor(String(id)); }
    catch(e){ K = null; }
    if (!K) return base;
    var names = [], n;
    for (n in K){ if (Object.prototype.hasOwnProperty.call(K, n)) names.push(n); }
    names.sort();                                        /* 決定的な順序（列挙順に依存しない） */
    var out = base;
    for (var i = 0; i < names.length; i++){
      var kk = String(K[names[i]]);
      if (kk === keyOf(id)) continue;                    /* body は S.save 側トリガが既に見ている */
      var v = null; try { v = lsg(kk); } catch(e2){ v = null; }
      out += '|' + names[i] + '=' + (v == null ? 'n' : (v.length + ':' + v.slice(0, 24)));
    }
    return out;
  }
  /* ■fix697q: 基準の指紋を読み込み時に 1 回取る（最初の poll より前に起きた保存も差分として拾う）。read-only。 */
  var f697qBaseTries = 0;
  function f697qBaseline(){
    try {
      if (f697qOff() || lastFp != null) return;
      var f0 = on() ? fp() : null;           /* storyId（__chronicleDocumentStoryKey）が立つ前は null */
      /* ■fix697q2（GPT #127-CK・B）：sidecar のキーを返す fix743（__v292DfixCC2.keysFor）が読み込まれる前に基準を取ると、
         最初の poll で指紋が変わったと誤判定して、開いてから約 30 秒後に変化のない commit が走る。
         fix743 が使えるようになってから（または fix781b が OFF のとき）基準を取る。最大 10 秒待って、それでも無ければ従来どおり。
         kill: v292Dfix697q2Off='1'。 */
      var q2Off = false; try { q2Off = lsg('v292Dfix697q2Off') === '1'; } catch(eQ){}
      var ccReady = q2Off || f781bOff() || !!(window.__v292DfixCC2 && typeof window.__v292DfixCC2.keysFor === 'function');
      if (f0 != null && (ccReady || f697qBaseTries >= 40)){ lastFp = f0; return; }
      if (++f697qBaseTries < 120) setTimeout(f697qBaseline, 250);   /* captureInitialLocalHash と同じ 250ms × 120 */
    } catch(e){}
  }
  f697qBaseline();
  try {
    setInterval(function(){
      if (!on()) return;
      var f = fp();
      if (f == null) return;
      if (lastFp != null && f !== lastFp) {
        const onlyPoll = !pushTimer || pushTimer === pollTimer;
        markDirty();
        pollTimer = onlyPoll ? pushTimer : null;
      }
      lastFp = f;
      try { f898Eval('t2-poll'); } catch(e898){}      /* ■fix898: 既存 T2 poll に相乗り（新 poller なし） */
      try { f911ApplyStash('t2-poll'); } catch(e911){}  /* ■fix911: 同じ T2 poll に相乗り（新 poller なし） */
    }, SIDE_POLL_MS);
  } catch(e){}

  /* ■fix895（2026-09-27・kill = v292Dfix895Off=1）: DIRTY_LOCAL_RESUME_GAP — re-entry resume。
     ■何が起きていたか（runtime 確定: rig/replay_resume.mjs run4 / GPT ACCOUNT_IDENTITY_P2_20260927_12）
       送信 → 表示 → debounce（12s）中にアプリ内ホームへ遷移すると pushTimer ごと予約が消える。
       戻った document では fix705 が CANONICAL_LOCAL_AHEAD（local を正本のまま保存フローへ追い付かせる）と
       判定するのに、fix697 は load 時 baseline との差分しか見ないため 1 度も markDirty しない
       → 次のターンまで Cloud に届かない（データは local に在る。失われるのは commit の予約だけ）。
     ■やること（これだけ）
       fix705 の「今回 document の判定が released / CANONICAL_LOCAL_AHEAD」と engine boot 完了が
       両方そろった時点で **1 回だけ**条件を評価し、全部満たすときだけ既存の markDirty() を 1 回呼ぶ。
       → 既存の commit('debounce') → fix781 / fix705 authority / CAS / lineage をそのまま通る。
       新しい送信経路・D1/KV 直書き・新しい hash 関数・pre-boot poller は作らない。
     ■条件（全部）: kill でない / fix697 on・login / document story key 確定 / engine boot 済み /
       fix705 同一 story・phase=released・verdict=CANONICAL_LOCAL_AHEAD・error なし /
       marker=DIRTY_LOCAL / marker.lastConfirmed.serverRev == fix705 が今回読んだ Cloud rev /
       Cloud serverHash == lastConfirmed.fingerprint / fix705 の localHash != lastConfirmed.fingerprint /
       inFlight=false / pushTimer なし / PREPARED_LOCAL journal なし / この document で未評価。
       （hash は fix705 が既に計算した serverHash / localHash と fix781 marker の fingerprint を読むだけ）
     ■dedupe: この document 内の in-memory フラグだけ。永続 dedupe は持たない
       （commit が失敗して DIRTY_LOCAL が残れば、次の document で再評価される）。
     ■発火: 'chr:f705-released'（fix705 releaseHold）と 'chr:engine-booted'（index の __chrEngineBoot）
       の 2 event、および fix697 load 時の 1 回だけ。定期 poll はしない。 */
  var f895Done = false, f895Last = null;
  function f895Off(){ try { return lsg('v292Dfix895Off') === '1'; } catch(e){ return false; } }
  function f895Eval(src){
    if (f895Done) return;
    var why = null;
    try {
      if (f895Off()) { why = 'KILL'; }
      else if (!on()) { why = 'F697_OFF'; }
      else if (!isLoggedIn()) { why = 'NOT_LOGGED_IN'; }
      else {
        var id = storyId();
        var eb = window.__chrEngineBoot;
        var f7 = window.__v292Dfix705;
        var st = (f7 && typeof f7.status === 'function') ? f7.status() : null;
        var s = st && st.state;
        if (!id) why = 'NO_STORY';
        else if (typeof eb === 'function' && eb.__ran !== true) why = 'ENGINE_NOT_BOOTED';
        else if (!s || String(st.storyId) !== String(id)) why = 'F705_OTHER_STORY';
        else if (s.phase !== 'released' || s.error) why = 'F705_NOT_RELEASED';
        else if (s.verdict !== 'CANONICAL_LOCAL_AHEAD') { why = 'VERDICT_' + String(s.verdict); f895Done = true; }
        else {
          f895Done = true;                               /* ここから先は結果に関わらずこの document では 1 回だけ */
          var m = null; try { m = JSON.parse(lsg('v292Dfix402_f781g_' + id) || 'null'); } catch(e1){ m = null; }
          var lc = m && m.lastConfirmed;
          var srev = (typeof s.serverRev === 'number') ? s.serverRev : null;
          if (!m) why = 'NO_MARKER';
          else if (m.state !== 'DIRTY_LOCAL') why = 'MARKER_' + String(m.state);
          else if (!lc || typeof lc.serverRev !== 'number' || srev == null || lc.serverRev !== srev) why = 'REV_NE_LAST_CONFIRMED';
          else if (!s.serverHash || lc.fingerprint == null || String(lc.fingerprint) !== String(s.serverHash)) why = 'CLOUD_HASH_NE_LAST_CONFIRMED';
          else if (!s.localHash || String(s.localHash) === String(lc.fingerprint)) why = 'LOCAL_NOT_AHEAD';
          else if (inFlight) why = 'IN_FLIGHT';
          else if (pushTimer) why = 'ALREADY_SCHEDULED';
          else if (f697pRead(id)){
            why = 'JOURNAL_PRESENT';
            /* ■BCJ③: journal が残っているだけでは「この document では二度と評価しない」と確定させない。
               この時点の根拠（lastConfirmed・fix705 の rev/hash）を覚え、journal が **実際に消えたら** 1 回だけ評価し直す。 */
            if (!bcj3Off() && !f895Wait){
              f895Wait = { id: String(id), lcRev: lc.serverRev, lcFp: String(lc.fingerprint), srvRev: srev,
                           srvHash: String(s.serverHash), gen: (+m.localGeneration) || 0, src: src, armedAt: Date.now(), used: false };
              try { note({ kind: 'F895_WAIT_JOURNAL_CLEAR', id: id, src: src, serverRev: srev }); } catch(eW){}
            }
          }
          else {
            note({ kind: 'F895_RESUME_RESERVED', id: id, src: src, serverRev: srev,
                   base: String(lc.fingerprint).slice(0, 16), local: String(s.localHash).slice(0, 16) });
            f895Last = { reserved: true, src: src, t: Date.now() };
            try { console.log(TAG, 'fix895: DIRTY_LOCAL を再予約（既存 commit 経路・1 回）', src); } catch(e2){}
            /* ■SN1(b)（2026-10-11, GPT #125-CY SAVE_EARLY_NAV_FIX_A_B, kill: v292DfixSN1bOff='1' → 従来の 12 s debounce）
               ここに来るのは fix705 released・CANONICAL_LOCAL_AHEAD・marker DIRTY_LOCAL・lastConfirmed.serverRev == Cloud rev・
               Cloud hash == lastConfirmed.fingerprint・local ahead・inFlight なし・予約なし・journal なしが全部そろった時だけ
               （= authority が確認できて、送ってよいと判定済み）。この時だけ 12 s を待たず、既存の commit 経路を 1 回すぐ走らせる。
               marker なし・DIVERGED・AUTHORITY_UNCONFIRMED はここに来ない（従来どおり送らない）。 */
            if (lsg('v292DfixSN1bOff') === '1') { markDirty(); }
            else { f895Last.immediate = true; try { if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; } firstDirtyTs = 0; } catch(e3){} commit('f895-resume'); }
            return;
          }
        }
      }
    } catch(e){ why = 'ERROR'; f895Done = true; }
    f895Last = { reserved: false, why: why, src: src, t: Date.now() };
    if (f895Done) note({ kind: 'F895_SKIP', why: why, src: src });
  }
  /* ■■BCJ③（BASE-COMMIT-JOURNAL・GPT #127-KY 修正③・kill: v292DfixBCJ3Off='1'）fix895 の 1 回だけの再評価。
     起きていたこと（Gate A・J1-2）: 取り残しの journal がある状態で reload すると fix895 が JOURNAL_PRESENT で終わり、
     reconcile の Case A は journal を消すだけでターンを送らない → 未送信のターンが端末にだけ残り、通知も出ない。
     ここで足すのは:
       ・きっかけ = 既存の journal-clear（f697pClear が実際に消したとき）だけ。新しい poller / timer ループ / retry は作らない。
       ・この document で **最大 1 回**（f895Wait.used）。
       ・評価し直すのは fix895 と同じ条件の全部（fix705 released・CANONICAL_LOCAL_AHEAD・同じ story・route canonical・
         canonHold なし・marker DIRTY_LOCAL・KEEP_LOCAL でない・marker の inFlightSave なし・lastConfirmed が待機開始時のまま・
         lastConfirmed.serverRev == fix705 の Cloud rev（Case A なら fresh GET の rev とも一致）・Cloud hash == lastConfirmed・
         いまの local hash != lastConfirmed・inFlight なし・予約なし・journal なし）。journal が消えたことだけでは送らない。
       ・送るのは既存の commit 経路（fix895 と同じ commit / SN1b の分岐）を 1 回だけ。CAS・fresh GET・HOLD はその中で従来どおり。
       ・HOLD_CONFLICT / HOLD_PARITY / Case C の journal は消えないので、ここは発火しない（自動書込 0 のまま）。 */
  var f895Wait = null, f895Re = { fired: 0, skipped: {}, last: null };
  function bcj3Off(){ try { return lsg('v292DfixBCJ3Off') === '1'; } catch(e){ return false; } }
  function f895OnJournalClear(id, reason, freshRev){
    var w = f895Wait;
    if (!w || w.used || bcj3Off()) return;
    if (String(w.id) !== String(id)) return;
    w.used = true; w.clearReason = String(reason || ''); w.freshRev = (typeof freshRev === 'number') ? freshRev : null;
    try { setTimeout(function(){ try { f895Reeval('journal-clear'); } catch(e){} }, 0); } catch(e2){}   /* 消した呼び出しが終わってから 1 回 */
  }
  function f895ReSkip(why, src){
    f895Re.skipped[why] = (f895Re.skipped[why] || 0) + 1; f895Re.last = { reserved: false, why: why, src: src, t: Date.now() };
    try { note({ kind: 'F895_REEVAL_SKIP', why: why, src: src }); } catch(e){}
  }
  function f895ReMarker(id){ try { var m = JSON.parse(lsg('v292Dfix402_f781g_' + id) || 'null'); return (m && typeof m === 'object') ? m : null; } catch(e){ return null; } }
  function f895ReSync(id, w, s, st){
    if (!id || String(id) !== String(w.id)) return 'STORY_CHANGED';
    if (!s || String(st.storyId) !== String(id)) return 'F705_OTHER_STORY';
    if (s.phase !== 'released' || s.error) return 'F705_NOT_RELEASED';
    if (s.verdict !== 'CANONICAL_LOCAL_AHEAD') return 'VERDICT_' + String(s.verdict);
    var rt = docAuthorityRoute(id); if (rt !== 'canonical') return 'ROUTE_' + String(rt).toUpperCase();
    if (canonHold[id]) return 'CANON_HOLD';
    var m = f895ReMarker(id), lc = m && m.lastConfirmed;
    if (!m) return 'NO_MARKER';
    if (m.storyId != null && String(m.storyId) !== String(id)) return 'MARKER_STORY_MISMATCH';
    if (m.state !== 'DIRTY_LOCAL') return 'MARKER_' + String(m.state);
    if (m.userChoice && m.userChoice.kind === 'KEEP_LOCAL') return 'KEEP_LOCAL';
    if (m.inFlightSave) return 'MARKER_IN_FLIGHT';
    if (!lc || lc.serverRev !== w.lcRev || String(lc.fingerprint) !== String(w.lcFp)) return 'LAST_CONFIRMED_CHANGED';
    var srev = (typeof s.serverRev === 'number') ? s.serverRev : null;
    if (srev == null || lc.serverRev !== srev) return 'REV_NE_LAST_CONFIRMED';
    if (w.freshRev != null && w.freshRev !== lc.serverRev) return 'FRESH_REV_NE_LAST_CONFIRMED';
    if (!s.serverHash || String(s.serverHash) !== String(lc.fingerprint)) return 'CLOUD_HASH_NE_LAST_CONFIRMED';
    if (inFlight) return 'IN_FLIGHT';
    if (pushTimer) return 'ALREADY_SCHEDULED';
    if (f697pRead(id)) return 'JOURNAL_PRESENT';
    return null;
  }
  function f895Reeval(src){
    var w = f895Wait; if (!w) return;
    try {
      if (bcj3Off()) return f895ReSkip('KILL', src);
      if (f895Off()) return f895ReSkip('F895_KILL', src);
      if (!on()) return f895ReSkip('F697_OFF', src);
      if (!isLoggedIn()) return f895ReSkip('NOT_LOGGED_IN', src);
      var id = storyId();
      var f7 = window.__v292Dfix705; var st = (f7 && typeof f7.status === 'function') ? f7.status() : null; var s = st && st.state;
      var why = f895ReSync(id, w, s, st);
      if (why) return f895ReSkip(why, src);
      var m0 = f895ReMarker(id), gen0 = (+m0.localGeneration) || 0;
      /* いまの local hash を fix705 / fix781 と同じ領域で取り直す（schema 1 は V1・それ以外は V2。fix898 と同じ選び方） */
      var hf = (s.schema === 1) ? function(_id, cb){ var c = projection(); if (!c) return cb(null); sha256hex(canonicalString(c), cb); } : contentHashV2;
      hf(id, function(h){
        try {
          if (!h) return f895ReSkip('LOCAL_HASH_FAILED', src);
          var st2 = (f7 && typeof f7.status === 'function') ? f7.status() : null; var s2 = st2 && st2.state;
          var why2 = f895ReSync(storyId(), w, s2, st2);
          if (why2) return f895ReSkip(why2 + '_AFTER_HASH', src);
          var m2 = f895ReMarker(id);
          if (!m2 || ((+m2.localGeneration) || 0) !== gen0) return f895ReSkip('MARKER_CHANGED_DURING_HASH', src);
          if (String(h) === String(w.lcFp)) return f895ReSkip('LOCAL_NOT_AHEAD', src);
          f895Re.fired++; f895Re.last = { reserved: true, src: src, t: Date.now() };
          note({ kind: 'F895_RESUME_RESERVED', id: id, src: src, reeval: true, clearReason: w.clearReason, serverRev: s2.serverRev,
                 base: String(w.lcFp).slice(0, 16), local: String(h).slice(0, 16) });
          try { console.log(TAG, 'fix895(BCJ③): journal 消去後の再評価で DIRTY_LOCAL を再予約（既存 commit 経路・1 回）', src); } catch(eL){}
          if (lsg('v292DfixSN1bOff') === '1') { markDirty(); }
          else { try { if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; } firstDirtyTs = 0; } catch(e3){} commit('f895-reeval'); }
        } catch(e4){ f895ReSkip('ERROR', src); }
      });
    } catch(e){ f895ReSkip('ERROR', src); }
  }
  try {
    window.addEventListener('chr:f705-released', function(){ f895Eval('f705-released'); }, false);
    window.addEventListener('chr:engine-booted', function(){ f895Eval('engine-booted'); }, false);
  } catch(e){}
  try { f895Eval('f697-load'); } catch(e){}

  /* ■■fix898（SA-1a C1・GPT STORAGE_ARCHITECTURE SA-0 GO_WITH_FIXES・kill: v292Dfix898Off='1'）
     CANONICAL_INVISIBLE_DIRTY_RECONCILE。
     fix781 layer1 は keySet への書込なら内容を見ずに DIRTY にする（S1）。canonical 外の field
     （例: cfg.model）だけが変わった書込は commit も収束も起きず DIRTY_LOCAL が残り続けた（S2、sa0 run2a/3a）。
     ・判定は既存 fix705 resolve781 (f) STALE DIRTY_INTENT と同じ:「DIRTY_* かつ現在の local canonical
       hash == lastConfirmed.fingerprint」なら未反映の canonical 変更は無い → fix781.transition(CLEAN)。
       独自の CLEAN 規則は作らない（(f) の条件に、送信中/予約中/journal を除く安全条件を足しただけ）。
     ・適用点は 2 つだけ: fix705 release 後（'chr:f705-released' / engine boot）と既存 T2 poll（20s）。
     ・条件（全部）: kill OFF / fix697 on / document story / engine boot 済み / fix705 同一 story・released・
       error なし / marker が同一 story・DIRTY_INTENT or DIRTY_LOCAL・lastConfirmed.fingerprint あり・
       inFlightSave なし / fix697 inFlight なし / pushTimer なし / active journal なし /
       現在の contentHashV2 == lastConfirmed.fingerprint / hash 計算の前後で marker の generation と状態が不変。
     ・書くのは guard marker だけ（story / sidecar への書込 0）。 */
  window.addEventListener('chr:f705-released',function(){
    const lease=editLease
      if(lease&&editHeld){
        const ready=fresh705(lease.id).a5
        if(ready?.phase==="released"&&ready.authority==="canonical"&&ready.rev===editRevision&&ready.hash===lease.hash)editHeld=false
      }
    if(lease?.saved&&deltaReady(lease.id)){
      window.__v292DfixSTORYSIZE1?.measureNow?.()
      setTimeout(()=>foldClean(lease.id,lease.saved),0)
    }
    if(lease?.auto)relay.open(lease).catch(()=>{})
    if(lease&&editable(lease.id))window.__v292DfixFLW5?.released?.(lease.id,sha256hex,()=>editLease===lease&&editable(lease.id)&&storyId()===lease.id)
  },{once:true})
  var f898Busy = false, f898Last = null, f898Count = 0;
  function f898Off(){ try { return lsg('v292Dfix898Off') === '1'; } catch(e){ return false; } }
  function f898Marker(id){ try { var m = JSON.parse(lsg('v292Dfix402_f781g_' + id) || 'null'); return (m && typeof m === 'object') ? m : null; } catch(e){ return null; } }
  function f898Skip(why, src){ f898Last = { reconciled: false, why: why, src: src, t: Date.now() }; }
  function f898Eval(src){
    if (f898Busy) return;
    try {
      if (f898Off()) return f898Skip('KILL', src);
      if (!on()) return f898Skip('F697_OFF', src);
      var id = storyId(); if (!id) return f898Skip('NO_STORY', src);
      var eb = window.__chrEngineBoot;
      if (typeof eb === 'function' && eb.__ran !== true) return f898Skip('ENGINE_NOT_BOOTED', src);
      var f7 = window.__v292Dfix705; var st = (f7 && typeof f7.status === 'function') ? f7.status() : null; var s7 = st && st.state;
      if (!s7 || String(st.storyId) !== String(id)) return f898Skip('F705_OTHER_STORY', src);
      if (s7.phase !== 'released' || s7.error) return f898Skip('F705_NOT_RELEASED', src);
      var G = window.__v292Dfix781;
      if (!G || typeof G.transition !== 'function') return f898Skip('NO_F781', src);
      var m = f898Marker(id);
      if (!m) return f898Skip('NO_MARKER', src);
      if (String(m.storyId || '') !== String(id)) return f898Skip('MARKER_STORY_MISMATCH', src);
      if (m.state !== 'DIRTY_INTENT' && m.state !== 'DIRTY_LOCAL') return f898Skip('STATE_' + String(m.state), src);
      var lcFp = (m.lastConfirmed && m.lastConfirmed.fingerprint != null) ? String(m.lastConfirmed.fingerprint) : null;
      if (!lcFp) return f898Skip('NO_LAST_CONFIRMED', src);
      if (m.inFlightSave) return f898Skip('MARKER_IN_FLIGHT', src);
      if (inFlight) return f898Skip('IN_FLIGHT', src);
      if (pushTimer) return f898Skip('PUSH_PENDING', src);
      if (f697pRead(id)) return f898Skip('JOURNAL_PRESENT', src);
      var gen0 = +m.localGeneration || 0, st0 = m.state;
      f898Busy = true;
      /* ■S1A: fix705 が今 schema 1 と分類した物語は V1 の hash（fix705・fix781 と同じ領域）で比べる。kill v292DfixS1AOff='1' → 従来（V2 のみ）。 */
      var s1a = (s7.schema === 1 && lsg('v292DfixS1AOff') !== '1');
      (s1a ? function(_id, cb){ var c = projection(); if (!c) return cb(null); sha256hex(canonicalString(c), cb); } : contentHashV2)(id, function(h){
        f898Busy = false;
        try {
          if (!h) return f898Skip('HASH_NULL', src);
          if (String(h) !== lcFp) return f898Skip('LOCAL_NE_LAST_CONFIRMED', src);
          var m2 = f898Marker(id);
          if (!m2 || m2.state !== st0 || (+m2.localGeneration || 0) !== gen0 || m2.inFlightSave) return f898Skip('MARKER_CHANGED_DURING_HASH', src);
          if (inFlight || pushTimer || f697pRead(id)) return f898Skip('BUSY_AFTER_HASH', src);
          var ok = false;
          try { ok = !!G.transition(id, 'CLEAN', { inFlightSave: null }); } catch(e3){ ok = false; }
          f898Count++;
          f898Last = { reconciled: ok, src: src, from: st0, gen: gen0, lc: (m2.lastConfirmed && m2.lastConfirmed.serverRev), t: Date.now() };
          note({ kind: ok ? 'F898_STALE_DIRTY_RECONCILED' : 'F898_RECONCILE_WRITE_FAIL', id: id, src: src, from: st0, gen: gen0,
                 lcRev: (m2.lastConfirmed && m2.lastConfirmed.serverRev), hash: String(h).slice(0, 16), canonicalDataWrites: 0 });
        } catch(e4){ f898Skip('ERROR', src); }
      });
    } catch(e){ f898Busy = false; f898Skip('ERROR', src); }
  }
  try {
    window.addEventListener('chr:f705-released', function(){ setTimeout(function(){ try { f898Eval('f705-released'); } catch(e){} }, 0); }, false);
    /* ■fix913: fix705 release 直後に 1 回だけ roster stash の書き戻しを試みる（fix896 / fix898 の marker 前進の後。T2 poll は fallback のまま） */
    window.addEventListener('chr:f705-released', function(){ setTimeout(function(){ try { if (!f913Off() && f911ApplyStash('f705-released')) f913.releaseApplies++; } catch(e){} }, 50); }, false);
    window.addEventListener('chr:engine-booted', function(){ setTimeout(function(){ try { f898Eval('engine-booted'); } catch(e){} }, 0); }, false);
  } catch(e){}

  /* ★★fix733: boot 時に cache から rev を推定するのをやめた（UNKNOWN のまま開始）。
     代わりに lineage gate の base となる local canonical hash だけを read-only で捉える。 */
  try { captureInitialLocalHash(); } catch(e){}

  /* ★★fix697p Rev2(P1): reload を跨いだ PREPARED_LOCAL journal の reconcile を 1 回だけ起動する。
     ここは「起動」だけ。判定・resume 可否は f697pBoot / f697pReconcile / f697pResume 側で
     fail-closed に決める（journal が無ければ storage 1 read で終わる＝従来挙動）。
     ★story 切替は必ず document reload（live index.html の __chronicleDocumentStoryKey は
       非永続・document scoped・immutable）なので、同一 document 内での再 reconcile は不要。 */
  try { f697pBoot(0); } catch(e){}
  /* ★barrier / readiness の待機は pagehide で必ず cancel する（GPT REVISE 3-(4)）。 */
  try {
    if (f697pEnabled() && typeof window.addEventListener === 'function'){
      window.addEventListener('pagehide', function(){ try { openingProof?.(); f697pCancelWait('PAGEHIDE'); } catch(e){} }, false);
    }
  } catch(e){}

  /* ★★fix716: endpoint / auth / request の単一実装。shadowRequest と putStoryOnce が共有する。
     ここは送るだけ。localStorage / sessionStorage / docBaseRev / commit / projection を触らない。 */
  /* ★★fix733(RULING83 §7 / RULING86 §31 / RULING88 §31 / RULING89 §16-§19) — SIDE-PORT REV COHERENCE
     trace 結果: side-port は server rev を進めるが v292Dfix402_storyRevs を更新しない。
       setstorytitle（fix729）             … server rev 前進 / cache 更新 0 / 非 current story も対象になり得る
       putcanonical（canonicalCommit・port）… server rev 前進 / cache 更新 0（rev は in-memory canonCtx のみ）
       promotestory / promotedelete（fix702）… server rev 前進 / 更新するのは v292Dfix702_storyAuth のみ
       deleteshadow / deletecanonical      … server 状態変更 / cache 更新 0
     いずれも SAFE REV HANDOFF を証明できないので **DOCUMENT AUTHORITY INVALIDATE** に分類する。
     ★タイミングは **response ではなく REQUEST ATTEMPT**（RULING89 §16-§18）。
       client 側が network error になっても server では成功している可能性があるため。
     実装位置は全 side-port が共有する postSaveOnce の 1 箇所だけ。port 本体は byte 不変。
     getstory 等の read は対象外。commit() 自身の putstory は postSaveOnce を通らないので自己無効化はしない。 */
  /* ★★fix733(RULING90 §12-§14) — side-port の 2 分類
     TYPE R  REV-ONLY / SAME-AUTHORITY 候補 … setstorytitle / scrubstorycfg / putstory
             → epoch invalidate → lazy getstory → authority が bootstrap と同一 かつ not deleted
               かつ rev/hash valid なら lineage gate へ進んで sync 再開できる
     TYPE A  AUTHORITY / LIFECYCLE CHANGING … putcanonical / promotestory / promotedelete /
             deleteshadow / deletecanonical
             → attempt した時点で AUTHORITY_RELOAD_REQUIRED。以後 body write 0。
               lazy rev refresh で無理に復活させない（reload で fix705 に再分類させる） */
  var F733_SIDEPORT_TYPE_R = { setstorytitle: 1, scrubstorycfg: 1, putstory: 1 };
  var F733_SIDEPORT_TYPE_A = { putcanonical: 1, promotestory: 1, promotedelete: 1,
                               deleteshadow: 1, deletecanonical: 1,
                               deletestory2: 1 };   /* ★DL2 (S-2): lifecycle-changing like the other delete ops */
  /* ★fix733 */
  function f733SidePortAttempt(body){
    if (!body) return;
    var op = String(body.op || '');
    if (F733_SIDEPORT_TYPE_A[op]){ invalidateDocRevAuthority('sideportA:' + op, body.id, true); return; }
    if (F733_SIDEPORT_TYPE_R[op]){ invalidateDocRevAuthority('sideportR:' + op, body.id, false); return; }
  }
  /* ★STORYSIZE1 (GPT #127-UN): 物語の保存（putstory / putcanonical）の送信の口。測るだけ・大きさの上限を確実に超える本文と
     Worker が大きさで断った物語だけ、Worker の 413 STORY_TOO_LARGE と同じ形の応答をその場で返す。部品が無い／kill → go() そのまま。 */
  function sz1Send(body, opts, go){ var p0 = null, called = false; var g = function(){ called = true; p0 = go(); return p0; };
    try { var Z = window.__v292DfixSTORYSIZE1; if (Z && typeof Z.send === 'function'){ var p = Z.send(body, opts, g); if (p && typeof p.then === 'function') return p; } } catch(eZ){}
    return called ? p0 : go(); }
  /* ★BKLESS1（GPT #127-ZO・既定 OFF）: 保存（putcanonical / putstory）が 200 ok で通り、Worker（v46.61-hist3 以上・Owner）が
     histSaved = { rev, hash, kinds }（同じ取引で履歴へ写した保存前の版）を返したら、端末の世代の写しの照合
     （v292DfixBKLESS1-release.js の onSaved）へ渡すだけ。部品が無い・形が違う → 何もしない。送る・送らない・callback・状態は変えない。 */
  function bk1Saved(body, status, j){
    try {
      var B = window.__v292DfixBKLESS1;
      if (!B || typeof B.onSaved !== 'function' || !body || status !== 200 || !j || j.ok !== true || !j.histSaved || typeof j.histSaved !== 'object') return;
      var op = String(body.op || ''); if (op !== 'putcanonical' && op !== 'putstory') return;
      B.onSaved(String(body.id), j.histSaved);
    } catch(e){}
  }
    // C1. Only a fresh home click can start acquisition. Never persist the lease.
  var openFrame=!document.hidden,editMode=null,editLease=null,editPending=false, editSeen=-1,editRevision=-1,editHeld=false;
  // Local-only check. A probe can disprove available space, never guarantee future quota.
function comparePlanned(rec,read) {
 const F=window.__v292Dfix697
 const o=F.projectionV2From(rec.id,read)
 if(!o)return null
 if(Object.hasOwn(rec.sidecar,'memoryV1'))o.sidecar.memoryV1=JSON.parse(read('v292Dmem1_slot_'+rec.id))
 return F.canonicalString(o)
}
function space(id,record){
 const g=window.__v292Dfix543, ls=localStorage
 if(!g||g.off()||g.unsaved().active)return 'unsaved'
 const nativeGet=k=>ls.getItem(k)
 const plan=window.__v292DfixCC2.buildWritePlan(id,record,{nativeGet})
 const writes=new Map(plan.map(p=>[p.key,p.newValue]))
 if(comparePlanned(record,key=>writes.has(key)?writes.get(key):nativeGet(key))!==window.__v292Dfix697.canonicalString(record))return 'not-reproducible'
 let need=0
 for(const {key,newValue} of plan){
  if(newValue==null)continue
  const old=nativeGet(key)
  if(joined?.id===id&&key===joined.key){
    const compact=pack(JSON.parse(newValue),joined.base)
    need+=Math.max(0,compact.length-joined.size())
  }else need+=Math.max(0,newValue.length+(old===null?key.length:-old.length))
 }
 if(!need)return null
 const free=g.headroom(true)
 return need<=free?null:g.headroomIsLowerBound()?'unknown-size':'no-space'
}

function validSnapshot(id,j){
 const x=j?.record
 return new Promise(done=>{
  if(!x||x.id!==id||x.schema!==2||x.deleted||!j.serverHash||x.turnCount!==x.body?.turns?.length)return done(false)
  sha256hex(canonicalString(x),hash=>done(!!hash&&hash===j.serverHash))
 })
}
function legacyHold(id,detail=false){
 const hold=s=>detail?s:true
 try{
  const get=k=>localStorage.getItem(k)
  for(const t of ['721_txn','705_hydrateTxn','750_matTxn'])if(get('v292Dfix'+t)!==null)return hold(t)
  const list=(k,d)=>{const r=get('v292Dfix587_'+k);return r===null?d:JSON.parse(r)}
  const conflicts=list('dl2conflict',{})
  if(!conflicts||typeof conflicts!=='object'||Array.isArray(conflicts))return true
  if(Object.hasOwn(conflicts,id))return hold('conflict')
  for(const k of ['pending','blocked']){
   const rows=list(k,[])
   if(!Array.isArray(rows))return true
   for(const r of rows){
    if(k==='blocked'&&typeof r?.superseded==='string'&&r.superseded)continue
    const sid=r?.slotId??r?.storyId
    if(typeof sid!=='string'||!sid||(r.storyId!==undefined&&r.storyId!==sid))return true
    if(sid===id)return hold(k)
   }
  }
  return false
 }catch{return true}
}
// Scope of a pending turn, never text or a usable write grant. Consume on the next same-tab document.
const unfinished=(()=>{
 const k='chr_c1_open',home=/^\/home(?:\.html)?\/?$/.test(location.pathname)
 let x=null
 function take(){
   if(location.origin!=='https://chronicle-app.pages.dev'||window!==top||window.opener)return
   const v=JSON.parse(sessionStorage.getItem(k)||'null'),p=v?.returnTurn
   if(!p)return
   delete v.returnTurn
   if(v.id)sessionStorage.setItem(k,JSON.stringify(v));else sessionStorage.removeItem(k)
   const from=window.navigation?.activation?.from
   if(from?.id&&p.from===from.id&&p.key===from.key&&Date.now()>=p.at&&Date.now()-p.at<15000&&
      p.data?.saved&&(home||new URLSearchParams(location.search).get('story')===p.data.base[0]))x=p.data
 }
 try{take()}catch{}
 window.addEventListener('pagehide',()=>{openFrame=false;relay.away()
   const a=window.navigation?.currentEntry
   if(!x?.saved||!a?.id||window!==top||window.opener)return
   try{
    const v=JSON.parse(sessionStorage.getItem(k)||'{}')
    if(v.id&&v.id!==x.base[0])return
    v.returnTurn={from:a.id,key:a.key,at:Date.now(),data:x}
    sessionStorage.setItem(k,JSON.stringify(v))
   }catch{}
 })
 function valid(id){
   const o=window.__v292Diso2?.owner?.()
   return !!x&&x.base[0]===id&&o?.doc&&!o.bad&&o.doc===o.now&&x.who===o.doc&&!!accountNow()
 }
 function match(id,j){
   return valid(id)&&x.base[1]===j.editEpoch&&x.base[3]===j.rev&&x.base[4]===j.serverHash
 }
 async function check(id,attempt){
   if(!valid(id)||document.hidden)return
   const cur=x,{base,nonce}=x,action=attempt?'releaseTurn':'inspectTurn'
   const a=(await stepReply(action,nonce,attempt,base))?.state
   return valid(id)&&cur===x&&Array.isArray(a)&&a.length===2&&typeof a[1]==='string'&&a[1]&&a
 }
 async function release(id,attempt,j,safe){
   if(!safe()||!match(id,j)||!attempt)return false
   const before=await check(id)
   if(!before||before[1]!==attempt||!safe())return false
   if(before[0]==='ready')await check(id,attempt)
   else if(before[0]!=='released')return false
   const after=await check(id)
   if(!after||after[0]!=='released'||after[1]!==attempt||!safe())return false
   const fresh=await snapshot(id)
   return fresh&&match(id,fresh)&&safe()
 }
 async function snapshot(id){
   const a=await new Promise(done=>postSaveOnce({op:'getstory',id,clientCanonicalSchemaMax:2},(r,e)=>done(!e&&r?.status===200&&r.j)))
   return a?.ok&&a.id===id&&a.authority==='canonical'&&a.migration==='owned'&&a.deleted===false&&a.recordSchema===2&&a.originSupported===true&&await validSnapshot(id,a)&&a
 }
 const allow=async id=>{
   const mine=window.__v292DfixSOL1,{held,pending}=await navigator.locks.query()
   const match=x=>x.name==='chronicle:story-open:'+id
   return mine?.held&&mine.id===id&&held.filter(match).length===1&&!pending.some(match)
 }
 async function inPlace(ready,copy){
   const id=storyId(),field=document.getElementById('inp'),before=field.value
   if(!valid(id)||x.saved||!ready()||!await allow(id))return
   const guard=window.__v292Dfix543
   if(copy?.pending)return '生成結果の控えを確認しています。しばらくしてからもう一度お試しください。'
   const room=()=>guard.ownsWithdrawal(copy)&&guard.headroom(true)>0&&guard.headroomIsLowerBound()
   if(copy&&!room())return '空き容量を確保してから、もう一度確認してください。'
   const token=x,g=window.__v292Dfix781,state=await check(id)
   if(state?.[0]==='pending')return '生成結果を確認できません。入力を残し、自動再送せずに待っています。'
   if(!state||!['ready','released'].includes(state[0]))return
   const j=await snapshot(id)
   const generation=g.generation(id)
   const hasCopy=()=>!!copy?.saved&&window.__v292DfixSAVEQ1?.list()?.some(k=>k.id===copy.saved&&k.storyId===id)
   const kept=hasCopy()
   const safe=()=>{
     if(copy&&(kept!==hasCopy()||generation!==g.generation(id)||!window.__chrUndoGuard?.matches(localStorage.getItem(window.__chronicleDocumentStoryKey),JSON.stringify(window.__chronicleGetState('verify')?.turns))))return false
     const m=localClean(id,g,copy)
     return !!m&&j&&m.serverRev===j.rev&&m.fingerprint===j.serverHash&&match(id,j)&&x===token&&ready()&&
      editable(id)&&!legacyHold(id)&&!inFlight&&!pushTimer&&document.hasFocus()&&field.value===before&&
      canonicalString(projectionV2(id))===canonicalString(j.record)
   }
   if(!safe()||!await offerDraft(id,j.record,j.record,safe,false,{before,copy:copy&&{saved:kept}})||!safe()||!await allow(id))return
   if(copy&&!room()||!await release(id,state[1],j,safe)||!await allow(id)||!safe()||copy&&!room())return
   if(!copy)return true
   if(g.state(id)!=='CLEAN'&&(!g.transition(id,'CLEAN')||g.state(id)!=='CLEAN'))return
   return safe()&&copy.finish()
 }
 return {
  match,check,release,inPlace,allow,
  get saved(){return x?.saved},
  async bind(base,nonce){
    const hash=await copyHash(['resume',nonce,base])
    const o=window.__v292Diso2?.owner?.()
    if(!hash||!o?.doc||o.bad||o.doc!==o.now||JSON.stringify(base)!==JSON.stringify(turnBase()))return false
    x={base:[base[0],base[1],hash,base[3],base[4]],nonce,who:o.doc}
    return true
  },
  picked(op,h){if(x?.nonce===op)x.saved=h},
  clear(op){if(op===x?.nonce)x=null},
  forget(id){if(x?.base[0]===id)x=null}
 }
})()
function localClean(id,g,copy){
 const m=g.marker(id),iso=window.__v292Diso2,o=iso?.owner(),t=iso?.stampOf(id)
 if(copy?!window.__v292Dfix543?.ownsWithdrawal(copy):window.__v292Dfix543?.unsaved?.()?.active!==false)return null
 if(!m||m.storyId!==id||(m.state!=='CLEAN'&&!(copy&&m.state==='DIRTY_LOCAL'))||!m.lastConfirmed||m.inFlightSave||m.adopt||m.draftId||m.userChoice||m.intake)return null
 if(!o||o.bad||!t||o.doc!==t.c||t.c!==t.w||iso.check({op:'putcanonical',id},'refresh'))return null
 if(localStorage.getItem('v292Dfix402_f697p_'+id)!==null||localStorage.getItem('v292Dfix945_rescue_'+id)!==null)return null
 return m.lastConfirmed
}
  function fromHome(intent){
    try{
      const nav=window.navigation
      const from=nav&&'activation' in nav?nav.activation?.from?.url:intent.from
      return !!from&&from===document.referrer&&new URL(from).origin===location.origin&&/^\/home(?:\.html)?\/?$/.test(new URL(from).pathname)
    }catch{return false}
  }
  function openInTime(intent,nav){
    const age=Date.now()-intent.at
    if(age>=0&&age<15000)return true
    // Only discount this same-tab document's initial load. Never refresh an old tap, restore or resume.
    const from=window.navigation?.activation?.from
    if(!(age>=15000&&age<45000&&openFrame&&!document.hidden&&!chrOpenLeft&&window===top&&!window.opener&&
         nav?.type==='navigate'&&from?.id&&from.id===intent.entry&&fromHome(intent)&&
         !intent.creating&&!intent.localOwner&&!intent.pendingTurn&&intent.revision>0))return false
    const lead=performance.timeOrigin-intent.at,load=nav.domInteractive
    return lead>=0&&lead<15000&&load>0&&age-load>=0&&age-load<15000
  }
  function editIntent(id,peek){
    try{
      var k='chr_c1_open', stamp=sessionStorage.getItem(k);
      if(!stamp)return false;
      var intent=JSON.parse(stamp), nav=performance.getEntriesByType('navigation')[0];
      const a=JSON.parse(sessionStorage.getItem('v292Dfix705_applied')||'null')
      const resume=nav?.type==='reload'&&intent.active===true&&intent.used===true&&
        a?.storyId===id&&a.serverHash===intent.target&&a.serverRev===intent.revision
      if(!(nav && (resume||(!intent.used&&nav.type==='navigate')) && intent.id===id && (peek?window.__v292Dfix705?.docAuthority?.()?.id:storyId())===id &&
        intent.nonce===location.hash.slice(4) && location.hash.indexOf('#c1=')===0 &&
        Number.isSafeInteger(intent.epoch) && intent.scope && openInTime(intent,nav)))return false;
      if(peek)return true;
      intent.used=true;delete intent.active;
      sessionStorage.setItem(k,JSON.stringify(intent));intent.resume=resume;
      return intent;
    }catch(_){return false;}
  }

function stampOK(r){
 return Number.isSafeInteger(r.editEpoch)&&r.editEpoch>=0&&Number.isSafeInteger(r.rev)&&r.rev>0&&typeof r.serverHash==='string'&&/^[0-9a-f]{64}$/.test(r.serverHash)
}
function openIndex(j,status){
 const byId=new Map()
 if(j?.ok===true&&status===200&&j.editScope&&Array.isArray(j.stories))
  for(const r of j.stories)if(typeof r?.id==='string')byId.set(r.id,byId.has(r.id)?null:r)
 return old=>{
  const r=byId.get(old.id)
  return r&&j.editScope===old.editScope&&r.authority==='canonical'&&r.locked===false&&r.deleted===false&&
   typeof r.editPending==='boolean'&&stampOK(old)&&stampOK(r)&&r.editEpoch>=old.editEpoch&&r.rev>=old.rev&&
   (r.rev===old.rev)===(r.serverHash===old.serverHash)?r:null
 }
}
function foreground(){
 let away=false,seq=0
 return ()=>{
  if(document.hidden){away=true;seq++;return}
  if(!away)return
  away=false
  const seen=seq,at=performance.now()
  return ()=>!document.hidden&&seq===seen&&performance.now()-at<8000
 }
}
const relay=(function client({current,visible,hash,shape,restore,post,settled}){
 let view=0,approved
 const away=()=>{view++;approved=null}
 function capture(target){
   const {lease,base}=current()||{}
   if(!lease||!base||!lease.scope)return
   const at=view,bound=JSON.stringify(base),owner=lease.scope
   const live=()=>{
     if(at!==view||!visible())return false
     const x=current()
     return x?.lease===lease&&lease.scope===owner&&JSON.stringify(x.base)===bound
   }
   if((target===undefined||target===bound)&&live())return {base,lease,owner,live,bound}
 }
 const consume=doc=>{if(!doc||doc!==approved)return false;approved=null;return true}
 async function open(lease){
   const packet=lease.auto
   delete lease.auto
   const t=capture()
   if(!t||lease!==t.lease||!packet||lease.serial!==undefined||lease.autoView!==view)return
   const {seq,memo,proof,base}=JSON.parse(JSON.stringify(packet))
   if(JSON.stringify(base)!==t.bound||!proof||!Number.isSafeInteger(seq)||seq<0||
      (memo===null?false:!seq||!memo)||proof!==await hash(shape('read',t.owner,base,seq,memo))||!t.live())return
   lease.serial=seq
   if(!memo)return true
   approved=memo
   try{return restore(memo)}finally{approved=null}
 }
 async function offer(target,doc){
   const t=capture(target)
   if(!t||!settled())return
   const {base,lease,owner,live,bound}=t
   let seq=lease.serial
   if(!Number.isSafeInteger(seq)||seq<0||lease.writing)return
   const data=JSON.parse(JSON.stringify(doc))
   lease.writing=true
   const active=()=>live()&&settled()&&seq===lease.serial
   try{
    for(let i=0;i<2;i++){
     const proof=await hash(shape('write',owner,base,seq,data))
     if(!proof||!active())return
     const previous=lease.unconfirmed
     lease.unconfirmed={base,proof}
     const r=await post({op:'qa-summary',base,seq,doc:data,proof,previous}),j=r?.j
     if(!active()||!j?.proof||j.seq!==seq+1||JSON.stringify(j.base)!==bound)return
     if(r.status===200&&j.ok===true&&j.proof===proof){delete lease.unconfirmed;lease.serial=j.seq;return true}
     const checkpoint=previous&&j.match===true?'confirmed':'retired'
     if(i||r.status!==409||j.ok!==false||j.proof!==await hash(shape(checkpoint,owner,base,j.seq,data))||!active())return
     delete lease.unconfirmed;lease.serial=seq=j.seq
    }
   }finally{lease.writing=false}
 }
 return {open,offer,away,consume,get view(){return view},observe:target=>capture(target)?.live}
})({
       current(){const b=window.__v292Dfix697?.related('summary');if(b)return {lease:editLease,base:b.slice(0,5)}},
       visible:()=>!document.hidden,hash:copyHash,shape:function shape(verb,owner,base,seq,doc){
 return ['qa-summary',verb,owner,base,seq,doc]
},
       restore:v=>window.__longmem?.restoreAuto?.(v),
       post:r=>new Promise(done=>postSaveOnce({...r,qaAutoRows:"60P"},(x,err)=>done(err?null:x))),
       settled:()=>!window.__v292Dfix697.qaUnsettled()
     })
     const returned=foreground(),accountNow=()=>{try{return window.__v292Dfix893?.serverMe?.()?.accountId}catch{return null}}
let pendingView
function viewLease(fresh=returned(),a=editLease){
 if(!fresh||!a||!a.account)return
 const active=()=>{
  const o=window.__v292Diso2?.owner?.()
  return fresh()&&a===editLease&&a.id===storyId()&&on()&&editable(a.id)&&
   o&&!o.bad&&o.doc&&o.doc===o.now&&accountNow()===a.account
 }
 if(!active())return
 if(inFlight){pendingView=()=>viewLease(fresh,a);return}
 const known=sn1Marker(a.id)?.lastConfirmed
 const old={id:a.id,editScope:a.scope,editEpoch:a.epoch,rev:known?.serverRev??a.rev,serverHash:known?.fingerprint??a.hash}
 if(!stampOK(old)||old.rev<a.rev)return
 postSaveOnce({op:'listshadow'},(r,err)=>{
  if(err||inFlight||!active())return
  const x=openIndex(r?.j,r?.status)(old)
  if(x&&x.editEpoch>a.epoch)window.__v292Dfix697.qaSuperseded(a.id,a.epoch)
 })
}
// A previous import may have completed even if ownership changed before the reload.
function freshApply(id,base){
 const raw=sessionStorage.getItem('v292Dfix705_applied')
 if(raw===null)return true
 const a=JSON.parse(raw)
 return a?.storyId===id&&a.serverRev===base.serverRev&&a.serverHash===base.fingerprint
}

// A confirmed copy is a local reading aid, never an upload source.
async function localShelf(id){
  const g=window.__v292Dfix781,iso=window.__v292Diso2,account=accountNow()
  function own(){
    const o=iso?.owner(),t=iso?.stampOf(id)
    return !!account&&account===accountNow()&&storyId()===id&&g?.on()&&!document.hidden&&
      o?.doc&&!o.bad&&o.doc===o.now&&t?.c===o.doc&&t.w===o.doc&&
      !iso.check({op:'putcanonical',id},'refresh')&&window.__v292DfixRESCUE1?.vaultOf(id)==='visible'
  }
  if(!own())return
  const key=await copyHash([account,id])
  if(!key||!own())return
  const prefix='C1-'+key+'-'
  const get=async k=>{
    if(!k||!k.startsWith(prefix)||!own())return
    const b=await new Promise(done=>g.draftGet(k,done))
    if(b?.id!==k||b.storyId!==id||b.reason!=='LOCAL_COPY'||b.schemaVersion!==2||
        !b.snapshot||!k.endsWith('-'+await copyHash(b.snapshot))||!own())return
    const local=projectionV2From(id,n=>n==='chr6_slots_meta'?localStorage.getItem(n):b.snapshot[n])
    if(!local)return
    const mem=b.snapshot[window.__v292DfixCC2.keysFor(id).memoryV1]
    if(mem!=null)local.sidecar.memoryV1=JSON.parse(mem)
    else delete local.sidecar.memoryV1
    return {b,local}
  }
  return {g,own,prefix,get}
}
function copyHash(data){return new Promise(done=>sha256hex(JSON.stringify(data),done))}
function storyCopy(id,record,read=k=>localStorage.getItem(k)){
  const C=window.__v292DfixCC2,ks=C.keysFor(id),snap={}
  for(const [name,k] of Object.entries(ks)){
    let value=read(k)
    if(name==='body'){
      const b=JSON.parse(value)
      b.cfg=canonicalStoryCfg(b.cfg)
      value=JSON.stringify(b)
    }
    if(name==='memoryV1'&&value===null&&record.sidecar.memoryV1)value=JSON.stringify(record.sidecar.memoryV1)
    snap[k]=value
  }
  return snap
}
async function reviewOther(id,r,valid,local=false){
   const base=[id,r.editEpoch,r.editScope,r.rev,r.serverHash]
   const send=async (action,ref)=>valid()&&(await stepReply(action,crypto.randomUUID(),ref,base))?.review
   const ref=await send('peekUnfinished',null)
   if(!valid()||typeof ref!=='string'||!/^[0-9a-f]{64}$/.test(ref))return
   const end=async()=>await send('endUnfinished',ref)===true
   if(local)return end
   if(!await offerDraft(id,null,null,valid,false,{title:r.title||'この物語'}))return 'declined'
   return await end()?'ended':'check'
 }
function offerDraft(id,local,server,valid,stored=false,ending=false){
  const dialog=document.createElement('dialog')
  dialog.id='cloud-rescue'
  dialog.style.cssText='margin:auto;color:#eeeefa;background:#151425;border:1px solid #5a567b;border-radius:16px;padding:20px;width:min(490px,88vw);max-height:84dvh;box-sizing:border-box;line-height:1.7'
  function add(k,t,to=dialog){
    const a=document.createElement(k);a.textContent=t||'';to.append(a);return a
  }
  add('strong',stored?'この端末に残した変更':'未同期の変更があります')
  dialog.setAttribute('aria-label',dialog.firstChild.textContent)
  const note=add('p',stored?'ここから自動で物語に書き戻すことはありません。必要な箇所を選んでコピーできます。':'この端末の変更はクラウドに送りません。最新版から再開したあとも、設定から端末の控えを確認できます。')
  const elsewhere=!!ending?.title,input=ending&&typeof ending==='object'&&!elsewhere
  if(elsewhere){
    dialog.id='review-pending'
    dialog.firstChild.textContent='未保存の生成が1件あります'
    dialog.setAttribute('aria-label',dialog.firstChild.textContent)
    note.textContent='「'+ending.title+'」の生成処理は終了しました。続きの本文はクラウドに保存されていません。元の画面を開ける場合は、先にそちらで保存内容を確認してください。'
    add('p','終了すると、この回の結果が後から届いても反映されません。元端末だけの変更はここには移せません。生成料金は取り消されない場合があります。').id='review-cost'
    dialog.setAttribute('aria-describedby','review-cost')
  }else if(ending==='review')note.textContent='この端末の変更を控えに残してから、未保存の生成1件を終了します。後から届いた結果は反映されません。別端末の変更は移せません。生成料金は取り消されない場合があります。'
  else if(input){
   dialog.firstChild.textContent='生成の応答は完了しています'
   dialog.setAttribute('aria-label',dialog.firstChild.textContent)
   note.textContent=ending.copy?'前回の保存地点に戻ります。'+(ending.copy.saved?'入力と端末に保存した控えは消しません。':'生成結果の控えは確認できません。今回の続きは失われます。')+'生成料金は取り消されない場合があります。':'新しい本文は保存されていません。この操作を終えると、受け取れなかった結果は利用できません。入力はこの画面に残ります。生成料金は取り消されない場合があります。'
  }else if(ending)note.textContent='生成された続きはまだクラウドに保存されていません。変更をこの端末の控えに残し、前の確定版から再開できます。控えは設定から確認できます。生成料金は取り消されない場合があります。'
  note.style.cssText='margin:8px 0;color:#cac8de;font-size:14px'
  const details=add('details');details.open=stored;details.style.cssText='margin:12px 0;max-height:38dvh;overflow:auto;overscroll-behavior:contain;text-align:left'
  add('summary',stored?'控えの内容':'この端末に残っている変更を確認する',details)
  const label={cfg:'設定',cast:'人物と口調',scene:'場面',turns:'本文',mode:'入力方法',states77:'人物の状態',relations:'関係',memoryV1:'記憶',aiInstr:'追加指示',charStates:'人物の状態',charFlags:'人物の設定',roster307:'登場人物',turnSummaryOverrides:'ターンの要約',sceneBreaks:'場面の切れ目',sceneSummaries:'場面の要約',pendingDice:'判定',chapterTitles:'章タイトル',coverSeed:'表紙'}
  const fields=(a,b)=>new Set([...Object.keys(a),...Object.keys(b)])
  function pair(name,a,b){
    if(canonicalString(a)===canonicalString(b))return
    const one=add('details','',details)
    one.style.cssText='padding:4px 0;border-top:1px solid #3c3955'
    add('summary',name,one)
    one.ontoggle=()=>{if(one.open)details.scrollTop+=one.getBoundingClientRect().top-details.getBoundingClientRect().top}
    for(const [title,v] of [[stored?'端末の控え':'この端末',a],[stored?'現在の物語':'クラウド',b]]){
      const box=add('textarea','',add('label',title,one))
      box.readOnly=true;box.rows=name==='本文'&&typeof v==='string'?(v.length<22?2:3):4
      box.style.cssText='width:100%;box-sizing:border-box;font:inherit;font-size:16px;display:block;margin:4px 0 8px;padding:8px 10px;border:1px solid #514c79;border-radius:8px'
      box.value=v==null?'（なし）':typeof v==='string'?v:JSON.stringify(v,null,2)
    }
  }
  if(!elsewhere)for(const area of ['body','sidecar']){
    const x=local[area],y=server[area]
    for(const k of fields(x,y)){
      const a=x[k],b=y[k]
      if(k==='turns'&&Array.isArray(a)&&Array.isArray(b)){
        const left={},right={}
        for(const i of fields(a,b))if(canonicalString(a[i])!==canonicalString(b[i])){
          const t=(Number(i)+1)+'ターン目'
          left[t]=a[i]??null;right[t]=b[i]??null
        }
        const prose=o=>Object.entries(o).map(([turn,r])=>turn+'\n'+(r?.narrative??r?.text??r?.n??'（なし）')).join('\n\n')
        pair(label[k],prose(left),prose(right))
        const rest=o=>Object.fromEntries(Object.entries(o).map(([turn,t])=>{
          if(!t||typeof t!=='object')return [turn,t]
          const {narrative,...extra}=t
          return [turn,extra]
        }))
        pair('入力と発言の記録',rest(left),rest(right))
      }else pair(label[k]||k,a,b)
    }
  }
  if(input&&ending.before)pair('入力欄',ending.before,null)
  if(details.children.length===1)add('p','現在の物語と同じ内容です。',details)
  for(const el of details.querySelectorAll('summary'))el.style.cssText='cursor:pointer;padding:10px 0;line-height:1.6;color:#dcd6ff;font-weight:600'
  return new Promise(resolve=>{
    const release=ok=>{
      document.removeEventListener('visibilitychange',cancel)
      window.removeEventListener('pagehide',cancel)
      dialog.close();dialog.remove();resolve(ok)
    }
    const cancel=()=>release(false)
    function btn(t,ok){
      const b=add('button',t)
      b.type='button';b.className=ok?'btn-p':'btn-s'
      b.style.cssText='width:100%;min-height:44px;margin-top:12px'
      b.onclick=e=>{if(e.isTrusted)release(ok&&valid())}
    }
    if(elsewhere){
      details.hidden=true
      btn('今は終了しない',false);btn('この生成を終了して確定版を開く',true)
    }else if(ending==='review')btn('控えを残して、この生成を終了し再開する',true)
    else if(input)btn('この生成を終了して入力に戻る',true)
    else if(!stored)btn(ending?'未保存の内容を退避して、クラウドの確定版から再開する':'クラウドの最新版から再開する',true)
    if(!elsewhere)btn(stored?'閉じる':'今は再開しない',false)
    dialog.oncancel=cancel
    document.addEventListener('visibilitychange',cancel)
    window.addEventListener('pagehide',cancel,{once:true})
    document.body.append(dialog);dialog.showModal();details.firstChild.focus({preventScroll:true})
  })
}


// Called only after a foreground HOME open. A reload alone cannot pick a side.
async function chooseCopy(id,j,intent,current){
 const tools=await localShelf(id)
 if(!tools||!await validSnapshot(id,j))return
 const {g,own,prefix,get}=tools,C=window.__v292DfixCC2
 const mark=g.markerKey(id),raw=localStorage.getItem(mark),m=JSON.parse(raw)
 const known=m?.lastConfirmed,here=projectionV2(id),rev=j.rev,source=j.serverHash
 const notCurrent=()=>!current()||intent.id!==id||!own()||!document.hasFocus()||inFlight||pushTimer||
   window.__v292Dfix543?.unsaved?.()?.active!==false||legacyHold(id)||localStorage.getItem('v292Dfix945_rescue_'+id)!==null
 if(!fromHome(intent)||!window.__chrEngineBoot?.__ran||notCurrent()||!here||C.validateServerRecord(here)||C.validateServerRecord(j.record)||here.title!==j.record.title||
    m?.storyId!==id||m.state!=='DIRTY_LOCAL'||!known||!Number.isSafeInteger(known.serverRev)||known.serverRev>rev||
    (rev===known.serverRev)!==(known.fingerprint===source)||m.draftId||m.adopt||m.userChoice||m.intake||m.inFlightSave||
    !g.keySetFull(id)||!stampOK(j)||!f697pEnabled()||!navigator.locks?.request)return
 const alone=()=>unfinished.allow(id)
 const snapshot=storyCopy(id,here),atOpen=canonicalString(here)
 const rawSend=localStorage.getItem(f697pKey(id)),rec=f697pRead(id)
 const unchanged=()=>!notCurrent()&&localStorage.getItem(mark)===raw&&localStorage.getItem(f697pKey(id))===rawSend
 const keys=Object.keys(snapshot),initial=keys.map(k=>localStorage.getItem(k))
 function safe(){
   try{return unchanged()&&keys.every((k,i)=>localStorage.getItem(k)===initial[i])}catch{return false}
 }
 const hash=await new Promise(done=>sha256hex(atOpen,done))
 if(!hash||!safe()||!await alone()||canonicalString(projectionV2(id))!==atOpen)return
 if(rec?rawSend!==rec.__f697pRaw||rec.lastConfirmedRev!==known.serverRev||rec.lastConfirmedHash!==known.fingerprint||
    !(rec.state===F697P_PREPARED&&!rec.outgoingV2Hash||
      rec.preServerRev===known.serverRev&&rec.preServerHash===known.fingerprint&&rec.outgoingV2Hash===rec.intendedCanonicalHash)
    :rawSend!==null)return
 const [last]=await g.pastDrafts(prefix),saved=await get(last)
 const b=saved?.b
 let retry=false
 if(b&&b.localGeneration===m.localGeneration&&b.baseServerRev===known.serverRev&&b.baseServerHash===known.fingerprint&&
    (b.observedServerRev===rev||b.observedServerRev<rev&&b.localFingerprint===hash&&JSON.stringify(b.snapshot)===JSON.stringify(snapshot))&&(!rec||b.localFingerprint===rec.intendedCanonicalHash)){
   // Only recognize an exact prefix of the actual write plan, never merge different local edits.
   const plan=C.buildWritePlan(id,j.record,{nativeGet:k=>localStorage.getItem(k)})
   const writes=new Map(plan.map(p=>[p.key,p.newValue]))
   const target=storyCopy(id,j.record,k=>writes.has(k)?writes.get(k):b.snapshot[k])
   let rest=false
   retry=plan.every(({key:k})=>{
     if(snapshot[k]===b.snapshot[k]){
       if(snapshot[k]!==target[k])rest=true
       return true
     }
     return !rest&&snapshot[k]===target[k]
   })&&keys.every(k=>writes.has(k)||snapshot[k]===b.snapshot[k])
 }
 if(!retry&&(hash===source||rec&&rec.intendedCanonicalHash!==hash))return
 const local=retry?saved.local:here,copy=retry?b.snapshot:snapshot,fp=retry?b.localFingerprint:hash
 const remote=intent.pendingTurn==='review'
 const end=remote&&await reviewOther(id,{...j,editScope:intent.scope},safe,true)
 if(remote&&!end)return
 const pending=!remote&&unfinished.match(id,j)
 const step=pending&&await unfinished.check(id)
 if(pending&&(!step||!['ready','released'].includes(step[0])||unfinished.saved!==fp))return
 if(!safe()||!await offerDraft(id,local,j.record,safe,false,remote?'review':step?.[0]==='ready')||!safe()||!await alone()||space(id,j.record))return
 const size=window.__v292DfixSTORYSIZE1,check=size.measureStr(JSON.stringify(j.record))
 if(check.over||check.chars>size.LIMITS.LIMIT_CHARS||check.bytes>size.LIMITS.HARD_BYTES)return
 const digest=await copyHash(copy)
 if(!digest||!safe())return
 const cut={snapshot:copy,check:safe,fp,prefix,digest}
 const k=retry?last:await new Promise(done=>g.draftCreate(id,{schema:2,reason:'LOCAL_COPY',serverRev:rev,detached:cut},(ok,e,k)=>done(ok&&k)))
 if(!k||!safe())return
 const backup=await get(k)
 if(!backup||backup.b.localFingerprint!==fp||JSON.stringify(backup.b.snapshot)!==JSON.stringify(copy)||!safe())return
 if(step&&(!await alone()||!await unfinished.release(id,step[1],j,safe)))return
 if(remote&&(!await alone()||!await end()||!safe()))return
 const live=await new Promise(done=>postSaveOnce({op:'listshadow'},(r,e)=>done(!e&&openIndex(r?.j,r?.status)({id,rev,serverHash:source,editEpoch:j.editEpoch,editScope:intent.scope}))))
   if(!live||live.editPending||live.editEpoch!==j.editEpoch+Number(remote)||live.rev!==rev||live.serverHash!==source||!safe())return
 if(remote){intent.epoch=live.editEpoch;delete intent.pendingTurn}
 if(!await alone()||!safe())return
 const done=()=>{
        if(!unchanged()||canonicalString(projectionV2(id))!==canonicalString(j.record))return false
        if(!g.confirm(id,rev,source,raw))return false
        if(rec&&f697pClearIfCurrent(id,rec,'LOCAL_COPY',rev)!=='JOURNAL_CLEARED')return false
        const next=localClean(id,g)
        return !notCurrent()&&next?.serverRev===rev&&next.fingerprint===source
      }
 const at=Date.now();intent.at=at
 if(hash===source)return done()
 sessionStorage.setItem('chr_c1_open',JSON.stringify({...intent,active:true}))
 return {start:r=>r===j.record&&safe()&&canonicalString(projectionV2(id))===atOpen&&!space(id,r)&&Date.now()>=at&&Date.now()-at<15000,done}
}


// Only list same-account copies when the settings sheet is opened.
async function showLocalCopies(){
 const id=storyId(),foot=document.getElementById('cfgFeedback')
 document.getElementById('local-copies')?.remove()
 if(editMode!=='owned'||!foot||!on()||!editable(id))return
 const v=await localShelf(id)
 if(!v)return
 const {g,own,prefix,get}=v
 if(indexedDB.databases&&!(await indexedDB.databases()).some(d=>d.name==='chr6_unsynced_recovery'))return
 const ids=await g.pastDrafts(prefix)
 if(!ids.length||!own()||!editable(id))return
 document.getElementById('local-copies')?.remove()
 const list=document.createElement('details'),summary=document.createElement('summary')
 summary.style.cssText='cursor:pointer;padding:10px 0;color:#dcd6ff';list.id='local-copies';summary.textContent='この端末に残した変更（'+ids.length+'件）';list.append(summary)
 for(const k of ids){
   const b=document.createElement('button');b.type='button';b.className='btn-s'
   b.textContent=new Date(Number(k.slice(prefix.length).split('-')[0])).toLocaleString('ja-JP')+' の控え'
   b.onclick=async ev=>{
     const ok=()=>own()&&editable(id)&&b.isConnected&&document.hasFocus()
     if(!ev.isTrusted||!ok())return
     const saved=await get(k)
     if(!ok())return
     const active=projectionV2(id)
     if(!saved||!active){foot.textContent='控えの内容を確認できません。物語は変更していません。';return}
     await offerDraft(id,saved.local,active,ok,true)
   }
   list.append(b)
 }
 foot.before(list)
}

let localOpening
  const oldReplies=new WeakMap()
  function fromDevice(id){return sameLocalReader(id)&&Date.now()-localOpening.at<15000}
  function sameLocalReader(id){
    try{
      const o=window.__v292Diso2?.owner(),s=window.__v292Diso2?.stampOf(id),a=localOpening
      return !!(a&&a.id===id&&a.localOwner===accountNow()&&openFrame&&!document.hidden&&document.hasFocus()&&
        Date.now()>=a.at&&o?.doc&&!o.bad&&o.doc===o.now&&s?.c===o.doc&&s.w===o.doc&&
        storyId()===id&&window.__v292DfixVAULTGATE2?.state(id)==='visible'&&!editLease&&!editPending)
    }catch{return false}
  }
function editGet(id,cb,reply){
    var read={op:'getstory',id:id,clientCanonicalSchemaMax:2};
    var intent=editIntent(id);
    if(intent?.localOwner&&!intent.creating&&intent.epoch===0&&!intent.resume&&fromHome(intent)){
      localOpening=intent
      sessionStorage.removeItem('chr_c1_open')
      intent=false
    }
    const receipt=oldReplies.get(reply)
    if(receipt){oldReplies.delete(reply);editHeld=true}
    if(!intent&&!editLease&&new URLSearchParams(location.search).get('new')==='1'){
      editHeld=true;return cb(null,'EDIT_HOLD')
    }

    function observe(r){
      const a=r?.j
      if(!a?.ok||a.id!==id)return
      const {editEpoch:epoch,rev,migration}=a
      if(!Number.isSafeInteger(epoch)||!Number.isSafeInteger(rev)||epoch<0||rev<0||
         epoch<editSeen||rev<editRevision||editMode==='owned'&&migration!=='owned'||
         migration==='legacy'&&epoch!==0)return false
      editMode=migration;editSeen=epoch;editRevision=rev
      if(editLease&&editLease.epoch<epoch)editLease=null
    }
    if(!intent)return postSaveOnce(read,async function(r,e){if(observe(r)===false)return cb(null,'EDIT_STALE');
      if(receipt){
        const a=r?.j,allowed=receipt.manual?sameLocalReader:fromDevice
        if(!receipt.manual&&receipt.id===id&&sameLocalReader(id)&&!a?.ok&&
          (e==='NETWORK_FAILED'||[408,502,503,504,522,524].includes(r?.status))){
          oldReplies.set(reply,{...receipt,manual:true})
          return cb(null,'DEVICE_READ_INTERRUPTED')
        }
        try{
          if(!e&&r?.status===200&&a.ok&&a.id===id&&a.rev===receipt.rev&&a.serverHash===receipt.hash&&
            a.migration==='owned'&&a.editEpoch===0&&a.authority==='canonical'&&a.recordSchema===2&&a.deleted===false&&
            a.originSupported===true&&!a.locked&&receipt.id===id&&allowed(id)&&await validSnapshot(id,a)&&
            allowed(id)&&canonicalString(projectionV2(id))===canonicalString(a.record))return cb(r,null)
        }catch{}
        return cb(null,'EDIT_HOLD')
      }
      if(!e&&r?.j?.authority==='canonical'&&!editable(id))return cb(null,'EDIT_HOLD');cb(r,e);});
    function current(){
      try{return JSON.parse(sessionStorage.getItem('chr_c1_open')).nonce===intent.nonce;}catch(_){return false;}
    }
    editPending=true;editHeld=true;editLease=null;
    function finish(r,e){editPending=false;if(current())sessionStorage.removeItem("chr_c1_open");cb(r,e);}
    const holder=crypto.randomUUID(),account=accountNow()
    const priorSave=!intent.resume&&f697pRead(id)
    const owns=(a,epoch)=>a?.ok===true&&a.editEpoch===epoch&&a.id===id&&a.rev===intent.revision&&a.serverHash===intent.target&&
      a.migration==='owned'&&a.authority==='canonical'&&a.recordSchema===2&&a.deleted===false&&a.originSupported===true;
    function currentOpen(g){
 const o=window.__v292Diso2?.owner?.()
 if(!openFrame||!o?.doc||o.bad||o.doc!==o.now)return false
 const m=g.state(id);
 return (m==='CLEAN'||(m===null&&localStorage.getItem("v292Dfix402_f781g_"+id)===null))&&
  storyId()===id&&account&&accountNow()===account&&!legacyHold(id)&&current()&&
  openInTime(intent,performance.getEntriesByType('navigation')[0])&&!document.hidden&&window.__chrEngineBoot?.__ran&&
  (intent.resume?!!localClean(id,g):
  fromHome(intent))
    }
    const stop=()=>finish(null,'EDIT_HOLD')
    let minted
    async function create(){
      try{
        const g=window.__v292Dfix781
        const ok=()=>!intent.resume&&!!g&&g.state(id)===null&&currentOpen(g)&&!priorSave
        if(!ok())return stop()
        const record=projectionV2(id)
        if(record?.turnCount!==0||space(id,record))return stop()
const map=window.__v292Dav2Map
const paths=record.body.assetSchema===2?map.idlessPaths(record.body):[]
if(paths.length?(typeof map.verifyOurs!=='function'||map.regWaiting(id)||map.regStalled(id)):av2Hold(id,record))return stop()
        const hash=await new Promise(done=>sha256hex(canonicalString(record),done))
        if(!ok()||!hash)return stop()
        const request={...read,op:'checkcreate',nonce:intent.nonce,scope:intent.scope,hash}
        const valid=j=>j?.ok&&j.id===id&&j.scope===intent.scope&&j.nonce===intent.nonce&&j.editEpoch===0&&j.rev===1&&
  (j.sourceHash===hash||j.sourceHash===undefined&&!paths.length&&j.serverHash===hash)&&
  (paths.length?typeof j.serverHash==='string'&&/^[a-f0-9]{64}$/.test(j.serverHash)&&j.serverHash!==hash:j.serverHash===hash)
        const receive=(r,e)=>{
          if(e||!valid(r?.j)||!ok())return stop()
          if(paths.length)minted={record,hash,paths}
intent.target=r.j.serverHash;intent.revision=1;intent.creating=false
          lookup()
        }
        postSaveOnce({...request,op:'create2',record},(r,e)=>{
          if(!e&&valid(r?.j))return receive(r)
          if(!ok())return stop()
          postSaveOnce(request,receive)
        })
      }catch(_){stop()}
    }
    function lookup(){
      const cached=joined?.id===id&&joined.lookup
      if(cached)joined.lookup=null
      const open=cached&&cached.j.editEpoch===intent.epoch&&owns(cached.j,intent.epoch)?
        cb=>cb(cached,null):cb=>postSaveOnce(read,cb)
      open(async function(r,e){
      if(intent.creating)return !e&&r?.status===404&&r.j?.errorCode==='not-found'?create():stop()
      if(e||r?.status!==200)return finish(null,'EDIT_HOLD');
      var j=r&&r.j;
      if(e||!j||!j.ok||j.id!==id||!Number.isSafeInteger(j.editEpoch)||j.deleted||j.authority!=='canonical')return finish(r,e);
      if(observe(r)===false)return finish(null,"EDIT_STALE");
      if(editMode==='legacy'&&j.editEpoch===0){editHeld=false;return finish(r,e)}
      if(editMode!=='owned')return finish(null,'EDIT_HOLD');
      if(!current()||editSeen>intent.epoch||!owns(j,intent.epoch)||intent.pendingTurn&&(intent.pendingTurn==='review'?window.__v292Dfix781?.state(id)!=='DIRTY_LOCAL':!unfinished.match(id,j)))return finish(null,'EDIT_HOLD');
      var g=window.__v292Dfix781;
      const recovering=!!priorSave
      function okLocal(){
 if(recovering){
   const proof=localClean(id,g)
   if(proof?.fingerprint!==j.serverHash||proof?.serverRev!==j.rev)return false
 }
 return currentOpen(g)
 }
      try{
        if(recovering&&g?.state(id)==='DIRTY_LOCAL'&&!f697pLast?.verdict){
          if(!account||openingProof||document.hidden||!stampOK(j))return finish(null,'EDIT_HOLD')
          // 同じ未送信分がこの画面の判定待ちなら、成功とはみなさず既存の退避確認へ。
          const waitingHere=()=>f914Armed && f914Armed.id===id && f914Armed.serverRev===j.rev &&
            typeof priorSave.__f697pRaw==='string' && f914Armed.rec.__f697pRaw===priorSave.__f697pRaw &&
            f697pGet(f697pKey(id))===priorSave.__f697pRaw
          // A lost save reply can leave a verified read in progress past the short fallback.
          // Wait only within this Home open. Never retry or turn a timeout into proof.
          let checking=false
          const remaining=()=>15000-(Date.now()-intent.at)
          const access=window.__v292DfixVAULTUNI1
          const sameOpen=()=>openFrame&&!document.hidden&&current()&&storyId()===id&&accountNow()===account&&
            remaining()>0&&remaining()<=15000&&lsg('v292DfixRESUME1Off')!=='1'&&
            access?.on()&&access.freshNow()&&access.send(id)===''
          if(!waitingHere()&&!await new Promise(done=>{
            let hint,timer=setTimeout(()=>{
              try{
                if(f697pReconciled&&!f697pLast&&sameOpen()&&priorSave.state===F697P_ARMED&&
                   Number.isSafeInteger(priorSave.preServerRev)&&priorSave.preServerRev+1===j.rev&&priorSave.outgoingV2Hash===j.serverHash&&
                   typeof priorSave.__f697pRaw==='string'&&f697pGet(f697pKey(id))===priorSave.__f697pRaw){
                  checking=true
                  const bar=document.getElementById('topStatus')
                  if(bar&&!bar.textContent){hint=document.createTextNode('保存状態を確認しています…');bar.appendChild(hint)}
                  timer=setTimeout(()=>openingProof?.(),remaining())
                  return
                }
              }catch(_){}
              openingProof?.()
            },F697P_WAIT_MS)
            openingProof=(sid,v,o)=>{
              if(v==='WAIT_AUTHORITY'&&(sid!==id||!waitingHere()))return
              clearTimeout(timer);openingProof=null;hint?.remove()
              done(sid===id&&v==='CLEARED_STALE_LANDED'&&o?.serverRev===j.rev&&o.journalClear==='JOURNAL_CLEARED')
            }
          })&&(checking||g.state(id)!=='DIRTY_LOCAL'))return finish(null,'EDIT_HOLD')
          if(checking&&!sameOpen())return finish(null,'EDIT_HOLD')
        }
        if(!g||!okLocal()){
          const chosen=g&&!intent.resume&&g.state(id)==='DIRTY_LOCAL'&&await chooseCopy(id,j,intent,current)
          if(chosen?.start)return cb(r,null,chosen)
          if(chosen!==true||!okLocal())return finish(null,'EDIT_HOLD')
        }
        var claim=Object.assign({},read,{qaAutoRows:"60P",receiptOk:true,editOpen:{epoch:intent.epoch,scope:intent.scope,holder:holder,rev:j.rev,hash:j.serverHash}});
      }catch(_){return finish(null,'EDIT_HOLD');}
      try{
        const guard=window.__v292DfixSTORYSIZE1, m=guard.measureStr(JSON.stringify(j.turnDelta===1?{...j.record,body:{...j.record.body,turns:[]}}:j.record))
        if(m.over||m.chars>guard.LIMITS.LIMIT_CHARS||m.bytes>guard.LIMITS.HARD_BYTES)return finish(null,'EDIT_HOLD')
      }catch(e){return finish(null,'EDIT_HOLD')}
      contentHashV2(id,async function(h){
        if(!await validSnapshot(id,j))return finish(null,'EDIT_HOLD')
        if(minted){
  try{
    const {record,hash,paths}=minted,map=window.__v292Dav2Map
    const after=j.record, original=canonicalString(record), landed=canonicalString(after)
    const expected={...record,body:{...record.body,cast:after.body.cast,bindings:after.body.bindings}}
    const ready=()=>!intent.resume&&okLocal()&&g.state(id)===null&&!priorSave&&!inFlight&&!pushTimer&&
      !map.regWaiting(id)&&!map.regStalled(id)&&window.__v292Dfix543?.unsaved()?.active===false
    if(h!==hash||!ready()||!map.verifyOurs(record.body,after.body,paths)?.ok||
       canonicalString(expected)!==landed||space(id,after))return stop()
    const start=rec=>rec===after&&ready()&&canonicalString(rec)===landed&&
      canonicalString(projectionV2(id))===original&&!space(id,rec)
    const done=()=>ready()&&canonicalString(projectionV2(id))===landed&&
      g.confirm(id,j.rev,j.serverHash)&&localClean(id,g)?.fingerprint===j.serverHash
    sessionStorage.setItem('chr_c1_open',JSON.stringify({...intent,active:true}))
    return cb(r,null,{start,done})
  }catch{return stop()}
}
if(h&&h!==j.serverHash&&!intent.resume&&j.recordSchema===2&&okLocal()){
       try{
        const safe=localClean(id,g)
         if(!joined&&j.turnDelta===1&&safe?.fingerprint===h&&safe.serverRev<j.rev&&freshApply(id,safe)){
           const key=keyOf(id),raw=lsg(key),old=projectionV2(id)
           const ref=await reference(j)
           if(!okLocal()||localClean(id,g)?.fingerprint!==h||lsg(key)!==raw||
              canonicalString(old)!==canonicalString(projectionV2(id)))return stop()
           if(old.title!==j.record.title){
             const oldRef=await reference({record:old,rev:safe.serverRev,serverHash:h})
             if(!okLocal()||localClean(id,g)?.fingerprint!==h||lsg(key)!==raw||
                canonicalString(old)!==canonicalString(projectionV2(id)))return stop()
             const a=bindTurns(id,key,raw,raw,{record:old,ref:oldRef})
             window.__v292Dfix654._native('setItem').call(localStorage,key,raw)
             if(!updateConfirmedName(id,old.title,j.record.title))return stop()
             a.base={record:j.record,ref}
             a.advance={rev:safe.serverRev,hash:h,target:j.serverHash,check:canonicalString(header(projectionV2(id)))}
           }else bindTurns(id,key,raw,raw,{record:j.record,ref})
         }
        if(!okLocal()||space(id,j.record))return finish(null,'EDIT_HOLD');
        if(safe&&(safe.fingerprint===h||confirmedHead(id,safe,j))&&Number.isSafeInteger(safe.serverRev)&&safe.serverRev<j.rev&&
           freshApply(id,safe)){
          sessionStorage.setItem('chr_c1_open',JSON.stringify({...intent,active:true}))
          return cb(r,null)
        }
       }catch(e){}
      }
      if(!h||h!==j.serverHash||!okLocal()||!document.getElementById('sendBtn')||!document.getElementById('story'))return finish(null,'EDIT_HOLD')
      postSaveOnce(claim,async function(x,err){
        const a=x?.j
        let granted=false
        try{
          if(!err&&x?.status===200&&owns(a,claim.editOpen.epoch+1)){
            const same='readReceipt' in a
            if((same?a.readReceipt===holder&&!('record' in a):await validSnapshot(id,a))&&okLocal()&&observe(x)!==false){
              if(same)a.record=j.record
              editLease={id,epoch:a.editEpoch,holder,hash:a.serverHash,scope:intent.scope,rev:a.rev,account,auto:a.auto,autoView:relay.view}
              if(j.turnDelta===1&&a.turnDelta===1){
                editLease.saved={rev:j.rev,hash:j.serverHash,record:j.record}
              }
              granted=true
            }
          }
        }catch(_){}
        if(granted){unfinished.forget(id);return finish(x,null)}
        finish(null,'EDIT_HOLD');
      });
      });
    });}
    lookup();
  }
  function editable(id){
    return !editHeld&&!editPending&&((editMode==='legacy'&&editSeen===0)||
      (editMode==='owned'&&editLease&&editLease.id===id&&editLease.epoch===editSeen&&!legacyHold(id)));
  }
  let previousBody
  function awaitingAck(id){
    return deltaReady(id)&&!!(inFlight||pushTimer||f697pRead(id))
  }
  function historyCovers(id,previous,current,guard=false){
    try{
      const receipt=previousBody
      const b=turnBase(),proof=localClean(id,g781())
      if(!receipt||!proof||receipt.grant!==editLease||b?.[0]!==id||b[3]!==receipt.rev||b[4]!==receipt.hash||
          proof.serverRev!==b[3]||proof.fingerprint!==b[4]||inFlight||pushTimer||!on()||
          lsg('v292DfixCloudCopyOff')==='1'||f697pRead(id)||!previous||!current||
          (!receipt.history&&(guard||!receipt.append))||previous.turns.length!==receipt.body.turns.length)return false
      const {cfg,...body}=previous
      // Only skip a NEW copy. Keep unique device fields, unknown keys and edits.
      if(!cfg||!current.cfg||Object.keys(cfg).some(k=>!CANONICAL_CFG_ALLOW.includes(k)&&
         canonicalString([cfg[k]])!==canonicalString([current.cfg[k]])))return false
      if(body.origin?.synced===1){
        body.origin={...body.origin}
        delete body.origin.synced
      }
      const prior=av2Push({...body,cfg:canonicalStoryCfg(cfg)},id)
      return !!prior&&canonicalString(prior)===canonicalString(receipt.body)
    }catch{return false}
  }
  function turnBase(a=editLease){
    if(location.origin!=='https://chronicle-app.pages.dev'||!a||a!==editLease||!editable(a.id)||a.id!==storyId()||!a.account||accountNow()!==a.account)return
    const v=canonCtx?.id===a.id&&canonCtx.rev>=a.rev?canonCtx:a
    return [a.id,a.epoch,a.holder,v.rev,v.hash]
  }
  // The automatic portrait write already verified its single-step ACK and readback.
  // Share the normal landing only for that exact record and this same editing lease.
  async function acceptProfile(base,result){
    try{
      const [id,epoch,,from]=base,rev=result.serverRev,g=g781()
      if(result.mirror!=='PERSISTED_EQUALS_READBACK'||result.base?.from!==from||result.base.to!==rev||rev!==from+1)return false
      const same=()=>editMode==='owned'&&editSeen===epoch&&editRevision===rev&&docAuthoritySchema2(id)&&
        !inFlight&&!pushTimer&&!f697pRead(id)&&!canonHold[id]&&JSON.stringify(turnBase())===JSON.stringify(base)
      if(!same())return false
      await Promise.resolve() // let the local mirror finish its write marker
      const raw=lsg('v292Dfix402_f781g_'+id),m=JSON.parse(raw),lc=m.lastConfirmed,record=projectionV2(id)
      if(m.storyId!==id||m.state!=='DIRTY_LOCAL'||m.inFlightSave||lc?.serverRev!==rev||
         !await validSnapshot(id,{record,serverHash:lc.fingerprint})||!same()||
         canonicalString(projectionV2(id))!==canonicalString(record)||!g.confirm(id,rev,lc.fingerprint,raw))return false
      canonCtx={id,rev,hash:lc.fingerprint}
      f697kLanded(id,record,'profile')
      return true
    }catch{return false}
  }
  function stepReply(action,nonce,args,base,needPrevious){
    return new Promise(done=>postSaveOnce({op:'turnstep',action,base,nonce,args,...(needPrevious?{needPrevious:true,retryRoster:!!window.__v292Dfix307api?.retryRoster}:{})},(r,e)=>{
      if(r?.status===409){
        if(r.j?.newer)window.__v292Dfix697.qaSuperseded(base[0],base[1])
        return done(false)
      }
      const j=r?.j
      done(!e&&r?.status===200&&j?.ok===true&&j.action===action&&j.nonce===nonce&&JSON.stringify(j.base)===JSON.stringify(base)?j:null)
    }))
  }
  async function turnStep(action,nonce,args,needPrevious){
    const base=turnBase()
    if(!base||!nonce)return false
    const v=await stepReply(action,nonce,args,base,needPrevious)
    return v&&JSON.stringify(turnBase())===JSON.stringify(base)?(needPrevious?v:true):null
  }
  function editWrite(body,cb){
    if(body.op!=='putcanonical')return true;
    if(!editable(body.id)||editLease&&typeof G!=='undefined'&&G.qaLink?.preparing){cb(null,'EDIT_HOLD');return false;}
    if(editLease){
      body.editProof={epoch:editLease.epoch,holder:editLease.holder}
      const tag=typeof G!=='undefined'&&G.qaLink?.selected
      if(tag)body.turnProof=tag
    }
    return true;
  }


  function homeDocument(){
    return /^\/home(?:\.html)?\/?$/.test(location.pathname)&&!!window.__v292DhomeRS1
  }
  async function restoreHistory(body, ticket, cb){
    const hold=()=>cb(null,'EDIT_HOLD')
    try{
      const {id,expectedRev:rev,expectedHash:hash}=body
      const take=window.__v292DhomeRS1.takeRestore(ticket,id,rev,hash)
      if(!take?.current()||body.record.schema!==2||body.record.deleted!==false||
         !await validSnapshot(id,{record:body.record,serverHash:body.restoreFrom.hash})||!take.current())return hold()
      const {epoch,scope}=take,holder=crypto.randomUUID()
      const read={op:'getstory',id,clientCanonicalSchemaMax:2,receiptOk:true,editOpen:{epoch,scope,holder,rev,hash}}
      const a=await new Promise(done=>postSaveOnce(read,(r,e)=>done(!e&&r?.status===200&&r.j)))
      if(!take.current()||!a?.ok||a.id!==id||a.rev!==rev||a.serverHash!==hash||a.editEpoch!==epoch+1||
         a.authority!=='canonical'||a.recordSchema!==2||a.deleted!==false||a.migration!=='owned'||
         a.readReceipt!==holder||!a.originSupported)return hold()
      const store=window.__v292DfixSTORE1b
      if(await store.restoreCheck(id))return hold()
      const check=await store.restoreProof(id)
      if(check?.why||check?.rev!==rev||check?.fp!==hash||!take.current())return hold()
      body.editProof={epoch:epoch+1,holder}
    if(a.turnDelta===1){body.delta={restore:true};delete body.record}
      return sendOnce(body,cb)
    }catch{return hold()}
  }
  function postSaveOnce(body, cb){
    if (!editWrite(body,cb))return;
    return sendOnce(body,cb)
  }
  function sendOnce(body,cb){
    if (!isLoggedIn()){ cb(null, 'NOT_LOGGED_IN'); return; }
    try { f733SidePortAttempt(body); } catch(e){}          /* ★fix733: 送信を試みた時点で invalidate */
    var ac = null, timer = null;
    try { ac = new AbortController(); timer = setTimeout(function(){ try { ac.abort(); } catch(e){} }, TIMEOUT_MS); } catch(e){}
    var opts = { method: 'POST', headers: authHeaders(body), body: JSON.stringify(body) };
    if (ac) opts.signal = ac.signal;
    sz1Send(body, opts, function(){ return fetch(proxyUrl() + '/save', opts); }).then(function(res){   /* ★STORYSIZE1 */
      return res.json().then(function(j){ return { status: res.status, j: j }; },
                             function(){ return { status: res.status, j: null }; });
    }).then(function(r){
      if (timer) clearTimeout(timer);
      /* ★fix871: callback（= projection を作る側）より **前**に capability を確定させる。
         ここ 1 箇所で全 op を覆うので、各 getstory callback に手を入れずに済む。 */
      try { f871NoteEnvelope(body && body.op, r.j, r.status); } catch(e2){}
      cb({ status: r.status, j: r.j || {} }, null);
      try { bk1Saved(body, r.status, r.j); } catch(eB){}   /* ★BKLESS1: callback の後・何も変えない */
    })['catch'](function(e){
      if (timer) clearTimeout(timer);
      cb(null, 'NETWORK_FAILED');
    });
  }

  /* ★★fix755: putCanonicalOnce の単一実装（export と canonicalCommit2 が共有。duplicate 禁止）。
     契約は fix717/fix750 のまま byte 同一の意味論:
       ・op 固定 / whitelist 組立 / record.schema===2 のときだけ clientCanonicalSchemaMax:2。 */
  function putCanonicalOnceImpl(payload, cb){
    var p = (payload && typeof payload === 'object') ? payload : null;
    if (!p) { cb(null, 'BAD_PAYLOAD'); return; }
    var id = (p.id == null) ? '' : String(p.id);
    if (!id) { cb(null, 'BAD_STORY_ID'); return; }
    if (!p.record || typeof p.record !== 'object') { cb(null, 'BAD_RECORD'); return; }
    var xr = +p.expectedRev;
    if (!(xr >= 0)) { cb(null, 'BAD_EXPECTED_REV'); return; }
    var xh = (p.expectedHash == null) ? '' : String(p.expectedHash);
    if (!xh) { cb(null, 'BAD_EXPECTED_HASH'); return; }
    var mid = (p.mid == null) ? '' : String(p.mid);
    if (!mid) { cb(null, 'BAD_MID'); return; }
    /* ★caller が渡してきた op / 任意 field は捨てて whitelist から組み直す。 */
    var body = { op: 'putcanonical', id: id, expectedRev: Math.floor(xr), expectedHash: xh,
                 record: p.record, mid: mid };
    if (p.clientMeta && typeof p.clientMeta === 'object') body.clientMeta = p.clientMeta;
    /* ★RESTORE1 r2（GPT #127-ZJ・Worker v46.59-restore1）: 前の版に戻すときだけ restoreFrom = { rev, kind, hash } を足す。
       渡されたときは形を確かめ、崩れていれば送らない（BAD_RESTORE_FROM）。渡さない通常の保存の body は 1 バイトも変わらない。
       rev は 1 以上（Worker v46.59-restore1 の bad-restore-from と同じ境界。控えの行は rev 1 以上しか無い・integration 試験で照合）。 */
    if (p.restoreFrom != null){
      var rf = p.restoreFrom;
      if (typeof rf !== 'object' || (rf.kind !== 'last' && rf.kind !== 'spaced' && rf.kind !== 'preshrink' && rf.kind !== 'prerestore' && rf.kind !== 'devold') ||   /* ★BKLESS1B r2: devold */
          typeof rf.rev !== 'number' || !isFinite(rf.rev) || rf.rev < 1 || Math.floor(rf.rev) !== rf.rev || typeof rf.hash !== 'string' || !/^[0-9a-f]{64}$/.test(rf.hash)){ cb(null, 'BAD_RESTORE_FROM'); return; }
      body.restoreFrom = { rev: rf.rev, kind: rf.kind, hash: rf.hash };
    }
    /* ★★fix750(C1_WRITE_PATH_WIRING): schema2 canonical write のときだけ
         clientCanonicalSchemaMax を whitelist に加える。
       ・Worker v39 は schema2 record に対して clientCanonicalSchemaMax >= 2 を要求し、
         無ければ CLIENT_SCHEMA_TOO_OLD で fail-closed する（= negative control を壊さない）。
       ・**record.schema === 2 のときだけ** 送る。schema1 の既存 payload は 1 バイトも変えない。
       ・値は caller の申告をそのまま流さず 2 に正規化する（capability 詐称の余地を作らない）。
         schema2 を送る client は定義上 v2-capable であり、それ以外の値に意味は無い。 */
    if (p.record.schema === 2) body.clientCanonicalSchemaMax = 2;
    if(p.record.schema===2&&editMode==='legacy'&&fromDevice(id))return postSaveOnce(body,(r,e)=>{
      const v=r?.j
      if(!e&&r?.status===200&&v?.ok&&v.canonicalWrite&&v.id===id&&v.rev===xr+1&&v.serverHash&&fromDevice(id))
        oldReplies.set(v,{id,rev:v.rev,hash:v.serverHash})
      cb(r,e)
    })
    if(body.restoreFrom&&homeDocument())return restoreHistory(body,p.restoreTicket,cb)
    if(p.change&&deltaReady(id)&&p.record.schema===2){
      const {prefix,suffix,turns}=p.change
      body.delta={prefix,suffix,hash:p.v2hash,record:{...p.record,body:{...p.record.body,turns}}}
      delete body.record
    }
    postSaveOnce(body, cb);
  }

  /* ★av2 C2 (GPT 911): Asset v2 READ port for the presentation plane. Exactly two read ops (portrait.list / asset.get),
     same transport + auth headers as postSaveOnce. No write op can pass here. asset.get returns raw image bytes. */
  function assetV2ReadImpl(op, args, cb){
    cb = (typeof cb === 'function') ? cb : function(){};
    if (op !== 'portrait.list' && op !== 'asset.get' && op !== 'portrait.candidates'){ cb(null, 'OP_NOT_ALLOWED'); return; }   /* ★GPT 915: candidates (read) for the migration UI */
    if (!isLoggedIn()){ cb(null, 'NOT_LOGGED_IN'); return; }
    var a = (args && typeof args === 'object') ? args : {};
    var body = { op: op };
    if (op === 'portrait.list'){ if (typeof a.story_id !== 'string' || !a.story_id){ cb(null, 'BAD_STORY_ID'); return; } body.story_id = a.story_id; }
    else if (op === 'portrait.candidates'){ if (typeof a.story_id !== 'string' || !a.story_id || typeof a.character_id !== 'string' || !/^ch_[A-Za-z0-9_-]{8,64}$/.test(a.character_id)){ cb(null, 'BAD_ARGS'); return; } body.story_id = a.story_id; body.character_id = a.character_id; }
    else { if (typeof a.asset_id !== 'string' || !a.asset_id){ cb(null, 'BAD_ASSET_ID'); return; } body.asset_id = a.asset_id; }
    var ac = null, timer = null;
    try { ac = new AbortController(); timer = setTimeout(function(){ try { ac.abort(); } catch(e){} }, TIMEOUT_MS); } catch(e){}
    var opts = { method: 'POST', headers: authHeaders(body), body: JSON.stringify(body) };
    if (ac) opts.signal = ac.signal;
    fetch(proxyUrl() + '/save', opts).then(function(res){
      var ct = ''; try { ct = res.headers.get('content-type') || ''; } catch(e){}
      if (op === 'asset.get' && res.status === 200) return res.arrayBuffer().then(function(buf){ return { status: 200, bytes: buf, type: ct }; });
      return res.json().then(function(j){ return { status: res.status, j: j }; }, function(){ return { status: res.status, j: null }; });
    }).then(function(r){ if (timer) clearTimeout(timer); cb(r, null); })['catch'](function(){ if (timer) clearTimeout(timer); cb(null, 'NETWORK_FAILED'); });
  }

  /* ★av2 write port (GPT 913 Q3 ensure_first / GPT 915 minimal Owner migration UI): the ONLY Asset v2 write ops the client may send —
     explicit Owner actions only (callers: __chronicleAssetV2.ensureFirst / secureCharacter / adoptCandidate). Exact op list, fixed body
     shape per op, no retry here. Longer timeout: ensure_first generates one image on the server. */
  var AV2_EF_TIMEOUT_MS = 90000;
  var AV2_CID_RE = /^ch_[A-Za-z0-9_-]{8,64}$/, AV2_LK_RE = /^v292av2_n[0-9a-z]{1,13}(?:_s[0-9a-z]{1,13})?$/, AV2_AID_RE = /^[A-Za-z0-9_-]{4,80}$/;
  function assetV2WriteImpl(op, args, cb){
    cb = (typeof cb === 'function') ? cb : function(){};
    if (!isLoggedIn()){ cb(null, 'NOT_LOGGED_IN'); return; }
    var a = (args && typeof args === 'object') ? args : {};
    if (typeof a.story_id !== 'string' || !a.story_id){ cb(null, 'BAD_STORY_ID'); return; }
    if (typeof a.character_id !== 'string' || !AV2_CID_RE.test(a.character_id)){ cb(null, 'BAD_CHARACTER_ID'); return; }
    var body = { op: op, story_id: a.story_id, character_id: a.character_id };
    if (op === 'portrait.ensure_first'){ /* ★av2f client (audit P2C D3): owner_confirmed_empty_profile is never forwarded — 「外見情報が無いことの確認」は人物発明の承認ではない */ }
    else if (op === 'portrait.import_legacy'){ if (typeof a.legacy_k !== 'string' || !AV2_LK_RE.test(a.legacy_k)){ cb(null, 'BAD_LEGACY_KEY'); return; } body.legacy_k = a.legacy_k; }
    else if (op === 'portrait.import_device_copy'){
      if (typeof a.data !== 'string' || a.data.indexOf('data:image/') !== 0){ cb(null, 'BAD_DATA'); return; }
      body.data = a.data; body.owner_explicit = true; if (typeof a.legacy_k === 'string' && AV2_LK_RE.test(a.legacy_k)) body.legacy_k = a.legacy_k;
    }
    else if (op === 'portrait.adopt'){
      if (typeof a.asset_id !== 'string' || !AV2_AID_RE.test(a.asset_id)){ cb(null, 'BAD_ASSET_ID'); return; }
      if (typeof a.expected_rev !== 'number' || !(a.expected_rev >= 0)){ cb(null, 'BAD_EXPECTED_REV'); return; }
      body.asset_id = a.asset_id; body.expected_rev = a.expected_rev;
    }
    else if (op === 'portrait.regenerate'){
      /* ★av2f client (GPT #31-b): the only regenerate the client may send is the Owner's explicit 「新しいデザインを生成（候補のみ）」.
         explicit_new_draw must be the boolean true (the Worker is strict too); nothing else is forwarded. */
      if (a.explicit_new_draw !== true){ cb(null, 'EXPLICIT_NEW_DRAW_REQUIRED'); return; }
      body.explicit_new_draw = true;
    }
    else { cb(null, 'OP_NOT_ALLOWED'); return; }
    var ac = null, timer = null;
    try { ac = new AbortController(); timer = setTimeout(function(){ try { ac.abort(); } catch(e){} }, (op === 'portrait.ensure_first' || op === 'portrait.regenerate') ? AV2_EF_TIMEOUT_MS : TIMEOUT_MS); } catch(e){}
    var opts = { method: 'POST', headers: authHeaders(body), body: JSON.stringify(body) };
    if (ac) opts.signal = ac.signal;
    fetch(proxyUrl() + '/save', opts).then(function(res){
      return res.json().then(function(j){ return { status: res.status, j: j }; }, function(){ return { status: res.status, j: null }; });
    }).then(function(r){ if (timer) clearTimeout(timer); cb(r, null); })['catch'](function(){ if (timer) clearTimeout(timer); cb(null, 'NETWORK_FAILED'); });
  }
  function assetV2EnsureFirstImpl(args, cb){ assetV2WriteImpl('portrait.ensure_first', args, cb); }
  /* ★MIDICON3 (laneMIDICON3 2026-11-01・GPT #127-PC「fix697 の専用書き込み口 Local GO（正本・競合保護を維持）」):
     途中から登場したキャラの「画像専用の控え」(ch_mx) だけの専用の口。assetV2WriteImpl は広げない（character_id 必須・既存 op のまま）。
     ・op は 3 つだけ（portrait.mx_list 読む / portrait.mx_ensure 作る / portrait.mx_claim 昇格したキャラへ写す）。送る項目は op ごとに固定し、それ以外は捨てる。
     ・mx_ensure は character_id を送らない（番号は Worker が決める）。postSaveOnce を通らない＝fix733 TYPE A・canonical の CAS・afterSidePort・再読み込みに触れない。
     ・ここでは再送しない。待ち時間は mx_ensure 150 秒（Worker の札 300 秒より短い）、ほかは TIMEOUT_MS。時間切れは 'TIMEOUT'（呼び手は送り直さず mx_list を 1 回読むだけ）。
     ・何も保存しない（ch_mx の番号を S・長期記憶・名簿・sidecar に書かない）。 */
  var AV2_MX_TIMEOUT_MS = 150000, AV2_MX_ID_RE = /^ch_mx[A-Za-z0-9_-]{22}$/;
  var AV2_MX_KINDS = { human: 1, spirit: 1, yokai: 1, creature: 1, shadow: 1 };
  var AV2_MX_TRAITS = { pale: 1, hollow_eyes: 1, translucent: 1, wet_hair: 1, hair_over_face: 1, lifeless: 1, eye_glow: 1, dark_haze: 1 };
  function av2MxStr(s, max){ return (typeof s === 'string' && s.length >= 1 && s.length <= max) ? s : null; }
  function assetV2MxImpl(op, args, cb){
    cb = (typeof cb === 'function') ? cb : function(){};
    if (!isLoggedIn()){ cb(null, 'NOT_LOGGED_IN'); return; }
    var a = (args && typeof args === 'object') ? args : {};
    if (typeof a.story_id !== 'string' || !a.story_id){ cb(null, 'BAD_STORY_ID'); return; }
    var body = { op: op, story_id: a.story_id };
    if (op === 'portrait.mx_list'){ /* story_id only */ }
    else if (op === 'portrait.mx_ensure'){
      var h = av2MxStr(a.handle, 40); if (!h){ cb(null, 'BAD_HANDLE'); return; }
      var tc = a.expected_turn_count; if (typeof tc !== 'number' || !(tc >= 0) || Math.floor(tc) !== tc){ cb(null, 'BAD_TURN_COUNT'); return; }
      var ap = av2MxStr(a.appearance, 400); if (!ap){ cb(null, 'BAD_APPEARANCE'); return; }
      if (!AV2_MX_KINDS[a.kind]){ cb(null, 'BAD_KIND'); return; }
      var vs = [];
      if (a.variants != null){ if (!Array.isArray(a.variants) || a.variants.length > 3){ cb(null, 'BAD_VARIANTS'); return; }
        for (var i = 0; i < a.variants.length; i++){ var v = av2MxStr(a.variants[i], 40); if (!v){ cb(null, 'BAD_VARIANTS'); return; } vs.push(v); } }
      var tr = [];
      if (a.traits != null){ if (!Array.isArray(a.traits) || a.traits.length > 4){ cb(null, 'BAD_TRAITS'); return; }
        for (var j = 0; j < a.traits.length; j++){ if (!AV2_MX_TRAITS[a.traits[j]]){ cb(null, 'BAD_TRAITS'); return; } tr.push(a.traits[j]); } }
      body.handle = h; body.expected_turn_count = tc; body.appearance = ap; body.kind = a.kind;
      if (vs.length) body.variants = vs;
      if (tr.length) body.traits = tr;
      if (a.gender === '女性' || a.gender === '男性') body.gender = a.gender;
      if (a.character_id != null){   /* ★W-MXREG: a registered NPC's id (Worker checks it belongs to this account + story). Never a ch_mx id. kill: localStorage v292DfixMIDICONregOff='1' */
        var regOff = false; try { regOff = window.localStorage.getItem('v292DfixMIDICONregOff') === '1'; } catch(e){}
        if (regOff){ cb(null, 'REG_OFF'); return; }
        if (typeof a.character_id !== 'string' || !AV2_CID_RE.test(a.character_id) || AV2_MX_ID_RE.test(a.character_id)){ cb(null, 'BAD_CHARACTER_ID'); return; }
        if (a.variants != null){ cb(null, 'BAD_VARIANTS'); return; }
        body.character_id = a.character_id;
      }
    }
    else if (op === 'portrait.mx_claim'){
      if (typeof a.extra_id !== 'string' || !AV2_MX_ID_RE.test(a.extra_id)){ cb(null, 'BAD_EXTRA_ID'); return; }
      if (typeof a.character_id !== 'string' || !AV2_CID_RE.test(a.character_id) || AV2_MX_ID_RE.test(a.character_id)){ cb(null, 'BAD_CHARACTER_ID'); return; }
      body.extra_id = a.extra_id; body.character_id = a.character_id;
    }
    else if (op === 'portrait.mx_redo'){   /* ★MXREDO1 (2026-12-06): a new picture of a figure that already has an automatic one. ids only — the Worker reads the figure from its own record.
         { extra_id } = make one candidate (billable, the long wait) / { extra_id, adopt, expected_rev } = choose a picture / { extra_id, peek: true } = how many are left today (read only) */
      if (typeof a.extra_id !== 'string' || !AV2_MX_ID_RE.test(a.extra_id)){ cb(null, 'BAD_EXTRA_ID'); return; }
      body.extra_id = a.extra_id;
      if (a.peek === true) body.peek = true;
      else if (a.adopt != null){
        if (typeof a.adopt !== 'string' || !AV2_AID_RE.test(a.adopt)){ cb(null, 'BAD_ASSET_ID'); return; }
        var er = a.expected_rev; if (typeof er !== 'number' || !(er >= 0) || Math.floor(er) !== er){ cb(null, 'BAD_REV'); return; }
        body.adopt = a.adopt; body.expected_rev = er;
      }
    }
    else { cb(null, 'OP_NOT_ALLOWED'); return; }
    var ac = null, timer = null, timedOut = false;
    try { ac = new AbortController(); timer = setTimeout(function(){ timedOut = true; try { ac.abort(); } catch(e){} }, (op === 'portrait.mx_ensure' || (op === 'portrait.mx_redo' && !body.adopt && !body.peek)) ? AV2_MX_TIMEOUT_MS : TIMEOUT_MS); } catch(e){}
    var opts = { method: 'POST', headers: authHeaders(body), body: JSON.stringify(body) };
    if (ac) opts.signal = ac.signal;
    fetch(proxyUrl() + '/save', opts).then(function(res){
      return res.json().then(function(j){ return { status: res.status, j: j }; }, function(){ return { status: res.status, j: null }; });
    }).then(function(r){ if (timer) clearTimeout(timer); cb(r, null); })['catch'](function(){ if (timer) clearTimeout(timer); cb(null, timedOut ? 'TIMEOUT' : 'NETWORK_FAILED'); });
  }

  window.__v292Dfix697 = {
    __armed: true, ensureSave:wrapSave,
    assetV2Read: assetV2ReadImpl,
    assetV2EnsureFirst: assetV2EnsureFirstImpl,
    assetV2Write: assetV2WriteImpl,
    assetV2Mx: assetV2MxImpl,   /* ★MIDICON3: ch_mx only (mx_list / mx_ensure / mx_claim) */
    /* ★★fix733: side-port 側から current document の rev authority を無効化するための口。
       **進めることは決してしない**（UNKNOWN へ落とすだけ）。fix702 / fix729 からも呼べる。 */
    invalidateDocRevAuthority: invalidateDocRevAuthority,
    docRevAuthority: function(){ return { state: docRevState, rev: docBaseRev, source: docRevSource,
      id: docRevId, epoch: authorityEpoch, authorityReloadRequired: authorityReloadRequired,
      bootstrapAuthority: bootstrapAuthority, bootstrapPresent: bootstrapPresent,
      initialLocalHash: initialLocalHash,
      lineageBaseHash: lineageBaseHash, pendingIntent: pendingIntent,
      stats: JSON.parse(JSON.stringify(revStats)) }; },
    off: off, on: on,
    status: function(){ return { on: on(), loggedIn: isLoggedIn(), storyId: storyId(),
      authorityKey: authorityKey(), documentShadowBaseRev: docBaseRev, docRevInit: docBaseRevInit,
      /* ★★fix733: 3 状態 authority + epoch の可視化（bootCache は hint であって write authority ではない） */
      docRev: { state: docRevState, rev: docBaseRev, source: docRevSource, id: docRevId,
                epoch: authorityEpoch, refreshInFlightEpoch: refreshInFlightEpoch,
                authorityReloadRequired: authorityReloadRequired,
                bootstrapAuthority: bootstrapAuthority, bootstrapPresent: bootstrapPresent,
                initialLocalHash: initialLocalHash, initialLocalHashAt: initialLocalHashAt,
                lineageBaseHash: lineageBaseHash, pendingIntent: pendingIntent,
                recheckTries: recheckTries, stats: JSON.parse(JSON.stringify(revStats)) },
      bootCache: revMap(), inFlight: inFlight, stats: JSON.parse(JSON.stringify(stats)),
      /* ★★fix724: save wrapper の装着状況（RULING37 §22 の観測点） */
      saveWrap: { installs: wrapStats.installs, rearmChecks: wrapStats.rearmChecks,
                  marks: wrapStats.marks, skippedNoChange: wrapStats.skippedNoChange,
                  retitleCalls: wrapStats.retitleCalls, retitled: wrapStats.retitled,   /* fix809 */
                  attached: (function(){ try { var S = (typeof window.__chronicleGetState === 'function')
                    ? window.__chronicleGetState('fix697') : (window.S || null);
                    return !!(S && S.save && S.save === myWrapper); } catch(e){ return false; } })(),
                  rearmMs: REARM_MS } }; },
    stats: function(){ return JSON.parse(JSON.stringify(stats)); },
    /* ■fix909 */
    canonicalMutation: function(id, key){ return canonicalMutation909(id, key); },
    f909: function(){ return { off: f909Off(), bOff: f909bOff(), pushTimer: !!pushTimer, inFlight: inFlight,
                               stats: JSON.parse(JSON.stringify(f909)), f910: { off: f910Off(), stats: JSON.parse(JSON.stringify(f910)) } }; },
    ledger: function(){ return LEDGER.slice(); },
    /* ★★fix697p(P1/P2): PREPARED_LOCAL journal の read-only 可視化（write 0 / network 0 / 遷移 0）。
       reset / force / resume を外から撃つ口は **作らない**（guard の無効化を構造的に禁止）。 */
    journal: function(id){ var s = id || storyId(); return s ? f697pRead(s) : null; },
    f898: function(){ return { off: f898Off(), count: f898Count, last: f898Last ? JSON.parse(JSON.stringify(f898Last)) : null }; },
    journalStats: function(){
      return { off: f697pOff(), enabled: f697pEnabled(), rev: 3,
               key: F697P_PRE + String(storyId() || ''),
               resumeFired: f697pResumeFired, reconciled: f697pReconciled,
               waiting: (f697pWaitTimer != null),
               resumeMax: F697P_RESUME_MAX, holdMax: F697P_HOLD_MAX,
               barrier: f697pBarrierState(), last: f697pLast ? JSON.parse(JSON.stringify(f697pLast)) : null,
               /* ★Rev3(P0-5): READ-ONLY 診断の直近結果（判定には使わない） */
               hashProbe: f697pLastHashProbe ? JSON.parse(JSON.stringify(f697pLastHashProbe)) : null,
               stats: JSON.parse(JSON.stringify(f697pStats)) }; },
    flush: function(){ commit('manual'); return true; },
    f924: function(){ return { off: f924Off(), stats: JSON.parse(JSON.stringify(f924)) }; },   /* ■fix924 */
    f928: function(){ return { off: f928Off(), netFail: f928.netFail, busy: Date.now() < f928.busyUntil, tries: f928.tries, pending: !!f928.timer, scheduled: f928.scheduled, fired: JSON.parse(JSON.stringify(f928.fired)), skipped: JSON.parse(JSON.stringify(f928.skipped)), stops: f928.stops, resets: f928.resets, last: f928.last }; },   /* ■fix928 */
    flushForNav: function(maxMs){ return flushForNav(maxMs); },   /* ■SN1(a) */
    lsf1: function(){ return { off: lsf1Off(), fired: lsf1.fired, skipped: lsf1.skipped, last: lsf1.last }; },   /* ■LSF1 read-only */
    f895: function(){ return { off: f895Off(), done: f895Done, last: f895Last ? JSON.parse(JSON.stringify(f895Last)) : null,
                               bcj3: { off: bcj3Off(), wait: f895Wait ? JSON.parse(JSON.stringify(f895Wait)) : null, re: JSON.parse(JSON.stringify(f895Re)) } }; },   /* ■BCJ③ read-only */
    /* ★fix718: read-only 可視化（書込 0） */
    canonState: function(){ return { ctx: canonCtx ? JSON.parse(JSON.stringify(canonCtx)) : null,
      holds: JSON.parse(JSON.stringify(canonHold)), cstats: JSON.parse(JSON.stringify(cstats)) }; },
    /* ★fix719: 規約検証用 read-only（書込 0） */
    canonicalStoryCfg: canonicalStoryCfg,
    projection: projection,
    canonicalString, validSnapshot, legacyHold, historyCovers, awaitingAck, deltaReady, foldInstalled, joinTurns, confirmedHead, foldedProof,
    showLocalCopies,qaHeads:{openIndex,stampOK,foreground,opening:id=>editIntent(id,true),match:unfinished.match,review:reviewOther},
    checkLocal:unfinished.inPlace,armTurn:unfinished.bind,markStage:unfinished.picked,endStage:unfinished.clear,
    qaCommit:(why='adopted')=>editMode==='owned'&&editable(storyId())&&!inFlight&&lsf1Flush(why),
    offerAuto:(scope,doc)=>relay.offer(scope,doc).catch(()=>{}),
    observeAuto:relay.observe,consumeAuto:relay.consume,
    qaUnsettled:task=>editMode==="owned"&&(task&&document.hidden||task==="summary"&&window.__v292Dfix307api?.running||task==="cast"&&window.__longmem?.running||!!inFlight||!!pushTimer||!editable(storyId())||sn1Marker(storyId())?.state!=="CLEAN"),
    get cloudMemory(){return editMode==='owned'},
    get checkChanges(){return editMode!=='legacy'},
    holdForEdit:()=>editHeld||editMode==='owned'&&!editable(storyId()),
    related(kind,main,reply){
      if(editMode==='legacy')return
      const b=turnBase(),who=window.__v292Diso2?.owner?.()
      if(!b||!who?.doc||who.bad||who.doc!==who.now)return false
      if(!main)return [...b,kind]
      return JSON.stringify(main.base)===JSON.stringify(b)&&reply?.qaAttempt&&reply.qaOp===main.nonce?
        [...b,kind,main.nonce,reply.qaAttempt]:false
    },
    matches(base,reply){
      const claim=JSON.stringify(base)
      if(!base)return false
      if(JSON.stringify(reply?.moved)===claim)this.qaSuperseded(base[0],base[1])
      return claim===JSON.stringify(reply?.qaOK)&&
        JSON.stringify(base.slice(0,6))===JSON.stringify(this.related(base[5]))
    },
    turnBase,turnStep,acceptProfile,acceptRaw:async(req,j,text)=>{
      const hash=await new Promise(ok=>sha256hex(JSON.stringify(text),ok))
      return !!hash&&j.qaReceipt===hash&&j.qaOp===req.nonce&&JSON.stringify(req.base)===JSON.stringify(turnBase())&&G.qaLink.accept(j)
    },
    qaSuperseded:(id,epoch)=>{
      if(editMode!=='owned'||storyId()!==id||!editLease||editLease.epoch!==epoch)return false
      editHeld=true;editLease=null;
      if(typeof UI!=='undefined')UI.editNotice?.(true)
      const wrap=document.getElementById('composer'),inp=document.getElementById('inp')
      if(wrap&&!document.getElementById('qa-switch')){
        const note=document.createElement('div')
        note.id='qa-switch';note.setAttribute('role','status');note.style.cssText='padding:6px;color:#f3d19b;font-size:14px;line-height:1.5'
        note.textContent='別の画面に操作が移りました。'+(inp?.value?'入力した文は、この画面を閉じる前にコピーできます。':'')
        for(const b of document.querySelectorAll('#composer button, #story .edit-btn'))b.disabled=true
        if(inp)inp.readOnly=true
        wrap.prepend(note)
      }
      return true
    },
    /* ■fix911 v2 */
    s2BaseRoster: function(id){ return baseRoster911(id || storyId()); },
    s2Proof: function(id, remoteRec, m, cb){ return s2Proof911(id, remoteRec, m, cb); },
    s2PreflightNeeded: function(id){ return s2PreflightNeeded911(id || storyId()); },
    s2Preflight: function(id, cb){ return s2Preflight911(id || storyId(), cb); },
    s2HoldNow: function(id, r, why){ return s2HoldNow911(id || storyId(), r, why); },
    f911: function(){ return { off: f911Off(), stats: JSON.parse(JSON.stringify(f911)) }; },
    f913: function(){ return { off: f913Off(), lastWait: f913LastWait, stats: JSON.parse(JSON.stringify(f913)) }; },
    s2InProgress: function(id){ return f913StashInProgress(id || storyId()); },
    s2ApplyStash: function(src){ return f911ApplyStash(src || 'api'); },
    f914: function(){ return { off: f914Off(), armed: !!f914Armed, stats: JSON.parse(JSON.stringify(f914)) }; },
    /* ★fix871 診断口（read-only・書込 0・通信 0）。harness と現場の切り分け用。 */
    originState: function(){ return { fix: 'v292Dfix871', off: f871Off(),
                                      workerSupported: f871WorkerOrigin, projecting: f871Supported(), learned: f871Learned }; },
    __f871NoteEnvelope: function(op, j, st){ f871NoteEnvelope(op, j, st === undefined ? 200 : st); },
    contentHash: function(cb){ var c = projection(); if (!c) return cb(null); sha256hex(canonicalString(c), cb); },
    /* ★★fix708(STEP3F): 削除トランザクション用の read-only 口。
       どちらも **読むだけ**（書込 0 / 通信 0 / commit 0 / marker 更新 0）。 */
    projectionOf: projectionOf,
    /* ★fix755: schema2 server-parity content の read-only 口（fix705 の分類 / 検証用）。 */
    projectionV2: projectionV2,
    projectionV2From: projectionV2From,   /* ★BKLESS1B: 読む口を差し替えた projectionV2（読むだけ） */
    contentHashV2: contentHashV2,
    contentHashOf: function(id, cb){
      var c = projectionOf(id);
      if (!c) return cb(null, 'NO_LIVE_PROJECTION');
      sha256hex(canonicalString(c), function(h){ cb(h || null, h ? null : 'HASH_FAILED'); });
    },
    /* fix587 が shadow op を出すための transport（endpoint/auth の owner を増やさない）。
       ★shadow op 以外は通さない。 */
    /* ★★fix860 STORY_PASSCODE: passcode lifecycle 専用の **狭い** 口。
       fix751 と同じ方針で、★**新 fetch 0 / 新 endpoint 0 / 新 auth 0**。
       endpoint / auth / request は既存の postSaveOnce（単一実装）をそのまま共有する。
       ・通すのは storyunlock / storypassset / storypassclear / storypassstatus の 4 op だけ。
         protected op（getstory 等）はここを通さない（shadowRequest / getStoryV2Once の領分）。
       ・storypassset(変更) と storypassclear は valid token が要るが、token の添付は
         authHeaders → fix859 supplier が payload.id を見て行う。★ここで token を触らない。
       ・request は exactly 1。自動 retry しない。
       ・f733 の side-port 分類（TYPE_R / TYPE_A）にこの 4 op は 1 つも該当しないので、
         docRevAuthority を無効化しない（実測: どちらの表にも無い）。 */
    /* ★★fix861 STORY_PASSCODE: HOME の lock badge 用の **狭い read 口**。
       fix751 / storyPassRequest と同じ方針で ★新 fetch 0 / 新 endpoint 0 / 新 auth 0。
       ・op は 'listshadow' 固定。caller から op / payload を受け取らない。
       ・返すのは ★**{id, locked} だけ**（title / snippet / rev / hash は落とす）。
       ・request は exactly 1。自動 retry しない。localStorage も sessionStorage も書かない。
       ・listshadow は SP_PROTECTED_OPS ではないので token は付かない（付ける必要も無い）。 */
    storyLockList: function(cb){
      cb = (typeof cb === 'function') ? cb : function(){};
      postSaveOnce({ op: 'listshadow' }, function(r, err){
        if (err || !r || r.status !== 200 || !r.j || !r.j.ok) { cb(null, err || 'LIST_FAIL'); return; }
        var src = (r.j.stories && r.j.stories.length) ? r.j.stories : [];
        var rows = [];
        for (var i = 0; i < src.length; i++) {
          var x = src[i] || {};
          if (x.id) rows.push({ id: String(x.id), locked: !!x.locked });
        }
        cb(rows, null);
      });
    },
    /* ★★DL2 (S-2 / GPT #127-FJ): HOME の削除モジュール（v292DfixDL2）専用の **狭い** 2 口。
       新 fetch 0 / 新 endpoint 0 / 新 auth 0（postSaveOnce を共有）。自動 retry しない。localStorage を書かない。
       ・listShadowBasisOnce(cb): op は 'listshadow' 固定。削除の表示基準に要る列だけを返す
         （id / rev / serverHash / authority / deleted / locked / title / turnCount / updatedAt）。本文は返らない（listshadow の仕様）。
       ・deleteStory2Once(storyId, basis, deleteOpId, cb): op は 'deletestory2' 固定。
         caller から渡せるのは exact storyId・サーバの表示基準 {rev, serverHash, authority}・deleteOpId だけ。
         record / body / tombstone / hash の再計算値は送らない（Worker も 400 で拒否する）。
         clientCanonicalSchemaMax は内部で 2 固定、mid は内部で 'dl2:<id>:<deleteOpId>' に組む
         （同じ deleteOpId の再送 = 同じ mid = Worker の冪等 replay）。
       ・汎用 shadowRequest は byte 不変（op を足さない）。 */
    listShadowBasisOnce: function(cb){
      cb = (typeof cb === 'function') ? cb : function(){};
      postSaveOnce({ op: 'listshadow' }, function(r, err){
        if (err || !r){ cb(null, err || 'LIST_FAIL', r ? r.status : 0); return; }
        if (r.status !== 200 || !r.j || r.j.ok !== true || Object.prototype.toString.call(r.j.stories) !== '[object Array]'){
          cb(null, (r.j && r.j.errorCode) || 'LIST_FAIL', r.status); return;
        }
        var rows = [], i, x;
        for (i = 0; i < r.j.stories.length; i++){
          x = r.j.stories[i] || {};
          if (x.id == null || String(x.id) === '') continue;
          rows.push({ id: String(x.id), rev: (typeof x.rev === 'number') ? x.rev : (+x.rev || 0),
                      serverHash: (typeof x.serverHash === 'string' && x.serverHash) ? x.serverHash : null,
                      authority: String(x.authority || 'shadow'), deleted: x.deleted === true, locked: !!x.locked,
                      title: String(x.title == null ? '' : x.title), turnCount: Math.max(0, +x.turnCount || 0),
                      updatedAt: Math.max(0, +x.updatedAt || 0) });
        }
        cb(rows, null, 200);
      });
    },
    deleteStory2Once: function(storyId, basis, deleteOpId, cb){
      cb = (typeof cb === 'function') ? cb : function(){};
      if (typeof storyId !== 'string' || !storyId){ cb(null, 'BAD_STORY_ID'); return; }
      var b = (basis && typeof basis === 'object') ? basis : null;
      if (!b){ cb(null, 'BAD_BASIS'); return; }
      var xr = b.rev;
      if (typeof xr !== 'number' || !isFinite(xr) || xr < 0 || Math.floor(xr) !== xr){ cb(null, 'BAD_EXPECTED_REV'); return; }
      var xh = (typeof b.serverHash === 'string') ? b.serverHash : '';
      if (!xh){ cb(null, 'BAD_EXPECTED_HASH'); return; }
      var xa = b.authority;
      if (xa !== 'shadow' && xa !== 'canonical'){ cb(null, 'BAD_EXPECTED_AUTHORITY'); return; }
      if (typeof deleteOpId !== 'string' || !/^dl2_[A-Za-z0-9_]{1,110}$/.test(deleteOpId)){ cb(null, 'BAD_DELETE_OP_ID'); return; }
      /* ★whitelist から組み直す（caller の任意 field は 1 つも通さない） */
      var body = { op: 'deletestory2', id: storyId, expectedRev: xr, expectedHash: xh, expectedAuthority: xa,
                   deleteOpId: deleteOpId, clientCanonicalSchemaMax: 2, mid: 'dl2:' + storyId + ':' + deleteOpId };
      postSaveOnce(body, cb);
    },
    storyPassRequest: function(payload, cb){
      var op = payload && payload.op;
      if (op !== 'storyunlock' && op !== 'storypassset'
          && op !== 'storypassclear' && op !== 'storypassstatus'){ cb(null, 'OP_NOT_ALLOWED'); return; }
      if (!payload.id){ cb(null, 'NO_STORY_ID'); return; }
      postSaveOnce(payload, cb);
    },
    shadowRequest: function(payload, cb){
      var op = payload && payload.op;
      /* ★★fix720(STEP4D/RULING28): deletecanonical を allow-list に追加。
         caller は fix587 の削除トランザクションだけ（write 系汎用 op はここに足さない）。 */
      if (op !== 'getstory' && op !== 'deleteshadow' && op !== 'deletecanonical'){ cb(null, 'OP_NOT_ALLOWED'); return; }
      postSaveOnce(payload, cb);
    },
    /* ★★fix751(GPT裁定36 OPTION_B): schema2-capable client 専用の **狭い** read 口。
       背景（BLOCKER #6 = C1_POST_COMMIT_READBACK_SCHEMA_DECLARATION_GAP）:
         Worker v39 の getstory は OLD CLIENT READ GATE を持ち、stored blob が schema2 のとき
         clientCanonicalSchemaMax >= 2 を宣言しない client へは 409 CLIENT_SCHEMA_TOO_OLD を返す
         （fail-closed。旧 client へ schema2 を誤配信しないための安全装置）。
         fix750 の post-write readback は既存 shadowRequest を使っており capability を宣言しないため、
         schema2 を書いた直後から自分で読めず READ_FAILED_AFTER_CANONICAL_WRITE になっていた（live 実測）。
       なぜ shadowRequest へ無条件に capability を足さないのか（裁定36 で OPTION_A は却下）:
         shadowRequest は read/delete 系の汎用外部口。そこへ無条件に schema2 capability を付けると、
         schema2 を扱う能力の無い既存 caller まで「自分は読めます」と Worker へ申告することになり、
         Worker 側の fail-closed gate を弱める方向になる。既存 shadowRequest は **byte 不変**で残す。
       契約:
         ・caller が渡せるのは **exact storyId（string）だけ**。
           op / payload / record / clientCanonicalSchemaMax を caller から受け取らない。
         ・op は 'getstory' 固定。clientCanonicalSchemaMax は caller 値を通さず **内部で 2 固定**
           （capability 詐称の余地を作らない）。
         ・request は exactly 1。自動 retry しない。
         ・localStorage / sessionStorage へ 1 バイトも書かない。docBaseRev / commit / projection を触らない。
           op は read なので fix733 の side-port invalidate 分類（TYPE_R / TYPE_A）にも該当しない。
         ・endpoint / auth / request 実装は postSaveOnce（既存単一実装）を共有。
           新 fetch 0 / 新 endpoint 0 / 新 auth 0 / 新 Worker op 0。
         ・callback は fix697 正式契約 **cb(result, errorCode)**。
         ・ROW_ABSENT(404) / schema1(200) / schema2(200) をすべてこの1本で読める。 */
    fromDevice,sameLocalReader,
    getStoryV2Once: function(storyId, cb, reply){
      if (typeof cb !== 'function') return;
      if (typeof storyId !== 'string' || !storyId){ cb(null, 'BAD_STORY_ID'); return; }
      /* ★caller の申告を一切流さず whitelist から組み直す。 */
      if(homeDocument())return postSaveOnce({op:'getstory',id:storyId,clientCanonicalSchemaMax:2},cb)
      editGet(storyId,cb,reply);
    },
    /* ★★RESTORE1（CLOUDHIST1 の復元・Worker v46.58）: 物語の過去の版を読む **狭い read 口**（getStoryV2Once と同じ作法）。
       ・通すのは op 'listhistory'（版の一覧。本文なし）と 'gethistory'（1 版の正本）の 2 つだけ。caller が渡せるのは
         exact storyId と、gethistory のときの kind（last | spaced | preshrink | prerestore）・rev（0 以上の整数）だけ。ほかの欄は 1 つも通さない。
       ・clientCanonicalSchemaMax は内部で 2 固定（Worker の OLD CLIENT READ GATE は getstory と同じ）。
       ・request は exactly 1。自動 retry しない。localStorage / sessionStorage へ 1 バイトも書かない。
         2 op とも f733 の side-port 表（TYPE_R / TYPE_A）に無い＝docRevAuthority を無効化しない。
       ・endpoint / auth / request は postSaveOnce（既存単一実装）を共有。新 fetch 0 / 新 endpoint 0 / 新 auth 0。
       ・callback は fix697 正式契約 cb(result, errorCode)。 */
    historyReadOnce: function(op, storyId, args, cb){
      if (typeof cb !== 'function') return;
      if (op !== 'listhistory' && op !== 'gethistory'){ cb(null, 'OP_NOT_ALLOWED'); return; }
      if (typeof storyId !== 'string' || !storyId){ cb(null, 'BAD_STORY_ID'); return; }
      var body = { op: op, id: storyId, clientCanonicalSchemaMax: 2 };
      if (op === 'gethistory'){
        var a = (args && typeof args === 'object') ? args : {};
        if (a.kind !== 'last' && a.kind !== 'spaced' && a.kind !== 'preshrink' && a.kind !== 'prerestore' && a.kind !== 'devold'){ cb(null, 'BAD_KIND'); return; }   /* ★RESTORE1 r2: prerestore（Worker v46.59-restore1）／★BKLESS1B r2: devold（Worker v46.63-devold） */
        if (typeof a.rev !== 'number' || !isFinite(a.rev) || a.rev < 0 || Math.floor(a.rev) !== a.rev){ cb(null, 'BAD_REV'); return; }
        body.kind = a.kind; body.rev = a.rev;
      }
      postSaveOnce(body, cb);
    },
    /* ★★BKLESS1B r2（段階 B2・GPT #127-ZR・Worker v46.63-devold）: 端末にあった古い版をクラウドの story_history（kind 'devold'）へ預ける **狭い write 口**。
       ・op は 'putdevold' 固定。caller が渡せるのは exact storyId・record（schema 2 の object）・deviceHash（64 桁 16 進）・savedAt（正の整数・任意）だけ。
         ほかの欄は whitelist から組み直す時点で落ちる。clientCanonicalSchemaMax は内部で 2 固定。
       ・預けるのは story_history の 1 行だけ（物語の正本の行・rev は動かない）→ f733 の side-port 表（TYPE_R / TYPE_A）に入れない。
       ・request は exactly 1。自動 retry しない。localStorage / sessionStorage へ 1 バイトも書かない。
       ・endpoint / auth / request は postSaveOnce（既存単一実装）を共有。新 fetch 0 / 新 endpoint 0 / 新 auth 0。
       ・callback は fix697 正式契約 cb(result, errorCode)。 */
    putDevOldOnce: function(payload, cb){
      if (typeof cb !== 'function') return;
      var p = (payload && typeof payload === 'object') ? payload : null;
      if (!p){ cb(null, 'BAD_PAYLOAD'); return; }
      if (typeof p.id !== 'string' || !p.id){ cb(null, 'BAD_STORY_ID'); return; }
      if (!p.record || typeof p.record !== 'object' || p.record.schema !== 2){ cb(null, 'BAD_RECORD'); return; }
      if (typeof p.deviceHash !== 'string' || !/^[0-9a-f]{64}$/.test(p.deviceHash)){ cb(null, 'BAD_DEVICE_HASH'); return; }
      var body = { op: 'putdevold', id: p.id, record: p.record, deviceHash: p.deviceHash, clientCanonicalSchemaMax: 2 };
      if (p.savedAt != null){
        if (typeof p.savedAt !== 'number' || !isFinite(p.savedAt) || p.savedAt <= 0 || Math.floor(p.savedAt) !== p.savedAt){ cb(null, 'BAD_SAVED_AT'); return; }
        body.savedAt = p.savedAt;
      }
      postSaveOnce(body, cb);
    },
    /* ★★FORK1（GPT #127-ZS 案 B・#127-ZT・Worker v46.64-fork1）: クラウドに残る過去の版を「新しい物語」として複製する **狭い write 口**。
       ・op は 'copyhistory' 固定。caller が渡せるのは 元の物語 id・版の kind / rev / hash・新しい id（newId）・題名・mid だけ。
         ほかの欄は whitelist から組み直す時点で落ちる。clientCanonicalSchemaMax は内部で 2 固定。
       ・書くのは新しい id の行だけ（元の物語の行・履歴・rev は動かない）→ f733 の side-port 表（TYPE_R / TYPE_A）に入れない。
       ・request は exactly 1（postSaveOnce の 25 秒）。自動 retry しない（答えが来ないときは caller が getstory(newId) で確かめる）。
         localStorage / sessionStorage へ 1 バイトも書かない。
       ・endpoint / auth / request は postSaveOnce（既存単一実装）を共有。新 fetch 0 / 新 endpoint 0 / 新 auth 0。
       ・callback は fix697 正式契約 cb(result, errorCode)。 */
    copyHistoryOnce: function(payload, cb){
      if (typeof cb !== 'function') return;
      var p = (payload && typeof payload === 'object') ? payload : null;
      if (!p){ cb(null, 'BAD_PAYLOAD'); return; }
      if (typeof p.id !== 'string' || !p.id){ cb(null, 'BAD_STORY_ID'); return; }
      if (p.kind !== 'last' && p.kind !== 'spaced' && p.kind !== 'preshrink' && p.kind !== 'prerestore' && p.kind !== 'devold'){ cb(null, 'BAD_KIND'); return; }
      if (typeof p.rev !== 'number' || !isFinite(p.rev) || p.rev < 1 || Math.floor(p.rev) !== p.rev){ cb(null, 'BAD_REV'); return; }
      if (typeof p.hash !== 'string' || !/^[0-9a-f]{64}$/.test(p.hash)){ cb(null, 'BAD_HASH'); return; }
      if (typeof p.newId !== 'string' || !/^s[0-9a-z]{8,10}$/.test(p.newId) || p.newId === p.id){ cb(null, 'BAD_NEW_ID'); return; }
      if (typeof p.title !== 'string'){ cb(null, 'BAD_TITLE'); return; }
      var t = p.title.replace(/^\s+|\s+$/g, '');
      if (!t || t.length > 40 || /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(t)){ cb(null, 'BAD_TITLE'); return; }   /* Worker chrForkTitle と同じ（JS の文字数・制御文字） */
      if (typeof p.mid !== 'string' || !p.mid || p.mid.length > 80){ cb(null, 'BAD_MID'); return; }
      var body = { op: 'copyhistory', id: p.id, kind: p.kind, rev: p.rev, hash: p.hash, newId: p.newId, title: t, clientCanonicalSchemaMax: 2, mid: p.mid };
      postSaveOnce(body, cb);
    },
    /* ★★fix716(STEP C): per-story backfill 専用の **狭い** write 口。
       なぜ shadowRequest の allow-list に putstory を足さないのか:
         shadowRequest は read/delete 系の汎用外部口なので、そこへ write op を generic に開けると
         fix715 以外の caller にも putstory capability が広がる。ここは1本の専用口に閉じる。
       契約:
         ・caller から op を受け取らない。op は 'putstory' 固定。
         ・request は exactly 1。自動 retry は **しない**（曖昧なら caller が fresh getstory で確認する）。
         ・localStorage / sessionStorage へ 1 バイトも書かない。
         ・document authority に依存しない。current document の storyId も見ない。
         ・docBaseRev / document runtime rev を変更しない。commit を発火しない。projection を書き換えない。
           ＝別 story を backfill しても、いま開いている document の rev authority は一切動かない。
         ・endpoint / auth / request 実装は上と同一（postSaveOnce）。新 auth・新 token・新 endpoint は 0。
         ・応答は caller へそのまま返す（既存 error normalization のみ）。 */
    /* ★★fix717(STEP4A): canonical row への通常更新の **狭い** write 口（putcanonical 専用）。
       fix716 putStoryOnce と対をなす。authority で write path を完全分離する:
         shadow story    → putStoryOnce (op putstory 固定)
         canonical story → putCanonicalOnce (op putcanonical 固定)
       契約:
         ・caller から op を受け取らない。op は 'putcanonical' 固定。
         ・expectedRev / expectedHash 必須（caller は直前の fresh getstory から取得する。
           過去に観測した hash を authority にしない）。
         ・request は exactly 1。自動 retry しない（409 は CANONICAL_WRITE_CONFLICT として caller が停止）。
         ・localStorage / sessionStorage へ 1 バイトも書かない。docBaseRev / commit / projection を触らない。
           shadow 用の document rev 系（advanceDocRev）は canonical write と無関係のまま。
         ・endpoint / auth / request 実装は postSaveOnce（既存単一実装）を共有。新 auth・新 endpoint 0。 */
    putCanonicalOnce: putCanonicalOnceImpl,

    /* ★★fix725(RULING44 / Worker v36): SERVER-PRESERVING CFG SCRUB 専用の **狭い** write 口。
       なぜ shadowRequest の allow-list に scrubstorycfg を足さないのか:
         shadowRequest は read/delete 系の汎用外部口。write op を generic に開けると
         migration 以外の caller にも scrub capability が広がる。ここは1本の専用口に閉じる。
       契約:
         ・caller から op を受け取らない。op は 'scrubstorycfg' 固定。
         ・**client content payload を一切送らない**。送るのは id / expectedRev / expectedHash / mid だけ。
           record / body / cfg / cast / scene / turns / sidecar / title / deleted / authority は
           whitelist から組み直す時点で落ちる（Worker 側も fail-closed で拒否する）。
           ＝ CLIENT CONTENT AUTHORITY = ZERO。story content の source は server stored record のみ。
         ・request は exactly 1。自動 retry は **しない**（曖昧なら caller が fresh getstory で確認する）。
         ・localStorage / sessionStorage へ 1 バイトも書かない。
         ・current document の storyId を見ない。docBaseRev / commit / projection を触らない。
         ・**normal runtime からは呼ばれない**。migration caller 専用（自動 call 0 / UI 0 /
           background scrub 0）。呼ぶのは明示的な migration 手続きのみ。
         ・endpoint / auth / request 実装は postSaveOnce（既存単一実装）を共有。新 auth・新 endpoint 0。 */
    scrubStoryCfgOnce: function(payload, cb){
      var p = (payload && typeof payload === 'object') ? payload : null;
      if (!p) { cb(null, 'BAD_PAYLOAD'); return; }
      var id = (p.id == null) ? '' : String(p.id);
      if (!id) { cb(null, 'BAD_STORY_ID'); return; }
      var xr = +p.expectedRev;
      if (!(xr >= 0)) { cb(null, 'BAD_EXPECTED_REV'); return; }
      var xh = (p.expectedHash == null) ? '' : String(p.expectedHash);
      if (!xh) { cb(null, 'BAD_EXPECTED_HASH'); return; }
      var mid = (p.mid == null) ? '' : String(p.mid);
      if (!mid) { cb(null, 'BAD_MID'); return; }
      /* ★caller が渡してきた op / content / その他の任意 field は捨てる。ここで組み直す。 */
      var body = { op: 'scrubstorycfg', id: id, expectedRev: Math.floor(xr), expectedHash: xh, mid: mid };
      postSaveOnce(body, cb);
    },
    /* ★★fix729(RULING57 §4): CAPABILITY ENDPOINT == TITLE WRITE ENDPOINT を構造で保証するための
       read-only accessor。fix729 が独自の URL 設定体系を作らないよう、
       title write が実際に向く base をそのまま返す。書き込み能力は一切持たない。 */
    endpointBase: function(){ try { return proxyUrl(); } catch(e){ return ''; } },
    /* ★★fix729(RULING56 / Worker v37): TITLE-ONLY STRICT CAS 専用の **狭い** write 口。
       なぜ必要か:
         rename UI は現在開いていない slot も rename できる（CASE T2）。しかし fix697 の
         dirty trigger は body / sidecar しか見ないので title だけの変更は永久に commit されない。
         body を巻き込まずに server stored record の title だけを差し替える口をここに 1 本だけ開ける。
       契約（RULING56 §19-§20）:
         ・caller から op を受け取らない。op は 'setstorytitle' 固定。
         ・payload whitelist は id / title / expectedRev / expectedHash / mid の 5 つだけ。
           record / body / cfg / cast / scene / turns / sidecar / deleted / authority は
           組み直す時点で落ちる（Worker 側も fail-closed で拒否する）。
         ・request は exactly 1。自動 retry は **しない**。
         ・localStorage / sessionStorage へ 1 バイトも書かない。
         ・**current document を一切見ない**。storyId() / docBaseRev / projection() / commit() /
           markDirty を呼ばない。id は caller が明示的に渡す（cross-document 対応のため）。
         ・この port から normal body commit を呼ばない。
         ・endpoint / auth / request 実装は postSaveOnce（既存単一実装）を共有。新 auth・新 endpoint 0。 */
    titleLockAcquire: titleLockAcquire,                  /* ■fix729t-L */
    titleLockStats: function(){ return { lock: titleLock ? { id: titleLock.id, heldMs: Date.now() - titleLock.t } : null, waiters: titleWaiters.length, stats: JSON.parse(JSON.stringify(tlStats)) }; },
    setStoryTitleOnce: function(payload, cb){
      var p = (payload && typeof payload === 'object') ? payload : null;
      if (!p) { cb(null, 'BAD_PAYLOAD'); return; }
      var id = (p.id == null) ? '' : String(p.id);
      if (!id) { cb(null, 'BAD_STORY_ID'); return; }
      if (typeof p.title !== 'string') { cb(null, 'BAD_TITLE'); return; }
      var xr = +p.expectedRev;
      if (!(xr >= 0)) { cb(null, 'BAD_EXPECTED_REV'); return; }
      var xh = (p.expectedHash == null) ? '' : String(p.expectedHash);
      if (!xh) { cb(null, 'BAD_EXPECTED_HASH'); return; }
      var mid = (p.mid == null) ? '' : String(p.mid);
      if (!mid) { cb(null, 'BAD_MID'); return; }
      /* ★caller が渡してきた op / content / その他の任意 field は捨てる。ここで組み直す。 */
      var body = { op: 'setstorytitle', id: id, title: String(p.title).slice(0, 40),
                   expectedRev: Math.floor(xr), expectedHash: xh, mid: mid };
      /* ★★fix842(②C1 裁定 B): この口は既に title 専用の **狭い** write 口なので、
         RULING36 が認めた形状に合致する。schema2 canonical row へ書くために
         capability を 1 項目だけ申告する。汎用 shadowRequest には足さない（byte 不変）。
         content は 1 バイトも増えない（title 以外は Worker 側の clone で保全される）。
         kill = v292Dfix842Off='1' で従来どおり capability 無しへ戻る。 */
      try { if (lsg('v292Dfix842Off') !== '1') body.clientCanonicalSchemaMax = 2; } catch(e){}
      postSaveOnce(body, cb);
    },
    putStoryOnce: function(payload, cb){
      var p = (payload && typeof payload === 'object') ? payload : null;
      if (!p) { cb(null, 'BAD_PAYLOAD'); return; }
      var id = (p.id == null) ? '' : String(p.id);
      if (!id) { cb(null, 'BAD_STORY_ID'); return; }
      if (!p.record || typeof p.record !== 'object') { cb(null, 'BAD_RECORD'); return; }
      var base = +p.baseStoryRev;
      if (!(base >= 0)) { cb(null, 'BAD_BASE_STORY_REV'); return; }
      var mid = (p.mid == null) ? '' : String(p.mid);
      if (!mid) { cb(null, 'BAD_MID'); return; }
      /* ★caller が渡してきた op / その他の任意 field は捨てる。ここで組み直す。 */
      var body = { op: 'putstory', id: id, baseStoryRev: base, record: p.record,
                   shadow: true, mid: mid };
      if (p.clientMeta && typeof p.clientMeta === 'object') body.clientMeta = p.clientMeta;
      postSaveOnce(body, cb);
    }
  };
  try { console.log(TAG, 'loaded (shadow non-authoritative / default ON / kill=v292Dfix697Off=1 / save-wrap re-arm)'); } catch(e){}
})();
