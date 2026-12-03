/*
 * v292DfixBKLESS1B-old.js — 端末に残った「古い控え」がクラウドの版と同じかを、端末の中だけで確かめて数える（BKLESS1 段階 B・GPT #127-ZQ・2026-12-03）
 *
 * 目的: BKLESS1（v292DfixBKLESS1-release.js・物語画面）は「新しく作る」世代 __gen_ に h を添え、サーバーの保存の答えと同じ h の世代だけを外す。
 *   ところが端末には h の無い古い控えが残っている（Owner の iPhone で約 1125K 字のうち約 640K 字）:
 *     - fix228 の世代 __gen_chr6_slot_<id> の h の無い項目
 *     - fix490 の上書き前の控え chr6_bk_guard_<id>_<ts> / chr6_bk_saveto_<id>_<ts>（古い形 chr6_bk_guard_chr6_slot_<id>_<ts> も読む）
 *   それぞれについて「サーバーが同じ中身を持っている」と端末の中で確かめられた分を数える（段階 B は dry-run＝数えるだけ）。
 *
 * 確かめ方（1 つの控えごと・すべて端末の中）:
 *   1. 控えの生の JSON を chr6_slot_<id> として読ませ、ほかのキー（サイドの 13 項目・一覧の題名）は今の値を読ませて、fix743 の buildSchema2Record →
 *      fix697 の projectionV2From（projectionV2 と同じ導出）→ canonicalString → SHA-256 で V2 hash を出す（＝サーバーの content_hash と同じ領域）。
 *      memoryV1 は HOME に fix793 が無いので、含まない形と「今の v292Dmem1_slot_<id>（無ければ null）」を含む形の 2 つを出す（STORE1b の evLiveProofB と同じ）。
 *      控えを取った時からサイドの値が変わっていれば hash は合わない → 残す（安全側）。
 *   2. その物語のクラウドの hash を 1 回だけ読む: fix697 historyReadOnce('listhistory') の各行の serverHash と、同期の印が CLEAN のときの lastConfirmed.fingerprint。
 *   3. 「確かめられた（covered）」= hash がどれかと同じ ＋ BKLESS1 r2 と同じ失う物の確認（最上位は cfg/cast/scene/turns/mode だけ・記録に入らない未知の cfg の鍵は
 *      今の本体と同じ値・本文に関わらない設定は比べない）＋ 本体 chr6_slot_<id> がある・読める・どの控えよりターン数が少なくない（＝控えが唯一の写しではない）。
 *   対象外（残す・値を読まない）: 削除した／墓標のある物語・一覧に生きた行がちょうど 1 行でない・id の形が違う・Vault／パスコード（既定）・別アカウントの印。
 *
 * Vault: 既定は隠した物語を読まない。別の道は「Vault（v2）を今開いている（vault2-ui status().hasVault && unlocked）」かつ
 *   （出荷の定数 BKB_VAULT_GO＝false。localStorage の鍵では開かない）のときだけ、隠した物語（理由 'vault'）も端末の中で hash を出す。
 *   どちらの道でも id・題名・中身・hash を記録しない・送らない（数と理由コードだけ）。サーバーへ送るのは listhistory の id だけ（ふだんの読取と同じ）。
 *
 * 誰に効くか: BKLESS1 と同じ（kill v292DfixBKLESS1Off が '1' でない・Owner のアカウント・試験の鍵 v292DfixBKLESS1On または BKB_FOLLOW_OWNER_GO＝BKLESS1 の BK_OWNER_GO と同じ値）
 *   ＋ 自分の kill v292DfixBKLESS1BOff。HOME（home.html）だけ。
 * 自動: HOME を開いて約 60 秒後に 1 回だけ（表に出ている間・物語ごとに 1 つずつ・listhistory は物語ごとに最大 1 回）。結果はメモリだけ（数だけ）。
 *   ?census=1 の知らせに 1 行（印 'bkless1b'）。
 * 消す道: BKB_DELETE_GO = false で出荷（GPT #127-ZQ: 本物の削除は HOLD）。試験で true にしたときだけ releaseCovered() が、確かめた控えを 1 つずつ:
 *   消す直前に生の値を読み直して比べ（#127-ZQ の条件）、上書き前の控えは fix562 の intent 'bkless1b-release'（bkless1bArm → deletePolicy）→ fix569 tryDeleteExact、
 *   世代は同じ __gen_ の配列からその項目だけを抜いて書き戻す（BKLESS1 r2 と同じ）。段階 B の自動の回は消さない（PRUNE1 の自動の回は消す＝下の PRUNE1）。
 * 口: window.__v292DfixBKLESS1B = { dryRun(cb), releaseCovered(cb), depositOld(cb), b2On(id), last(), onSummary(fn), line(s), who(), status() }。
 *
 * r2（段階 B2・GPT #127-ZR 条件付き GO）: クラウドに同じ版が無い（not-in-cloud / cloud-empty）古い控えを、クラウドの story_history に
 *   kind 'devold'（端末にあった古い版）として預け、サーバーが同じ hash を返し・読み戻しで確かめ・RESTORE1 で戻せる版だけ端末から外す。
 *   対象: 上の確かめ方 1・3 の確認（生きている・Vault でない・本体あり・失う物の確認）を通り、同期の印が CLEAN の物語の、クラウドに同じ版が無い控え。
 *     Vault の道の物語は預けない（'vault'）。
 *     ※ 'cloud-empty' の控えは実際には預けられない: B2 は同期の印が CLEAN（fingerprint がある）ことを求め、その fingerprint は cloudHashes の
 *       照合の集合に必ず入るので、CLEAN の物語は 'cloud-empty' にならない（'not-in-cloud' になる）。預けられるのは 'not-in-cloud' だけ。
 *     調べた時の CLEAN の印の fingerprint を候補ごとに持ち（it.dep.fp）、送る前に印が同じ fingerprint のままでなければ 'marker-moved' で残す。
 *   getstory（戻せるかの確認・本文を丸ごと読む）は、その物語が試験の鍵の物語（b2On）か、HOME の URL が ?census=1 のときだけ読む。
 *     ほかは読まずに 'unchecked'（預けられない理由として数える）＝ HOME を開くたびに本文を落とさない。
 *   戻せるか（RESTORE1 r4 と同じ）: 控えの record の題名がクラウドの今の題名と同じ・クラウドの今の版にいる人物が全員控えにもいる。
 *     違えば 'not-restorable' で残す（預けもしない）。クラウドの今の版は getstory を物語ごとに 1 回だけ読む（fix697 getStoryV2Once）。
 *   送る record は V2 hash を出したのと同じ形（fix743 buildSchema2Record の { schema, title, deleted, body, sidecar }・putcanonical と同じ）。
 *     memoryV1: 端末に v292Dmem1_slot_<id> があり Worker の最小形（records・edges の配列）ならそれを含む形（戻したときに記憶が消えない）、ほかは含まない形。
 *   dry-run（既定）: 「預けられる」件数と字数を数えるだけ（?census=1 の行に足す）。
 *   実行: 出荷の定数 BKB2_GO（false）＋ 試験の鍵 v292DfixBKLESS1B2Only = 物語 id（その 1 つの物語だけ）。両方そろわなければ送らない。
 *     大きさは Worker と同じ: 保存文字列が UTF-8 で 1,900,000 バイト以下かつ JS の文字数で 1,000,000 以下（超えれば 'too-large'）。
 *     putdevold（fix697 putDevOldOnce・1 回）→ serverHash が端末の hash と同じ → dup の答えは kind 'devold' のときだけ受ける（ほかの kind の dup
 *     ＝間引きで消える 'last' など → 'dup-not-devold' で残す）→ listhistory に kind 'devold'・同じ rev・serverHash の行 →
 *     生の値を読み直して同じ → 外す（上書き前の控えは fix562 intent 'bkless1b-release'（proof に b2:true）→ fix569、世代は同じ __gen_ の配列から抜く）。
 *     どこかで失敗・通信失敗・容量・kill・照合できない → 残す。1 回の HOME で送るのは最大 3 件。
 *   kill: v292DfixBKLESS1BOff（全部）／v292DfixBKLESS1B2Off（B2 だけ。getstory も読まない）。
 *
 * PRUNE1（Owner 裁定 2026-12-03 20:17・定数 BKB_PRUNE_GO）: 古い版をクラウドに預けずに消してよい。条件は「今の版がクラウドに保存済み」:
 *   同期の印が CLEAN・送信中なし・storyId 一致・fingerprint（64 桁）があり、今の本体の V2 hash（端末の中・memoryV1 の有無の 2 形）＝ fingerprint。
 *   ほかの確認（生きている・Vault／パスコード／v2 保留・持ち主・本体あり・どの控えよりターン数が少なくない・失う物）は段階 B と同じ。クラウドの版は読まない（r3: パスコードの判定に listshadow を 1 回だけ）。
 *   消す直前に、印が同じ fingerprint の CLEAN・本体の生の値が確かめた時と同じ・控えの生の値が同じかを見る。HOME の自動の回で消す（B2 は動かない）。
 *   Vault の物語は Vault（v2）を解錠している間だけ（パスコードの物語は残す）。本文・id・hash は外へ出さない（数と理由コードだけ）。
 * PRUNE1 r3（独立レビュー）: どの道でも次は残す（理由コード）:
 *   'other-lineage' 控えの 1 ターン目が今の本体と違う・どちらかに 1 ターン目が無い（fix490 summarize/check の t1 と同じ比べ方＝別の物語の控え）。
 *   'recovery-pending' 保存の失敗から戻すための記録がある（STORE1b localBlock と同じ印: f911 stash・f697p journal・fix945 rescue・fix587 dl2conflict・
 *     fix750 matTxn・fix587 pending の開いた計画・fix721 txn の PREPARED/APPLYING）。判定の前と消す直前（Lock の照会の前後）に見る。
 *   'open-lock-off' v292DfixSOL1Off='1'（物語画面が Lock を持たない＝「開いていない」を確かめられない。STORE1b globalBlock と同じ）。
 *   'vault-v1' Vault の道は Vault（v2）で隠した物語だけ（fix889／chr6_vault_hidden に載る＝v1 の隠し・VAULTGATE2 が v2 の解錠中と言わない → 残す）。
 *   'passcode' / 'passcode-unknown' PRUNE1 はパスコードの物語を、端末の印（chr6_storysess_）に加えて STORE1b と同じサーバーの行の locked で見る
 *     （fix697 listShadowBasisOnce＝listshadow を 1 回の実行で 1 回だけ・本文は返らない・id と locked だけ使う）。読めない・行が無い → 全部残す。
 * PRUNE1 r4（Owner 決定 B・2026-12-03 21:03）: 物語のキーを名前に持つ、ほかの古い控えも消す（kind 'pull'・PRUNE の道だけ）:
 *   chr6_bk_home_pull_ahead_<ts>_chr6_slot_<id>（HOME がクラウドの新しい版で端末の本体を置き換える前の控え）・chr6_bk_fix469_chr6_slot_<id>・chr6_bk_fix489_chr6_slot_<id>
 *   （話者の補正の前の控え。fix784 以前は別タブの物語が入ることがあった）。クラウドに届かなかった遊びがこの控えにしか無くても消えてよい（Owner 了承）。
 *   'pull' だけ、同じ系譜を前提にした確認（body-behind・other-lineage・lossWhy）をしない。物語の確認はすべて同じ: 持ち主・kill・生きている物語（削除済みは残す）・
 *   holdWhy・SOL1Off・パスコード（listshadow の locked／不明 → 残す）・Vault は v2 の解錠中だけ・同期の印 CLEAN ＋ 今の本体の hash ＝ fingerprint・Web Locks・
 *   消す直前の印／本体／控えの生の値の読み直し。fix562 は proof.pull:true の 'pull' の形のキーを、同じ物語 id・印の fingerprint（L3）のときだけ受ける。
 */
