// =====================================================================
// Chronicle TRPG - v292Dfix291: セーブの書き出し/読み込み(PC↔スマホ移行)
//   + v292Dfix294: 既存の「セーブ」管理モーダルに統合(おしんFB「セーブの中にまとめて」)
// localStorage 一式を1つのJSONに書き出し/読み込みで丸ごと移行。fix246回避で生Storage使用。
// OFF: localStorage v292SaveExportOff='1'
// =====================================================================
(function(){
  'use strict';
  var TAG = '[v292Dfix291:saveexport]';
  if (window.__v292Dfix291) return;
  window.__v292Dfix291 = true;

  var rawGet = Storage.prototype.getItem.bind(localStorage);
  var rawKey = Storage.prototype.key.bind(localStorage);

  function snapshot(){
    var data = {}, n = localStorage.length;
    for (var i = 0; i < n; i++){ var k = rawKey(i); if (k == null) continue; data[k] = rawGet(k); }
    return data;
  }
  function pad(x){ return (x < 10 ? '0' : '') + x; }
  function stamp(){ var d = new Date(); return '' + d.getFullYear() + pad(d.getMonth()+1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()); }

  function exportAll(){
    try {
      var data = snapshot(), keys = Object.keys(data);
      var hasKey = keys.some(function(k){ return /key|Key/.test(k); });
      var payload = { __chronicleBackup: 1, kind: 'full', savedAt: new Date().toISOString(), count: keys.length, data: data };
      var json = JSON.stringify(payload), sizeKB = Math.round(json.length / 1024);
      var msg = '【この端末の控え】\nこのブラウザにあるデータのみです（' + keys.length + '項目 / 約' + sizeKB + 'KB）。\nクラウドだけにある作品・履歴は含みません。物語の全文は作品を開き「現在を JSON」で保存してください。' + (hasKey ? '\n\n⚠ APIキーも含まれます。他人と共有しないでください。' : '') + '\n\nダウンロードしますか？';
      if (!confirm(msg)) return;
      var blob = new Blob([json], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = 'chronicle-full-' + stamp() + '.json';
      document.body.appendChild(a); a.click();
      setTimeout(function(){ try { document.body.removeChild(a); URL.revokeObjectURL(url); } catch(e){} }, 1000);
      setTimeout(function(){ try { if (/iP(hone|ad|od)/.test(navigator.userAgent)){ var w = window.open(url, '_blank'); if (!w) alert('ダウンロードが始まらない場合は、ポップアップを許可するか、PCで書き出してください。'); } } catch(e){} }, 1200);
      try { console.log(TAG, 'exported', keys.length, 'keys', sizeKB + 'KB'); } catch(e){}
    } catch(e){ alert('書き出しに失敗しました: ' + (e && e.message)); }
  }

  function importAll(file){
    if (!file) return;
    /* ★★fix721(STEP4F/RULING30): 安全なrestore transactionへ委譲。
       fix721が存在するページでは旧経路（localStorage.clear()＋全key無差別rawSet）を通らない。
       fix721が無いページでも旧経路をそのまま残さず、案内して停止する（fail-closed）。 */
    try {
      var SR = window.__v292Dfix721;
      if (SR && typeof SR.importAll === 'function'){ SR.importAll(file); return; }
    } catch(e){}
    try { alert('この画面では復元機能を利用できません（安全モジュール未読込）。ページを再読み込みしてから再度お試しください。'); } catch(e){}
  }

  function triggerImport(){
    var inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'application/json,.json'; inp.style.display = 'none';
    inp.addEventListener('change', function(){ var f = inp.files && inp.files[0]; importAll(f); try { document.body.removeChild(inp); } catch(e){} });
    document.body.appendChild(inp); inp.click();
  }

  function integrate(modal){
    try {
      if (localStorage.getItem('v292SaveExportOff') === '1') return;
      if (!modal || modal.querySelector('#v292-migrate')) return;
      var tb = modal.querySelector('.v30-toolbar');
      if (!tb) return;
      var ex = document.createElement('button');
      ex.id = 'v292-migrate'; ex.className = 'v30-btn'; ex.textContent = '📦 端末の控えを書き出す';
      ex.title = 'この端末の控えのみ。クラウド上の全作品のバックアップにはなりません。';
      ex.addEventListener('click', exportAll);
      var im = document.createElement('button');
      im.className = 'v30-btn'; im.textContent = '📥 控えを読み込む';
      im.title = '控えの中に本体のある物語を読み込みます。';
      im.addEventListener('click', triggerImport);
      var ref = tb.querySelector('[data-act="export-current"]');
      if (ref){ tb.insertBefore(ex, ref.nextSibling); tb.insertBefore(im, ex.nextSibling); }
      else { tb.insertBefore(ex, tb.firstChild); tb.insertBefore(im, ex.nextSibling); }
      try { console.log(TAG, 'integrated into save modal'); } catch(e){}
    } catch(e){}
  }

  try {
    new MutationObserver(function(muts){
      for (var i = 0; i < muts.length; i++){
        var ad = muts[i].addedNodes || [];
        for (var k = 0; k < ad.length; k++){
          var n = ad[k];
          if (n && n.nodeType === 1){
            var modal = (n.classList && n.classList.contains('v30-modal')) ? n : (n.querySelector ? n.querySelector('.v30-modal') : null);
            if (modal) integrate(modal);
          }
        }
      }
    }).observe(document.documentElement || document.body, { childList: true, subtree: true });
  } catch(e){}
  try { var m0 = document.querySelector('.v30-modal'); if (m0) integrate(m0); } catch(e){}

  window.__v292SaveExport = { exportAll: exportAll, importAll: importAll, snapshot: snapshot, integrate: integrate };
  try { console.log(TAG, 'loaded (fix294)'); } catch(e){}
})();
