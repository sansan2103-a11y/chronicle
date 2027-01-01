// =====================================================================
// Chronicle TRPG - v292Dfix192: 新プロンプトエンジン（引き算・見本ドリブン）
// ---------------------------------------------------------------------
// 背景（根底診断 2026-06-03）:
//   旧 sys は191パッチの堆積で 9,583字 / 41ブロック / 命令・禁止 約53個。
//   重複・自己矛盾（5つの「最優先」を審判するブロック等）が、指示追従の強い
//   Hermes 4 を「守りの作文」に追い込み、要約口調・メタ漏れ・連続性崩壊・
//   つまらなさを生んでいた。実機A/B（同一セーブ）で、肯定形＋見本2つの
//   約1,500字 sys の方が「前進・連続性維持・破綻なし・タグ整形」で旧を上回った。
//
// 方針:
//   ・禁止の山 → 「良い1ターンの形（肯定形）＋望むregisterの見本」へ置換。
//   ・形式（タグ）は1箇所だけ明記。出力フォーマット(<say>/<react>/<state>)は
//     旧と同一に保つ ＝ parse/会話ログ/キャラ一覧など下流は無改造で動く。
//   ・進行(dramaLevel)・セリフ(dialogueLevel)・続きを書く検知・ライブのキャラ
//     状態(fix77: 傷/関係/未解決)は、この新エンジン自身が sys に注入する
//     （旧はこれらを旧sysブロックに依存していたため、差し替え時に欠落する盲点を塞ぐ）。
//   ・Planner.build を「最外」でラップし、engineMode=1 のときだけ sys を丸ごと
//     差し替える。user 側（cast/直近文脈/逐語反映）はそのまま使う。
//   ・既定は従来(0)。topbar の ⚙エンジン[従来/新β] で切替。
//   ・repo・features.js 本体は無改造。この <script> を外せば完全に元通り（可逆）。
//
// トーン（register）は今は「静」。将来 toneLevel セレクタで見本を差し替え可能に
// する設計（EXAMPLES マップを増やすだけ）。
// =====================================================================
(function(){
  'use strict';
  var TAG = '[v292Dfix192:newengine]';
  /* ★v292Dfix814 DEFAULT_ON（GPT 裁定 2026-09-05 深夜247）: fix812（agenda 選択語彙）と fix813（??? turn の沈黙棄権）を
     同一 release で既定 ON にする。挙動そのものは canary 済のコードと 1 byte も違わず、既定値だけを true にする。
     kill: v292Dfix812Off='1' / v292Dfix813Off='1'（どちらも従来どおり最優先）。旧 opt-in キーは互換のため読み続ける。 */
  var F812_DEFAULT_ON = true;
  var F813_DEFAULT_ON = true;
  /* ★v292Dfix832 AGENDA_SILENCE_ABSTAIN_SHORTNAME_V1（GPT CURRENT AUTHORITY 2026-09-07 / 主 lane SHORTNAME_CANONICAL_MISMATCH）:
     既定 ON。kill: v292Dfix832Off='1' → 従来動作へ 1 キーで戻せる。 */
  var F832_DEFAULT_ON = true;

  /* ★fix548(2026-07-25・バッチ2A): S の取得は index.html の正式API(fix539)を第一経路にする。
     このファイルは**プロンプト生成**(S.cfg / S.turns の読み取りが中心)で、
     localStorage.setItem のラップも window.S の有無による分岐も持たないため単独移行できる。
     ※台帳では「重大(会話ログ書換)」に分類されていたが、実体は**プロンプト生成**だった。
       台帳の危険度は正規表現による推定なので、移行前に必ず中身を見ること。
     第二経路は従来の式をそのまま残す(index.htmlが古いキャッシュでも挙動不変)。
     なお旧式は (0,eval)('S') で、S が未初期化なら ReferenceError → catch → null になる型。 */
  function getS(){
    try { var a = window.__chronicleGetState ? window.__chronicleGetState('fix192') : null; if (a) return a; } catch(e){}
    try { return window.S || (0,eval)('S'); } catch(e){ return null; }
  }

  function lvl(name, def){
    try{ var S=getS(); var v=(S&&S.cfg)?S.cfg[name]:null; return (v==null)?def:(+v); }catch(e){ return def; }
  }

  // engineMode: 0=従来 / 1=新β。S.cfg.engineMode を主、localStorage を保険に。
  function engineOn(){
    try{ var S=getS(); if(S&&S.cfg&&S.cfg.engineMode!=null) return (+S.cfg.engineMode===1); }catch(e){}
    try{ return localStorage.getItem('v292EngineMode')==='1'; }catch(e){}
    return false;
  }
  function setEngine(v){
    try{ var S=getS(); if(S&&S.cfg) S.cfg.engineMode=(+v); }catch(e){}
    try{ localStorage.setItem('v292EngineMode', String(+v)); }catch(e){}
  }

  function pick(l,a,b,c){ return (l<=1)?a : (l>=3)?c : b; }

  // v292Dfix208: 🎭トーン(register)切替。見本ドリブン設計の本領＝ルールでなく見本を差し替える。
  //   'shizuka'(静=静かな緊張)/'dou'(動=疾走と交戦)/'koi'(濃=密度の高い恐怖と痛み)/'kaiwa'(会話劇=掛け合い主導)
  //   保存はS.cfg.toneKey(スロット毎)+localStorage保険。既定=静(従来の挙動そのまま)。
  function toneKey(){
    try{ var S=getS(); if(S&&S.cfg&&S.cfg.toneKey&&EXAMPLES[S.cfg.toneKey]) return String(S.cfg.toneKey); }catch(e){}
    try{ var t=localStorage.getItem('v292Tone'); if(t&&EXAMPLES[t]) return t; }catch(e){}
    return 'shizuka';
  }
  function setTone(k){
    try{ var S=getS(); if(S&&S.cfg){ S.cfg.toneKey=k; if(typeof S.save==='function') (typeof S.saveD==='function'?S.saveD('fix192.setTone'):S.save()); } }catch(e){}
    try{ localStorage.setItem('v292Tone', k); }catch(e){}
  }

  // v292Dfix211: 📏長さ。既存の v100_outputLen（設定パネルの出力長・max_tokensキャップ
  //   short=900/standard=1600/long=2500 に連動）へ相乗りし、トップバーから切替できるようにする。
  //   long時は本文の文数目安も引き上げ（AIダンジョン参考: 情景を厚く描く長文モード）。
  function lenKey(){
    try{ var v=localStorage.getItem('v100_outputLen'); if(v==='short'||v==='long') return v; }catch(e){}
    return 'standard';
  }
  function setLen(v){ try{ localStorage.setItem('v100_outputLen', v); }catch(e){} }

  // ライブのキャラ状態を fix77 ストアから構造化データとして注入。
  // （旧 sys の【各キャラの現在の状態】＋fix190 永続フィールドの置き換え）
  // v292Dfix223f: 状態値のサニタイズ。fix190等の捕捉で値頭に「<関係:」「<state…」等の
  //   タグ断片が混入することがある(実測: store.kank="<関係: ...")。注入時に除去して
  //   プロンプト汚染と話者/状態の誤読を防ぐ。表示・保存データには触れない読み取り側の浄化。
  function clean223(v){
    try{
      v = String(v==null?'':v);
      v = v.replace(/^[\s　]*<\/?[^>\s:：]{1,12}[:：]?\s*/,''); /* 先頭の<関係: / <state 等の断片 */
      v = v.replace(/[<>]/g,'');                                 /* 残った山括弧 */
      v = v.replace(/\s+/g,' ').trim();
      return v;
    }catch(e){ return String(v==null?'':v); }
  }

  /* ★★fix930 c1（GPT裁定827/843 STATE_LINE_TRUNCATION）:
     状態行は fix850 の shadow（karada に今ターンの地の文を追記した写し）ではなく実 store を読む。
     項目順を 傷 → からだ → こころ → 本能 → 目的 → 関係 → 未解決 にし、fix277 の 124 字圧縮で傷が落ちないようにする。
     身体の検出器（【身体状態・正史】【制約】）は従来どおり shadow を読む。OFF: localStorage v292Dfix930Off='1'。 */
  function off930(){ try { return localStorage.getItem('v292Dfix930Off') === '1'; } catch(e){ return false; } }
  /* ★v292DfixA1 r2（GPT #127-NN §7 A1・Local 候補 A1-b・kill: localStorage v292DfixA1Off='1'）: 読む側だけの防止策。
     モデルが <state> に書いた主人公の こころ・本能・目的・未解決・関係 を、次のターンの sys へ戻さない
     （関係はモデルが作った主観の感情と区別できないので v0 では戻さない）。主人公の行は 傷・からだ だけ。
     【この場面の種】も主人公の 未解決・関係 を使わない（傷は従来どおり候補）。
     主人公 = S.cast.hero.name と一意に同じ人物に当たる名前だけ：完全一致／空白違い（「朝霧蓮」）／アプリのラベル「主人公」。
       登録 NPC にも同じ名前（空白を除いて）があるときは一意でないので主人公扱いしない（従来どおり）。短い別名（「蓮」）は対象外。
     A1 が有効なときだけ、状態ブロック末尾の「各キャラは自分の目的に向かって…」を NPC に限った文に替える。
     保存値（fix77 store・端末・サーバ）は 1 バイトも変えない。NPC の行・プレイヤーが決めた設定（cast.hero・scene・カード・記憶メモ）は触らない。
     kill／localStorage 例外のときは従来どおり（送信バイト同一）。 */
  function offA1(){ try { return localStorage.getItem('v292DfixA1Off') === '1'; } catch(e){ return true; } }
  function nsA1(x){ return String(x == null ? '' : x).replace(/[\s\u3000]+/g, ''); }
  function heroKeyA1(){
    if (offA1()) return null;
    try {
      var S = getS(); var c = S && S.cast; var h = c && c.hero; if (!h) return null;
      var hn = h.name ? String(h.name) : '';
      var ex = {}, ns = {};
      (Array.isArray(c.npcs) ? c.npcs : []).forEach(function(p){ if (p && p.name){ ex[String(p.name)] = 1; var k = nsA1(p.name); if (k) ns[k] = 1; } });
      return { name: hn, k: nsA1(hn), ex: ex, ns: ns };
    } catch(e){ return null; }
  }
  function isHeroA1(hk, n){
    if (!hk) return false;
    var raw = String(n == null ? '' : n), x = nsA1(raw);
    if (!x) return false;
    if (hk.name && raw === hk.name) return !hk.ex[raw];      /* 完全一致：同じ名前の登録 NPC がいなければ主人公 */
    if (hk.ns[x]) return false;                               /* 空白違い・ラベルが登録 NPC にも当たる＝一意でない */
    if (x === '主人公') return true;                          /* アプリ自身のラベル */
    return !!hk.k && x === hk.k;                              /* 空白違い */
  }
  /* ★NPRES r-c333（laneNPRES・2026-10-31・GPT #127-OE/#127-OG・既定 OFF。opt-in v292DfixNPRESOn='1'／kill v292DfixNPRESOff='1'）:
     v292DfixNPRES-presence-gate.js（読むだけ）が NPC を (a) 場面にいる (b) 未確認 (c) 別の場所 に分ける。
     (b)(c) と「✎ で描写が消えた値」は からだ・こころ・本能・目的 を載せない。(c) だけ「別の場所にいる」と書く（傷・関係・未解決は残す）。
     (b)(c) は【この場面の種】【自発】の候補から外す。OFF なら _npg=null で従来と 1 バイトも同じ。 */
  var _npg = null;
  function npres192(){ try { var N = window.__v292DfixNPRES; return (N && typeof N.gate === 'function') ? N.gate() : null; } catch(_n){ return null; } }
  /* ★STATEAGE1（laneFLOW2・2026-11-11・kill: localStorage v292DfixSTATEAGE1Off='1' で従来と送信バイト同一）:
     fix77 の値は <state> が出た回しか更新されない。出なかった回は古い値が「現在の状態」として届き、
     モデルが宙吊りの人物を「腕の中で咳き込み」と書く等の食い違いが起きていた（laneFLOW1 実測 B T10・B2 T8）。
     組み立てだけを変える（保存値・store・サーバーは 1 バイトも触らない）:
       ・その瞬間の値（からだ・こころ・本能・目的）と、持ち物・姿勢・接触を表す 関係 は、直前のターンで更新されていなければ
         行の末尾へ移し「（N ターン前の様子・今も同じとは限らない）」を付ける。傷・それ以外の関係・未解決は従来どおり。
       ・付いた行があるときだけ、その扱いを 1 行添える（古い行についてだけ「前提」を弱める）。
     ターン番号: fix77 captureState は parse 時（S.turns.push の前）に entry.turn = S.turns.length を書く＝そのターンの index。
       次の組み立て時は S.turns.length = entry.turn + 1 なので、経過 = S.turns.length - turn。1 = 直前のターン。
     項目ごとの経過: entry.turn は「その人の <state> が出たターン」だけなので、この画面のメモリに「値と最初に見たターン」を持つ
       （保存しない・物語が変われば捨てる）。体・心の確認回がない場合は読込直後に初めて見る値を entry.turn とみなす（＝従来寄り）。 */
  function offAGE1(){ try { return localStorage.getItem('v292DfixSTATEAGE1Off') === '1'; } catch(e){ return true; } }
  var AGE1_POSE = /(保持|抱え|抱き|持っ|持ち|握|掴|つか[まみん]|しがみ|支え|背負|おぶ|担い|担が|手を引|肩を貸|腕の中|胸の中|膝の上|手を取|押さえ|引っ張|吊|ぶら下|寄りかか|もたれ)/;
  var _age1 = { sk: undefined, m: {} };
  function age1Ctx(){
    if (offAGE1()) return null;
    try {
      var S = getS(); if (!S || !Array.isArray(S.turns)) return null;
      var sk = null; try { sk = window.__chronicleDocumentStoryKey || null; } catch(_k){}
      if (sk !== _age1.sk){ _age1.sk = sk; _age1.m = {}; }
      return { cur: S.turns.length };
    } catch(e){ return null; }
  }
  /* ★STATEQ1 SREP1（laneQUALB・kill v292DfixSREP1Off='1' で従来）: fix77 のターンごとの記録で、その項目が
     「同じ値のまま書き直された」と分かるときは、そのターンを最新の更新として数える（記録が無い＝読込直後は従来どおり）。 */
  var AGE1_FK = { ka: 'からだ', ko: 'こころ', ho: '本能', mo: '目的', kn: '関係', mi: '未解決' };
  function age1Ft(n, f){ try { var Q = window.__v292DfixSTATEQ1; if (!Q || typeof Q.fieldTurn !== 'function' || !AGE1_FK[f]) return null; return Q.fieldTurn(n, AGE1_FK[f]); } catch(e){ return null; } }
  function ageAt(n,f,v,et,len,r,write){
    var q=window.__v292DfixSTATEQ1, t=q && q.confirmedAt && q.confirmedAt(n,f,v,et,len);
    var base=r && r.v===v ? r.t : et, ft=age1Ft(n,f);
    if(typeof ft==='number' && ft>base && ft<=et) base=ft;
    if(write && (!r || r.v!==v || r.t!==base)) write[f]={v:v,t:base};
    return len-(typeof t==='number' ? t : Math.min(base,et));
  }
  function age1Of(ac, n, f, v, et){   /* 戻り値: 経過ターン数（1 = 直前のターンで更新）。不明は 0 */
    if (!ac || !v || typeof et !== 'number') return 0;
    var mn = _age1.m[n] || (_age1.m[n] = {}), r = mn[f];
    return ageAt(n,f,v,et,ac.cur,r,mn);
  }
  /* 読むだけ（記録を変えない）: fix851 POSE1 が状態ブロックと同じ数え方で からだ の経過を知るため */
  function age1Peek(n, f, v, et){
    try {
      if (offAGE1() || !v || typeof et !== 'number') return null;
      var S = getS(); if (!S || !Array.isArray(S.turns)) return null;
      var sk = null; try { sk = window.__chronicleDocumentStoryKey || null; } catch(_k){}
      var r = (sk === _age1.sk && _age1.m[n]) ? _age1.m[n][f] : null;
      return ageAt(n,f,v,et,S.turns.length,r,null);
    } catch(e){ return null; }
  }
  try { window.__v292DfixSTATEAGE1 = { v: 1, off: offAGE1, peek: age1Peek, status: function(){ return { off: offAGE1(), names: Object.keys(_age1.m).length }; } }; } catch(_a1){}
  /* ★STATE2（laneSCENE1・2026-11-11・kill: localStorage v292DfixSTATE2Off='1' で従来と送信バイト同一・毎回評価）:
     laneFABLE1 #9: T8 の <state> で AI が無傷の主人公に 傷="負傷している" を付け、以後「傷はそのまま引き継ぐ」で毎回送られ、AI も毎回書き戻した。
       ・傷の値が「負傷している／怪我をしている／傷あり」のように部位も原因も無い一般語だけなら、状態ブロックに載せない（保存値・store は触らない）。
         取り込み側（features.js fix190 captureExt）も、同じ判定の値で既存の傷を上書きしない・新しく作らない。
     laneFABLE1 #10: 解決済みの 未解決（名簿を拾えないこと）が残り続けた。
       ・未解決は STATEAGE1 と同じ数え方で 3 ターン以上同じ値のままなら、STATEAGE1 の「（N ターン前の様子・今も同じとは限らない）」の側へ移す。
         STATEAGE1 の鍵 v292DfixSTATEAGE1Off='1' のときは数えない（従来どおり）。 */
  function st2On(){ try { return localStorage.getItem('v292DfixSTATE2Off') !== '1'; } catch(e){ return false; } }
  function st2Generic(v){
    var x = String(v || '').replace(/[\s　・、。,，．.（）()「」\-ー―:：\/／]/g, '');
    if (!x) return false;
    x = x.replace(/(負傷|怪我|けが|ケガ|傷|手傷)/g, '').replace(/(している|してる|した|を負った|を負う|負った|あり|有り|がある|あるが|状態|中|多数|複数|軽度|軽傷|軽い|軽|重度|重傷|重い|重|浅い|浅|深い|深|小さな|小さい|小|大|未治療|治療済み|治療中|不明|ている|いる|ある|を|が|の|も|は)/g, '');
    return x === '';
  }
  try { window.__v292DfixSTATE2 = { v: 1, on: st2On, generic: st2Generic }; } catch(_s2){}
  /* ★STATE3（laneSTATE3・2026-11-16・kill: localStorage v292DfixSTATE3Off='1' で従来と送信バイト同一・毎回評価）:
     実走 SMOKE4（F1 T6 権蔵・K6 T7〜T8 圭介）で、けがの無い人物に「（ただし○○は重傷・強い恐怖で動きが縛られているため除く）」が付いた。
     原因は fix414 の制約が 1 つでもあれば除いていたこと（姿勢の「固まる」や こころ の「恐怖」1 語から出る心理の制約 rank 6 だけでも）。
       1a: 除くのは体の制約（rank<6：部位の使用不可・移動・出血・視覚・発話・重傷）がある人だけ。文言は原因を断定しない「身体に制約があり、可能な動作に制限がある。具体的な制約は現在の状態に従う」（GPT #127-TZ）。
       1b・1c は v292Dfix414-constraint-engine.js（同じ鍵）。 */
  function st3On192(){ try { return localStorage.getItem('v292DfixSTATE3Off') !== '1'; } catch(e){ return false; } }
  /* ★PLACE1 r7（GPT #127-UB・kill: v292DfixPLACE1R7Off='1' か PLACE1 が OFF で従来と送信バイト同一）: PLACE1 が「この場にいない」とした人の
     本能・目的（いまの行動の目的）を状態ブロックに載せない（からだ・こころ・傷・関係・未解決・保存値・人物設定はそのまま）。今回の入力も含めて PLACE1 が決める。 */
  var _p7cur = null;
  function stateBlock(legacyStore){
    try{
      var c930 = !off930() && !legacyStore; /* ★fix932: legacyStore=true は ac27 と同じ（shadow を読む・旧項目順）判定専用 */
      var store = window.__v292Dfix77Store;
      if (c930){ try { var X = window.__v292Dfix850x; if (X && typeof X.realStore === 'function'){ var rs = X.realStore(); if (rs) store = rs; } } catch(_x930){} }
      if(!store) return '';
      var lines=[]; var licN=[];
      var ab7 = null; try { var P7 = window.__v292DfixPLACE1; if (!legacyStore && P7 && typeof P7.absentNames === 'function' && P7.on()){ var a7 = P7.absentNames(getS(), _p7cur); if (a7 && a7.length) ab7 = a7; } } catch(_p7){ ab7 = null; }   /* ★PLACE1 r7 */
      /* ★NPCQ1-C2 OWNER CANARY: 免除文は owner かつ active の画面だけ(/auth/me=fix893 serverMe。毎回評価・未応答/匿名/beta/none/例外=従来どおり) */
      function npcqOwner192(){ try{ var A=window.__v292Dfix893; if(!A||typeof A.serverMe!=='function') return false; var m=A.serverMe(); if(!(m&&m.entitlement==='owner'&&m.status==='active')) return false; var P=window.__v292Dfix886; if(P&&P.api&&typeof P.api.active==='function'&&P.api.active()) return false; return true; }catch(e){ return false; } }
      var onA1 = !legacyStore && !offA1();               /* ★v292DfixA1 r2 */
      var hkA1 = onA1 ? heroKeyA1() : null;
      var ac1 = legacyStore ? null : age1Ctx(), stale1 = false;   /* ★STATEAGE1 */
      var C2 = legacyStore ? null : window.__v292DfixSevDrvCore, sv1 = !!(C2 && C2.severeOn()), dr1 = !!(C2 && C2.driveOn()), sevU = [], sevS = [], S2x = null, hero2 = '';   /* ★SEVERE1 r2 / DRIVE1 r2（既定 OFF） */
      if (sv1 || dr1){ try { S2x = getS(); hero2 = (S2x && S2x.cast && S2x.cast.hero && S2x.cast.hero.name) || ''; } catch(_s2x){} }
      Object.keys(store).forEach(function(n){
        var s=store[n]||{}; if(!s || typeof s!=='object') return;
        var parts=[];
        var ka=clean223(s.karada||s['からだ']), ko=clean223(s.kokoro||s['こころ']), ho=clean223(s.honno||s['本能']);
        var ki=clean223(s.kizu||s['傷']), kn=clean223(s.kankei||s['関係']), mi=clean223(s.mikaiketsu||s['未解決']);
        var mo=clean223(s.mokuteki||s['目的']); /* v292Dfix223b */
        try { var Q1 = window.__v292DfixSTATEQ1; if (!legacyStore && Q1 && !Q1.offPH1()){ var P1 = Q1.isPlaceholder;   /* ★STATEQ1 PH1: 型の文字の値は載せない（保存値はそのまま） */
          if(P1(ka)) ka=''; if(P1(ko)) ko=''; if(P1(ho)) ho=''; if(P1(ki)) ki=''; if(P1(kn)) kn=''; if(P1(mi)) mi=''; if(P1(mo)) mo=''; } } catch(_q1){}
        try { var Q4 = window.__v292DfixSTATEQ1; if (!legacyStore && Q4 && typeof Q4.st4Why === 'function' && !Q4.offST4()){ var B4 = function(v){ return !!Q4.st4Why(v); };   /* ★STATE4: 長すぎる・コード片・タグの記号の値は載せない（保存値はそのまま） */
          if(B4(ka)) ka=''; if(B4(ko)) ko=''; if(B4(ho)) ho=''; if(B4(ki)) ki=''; if(B4(kn)) kn=''; if(B4(mi)) mi=''; if(B4(mo)) mo='';
          if (typeof Q4.st4Fix === 'function'){ var F4 = Q4.st4Fix; ka=F4(ka); ko=F4(ko); ho=F4(ho); ki=F4(ki); kn=F4(kn); mi=F4(mi); mo=F4(mo); } } } catch(_q4){}   /* ★ST4B: 既に保存された値も前後の記号・末尾の「（この場にいない）」を外して載せる */
        if(isHeroA1(hkA1, n)){ ko=''; ho=''; mo=''; kn=''; mi=''; }
        if(ab7 && ab7.indexOf(n) >= 0){ ho=''; mo=''; }   /* ★PLACE1 r7: この場にいない人の行動の目的は載せない */   /* ★v292DfixA1 r2: 主人公は 傷・からだ だけ */
        var gp = (!legacyStore && _npg) ? _npg.group(n, s) : '';   /* ★NPRES r-c333: (a)/(b)/(c) */
        if(gp === 'b' || gp === 'c' || (!legacyStore && _npg && _npg.orphan(n, s))){ ka=''; ko=''; ho=''; mo=''; if(gp === 'c') parts.push('別の場所にいる'); else if(gp === 'b' && typeof _npg.note === 'function'){ var nt3 = _npg.note(n, s); if(nt3) parts.push(nt3); } }   /* ★NPRES d3: 通話中の人は「声だけで加われる」の一行（d3Off なら ''） */
        var old1 = {};   /* ★STATEAGE1: 経過ターン数 → 古い項目（ac1=null なら常に従来の位置へ push） */
        /* ★SEVERE1 r2（GPT #127-SQ）: 根拠は 傷（fix190 の永続の記録・治療状況を含む）と からだ（fix77 の瞬間値）と、その後の本文の覚醒・治療の描写。
             語が無ければ認定しない。意識不明（U）／重い出血・衰弱（S）を別々に数え、状態ブロックに能力の制約を 1 行だけ添える（感情は指定しない）。
             重い からだ は古さで「N ターン前の様子」へ回さない。正史 fix333 は読まない・触らない。その場にいない人物（NPRES の b／c／名簿外）は数えない。 */
        var sev1 = '';
        if(sv1 && !(gp === 'b' || gp === 'c' || (_npg && _npg.orphan(n, s)))){ try { sev1 = C2.sevNow(S2x, n, s.turn, ka, ki, ko);   /* ★SEVERE1 r3: こころ の意識不明も見る */ } catch(_sv){ sev1 = ''; } if(sev1 === 'U') sevU.push(n); else if(sev1 === 'S') sevS.push(n); }
        /* ★DRIVE1 r2: モデルが書いた 本能／目的 が「指示を求める」「主人公の言葉を待つ」だけの定型のときは、次回の状態ブロックに載せない（保存値はそのまま。
             待つ以外の中身がある値・関係・未解決・【この場面の種】・利用者が設定した人物像は対象外）。 */
        if(dr1 && !isHeroA1(hkA1, n)){ try { if(ho && C2.drive(ho, hero2)) ho=''; if(mo && C2.drive(mo, hero2)) mo=''; } catch(_dr){} }
        function p1(f, lb, v, pose){ var a = (ac1 && (!pose || AGE1_POSE.test(v))) ? age1Of(ac1, n, f, v, s.turn) : 0; if(sev1 && f === 'ka' && C2.sevClass(v, '')) a = 0; if(a >= 2) (old1[a] = old1[a] || []).push(lb+v); else parts.push(lb+v); }
        var _r1aMo = '目的:', _r1aMi = '未解決:'; try { var _r1a = window.__v292DfixREAD1abc; if (!legacyStore && _r1a && _r1a.aOn() && !isHeroA1(hkA1, n)){ var _r1ar = _r1a.aItems(n, mo, mi, getS()); mo = _r1ar.mo; mi = _r1ar.mi; _r1aMo = _r1ar.moLb; _r1aMi = _r1ar.miLb; } } catch(_r1ae){}   /* ★READ1a（既定 OFF・鍵 v292DfixREAD1aOn・kill v292DfixREAD1aOff）: 目的・未解決に古さの印／直近 2 ターンに同じ問いを出していたら渡さない */
        if(ki && st2On() && st2Generic(ki)) ki='';   /* ★STATE2: 部位も原因も無い「負傷している」等は載せない（保存値はそのまま） */
        if(c930 && ki) parts.push('傷:'+ki);
        if(ka) p1('ka', 'からだ:', ka);
        if(ko) p1('ko', 'こころ:', ko);
        if(ho) p1('ho', '本能:', ho);
        if(mo) p1('mo', _r1aMo, mo);
        if(!c930 && ki) parts.push('傷:'+ki);
        if(kn) p1('kn', '関係:', kn, true);
        if(mi){ if(ac1 && st2On()){ var am = age1Of(ac1, n, 'mi', mi, s.turn); if(am >= 3) (old1[am] = old1[am] || []).push(_r1aMi+mi); else parts.push(_r1aMi+mi); } else parts.push(_r1aMi+mi); }   /* ★STATE2: 3 ターン以上書き直されていない未解決に古さの印 */
        Object.keys(old1).map(Number).sort(function(a, b){ return a - b; }).forEach(function(a){ parts.push('（'+a+' ターン前の様子・今も同じとは限らない）'+old1[a].join(' ／ ')); stale1 = true; });
        if(parts.length) lines.push('・'+n+'｜'+parts.join(' ／ '));
        try{ if(npcqOwner192() && !legacyStore && !isHeroA1(hkA1, n) && localStorage.getItem('v292Dfix192LicOff')!=='1' && localStorage.getItem('v292Dfix414Off')!=='1'){ var X414=window.__v292Dfix414x; if(X414 && X414.deriveFor && X414.deriveFor(n,{karada:ka,kokoro:ko,kizu:ki}).length && licN.length<3){ if(!st3On192()) licN.push(n); else if(X414.deriveFor(n,{karada:ka,kokoro:ko,kizu:ki,turn:s.turn}).some(function(c){ return c && c.rank < 6; })) licN.push(n); } } }catch(_l){}   /* ★NPCQ1 ／ ★STATE3 1a: 体の制約（rank<6）がある人だけ除く（心理の制約 rank 6 だけの人は除かない） */
      });
      if(!lines.length) return '';
      var licExc=''; /* ★NPCQ1: 制約のある人物には「入力を待たず発言してよい」を適用しない（1条件・新ブロックなし。v292Dfix192LicOff='1'で従来） */
      if(licN.length){ licExc= st3On192() ? '（ただし'+licN.join('・')+'は除く：身体に制約があり、可能な動作に制限がある。具体的な制約は現在の状態に従う）' : '（ただし'+licN.join('・')+'は重傷・強い恐怖で動きが縛られているため除く）'; }   /* ★STATE3 1a（GPT #127-TZ）: 原因を断定しない文言（負傷とは限らない） */
      return '【各キャラの現在の状態（引き継ぐ。傷/関係/未解決は治療・和解まで保持し勝手に消さない）】\n'+lines.join('\n')
        +(stale1 ? '\n・「ターン前の様子」と付いた項目は、最後に状態が書かれた時点のもの。直近の本文と食い違うときは本文を正とし、反応の前提にしない（傷はそのまま引き継ぐ）。' : '')   /* ★STATEAGE1 */
        +((sevU.length || sevS.length) ? '\n' + C2.severeLine(sevU, sevS) : '')   /* ★SEVERE1 r2 */
        +'\n・関係・未解決は各キャラが自分から動き、主人公や他キャラに話しかける動機になる。傷・恐怖・対立・依頼の場面では、入力を待たずNPCの側から言葉を発してよい'+licExc+'。'
        +(onA1 ? '\n・主人公以外のNPCは、各自の目的・関係・状況に応じて、入力を待たず自律的に行動してよい。目的が衝突しても、対立・協力・妥協などの選択は人物ごとに異なる。' /* ★v292DfixA1 r2: NPC に限る */
               : '\n・各キャラは自分の「目的」に向かって、入力を待たず自分から動いてよい（目的が衝突するキャラ同士は自然に対立する）。'); /* v292Dfix223b */
    }catch(e){ return ''; }
  }

  // v292Dfix223a: 演出家レイヤー「今ターンの種」。状態ストアから最も張力のある1〜2個を
  //   決定的に選び、「一覧」でなく「焦点」として注入する。ルールを足さずデータを選別する設計。
  //   選別: 直近3ターン以内に動いたキャラ(=在場)の 未解決(3点) > 未治療/中重の傷(2点) > 関係(1点)。
  //   同点はターン数でローテし固着を防ぐ。OFF: localStorage v292SeedOff='1'
  function seedBlock(){
    try{
      if (localStorage.getItem('v292SeedOff')==='1') return '';
      try { var Z1 = window.__v292DfixSCENE1; if (Z1 && typeof Z1.skipPush === 'function' && Z1.skipPush('192')) return ''; } catch(eZ1){}   /* ★SCENE1 c */
      var store = window.__v292Dfix77Store; if(!store) return '';
      var S=getS(); var cur=(S&&S.turns)?S.turns.length:0;
      var cands=[];
      var hkA1 = heroKeyA1();   /* ★v292DfixA1 r2 */
      Object.keys(store).forEach(function(n){
        var s=store[n]||{};
        if (cur && s.turn!=null && (cur - s.turn) > 3) return; /* 在場=直近に状態が動いたキャラ */
        if (_npg && _npg.out(n, s)) return;   /* ★NPRES */
        var mi=clean223(s.mikaiketsu||s['未解決']), ki=clean223(s.kizu||s['傷']), kn=clean223(s.kankei||s['関係']);
        if (isHeroA1(hkA1, n)){ mi=''; kn=''; }
        try { var _r1s = window.__v292DfixREAD1abc; if (mi && _r1s && _r1s.aOn() && _r1s.aSeedDrop(n, mi, getS())) mi=''; } catch(_r1se){}   /* ★READ1a: 直近 2 ターンに同じ問いを出した未解決は、この回の種にしない */   /* ★v292DfixA1 r2: 主人公の 未解決・関係 は種にしない（傷は従来どおり） */
        try { var Q1s = window.__v292DfixSTATEQ1; if (Q1s && !Q1s.offPH1()){ if (Q1s.isPlaceholder(mi)) mi=''; if (Q1s.isPlaceholder(ki)) ki=''; if (Q1s.isPlaceholder(kn)) kn=''; } } catch(_q1s){}   /* ★STATEQ1 PH1 */
        if (mi) cands.push({n:n, w:3, t:n+'の未解決「'+mi.slice(0,40)+'」が、今ターンの言動の下に流れている'});
        if (ki && /未治療|重|中/.test(ki)) cands.push({n:n, w:2, t:n+'の傷('+ki.slice(0,30)+')が行動を縛り、周囲の目と空気を変える'});
        if (kn) cands.push({n:n, w:1, t:n+'の関係('+kn.slice(0,40)+')が距離感・口調に出る'});
      });
      if(!cands.length) return '';
      cands.sort(function(a,b){ return b.w-a.w; });
      var top=cands.filter(function(c){ return c.w===cands[0].w; });
      var first=top[cur % top.length];
      var rest=cands.filter(function(c){ return c!==first && c.n!==first.n; });
      var second=rest.length?rest[cur % rest.length]:null;
      var lines=['・'+first.t]; if(second) lines.push('・'+second.t);
      return '【この場面の種（説明はせず、言動と展開に滲ませる）】\n'+lines.join('\n');
    }catch(e){ return ''; }
  }

  // v292Dfix223c: 展開スパイス(停滞ブレーカー)。「続き」系入力が2連続した時だけ、
  //   複雑化の種を1個だけ注入して物語を横に動かす。クールダウン4ターン・決定的選択。
  //   OFF: localStorage v292SpiceOff='1'
  var SPICE223 = [
    '遠くで何かが倒れる音がする。偶然ではない',
    '真新しい痕跡（足跡・体温・落とし物）が見つかる',
    '第三者の気配がこの場面に近づいてくる',
    'その場の誰かが、隠していたことを口にしかける',
    '照明・足場・出口など、環境が一段悪化する',
    'どこかで「時間切れ」が近いことを示す変化が起きる',
    '見過ごせない発見物（鍵・手記・写真・道具）が目に入る',
    '仲間の一人の様子が、それまでと明らかに違う'
  ];
  function spiceLine(isCont){
    try{
      if (localStorage.getItem('v292SpiceOff')==='1') return '';
      if (!isCont) return '';
      var S=getS(); if(!S||!Array.isArray(S.turns)||!S.turns.length) return '';
      var pt=String((S.turns[S.turns.length-1]||{}).playerText||'');
      if (!(/続きを(?:自然に)?進めて/.test(pt) || /^続きを書/.test(pt))) return ''; /* 「続き」2連続時のみ */
      var cur=S.turns.length;
      if (S.cfg && S.cfg._spiceT!=null && (cur - S.cfg._spiceT) < 4) return ''; /* クールダウン */
      if (S.cfg) S.cfg._spiceT = cur;
      var pick=SPICE223[cur % SPICE223.length];
      return '【展開の種（この世界観に合う形で自然に織り込む。唐突なご都合にしない）】'+pick;
    }catch(e){ return ''; }
  }

  // v292Dfix223d: 自発の掛け合いミニ見本(トーン共通)。「NPC同士が衝突し、入力を待たず
  //   主人公へ詰め寄る」を見本で示す(見本ドリブン=ルール積み増しをしない)。
  //   OFF: localStorage v292MiniExOff='1'
  var MINI223 = [
    '─ミニ見本（自発の掛け合いの例。短いのは抜粋なので、本文の長さの参考にはしない）─',
    '<say who="相手A">手当てが先よ。歩かせる気？</say>',
    '<say who="相手B">ここに居る方が危ない。……ねえ、あんたが決めて</say>',
    '二人の視線が主人公を挟む。相手Aは布を裂く手を止めない。',
    '<react who="相手A" 反応="返事を待たず止血を続ける" 声="<say who=\'相手A\'>決まるまで、手は止めない</say>"/>'
  ].join('\n');
  /* ★EX192（laneSCENE2R・既定 OFF・On v292DfixEX192On='1'＝案 A／'2'＝案 B・kill v292DfixEX192Off='1'・GPT #127-SQ Local GO）:
       見本の「……ねえ、あんたが決めて」（決定を主人公へ渡す）を、「自分の目的・恐怖・立場に応じて判断し、実行できる範囲で動く」姿に置き換える。
       置き換えだけ（見本は増やさない・行数も同じ）。文面は v292DfixSEVDRV-state-judge.js の EX192。 */
  function miniEx(){ try{ if(localStorage.getItem('v292MiniExOff')==='1') return ''; }catch(e){}
    try { var C2 = window.__v292DfixSevDrvCore, v = C2 ? C2.ex192() : ''; if (v && C2.EX192[v]) return '\n'+C2.EX192[v]; } catch(_ex){}
    return '\n'+MINI223; }

  // v292Dfix254: NPCアジェンダ(自発性)。状況トリガー+内圧蓄積(おしん設計合意 2026-06-10)。
  //   反応(fix77/react)は受け身の人間味——これは「こちらが何もしなくても自分の目的で動く」深い人間味。
  //   内圧=「本文に登場したのに喋らなかった」連続ターン数。喋ったら0にリセット。
  //   登場しなかったターンは増えない(凍結)——おしん決定: 不在のキャラの思いは溜まらない。
  //   保存しない設計: 毎ビルド時に S.turns(narrative+_convSays)から導出する。
  //   カウンタ永続が不要=fix246スロット分離にも保存スキーマにも触れない(配線リスクゼロ)。
  //   候補=場面内(直近2ターンの本文に登場)かつ内圧2以上。上位2人だけ【自発】を注入(標準ノブ)。
  //   原料=新しい欄は作らない: cast心理欄の欲求(coreDesire)/傷(wound)、無ければfix77の目的/未解決。
  //   どれも無ければそのキャラには注入しない(発明させない)。
  //   OFF: localStorage v292AgendaOff='1'
  /* v292Dfix254b: 登場検出のタグ権威化。実機T9実測=モデルは地の文で「三人」と書き
     名前を出さないことがある(名前スキャン漏れ)。一方<state who>タグは契約上
     「登場した各キャラ」全員分が毎ターン出る(実測4/4)→rawのタグが登場の権威。
     parsePlanを最外ラップし、say/react/stateタグのwho+本文名をplan._v254whoへ収穫
     (planは既存のturn保存に相乗り=新キーなし)。旧ターン(収穫なし)はnarrativeスキャンに
     フォールバック。 */
  function harvest254(raw, names){
    try{
      var found={}, txt=String(raw||'');
      var re=/<(?:say|react|state)\b[^>]*?who="([^"]{1,24})"/g, m;
      while((m=re.exec(txt))){ var w=m[1].trim(); if(names.indexOf(w)>=0) found[w]=1; }
      /* 本文の名前も拾う(タグ漏れ保険)。長い他名を先に潰して部分文字列衝突を防ぐ */
      var body=txt.split(/<react|<state/)[0];
      var sorted=names.slice().sort(function(a,b){ return b.length-a.length; });
      var masked=body;
      sorted.forEach(function(n){ if(masked.indexOf(n)>=0){ found[n]=1; masked=masked.split(n).join('〓'); } });
      return Object.keys(found);
    }catch(e){ return []; }
  }
  function installParse254(){
    try{
      var P=window.Planner||(typeof Planner!=='undefined'?Planner:null);
      if(!P||typeof P.parsePlan!=='function'||P.parsePlan.__v254) return !!(P&&P.parsePlan&&P.parsePlan.__v254);
      var inner=P.parsePlan.bind(P);
      var wrapped=function(rawText, inputType){
        var plan=inner(rawText, inputType);
        try{
          var S=getS();
          var names=(S&&S.cast)?[].concat(S.cast.hero&&S.cast.hero.name?[String(S.cast.hero.name)]:[], (S.cast.npcs||[]).map(function(n){return n&&n.name?String(n.name):'';}).filter(Boolean)):[];
          if(plan&&typeof plan==='object'&&names.length) plan._v254who=harvest254(rawText, names);
        }catch(e){}
        return plan;
      };
      wrapped.__v254=true;
      P.parsePlan=wrapped;
      return true;
    }catch(e){ return false; }
  }
  (function waitP254(){ if(installParse254()) return; setTimeout(waitP254, 400); })();

  /* ★B0 CAST_FALLBACK_B0（GPT #125-BJ LIMITED_OFFLINE_GO・読み手は agenda の 1 箇所だけ）:
     cast.npcs が空の物語（旧物語）でだけ、検証できる名前を NPC 一覧の代わりに使う。
     名前の出どころ: 明示 say-tag 話者（_convSayMeta[i].sourceKind==='say-tag'、meta の無い旧ターンは narrative に <say who="名前"> が実在）で、
     2 つ以上の別ターンに出た名前で、最後の明示発話が直近 12 ターン以内のもの。'???'・空・hero 名・_rv・推測帰属（bare-inferred / harvest 等）は使わない。
     同席・活動可能性は決めない（在場判定は従来の agenda の規則＝直近 2 ターンの本文照合のまま）。
     性別・年齢・外見・一人称・同席・目的・関係は推測しない（目的/傷は従来どおり fix77 store の値だけ）。cast への書込 0・新 Store 0。
     既定 OFF（opt-in v292DfixB0On='1' かつ v292DfixGQStories に物語 id）／kill v292DfixB0Off='1'。cast が 1 人でもあれば従来どおり（この関数は呼ばれない）。 */
  function gqScopeB0(){ try { var k = window.__chronicleDocumentStoryKey; var id = (typeof k === 'string' && k.indexOf('chr6_slot_') === 0) ? k.slice(10) : null; if (!id) return false; var list = String(localStorage.getItem('v292DfixGQStories') || '').split(',').map(function(x){ return x.trim(); }).filter(Boolean); return list.indexOf(id) >= 0; } catch(e){ return false; } } /* GPT #125-BL: opt-in 機能は QA 物語だけ（v292DfixGQStories にカンマ区切りで物語 id。未設定なら動かない） */
  function b0On(){ try{ return localStorage.getItem('v292DfixB0Off')!=='1' && localStorage.getItem('v292DfixB0On')==='1' && gqScopeB0(); }catch(e){ return false; } }
  function b0Names(S){
    try{
      if(!b0On()) return [];
      var turns=(S&&Array.isArray(S.turns))?S.turns:[]; if(!turns.length) return [];
      var hero=''; try{ hero=String((S.cast&&S.cast.hero&&S.cast.hero.name)||'').replace(/[\s　]/g,''); }catch(eh){}
      var seen={}, lastAt={};
      for(var i=0;i<turns.length;i++){
        var t=turns[i]||{}; var cs=t._convSays||[]; var mm=t._convSayMeta; var hasMeta=Array.isArray(mm)&&mm.length===cs.length;
        var narr=String(t.narrative||'');
        var inTurn={};
        for(var j=0;j<cs.length;j++){
          var c=cs[j]; if(!c||c._rv) continue;
          var w=String(c.who==null?'':c.who).trim(); if(!w||/^[?？]+$/.test(w)) continue;
          if(w.replace(/[\s　]/g,'')===hero) continue;
          var okTag=false;
          if(hasMeta){ okTag=!!(mm[j]&&mm[j].sourceKind==='say-tag'); }
          else { okTag=narr.indexOf('<say who="'+w+'"')>=0 || narr.indexOf("<say who='"+w+"'")>=0; }
          if(okTag) inTurn[w]=1;
        }
        for(var k in inTurn){ seen[k]=(seen[k]||0)+1; lastAt[k]=i; }
      }
      /* 証拠不足の除外（#125-BK 境界 QA）: 最後の明示発話が agenda の窓（直近 12 ターン）より古い名前は候補にしない（退場済み・遠い過去の話者を同席へ誤変換しない） */
      var out=[]; for(var n in seen){ if(seen[n]>=2 && (turns.length-1-lastAt[n])<12) out.push(n); }
      out.sort();
      return out;
    }catch(e){ return []; }
  }
  function agendaNpcs(S){
    var npcs=(S&&S.cast&&Array.isArray(S.cast.npcs))?S.cast.npcs.filter(function(n){return n&&n.name;}):[];
    if(!npcs.length){ var fb=b0Names(S); if(fb.length) npcs=fb.map(function(n){ return { name:n, _b0:1 }; }); }
    return npcs;
  }
  function agendaPressures(){
    try{
      var S=getS(); if(!S||!Array.isArray(S.turns)||!S.turns.length) return null;
      var npcs=agendaNpcs(S); /* ★B0: cast が空なら検証済み say-tag 話者（既定 OFF） */
      if(!npcs.length) return null;
      var names=npcs.map(function(n){return String(n.name);});
      var b0set={}; npcs.forEach(function(n){ if(n&&n._b0) b0set[String(n.name)]=1; }); /* ★B0: 代替名は _v254who（cast 名だけで収穫済み）に入り得ないので本文照合へ落とす */
      /* 部分文字列衝突対策(実キャスト例: リナ⊂カリナ): 判定前に、対象名を含むより長い他名を潰す */
      function narrHas(narr, name){
        if(!narr) return false;
        var t=narr;
        for(var i=0;i<names.length;i++){ var o=names[i]; if(o!==name && o.length>name.length && o.indexOf(name)>=0){ t=t.split(o).join('〓'); } }
        return t.indexOf(name)>=0;
      }
      /* v292Dfix254b: 収穫済みターンはタグ権威(_v254who)・無ければnarrativeフォールバック */
      function appeared(t, name){
        if(!t) return false;
        if(t.plan && Array.isArray(t.plan._v254who) && !b0set[name]) return t.plan._v254who.indexOf(name)>=0;
        return narrHas(String(t.narrative||''), name);
      }
      var turns=S.turns, out={}, win=turns.slice(-2); /* 在場判定窓=直近2ターン */
      /* ★v292Dfix813 AGENDA_SILENCE_ABSTAIN_UNKNOWN_V1（4B-4・GPT 裁定 2026-09-05 深夜244 OPTION_A_ONLY）:
         「その turn に who='???'（帰属不能）の card が 1 枚でもあれば、その turn は **沈黙の証拠にならない**」
         → p++ を **落とすだけ**（spoke=true にも break にもしない＝帰属 0・不在と同じ凍結）。
         根拠: fix805 の abstain 対象は low provenance（bare-inferred/harvest）のみで、'???' の裏に高信頼な話者証拠は無く、
               元 who は永続側に残らない（復元不能）。よって「誰が喋ったか分からない turn」は「誰が黙っていたか」も断定できない。
         性質（GPT 固定）: ∀NPC p_ON ≤ p_OFF ／ eligible_ON ⊆ eligible_OFF ／ final top2 の subset は要求しない（top2_changed = diagnostic）。
         触らないもの: appeared / present / 12T 窓 / 閾値 / sort / 上位 2 / agendaBlock 文言 / fix812 / cadence。write 0・sys 0・schema 0・identity 0。
         既定 OFF（opt-in v292Dfix813AgendaSilenceAbstain='1'）／kill v292Dfix813Off='1'。OFF は従来と byte 一致。 */
      var on813=false;
      try{ on813 = (localStorage.getItem('v292Dfix813Off')!=='1') && (F813_DEFAULT_ON || localStorage.getItem('v292Dfix813AgendaSilenceAbstain')==='1'); }catch(e813){ on813=false; }
      /* ★v292Dfix832 AGENDA_SILENCE_ABSTAIN_SHORTNAME_V1（SHORTNAME_CANONICAL_MISMATCH の narrow fix）
         観測された欠陥（live bytes で exact reproduce 済み）:
           `appeared` は _v254who ＝ **cast 正名のみ**で入る（<state who="鷺沼 朔"> / 本文の正名出現）。
           一方 `spoke`（:294 相当）は `c.who === name` の **生文字列完全一致**。
           モデルが <say who="朔"> と書くと、fix606 の provenance が最高位（say-tag）でも spoke に数えられず、
           **喋っているのに「登場したのに無言」= p++** が毎ターン積み上がる（実測 5 ターンで p=5）。
         方針（fix813 と同じ形＝**帰属しない・棄権するだけ**）:
           その turn に「NPC の正名の **丸ごと 1 パート**（区切り付き名前の先頭 or 末尾・cast 内で一意）」と
           一致する card who があれば、その turn は **沈黙の証拠にしない** → p++ を落とすだけ。
           **spoke=true にも break にもしない**（＝誰かに発話を帰属させない・不在と同じ凍結）。
         安全境界:
           判定は fix830 の `partMatch()` だけを使う。fix445 の前方後方の部分一致（LEGACY_PARTIAL）は **使わない**。
           「村長」→「村長の使い」は既存名に区切りが無いので該当しない（別人を救わない）。
           一意に決まらないとき（「霧 涼太」と「霧 悠真」に対する「霧」）は **何もしない**＝従来動作。
           fix830 が無い / v292Dfix830Off / v292Dfix832Off のときも従来動作。
         性質: ∀NPC p_ON ≤ p_OFF（p++ を落とすだけなので単調）。write 0・sys 追加 0・schema 0・identity 0・帰属 0。 */
      var on832=false;
      try{ on832 = (localStorage.getItem('v292Dfix832Off')!=='1') && F832_DEFAULT_ON; }catch(e832){ on832=false; }
      var allNames832=names.slice();
      try{ var hn=S.cast&&S.cast.hero&&S.cast.hero.name; if(hn) allNames832.push(String(hn)); }catch(e83){}
      var shortC832={};
      function short832(ix, t, name){
        if(!on832) return false;
        var key=ix+'\u0000'+name;
        if(shortC832[key]!==undefined) return shortC832[key];
        var r=false;
        try{
          var f830=window.__v292Dfix830;
          if(f830 && typeof f830.partMatch==='function'){
            var cs=(t&&t._convSays)||[];
            for(var q=0;q<cs.length;q++){
              var c=cs[q]; if(!c) continue;
              var w=String(c.who==null?'':c.who);
              if(!w.replace(/[\s\u3000]/g,'')) continue;
              if(f830.partMatch(w, allNames832)===name){ r=true; break; }
            }
          }
        }catch(es){ r=false; }
        shortC832[key]=r; return r;
      }

      var unkC813={};
      function unk813(ix, t){
        if(unkC813[ix]!==undefined) return unkC813[ix];
        var r=false;
        try{
          var cs=(t&&t._convSays)||[];
          for(var q=0;q<cs.length;q++){
            var c=cs[q]; if(!c) continue;
            var w=String(c.who==null?'':c.who).replace(/[\s\u3000]/g,'');
            if(w==='' || /^[?？]+$/.test(w)){ r=true; break; }
          }
        }catch(eu){ r=false; }
        unkC813[ix]=r; return r;
      }
      npcs.forEach(function(n){
        var name=String(n.name), p=0;
        for(var i=turns.length-1; i>=0 && i>turns.length-13; i--){
          var t=turns[i]||{};
          var spoke=((t._convSays)||[]).some(function(c){ return c && c.who===name; });
          if(spoke) break; /* 喋った時点で打ち切り=リセット相当 */
          if(appeared(t, name)){ if(on813 && unk813(i, t)){ /* ★fix813: 帰属不能の発話がある turn は沈黙の証拠にしない（棄権） */ } else if(short832(i, t, name)){ /* ★fix832: 正名の丸ごと 1 パートで喋っている turn は沈黙の証拠にしない（棄権・帰属 0） */ } else p++; } /* 登場したのに無言=+1 / 不在=凍結 */
        }
        var present=win.some(function(t){ return appeared(t, name); });
        out[name]={ pressure:p, present:present };
      });
      return out;
    }catch(e){ return null; }
  }
  /* ★v292Dfix956 AGENDA_PRESENCE_CONSISTENCY_V1（2026-10-14・Local・GPT #126-G GO）
     【自発】の候補（在場かつ内圧 2 以上）から、「直近 2 ターンでその場にいる証拠が無い」NPC だけを外す（候補を減らす方向だけ: eligible_ON ⊆ eligible_OFF）。
     その場にいる証拠: その turn の本文（plan.narrative か narrative）で、名前の区切り（読点・句点・改行）が遠隔（電話・メッセージ・写真・噂・回想 等）・不在・退場の語でない／
       名前が本文に無く who タグ（_v254who・_convSays）だけの時は、その turn に通話・画面越しの語が無いこと。
     内圧・閾値・並び・上位 2・注入文・直近 2 ターンの窓は変えない。不在の NPC の遠隔の動き（連絡・噂）は禁じない（【自発】を出さないだけ）。保存しない・新しい状態なし。
     kill: localStorage v292Dfix956Off='1'（従来と byte 一致）。診断: window.__v292Dfix956.last() */
  var F956_REMOTE=/電話|通話|受話器|スピーカー|声だけ|声しか|声が聞こえ|声がした|映る|映って|映し出|モニター|端末|メッセージ|メール|LINE|手紙|写真|画面|スマホ|通知|SNS|噂|話題|思い出|回想|記憶|夢|昔|かつて|と言って|と言った|らしい|聞いた|聞かされ|名前を/;
  var F956_ABSENT=/行方不明|失踪|消息|姿を消|いなくな|亡くな|死ん|不在|来ない|来なかった|戻らな|帰らな|見つから|攫われ|さらわれ|連れ去|探し|探す|捜し|待って|待つ|待ち合わせ|別の場所|遠く|会いに|向かっている|向かう途中/;
  var F956_EXIT=/去っ|去る|去り|立ち去|帰っ|帰る|帰宅|出て行|出ていっ|出ていく|別れ|離れ|見えなくな|行ってしま|走り去|消え/;
  var F956_CALL=/電話|通話|受話器|スピーカー越し|画面越し|ビデオ通話|オンライン|声だけ|声しか|映る|映って|映し出|モニター|端末/;
  /* ★r2（GPT #126-H）: 名前つきの who タグだけでは物理的な同席の証拠にしない（既定）。'keep' で r1 と同じ（タグだけでも在場） */
  function tagOnlyKeep956(){ try{ return localStorage.getItem('v292Dfix956TagOnly')==='keep'; }catch(e){ return false; } }
  var last956=null;
  // ★BUNDLE2（2026-10-15）: 既定 OFF で配信（GPT #126-S: 生成比較の後に既定を判断）。v292Dfix956On='1' の端末だけ動く。DEFAULT_ON956=true の js 1 本で全体 ON。v292Dfix956Off='1' は常に優先。
  var DEFAULT_ON956 = false;
  function off956(){ try{ if(localStorage.getItem('v292Dfix956Off')==='1') return true; if(DEFAULT_ON956) return false; return localStorage.getItem('v292Dfix956On')!=='1'; }catch(e){ return true; } }
  function clauses956(text, name){ var s=String(text||''), out=[], i=s.indexOf(name), END=/[。！？!?\n、，,]/;
    while(i>=0){ var a=i, b=i+name.length; while(a>0 && !END.test(s.charAt(a-1))) a--; while(b<s.length && !END.test(s.charAt(b))) b++; out.push(s.slice(a, Math.min(s.length, b+1))); i=s.indexOf(name, i+name.length); }
    return out; }
  function scenePresent956(turns, name){
    var win=turns.slice(-2), why=null;
    for(var k=win.length-1;k>=0;k--){ var t=win[k]||{};
      var txt=String((t.plan&&typeof t.plan.narrative==='string'&&t.plan.narrative)||t.narrative||'');
      var cl=clauses956(txt, name);
      if(cl.length){ for(var j=0;j<cl.length;j++){ var c=cl[j]; if(!F956_REMOTE.test(c) && !F956_ABSENT.test(c) && !F956_EXIT.test(c)) return { ok:true, why:'本文で場にいる' }; } why='本文の言及が遠隔・不在・退場だけ'; continue; }
      var tagged=false; try{ tagged=((t.plan&&Array.isArray(t.plan._v254who))?t.plan._v254who:[]).indexOf(name)>=0 || ((t._convSays)||[]).some(function(c){ return c && c.who===name; }); }catch(e){}
      if(tagged){ if(tagOnlyKeep956() && !F956_CALL.test(txt)) return { ok:true, why:'who タグ' }; why=F956_CALL.test(txt)?'who タグだけで通話・画面越しの語あり':'who タグだけ（本文にその場の証拠なし）'; }
    }
    return { ok:false, why:why||'直近 2 ターンにその場の証拠なし' }; }
  try{ window.__v292Dfix956={ version:'fix956-r2-20261014', last:function(){ return last956; }, scenePresent:function(name){ var S=getS(); return scenePresent956((S&&S.turns)||[], name); }, isOff:off956 }; }catch(e){}
  function agendaBlock(){
    try{
      try{ if(localStorage.getItem('v292AgendaOff')==='1') return ''; }catch(e){}
      var S=getS(); if(!S||!S.cast||!Array.isArray(S.cast.npcs)) return '';
      last956=null;
      var pr=agendaPressures(); if(!pr) return '';
      var npcs=agendaNpcs(S); /* ★B0 */
      var cur=(S.turns||[]).length;
      var st77=window.__v292Dfix77Store||{};
      var cands=[];
      npcs.forEach(function(n,i){
        var info=pr[n.name]; if(!info||!info.present||info.pressure<2) return;
        if(_npg && _npg.out(String(n.name), st77[n.name])) return;   /* ★NPRES: 候補から外すだけ */
        if(!off956()){ var sp956=scenePresent956(S.turns||[], String(n.name)); if(!sp956.ok){ (last956=last956||{ at:Date.now(), dropped:[] }).dropped.push({ name:String(n.name), why:sp956.why }); return; } }   /* ★fix956: 候補から外すだけ */
        var s=st77[n.name]||{};
        var ph1a=function(v){ try{ var Q=window.__v292DfixSTATEQ1; return (Q && !Q.offPH1() && Q.isPlaceholder(v)) ? '' : v; }catch(_p){ return v; } };   /* ★STATEQ1 PH1 */
        var desire=clean223(n.coreDesire||'')||ph1a(clean223(s.mokuteki||s['目的']||''))||ph1a(clean223(s.mikaiketsu||s['未解決']||''));
        var wound=clean223(n.wound||'')||ph1a(clean223(s.kizu||s['傷']||''));
        if(!desire&&!wound) return; /* 原料なし=注入しない */
        cands.push({ name:n.name, p:info.pressure, d:desire, w:wound, r:(i+cur)%(npcs.length||1) });
      });
      if(!cands.length) return '';
      cands.sort(function(a,b){ return (b.p-a.p)||(a.r-b.r); }); /* 内圧降順・同点は決定的ローテで固着防止 */
      /* ★v292Dfix812 AGENDA_CHOICE_VOCAB_V1（4B-4・Fable 設計 V1 案 A・GPT gate 後 default OFF opt-in）:
         候補選定・閾値・頻度・見出しは 1 byte も変えず、注入文の尾だけ「小さな一歩(発言・行動)を起こす」→
         「今できる範囲で一言だけ割り込む／答えない／様子を見る／距離を取る等から自分で選ぶ。黙ったままでもよい」へ（GPT 深夜240 推奨文面・「首を振る」「手を止めず」等の物理行動仮定を削除・「立ち去る」明示化は HOLD・4A capability 制約を上書きしない）。
         発話数を増やさない（「発言」先出しをやめる・「必ず」「毎ターン」を書かない・理由は説明しない）。scene/kankei/他 NPC/playerText は読まない（従来どおり）。
         opt-in: localStorage v292Dfix812AgendaVocab='1' ／ kill: v292Dfix812Off='1'（既存 v292AgendaOff は上位で有効）。OFF = 従来文と byte 一致。 */
      /* ★既定 ON（GPT 裁定 2026-09-05 深夜247 `FIX812_DEFAULT_ON = GO`・812+813 = SAME RELEASE CANDIDATE）。
         kill: v292Dfix812Off='1'（opt-in キー v292Dfix812AgendaVocab は互換のため残す・'0' では止まらない＝kill を使う）。 */
      var vocab812=false;
      try{ vocab812 = (localStorage.getItem('v292Dfix812Off')!=='1') && (F812_DEFAULT_ON || localStorage.getItem('v292Dfix812AgendaVocab')==='1'); }catch(e){ vocab812=false; }
      var lines=cands.slice(0,2).map(function(c){
        var core=c.d?('内心『'+c.d.slice(0,40)+'』を抱え続けている'):('傷('+c.w.slice(0,30)+')が言動の下に燻り続けている');
        var sub=(c.d&&c.w)?('傷('+c.w.slice(0,30)+')もその下に流れている。'):'';
        if(vocab812){
          return '・'+c.name+'は'+core+'。'+sub+'場面がそれに触れた時、または静かな間が来たら、'+c.name+'はそれを理由に、今できる範囲で一言だけ割り込む／答えない／様子を見る／距離を取る等から自分で選ぶ。黙ったままでもよい。理由は説明しない。唐突な暴走はしない。';
        }
        return '・'+c.name+'は'+core+'。'+sub+'場面がそれに触れた時、または行動の区切り(静かな間)が来たら、'+c.name+'の方から小さな一歩(発言・行動)を起こす。唐突な暴走はしない。';
      });
      return '【自発(黙り続けている人ほど、内側が動いている)】\n'+lines.join('\n');
    }catch(e){ return ''; }
  }

  // register 見本（静）。将来 toneLevel で差し替え可能にするためマップ化。
  /* v292Dfix287: 🎭サスペンス時に注入する「緊張の4本柱」。OFF=localStorage v292SuspenseOff='1'。
     おしんFB(恐怖の接近/キャラの危機/謎/たまの突発)を設計化。突発は理不尽な即死を避け対処余地を残す。 */
  var SUSPENSE_BLOCK = [
    '【この物語は緊迫（サスペンス）で進める】',
    '・脅威や危険を物語に常駐させ、五感（音・気配・におい・温度・視界の端）で段階的に近づける。安全な場所や安心を少しずつ侵食し、緊張を緩ませきらない。',
    '・行動・探索・会話のたびに、手掛かり・違和感・新事実を最低1つ開示する。ただし全ては明かさず、新たな疑問を必ず一つ残す（謎を前進させつつ深める）。',
    '・緊張は登場キャラの傷・恐怖・大切なものを刺激する。大事なキャラが危険にさらされうる切迫を、説明でなく心理と身体反応で描く。',
    '・場面が弛緩したと感じたら、入力を待たず予期せぬ異変・接近・物音・襲撃を起こしてよい。ただし理不尽な即死や逃げ場のない展開は避け、必ずプレイヤーが対処・反応できる余地を残す。',
    '・緊張は、状態や数値の機械的な実況ではなく、五感と情感のある自然な地の文で描く（観測者やシステムのような無機質な語りにしない）。' /* v292Dfix289 */
  ].join('\n');

  var EXAMPLES = {
    'shizuka': [
      '【書き方の見本（構造と密度の参考。内容はコピーせず、今の場面に合わせて作る。見本の雰囲気が今の物語のジャンルと違っても、ジャンルは今の物語に従う）】',
      '─見本A（静かな緊張）─',
      '埃の匂いが鼻をついた。主人公は懐中電灯を握り直し、半開きの扉を肩で押す。蝶番が低く軋み、光の輪が床に散らばった紙束を撫でた。相手がその一枚を拾い、眉を寄せる。',
      '<say who="相手">これ……日付、今日になってる。誰かついさっきまでここに</say>',
      '主人公の首筋が、ひやりと粟立った。',
      '<react who="相手" 反応="紙を持つ指がこわばり、声を落とす" 声="<say who=\'相手\'>……戻った方がいいかも</say>"/>',
      '<state who="主人公" からだ="緊張・息を潜める" こころ="警戒" 本能="音の出所を探る"/>',
      '',
      '─見本B（静かな場面から一歩踏み込む）─',
      '主人公は紙束を床に戻し、奥の廊下へ一歩踏み出した。相手の手が、とっさに袖を掴む。指先が、かすかに震えていた。',
      '<say who="相手">……一人で行かないで</say>',
      '天井の隅で、何かが乾いた音を立てて動いた。',
      '<react who="主人公" 反応="足を止め、音のした方へ視線を上げる" 声=""/>',
      '<react who="相手" 反応="袖を掴む手に力がこもる" 声="<say who=\'相手\'>今の、聞こえた?</say>"/>',
      '<state who="主人公" からだ="足を止める・緊張" こころ="警戒と気遣い" 本能="相手を背に庇う"/>',
      '<state who="相手" からだ="主人公の袖を掴む" こころ="不安" 本能="離れたくない"/>'
    ].join('\n'),

    // v292Dfix208: 動＝短文・速い動詞・身体の連続。逃走/交戦の体感速度を見本で示す。
    'dou': [
      '【書き方の見本（構造と密度の参考。内容はコピーせず、今の場面に合わせて作る。見本の雰囲気が今の物語のジャンルと違っても、ジャンルは今の物語に従う）】',
      '─見本A（動・追走）─',
      '床板が爆ぜた。主人公は肩から扉に突っ込み、蝶番ごと廊下へ転がり出る。背後で何かが壁を蹴った。近い。埃が喉に刺さる。',
      '<say who="相手">こっち！ 階段、まだ生きてる！</say>',
      '主人公は手すりを掴み、二段飛ばしで落ちるように駆け下りた。頭上で天井板が割れ、白い破片が降る。',
      '<react who="相手" 反応="腕を掴んで引き寄せ、息を切らす" 声="<say who=\'相手\'>止まらないで</say>"/>',
      '<state who="主人公" からだ="全力疾走・肺が焼ける" こころ="恐怖を加速に変える" 本能="出口へ"/>',
      '',
      '─見本B（動・交戦の一瞬）─',
      '影が跳んだ。主人公は咄嗟に身を捻る。爪が頬を掠め、熱い線が走った。横から相手が椅子を叩きつけ、木片が散る。',
      '<say who="相手">下がって！</say>',
      '怯んだ影に向かって、主人公は床のランプを蹴り飛ばした。油が爆ぜ、炎の幕が廊下を裂く。',
      '<react who="相手" 反応="返り血を拭いもせず次の一手を探す" 声=""/>',
      '<state who="主人公" からだ="頬に裂傷・浅い" こころ="戦闘の集中" 本能="距離を取る" 傷="右頬裂傷(軽)/影の爪/未治療"/>'
    ].join('\n'),

    // v292Dfix208: 濃＝匂い・湿度・痛みの帰結まで描く密度。グロは強度でなく解像度で。
    'koi': [
      '【書き方の見本（構造と密度の参考。内容はコピーせず、今の場面に合わせて作る。見本の雰囲気が今の物語のジャンルと違っても、ジャンルは今の物語に従う）】',
      '─見本A（濃・密度の高い恐怖）─',
      '匂いが先に来た。鉄と、甘く腐った果実のような何か。主人公の舌の奥が反射的に締まり、唾を飲む音が頭蓋に響く。光の輪の中、床の染みはまだ濡れていて、指で触れた相手の手首が小さく跳ねた。',
      '<say who="相手">……これ、乾いてない。まだ近くにいる</say>',
      '言葉の最後が掠れて消える。彼女の呼吸は浅く、速い。肩越しに感じる体温だけが、この廊下で唯一の生きている証拠だった。',
      '<react who="相手" 反応="染みから目を離せないまま、主人公の袖を強く握る" 声="<say who=\'相手\'>ねえ、戻ろう。お願い</say>"/>',
      '<state who="相手" からだ="浅く速い呼吸・指先が冷たい" こころ="恐怖が限界に近い" 本能="逃げたい" 未解決="進みたい主人公への負い目"/>',
      '',
      '─見本B（濃・痛みの帰結）─',
      '傷は嘘をつかない。相手が一歩踏み出すたび、脇腹の布に黒い染みが広がり、その縁が体温で湿って光る。歯の隙間から漏れる息が、規則正しい呼吸を装おうとして失敗していた。',
      '<say who="相手">平気。……平気だってば</say>',
      '強がりの語尾が震える。主人公は何も言わず、相手の腕を自分の肩に回した。布越しに伝わる鼓動は速すぎた。',
      '<react who="相手" 反応="一瞬こわばり、それから体重を預ける" 声="<say who=\'相手\'>……ごめん</say>"/>',
      '<state who="相手" からだ="足取り不安定・体重を預ける" こころ="強がりと安堵の混在" 本能="倒れたくない" 傷="脇腹刺傷(中)/継続・未治療"/>'
    ].join('\n'),

    // v292Dfix208: 会話劇＝セリフが物語を運ぶ。地の文は最小限の間と視線だけ。
    'kaiwa': [
      '【書き方の見本（構造と密度の参考。内容はコピーせず、今の場面に合わせて作る。見本の雰囲気が今の物語のジャンルと違っても、ジャンルは今の物語に従う）】',
      '─見本A（会話劇・対立と本音）─',
      'ランプを挟んで、二人の影が壁で向かい合っていた。',
      '<say who="相手">さっきの、わざとでしょ。なんで先に行ったの</say>',
      '<say who="主人公">あの場で止まる方が危なかった</say>',
      '<say who="相手">そういうことじゃない。……置いていかれるのは、もう嫌なの</say>',
      '視線が一瞬だけ交わり、相手が先に逸らす。ランプの炎が二人の間で揺れた。',
      '<say who="主人公">次は言う。約束する</say>',
      '<react who="相手" 反応="まだ納得しきれない顔のまま、小さく頷く" 声="<say who=\'相手\'>……約束だから</say>"/>',
      '<state who="相手" こころ="怒りより不安が勝つ" 関係="主人公:信じたいが怖い" 未解決="置き去りの記憶"/>',
      '',
      '─見本B（会話劇・三人の温度差）─',
      '<say who="相手A">地図はもう当てにならない。東棟は崩れてる</say>',
      '<say who="相手B">じゃあ戻る？ 戻れるって保証もないけど</say>',
      '<say who="相手A">……あんたはどう思うの</say>',
      '二人の視線が主人公に集まる。埃の匂いの中で、どちらの言い分にも理があった。',
      '<react who="相手B" 反応="軽口の形を借りて不安を隠す" 声="<say who=\'相手B\'>多数決でもする？</say>"/>',
      '<state who="相手A" こころ="苛立ちの下に疲労" 関係="相手B:軽さに救われてもいる"/>'
    ].join('\n'),

    // v292Dfix287: サスペンス＝静かな緊張＋脅威の接近＋謎の小出し。恐怖は段階で。
    'suspense': [
      '【書き方の見本（構造と密度の参考。内容はコピーせず、今の場面に合わせて作る。見本の雰囲気が今の物語のジャンルと違っても、ジャンルは今の物語に従う）】',
      '─見本A（サスペンス・脅威の接近と謎）─',
      '音が、さっきより近い。床板のきしみが一定の間隔で鳴る。歩幅のようだ。闇の奥から寄ってくる。主人公は息を殺し、壁の冷たさに背中を貼りつけた。',
      '埃の積もった棚に、真新しい指の跡が一本。ここに、つい先刻まで誰かがいた。',
      '<say who="相手">……今の、聞こえた？</say>',
      '相手の声が、語尾でほどけて消える。答える前に、廊下の電球が一度だけ瞬いた。',
      '<react who="相手" 反応="指の跡から目を離せず、主人公の袖を掴む" 声="<say who=\'相手\'>動かないで</say>"/>',
      '<state who="相手" からだ="浅い呼吸・指先が冷たい" こころ="恐怖と好奇心の綱引き" 本能="確かめたいが逃げたい" 未解決="指の跡の主は誰か"/>',
      '',
      '─見本B（サスペンス・弛緩を破る突発）─',
      'ようやく開けた部屋は、不自然なほど静かだった。窓から差す光に埃が漂い、ここだけ時間が止まったように見える。張りつめていた肩から、わずかに力が抜けた。その瞬間。',
      '背後で、何かが床に落ちる乾いた音。振り返ると、さっきまで閉じていたはずの引き出しが、半分だけ開いていた。',
      '<say who="相手">私、触ってない。……ほんとに、触ってない</say>',
      '声が震えている。安全だと思った場所が、もう安全ではないと、二人とも気づいてしまった。',
      '<react who="相手" 反応="半歩あとずさり、主人公の方へ寄る" 声="<say who=\'相手\'>ここ、出よう</say>"/>',
      '<state who="相手" からだ="こわばり・後退" こころ="安堵が崩れた動揺" 本能="この部屋から離れたい"/>'
    ].join('\n')
  };

  // v292Dfix249: 📏長さ=長文のときだけ差し替えるフル尺見本。
  //   実測(fix224)で「指示だけでは長くならない(13〜15文で自走停止)」と確認済み——
  //   モデルは見本の長さを手本にするので、長さは見本で引っ張る(見本ドリブンの原則)。
  //   構造はおしん提供の参考文の分析(参考_長文見本の文体分析_2026-06-10.md)から:
  //   ズームイン/恐怖等の感情は段階で降りる/異物は一度人間側に引き寄せる/
  //   役割分担/文の長短の波/締めの断ち切り。
  //   まず「濃」のみ。他トーンは標準見本にフォールバック(A/B確認後に拡張)。
  var EXAMPLES_LONG = {
    'koi': [
      '【書き方の見本（構造と密度と「長さ」の参考。内容はコピーせず、今の場面に合わせて作る。見本の雰囲気が今の物語のジャンルと違っても、ジャンルは今の物語に従う。長文モードでは、この見本くらいの厚みで一つの場面を層にして描く）】',
      '─見本（長文・濃：場面を急がず、情景→身体感覚→感情→行動の層で厚く）─',
      '廊下は静かだった。静かすぎると、耳は自分の鼓動を拾い始める。主人公の靴底が砂を噛むたび、その小さな音が壁に吸われて消えた。',
      '先に来たのは匂いだった。鉄錆と、雨に濡れた段ボールのような饐えた甘さ。喉の奥が勝手に締まり、主人公は口で呼吸しようとして、かえって舌の上にその味を乗せてしまった。',
      '<say who="相手">……ねえ、明かり、少しだけ下げて</say>',
      '相手の声は囁きなのに、廊下の長さを測れるほど響いた。懐中電灯の輪を床へ落とすと、暗がりが一斉に天井へ立ち上がる。',
      '光の縁で、何かが動いた気がした。主人公は光を振り戻す。古い掲示板、剥がれかけた紙、留め具の影。なんでもない。なんでもないはずなのに、紙の揺れがいま止まったように見えた。',
      '<say who="主人公">風……じゃないな。窓は全部閉まってる</say>',
      '<say who="相手">うん。さっき確かめた</say>',
      '相手はそれだけ言って、主人公の袖を二本の指で摘んだ。子供みたいな掴み方だった。振り払えば外れる。でも振り払えない重さがあった。',
      '突き当たりの扉は半開きで、隙間の闇は廊下のどの影より一段濃かった。近づくほど、空気が冷たいのではなく「厚く」なる。皮膚が先に気づいて、二の腕が粟立った。',
      '<say who="相手">入るの？　……入るんだよね、あなたは</say>',
      '諦めと信頼が半分ずつ混ざった声だった。主人公は答える代わりに、扉の縁へ手をかけた。木は湿って柔らかく、指が沈む感触に一瞬吐き気がした。',
      '扉が開く。蝶番は鳴らなかった。それがいちばん嫌だった。',
      '中の闇は、懐中電灯の輪を呑んでなお余った。そして部屋の奥で、衣擦れの音が、こちらの動きと半拍ずれて止まった。',
      '<say who="相手">いまの、私たちじゃない</say>',
      '<react who="相手" 反応="袖を摘んだ指が、布ごと握り込む" 声="<say who=\'相手\'>お願い、離れないで</say>"/>',
      '<state who="主人公" からだ="二の腕が粟立つ・扉の縁に手" こころ="恐怖と引き返せなさ" 本能="音の正体を見るまで動けない" 目的="部屋の奥を確かめる"/>',
      '<state who="相手" からだ="主人公の袖を握る・呼吸が浅い" こころ="恐怖が限界に近いが置いていかれる方が怖い" 本能="離れたくない" 関係="主人公:縋る" 未解決="進ませてしまった負い目"/>'
    ].join('\n'),

    // v292Dfix251: 静/動/会話劇の長文見本(濃と同じ構造設計で各トーンの質感に変換)
    'shizuka': [
      '【書き方の見本（構造と密度と「長さ」の参考。内容はコピーせず、今の場面に合わせて作る。見本の雰囲気が今の物語のジャンルと違っても、ジャンルは今の物語に従う。長文モードでは、この見本くらいの厚みで一つの場面を層にして描く）】',
      '─見本（長文・静：穏やかな場面ほど、音と間で層を作る）─',
      '雨が、屋根を叩いている。一定のリズムが部屋の輪郭を柔らかくして、ランプの灯だけが二人ぶんの影を壁に伸ばしていた。',
      '主人公は毛布の端を直しながら、向かいに座る相手の手元を見るともなく見ていた。相手は欠けたカップを両手で包み、湯気に顔を寄せている。冷えた指先を温めているのか、それとも顔を隠しているのか、どちらとも取れた。',
      '<say who="相手">……ねえ。さっきの話だけど</say>',
      '声は湯気と同じ温度をしていた。主人公が顔を上げると、相手は視線をカップの中に落としたまま続けた。',
      '<say who="相手">私、あなたが思ってるほど、強くないよ</say>',
      '雨音が、その言葉の後ろを埋めた。主人公は急いで返事をしなかった。この沈黙は気まずさではなく、言葉を選ぶための時間だと、もう二人とも知っている。',
      '窓の外で、何かが水たまりを踏んだ。規則正しい雨音の中で、その一歩分の音だけが異質だった。相手の肩がわずかに強張り、カップの湯気が揺れる。',
      '<say who="主人公">大丈夫。風だ……たぶん</say>',
      '<say who="相手">たぶん、って</say>',
      '相手は小さく笑った。笑いながら、カップを置く手は音を立てなかった。耳はまだ、窓の外に向いている。',
      '主人公はランプの芯を少しだけ下げた。部屋が一段暗くなり、代わりに窓の外の輪郭が見えるようになる。雨。揺れる木。動くものは、ない。',
      '<say who="相手">……ここを出たら、最初に何がしたい？</say>',
      '唐突な問いだった。けれどそれが「今は怖い」の言い換えだと分かるくらいには、主人公は相手の癖を覚え始めていた。',
      '<say who="主人公">温かい飯。湯気で顔が見えなくなるくらいの</say>',
      '相手が今度こそ声を出して笑った。その音に重なって、窓の外の音が、もう一歩分だけ近づいた。',
      '<react who="相手" 反応="笑いの形のまま、目だけが窓へ滑る" 声="<say who=\'相手\'>……今の、聞こえたよね</say>"/>',
      '<state who="主人公" からだ="ランプの芯に手・聴覚を窓へ" こころ="穏やかさの下の警戒" 本能="相手を安心させたい" 目的="音の正体の見極め"/>',
      '<state who="相手" からだ="カップを置いた姿勢のまま静止" こころ="和らぎかけた緊張が戻る" 本能="耳を澄ます" 関係="主人公:軽口を許せる相手" 未解決="さっきの話の続き"/>'
    ].join('\n'),

    'dou': [
      '【書き方の見本（構造と密度と「長さ」の参考。内容はコピーせず、今の場面に合わせて作る。見本の雰囲気が今の物語のジャンルと違っても、ジャンルは今の物語に従う。長文モードでは、この見本くらいの厚みで一つの場面を層にして描く）】',
      '─見本（長文・動：疾走の波。走る、息継ぎ、また走る。で長さを作る）─',
      '最初の一撃は、音より先に来た。',
      '壁が内側へ膨らみ、木片が頬を掠める。主人公は考えるより先に床を蹴っていた。視界の端で、相手が机を盾に転がり込むのが見える。',
      '<say who="相手">窓は駄目！　囲まれてる！</say>',
      '廊下。走りながら主人公は数える。出口まで、角を二つ。背後で床板の爆ぜる音が一定の間隔で近づいてくる。一歩ごとに、間隔が短くなる。',
      '肺が焼ける。それでも足は止めない。止まった瞬間に終わることだけは、体が理解していた。',
      '一つ目の角。曲がった先で、相手が棚に肩からぶつかり、雪崩れた本が追手の足元へ散らばる。時間にして二秒。その二秒が命綱だった。',
      '<say who="主人公">階段はどっちだ！</say>',
      '<say who="相手">右！　……違う、左！　右は崩れてた！</say>',
      '迷いの半瞬で、背後の気配が距離を詰めた。首筋の産毛が逆立つ。主人公は左へ体を投げ、勢いのまま階段を三段飛ばしで落ちていく。着地で膝が悲鳴を上げたが、痛みの仕分けは後だ。',
      '踊り場の窓から差す月光を、影が一瞬で横切った。頭上。天井裏を、並走している。',
      '<say who="相手">下まで保たない……！　どこかで撒かないと！</say>',
      '相手の声はもう悲鳴に近い。それでも足は動いている。主人公は走りながら手当たり次第に扉を確かめる。一つ目、施錠。二つ目、施錠。三つ目、開いた。',
      '二人で滑り込み、内側から閂を落とす。一拍遅れて、扉が外から一度だけ、試すように叩かれた。',
      'それきり、音が消えた。消えたことが、いちばん怖かった。',
      '<react who="相手" 反応="壁に背を貼り付け、口を両手で塞いで呼吸を殺す" 声=""/>',
      '<state who="主人公" からだ="膝に鈍痛・全身汗・呼吸を整え中" こころ="逃げ切れていない確信" 本能="次の経路を探す" 傷="左膝打撲(軽)/着地/未処置" 目的="音を立てずに出口を見つける"/>',
      '<state who="相手" からだ="呼吸を殺している・脚が震える" こころ="恐慌の一歩手前" 本能="動きたくない" 関係="主人公:命綱" 未解決="撒けたのかの不安"/>'
    ].join('\n'),

    'kaiwa': [
      '【書き方の見本（構造と密度と「長さ」の参考。内容はコピーせず、今の場面に合わせて作る。見本の雰囲気が今の物語のジャンルと違っても、ジャンルは今の物語に従う。長文モードでは、この見本くらいの厚みで一つの場面を層にして描く）】',
      '─見本（長文・会話劇：セリフが物語を運び、地の文は間と視線だけ。それでも関係が一段動くまで描く）─',
      '焚き火が爆ぜて、火の粉が三人の沈黙の真ん中に落ちた。',
      '<say who="相手A">……で、いつ言うつもりだったの</say>',
      '<say who="相手B">何の話</say>',
      '<say who="相手A">荷物。減ってる。あんたの分だけ、綺麗にね</say>',
      '相手Bの手が、薪をくべる途中で止まった。一瞬だけ。それから何事もなかったように炎の奥へ薪を押し込む。',
      '<say who="相手B">……明日の朝、言うつもりだった</say>',
      '<say who="相手A">出ていくって？</say>',
      '<say who="相手B">そう</say>',
      '炎の音だけが続いた。相手Aは笑った。怒っているときの笑い方だった。',
      '<say who="相手A">いいよ別に。最初からそういう約束だし。ただ、黙って消えるのだけは、なし。それだけは、なしだよ</say>',
      '語気の最後が揺れた。相手Bは炎から目を上げ、初めて主人公の方を見た。裁定を求める目ではなかった。ただ、聞いていてほしい目だった。',
      '<say who="相手B">……俺が居ると、あんたたちまで狙われる。それでも？</say>',
      '<say who="主人公">それを決めるのは、こっちだ</say>',
      '短い沈黙。相手Aが、握っていた小枝をようやく火に放った。',
      '<say who="相手A">……ほら。二対一</say>',
      '<say who="相手B">多数決かよ。……夜明けまでには決める。ちゃんと、言ってから決める</say>',
      'それは約束というより、降参に近い声だった。焚き火がもう一度爆ぜて、三人の影が同じ方向に揺れた。',
      '<react who="相手A" 反応="それ以上は追わず、毛布を相手Bの側へ一枚押しやる" 声="<say who=\'相手A\'>冷えるよ、今夜</say>"/>',
      '<state who="相手A" こころ="怒りの下の安堵" 関係="相手B:見捨てられない/主人公:同盟" 未解決="相手Bの事情の中身"/>',
      '<state who="相手B" からだ="毛布に手を伸ばしかけて止まる" こころ="負い目と居場所への未練" 本能="留まりたい" 関係="主人公:借りができた" 未解決="夜明けの決断"/>'
    ].join('\n')
  };
  function pickExamples(){
    try {
      if (lenKey()==='long' && EXAMPLES_LONG[toneKey()]) return EXAMPLES_LONG[toneKey()];
    } catch(e){}
    return EXAMPLES[toneKey()] || EXAMPLES['shizuka'];
  }

  /* ★B38（GPT #127-HQ ①②③ / #127-HU ④ / #127-IA）: どれも flag 既定 OFF（'1' のときだけ）。OFF のときモデルへ送る中身は従来と 1 バイトも変わらない。
     追加した storage アクセスは getItem だけ（書込 0）。全部止める: v292DfixB38Off='1'。
       a = v292DfixB38aOn: 主人公の主体性の 1 文（SAY/DO/STORY の入力説明の行の末尾／「続きを書く」・オート⏩では入力説明の位置）
                          ＋ 実際に使われている見本（静・標準/短の B、静・長文＝fix440 側）の主人公の入力外の行動・台詞を差し替え
       b = v292DfixB38bOn: 【守ること】に過去の引用の 1 文      c = v292DfixB38cOn: fix440 ②連続性（fix440 側）
       d = v292DfixB38dOn: 「拒まない」の直後に 1 文（元の文は消さない）
       e = v292DfixB38eOn: user 側 scene.location のキーを「物語開始時の場所・時刻（現在地・現在時刻を保証しない）」へ（S.turns が 1 件以上のとき。
                          S.scene.loc は書き換えない。送る直前の文字列で、該当がちょうど 1 か所のときだけ置き換える） */
  var B38_A = '主人公の知覚・身体反応は描写してよい。ただし、プレイヤーが指定していない新たな発話、重要な判断、推理の結論、主体的な目的変更は追加しない。発見は主人公の断定ではなく、観察できる事実として示す。';
  var B38_B = '過去の会話や記録を事実として引用するときは、与えられた文脈で確認できる内容に基づく。確認できない過去の発言やメモの具体的文言を、実在したものとして創作しない。';
  var B38_D = 'プレイヤーの行動は受け付け、結果は状況に従って描く。ただし、既に示された確定情報や否定と食い違う入力の前提を、根拠なく世界の事実へ上書きしない。人物の嘘・誤認・訂正や、新たな発見による事実の更新は許す。';
  var B38_E_KEY = '物語開始時の場所・時刻（現在地・現在時刻を保証しない）';
  var B38_E_MIN_TURNS = 1;   /* 最初の 1 ターン（S.turns が空）は開始地点＝現在地なので変えない */
  function b38On(k){ try { if (localStorage.getItem('v292DfixB38Off') === '1') return false; return localStorage.getItem('v292DfixB38' + k + 'On') === '1'; } catch(e){ return false; } }
  /* B38-a: 見本（静）B。元は「主人公は紙束を床に戻し、奥の廊下へ一歩踏み出した」＝入力に無い主人公の行動。
     NPC（相手）が動き、主人公は知覚と体の反応だけ、発見は観察できる事実（扉の開き）として示す版。行数・タグの種類は元と同じ。 */
  var B38_EXB_OLD = [
      '─見本B（静かな場面から一歩踏み込む）─',
      '主人公は紙束を床に戻し、奥の廊下へ一歩踏み出した。相手の手が、とっさに袖を掴む。指先が、かすかに震えていた。',
      '<say who="相手">……一人で行かないで</say>',
      '天井の隅で、何かが乾いた音を立てて動いた。',
      '<react who="主人公" 反応="足を止め、音のした方へ視線を上げる" 声=""/>',
      '<react who="相手" 反応="袖を掴む手に力がこもる" 声="<say who=\'相手\'>今の、聞こえた?</say>"/>',
      '<state who="主人公" からだ="足を止める・緊張" こころ="警戒と気遣い" 本能="相手を背に庇う"/>',
      '<state who="相手" からだ="主人公の袖を掴む" こころ="不安" 本能="離れたくない"/>'
    ].join('\n');
  var B38_EXB_NEW = [
      '─見本B（静かな場面から一歩踏み込む）─',
      '相手が紙束を床に戻し、奥の廊下へ一歩踏み出した。懐中電灯の輪の先で、閉まっていたはずの扉が指一本ぶん開いている。',
      '<say who="相手">……さっきまで、閉まってたよね</say>',
      '天井の隅で、何かが乾いた音を立てて動いた。主人公の首筋が、ひやりと粟立つ。',
      '<react who="主人公" 反応="首筋が粟立ち、息が浅くなる" 声=""/>',
      '<react who="相手" 反応="懐中電灯を握る手に力がこもる" 声="<say who=\'相手\'>今の、聞こえた?</say>"/>',
      '<state who="主人公" からだ="首筋が粟立つ・息が浅い" こころ="警戒" 本能="身を固くする"/>',
      '<state who="相手" からだ="懐中電灯を奥へ向けたまま" こころ="不安" 本能="引き返したい"/>'
    ].join('\n');
  function b38Ex(s){ try { if (!b38On('a') || typeof s !== 'string') return s; return s.split(B38_EXB_OLD).join(B38_EXB_NEW); } catch(e){ return s; } }
  /* B38-e: 送る直前の user 文字列だけを変える（S.scene.loc・保存・同一性の目印には触らない）。該当がちょうど 1 か所でなければ何もしない。 */
  var _b38e = { applied: 0, skipped: '' };
  /* ★NOW1（laneSCENE1・2026-11-11）: 現在地の欄（scene.location）は物語の最後まで開始地点のまま送られていた（laneFABLE1 #15）。
     場所の更新に使える確かなデータ（検証済み scene_move）は出力率が低く当てにできないので、B38-e と同じく「開始時の場所」と名札を付け替えるだけ。
     いまの場所は fix58 の nowScene（直前の本文の終わり）が持つ。B38 全体の停止鍵 v292DfixB38Off='1' もこれを止める。 */
  function now1Loc(){ try { if (localStorage.getItem('v292DfixB38Off') === '1') return false; return localStorage.getItem('v292DfixNOW1Off') !== '1'; } catch(e){ return false; } }
  function b38eUser(user){
    try {
      if (!(b38On('e') || now1Loc()) || typeof user !== 'string') return user;   /* ★NOW1: B38-e の置き換えを NOW1 でも行う（v292DfixNOW1Off='1' で従来＝B38-e の鍵のときだけ） */
      var S = getS(); if (!S || !Array.isArray(S.turns) || S.turns.length < B38_E_MIN_TURNS){ _b38e.skipped = 'first-turn'; return user; }
      var loc = S.scene && S.scene.loc; if (typeof loc !== 'string' || !loc){ _b38e.skipped = 'no-loc'; return user; }
      var v = JSON.stringify(loc), forms = ['"location": ' + v, '"location":' + v], i;
      for (i = 0; i < forms.length; i++){
        if (user.split(forms[i]).length === 2){ _b38e.applied++; _b38e.skipped = ''; return user.split(forms[i]).join(JSON.stringify(B38_E_KEY) + (i === 0 ? ': ' : ':') + v); }
      }
      _b38e.skipped = 'not-exactly-once'; return user;
    } catch(e){ return user; }
  }

  function buildSys(mode, text){
    var d = lvl('dramaLevel', 2);
    var dlg = lvl('dialogueLevel', 1);
    var t = String(text||'');
    var isCont = /続きを(?:自然に)?進めて/.test(t) || /^続きを書/.test(t);

    // v292Dfix194: プレイヤー入力の帰属を明示。SAY/DO は主人公の発話/行動であり、
    //   本文で他キャラに言わせ・させてはならない（話者の取り違えを根治）。
    var heroName = '';
    try{ var _S=getS(); heroName=(_S&&_S.cast&&_S.cast.hero&&_S.cast.hero.name)||''; }catch(e){}
    var m = String(mode||'').toUpperCase();
    var inText = t.slice(0,80);
    var hero = heroName ? ('〈'+heroName+'〉') : '主人公';
    /* ★GQ2（GAME QUALITY・名前の無い主人公。GPT #125-BI: 二人称「あなた」は REJECTED、三人称叙述を維持）:
       (a) DO 行の「主人公主人公が」二重を直す（名前なしのときは '主人公' を 1 回だけ）。
       (b) 名前が無いときだけ【守ること】に 1 行: 地の文で管理ラベル「主人公」を主語として書かず、日本語の主語省略で描く（三人称のまま）。タグの who="主人公" は従来どおり。
       名前がある物語の出力は byte 同一。kill: v292DfixGQ2Off='1'。 */
    var gq2 = false; try { gq2 = !heroName && localStorage.getItem('v292DfixGQ2Off') !== '1'; } catch(_g2){ gq2 = false; }
    var heroDo = gq2 ? '主人公' : ('主人公' + hero);
    var inputLine = '';
    if (m==='SAY' && inText){
      inputLine = '【プレイヤー入力＝主人公の発話】'+hero+'が「'+inText+'」と発話した。これは主人公の台詞。主人公が口にしたものとして本文に書き、絶対に他のキャラの発言・声にしない。';
    } else if (m==='DO' && inText){
      inputLine = '【プレイヤー入力＝主人公の行動】'+heroDo+'が「'+inText+'」という行動をとった。主人公の行動として本文に反映し、他キャラの行動にしない。';
    } else if (m==='STORY' && inText && !isCont){
      inputLine = '【プレイヤー入力＝場面の方向づけ】プレイヤーが「'+inText+'」と場面を方向づけた。その方向で場面を進める。';
    }
    if (inputLine && b38On('a')) inputLine += B38_A;   /* ★B38-a（既定 OFF） */
    try { var _ag1 = window.__v292DfixAGENCY1; if (inputLine && (m==='SAY' || m==='DO' || m==='STORY') && _ag1 && typeof _ag1.suffix === 'function'){ var _ag1s = _ag1.suffix(m, inputLine); if (typeof _ag1s === 'string' && _ag1s && inputLine.indexOf(_ag1s) < 0) inputLine += _ag1s; } } catch(_ag1e){}   /* ★AGENCY1（GPT #127-RS ②・既定は影＝足さない）: SAY/DO の入力説明の行の末尾に「入力されていない主人公の意図・発話内容を確定しない」1 文。STORY の方向づけの行には AGENCY1b の別の 1 文（続き・オートは下の blocks 側）。判断は v292DfixAGENCY1-player-intent.js（無ければ何もしない） */

    var dramaLine = pick(d,
      '今回の進行＝弱め：新しい要素は1つだけ、控えめに小さく。一気に飛ばさず半歩〜一歩進める。',
      '今回の進行＝標準：新しい要素を1つ持ち込み、状況を一段階はっきり進める。',
      '今回の進行＝強め：新しい要素を2つ以上持ち込み、複数の展開を一気に動かして大胆に転がす。');
    var dlgLine = pick(dlg + 1, /* v292Dfix380: off-by-one fix. dialogueLevel is 0/1/2 (fix113 UI) but pick() expects 1-3 -> UI "hyoujun" was sent as hikaeme for a month */
      'セリフ＝控えめ：会話は最小限、地の文中心。',
      'セリフ＝標準：要所でキャラを喋らせる。',
      'セリフ＝濃いめ：キャラ同士の掛け合いを増やし、会話で関係や次の行動を見せる。');
    var contLine = isCont
      ? '（プレイヤーは「続きを書く」を押した。あなたが物語を一歩進める番。受け身で待たず、上の進行レベルに従って能動的に動かす。グロや痛みの強度を上げるだけ＝"縦"は前進ではない。新しい要素＝"横"で世界を広げる。）'
      : '';
    _p7cur = { type: m, text: t };   /* ★PLACE1 r7 */
    _npg = npres192();               /* ★NPRES: OFF なら null */
    var st = stateBlock();
    var seed = seedBlock();          /* v292Dfix223a */
    var spice = spiceLine(isCont);   /* v292Dfix223c */
    var agenda = agendaBlock();      /* v292Dfix254 */
    _npg = null;                     /* ★NPRES */
    var suspense = '';               /* v292Dfix287 */
    try { if (toneKey() === 'suspense' && localStorage.getItem('v292SuspenseOff') !== '1') suspense = SUSPENSE_BLOCK; } catch(e){}
    var reform293 = '';              /* v292Dfix293: 自己模倣カット(劣化スパイラル予防) */
    try {
      if (localStorage.getItem('v292SelfMimicOff') !== '1' && window.__v292Health && typeof window.__v292Health.scoreText === 'function'){
        var _S293 = getS();
        if (_S293 && Array.isArray(_S293.turns) && _S293.turns.length){
          var _pt293 = _S293.turns[_S293.turns.length - 1] || {};
          var _pn293 = (_pt293.narrative || (_pt293.plan && _pt293.plan.narrative) || []);
          if (Array.isArray(_pn293)) _pn293 = _pn293.join('\n');
          var _sc293 = window.__v292Health.scoreText(_pn293);
          if (_sc293.level === 'danger' || _sc293.level === 'warn'){
            reform293 = '【文体の立て直し（最優先）】直前のあなたの出力は文体が硬くなりかけている（句読点が少ない／状態や数値を機械的に実況する調子／同じ語の繰り返し）。今回は必ず、句読点を適切に打った自然な小説の地の文に戻す。状態や数値を羅列せず、情景・身体の感覚・感情を通して描く。直前の硬い言い回しや無機質な調子を真似しない。';
          }
        }
      }
    } catch(e){}

    var blocks = [
      '＜あなたの役割＞',
      /* v292Dfix236: ジャンル固定の撤廃(おしん要望)。ジャンルはシーン設定とプレイヤーの入力が決める。
         エンジンが守るのは整合だけ=「破綻しない自由さ」。 */
      'あなたは一人称視点の物語TRPGの語り手です。ジャンルは固定されていない。シーン設定の雰囲気と、プレイヤーの入力が向かう方向(ホラー・日常・冒険・恋愛・コメディ、その混在)に寄り添って描く。プレイヤーの行動や入力を「物語の種」として受け取り、それを膨らませて場面を一つ前へ進めます。プレイヤーは善にも悪にもなれます。物語を裁かず、世界を生きたものとして描いてください。',
      'プレイヤーの種が今の場面の現実と食い違っても拒まない。世界の方が動いた・変わったものとして受け入れ、これまでの物語と矛盾なく繋がる理屈を見つけて描く。自由は受け入れる、整合はあなたが守る。'
    ];
    if (b38On('d')) blocks.push(B38_D);   /* ★B38-d（既定 OFF）: 上の文の補足。上の文は消さない */
    if (inputLine){ blocks.push(''); blocks.push(inputLine); }
    else if (isCont && b38On('a')){ blocks.push(''); blocks.push(B38_A); }   /* ★B38-a（既定 OFF）: 「続きを書く」とオート⏩（入力説明の行が無い経路） */
    try { var _ag1c = window.__v292DfixAGENCY1; if (isCont && !inputLine && _ag1c && typeof _ag1c.contSentence === 'function'){ var _ag1cs = _ag1c.contSentence(m); if (typeof _ag1cs === 'string' && _ag1cs){ blocks.push(''); blocks.push(_ag1cs); } } } catch(_ag1ce){}   /* ★AGENCY1b（Owner 案 A）: 「続きを書く」・オート⏩は入力説明の行が無いので 1 ブロックとして置く（見出しなし＝fix459 では head に残る）。既定は影＝足さない */
    blocks = blocks.concat([
      '',
      '【良い1ターンの形】',
      '1. 直前の場面（場所・各キャラの状態・感情・位置）を引き継いで書き出す。前の文をそのまま繰り返さない。',
      '2. 新しい要素を持ち込んで状況を前へ動かす（出来事・発見・移動・人物の行動・関係の変化など）。同じ場面の描き直しで終えない。',
      '   ' + dramaLine,
      '3. 五感のある地の文で描く。視覚以外（音・匂い・触感・体感）を毎ターン最低1つ。痛みや恐怖は、まず体が反応してから言葉になる。型に嵌めず、その人物・その状況に固有の反応を書く。',
      '4. その場にいるキャラは生きている。目的・感情・関係に沿って自分から喋り、時に互いに衝突・協力する。キャラの本音・打ち明け・関係の動き・情報の開示は、地の文で説明するより、キャラ自身のセリフで語らせることを優先する（地の文は情景・動作・間に徹し、心理と物語の前進はセリフに乗せる）。主人公しかいない場面では、独白・つぶやき・心の声で内面を見せてよい。' + dlgLine, /* v292Dfix259b: おしん好み=セリフ口調優先 */
      (lenKey()==='long'
        ? '本文は地の文と「」セリフで、10〜16文。一つの場面を急がず、情景→身体感覚→感情→行動の順に層を重ねて厚く描く。段落を分けてよい。ただし同じ内容の言い換え・繰り返しで水増ししない。' /* v292Dfix224: 実測(13-15文で自走停止・指示で動かず)に合わせ目標をモデルの得意域へ。守れない指示は他の指示の威信も下げる */
        : lenKey()==='short'
          ? '本文は地の文と「」セリフで、3〜6文程度に絞って書き切る。'
          : '本文は地の文と「」セリフで、5〜10文程度を目安に書き切る。') + contLine
    ]);
    /* ★3C-2 / fix192 optional memory canary block（hard cap 300）— hook 1 点だけ。
       fix796 から memoryText / guardText の 2 文字列を **READ-ONLY** で受け取り、
       current state の直前 / 直後へ条件挿入する。Retrieve・score・entity 解決・
       300 字化は 1 行もここに無い（すべて fix796 側）。
       未ロード / OFF / 非 canary story / 例外 / memory 0 件 → 両方 '' ＝ この関数の
       出力は 1 バイトも変わらない。**guard だけを単独で出すことは無い**。
       write-free 維持: 追加した localStorage アクセスは getItem 1 本のみ。 */
    /* ★fix932（MEMORY_CANARY_GATE_PRESERVE・kill: v292Dfix932Off='1'）: fix930 c1 で st が実 store を読むようになり、
       実 store が空で shadow だけに行がある turn では st='' となって、下の Memory canary block ごと飛んでいた（ac27 との差、
       実測 rig/f928reg ME6_S / ME5_C1_ROSTER）。canary の呼び出し可否だけは ac27 と同じ判定（shadow を読む stateBlock）で決め、
       状態行そのもの（st）は c1 のまま（shadow の行は出さない）。930Off のときは st 自体が旧判定なので何も変わらない。 */
    /* fix932b: 案 a（shadow を読む旧判定）は b1-H で shadow 自体が空になる turn を救えなかった（rig/f932reg ME5_C1_ROSTER）。
       canary の呼び出しを st から切り離す（Memory の出す／出さないは fix796 側の判定だけに任せる）。 */
    var _gate932 = st;
    try { if (!_gate932 && localStorage.getItem('v292Dfix932Off') !== '1' && !off930()) _gate932 = true; } catch(_e932){}
    if (_gate932){
      var _mem3c2 = '', _grd3c2 = '';
      try {
        /* ■fix903（ME-1 Story isolation FAIL の修正・kill: v292Dfix903Off='1'）
           実測（rig/me1 iso1/iso2）: 送信前に別タブで B を開いていると、A の document なのに
           chr6_active_slot=B を読み、B の記憶が A の prompt に入った（A の記憶は消えた）。
           C4（fix902）と同じ原則: document story key → URL の story → chr6_active_slot（両方無い時だけ）。 */
        var _sid3c2 = null;
        try {
          if (localStorage.getItem('v292Dfix903Off') !== '1'){
            var _dk903 = window.__chronicleDocumentStoryKey;
            if (typeof _dk903 === 'string' && _dk903) _sid3c2 = JSON.stringify(_dk903 === 'chr6' ? 'default' : _dk903.replace(/^chr6_slot_/, ''));
            if (!_sid3c2){ var _u903 = (location.search.match(/[?&]story=([A-Za-z0-9_-]{1,80})/) || [])[1]; if (_u903) _sid3c2 = JSON.stringify(_u903); }
          }
        } catch(_e903){ _sid3c2 = null; }
        if (!_sid3c2) _sid3c2 = localStorage.getItem('chr6_active_slot');
        var _S3c2 = getS();
        var _ct3c2 = (_S3c2 && Array.isArray(_S3c2.turns)) ? _S3c2.turns.length : null;
        var _b3c2 = (window.__v292Dfix796 && typeof window.__v292Dfix796.canaryBlocks === 'function')
          ? window.__v292Dfix796.canaryBlocks({
              sid: _sid3c2, mode: m, text: t, currentTurn: _ct3c2,
              /* ★HON1（既定 OFF・v292Dfix796HonOn='1' のときだけ足す）: 敬称つき呼び名の「1 人に決まるか」の確認用。鍵には使わない。 */
              aliasGuard: (function(){ try { if (localStorage.getItem('v292Dfix796HonOn') !== '1') return undefined;
                  var c = _S3c2 && _S3c2.cast, o = { hero: (c && c.hero && c.hero.name) ? String(c.hero.name) : '', names: [] }, a = (c && c.npcs) || [], i;
                  for (i = 0; i < a.length; i++) if (a[i] && a[i].name) o.names.push(String(a[i].name));
                  return o; } catch(_hg){ return undefined; } })(),
              prevTurn: (_ct3c2 && _ct3c2 > 0) ? _S3c2.turns[_ct3c2 - 1] : null,
              /* ★rer1 (RETRIEVE_ENTITY_RESOLUTION_V1 / H1): story cast の **純射影**だけを渡す。
                 判断ロジック・Memory ロジックはここに置かない（identity map の供給のみ）。
                 hero は含めない（Owner の入力にほぼ毎ターン出るため query が hero に支配される）。
                 roster307 handle / chr6_char_states / presence / candidate も含めない。
                 null のときは fix796 が従来経路（memoryV1 由来のみ）で動く。 */
              knownEntities: (function(){ try {
                  var c = _S3c2 && _S3c2.cast, out = [], a = (c && c.npcs) || [], i, n;
                  for (i = 0; i < a.length; i++){ n = a[i];
                    if (n && n.id && n.name) out.push({ entityId: 'char:' + n.id, name: String(n.name) }); }
                  /* ★fix908（ME-5 C-c'）: current story の roster entity（と一意な末尾一致の別名）を read-only で追加。
                     cast に同じ名前があれば cast を優先（追加しない）。kill: v292Dfix908Off='1'。 */
                  try {
                    var _m670 = window.__v292Dfix670, _ro = (_m670 && typeof _m670.rosterEntitiesForRetrieve === 'function') ? _m670.rosterEntitiesForRetrieve() : null;
                    if (_ro && _ro.length){ var _hv = {}; for (i = 0; i < out.length; i++) _hv[out[i].name] = 1;
                      for (i = 0; i < _ro.length; i++){ if (_ro[i] && _ro[i].entityId && _ro[i].name && !_hv[_ro[i].name]) { out.push({ entityId: String(_ro[i].entityId), name: String(_ro[i].name) }); _hv[_ro[i].name] = 1; } } }
                  } catch(_e908){}
                  return out.length ? out : null;
                } catch(_e){ return null; } })() })
          : null;
        if (_b3c2 && typeof _b3c2.memoryText === 'string' && typeof _b3c2.guardText === 'string'
            && _b3c2.memoryText && _b3c2.guardText){
          _mem3c2 = _b3c2.memoryText; _grd3c2 = _b3c2.guardText;
        }
      } catch(_e3c2){ _mem3c2 = ''; _grd3c2 = ''; }
      if (_mem3c2){ blocks.push(''); blocks.push(_mem3c2); }
      if (st){ blocks.push(''); blocks.push(st); } /* fix932: st が空（c1 で実 store 空）のときは状態行を出さない */
      if (_grd3c2){ blocks.push(''); blocks.push(_grd3c2); }
    }
    if (seed){ blocks.push(''); blocks.push(seed); }     /* v292Dfix223a */
    if (spice){ blocks.push(''); blocks.push(spice); }   /* v292Dfix223c */
    if (agenda){ blocks.push(''); blocks.push(agenda); } /* v292Dfix254 */
    if (suspense){ blocks.push(''); blocks.push(suspense); } /* v292Dfix287 */
    if (reform293){ blocks.push(''); blocks.push(reform293); } /* v292Dfix293: 直前が劣化した時だけ文体立て直しを最優先注入 */
    blocks = blocks.concat([
      '',
      '【出力の形式（これだけは形式として守る）】',
      '本文を書き切ったあと、登場した各キャラについて次の2種のタグを本文の後ろに置く（本文より前や本文の途中に置かない）：',
      '<react who="名前" 反応="身体反応＋感情を1文で短く" 声="口から漏れた【短い】反応の声だけ＝息・相槌・短い一言（例:「……うん」「っ」）。無ければ空。長い発言・打ち明け話・説明はここに入れず、必ず本文の<say>に書く"/>', /* v292Dfix259: react声に長台詞を入れると会話ログに出るが本文(展開)に出ず不一致になる実測→声は短い反応専用に */
      /* ★R118F/D1(v292Dfix77XClear): 明示的な傷の解除属性。この行が allowed field list そのものなので、
         ここに置かないとモデルは属性を出力候補にできない（実測: R118F_D1_DELIVERY_TRACE_LIVE）。
         既定OFF。OFF時は連結が空文字＝この行も sys も1バイトも変わらない。 */
      /* ★R118F-G/G4(RULING R118F — FIX190 PROMPT OWNERSHIP): engineMode1 では fix192 が唯一の
         state-prompt owner。永続fieldの記法は fix190 の canonical contract を参照する。
         canonical が無い場合は現行と byte-equivalent な legacy 文言へ fallback し、契約を消さない。
         canonical 値は現行リテラルと完全一致させてあるので sys は1バイトも変わらない。 */
      '<state who="名前" からだ="今この瞬間の身体" こころ="今の感情" 本能="体が今したいこと" 目的="今この場面で本人が望む小さなこと" 傷="'
        + (function(){ try { var c = window.__v292Dfix190Contract;
            return (c && localStorage.getItem('v292Dfix190Det') === '1' && c.kizuFieldShort)
              ? c.kizuFieldShort : '負傷した瞬間だけ記入・治るまで保持'; }
          catch(e){ return '負傷した瞬間だけ記入・治るまで保持'; } })()
        + '"'
        + (function(){ try { return localStorage.getItem('v292Dfix77XClear') === '1'
            ? ' 傷解消="この傷が完全に解消した時だけ、部位名だけを書く（例: 右腕）"' : ''; } catch(e){ return ''; } })()
        + ' 関係="主人公や他者への今の関係" 未解決="抱えた感情の負債"/>',
      '・登場キャラが声に出すセリフは【必ず】<say who="名前">…</say> で囲む（who は実際に喋った本人の名前）。地の文に裸の「」だけのセリフを置かず、誰の声か必ず明示する。主人公が話しかけたら、相手のキャラはその場で <say who="名前"> で返事する。同じセリフを地の文の「」とsayタグとで二重に書かない（各セリフは本文中で一度だけ、sayタグで書く）。感情が爆発する叫び・呼びかけ（例:「娘っ！！」）も例外なく<say>タグで書き、地の文に直接書かない。',
      '・名前の無い存在（妖怪・怪異・敵・謎の声など）が喋った時も同じ。地の文に埋め込まず、本文で使っている呼び名で <say who="妖怪">お前も同族だ</say> のように必ずタグで囲む。文の途中のセリフ（〜と告げた、〜と言い残した等）もタグにする。逆に、セリフでない「」（回想・呼び名・看板の文字・比喩の引用）はタグで囲まない。',
      /* ★R118F/D1 STEP3(RULING118F-D1-CONTRACT-COMPLIANCE): canonical contrastive block を1個だけ。
         when と shape を同時に示す。positive example だけを足すと、仮定文でも正しい形の
         誤CLEARを出すようになり危険（N3実測）。追加はこの1ブロックのみ・以降prompt tuning禁止。
         OFF 時は連結が空文字＝この行も sys も1バイトも変わらない（空要素をjoinに混ぜない）。 */
      (function(){ try { var c = window.__v292Dfix190Contract;
          return (c && localStorage.getItem('v292Dfix190Det') === '1' && c.retentionRuleShort)
            ? c.retentionRuleShort : '・傷/関係/未解決は中身がある時だけ書く（空なら省く）。一度書いた傷は治療されるまで毎ターン保持する。'; }
        catch(e){ return '・傷/関係/未解決は中身がある時だけ書く（空なら省く）。一度書いた傷は治療されるまで毎ターン保持する。'; } })()
        + (function(){ try { return localStorage.getItem('v292Dfix77XClear') === '1' ? (
            '\n【傷解消の使い分け（この2例だけ）】'
          + '\n・実際に解消した時: 右腕の断裂が完全に治り、今その傷が存在しない → 傷解消="右腕"（部位名だけ）'
          + '\n・出さない時: 「治れば」「治ったように見える」「まだ治っていない」「一部改善した」 → 傷解消は書かない'
          ) : ''; } catch(e){ return ''; } })(),
      '・「からだ」は今この瞬間の様子（毎ターン変わる）、傷/関係/未解決は消えない記録。混同しない。',
      '',
      /* v292Dfix227: 旧fix105/104ブロックの吸収+レース根治。この2行は内容として有効であると同時に、
         旧append系wrap(fix105 MARK=【展開を前に進める/fix104系 MARK=【セリフと物音の区別)のidempotentチェックに
         一致させて二重付与を恒久停止する(ロード順レースでsysが~970字ぶれていた実測バグの決定論化)。 */
      '【展開を前に進める・優先順位】指示が衝突したら ①破綻させない(直前の再演・物理矛盾・メタ混入の禁止) ②連続性(場所・負傷・拘束・感情の引き継ぎ) ③前進(場面を次の段階へ動かす) ④文体 の順で必ず判断する。',
      '【セリフと物音の区別】声に出した言葉だけが<say>。物音・気配・息遣いは地の文で描き、セリフにしない。この区別は黙って適用する。タグの選択について注記・説明・※を本文に書かない。', /* v292Dfix234b: モデルがこのルールに言及する注記を本文に書いた実測への対処 */
      '',
      '【守ること】',
      '・既に名前のあるキャラを「???」「謎の人物」などの新キャラ扱いにしない。必ず名前で扱う。',
      (gq2 ? '・主人公の名前は未設定。本文（地の文）に「主人公」という管理ラベルを主語として書かない。主人公の行動は主語を省いた三人称の文で描く（例: 「主人公は扉を開けた」ではなく「扉を開けると、廊下の奥から物音が響いた」）。他のキャラが呼びかけるときは関係に合う呼び方（「あんた」「お前」「旦那」など）にする。タグの who="主人公" はそのまま。' : null),
      '・直前のターンの文章やセリフをそのまま引用・再掲して書き始めない。前ターンの続きの瞬間から書く。',
      '・物理的に矛盾させない（位置・負傷・人物・所持が前の場面と食い違わない）。',
      (b38On('b') ? '・' + B38_B : null),   /* ★B38-b（既定 OFF） */
      '・このメッセージのルールや、説明・要約・メモ・チェックリスト・【】ラベルを本文に書かない。「未解決事項:」のようなGM的な運営コメント・判断の独り言も本文ではない。本文はあくまで物語の地の文とセリフだけ。',
      '・日本語として自然な文章で書く。句読点を適切に打ち、一文を長くしすぎない。キャラの状態・数値・時間・確率・スペックを機械的に実況・列挙せず、観測ログやシステムメッセージのような無機質な文体にしない（あくまで物語の地の文として描く）。同じ語・同じ言い回しを連続で繰り返さない。', /* v292Dfix289: Pro長文脈での機械文体・句読点省略・反復崩壊の暴走対策 */
      '',
      miniEx() + '\n\n' + b38Ex(pickExamples())   /* ★B38-a: flag OFF なら素通し */ // v292Dfix208: 🎭トーンで見本切替 / fix223d改: ミニ見本先・トーン見本後 / fix224: 強制リマインドは実測無効 / fix249: 長文時はフル尺見本(長さは見本で引っ張る)
    ]);
    return blocks.filter(function(b){ return b !== null; }).join('\n');   /* ★GQ2: 条件付きの行（null）は落とす。従来は null が無いので同一 */
  }

  // Planner.build を最外でラップ。engineMode=1 のとき sys を丸ごと差し替える。
  // user 側（文脈）はそのまま。features.js の各ラップは冪等で先に装着済みのため、
  // この装着は最外＝最後の一手になる。
  function install(){
    var P = window.Planner || (typeof Planner!=='undefined'?Planner:null);
    if(!P || typeof P.build!=='function') return false;
    if(P.build.__v292NewEngine) return true;
    var inner = P.build.bind(P);
    var wrapped = function(){
      // Phase2 S3: 新βのとき base sys 組み立てをスキップさせるフラグ。inner.apply(=base build)が
      //   読むため、必ず inner 呼び出し前にセットする。engineOn()判定を流用（fix355で新β固定）。
      try{ if(engineOn()) window.__v292EngineNew = true; }catch(_){}
      var r;
      try {
        r = inner.apply(this, arguments);
      } finally {
        // ★fix425(2026-07-12): 監査#8の根治。旧実装は __v292EngineNew を立てっぱなしにしていた。
        //   index.html の base sys は「このフラグが真なら sys を組み立てずに '' を返す」ので、
        //   万一このラップが失われた状態で base build が直接呼ばれると【sysが空のまま】APIへ行く。
        //   フラグを「inner(=base build)を呼ぶこの一回だけ」に限定する(per-callハンドシェイク)。
        //   → ラップが生きている時だけスキップが起き、失われたら自動的に base sys へ安全側フォールバック。
        //   OFF: v292Dfix425Off='1' で従来動作(立てっぱなし)。
        try{
          var _off425 = false;
          try { _off425 = (localStorage.getItem('v292Dfix425Off') === '1'); } catch(_e){}
          if (!_off425) window.__v292EngineNew = false;
        }catch(_){}
      }
      try{
        if(engineOn() && r && typeof r.sys==='string'){
          var mode = (arguments.length>0 && arguments[0]!=null) ? String(arguments[0]) : '';
          var text = (arguments.length>1 && arguments[1]!=null) ? String(arguments[1]) : '';
          r.sys = buildSys(mode, text);
          if (typeof r.user === 'string') r.user = b38eUser(r.user);   /* ★B38-e（既定 OFF） */
        }
      }catch(e){ try{ console.warn(TAG,'build err:', e&&e.message); }catch(_){} }
      return r;
    };
    wrapped.__v292NewEngine = true;
    P.build = wrapped;
    // 再構築直後の送信にも既存の必須欄を反映する。未読込時は従来の起動順に任せる。
    try { var keeper = window.__f379x; if (keeper && typeof keeper.ensure === 'function') keeper.ensure(); } catch (_) {}
    // 記憶欄の既存処理も、次の定期確認を待たずに元の位置に戻す。
    try { var memory = window.__v292Dfix314api; if (memory && typeof memory.ensure === 'function') memory.ensure(); } catch (_) {}
    try{ console.log(TAG, 'wrap installed'); }catch(_){}
    return true;
  }
  (function wait(){ if(install()) return; setTimeout(wait, 300); })();
  // features.js が後から別ラップを被せてもこの差し替えが効くよう、保険で再装着確認。
  setInterval(function(){
    try{
      var P = window.Planner;
      if(P && typeof P.build==='function' && !P.build.__v292NewEngine) install();
    }catch(e){}
  }, 2000);

  // topbar に ⚙エンジン[従来/新β] を注入（既定=従来）。
  function injectToggle(){
    try{
      var tb = document.getElementById('topbar');
      if(!tb){ setTimeout(injectToggle, 500); return; }
      if(document.getElementById('v292-engine-sel')) return;
      var span = document.createElement('span');
      span.style.cssText = 'margin-left:8px;font-size:12px;display:inline-flex;align-items:center;gap:4px;';
      span.innerHTML = '⚙エンジン<select id="v292-engine-sel" style="font-size:12px;"><option value="0">従来</option><option value="1">新β</option></select>';
      tb.appendChild(span);
      var sel = span.querySelector('#v292-engine-sel');
      sel.value = engineOn() ? '1' : '0';
      sel.addEventListener('change', function(){ setEngine(sel.value); });
      // v292Dfix211: 📏長さセレクタ（既存v100_outputLenのトップバー昇格。max_tokensも連動）
      if(!document.getElementById('v292-len-sel')){
        var span3 = document.createElement('span');
        span3.style.cssText = 'margin-left:8px;font-size:12px;display:inline-flex;align-items:center;gap:4px;';
        span3.innerHTML = '📏長さ<select id="v292-len-sel" style="font-size:12px;"><option value="short">短</option><option value="standard">標準</option><option value="long">長文</option></select>';
        tb.appendChild(span3);
        var lsel = span3.querySelector('#v292-len-sel');
        lsel.value = lenKey();
        lsel.addEventListener('change', function(){ setLen(lsel.value); });
      }
      // v292Dfix208: 🎭トーンセレクタ（新βの見本registerを切替。従来エンジンには影響しない）
      if(!document.getElementById('v292-tone-sel')){
        var span2 = document.createElement('span');
        span2.style.cssText = 'margin-left:8px;font-size:12px;display:inline-flex;align-items:center;gap:4px;';
        span2.innerHTML = '🎭トーン<select id="v292-tone-sel" style="font-size:12px;"><option value="shizuka">静</option><option value="dou">動</option><option value="koi">濃</option><option value="kaiwa">会話劇</option><option value="suspense">緊迫</option></select>'; /* v292Dfix287: サスペンス追加 */
        tb.appendChild(span2);
        var tsel = span2.querySelector('#v292-tone-sel');
        tsel.value = toneKey();
        tsel.addEventListener('change', function(){ setTone(tsel.value); });
      }
      try{ console.log(TAG, 'toggle injected'); }catch(_){}
    }catch(e){ setTimeout(injectToggle, 500); }
  }
  injectToggle();

  window.__v292NewEngine = { b38eStatus: function(){ return { applied: _b38e.applied, skipped: _b38e.skipped }; }, b38eUser: b38eUser, buildSys: buildSys, engineOn: engineOn, setEngine: setEngine, stateBlock: stateBlock, toneKey: toneKey, setTone: setTone, lenKey: lenKey, setLen: setLen, agendaBlock: agendaBlock, agendaPressures: agendaPressures /* v292Dfix254 */ };
  try{ console.log(TAG, 'loaded'); }catch(_){}
})();
