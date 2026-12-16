// =====================================================================
// Chronicle TRPG - v292Dfix377: 声の錨と永続カルテ（案C: 完全自動・UIなし）
// 設計: 設計_2026-07-04_fix377_声の錨と永続カルテ.md（おしん承認 2026-07-04）
// ---------------------------------------------------------------------
// 真因: 女性キャラの一人称「俺」（セイラ・ミア）。fix366の性別注入だけでは
//       「性別→話し方」の変換がモデル任せで構造的に漏れる。一度「俺」が
//       本文に出ると履歴の自己強化で以降のターンが真似る。
// 三段構成（1ファイル・完全自動・UIなし。設定の口調欄だけ上級者の逃げ道）:
//  A) 声の錨: S.cast[].voice フィールド（追記のみ・後方互換）。
//     - 自動学習: 本人の過去セリフ(_convSays)から一人称実績を集計し、
//       性別と矛盾しない多数派(2回以上)を voice={fp,auto:1} として一度だけ保存
//       （錨＝揺れの起点を断つ。以後は不触で安定）。
//     - 人間入力が常に勝つ: 設定の口調欄(任意・1行)に入力があれば自動学習は不触。
//     - 注入: Planner.build直ラップ(fix366/363と同パターン・マーカー【口調】冪等)。
//       実例1行（本人の過去セリフの断片）を含める＝指示より実例が声を安定させる。
//  B) 永続カルテ+別名吸収: 新キーは作らず fix277準登録カルテ(ali[])を自動充填。
//     - 保守的包含ルール(fix358流): 未登録Yが「修飾語+X」(Y.endsWith(X)・X長2+)
//       なら Y を X の別名として __v292QuasiPack.addAlias で吸収。
//     - 登録キャラの短縮呼び(fix145流・完全包含)も登録名へ吸収。
//     - 既存の名寄せ(fix277b)・カード統合・状態マージ・表示ガード(fix145/358)が
//       そのまま効く＝アイコン増殖も収束（三重の安全網は不触）。
//  C) 属性自動推定+場面限定注入（未登録キャラ）:
//     - 手がかり: 呼称トークン(少女/青年…) > worldinfo desc(彼女/彼…) > 一人称実績。
//     - 確信度が足りなければ注入しない（誤爆より無言が安全）。
//     - 注入は「直近2ターンの地の文に名前が出た」キャラに限定（プロンプト肥大防止）。
//     - S.cast(人間入力)に同名がいればカルテは注入しない。
// ---------------------------------------------------------------------
// 既定: ON（fix377b 2026-07-04 おしん承認「問題ないからオンにして」で既定化。
//        旧プレビューflag v292Dfix377 は不要になった=残っていても無視・無害）。
// OFF: v292Dfix377Off='1'（全体）/ v292Dfix377COff='1'（C=推定注入のみ切る）
//      ※一度ONでsysに乗った後のOFFはリロード後に有効（fix363と同じ返却オブジェクト共有仕様）
// ロールバック: OFFスイッチ + S.cast[].voice(autoのみ)残置は無害 + fix277 aliは消しても無傷
// 検証: window.__v292Dfix377x.block() で送信なしに注入ブロックを確認可能（無料・安全）
// =====================================================================
(function(){
  'use strict';
  if (window.__f377done) return; window.__f377done = 1; // fix274教訓: 非__v292名
  var TAG = '[v292Dfix377:voice-anchor]';

  function offAll(){ try { return localStorage.getItem('v292Dfix377Off') === '1'; } catch(e){ return false; } }
  function on(){ return !offAll(); } // fix377b: 既定ON（旧プレビューflagは廃止・無視）
  function cOff(){ try { return localStorage.getItem('v292Dfix377COff') === '1'; } catch(e){ return false; } }
  function getS(){ try { return window.S || (0,eval)('typeof S!=="undefined" ? S : null'); } catch(e){ return null; } }

  // ---------- 一人称語彙と性別整合 ----------
  var FP_ALL = ['わたくし','あたし','アタシ','わたし','私','俺','オレ','おれ','僕','ボク','ぼく','ウチ','ワシ'];
  // 部分一致の誤カウント対策(「渡した」「倒れ」等): 直後が助詞/句読点/「たち・達」のみ数える
  /* ★LP1e（水守町 T92・kill v292DfixLP1eOff）: ひらがなの「わし」も一人称として数える（本人が使った表記のまま覚える）。
     「こわしは」のように前が助詞でないひらがなのときは数えない。 */
  var FP_RE = /(わたくし|あたし|アタシ|わたし|私|俺|オレ|おれ|僕|ボク|ぼく|ウチ|ワシ|わし)(?:たち|達)?(?=[はがもをにでとのだねよさ、。．！？!?…\s」』]|$)/g;
  function lp1eSkip(fp, tx, at){ if (fp !== 'わし') return false; try { if (localStorage.getItem('v292DfixLP1eOff') === '1') return true; } catch(e){ return true; } var pv = at > 0 ? tx.charAt(at - 1) : ''; return !!pv && /[ぁ-ゖ]/.test(pv) && !/[はがをにでともへやのねよさかし]/.test(pv); }
  var FP_MALE_ONLY = {'俺':1,'オレ':1,'おれ':1,'僕':1,'ボク':1,'ぼく':1,'ワシ':1};
  var FP_FEMALE_ONLY = {'あたし':1,'アタシ':1,'ウチ':1};
  function normGender(g){
    g = String(g || '');
    if (!g) return '';
    if (/女|female|girl|woman/i.test(g)) return '女性';
    if (/男|male|boy|man/i.test(g)) return '男性';
    return '';
  }
  function fpValidFor(fp, gender){
    if (gender === '女性' && FP_MALE_ONLY[fp]) return false;
    if (gender === '男性' && FP_FEMALE_ONLY[fp]) return false;
    return true;
  }

  // ---------- セリフ横断（別名は正名へ名寄せしてから照合） ----------
  function eachSay(cb){
    var S = getS(); if (!S || !Array.isArray(S.turns)) return;
    var fixA = window.__v292AliasFix || function(n){ return n; };
    for (var ti = 0; ti < S.turns.length; ti++){
      var t = S.turns[ti]; if (!t) continue;
      var cs = t._convSays || t.convSays; if (!Array.isArray(cs)) continue;
      for (var j = 0; j < cs.length; j++){
        var e = cs[j]; if (!e) continue;
        var w = e.who || e.name, tx = e.text || e.say || '';
        if (!w || !tx) continue;
        try { if (cb(String(fixA(String(w))), String(tx), ti) === false) return; } catch(e2){}
      }
    }
  }
  // VOICEQUOTE1: 引用の中の自称は本人の声と区別できないので、発言ごと見送る。
  function quoteGuard(){ try { return localStorage.getItem('v292DfixVoiceQuote1Off') !== '1'; } catch(e){ return false; } }
  function plainSay(tx){
    var s=tx.trim();
    if (/^「[^「」]+」$/.test(s)) s=s.slice(1,-1).trim();
    return /[「」『』“”‘’"〝〟｢｣＂＇'«»‹›]/.test(s) ? '' : s;
  }
  function fpCounts(name){
    var guard=quoteGuard();
    var counts = {};
    eachSay(function(w, tx){
      if (w !== name) return;
      if (guard){ tx=plainSay(tx); if (!tx) return; }
      var m; FP_RE.lastIndex = 0;
      while ((m = FP_RE.exec(tx))){ if (lp1eSkip(m[1], tx, m.index)) continue; counts[m[1]] = (counts[m[1]] || 0) + 1; }
    });
    return counts;
  }
  function learnFp(name, gender){
    var c = fpCounts(name), best = '', bn = 0;
    for (var fp in c){
      if (!Object.prototype.hasOwnProperty.call(c, fp)) continue;
      if (!fpValidFor(fp, gender)) continue;
      if (c[fp] > bn){ bn = c[fp]; best = fp; }
    }
    return (bn >= 2) ? { fp: best, n: bn } : null;
  }
  // 実例1行: 本人の過去セリフから fp を含む短い断片（指示より実例が声を安定させる）
  /* ★VOICEEX1（試作・v3・kill v292DfixVOICEEX1Off）: 口調の見本の台詞が、物語の後で古くなる状態の申告（教わる前の「一度も触ったことない」など）を
     毎ターン sys に送り続け、AI がそれを写していた（selfcopy の rig・実 AI の E2 T12／K2 T15）。見本の選び方だけを変える（文言・置き場所は同じ） */
  var VX_CLAIM = /一度も|初めて|はじめて|ことな[くいか]|ことがな|知らな|しらな|分から|わから|持ってな|もってな|覚えてな|見たことな|会ったことな|聞いたことな|できな|でき(ませ|ず)|苦手|下手/;
  function exampleFor(name, fp){
    var vx = true; try { vx = localStorage.getItem('v292DfixVOICEEX1Off') !== '1'; } catch(eVx){}
    var guard=quoteGuard();
    var out = '', cand = [], S0 = getS(), nT = (S0 && Array.isArray(S0.turns)) ? S0.turns.length : 0;
    eachSay(function(w, tx, ti){
      if (w !== name) return;
      if (tx.indexOf(fp) < 0) return;
      var s;
      if (guard){
        // 「…したわけじゃない」を「…したわ」にしない。人称の手前も落とさない。
        s=plainSay(tx);
        if (!s || s.length>20 || /[\r\n<>【】]/.test(s)) return;
        FP_RE.lastIndex=0;
        var m=FP_RE.exec(s);
        if (!m || m[1]!==fp || lp1eSkip(fp,s,m.index)) return;
      } else {
        s = tx.replace(/[\n\r「」『』]/g, '').trim();
        var i = s.indexOf(fp);
        s = s.slice(Math.max(0, i), i + 20);
      }
      if (s.length >= fp.length + 2){ if (!out) out = s; cand.push({ s: s, ti: ti }); }
    });
    if (!vx) return out;
    var ok = cand.filter(function(c){ return !VX_CLAIM.test(c.s); });
    var old = ok.filter(function(c){ return c.ti < nT - 2; });
    if (old.length) return old[old.length - 1].s;
    return ok.length ? ok[0].s : '';
  }

  // ---------- A: 声の錨（登録キャラの自動学習・人間入力が勝つ） ----------
  function voiceOf(p){
    var v = p && p.voice;
    if (!v) return null;
    if (typeof v === 'string') return v.trim() ? { raw: v.trim() } : null;
    if (typeof v === 'object' && (v.fp || v.style || v.raw)) return v;
    return null;
  }
  var lastLearnTurns = -1;
  function autoLearn(){
    if (!on()) return;
    var S = getS(); if (!S || !S.cast) return;
    var tl = (S.turns || []).length;
    if (tl === lastLearnTurns) return;
    lastLearnTurns = tl;
    var dirty = false;
    var all = [S.cast.hero].concat(S.cast.npcs || []);
    for (var i = 0; i < all.length; i++){
      var p = all[i]; if (!p || !p.name) continue;
      if (voiceOf(p)) continue; // 人間入力・既学習の錨は不触（揺れ防止）
      var got = learnFp(String(p.name), normGender(p.gender));
      if (got){
        p.voice = { fp: got.fp, auto: 1 };
        dirty = true;
        try { console.log(TAG, 'voice learned:', p.name, '=', got.fp, '(x' + got.n + ')'); } catch(e){}
      }
    }
    if (dirty){
      try { if (!document.hidden && S.save) (typeof S.saveC==='function'?S.saveC('fix377.autoLearn'):S.save()); } catch(e){}
    }
  }

  // ---------- B: 別名吸収（fix277 ali の自動充填・保守的包含ルール） ----------
  function castNames(){
    var out = [];
    try {
      var S = getS();
      if (S && S.cast){
        if (S.cast.hero && S.cast.hero.name) out.push(String(S.cast.hero.name));
        var ns = S.cast.npcs || [];
        for (var i = 0; i < ns.length; i++){ if (ns[i] && ns[i].name) out.push(String(ns[i].name)); }
      }
    } catch(e){}
    return out;
  }
  function wiChars(){
    var out = [];
    try {
      var lm = window.__longmem;
      if (!lm || !lm.raw || !lm.raw.loadWorldInfo) return out;
      var wi = lm.raw.loadWorldInfo() || [];
      for (var i = 0; i < wi.length; i++){
        var w = wi[i];
        if (w && w.type === 'character' && w.name) out.push(String(w.name));
      }
    } catch(e){}
    return out;
  }
  function wiDesc(name){
    try {
      var lm = window.__longmem;
      var wi = (lm && lm.raw && lm.raw.loadWorldInfo && lm.raw.loadWorldInfo()) || [];
      for (var i = 0; i < wi.length; i++){
        if (wi[i] && wi[i].name === name) return String(wi[i].desc || '');
      }
    } catch(e){}
    return '';
  }
  function absorbAliases(){
    if (!on()) return;
    var QP = window.__v292QuasiPack;
    if (!QP || !QP.addAlias) return;
    try {
      var cast = castNames();
      var qs = QP.store() || {};
      var seen = {}, list = [];
      var pool = wiChars().concat(Object.keys(qs));
      for (var i = 0; i < pool.length; i++){
        var n = pool[i];
        if (!n || seen[n] || cast.indexOf(n) >= 0) continue;
        seen[n] = 1; list.push(n);
      }
      var already = {};
      try {
        var m = QP.aliasMap() || {};
        for (var a in m){ if (Object.prototype.hasOwnProperty.call(m, a)) already[a] = 1; }
      } catch(e){}
      list.forEach(function(y){
        if (already[y]) return;
        // 1) 登録キャラへの吸収（境界一致のみ=マリア/アリア型の偶然包含を弾く）:
        //    短縮呼び c.startsWith(y)/c.endsWith(y)（スピカ←スピカ・ヴァレン）
        //    修飾呼び y.endsWith(c)（黒衣のセイラ→セイラ）。登録名が正名=人間入力が勝つ
        for (var i = 0; i < cast.length; i++){
          var c = cast[i];
          if (c.length >= 2 && y.length >= 2 && c !== y &&
              (y.slice(-c.length) === c || c.slice(0, y.length) === y || c.slice(-y.length) === y)){
            if (QP.addAlias(c, y)){ already[y] = 1; try { console.log(TAG, 'alias→cast:', y, '→', c); } catch(e){} }
            return;
          }
        }
        // 2) 未登録同士: Y = 修飾語 + X（Y.endsWith(X)・X長2+・Xが単独存在）→ Xが正名（fix358流）
        var cands = [];
        for (var j = 0; j < list.length; j++){
          var x = list[j];
          if (x !== y && x.length >= 2 && y.length > x.length && y.slice(-x.length) === x) cands.push(x);
        }
        if (cands.length){
          cands.sort(function(a2, b2){ return b2.length - a2.length; }); // 最長基底を正名に
          if (QP.addAlias(cands[0], y)){ already[y] = 1; try { console.log(TAG, 'alias absorbed:', y, '→', cands[0]); } catch(e){} }
        }
      });
    } catch(e){}
  }

  // ---------- C: 属性自動推定（未登録キャラ・確信度閾値・保存はfix277ストアへ追記） ----------
  function estimateGender(name){
    if (/少女|娘|姫|婆|母|姉|妹|嬢|女/.test(name)) return { g: '女性', src: 'name' };
    if (/少年|青年|爺|翁|父|兄|弟|男/.test(name)) return { g: '男性', src: 'name' };
    var d = wiDesc(name);
    if (d){
      if (/彼女|女性|少女|女の/.test(d)) return { g: '女性', src: 'desc' };
      if (/彼(?!女)|男性|少年|青年|男の/.test(d)) return { g: '男性', src: 'desc' };
    }
    return null;
  }
  function recentQuasi(){
    var out = [];
    try {
      var QP = window.__v292QuasiPack; if (!QP) return out;
      var qs = QP.store() || {};
      var S = getS();
      var cur = (S && S.turns) ? S.turns.length : 0;
      var cast = castNames();
      for (var n in qs){
        if (!Object.prototype.hasOwnProperty.call(qs, n)) continue;
        var e = qs[n];
        if (!e || !Array.isArray(e.seen)) continue;
        if (cast.indexOf(n) >= 0) continue;
        if (e.seen.length >= 2 && cur - (e.last || 0) <= 5) out.push(n);
      }
    } catch(e){}
    return out;
  }
  function updateEstimates(){
    if (!on() || cOff()) return;
    try {
      var QP = window.__v292QuasiPack; if (!QP || !QP.key) return;
      var qs = QP.store() || {};
      var dirty = false;
      recentQuasi().forEach(function(n){
        var e = qs[n]; if (!e) return;
        if (!e.est) e.est = {};
        if (!e.est.g){
          var g = estimateGender(n);
          if (g){ e.est.g = g.g; e.est.gsrc = g.src; dirty = true; }
        }
        var got = learnFp(n, e.est.g || '');
        /* ★GQ1-a（GAME QUALITY・一人称の漂流）: 未登録キャラの一人称は「最初に 2 回以上で確定した値」を保持する（A 経路と同じ save-once）。
           旧実装は毎回の多数決で est.fp を上書きしていたため、モデルの揺れ（私→俺）にそのまま追随し、錨にならなかった。
           回数（fpn）は更新してよい。kill: v292DfixGQ1aOff='1' → 従来（毎回上書き）。 */
        var gq1a = true; try { gq1a = localStorage.getItem('v292DfixGQ1aOff') !== '1'; } catch(_g1){}
        if (got && gq1a && e.est.fp && (e.est.fpn || 0) >= 2){
          if (got.fp === e.est.fp){ if (e.est.fpn !== got.n){ e.est.fpn = got.n; dirty = true; } }
          else {
            /* GPT #125-BI 条件: 少数の誤観測を永久固定しない。新しい一人称が「持続した変化」（5 回以上かつ旧値の 3 倍以上）なら乗り換える。
               それ未満（1〜数回の揺れ）は漂流として無視する。 */
            var oldN = (fpCounts(n) || {})[e.est.fp] || 0;
            if (got.n >= 5 && got.n >= oldN * 3){ e.est.fp = got.fp; e.est.fpn = got.n; e.est.fpSw = (e.est.fpSw || 0) + 1; dirty = true; }
          }
        } else if (got && (e.est.fp !== got.fp || e.est.fpn !== got.n)){
          e.est.fp = got.fp; e.est.fpn = got.n; dirty = true;
        }
      });
      // qs は loadQ の生きた参照。直書き保存なら fix277 の未保存分も一緒に永続化され、
      // _dropCache は不要（呼ぶと fix277 の in-memory 未保存変更を捨てる恐れ）
      if (dirty && !document.hidden){
        try { localStorage.setItem(QP.key(), JSON.stringify(qs)); } catch(e){}
      }
    } catch(e){}
  }

  // ---------- 注入ブロック組み立て（送信なしで __v292Dfix377x.block() でも確認可能） ----------
  function sceneText(S, nTurns){
    var out = '';
    try {
      var ts = S.turns || [];
      for (var i = Math.max(0, ts.length - nTurns); i < ts.length; i++){
        var t = ts[i];
        out += String((t && (t.narrative || t.text)) || '');
      }
    } catch(e){}
    return out;
  }
  function buildBlock(){
    var S = getS(); if (!S || !S.cast) return '';
    var lines = [];
    var _U1 = window.__v292DfixUNSEEN1, _u1 = null, _u1L = []; try { _u1 = (_U1 && typeof _U1.voiceSplit === 'function') ? _U1.voiceSplit(S) : null; } catch(eU1){}   /* ★UNSEEN1（既定 OFF）: 未登場の登録人物は例文を付けず後ろへ */
    var all = [{ p: S.cast.hero, hero: true }];
    (S.cast.npcs || []).forEach(function(n){ all.push({ p: n }); });
    all.forEach(function(o){
      var p = o.p; if (!p || !p.name) return;
      var name = String(p.name) + (o.hero ? '(主人公)' : '');
      var v = voiceOf(p);
      var g = normGender(p.gender);
      if (v){
        var body, fp = v.fp || '';
        if (v.raw){
          body = v.raw;
          if (!fp){ for (var i = 0; i < FP_ALL.length; i++){ if (v.raw.indexOf(FP_ALL[i]) >= 0){ fp = FP_ALL[i]; break; } } }
        } else {
          body = '一人称「' + fp + '」' + (v.style ? ('・' + v.style) : '');
        }
        if (_u1 && !o.hero && _u1[String(p.name).trim()]){ _u1L.push(name + (fp ? '=一人称「' + fp + '」' : '')); return; }   /* ★UNSEEN1 */
        var line = name + '=' + body;
        var noEx = false; try { noEx = localStorage.getItem('v292DfixVOICEEX1NoExOn') === '1'; } catch(eNx){}   /* ★VOICEEX1 C（比較用・既定 OFF）: 例文を付けない（一人称と登録の口調の設定だけ） */
        if (fp && !noEx){
          var ex = exampleFor(String(p.name), fp);
          line += ' 例:「' + (ex || (fp + 'は…')) + '」';
        }
        lines.push(line);
      } else if (_u1 && !o.hero && _u1[String(p.name).trim()]){ _u1L.push(name);   /* ★UNSEEN1 */
      } else if (g === '女性'){
        lines.push(name + '=一人称は女性のもの(私/あたし等)で固定。「俺」「僕」は使わない');
      } else if (g === '男性'){
        lines.push(name + '=一人称は男性のもの(俺/僕/私等)で固定。「あたし」は使わない');
      } else if (!o.hero) {
        /* ★PROMOVOICE1（2026-11-23・既定 OFF・鍵 v292DfixPROMOVOICE1On・kill v292DfixPROMOVOICE1Off）: 物語の途中で「NPC に昇格」した人物は voice も gender も空で、
           この行が出なかった（昇格の前は「未登録キャラ」の推定の行があったのに、登録した途端に消える）。昇格の前に貯めた推定（一人称が 2 回以上・または性別）か、
           説明文のはっきりした性別（GENDER1 の inferFromText）があるときだけ、同じ書き方の 1 行を足す。state は書かない。 */
        try {
          if (localStorage.getItem('v292DfixPROMOVOICE1Off') !== '1'){   /* 20261124: 全員 既定 ON（実 AI: 登録の次の送信から行が出る・退行 0） */
            var pvQ = window.__v292QuasiPack, pvS = pvQ ? (pvQ.store() || {}) : {}, pvE = pvS[String(p.name)] && pvS[String(p.name)].est, pvG = '';
            if (pvE && pvE.fp && (pvE.fpn || 0) >= 2) lines.push(name + '=一人称「' + pvE.fp + '」で固定');
            else {
              if (pvE && (pvE.g === '女性' || pvE.g === '男性')) pvG = pvE.g;
              if (!pvG && p.desc){ var pvG1 = window.__v292DfixGENDER1; if (pvG1 && typeof pvG1.on === 'function' && pvG1.on() && typeof pvG1.inferFromText === 'function') pvG = pvG1.inferFromText(String(p.desc)); }
              if (pvG === '女性') lines.push(name + '=一人称は女性のもの(私/あたし等)で固定。「俺」「僕」は使わない');
              else if (pvG === '男性') lines.push(name + '=一人称は男性のもの(俺/僕/私等)で固定。「あたし」は使わない');
            }
          }
        } catch(ePv){}
      }
    });
    // C: 未登録キャラ（場面限定・S.castが常に勝つ・確信度不足は無言）
    if (!cOff()){
      try {
        var QP = window.__v292QuasiPack;
        var qs = QP ? (QP.store() || {}) : {};
        var scn = sceneText(S, 2);
        /* ★GQ1-b: 直近 2 ターンの会話カードの話者（_convSays.who）も「場面に居る」証拠にする（本文に名前が出ずに台詞だけの人物を落とさない）。
           GPT #125-BL: 過去の発話は現在の同席を保証しないため、初回は既定 OFF。opt-in v292DfixGQ1bOn='1' かつ v292DfixGQStories に物語 id／kill v292DfixGQ1bOff='1'（kill 優先）。 */
        try { if (localStorage.getItem('v292DfixGQ1bOff') !== '1' && localStorage.getItem('v292DfixGQ1bOn') === '1' && (function(){ try { var k = window.__chronicleDocumentStoryKey; var id = (typeof k === 'string' && k.indexOf('chr6_slot_') === 0) ? k.slice(10) : null; if (!id) return false; var list = String(localStorage.getItem('v292DfixGQStories') || '').split(',').map(function(x){ return x.trim(); }).filter(Boolean); return list.indexOf(id) >= 0; } catch(e){ return false; } })()){ var ts2 = S.turns || []; for (var ti2 = Math.max(0, ts2.length - 2); ti2 < ts2.length; ti2++){
          var cs2 = (ts2[ti2] && ts2[ti2]._convSays) || [], mt2 = (ts2[ti2] && ts2[ti2]._convSayMeta) || null;
          cs2.forEach(function(c2, j2){
            /* GPT #125-BI 条件: 確定済みの話者だけ（??? と _rv は除外。fix616 の来歴があれば say-tag 由来のみ。推測帰属は証拠にしない） */
            if (!c2 || !c2.who || c2.who === '???' || c2._rv) return;
            var m2 = (Array.isArray(mt2) && mt2.length === cs2.length) ? mt2[j2] : null;
            if (m2 && m2.sourceKind && !/say-tag|saytag|react/.test(String(m2.sourceKind))) return;
            scn += '\u0001' + String(c2.who) + '\u0001';
          }); } } } catch(_g2){}
        var castn = castNames();
        recentQuasi().forEach(function(n){
          if (lines.length >= 8) return;
          if (castn.indexOf(n) >= 0) return;
          if (scn.indexOf(n) < 0) return;
          var e = qs[n], est = e && e.est;
          if (!est) return;
          var seg = [];
          if (est.fp && (est.fpn || 0) >= 2) seg.push('一人称「' + est.fp + '」で固定');
          else if (est.g === '女性') seg.push('一人称は女性のもので固定(「俺」「僕」不可)');
          else if (est.g === '男性') seg.push('一人称は男性のもので固定');
          if (!seg.length) return;
          lines.push(n + '=' + seg.join('・'));
        });
      } catch(e){}
    }
    if (!lines.length) return '';
    var block = '\n【口調】' + lines.join('、') + '。各人の一人称と話し方は毎ターンこれに従い、地の文の代名詞も一致させる。';
    try { if (_u1L.length && _U1 && typeof _U1.voiceTail === 'function') block += _U1.voiceTail(_u1L); } catch(eU1t){}   /* ★UNSEEN1 */
    if (block.length>600 && quoteGuard()){
      // 末尾の長さ制限でも見本を途中で切らない。
      var head=block.slice(0,597), at=block.lastIndexOf(' 例:「',596);
      if (at>=0 && head.indexOf('」',at)<0) return head.slice(0,at)+'…。';
    }
    return (block.length > 600) ? (block.slice(0, 597) + '…。') : block;
  }

  // ---------- Planner.build 直ラップ（fix366/363実証パターン・_extensionsは死に経路） ----------
  function hook(){
    try {
      var P = (0,eval)('Planner');
      if (!P || typeof P.build !== 'function') return false;
      var ob = P.build;
      P.build = function(){
        var r = ob.apply(this, arguments);
        try {
          if (!on()) return r;
          if (!r || typeof r.sys !== 'string') return r;
          if (r.sys.indexOf('【口調】') >= 0) return r; // マーカー冪等
          var b = buildBlock();
          if (b) r.sys += b;
        } catch(e){}
        return r;
      };
      return true;
    } catch(e){ return false; }
  }

  // ---------- A: 設定フォームの任意入力欄（上級者の逃げ道・1行・自動が既定） ----------
  function makeRow(getVal, setVal){
    var row = document.createElement('div');
    row.className = 'v292f377-voice-row';
    row.style.cssText = 'display:flex;align-items:center;gap:6px;margin:4px 0;';
    var lab = document.createElement('span');
    lab.textContent = '口調(任意)';
    lab.style.cssText = 'font-size:11px;opacity:.75;white-space:nowrap;';
    var inp = document.createElement('input');
    inp.type = 'text';
    inp.className = 'v292f377-voice';
    inp.placeholder = '例: あたし・姉御肌（空欄=自動）';
    inp.style.cssText = 'flex:1;min-width:0;font-size:12px;padding:2px 6px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.15);border-radius:4px;color:inherit;';
    try { inp.value = getVal() || ''; } catch(e){}
    var tm = null;
    inp.addEventListener('input', function(){
      if (tm) clearTimeout(tm);
      tm = setTimeout(function(){
        try { setVal(String(inp.value || '').trim()); } catch(e){}
      }, 600);
    });
    row.appendChild(lab); row.appendChild(inp);
    return row;
  }
  function voiceDisplay(p){
    var v = voiceOf(p);
    if (!v) return '';
    if (v.raw) return v.raw;
    if (v.auto) return ''; // 自動学習分は欄に出さない（空欄=自動、の分かりやすさ優先）
    return (v.fp || '') + (v.style ? ('・' + v.style) : '');
  }
  function setCastVoice(p, val){
    var S = getS(); if (!S || !p) return;
    if (val){ p.voice = { raw: val, manual: 1 }; }
    else if (p.voice && p.voice.manual){ delete p.voice; lastLearnTurns = -1; } // 空に戻したら自動へ
    try { if (!document.hidden && S.save) (typeof S.saveC==='function'?S.saveC('fix377.setCastVoice'):S.save()); } catch(e){}
  }
  function injectInputs(){
    if (!on()) return;
    try {
      var ov = document.getElementById('settingsOv');
      if (!ov || getComputedStyle(ov).display === 'none') return;
      var S = getS(); if (!S || !S.cast) return;
      // 主人公: cfgHDesc の直後
      var hd = document.getElementById('cfgHDesc');
      if (hd && hd.parentNode && !hd.parentNode.querySelector('.v292f377-voice-row')){
        var hrow = makeRow(
          function(){ return voiceDisplay(S.cast.hero); },
          function(val){ if (S.cast.hero) setCastVoice(S.cast.hero, val); }
        );
        hd.parentNode.insertBefore(hrow, hd.nextSibling);
      }
      // NPCカード: [data-f="desc"] の直後
      var cards = document.querySelectorAll('#npcList .npc-card');
      Array.prototype.forEach.call(cards, function(card, i){
        if (card.querySelector('.v292f377-voice-row')) return;
        var d = card.querySelector('[data-f="desc"]');
        if (!d || !d.parentNode) return;
        var row = makeRow(
          function(){ var n = (S.cast.npcs || [])[i]; return n ? voiceDisplay(n) : ''; },
          function(val){ var n = (S.cast.npcs || [])[i]; if (n) setCastVoice(n, val); }
        );
        d.parentNode.insertBefore(row, d.nextSibling);
      });
    } catch(e){}
  }

  // ---------- 起動（boot 6秒後開始=fix375流のレース回避・以後8秒ポーリング） ----------
  function tick(){
    try { autoLearn(); } catch(e){}
    try { absorbAliases(); } catch(e){}
    try { updateEstimates(); } catch(e){}
  }
  setTimeout(function(){
    tick();
    setInterval(tick, 8000);
    setInterval(injectInputs, 1500);
  }, 6000);
  if (!hook()){
    var iv = setInterval(function(){ if (hook()) clearInterval(iv); }, 1000);
    setTimeout(function(){ clearInterval(iv); }, 30000);
  }

  // ---------- 検証用API（送信なし・無料） ----------
  window.__v292Dfix377x = {
    block: buildBlock,
    learn: autoLearn,
    absorb: absorbAliases,
    estimate: updateEstimates,
    fpCounts: fpCounts,
    status: function(){
      var S = getS();
      var out = { on: on(), cOff: cOff(), cast: [], quasi: {} };
      try {
        [S.cast.hero].concat(S.cast.npcs || []).forEach(function(p){
          if (p && p.name) out.cast.push({ name: p.name, gender: p.gender || '', voice: p.voice || null });
        });
      } catch(e){}
      try {
        var QP = window.__v292QuasiPack, qs = QP ? QP.store() : {};
        for (var n in qs){ if (Object.prototype.hasOwnProperty.call(qs, n)) out.quasi[n] = { ali: qs[n].ali || [], est: qs[n].est || null, last: qs[n].last }; }
      } catch(e){}
      return out;
    }
  };
  try { console.log(TAG, 'loaded (fix377b: default ON, off=' + (offAll() ? '1' : '0') + ')'); } catch(e){}
})();
