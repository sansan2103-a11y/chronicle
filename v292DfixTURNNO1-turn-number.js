/* =====================================================================
 * v292DfixTURNNO1-turn-number.js — 展開の描写・会話ログの端に「何ターン目か」を小さく出す（★TURNNO1・2026-12-11・Owner 要望）
 * ---------------------------------------------------------------------
 * ■すること（表示だけ）
 *   ・展開の描写: 各ターンの見出し行（#story > .turn > .player-line）の右端に「N ターン目」。
 *       N = .turn の data-idx + 1（index.html UI.renderTurn が付ける添字。ヘッダの「現Nターン」(fix327) と同じ数え方）。
 *       data-idx が無い・壊れているときは #story 内の .turn の並び順で数える。
 *   ・会話ログ: 各カードの右上に薄く「N ターン目」。ターンの最初のカード（直前のカードと別のターン）は少し濃く（data-tn1h）。
 *       N = カードの data-t66（fix66 repair が付ける元ターンの添字）+ 1。無ければ data-ti（EDIT-01）。
 *       どちらも無いカード（旧ルートの救済カード等）は、そのカードの台詞をターンの _convSays / 入力 / 本文と照らして、
 *       直前のカードのターン以降で最初に見つかったターンにする。見つからなければ出さない（推測で嘘の数字を出さない）。
 * ■やり方（他モジュールと喧嘩しない）
 *   ・既存要素へは自分の data 属性（data-tn1 / data-tn1h）を足す・外すだけ。className / innerHTML / textContent は触らない。
 *   ・文字は CSS の ::after / ::before（attr()）で描く → DOM の子要素も textContent も増えない
 *     （会話ログの照合・話者判定・本文の読み取り・AI へ送る文はどれも textContent / S.turns を見るので影響 0）。
 *   ・値が同じなら書かない（属性の変化通知を無駄に起こさない）。
 *   ・観測は #story と #dialogue-stream の childList（subtree なし）だけ。自分の書き込みは属性なので自分を起こさない＝点滅ループ無し。
 *     120ms にまとめて 1 回。保険に 2 秒ごとの見回り（タブが裏のときは休む）と UI._renderHooks（renderAll/appendTurn の後）。
 * ■しないこと
 *   ・localStorage / sessionStorage / IndexedDB / S.turns / セーブへ 1 バイトも書かない（読むのは OFF スイッチだけ）。
 *   ・Planner / Api / sys / 送信には触れない。
 * ■kill: localStorage v292DfixTURNNO1Off='1'
 *   ・読み込み時に '1' → 何もしない（style も属性も足さない）。
 *   ・動いている途中で '1' → 次の見回り（2 秒以内）で自分の style と属性を全部外して止まる。
 * ■検証口: window.__v292DfixTURNNO1.status() / .refresh()
 * ===================================================================== */
