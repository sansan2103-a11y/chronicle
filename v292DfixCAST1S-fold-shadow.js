/* =====================================================================
 * v292DfixCAST1S-fold-shadow.js — キャラ一覧の「???」仮の行を畳む案（F1b）の影モード（2026-12-11・GPT #FUN1-37 Q1）
 * ---------------------------------------------------------------------
 * ■なぜ: A2 の 100 ターン試験で、名前の無い同じ存在（幽霊の少女）が一覧に 2〜3 行並んだ。
 *   そのうち「女の子（未確認）」「少女（未確認）」のような行は、話者が「???」の台詞から fix145（fix487 の仮の行）が
 *   そのターンの本文の語で作る。これを既にある未登録の行（女の子）に畳む案 F1b を、まず記録だけで測る。
 * ■影モード: 一覧の表示・保存データ・人物 ID・会話ログは 1 つも変えない。fix145 が仮の行を作る直前に、
 *   「畳むとしたら畳むか・畳まないならなぜか」を判定して、メモリ上の数と直近 20 件（呼び名はハッシュ）だけを残す。
 *   localStorage・サーバー・AI には何も書かない・送らない。
 * ■「候補の行がちょうど 1 行」は同一人物の証明にしない（#FUN1-37）。畳む判定には次をすべて要る:
 *   (1) 候補がちょうど 1 行（同じ核の語、または 女の子/少女/娘 のような同じ年齢・性別の型の語の行。型の語そのものの行だけ）
 *   (2) 別人と読める印が無い:
 *       co-speak   … 候補の行の名前が、同じターンに別の台詞の話者として出ている（同じ場に 2 人いる）
 *       plural     … そのターンの本文に「もう一人の／別の／二人の／三人の／ほかの …（核の語）」がある
 *       depicted   … 仮の行のラベルの語が、写真・アルバム・絵・名札・記事・手紙・看板・画面 の文の中にしか出てこない（写っている人・書かれた人）
 *       nonspeech  … 台詞の中身が「〜にて」・年月日・題名のような、声に出した言葉でない形
 *   (3) 同じ存在だという印が本文にある: 台詞と同じ段落か前後 1 段落に、候補の行の名前（または核の語）が「〜の声」「〜が」「〜は」の形で出る
 *   (2) に当たれば veto、(3) が無ければ insufficient（畳まない）。
 * ■鍵: 既定 ON（記録だけ）。kill: localStorage v292DfixCAST1SOff='1'。
 * ■診断: window.__v292DfixCAST1S.stats() / .recent() / .evaluate(ctx)（純関数・node で試験できる）
 * ===================================================================== */