(function (root) {
  'use strict';
  if (!root || root.__v292DfixBKLESS1B) return;
  var VERSION = 'BKLESS1B-r4', OFF = 'v292DfixBKLESS1BOff', VFLAG = 'v292DfixBKLESS1BVault', BK_ON = 'v292DfixBKLESS1On', BK_OFF = 'v292DfixBKLESS1Off';
  var BKB_FOLLOW_OWNER_GO = true;   /* BKLESS1 の BK_OWNER_GO と同じ値にする（試験で一致を確かめる） */
  var BKB_DELETE_GO = false;        /* GPT #127-ZQ: 本物の削除は HOLD（再裁定まで false） */
  var BKB_VAULT_GO = false;         /* Vault の道（既定 OFF・再裁定の後に定数を変えて出荷するときだけ開く） */
  var BKB_PRUNE_GO = true;          /* ★PRUNE1（Owner 裁定 2026-12-03 20:17）: 今の版がクラウドに保存済み（同期の印 CLEAN・送信中なし）の物語の古い控えは、クラウドに同じ版が無くても消してよい（古い版に戻せなくなるのは許容）。本体より長い控え・用途の分からない項目を持つ控え・削除済みの物語・パスコード・Vault の保留は残す。Vault の物語は解錠中だけ（本文は端末の中でターン数と hash を見るだけ・外へ出さない）。r2: 今の本体の V2 hash（端末の中）＝印の fingerprint のときだけ・消す直前に印と本体が同じか。kill v292DfixBKLESS1BOff */
  var BKB2_GO = false;              /* ★B2（GPT #127-ZR）: クラウドへ預けて外す道。出荷は false＋試験の鍵 v292DfixBKLESS1B2Only = 物語 id の両方がそろうときだけ送る */
  var B2_ONLY = 'v292DfixBKLESS1B2Only', B2_OFF = 'v292DfixBKLESS1B2Off', B2_MAX = 3, B2_MAX_BYTES = 1900000, B2_MAX_CHARS = 1000000;   /* Worker と同じ: CHR_HIST_DEVOLD_MAX_BYTES（UTF-8）・CHR_STORY_BLOB_MAX_V403（文字数） */
  var DELAY_MS = 60000, GAP_MS = 800, RETRY_MS = 15000, TRIES = 6, CC2_SRC = 'v292Dfix743-cc2-client.js?cb=20261006-n2';
  var ID_RE = /^s[0-9a-z]{8,10}$/, LEGACY = { a: 1, b: 1, c: 1, 'default': 1, chr6: 1 }, HEX64 = /^[0-9a-f]{64}$/;
  var GEN_RE = /^__gen_chr6_slot_([0-9a-z]+)$/, BK_RE = /^chr6_bk_(guard|saveto)_(?:chr6_slot_)?([0-9a-z]+)_(\d{10,16})$/;
  /* ★PRUNE1 r4（Owner 決定 B・2026-12-03 21:03）: 物語のキーを名前に持つ、ほかの古い控え（kind 'pull'）。書き手が分かる形だけ:
       chr6_bk_home_pull_ahead_<ts>_chr6_slot_<id>（home.html backupAheadSlot・クラウドの新しい版で端末の本体を置き換える前・値は { at, reason, ls: { chr6_slot_<id>: 本体 } }）
       chr6_bk_fix469_chr6_slot_<id> / chr6_bk_fix489_chr6_slot_<id>（fix469 / fix489 の話者の補正の前・値は本体そのもの・fix784 以前は別タブの物語の本体が入ることがあった） */
  var PULL_RE = /^chr6_bk_(?:home_pull_ahead_(\d{10,16})_|fix469_|fix489_)chr6_slot_([0-9a-z]+)$/;
  var SLOT_PRE = 'chr6_slot_', MK_PRE = 'v292Dfix402_f781g_', INTENT = 'bkless1b-release';
  var st = { runs: 0, auto: null, busy: false, last: null, releases: 0, released: 0, releasedChars: 0, refused: {}, err: 0,
    b2Runs: 0, b2Sent: 0, b2Deposited: 0, b2Dup: 0, b2Released: 0, b2ReleasedChars: 0, b2Refused: {} };
  var listeners = [];

  function bump(o, k, n) { k = String(k || 'x').slice(0, 40); o[k] = (o[k] || 0) + (n == null ? 1 : n); }
  function g(k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } }
  function J(s, d) { try { return JSON.parse(s); } catch (e) { return d; } }
  function isArr(a) { return Object.prototype.toString.call(a) === '[object Array]'; }
  function isObj(v) { return !!v && typeof v === 'object' && !isArr(v); }
  function idOk(id) { return typeof id === 'string' && LEGACY[id] !== 1 && ID_RE.test(id); }
  function me() { try { var A = root.__v292Dfix893; return (A && typeof A.serverMe === 'function') ? A.serverMe() : null; } catch (e) { return null; } }
  function acct() { var m = me(); return (m && m.accountId != null && String(m.accountId) !== '' && m.status === 'active') ? String(m.accountId) : null; }

  /* 効くか: BKLESS1 の who() と同じ判定 ＋ 自分の kill */
  function who() {
    if (g(OFF) === '1') return { on: false, why: 'kill' };
    if (g(BK_OFF) === '1') return { on: false, why: 'kill-bkless1' };
    var m = me(); if (!m || m.accountId == null || String(m.accountId) === '' || m.status !== 'active') return { on: false, why: 'no-account' };
    if (m.entitlement !== 'owner') return { on: false, why: 'not-owner' };
    if (g(BK_ON) === '1') return { on: true, why: 'key' };
    if (BKB_FOLLOW_OWNER_GO === true) return { on: true, why: 'owner' };
    return { on: false, why: 'not-enabled' };
  }
  function deleteOn() { return (BKB_DELETE_GO === true || BKB_PRUNE_GO === true) && who().on; }
  function vaultOpen() { try { var U = root.__v292Dvault2Ui, s = (U && typeof U.status === 'function') ? U.status() : null; return !!(s && s.hasVault === true && s.unlocked === true); } catch (e) { return false; } }
  function vaultPathOn() { return (BKB_VAULT_GO === true || BKB_PRUNE_GO === true) && vaultOpen(); }   /* ★r1b（独立レビュー 中 1）: localStorage の鍵だけでは開かない。出荷の定数 BKB_VAULT_GO（false）だけ */
  /* ★B2: 数える（dry-run）のは B2 の kill が無いとき。送る・外すのは定数 BKB2_GO ＋ 試験の鍵がその物語 id のときだけ */
  function b2Off() { return g(B2_OFF) === '1'; }
  function b2Armed() { var k = g(B2_ONLY); return BKB2_GO === true && !b2Off() && who().on && idOk(k) ? k : null; }
  function b2On(id) { var k = b2Armed(); return !!k && typeof id === 'string' && id === k; }

  /* ---- BKLESS1 と同じ判定（BKLESS1 は物語画面だけで読み込まれるので、同じ文を持つ。試験で BKLESS1 の文と一致を確かめる） ---- */
  function vaultWhy(id) {
    try { var U = root.__v292DfixVAULTUNI1; if (U && U.on()) { var uv = U.del(id); if (uv === 'vault') return 'vault'; if (uv === 'hold') return 'vault-v2-pending'; } } catch (eU) { return 'vault-check-threw'; }
    var vh = g('chr6_vault_hidden');
    if (vh != null) { var v = J(vh, null); if (!v || typeof v !== 'object' || isArr(v)) return 'vault-cache-unreadable'; if (v.hidden !== undefined && !isArr(v.hidden)) return 'vault-cache-unreadable'; if (isArr(v.hidden) && v.hidden.map(String).indexOf(id) >= 0) return 'vault'; }
    try { var F = root.__v292Dfix889; if (!F || typeof F.isHidden !== 'function' || typeof F.hiddenIds !== 'function') return 'vault-unavailable';
      if (F.isHidden(id)) return 'vault'; var hs = F.hiddenIds(); if (!isArr(hs)) return 'vault-state-unknown'; if (hs.map(String).indexOf(id) >= 0) return 'vault'; } catch (e) { return 'vault-check-threw'; }
    if (g('chr6_storysess_' + id) != null) return 'passcode';
    try { if (root.sessionStorage && root.sessionStorage.getItem('chr6_storysess_' + id) != null) return 'passcode'; } catch (e2) { return 'vault-check-threw'; }
    return null;
  }
  function passWhy(id) {   /* vaultWhy のパスコードの判定だけ（Vault の道の物語にも効かせる） */
    if (g('chr6_storysess_' + id) != null) return 'passcode';
    try { if (root.sessionStorage && root.sessionStorage.getItem('chr6_storysess_' + id) != null) return 'passcode'; } catch (e2) { return 'vault-check-threw'; }
    return null;
  }
  function markerProof(id, mkS) {
    if (mkS == null) return { why: 'no-marker' };
    var mo = J(mkS, null); if (!mo || typeof mo !== 'object') return { why: 'marker-unreadable' };
    if (String(mo.state || '') !== 'CLEAN') return { why: 'unsynced' };
    if (mo.inFlightSave) return { why: 'in-flight' };
    if (mo.storyId == null || String(mo.storyId) !== id) return { why: 'marker-id-mismatch' };
    var lc = mo.lastConfirmed; if (!lc || typeof lc.serverRev !== 'number' || !isFinite(lc.serverRev) || typeof lc.fingerprint !== 'string' || !HEX64.test(lc.fingerprint)) return { why: 'ack-unconfirmed' };
    return { fp: lc.fingerprint };
  }
  function fpOf(d) { try { if (!d || typeof d !== 'object') return null; var c = [d.slotId, d.storyId, d._slot, d.cfg && d.cfg.slotId, d.cfg && d.cfg.storyId, d.scene && d.scene.slotId, d.scene && d.scene.storyId];
    for (var i = 0; i < c.length; i++) if (typeof c[i] === 'string' && c[i]) return c[i]; return null; } catch (e) { return null; } }
  function turnsN(d) { return (d && typeof d === 'object' && isArr(d.turns)) ? d.turns.length : -1; }
  var REC_TOP = { cfg: 1, cast: 1, scene: 1, turns: 1, mode: 1 };
  var CFG_ALLOW = { authorNote: 1, bannedPhrases: 1, creepyMode: 1, dialogueLevel: 1, dramaLevel: 1, engineMode: 1, genrePresets: 1, outLen: 1, reactionLevel: 1, toneKey: 1, artPreset: 1 };   /* fix743 HY_CFG_ALLOW と同じ 11 本 */
  var NONSTORY = { provider: 1, model: 1, orModel: 1, artStyle: 1, aiAvatar: 1, debug: 1, showInner: 1, simpleMode: 1, _spiceT: 1, key: 1, naiKey: 1, orKey: 1, pollKey: 1 };
  function nonRecordCfg(c) {   /* 記録に入らず、本文に関わらない設定でもない cfg の鍵と値（並びを固定した文字列）。cfg が無い → '' */
    if (!c || typeof c !== 'object' || isArr(c)) return '';
    var ks = Object.keys(c).filter(function (k) { return !CFG_ALLOW[k] && !NONSTORY[k]; }).sort(), o = {};
    for (var i = 0; i < ks.length; i++) o[ks[i]] = c[ks[i]];
    try { return JSON.stringify(o); } catch (e) { return null; }
  }
  function lossWhy(d, curCfg) {   /* null = 外しても記録の外の情報は失われない */
    if (!d || typeof d !== 'object' || isArr(d)) return 'loss-unreadable';
    for (var k in d) if (Object.prototype.hasOwnProperty.call(d, k) && !REC_TOP[k]) return 'loss-extra-top';
    if (curCfg == null) return null;   /* 本体が無い・読めない → 後の bodyWhy の判定で必ず何もしない（理由はそちらで数える） */
    var gc = nonRecordCfg(d.cfg); if (gc == null) return 'loss-unreadable';
    if (gc !== curCfg) return 'loss-cfg-differs';
    return null;
  }
  /* ---- ここまで BKLESS1 と同じ ---- */

  /* 一覧に生きた行がちょうど 1 行・墓標の行が 0（fix562 metaLiveOnly と同じ） */
  function liveOnly(id) {
    var a = J(g('chr6_slots_meta') || '[]', null); if (!isArr(a)) return false; var live = 0;
    for (var i = 0; i < a.length; i++) { var e = a[i]; if (!e || String(e.id) !== id) continue;
      if (e.deleted === true || e.deleted || e.deleteOpId != null || e.deletedAt != null || e.serverTombstone != null) return false; live++; }
    return live === 1;
  }
  function mineWhy(id) { try { var I = root.__v292DfixISO1; if (!I || typeof I.verdict !== 'function') return null; var v = I.verdict(id); return v == null ? null : 'not-mine'; } catch (e) { return 'mine-threw'; } }
  /* ★PRUNE1 r3（独立レビュー M1・L1）: 保存の失敗から戻すための記録・物語画面の Lock の OFF。STORE1b localBlock / globalBlock（v292DfixSTORE1b-device-free.js）の
     同じ印を写した最小の確認（STORE1b の関数は外へ出ていない）。読めない → 残す。null = どれも無い */
  function holdWhy(id) {
    if (g('v292DfixSOL1Off') === '1') return 'open-lock-off';
    if (g('v292Dfix402_f911_' + id) != null || g('v292Dfix402_f697p_' + id) != null || g('v292Dfix945_rescue_' + id) != null) return 'recovery-pending';
    var cf = g('v292Dfix587_dl2conflict'); if (cf != null) { var co = J(cf, null); if (!co || typeof co !== 'object' || Object.prototype.hasOwnProperty.call(co, id)) return 'recovery-pending'; }
    var mt = g('v292Dfix750_matTxn'); if (mt != null) { var to = J(mt, null); if (!to || typeof to !== 'object' || String(to.storyId) === id || String(to.slotId) === id) return 'recovery-pending'; }
    var pd = g('v292Dfix587_pending'); if (pd != null) { var pa = J(pd, null); if (!isArr(pa)) return 'recovery-pending';
      for (var p = 0; p < pa.length; p++) { var pl = pa[p]; if (!pl || (String(pl.slotId) !== id && String(pl.storyId || '') !== id)) continue;
        if (!(pl.sdTerminal === true && (pl.sdResolution === 'SERVER_TOMBSTONED_BY_DL2' || pl.sdResolution === 'SERVER_TOMBSTONED_BY_LDR'))) return 'recovery-pending'; } }
    var tx = g('v292Dfix721_txn'); if (tx != null) { var t = J(tx, null); if (!t || typeof t !== 'object' || /PREPARED|APPLYING/.test(String(t.state || t.phase || ''))) return 'recovery-pending'; }
    return null;
  }
  /* ★PRUNE1 r3（L2）: Vault の道は Vault（v2）で隠した物語だけ。v1（fix889・chr6_vault_hidden）に載る → 'vault-v1'。VAULTGATE2 の openWhy が ''（v2 で隠し・解錠中）でない → 'vault-v2-unknown' */
  function vaultV2Why(id) {
    try { var F = root.__v292Dfix889; if (!F || typeof F.isHidden !== 'function' || F.isHidden(id)) return 'vault-v1'; } catch (e) { return 'vault-v1'; }
    var v = J(g('chr6_vault_hidden'), null); if (v && isArr(v.hidden) && v.hidden.map(String).indexOf(id) >= 0) return 'vault-v1';
    try { var G2 = root.__v292DfixVAULTGATE2; if (!G2 || typeof G2.openWhy !== 'function' || G2.openWhy(id) !== '') return 'vault-v2-unknown'; } catch (e2) { return 'vault-v2-unknown'; }
    return null;
  }
  /* ★PRUNE1 r3（H1）: 控えが同じ物語の系譜か。fix490 summarize の t1（JSON.stringify(turns[0]).slice(0, 400)）を比べる（fix490 check は名前を比べない）。null = 同じ */
  function t1Of(d) { try { return (d && isArr(d.turns) && d.turns.length > 0 && d.turns[0] !== undefined) ? JSON.stringify(d.turns[0]).slice(0, 400) : ''; } catch (e) { return ''; } }
  function lineageWhy(d, body) { var a = t1Of(d), b = t1Of(body); return (!a || !b || a !== b) ? 'other-lineage' : null; }
  /* ★PRUNE1 r3（M2）: パスコードの物語＝サーバーの行の locked（STORE1b serverMeta／vcPrep と同じ listshadow の列）。1 回の実行で 1 回だけ読む（sum に見えない欄で持つ・数だけ数える） */
  function lockWhy(id, sum) {
    if (!sum._lk) { sum.lockReads++; Object.defineProperty(sum, '_lk', { enumerable: false, value: new Promise(function (res) {
      var W = root.__v292Dfix697; if (!W || typeof W.listShadowBasisOnce !== 'function') return res(null);
      try { W.listShadowBasisOnce(function (rows) { res(isArr(rows) ? rows : null); }); } catch (e) { res(null); } }) }); }
    return sum._lk.then(function (rows) { if (!rows) return 'passcode-unknown';
      for (var i = 0; i < rows.length; i++) { var r = rows[i]; if (!r || String(r.id) !== id) continue; return r.deleted === true ? 'not-live' : (r.locked ? 'passcode' : null); }
      return 'passcode-unknown'; }, function () { return 'passcode-unknown'; });
  }
  /* ★PRUNE1 r4: home の置き換え前の控えの包み { ls: { chr6_slot_<id>: 本体 } } から、その物語の本体だけを取り出す（鍵がちょうど 1 つ・同じ物語・文字列）。形が違う → null */
  function pullInner(raw, id) {
    var o = J(raw, null); if (!isObj(o) || !isObj(o.ls)) return null;
    var ks = Object.keys(o.ls); if (ks.length !== 1 || ks[0] !== SLOT_PRE + id || typeof o.ls[ks[0]] !== 'string') return null;
    return o.ls[ks[0]];
  }
  function lsKeys() { var out = []; try { var L = root.localStorage; for (var i = 0; i < L.length; i++) { var k = L.key(i); if (k != null) out.push(k); } } catch (e) {} return out; }

  /* ---- hash（端末の中だけ） ---- */
  function loadCC2(cb) {
    try {
      if (root.__v292DfixCC2 && typeof root.__v292DfixCC2.buildSchema2Record === 'function') return cb(true);
      var done = false, fin = function (v) { if (!done) { done = true; cb(v); } };
      var sc = root.document.createElement('script'); sc.src = CC2_SRC;
      sc.onload = function () { fin(!!(root.__v292DfixCC2 && typeof root.__v292DfixCC2.buildSchema2Record === 'function')); };
      sc.onerror = function () { fin(false); }; root.setTimeout(function () { fin(false); }, 8000);
      (root.document.head || root.document.documentElement).appendChild(sc);
    } catch (e) { cb(false); }
  }
  function sha256(str) {
    try { var C = root.crypto && root.crypto.subtle; if (!C || typeof root.TextEncoder !== 'function') return Promise.resolve(null);
      return C.digest('SHA-256', new root.TextEncoder().encode(String(str))).then(function (b) { var a = new Uint8Array(b), h = ''; for (var i = 0; i < a.length; i++) h += (a[i] < 16 ? '0' : '') + a[i].toString(16); return h; }, function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }
  /* 控えの生の JSON を本体として読ませた V2 hash。{ hs: [h, h(memoryV1 付き)?] } / { why } */
  function backupHashes(id, raw) {
    var W = root.__v292Dfix697; if (!W || typeof W.projectionV2From !== 'function' || typeof W.canonicalString !== 'function') return Promise.resolve({ why: 'no-projection-port' });
    var slotK = SLOT_PRE + id, c = null;
    try { c = W.projectionV2From(id, function (k) { return k === slotK ? raw : g(k); }); } catch (e) { c = null; }
    if (!c || c.schema !== 2 || String(c.id) !== id || c.deleted === true) return Promise.resolve({ why: 'no-projection' });
    var strs = [], objs = [], mem = false; try { strs.push(String(W.canonicalString(c))); objs.push(c); } catch (e2) { return Promise.resolve({ why: 'serialize' }); }
    if (!(c.sidecar && Object.prototype.hasOwnProperty.call(c.sidecar, 'memoryV1'))) {   /* HOME には fix793 が無い: memoryV1 を含む形も（STORE1b evLiveProofB と同じ） */
      var mr = g('v292Dmem1_slot_' + id), mv = null, ok = true; if (mr != null) { mv = J(mr, undefined); if (mv === undefined) ok = false; }
      if (ok) { var t = {}, sc = {}, k; for (k in c) if (Object.prototype.hasOwnProperty.call(c, k)) t[k] = c[k]; for (k in c.sidecar) if (Object.prototype.hasOwnProperty.call(c.sidecar, k)) sc[k] = c.sidecar[k];
        sc.memoryV1 = mv; t.sidecar = sc; try { strs.push(String(W.canonicalString(t))); objs.push(t); mem = mr != null && isObj(mv) && isArr(mv.records) && isArr(mv.edges); } /* Worker の memory_v1 の最小形（records・edges）でなければ含まない形を預ける */ catch (e3) {} }
    }
    /* ★B2: 預けるときの形（dep）= 端末に記憶（v292Dmem1_slot_<id>）があり Worker の最小形なら memoryV1 を含む形、ほかは含まない形。cs[i] は hs[i] の元・strs[i] はその文字列 */
    return Promise.all(strs.map(sha256)).then(function (hs) { var oh = [], oc = [], os = [];
      for (var i = 0; i < hs.length; i++) if (typeof hs[i] === 'string' && HEX64.test(hs[i])) { oh.push(hs[i]); oc.push(objs[i]); os.push(strs[i]); }
      return oh.length ? { hs: oh, cs: oc, strs: os, dep: (mem && oc.length === 2) ? 1 : 0 } : { why: 'no-digest' }; });
  }
  /* その物語のクラウドの hash（listhistory 1 回 ＋ CLEAN の印の fingerprint）。{ set } / { why } */
  function cloudHashes(id) {
    var set = {}, n = 0, mp = markerProof(id, g(MK_PRE + id)); if (mp.fp) { set[mp.fp] = 1; n++; }
    var W = root.__v292Dfix697; if (!W || typeof W.historyReadOnce !== 'function') return Promise.resolve(n ? { set: set, n: n } : { why: 'cloud-port-unavailable' });
    return new Promise(function (res) {
      try { W.historyReadOnce('listhistory', id, null, function (r, e) {
        try {
          var j = r && r.j;
          if (e || !r) return res(n ? { set: set, n: n, partial: 'cloud-unavailable' } : { why: 'cloud-unavailable' });
          if (r.status === 404) return res({ why: 'cloud-not-found' });   /* サーバーに行が無い・削除済み → 印があっても数えない */
          if (r.status !== 200 || !j || j.ok !== true || !isArr(j.history) || (j.id != null && String(j.id) !== id)) return res(n ? { set: set, n: n, partial: 'cloud-unavailable' } : { why: 'cloud-unavailable' });
          for (var i = 0; i < j.history.length; i++) { var row = j.history[i], h = row && (row.serverHash != null ? row.serverHash : row.hash);   /* RESTORE1 hashOfRow と同じ読み方 */ if (typeof h === 'string' && HEX64.test(h)) { if (!set[h]) n++; set[h] = 1; } }
          res(n ? { set: set, n: n } : { why: 'cloud-empty' });
        } catch (e2) { res({ why: 'cloud-threw' }); }
      }); } catch (e3) { res({ why: 'cloud-threw' }); }
    });
  }

  /* ---- 候補（キーの名前だけ） ---- */
  function shapeOf(k) {
    var m = GEN_RE.exec(k); if (m) return { key: k, sid: m[1], kind: 'gen' };
    m = BK_RE.exec(k); if (m) return { key: k, sid: m[2], kind: m[1], ts: +m[3] };
    m = PULL_RE.exec(k); if (m) return { key: k, sid: m[2], kind: 'pull', ts: m[1] ? +m[1] : null, wrap: !!m[1] };   /* ★PRUNE1 r4 */
    return null;
  }
  function candidates() {
    var by = {}, order = [], bad = 0, ks = lsKeys();
    for (var i = 0; i < ks.length; i++) { var c = shapeOf(ks[i]); if (!c) continue; if (!idOk(c.sid)) { bad++; continue; }
      if (!by[c.sid]) { by[c.sid] = []; order.push(c.sid); } by[c.sid].push(c); }
    return { by: by, order: order, bad: bad };
  }

  /* 1 つの物語を判定する → Promise<{ items: [{ kind, key, chars, why | covered, … }] }>。値を読むのは Vault の判定を通った後だけ */
  function judgeStory(id, keys, sum) {
    var items = [];
    function keepAll(why) { for (var i = 0; i < keys.length; i++) items.push({ kind: keys[i].kind, why: why }); return Promise.resolve(items); }
    if (!liveOnly(id)) return keepAll('not-live');
    var vw = vaultWhy(id), vault = false;
    if (vw) { if (vw === 'vault' && vaultPathOn()) vault = true; else return keepAll(vw === 'vault' ? 'vault-skipped' : vw); }
    if (vault) { var pw0 = passWhy(id); if (pw0) return keepAll(pw0); var v2w = vaultV2Why(id); if (v2w) return keepAll(v2w); }   /* ★PRUNE1 r2: vaultWhy は 'vault' で先に戻るので、Vault の物語のパスコードはここで見る ／ ★r3 L2: v2 の隠しだけ */
    var mw = mineWhy(id); if (mw) return keepAll(mw);
    var hw = holdWhy(id); if (hw) return keepAll(hw);   /* ★PRUNE1 r3（M1・L1） */
    if (BKB_PRUNE_GO !== true) return judgeBody();
    return lockWhy(id, sum).then(function (lw) { return lw ? keepAll(lw) : judgeBody(); });   /* ★PRUNE1 r3（M2）: 値を読む前にパスコードの物語を外す */
    function judgeBody() {
    if (vault) sum.vaultStories++;
    var bodyRaw = g(SLOT_PRE + id); if (bodyRaw == null) return keepAll('body-missing');
    var body = J(bodyRaw, null), bn = turnsN(body); if (bn < 0 || !isObj(body)) return keepAll('body-unreadable');
    var curCfg = nonRecordCfg(body.cfg), maxT = -1;
    for (var i = 0; i < keys.length; i++) {
      var c = keys[i];
      if (c.kind === 'pull' && BKB_PRUNE_GO !== true) { items.push({ kind: 'pull', why: 'pull-prune-only' }); continue; }   /* ★PRUNE1 r4: 'pull' は PRUNE の道だけ（値も読まない） */
      var raw = g(c.key);
      if (raw == null) { items.push({ kind: c.kind, why: 'gone' }); continue; }
      if (c.kind === 'gen') {
        var arr = J(raw, null); if (!isArr(arr)) { items.push({ kind: 'gen', why: 'gen-unreadable' }); continue; }
        for (var a = 0; a < arr.length; a++) {
          var x = arr[a]; if (!x || typeof x !== 'object' || typeof x.data !== 'string') { items.push({ kind: 'gen', why: 'gen-shape-unknown' }); continue; }
          var dx = J(x.data, null), nx = turnsN(dx); if (nx > maxT) maxT = nx;
          if (x.h !== undefined) { items.push({ kind: 'gen', why: 'gen-tagged' }); continue; }   /* h のある世代は BKLESS1 の受け持ち */
          items.push({ kind: 'gen', key: c.key, keyRaw: raw, t: x.t, turns: x.turns, data: x.data, d: dx, n: nx, chars: x.data.length, at: x.t });
        }
      } else if (c.kind === 'pull') {   /* ★PRUNE1 r4: 本体より長くてもよい（Owner 決定 B）ので maxT には入れない（ほかの控えの body-behind を変えない） */
        var inner = c.wrap ? pullInner(raw, id) : raw;
        if (inner == null) { items.push({ kind: 'pull', why: 'pull-wrapper-unknown' }); continue; }
        var dp = J(inner, null);
        items.push({ kind: 'pull', key: c.key, keyRaw: raw, data: inner, d: dp, n: turnsN(dp), chars: c.key.length + raw.length, at: c.ts });
      } else {
        var d = J(raw, null), n = turnsN(d); if (n > maxT) maxT = n;
        items.push({ kind: c.kind, key: c.key, keyRaw: raw, data: raw, d: d, n: n, chars: c.key.length + raw.length, at: c.ts });
      }
    }
    var todo = [];
    for (var q = 0; q < items.length; q++) { var it = items[q]; if (it.why) continue;
      if (!isObj(it.d) || it.n < 0) { it.why = 'shape-unknown'; continue; }
      var f = fpOf(it.d); if (f && f !== id && f !== SLOT_PRE + id) { it.why = 'owner-foreign'; continue; }
      if (it.kind === 'pull') { if (BKB_PRUNE_GO === true) todo.push(it); else it.why = 'pull-prune-only'; continue; }   /* ★PRUNE1 r4（Owner 決定 B）: 同じ系譜を前提にした確認（body-behind・other-lineage・lossWhy）はしない。物語の確認（上の全部）と下の「今の版が保存済み」は同じ */
      if (bn < maxT) { it.why = 'body-behind'; continue; }   /* 本体がどれかの控えより短い＝控えが唯一の写しかもしれない */
      var lg = lineageWhy(it.d, body); if (lg) { it.why = lg; continue; }   /* ★PRUNE1 r3（H1）: 別の物語の控え（fix490 が別の物語で上書きされる時に取った控え・saveto）は残す */
      var lw = lossWhy(it.d, curCfg); if (lw) { it.why = lw; continue; }
      todo.push(it); }
    if (!todo.length) return Promise.resolve(items);
    if (BKB_PRUNE_GO === true) {   /* ★PRUNE1: クラウドの照会をしない。今の版がクラウドに保存済み（CLEAN の印）であることを確かめる */
      var mpP = markerProof(id, g(MK_PRE + id)), pwhy = function (w) { todo.forEach(function (it) { it.why = w; }); return items; };
      if (!mpP.fp) return Promise.resolve(pwhy(mpP.why));
      /* ★PRUNE1 r2（レビュー）: 印が CLEAN でも、本体がその版のままとは限らない（HOME には fix781 が無く HOME での書き込みは印を DIRTY にしない・
         v292Dfix781Off の端末では印が古い CLEAN のまま残る）。今の本体の V2 hash（端末の中だけ・STORE1b evLiveProofB と同じ導出）＝印の fingerprint のときだけ */
      return new Promise(function (res) { loadCC2(function (ok) { res(ok); }); }).then(function (ok) {
        if (!ok) return pwhy('no-cc2');
        return backupHashes(id, bodyRaw).then(function (r) {
          if (r.why) return pwhy(r.why);
          if (r.hs.indexOf(mpP.fp) < 0) return pwhy('body-not-in-cloud');
          if (g(SLOT_PRE + id) !== bodyRaw || markerProof(id, g(MK_PRE + id)).fp !== mpP.fp) return pwhy('changed-during-check');
          for (var pz = 0; pz < todo.length; pz++) { var ip = todo[pz]; ip.covered = true; ip.h = mpP.fp; ip.vault = vault; ip.prune = true; ip.bodyRaw = bodyRaw; }
          return items;
        });
      });
    }
    var hp = new Promise(function (res) { loadCC2(function (ok) { res(ok); }); }).then(function (ok) {
      if (!ok) { todo.forEach(function (it) { it.why = 'no-cc2'; }); return; }
      return todo.reduce(function (p, it) { return p.then(function () { return backupHashes(id, it.data).then(function (r) { if (r.why) it.why = r.why; else { it.hs = r.hs; it.cs = r.cs; it.strs = r.strs; it.di = r.dep; } }); }); }, Promise.resolve());
    });
    return hp.then(function () {
      var need = todo.filter(function (it) { return !it.why; }); if (!need.length) return items;
      sum.cloudReads++;
      return cloudHashes(id).then(function (cr) {
        for (var z = 0; z < need.length; z++) { var it = need[z];
          if (cr.why) { it.why = cr.why; continue; }
          var hit = null; for (var y = 0; y < it.hs.length; y++) if (cr.set[it.hs[y]] === 1) { hit = it.hs[y]; break; }
          if (hit) { it.covered = true; it.h = hit; it.vault = vault; } else it.why = cr.partial ? 'not-in-cloud-partial' : 'not-in-cloud'; }
        if (cr.why === 'cloud-empty' || cr.why === undefined) return b2Judge(id, need, vault, sum).then(function () { return items; });
        return items;
      });
    });
    }   /* judgeBody */
  }

  /* ---- B2: クラウドに同じ版が無い控えを「預けられるか」（読むだけ） ---- */
  /* ★RESTORE1 r4 と同じ文（試験で RESTORE1 の文と一致を確かめる）: いまのクラウドの版にいる人物が全員、選んだ版にいるか */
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
  /* ---- ここまで RESTORE1 と同じ ---- */
  function censusOn() { try { return /[?&]census=1(&|$)/.test(String(root.location.search || '')); } catch (e) { return false; } }   /* home.html の ?census=1 の行と同じ式 */
  function utf8Len(s) { try { return new root.TextEncoder().encode(String(s)).length; } catch (e) { return -1; } }
  function recOf(c) { return { schema: 2, title: c.title, deleted: c.deleted === true, body: c.body, sidecar: c.sidecar }; }   /* fix697 canonicalCommit の rec と同じ組み方 */
  /* クラウドのいまの版（getstory 1 回）。{ title, record } / { why } */
  function cloudCurrent(id) {
    var W = root.__v292Dfix697; if (!W || typeof W.getStoryV2Once !== 'function') return Promise.resolve({ why: 'cur-port-unavailable' });
    return new Promise(function (res) {
      try { W.getStoryV2Once(id, function (r, e) {
        try { var j = r && r.j;
          if (e || !r) return res({ why: 'cur-unavailable' });
          if (r.status === 404) return res({ why: 'cur-not-found' });
          if (r.status !== 200 || !j || j.ok !== true || (j.id != null && String(j.id) !== id)) return res({ why: 'cur-unavailable' });
          if (String(j.authority || 'shadow') !== 'canonical') return res({ why: 'not-canonical' });
          if (j.deleted) return res({ why: 'cur-deleted' });
          var sc = (typeof j.recordSchema === 'number') ? j.recordSchema : ((j.record && j.record.schema === 2) ? 2 : 1);
          if (sc !== 2 || !isObj(j.record)) return res({ why: 'cur-not-schema2' });
          res({ title: j.record.title == null ? '' : String(j.record.title), record: j.record });
        } catch (e2) { res({ why: 'cur-threw' }); }
      }); } catch (e3) { res({ why: 'cur-threw' }); }
    });
  }
  /* need = この物語の照合した控え（covered 以外が not-in-cloud / cloud-empty）。it.dep = { rec, hash } か it.b2why */
  function b2Judge(id, need, vault, sum) {
    var todo = need.filter(function (it) { return !it.covered && (it.why === 'not-in-cloud' || it.why === 'cloud-empty'); });
    if (!todo.length || b2Off()) return Promise.resolve();
    var kw = function (w) { todo.forEach(function (it) { it.b2why = w; }); return Promise.resolve(); };
    if (vault) return kw('vault');
    var mp = markerProof(id, g(MK_PRE + id)); if (!mp.fp) return kw(mp.why);   /* 同期の印が CLEAN でない → 預けない */
    if (!b2On(id) && !censusOn()) return kw('unchecked');   /* getstory（本文を丸ごと）は試験の鍵の物語か ?census=1 のときだけ読む */
    sum.curReads++;
    return cloudCurrent(id).then(function (cur) {
      if (cur.why) return kw(cur.why);
      for (var i = 0; i < todo.length; i++) { var it = todo[i], c = it.cs && it.cs[it.di], h = it.hs && it.hs[it.di], s = it.strs && it.strs[it.di];
        if (!c || !h) { it.b2why = 'no-record'; continue; }
        var rec = recOf(c);
        if (rec.title !== cur.title || castMissing(cur.record, rec)) { it.b2why = 'not-restorable'; continue; }
        var bl = utf8Len(s); if (typeof s !== 'string' || bl < 0 || bl > B2_MAX_BYTES || s.length > B2_MAX_CHARS) { it.b2why = 'too-large'; continue; }
        it.dep = { rec: rec, hash: h, fp: mp.fp };   /* fp = 戻せるかを確かめた時の CLEAN の印（送る前に同じかを見る） */
      }
    });
  }
  /* 全部の物語を 1 つずつ → Promise<{ sum, plan }>（plan は消す道だけが使う・外へ出さない） */
  function survey(opt) {
    opt = opt || {};
    var sum = { v: 1, at: 0, on: true, covered: 0, coveredChars: 0, kept: {}, byKind: { gen: 0, guard: 0, saveto: 0, pull: 0 }, stories: 0, cloudReads: 0, vaultStories: 0, vaultPath: vaultPathOn(), dryRun: opt.release !== true,
      b2: b2Off() ? 'kill' : 'on', lockReads: 0, deposit: 0, depositChars: 0, depByKind: { gen: 0, guard: 0, saveto: 0, pull: 0 }, b2kept: {}, curReads: 0 };   /* ★B2: 預けられる（数だけ） */
    var cs = candidates(), plan = [], plan2 = []; if (cs.bad) bump(sum.kept, 'id-shape', cs.bad);
    var gap = opt.gapMs != null ? opt.gapMs : GAP_MS;
    return cs.order.reduce(function (p, id, k) {
      return p.then(function () {
        if (!who().on) { cs.by[id].forEach(function () { bump(sum.kept, 'stopped'); }); return; }
        sum.stories++;
        return judgeStory(id, cs.by[id], sum).then(function (items) {
          for (var i = 0; i < items.length; i++) { var it = items[i];
            if (it.covered) { sum.covered++; sum.coveredChars += it.chars; sum.byKind[it.kind] = (sum.byKind[it.kind] || 0) + 1; plan.push({ sid: id, it: it }); }
            else bump(sum.kept, it.why);
            if (it.dep) { sum.deposit++; sum.depositChars += it.chars; sum.depByKind[it.kind] = (sum.depByKind[it.kind] || 0) + 1; plan2.push({ sid: id, it: it }); }
            else if (it.b2why) bump(sum.b2kept, it.b2why); }
        }, function () { cs.by[id].forEach(function () { bump(sum.kept, 'threw'); }); }).then(function () {
          if (k < cs.order.length - 1 && gap > 0) return new Promise(function (z) { root.setTimeout(z, gap); });
        });
      });
    }, Promise.resolve()).then(function () { sum.at = Date.now(); return { sum: sum, plan: plan, plan2: plan2 }; });
  }

  function publish(s) { st.last = s; var ls = listeners.slice(); for (var i = 0; i < ls.length; i++) { try { ls[i](s); } catch (e) {} } }
  /* dry-run（数えるだけ・何も書かない・何も消さない）。cb({ covered, coveredChars, kept, byKind, … }) — id・題名・hash は入らない */
  function dryRun(cb, opt) {
    var done = function (s) { if (typeof cb === 'function') { try { cb(s); } catch (e) {} } return s; };
    var w = who(); if (!w.on) return Promise.resolve(done({ v: 1, on: false, why: w.why, at: Date.now() }));
    if (st.busy) return Promise.resolve(done({ v: 1, on: true, busy: true, at: Date.now() }));
    st.busy = true; st.runs++;
    return survey(opt).then(function (r) { st.busy = false; publish(r.sum); return done(JSON.parse(JSON.stringify(r.sum))); },
      function () { st.busy = false; st.err++; var s = { v: 1, on: true, err: 'threw', at: Date.now() }; publish(s); return done(s); });
  }

  /* ---- 消す道（BKB_DELETE_GO = false で出荷・試験だけ） ---- */
  function openElsewhere(sid) {
    try { var L = root.navigator && root.navigator.locks; if (!L || typeof L.query !== 'function') return Promise.resolve('locks-unavailable');
      return L.query().then(function (q) { var nm = 'chronicle:story-open:' + sid, a = [].concat((q && q.held) || [], (q && q.pending) || []);
        for (var i = 0; i < a.length; i++) if (a[i] && a[i].name === nm) return 'open-elsewhere'; return null; }, function () { return 'locks-query-failed'; });
    } catch (e) { return Promise.resolve('locks-query-failed'); }
  }
  function genSame(x, it) { return !!x && typeof x === 'object' && x.h === undefined && x.t === it.t && x.turns === it.turns && x.data === it.data; }
  function releaseOne(sid, it, a, cur) {
    if (!deleteOn()) return Promise.resolve('off');
    return dropOne(sid, it, a, cur, it.h, false);
  }
  /* 1 つの控えを外す（段階 B: 確かめた hash = it.h / B2: 預けて読み戻した hash・proof に b2:true）。消す直前の確認は両方で同じ */
  function dropOne(sid, it, a, cur, hash, b2) {
    if (b2 ? !b2On(sid) : !deleteOn()) return Promise.resolve('off');
    if (it.kind === 'pull' && (b2 || it.prune !== true || BKB_PRUNE_GO !== true)) return Promise.resolve('pull-prune-only');   /* ★PRUNE1 r4 */
    if (acct() !== a) return Promise.resolve('account-changed');
    if (!liveOnly(sid)) return Promise.resolve('not-live');
    var vaultNow = function () { var vw = vaultWhy(sid); if (vw && !(vw === 'vault' && it.vault === true && vaultPathOn())) return vw === 'vault' ? 'vault-skipped' : vw;
      if (!vw && it.vault === true) return 'vault-changed'; return it.vault === true ? (passWhy(sid) || vaultV2Why(sid)) : null; };
    var vn1 = vaultNow(); if (vn1) return Promise.resolve(vn1);
    var pruneWhy = function () { if (it.prune !== true) return null; var mpD = markerProof(sid, g(MK_PRE + sid)); if (!mpD.fp) return mpD.why; if (mpD.fp !== it.h) return 'marker-moved';
      return g(SLOT_PRE + sid) === it.bodyRaw ? null : 'body-changed'; };   /* ★PRUNE1: 消す直前にも、印が同じ fingerprint の CLEAN・本体が確かめた時のまま */
    var hw1 = holdWhy(sid); if (hw1) return Promise.resolve(hw1);   /* ★PRUNE1 r3（M1・L1）: 消す直前にも */
    var pw1 = pruneWhy(); if (pw1) return Promise.resolve(pw1);
    return openElsewhere(sid).then(function (ow) {
      if (ow) return ow;
      var vn2 = vaultNow(); if (vn2) return vn2;   /* ★PRUNE1 r2: Web Locks の照会を待つ間に Vault が閉じた・印や本体が動いた → 残す */
      var pw2 = pruneWhy(); if (pw2) return pw2;
      var hw2 = holdWhy(sid); if (hw2) return hw2;   /* ★PRUNE1 r3: Lock の照会を待つ間に戻すための記録ができた → 残す */
      var bodyRaw = g(SLOT_PRE + sid); if (bodyRaw == null) return 'body-missing';
      var bn = turnsN(J(bodyRaw, null)); if (bn < 0) return 'body-unreadable'; if (it.kind !== 'pull' && bn < it.n) return 'body-behind';   /* ★PRUNE1 r4: 'pull' は本体より長くてもよい */
      var expect = Object.prototype.hasOwnProperty.call(cur, it.key) ? cur[it.key] : it.keyRaw;
      var raw = g(it.key);                                     /* ★GPT #127-ZQ: 消す直前に生の値を読み直して比べる */
      if (raw == null) return 'gone';
      if (raw !== expect) return 'changed';
      if (it.kind === 'gen') {
        var arr = J(raw, null); if (!isArr(arr)) return 'gen-unreadable';
        var at = -1; for (var i = 0; i < arr.length; i++) if (genSame(arr[i], it)) { at = i; break; }
        if (at < 0) return 'gen-entry-gone';
        var keep = arr.slice(0, at).concat(arr.slice(at + 1)), nv = JSON.stringify(keep);
        if (g(it.key) !== raw) return 'changed';
        try { root.localStorage.setItem(it.key, nv); } catch (eW) { return 'write-failed'; }   /* fix228 / BKLESS1 r2 と同じ書き方（同じ鍵・配列の更新） */
        if (g(it.key) !== nv) return 'readback-mismatch';
        cur[it.key] = nv; return { ok: true, chars: raw.length - nv.length };
      }
      var I = root.__v292Dfix562, G = root.__v292Dfix569;
      if (!I || typeof I.bkless1bArm !== 'function' || typeof I.bkless1bDisarm !== 'function' || typeof I.deletePolicy !== 'function' || typeof I._a1Fnv !== 'function') return 'gate-unavailable';
      if (!G || typeof G.tryDeleteExact !== 'function') return 'gate-unavailable';
      var fnv = I._a1Fnv(raw), armed = null;
      try {
        var proof = { v: 1, kind: 'BKLESS1B', storyId: sid, key: it.key, bytes: raw.length, fnv: fnv, hash: hash, covered: true, accountId: a, armedAt: Date.now() };
        if (b2) proof.b2 = true;   /* ★B2: fix562 は BKB_DELETE_GO ではなく b2On(storyId) で登録する */
        if (it.kind === 'pull') proof.pull = true;   /* ★PRUNE1 r4: fix562 は 'pull' の形のキーを proof.pull:true（b2 でない）のときだけ受ける */
        armed = I.bkless1bArm(proof);
        if (!armed) return 'arm-refused';
        var pol = null; try { pol = I.deletePolicy({ key: it.key, value: raw, intent: INTENT, bkless1bProof: armed }); } catch (eP) { pol = null; }
        if (!pol || pol.allow !== true) return 'policy-' + String(pol && (pol.bkless1bWhy || pol.code) || 'threw');
        var rr = null; try { rr = G.tryDeleteExact({ key: it.key, expectedBytes: raw.length, expectedHash: fnv, intent: INTENT, path: 'BKLESS1B', reason: 'bkless1b-release ' + it.kind }); } catch (eG) { rr = null; }
        return (rr && rr.deleted === true) ? { ok: true, chars: it.key.length + raw.length } : 'gate-' + String(rr && rr.code || 'threw');
      } finally { try { I.bkless1bDisarm(); } catch (eD) {} }
    });
  }

  /* ---- B2: 預けて外す（BKB2_GO = false で出荷・試験の鍵の物語だけ） ---- */
  function call697(fn) { return new Promise(function (res) { try { fn(function (r, e) { res({ r: r || null, e: e || null }); }); } catch (ex) { res({ r: null, e: 'THREW' }); } }); }
  function rawSame(it, cur) {   /* 生の値を読み直して、調べた時と同じか（世代は同じ項目がまだ配列にあるか）。null = 同じ */
    var expect = Object.prototype.hasOwnProperty.call(cur, it.key) ? cur[it.key] : it.keyRaw, raw = g(it.key);
    if (raw == null) return 'gone'; if (raw !== expect) return 'changed';
    if (it.kind === 'gen') { var arr = J(raw, null); if (!isArr(arr)) return 'gen-unreadable'; for (var i = 0; i < arr.length; i++) if (genSame(arr[i], it)) return null; return 'gen-entry-gone'; }
    return null;
  }
  function markerWhy(sid, it) {   /* 同期の印が CLEAN のまま・調べた時と同じ fingerprint か。null = 同じ */
    var mp = markerProof(sid, g(MK_PRE + sid)); if (!mp.fp) return 'unsynced';
    return (it.dep && typeof it.dep.fp === 'string' && mp.fp === it.dep.fp) ? null : 'marker-moved';
  }
  function depositOne(sid, it, a, cur) {
    if (!b2On(sid)) return Promise.resolve('off');
    if (acct() !== a) return Promise.resolve('account-changed');
    if (st.b2Sent >= B2_MAX) return Promise.resolve('cap');
    if (!liveOnly(sid)) return Promise.resolve('not-live');
    var vw = vaultWhy(sid); if (vw) return Promise.resolve(vw === 'vault' ? 'vault-skipped' : vw);
    var mw = mineWhy(sid); if (mw) return Promise.resolve(mw);
    var mw2 = markerWhy(sid, it); if (mw2) return Promise.resolve(mw2);
    var W = root.__v292Dfix697; if (!W || typeof W.putDevOldOnce !== 'function' || typeof W.historyReadOnce !== 'function') return Promise.resolve('port-unavailable');
    var dep = it.dep, h = dep.hash, sent = null;
    return openElsewhere(sid).then(function (ow) {
      if (ow) return ow;
      var rw = rawSame(it, cur); if (rw) return rw;
      if (!b2On(sid)) return 'off';
      var mw3 = markerWhy(sid, it); if (mw3) return mw3;
      st.b2Sent++; sent = 1;
      var body = { id: sid, record: dep.rec, deviceHash: h };
      if (typeof it.at === 'number' && isFinite(it.at) && it.at > 0 && it.at <= Date.now()) body.savedAt = Math.floor(it.at);
      return call697(function (cb) { W.putDevOldOnce(body, cb); }).then(function (o) {
        var r = o.r, j = r && r.j;
        if (o.e || !r) return 'net-' + String(o.e || 'none').slice(0, 20);
        if (r.status !== 200 || !j || j.ok !== true) return 'srv-' + String((j && j.errorCode) || r.status).slice(0, 30);
        if (j.serverHash !== h) return 'server-hash-differs';
        var dup = j.dup === true, kind = 'devold';
        if (dup && j.kind !== 'devold') return 'dup-not-devold';   /* 間引きで消える kind（'last' など）の dup は受けない＝控えを残す */
        if (j.kind !== 'devold' || (!dup && j.dup !== false)) return 'answer-shape';
        if (typeof j.rev !== 'number' || !isFinite(j.rev)) return 'answer-shape';
        if (dup) st.b2Dup++; else st.b2Deposited++;
        /* 読み戻し: listhistory に kind 'devold'・同じ rev・serverHash の行 */
        return call697(function (cb) { W.historyReadOnce('listhistory', sid, null, cb); }).then(function (o2) {
          var r2 = o2.r, j2 = r2 && r2.j;
          if (o2.e || !r2 || r2.status !== 200 || !j2 || j2.ok !== true || !isArr(j2.history) || (j2.id != null && String(j2.id) !== sid)) return 'readback-unavailable';
          var seen = false;
          for (var i = 0; i < j2.history.length; i++) { var row = j2.history[i], rh = row && (row.serverHash != null ? row.serverHash : row.hash);
            if (row && rh === h && String(row.kind) === kind && row.rev === j.rev) { seen = true; break; } }
          if (!seen) return 'readback-missing';
          var rw2 = rawSame(it, cur); if (rw2) return rw2;   /* 生の値を読み直して同じ（外す直前にも dropOne がもう一度比べる） */
          return dropOne(sid, it, a, cur, h, true);
        });
      });
    }).then(function (x) { return { x: x, sent: sent }; });
  }
  /* 預けて外す（BKB2_GO と試験の鍵がそろったときだけ）。cb({ ok, sent, deposited, dup, released, releasedChars, refused }) — id・hash は入らない */
  function depositOld(cb, opt) {
    var done = function (r) { if (typeof cb === 'function') { try { cb(r); } catch (e) {} } return r; };
    var w = who(); if (!w.on) return Promise.resolve(done({ ok: false, code: 'off', why: w.why }));
    if (!b2Armed()) return Promise.resolve(done({ ok: false, code: 'off', why: BKB2_GO !== true ? 'b2-hold' : (b2Off() ? 'b2-kill' : 'b2-no-key') }));
    if (st.busy) return Promise.resolve(done({ ok: false, code: 'busy' }));
    var a = acct(); if (!a) return Promise.resolve(done({ ok: false, code: 'no-account' }));
    st.busy = true; st.runs++; st.b2Runs++;
    var out = { ok: true, sent: 0, deposited: 0, dup: 0, released: 0, releasedChars: 0, refused: {} }, cur = {}, d0 = st.b2Deposited, u0 = st.b2Dup, sum = null;
    var o2 = {}; for (var k0 in (opt || {})) o2[k0] = opt[k0]; o2.release = true;
    return survey(o2).then(function (r) {
      sum = r.sum;
      return r.plan2.reduce(function (p, e) { return p.then(function () {
        if (!b2On(e.sid)) { bump(out.refused, 'not-this-story'); return; }
        return depositOne(e.sid, e.it, a, cur).then(function (y) { var x = y && y.x !== undefined ? y.x : y; if (y && y.sent) out.sent++;
          if (x && x.ok) { out.released++; out.releasedChars += x.chars; } else bump(out.refused, x); }, function () { bump(out.refused, 'threw'); }); }); }, Promise.resolve());
    }).then(function () {
      st.busy = false; out.deposited = st.b2Deposited - d0; out.dup = st.b2Dup - u0;
      st.b2Released += out.released; st.b2ReleasedChars += out.releasedChars; for (var k in out.refused) bump(st.b2Refused, k, out.refused[k]);
      if (sum) { sum.b2run = JSON.parse(JSON.stringify(out)); publish(sum); }
      return done(out);
    }, function () { st.busy = false; st.err++; return done({ ok: false, code: 'threw' }); });
  }
  /* 確かめた控えを 1 つずつ消す（BKB_DELETE_GO が false なら何もしない）。cb({ released, releasedChars, refused }) */
  function releaseCovered(cb, opt) {
    var done = function (r) { if (typeof cb === 'function') { try { cb(r); } catch (e) {} } return r; };
    if (!deleteOn()) return Promise.resolve(done({ ok: false, code: 'off', why: (BKB_DELETE_GO !== true && BKB_PRUNE_GO !== true) ? 'delete-hold' : who().why }));
    if (st.busy) return Promise.resolve(done({ ok: false, code: 'busy' }));
    var a = acct(); if (!a) return Promise.resolve(done({ ok: false, code: 'no-account' }));
    st.busy = true; st.releases++;
    var out = { ok: true, released: 0, releasedChars: 0, refused: {} }, cur = {}, sum = null;
    var o2 = {}; for (var k0 in (opt || {})) o2[k0] = opt[k0]; o2.release = true;
    return survey(o2).then(function (r) {
      sum = r.sum;
      return r.plan.reduce(function (p, e) { return p.then(function () { return releaseOne(e.sid, e.it, a, cur).then(function (x) {
        if (x && x.ok) { out.released++; out.releasedChars += x.chars; } else bump(out.refused, x); }, function () { bump(out.refused, 'threw'); }); }); }, Promise.resolve());
    }).then(function () { st.busy = false; st.released += out.released; st.releasedChars += out.releasedChars; for (var k in out.refused) bump(st.refused, k, out.refused[k]);
      if (sum) publish(sum);   /* ★PRUNE1 r2: 消し終わってから知らせる（?census=1 の行に消した数が入る） */
      return done(out); },
      function () { st.busy = false; st.err++; return done({ ok: false, code: 'threw' }); });
  }

  /* ---- ?census=1 の 1 行（数だけ） ---- */
  function line(s) {
    if (!s) return '';
    if (s.on === false) return '［古い控えの照合］動いていない（' + String(s.why || '-') + '）';
    if (s.err) return '［古い控えの照合］途中で止まった（' + String(s.err) + '）';
    var K = function (x) { return Math.round((x || 0) / 1024) + 'K'; }, kp = s.kept || {}, ks = Object.keys(kp).sort(function (x, y) { return kp[y] - kp[x]; }).map(function (k) { return k + ' ' + kp[k]; });
    var bk = s.byKind || {};
    var rl = st.releases ? ('／消した古い控え: ' + st.released + ' 件・約 ' + K(st.releasedChars) + ' 字' + (Object.keys(st.refused).length ? '（残した: ' + Object.keys(st.refused).map(function (k) { return k + ' ' + st.refused[k]; }).join('・') + '）' : '')) : '';
    return (BKB_PRUNE_GO === true ? '消してよい古い控え（今の版はクラウドに保存済み）: ' : 'クラウドと同じと確かめられた古い控え: ') + (s.covered || 0) + ' 件・約 ' + K(s.coveredChars) + ' 字' + (st.releases ? '' : '（まだ消していません）') + rl
      + '（世代 ' + (bk.gen || 0) + '・上書き前 ' + (bk.guard || 0) + '・別の物語へ保存 ' + (bk.saveto || 0) + '・置き換え前 ' + (bk.pull || 0) + '）'
      + '／確かめられず残す: ' + (ks.length ? ks.join('・') : 'なし') + '／物語 ' + (s.stories || 0) + '・照会 ' + (s.cloudReads || 0) + (s.vaultPath ? '・Vault の道 ON（' + (s.vaultStories || 0) + '）' : '')
      + (BKB_PRUNE_GO === true && !s.b2run ? '' : b2line(s));   /* ★PRUNE1: 預ける道は動かない（数えない）ので出さない */
  }
  function b2line(s) {   /* ★B2: 預けられる件数と字数（数と理由コードだけ） */
    if (s.b2 === 'kill') return '／クラウドへ預ける道: OFF（kill）';
    if (s.b2 !== 'on') return '';
    var K = function (x) { return Math.round((x || 0) / 1024) + 'K'; }, kp = s.b2kept || {}, ks = Object.keys(kp).sort(function (x, y) { return kp[y] - kp[x]; }).map(function (k) { return k + ' ' + kp[k]; });
    var t = '／クラウドへ預けられる古い控え: ' + (s.deposit || 0) + ' 件・約 ' + K(s.depositChars) + ' 字' + (ks.length ? '（預けられない: ' + ks.join('・') + '）' : '');
    var r = s.b2run; if (r) { var rf = r.refused || {}, rs = Object.keys(rf).map(function (k) { return k + ' ' + rf[k]; });
      t += '／預けた ' + (r.deposited || 0) + '・同じ版あり ' + (r.dup || 0) + '・外した ' + (r.released || 0) + ' 件（約 ' + K(r.releasedChars) + ' 字）' + (rs.length ? '・残した: ' + rs.join('・') : ''); }
    else t += '（まだ預けていません）';
    return t;
  }
  function onSummary(fn) { if (typeof fn !== 'function') return; if (st.last) { try { fn(st.last); } catch (e) {} } listeners.push(fn); }

  /* ---- HOME での自動（ひまなとき・この表示で 1 回・dry-run だけ） ---- */
  var kicked = false, tries = 0;
  function onHome() { try { var p = String(root.location.pathname || ''); return !/[?&]story=/.test(String(root.location.search || '')) && /home\.html$|\/home$|\/$/.test(p); } catch (e) { return false; } }
  function kick() {
    if (kicked) return;
    var w = who();
    if (!w.on) { if (w.why === 'no-account' && ++tries <= TRIES) { root.setTimeout(kick, RETRY_MS); return; } kicked = true; st.auto = { at: Date.now(), code: 'off', why: w.why }; publish({ v: 1, on: false, why: w.why, at: Date.now() }); return; }
    var hidden = false; try { hidden = !!root.document.hidden; } catch (e) {}
    if (hidden || st.busy) { if (++tries <= TRIES) root.setTimeout(kick, RETRY_MS); return; }
    kicked = true; st.auto = { at: Date.now(), code: b2Armed() ? 'run-b2' : (deleteOn() ? 'run-release' : 'run') };
    if (b2Armed()) depositOld(null); else if (deleteOn()) releaseCovered(null); else dryRun(null);   /* ★PRUNE1: 消してよいときは消す（確かめた控えだけ） */   /* ★B2: 定数と試験の鍵がそろったときだけ預ける（ほかは dry-run だけ） */
  }
  function boot() { if (!onHome()) return; var d = +g('v292DfixBKLESS1BDelayMs'); root.setTimeout(kick, d > 0 ? d : DELAY_MS); }

  root.__v292DfixBKLESS1B = { deleteOn: deleteOn, b2On: b2On,
    VER: VERSION, INTENT: INTENT, who: who, dryRun: dryRun, releaseCovered: releaseCovered, depositOld: depositOld, onSummary: onSummary, line: line,
    last: function () { return st.last ? JSON.parse(JSON.stringify(st.last)) : null; },
    status: function () { var o = JSON.parse(JSON.stringify(st)); o.ver = VERSION; o.who = who(); o.deleteGo = BKB_DELETE_GO === true || BKB_PRUNE_GO === true; o.prune = BKB_PRUNE_GO === true; o.vaultPath = vaultPathOn(); o.b2Go = BKB2_GO === true; o.b2 = b2Off() ? 'kill' : (b2Armed() ? 'armed' : 'dry-run'); return o; },
    _t: { shapeOf: shapeOf, lossWhy: lossWhy, nonRecordCfg: nonRecordCfg, backupHashes: backupHashes, castMissing: castMissing, consts: { BKB_DELETE_GO: BKB_DELETE_GO, BKB_VAULT_GO: BKB_VAULT_GO, BKB_PRUNE_GO: BKB_PRUNE_GO, BKB_FOLLOW_OWNER_GO: BKB_FOLLOW_OWNER_GO, BKB2_GO: BKB2_GO } }
  };
  try { if (root.document && root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', boot); else boot(); } catch (e) {}
})(typeof window !== 'undefined' ? window : null);
