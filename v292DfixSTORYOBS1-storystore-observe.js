/* v292DfixSTORYOBS1-storystore-observe.js (2026-12-11) — 保存の作り直し 段 2「StoryStore の窓口（観測だけ）」
 *
 * ■何をするか（観測だけ。挙動は 1 バイトも変えない）
 *   2 つの層で「誰が・どの操作で・どのキーに書いたか」を件数だけ数える（裁定 #FUN1-30 Q4 / Astra 段 2 の指摘）。
 *   (1) 呼ぶ側の層: S.save を透明な adapter（StoryStore.commit）で 1 枚だけ包む（一度だけ。付け直さない）。中では今の S.save をそのまま 1 回呼ぶ。
       包む時機は、fix30 / fix427 / fix445 / fix444 / fix402 / fix399 が S.save を包み終えた後（最長 4 秒待つ）。fix697 だけは外側に残る。
 *       this・引数・戻り値・例外・同期実行・呼び出し回数はそのまま。操作の種類（ターン確定・人物の変更・復元・整理・不明 …）は
 *       fix748 admission のラベル（__v292DfixDAdm.run / persistC / runC に渡る fn を包んでラベルを覚えるだけ）と
 *       S.saveC(who) の who から付ける。通常の経路でスタックは取らない。
 *       ★#FUN1-46: ラベルは「コードに書かれた既知の固定ラベル」（下の KNOWN 表）だけを記録する。表に無いものは
 *       すべて 'unknown'（文字列そのものは保存しない・hash も残さない）。戻り値の code・例外名も既知の表だけ。
 *       adapter は内側の S.save の own props（列挙可能。fix444 の __f444・CP1 の __v292DfixCP1 などの印）を写す。
 *       既存の層の印はすべて「包む前に関数へ代入される列挙可能なデータ」で、後から内側の関数へ足されるものは無い（棚卸し済み）。
 *   (2) 低い層: Storage.prototype の setItem / removeItem の **一番内側** に、件数を数えるだけの観測を 1 枚置く。
 *       ラッパが 10 枚重なっていても、実際に storage に届いた書き込み 1 回が 1 回として数えられる。
 *       結果（成功 / 例外名）も数える。物語のキーへの書き込みが StoryStore の操作の外で起きたときだけ、
 *       new Error().stack からスクリプトのファイル名（と関数名）を取る（回数制限つき）。
 *       ★#FUN1-46 Q3: 窓口の外の書き込みは経路（path）を分けて数える:
 *         save-outside-adapter … スタックに features.js の S.save があるのに adapter の外（付ける前の起動直後の S.save）
 *         fix697 … スタックに v292Dfix697-shadow-story-commit.js がある（fix697 自身の同期・fix781 の印・retitle・GHOST1、
 *                  fix697 の取り込みが呼ぶ fix705 applyWrite を含む。書いた場所は origin に別に出る。既知の外側の経路）
 *         no-adapter … adapter を付ける前（起動直後）か、S の無いページ（home.html）
 *         direct … S.save を通らない直書き（スタックで書いた場所が分かったもの）
 *         unattributed … スタックを取らなかった分（回数制限で間引いたもの）
 *
 * ■置き場所（index.html / home.html の一番最初の外部 script）
 *   ・v292Dvault2-copygate.js は読み込み時に Storage.prototype.setItem を捕まえる。
 *   ・v292Dfix654-storage-trap.js は読み込み時の Storage.prototype のメソッドを「native」として捕まえ、
 *     fix705 applyWrite / features importToSlot / fix781 marker / fix697 / SAVEQ1 などがそれで直書きする。
 *   この 2 つより前に置かないと、それらの直書きが観測できない。ここに置くと、両者が捕まえる「native」は
 *   この観測（中で本物の native を呼ぶだけ）になり、すべての書き込みが最後にここを 1 回だけ通る。
 *   index.html では BOOTERR1（読み込み時の例外を控える inline script）の直後に置く（この file の例外も控えられるように）。
 *
 * ■記録するもの・しないもの
 *   メモリ上の件数だけ。値・題名・本文・物語 id の生の値は記録しない（id は短い hash か 'doc'/'other'）。
 *   localStorage / sessionStorage / IndexedDB に一切書かない。通信 0。
 *   スタックから取るのはファイル名と関数名だけ（行の中身は取らない）。
 *
 * ■OFF（緊急停止）
 *   localStorage.setItem('v292DfixSTORYOBS1Off','1') → リロード。何も設置しない（読み込み前の状態のまま）。
 *   ★kill は**リロード後に効く**。読み込み時に 1 回だけ読むので、同じページで OFF にしてもラッパは外れない
 *     （観測は動き続ける）。外すには OFF キーを立ててから再読込する。
 *
 * ■観測口
 *   window.__v292DfixSTORYOBS1.report()  … 件数の表（JSON にできる値だけ）
 *                              .status()  … 設置状態。adapterInstalled は「付けた」ことだけを表す（いまも S.save の
 *                                           連鎖の中にある証明ではない）。実際に通った回数は adapterReached（読み込み以降の commit 数）。
 *                              .reset()   … 件数を 0 に戻す（試験の区切り用。storage には触らない）
 */
