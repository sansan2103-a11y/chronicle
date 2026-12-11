/* =====================================================================
 * v292DfixDELCLEAN1-deleted-body-clean.js — 削除済みの物語がこの端末に残した本文の片づけ（段 1）
 * GPT #FUN1-32 GO_WITH_FIXES（2026-12-11）。承認範囲 = ローカル実装・合成 QA・Owner PC の dry-run。実データの削除は HOLD。
 * ---------------------------------------------------------------------
 * ■何をするか
 *   サーバーで削除が確定した物語（meta の墓標の行に、正規の確定削除の経路 fix587 dl2ApplyLocked が書いた serverTombstone がある）について、
 *   この端末に残った本文 chr6_slot_<id> だけを 1 回に 1 本、fix660 の新しい intent 'deleted-body-clean'（名前だけの exact-delete）で消す。
 *   段 2（__gen_ / chr6_bk_ / chr6_snap*）は実装しない。dry-run で物語 id と用途ごとに数えるだけ（値の長さだけ）。
 *   墓標の行・serverTombstone・所有者の記録（iso2）・同期の印・未送信の写しは何も変えない（読むだけ）。
 *
 * ■入口（自動では何も動かない。読み込んだだけでは何も読まない・書かない・通信しない）
 *   window.__v292DfixDELCLEAN1.dryRun()   … 数えるだけ（消さない・書かない）。返すのは件数・字数・理由コードだけ（id・題名・本文は返さない）
 *   window.__v292DfixDELCLEAN1.runOne()   … 1 本だけ消す。localStorage v292DfixDELCLEAN1RunOn='1' が無ければ { code:'not-enabled' }（既定 OFF＝実削除 HOLD）
 *   kill: localStorage v292DfixDELCLEAN1Off='1' → dryRun / runOne とも { code:'off' }（kill キー 1 本を読むだけ）
 *
 * ■消してよい物語（全部満たすときだけ。1 つでも判断できなければ残す＝HOLD）
 *   G  全体: HOME（home.html）・fix660 が名前だけの削除に対応・fix579 / KEY1 / Web Locks / VAULTUNI1 / iso2 / ISO1 / fix893 がある・
 *      SOL1・fix588（fix527）・fix781 が止められていない・fix721 の復元中でない・DL2 のシートが開いていない・
 *      /api/auth/me の accountId があり、その iso2 の持ち主の印（tagOf('acct:'+id)）が ISO1.status().me・iso2.owner().now と同じ
 *   1  id の形 /^s[0-9a-z]{8,10}$/・保護 id でない
 *   2  meta にその id の行がちょうど 1 行で deleted===true（生きた行なし）・fix579 validate が ok
 *   3  serverTombstone が正規の確定削除の形: rev は 1 以上の整数・authority は shadow / canonical・source は dl2-delete / dl2-receive・
 *      at は数で未来すぎない・bodyPreserved は真偽値・行の deletedAt === at・行の deleteOpId === ('dl2_' | 'dl2r_') + id + '_' + at
 *      （fix587 dl2ApplyLocked が同じ時刻 now から 3 つを作る＝ほかの経路では揃わない）
 *   4  serverTombstone.localState が null、または dp1 === 'CONTENT_EQUAL'（その時の確認としてだけ数える。その後は 6 で別に確かめる）
 *      ★r2（GPT #FUN1-36 Q1・Owner 2026-12-11 14:32）explicitDirty: Vault でない物語で、source==='dl2-delete'（この端末の DL2 シートでの明示的な削除）・
 *      localState が DIRTY_LOCAL / DIVERGED・dp1 なし・bodyPreserved===true（今の本文は削除の時に残したもの）なら 4 を通す。そのとき
 *      6 は「今の印がある・状態が削除の時と同じ・updatedAt ≤ at・送信中でない・FREE2 の証明（同じ rev の mk）があれば印の指紋が同じ」を求め、
 *      墓標の後の痕跡（f911 / f697p / rescue / dl2conflict / fix750 / 開いた計画 / IndexedDB の下書き〔fix781・SAVEQ1〕/ 送信中）は今までどおり残す。
 *      9 はサーバーの行（200・id・deleted・authority・rev ≥ 墓標の rev・locked でない）だけを見て、ターン数・内容・hash の違いでは止めない
 *      （未同期の部分を含めて消すのが Owner の判断）。localState null の hash 不一致・dl2-receive・墓標なし・Vault は変えない。
 *      dryRun は candidates.normal.explicitDirty、runOne は explicitDirty:true で別に数える。kill: v292DfixDELCLEAN1EDOff='1'
 *      ★r2b（GPT #FUN1-38 Q2）: Owner が承認した物語だけ＝localStorage v292DfixDELCLEAN1EDIds（id の JSON 配列・最大 50）に載る id だけ。
 *      鍵なし・空 → r1 と同じ。形が違う → 'ed-list-bad'。載っていない → 'not-in-ed-list'。Lock の中で読み直し、外れたら 'explicit-changed'。
 *      dryRun は candidates.normal.explicitDirty.ids（照合用の id だけ）と edList {n, bad} を返す（status も edList を返す）
 *   5  所有者: iso2 の記録 v292iso2_slotown.s[id] があり、c が今のアカウントの印・w は無いか同じ（無い・読めない・違う → 残す）。
 *      ★例外は OWNER_APPROVED_TAGS（Owner が承認した Owner 自身の試験用アカウントの印）: c と（あれば）w がどちらもその 1 つの印なら通す
 *      （dryRun の candidates.*.approvedTag・runOne の approvedTag で別に数える）。2〜9 はそのまま
 *   6  墓標の後に何も無い: 同期の印 f781g は (無い & localState null) か (storyId 一致・送信中でない・updatedAt ≤ at・状態が削除時と同じ
 *      〔null → CLEAN / dp1 → localState と同じ〕)。f911 / f697p / 945_rescue のキー・dl2conflict の行・fix750 の journal・
 *      fix587 の開いた計画・IndexedDB chr6_unsynced_recovery の下書き（キーの名前だけで見る）・この画面の fix697 の送信中 が無い。
 *      本文が削除の時に無かった（bodyPreserved=false）のに今ある → 残す。読めない・分からない → 残す
 *   7  開いていない: Web Lock 'chronicle:story-open:<id>' を query で見て誰も持っていない／待っていない・lastOpenedAt が 10 分以内でない
 *      （lastOpenedAt が古いことだけでは「開いていない」としない）
 *   8  Vault: VAULTUNI1.del が 'vault'（または v1 の隠し一覧・fix889）→ 施錠中でも対象（Owner 判断 2026-12-11）。値を読まない・
 *      サーバーに問い合わせない（根拠は削除確定の時の serverTombstone だけ）。'hold'（分からない）・パスコードの物語 → 残す
 *   9  Vault でない物語だけ: 本文を持つサーバーの墓標（getstory）と突き合わせる（STORE1b serverEval / FREE2c tombHashCheck と同じ規則）。
 *      端末のターンがサーバーより多い → server-body-behind・違う → content-mismatch・source=dl2-delete で端末の全体の hash が墓標の hash と違う →
 *      tomb-hash-mismatch・確かめられない → tomb-hash-unproven（全部残す）。サーバーが本文を持たない墓標は serverTombstone を根拠に通す（GPT Q3）
 *   実行のときは、その物語の Web Lock を exclusive・ifAvailable で取り（取れなければ残す）、その中で /api/auth/me・1〜9 をやり直し、
 *   さらに chronicle:cc2:materialization:v1（exclusive・ifAvailable）の中で同期のまま 1〜8 と墓標の行・印の文字列が変わっていないことを
 *   確かめてから fix660.deleteExact を 1 回だけ呼ぶ（STORE1b r2 と同じ取得順）。
 *
 * ■何を読むか（正確に）
 *   ・キーの名前の列挙（fix660 の native key）。値は読まない。
 *   ・chr6_slots_meta（HOME の一覧と同じく丸ごと JSON.parse。使うのは id / deleted / deleteOpId / deletedAt / lifecycleVersion /
 *     lastOpenedAt / serverTombstone だけ。title / name は読まない・写さない・返さない）。
 *   ・物語ごとの印（本文・題名・人物を含まないもの）: v292Dfix402_f781g_<id>・v292Dfix587_dl2conflict・v292Dfix587_pending・
 *     v292Dfix750_matTxn・v292Dfix721_txn・v292iso2_slotown（使うのは id の有無・状態・時刻・持ち主の印だけ）。
 *   ・本文や控えの「長さ」だけ（dry-run の字数）: lenOnly() が native getItem で値を取り .length だけを数え、その場で捨てる
 *     （変数に残さない・ログ・返り値・保存に出さない）。Vault の物語も同じ（reads.lenVault に数える）。runOne は長さも読まない。
 *   ・Vault でない物語の本文の値（9 の突き合わせだけ・メモリの中で比べるだけ）。Vault の物語の値はどの関数も読まない
 *     （readNormal() は Vault の id なら読まずに reads.vaultValueRefused を数えて断る）。
 *   ・通信: /api/auth/me と、Vault でない候補だけの getstory（9）。Vault の物語のための通信は 0。
 * ■書くもの: 無い（消すのは fix660 経由の chr6_slot_<id> 1 本だけ。記録はメモリだけ）。
 * ===================================================================== */