(function (root) {
  'use strict';
  if (!root || root.__v292DfixCAST1S) return;
  var VER = 'cast1s-20261211-r1';
  function off() { try { return root.localStorage.getItem('v292DfixCAST1SOff') === '1'; } catch (e) { return true; } }
  var ST = { ver: VER, seen: 0, wouldFold: 0, veto: 0, insufficient: 0, noCandidate: 0, multiCandidate: 0, reasons: {}, err: 0 };
  var RING = [];

  /* 呼び名は記録に平文で残さない（FNV-1a 32bit の先頭 8 桁） */
  function h(s) { s = String(s == null ? '' : s); var x = 0x811c9dc5; for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 0x01000193) >>> 0; } return 'h:' + ('0000000' + x.toString(16)).slice(-8); }
  function cls(x) { x = String(x || ''); if (/^(女の子|少女|娘|女児)$/.test(x)) return 'girl'; if (/^(男の子|少年|男児)$/.test(x)) return 'boy'; if (/^(女|女性|婦人)$/.test(x)) return 'woman'; if (/^(男|男性)$/.test(x)) return 'man'; if (/^(老人|老爺)$/.test(x)) return 'oldman'; if (/^老婆$/.test(x)) return 'oldwoman'; return ''; }
  function coreOf(label) { var x = String(label || '').replace(/（未確認）\s*$/, ''); if (/^（.*）$/.test(x)) return ''; x = x.replace(/^(若い|幼い|年老いた|背の高い|小柄な|長身の|痩せた|大柄な|中年の|初老の)/, ''); return x.trim(); }
  function esc(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function plain(t) { return String(t || '').replace(/<[^>]+>/g, ' ').replace(/、/g, ''); }   /* 「三人の、少女」のような読点の崩れも読む */
  var DEPICT = /写真|写って|写った|アルバム|絵|肖像|ポスター|名札|記事|手紙|看板|画面|映像|名簿|卒業|墓|碑/;
  function sentencesWith(text, word) { var out = []; String(text).split(/[。！？\n]/).forEach(function (s) { if (s.indexOf(word) >= 0) out.push(s); }); return out; }
  function allWordsOf(c) { var k = cls(c); if (!k) return [c]; return ({ girl: ['女の子', '少女', '娘'], boy: ['男の子', '少年'], woman: ['女性', '婦人'], man: ['男性'], oldman: ['老人'], oldwoman: ['老婆'] })[k] || [c]; }

  /* ctx = { label, rawWho, turn:{narrative,_convSays,_convSayMeta}, si, rows:[{name}], turns:[...], gidx }
     戻り値 { outcome:'would-fold'|'veto'|'insufficient'|'no-candidate'|'multi-candidate', reason, cand } */
  function evaluate(ctx) {
    var label = ctx.label, core = coreOf(label);
    if (!core) return { outcome: 'no-candidate', reason: 'no-core' };
    var rows = (ctx.rows || []).filter(function (r) { return r && !r.provisional && r.name; });
    var cands = rows.filter(function (r) { return r.name === core || (cls(r.name) && cls(r.name) === cls(core)); });
    if (!cands.length) return { outcome: 'no-candidate', reason: 'none' };
    if (cands.length > 1) return { outcome: 'multi-candidate', reason: 'n=' + cands.length };
    var cand = cands[0].name, t = ctx.turn || {}, narr = String(t.narrative || ''), pn = plain(narr);
    var says = Array.isArray(t._convSays) ? t._convSays : [], meta = Array.isArray(t._convSayMeta) ? t._convSayMeta : [];
    var card = says[ctx.si] || {};
    /* (2) 別人と読める印 */
    for (var i = 0; i < says.length; i++) { if (i !== ctx.si && says[i] && String(says[i].who || '').trim() === cand) return { outcome: 'veto', reason: 'co-speak', cand: cand }; }
    var words = allWordsOf(core); if (words.indexOf(cand) < 0) words.push(cand);
    for (var w = 0; w < words.length; w++) { if (new RegExp('(もう一人|もうひとり|別|二人|ふたり|三人|四人|数人|ほか|他)の?\\s*' + esc(words[w])).test(pn)) return { outcome: 'veto', reason: 'plural', cand: cand }; }
    var lw = sentencesWith(pn, core);
    if (lw.length && lw.every(function (s) { return DEPICT.test(s); })) return { outcome: 'veto', reason: 'depicted', cand: cand };
    var say = String(card.say || '');
    if (/にて$|^[^「」、。！？…]{0,30}(年|月|日)$/.test(say.replace(/[」』\s]+$/, '')) || (!/[。！？…ぁ-ん]/.test(say) && /[一-龥]{2,}\s+[一-龥]/.test(say))) return { outcome: 'veto', reason: 'nonspeech', cand: cand };
    /* (3) 同じ存在だという印（台詞の段落と前後 1 段落） */
    var m = meta[ctx.si] || {}, pi = (typeof m.paragraphIndex === 'number') ? m.paragraphIndex : -1;
    if (pi < 0) return { outcome: 'insufficient', reason: 'no-position', cand: cand };
    var paras = narr.split('\n'), near = plain([paras[pi - 1], paras[pi], paras[pi + 1]].filter(function (x) { return x != null; }).join('\n'));
    var pos = false;
    for (var k = 0; k < words.length && !pos; k++) { if (new RegExp(esc(words[k]) + '(の声|の口|が|は|も)').test(near)) pos = true; }
    if (!pos) return { outcome: 'insufficient', reason: 'no-link-near-line', cand: cand };
    return { outcome: 'would-fold', reason: 'near-line-' + (cand === core ? 'same-core' : 'same-class'), cand: cand };
  }

  var lastKey = '';
  function observe(ctx) {
    if (off()) return null;
    try {
      var r = evaluate(ctx);
      var key = (ctx.gidx | 0) + ':' + (ctx.si | 0) + ':' + h(ctx.label);   /* 一覧を開くたびに同じ台詞を数え直さない（同じ組は 1 回） */
      if (observe.seenKeys[key]) return r; observe.seenKeys[key] = 1;
      ST.seen++;
      var o = r.outcome; if (o === 'would-fold') ST.wouldFold++; else if (o === 'veto') ST.veto++; else if (o === 'insufficient') ST.insufficient++; else if (o === 'no-candidate') ST.noCandidate++; else ST.multiCandidate++;
      ST.reasons[o + ':' + r.reason] = (ST.reasons[o + ':' + r.reason] || 0) + 1;
      RING.push({ turn: (ctx.gidx | 0) + 1, outcome: o, reason: r.reason, label: h(ctx.label), cand: r.cand ? h(r.cand) : null });
      if (RING.length > 20) RING.shift();
      return r;
    } catch (e) { ST.err++; return null; }
  }
  observe.seenKeys = {};
  root.__v292DfixCAST1S = { ver: VER, on: function () { return !off(); }, observe: observe, evaluate: evaluate, stats: function () { return JSON.parse(JSON.stringify(ST)); }, recent: function () { return RING.slice(); }, hash: h, _reset: function () { RING.length = 0; observe.seenKeys = {}; for (var k in ST) if (typeof ST[k] === 'number') ST[k] = 0; ST.reasons = {}; } };
})(typeof window !== 'undefined' ? window : this);
