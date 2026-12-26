// =====================================================================
// Chronicle TRPG - v292Dfix326: #story スクロールの「たまに最上部へ巻き戻る」対処＋永続診断
//   背景(おしんと2026-06-24・計測ベース診断): 「展開の描写(#story)がたまに一番上に巻き戻る」。
//     計測で判明=renderAll/appendTurn/onStoryChange/ensureStory は全て最下部へ正しく送る
//     (scrollTopセッター・scrollイベントとも最上部化を一度も観測せず)。fix66のゲートは
//     #dialogue-stream専用で#storyは素通し。v248/249/254/261は未ロード。jumpToTurnはクリック時のみ。
//     →JS経路は全て潰せた。JSレベル計測で捕まらない＝残る容疑はブラウザの overflow-anchor
//     (内部でスクロール位置を動かす・JSセッターを呼ばない)。#storyは display:flex;overflow-y:auto
//     で overflow-anchor 指定が無く既定=auto(anchoring有効)。撤去された v261 が当てていた
//     overflow-anchor:none ガードが整理の過程で一緒に失われたのが遠因。
//   対処(低リスク・証拠ベース):
//     (1) #story に overflow-anchor:none を当てる(失われたガードの復活)。
//     (2) renderAll 後、次フレームで「再描画前に最下部に居たなら最下部へ」再アサート(timing保険)。
//     (3) 永続診断: #storyが「中身は長いのにscrollTopが最上部付近」になった瞬間を
//         localStorage 'v292_scrollDiag' に記録(setter経由=JS犯人/スタック付・event経由のみ=
//         anchor由来、を切り分け)。再発時の確定証拠＆本対処の効果検証に使う。
//   OFF: localStorage v292Dfix326Off='1'
// =====================================================================
(function(){
  'use strict';
  if (window.__v292Dfix326) return; window.__v292Dfix326 = true;
  var TAG = '[v292Dfix326:storyscroll]';
  function off(){ try { return localStorage.getItem('v292Dfix326Off') === '1'; } catch(e){ return false; } }

  // (1) overflow-anchor:none ＋ スタイル
  try {
    if (!document.getElementById('v326-style')){
      var st = document.createElement('style'); st.id = 'v326-style';
      st.textContent = '#story{overflow-anchor:none;}';
      document.head.appendChild(st);
    }
  } catch(e){}

  var proto = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop');
  function rawTop(el){ try { return proto.get.call(el); } catch(e){ return 0; } }
  function tall(el){ return el.scrollHeight > el.clientHeight * 2; }

  // (3) 永続診断ログ(最大15件)
  function diagLog(entry){
    try {
      var a = JSON.parse(localStorage.getItem('v292_scrollDiag') || '[]') || [];
      a.push(entry); while (a.length > 15) a.shift();
      localStorage.setItem('v292_scrollDiag', JSON.stringify(a));
    } catch(e){}
  }
  var sawSetterTopAt = 0;
  function armDiag(){
    var story = document.getElementById('story'); if (!story || story.__v326diag) return false;
    story.__v326diag = true;
    // setter 経由(JS犯人・スタック付き)
    try {
      Object.defineProperty(story, 'scrollTop', {
        configurable: true,
        get: function(){ return proto.get.call(this); },
        set: function(v){
          try { if (tall(this) && v < 120){ sawSetterTopAt = Date.now(); diagLog({via:'setter', to:Math.round(v), h:this.scrollHeight, stack:(new Error().stack||'').split('\n').slice(1,7).join(' << '), t:sawSetterTopAt}); } } catch(e){}
          return proto.set.call(this, v);
        }
      });
    } catch(e){}
    // event 経由(直前にsetterが無ければ anchor 由来の可能性大)
    story.addEventListener('scroll', function(){
      try {
        var top = rawTop(story);
        if (tall(story) && top < 120){
          var viaSetter = (Date.now() - sawSetterTopAt) < 50;
          if (!viaSetter) diagLog({via:'event(anchor?)', top:Math.round(top), h:story.scrollHeight, t:Date.now()});
        }
      } catch(e){}
    }, { passive:true });
    return true;
  }

  // READPOS1: 本文欄だけ。位置は画面内の要素に対して測る。物語の本文・保存項目は保持しない。
  var painted = new WeakMap(), pending = null, placed = null;
  function readOff(){
    try { return localStorage.getItem('v292DfixREADPOS1Off') === '1'; } catch(e){ return false; }
  }
  function disabled(){ return off() || readOff(); }
  function remember(node, turn){
    if (node && turn && typeof turn === 'object') painted.set(node, turn);
  }
  function y(node, box){ return node.getBoundingClientRect().top - box.getBoundingClientRect().top; }
  function visible(nodes, edge){
    var a = 0, b = nodes.length;
    while (a < b){
      var mid = (a+b) >>> 1;
      if (nodes[mid].getBoundingClientRect().bottom <= edge) a = mid+1;
      else b = mid;
    }
    return a;
  }
  function before(box, append){
    if (!box || !box.clientHeight || disabled()) return null;
    var top = rawTop(box), gap = box.scrollHeight - box.clientHeight - top;
    var auto = placed && placed.node === box.lastElementChild && Math.abs(top-placed.top) < 2;
    if (gap <= 4 || (auto && (append || placed.bottom))) return { follow:true };
    if (auto) return { reopen:painted.get(placed.node) };
    var turns = box.getElementsByClassName('turn');
    if (!turns.length) return { follow:true };
    var edge = box.getBoundingClientRect().top;
    var row = turns[visible(turns, edge)];
    if (!row || !painted.has(row)) return null;
    var items = row.querySelectorAll('.player-line, .narr-block p, .edit-btn');
    var n = visible(items, edge);
    return { idx:row.dataset.idx, turn:painted.get(row), n:n, offset:y(items[n] || row, box) };
  }
  function align(box, node, offset, follow){
    if (disabled()) return;
    // カードや行番号が遅れて付くことがある。短時間だけサイズ変化を追い、操作開始時には即座に解除。
    var row = node && node.closest('.turn'), observer, timer, late, frame, expected;
    function apply(){
      var end = box.scrollHeight - box.clientHeight;
      var target = node ? rawTop(box)+y(node,box)-offset : end;
      proto.set.call(box, Math.max(0, Math.min(target, end)));
      expected = rawTop(box);
      if (follow) placed = { node:box.lastElementChild, top:expected, bottom:!node };
    }
    function cancel(){
      if (pending === cancel) pending = null;
      if (observer) observer.disconnect();
      clearTimeout(timer);
      clearTimeout(late);
      cancelAnimationFrame(frame);
    }
    function adjust(){
      if (pending !== cancel || disabled() || !box.isConnected || (node && !box.contains(node))) return cancel();
      // ブラウザ自身が末尾で丸めた分だけ許容。別の位置へ移動済みなら追わない。
      if (Math.abs(rawTop(box)-Math.min(expected,box.scrollHeight-box.clientHeight)) > 2) return cancel();
      apply();
    }
    apply();
    pending = cancel;
    frame = requestAnimationFrame(adjust);
    late = setTimeout(adjust, 150);
    timer = setTimeout(function(){ adjust(); cancel(); }, 700);
    if (typeof ResizeObserver === 'function'){
      observer = new ResizeObserver(adjust);
      observer.observe(box);
      if (row) observer.observe(row);
      if (box.lastElementChild && box.lastElementChild !== row) observer.observe(box.lastElementChild);
    }
  }
  function finish(box, pos, append){
    if (!pos || disabled()) return;
    if (pos.follow || pos.reopen){
      var row = box.lastElementChild;
      if (!append && (!pos.reopen || pos.reopen !== painted.get(row))){
        if (!off()) align(box, null, 0, true);
        return;
      }
      var block = row && row.querySelector('.narr-block');
      if (!block || !row.classList.contains('turn')) return;
      // 上に入力を最大約2行残す。短い返事では scrollHeight の限界で自然に末尾に収まる。
      align(box, block, Math.min(68, box.clientHeight * 0.22), true);
      return;
    }
    if (!/^\d+$/.test(pos.idx)) return;
    var same = box.querySelector('.turn[data-idx="'+pos.idx+'"]');
    if (!same || painted.get(same) !== pos.turn) {
      if (!off()) align(box, null, 0, true);
      return;
    }
    var items = same.querySelectorAll('.player-line, .narr-block p, .edit-btn');
    align(box, items[pos.n] || same, pos.offset, false);
  }
  function wrapRenderAll(){
    try {
      var UIo = (0,eval)('typeof UI!=="undefined"?UI:null') || window.UI;
      if (!UIo || typeof UIo.renderAll !== 'function' || UIo.renderAll.__v326 ||
          typeof UIo.renderTurn !== 'function' || typeof UIo.appendTurn !== 'function') return false;
      var render = UIo.renderTurn;
      UIo.renderTurn = function(turn){
        var node = render.apply(this, arguments);
        remember(node, turn);
        return node;
      };
      var initial = document.getElementById('story');
      if (initial && typeof S !== 'undefined' && Array.isArray(S.turns))
        initial.querySelectorAll('.turn').forEach(function(node){ remember(node, S.turns[node.dataset.idx]); });
      // 初回描画が段組みより早いと本文が先頭に残る。読者の操作・再描画で予約を解除。
      if (initial && !disabled() && document.readyState === 'loading' && initial.querySelector('.turn')) {
        const cancelFirst = pending = function(){ pending = null; };
        document.addEventListener('DOMContentLoaded', function(){
          if (pending !== cancelFirst) return;
          pending = null;
          if (!rawTop(initial)) align(initial, null, 0, true);
        }, { once:true });
      }
      function userMove(){ placed = null; if (pending) pending(); }
      if (initial) ['pointerdown','wheel','touchstart'].forEach(function(name){
        initial.addEventListener(name, userMove, { passive:true });
      });
      document.addEventListener('keydown', function(e){
        if (/^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End| )$/.test(e.key) &&
            !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) userMove();
      }, true);
      function wrap(method, append){
        var orig = UIo[method];
        UIo[method] = function(){
          var story = document.getElementById('story'), pos = null, wasBottom = false;
          if (pending) pending();
          try {
            wasBottom = story && story.scrollHeight - rawTop(story) - story.clientHeight < 80;
            pos = before(story, append);
          } catch(e){}
          placed = null;
          var r = orig.apply(this, arguments);
          try {
            if (story) finish(story, pos, append);
            // 従来の fix326 の保険。読み返し中に末尾へ再移動しない。
            if (!append && !off() && wasBottom && !pos){
              var frame = requestAnimationFrame(function(){
                if (pending !== cancel) return;
                pending = null;
                if (off()) return;
                try { proto.set.call(story,story.scrollHeight); } catch(e){}
              });
              function cancel(){ cancelAnimationFrame(frame); pending = null; }
              pending = cancel;
            }
          } catch(e){}
          return r;
        };
        UIo[method].__v326 = true;
      }
      wrap('renderAll', false);
      wrap('appendTurn', true);
      return true;
    } catch(e){ return false; }
  }


  (function poll(){ poll._n=(poll._n||0)+1; var a=armDiag(), b=wrapRenderAll(); if (a && b) { try{console.log(TAG,'armed');}catch(_){ } return; } if (poll._n>80) return; setTimeout(poll, 400); })();

  window.__v292Dfix326api = { readDiag: function(){ try { return JSON.parse(localStorage.getItem('v292_scrollDiag')||'[]'); } catch(e){ return []; } }, clearDiag: function(){ try { localStorage.removeItem('v292_scrollDiag'); } catch(e){} } };
  try { console.log(TAG, 'loaded'); } catch(_){}
})();
