/* ★PUNCTR（20261212-punct2o）: 読点の規則（純関数）。これ自体は何も書き換えない・何も包まない。
 *   使う側: PUNCTVIEW1（画面の表示だけ）と PUNCT2（A2SEND1 が AI に送る写し）。どちらも既定 OFF で、有効でなければ呼ばれない。
 *   窓口: window.__punctRule = { plan, apply, tidy, metrics, … }。保存・送信・localStorage・DOM には触れない。 */
/* 読点の規則（試作）。純関数。ページでも node でも動く。保存データには触れない（文字列を受けて、外す読点の位置を返すだけ）。
   plan(text, opt) → { idx:[外す読点の添字…], types:[種類…], gate:{…}, stats:{…} }   添字は元の文字列の位置。必ず「、」だけ。
   apply(text, idx) → idx の読点を除いた文字列。 tidy(text, opt) → { text, plan }

   強さの段（opt.level）:
     'view'（既定・画面の表示用・精度優先）
        ・「」『』（）の中は触らない。崩れた回（回の判定）の中だけ。
        ・W（文節の途中）を外す。C（刻み）は読点の多い文の中だけ外す。
        ・回の判定: 地の文 80 字以上・読点 100 字あたり 11 以上・W＋C の候補 4 以上。満たさない回でも W が 3 以上あれば W だけ外す。どちらでもない回は 1 字も変えない。
     'send'（AI に送る写し用・地の文の読点を 100 字あたり target 個前後まで下げる）
        ・W はいつも外す（「」の中も）。
        ・回の地の文の読点が 100 字あたり sendTurnTrigger 以上で、行（段落）が sendTrigger 以上のときだけ、target 以下になるまで、
          「外してよい順」に外す: 1 C（刻み）→ 2 短い区切り・目的語の後・修飾と名詞の間 → 3 短い主語の後 → 4 中くらいの区切り・短い節。
          5 長い主語の後・6 節の切れ目は既定では外さない（sendMaxClass=4）。
          接続の語・感動詞の後、並べた語、擬音＋と、くり返し、数字の並びは最後まで外さない。
        ・「」の中は W と、台詞の読点が多いときの C だけ（呼びかけ・言いよどみ・感動詞は残す）。
   どの段でも: 句点・改行・記号・読点以外の字は変えない。括弧の対応が崩れた本文（閉じない「・開いていない」）は 1 字も変えない。

   W（文節の途中）: 名詞と助詞の間（声、で／左腕、は／温もり、を）・て＋いる／いく／くる（待って、いる）・動詞＋ない（動か、ない）・
      みたい／よう／らしい／まま／だ の前・〜う、と、する・文末の の／よ／ね の前。
   C（刻み・規則 N v5 の (b) と同じ判定＋守る条件）: ひらがなで終わる 2 字以下の区切り・6 字以下で助詞（をにでとへやの）か修飾の語尾（く・と・り・に・て）で終わる区切り。
   Intl.Segmenter は「促音で切れた語（ゆっ、くり）」の確認にだけ使う。無い環境ではその 1 項目だけ働かない（ほかは同じ結果）。 */