(function (root) {
  'use strict';
  if (root.__v292DfixDELCLEAN1) return;
  var VER = 'DELCLEAN1-r3';
  var KILL = 'v292DfixDELCLEAN1Off', RUN_ON = 'v292DfixDELCLEAN1RunOn';
  /* ★r2（GPT #FUN1-36 Q1 GO_WITH_FIXES・Owner 判断 2026-12-11 14:32）: この端末の DL2 シートで「明示的に」削除した物語
     （fix587 acceptServerTombstone allowDirty:true → serverTombstone.source='dl2-delete'・localState DIRTY_LOCAL / DIVERGED）が
     この端末に残した本文は、未同期の部分も含めて消してよい（explicitDirty）。条件は judge の ★r2 の説明。
     kill: localStorage v292DfixDELCLEAN1EDOff='1' → r1 と同じ判断（'tomb-local-state' で残す）。 */
  var ED_OFF = 'v292DfixDELCLEAN1EDOff', ED_STATES = { DIRTY_LOCAL: 1, DIVERGED: 1 }, F2_KEY = 'v292DfixFREE2_proofs';
  /* ★r2b（GPT #FUN1-38 Q2 GO_WITH_FIXES）: explicitDirty は全員の一般則にしない。Owner が承認した物語だけ＝実行時の一覧
     localStorage v292DfixDELCLEAN1EDIds（物語 id の JSON 配列・最大 50・各 /^[A-Za-z0-9]+$/）に載っている id だけ。このファイルに id は書かない。
     ・鍵が無い／空の配列 → explicitDirty は常に false（r1 と同じ判断・'tomb-local-state'）
     ・形が違う（JSON でない・配列でない・51 件以上・形の違う id）→ 条件を満たす物語も 'ed-list-bad' で残す（fail-closed）
     ・一覧はあるがその id が無い → 条件を満たす物語は 'not-in-ed-list' で残す（照合のため別の理由コード）
     ・Lock の中で一覧を読み直し、外れていれば 'explicit-changed' で止める */
  var ED_IDS = 'v292DfixDELCLEAN1EDIds', ED_MAX = 50, ED_ID_RE = /^[A-Za-z0-9]+$/;
  function edList() {
    var raw = rawGet(ED_IDS); RD.metaReads++;
    if (raw == null) return { ids: {}, n: 0, bad: false, set: false };
    var a = J(raw, undefined);
    if (!isArr(a) || a.length > ED_MAX) return { ids: {}, n: 0, bad: true, set: true };
    var ids = {}, n = 0;
    for (var i = 0; i < a.length; i++) { if (typeof a[i] !== 'string' || !ED_ID_RE.test(a[i])) return { ids: {}, n: 0, bad: true, set: true }; if (ids[a[i]] !== 1) { ids[a[i]] = 1; n++; } }
    return { ids: ids, n: n, bad: false, set: n > 0 };
  }
  var INTENT = 'deleted-body-clean';
  var ID_RE = /^s[0-9a-z]{8,10}$/, PROTECT = { smv6r10s7u9: 1 };   /* STORE1b / DL2 と同じ */
  var OPEN_LOCK = 'chronicle:story-open:', MAT_LOCK = 'chronicle:cc2:materialization:v1';
  var SRC_PREFIX = { 'dl2-delete': 'dl2_', 'dl2-receive': 'dl2r_' };   /* fix587 dl2ApplyLocked の deleteOpId の形 */
  var RECENT_OPEN_MS = 10 * 60 * 1000, FUTURE_SKEW_MS = 5 * 60 * 1000;
  var IDB_DB = 'chr6_unsynced_recovery', IDB_STORE = 'drafts', IDB_MS = 5000;   /* fix781 の Recovery Draft（keyPath 'id' = <storyId>_<gen>_<at>） */
  /* ★Owner の承認（2026-12-11 13:57「もちろん消していいよ」）: Owner 自身の顧客試験用アカウント（beta）の、サーバーで削除が確定した物語の
     この端末の写しは、いまログインしているアカウントの印でなくても所有者の条件を通す。使うのは所有者の確認（条件 5）だけ。
     ほかの条件（正規の墓標・localState・墓標の後の痕跡・Lock・Vault を読まない・サーバーに問い合わせない）は 1 つも緩めない。
     生きている物語（墓標の無い行）は条件 2 で必ず外れる。印の値は iso2 の tagOf('acct:<accountId>')。 */
  var OWNER_APPROVED_TAGS = {};   /* GPT #FUN1-35 Q3 HOLD: 承認済みの印の例外は無効（空）。Owner の試験アカウント o1i36tylwt51ie の 27 本は、そのアカウントでログインして通常の経路で片づける。 */
  var UNSYNCED_LOCAL = { DIRTY_INTENT: 1, DIRTY_LOCAL: 1, DIVERGED: 1, BOOTSTRAP_HOLD: 1, IN_FLIGHT: 1, MARKER_UNREADABLE: 1 };

  /* ---- 読み取りの口（数える）---- */
  var RD = { keyLists: 0, lenReads: 0, lenVault: 0, lenNormal: 0, normalValueReads: 0, vaultValueRefused: 0, metaReads: 0, idbKeyLists: 0, authMe: 0, getstory: 0 };
  function gw() { try { var G = root.__v292Dfix660gw; return (G && G.__real && typeof G.deleteExact === 'function' && typeof G._rawKeys === 'function' && typeof G._rawGet === 'function') ? G : null; } catch (e) { return null; } }
  function rawGet(k) { var G = gw(); try { return G ? G._rawGet(k) : root.localStorage.getItem(k); } catch (e) { return null; } }
  function lsg(k) { return rawGet(k); }                          /* 設定の鍵・印だけに使う */
  function keyList() { RD.keyLists++; var G = gw(); try { return G ? G._rawKeys() : []; } catch (e) { return []; } }
  function lenOnly(k, isVault) {                                  /* 長さだけ（値はこの関数の外へ出ない） */
    RD.lenReads++; if (isVault) RD.lenVault++; else RD.lenNormal++;
    var v = rawGet(k), n = (typeof v === 'string') ? v.length : -1; v = null; return n;
  }
  function readMeta(k) { RD.metaReads++; return rawGet(k); }      /* 本文・題名・人物を含まない印だけ */
  function J(s, d) { try { var v = JSON.parse(s); return v === undefined ? d : v; } catch (e) { return d; } }
  function isArr(a) { return Object.prototype.toString.call(a) === '[object Array]'; }
  function own(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
  function bump(o, k, n) { o[k] = (o[k] || 0) + (n == null ? 1 : n); }
  function stable(v) {   /* STORE1b stable() / Worker chrStableStringify と同じ規約 */
    if (v === undefined) return 'null';
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (isArr(v)) { var a = '['; for (var i = 0; i < v.length; i++) a += (i ? ',' : '') + stable(v[i]); return a + ']'; }
    var ks = []; for (var k in v) if (own(v, k)) ks.push(k); ks.sort();
    var o = ''; for (var j = 0; j < ks.length; j++) { if (v[ks[j]] === undefined) continue; o += (o ? ',' : '') + JSON.stringify(ks[j]) + ':' + stable(v[ks[j]]); }
    return '{' + o + '}';
  }
  /* iso2 / ISO1 と同じ持ち主の印の式（tagOf('acct:'+accountId)）。ISO1.status().me・iso2.owner().now と一致することを必ず確かめる */
  function fnv(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; } return (h >>> 0).toString(36); }
  function hsh(s) { var h = 0; s = String(s); for (var i = 0; i < s.length; i++) { h = ((h << 5) - h + s.charCodeAt(i)) | 0; } return Math.abs(h).toString(36); }
  function tagOf(raw) { return 'o' + fnv(raw) + hsh(raw); }
  function h53(str) {   /* STORE1b h53 と同じ（FREE2 の証明 mk = 削除の時の印の指紋と比べるだけ） */
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < str.length; i++) { var c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16) + ':' + (h1 >>> 0).toString(16);
  }
  function edOn() { return lsg(ED_OFF) !== '1'; }

  /* ---- 依存 ---- */
  function onHome() { try { return /(^|\/)home(\.html)?$/.test(String(root.location.pathname || '')); } catch (e) { return false; } }
  function locks() { try { var L = root.navigator && root.navigator.locks; return (L && typeof L.request === 'function' && typeof L.query === 'function') ? L : null; } catch (e) { return null; } }
  function key1() { try { var K = root.__v292DfixKEY1; return (K && typeof K.enabled === 'function' && K.enabled() && typeof K.storyOf === 'function' && typeof K.mentions === 'function') ? K : null; } catch (e) { return null; } }
  function vu() { try { var U = root.__v292DfixVAULTUNI1; return (U && typeof U.on === 'function' && U.on() && typeof U.del === 'function') ? U : null; } catch (e) { return null; } }

  function globalSync() {
    if (lsg(KILL) === '1') return 'off';
    if (!onHome()) return 'not-home';
    var G = gw(); if (!G) return 'gateway-unavailable';
    try { var s = G.status(); if (!s || !s.dc || s.dc.intent !== INTENT || s.on !== true) return s && s.on !== true ? 'gateway-off' : 'gateway-no-dc'; } catch (e) { return 'gateway-no-dc'; }
    var T = root.__v292Dfix579; if (!T || typeof T.validate !== 'function') return 'tomb-validator-unavailable';
    if (!key1()) return 'key1-unavailable';
    if (!locks()) return 'locks-unavailable';
    if (!vu()) return 'vault-unify-unavailable';
    if (lsg('v292DfixSOL1Off') === '1') return 'open-lock-off';                              /* 物語画面が Lock を持たない＝開いているか分からない */
    if (lsg('v292Dfix588Off') === '1' || lsg('v292Dfix527Off') === '1') return 'open-guard-off';   /* 削除済みの物語を開かせない守りが無い */
    if (lsg('v292Dfix781Off') === '1') return 'marker-guard-off';                           /* 墓標の後の書き込みが印に残らない */
    var tx = readMeta('v292Dfix721_txn');
    if (tx != null) { var t = J(tx, null); if (!t || typeof t !== 'object' || /PREPARED|APPLYING/.test(String(t.state || t.phase || ''))) return 'restore-hold'; }
    try { var D = root.__v292DfixDL2, ds = (D && typeof D.status === 'function') ? D.status() : null; if (ds && ds.sheetOpen && ds.phase !== 'done') return 'home-busy'; } catch (e2) { return 'home-busy'; }   /* 削除のシートが動いている */
    var I = root.__v292Diso2, O = root.__v292DfixISO1;
    if (lsg('v292Diso2Off') === '1' || !I || typeof I.stampOf !== 'function' || typeof I.owner !== 'function' || !O || typeof O.status !== 'function') return 'owner-check-unavailable';
    var A = root.__v292Dfix893; if (!(A && A.active)) return 'account-unavailable';
    return null;
  }
  function who() {
    RD.authMe++;
    try {
      return root.fetch('/api/auth/me', { method: 'GET', credentials: 'same-origin', cache: 'no-store', headers: { 'x-chronicle-csrf': '1' } })
        .then(function (r) { return r.ok ? r.json() : null; }, function () { return null; })
        .then(function (j) { return (j && j.ok === true && j.accountId) ? String(j.accountId) : null; }, function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }
  /* 今のアカウントの持ち主の印（3 つの出所が全部同じときだけ）。null = 確かめられない */
  function ownerTag(a0) {
    if (!a0) return null;
    var te = tagOf('acct:' + a0);
    try { var O = root.__v292DfixISO1.status(); if (!O || O.viewer !== 'acct' || O.me !== te) return null; } catch (e) { return null; }
    try { var I = root.__v292Diso2.owner(); if (!I || I.now !== te) return null; } catch (e2) { return null; }
    try { var A = root.__v292Dfix893, m = (A && typeof A.serverMe === 'function') ? A.serverMe() : null; if (m && m.accountId && String(m.accountId) !== a0) return null; } catch (e3) { return null; }
    return te;
  }

  /* ---- 一度に読む端末の状態（同期・値は印だけ）---- */
  function snapshot(a0, te) {
    var cx = { ok: true, why: null, now: Date.now(), a0: a0, te: te, ed: edList(), keys: {}, keyArr: [], rows: {}, meta: null, conf: null, confBad: false, pend: null, pendBad: false, mat: null, matBad: false, stamps: null, stampsBad: false };
    cx.keyArr = keyList(); for (var i = 0; i < cx.keyArr.length; i++) cx.keys[cx.keyArr[i]] = 1;
    var raw = readMeta('chr6_slots_meta'), m = J(raw || '[]', null);
    if (!isArr(m)) { cx.ok = false; cx.why = 'meta-unreadable'; return cx; }
    for (var j = 0; j < m.length; j++) {
      var e = m[j]; if (!e || e.id == null) continue;
      var id = String(e.id), r = cx.rows[id] || (cx.rows[id] = { live: 0, tomb: 0, row: null, rowStr: null });
      if (e.deleted === true) {
        r.tomb++;
        /* 題名・名前は写さない（使う項目だけを取り出す） */
        r.row = { id: id, deleted: true, deleteOpId: e.deleteOpId, deletedAt: e.deletedAt, lifecycleVersion: e.lifecycleVersion, lastOpenedAt: e.lastOpenedAt,
                  serverTombstone: (e.serverTombstone && typeof e.serverTombstone === 'object') ? JSON.parse(JSON.stringify(e.serverTombstone)) : e.serverTombstone };
        r.rowStr = stable(r.row);
      } else r.live++;
    }
    m = null; raw = null;
    var cf = readMeta('v292Dfix587_dl2conflict'); if (cf != null) { cx.conf = J(cf, null); if (!cx.conf || typeof cx.conf !== 'object' || isArr(cx.conf)) cx.confBad = true; }
    var pd = readMeta('v292Dfix587_pending'); if (pd != null) { var pa = J(pd, null); if (!isArr(pa)) cx.pendBad = true; else { cx.pend = []; for (var p = 0; p < pa.length; p++) { var q = pa[p]; if (q) cx.pend.push({ slotId: q.slotId, storyId: q.storyId, sdTerminal: q.sdTerminal, sdResolution: q.sdResolution }); } } }
    var mt = readMeta('v292Dfix750_matTxn'); if (mt != null) { var to = J(mt, null); if (!to || typeof to !== 'object') cx.matBad = true; else cx.mat = { storyId: to.storyId, slotId: to.slotId }; }
    var so = readMeta('v292iso2_slotown');
    if (so == null) cx.stamps = { s: {} }; else { var o = J(so, null); if (o && o.v === 1 && o.s && typeof o.s === 'object') cx.stamps = { s: o.s }; else cx.stampsBad = true; }
    return cx;
  }
  function tombIds(cx) { var out = []; for (var id in cx.rows) if (own(cx.rows, id) && cx.rows[id].tomb > 0) out.push(id); out.sort(); return out; }

  /* Vault の判定（名前だけ・値を読まない）: 'vault' | 'normal' | 'unknown' | 'passcode' */
  function vaultKind(id, keys) {
    var U = vu(); if (!U) return 'unknown';
    var d = null; try { d = U.del(String(id), null); } catch (e) { d = 'hold'; }
    if (d === 'vault') return 'vault';
    if (d !== 'ok') return 'unknown';
    var vh = readMeta('chr6_vault_hidden');                         /* v1（凍結）の隠し一覧: id の配列だけを見る */
    if (vh != null) { var v = J(vh, null); if (!v || typeof v !== 'object' || isArr(v)) return 'unknown'; if (v.hidden !== undefined && !isArr(v.hidden)) return 'unknown';
      if (isArr(v.hidden)) for (var j = 0; j < v.hidden.length; j++) if (String(v.hidden[j]) === id) return 'vault'; }
    try { var F = root.__v292Dfix889; if (F && typeof F.isHidden === 'function' && F.isHidden(id)) return 'vault'; } catch (e2) { return 'unknown'; }
    var ks = keys || null; if (!ks) { ks = {}; var kl = keyList(); for (var i = 0; i < kl.length; i++) ks[kl[i]] = 1; }
    if (ks['chr6_storysess_' + id] === 1) return 'passcode';         /* パスコードの印は名前だけで見る（値は読まない） */
    try { var SS = root.sessionStorage; if (SS) { var n = SS.length; for (var s2 = 0; s2 < n; s2++) if (SS.key(s2) === 'chr6_storysess_' + id) return 'passcode'; } } catch (e3) { return 'unknown'; }
    return 'normal';
  }

  /* ---- 正規の確定削除の墓標か（3・4）---- */
  function tombCheck(id, row, now, ed) {
    var T = root.__v292Dfix579, v = null;
    try { v = T.validate({ id: row.id, deleted: row.deleted, deleteOpId: row.deleteOpId, lifecycleVersion: row.lifecycleVersion }); } catch (e) { v = null; }
    if (!v || v.ok !== true) return 'tomb-invalid';
    var st = row.serverTombstone;
    if (st == null) return 'no-server-tombstone';
    if (typeof st !== 'object' || isArr(st)) return 'tomb-not-regular';
    if (typeof st.rev !== 'number' || !isFinite(st.rev) || Math.floor(st.rev) !== st.rev || st.rev < 1) return 'tomb-not-regular';
    if (st.authority !== 'shadow' && st.authority !== 'canonical') return 'tomb-not-regular';
    if (!own(SRC_PREFIX, String(st.source))) return 'tomb-not-regular';
    if (typeof st.at !== 'number' || !isFinite(st.at) || !(st.at > 0) || st.at > now + FUTURE_SKEW_MS) return 'tomb-not-regular';
    if (typeof st.bodyPreserved !== 'boolean') return 'tomb-not-regular';
    if (row.deletedAt !== st.at || String(row.deleteOpId) !== SRC_PREFIX[st.source] + id + '_' + st.at) return 'tomb-not-regular';
    if (st.localState != null) {
      if (!(st.dp1 === 'CONTENT_EQUAL' && typeof st.localState === 'string' && own(UNSYNCED_LOCAL, st.localState)) && ed !== true) return 'tomb-local-state';
    }
    return null;
  }
  /* ---- ローカルの関門（同期）。{ why, kind, body } ---- */
  function localJudge(id, cx) {
    id = String(id);
    var out = { why: null, kind: null, body: false, approvedTag: false, explicitDirty: false, edHold: null };
    function no(w) { out.why = w; return out; }
    if (!ID_RE.test(id)) return no('id-shape');
    if (PROTECT[id] === 1) return no('protected');
    var r = cx.rows[id]; if (!r || !r.tomb) return no('no-tombstone');
    if (r.live) return no('live-row');
    if (r.tomb !== 1) return no('dup-tombstone');
    var bk = 'chr6_slot_' + id; out.body = cx.keys[bk] === 1;
    out.kind = vaultKind(id, cx.keys);
    if (!out.body) return no('nothing-left');                      /* 片づけ済み・もともと無い（HOLD ではない） */
    if (out.kind === 'unknown') return no('vault-state-unknown');
    if (out.kind === 'passcode') return no('passcode');
    var row = r.row, st0 = row.serverTombstone;
    /* ★r2 explicitDirty の候補: 普通の物語・この端末のシートでの明示的な削除（source dl2-delete）・削除の時の印が DIRTY_LOCAL / DIVERGED・
       削除の時に本文がこの端末にあった（bodyPreserved===true＝今の本文はその時に残したもの）。dp1 の墓標はこれまでどおり（ここを通らない） */
    var ed = edOn() && out.kind === 'normal' && !!st0 && typeof st0 === 'object' && st0.source === 'dl2-delete' && typeof st0.localState === 'string' &&
             ED_STATES[st0.localState] === 1 && st0.dp1 == null && st0.bodyPreserved === true;
    /* ★r2b: 一覧が無い・空 → r1 と同じ（ed にしない）。形が違う・載っていない → ほかの条件を全部確かめた上で最後に残す（edHold） */
    var el = cx.ed || { set: false };
    if (ed && !el.bad && !el.set) ed = false;
    else if (ed && el.bad) out.edHold = 'ed-list-bad';
    else if (ed && el.ids[id] !== 1) out.edHold = 'not-in-ed-list';
    var tw = tombCheck(id, row, cx.now, ed); if (tw) return no(tw);
    var st = row.serverTombstone;
    out.explicitDirty = ed && st.localState != null && !out.edHold;
    if (st.bodyPreserved === false) return no('body-after-tomb');   /* 削除の時に無かった本文が今ある */
    /* 5 所有者 */
    if (cx.stampsBad) return no('owner-record-unreadable');
    var sp = cx.stamps.s[id];
    if (!sp || typeof sp !== 'object') return no('owner-unknown');
    if (!(sp.c === cx.te && (sp.w == null || sp.w === cx.te))) {
      var ap = (typeof sp.c === 'string' && own(OWNER_APPROVED_TAGS, sp.c) && (sp.w == null || sp.w === sp.c)) ? sp.c : null;
      if (!ap) return no('owner-mismatch');
      out.approvedTag = true;                                       /* ★Owner 承認の印で通った（タグの値は返さない） */
    }
    /* 6 墓標の後に何も無い */
    var mkK = 'v292Dfix402_f781g_' + id;
    if (cx.keys[mkK] === 1) {
      var mo = J(readMeta(mkK), null);
      if (!mo || typeof mo !== 'object' || isArr(mo)) return no('marker-unreadable');
      if (mo.v !== 1 || typeof mo.state !== 'string' || typeof mo.localGeneration !== 'number') return no('marker-unknown');
      if (mo.storyId != null && String(mo.storyId) !== id) return no('marker-id-mismatch');
      if (mo.inFlightSave) return no('in-flight');
      if (typeof mo.updatedAt !== 'number' || !isFinite(mo.updatedAt)) return no('marker-unknown');
      if (mo.updatedAt > st.at) return no('marker-after-tomb');   /* 削除の後に印が書かれた（世代・状態・送信） */
      if (st.localState == null ? mo.state !== 'CLEAN' : mo.state !== st.localState) return no('unsynced');
      if (ed) {   /* ★r2: 世代が削除の時から変わっていないこと。FREE2 の証明（削除の時の印の指紋 mk・同じ rev）があればそれと 1 文字も違わないこと。無ければ updatedAt ≤ at（上）に頼る */
        var pf = J(readMeta(F2_KEY), null), pp = (pf && typeof pf === 'object' && !isArr(pf) && own(pf, id)) ? pf[id] : null;
        if (pp && typeof pp === 'object' && pp.rev === st.rev && typeof pp.mk === 'string' && pp.mk !== h53(readMeta(mkK) || '')) return no('marker-after-tomb');
      }
    } else if (st.localState != null) return no('marker-missing');
    if (cx.keys['v292Dfix402_f911_' + id] === 1) return no('stash');
    if (cx.keys['v292Dfix402_f697p_' + id] === 1) return no('journal');
    if (cx.keys['v292Dfix945_rescue_' + id] === 1) return no('rescue');
    if (cx.confBad) return no('conflict-unreadable');
    if (cx.conf && own(cx.conf, id)) return no('conflict');
    if (cx.matBad) return no('mat-journal-unreadable');
    if (cx.mat && (String(cx.mat.storyId) === id || String(cx.mat.slotId) === id)) return no('mat-journal');
    if (cx.pendBad) return no('pending-unreadable');
    if (cx.pend) for (var p = 0; p < cx.pend.length; p++) { var q = cx.pend[p];
      if (String(q.slotId) !== id && String(q.storyId || '') !== id) continue;
      if (!(q.sdTerminal === true && (q.sdResolution === 'SERVER_TOMBSTONED_BY_DL2' || q.sdResolution === 'SERVER_TOMBSTONED_BY_LDR'))) return no('delete-plan-open'); }
    /* 7 最近開いた（補助。Lock が主） */
    var lo = row.lastOpenedAt ? Date.parse(row.lastOpenedAt) : 0;
    if (lo && cx.now - lo < RECENT_OPEN_MS && cx.now >= lo) return no('recently-opened');
    try { var W = root.__v292Dfix697, s = (W && typeof W.status === 'function') ? W.status() : null; if (s && s.storyId != null && String(s.storyId) === id && s.inFlight) return no('in-flight'); } catch (e) { return no('in-flight'); }
    return out;
  }

  /* ---- IndexedDB の下書き（キーの名前だけ。値は読まない）。{ ids:{}, ok } ---- */
  function idbDraftIds() {
    return new Promise(function (res) {
      var done = false, fin = function (x) { if (!done) { done = true; res(x); } };
      try {
        var I = null; try { I = root.indexedDB; } catch (eI) { I = null; }
        if (!I || typeof I.open !== 'function') return fin({ ok: false, why: 'idb-unavailable' });   /* ★r3b: 確かめられない ≠ 無い（GPT #FUN1-41 1） */
        if (typeof I.databases !== 'function') return fin({ ok: false, why: 'idb-unavailable' });   /* 在るか確かめずに open すると DB を作ってしまう */
        setTimeout(function () { fin({ ok: false, why: 'idb-timeout' }); }, IDB_MS);
        I.databases().then(function (dbs) {
          var has = false; for (var i = 0; i < (dbs || []).length; i++) if (dbs[i] && dbs[i].name === IDB_DB) has = true;
          if (!has) return fin({ ok: true, ids: {} });
          var rq = I.open(IDB_DB);
          rq.onupgradeneeded = function () { try { rq.transaction.abort(); } catch (e) {} fin({ ok: false, why: 'idb-open-error' }); };   /* 在ったはずの DB が無い（消えた）→ 作らない */
          rq.onerror = function () { fin({ ok: false, why: 'idb-open-error' }); };
          rq.onblocked = function () { fin({ ok: false, why: 'idb-open-error' }); };
          rq.onsuccess = function () {
            var db = rq.result;
            try {
              if (!db.objectStoreNames.contains(IDB_STORE)) { db.close(); return fin({ ok: true, ids: {} }); }
              var tx = db.transaction(IDB_STORE, 'readonly'), os = tx.objectStore(IDB_STORE);
              if (typeof os.getAllKeys !== 'function') { db.close(); return fin({ ok: false, why: 'idb-unavailable' }); }
              RD.idbKeyLists++;
              var g = os.getAllKeys();
              g.onsuccess = function () { var ids = {}, ks = g.result || []; for (var j = 0; j < ks.length; j++) { var k = String(ks[j]), m = /^saveq1_([A-Za-z0-9]+)_/.exec(k) || /^([A-Za-z0-9]+)_/.exec(k); if (m && m[1] !== 'saveq1') ids[m[1]] = 1; else ids['?'] = 1; } try { db.close(); } catch (e) {} fin({ ok: true, ids: ids }); };   /* ★r2: SAVEQ1 の控え（saveq1_<id>_…）も物語 id で数える。形の分からないキー → 全部止める */
              g.onerror = function () { try { db.close(); } catch (e) {} fin({ ok: false, why: 'idb-tx-error' }); };
            } catch (e) { try { db.close(); } catch (e2) {} fin({ ok: false, why: 'idb-tx-error' }); }
          };
        }, function () { fin({ ok: false, why: 'idb-unavailable' }); });
      } catch (e) { fin({ ok: false, why: 'idb-unavailable' }); }
    });
  }
  function idbWhy(id, ib) { if (!ib || ib.ok !== true) return (ib && ib.why) || 'idb-unavailable';   /* ★r3b: 理由コードを分ける（下書きを確かめられない＝消さない） */ if (ib.ids['?'] === 1) return 'draft-unknown'; return ib.ids[id] === 1 ? 'recovery-draft' : null; }

  /* ---- Web Locks（STORE1b lockCtx と同じ意味）---- */
  function lockHeld(id) {
    var L = locks(); if (!L) return Promise.resolve(null);
    return Promise.resolve().then(function () { return L.query(); }).then(function (q) {
      var nm = OPEN_LOCK + id, a = [].concat((q && q.held) || [], (q && q.pending) || []);
      for (var i = 0; i < a.length; i++) if (a[i] && a[i].name === nm) return true;
      return false;
    }, function () { return null; });
  }
  function withLock(name, fn) {
    var L = locks(); if (!L) return Promise.resolve({ granted: false, api: false });
    var granted = false;
    return Promise.resolve().then(function () {
      return L.request(name, { mode: 'exclusive', ifAvailable: true }, function (lk) {
        if (!lk) return { granted: false };
        granted = true;
        return Promise.resolve().then(fn).then(function (v) { return { granted: true, value: v }; }, function () { return { granted: true, threw: true }; });
      });
    }).then(function (x) { return x || { granted: false }; }, function () { return { granted: granted, threw: true }; });
  }

  /* ---- 9 Vault でない物語だけ: 本文を持つサーバーの墓標との突き合わせ ---- */
  function readNormal(id, k, kind) {                               /* Vault の物語の値は読まない（読む前に断る） */
    if (kind !== 'normal') { RD.vaultValueRefused++; return { refused: true }; }
    RD.normalValueReads++; return { v: rawGet(k) };
  }
  function getStory(id) {
    return new Promise(function (res) {
      var W = root.__v292Dfix697; if (!W || typeof W.getStoryV2Once !== 'function') return res(null);
      RD.getstory++;
      try { W.getStoryV2Once(String(id), function (x, err) { res(err ? null : x); }); } catch (e) { res(null); }
    });
  }
  function contentCheck(id, row, kind, ed) {
    if (kind !== 'normal') return Promise.resolve('content-check-refused');   /* 呼ばれない（呼ばれても読まない） */
    var st = row.serverTombstone;
    return getStory(id).then(function (r) {
      if (!r || typeof r !== 'object') return 'server-unreachable';
      if (r.status === 404) return 'server-404';
      if (r.status !== 200) return 'server-unreachable';
      var j = r.j || {};
      if (j.ok !== true) return 'server-not-ok';
      if (j.id != null && String(j.id) !== id) return 'server-id-mismatch';
      if (j.locked) return 'server-locked';
      if (j.deleted !== true) return 'server-live';
      if (j.authority !== 'shadow' && j.authority !== 'canonical') return 'server-authority';
      if (typeof j.rev !== 'number' || j.rev < st.rev) return 'server-rev';
      if (ed === true) return null;   /* ★r2 explicitDirty: 端末の未同期の部分（ターンが多い・内容が違う）は承知の上の削除（Owner 判断）。サーバーの行の確認（上）だけ */
      var rec = j.record, b = rec && rec.body;
      if (!rec || rec.deleted !== true || !b || !isArr(b.turns)) return null;   /* 本文を持たない墓標: serverTombstone を根拠に通す（GPT Q3） */
      var rv = readNormal(id, 'chr6_slot_' + id, 'normal'), lb = J(rv.v, null); rv = null;
      if (!lb || typeof lb !== 'object' || isArr(lb) || !isArr(lb.turns)) return 'local-body-unreadable';
      if (lb.turns.length > b.turns.length) return 'server-body-behind';
      try { for (var i = 0; i < lb.turns.length; i++) if (stable(lb.turns[i]) !== stable(b.turns[i])) return 'content-mismatch'; } catch (e) { return 'content-mismatch'; }
      lb = null;
      if (st.source !== 'dl2-delete') return null;                  /* FREE2c と同じ: 公式の削除シートの墓標だけ全体の hash も見る */
      var S = root.__v292DfixSTORE1b, sh = String(j.serverHash || '');
      if (!S || typeof S.free2Hash !== 'function' || !/^[0-9a-f]{64}$/.test(sh) || typeof rec.title !== 'string') return 'tomb-hash-unproven';
      var mem = !!(rec.sidecar && typeof rec.sidecar === 'object' && own(rec.sidecar, 'memoryV1'));
      return Promise.resolve(S.free2Hash(id, rec.title, mem ? { mem: true } : undefined)).then(function (x) {
        if (!x || !x.h) return 'tomb-hash-unproven';
        return x.h === sh ? null : 'tomb-hash-mismatch';
      }, function () { return 'tomb-hash-unproven'; });
    }, function () { return 'server-unreachable'; });
  }

  /* ---- 1 物語の全部の判定（dry-run と実行が同じ関数を通る）。inLock: その物語の Lock を exclusive で持っている（query を飛ばす）---- */
  function judgeFull(id, cx, ib, opt) {
    var lj = localJudge(id, cx);
    if (lj.why) return Promise.resolve(lj);
    var dw = idbWhy(id, ib); if (dw) { lj.why = dw; return Promise.resolve(lj); }
    var p = (opt && opt.inLock) ? Promise.resolve(false) : lockHeld(id);
    return p.then(function (h) {
      if (h !== false) { lj.why = (h === true) ? 'open-in-tab' : 'locks-unavailable'; return lj; }
      if (lj.kind === 'vault') return lj;                           /* Vault: 値を読まない・通信しない */
      return contentCheck(id, cx.rows[id].row, lj.kind, lj.explicitDirty || !!lj.edHold).then(function (cw) { if (cw) lj.why = cw; else if (lj.edHold) lj.why = lj.edHold; return lj; });   /* ★r2b: ほかを全部満たした後で、一覧に無い／一覧が壊れている */
    });
  }
  function prepare() {
    var gw0 = globalSync(); if (gw0) return Promise.resolve({ global: gw0 });
    var U = vu();
    var rd = (U && typeof U.ready === 'function') ? U.ready(8000) : Promise.resolve(true);
    return Promise.resolve(rd).then(function () { return who(); }).then(function (a0) {
      if (!a0) return { global: 'no-account' };
      var te = ownerTag(a0); if (!te) return { global: 'owner-tag-mismatch' };
      var cx = snapshot(a0, te); if (!cx.ok) return { global: cx.why };
      var ids = tombIds(cx), un = [];
      for (var i = 0; i < ids.length; i++) if (cx.keys['chr6_slot_' + ids[i]] === 1 && vaultKind(ids[i], cx.keys) === 'unknown') un.push(ids[i]);
      var w = (un.length && typeof U.wait === 'function') ? U.wait(un, 8000) : Promise.resolve(true);
      return Promise.resolve(w).then(function () { return idbDraftIds(); }).then(function (ib) { cx.ib = ib; return cx; });
    });
  }

  /* ---- 段 2 の数（名前と長さだけ）: その物語の __gen_ / chr6_bk_ / chr6_snap* / そのほかの family ---- */
  function bkPurpose(k) { var r = k.slice(8), p = r.indexOf('_'); var s = p > 0 ? r.slice(0, p) : r; return /^[a-z0-9]{1,24}$/i.test(s) ? s : 'other'; }
  function stage2(cx, ids, kinds) {
    var K = key1(), o = { normal: blank2(), vault: blank2() };
    function blank2() { return { gen: { keys: 0, chars: 0 }, snap: { keys: 0, chars: 0 }, bk: { keys: 0, chars: 0, byPurpose: {} }, side: { keys: 0, chars: 0 }, sync: { keys: 0 } }; }
    var want = {}; for (var i = 0; i < ids.length; i++) want[ids[i]] = 1;
    for (var j = 0; j < cx.keyArr.length; j++) {
      var k = cx.keyArr[j], s = K.storyOf(k), id = null, cls = null;
      if (s && want[s.id] === 1) {
        id = s.id;
        if (s.kind === 'body') continue;                              /* 段 1 の対象（別に数える） */
        if (s.kind === 'gen') cls = 'gen'; else if (s.kind === 'snapshot') cls = 'snap'; else if (s.kind === 'sync' || s.kind === 'rescue' || s.kind === 'vault') cls = 'sync'; else cls = 'side';
      } else if (k.indexOf('chr6_bk_') === 0) {
        for (var q = 0; q < ids.length; q++) if (K.mentions(k, ids[q])) { id = ids[q]; break; }
        if (!id) continue; cls = 'bk';
      } else continue;
      var kind = kinds[id] === 'normal' ? 'normal' : 'vault', t = o[kind][cls];
      t.keys++;
      if (cls === 'sync') continue;                                   /* 未送信の印は数だけ（長さも読まない） */
      var n = lenOnly(k, kind !== 'normal'); if (n > 0) t.chars += n;
      if (cls === 'bk') bump(t.byPurpose, bkPurpose(k));
    }
    return o;
  }

  /* ---- dry-run（読むだけ・消さない・書かない）---- */
  var last = { dry: null, run: null };
  function dryRun() {
    if (lsg(KILL) === '1') return Promise.resolve({ v: VER, code: 'off' });
    var t0 = Date.now(), rd0 = JSON.parse(JSON.stringify(RD));
    return prepare().then(function (cx) {
      var res = { v: VER, code: 'dry', at: t0, enabled: lsg(RUN_ON) === '1', global: null, edList: (function () { var e = edList(); return { n: e.n, bad: e.bad }; })(),
                  tombstones: { normal: 0, vault: 0, unknown: 0, passcode: 0 },
                  candidates: { normal: { n: 0, chars: 0, approvedTag: { n: 0, chars: 0 }, explicitDirty: { n: 0, chars: 0, ids: [] } }, vault: { n: 0, chars: 0, approvedTag: { n: 0, chars: 0 }, explicitDirty: { n: 0, chars: 0 } } },
                  held: { normal: { n: 0, chars: 0, byReason: {} }, vault: { n: 0, chars: 0, byReason: {} }, unknown: { n: 0, chars: 0, byReason: {} } },
                  noBody: { normal: 0, vault: 0, unknown: 0 }, stage2: null, reads: null, proof: null };
      if (cx.global) { res.code = 'global'; res.global = cx.global; res.reads = delta(rd0); res.proof = proofOf(res.reads); last.dry = res; return res; }
      var ids = tombIds(cx), kinds = {}, i = 0;
      function next() {
        if (i >= ids.length) return Promise.resolve();
        var id = ids[i++];
        return judgeFull(id, cx, cx.ib, null).then(function (j) {
          var kd = j.kind || vaultKind(id, cx.keys), cls = kd === 'vault' ? 'vault' : (kd === 'normal' ? 'normal' : 'unknown');
          kinds[id] = kd; bump(res.tombstones, kd === 'vault' || kd === 'normal' || kd === 'passcode' ? kd : 'unknown');
          if (!j.body) { res.noBody[cls]++; return next(); }
          var n = lenOnly('chr6_slot_' + id, cls !== 'normal');
          if (!j.why) { var cc = res.candidates[cls === 'unknown' ? 'vault' : cls]; cc.n++; cc.chars += n > 0 ? n : 0; if (j.approvedTag) { cc.approvedTag.n++; cc.approvedTag.chars += n > 0 ? n : 0; } if (j.explicitDirty) { cc.explicitDirty.n++; cc.explicitDirty.chars += n > 0 ? n : 0; if (cc.explicitDirty.ids) cc.explicitDirty.ids.push(id); } }
          else { var h = res.held[cls]; h.n++; h.chars += n > 0 ? n : 0; bump(h.byReason, j.why); }
          return next();
        });
      }
      return next().then(function () {
        try { res.stage2 = stage2(cx, ids, kinds); } catch (e) { res.stage2 = { failed: true }; }
        res.reads = delta(rd0); res.proof = proofOf(res.reads); res.ms = Date.now() - t0;
        last.dry = { at: res.at, code: res.code, candidates: res.candidates, heldN: res.held.normal.n + res.held.vault.n + res.held.unknown.n };
        return res;
      });
    }, function () { return { v: VER, code: 'threw' }; });
  }
  function delta(rd0) { var o = {}; for (var k in RD) if (own(RD, k)) o[k] = RD[k] - (rd0[k] || 0); return o; }
  function proofOf(r) {
    return { vaultValueReads: 0, vaultValueRefused: r.vaultValueRefused, vaultLengthReads: r.lenVault,
             note: 'Vault の物語の値は lenOnly() の .length 以外で読んでいない（readNormal は Vault を断る・getstory は Vault でない物語だけ）' };
  }

  /* ---- 実行: 1 回に 1 本だけ ---- */
  var ARM = null, runSeq = 0, busy = false;
  function runOne(opt) {
    opt = opt || {};
    if (lsg(KILL) === '1') return Promise.resolve({ v: VER, code: 'off' });
    if (lsg(RUN_ON) !== '1') return Promise.resolve({ v: VER, code: 'not-enabled' });
    if (busy) return Promise.resolve({ v: VER, code: 'busy' });
    busy = true;
    var out = { v: VER, code: null, kind: null, removed: 0, tried: 0, approvedTag: false, explicitDirty: false, at: Date.now() };
    function fin(c) { out.code = c; return out; }
    return prepare().then(function (cx) {
      if (cx.global) return fin(cx.global);
      var ids = opt.id != null ? [String(opt.id)] : tombIds(cx), i = 0, firstWhy = null;
      function next() {
        if (i >= ids.length) return fin(firstWhy && opt.id != null ? firstWhy : 'none');
        var id = ids[i++];
        return judgeFull(id, cx, cx.ib, null).then(function (j) {
          if (j.why) { if (!firstWhy) firstWhy = j.why; return next(); }
          out.tried++; out.kind = j.kind; out.approvedTag = !!j.approvedTag; out.explicitDirty = !!j.explicitDirty;
          return cleanOne(id, cx, j.kind, !!j.approvedTag, !!j.explicitDirty).then(function (c) { if (c === 'cleaned') out.removed = 1; return fin(c); });
        });
      }
      return next();
    }).then(function (x) { busy = false; last.run = { at: x.at, code: x.code, kind: x.kind, removed: x.removed, approvedTag: x.approvedTag, explicitDirty: x.explicitDirty }; return x; },
            function () { busy = false; return fin('threw'); });
  }
  function cleanOne(id, cx0, kind0, ap0, ed0) {
    var key = 'chr6_slot_' + id, a0 = cx0.a0;
    return lockHeld(id).then(function (h) {
      if (h !== false) return h === true ? 'open-in-tab' : 'locks-unavailable';
      return withLock(OPEN_LOCK + id, function () {
        return who().then(function (a1) {
          if (!a1 || a1 !== a0) return 'principal-changed';
          var g1 = globalSync(); if (g1) return g1;
          var te = ownerTag(a1); if (!te || te !== cx0.te) return 'owner-tag-mismatch';
          var cx1 = snapshot(a1, te); if (!cx1.ok) return cx1.why;
          return idbDraftIds().then(function (ib) {
            return judgeFull(id, cx1, ib, { inLock: true }).then(function (j) {
              if (ed0 && (j.why === 'not-in-ed-list' || j.why === 'ed-list-bad' || j.why === 'tomb-local-state')) return 'explicit-changed';   /* ★r2b: Lock の中で一覧から外れた */
              if (j.why) return j.why;
              if (j.kind !== kind0) return 'vault-state-changed';
              if (!!j.approvedTag !== ap0) return 'owner-changed';
              if (!!j.explicitDirty !== ed0) return 'explicit-changed';
              var mk1 = cx1.keys['v292Dfix402_f781g_' + id] === 1 ? readMeta('v292Dfix402_f781g_' + id) : null, row1 = cx1.rows[id].rowStr;
              return who().then(function (a2) {
                if (!a2 || a2 !== a0) return 'principal-changed';
                return withLock(MAT_LOCK, function () {
                  /* ここから同期だけ（await なし） */
                  var g2 = globalSync(); if (g2) return g2;
                  var cx2 = snapshot(a2, te); if (!cx2.ok) return cx2.why;
                  var l2 = localJudge(id, cx2);
                  if (ed0 && (l2.why === 'tomb-local-state' || (!l2.why && !l2.explicitDirty))) return 'explicit-changed';
                  if (l2.why) return l2.why;
                  if (l2.edHold) return ed0 ? 'explicit-changed' : l2.edHold;
                  if (l2.kind !== kind0) return 'vault-state-changed';
                  if (!!l2.approvedTag !== ap0) return 'owner-changed';
                  if (!!l2.explicitDirty !== ed0) return 'explicit-changed';
                  if (cx2.rows[id].rowStr !== row1) return 'meta-changed';
                  var mk2 = cx2.keys['v292Dfix402_f781g_' + id] === 1 ? readMeta('v292Dfix402_f781g_' + id) : null;
                  if (mk2 !== mk1) return 'marker-changed';
                  var G = gw(); if (!G) return 'gateway-unavailable';
                  var runId = 'dc1-' + Date.now() + '-' + (++runSeq);
                  ARM = { key: key, storyId: id, runId: runId, intent: INTENT };
                  var r = null;
                  try { r = G.deleteExact({ key: key, slotId: id, intent: INTENT, planId: runId, path: 'DELCLEAN1' }); } catch (eG) { r = null; }
                  finally { ARM = null; }
                  if (!r || r.deleted !== true) return 'gate-refused:' + String(r && r.code || 'none');
                  if (r.ok !== true) return 'gate-postcheck:' + String(r.code);
                  return 'cleaned';
                }).then(function (m) {
                  if (!m || m.granted !== true) return m && m.api === false ? 'locks-unavailable' : 'mat-lock-busy';
                  if (m.threw) return 'threw';
                  return m.value;
                });
              });
            });
          });
        });
      }).then(function (x) {
        if (!x || x.granted !== true) return x && x.api === false ? 'locks-unavailable' : 'open-in-tab';   /* 取れない＝誰かが開いている */
        if (x.threw) return 'threw';
        return x.value;
      });
    });
  }

  /* =====================================================================
   * ★r3（GPT #FUN1-40 Q2-a GO_WITH_FIXES・設計＋ローカル実装＋合成 QA まで。実削除は HOLD）
   * 削除済み（この端末の DL2 シートでの明示的な削除）の物語に残った「残り」を、1 物語ずつ・段ごとに片づける:
   *   段 body   本文 chr6_slot_<id>                       fix660 'deleted-body-clean'（名前だけ）
   *   段 drafts fix781 の Recovery Draft（IndexedDB）     キー名 <id>_<世代>_<作った時刻> に完全一致し、時刻 ≤ 墓標の時刻 のものだけ delete(key)（値は読まない）
   *   段 jr     送信の記録 v292Dfix402_f697p_<id>        fix660 'deleted-residue-clean'（名前だけ）
   *   段 mk     同期の印   v292Dfix402_f781g_<id>        fix660 'deleted-residue-clean'（最後: 判定の証拠なので）
   *   残すもの: 墓標の行・所有者の記録（iso2）・時刻の分からない下書き（形の違うキー・SAVEQ1 の saveq1_<id>_…）。
   * 一覧: 専用の localStorage v292DfixDELCLEAN1RDIds（id の JSON 配列・最大 50）。ED の一覧（本文の未同期分）とは承認の範囲が違う
   *   （下書き＝未送信の本文の写し・送信の記録・同期の印まで消す）ので分ける。片方の承認がもう片方へ広がらない・別々に消せる。
   *   鍵なし・空 → 何もしない（'rd-list-empty'）。形が違う → 'rd-list-bad'。載っていない → 'not-in-rd-list'。
   * 証拠の凍結（KEY FIX 1）: 最初に（Lock の中で）判定し、墓標の行・本文・f697p・f781g の指紋と、消す下書きのキー名の一覧を
   *   進み具合の記録 v292DfixDELCLEAN1R3Run = { v, id, runId, at, ev, stage, done } に書いてから、段ごとに
   *   「記録を書く（stage=その段）→ 消す → 記録を書く（done に足す）」。途中で止まった後の実行は、記録と凍結した証拠だけで判断する:
   *     済んだ段のもの   → 無いこと（在れば 'evidence-reappeared'）
   *     途中だった段     → 凍結したものと同じか、無いか（下書きは凍結した一覧の部分集合）。それ以外は 'evidence-changed'
   *     まだの段         → 凍結したものと 1 文字も同じ（無い → 'evidence-missing'。「証拠が無い」を許可にしない）
   *   墓標・所有者・一覧・Vault・痕跡（f911 / rescue / dl2conflict / fix750 / 計画 / 送信中）は毎回（各段の直前にも）確かめ直す。
   *   ★r3b（GPT #FUN1-41 2）: サーバーの行（getstory: 200・同じ id・deleted===true・authority・locked でない・rev ≥ 墓標の rev）も、Lock の中で
   *   最初に 1 回と、各段の直前に毎回確かめ直す。失敗・通信エラー（'server-404' / 'server-http-<n>' / 'server-unreachable' / 'server-live' / 'server-rev' ほか）
   *   → その段に入らずに止める。進み具合の記録は残すので、次の実行がその段から続ける。
   *   ★r3b（GPT #FUN1-41 1）: IndexedDB を確かめられない（無い・databases が無い・開けない・時間切れ・トランザクションの失敗）は「下書きが無い」ではない。
   *   'idb-unavailable' / 'idb-open-error' / 'idb-timeout' / 'idb-tx-error' で残す（r1 / r2 の本文の片づけも同じ。以前の 'draft-unknown' を分けた）。記録の id 以外の物語には何もしない（別の id の記録が途中なら 'resume-other'）。
   * kill: localStorage v292DfixDELCLEAN1R3Off='1'（r3 だけ）。全体の kill と RunOn の鍵も必要。QA: v292DfixDELCLEAN1R3QaStop で段の前後に止める。
   * ===================================================================== */
  var R3_OFF = 'v292DfixDELCLEAN1R3Off', RD_IDS = 'v292DfixDELCLEAN1RDIds', R3_REC = 'v292DfixDELCLEAN1R3Run', R3_QA = 'v292DfixDELCLEAN1R3QaStop', DR_INTENT = 'deleted-residue-clean';
  var R3_STAGES = ['body', 'drafts', 'jr', 'mk'];
  var R3_LOCAL = { DIRTY_INTENT: 1, DIRTY_LOCAL: 1, DIVERGED: 1, IN_FLIGHT: 1 };   /* 削除の時の印の状態（null も可）。BOOTSTRAP_HOLD / 読めない は残す */
  var JR_STATES = { PREPARED_LOCAL: 1, ARMED_CAS: 1, HOLD_PARITY: 1, HOLD_CONFLICT: 1 };
  function r3On() { return lsg(R3_OFF) !== '1'; }
  function rdList() {
    var raw = rawGet(RD_IDS); RD.metaReads++;
    if (raw == null) return { ids: {}, n: 0, bad: false, list: [] };
    var a = J(raw, undefined);
    if (!isArr(a) || a.length > ED_MAX) return { ids: {}, n: 0, bad: true, list: [] };
    var ids = {}, list = [];
    for (var i = 0; i < a.length; i++) { if (typeof a[i] !== 'string' || !ED_ID_RE.test(a[i])) return { ids: {}, n: 0, bad: true, list: [] }; if (ids[a[i]] !== 1) { ids[a[i]] = 1; list.push(a[i]); } }
    list.sort(); return { ids: ids, n: list.length, bad: false, list: list };
  }
  function fpv(v) { return v == null ? null : (String(v).length + ':' + h53(String(v))); }
  function recRead() { var raw = rawGet(R3_REC); if (raw == null) return { rec: null }; var o = J(raw, null);
    if (!o || typeof o !== 'object' || o.v !== 1 || typeof o.id !== 'string' || !ED_ID_RE.test(o.id) || !o.ev || !isArr(o.done)) return { bad: true }; return { rec: o }; }
  function recWrite(o) { try { var G = gw(), n = G && G._native ? G._native() : null, str = JSON.stringify(o);
    if (n && typeof n.set === 'function') n.set.call(root.localStorage, R3_REC, str); else root.localStorage.setItem(R3_REC, str);
    return rawGet(R3_REC) === str; } catch (e) { return false; } }
  function qaStop(tag) { return lsg(R3_QA) === tag; }
  /* IndexedDB の下書きのキーだけ（値は読まない） */
  function idbKeys() {
    return new Promise(function (res) {
      var done = false, fin = function (x) { if (!done) { done = true; res(x); } };
      try {
        var I = null; try { I = root.indexedDB; } catch (eI) { I = null; }
        if (!I || typeof I.open !== 'function' || typeof I.databases !== 'function') return fin({ ok: false, why: 'idb-unavailable' });   /* ★r3b: 確かめられない ≠ 無い */
        setTimeout(function () { fin({ ok: false, why: 'idb-timeout' }); }, IDB_MS);
        I.databases().then(function (dbs) {
          var has = false; for (var i = 0; i < (dbs || []).length; i++) if (dbs[i] && dbs[i].name === IDB_DB) has = true;
          if (!has) return fin({ ok: true, keys: [] });
          var rq = I.open(IDB_DB);
          rq.onupgradeneeded = function () { try { rq.transaction.abort(); } catch (e) {} fin({ ok: false, why: 'idb-open-error' }); };
          rq.onerror = function () { fin({ ok: false, why: 'idb-open-error' }); }; rq.onblocked = function () { fin({ ok: false, why: 'idb-open-error' }); };
          rq.onsuccess = function () { var db = rq.result;
            try { if (!db.objectStoreNames.contains(IDB_STORE)) { db.close(); return fin({ ok: true, keys: [] }); }
              var g = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).getAllKeys(); RD.idbKeyLists++;
              g.onsuccess = function () { var ks = (g.result || []).map(String); try { db.close(); } catch (e) {} fin({ ok: true, keys: ks }); };
              g.onerror = function () { try { db.close(); } catch (e) {} fin({ ok: false, why: 'idb-tx-error' }); };
            } catch (e) { try { db.close(); } catch (e2) {} fin({ ok: false, why: 'idb-tx-error' }); } };
        }, function () { fin({ ok: false, why: 'idb-unavailable' }); });
      } catch (e) { fin({ ok: false, why: 'idb-unavailable' }); }
    });
  }
  /* 決まったキーだけ delete(key)（1 キー 1 回）→ 読み直して消えたこと・ほかのキーの数が変わっていないことを確かめる */
  function idbDelete(keys) {
    return idbKeys().then(function (b) {
      if (!b.ok) return { ok: false, why: b.why || 'idb-unavailable' };
      var have = {}, i; for (i = 0; i < b.keys.length; i++) have[b.keys[i]] = 1;
      var del = keys.filter(function (k) { return have[k] === 1; });
      if (!del.length) return { ok: true, deleted: 0 };
      return new Promise(function (res) {
        try { var rq = root.indexedDB.open(IDB_DB);
          rq.onupgradeneeded = function () { try { rq.transaction.abort(); } catch (e) {} res({ ok: false, why: 'idb-open-error' }); };
          rq.onerror = function () { res({ ok: false, why: 'idb-open-error' }); }; rq.onblocked = function () { res({ ok: false, why: 'idb-open-error' }); };
          setTimeout(function () { res({ ok: false, why: 'idb-timeout' }); }, IDB_MS);   /* 2 回目の res は無視される */
          rq.onsuccess = function () { var db = rq.result;
            try { var tx = db.transaction(IDB_STORE, 'readwrite'), os = tx.objectStore(IDB_STORE);
              for (var j = 0; j < del.length; j++) os['delete'](del[j]);
              tx.oncomplete = function () { try { db.close(); } catch (e) {} res({ ok: true, deleted: del.length }); };
              tx.onerror = tx.onabort = function () { try { db.close(); } catch (e) {} res({ ok: false, why: 'idb-tx-error' }); };
            } catch (e) { try { db.close(); } catch (e2) {} res({ ok: false, why: 'idb-tx-error' }); } };
        } catch (e) { res({ ok: false, why: 'idb-unavailable' }); }
      }).then(function (r) {
        if (!r.ok) return r;
        return idbKeys().then(function (a) {
          if (!a.ok) return { ok: false, why: a.why || 'idb-unavailable' };
          var left = 0, set = {}; for (var x = 0; x < a.keys.length; x++) set[a.keys[x]] = 1;
          for (var y = 0; y < del.length; y++) if (set[del[y]] === 1) left++;
          if (left) return { ok: false, why: 'idb-not-deleted' };
          if (a.keys.length !== b.keys.length - del.length) return { ok: false, why: 'idb-other-keys-changed', deleted: r.deleted };
          return r;
        });
      });
    });
  }
  /* その物語の下書きのキーを分ける（名前だけ） */
  function draftSplit(id, keys, tombAt) {
    var o = { clear: [], after: [], unclear: 0, saveq1: 0 }, re = new RegExp('^' + id + '_(\\d{1,9})_(\\d{10,16})$');
    for (var i = 0; i < keys.length; i++) { var k = keys[i];
      if (k.indexOf('saveq1_' + id + '_') === 0) { o.saveq1++; continue; }
      if (k.indexOf(id + '_') !== 0) continue;
      var m = re.exec(k); if (!m) { o.unclear++; continue; }
      var at = +m[2]; if (!(at > 0) || at > tombAt) o.after.push(k); else o.clear.push(k); }
    o.clear.sort(); return o;
  }
  /* 墓標（r3 の範囲）: 正規の確定削除の形・source dl2-delete・削除の時の印が null か R3_LOCAL */
  function r3Tomb(id, row, now) {
    var T = root.__v292Dfix579, v = null;
    try { v = T.validate({ id: row.id, deleted: row.deleted, deleteOpId: row.deleteOpId, lifecycleVersion: row.lifecycleVersion }); } catch (e) { v = null; }
    if (!v || v.ok !== true) return 'tomb-invalid';
    var st = row.serverTombstone; if (st == null) return 'no-server-tombstone';
    if (typeof st !== 'object' || isArr(st) || typeof st.rev !== 'number' || !isFinite(st.rev) || Math.floor(st.rev) !== st.rev || st.rev < 1 ||
        (st.authority !== 'shadow' && st.authority !== 'canonical') || typeof st.at !== 'number' || !(st.at > 0) || st.at > now + FUTURE_SKEW_MS ||
        typeof st.bodyPreserved !== 'boolean' || row.deletedAt !== st.at) return 'tomb-not-regular';
    if (st.source !== 'dl2-delete' || String(row.deleteOpId) !== 'dl2_' + id + '_' + st.at) return 'not-explicit-delete';
    if (st.localState != null && !(typeof st.localState === 'string' && R3_LOCAL[st.localState] === 1)) return 'tomb-local-state';
    return null;
  }
  /* その時点の判定と証拠（同期。ib = idbKeys の答え）。{ why } か { why:null, ev } */
  function r3Judge(id, cx, ib) {
    id = String(id);
    if (!ID_RE.test(id)) return { why: 'id-shape' };
    if (PROTECT[id] === 1) return { why: 'protected' };
    var rl = cx.rd; if (rl.bad) return { why: 'rd-list-bad' }; if (rl.ids[id] !== 1) return { why: rl.n ? 'not-in-rd-list' : 'rd-list-empty' };
    var r = cx.rows[id]; if (!r || !r.tomb) return { why: 'no-tombstone' }; if (r.live) return { why: 'live-row' }; if (r.tomb !== 1) return { why: 'dup-tombstone' };
    var kind = vaultKind(id, cx.keys);
    if (kind !== 'normal') return { why: kind === 'vault' ? 'vault' : (kind === 'passcode' ? 'passcode' : 'vault-state-unknown') };   /* Vault は r3 で触らない */
    var row = r.row, tw = r3Tomb(id, row, cx.now); if (tw) return { why: tw };
    var st = row.serverTombstone;
    if (cx.stampsBad) return { why: 'owner-record-unreadable' };
    var sp = cx.stamps.s[id]; if (!sp || typeof sp !== 'object') return { why: 'owner-unknown' };
    if (!(sp.c === cx.te && (sp.w == null || sp.w === cx.te))) return { why: 'owner-mismatch' };
    var bk = 'chr6_slot_' + id, mkK = 'v292Dfix402_f781g_' + id, jrK = 'v292Dfix402_f697p_' + id;
    var body = cx.keys[bk] === 1 ? rawGet(bk) : null;            /* Vault でない物語の本文（指紋だけを残す） */
    if (body != null && st.bodyPreserved !== true) return { why: 'body-after-tomb' };
    var mkRaw = cx.keys[mkK] === 1 ? readMeta(mkK) : null, jrRaw = cx.keys[jrK] === 1 ? readMeta(jrK) : null;
    if (!ib || ib.ok !== true) return { why: (ib && ib.why) || 'idb-unavailable' };   /* ★r3b */
    var ds = draftSplit(id, ib.keys, st.at);
    if (body == null && mkRaw == null && jrRaw == null && !ds.clear.length && !ds.after.length) return { why: 'nothing-left' };   /* 片づけ済み（残すと決めた形の分からない下書きだけ）。HOLD ではない */
    if (mkRaw != null) {
      var mo = J(mkRaw, null);
      if (!mo || typeof mo !== 'object' || isArr(mo) || mo.v !== 1 || typeof mo.state !== 'string') return { why: 'marker-unknown' };
      if (String(mo.storyId) !== id) return { why: 'marker-id-mismatch' };
      if (typeof mo.updatedAt !== 'number' || !isFinite(mo.updatedAt)) return { why: 'marker-unknown' };
      if (mo.updatedAt > st.at) return { why: 'marker-after-tomb' };
      if (mo.inFlightSave && !(typeof mo.inFlightSave.startedAt === 'number' && mo.inFlightSave.startedAt <= st.at)) return { why: 'in-flight-after-tomb' };
      var want = (st.localState == null || st.localState === 'IN_FLIGHT') ? 'CLEAN' : st.localState;
      if (mo.state !== want) return { why: 'unsynced' };
    } else if (st.localState != null) return { why: 'marker-missing' };
    if (jrRaw != null) {
      var jo = J(jrRaw, null);
      if (!jo || typeof jo !== 'object' || isArr(jo) || String(jo.storyId) !== id) return { why: 'journal-not-this-story' };
      if (!(jo.cleared === true || JR_STATES[String(jo.state)] === 1)) return { why: 'journal-unknown' };
      if (typeof jo.updatedAt !== 'number' || !isFinite(jo.updatedAt)) return { why: 'journal-time-unclear' };
      if (jo.updatedAt > st.at) return { why: 'journal-after-tomb' };
    }
    if (ds.after.length) return { why: 'draft-after-tomb' };
    if (cx.keys['v292Dfix402_f911_' + id] === 1) return { why: 'stash' };
    if (cx.keys['v292Dfix945_rescue_' + id] === 1) return { why: 'rescue' };
    if (cx.confBad) return { why: 'conflict-unreadable' }; if (cx.conf && own(cx.conf, id)) return { why: 'conflict' };
    if (cx.matBad) return { why: 'mat-journal-unreadable' }; if (cx.mat && (String(cx.mat.storyId) === id || String(cx.mat.slotId) === id)) return { why: 'mat-journal' };
    if (cx.pendBad) return { why: 'pending-unreadable' };
    if (cx.pend) for (var p = 0; p < cx.pend.length; p++) { var q = cx.pend[p]; if (String(q.slotId) !== id && String(q.storyId || '') !== id) continue;
      if (!(q.sdTerminal === true && (q.sdResolution === 'SERVER_TOMBSTONED_BY_DL2' || q.sdResolution === 'SERVER_TOMBSTONED_BY_LDR'))) return { why: 'delete-plan-open' }; }
    var lo = row.lastOpenedAt ? Date.parse(row.lastOpenedAt) : 0; if (lo && cx.now - lo < RECENT_OPEN_MS && cx.now >= lo) return { why: 'recently-opened' };
    try { var W = root.__v292Dfix697, s = (W && typeof W.status === 'function') ? W.status() : null; if (s && s.storyId != null && String(s.storyId) === id && s.inFlight) return { why: 'in-flight' }; } catch (e) { return { why: 'in-flight' }; }
    /* r3 は「残り」がある物語だけ（削除の時に未同期・送信の記録・送信中・下書きのどれか）。CLEAN で残りの無い物語（hash 不一致など）は r1 / r2 の規則のまま */
    var inflight = false; try { inflight = mkRaw != null && !!J(mkRaw, {}).inFlightSave; } catch (eI) { inflight = false; }
    if (!(st.localState != null || jrRaw != null || ds.clear.length || inflight)) return { why: 'not-residue' };
    var ev = { tag: cx.te, tomb: { rowH: h53(r.rowStr), rev: st.rev, at: st.at, deletedAt: row.deletedAt, opId: String(row.deleteOpId) },
               body: fpv(body), bodyLen: body == null ? 0 : body.length, jr: fpv(jrRaw), mk: fpv(mkRaw), drafts: ds.clear, kept: { unclear: ds.unclear, saveq1: ds.saveq1 } };
    body = null; mkRaw = null; jrRaw = null;
    return { why: null, ev: ev };
  }
  function r3Stages(ev) { var s = []; if (ev.body) s.push('body'); if (ev.drafts.length) s.push('drafts'); if (ev.jr) s.push('jr'); if (ev.mk) s.push('mk'); return s; }
  /* 途中から（記録あり）: 凍結した証拠と、いまの端末の状態を段ごとに突き合わせる。null = 続けてよい */
  function r3Resume(id, cx, ib, rec) {
    var ev = rec.ev, r = cx.rows[id];
    if (!r || r.tomb !== 1 || r.live || h53(r.rowStr) !== ev.tomb.rowH) return 'tomb-changed';
    var st = r.row.serverTombstone; if (!st || st.rev !== ev.tomb.rev || st.at !== ev.tomb.at || r.row.deletedAt !== ev.tomb.deletedAt) return 'tomb-changed';
    if (cx.te !== ev.tag) return 'owner-changed';
    var sp = cx.stamps && cx.stamps.s ? cx.stamps.s[id] : null; if (!sp || !(sp.c === cx.te && (sp.w == null || sp.w === cx.te))) return 'owner-changed';
    if (!ib || ib.ok !== true) return (ib && ib.why) || 'idb-unavailable';   /* ★r3b */
    var now = {
      body: cx.keys['chr6_slot_' + id] === 1 ? fpv(rawGet('chr6_slot_' + id)) : null,
      jr: cx.keys['v292Dfix402_f697p_' + id] === 1 ? fpv(readMeta('v292Dfix402_f697p_' + id)) : null,
      mk: cx.keys['v292Dfix402_f781g_' + id] === 1 ? fpv(readMeta('v292Dfix402_f781g_' + id)) : null };
    var ds = draftSplit(id, ib.keys, ev.tomb.at), frozen = {}, i; for (i = 0; i < ev.drafts.length; i++) frozen[ev.drafts[i]] = 1;
    if (ds.after.length) return 'draft-after-tomb';
    for (i = 0; i < ds.clear.length; i++) if (frozen[ds.clear[i]] !== 1) return 'draft-new';
    var done = {}; for (i = 0; i < rec.done.length; i++) done[rec.done[i]] = 1;
    var stages = ['body', 'jr', 'mk'];
    for (i = 0; i < stages.length; i++) { var s = stages[i], fz = ev[s], cur = now[s];
      if (fz == null) { if (cur != null) return 'evidence-appeared'; continue; }
      if (done[s] === 1) { if (cur != null) return 'evidence-reappeared'; continue; }
      if (rec.stage === s) { if (cur != null && cur !== fz) return 'evidence-changed'; continue; }
      if (cur !== fz) return cur == null ? 'evidence-missing' : 'evidence-changed'; }
    var present = {}; for (i = 0; i < ds.clear.length; i++) present[ds.clear[i]] = 1;
    if (done.drafts === 1) { if (ds.clear.length) return 'evidence-reappeared'; }
    else if (rec.stage !== 'drafts') { for (i = 0; i < ev.drafts.length; i++) if (present[ev.drafts[i]] !== 1) return 'evidence-missing'; }
    /* 痕跡・一覧・Vault・最近開いた・送信中は、凍結の時と同じ規則でもう一度（印・記録・本文・下書きの判定は上の突き合わせで済み） */
    var rl = cx.rd; if (rl.bad) return 'rd-list-bad'; if (rl.ids[id] !== 1) return 'not-in-rd-list';
    if (vaultKind(id, cx.keys) !== 'normal') return 'vault-state-changed';
    if (cx.keys['v292Dfix402_f911_' + id] === 1) return 'stash';
    if (cx.keys['v292Dfix945_rescue_' + id] === 1) return 'rescue';
    if (cx.confBad || (cx.conf && own(cx.conf, id))) return 'conflict';
    if (cx.matBad || (cx.mat && (String(cx.mat.storyId) === id || String(cx.mat.slotId) === id))) return 'mat-journal';
    if (cx.pendBad) return 'pending-unreadable';
    if (cx.pend) for (var p = 0; p < cx.pend.length; p++) { var q = cx.pend[p]; if (String(q.slotId) !== id && String(q.storyId || '') !== id) continue;
      if (!(q.sdTerminal === true && (q.sdResolution === 'SERVER_TOMBSTONED_BY_DL2' || q.sdResolution === 'SERVER_TOMBSTONED_BY_LDR'))) return 'delete-plan-open'; }
    try { var W = root.__v292Dfix697, s2 = (W && typeof W.status === 'function') ? W.status() : null; if (s2 && s2.storyId != null && String(s2.storyId) === id && s2.inFlight) return 'in-flight'; } catch (e) { return 'in-flight'; }
    return null;
  }
  function r3Server(id, rev) {
    return getStory(id).then(function (r) {
      if (!r || typeof r !== 'object') return 'server-unreachable';
      if (r.status !== 200) return r.status === 404 ? 'server-404' : 'server-http-' + (+r.status || 0);
      var j = r.j || {};
      if (j.ok !== true) return 'server-not-ok'; if (j.id != null && String(j.id) !== id) return 'server-id-mismatch';
      if (j.locked) return 'server-locked'; if (j.deleted !== true) return 'server-live';
      if (j.authority !== 'shadow' && j.authority !== 'canonical') return 'server-authority';
      if (typeof j.rev !== 'number' || j.rev < rev) return 'server-rev';
      return null;
    }, function () { return 'server-unreachable'; });
  }
  function r3Prepare() {
    if (lsg(KILL) === '1' || !r3On()) return Promise.resolve({ global: 'off' });
    return prepare().then(function (cx) { if (cx.global) return cx; cx.rd = rdList();
      return idbKeys().then(function (ib) { cx.ibk = ib; return cx; }); });
  }
  function snapR3(a, te) { var c = snapshot(a, te); c.rd = rdList(); return c; }
  /* dry-run（読むだけ）: 一覧の物語ごとにキーの種類の数・判定・途中の記録。ほかの削除済みの物語の残りは数だけ */
  function r3DryRun() {
    if (lsg(KILL) === '1' || !r3On()) return Promise.resolve({ v: VER, code: 'off' });
    return r3Prepare().then(function (cx) {
      var out = { v: VER, code: 'dry', rdList: null, record: null, stories: [], unlisted: { stories: 0, f697p: 0, f781g: 0, drafts: 0 }, global: cx.global || null };
      if (cx.global) return out;
      out.rdList = { n: cx.rd.n, bad: cx.rd.bad };
      var rr = recRead(); out.record = rr.bad ? { bad: true } : (rr.rec ? { id: rr.rec.id, stage: rr.rec.stage, done: rr.rec.done } : null);
      var ib = cx.ibk, tids = tombIds(cx);
      tids.forEach(function (id) { if (cx.rd.ids[id] === 1) return; var n1 = cx.keys['v292Dfix402_f697p_' + id] === 1, n2 = cx.keys['v292Dfix402_f781g_' + id] === 1,
        n3 = ib && ib.ok ? ib.keys.filter(function (k) { return k.indexOf(id + '_') === 0; }).length : 0;
        if (n1 || n2 || n3) { out.unlisted.stories++; out.unlisted.f697p += n1 ? 1 : 0; out.unlisted.f781g += n2 ? 1 : 0; out.unlisted.drafts += n3; } });
      var ids = cx.rd.list.slice(), i = 0;
      function next() {
        if (i >= ids.length) return Promise.resolve(out);
        var id = ids[i++], r = cx.rows[id], tAt = r && r.row && r.row.serverTombstone && typeof r.row.serverTombstone.at === 'number' ? r.row.serverTombstone.at : 0;
        var ds = draftSplit(id, (ib && ib.ok) ? ib.keys : [], tAt || 0);
        var e = { id: id, kinds: { body: cx.keys['chr6_slot_' + id] === 1 ? 1 : 0, drafts: ds.clear.length, draftsAfterTomb: ds.after.length, draftsUnclear: ds.unclear, saveq1: ds.saveq1,
                  f697p: cx.keys['v292Dfix402_f697p_' + id] === 1 ? 1 : 0, f781g: cx.keys['v292Dfix402_f781g_' + id] === 1 ? 1 : 0 }, verdict: null, stages: null };
        if (rr.rec && rr.rec.id === id && rr.rec.stage !== 'done') { e.verdict = 'resume:' + rr.rec.stage; out.stories.push(e); return next(); }
        var j = r3Judge(id, cx, ib);
        if (j.why) { e.verdict = j.why; out.stories.push(e); return next(); }
        e.stages = r3Stages(j.ev); if (!e.stages.length) { e.verdict = 'nothing-left'; out.stories.push(e); return next(); }
        return lockHeld(id).then(function (h) { if (h !== false) { e.verdict = h === true ? 'open-in-tab' : 'locks-unavailable'; out.stories.push(e); return next(); }
          return r3Server(id, j.ev.tomb.rev).then(function (sw) { e.verdict = sw || 'candidate'; out.stories.push(e); return next(); }); });
      }
      return next();
    }, function () { return { v: VER, code: 'threw' }; });
  }
  /* 実行: 1 回に 1 物語。途中の記録があればその物語だけを続ける */
  function r3RunOne(opt) {
    opt = opt || {};
    if (lsg(KILL) === '1' || !r3On()) return Promise.resolve({ v: VER, code: 'off' });
    if (lsg(RUN_ON) !== '1') return Promise.resolve({ v: VER, code: 'not-enabled' });
    if (busy) return Promise.resolve({ v: VER, code: 'busy' });
    busy = true;
    var out = { v: VER, code: null, id: null, stages: [], removed: { body: 0, drafts: 0, jr: 0, mk: 0 }, resumed: false, at: Date.now() };
    function fin(c) { out.code = c; return out; }
    return r3Prepare().then(function (cx) {
      if (cx.global) return fin(cx.global);
      var rr = recRead(); if (rr.bad) return fin('record-unreadable');
      var pending = rr.rec && rr.rec.stage !== 'done' ? rr.rec : null;
      if (pending && opt.id != null && String(opt.id) !== pending.id) return fin('resume-other');
      var ids = pending ? [pending.id] : (opt.id != null ? [String(opt.id)] : cx.rd.list.slice()), i = 0, first = null;
      if (!pending && cx.rd.bad) return fin('rd-list-bad');
      if (!pending && !cx.rd.n) return fin('rd-list-empty');
      function next() {
        if (i >= ids.length) return fin(first && opt.id != null ? first : 'none');
        var id = ids[i++];
        if (!pending) { var j = r3Judge(id, cx, cx.ibk); if (j.why) { if (!first) first = j.why; return next(); } if (!r3Stages(j.ev).length) { if (!first) first = 'nothing-left'; return next(); } }
        out.id = id; out.resumed = !!pending;
        return r3Clean(id, cx, pending, out).then(fin);
      }
      return next();
    }).then(function (x) { busy = false; last.r3 = { at: x.at, code: x.code, resumed: x.resumed, removed: x.removed }; return x; },
            function () { busy = false; return fin('threw'); });
  }
  function r3Clean(id, cx0, pending, out) {
    var a0 = cx0.a0;
    return lockHeld(id).then(function (h) {
      if (h !== false) return h === true ? 'open-in-tab' : 'locks-unavailable';
      return withLock(OPEN_LOCK + id, function () {
        return withLock(MAT_LOCK, function () {                    /* 2 つの Lock を最後まで持つ（段のあいだも） */
          return who().then(function (a1) {
            if (!a1 || a1 !== a0) return 'principal-changed';
            var g1 = globalSync(); if (g1) return g1;
            var te = ownerTag(a1); if (!te || te !== cx0.te) return 'owner-tag-mismatch';
            return idbKeys().then(function (ib) {
              var cx = snapR3(a1, te); if (!cx.ok) return cx.why;
              var rec = null;
              if (pending) { var w0 = r3Resume(id, cx, ib, pending); if (w0) return w0; rec = pending; }
              else { var j = r3Judge(id, cx, ib); if (j.why) return j.why;
                rec = { v: 1, id: id, runId: 'r3-' + Date.now() + '-' + (++runSeq), at: Date.now(), ev: j.ev, stage: null, done: [] }; }
              return r3Server(id, rec.ev.tomb.rev).then(function (sw) {
                if (sw) return sw;
                return who().then(function (a2) {
                  if (!a2 || a2 !== a0) return 'principal-changed';
                  var stages = r3Stages(rec.ev).filter(function (s) { return rec.done.indexOf(s) < 0; }), k = 0;
                  if (!pending) { rec.stage = stages.length ? stages[0] : 'done'; if (!recWrite(rec)) return 'record-write-failed'; }   /* 凍結した証拠を先に書く */
                  function step() {
                    if (k >= stages.length) { rec.stage = 'done'; if (!recWrite(rec)) return Promise.resolve('record-write-failed'); return Promise.resolve('cleaned'); }
                    var s = stages[k++];
                    return idbKeys().then(function (ib2) {
                      var cx2 = snapR3(a2, te); if (!cx2.ok) return cx2.why;
                      if (globalSync()) return globalSync();
                      var wR = r3Resume(id, cx2, ib2, rec); if (wR) return wR;      /* 各段の直前: 凍結した証拠＋記録だけで確かめ直す */
                      return r3Server(id, rec.ev.tomb.rev).then(function (sw2) {      /* ★r3b（GPT #FUN1-41 2）: 各段の直前にサーバーの行も確かめ直す（失敗・通信エラー → 止める・記録は残す＝再開できる） */
                      if (sw2) return sw2;
                      var g3 = globalSync(); if (g3) return g3;
                      rec.stage = s; if (!recWrite(rec)) return 'record-write-failed';
                      if (qaStop('before:' + s)) return 'qa-stop';
                      return r3Do(id, s, rec, out).then(function (dw) {
                        if (dw) return dw;
                        rec.done.push(s); out.stages.push(s); if (!recWrite(rec)) return 'record-write-failed';
                        if (qaStop('after:' + s)) return 'qa-stop';
                        return step();
                      });
                      });
                    });
                  }
                  return step();
                });
              });
            });
          });
        }).then(function (m) { if (!m || m.granted !== true) return m && m.api === false ? 'locks-unavailable' : 'mat-lock-busy'; if (m.threw) return 'threw'; return m.value; });
      }).then(function (x) { if (!x || x.granted !== true) return x && x.api === false ? 'locks-unavailable' : 'open-in-tab'; if (x.threw) return 'threw'; return x.value; });
    });
  }
  function r3Do(id, s, rec, out) {
    var G = gw(); if (!G) return Promise.resolve('gateway-unavailable');
    if (s === 'drafts') {
      var keys = rec.ev.drafts.slice();
      if (qaStop('mid:drafts')) keys = keys.slice(0, 1);          /* QA: 途中で止まった（1 本だけ消えた）状態を作る */
      return idbDelete(keys).then(function (r) { if (!r.ok) return r.why || 'idb-tx-error'; out.removed.drafts += r.deleted || 0; return qaStop('mid:drafts') ? 'qa-stop' : null; });
    }
    var key = s === 'body' ? 'chr6_slot_' + id : (s === 'jr' ? 'v292Dfix402_f697p_' : 'v292Dfix402_f781g_') + id, intent = s === 'body' ? INTENT : DR_INTENT;
    if (!keyList().some(function (k) { return k === key; })) return Promise.resolve(null);   /* 途中だった段で、もう消えていた（凍結した証拠と突き合わせ済み） */
    var runId = rec.runId + '-' + s, r = null;
    ARM = { key: key, storyId: id, runId: runId, intent: intent };
    try { r = G.deleteExact({ key: key, slotId: id, intent: intent, planId: runId, path: 'DELCLEAN1-r3' }); } catch (e) { r = null; } finally { ARM = null; }
    if (!r || r.deleted !== true) return Promise.resolve('gate-refused:' + String(r && r.code || 'none'));
    if (r.ok !== true) return Promise.resolve('gate-postcheck:' + String(r.code));
    out.removed[s]++;
    return Promise.resolve(null);
  }

  root.__v292DfixDELCLEAN1 = {
    VER: VER, INTENT: INTENT, KILL: KILL, RUN_ON: RUN_ON,
    dryRun: dryRun,
    runOne: runOne,
    /* その 1 件の理由コードだけ（何も消さない・書かない。Vault の物語は値を読まない・通信しない） */
    explain: function (id) {
      if (lsg(KILL) === '1') return Promise.resolve({ code: 'off' });
      return prepare().then(function (cx) { if (cx.global) return { code: 'global', why: cx.global };
        return judgeFull(String(id), cx, cx.ib, null).then(function (j) { return { code: j.why ? 'held' : (j.body ? 'candidate' : 'nothing-left'), why: j.why, kind: j.kind, approvedTag: !!j.approvedTag, explicitDirty: !!j.explicitDirty }; }); }); },
    status: function () { return { v: VER, r3On: r3On(), rdList: (function () { var e = rdList(); return { n: e.n, bad: e.bad }; })(), killed: lsg(KILL) === '1', enabled: lsg(RUN_ON) === '1', explicitDirtyOn: edOn(), edList: (function () { var e = edList(); return { n: e.n, bad: e.bad }; })(), busy: busy, reads: JSON.parse(JSON.stringify(RD)), last: JSON.parse(JSON.stringify(last)) }; },
    /* fix660 の 'deleted-body-clean' だけが呼ぶ（削除の 1 回のあいだだけ値を返す） */
    _binding: function () { return ARM ? { key: ARM.key, storyId: ARM.storyId, runId: ARM.runId, intent: ARM.intent } : null; },
    /* ★r3 */
    r3DryRun: r3DryRun, r3RunOne: r3RunOne,
    r3Explain: function (id) { if (lsg(KILL) === '1' || !r3On()) return Promise.resolve({ code: 'off' });
      return r3Prepare().then(function (cx) { if (cx.global) return { code: 'global', why: cx.global }; var j = r3Judge(String(id), cx, cx.ibk);
        return { code: j.why ? 'held' : 'candidate', why: j.why, stages: j.ev ? r3Stages(j.ev) : null, drafts: j.ev ? j.ev.drafts.length : null, kept: j.ev ? j.ev.kept : null }; }); },
    r3Record: function () { var r = recRead(); return r.bad ? { bad: true } : (r.rec ? { id: r.rec.id, stage: r.rec.stage, done: r.rec.done.slice() } : null); }
  };
})(typeof window !== 'undefined' ? window : this);
