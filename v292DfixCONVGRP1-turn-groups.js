/* =====================================================================
 * v292DfixCONVGRP1-turn-groups.js — 会話ログにターンの見出しを出す（★CONVGRP1・2026-12-11・Owner 選択「読みやすく不具合少ない方で」＝見出し方式のみ）
 * ---------------------------------------------------------------------
 * ■すること（表示だけ・全端末同じ）
 *   ・各ターンの最初のカードの上に「TURN N ……… 会話K件」の見出しと細い区切り線。カードは 1 枚も動かさない・入れ物も入れ子のスクロールも無い。
 *     字は CSS の ::before / ::after（attr()）で描く＝DOM の子要素も textContent も増えない。カードへは data 属性を足すだけ。
 *   ・さかのぼって読んでいる間は、列の見出しの説明（キャラクターの発言）の場所に「TURN N を表示中」（既存の span に data 属性を付けるだけ）。
 *   ・TURNNO1 のカードごとの「Nターン目」は会話ログの中だけ隠す（見出しと重なるため）。展開の描写の側の TURNNO1 は変えない。
 * ■ターンの決め方（推測しない）: data-t66（fix66）→ data-ti（EDIT-01）→ data-tn1（TURNNO1 の照合）。どれも無い・S.turns の長さ以上のカードは
 *   見出しを付けず直前のまとまりに含める。同じターンがもう一度後ろに出てきたら（fix620 repairPast の後の末尾など）見出しを出さず、
 *   そのカードだけ TURNNO1 の「Nターン目」を残す（data-cg1dup）。
 * ■最下部: 見出しで高さが変わった・札で列の高さが変わったとき、書き込みの前に最下部（60px 以内）にいて、fix222 の __convPinned が false でなければ最下部へそろえる。
 *   開いた直後・組み直しの最初の送りは既存の fix66 / fix295 / fix222 に任せる（見出しが無いことは根拠にしない・GPT #FUN1-52 Q3）。
 *   r2（出荷後）: 書く前に「利用者が最新を追っている」（fix222 の追従フラグ true かつ fix295 の記録が最下部＝どちらも既存の状態）ときも、位置に関係なくそろえる。
 *   書き込みは stream.scrollTop = scrollHeight の 1 つだけ＝fix222 の門を通る（読み返し中は門が拒む）。
 * ■しないこと: localStorage / sessionStorage / IndexedDB / S.turns / セーブへ書かない（読むのは kill だけ）。AI・sys・送信・アイコンに触れない。className は触らない。
 * ■kill: localStorage v292DfixCONVGRP1Off='1'（読み込み時＝何もしない／動作中＝2 秒以内に属性・style を外して止まる）
 * ■検証口: window.__v292DfixCONVGRP1.status() / .refresh()
 * ===================================================================== */
