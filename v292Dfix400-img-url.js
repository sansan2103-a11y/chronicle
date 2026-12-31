// =====================================================================
// Chronicle TRPG - v292Dfix400: アイコンをサーバーURLで配信して表示する
// ---------------------------------------------------------------------
// 背景(Deep Research 2026-07-07): iOS SafariのIndexedDBは未修正のWebKitバグで
//   書き込み取りこぼし・フリーズ・接続喪失を起こす。→ 画像をローカルに書くのを
//   やめ、Workerが配信するURLを<img src>にしてブラウザのHTTPキャッシュに任せる。
// 仕組み:
//   ・Worker v11+ が GET /img?ns=<名前空間>&k=<画像キー> で画像1枚をbytesで返す。
//   ・ns は op:meta の応答から取得(認証必須)して localStorage に保持。
//   ・fix197.applyOne が window.__v292Dfix400.urlFor(pk) を最優先で <img src> に。
//     読めなければ(ns無し/404/オフライン) fix197側のonerrorが「再生成させずに」
//     ローカル(cache/persist)→DiceBearへ後方互換フォールバック(fix400c)。
// スイッチ: 既定ON。全体OFF = localStorage v292Dfix400Off = '1'。★fix400d: 画像キーは v292av2_ 付きで要求(実データで200確認済)。
// 検証: window.__v292Dfix400 = { enabled, urlFor, ns, ensureNs, status }
// ★fix946(2026-10-14 / GPT #125-GQ M3・#125-GR 第 1 段): ns はアカウントの値。持ち主が変わった document（fence）では
//   配信 URL を作らない・ns を取りに行かない。依頼後に持ち主が変わった meta 応答の ns は保存しない。
//   起動時の持ち主違いでは v292Dfix946 が v292Dfix400_ns を退避して空にするので、ensureNs が今の持ち主の ns を取り直す
//   （「一生に 1 回」の guard は ns が空なら外れる＝従来どおり）。kill: v292Dfix946Off='1'。
// =====================================================================
(function(){
  'use strict';
  if (window.__v292Dfix400 && window.__v292Dfix400.__real) return;
  var TAG = '[v292Dfix400:img-url]';

  function off(){ try { return localStorage.getItem('v292Dfix400Off') === '1'; } catch(e){ return false; } }
  function proxyUrl(){
    try {
      var u = (localStorage.getItem('v292ProxyUrl') || '').trim();
      if (u) return u.replace(/\/+$/, '');
      if (window.__v292Dfix247bapi && window.__v292Dfix247bapi.DEFAULT_PROXY_URL) return window.__v292Dfix247bapi.DEFAULT_PROXY_URL;
    } catch(e){}
    return 'https://novel-proxy.sansan2103.workers.dev';
  }
  function authHeaders(){
    var h = { 'Content-Type': 'application/json' };
    try { var g = (window.__chronicleGoogleId && window.__chronicleGoogleId()) || ''; if (g) h['x-google-id'] = g; } catch(e){}
    try { var p = (localStorage.getItem('v292ProxyPass') || '').trim(); if (p) h['x-chronicle-pass'] = p; } catch(e){}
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
    return h;
  }
  function isLoggedIn(){ var h = authHeaders(); return !!(h['x-google-id'] || h['x-chronicle-pass'] || h['x-chronicle-session']); }
  function getNs(){ try { return localStorage.getItem('v292Dfix400_ns') || ''; } catch(e){ return ''; } }
  function f946(){ try { var F = window.__v292Dfix946; return (F && F.__armed && F.on() && F.m3On()) ? F : null; } catch(e){ return null; } }
  function fenced946(){ try { var F = f946(); return !!(F && F.fenced()); } catch(e){ return false; } }
  function setNs(ns){ try { localStorage.setItem('v292Dfix400_ns', String(ns)); } catch(e){} }

  var fetchingNs = false;
  function ensureNs(){
    try {
      if (off() || !isLoggedIn() || getNs() || fetchingNs) return;
      if (fenced946()) return;                                    // ★fix946 M3
      var F946 = f946(), ep946 = F946 ? F946.epoch() : 0;
      fetchingNs = true;
      fetch(proxyUrl() + '/save', { method: 'POST', headers: authHeaders(), body: JSON.stringify({ op: 'meta' }) })
        .then(function(r){ return r.json(); })
        .then(function(j){ if (F946 && !F946.sameEpoch(ep946)) { try { F946.noteStale(); } catch(e){} return; }   // ★fix946: 前の持ち主の ns を保存しない
          if (j && j.ns) { setNs(j.ns); try { console.log(TAG, 'ns acquired'); } catch(e){} triggerSweep(); } })
        .catch(function(){})
        .then(function(){ fetchingNs = false; });
    } catch(e){ fetchingNs = false; }
  }
  function triggerSweep(){ try { var f = window.__v292Dfix197 || window.__v292Dfix199; if (f && typeof f.sweep === 'function') { f.sweep(); setTimeout(function(){ try { f.sweep(); } catch(_){} }, 800); } } catch(e){} }

  window.__v292Dfix400 = {
    __real: true,
    enabled: function(){ return !off() && !!getNs() && !fenced946(); },
    urlFor: function(pk){ var ns = getNs(); if (off() || !ns || !pk) return ''; if (fenced946()) return ''; var k = /^v292av2_/.test(pk) ? pk : ('v292av2_' + pk); return proxyUrl() + '/img?ns=' + encodeURIComponent(ns) + '&k=' + encodeURIComponent(k); },  // ★fix400d: 画像キーは実データ上 v292av2_ プレフィックス付き(pkg.idb/IDB store keyに一致)。無しだと404。
    ns: getNs,
    ensureNs: ensureNs,
    status: function(){ return { off: off(), loggedIn: isLoggedIn(), ns: getNs() ? 'set' : 'none', proxy: proxyUrl() }; }
  };

  var schedule = (window.__v292Dfix705?.bootRead || setTimeout); schedule(ensureNs, 2500); schedule(ensureNs, 6000);
  try { document.addEventListener('visibilitychange', function(){ if (document.visibilityState === 'visible') ensureNs(); }); } catch(e){}
  try { console.log(TAG, 'loaded', off() ? 'OFF' : 'ON', '(login=' + isLoggedIn() + ', ns=' + (getNs()?'set':'none') + ')'); } catch(e){}
})();
