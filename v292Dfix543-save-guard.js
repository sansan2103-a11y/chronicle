// Chronicle TRPG - v292Dfix543: 保存の失敗を「無言」にしない
// ────────────────────────────────────────────────────────────
// 症状(2026-07-25・実測で発見):
//   localStorage が **4.97MB / 588鍵** まで肥大し、**空きが 26KB しかなかった**。
//   物語は 1ターンあたり約 2.9KB 増えるので、あと9ターンほどで保存が失敗する状態だった。
//   ところが index.html の保存はこう書かれている:
//       set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
//   → **QuotaExceededError を握りつぶす**。ターンは生成されて画面にも出るのに保存されず、
//     リロードすると消えている。**例外も警告も出ないので気づけない。**
//   これは同日の fix539(状態Sの取得が無言で空振りする)と**まったく同じ型**の事故。
//
// 方針(今日の方針と同じ): **挙動は変えない。観測できるようにするだけ。**
//   ・localStorage.setItem をラップし、**失敗したときだけ**記録して警告し、
//     **例外はそのまま投げ直す**(既存の呼び出し側は catch しているので挙動は不変)。
//   ・物語の保存(chr6 / chr6_slot_*)が失敗したときは、画面にもトーストを出す(1回だけ)。
//   ・失敗する前に気づけるよう、**空き容量が閾値を下回ったら**先に警告する。
//   ・fix419c の教訓: 内側関数の own props を全継承する(fix490 の __f490 等を隠さない)。
//
// 読出: window.__v292Dfix543.stats() / .headroom() / .recent()
//       ★fix696: .headroomIsLowerBound() / .headroomText() / .headroomStatus()
//       ★fix696: headroom() は LOW_WATER 以上のとき **exact ではなく lower bound** を返す
// OFF : localStorage v292Dfix543Off='1'
(function v292Dfix543(){
  'use strict';
  if (window.__v292Dfix543Active) return;
  window.__v292Dfix543Active = true;
  var TAG = '[v292Dfix543:save-guard]';
  var LOW_WATER = 200 * 1024;   /* 空きがこれを下回ったら先に警告する(物語 約70ターン分) */

  function off(){ try { return localStorage.getItem('v292Dfix543Off') === '1'; } catch(e){ return false; } }
  function isStoryKey(k){ return typeof k === 'string' && (k === 'chr6' || k.indexOf('chr6_slot_') === 0); }

  var stats = { failures: 0, storyFailures: 0, lowWaterWarnings: 0, lastFailure: null };
  var recent = [];       /* 上限20件。鍵名・大きさ・エラー名だけ。**本文は入れない** */
  var warned = {};
  var lowWarnedAt = 0;

  var PROBE_KEY = '__v543hp';
  function note(key, size, err, val){
    try {
      /* ★fix543b(実機で発覚): 空き容量の推定は setItem を意図的に失敗させて測るので、
         そのプローブ自身の失敗を数えてしまっていた(実測: failures=34 が全部プローブ)。
         自分のノイズで診断が埋まると、本物の保存失敗に気づけない。除外する。 */
      if (key === PROBE_KEY) return;
      stats.failures++;
      if (isStoryKey(key)) stats.storyFailures++;
      var rec = { key: String(key).slice(0, 48), bytes: size,
                  errorName: (err && err.name) ? String(err.name) : '',
                  keys: (function(){ try { return localStorage.length; } catch(e){ return -1; } })(),
                  ts: Date.now() };
      stats.lastFailure = rec;
      recent.push(rec); while (recent.length > 20) recent.shift();
      var w = 'fail:' + rec.key;
      if (!warned[w]){
        warned[w] = 1;
        try { console.warn(TAG, '★保存に失敗した(無言にしない):', rec.key, rec.bytes + 'B', rec.errorName); } catch(e){}
      }
      if (isStoryKey(key)){
        /* ★fix545: 「一生に1回」ではなく**失敗エピソードごとに1回**(GPT裁定)。
           同じ物語の保存が成功したらエピソードを閉じ、次に失敗したらまた知らせる。 */
        if (!unsaved.active){
          unsaved.active = true; unsaved.key = String(key); unsaved.since = Date.now(); unsaved.count = 0;
        }
        unsaved.count++;
        /* ★SAVEQ1(段1a・kill v292DfixSAVEQ1Off='1'): 保存が失敗したら空き容量の 60 秒キャッシュを捨てる
           （実測 SF6: 実際の空きが約 60 字でも帯に「200KB以上」と古い値が出ていた）。 */
        try { if (localStorage.getItem('v292DfixSAVEQ1Off') !== '1'){ lastProbe = 0; lastHeadroom = -1; lastLowerBound = false; } } catch(eQ){}
        showBanner();
        enforceSendDisabled();   /* ★fix546 */
        /* ★SAVEQ1: 未保存にした本文を IndexedDB の控えへ退避する口（予約だけ・ここでは書かない。本文は記録しない） */
        try { var Q1 = window.__v292DfixSAVEQ1; if (Q1 && typeof Q1.onUnsaved === 'function') Q1.onUnsaved(String(key), val, err); } catch(eQ1){}
      }
    } catch(e){}
  }

  function toast(msg, isErr){
    /* 既存の showToast があればそれを使う。無ければ何もしない(DOMを勝手に作らない) */
    try { if (typeof window.showToast === 'function'){ window.showToast(msg, !!isErr); return; } } catch(e){}
    try { if (window.UI && typeof window.UI.toast === 'function'){ window.UI.toast(msg); return; } } catch(e){}
    try { console.warn(TAG, msg); } catch(e){}
  }

  /* ★★fix545(2026-07-25・GPT裁定): 物語の保存が落ちたら**常設の「未保存」表示**を出す。
       トースト1回だけでは、ユーザは保存済みだと思って操作を続けてしまう。
       ・失敗エピソードごとに1回だけトースト(一生に1回ではない)
       ・画面には**保存に成功するまで**バナーを出し続ける
       ・[再保存] ボタンと、空き容量の目安を出す
       ・**同じ物語キーの保存が成功したときだけ**解除する(時間経過では解除しない)
       ・未保存のままリロード/離脱しようとしたら警告する
     DOMは**新しい要素を1つ足すだけ**。カードや本文の文字列には一切触らない(fix458/fix489の教訓)。 */
  var unsaved = { active: false, key: '', since: 0, count: 0 };
  var bannerEl = null;

  /* ★fix546: 未保存の間は送信ボタンを押せなくする(見た目)。実際の関門は index.html の G.submit 側。
     setLoading() が毎回 disabled を書き戻すので、未保存の間は定期的に押し直す。 */
  var heldButton;
  function enforceSendDisabled(){
    try {
      if (off()) return;
      var b = document.getElementById('sendBtn'); if (!b) return;
      if (unsaved.active && !b.disabled){ heldButton = b; b.disabled = true; }
    } catch(e){}
  }
  function releaseSend(){
    try {
      var b = document.getElementById('sendBtn'); if (!b) return;
      if (heldButton === b && !window.__chronicleGetState?.('save-guard')?.inFlight) b.disabled = false;
      heldButton = null;
    } catch(e){}
  }

  function clearUnsaved(){
    try {
      unsaved.active = false; unsaved.key = ''; unsaved.count = 0;
      releaseSend();
      if (bannerEl && bannerEl.parentNode) bannerEl.parentNode.removeChild(bannerEl);
      bannerEl = null;
      try { console.log(TAG, '保存に成功したので未保存表示を解除'); } catch(e){}
    } catch(e){}
  }

  // A rolled-back turn is no longer in S. Saving S cannot restore it.
  var withdrawn = null;
  function withdraw(turn, index){
    var key = unsaved.key;
    if (!unsaved.active || !key || key !== window.__chronicleDocumentStoryKey) return;
    var count = unsaved.count;
    var w = withdrawn = {
      valid: function(){ return unsaved.active && withdrawn === w && count === unsaved.count && key === window.__chronicleDocumentStoryKey; },
      finish: function(){ if (w.valid()) { withdrawn = null; clearUnsaved(); return true; } }
    };
    showBanner();
    try { window.__v292DfixSAVEQ1?.withdraw?.(w,turn,index); } catch { w.pending=false; }
    return w;
  }
  function retrySave(){
    if (!unsaved.active || withdrawn) return;
    try {
      var s = null;
      try { s = (typeof window.__chronicleGetState === 'function') ? window.__chronicleGetState('fix545') : null; } catch(e){}
      if (!s || typeof s.save !== 'function'){ toast('再保存できませんでした（状態を取得できません）', true); return; }
      try { (typeof s.saveD==='function'?s.saveD('fix543.retrySave'):s.save()); } catch(e){ /* 失敗すれば note() が拾ってバナーは残る */ }
      if (document.documentElement.hasAttribute('data-undo-notice')) return;
      if (!unsaved.active) toast('保存できました');
      else toast('まだ保存できません。古い控えを整理してから、もう一度お試しください。', true);
    } catch(e){}
  }

  function showBanner(){
    try {
      if (!document || !document.body) return;
      if (bannerEl && bannerEl.parentNode) { updateBanner(); return; }
      var d = document.createElement('div');
      d.id = 'v292-fix545-unsaved';
      d.setAttribute('role', 'status');
      d.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99999;background:#7f1d1d;color:#fff;'
        + 'padding:10px 14px;font-size:13px;line-height:1.5;display:flex;gap:10px;align-items:center;'
        + 'justify-content:center;flex-wrap:wrap;box-shadow:0 -2px 8px rgba(0,0,0,.4)';
      var msg = document.createElement('span'); msg.id = 'v292-fix545-msg';
      var btn = document.createElement('button');
      btn.textContent = '再保存';
      btn.style.cssText = 'background:#fff;color:#7f1d1d;border:0;border-radius:6px;padding:5px 12px;'
        + 'font-size:13px;font-weight:700;cursor:pointer';
      if (document.documentElement.hasAttribute('data-undo-notice')) btn.disabled = true;
      btn.onclick = function(){ if (btn.isConnected) retrySave(); };
      d.appendChild(msg); d.appendChild(btn);
      document.body.appendChild(d);
      bannerEl = d;
      updateBanner();
    } catch(e){}
  }

  function updateBanner(){
    try {
      var m = document.getElementById('v292-fix545-msg'); if (!m) return;
      if (withdrawn) {
        m.textContent = '容量不足で今回の続きは未保存です。';
        bannerEl.querySelector('button').hidden = true;
        var host = document.getElementById('composer');
        if (host && bannerEl.parentNode !== host) { bannerEl.style.position = 'static'; host.prepend(bannerEl); }
        return;
      }
      var h = -1; try { h = headroom(false); } catch(e){}
      var ht = headroomText(h);      /* ★fix696: 下限値のときは「200KB以上」と出す(偽の精度を出さない) */
      m.textContent = '⚠ このターンは保存できていません（' + unsaved.count + '回失敗）。'
        + (ht ? '保存領域の空きは' + ht + 'です。' : '')
        + 'このまま閉じると進行が失われます。';
    } catch(e){}
  }

  /* 未保存のまま離脱しようとしたら止める(未保存でないときは何もしない) */
  try {
    window.addEventListener('beforeunload', function(ev){
      if (!unsaved.active || off()) return;
      try { ev.preventDefault(); ev.returnValue = ''; } catch(e){}
      return '';
    });
  } catch(e){}

  /* 空き容量の推定(書けたら即消す)。呼ぶたびに走らせると重いので間引く
     ★★fix696(2026-08-18・GPT裁定#82 QUOTA_PROBE_SIDE_EFFECT): **探索範囲を LOW_WATER で打ち切る**。
       症状(実測 QUOTA_PROBE_STATIC_001): 旧実装は hi=4MB から**バイト単位まで**二分探索していたため、
         収束の瞬間に **その時点の空き容量をほぼ全量、一時的に占有**していた
         (実測: 空き 415,826 文字 = 406KB を丸ごと。1 回の測定でそういう瞬間が 9 回・所要 34ms)。
       なぜ危ないか: localStorage の quota は **origin 単位で共有**され、別 document の save は
         並行に走る(fix694 で確定したとおり複数 document 同時稼働が現実の運用形態)。
         その瞬間に他タブが物語を保存すると QuotaExceededError となり、
         **本来は空きがあったのに保存失敗と判定される偽陽性**が成立する。
       なぜ範囲を切ってよいか: 唯一の自動消費者 checkLowWater() が知りたいのは
         **「空きが LOW_WATER を下回ったか」という真偽値ひとつ**だけで、
         LOW_WATER を超える領域の正確な値には消費者が存在しない(表示も KB へ丸めている)。
       やること:
         STEP 1  probe(LOW_WATER) を **1 回だけ**試す。通れば「LOW_WATER 以上空いている」ことだけ確定し、
                 **それ以上は測らない** → 一時占有の上限が LOW_WATER に固定され、空き全量を埋める瞬間が消える。
         STEP 2  通らなかったときだけ **0..LOW_WATER の範囲でのみ**二分探索する
                 (警告に必要な精度はこの範囲にしかない)。4MB までの探索は行わない。
       ★戻り値の意味論: **LOW_WATER 以上のときは正確な空きではなく「下限値」**。
         headroom() は window.__v292Dfix543.headroom として外部診断に公開されているので、
         exact か lower bound かを headroomIsLowerBound() / headroomStatus() で判別できるようにする。
       ★checkLowWater() の `h < LOW_WATER` 判定の意味論は**不変**(下限値でも大小判定は正しい)。
       ★新しい永続キーは追加しない。挙動(警告条件)も変えない。 */
  var lastProbe = 0, lastHeadroom = -1, lastLowerBound = false;
  function headroom(force){
    var now = Date.now();
    if (!force && lastHeadroom >= 0 && (now - lastProbe) < 60000) return lastHeadroom;
    function probe(n){
      try { localStorage.setItem(PROBE_KEY, new Array(n + 1).join('x')); localStorage.removeItem(PROBE_KEY); return true; }
      catch(e){ try { localStorage.removeItem(PROBE_KEY); } catch(_){} return false; }
    }
    var ok = 0, lower = false;
    /* STEP 1: LOW_WATER ちょうどを 1 回だけ。★これが一時占有の上限 */
    if (probe(LOW_WATER)){
      ok = LOW_WATER; lower = true;              /* = 「LOW_WATER 以上」。これ以上は測らない */
    } else {
      /* STEP 2: 足りないときだけ 0..LOW_WATER の範囲で二分探索する */
      var lo = 0, hi = LOW_WATER - 1;
      for (var i = 0; i < 18 && lo <= hi; i++){
        var mid = Math.floor((lo + hi) / 2);
        if (probe(mid)){ ok = mid; lo = mid + 1; } else hi = mid - 1;
      }
    }
    lastProbe = now; lastHeadroom = ok; lastLowerBound = lower;
    return ok;
  }
  /* ★fix696: 直近の headroom() が exact か lower bound かを外から判別する */
  function headroomIsLowerBound(){ return !!lastLowerBound; }
  /* ★fix696: 表示用。LOW_WATER 以上のときに「約200KB」と**過小な精度で見せない** */
  function headroomText(h){
    try {
      if (h == null || h < 0) return '';
      if (lastLowerBound && h >= LOW_WATER) return Math.round(LOW_WATER / 1024) + 'KB以上';
      return '約' + Math.round(h / 1024) + 'KB';
    } catch(e){ return ''; }
  }

  var LOW_DANGER = 30 * 1024, LW2_KEY = 'v292Dfix543_lw2', lw2Mem = -1;
  function lw2Off(){ try { return localStorage.getItem('v292DfixLOWWARN2Off') === '1'; } catch(e){ return false; } }
  function lw2Get(){ if (lw2Mem >= 0) return lw2Mem; var v = 0; try { v = +(sessionStorage.getItem(LW2_KEY) || 0) || 0; } catch(e){ v = 0; } lw2Mem = (v > 0 && isFinite(v)) ? v : 0; return lw2Mem; }
  function lw2Set(v){ lw2Mem = (v > 0) ? v : 0; try { if (lw2Mem > 0) sessionStorage.setItem(LW2_KEY, String(lw2Mem)); else sessionStorage.removeItem(LW2_KEY); } catch(e){} }
  function checkLowWater(){
    if(unsaved.active)return;
    try {
      if (off()) return;
      var now = Date.now();
      if (now - lowWarnedAt < 10 * 60 * 1000) return;   /* 10分に1回まで */
      var h = headroom(false);
      /* ★LOWWARN2（GPT #127-YV 3・2026-12-01・既定 ON・kill v292DfixLOWWARN2Off='1'）: 同じ知らせを 10 分ごとに繰り返さない。
         1 回知らせたら、空きがそのときの半分を下回るまで出さない（タブを開き直しても同じ＝sessionStorage に数字だけ。localStorage には書かない）。
         危険域（LOW_DANGER 未満）は今までどおり 10 分に 1 回。空きが LOW_WATER 以上に戻ったら覚えを消す（次に減ったらまた 1 回目から）。
         保存できなかったときの知らせ（fix545・index の「前のターンが保存できていません」）はこの関数を通らない＝今までどおり必ず出る。 */
      if (h >= LOW_WATER){ if (lw2Get() > 0) lw2Set(0); return; }
      if (h >= 0 && h < LOW_WATER){
        var lw2 = lw2Get();
        if (!lw2Off() && lw2 > 0 && h >= LOW_DANGER && h > lw2 / 2){ stats.lowWaterSuppressed = (stats.lowWaterSuppressed || 0) + 1; return; }
        lw2Set(h);
        lowWarnedAt = now; stats.lowWaterWarnings++;
        try { console.warn(TAG, '★保存領域の空きが少ない:', Math.round(h / 1024) + 'KB'); } catch(e){}
        toast('保存領域の空きが残り約' + Math.round(h / 1024) + 'KBです。古い控えの整理をおすすめします。', true);
      }
    } catch(e){}
  }

  function wrap(){
    try {
      var prev = localStorage.setItem;
      if (!prev || prev.__f543) return;
      var wrapped = function(k, v){
        try {
          var r = prev.apply(localStorage, arguments);
          /* ★fix545: **同じ物語キーの保存が成功したときだけ**未保存状態を解除する。
             時間経過や別キーの成功では解除しない(GPT裁定)。 */
          if (unsaved.active && !withdrawn && k === unsaved.key){ clearUnsaved(); }
          return r;
        }
        catch(e){
          if (!off()){
            var size = 0; try { size = String(v == null ? '' : v).length; } catch(_){}
            note(k, size, e, v);
          }
          throw e;   /* ★投げ直す。既存の呼び出し側は catch しているので挙動は不変 */
        }
      };
      /* ★fix419c: 内側関数の own props を全継承(fix490 の __f490 等を見えなくしない) */
      try { for (var p in prev){ if (Object.prototype.hasOwnProperty.call(prev, p)){ try { wrapped[p] = prev[p]; } catch(e){} } } } catch(e){}
      wrapped.__f543 = true;
      localStorage.setItem = wrapped;
      try { console.log(TAG, 'installed'); } catch(e){}
    } catch(e){}
  }

  /* fix490 など後発のラップに巻き直されることがあるので、定期的に最外殻を確認する */
  wrap();
  try { setTimeout(wrap, 800); setTimeout(wrap, 3000); setInterval(wrap, 5000); } catch(e){}
  try { setTimeout(checkLowWater, 6000); setInterval(checkLowWater, 5 * 60 * 1000); } catch(e){}
  try { setInterval(function(){ if (unsaved.active) enforceSendDisabled(); }, 700); } catch(e){}   /* ★fix546 */

  window.__v292Dfix543 = {
    stats: function(){ try { return JSON.parse(JSON.stringify(stats)); } catch(e){ return null; } },
    recent: function(){ return recent.slice(); },
    headroom: headroom,
    /* ★fix696: LOW_WATER 以上のとき headroom() は exact ではなく lower bound */
    headroomIsLowerBound: headroomIsLowerBound,
    headroomText: function(){ return headroomText(headroom(false)); },
    headroomStatus: function(){
      var h = headroom(false);
      return { value: h, isLowerBound: headroomIsLowerBound(), lowWater: LOW_WATER,
               text: headroomText(h), maxProbeBytes: LOW_WATER,
               note: 'fix696: value は LOW_WATER 以上のとき exact ではなく lower bound。probe は LOW_WATER を超えない' };
    },
    unsaved: function(){ return { active: unsaved.active, withdrawn: !!withdrawn, key: unsaved.key, count: unsaved.count, since: unsaved.since }; },
    retrySave: retrySave, withdraw: withdraw, ownsWithdrawal: function(w){return !!w && withdrawn === w && w.valid();},
    off: off
  };
  try { console.log(TAG, 'loaded'); } catch(e){}
})();