(function(){
  'use strict';
  if (window.__v292DfixTURNNO1) return;
  var KEY = 'v292DfixTURNNO1Off';
  var STYLE_ID = 'v292DfixTURNNO1-style';
  function off(){ try { return localStorage.getItem(KEY) === '1'; } catch(e){ return false; } }

  var ST = { off: false, runs: 0, writes: 0, narr: 0, cards: 0, heads: 0, fallback: 0, unknown: 0, stopped: false, hook: false, err: null };
  var NS = window.__v292DfixTURNNO1 = {
    status: function(){ var o = {}; for (var k in ST) o[k] = ST[k]; o.off = off(); return o; },
    refresh: function(){ return run(); }
  };
  if (off()){ ST.off = true; ST.stopped = true; return; }

  /* ---------- 見た目 ---------- */
  var CSS = ''
    /* 展開の描写: 見出し行の右端（player-line は display:flex; align-items:baseline） */
    + '#story .turn > .player-line[data-tn1]::after{content:attr(data-tn1) "ターン目";margin-left:auto;padding-left:6px;flex:0 0 auto;'
    +   'font:400 10px/1.2 -apple-system,BlinkMacSystemFont,"Hiragino Sans",system-ui,sans-serif;letter-spacing:.02em;white-space:nowrap;'
    +   'color:var(--dim,#8a8aa0);opacity:.75;pointer-events:none;-webkit-user-select:none;user-select:none}'
    /* 会話ログ: 各カードの右上に薄く。そのターンの最初のカード（data-tn1h）は少し濃く＝ターンの切れ目が分かる。
       EDIT-01 の ✕ が右上 28px にあるカード（data-ci 付き）は、その左へ。iPhone では会話ログの枠が狭く、最初のカードが枠の外へ流れやすいので全カードに出す。 */
    + '#dialogue-stream .v292-dlg-card[data-tn1]{position:relative}'
    + '#dialogue-stream .v292-dlg-card[data-tn1]::before{content:attr(data-tn1) "\u30bf\u30fc\u30f3\u76ee";position:absolute;top:4px;right:10px;'
    +   'font:400 10px/1.2 -apple-system,BlinkMacSystemFont,"Hiragino Sans",system-ui,sans-serif;letter-spacing:.02em;white-space:nowrap;'
    +   'color:var(--dim,#8a8aa0);opacity:.45;pointer-events:none;-webkit-user-select:none;user-select:none}'
    + '#dialogue-stream .v292-dlg-card[data-tn1h]::before{opacity:.8}'
    + '#dialogue-stream .v292-dlg-card[data-tn1][data-ci]::before{right:34px}';
  function putCss(){
    try {
      if (document.getElementById(STYLE_ID)) return;
      var s = document.createElement('style'); s.id = STYLE_ID; s.textContent = CSS;
      (document.head || document.documentElement).appendChild(s);
    } catch(e){}
  }

  /* ---------- 状態（読むだけ） ---------- */
  function getS(){
    try { if (typeof window.__chronicleGetState === 'function'){ var s = window.__chronicleGetState('TURNNO1'); if (s) return s; } } catch(e){}
    try { return window.S || null; } catch(e){ return null; }
  }
  function turnsOf(s){ return (s && Array.isArray(s.turns)) ? s.turns : null; }

  function setAttr(el, name, val){
    if (val == null){ if (el.hasAttribute(name)){ el.removeAttribute(name); ST.writes++; } return; }
    val = String(val);
    if (el.getAttribute(name) !== val){ el.setAttribute(name, val); ST.writes++; }
  }
  function intAttr(el, name){
    var v = el.getAttribute(name);
    if (v == null || v === '' || !/^\d+$/.test(v)) return null;
    return parseInt(v, 10);
  }

  /* ---------- 展開の描写 ---------- */
  function doNarr(story, nTurns){
    var list = story.querySelectorAll(':scope > .turn');
    var labeled = 0;
    for (var i = 0; i < list.length; i++){
      var t = list[i];
      var pl = null;
      for (var c = t.firstElementChild; c; c = c.nextElementSibling){ if (c.classList && c.classList.contains('player-line')){ pl = c; break; } }
      if (!pl) continue;
      var idx = intAttr(t, 'data-idx');
      if (idx == null) idx = i;
      if (nTurns != null && idx >= nTurns) { setAttr(pl, 'data-tn1', null); continue; }   /* 保存に無いターン＝出さない */
      setAttr(pl, 'data-tn1', idx + 1);
      labeled++;
    }
    ST.narr = labeled;
  }

  /* ---------- 会話ログ ---------- */
  function norm(x){ return String(x == null ? '' : x).replace(/[\s　「」『』"“”]/g, ''); }
  var FB = null;   /* 照合表（必要になった回だけ作る） */
  function buildFallback(turns){
    var arr = [];
    for (var i = 0; i < turns.length; i++){
      var t = turns[i] || {}, says = Object.create(null);
      if (Array.isArray(t._convSays)) for (var j = 0; j < t._convSays.length; j++){ var c = t._convSays[j]; if (c && c.say) says[norm(c.say)] = 1; }
      if (t.playerText) says[norm(t.playerText)] = 1;
      var nar = t.narrative; if (Array.isArray(nar)) nar = nar.join('\n');
      arr.push({ says: says, narr: norm(nar) });
    }
    return arr;
  }
  function guessTurn(card, turns, from){
    var tx = card.querySelector('.dlg-text');
    var k = tx ? norm(tx.textContent) : '';
    if (!k) return null;
    if (!FB) FB = buildFallback(turns);
    /* 候補 = 台詞・入力が一致するターン（無ければ、4 字以上の台詞が本文に含まれるターン）。
       直前のカードのターン以降に候補があればその最初。以降に無く、候補がちょうど 1 つならそれ。ほかは出さない（あいまい）。 */
    var i, cand = [];
    for (i = 0; i < FB.length; i++) if (FB[i].says[k]) cand.push(i);
    if (!cand.length && k.length >= 4) for (i = 0; i < FB.length; i++) if (FB[i].narr.indexOf(k) >= 0) cand.push(i);
    if (!cand.length) return null;
    var start = (from != null && from >= 0) ? from : 0;
    for (i = 0; i < cand.length; i++) if (cand[i] >= start) return cand[i];
    return cand.length === 1 ? cand[0] : null;
  }
  function doCards(stream, turns){
    FB = null;
    var cards = stream.querySelectorAll(':scope > .v292-dlg-card');
    var nT = turns ? turns.length : null, prev = null, heads = 0, labeled = 0, fb = 0, unk = 0;
    for (var i = 0; i < cards.length; i++){
      var card = cards[i];
      var ti = intAttr(card, 'data-t66');
      if (ti == null) ti = intAttr(card, 'data-ti');
      if (ti != null && nT != null && ti >= nT) ti = null;   /* 消えたターン（取り消し直後の残り）＝出さない */
      if (ti == null && turns){ ti = guessTurn(card, turns, prev); if (ti != null) fb++; }
      if (ti == null){ unk++; setAttr(card, 'data-tn1', null); setAttr(card, 'data-tn1h', null); continue; }
      setAttr(card, 'data-tn1', ti + 1);
      setAttr(card, 'data-tn1h', (ti !== prev) ? (ti + 1) : null);
      if (ti !== prev) heads++;
      prev = ti; labeled++;
    }
    FB = null;
    ST.cards = labeled; ST.heads = heads; ST.fallback = fb; ST.unknown = unk;
  }

  /* ---------- 片づけ（実行中に kill された時） ---------- */
  function teardown(){
    try {
      var s = document.getElementById(STYLE_ID); if (s && s.parentNode) s.parentNode.removeChild(s);
      var a = document.querySelectorAll('[data-tn1],[data-tn1h]');
      for (var i = 0; i < a.length; i++){ a[i].removeAttribute('data-tn1'); a[i].removeAttribute('data-tn1h'); }
    } catch(e){}
    try { if (mo) mo.disconnect(); } catch(e){}
    try { if (iv) clearInterval(iv); } catch(e){}
    ST.stopped = true;
  }

  /* ---------- 実行 ---------- */
  function run(){
    if (ST.stopped) return false;
    if (off()){ teardown(); return false; }
    ST.runs++;
    try {
      putCss();
      var turns = turnsOf(getS());
      var nT = turns ? turns.length : null;
      var story = document.getElementById('story');
      if (story) doNarr(story, nT);
      var stream = document.getElementById('dialogue-stream');
      if (stream) doCards(stream, turns);
      attach(story, stream);
      return true;
    } catch(e){ ST.err = String(e && e.message || e).slice(0, 120); return false; }
  }
  var timer = null;
  function soon(){ if (ST.stopped || timer) return; timer = setTimeout(function(){ timer = null; run(); }, 120); }

  var mo = null, obsStory = null, obsStream = null;
  function attach(story, stream){
    if (typeof MutationObserver !== 'function') return;
    if (story === obsStory && stream === obsStream) return;   /* 同じ要素なら付け直さない */
    try {
      if (mo) mo.disconnect();
      mo = new MutationObserver(soon);
      if (story) mo.observe(story, { childList: true });
      if (stream) mo.observe(stream, { childList: true });
      obsStory = story; obsStream = stream;
    } catch(e){}
  }
  function hookRender(){
    if (ST.hook) return true;
    try {
      var U = (0, eval)('typeof UI !== "undefined" ? UI : null');
      if (!U || !Array.isArray(U._renderHooks)) return false;
      U._renderHooks.push(function turnNo1Hook(){ try { soon(); } catch(e){} });
      ST.hook = true; return true;
    } catch(e){ return false; }
  }

  var iv = null;
  function start(){
    run();
    var n = 0;
    (function h(){ if (hookRender() || ++n > 60 || ST.stopped) return; setTimeout(h, 500); })();
    try { iv = setInterval(function(){ if (document.hidden) return; run(); }, 2000); } catch(e){}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
  try { console.log('[v292DfixTURNNO1] loaded (kill: localStorage ' + KEY + "='1')"); } catch(e){}
})();
