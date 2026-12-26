// =====================================================================
// Chronicle TRPG - v292Dfix405: 状態(fix77)の鮮度＝毎ターン確実な再注入＋一覧の即時反映
//   背景(2026-07-10・実機計測): fix77のstateExt(モデルへ<state>出力を促すEMIT+現在状態
//     ブロック)は Planner._extensions に登録されているが、この経路は現行エンジンで【死んで
//     いる】=注入されない。モデルは履歴の見様見真似で<state>を出すため、出さないターンが
//     あり(実測: 17ターン中storeがT13で停止)、キャラ一覧の状態が古くなる。
//   対策(コア不触・keeper相乗り):
//     (a) fix379c keeperレジストリ(window.__f379reg・Planner.build直ラップで毎ターン注入)へ
//         prio1で「EMIT(fix77と同一文言の複製)＋現在状態ブロック」を登録する。これで死に経路の
//         _extensionsに依らず、毎ターン確実に<state>出力指示と現在状態がsysに乗る。
//         ※fix77本体は不触(EMIT文言の複製のみ)。captureState(_parseExtensions)は生きているので
//           モデルが<state>を出せば同ターンでstoreへ反映される。
//     (b) キャラ一覧モーダルは開いている間は再描画されない→turns増加を1200ms間隔で監視し、
//         モーダルが開いていれば __charlist.open() を呼んで即時反映(fix325のrefreshPanelと同手法)。
//   OFF: localStorage v292Dfix405Off='1'(keeperはoffキーを尊重・(b)も停止)。
//   冪等: window.__v292Dfix405。keeperへの登録はmarker重複で二重登録回避。
// =====================================================================
(function v292Dfix405(){
  'use strict';
  if (window.__v292Dfix405) return;
  window.__v292Dfix405 = true;
  var TAG = '[v292Dfix405:state-freshness]';
  function off(){ try { return localStorage.getItem('v292Dfix405Off') === '1'; } catch(e){ return false; } }
  function getS(){ try { return window.S || (0,eval)('typeof S!=="undefined"?S:null'); } catch(e){ return null; } }
  // Phase2 S1b: keeper登録テキスト痩身。<state>出力契約(EMIT405)＋前提1行のみに縮め、
  //   fix192 stateBlock と二重掲載だった「全キャラ現在状態一覧」(statesBlock405)を除去する。
  //   v292Dfix405SlimOff='1' で旧テキスト(一覧つき)へ復帰（statesBlock405は分岐で温存）。
  function slim(){ try { return localStorage.getItem('v292Dfix405SlimOff') !== '1'; } catch(e){ return true; } }
  /* ★U2(R118F ARCHITECTURE RULING — ACCEPT B / 2026-08-28): D1 feature boundary。
     engineMode1 かつ D1(v292Dfix77XClear='1') ON のとき、D1 の deterministic contract と
     競合する posterior EMIT405 を suppression する（V5 causal probe の S1 arm と同一の sys 形状）。
     ・D1 OFF（既定）では条件が偽 → 従来 text をそのまま返す = legacy exact parity（バイト不変）
     ・engineMode0 では suppression しない（legacy engine0 behavior）
     ・kill switch: v292Dfix405D1SuppressOff='1' → D1 ON のままでも EMIT405 を復活
     ・registration 削除・registry order 変更・marker 変更は行わない（text() の条件分岐のみ） */
  function engineOn405(){
    try { if (window.__v292NewEngine && typeof window.__v292NewEngine.engineOn === 'function') return !!window.__v292NewEngine.engineOn(); } catch(e){}
    try { return localStorage.getItem('v292EngineMode') === '1'; } catch(e){ return false; }
  }
  function d1Suppress405(){
    try {
      return localStorage.getItem('v292Dfix77XClear') === '1'
        && engineOn405()
        && localStorage.getItem('v292Dfix405D1SuppressOff') !== '1';
    } catch(e){ return false; }
  }
  var SLIM_LINE = '\n・【各キャラの現在の状態】節を反応の前提にする。回復イベント無しに改善・平常化させない。';

  // ---- EMIT405: fix77 の EMIT と同一文言(複製・fix77本体は不触) ----
  var EMIT405 =
    '\n\n【状態の出力（fix77・必須）】\n' +
    '本文の最後に、今ターンで状態が動いたキャラだけ次形式で1行ずつ出力する（変化が無いキャラは省略可）:\n' +
    '<state who="名前" からだ="…" こころ="…" 本能="…"/>\n' +
    '・who は cast の名前。3軸は今この瞬間の状態を簡潔な自由記述で。\n' +
    '・このタグは本文（地の文・セリフ）には絶対に含めない。必ず本文の後に独立して置く。';

  /* ★fix962（GPT #127-A Q1_STATE_EMISSION・2026-10-15・既定 OFF）<state> 出力指示の最小の文言変更。
     実ログ（2026-10-06・smukqn）: 名前も台詞も無い負傷者（泥の若い女）が状態に一度も載らず、後のターンで
     説明なく回復した／主人公の状態が 7 ターン目のまま止まった。→ 2 行だけ言い換える（新しいブロックは足さない）:
       ・けが・出血・痛み・意識・体の動きが変わった人物は、主人公も喋らない人物も必ず出す
       ・既に使った名前・一覧の名前を優先。名前の無い人物は呼び名を 1 つに決めて同じ場面では変えない
     fix77（一時：からだ/こころ/本能）と fix190（持続：傷/関係/未解決）の区別・形式は変えない。
     ON : localStorage v292Dfix962On='1'（既定 OFF＝従来とバイト一致）／ OFF 強制: v292Dfix962Off='1' */
  var DEFAULT_ON962 = false;
  function on962(){
    try {
      if (localStorage.getItem('v292Dfix962Off') === '1') return false;
      return DEFAULT_ON962 || localStorage.getItem('v292Dfix962On') === '1';
    } catch(e){ return false; }
  }
  var EMIT405_Q1 =
    '\n\n【状態の出力（fix77・必須）】\n' +
    '本文の最後に、今ターンで状態が動いたキャラだけ次形式で1行ずつ出力する（変化が無いキャラは省略可）。けが・出血・痛み・意識・体の動きが変わった人物は、主人公も、喋らない人物も必ず出す:\n' +
    '<state who="名前" からだ="…" こころ="…" 本能="…"/>\n' +
    '・who は cast の名前。既に使った名前があればそれを使う。名前の無い人物は呼び名を1つに決め、同じ場面では変えない（「女」「娘」「若い女」を別人として出さない）。3軸は今この瞬間の状態を簡潔な自由記述で。\n' +
    '・このタグは本文（地の文・セリフ）には絶対に含めない。必ず本文の後に独立して置く。';
  /* ★STATEQ1 PH1（laneQUALB・2026-11-12・kill v292DfixPH1Off='1' で従来とバイト一致）:
     この節の書式の見本 からだ="…" こころ="…" 本能="…" の「…」が、そのまま値として写された（実測: こころ= "…"）。
     書式は fix192 の【出力の形式】と同じなので、engineMode1 では見本の行を「書式は【出力の形式】と同じ」に替え、
     engineMode0 では「…」を fix192 と同じ説明語に替える（説明語をそのまま写した値は fix77 の PH1 が取り込まない）。
     どちらも「書くことが無い項目は属性ごと省く・空や記号だけや仮の文字を値にしない」を 1 行添える。 */
  var PH1_TPL_LINE = '<state who="名前" からだ="…" こころ="…" 本能="…"/>\n';
  var PH1_E1_LINE = '（書式は【出力の形式】の <state> の行と同じ）\n';
  var PH1_E0_LINE = '<state who="名前" からだ="今この瞬間の身体" こころ="今の感情" 本能="体が今したいこと"/>\n';
  var PH1_NOTE = '\n・値には実際の様子だけを短く書く。書くことが無い項目は属性ごと省き、空の値・記号だけの値・仮の文字を書かない。';
  function offPH1_405(){ try { return localStorage.getItem('v292DfixPH1Off') === '1'; } catch(e){ return true; } }
  function ph1Text(t){
    if (offPH1_405() || t.indexOf(PH1_TPL_LINE) < 0) return t;
    var x = t.replace(PH1_TPL_LINE, engineOn405() ? PH1_E1_LINE : PH1_E0_LINE);
    var k = x.indexOf('\n・このタグは本文');
    return k >= 0 ? x.slice(0, k) + PH1_NOTE + x.slice(k) : x + PH1_NOTE;
  }
  function emit405(){ return ph1Text(on962() ? EMIT405_Q1 : EMIT405); }

  // ---- statesBlock405: fix77 の buildStatesBlock と同一ロジック(store=window.__v292Dfix77Store) ----
  function statesBlock405(){
    try {
      var store = window.__v292Dfix77Store;
      if (!store) return '';
      var names = Object.keys(store);
      if (!names.length) return '';
      var lines = [];
      names.forEach(function(n){
        var s = store[n]; if (!s) return;
        var parts = [];
        if (s.karada) parts.push('からだ:'+s.karada);
        if (s.kokoro) parts.push('こころ:'+s.kokoro);
        if (s.honno)  parts.push('本能:'+s.honno);
        if (parts.length) lines.push(n + '｜' + parts.join('／'));
      });
      if (!lines.length) return '';
      return '\n\n【各キャラの現在の状態（前ターンからの継続・必ず踏まえる）】\n' +
        lines.join('\n') +
        '\n・この状態を反応の前提にする。回復イベント無しに改善・平常化させない。';
    } catch(e){ return ''; }
  }

  // ---- (a) keeperレジストリへ登録(prio1・毎ターン確実に注入) ----
  (function register(){
    try {
      window.__f379reg = window.__f379reg || [];
      var reg = window.__f379reg;
      var MARKER = '【状態の出力';
      for (var i = 0; i < reg.length; i++){ if (reg[i] && reg[i].marker === MARKER) return; } // 二重登録回避
      reg.push({ off: 'v292Dfix405Off', marker: MARKER, prio: 1, text: function(){
        if (d1Suppress405()) return '';   /* ★U2: D1 boundary（keeper は空文字を skip する） */
        return slim() ? (emit405() + SLIM_LINE) : (emit405() + statesBlock405()); } });   /* ★fix962: 既定は EMIT405 のまま */
      try { console.log(TAG, 'registered to __f379reg (prio1)'); } catch(_){}
    } catch(e){}
  })();

  // ---- (b) キャラ一覧の即時反映: turns増加でモーダルが開いていれば再描画(fix325のrefreshPanel同手法) ----
  var lastLen405 = -1;
  try { setInterval(function(){
    try {
      if (off()) return;
      var s = getS(); if (!s || !Array.isArray(s.turns)) return;
      var curLen = s.turns.length;
      if (lastLen405 >= 0 && curLen > lastLen405){
        if (document.querySelector('.v292Dfix145-modal') && window.__charlist && typeof window.__charlist.open === 'function'){
          if (document.querySelector('.v292Dfix145-modal [data-note1="row"]')) return; // 編集が終わるまで次の確認に回す
          window.__charlist.open();
        }
      }
      lastLen405 = curLen;
    } catch(e){}
  }, 1200); } catch(e){}

  // ---- (c) ロード通知 ----
  try { console.log(TAG, 'loaded (off=' + (off() ? '1' : '0') + ')'); } catch(_){}
})();
