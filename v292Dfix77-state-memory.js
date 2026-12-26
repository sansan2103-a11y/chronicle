// Chronicle TRPG - v292Dfix77: 状態の記憶（state memory）
// 目的: fix76 の土台(からだ/こころ/本能)を「ターンを跨いで覚える」層。モデルに各キャラの
//   現在状態を <state> タグで吐かせ、解析して保存し、次ターンの system に再投入する。
//   これで前ターンの傷・恐怖・喪失が次ターンも効き続ける（=淡々リセットの解消）。
// 設計（おしんと合意）:
//   ・モデルは本文末に、状態が動いたキャラだけ次形式で出力:
//       <state who="名前" からだ="…" こころ="…" 本能="…"/>
//   ・3軸は自由記述（眼球貫通・腸が出る等の固有の傷もそのまま保持できる）
//   ・解析して store に保存（localStorage 永続）、表示からは必ず剥がす
//   ・次ターン: 保存済み状態を system に「各キャラの現在の状態」として注入
// 実装の要点（実機検証済み）:
//   ・parsePlan(rawString) は <state> を plan.narrative(配列) にそのまま通す＝parseExtension で
//     拾える。core は剥がさないので、ここで剥がさないと表示に漏れる→必ず strip する。
//   ・emit 指示と現在状態の注入は _extensions(system)。capture+strip は _parseExtensions。
// 互換: 純追加。<state> は fix77 が必ず strip するので表示漏れ無し。
// flag: window.__v292Dfix77Active
(function v292Dfix77(){
  'use strict';
  if (window.__v292Dfix77Active) return;
  window.__v292Dfix77Active = true;
  var TAG = '[v292Dfix77:state-memory]';
  var LSKEY = 'v292Dfix77States';
  /* ★fix539(2026-07-25・GPT監査P0): S の取得は index.html が提供する正式APIを第一経路にする。
     背景: 間接eval 頼みの取得が実機で無言のまま null を返し、判定が丸ごと空振りした
     (実測: normalizeConvWho が 0 件。詳細は index.html の fix539 コメント)。
     fix538b の「一度取れた S を覚える」永続キャッシュは、別スロットの S を握り続ける危険があるため撤去。
     以降の3経路は index.html が古いキャッシュのときだけ使う移行期の後方互換。 */
  function note539(feature, reason, err){
    try { if (window.__chronicleState && typeof window.__chronicleState.note === 'function')
            window.__chronicleState.note(feature, reason, err); } catch(e){}
  }
  function getS77(){
    var g = null;
    try { g = window.__chronicleGetState; } catch(e){}
    if (typeof g === 'function'){
      try { var a = g('fix77'); if (a) return a; } catch(e){ note539('fix77', 'getter-threw', e); }
    } else { note539('fix77', 'getter-missing'); }
    /* ここから下は index.html が fix539 より古いキャッシュのときだけ通る移行期の後方互換。
       ★fix539b(GPT裁定): 正式APIが失敗したのにフォールバックが救えた場合は必ず記録する
       (「getterは失敗するのに旧経路は成功する」が再捕獲できれば機序特定の決定打になる)。 */
    /* ★fix539c: window.S を lexical S より先に見る。理由は2つ:
         (1) GPTが示した統一形もこの順序。(2) **読取専用フォレンジックの土台**。
         配信JSを new Function へ流してモックwindowを渡す検証手法では、bare S は
         **本物のページの const S へ解決してしまう**(実測: モック7ターンのはずが本物38ターンを返した)。
         window.S を先に見れば、モックを渡した時にモックが勝つ。本番では window.S は
         undefined なので、この順序変更で本番の挙動は変わらない。 */
    try { if (window.S){ note539('fix77', 'rescued-by-window'); return window.S; } } catch(e){}
    try { if (typeof S !== 'undefined' && S){ note539('fix77', 'rescued-by-lexical'); return S; } } catch(e){}
    try { var u = (0,eval)('typeof S!=="undefined"?S:null');
          if (u){ note539('fix77', 'rescued-by-eval'); return u; }
          note539('fix77', 'legacy-eval-null'); }
    catch(e){ note539('fix77', 'legacy-eval-threw', e); }
    return null;
  }
  function getPlanner(){ try { return (0,eval)('typeof Planner!=="undefined"?Planner:null'); } catch(e){ return null; } }

  // ---- store（キャラ名 -> {karada,kokoro,honno,turn}）localStorage 永続 ----
  var store = (function(){ try { return JSON.parse(localStorage.getItem(LSKEY)||'{}') || {}; } catch(e){ return {}; } })();
  // v292Dfix223f: 既存ストアの値頭タグ断片(「<関係:」等)を一度だけ浄化(過去ターンの捕捉残骸)
  (function(){
    try {
      var A = window.__v292DfixDAdm;
      if (A && typeof A.registerC === 'function')
        A.registerC('fix77.sanitize223f',
          'store 自身（clean は純関数・冪等。メモリ側は既に正規化済み）',
          '次の captureState → persist（store 全体を直列化する）',
          'C7b boot sanitize');
    } catch(e){}
  })();
  (function sanitize223f(){
    try{
      var changed=false;
      var clean=function(v){ if(v==null) return v; var x=String(v).replace(/^[\s　]*<\/?[^>\s:：]{1,12}[:：]?\s*/,'').replace(/[<>]/g,'').replace(/\s+/g,' ').trim(); if(x!==v) changed=true; return x; };
      Object.keys(store).forEach(function(n){ var s=store[n]; if(!s||typeof s!=='object') return;
        ['karada','kokoro','honno','mokuteki','kizu','kankei','mikaiketsu'].forEach(function(k){ if(s[k]!=null) s[k]=clean(s[k]); });
      });
      /* ★★fix748(Phase C / C7b = Class C): boot 時の 1 回きりの正規化。
           RECOMPUTATION_SOURCE  = store 自身（clean は純関数・冪等。メモリ側の値は既に正規化済み）
           RECOMPUTATION_TRIGGER = 次の captureState → persist（store 全体を直列化するので
                                   正規化済みの値がそのまま書かれる）
         ＝ この 1 回の persist を飛ばしても、次に <state> を1つでも捕捉した時点で
            正規化済みの store 全体が書かれる。boot 限定ではあるが、
            **同一 session 内で必ず来る次の persist が TRIGGER になっている**。
         ★admission 外で skip した場合でもメモリ側は正規化済みのまま（表示・注入はメモリを読む）。 */
      if(changed){
        /* ★裁定11 GATE1: 「admission 外なら常に skip」ではなく、**実際に lock を取って書く**。
           BUSY のときだけ SKIP_THIS_PERSIST。同期契約は persistC が保つ。 */
        var A748 = null;
        try { A748 = window.__v292DfixDAdm; } catch(_){}
        if (A748 && typeof A748.persistC === 'function')
          A748.persistC('fix77.sanitize223f', function(){ localStorage.setItem(LSKEY, JSON.stringify(store)); });
        else localStorage.setItem(LSKEY, JSON.stringify(store));
      }
    }catch(e){}
  })();
  /* ★fix532(2026-07-25・GPT監査がB-2の前提条件として先行を指名):
       このストアは**ページ読み込み時に1回だけ**読まれ `store` の参照が固定される。
       一方 fix246 は setItem のたびに 'v292Dfix77States' へ**その時点のアクティブスロット接尾辞**を付ける。
       つまり読み込み後にアクティブスロットが変わると、**前の物語の状態が丸ごと新しい物語のキーへ書かれる**。
       (features.js:5970 loadSlot は location.reload() しないため、この経路が成立しうる)
       実測の裏付け: 離島16ターンの物語の状態ストアに、廃墟遊園地の物語の5人だけが入っていた。
     ■fix784(2026-09-01) コメント訂正(コード変更 0):
       旧記「現状 fix527 が遮断しているので通常は休眠」は**多タブでは偽**だった。
       fix527 が弾けるのは**自 document からの**ポインタ書換だけで、別タブが自分の物語を
       開いて chr6_active_slot を動かすのは当然止められない(実測: ct_multitab_repro R5-2)。
       したがって curSfx() は別タブの操作で変わり、persist() の fix532 ガードは**実際に発火しうる**。
       ただし fix783 以降、実際の読書き先を決める fix246 の suffix() は fix694 document authority へ
       固定されたので、LSKEY の実キーは document 内で**不変**であり、この読み直しは
       **自 story のストアを読み直す**だけになった(= 別物語の状態が混入する経路は閉じた)。
       残るのは「発火したターンの <state> 捕捉が一回分落ちる」安全側の振る舞いだけで、
       それは下の fix532b の診断値(stateUpdatesDroppedOnReload)で既に計測できる。
       → 実質無害化された。コードとしては二重の安全弁として残す(ここでも塞ぐ)。
     方式: 読み込み時の接尾辞を覚え、**書き込み直前に食い違いを検出したら、書かずに新しい接尾辞のストアを
       読み直す**(自己修復)。前の物語のメモリ内容は破棄する = 別物語のものなのでそれが正しい。
     非破壊: 消すのはメモリ上の中身だけで localStorage は一切消さない。参照は保つ(他fixが掴んでいるため)。
     OFF: localStorage v292Dfix532Off='1' */
  /* ■fix901（SA-2 C4-1・GPT C4 GO_WITH_FIXES・kill: v292Dfix901Off='1'）
     実測（rig/sa2 run_c41e）: 書込先 LSKEY は fix246 が document story key（R1）で解決するのに、
     この guard だけが共有ポインタ chr6_active_slot（R2）を見ていた。別タブが別物語を開くと
     「物語切替」と誤認して、この document の正当な <state> 更新を local / Cloud とも無言で捨てた
     （fix525 が R2 を戻す時にもう 1 回）。→ guard も書込先と同じ document authority を見る。
     document key が無い間（boot 前）は従来どおり R2。loaded 時の suffix が本当に別物語なら従来どおり
     書かずに読み直す（安全装置は残す）。 */
  function curSfx(){
    try {
      if (localStorage.getItem('v292Dfix901Off') !== '1'){
        var dk901 = window.__chronicleDocumentStoryKey;
        if (typeof dk901 === 'string' && dk901) return (dk901 !== 'chr6') ? dk901.replace(/^chr6/, '') : '';
      }
    } catch(e901){}
    try {
      if (typeof window.__chr6Key === 'function'){ var k = window.__chr6Key(); return (k && k !== 'chr6') ? k.replace(/^chr6/, '') : ''; }
      var a = JSON.parse(localStorage.getItem('chr6_active_slot') || 'null');
      return (a && a !== 'default') ? ('_slot_' + a) : '';
    } catch(e){ return ''; }
  }
  function off532(){ try { return localStorage.getItem('v292Dfix532Off') === '1'; } catch(e){ return false; } }
  var loadedSfx = curSfx();
  var stats = { slotMismatchReloads: 0, stateUpdatesDroppedOnReload: 0 };
  function persist(){
    try {
      if (!off532()){
        var now = curSfx();
        if (now !== loadedSfx){
          var fresh = {};
          try { fresh = JSON.parse(localStorage.getItem(LSKEY) || '{}') || {}; } catch(e2){ fresh = {}; }
          var dropped = Object.keys(store).length;
          Object.keys(store).forEach(function(k){ delete store[k]; });
          Object.keys(fresh).forEach(function(k){ store[k] = fresh[k]; });
          loadedSfx = now;
          /* ★fix532b(GPT非阻止指摘): 切替直後に捕捉した最初の<state>は、この読み直しで一緒に破棄されうる。
             データ混入より安全なので許容するが、B-2(状態候補選択)を出す前に実測できるよう診断値を残す。
             読出: window.__v292Dfix532.stats() */
          stats.slotMismatchReloads++;
          stats.stateUpdatesDroppedOnReload += dropped;
          try { console.log(TAG, 'fix532: 物語切替を検出 → 前の物語の状態を書かずにストアを読み直した', now, stats); } catch(_){}
          return;
        }
      }
      if(!window.__v292DfixE64?.stageWrite?.(LSKEY,store)) localStorage.setItem(LSKEY, JSON.stringify(store));
    } catch(e){}
  }
  /* ■fix901b（SA-2 C4-1・kill は fix901 と共通 v292Dfix901Off）
     実測（rig/sa2 c41h_ac8）: doc2 では engine boot（document story key の確定）より前にこの file が
     読まれ、store は fix246 の R2 解決で読まれる。その間に別タブが別物語を開いていると、
     この document の memory に**別物語の states77 が載り**、最初の turn で fix190（features.js
     captureExt）が guard を通らずに persist → 自分の物語の key と Cloud に別物語の状態が混入した。
     → boot 完了（chr:engine-booted、document key 確定）の時点で、読込時の suffix と document の
       suffix が違えば、capture が始まる前に store を document の key から読み直す（書込 0）。 */
  function rebind901(){
    try {
      if (localStorage.getItem('v292Dfix901Off') === '1') return;
      var now = curSfx();
      if (now === loadedSfx) return;
      var fresh = {};
      try { fresh = JSON.parse(localStorage.getItem(LSKEY) || '{}') || {}; } catch(e2){ fresh = {}; }
      var dropped = Object.keys(store).length;
      Object.keys(store).forEach(function(k){ delete store[k]; });
      Object.keys(fresh).forEach(function(k){ store[k] = fresh[k]; });
      stats.bootRebinds = (stats.bootRebinds || 0) + 1;
      stats.bootRebindDropped = (stats.bootRebindDropped || 0) + dropped;
      try { console.log(TAG, 'fix901b: 読込時の物語と document の物語が違う → boot 時に store を読み直した', loadedSfx, '->', now); } catch(_){}
      loadedSfx = now;
    } catch(e){}
  }
  try { window.addEventListener('chr:engine-booted', rebind901); } catch(e){}
  window.__v292Dfix77Store = store;
  /* ★fix961（GPT #127-A Q2_IDENTITY_INTAKE_FIX・2026-10-15）<state who> の取り込みで、
     「既存の人物に一致しない・既存の人物名が他の文字種で崩れた形」を新しい人物として保存しない。
     実例（2026-10-06 バックアップ smujk9）: 「藍色の作務衣の初老の男」に対し who="藍色の作務衣의 初老의 남자"
       が別人として保存され、10 ターン以上 状態ブロックに残った。
     判定（すべて満たす時だけ保留）:
       ① store に同じ名前が無い（既存の行は従来どおり更新＝過去の正本は一括変更しない）
       ② cast・store・fix277 準登録（名前と登録済み別名）のどれとも完全一致しない
       ③ 日本語の文字（かな・漢字）と、それ以外の文字（ハングル・ラテン等）が 1 つの名前に混ざる
       ④ 既存の人物名と 3 文字以上・その名前の半分以上が順に一致する（＝既存人物の崩れた形）
     → 文字種だけでは弾かない（「김민수」「Alice」「김さん」等の新しい人物はそのまま保存）。
     保留した who は保存しない（その tag だけ。本文・他の人物は不変）。記録はメモリ上の診断だけ（新ストアなし）。
     OFF: localStorage v292Dfix961Off='1'（従来と同じ動き） */
  (function(){
    var RE_JP = /[぀-ヿ㐀-䶿一-鿿豈-﫿々〆ヶー]/;
    var RE_L = null; try { RE_L = new RegExp('\\p{L}', 'u'); } catch(e){ RE_L = null; }
    var held = [], counts = { held: 0, checked: 0 };
    function off961(){ try { return localStorage.getItem('v292Dfix961Off') === '1'; } catch(e){ return false; } }
    function chars(s){ return Array.from ? Array.from(String(s)) : String(s).split(''); }
    function isOtherLetter(c){
      if (RE_JP.test(c)) return false;
      if (RE_L) return RE_L.test(c);
      return /[A-Za-zÀ-ɏͰ-ϿЀ-ӿ฀-๿؀-ۿᄀ-ᇿ㄰-㆏가-힯]/.test(c);
    }
    function lcs(a, b){
      var A = chars(a), B = chars(b), prev = new Array(B.length + 1).fill(0);
      for (var i = 1; i <= A.length; i++){
        var cur = [0];
        for (var j = 1; j <= B.length; j++){
          cur[j] = (A[i-1] === B[j-1]) ? prev[j-1] + 1 : Math.max(prev[j], cur[j-1]);
        }
        prev = cur;
      }
      return prev[B.length];
    }
    function knownNames(st){
      var out = [];
      try { Object.keys(st || {}).forEach(function(k){ out.push(k); }); } catch(e){}
      try { var S0 = getS77(); var c = S0 && S0.cast;
            if (c){ if (c.hero && c.hero.name) out.push(String(c.hero.name));
                    (c.npcs || []).forEach(function(n){ if (n && n.name) out.push(String(n.name)); }); } } catch(e){}
      try { var Q = window.__v292QuasiPack; var q = (Q && typeof Q.store === 'function') ? (Q.store() || {}) : {};
            Object.keys(q).forEach(function(k){ out.push(k); var a = q[k] && q[k].ali; if (Array.isArray(a)) a.forEach(function(x){ if (x) out.push(String(x)); }); }); } catch(e){}
      return out;
    }
    // 純関数（検証口）: who と既知の名前一覧から判定
    function judge(who, known){
      var w = String(who || '').trim();
      if (!w) return { hold: false, why: 'empty' };
      if (known.indexOf(w) >= 0) return { hold: false, why: 'known' };
      var cs = chars(w), jp = 0, oth = 0;
      for (var i = 0; i < cs.length; i++){ if (RE_JP.test(cs[i])) jp++; else if (isOtherLetter(cs[i])) oth++; }
      if (!(jp > 0 && oth > 0)) return { hold: false, why: 'not-mixed' };
      var best = null, bestL = 0;
      for (var k = 0; k < known.length; k++){
        var K = known[k]; if (!K || K === w) continue;
        var kl = chars(K).length; if (kl < 2) continue;
        var l = lcs(w, K);
        if (l >= 3 && l >= Math.ceil(kl * 0.5) && l > bestL){ best = K; bestL = l; }
      }
      return best ? { hold: true, why: 'mixed-variant', near: best, lcs: bestL } : { hold: false, why: 'mixed-new' };
    }
    // 取り込み側の入口: true = この who は保存しない
    function hold(who, st, site){
      try {
        if (off961()) return false;
        if (st && Object.prototype.hasOwnProperty.call(st, who)) return false;   // ① 既存の行は従来どおり
        counts.checked++;
        var r = judge(who, knownNames(st));
        if (!r.hold) return false;
        counts.held++;
        held.push({ who: String(who).slice(0, 40), near: r.near, site: site || '', at: Date.now() });
        if (held.length > 20) held.shift();
        try { console.warn('[v292Dfix961:who-intake]', 'held (not stored as a new person):', JSON.stringify({ who: who, near: r.near, site: site })); } catch(_){}
        return true;
      } catch(e){ return false; }                                                  // 例外時は従来どおり保存
    }
    window.__v292Dfix961 = { hold: hold, judge: judge, knownNames: knownNames, lcs: lcs, off: off961,
                             held: function(){ return held.slice(); }, stats: function(){ return { held: counts.held, checked: counts.checked }; } };
  })();
  /* ★R118F Phase B(RULING118F-PREP Q3): 共有guarded commit(単一書込みゲート)。
     - raw persist(=setItem直呼び)は公開しない。公開するのは fix532 guard を必ず通る commit のみ。
     - 書き先スロットは persist 内部(curSfx)で導出。呼び出し側からキー指定は不可。
     - 引数 extStore は同一性検査のみに使う: fix77 の store と別オブジェクトなら書かない
       (caller支給の異物storeで上書きさせない・fail-closed)。
     - semantic ownership は変えない(fix190 の傷/関係/未解決はfix190のまま)。 */
  window.__v292Dfix77CommitStats = { committed: 0, foreignStoreRejected: 0 };
  window.__v292Dfix77Commit = function(extStore){
    try {
      if (extStore != null && extStore !== store){
        window.__v292Dfix77CommitStats.foreignStoreRejected++;
        return false;
      }
      persist();
      window.__v292Dfix77CommitStats.committed++;
      return true;
    } catch(e){ return false; }
  };
  window.__v292Dfix532 = { loadedSfx: function(){ return loadedSfx; }, curSfx: curSfx, off: off532,
    stats: function(){ return { slotMismatchReloads: stats.slotMismatchReloads, stateUpdatesDroppedOnReload: stats.stateUpdatesDroppedOnReload, bootRebinds: stats.bootRebinds || 0, bootRebindDropped: stats.bootRebindDropped || 0 }; }, rebind: rebind901 };


  /* ★fix938（STATE_TAG_SYNTAX_NORMALIZATION・候補・未出荷、GPT 裁定 871、kill: v292Dfix938Off）:
     model が <state> に書いた key / value の「表記の揺れ」だけを、正規の key="value" へ戻す（意味の推測はしない）。
       ・全角引用符  key=“値” / key=”値”
       ・コロン形    key:"値" / key："値"
       ・引用 key    "key"="値" / "key":"値"
     who は対象外（壊れた who は救済しない＝その tag は従来どおり保存されない）。
     その key が既に正規形（key=" …）で書かれている tag では触らない（重複 field の優先順位を新設しない）。
     置換は key ごとに最初の 1 箇所だけ。保存契約（fix77 / fix190）は不変。 */
  var KEYS938 = ['からだ','こころ','本能','目的','傷','関係','未解決'];
  function off938(){ try { return localStorage.getItem('v292Dfix938Off') === '1'; } catch(e){ return false; } }
  function norm938(tag){
    var t = String(tag == null ? '' : tag);
    if (off938()) return t;
    try {
      for (var i = 0; i < KEYS938.length; i++){
        var k = KEYS938[i];
        if (new RegExp(k + '\\s*=\\s*"').test(t)) continue;                      /* 正規形がある key は触らない */
        var r = t.replace(new RegExp('"' + k + '"\\s*[=:：]\\s*"([^"]*)"'), k + '="$1"');
        if (r === t) r = t.replace(new RegExp('(^|[\\s,、，])' + k + '\\s*[:：]\\s*"([^"]*)"'), '$1' + k + '="$2"');
        if (r === t) r = t.replace(new RegExp(k + '\\s*[=:：]\\s*[“”]([^“”"]*)[“”]'), k + '="$1"');
        t = r;
      }
    } catch(e){ return String(tag); }
    return t;
  }
  function attr(tag, name){
    var m = tag.match(new RegExp(name + '\\s*=\\s*"([^"]*)"'));
    return m ? m[1].trim() : '';
  }

  /* ★STATEQ1（laneQUALB・2026-11-12・GPT #127-SG §D の D2・D3・Local 候補・未出荷）
     <state> の取り込みの入口を 2 つの鍵で直す。保存の形（fix77 / fix190 の store の項目・キー）は 1 つも変えない。
     ■PH1（D2・kill: localStorage v292DfixPH1Off='1' で従来どおり）
       値が「埋まっていない型の文字」そのもの、または含むときは、その項目を保存しない（前の値を残す）:
         #NAME# 型（#英字#）・{主人公} 型（{ } で囲んだ短い語）・記号だけ（# … ・ - 等）・
         sys の書式の説明文をそのまま写した値（「今この瞬間の身体」「今の感情」…）・who="名前" 等。
       状態ブロック（fix192 stateBlock・fix190 buildBlock）も同じ判定の値を載せない（過去に保存された値を含む・保存値は触らない）。
     ■SREP1（D3・kill: localStorage v292DfixSREP1Off='1' で従来どおり＝fix938＋attr）
       <state> の中を左から読み、意味を推測せずに戻せる書式の崩れだけを戻す（項目ごと）:
         R1 全角引用符で囲んだ値  key=“値” / key=”値” / key=“値"   （中にもう 1 つ全角引用符があれば戻さない）
         R2 コロンの区切り        key:"値" / key："値"
         R3 引用符つきのキー      "key"="値"
         R4 開きの引用符の抜け    key=値"  （閉じの " の直後が空白・/・> で、値に = と " が無いときだけ）
         R5 = の前後の空白        key= "値"（従来も通っていた）
       戻さず「この回は更新しない」にするもの（その項目だけ）:
         None / null / undefined / N/A（引用の有無を問わず）・空の値・キーの崩れ（fromだ= 等の未知のキー）・
         同じキーが 2 回・閉じの無い値・引用符の無い値・中に全角引用符が残る値。
       who は戻さない（fix938 と同じ。who が正規の who="…" で読めない tag は丸ごと取り込まない）。
       足りない項目は作らない（からだ が無ければ からだ は前の値のまま）。
       ターンごとの記録（画面のメモリだけ・保存しない・プレイヤーには見せない）:
         window.__v292DfixSTATEQ1.last() … { turn, tags, chars: { 名前: { upd:[項目], rej:[{k,why}], rep:[{k,kind}] } }, tagRej:[…] }
         fieldTurn(名前, 項目) … その項目を最後に受け取ったターン（同じ値の書き直しも「受け取った」に数える）。
       fix192 STATEAGE1 と fix851 POSE1 がこの記録で「この回に書き直されたか」を見る。 */
  var SQ1_KEYS = ['からだ','こころ','本能','目的','傷','関係','未解決'];
  function offPH1(){ try { return localStorage.getItem('v292DfixPH1Off') === '1'; } catch(e){ return true; } }
  function offSREP1(){ try { return localStorage.getItem('v292DfixSREP1Off') === '1'; } catch(e){ return true; } }
  var PH1_TPL = ['名前','登録名','キャラ名','キャラクター名','今この瞬間の身体','今の感情','体が今したいこと','今この場面で本人が望む小さなこと',
                 '負傷した瞬間だけ記入・治るまで保持','主人公や他者への今の関係','抱えた感情の負債'];
  var PH1_TOKEN = /#[A-Za-z_][A-Za-z0-9_]{1,24}#|[{｛][^{}｛｝\s]{1,16}[}｝]|\$\{[^}]{0,24}\}|__[A-Z][A-Z0-9_]{1,20}__|\[(?:名前|キャラ名|登録名|NAME|name|PLACEHOLDER)\]/;
  var PH1_SYMBOLS = /^[#＃\s　…‥.．。、,，・\-－—―~〜*＊?？!！_]+$/;
  function isPlaceholder(v){
    var x = String(v == null ? '' : v).trim();
    if (!x) return false;
    if (PH1_SYMBOLS.test(x)) return true;
    if (PH1_TOKEN.test(x)) return true;
    return PH1_TPL.indexOf(x) >= 0;
  }
  function phWho(w){ var x = String(w == null ? '' : w).trim(); return !!x && (isPlaceholder(x) || /^(NAME|name|who|WHO)$/.test(x)); }
  var SQ1_NULL = /^(none|null|undefined|nil|n\/a|nan)$/i;
  /* 1 つの tag を読む。戻り値の fields は「この回に受け取る値」だけ（空・null・崩れは入らない）。 */
  function sq1Parse(tag){
    var t = String(tag == null ? '' : tag);
    var out = { who: '', fields: {}, rej: [], rep: [], tagRej: '' };
    var mw = t.match(/who\s*=\s*"([^"]*)"/);
    var who = mw ? mw[1].trim() : '';
    if (!who){ out.tagRej = /who/.test(t) ? 'who-broken' : 'no-who'; return out; }
    out.who = who;
    var body = t.replace(/^<state\b/, '').replace(/\/?>\s*$/, '');
    var n = body.length, i = 0, seen = {};
    function isSp(c){ return c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '　' || c === ',' || c === '、' || c === '，'; }
    function bnd(j){ if (j >= n) return true; var c = body.charAt(j); return isSp(c) || c === '/' || c === '>'; }
    /* 次の「キー＋区切り」の位置（値の終わりの手がかり）。なければ n */
    function nextKeyAt(j){
      var re = /[\s　,、，"“”]["“”]?(?:からだ|こころ|本能|目的|傷|関係|未解決|who)["“”]?\s*[=:：]/g; re.lastIndex = Math.max(0, j - 1);
      var m = re.exec(body); return m ? m.index + 1 : n;
    }
    while (i < n){
      while (i < n && isSp(body.charAt(i))) i++;
      if (i >= n) break;
      /* key */
      var qk = false, k0 = i;
      if ('"“”'.indexOf(body.charAt(i)) >= 0){ qk = true; i++; }
      var ks = i;
      while (i < n && !/[\s　"“”=:：<>\/]/.test(body.charAt(i))) i++;
      var key = body.slice(ks, i);
      if (qk && '"“”'.indexOf(body.charAt(i)) >= 0) i++;
      var j = i; while (j < n && (body.charAt(j) === ' ' || body.charAt(j) === '　')) j++;
      var sep = body.charAt(j);
      if (!key || '=:：'.indexOf(sep) < 0){ i = Math.max(i, j) + 1; continue; }   /* キーでない断片は読み飛ばす */
      i = j + 1;
      while (i < n && (body.charAt(i) === ' ' || body.charAt(i) === '　')) i++;
      /* value */
      var c = body.charAt(i), val = null, kind = '', why = '';
      if (c === '"'){
        var e = body.indexOf('"', i + 1);
        if (e < 0){ why = 'unterminated'; i = n; }
        else { val = body.slice(i + 1, e); i = e + 1; if (sep !== '=') kind = 'colon-sep'; }
      } else if (c === '“' || c === '”'){
        var stop = nextKeyAt(i + 1), seg = body.slice(i + 1, stop).replace(/[\s　]+$/, '');
        var last = seg.charAt(seg.length - 1);
        if (seg.length && '“”"'.indexOf(last) >= 0){
          var inner = seg.slice(0, -1);
          if (/[“”"]/.test(inner)){ why = 'ambiguous-quotes'; }
          else { val = inner; kind = 'fullwidth-quote'; }
        } else why = 'unterminated';
        i = stop;
      } else {
        var e2 = body.indexOf('"', i), ws = i; while (ws < n && !isSp(body.charAt(ws)) && body.charAt(ws) !== '/' && body.charAt(ws) !== '>') ws++;
        var raw0;
        if (e2 >= 0 && e2 <= nextKeyAt(i) && bnd(e2 + 1) && !/[=“”]/.test(body.slice(i, e2))){ raw0 = body.slice(i, e2); i = e2 + 1; kind = 'missing-open-quote'; }
        else { raw0 = body.slice(i, ws); i = ws; why = 'unquoted'; }
        if (SQ1_NULL.test(raw0.trim())){ why = 'null-literal'; kind = ''; }
        else if (!why) val = raw0;
      }
      if (qk && !kind && !why) kind = 'quoted-key';
      else if (qk && kind) kind = 'quoted-key+' + kind;
      if (key === 'who') continue;
      if (SQ1_KEYS.indexOf(key) < 0){ out.rej.push({ k: key.slice(0, 12), why: 'unknown-key' }); continue; }
      if (seen[key]){ out.rej.push({ k: key, why: 'dup-key' }); delete out.fields[key]; seen[key]++; continue; }
      seen[key] = 1;
      if (why){ out.rej.push({ k: key, why: why }); continue; }
      val = String(val).trim();
      if (!val){ out.rej.push({ k: key, why: 'empty' }); continue; }
      if (SQ1_NULL.test(val)){ out.rej.push({ k: key, why: 'null-literal' }); continue; }
      out.fields[key] = val;
      if (kind) out.rep.push({ k: key, kind: kind });
    }
    return out;
  }
  /* PH1: 受け取る値から型の文字を外す（SREP1 の有無と独立） */
  /* ★STATE4（laneSTATE4・2026-11-16・kill: localStorage v292DfixSTATE4Off='1' で従来と同じ・毎回評価）:
     実走 SMOKE5（K6 r6）T1: 和代の からだ= に「（無傷）／誰かを探す目つきではない／…呼び名『千尋ちゃん』…を使う距離感／…」の約 200 字の指示文のような値が入り、
     そのまま store に保存され、T2〜T3 の【各キャラの現在の状態】に載った。SREP1 の読み取り（fix77 と fix190 が同じ結果を使う）で、値を受け入れる前に捨てる:
       ・長すぎる値（80 字を超える。試験物語の <state> の値 1,037 種の最長は 53 字）
       ・コード片（.trim( 等のメソッド呼び出し・=>・function(・undefined・null・${・; で終わる）
       ・タグの記号（< >・="・値の中の「からだ=」「未解決:」のような属性の書き方）
     捨てた項目は保存も更新もしない＝前の値が残る（ほかの項目・who・ターンの記録は従来どおり）。who が空の <state> は従来から捨てている（tagRej）。
     SREP1 を止めた旧経路（v292DfixSREP1Off='1'）には掛からない。fix192 の状態ブロックでも同じ判定で、既に保存された値を載せない（保存値はそのまま）。 */
  function offST4(){ try { return localStorage.getItem('v292DfixSTATE4Off') === '1'; } catch(e){ return false; } }
  var ST4_MAX = 80;
  var ST4_CODE = /\.(?:trim|slice|replace|join|split|map|filter|toString)\s*\(|=>|function\s*\(|\bundefined\b|\bnull\b|\$\{|;\s*$/;
  var ST4_TAG = /[<>]|=\s*["“”]|(?:who|からだ|こころ|本能|目的|傷|関係|未解決)\s*[=:：]/;
  function st4Why(v){ var x = String(v == null ? '' : v).trim(); if (!x) return ''; if (x.length > ST4_MAX) return 'long'; if (ST4_CODE.test(x)) return 'code'; if (ST4_TAG.test(x)) return 'tag'; return ''; }
  /* ★ST4B（SMOKE6 の実測・kill v292DfixSTATE4BOff='1'）: 値の前後のスラッシュ（「/録音機材を持ち直している/」）と、末尾の whereNow 由来の括弧書き
     （「…（この場にいない）」「…（朝陽と一緒にいない）」「…（別の場所にいる）」）を外して受け入れる（捨てない・中身は残す）。 */
  function offST4B(){ try { return localStorage.getItem('v292DfixSTATE4BOff') === '1'; } catch(e){ return false; } }
  function st4Fix(v){ if (offST4B() || offST4()) return v; var x = String(v == null ? '' : v); var y = x.replace(/^[\s　\/／]+|[\s　\/／]+$/g, '').replace(/[（(](?:この場(?:に|には|には今)?いない|[^（）()]{0,12}と一緒にいない|別の場所にいる)[)）][\s　]*$/, '').replace(/[\s　\/／]+$/g, ''); return y; }
  function st4Filter(who, fields, rej, rep){
    if (offST4()) return fields;
    if (!offST4B()) Object.keys(fields).forEach(function(k){ var y = st4Fix(fields[k]); if (y !== fields[k]){ if (rep) rep.push({ k: k, why: 'st4-trim' }); if (y) fields[k] = y; else { rej.push({ k: k, why: 'st4-empty' }); delete fields[k]; } } });   /* ★ST4B */
    Object.keys(fields).forEach(function(k){ var w = st4Why(fields[k]); if (w){ rej.push({ k: k, why: 'st4-' + w }); delete fields[k]; } });
    return fields;
  }
  function ph1Filter(who, fields, rej){
    if (offPH1()) return fields;
    Object.keys(fields).forEach(function(k){ if (isPlaceholder(fields[k])){ rej.push({ k: k, why: 'placeholder' }); delete fields[k]; } });
    return fields;
  }
  var _sq1 = { cache: { raw: null, res: null }, ring: [], ft: {}, sk: undefined, stats: { tags: 0, repaired: 0, fieldRej: 0, tagRej: 0, ph: 0 } };
  function sq1Sk(){ var sk = null; try { sk = window.__chronicleDocumentStoryKey || null; } catch(e){} if (sk !== _sq1.sk){ _sq1.sk = sk; _sq1.ft = {}; _sq1.ring = []; } }
  /* 応答 1 つ分を読む（fix77 と fix190 が同じ結果を使う・同じ raw は 1 回だけ数える） */
  function sq1ParseRaw(raw){
    var src = String(raw == null ? '' : raw), ck = (offPH1() ? '0' : '1') + src;
    if (_sq1.cache.raw === ck && _sq1.cache.res) return _sq1.cache.res;
    var re = /<state\b[^>]*?\/?>/g, m, list = [];
    while ((m = re.exec(src)) !== null){
      var p = sq1Parse(m[0]);
      if (p.who && phWho(p.who) && !offPH1()){ p.tagRej = 'who-placeholder'; p.who = ''; }
      if (p.who) ph1Filter(p.who, p.fields, p.rej);
      if (p.who) st4Filter(p.who, p.fields, p.rej, p.rep);   /* ★STATE4 ／ ★ST4B */
      list.push(p);
    }
    _sq1.cache = { raw: ck, res: list };
    return list;
  }
  // Body / mind confirmation times. Check the pre-update record, including alias and old-client changes.
  function ageOn(){ try { return localStorage.getItem('v292DfixSTATEAGE1Off')!=='1'; } catch(e){ return false; } }
  function ageStamp(n,s,t){
    var v=JSON.stringify([n,s.karada,s.kokoro,t[0],t[1],t[2]]), a=5381,b=0;
    for(var i=0;i<v.length;i++){ var c=v.charCodeAt(i); a=(a*33+c)|0; b=(b*65599+c)|0; }
    return (a>>>0).toString(36)+'.'+(b>>>0).toString(36);
  }
  function agePair(n,s,limit){
    var t=s && s._at2;
    function valid(i,v){ return (v==null || typeof v==='string') && (t[i]===null || (!!v && !!v.trim() && Number.isSafeInteger(t[i]) && t[i]>=0 && t[i]<=t[0])); }
    return Array.isArray(t) && t.length===4 && Number.isSafeInteger(t[0]) && t[0]>=0 && t[0]<=limit && t[0]===s.turn &&
      valid(1,s.karada) && valid(2,s.kokoro) && t[3]===ageStamp(n,s,t) ? t : null;
  }
  function confirmedAt(n,f,v,et,len){
    if((f!=='ka' && f!=='ko') || offSREP1()) return null;
    var s=store[n], t=agePair(n,s,len-1), body=f==='ka';
    return t && et===s.turn && v===(body?s.karada:s.kokoro) ? t[body?1:2] : null;
  }
  function sq1Record(list, turn, st){
    try {
      sq1Sk();
      var rec = { turn: turn, tags: list.length, chars: {}, tagRej: [] };
      list.forEach(function(p){
        _sq1.stats.tags++;
        if (!p.who){ rec.tagRej.push(p.tagRej || 'no-who'); _sq1.stats.tagRej++; return; }
        var c = rec.chars[p.who] || (rec.chars[p.who] = { upd: [], rej: [], rep: [] });
        Object.keys(p.fields).forEach(function(k){ if (c.upd.indexOf(k) < 0) c.upd.push(k); var ft = _sq1.ft[p.who] || (_sq1.ft[p.who] = {}); ft[k] = turn; });
        p.rej.forEach(function(r){ c.rej.push(r); _sq1.stats.fieldRej++; if (r.why === 'placeholder') _sq1.stats.ph++; });
        p.rep.forEach(function(r){ c.rep.push(r); _sq1.stats.repaired++; });
      });
      /* 書かれなかった人（store にいる人）: 理由だけ残す */
      rec.notUpdated = {};
      try { Object.keys(st || {}).forEach(function(nm){ if (!rec.chars[nm]) rec.notUpdated[nm] = list.length ? 'no-tag' : 'no-state-output'; }); } catch(_n){}
      _sq1.ring.push(rec); if (_sq1.ring.length > 12) _sq1.ring.shift();
      return rec;
    } catch(e){ return null; }
  }
  try {
    window.__v292DfixSTATEQ1 = {
      v: 1, offPH1: offPH1, offSREP1: offSREP1, isPlaceholder: isPlaceholder, offST4: offST4, st4Why: st4Why, st4Fix: st4Fix,   /* ★STATE4 */ phWho: phWho, parseTag: sq1Parse, parseRaw: sq1ParseRaw,
      last: function(){ return _sq1.ring.length ? JSON.parse(JSON.stringify(_sq1.ring[_sq1.ring.length - 1])) : null; },
      ring: function(){ return JSON.parse(JSON.stringify(_sq1.ring)); },
      confirmedAt: confirmedAt,
      fieldTurn: function(who, k){ if (offSREP1()) return null; sq1Sk(); var f = _sq1.ft[who]; return (f && typeof f[k] === 'number') ? f[k] : null; },
      stats: function(){ return JSON.parse(JSON.stringify(_sq1.stats)); },
      _reset: function(){ _sq1.cache = { raw: null, res: null }; _sq1.ring = []; _sq1.ft = {}; }
    };
  } catch(_sq){}

  // ---- (capture+strip) parseExtension: narrative 中の <state> を拾って保存、本文から除去 ----
  /* ★★fix748(Phase C / C7a = Class D): captureState は LLM 応答から <state> を回収して
     v292Dfix77States_slot_ へ persist する。raw を保存していないので、この write を失うと
     二度と再構成できない = Class D。
     ・意味的所有者は G.submit の TURN_PARSE admission（Planner.parsePlan の呼び出し側）。
     ・_parseExtensions は sync 契約（呼び出し側が typeof r === 'object' で plan を差し替える）なので、
       ここは **同期のまま**。admission の外なら **store もキーも 1 バイトも触らない**。
       （store だけ更新して persist しないと、次の Class C persist がそれを別 transaction で書いてしまう） */
  function f748Guard748(){
    try {
      var A = window.__v292DfixDAdm;
      if (!A || typeof A.syncGuard !== 'function') return null;
      return A.syncGuard('fix77.captureState');
    } catch(e){ return null; }
  }
  function captureState(plan, ctx){
    try {
      if (!plan || !Array.isArray(plan.narrative)) return plan;
      var _h748 = f748Guard748();
      if (_h748 && _h748.hold){
        try { console.warn(TAG, 'fix748: class D admission 外なので <state> を回収しない（write0）'); } catch(_){}
        return plan;                              /* ★store 不変 / narrative 不変 / persist 0 */
      }
      var re = /<state\b[^>]*?\/?>/g;
      var found = 0, m;
      // v292Dfix203: 読み元を ctx.raw（生テキスト）に変更。reactionVoiceExt(fix157①・
      //   _parseExtensions#3)が<react>処理時に<state>行ごとnarrativeから除去するため、
      //   narrative読みでは3軸(からだ/こころ/本能)が一度も保存されなかった
      //   （実測: 全キャラ3軸空・<react>共存rawで再現・拡張二分探索で犯人確定）。
      //   fix190(傷/関係/未解決)と同方式のraw読みなら上流の除去に影響されない。
      var src = (ctx && typeof ctx.raw === 'string' && ctx.raw) ? ctx.raw : plan.narrative.join('\n');
      re.lastIndex = 0;
      var _sqOn = !offSREP1(), _sqList = _sqOn ? sq1ParseRaw(src) : null, _sqI = 0;   /* ★STATEQ1 SREP1 */
      if (_sqOn) sq1Record(_sqList, (function(){ var st=getS77(); return (st&&st.turns)?st.turns.length:0; })(), store);
      while ((m = re.exec(src)) !== null){
        var _sqP = _sqOn ? _sqList[_sqI++] : null;
        var tag = _sqOn ? '' : norm938(m[0]);
        var who = _sqOn ? (_sqP ? _sqP.who : '') : attr(tag,'who');
        if (!_sqOn && who && !offPH1() && phWho(who)) who = '';   /* ★STATEQ1 PH1: who="名前" 等は人物として保存しない */
        if (who && window.__v292Dfix961 && window.__v292Dfix961.hold(who, store, 'fix77')) who = '';   /* ★fix961 */
        if (who){
          var cur = store[who] || {};
          var _f = _sqOn ? _sqP.fields : null;
          var ka = _sqOn ? (_f['からだ'] || '') : attr(tag,'からだ'), ko = _sqOn ? (_f['こころ'] || '') : attr(tag,'こころ'), ho = _sqOn ? (_f['本能'] || '') : attr(tag,'本能');
          if (!_sqOn && !offPH1()){ if (isPlaceholder(ka)) ka = ''; if (isPlaceholder(ko)) ko = ''; if (isPlaceholder(ho)) ho = ''; }   /* ★STATEQ1 PH1 */
          var st=getS77(), at=(st&&st.turns)?st.turns.length:0;
          var track=_sqOn && ageOn();
          var prev=track && agePair(who,cur,at);
          if (ka) cur.karada = ka;
          if (ko) cur.kokoro = ko;
          if (ho) cur.honno = ho;
          var mo = _sqOn ? (_f['目的'] || '') : attr(tag,'目的'); if (!_sqOn && !offPH1() && isPlaceholder(mo)) mo = ''; if (mo) cur.mokuteki = mo; /* v292Dfix223b: いまの目的(瞬間・毎ターン更新可) */
          cur.turn = at;
          if(track && (ka || ko || prev)){
            var times=[at,ka ? (ka==='不明'?null:at) : prev && prev[1],ko ? (ko==='不明'?null:at) : prev && prev[2]];
            if(times[1]!==null || times[2]!==null){
              times.push(ageStamp(who,cur,times));
              cur._at2=times;
            } else delete cur._at2;
          } else if(cur._at2!==undefined) delete cur._at2;
          store[who] = cur;
          found++;
        }
      }
      // narrativeからの<state>除去は安全網として従来通り（表示漏れ防止）
      plan.narrative = plan.narrative.map(function(line){
        if (typeof line !== 'string') return line;
        return line.replace(re, '').trim();
      }).filter(function(l){ return l && String(l).trim().length > 0; });
      if (found > 0){ persist(); try { console.log(TAG,'captured',found,'state(s) [raw]'); } catch(_){} }
    } catch(e){ try { console.warn(TAG,'capture err:', e && e.message); } catch(_){} }
    return plan;
  }
  captureState.__v292Dfix77 = true;
  try { window.__v292Dfix938x = { norm: norm938, off: off938 }; } catch(_e938){}

  // ---- (emit + feedback) system 追記 ----
  var EMIT =
    '\n\n【状態の出力（fix77・必須）】\n' +
    '本文の最後に、今ターンで状態が動いたキャラだけ次形式で1行ずつ出力する（変化が無いキャラは省略可）:\n' +
    '<state who="名前" からだ="…" こころ="…" 本能="…"/>\n' +
    '・who は cast の名前。3軸は今この瞬間の状態を簡潔な自由記述で。\n' +
    '・このタグは本文（地の文・セリフ）には絶対に含めない。必ず本文の後に独立して置く。';

  function buildStatesBlock(){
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
  }

  function stateExt(ctx){
    try { if (ctx && typeof ctx.sys === 'string') return ctx.sys + EMIT + buildStatesBlock(); } catch(e){}
    return ctx && ctx.sys;
  }
  stateExt.__v292Dfix77 = true;

  // ---- install + selfHeal ----
  function install(){
    var P = getPlanner();
    if (!P){ setTimeout(install, 200); return false; }
    P._extensions = P._extensions || [];
    P._parseExtensions = P._parseExtensions || [];
    if (!P._extensions.some(function(f){ return f && f.__v292Dfix77; })) P._extensions.push(stateExt);
    if (!P._parseExtensions.some(function(f){ return f && f.__v292Dfix77; })) P._parseExtensions.push(captureState);
    try { console.log(TAG,'installed'); } catch(_){}
    return true;
  }
  function selfHeal(){
    var P = getPlanner();
    if (!P || !Array.isArray(P._extensions) || !Array.isArray(P._parseExtensions)) return;
    if (!P._extensions.some(function(f){ return f && f.__v292Dfix77; })) P._extensions.push(stateExt);
    if (!P._parseExtensions.some(function(f){ return f && f.__v292Dfix77; })) P._parseExtensions.push(captureState);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
  setTimeout(install, 400); setTimeout(install, 1500); setTimeout(install, 4000);
  setInterval(selfHeal, 2000);
  try { console.log(TAG,'loaded'); } catch(_){}
})();
