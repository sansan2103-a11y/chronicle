// =====================================================================
// Chronicle TRPG - v292Dfix464: 裸セリフを受信時に <say> へ昇格（話者ミスの上流根治）
// ---------------------------------------------------------------------
// 背景(fix462で確定): モデルはセリフの一部を <say who> で囲まず地の文に裸の「」で書く。
//   index.html の裸引用フォールバックは話者候補が登録名フルネームのみ → 短縮名(澪/ひなた)が
//   拾えず「登場者0人→主人公」に落ちる = NPCの台詞が主人公へ吸われる。
//   fix462 は**出来上がったカードを直す**下流の手当て。本fixは**上流**で、
//   応答を受け取った瞬間に裸セリフへ話者タグを付け、そもそも誤帰属を起こさせない。
//
// 効果:
//   ・会話ログの話者が正しくなる（fix462 に頼らない）
//   ・**モデルが次ターンで読む履歴(_convSays/recentDialogues)も正しくなる**（誤りの自己強化を断つ）
//   ・状態追跡(<state>)や関係ゲージなど、話者を使う全機能が正しい入力を得る
//
// 方式: fetch境界(応答受信直後)で choices[0].message.content を書き換える。
//   ・対象は「行全体が「…」だけの裸セリフ」のみ（地の文中の引用は触らない）
//   ・話者は fix462 の解決器(前後の行の「Xの声が」「Xは…言った」)で決める
//   ・**強い手がかり(score>=4)のときだけ**タグ化。曖昧なら裸のまま（従来動作＋fix462が受ける）
//   ・既に <say> が付いている行、<react>/<state> 以降は不触
//
// 既定ON。OFF: localStorage v292Dfix464Off='1'
// 検証口: window.__v292Dfix464 = { promote, stats }
// =====================================================================
(function(){
  'use strict';
  if (window.__f464done) return; window.__f464done = 1;
  var TAG = '[v292Dfix464:say-promote]';

  function off(){ try { return localStorage.getItem('v292Dfix464Off') === '1'; } catch(e){ return false; } }
  /* ★VOICESRC1（2026-12-22・GPT #COWORK-3198 L5①・#COWORK-3205 U1・kill v292DfixVOICESRC1Off='1'＝前の動き）: 昇格の記録（stats.last）を、物語の本文の返事だけが書き換える。
     前は、本文の直後に走る別の依頼（話者の判定・台帳など）の返事が毎回上書きしていたので、fix616 が「推定で付いた札」と分からず、確かな札として残していた（隔離で 12/29）。
     ・別の依頼の返事は、昇格があっても本文の記録に触れない（stats.lastOther に置くだけ）。
     ・本文の返事は、昇格が無くても記録を空にする（前のターンの記録を残さない）。新しい本文の返事を記録した後に届いた、古い本文の依頼の返事は記録しない。
     ・記録の台詞は 80 字まで持つ（前は 14 字。fix616 がカードの台詞と照らすので、同じ出だしの別の台詞に当たらない）。その本文のターンより後のターンには使わせない（stats() が空にする）。
     ・同じターンに本文の返事が 2 つ以上あるとき（短すぎ・再掲の書き直し、出口ガードの再生成。1 回目が採られることもある）は、できあがったターンの文に「自分にしか無い文」が残っている返事の昇格を使う。
       割合では比べない（短い不採用の返事が 100% で勝つ＝GPT #COWORK-3228 M8b）。どちらとも決められないときは、両方の昇格を残す（推定の印を消さない側）。
     ・promotedAs(台詞, ターンの番号) … このページで、そのターンに採られた本文の返事で昇格させた台詞の話者（由来の記録が後から作り直されたときの照らし先。fix377 が読む。保存しない）。
       控え（REPS）に入れるのは本文の返事だけ（別の依頼・遅れて届いた古い返事は入れない）。返事がなるターンの番号つきなので、別のターンの同じ台詞は巻き込まない。 */
  function srcOff(){ try { return localStorage.getItem('v292DfixVOICESRC1Off') === '1'; } catch(e){ return false; } }
  var NSEQ = 0, REPS = [];
  function isNarr(init){ try { if (init.body.indexOf('＜あなたの役割＞') < 0) return false; var m = JSON.parse(init.body).messages; for (var i = 0; m && i < m.length; i++){ if (m[i] && m[i].role === 'system' && typeof m[i].content === 'string') return m[i].content.indexOf('＜あなたの役割＞') >= 0; } } catch(e){} return false; }
  function sayKey(t){ return String(t || '').replace(/[\s　。、，．！？!?…‥・「」『』]/g, '').slice(0, 80); }
  function turnsNow(){ try { var S = getS(); return (S && Array.isArray(S.turns)) ? S.turns.length : null; } catch(e){ return null; } }
  function flat(c){ return String(c || '').split(/<react|<state/)[0].replace(/<[^>]*>/g, '').replace(/[\s　。、，．！？!?…‥・「」『』]/g, '').slice(0, 8000); }
  function chunksOf(c){ var o = [], h = {}; String(c || '').split(/<react|<state/)[0].replace(/<[^>]*>/g, '\n').split(/[。！？!?「」『』\n]/).forEach(function(x){ var k = sayKey(x); if (k.length >= 4 && !h[k] && o.length < 80){ h[k] = 1; o.push(k); } }); return o; }
  function turnText(ti){ try { var t = getS().turns[ti]; if (!t) return ''; var f = function(x){ return Array.isArray(x) ? x.join('') : String(x || ''); }; return (f(t.narrative) + '|' + f(t.plan && t.plan.narrative)).replace(/<[^>]*>/g, '').replace(/[\s　。、，．！？!?…‥・「」『』]/g, ''); } catch(e){ return ''; } }
  /* そのターンに採られた返事（ふつうは 1 つ）。2 つ以上あるとき、返事 X を外すのは、別の返事 Y があって「X に無い Y の文がターンに残っていて、Y に無い X の文は 1 つも残っていない」ときだけ。 */
  function repsFor(ti){
    var c = REPS.filter(function(r){ return r.ti === ti; }); if (c.length < 2) return c;
    var tx = turnText(ti); if (!tx) return c;
    var only = function(a, b){ return a.ch.some(function(k){ return b.tx.indexOf(k) < 0 && tx.indexOf(k) >= 0; }); };   /* a にだけある文が、ターンに残っているか */
    return c.filter(function(x){ return !c.some(function(y){ return y !== x && only(y, x) && !only(x, y); }); });
  }
  function logOut(rs){ var o = [], h = {}; rs.forEach(function(r){ r.log.forEach(function(e){ var k = e.who + '|' + e.full; if (h[k]) return; h[k] = 1; o.push({ who: e.who, score: e.score, say: e.full }); }); }); return o; }
  function note(narr, seq, log, content){
    if (srcOff()){ stats.last = log.map(function(e){ return { who: e.who, score: e.score, say: e.say }; }); return; }
    if (!narr){ if (log.length) stats.lastOther = log.map(function(e){ return { who: e.who, score: e.score, say: e.say }; }); return; }
    if (seq < stats.storySeq){ if (log.length) stats.lateDrop++; return; }
    var L = turnsNow(), r = REPS.length ? REPS[REPS.length - 1] : null;
    if (r && r.seq === seq) r.log = log;
    else { if (L != null) REPS = REPS.filter(function(x){ return x.ti != null && x.ti <= L; }); REPS.push({ ti: L, seq: seq, ch: chunksOf(content), tx: flat(content), log: log }); if (REPS.length > 120) REPS.splice(0, REPS.length - 120); }   /* いまのターン数より後の控え＝取り消しで無くなったターンの分は捨てる */
    stats.storySeq = seq; stats.lastTurns = L; stats.last = logOut([REPS[REPS.length - 1]]);
  }
  function getS(){ try { return (0,eval)('typeof S!=="undefined" ? S : null'); } catch(e){ return null; } }
  var stats = { turns: 0, promoted: 0, left: 0, nonSpeech: 0, last: [], lastOther: [], storySeq: 0, lastTurns: null, lateDrop: 0 };
  /* ★464NS（2026-12-11・手直し版の物語だけ・kill v292Dfix464NsOff='1'）: A2 の 100 ターン試験で、黒板のチョークの文字「いそいで」と声（T14）が
     美優のカードになった（GPT #FUN1-27 Q3③）。直前・直後の行に「書かれた文字」を示す語があり、話す語が無い行は、昇格させない（裸のまま残す）。 */
  var WRITTEN = /文字|書かれ|書いて|書き残|記され|刻まれ|張り紙|貼り紙|札|看板|黒板|チョーク|紙に|紙には|メモ|ノート|名札|表札|日記|手紙|画面に|浮かび上が|読める|読んだ|読む|綴られ/;
  var SPOKE = /言[っうい]|呟|囁|叫|声|告げ|答え|問[いう]|話し|口を開|口が動/;
  var SHORTW = /^[^、。！？!?…〜ー]{1,14}$/;   /* 書かれた文字らしい形（14 字以内・句読点や……が無い） */
  function nsOn(){ try { if (localStorage.getItem('v292Dfix464NsOff') === '1') return false; var A = window.__v292DfixA2SEND1; return !!(A && typeof A.active === 'function' && A.active()); } catch(e){ return false; } }
  function writtenAround(lines, i){ var p = '', n = '';
    for (var a = i - 1; a >= 0; a--){ if (String(lines[a] || '').trim()){ p = String(lines[a]); break; } }
    for (var b = i + 1; b < lines.length; b++){ if (String(lines[b] || '').trim()){ n = String(lines[b]); break; } }
    var near = p.slice(-40) + '\n' + n.slice(0, 40); return WRITTEN.test(near) && !SPOKE.test(near); }

  function names(){
    var out = [];
    try {
      var S = getS();
      if (S && S.cast){
        if (S.cast.hero && S.cast.hero.name) out.push(String(S.cast.hero.name).trim());
        (S.cast.npcs || []).forEach(function(n){ if (n && n.name) out.push(String(n.name).trim()); });
      }
    } catch(e){}
    return out.filter(Boolean);
  }

  // 本体(pure)。text=モデルの生応答。tokens=fix462のトークン表。
  function promote(text, tokens, resolve){
    var s = String(text || '');
    if (!s || !tokens || !tokens.length || typeof resolve !== 'function') return { text: s, promoted: 0, left: 0, log: [] };
    // <react/<state 以降は触らない
    var cut = s.search(/<react|<state/);
    var head = (cut >= 0) ? s.slice(0, cut) : s;
    var tail = (cut >= 0) ? s.slice(cut) : '';
    var lines = head.split('\n');
    var promoted = 0, left = 0, log = [];
    for (var i = 0; i < lines.length; i++){
      var l = lines[i];
      var t = String(l || '').trim();
      if (!t) continue;
      if (t.indexOf('<say') >= 0 || t.indexOf('<') === 0) continue;          // 既にタグ / 他のタグ行
      var m = t.match(/^[「『]([^」』]{2,})[」』]$/);                          // 行全体が裸のセリフ
      if (!m) continue;
      var say = m[1];
      if (nsOn() && SHORTW.test(say.trim()) && writtenAround(lines, i)){ left++; stats.nonSpeech++; continue; }   /* ★464NS: 短く句読点の無い「」だけ（台詞らしい文は対象外） */
      var r = null;
      try { r = resolve(head, t, tokens); } catch(e){ r = null; }
      if (!r || r.score < 4 || !r.who){ left++; continue; }                   // 強い手がかりだけ採用
      lines[i] = l.replace(t, '<say who="' + r.who + '">' + say + '</say>');
      promoted++;
      log.push({ who: r.who, score: r.score, say: say.slice(0, 14), full: say.slice(0, 80), k: sayKey(say) });   /* k: 照らす文字列（約物を除いてから 80 字。札の側と同じ順序＝#COWORK-3228 M9） */
    }
    return { text: lines.join('\n') + tail, promoted: promoted, left: left, log: log };
  }

  // ---- fetch境界（応答受信直後） ----
  function isStoryCall(url, init){
    try {
      var u = String((url && url.url) || url || '');
      if (!/workers\.dev|openrouter/.test(u)) return false;
      if (!init || init.method !== 'POST' || typeof init.body !== 'string') return false;
      return init.body.indexOf('"messages"') >= 0;    // 物語生成(chat)のみ。画像は対象外
    } catch(e){ return false; }
  }

  var of = window.fetch;
  var wrapped = function(url, init){
    var p = of.apply(this, [url, init]);
    if (off() || !isStoryCall(url, init)) return p;
    var narr = !srcOff() && isNarr(init), seq = narr ? ++NSEQ : 0;   /* ★VOICESRC1: 本文の依頼か・送った順 */
    return p.then(function(res){
      if (!res || !res.ok) return res;
      return res.clone().text().then(function(txt){
        try {
          var j = JSON.parse(txt);
          var c = j && j.choices && j.choices[0] && j.choices[0].message;
          if (!c || typeof c.content !== 'string') return res;
          if (narr && !srcOff()) note(true, seq, [], c.content);   /* ★VOICESRC1: 本文の返事が来た＝前のターンの記録は終わり（この後で昇格できない回も空のまま） */
          var x = window.__v292Dfix462x;
          if (!x || typeof x.tokensOf !== 'function' || typeof x.resolve !== 'function') return res;
          var ns = names();
          if (ns.length < 2) return res;
          var r = promote(c.content, x.tokensOf(ns), x.resolve);
          stats.turns++; stats.promoted += r.promoted; stats.left += r.left; note(narr, seq, r.log, c.content);
          if (!r.promoted) return res;
          c.content = r.text;
          try { console.log(TAG, '裸セリフ→タグ昇格:', r.promoted, '件 / 見送り', r.left, '件', JSON.stringify(r.log.map(function(e){ return { who: e.who, score: e.score, say: e.say }; }))); } catch(e){}
          return new Response(JSON.stringify(j), { status: res.status, statusText: res.statusText, headers: res.headers });
        } catch(e){ try { console.warn(TAG, 'skip:', e && e.message); } catch(_){} return res; }
      }).catch(function(){ return res; });
    });
  };
  try { Object.keys(of).forEach(function(k){ wrapped[k] = of[k]; }); } catch(e){}   // fix419教訓: own props全継承
  wrapped.__f464 = true;
  window.fetch = wrapped;

  window.__v292Dfix464 = { __armed: true, promote: promote, isOff: off,
    stats: function(){ try { if (!srcOff() && stats.lastTurns != null){ var n = turnsNow(); if (n != null && n > stats.lastTurns + 1) stats.last = []; else if (n === stats.lastTurns + 1) stats.last = logOut(repsFor(stats.lastTurns)); } } catch(e){} return stats; },   /* ★VOICESRC1: その本文のターンができたら、採られた返事の昇格だけ。後のターンでは空 */
    promotedAs: function(say, ti){ var k = sayKey(say), out = []; if (srcOff() || !k) return out; var rs = (ti == null) ? REPS : repsFor(ti).concat(REPS.filter(function(r){ return r.ti == null; })); rs.forEach(function(r){ r.log.forEach(function(e){ if (e.k === k && out.indexOf(e.who) < 0) out.push(e.who); }); }); return out; } };
  try { console.log(TAG, 'armed'); } catch(e){}
})();
