/* v292DfixSAVEQ1 — 容量不足で保存できなかったターンを、既存の IndexedDB 控え（chr6_unsynced_recovery / drafts）へ退避する
 *   設計 storestore_design_v1 段 1a ／ SF6 S2c FAIL（満杯のまま閉じるとターンが消える）／ GPT #FUN1-30 GO_WITH_FIXES。
 *
 * ■いつ動くか（書く口）
 *   fix543 が「物語本文（chr6_slot_<id>）の保存が QuotaExceeded で失敗した＝未保存」を記録した直後に、fix543 から
 *   onUnsaved(key, value, err) が呼ばれる（fix543 の外側の wrapper なので fix264b の間引き＋再試行の後の、本当の失敗だけ）。
 *   ここでは記録して予約するだけ。実際の退避は 60ms 後（同じ S.save の中の連続失敗をまとめる）。
 * ■退避の条件（1 つでも欠けたら書かない＝今まで通りの警告だけ。理由コードを残す）
 *   ・kill（v292DfixSAVEQ1Off='1'）でない／失敗が quota／key がこの document の物語（fix694 権限キー）で、'default' でない
 *   ・メモリ側（失敗した本文）にディスクと食い違うターンがある（fix945 と同じ「最初に食い違うターン」から後ろ）
 *   ・RESCUE1 の prepare() が通る＝アカウントが分かって一致している・Vault で見えてよい（hidden / 不明は書かない）
 * ■レコード（fix781 の Recovery Draft と同じ形 ＋ kind:'SAVEQ1'・rescue: RESCUE1 の控えの形）
 *   id = 'saveq1_<story>_<fromTurn>_<未保存ターンの中身の指紋>'。同じ中身＝同じ id（重複しない）、違う中身＝別の id（GPT #FUN1-34-1）。
 *   書き込みは add() だけ（put しない）＝既存の控え・fix781 の衝突下書きを置き換えない。件数上限 20 に達したら古いものを消さずに「作れませんでした」。
 *   base = fix781 marker の lastConfirmed（serverRev / fingerprint）。snapshot = { chr6_slot_<id>: 失敗した本文そのもの }。
 *   put → transaction の complete を待つ → 読み戻して照合（id・指紋・長さ）→ それが通ってから初めて「控えに残しました」と出す。
 *   IndexedDB も失敗したら：ターンはメモリのまま・fix543 の未保存表示もそのまま（何も消さない）・理由コードを記録して「この端末に控えを作れませんでした。閉じる前に文章をコピーしてください」と添える（8 秒で完了しないときも同じ・IDB_TIMEOUT）。
 *   ★復元は「入力と生成文の控え」（文字だけ）。snapshot（失敗した本文そのもの）は自動では戻さない。
 * ■開き直したとき（読む口。画面は RESCUE1 の既存の帯「保存されなかったターンの控えがあります」）
 *   ・別の document が作った控えだけを出す（同じ document の中では fix543 の帯が出ている）。
 *   ・出す前に、fix705（起動時の getstory＝衝突下書きと同じ経路）が確かめたクラウドの rev / hash / 墓標を見る:
 *       墓標（SERVER_TOMBSTONE）            → 出さない・送らない・控えを捨てる（削除済み＝完全削除の方針）
 *       クラウドの rev/hash = 控えの基準    → 'same'：入力欄に戻せる
 *       クラウドが先へ進んでいる・基準不明 → 'ahead'：控えとして残すだけ（自動では何も送らない・上書きしない）。
 *                                             RESCUE1 の既存の競合時と同じく、読む・コピー・入力欄へ戻して「最新の物語の続きとして」送り直す、だけ。
 *       確かめられない（通信断・認証・保留中・fix705 なし） → 出さない（控えは残す）
 *   ・★控えのターンを S.turns / S.save / 本体 / marker に書き戻す経路は持たない（RESCUE1 と同じ）。
 *   ・消す条件は下の ■消す条件 だけ。
 * ■消す条件（GPT #FUN1-34-2）: (a) クラウド保存の確定＝同じターンが同じ番号で端末の本文にあり、fix781 marker が CLEAN で lastConfirmed.rev が控えの基準より進んだ
 *   (b) 利用者の「この控えを捨てる」（2 回押し） (c) サーバーの墓標（fix705 SERVER_TOMBSTONE）
 *   ＋ RESCUE1 の既存の掃除規則（ログアウト・別アカウント・端末の一覧の削除・期限 14 日・壊れた記録）。Vault で隠れた物語の控えは消さない。
 *   入力欄へ戻しただけ・端末に書けただけ（クラウド未確定）・同じ入力で作り直した後 は「帯に出さない」だけで、控えは残す。
 * ■Vault（T3）: 起動時は key（物語 id）だけ読み、RESCUE1.vaultOf が 'visible' の物語の控えだけ中身を読む。隠れている・未確定は読まない（後の読み込みで扱う）。
 * ■止める: localStorage v292DfixSAVEQ1Off='1' → 新しい控えを作らない・fix543 の空き容量キャッシュの破棄もしない。
 *   作り済みの控えは OFF の後も読めて・捨てられて・掃除される（段の OFF 契約：移したものは回収できる）。
 * ■ログ: 物語の本文は console にも stats にも出さない（id・件数・理由コードだけ）。
 * ■検証口: window.__v292DfixSAVEQ1
 */