(function (root) {
  'use strict';
  var VER = 'punct-rule-r7';
  var DEF = {
    level: 'view',
    /* view */
    turnDens: 11, turnMinLen: 80, turnMinCand: 4, turnMinW: 3,   /* 回の判定: 地の文 100 字あたりの読点・地の文の字数・W＋C の候補の数 */
    sentDens: 12, sentMinCommas: 3,                  /* 文の判定（C だけ）: その文の読点 100 字あたり・読点の数 */
    shortSentLen: 14,                                /* 短い文（首を、振った。）: この字数以下で、どの区切りも 6 字以下なら C を使う */
    maxRun: 26,                                      /* C を外して読点なしの並びがこの字数を超えるなら残す */
    /* send */
    target: 4.5, sendTrigger: 8, sendTurnTrigger: 7.5, sendMaxRun: 38, sendMaxClass: 4, quotesAsNarr: false, sendMinLineLen: 30, sendQuotes: true, quoteTrigger: 10,
    /* 共通・試験用 */
    useSegmenter: true, noGate: false, noTurnGate: false, forceGate: null
  };
  /* 送る写し用の段。'send'＝'s45'（r6 と同じ）。s3・s2 は目標を下げ、「」の中も地の文と同じ決まりで間引く（#FUN1-61 用・2026-12-12 追加） */
  var LEVELS = {
    send: {}, s45: {},
    s3: { target: 3.0, sendTrigger: 4.5, sendTurnTrigger: 4.0, sendMaxClass: 6, sendMaxRun: 50, quotesAsNarr: true },
    s2: { target: 2.0, sendTrigger: 3.0, sendTurnTrigger: 2.5, sendMaxClass: 7, sendMaxRun: 70, quotesAsNarr: true }
  };
  var K = '一-鿿々〆ヶァ-ヺー0-9０-９A-Za-zＡ-Ｚａ-ｚ';
  var RX_K_END = new RegExp('[' + K + ']$');
  var RX_ENUM = new RegExp('^[' + K + ']{1,8}$');
  var RX_ENUM_HEAD = new RegExp('^[' + K + ']{1,8}(?:の|と|や|も)');
  var CONJ = /^(?:けれど|けれども|けど|しかし|ただ|でも|だが|そして|それでも|それから|まるで|やがて|ふと|結局|一方|すると|だから|なのに|もし|いや|ええ|うん|ああ|ねえ|あの|ほら|そう|はい|いいえ|だけど|ところが|さらに|また|まだ|もう|なお|さあ|まあ|では|じゃあ|じゃ|おい|ほんと|つまり|しかも|むしろ|やはり|やっぱり|たぶん|きっと|とうとう|ついに|ようやく|そのとき|その時|次の瞬間|それでいて|だって|なぜなら|いいや|ううん|あ|え|お|ん|ね|うう|ごめん|ありがとう|大丈夫|待って)$/;
  var ADV = /^(?:ただ|まだ|もう|また|ふと|やがて)$/;
  var PRON = /^(?:あなた|そこ|ここ|どこ|それ|これ|あれ|どれ|だれ|なに|もの|こと|ところ|とき|ひとつ|ふたつ|ふたり|ひとり|みんな|そっち|こっち|あっち|どっち|どこか|なにか|だれか|いつか|あたし|わたし|ぼく|おれ|かれ|さっき|いま|あと|まえ|うしろ|そば|となり|なか|そと|うえ|した|むこう|こちら|そちら|あちら|に|で|か|の|と|へ|より|から|まで|だけ|まま)$/;
  var P1 = '(?:から|まで|だけ|は|が|に|で|も|の|へ)';
  var P2 = '(?:は|が|を|に|で|も|の|へ)?';
  var RX_PART = new RegExp('^' + P1 + P2 + '(?=$|[' + K + '])');
  var RX_PART_FREE = new RegExp('^(?:から|まで|だけ)' + P2 + '(?=$|[' + K + '])');
  var RX_NOT_PART = /^(?:でも|だが|のに|ので|がら)/;
  var TAIL = '(?:みたい(?:に|な|だ|で)?|よう(?:に|な|だ|で)|の(?:だ|か)?|らしい|はず(?:だ)?|だけ|まま|から|けれど|けど|と|か)?';
  var RX_TE_AUX = new RegExp('^(?:いる|いた|いない|いなかった|います|いました|いて|いく|いった|くる|きた|くれる|くれた|しまう|しまった|みる|みた|おく|おいた|ある|あった|る|た)' + TAIL + '$');
  var RX_NEG = new RegExp('^(?:ない|なかった|なく|なくて|ないで)' + TAIL + '$');
  var RX_NEG_L = /(?:[一-鿿々ぁ-ん][かさたなばまらわ]|[一-鿿々ぁ-ん]く|[一-鿿々][えせねべめれげじけ]|来|出来|でき)$/;
  var RX_NEG_L_NO = /(?:しか|だけ|から|なら|さえ|まま|とか|なんか|ばか|ほか|なか|わた|あた|あなた|ひな|みな|はな)$/;
  var RX_MITAI = /^(?:みたい(?:に|な|だ|で)?(?=$|[^ぁ-ん])|みたい(?:に|な|だ|で)|よう(?:に|な|だ|で)(?!き))/;
  var RX_COPULA = /^(?:だ|だった|だろう|です|でした)(?:$|の(?:だ|か)?$|と$|と(?=[言思気分知感])|はず|から$|けれど$)/;
  var RX_VOL = /[おこそとのほもよろごぞどぼぽ]う$/;
  var RX_TO_SURU = /^(?:する|した|して|している|していた|しない|しなかった|せず)(?:$|みたい|よう|の|が$|けれど$)/;
  var RX_TO = new RegExp('^と(?=$|する|した|して|しない|[' + K + '])');
  var RX_RASHII = new RegExp('^らしい(?=$|の|と|[' + K + '])');
  var RX_MAMA = new RegExp('^まま(?=$|で|に|だ|の|を|[' + K + '])');
  var RX_MAMA_L = /(?:た|だ|の|ない|る)$/;
  var RX_FINAL = /^(?:の|よ|ね|わ|ぞ|かな|よね|のよ|のね|んだ|のだ|のか)$/;
  var RX_CLAUSE = /(?:と|ば|たら|なら|ので|から|けれど|けど|のに|ても|でも|ながら|つつ|て|で|し|たり|まま|とき|時|瞬間|あと|後|うちに|たび|たびに|ように|ために|ところで|ものの|[一-鿿々][いきしちにひみりぎじびえけせてねへめれげぜべ])$/;
  var RX_ADV_TO = /^.[っん].り$/;   /* ゆっくり・はっきり・ぼんやり の形の副詞 */
  var RX_TIME_END = /(?:あと|後|とき|時|頃|ころ|前|まえ|うち|たび|瞬間|途端|間|あいだ|今|いま|昨日|今日|明日|朝|夜|昼)$/;
  var RX_SUBJ_HEAD = new RegExp('^(?:あなた|彼女|彼ら?|[' + K + ']{1,6}(?:たち|さん|ちゃん|くん)?)[はが]');
  var RX_MOD_L = /(?:た|だ|ない|る)$/;
  var RX_NOUN_SEG = new RegExp('^[' + K + ']{1,6}(?:の[' + K + ']{1,4})?');
  var RX_KANJI1 = /[一-鿿々〆ヶ0-9０-９]/, RX_KATA1 = /[ァ-ヺー]/;
  var RX_PAIR = new RegExp('[' + K + '][をと]$');
  var RX_NUM = /[0-9０-９一二三四五六七八九十百千]/;

  var _seg = null, _segTried = false;
  function segmenter() {
    if (_segTried) return _seg; _segTried = true;
    try { if (typeof Intl !== 'undefined' && Intl.Segmenter) _seg = new Intl.Segmenter('ja', { granularity: 'word' }); } catch (e) { _seg = null; }
    return _seg;
  }
  /* 読点を除いて前後をつないだとき、つなぎ目が語の途中になるか（つなぎ目に語の切れ目が無ければ、その語を返す）。Segmenter が無ければ null */
  function joinsIntoWord(L, R) {
    var sg = segmenter(); if (!sg) return null;
    var l = L.slice(-12), r = R.slice(0, 12), p = l.length, it, hit = null;
    try { it = sg.segment(l + r)[Symbol.iterator](); for (var s = it.next(); !s.done; s = it.next()) { var v = s.value; if (v.index === p) return ''; if (v.index < p && v.index + v.segment.length > p) { hit = v.segment; break; } } } catch (e) { return null; }
    return hit || '';
  }
  function isHira(c) { return c >= 'ぁ' && c <= 'ゟ'; }

  /* W: 文節の途中。L＝読点の前の区切り、R＝読点の後の区切り（次の読点か文末まで）。返り値＝種類の名前か '' */
  function bound(L, R, o) {
    if (!L || !R) return '';
    if (L === R || (L.length <= 4 && R.indexOf(L) === 0)) return '';     /* くり返し（は、は／ひた、ひた／ちか、ちかと） */
    if (L.length <= 2 && isHira(L.charAt(0)) && R.charAt(0) === L.charAt(0) && R.length > L.length) return '';   /* 言いよどみ（そ、それは） */
    var lastK = RX_K_END.test(L);
    if (R.charAt(0) === 'を') return 'W-particle';
    if (RX_PART_FREE.test(R)) return 'W-particle';
    if (RX_PART.test(R) && !RX_NOT_PART.test(R) && (lastK || PRON.test(L))) return 'W-particle';
    if (/[てで]$/.test(L) && L.length >= 2 && RX_TE_AUX.test(R)) return 'W-teaux';
    if (RX_NEG.test(R) && RX_NEG_L.test(L) && !RX_NEG_L_NO.test(L)) return 'W-neg';
    if (RX_MITAI.test(R) && !/[はがもをに]$/.test(L)) return 'W-mitai';
    if (RX_COPULA.test(R) && !/[はがをも]$/.test(L) && !CONJ.test(L)) return 'W-copula';
    if (RX_VOL.test(L) && RX_TO.test(R)) return 'W-to';
    if ((L === 'と' || /うと$/.test(L)) && RX_TO_SURU.test(R)) return 'W-tosuru';
    if (RX_RASHII.test(R)) return 'W-rashii';
    if (RX_MAMA.test(R) && RX_MAMA_L.test(L)) return 'W-mama';
    if (RX_FINAL.test(R) && !CONJ.test(L) && !RX_ENUM.test(L) && L.length >= 2) return 'W-final';
    if (o && o.useSegmenter && /[っッ]$/.test(L) && L.length <= 4 && !/^と/.test(R)) {   /* 促音で切れた語（ゆっ、くり）。「きゅっ、と」は残す */
      var w = joinsIntoWord(L, R); if (w) return 'W-seg';
    }
    return '';
  }
  /* どの段でも外さない読点か */
  function never(L, R, first, prevL, isLast) {
    if (!L) return true;
    if (CONJ.test(L) && (first || !ADV.test(L))) return true;            /* 接続の語・感動詞の後（文の途中の ただ／まだ／もう／また は別） */
    if (CONJ.test(R)) return true;                                       /* 次が接続の語（幼い、けれど） */
    if (L.length <= 4 && /^と/.test(R) && !RX_ADV_TO.test(L)) return true;   /* 擬音・返事＋と（きい、と／うん、と）。ゆっくり、と は別 */
    if (R === L || (L.length <= 4 && R.indexOf(L) === 0)) return true;   /* くり返し（ちゃぷ、ちゃぷ／ちか、ちかと） */
    if (prevL && prevL === L && L.length <= 4) return true;              /* くり返しの 2 つ目の後（ひた、ひた、と） */
    if (L.length <= 5 && /[くにをとでへ]$/.test(L)) {                     /* 並べた句（赤く、黒く、深く／壁を、窓枠を／右に、左に） */
      var e = L.slice(-1), shape = new RegExp('[' + K + ']' + e + '$');   /* 両方が「漢字・カタカナ＋同じ語尾」（埃と／木と・赤く／黒く）。そっと、引くと は別 */
      var okR = R.length <= 5 && shape.test(R) && !(e === 'く' && isLast !== false), okP = prevL && prevL.length <= 5 && shape.test(prevL);
      if (shape.test(L) && (okR || okP)) return true;
    }
    if (RX_NUM.test(L.slice(-1)) && RX_NUM.test(R.charAt(0))) return true;   /* 数字の並び */
    if (RX_KANJI1.test(L.slice(-1)) && RX_KANJI1.test(R.charAt(0))) return true;   /* 漢字と漢字・カタカナとカタカナがつながって別の語に見える（扉の外、廊下の奥 → 外廊下） */
    if (RX_KATA1.test(L.slice(-1)) && RX_KATA1.test(R.charAt(0))) return true;
    if (L.length <= 2 && isHira(L.charAt(0)) && R.charAt(0) === L.charAt(0) && R.length > L.length) return true;   /* 言いよどみ */
    return false;
  }
  /* C: 刻み（規則 N v5 の kind()==1 と同じ判定に、守る条件を足したもの） */
  function chop(L, R, first, prevL, isLast) {
    if (never(L, R, first, prevL, isLast)) return false;
    if (isLast === false && /[にでへ]$/.test(L) && /(?:た|だ|る|ない)$/.test(R)) return false;   /* 次の区切りが後ろの名詞に掛かる句かもしれない（鍵の上に、さっき見た、小さな手が）ときは残す */
    if (RX_ENUM.test(L)) return false;                                   /* 漢字・カタカナ・数字だけの区切り（並べた語・今、・一歩、） */
    if (!/の$/.test(L) && ((/[はがも]$/.test(R) && R.length <= 8 && !/(?:だ|た|る|い|す|ん|く|て)[がも]$/.test(R)) || RX_SUBJ_HEAD.test(R))) return false;   /* 次が主語・主題（夕飯のあと、あなたは）。並木の、葉が は別 */
    if (RX_TIME_END.test(L)) return false;                               /* 時を表す区切り（夕飯のあと、／その瞬間、） */
    if (/[るうくすつぬむぶぐたい]と$/.test(L)) return false;             /* 条件の と（押すと、） */
    var last = L.charAt(L.length - 1);
    if (RX_PAIR.test(L) && R.length <= 6 && RX_PAIR.test(R) && R.slice(-1) === last) return false;  /* 並べた句（壁を、窓枠を、／埃と、古い木と、）。そっと、引くと は別 */
    if (/[はがも]$/.test(L)) return false;                               /* 主語・主題 */
    if (L.length <= 2) return isHira(last);
    if (L.length <= 6 && /[をにでとへやの]$/.test(L)) return true;
    if (L.length <= 6 && /(?:く|と|り|に|て)$/.test(L)) return true;
    if (L.length <= 10 && /[一-鿿々ァ-ヺー]の$/.test(L)) return true;                 /* 名詞＋の の後（アスファルトの、上に）は少し長くても刻み */
    return false;
  }
  /* send の段で使う「外してよい順」。小さいほど先に外す。99＝外さない */
  function sendClass(L, R, first, prevL, isLast, rawChop) {
    if (L && CONJ.test(L) && (first || !ADV.test(L)) && !CONJ.test(R) && !(L.length <= 4 && /^と/.test(R)) && L.length >= 2) return 7;   /* 接続の語の後（けれど、／まるで、）。s2 の段だけが最後に外す。1 字の感動詞（あ、／え、）は外さない */
    if (never(L, R, first, prevL, isLast)) return 99;
    if (RX_ENUM.test(L) && (RX_ENUM.test(R) || (prevL && RX_ENUM.test(prevL)) || RX_ENUM_HEAD.test(R))) return 99;   /* 並べた語（赤、青、白の旗） */
    if (RX_PAIR.test(L) && R.length <= 6 && RX_PAIR.test(R) && R.slice(-1) === L.slice(-1)) return 99;               /* 並べた句（壁を、窓枠を、） */
    if (rawChop || chop(L, R, first, prevL, isLast)) return 1;
    var subj = /[はがも]$/.test(L) && !/(?:だ|た|る|い|す|ん|く|て)[がも]$/.test(L), n = L.length, clause = RX_CLAUSE.test(L) || RX_TIME_END.test(L);
    if (/を$/.test(L) && n <= 12) return 2;                              /* 目的語の後（生徒手帳を、出して） */
    if (RX_MOD_L.test(L) && RX_NOUN_SEG.test(R) && R.length <= 10 && !clause) return 2;   /* 修飾する句と名詞の間（知らない、名前が／閉じた、扉） */
    if (!subj && !clause && (n <= 4 || (isLast && R.length <= 5))) return 2;   /* 短い区切り・文末の短い述語の前（それだけ、言った） */
    if (subj && n <= 5) return 3;                                        /* 短い主語・主題の後 */
    if (!subj && !clause && n <= 9) return 4;                            /* 中くらいの区切り */
    if (clause && n <= 5) return 4;                                      /* 短い節（靴を履き、） */
    if (subj) return 5;                                                  /* 長い主語・主題の後 */
    return 6;                                                            /* 節の切れ目・長い区切り */
  }

  /* 本文を分ける。sents: 地の文の文／qsents: 「」『』の中の文。どちらも { s, e, line }。broken＝括弧の対応が崩れている */
  function scan(t) {
    var sents = [], qsents = [], qd = 0, sd = 0, pd = 0, start = -1, line = 0, broken = false, narrLen = 0, narrCommas = 0, i, ch;
    var lines = [{ len: 0, commas: 0, qlen: 0, qcommas: 0 }];
    function close(e) { if (start >= 0 && e > start) { if (pd === 0) ((qd > 0 || sd > 0) ? qsents : sents).push({ s: start, e: e, line: line }); } start = -1; }
    for (i = 0; i < t.length; i++) {
      ch = t.charAt(i);
      if (ch === '<') {
        var g = t.indexOf('>', i);
        if (g > i && g - i <= 200 && /^<\/?[A-Za-z]/.test(t.substr(i, 3))) {
          var tag = t.slice(i, g + 1); close(i);
          if (/^<say\b/i.test(tag) && !/\/>$/.test(tag)) sd++; else if (/^<\/say>/i.test(tag)) { if (sd > 0) sd--; else broken = true; }
          i = g; continue;
        }
      }
      if (ch === '「' || ch === '『') { close(i); qd++; continue; }
      if (ch === '」' || ch === '』') { close(i); if (qd > 0) qd--; else broken = true; continue; }
      if (ch === '（' || ch === '(') { close(i); pd++; continue; }
      if (ch === '）' || ch === ')') { close(i); if (pd > 0) pd--; else broken = true; continue; }
      if (ch === '\n') { close(i); line++; lines.push({ len: 0, commas: 0, qlen: 0, qcommas: 0 }); continue; }
      if ('。！？!?\r…―—─：:；;・♪※＊*'.indexOf(ch) >= 0) { close(i); continue; }
      if (pd > 0) continue;
      if (start < 0) start = i;
      if (!/\s/.test(ch)) {
        var ln = lines[line];
        if (qd > 0 || sd > 0) { ln.qlen++; if (ch === '、') ln.qcommas++; }
        else { ln.len++; narrLen++; if (ch === '、') { ln.commas++; narrCommas++; } }
      }
    }
    close(t.length);
    if (qd !== 0 || sd !== 0 || pd !== 0) broken = true;
    return { sents: sents, qsents: qsents, lines: lines, broken: broken, narrLen: narrLen, narrCommas: narrCommas };
  }

  function analyzeSentence(t, se, o) {
    var s = t.slice(se.s, se.e), parts = [], pos = [], b = 0, i;
    for (i = 0; i < s.length; i++) if (s.charAt(i) === '、') { parts.push(s.slice(b, i)); pos.push(se.s + i); b = i + 1; }
    parts.push(s.slice(b));
    var n = pos.length, len = s.replace(/\s/g, '').length, items = [], lens = [];
    for (i = 0; i < parts.length; i++) lens.push(parts[i].replace(/\s/g, '').length);
    for (i = 0; i < n; i++) {
      var L = parts[i].replace(/^[\s　]+/, ''), R = parts[i + 1].replace(/[\s　]+$/, ''), prevL = i > 0 ? parts[i - 1].replace(/^[\s　]+/, '') : '';
      var w = bound(L, R, o), c = w ? false : chop(L, R, i === 0, prevL, i === n - 1);
      items.push({ pos: pos[i], L: L, R: R, prevL: prevL, first: i === 0, last: i === n - 1, w: w, c: c, k: i });
    }
    return { items: items, n: n, len: len, parts: parts, lens: lens, line: se.line };
  }

  function planView(t, sc, o, out) {
    var A = [], cand = 0, i, j;
    for (i = 0; i < sc.sents.length; i++) { var a = analyzeSentence(t, sc.sents[i], o); A.push(a); for (j = 0; j < a.items.length; j++) if (a.items[j].w || a.items[j].c) cand++; }
    var wn = 0, wOnly = false;
    for (i = 0; i < A.length; i++) for (j = 0; j < A[i].items.length; j++) if (A[i].items[j].w) wn++;
    out.stats.cand = cand; out.stats.wcand = wn;
    if (o.forceGate === false) { out.gate.why = 'forced-off'; return; }
    if (o.forceGate === 'w') wOnly = true;
    else if (!o.noGate && !o.noTurnGate && o.forceGate !== true) {
      var why = sc.narrLen < o.turnMinLen ? 'short' : (sc.narrCommas * 100 / sc.narrLen < o.turnDens ? 'dens' : (cand < o.turnMinCand ? 'cand' : ''));
      if (why) { if (wn >= o.turnMinW) wOnly = true; else { out.gate.why = why; return; } }   /* 崩れた回ではないが、文節の途中の読点が turnMinW 以上ある回は W だけ外す */
    }
    out.gate.on = true; out.gate.mode = wOnly ? 'w' : 'full';
    for (i = 0; i < A.length; i++) {
      var a2 = A[i], it = a2.items, n = a2.n; if (!n) continue;
      var maxSeg = Math.max.apply(null, a2.lens);
      var dense = !wOnly && (o.noGate || (n >= o.sentMinCommas && n * 100 / a2.len >= o.sentDens) || (a2.len <= o.shortSentLen && maxSeg <= 6));
      var run = a2.lens[0];
      for (j = 0; j < n; j++) {
        var x = it[j], segLen = a2.lens[j + 1], drop = false, ty = '';
        if (x.w) { drop = true; ty = x.w; }
        else if (x.c && dense) { if (run + segLen <= o.maxRun) { drop = true; ty = 'C-chop'; } else out.stats.kept++; }
        if (drop) { out.idx.push(x.pos); out.types.push(ty); if (x.w) out.stats.w++; else out.stats.c++; run += segLen; }
        else run = segLen;
      }
    }
  }

  function planSend(t, sc, o, out) {
    var i, j, drops = {}, turnDens = sc.narrLen ? sc.narrCommas * 100 / sc.narrLen : 0;
    function put(x, ty) { drops[x.pos] = ty; }
    function runIfDropped(a, k) {   /* k 番目の読点を外したときの、読点なしの並びの長さ */
      var r = a.lens[k] + a.lens[k + 1], m;
      for (m = k - 1; m >= 0 && drops[a.items[m].pos]; m--) r += a.lens[m];
      for (m = k + 1; m < a.n && drops[a.items[m].pos]; m++) r += a.lens[m + 1];
      return r;
    }
    /* 行ごとに「外してよい順」で間引く。sents＝文の列、stat(ln)＝その行の { len, commas }、tDens＝回全体の読点/100 字 */
    function thin(sents, stat, tDens, tag) {
      var byLine = {}, i, j;
      for (i = 0; i < sents.length; i++) { var a = analyzeSentence(t, sents[i], o); (byLine[a.line] = byLine[a.line] || []).push(a); }
      for (var ln in byLine) {
        var L = stat(ln), arr = byLine[ln], left = L.commas, cands = [];
        for (i = 0; i < arr.length; i++) {
          var a1 = arr[i], rest = [];
          for (j = 0; j < a1.n; j++) { var x = a1.items[j]; if (x.w) { put(x, tag + x.w); left--; if (tag) out.stats.qw = (out.stats.qw || 0) + 1; else out.stats.w++; } else rest.push(j); }
          /* W を外した後のつながった区切りで「外してよい順」を決める */
          for (j = 0; j < rest.length; j++) {
            var k0 = rest[j], kp = j > 0 ? rest[j - 1] : -1, kn = j + 1 < rest.length ? rest[j + 1] : a1.n, m, mL = '', mR = '', mP = '';
            for (m = kp + 1; m <= k0; m++) mL += a1.parts[m];
            for (m = k0 + 1; m <= kn; m++) mR += a1.parts[m];
            if (j > 0) { var kpp = j > 1 ? rest[j - 2] : -1; for (m = kpp + 1; m <= kp; m++) mP += a1.parts[m]; }
            mL = mL.replace(/^[\s\u3000]+/, ''); mR = mR.replace(/[\s\u3000]+$/, ''); mP = mP.replace(/^[\s\u3000]+/, '');
            var x2 = a1.items[k0], cls = sendClass(mL, mR, j === 0, mP, j === rest.length - 1, x2.c && !never(mL, mR, j === 0, mP, j === rest.length - 1));
            if (cls < 99) cands.push({ a: a1, x: x2, cls: cls, wt: mL.length + Math.min(mR.length, 10) });
          }
        }
        var dens0 = L.len >= o.sendMinLineLen ? L.commas * 100 / L.len : tDens;
        if (!(o.noGate || (dens0 >= o.sendTrigger && tDens >= o.sendTurnTrigger)) || !L.len) continue;
        cands.sort(function (p, q) { return p.cls - q.cls || p.wt - q.wt || p.x.pos - q.x.pos; });
        for (i = 0; i < cands.length; i++) {
          var c = cands[i]; if (c.cls > o.sendMaxClass) break;
          if (c.cls > 1 && left * 100 / L.len <= o.target) break;   /* 1（刻み）は目標に届いていても外す。2 以上は目標まで */
          if (runIfDropped(c.a, c.x.k) > o.sendMaxRun) { out.stats.kept++; continue; }
          put(c.x, tag + 'S' + c.cls); left--; if (tag) out.stats.qc = (out.stats.qc || 0) + 1; else out.stats.c++;
        }
      }
    }
    /* 地の文 */
    thin(sc.sents, function (ln) { return sc.lines[ln]; }, turnDens, '');
    /* 「」の中も地の文と同じ決まりで（s3・s2） */
    if (o.quotesAsNarr) {
      var qL = 0, qC = 0; for (i = 0; i < sc.lines.length; i++) { qL += sc.lines[i].qlen; qC += sc.lines[i].qcommas; }
      thin(sc.qsents, function (ln) { return { len: sc.lines[ln].qlen, commas: sc.lines[ln].qcommas }; }, qL ? qC * 100 / qL : 0, 'Q');
    }
    /* 「」の中: W と、読点の多い台詞の C だけ */
    if (o.sendQuotes && !o.quotesAsNarr) for (i = 0; i < sc.qsents.length; i++) {
      var qa = analyzeSentence(t, sc.qsents[i], o), dq = qa.len ? qa.n * 100 / qa.len : 0;
      for (j = 0; j < qa.n; j++) {
        var y = qa.items[j];
        if (y.w) { put(y, 'Q' + y.w); out.stats.qw = (out.stats.qw || 0) + 1; }
        else if (y.c && qa.n >= 2 && dq >= o.quoteTrigger && y.L.length >= 2 && !PRON.test(y.L) && /(?:[をにでへの]|く|て|と|り)$/.test(y.L) && !RX_ENUM.test(y.R) && runIfDropped(qa, j) <= o.maxRun) { put(y, 'Q-chop'); out.stats.qc = (out.stats.qc || 0) + 1; }
      }
    }
    var keys = Object.keys(drops).map(Number).sort(function (p, q) { return p - q; });
    for (i = 0; i < keys.length; i++) { out.idx.push(keys[i]); out.types.push(drops[keys[i]]); }
    out.gate.on = keys.length > 0;
  }

  function plan(text, opt) {
    var o = {}, k; for (k in DEF) o[k] = DEF[k];
    var pre = opt && opt.level && LEVELS[opt.level]; if (pre) for (k in pre) o[k] = pre[k];
    if (opt) for (k in opt) o[k] = opt[k];
    if (LEVELS[o.level]) o.level = 'send';
    var t = String(text == null ? '' : text), out = { idx: [], types: [], gate: { on: false, why: '' }, stats: { w: 0, c: 0, cand: 0, kept: 0 }, level: o.level, ver: VER };
    if (t.indexOf('、') < 0) { out.gate.why = 'no-comma'; return out; }
    var sc = scan(t);
    out.gate.narrLen = sc.narrLen; out.gate.narrCommas = sc.narrCommas;
    out.gate.dens = sc.narrLen ? Math.round(sc.narrCommas * 1000 / sc.narrLen) / 10 : 0;
    if (sc.broken) { out.gate.why = 'broken-quote'; return out; }
    if (o.level === 'send') planSend(t, sc, o, out); else planView(t, sc, o, out);
    return out;
  }
  /* 崩れの測り方（#FUN1-61）。平均だけでなく「一部だけ崩れた回」を拾う。地の文＝「」『』（）と <say> の外。
     dens＝地の文の読点/100 字、win80Max＝地の文を 80 字の窓（10 字ずつずらす）で見たときの最大の読点/100 字（win40Max は 40 字の窓＝短い刻みの区間用）、
     s3Share＝読点が 3 個以上ある文の割合（%）、qDens＝「」の中の読点/100 字。 */
  function metrics(text, win) {
    var t = String(text == null ? '' : text), sc = scan(t), W = win || 80, i, s, n3 = 0, ns = 0;
    for (i = 0; i < sc.sents.length; i++) { s = t.slice(sc.sents[i].s, sc.sents[i].e).replace(/\s/g, ''); if (!s) continue; ns++; if (s.split('、').length - 1 >= 3) n3++; }
    /* 地の文の字の並び（空白とタグを除く。句点などの記号は数える＝統括の測り方と同じ分母）と、「」の中の字数 */
    var stream = '', qL = 0, qC = 0, qd = 0, pd = 0, ch, u = t.replace(/<[^>]*>/g, function (m) { return /^<say\b/i.test(m) ? '「' : (/^<\/say>/i.test(m) ? '」' : ''); });
    for (i = 0; i < u.length; i++) { ch = u.charAt(i);
      if (ch === '「' || ch === '『') { qd++; continue; } if (ch === '」' || ch === '』') { if (qd > 0) qd--; continue; }
      if (ch === '（' || ch === '(') { pd++; continue; } if (ch === '）' || ch === ')') { if (pd > 0) pd--; continue; }
      if (/\s/.test(ch) || pd > 0) continue;
      if (qd > 0) { qL++; if (ch === '、') qC++; } else stream += ch; }
    var nC = stream.split('、').length - 1;
    function winMax(Wn) { var mx = 0, at = 0, c, i2;
      if (stream.length >= Wn) { for (i2 = 0; ; i2 += 10) { if (i2 + Wn > stream.length) i2 = stream.length - Wn; c = stream.slice(i2, i2 + Wn).split('、').length - 1; if (c > mx) { mx = c; at = i2; } if (i2 + Wn >= stream.length) break; } mx = mx * 100 / Wn; }
      else if (stream.length >= Wn / 2) mx = nC * 100 / stream.length;
      return [mx, at]; }
    var w80 = winMax(W), w40 = winMax(40), r1 = function (x) { return Math.round(x * 10) / 10; };
    return { narrLen: stream.length, commas: nC, dens: stream.length ? r1(nC * 100 / stream.length) : 0, win80Max: r1(w80[0]), win80Text: stream.slice(w80[1], w80[1] + 60), win40Max: r1(w40[0]), win40Text: stream.slice(w40[1], w40[1] + 40),
      sents: ns, sents3: n3, s3Share: ns ? r1(n3 * 100 / ns) : 0, qLen: qL, qCommas: qC, qDens: qL ? r1(qC * 100 / qL) : 0, broken: sc.broken };
  }
  function apply(text, idx) {
    var t = String(text == null ? '' : text); if (!idx || !idx.length) return t;
    var out = '', b = 0;
    for (var i = 0; i < idx.length; i++) { if (t.charAt(idx[i]) !== '、') throw new Error('punct-rule: not a comma at ' + idx[i]); out += t.slice(b, idx[i]); b = idx[i] + 1; }
    return out + t.slice(b);
  }
  function tidy(text, opt) { var p = plan(text, opt); return { text: apply(text, p.idx), plan: p }; }
  var api = { plan: plan, apply: apply, tidy: tidy, metrics: metrics, LEVELS: LEVELS, scan: scan, bound: bound, chop: chop, never: never, sendClass: sendClass, joinsIntoWord: joinsIntoWord, hasSegmenter: function () { return !!segmenter(); }, DEF: DEF, ver: VER };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.__punctRule = api;
})(typeof window !== 'undefined' ? window : globalThis);