(function(){
  'use strict';
  if (window.__v292DfixCONVGRP1) return;
  var KEY = 'v292DfixCONVGRP1Off', STYLE_ID = 'v292DfixCONVGRP1-style';
  function off(){ try { return localStorage.getItem(KEY) === '1'; } catch(e){ return false; } }
  function headOff(){ try { return localStorage.getItem('v292DfixCONVHEAD1Off') === '1'; } catch(e){ return false; } }   /* ★CONVHEAD1 の kill（札の決め方だけ前に戻す） */
  var ST = { off: false, runs: 0, writes: 0, groups: 0, cards: 0, unknown: 0, dups: 0, repins: 0, lastMs: 0, maxMs: 0, stopped: false, err: null };
  window.__v292DfixCONVGRP1 = { status: function(){ var o = {}; for (var k in ST) o[k] = ST[k]; o.off = off(); return o; }, refresh: function(){ return run(); } };
  if (off()){ ST.off = true; ST.stopped = true; return; }

  /* ---------- 見た目 ---------- */
  var FONT = 'font:600 10.5px/1.2 -apple-system,BlinkMacSystemFont,"Hiragino Sans",system-ui,sans-serif;letter-spacing:.06em;white-space:nowrap;';
  var SMALL = 'font:400 10px/1.2 -apple-system,BlinkMacSystemFont,"Hiragino Sans",system-ui,sans-serif;white-space:nowrap;';
  var H = '#dialogue-stream[data-cg1] .v292-dlg-card[data-cg1h]';
  var CSS = ''
    + '#dialogue-stream[data-cg1] .v292-dlg-card[data-tn1]:not([data-cg1dup]):not([data-cg1h])::before{content:none !important}'   /* 見出しのカードは下の見出しの規則が ::before を使う */
    + '#dialogue-col .col-hdr-sub[data-cg1read]{font-size:0 !important}'
    + '#dialogue-col .col-hdr-sub[data-cg1read]::after{content:"TURN " attr(data-cg1read) " を表示中";' + FONT + 'font-size:11px;color:var(--tx,#e0def0);opacity:.9;'
    +   'padding:1px 8px;border-radius:9px;background:rgba(139,118,240,.16);border:1px solid rgba(139,118,240,.32)}'
    + H + '{position:relative;margin-top:24px}'
    + H + '[data-cg1first]{margin-top:18px}'
    + H + '::before{content:"TURN " attr(data-cg1h) !important;position:absolute !important;left:-3px !important;right:0 !important;top:-22px !important;height:auto;'
    +   'padding:6px 2px 0 !important;' + FONT + 'color:var(--dim,#9a9ab8) !important;opacity:1 !important;border-top:1px solid rgba(139,118,240,.22);'
    +   'pointer-events:none;-webkit-user-select:none;user-select:none;text-align:left}'
    + H + '[data-cg1first]::before{border-top:0;top:-17px !important;padding-top:0 !important}'
    + H + '[data-cg1n]::after{content:"会話" attr(data-cg1n) "件";position:absolute;right:2px;top:-16px;' + SMALL + 'color:var(--dim,#9a9ab8);opacity:.8;'
    +   'pointer-events:none;-webkit-user-select:none;user-select:none}'
    + H + '[data-cg1first][data-cg1n]::after{top:-17px}';
  function putCss(){
    try { if (document.getElementById(STYLE_ID)) return; var s = document.createElement('style'); s.id = STYLE_ID; s.textContent = CSS; (document.head || document.documentElement).appendChild(s); } catch(e){}
  }

  /* ---------- 読むだけ ---------- */
  function nTurns(){
    var s = null;
    try { if (typeof window.__chronicleGetState === 'function') s = window.__chronicleGetState('CONVGRP1'); } catch(e){}
    try { if (!s) s = window.S || null; } catch(e){}
    return (s && Array.isArray(s.turns)) ? s.turns.length : null;
  }
  function setAttr(el, name, val){
    if (val == null){ if (el.hasAttribute(name)){ el.removeAttribute(name); ST.writes++; } return; }
    val = String(val); if (el.getAttribute(name) !== val){ el.setAttribute(name, val); ST.writes++; }
  }
  function intAttr(el, name){ var v = el.getAttribute(name); return (v != null && /^\d+$/.test(v)) ? parseInt(v, 10) : null; }
  function turnOf(card, nT){
    var ti = intAttr(card, 'data-t66'); if (ti == null) ti = intAttr(card, 'data-ti');
    if (ti == null){ var tn = intAttr(card, 'data-tn1'); if (tn != null && tn > 0) ti = tn - 1; }
    return (ti != null && nT != null && ti >= nT) ? null : ti;
  }
  function hidden(card){ return card.style.display === 'none' || card.hidden; }
  function nearBottom(s){ return (s.scrollHeight - s.scrollTop - s.clientHeight) <= 60; }
  /* 利用者が最新を追っている（既存の状態だけを読む）: fix222 の追従フラグが true で、かつ fix295 が記録した「利用者の最後の位置」が最下部。
     利用者が自分でスクロールすると fix222 / fix295 のどちらかが必ず外れるので、これが両方 true のまま最下部から離れているのは、利用者でなく後から出た要素などで隙間が開いたとき（r2・出荷後の冷えた読み込みの件） */
  function following(){ try { var p = window.__v292ConvStability && typeof window.__v292ConvStability.peek === 'function' ? window.__v292ConvStability.peek() : null; return window.__convPinned === true && !!p && p.atBottom === true; } catch(e){ return false; } }
  function repin(s){ if (window.__convPinned !== false && !nearBottom(s)){ s.scrollTop = s.scrollHeight; ST.repins++; } }   /* fix222 の門を通る唯一の書き込み */

  /* ---------- 見出し（属性だけ） ---------- */
  var cardsNow = null;
  function mark(stream, nT){
    var cards = stream.querySelectorAll('.v292-dlg-card'), runs = [], cur = null, seen = Object.create(null), dupSet = new Set(), unk = 0, i, c;
    for (i = 0; i < cards.length; i++){
      c = cards[i]; var ti = turnOf(c, nT), vis = !hidden(c);
      if (ti == null){ unk++; if (cur && vis) cur.n++; continue; }           /* ターン不明＝直前のまとまりの続き */
      if (!cur || cur.ti !== ti){ cur = { ti: ti, head: null, n: 0, dup: !!seen[ti] }; runs.push(cur); seen[ti] = 1; }
      if (cur.dup){ dupSet.add(c); continue; }                               /* 前に出たターンの再登場＝見出しを出さない */
      if (vis){ if (!cur.head) cur.head = c; cur.n++; }
    }
    var heads = new Set(), first = true;
    for (i = 0; i < runs.length; i++){
      var r = runs[i]; if (r.dup || !r.head) continue;
      heads.add(r.head);
      setAttr(r.head, 'data-cg1h', r.ti + 1); setAttr(r.head, 'data-cg1n', r.n); setAttr(r.head, 'data-cg1first', first ? '1' : null); first = false;
    }
    for (i = 0; i < cards.length; i++){
      c = cards[i];
      if (!heads.has(c)){ setAttr(c, 'data-cg1h', null); setAttr(c, 'data-cg1n', null); setAttr(c, 'data-cg1first', null); }
      setAttr(c, 'data-cg1dup', dupSet.has(c) ? '1' : null);
    }
    ST.groups = heads.size; ST.cards = cards.length; ST.unknown = unk; ST.dups = dupSet.size; cardsNow = cards;
  }

  /* ---------- 今読んでいるターンの札（列の見出しの説明の場所） ---------- */
  var chipRaf = 0;
  function subEl(){ var col = document.getElementById('dialogue-col'); return col ? col.querySelector('.col-hdr .col-hdr-sub') : null; }
  function updChip(){
    chipRaf = 0;
    var s = document.getElementById('dialogue-stream'), sub = subEl(); if (ST.stopped || !s || !sub || !cardsNow) return;
    try {
      var show = null, n = cardsNow.length;
      if (n){
        var top = s.getBoundingClientRect().top, lo = 0, hi = n - 1, f = -1, nT = nTurns();
        /* ★CONVHEAD1（2026-12-13・iPhone 80→81 ターンで「TURN 80 を表示中」のままカードは 81 の件・kill localStorage v292DfixCONVHEAD1Off='1' → 前の動き）:
           最下部（60px 以内）または最新を追っている（following）ときは、いちばん上に数 px 残った前のターンのカードではなく、
           いちばん下の（＝最新の）カードのターンで決める。そのターンの見出しが画面内に見えていれば札は出さない（見出し行が見えている）。
           読み返し中（最下部から離れて追従も外れている）は今までどおり「いちばん上のカード」で決める。 */
        if (!headOff() && (nearBottom(s) || following())){
          for (var e = n - 1; e >= 0 && n - e <= 64; e--){ if (!hidden(cardsNow[e]) && turnOf(cardsNow[e], nT) != null){ f = e; break; } }
        } else
        while (lo <= hi){ var m = (lo + hi) >> 1; if (cardsNow[m].getBoundingClientRect().bottom > top + 4){ f = m; hi = m - 1; } else lo = m + 1; }
        var ti = f >= 0 ? turnOf(cardsNow[f], nT) : null;
        if (ti != null){   /* そのターンの見出しが上に隠れているときだけ */
          var h = f; for (var b = f - 1; b >= 0 && f - b < 64; b--){ if (turnOf(cardsNow[b], nT) !== ti) break; h = b; }
          if (cardsNow[h].getBoundingClientRect().top - 20 < top) show = ti + 1;
        }
      }
      var was = nearBottom(s) || following(), w0 = ST.writes;
      setAttr(sub, 'data-cg1read', show);
      if (ST.writes !== w0 && was) repin(s);
    } catch(e){}
  }
  function onScroll(){ if (!chipRaf) chipRaf = requestAnimationFrame(updChip); }

  /* ---------- 実行 ---------- */
  var mo = null, obs = null, iv = null;
  function run(){
    if (ST.stopped) return false;
    if (off()){ teardown(); return false; }
    var stream = document.getElementById('dialogue-stream'); if (!stream) return false;
    var t0 = performance.now();
    try {
      ST.runs++; putCss();
      var wasBottom = nearBottom(stream) || following(), w0 = ST.writes;
      setAttr(stream, 'data-cg1', 'head');
      mark(stream, nTurns());
      attach(stream);
      /* 見出しで高さが変わった＋書き込みの前に最下部にいた（または利用者が最新を追っていた＝following）→ 最下部をそろえる。
         r2: 後から出た要素で 60px を超える隙間が開いたまま見出しを書くと、上のカードの高さが変わりスクロールアンカーの scroll が起き、
         fix222 の scroll 見張りが追従を外して戻らなくなる（実測で再現）。書く前に追っていたならそろえる。見出しがまだ無いことは根拠にしない（GPT #FUN1-52 Q3） */
      if (ST.writes !== w0 && wasBottom) repin(stream);
      onScroll();
    } catch(e){ ST.err = String(e && e.message || e).slice(0, 120); }
    var dt = Math.round((performance.now() - t0) * 10) / 10; ST.lastMs = dt; if (dt > ST.maxMs) ST.maxMs = dt;
    return true;
  }
  function attach(stream){
    if (obs === stream) return;
    try {
      if (mo) mo.disconnect();
      mo = new MutationObserver(function(){ run(); });   /* 直下の子だけ（自分の書き込みは属性なので自分を起こさない）。microtask＝fix295 の復元より先に形が決まる */
      mo.observe(stream, { childList: true });
      if (obs) obs.removeEventListener('scroll', onScroll);
      stream.addEventListener('scroll', onScroll, { passive: true });
      obs = stream;
    } catch(e){}
  }
  function teardown(){
    try {
      if (mo) mo.disconnect(); if (iv) clearInterval(iv);
      if (obs) obs.removeEventListener('scroll', onScroll);
      var a = document.querySelectorAll('[data-cg1],[data-cg1h],[data-cg1n],[data-cg1first],[data-cg1dup],[data-cg1read]');
      for (var i = 0; i < a.length; i++){ var e = a[i]; e.removeAttribute('data-cg1'); e.removeAttribute('data-cg1h'); e.removeAttribute('data-cg1n'); e.removeAttribute('data-cg1first'); e.removeAttribute('data-cg1dup'); e.removeAttribute('data-cg1read'); }
      var st = document.getElementById(STYLE_ID); if (st && st.parentNode) st.parentNode.removeChild(st);
    } catch(e){}
    ST.stopped = true; cardsNow = null;
  }
  var hooked = false;
  function hookRender(){
    if (hooked) return true;
    try { var U = (0, eval)('typeof UI !== "undefined" ? UI : null'); if (!U || !Array.isArray(U._renderHooks)) return false;
      U._renderHooks.push(function convGrp1Hook(){ try { setTimeout(run, 0); } catch(e){} }); hooked = true; return true; } catch(e){ return false; }
  }
  function start(){
    run();
    var n = 0; (function h(){ if (hookRender() || ++n > 60 || ST.stopped) return; setTimeout(h, 500); })();
    window.addEventListener('resize', onScroll, { passive: true });
    try { iv = setInterval(function(){ if (!document.hidden) run(); }, 2000); } catch(e){}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  try { console.log('[v292DfixCONVGRP1] loaded (kill: localStorage ' + KEY + "='1')"); } catch(e){}
})();