(function v292DfixSTORYOBS1(){
  'use strict';
  try { if (typeof window === 'undefined' || window.__v292DfixSTORYOBS1) return; } catch(e){ return; }

  var BUILD = '20261211-storyobs1';
  var MYFILE = 'v292DfixSTORYOBS1-storystore-observe.js';
  var SP = null, LS = null, nSet = null, nRem = null, nGet = null;
  try { SP = window.Storage && window.Storage.prototype; } catch(e){ SP = null; }
  try { LS = window.localStorage; } catch(e){ LS = null; }
  try { if (SP){ nGet = SP.getItem; nSet = SP.setItem; nRem = SP.removeItem; } } catch(e){}

  var nativeAtLoad = null; try { nativeAtLoad = /\[native code\]/.test(Function.prototype.toString.call(nSet)) && /\[native code\]/.test(Function.prototype.toString.call(nRem)); } catch(e){ nativeAtLoad = null; }
  var st = { installed: { low: false, caller: false, labels: false }, off: false, reason: null, t0: 0,
             callerAt: null, callerTries: 0, reached: 0 };
  try { st.t0 = (window.performance && performance.now) ? Math.round(performance.now()) : 0; } catch(e){}

  /* kill（本物の native で読むだけ） */
  try { if (LS && typeof nGet === 'function' && nGet.call(LS, 'v292DfixSTORYOBS1Off') === '1') st.off = true; } catch(e){}

  /* ============================ 件数 ============================ */
  var C = null;
  function fresh(){
    return {
      writes: {},        /* status|tag|fam|op|res|rel -> n */
      origins: {},       /* fam|status|ctx|op|origin -> {n, via} */
      ops: {},           /* cls -> {n, threw, codes:{}, body:{ok,fail,none}, ms, maxMs} */
      labels: {},        /* label -> n （S.save を呼んだ操作のラベル。コード上の定数だけ） */
      stack: { captured: 0, sampledOut: 0, budgetOut: 0, capOut: 0, parseFail: 0 },
      totals: { set: 0, rem: 0, otherReceiver: 0, nonStringKey: 0, inCommit: 0, inCtx: 0, bypass: 0 },
      otherStory: {},    /* fam -> distinct hashed ids (<=20) */
      paths: {}          /* path|fam -> n （窓口の外の物語・同期キーの書き込みの経路。#FUN1-46 Q3） */
    };
  }
  C = fresh();
  function bump(o, k, d){ o[k] = (o[k] || 0) + (d || 1); }

  /* ============================ 文脈 ============================ */
  var opDepth = 0;          /* StoryStore.commit の入れ子 */
  var curOp = null;         /* いちばん外側の commit の記録 */
  var curLabel = null;      /* admission / saveC のラベル（同期区間だけ） */
  var pendC = null;         /* S.saveC(who) の既知ラベル 'C:<who>' か 'unknown'（persistC が後で走る場合に渡す） */

  var CLS_EXACT = {
    'TURN_COMMIT': 'turn', 'TURN_BUILD': 'turn', 'TURN_PARSE': 'turn', 'TURN_PARSE_REWRITE': 'turn',
    'UNDO': 'restore', 'RETRY_RESTORE': 'restore', 'RETRY_ROLLBACK': 'restore', 'CP1_REVERT': 'restore'
  };
  function clsOf(L){
    if (!L) return 'unknown';
    if (CLS_EXACT[L]) return CLS_EXACT[L];
    var s = L.replace(/^(S_SAVE_D:|CLASS_C:|C:)/, '');
    if (CLS_EXACT[s]) return CLS_EXACT[s];
    if (/undo|revive|restore|rollback|revert/i.test(s)) return 'restore';
    if (/reset|purge|delete|clean|removeEmpty/i.test(s)) return 'cleanup';
    if (/cast|npc|hero|fix145\.|voice|roster|FIX307|avatar|presence|gender/i.test(s)) return 'cast';
    if (/actRedo|retrySave/.test(s)) return 'turn';
    if (/saveEdit|deleteCard/.test(s)) return 'edit';
    if (/settings|setTone|setModel|artPreset|onGenre|commitDraft|sentinelCfg|mkSel|syncStateFromForm|Template|persist$|Banner|HomeButton|armKeeper|mergeNow|actSave/i.test(s)) return 'settings';
    if (/repair|tick|apply|pass|\.w$|retro|retitle|normalize|migrate|infer|updateAll|bootstrap|rollingSummary|requestSave|install|spk2|reassert/i.test(s)) return 'repair';
    if (s === 'S_SAVE') return 'unknown';
    return 'unknown';
  }
  /* ★#FUN1-46 修正1: 既知の固定ラベルだけ。コードに書かれた定数（index.html / features.js / 各 fix の _dadmRun・f748Run・
     f748RunC・_f748RunC・persistC・f748PersistC・S.saveC・S.saveD の第 1 引数）を棚卸しした表。表に無いラベルは 'unknown'。 */
  var KNOWN = {};
  (function(){
    var i, a;
    a = 'TURN_BUILD TURN_PARSE TURN_PARSE_REWRITE TURN_COMMIT RETRY_ROLLBACK RETRY_RESTORE UNDO CP1_REVERT DICE_ROLL DICE_CANCEL S_SAVE'
      + ' FIX307_CURSOR FIX307_RESET FIX307_ROSTER V100_FIX_GENDER_NAMES V100_FIX_PROVIDER_CFG V100_PURGE_BAD_DIALOGUES';
    a = a.split(' '); for (i = 0; i < a.length; i++) KNOWN[a[i]] = 1;
    a = ('EDIT01.deleteCard EDIT01.undoDelete SFL1.purge SFL1.reassert UI.resetStory UI.saveEdit UI.saveSettings features.actRedo features.actSave'
      + ' features.applyTemplate features.applyToHero features.applyToNpc features.bindManagerEvents.a features.bindManagerEvents.b features.mkSel'
      + ' features.npcGenderForm features.revive features.syncStateFromForm features.wrapReset fg3.artPreset fix145.editNpc fix145.promoteAndDraw'
      + ' fix145.promoteToNpc fix145.rename2 fix192.setTone fix256.setModel fix313.persist fix314.persist fix318.persist fix338.onGenre'
      + ' fix351.commitDraft fix444.armKeeper fix445.mergeNow fix527.fixForkBanner fix527.injectHomeButton fix543.retrySave fix58.rollingSummary'
      + ' fix61.rollingSummary').split(' ');
    for (i = 0; i < a.length; i++) KNOWN['S_SAVE_D:' + a[i]] = 1;
    a = ('S.saveC fix325.persist fix526.retitle fix527.lastOpenedAt fix66.migrateConvSaysPostfix fix77.sanitize223f fix277.mergeAliasStates fix277.saveQ'
      + ' features.avatarFill3258 features.avatarFill4797 features.inferState features.maybeBootstrap features.npcAppearedMark features.updateAllStates'
      + ' fix145.rename2.cards fix149.removeEmptyNpc fix247.sentinelCfg fix277.normalizeConvWho fix303.retroAll fix303.w fix322.migrate fix328.sentinelCfg'
      + ' fix336.sentinelCfg fix354.migrate fix355.apply fix370.migrate fix374.tick fix376.pass fix377.autoLearn fix377.setCastVoice fix382.tick.a'
      + ' fix382.tick.b fix383.tick fix388.repair fix390.repair fix395.tick fix409.repair fix409.tick fix462.repair fix465.repair fix469.repair'
      + ' fix489.repair fix616.requestSave fix620.install fix620.repairPast fix620.undoPast fix636.presenceEvidence fix641.castAutoRegister fix66.repair'
      + ' fix680.apply fix680.applyDemote fix681.apply spk2.apply').split(' ');
    for (i = 0; i < a.length; i++) KNOWN['C:' + a[i]] = 1;
    for (var k in KNOWN) if (Object.prototype.hasOwnProperty.call(KNOWN, k)) KNOWN[k] = clsOf(k);   /* 種類は固定表から 1 回だけ決める */
  })();
  function knownLabel(x){ return (typeof x === 'string' && Object.prototype.hasOwnProperty.call(KNOWN, x)) ? x : 'unknown'; }
  function clsOfKnown(L){ return (L && L !== 'unknown' && Object.prototype.hasOwnProperty.call(KNOWN, L)) ? KNOWN[L] : 'unknown'; }
  /* 戻り値の code と例外名も既知の表だけ（それ以外は 'other-code' / 'other'）。 */
  var CODES = {}, ERRS = {};
  (function(){
    var a = ('CLASS_C_BAD_FN CLASS_C_PERSIST_DEFERRED CLASS_C_PERSIST_SKIPPED CLASS_C_UNREGISTERED_WRITER CLASS_D_ADMISSION_BAD_FN CLASS_D_ADMISSION_HOLD'
      + ' CLASS_D_SYNC_WRITE_REFUSED CLASS_D_SAFETY_DISABLED_HOLD NEW_STORY_GUARD XTAB_STALE').split(' '), i;
    for (i = 0; i < a.length; i++) CODES[a[i]] = 1;
    a = 'QuotaExceededError NS_ERROR_DOM_QUOTA_REACHED SecurityError TypeError RangeError ReferenceError SyntaxError InvalidStateError InvalidAccessError NotAllowedError DataCloneError Error DOMException'.split(' ');
    for (i = 0; i < a.length; i++) ERRS[a[i]] = 1;
  })();
  function errName(err){ var n = null; try { n = err && err.name; } catch(e){ n = null; } return (typeof n === 'string' && Object.prototype.hasOwnProperty.call(ERRS, n)) ? n : 'other'; }
  function safeFile(f){ return /^[\w.\-]{1,80}\.(js|mjs|html)$/.test(f) ? f : (f === '(inline)' ? f : '(other)'); }

  /* ============================ キーの分類 ============================ */
  var docQ = null, docV = null;
  function docId(){
    try { var q = location.search || ''; if (q !== docQ){ docQ = q; var m = /[?&]story=([A-Za-z0-9]+)/.exec(q); docV = m ? m[1] : null; } return docV; } catch(e){ return null; }
  }
  function h(id){                    /* 生の id を残さない（FNV-1a 32bit の先頭 6 桁） */
    var x = 0x811c9dc5; for (var i = 0; i < id.length; i++){ x ^= id.charCodeAt(i); x = Math.imul ? (Math.imul(x, 16777619) >>> 0) : ((x * 16777619) >>> 0); }
    return 'h' + ('00000000' + x.toString(16)).slice(-8).slice(0, 6);
  }
  var KIND = { body: 'body', side: 'side', flag: 'flag', sync: 'sync', rescue: 'rescue', snapshot: 'snap', gen: 'gen', vault: 'vault', log: 'log' };
  var STORY_FAM = { body: 1, meta: 1, active: 1, side: 1 };
  function classify(k){                     /* -> [fam, rel, id, sub]（例外を出さない・storage を読まない） */
    if (k === 'chr6') return ['body', 'default', null];
    if (k === 'chr6_slots_meta') return ['meta', '-', null];
    if (k === 'chr6_active_slot') return ['active', '-', null];
    var c0 = k.charCodeAt(0);
    if (c0 !== 99 && c0 !== 118 && c0 !== 95) return ['other', '-', null];       /* c / v / _ 以外は物語のキーではない */
    if (k.indexOf('chr6_bk_') === 0) return ['bk', '-', null];
    var K1 = null; try { K1 = window.__v292DfixKEY1; } catch(e){}
    if (K1 && typeof K1.storyOf === 'function'){
      var s = null; try { s = K1.storyOf(k); } catch(e){ s = null; }
      if (s && s.id){ var d = docId(); var sf = (s.kind === 'side' || s.kind === 'flag') ? String(s.family || '') : ''; if (sf && !/^\w{1,48}$/.test(sf)) sf = 'other';
        return [KIND[s.kind] || 'side', d ? (s.id === d ? 'doc' : 'other') : 'nodoc', s.id, sf]; }
    } else if (k.indexOf('chr6_slot_') === 0){
      var id0 = k.slice(10), d0 = docId(); if (/^[A-Za-z0-9]+$/.test(id0)) return ['body', d0 ? (id0 === d0 ? 'doc' : 'other') : 'nodoc', id0];
    }
    if (k.indexOf('__gen_') === 0) return ['gen', '-', null];
    if (k.indexOf('chr6_snap') === 0) return ['snap', '-', null];
    if (k.indexOf('chr6') === 0) return ['chr6other', '-', null];
    if (k.indexOf('v292') === 0) return ['v292other', '-', null];
    return ['other', '-', null];
  }

  /* ============================ スタック（バイパスだけ・回数制限） ============================ */
  var budget = { winStart: 0, used: 0 }, BUDGET_N = 60, BUDGET_MS = 10000, CAP_TOTAL = 3000, PER_BUCKET_FULL = 6, SAMPLE = 16;
  var bucketSeen = {};
  var F697 = 'v292Dfix697-shadow-story-commit.js';
  /* 包み（ラッパ）の枠の見分け方。
     V8: localStorage を this にして呼ばれた関数は "Storage.<名前>" と出る。いちばん外側のその枠の 1 つ上が書いたコード。
         その上に名前で分かる包み（localStorage.setItem / SP.setItem / LS.setItem など）が続くときは飛ばす。
     WebKit（iPhone）: this が出ないので、名前と「setItem / removeItem を包むファイル」の表で見分ける（目安）。
         表のファイルの名無し関数と、ファイルごとの包みの名前（fix946 w / iso2 w2 / fix602 shadow / fix945 guardWrite など）を包みとみなす。 */
  var WRAP_NAMES = /(^|[.\s])(setItem|removeItem)(\]|$|\s)|^(wrappedSet|wrappedRem|wrapped)$|v292Dfix654/;
  var WRAP_FILES = {}, WF = ['v292Dvault2-copygate.js', 'v292Dfix893-account-cookie-shim.js', 'v292Dfix946-img-isolation.js', 'v292Diso2-owner-send-guard.js',
    'v292Dfix781-unsynced-guard.js', 'v292Dfix698-mutation-bus.js', 'v292Dfix705-canonical-read-gate.js', 'v292Dfix246-store-slot-isolation.js',
    'v292Dfix543-save-guard.js', 'v292Dfix573-hero-guard.js', 'v292Dfix527-story-url.js', 'v292Dfix228-slot-generations.js', 'v292Dfix346-idb-avatars.js',
    'v292Dfix402-invisible-sync.js', 'v292Dfix472-icon-protect.js', 'v292Dfix490-slot-write-guard.js', 'v292Dfix519-icon-p2p.js',
    'v292Dfix523-icon-sync-versioned.js', 'v292Dfix525-slot-ownership.js', 'v292Dfix945-xtab-stale-guard.js', 'v292Dfix632-img-content-dirty.js',
    'v292Dfix634-aiappearance-sync.js', 'v292Dfix651-guards.js', 'v292Dfix602-tombstone-write-shadow.js', 'v292Dfix569-gc-shadow.js',
    'v292Dfix889-secret-vault.js', 'v292DfixISO1-local-only-foreign-hide.js'];
  for (var wi = 0; wi < WF.length; wi++) WRAP_FILES[WF[wi]] = 1;
  var WRAP_FILE_FN = { 'v292Dfix246-store-slot-isolation.js': /^_(set|rem)$/, 'v292Dfix946-img-isolation.js': /^w$/, 'v292Diso2-owner-send-guard.js': /^w2$/,
    'v292Dfix602-tombstone-write-shadow.js': /^shadow$/, 'v292Dfix945-xtab-stale-guard.js': /^guardWrite$/, 'v292Dfix569-gc-shadow.js': /^(innerShadow|outerShadow)$/ };
  function isWrapName(f){ return WRAP_NAMES.test(f.fn); }
  function isWrap(f){
    if (WRAP_NAMES.test(f.fn)) return true;
    if (f.fn === '(anon)' && WRAP_FILES[f.file]) return true;
    var r = WRAP_FILE_FN[f.file]; return !!(r && r.test(f.fn));
  }
  function frames(stack){
    var out = [], L = String(stack || '').split('\n');
    for (var i = 0; i < L.length; i++){
      var ln = L[i].trim(), fn = '', url = '', m;
      if (!ln) continue;
      if ((m = /^at (?:(.*?) \()?(.*?):\d+:\d+\)?$/.exec(ln))){ fn = m[1] || ''; url = m[2]; }
      else if ((m = /^(.*?)@(.*?):\d+:\d+$/.exec(ln))){ fn = m[1] || ''; url = m[2]; }
      else continue;
      var file = url.split('?')[0].split('#')[0]; file = file.slice(file.lastIndexOf('/') + 1) || '(inline)';
      out.push({ file: safeFile(file.slice(0, 80)), fn: String(fn).replace(/ \[as [^\]]*\]/, '').replace(/[^\w$.<> ]/g, '').slice(0, 48) || '(anon)' });
    }
    return out;
  }
  function grab(){
    var lim = null, s = null;
    try { lim = Error.stackTraceLimit; if (typeof lim === 'number' && lim < 60) Error.stackTraceLimit = 60; } catch(e){ lim = null; }
    try { s = new Error().stack; } catch(e){ s = null; }
    try { if (typeof lim === 'number') Error.stackTraceLimit = lim; } catch(e){}
    return s;
  }
  function origin(op, fam, status, ctx){
    var now = Date.now();
    if (C.stack.captured >= CAP_TOTAL){ C.stack.capOut++; return '(cap)'; }
    var bk = fam + '|' + status + '|' + ctx + '|' + op;
    var seen = bucketSeen[bk] = (bucketSeen[bk] || 0) + 1;
    if (seen > PER_BUCKET_FULL && (seen % SAMPLE) !== 0){ C.stack.sampledOut++; return '(sampled-out)'; }
    if (now - budget.winStart > BUDGET_MS){ budget.winStart = now; budget.used = 0; }
    if (budget.used >= BUDGET_N){ C.stack.budgetOut++; return '(budget-out)'; }
    budget.used++;
    var fr = null;
    try { fr = frames(grab()); } catch(e){ fr = null; }
    if (!fr || !fr.length){ C.stack.parseFail++; return '(no-stack)'; }
    C.stack.captured++;
    var by697 = false, bySave = false;
    for (var j = 0; j < fr.length; j++){ if (fr[j].file === F697) by697 = true; if (fr[j].file === 'features.js' && /(^|\.)S\.save$/.test(fr[j].fn)) bySave = true; }
    /* V8: いちばん外側の "Storage.*" 枠（= localStorage.setItem を呼ばれた包み）の 1 つ上が、書いたコード。
       WebKit（this が出ない）: 名前の目安で包みを飛ばした最初の枠。 */
    var first = null, callers = [], wraps = 0, last = -1, i, f;
    for (i = 0; i < fr.length; i++){ if (fr[i].file !== MYFILE && /^Storage\./.test(fr[i].fn)){ wraps++; last = i; } }
    if (last >= 0){
      for (i = last + 1; i < fr.length; i++){
        f = fr[i]; if (f.file === MYFILE) continue;
        if (!first && isWrapName(f)){ wraps++; continue; }
        if (!first){ first = f; continue; }
        if (callers.length < 4) callers.push(f.file + ':' + f.fn);
      }
    } else {
      for (i = 0; i < fr.length; i++){
        f = fr[i];
        if (f.file === MYFILE) continue;
        if (isWrap(f)){ wraps++; continue; }
        if (!first){ first = f; continue; }
        if (callers.length < 4) callers.push(f.file + ':' + f.fn);
      }
    }
    var o = first ? (first.file + ':' + first.fn) : '(wrappers-only)';
    return { o: o, via: callers.join(' < '), wraps: wraps, by697: by697, bySave: bySave };
  }

  /* ============================ 低い層: 一番内側の観測 ============================ */
  function pre(op, k){
    if (typeof k !== 'string'){ C.totals.nonStringKey++; return null; }
    var c = classify(k);
    var status = opDepth > 0 ? 'commit' : (curLabel ? 'ctx' : 'bypass');
    var tag = status === 'commit' ? (curOp ? curOp.cls : '?') : (status === 'ctx' ? clsOfKnown(curLabel) : '-');
    return { op: op, fam: c[0], rel: c[1], id: c[2], sub: c[3] || '', status: status, tag: tag };
  }
  function post(r, err){
    try {
      var res = err ? ('throw:' + errName(err)) : 'ok';
      if (r.op === 'set') C.totals.set++; else C.totals.rem++;
      if (r.status === 'commit') C.totals.inCommit++; else if (r.status === 'ctx') C.totals.inCtx++; else C.totals.bypass++;
      bump(C.writes, r.status + '|' + r.tag + '|' + r.fam + '|' + r.op + '|' + res + '|' + r.rel);
      if (r.rel === 'other' && r.id){
        var os = C.otherStory[r.fam] || (C.otherStory[r.fam] = []); var hh = h(r.id);
        if (os.length < 20 && os.indexOf(hh) < 0) os.push(hh);
      }
      if (curOp && r.status === 'commit' && r.fam === 'body' && r.op === 'set'){ if (err) curOp.bodyFail++; else curOp.bodyOk++; }
      if (r.status !== 'commit' && (STORY_FAM[r.fam] || r.fam === 'sync')){
        var fs = r.sub ? (r.fam + ':' + r.sub) : r.fam;
        var g = origin(r.op, fs, r.status, r.tag);
        /* 経路（#FUN1-46 Q3）: save-outside-adapter > fix697 > no-adapter > direct / unattributed */
        var gs = (typeof g !== 'string') ? g : null;
        var path = (gs && gs.bySave) ? 'save-outside-adapter' : (gs && gs.by697) ? 'fix697' : (!st.installed.caller ? 'no-adapter' : (gs ? 'direct' : 'unattributed'));
        bump(C.paths, path + '|' + r.fam);
        var key = fs + '|' + r.status + '|' + r.tag + '|' + r.op + '|' + path + '|' + (typeof g === 'string' ? g : g.o);
        var e = C.origins[key] || (C.origins[key] = { n: 0, err: 0, via: null, wraps: null, lab: null });
        e.n++; if (err) e.err++;
        if (typeof g !== 'string'){ if (!e.via) e.via = g.via; if (e.wraps === null || g.wraps > e.wraps) e.wraps = g.wraps; }
        if (!e.lab && r.status === 'ctx') e.lab = knownLabel(curOp ? curOp.label : curLabel);
      }
    } catch(e2){}
  }
  var lowOk = false;
  if (!st.off && SP && LS && typeof nSet === 'function' && typeof nRem === 'function'){
    try {
      var obsSet = function setItem(k, v){
        if (this !== LS) { C.totals.otherReceiver++; return nSet.apply(this, arguments); }
        var r = null; try { r = pre('set', k); } catch(e0){ r = null; }
        var out;
        try { out = nSet.apply(this, arguments); }
        catch(e){ if (r) post(r, e); throw e; }
        if (r) post(r, null);
        return out;
      };
      var obsRem = function removeItem(k){
        if (this !== LS) { C.totals.otherReceiver++; return nRem.apply(this, arguments); }
        var r = null; try { r = pre('rem', k); } catch(e0){ r = null; }
        var out;
        try { out = nRem.apply(this, arguments); }
        catch(e){ if (r) post(r, e); throw e; }
        if (r) post(r, null);
        return out;
      };
      SP.setItem = obsSet;
      SP.removeItem = obsRem;
      lowOk = (SP.setItem === obsSet && SP.removeItem === obsRem);
      if (!lowOk){ try { SP.setItem = nSet; SP.removeItem = nRem; } catch(e3){} st.reason = 'prototype-assign-not-taken'; }
    } catch(e){
      st.reason = 'low:' + errName(e);
      try { SP.setItem = nSet; SP.removeItem = nRem; } catch(e4){}
      lowOk = false;
    }
  } else if (st.off) st.reason = 'off';
  else st.reason = 'no-storage';
  st.installed.low = lowOk;

  /* ============================ 呼ぶ側の層: StoryStore.commit ============================ */
  function now(){ try { return performance.now(); } catch(e){ return Date.now(); } }
  var StoryStore = {
    /* op = { fn, self, args, label }。中身は fn を 1 回そのまま呼ぶだけ。 */
    commit: function StoryStoreCommit(op){
      var rec = null, outer = (opDepth === 0);
      try {
        if (outer){
          var L = curLabel || null;          /* curLabel は既に knownLabel() を通った値 */
          rec = { cls: clsOfKnown(L), label: L ? knownLabel(L) : '(none)', bodyOk: 0, bodyFail: 0, t: now() };
          curOp = rec;
        }
      } catch(e0){ rec = null; }
      opDepth++;
      var r;
      try { r = op.fn.apply(op.self, op.args); }
      catch(e){ opDepth--; if (outer){ endOp(rec, null, true); curOp = null; } throw e; }
      opDepth--;
      if (outer){ endOp(rec, r, false); curOp = null; }
      return r;
    }
  };
  function endOp(rec, r, threw){
    try {
      if (!rec) return;
      var o = C.ops[rec.cls] || (C.ops[rec.cls] = { n: 0, threw: 0, codes: {}, body: { ok: 0, fail: 0, none: 0 }, ms: 0, maxMs: 0 });
      o.n++; if (threw) o.threw++; st.reached++;
      if (rec.bodyOk) o.body.ok++; else if (rec.bodyFail) o.body.fail++; else o.body.none++;
      /* 戻り値は読むだけ（getter を呼ばない: own のデータ属性だけ見る）。code は既知の表だけ。Promise は 'promise'。 */
      var code = null;
      try {
        if (r && typeof r === 'object'){
          if (typeof Promise === 'function' && r instanceof Promise) code = 'promise';
          else { var dsc = Object.getOwnPropertyDescriptor(r, 'code');
                 if (dsc && 'value' in dsc && typeof dsc.value === 'string') code = Object.prototype.hasOwnProperty.call(CODES, dsc.value) ? dsc.value : 'other-code'; }
        }
      } catch(e){ code = null; }
      bump(o.codes, code || (r === undefined ? 'undefined' : (r === null ? 'null' : typeof r)));
      var ms = now() - rec.t; o.ms += ms; if (ms > o.maxMs) o.maxMs = ms;
      bump(C.labels, rec.label);
    } catch(e){}
  }
  function labelled(L, fn){
    L = knownLabel(L);
    return function(){ var p = curLabel; curLabel = L; try { return fn.apply(this, arguments); } finally { curLabel = p; } };
  }
  function copyProps(from, to){ try { var ks = Object.keys(from); for (var i = 0; i < ks.length; i++){ try { to[ks[i]] = from[ks[i]]; } catch(e){} } } catch(e){} }
  var myAdapter = null, myAdapterC = null;
  function installLabels(){
    if (st.installed.labels) return true;
    var A = null; try { A = window.__v292DfixDAdm; } catch(e){}
    if (!A || typeof A.run !== 'function') return false;
    try {
      var oRun = A.run, oPC = A.persistC, oRC = A.runC;
      A.run = function run(label, fn){
        if (typeof fn !== 'function') return oRun.apply(this, arguments);
        var a = Array.prototype.slice.call(arguments); a[1] = labelled(typeof label === 'string' ? label : '?', fn);
        return oRun.apply(this, a);
      };
      if (typeof oRC === 'function') A.runC = function runC(label, fn){
        if (typeof fn !== 'function') return oRC.apply(this, arguments);
        var a = Array.prototype.slice.call(arguments); a[1] = labelled(typeof label === 'string' ? label : '?', fn);
        return oRC.apply(this, a);
      };
      if (typeof oPC === 'function') A.persistC = function persistC(who, fn){
        if (typeof fn !== 'function') return oPC.apply(this, arguments);
        var a = Array.prototype.slice.call(arguments);
        a[1] = labelled((typeof pendC === 'string') ? pendC : ((typeof who === 'string') ? ('C:' + who) : 'unknown'), fn);
        return oPC.apply(this, a);
      };
      st.installed.labels = true;
      return true;
    } catch(e){ st.reason = 'labels:' + errName(e); return false; }
  }
  function getS(){
    try { if (typeof window.__chronicleGetState === 'function') return window.__chronicleGetState('storyobs1'); } catch(e){}
    return null;
  }
  var readyWaitAt = null;
  function outerReady(S){ try { return !!(S.__f427save && S.__f445save && S.__f402wrapped && S.__f399wrapped && S.save && S.save.__f444); } catch(e){ return false; } }
  function installCaller(){
    st.callerTries++;
    if (st.installed.caller) return true;
    try { if (!window.__v292DfixOrg) return false; } catch(e){ return false; }   /* features.js（fix30）がまだ読まれていない */
    var S = getS();
    if (!S || typeof S.save !== 'function' || !S.__v292Dfix30Wrapped) return false;
    /* 位置: 後から S.save を包む既存の層（fix427 / fix445 / fix444 / fix402 / fix399）が揃ってから包む。
       そうすると、その層が S.save の中でする書き込みも StoryStore の操作の内側に入る。fix697 は 2 秒ごとに
       いちばん外側へ付け直すので、fix697 だけは外側に残る（その書き込みは ctx / bypass として数える）。
       揃わないとき（どれかが OFF など）は 4 秒で諦めて、その時点の S.save を包む。 */
    if (!outerReady(S)){
      if (readyWaitAt === null) readyWaitAt = now();
      if (now() - readyWaitAt < 4000) return false;
      st.outerTimeout = true;
    }
    installLabels();
    try {
      var inner = S.save;
      /* 先に S.save を包んだ層（= この adapter より内側）の印。後から包む層は外側になる（診断用・読むだけ） */
      try { var fl = [], F = { __f427save: 'fix427', __f445save: 'fix445', __f402wrapped: 'fix402', __f399wrapped: 'fix399', __f600: 'fix600' };
            for (var fk in F){ if (S[fk]) fl.push(F[fk]); } if (inner && inner.__f444) fl.push('fix444'); st.innerAtInstall = fl; } catch(eF){}
      var adapter = function StoryStoreSave(){ return StoryStore.commit({ fn: inner, self: this, args: arguments }); };
      copyProps(inner, adapter);
      S.save = adapter; myAdapter = adapter;
      if (typeof S.saveC === 'function'){
        var innerC = S.saveC;
        var adC = function StoryStoreSaveC(who){
          var pl = curLabel, pc = pendC;
          pendC = (typeof who === 'string') ? knownLabel('C:' + who) : 'unknown'; curLabel = pendC;
          try { return innerC.apply(this, arguments); } finally { curLabel = pl; pendC = pc; }
        };
        copyProps(innerC, adC);
        S.saveC = adC; myAdapterC = adC;
      }
      st.installed.caller = true;
      st.callerAt = Math.round(now());
      return true;
    } catch(e){ st.reason = 'caller:' + errName(e); return false; }
  }
  if (!st.off){
    (function poll(){
      try { if (installCaller()) return; } catch(e){}
      if (st.callerTries > 1200) return;                          /* home.html など S が無いページは 60 秒で諦める */
      setTimeout(poll, st.callerTries < 400 ? 50 : 200);
    })();
  }

  /* ============================ 観測口 ============================ */
  function report(){
    var o = { build: BUILD, installed: { low: st.installed.low, caller: st.installed.caller, labels: st.installed.labels },
              off: st.off, reason: st.reason, page: (function(){ try { var p = location.pathname.split('/').pop(); return /^[\w.\-]{0,80}$/.test(p) ? p : 'other'; } catch(e){ return '?'; } })(),
              doc: (function(){ var d = docId(); return d ? h(d) : null; })(),
              callerAtMs: st.callerAt, callerTries: st.callerTries,
              totals: JSON.parse(JSON.stringify(C.totals)), stack: JSON.parse(JSON.stringify(C.stack)),
              ops: JSON.parse(JSON.stringify(C.ops)), labels: JSON.parse(JSON.stringify(C.labels)),
              otherStory: JSON.parse(JSON.stringify(C.otherStory)), paths: JSON.parse(JSON.stringify(C.paths)), writes: [], bypass: [] };
    var k;
    for (k in C.writes){ var p = k.split('|'); o.writes.push({ status: p[0], tag: p[1], fam: p[2], op: p[3], res: p[4], rel: p[5], n: C.writes[k] }); }
    for (k in C.origins){ var q = k.split('|'); var e = C.origins[k]; o.bypass.push({ fam: q[0], status: q[1], ctx: q[2], lab: e.lab, op: q[3], path: q[4], origin: q.slice(5).join('|'), n: e.n, err: e.err, wrappers: e.wraps, via: e.via }); }
    o.writes.sort(function(a, b){ return b.n - a.n; }); o.bypass.sort(function(a, b){ return b.n - a.n; });
    return o;
  }
  function status(){
    var s = { build: BUILD, installed: JSON.parse(JSON.stringify(st.installed)), off: st.off, reason: st.reason, callerTries: st.callerTries, callerAtMs: st.callerAt, innerAtInstall: st.innerAtInstall || null, outerTimeout: !!st.outerTimeout };
    try { s.fix654NativeIsObs = (window.__v292Dfix654 && typeof window.__v292Dfix654._native === 'function') ? (window.__v292Dfix654._native('setItem') === obsSetRef()) : null; } catch(e){ s.fix654NativeIsObs = null; }
    s.nativeAtLoad = nativeAtLoad;   /* true = 読み込んだ時点の Storage.prototype.setItem / removeItem が本物の native（= この観測が一番内側） */
    /* adapterInstalled = 付けた（連鎖の中にある証明ではない）。adapterReached = 読み込み以降、実際に adapter を通った commit 数。
       saveIsAdapter = いまの S.save がこの adapter そのもの（fix697 が外側に付くので通常は false）。 */
    try { var S = getS(); s.adapterInstalled = !!(S && myAdapter); s.adapterReached = st.reached; s.saveIsAdapter = !!(S && S.save === myAdapter); } catch(e){}
    s.killNote = 'kill (v292DfixSTORYOBS1Off=1) takes effect after a reload';
    return s;
  }
  function obsSetRef(){ return lowOk ? SP_set_ref : null; }
  var SP_set_ref = null; try { if (lowOk) SP_set_ref = SP.setItem; } catch(e){}
  /* fix654 が後から accessor 化するので、SP.setItem を読み直すと protoImpl（= この観測）が返る。読込時に 1 回だけ控える。 */
  try { window.__v292DfixSTORYOBS1 = { build: BUILD, report: report, status: status, reset: function(){ C = fresh(); bucketSeen = {}; budget = { winStart: 0, used: 0 }; return true; } }; } catch(e){}
})();
