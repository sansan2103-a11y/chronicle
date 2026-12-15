/* v292DfixPTAP1-para-tap.js — ★PTAP1（2026-11-28・Owner「文章の修正を AI ダンジョンみたいに文章タップからの編集ができれば手軽」）
 * 展開の描写の段落を押すと、その段落に枠と「✎ ここを直す」の小さなボタンが出る。ボタンを押すと、今までの「本文を編集」の画面が
 * その段落の先頭にカーソルを置いて開く（保存・取り消しは今までの UI.saveEdit / EDIT01 のまま。新しい保存の経路は作らない）。
 * 本文の DOM（.narr-block の中）には何も足さない・書き換えない（枠とボタンは body の直下に重ねて置く）。
 * 文字を選択している最中・ボタンやリンクの上では何もしない。スクロール・10 秒・ほかの場所を押すと消える。
 * kill: localStorage v292DfixPTAP1Off='1'（毎回評価・読み込み直し不要）。診断: window.__v292DfixPTAP1.stats() */
(function () {
  'use strict';
  var G = window; if (G.__v292DfixPTAP1) return;
  var VER = 'editread1-20261215', LABEL = '✎ ここを直す';
  var st = { taps: 0, opens: 0, found: 0, miss: 0, err: 0 };
  function off() { try { return G.localStorage.getItem('v292DfixPTAP1Off') === '1'; } catch (e) { return false; } }
  var box = null, chip = null, cur = null, timer = null;
  function css() {
    if (document.getElementById('v292DfixPTAP1-css')) return;
    var s = document.createElement('style'); s.id = 'v292DfixPTAP1-css';
    s.textContent = '.ptap1-box{position:absolute;z-index:40;pointer-events:none;border:1px solid rgba(196,144,64,.75);border-radius:6px;background:rgba(196,144,64,.08)}'
      + '.ptap1-chip{position:absolute;z-index:41;padding:5px 12px;font:13px/1.2 "Hiragino Kaku Gothic ProN","Hiragino Sans",sans-serif;border:1px solid rgba(196,144,64,.9);border-radius:14px;background:#1b1b2a;color:#ececf4;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.5)}';
    document.head.appendChild(s);
  }
  function hide() {
    try { if (box && box.parentNode) box.parentNode.removeChild(box); if (chip && chip.parentNode) chip.parentNode.removeChild(chip); } catch (e) {}
    box = chip = cur = null; if (timer) { clearTimeout(timer); timer = null; }
  }
  function show(p) {
    css(); hide(); cur = p;
    var r = p.getBoundingClientRect(), sx = G.pageXOffset || 0, sy = G.pageYOffset || 0;
    box = document.createElement('div'); box.className = 'ptap1-box';
    box.style.left = (r.left + sx - 4) + 'px'; box.style.top = (r.top + sy - 2) + 'px'; box.style.width = (r.width + 8) + 'px'; box.style.height = (r.height + 4) + 'px';
    chip = document.createElement('button'); chip.type = 'button'; chip.className = 'ptap1-chip'; chip.textContent = LABEL; chip.setAttribute('data-ptap1', 'go');
    document.body.appendChild(box); document.body.appendChild(chip);
    var cw = chip.offsetWidth || 110, ch = chip.offsetHeight || 28, vw = document.documentElement.clientWidth || 360;
    var left = Math.min(Math.max(8, r.right + sx - cw), sx + vw - cw - 8), top = r.bottom + sy + 4;
    if (r.bottom + ch + 8 > (G.innerHeight || 600)) top = r.top + sy - ch - 4;   /* 画面の下端なら段落の上に出す */
    if (enhanced) {
      var sc = p.closest('#story');
      if (sc) {
        var bound = sc.getBoundingClientRect(), low = bound.top + sy + 4, high = bound.bottom + sy - ch - 4;
        if (top > high) top = r.top + sy - ch - 4;
        top = Math.max(low,Math.min(top,high));
        box.style.top = Math.max(low-4,r.top+sy-2)+'px';
        box.style.height = Math.max(0,Math.min(bound.bottom,r.bottom+2)-Math.max(bound.top,r.top-2))+'px';
      }
    }
    chip.style.left = left + 'px'; chip.style.top = top + 'px';
    timer = setTimeout(hide, 10000);
  }
  function plain(p) { return String(p.textContent || '').replace(/\s+/g, ' ').trim(); }
  function locate(v, txt) {   /* 編集欄の本文の中で、その段落の始まりと終わりを探す（見つからなければ null） */
    var keys = [txt.slice(0, 14), txt.slice(0, 8), txt.slice(1, 9)], i = -1;
    for (var k = 0; k < keys.length && i < 0; k++) if (keys[k] && keys[k].length >= 4) i = v.indexOf(keys[k]);
    if (i < 0) return null;
    var s = v.lastIndexOf('\n', i); s = s < 0 ? 0 : s + 1;
    var e = v.indexOf('\n', i); if (e < 0) e = v.length;
    return [s, e];
  }
  // EDITREAD1: 表示とカーソルだけ。本文・話者の保存は元のボタン経由。
  var enhanced = true, active = null;
  try { enhanced = G.localStorage.getItem('v292DfixEDITREAD1Off') !== '1'; } catch (_) {}
  function inText(block, p, value) {
    var rows = [], start = 0, i, raw = value.split('\n');
    for (i = 0; i < raw.length; i++) {
      if (raw[i].trim()) rows.push({ start: start, text: raw[i].replace(/\s+/g, ' ').trim() });
      start += raw[i].length + 1;
    }
    var paras = Array.prototype.filter.call(block.querySelectorAll('p'), function (el) { return plain(el); });
    var n = paras.indexOf(p), text = plain(p);
    if (n < 0 || !text) return null;
    // 同文がある場合は、画面の全段落と元の全行が順に一致することを確認する。
    if (rows.length === paras.length && rows.every(function (r, k) { return r.text === plain(paras[k]); }))
      return { start: rows[n].start, number: n + 1 };
    var hits = rows.filter(function (r) { return r.text === text; });
    if (hits.length !== 1 || paras.filter(function (el) { return plain(el) === text; }).length !== 1) return null;
    return { start: hits[0].start, number: rows.indexOf(hits[0]) + 1 };
  }
  function editStyles() {
    var style = document.createElement('style');
    style.id = 'editread1-css';
    style.textContent =
      '#editOv.open:not(.v292SFLT-hide){padding:12px;box-sizing:border-box;top:var(--er-top,0px);bottom:auto;height:var(--er-height,100vh)}' +
      '#editOv #editPanel{box-sizing:border-box;max-width:680px;max-height:100%;overflow:auto;overscroll-behavior:contain;padding:18px;scroll-padding-bottom:68px}' +
      '#editOv #editPanel h3{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;font-size:17px;margin:0 0 10px}' +
      '#editOv #editTa{display:block;box-sizing:border-box;font-size:16px;line-height:1.8;min-height:96px;height:clamp(96px,calc(var(--er-height,100vh) - 200px),440px);max-height:70vh;padding:12px;scroll-padding:10px}' +
      '#editOv #editTa:focus{outline:2px solid var(--acc,#8972e7);outline-offset:1px}' +
      '#editOv #editPanel .edit-acts{position:sticky;bottom:-1px;z-index:2;background:var(--s1,#151523);margin:0;padding-top:12px}' +
      '#editOv #editPanel .edit-acts button{min-height:44px}' +
      '#editread1-hint{font:normal 13px/1.5 system-ui,sans-serif;color:var(--gold,#edc482)}' +
      'body .ptap1-chip[data-ptap1]{min-height:40px;font-size:14px;border-radius:20px}' +
      '@media(max-width:520px){' +
        'html body #content-cols #story .narr-block{padding-right:14px!important}' +
        'html body:not(.ui1-dlg-collapsed) #content-cols #dialogue-col{height:clamp(139px,calc((100dvh - 290px)*.40),178px)!important}' +
        '#editOv.open:not(.v292SFLT-hide){padding:8px 8px max(8px,env(safe-area-inset-bottom))}' +
        '#editOv #editPanel{padding:12px}' +
        '#editOv #editTa{height:clamp(96px,calc(var(--er-height,100vh) - 164px),52vh)}' +
      '}';
    document.head.appendChild(style);
  }
  function viewport(ov) {
    var vv = G.visualViewport;
    if (!ov.classList.contains('open') || ov.classList.contains('v292SFLT-hide')) return;
    ov.style.setProperty('--er-height', Math.round(vv ? vv.height : G.innerHeight) + 'px');
    ov.style.setProperty('--er-top', Math.round(vv ? vv.offsetTop : 0) + 'px');
  }
  function bindPanel() {
    var ov = document.getElementById('editOv'), ta = document.getElementById('editTa');
    if (!ov || !ta) return;
    if (!ta.hasAttribute('aria-label')) ta.setAttribute('aria-label','本文を編集');
    var hint = document.createElement('span');
    hint.id = 'editread1-hint';
    hint.setAttribute('role','status');
    var head = ov.querySelector('h3');
    if (head) head.appendChild(hint);
    function resize(){
      viewport(ov);
      // キーボードで高さが変わったら、まだ操作していないカーソルを再表示。
      var a = active;
      if (!a || a.at == null || !ov.classList.contains('open')) return;
      if (ta.clientHeight === a.height && ta.clientWidth === a.width) return;
      a.height = ta.clientHeight;
      a.width = ta.clientWidth;
      if (ta.selectionStart === a.at && ta.selectionEnd === a.at) reveal(ta, a.at);
    }
    function moved(){ if (active) active.at = null; }
    ['pointerdown','wheel','touchstart','keydown','input'].forEach(function (name) {
      ta.addEventListener(name,moved,{passive:true});
    });
    function clear(){ hint.textContent = ''; }
    ta.addEventListener('input',clear);
    new MutationObserver(function(){
      if (!ov.classList.contains('open')) {
        var a = active;
        active = null;
        clear();
        // 閉じた時にも同じ段落が残っている場合だけ、開く直前の表示位置を保つ。
        if (a && a.p.isConnected && a.sc.contains(a.p)) {
          var delta = a.p.getBoundingClientRect().top - a.sc.getBoundingClientRect().top - a.y;
          if (Math.abs(delta) >= 1) a.sc.scrollTop += delta;
        }
      }
      else resize();
    }).observe(ov,{attributes:true,attributeFilter:['class']});
    (G.visualViewport || G).addEventListener('resize',resize);
    if (G.visualViewport) G.visualViewport.addEventListener('scroll',resize);
  }
  // 実際の折返し幅で先頭行を測る。文字数・改行数の比率では長い段落の後でずれる。
  function reveal(ta, at) {
    var mirror = document.createElement('div'), marker = document.createElement('span');
    var cs = G.getComputedStyle(ta);
    mirror.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;left:0;top:0;box-sizing:border-box;white-space:pre-wrap;overflow-wrap:break-word';
    mirror.setAttribute('aria-hidden','true');
    ['fontFamily','fontSize','fontWeight','lineHeight','letterSpacing','padding','wordBreak','tabSize','textIndent','lineBreak'].forEach(function(key){ mirror.style[key] = cs[key]; });
    mirror.style.width = ta.clientWidth + 'px';
    mirror.textContent = ta.value.slice(0,at);
    marker.textContent = '\u200b';
    mirror.appendChild(marker);
    document.body.appendChild(mirror);
    try { ta.scrollTop = Math.max(0, marker.offsetTop - Math.min(80,ta.clientHeight / 3)); }
    finally { mirror.remove(); }
  }
  function point(block, p) {
    var ta = document.getElementById('editTa'), ov = document.getElementById('editOv');
    var row = block.closest('.turn'), hint = document.getElementById('editread1-hint');
    if (!ta || !ov || !row || !ov.classList.contains('open') || ov.classList.contains('v292SFLT-hide') ||
        typeof S === 'undefined' || S.editIdx !== Number(row.dataset.idx)) return;
    var sc = p.closest('#story');
    active = sc ? {p:p, sc:sc, y:p.getBoundingClientRect().top - sc.getBoundingClientRect().top} : null;
    var found = inText(block, p, ta.value);
    viewport(ov);
    document.getElementById('editPanel').scrollTop = 0;
    if (!found) {
      st.miss++;
      if (hint) hint.textContent = '位置を特定できないため全文を表示中';
      ta.setSelectionRange(0,0); ta.scrollTop = 0;
      return;
    }
    st.found++;
    if (hint) hint.textContent = found.number + '段落目から編集';
    ta.setSelectionRange(found.start,found.start);
    ta.focus({preventScroll:true});
    reveal(ta,found.start);
    if (active) {
      active.at = found.start;
      active.height = ta.clientHeight;
      active.width = ta.clientWidth;
    }
  }
  if (enhanced) { editStyles(); bindPanel(); }

  function openAt(p) {
    var block = p && p.closest ? p.closest('.narr-block') : null, eb = block ? block.querySelector('.edit-btn') : null, txt = p ? plain(p) : '';
    hide(); if (!eb) return;
    if (enhanced && (!p.isConnected || document.getElementById('editOv').classList.contains('open'))) return;
    st.opens++; eb.click();
    if (enhanced) { point(block, p); return; }
    setTimeout(function () {
      try {
        var ta = document.getElementById('editTa'); if (!ta) return;
        var v = String(ta.value || ''), r = locate(v, txt);
        if (!r) { st.miss++; return; }
        st.found++;
        ta.focus(); ta.setSelectionRange(r[0], r[1]);
        var lines = v.slice(0, r[0]).split('\n').length - 1, total = v.split('\n').length || 1;
        ta.scrollTop = Math.max(0, (ta.scrollHeight * (lines / total)) - ta.clientHeight / 3);
      } catch (e) { st.err++; }
    }, 40);
  }
  document.addEventListener('click', function (ev) {
    try {
      if (off()) { if (cur) hide(); return; }
      var t = ev.target; if (!t || !t.closest) return;
      if (chip && (t === chip || t.closest('[data-ptap1="go"]'))) { ev.preventDefault(); ev.stopPropagation(); openAt(cur); return; }
      var p = t.closest('.narr-block p');
      if (!p || t.closest('button,a,textarea,input,select,.edit-btn')) { if (cur) hide(); return; }
      var sel = ''; try { sel = String(G.getSelection ? G.getSelection() : ''); } catch (e2) {}
      if (sel) return;                      /* 文字を選んでいる最中は出さない */
      if (cur === p) { hide(); return; }    /* 同じ段落をもう一度押すと消える */
      if (!p.closest('.narr-block').querySelector('.edit-btn')) return;
      st.taps++; show(p);
    } catch (e) { st.err++; }
  }, false);
  G.addEventListener('scroll', function (e) { if (cur && (!enhanced || e.target === document || e.target === G || (e.target && e.target.contains && e.target.contains(cur)))) hide(); }, true);
  G.addEventListener('resize', function () { if (cur) hide(); });
  G.__v292DfixPTAP1 = { VER: VER, on: function () { return !off(); }, stats: function () { return JSON.parse(JSON.stringify(st)); }, locate: locate, hide: hide };
})();