(function v292DfixSAVEQ1(){
  'use strict';
  if (typeof window === 'undefined' || window.__v292DfixSAVEQ1) return;
  var TAG = '[v292DfixSAVEQ1]', BUILD = 'saveq1.a';
  var IDB_DB = 'chr6_unsynced_recovery', IDB_STORE = 'drafts', IDB_VER = 1;   /* fix781 と同じ DB・store・version（変えない） */
  var KIND = 'SAVEQ1', IDP = 'saveq1_', WHY = 'SAVEQ1_QUOTA';
  var MAX_REC = 20, TTL = 14 * 24 * 3600 * 1000, MAX_SNAP = 4000000;
  var DOC = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  var isIndex = /\/index(\.html)?$|\/$/.test(location.pathname || '') && !/\/home(\.html)?$/.test(location.pathname || '');

  function f654(){ try { return window.__v292Dfix654 || null; } catch(e){ return null; } }
  function ng(k){ try { var F = f654(), f = F && typeof F._native === 'function' ? F._native('getItem') : null;
    return f ? f.call(localStorage, String(k)) : localStorage.getItem(String(k)); } catch(e){ return null; } }
  function off(){ return ng('v292DfixSAVEQ1Off') === '1'; }

  var st = { calls: 0, runs: 0, written: 0, same: 0, refused: {}, idbFail: {}, swept: {}, loaded: 0, last: null, decisions: {} };
  function bump(o, k){ o[k] = (o[k] || 0) + 1; }
  function last(code, extra){ st.last = { code: code, t: Date.now(), extra: extra || null };
    try { sessionStorage.setItem('v292DfixSAVEQ1_last', JSON.stringify({ code: code, t: st.last.t })); } catch(e){} }

  function fnv(s){ var h = 0x811c9dc5; s = String(s == null ? '' : s); for (var i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return s.length + ':' + h.toString(16); }
  function narr(t){ var n = (t && t.narrative != null) ? t.narrative : ''; if (Array.isArray(n)) n = n.join('\n'); return String(n); }
  function sameInput(t,u){
    return !!t && !!u && (t.inputType||'')===(u.inputType||'') && (t.playerText??'')===(u.playerText??'');
  }
  function sameTurn(t,u){ return sameInput(t,u) && narr(t)===narr(u); }
  function rescueFp(o){return fnv(JSON.stringify([o.storyId,o.acct,o.fromTurn,o.turns]));}
  function intact(r){
    const a=r.rescue, raw=r.snapshot?.['chr6_slot_'+r.storyId]
    return a?.storyId===r.storyId && a.acct===r.acct && Array.isArray(a.turns) &&
      rescueFp(a)===r.recFp && (r.snapshotOmitted || typeof raw==='string' && fnv(raw)===r.bodyFnv)
  }
  function turnsOf(raw){ try { var o = (typeof raw === 'string') ? JSON.parse(raw) : raw; return (o && Array.isArray(o.turns)) ? o.turns : null; } catch(e){ return null; } }
  function docStoryId(){ try { var k = window.__chronicleDocumentStoryKey; if (typeof k === 'string' && k.indexOf('chr6_slot_') === 0) return k.slice(10); } catch(e){} return null; }
  function R1(){ try { var R = window.__v292DfixRESCUE1; return (R && R.armed === true) ? R : null; } catch(e){ return null; } }
  function isQuota(e){ try { if (!e) return false; var n = String(e.name || ''), c = +e.code; return n === 'QuotaExceededError' || n === 'NS_ERROR_DOM_QUOTA_REACHED' || c === 22 || c === 1014 || /quota/i.test(n); } catch(x){ return false; } }

  /* ---------------- IndexedDB（fix781 と同じ開き方。complete を待つ） ---------------- */
  function idbOpen(cb){
    try {
      if (typeof indexedDB === 'undefined' || !indexedDB || !indexedDB.open) return cb(null, 'IDB_NONE');
      var r = indexedDB.open(IDB_DB, IDB_VER);
      r.onupgradeneeded = function(){ try { var db = r.result; if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE, { keyPath: 'id' }); } catch(e){} };
      r.onsuccess = function(){ cb(r.result, null); };
      r.onerror = function(){ cb(null, 'IDB_OPEN_ERROR'); };
      r.onblocked = function(){ cb(null, 'IDB_BLOCKED'); };
    } catch(e){ cb(null, 'IDB_OPEN_THREW'); }
  }
  function idbTx(mode, body, cb){   /* body(store) が request を出す。cb は transaction complete の後だけ ok=true */
    idbOpen(function(db, err){
      if (!db) return cb(false, err || 'IDB_NO_DB');
      var out = null;
      try {
        if (!db.objectStoreNames.contains(IDB_STORE)){ try { db.close(); } catch(e){} return cb(false, 'IDB_NO_STORE'); }
        var tx = db.transaction(IDB_STORE, mode);
        out = body(tx.objectStore(IDB_STORE));
        tx.oncomplete = function(){ try { db.close(); } catch(e){} cb(true, null, out && out.result !== undefined ? out.result : null); };
        tx.onerror = function(){ try { db.close(); } catch(e){} cb(false, 'IDB_TX_ERROR'); };
        tx.onabort = function(){ try { db.close(); } catch(e){} cb(false, 'IDB_TX_ABORT'); };
      } catch(e){ try { db.close(); } catch(_){} cb(false, 'IDB_TX_THREW'); }
    });
  }
  function idbExists(cb){   /* 起動時の読み取りで空の DB を作らない（databases() がある環境だけ判定・無ければ開く） */
    try { if (indexedDB && typeof indexedDB.databases === 'function'){
      indexedDB.databases().then(function(l){ cb((l || []).some(function(d){ return d && d.name === IDB_DB; })); }, function(){ cb(true); }); return; } } catch(e){}
    cb(true);
  }

  /* ---------------- 書く口 ---------------- */
  var pend = null, timer = null, running = false, again = false;
  var MSG_OK = 'このターンは、この端末の控え（保存領域とは別の場所）に残しました。空きを作って［再保存］するか、開き直したあと「保存されなかったターンの控え」から入力を戻せます。';
  var MSG_NG = 'この端末に控えを作れませんでした。閉じる前に文章をコピーしてください。';
  var WATCHDOG_MS = 8000, seq = 0, watch = null;
  function onUnsaved(key, value, err){
    st.calls++;
    try {
      if (!isIndex) return;
      if (!isQuota(err)){ bump(st.refused, 'NOT_QUOTA'); return; }
      if (typeof value !== 'string'){ bump(st.refused, 'NO_VALUE'); return; }
      pend = { key: String(key), value: value, at: Date.now() };
      if (!timer) timer = setTimeout(function(){ timer = null; run(); }, 60);
    } catch(e){}
  }
  var currentCopy, target;
  function bannerNote(kind, code, verified){
    const w = target?.w;
    if (w ? !w.valid() : window.__v292Dfix543?.unsaved?.()?.withdrawn) return;
    if (w) { w.pending=false; w.saved=verified?.id; }
    if (verified && w) {
      currentCopy = verified.id;
      render('withdrawn');
    }
    try {
      var b = document.getElementById('v292-fix545-unsaved'); if (!b) return;
      var n = b.querySelector('[data-saveq1]');
      if (!n){ n = document.createElement('div'); n.setAttribute('data-saveq1', '1'); n.style.cssText = 'flex:1 1 100%;font-size:12px;opacity:.92;text-align:center'; b.appendChild(n); }
      n.setAttribute('data-saveq1-state', kind); n.setAttribute('data-saveq1-code', code || '');
      n.textContent = kind !== 'ok' ? w ? '生成結果の控えを確認できません。入力だけが残ります。' : MSG_NG : (!currentCopy || currentCopy !== verified?.id) ? MSG_OK :
        'この端末に生成結果の控えを保存しました。';
    } catch(e){}
  }
  function refuse(code){ if(target)bannerNote('fail', code); bump(st.refused, code); last(code); try { console.warn(TAG, 'not stored: ' + code); } catch(e){} }
  function fail(code){ bump(st.idbFail, code); last(code); bannerNote('fail', code); try { console.warn(TAG, 'IndexedDB backup failed: ' + code + ' (turn stays in memory, unsaved)'); } catch(e){} }
  function run(){
    if (running){ again = true; return; }
    var p = pend; pend = null; if (!p) return;
    target=p.target; st.runs++;
    if (off()) return refuse('OFF');
    var id = docStoryId();
    if (!id || p.key !== 'chr6_slot_' + id) return refuse('NOT_DOCUMENT_STORY');
    var mem = turnsOf(p.value); if (!mem) return refuse('VALUE_UNPARSABLE');
    var dt = turnsOf(ng(p.key)) || [];
    var base = 0; while (base < mem.length && base < dt.length && sameTurn(mem[base],dt[base])) base++;
    var extra = mem.slice(base);
    if (!extra.length) return refuse('NOTHING_UNSAVED');
    /* TURN_COMMIT の本文書込みの失敗だけ: 失敗した本文がディスクよりターンを多く持つ（= 新しいターンを足した保存）。
       admission の label は外から読めない（fix748 は公開しない）ので、中身で判定する。設定だけの保存の失敗などはここで落ちる。 */
    if (target) {
      const {turn,index,w}=target, t=mem[index]; target={w}
      if (!w.valid()||!t||index!==mem.length-1||dt.length<index||dt.length>mem.length||base!==index||
        !sameTurn(turn,t)) return refuse('CHANGED')
    } else if (mem.length <= dt.length) return refuse('NOT_A_NEW_TURN');
    var R = R1(); if (!R || typeof R.prepare !== 'function') return refuse('NO_RESCUE1');
    /* 入力欄の文は控えに入れない（中身＝未保存のターンだけ。入力欄の文で同じ状態が別の控えに分かれないように） */
    var pr = R.prepare(id, { storyId: id, why: WHY, fromTurn: base, memTurns: mem.length, diskTurns: dt.length, turns: extra, pendingInput: null, build: BUILD });
    if (!pr || !pr.rec) return refuse('RESCUE1_' + String((pr && pr.why) || 'refused').toUpperCase());
    var m = null; try { var G = window.__v292Dfix781; m = G && typeof G.marker === 'function' ? G.marker(id) : null; } catch(e){}
    var lc = m && m.lastConfirmed;
    var schema = 1; try { var F5 = window.__v292Dfix705, s5 = F5 && F5.status && F5.status().state; if (s5 && s5.schema === 2) schema = 2; } catch(e){}
    var snap = {}, snapLen = 0, snapOmit = null;
    if (p.value.length <= MAX_SNAP){ snap[p.key] = p.value; snapLen = JSON.stringify(snap).length; } else snapOmit = 'TOO_BIG';
    var attemptId = DOC + '#' + (++seq);
    var recFp = rescueFp(pr.rec);   /* 時刻を含めない＝同じ未保存状態なら同じ指紋 */
    var now = Date.now();
    var rec = {
      /* fix781 Recovery Draft と同じ欄 */
      /* id = 物語 ＋ 未保存が始まる番号 ＋ 中身の指紋。中身が違えば必ず別の id（既存の控えを置き換えない）。同じ中身なら同じ id（重複しない） */
      id: IDP + id + '_' + pr.rec.fromTurn + '_' + recFp.replace(/[^0-9a-z]/gi, ''),
      storyId: String(id), createdAt: now,
      baseServerRev: (lc && typeof lc.serverRev === 'number') ? lc.serverRev : null,
      baseServerHash: (lc && lc.fingerprint != null) ? String(lc.fingerprint) : null,
      observedServerRev: null, localGeneration: m ? (+m.localGeneration || 0) : null,
      localFingerprint: null,                  /* 未保存の状態は canonical hash を計算できない（ディスクに無い）。bodyFnv で代える */
      dirtyDomains: ['LOCAL_UNSAVED_QUOTA'], schemaVersion: schema, reason: 'SAVEQ1_QUOTA_EXCEEDED', serverRecord: null,
      snapshotLen: snapLen, snapshot: snap, snapshotOmitted: snapOmit,
      /* SAVEQ1 の欄 */
      kind: KIND, v: 1, build: BUILD, doc: DOC, attemptId: attemptId, updatedAt: now,
      /* 中身の種類: rescue = 入力と生成文の控え（画面の「入力欄に戻す」が使うのはこれだけ）。
         snapshot = 失敗した保存が書こうとした本文そのもの（会話カード・分岐候補・状態を含む。自動では戻さない。書き出し／手動の手がかり用） */
      contentKind: 'TURN_TEXT+FAILED_BODY', inTxn: (function(){ try { var A = window.__v292DfixDAdm; return !!(A && A.inTransaction && A.inTransaction()); } catch(e){ return null; } })(), acct: pr.rec.acct, bodyFnv: fnv(p.value), recFp: recFp, rescue: pr.rec
    };
    const sameText=b=>b?.kind===KIND && intact(b) && b.recFp===recFp && b.id===rec.id && b.storyId===id &&
      b.rescue?.acct===pr.rec.acct && b.rescue?.fromTurn===base &&
      JSON.stringify(b.rescue?.turns)===JSON.stringify(pr.rec.turns)
    running = true;
    /* 完了を待つあいだ「控えに残した」とは言わない。WATCHDOG_MS で終わらなければ「作れませんでした」を出す（後で完了したら ok に替わる） */
    if (watch) clearTimeout(watch);
    watch = setTimeout(function(){ watch = null; if (running){ bump(st.idbFail, 'IDB_TIMEOUT'); last('IDB_TIMEOUT'); bannerNote('fail', 'IDB_TIMEOUT'); } }, WATCHDOG_MS);
    var done = function(){ running = false; if (watch){ clearTimeout(watch); watch = null; } if (again){ again = false; if (pend) run(); } };
    /* ★既存の控えは置き換えない（GPT #FUN1-34-1）: 同じ id がもうあれば、中身が同じときだけ「済み」。違えば書かない（ID_COLLISION）。
       書くのは add()（同じ id があれば IndexedDB 自身が断る）。fix781 の衝突下書き・RESCUE1 の控えには触れない（id の接頭辞が違う・put しない）。 */
    idbTx('readonly', function(s){ return s.get(rec.id); }, function(okG, errG, prev){
      if (!okG){ fail(errG || 'IDB_GET_FAILED'); return done(); }
      if (prev){
        if (sameText(prev)){ st.same++; last('OK_SAME'); cache[id] = cache[id] || {}; cache[id][rec.id] = prev; bannerNote('ok', 'OK_SAME', prev); return done(); }
        fail('ID_COLLISION'); return done();
      }
      idbTx('readonly', function(s){ return s.getAllKeys(); }, function(okK, errK, keys){
      if (!okK){ fail(errK || 'IDB_KEYS_FAILED'); return done(); }
      var nQ = (keys || []).filter(function(k){ return String(k).indexOf(IDP) === 0; }).length;
      if (nQ >= MAX_REC){ fail('CAP_REACHED'); return done(); }        /* 古い控えを黙って消して空けることはしない */
      idbTx('readwrite', function(s){ return s.add(rec); }, function(okP, errP){
        if (!okP){ fail(errP || 'IDB_PUT_FAILED'); return done(); }
        /* complete の後で読み戻して照合 */
        idbTx('readonly', function(s){ return s.get(rec.id); }, function(okB, errB, back){
          if (!okB || !back){ fail(errB || 'IDB_READBACK_MISSING'); return done(); }
          var good = sameText(back) && back.bodyFnv === rec.bodyFnv && back.snapshotLen === snapLen &&
                     (snapOmit || (back.snapshot && typeof back.snapshot[p.key] === 'string' && back.snapshot[p.key] === p.value));
          if (!good){ fail('IDB_READBACK_MISMATCH'); return done(); }
          st.written++; last('OK_WRITTEN', { turns: pr.rec.turns.length, fromTurn: pr.rec.fromTurn });
          cache[id] = cache[id] || {}; cache[id][rec.id] = back;
          bannerNote('ok', 'OK_WRITTEN', back);
          try { console.warn(TAG, 'unsaved turn(s) stored in IndexedDB backup: story ' + id + ' turns ' + pr.rec.turns.length + ' from #' + pr.rec.fromTurn); } catch(e){}
          done();
        });
      });
      });
    });
  }
  /* ---------------- 読む口（RESCUE1 から同期で呼ばれる） ---------------- */
  var cache = {};          /* storyId -> { recId: record }（別 document の控えを読み込んだもの＋この document で書いたもの） */
  function uncache(recId){ for (var s in cache) if (cache[s] && cache[s][recId]) delete cache[s][recId]; }
  /* クラウドの今の状態（fix705 が起動時の getstory で確かめたもの）と控えの基準を比べる。判定できなければ null。 */
  function cloudVerdict(rec){
    var F = window.__v292Dfix705; if (!F || typeof F.status !== 'function') return { mode: 'unknown', why: 'no-fix705' };
    var s = null; try { s = F.status(); } catch(e){ return { mode: 'unknown', why: 'fix705-threw' }; }
    if (!s || !s.state || String(s.storyId) !== String(rec.storyId)) return { mode: 'unknown', why: 'fix705-other-story' };
    var S = s.state;
    if (S.error === 'SERVER_TOMBSTONE') return { mode: 'deleted', why: 'server-tombstone' };
    if (S.phase === 'stopped') return { mode: 'unknown', why: 'fix705-stop-' + String(S.error || '') };
    if (S.phase !== 'released' && S.phase !== 'applied') return { mode: 'unknown', why: 'fix705-' + String(S.phase || 'pending') };
    if (S.verdict === 'NOT_FOUND') return { mode: 'same', why: 'no-cloud-row' };
    var rv = (typeof S.serverRev === 'number') ? S.serverRev : null, hv = S.serverHash || null;
    if (rv == null) return { mode: 'unknown', why: 'no-server-rev' };
    if (rec.baseServerRev != null && rec.baseServerRev === rv && rec.baseServerHash && hv && String(rec.baseServerHash) === String(hv)) return { mode: 'same', why: 'cloud-equals-base', rev: rv };
    return { mode: 'ahead', why: (rec.baseServerRev == null ? 'base-unknown' : 'cloud-rev-' + rec.baseServerRev + '>' + rv), rev: rv };
  }
  var decided = {};       /* recId -> verdict（この document で最初に確かめた結果を固定する。この後に自分で進めた rev で 'ahead' に変えない） */
  /* ★消してよい条件 (a)（GPT #FUN1-34-2）: クラウド保存の確定。端末の本文に同じターンがあり、かつ fix781 の marker が CLEAN
     （= 端末の本文 = lastConfirmed のクラウド版）で、lastConfirmed の rev が控えの基準より進んでいる。端末に書けただけでは消さない。 */
  function cloudConfirmed(rec){
    var m = null; try { var G = window.__v292Dfix781; m = G && typeof G.marker === 'function' ? G.marker(rec.storyId) : null; } catch(e){ m = null; }
    var lc = m && m.lastConfirmed;
    if (!m || m.state !== 'CLEAN' || !lc || typeof lc.serverRev !== 'number') return false;
    return rec.baseServerRev == null || lc.serverRev > rec.baseServerRev;
  }
  var hidden = {};
  /* 同じ入力のターンが、控えの番号以降にもう本文にある（入力を戻して送り直した等）→ 帯には出さない。控えは消さない。 */
  function hide(rec, why){ if (!hidden[rec.id]){ hidden[rec.id] = why; bump(st.decisions, why); } }
  function peek(id){
    try {
      var m = cache[id]; if (!m) return null;
      var best = null, dt = turnsOf(ng('chr6_slot_'+id));
      for (var k in m){
        var rec = m[k]; if (!rec || rec.kind !== KIND || !rec.rescue) continue;
        const r=rec.rescue;
      if (rec.storyId!==id || !Number.isSafeInteger(r.fromTurn) || r.fromTurn<0 || !Array.isArray(r.turns) || !r.turns.length) continue;
      if (dt && r.turns.every((t,i)=>sameTurn(t,dt[r.fromTurn+i]))){
        if (cloudConfirmed(rec)) drop(rec.id, 'cloud-confirmed');
        else hide(rec, 'saved-local-pending');
        continue;
      }
      let v;
      if (rec.id!==currentCopy){
        if (rec.doc===DOC) continue;
        if (dt) for (let i=r.fromTurn;i<dt.length;i++) if (sameInput(dt[i],r.turns[0])) { v=cloudVerdict(rec); break; }
        if (v && v.mode!=='same'){ hide(rec, 'applied'); continue; }
      }
      v = decided[rec.id] || v || cloudVerdict(rec);
      if (v.mode !== 'unknown' && !decided[rec.id]){ decided[rec.id] = v; bump(st.decisions, v.mode); }
        if (v.mode === 'deleted'){ drop(rec.id, 'server-deleted'); continue; }   /* (c) サーバーの墓標 */
        if (v.mode === 'unknown') continue;                              /* 確かめられないうちは出さない（控えは残す） */
        if (!best || (rec.updatedAt || 0) > (best.rec.updatedAt || 0)) best = { rec: rec, v: v };
      }
      if (!best) return null;
      var o = JSON.parse(JSON.stringify(best.rec.rescue));
      o.__saveq1 = best.rec.id; o.__saveq1Mode = best.v.mode; o.__saveq1Why = best.v.why;
      return o;
    } catch(e){ return null; }
  }
  function drop(recId, why, cb){
    uncache(recId);
    idbTx('readwrite', function(s){ s['delete'](recId); return null; }, function(ok){ if (ok) bump(st.swept, why); if (cb) cb(!!ok); render('drop'); });
  }
  function discard(id, recId, cb){ if (!cache[id] || !cache[id][recId]) return cb && cb(false); drop(recId, 'discarded', cb); }
  function render(why){ try { var R = R1(); if (R && typeof R.render === 'function') R.render('saveq1-' + why); } catch(e){} }

  /* ---------------- 読み込みと掃除 ---------------- */
  var loading = false;
  /* ★Vault（GPT #FUN1-34 T3）: 控えの中身は、その物語が Vault で「見えてよい」と分かっているときだけ読む。
     まず key だけを読み（key = saveq1_<物語>_<番号>_<指紋>。本文は無い）、見えてよい物語の控えだけ get する。
     隠れている・まだ分からない物語の控えは読まない・消さない（解錠後の次の読み込みで扱う）。fix781 の下書きの key は読まない。 */
  function sidOfKey(k){ var m = /^saveq1_([A-Za-z0-9]+)_/.exec(String(k)); return m ? m[1] : null; }
  function load(why){
    if (loading) return; loading = true;
    var R = R1();
    if (!R || typeof R.vaultOf !== 'function'){ loading = false; bump(st.refused, 'LOAD_NO_RESCUE1'); return; }
    idbExists(function(has){
      if (!has){ loading = false; return; }
      idbTx('readonly', function(s){ return s.getAllKeys(); }, function(okK, errK, keys){
        if (!okK){ loading = false; return; }
        var want = [], skip = { hidden: 0, unknown: 0 };
        (keys || []).forEach(function(k){
          var sid = sidOfKey(k); if (!sid) return;
          var v = R.vaultOf(sid);
          if (v === 'visible') want.push(String(k)); else skip[v === 'hidden' ? 'hidden' : 'unknown']++;
        });
        st.vaultSkipped = skip;
        if (!want.length){ loading = false; cache = {}; render('load-' + why); return; }
        var got = [];
        idbTx('readonly', function(s){ want.forEach(function(k){ var rq = s.get(k); rq.onsuccess = function(){ if (rq.result) got.push(rq.result); }; }); return null; }, function(okG){
          loading = false; if (!okG) return;
          var now = Date.now(), dropIds = [], next = {};
          got.forEach(function(r){
            if (!r || r.kind !== KIND || !intact(r)) return;
            var sid = String(r.storyId || ''), why2 = null;
            if (!/^[A-Za-z0-9]+$/.test(sid) || !r.rescue || r.rescue.storyId !== sid) why2 = 'broken';
            else if (!(r.updatedAt > 0) || now - r.updatedAt > TTL) why2 = 'expired';
            else why2 = R.sweepVerdict ? R.sweepVerdict(sid, r.acct, r.updatedAt) : null;
            if (why2 === 'vault-hidden') why2 = null;                    /* 隠れた物語の控えは消さない（ここには来ないはず） */
            if (why2){ dropIds.push([r.id, why2]); return; }
            (next[sid] = next[sid] || {})[r.id] = r;
          });
          cache = next; st.loaded = got.length;
          if (dropIds.length) idbTx('readwrite', function(s){ dropIds.forEach(function(x){ s['delete'](x[0]); }); return null; }, function(ok){ if (ok) dropIds.forEach(function(x){ bump(st.swept, x[1]); }); });
          render('load-' + why);
        });
      });
    });
  }
  try {
    window.addEventListener('chr:account-me', function(){ load('account-me'); });
    window.addEventListener('chr:account-flags', function(){ load('account-flags'); });
    document.addEventListener('visibilitychange', function(){ if (document.visibilityState === 'visible') load('visible'); });
    setTimeout(function(){ load('boot'); }, 1500);
    setTimeout(function(){ load('boot+6s'); }, 6000);
    window.addEventListener('chr:vault2-blocked', function(){ load('vault2-blocked'); });
    if (isIndex) (function tick(){ setTimeout(function(){ try { if (document.visibilityState !== 'hidden'){
      var sk = st.vaultSkipped; if (sk && (sk.hidden || sk.unknown)) load('tick-vault'); else render('tick'); } } catch(e){} tick(); }, 4000); })();   /* fix705 の判定・Vault の答え（解錠／再表示）を帯へ反映 */   /* fix705 の判定が出たら帯へ反映 */
  } catch(e){}

  window.__v292DfixSAVEQ1 = {
    armed: true, BUILD: BUILD, onUnsaved: onUnsaved,
    withdraw: function(w,turn,index){
      if (pend && pend.key===window.__chronicleDocumentStoryKey && w.valid()) {
        pend.target={turn,index,w}; w.pending=true;
      }
    }, peek: peek, discard: discard, reload: function(){ load('manual'); },
    off: off,
    /* 本文は返さない */
    list: function(){ var o = []; for (var s in cache) for (var k in cache[s]){ var r = cache[s][k]; o.push({ id: r.id, storyId: r.storyId, turns: r.rescue && r.rescue.turns ? r.rescue.turns.length : 0, fromTurn: r.rescue ? r.rescue.fromTurn : null, baseRev: r.baseServerRev, mine: r.doc === DOC, decided: decided[r.id] || null }); } return o; },
    status: function(){ return { build: BUILD, page: isIndex ? 'index' : 'other', off: off(), doc: DOC, stats: JSON.parse(JSON.stringify(st)) }; }
  };
  try { console.log(TAG, 'loaded (kill=v292DfixSAVEQ1Off=1)'); } catch(e){}
})();
