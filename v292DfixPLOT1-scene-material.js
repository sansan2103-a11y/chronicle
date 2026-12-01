/* v292DfixPLOT1-scene-material.js（2026-12-01・試験専用・既定 OFF＝送信バイト同一）
 * ─ 展開の材料を、その回だけ・入力のそばに渡す ─
 * 背景（台帳 2696）: 11-30〜12-01 の 5 つの試験（言い換え 3・渡す本文の量・上位の AI）はどれも 1 回分の書きぶりを動かす試みで、Owner が感じる差は出なかった。
 *   11-26 の見本の分析で挙げた向こうの強み「同席者が自分の目的で動く・前の出来事が形を変えて帰ってくる・入力が無くても理由のある出来事が起きる」は未着手。
 *   コード読み・実際の送信の控え: 人物の今の様子（<state> の 本能・目的・未解決）は sys の状態の欄で毎回届いている（古いものは「N ターン前の様子」の印つき）。書き方の約束にも
 *   「自分の目的で小さく動く」「前の場面で起きたことは消えない」があり、「続きを書く」の回は sys の【続きを書く】と user の「局面が一つ動くところまで」がすでに世界の側を動かせと言っている。
 *   足りないのは、入力のそばにある具体的な材料（11-30 の実測: 入力のそばの具体的な言葉には従う）。とくに「前にあったこと」は、どれを戻すかを誰も指名していない
 *   （earlierFacts の決まりは「食い違わせないためだけに使う。本文で振り返り・言い換え・引用をしない」）。
 * 鍵: localStorage v292DfixPLOT1On='1'。kill v292DfixPLOT1Off='1'。鍵が無ければ parsed をそのまま返す（数だけ数える・文面は持たない）。
 *   user JSON の deltaInstruction の直前に sceneMaterial { rule, items }。items は最大 4 行・合計 200 字まで。何も無ければキーを足さない。「続きを書く」の回は rule に 1 文足す。
 *       ・望み（最大 2 行）: 直前の本文に名前が出ている主人公以外の人物について、<state> の 目的（無ければ 本能、無ければ人物カードの coreDesire）。
 *         「指示を待つ・見守る」だけの値は載せない。「名前がいま望んでいること：…」
 *       ・前にあったこと（最大 2 行）: recentScenes より前の回のプレイヤーの入力（「続きを書く」は除く・46 字まで）。頼み・預けた物・約束などの語がある入力を優先し、
 *         その入力の言葉（人名を除く 2 字以上の漢字・カタカナの並び）が直前の本文にもう出ているもの＝いま動いている話は外す。「前にあったこと（N 回前）：…」
 *       ・<state> の 未解決 があれば「名前が抱えていること：…」（前にあったことの枠を使う）
 *   deltaInstruction には触れない（GPT #127-YP: これ以上伸ばさない）。
 * 書かないもの: localStorage・S・保存・sys。追加の AI 呼び出しなし。 */
(function(){
  'use strict';
  if (typeof window === 'undefined' || window.__v292DfixPLOT1) return;
  var VER = 'plot1-20261201-a';
  var CONT_TEXT = '続きを自然に進めてください。';
  var MAX_TOTAL = 200, MAX_WANT = 44, MAX_PAST = 46;
  var RULE = 'sceneMaterial は、この回に使ってよい材料（使わなくてもよい）。場にいる人物は、自分の望みのために、入力の結果のあとで 1 つ小さく動いてよい。「前にあったこと」は、結果や続きとして今の場面に現れてよい（思い出話や説明にしない）。主人公の行動・台詞・決断は決めない。';
  var RULE_CONT = '今回は「続きを書く」の回。局面を動かす出来事は、まずここから 1 つ選ぶ。';
  var RX_WAIT = /待つ|待って|待ちたい|指示|従う|従い|見守|様子を見/;
  var RX_THREAD = /約束|あとで|後で|預|借り|貸し|渡し|隠し|頼ん|頼む|命じ|調べ|探し|探せ|確かめ|電話|連絡|待たせ|待って|呼ん|呼べ|戻っ|報告|開けるな|鍵|手紙|封筒|写真|金|薬|明日|今夜/;
  var RX_TOKEN = /[一-龥々]{2,}|[ァ-ヶー]{2,}/g;
  var st = { calls: 0, withItems: 0, err: 0, log: [] };
  function ls(k){ try { return localStorage.getItem(k); } catch(e){ return null; } }
  function mode(){ if (ls('v292DfixPLOT1Off') === '1') return ''; return ls('v292DfixPLOT1On') === '1' ? '1' : ''; }
  function str(v){ return (v == null) ? '' : String(v); }
  function clip(s, n){ s = str(s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function narr(t){ if (!t) return ''; var n = t.narrative; return Array.isArray(n) ? n.join('') : str(n); }
  function nameParts(name){ var out = [], s = str(name).trim(); if (!s) return out; out.push(s); s.split(/[\s　・]+/).forEach(function(p){ if (p && out.indexOf(p) < 0) out.push(p); }); return out; }
  function mentions(text, name){ var ps = nameParts(name); for (var i = 0; i < ps.length; i++) if (ps[i] && text.indexOf(ps[i]) >= 0) return true; return false; }
  function storeOf(name){ try { var S7 = window.__v292Dfix77Store; if (!S7) return null; if (S7[name]) return S7[name]; var ps = nameParts(name), ks = Object.keys(S7); for (var i = 0; i < ks.length; i++){ var kp = nameParts(ks[i]); for (var j = 0; j < ps.length; j++) if (ps[j].length >= 2 && kp.indexOf(ps[j]) >= 0) return S7[ks[i]]; } } catch(e){} return null; }
  function placeholder(v){ try { var Q = window.__v292DfixSTATEQ1; return !!(Q && typeof Q.isPlaceholder === 'function' && Q.isPlaceholder(v)); } catch(e){ return false; } }
  function build(parsed, state){
    var out = { wants: [], past: [], cont: false };
    var turns = (state && Array.isArray(state.turns)) ? state.turns : [];
    var inp = (parsed && parsed.currentInput) || {};
    out.cont = str(inp.text).trim() === CONT_TEXT;
    if (!turns.length) return out;
    var lastText = narr(turns[turns.length - 1]);
    var hero = str(parsed && parsed.cast && parsed.cast.protagonist && parsed.cast.protagonist.name);
    var npcs = (parsed && parsed.cast && Array.isArray(parsed.cast.npcs)) ? parsed.cast.npcs : [];
    var names = [];
    npcs.forEach(function(n){ var nm = str(n && n.name).trim(); if (nm && nm !== hero && names.indexOf(nm) < 0) names.push(nm); });
    /* 望み: 直前の本文に出ている人物・<state> の目的を優先・無ければカードの coreDesire */
    var wants = [];
    npcs.forEach(function(n){
      var nm = str(n && n.name).trim(); if (!nm || nm === hero || !mentions(lastText, nm)) return;
      var s7 = storeOf(nm), mo = s7 ? str(s7.mokuteki || s7['目的']).trim() : '', src = 'state';
      if (!mo || placeholder(mo) || RX_WAIT.test(mo)) mo = s7 ? str(s7.honno || s7['本能']).trim() : '';
      if (!mo || placeholder(mo) || RX_WAIT.test(mo)) { mo = str(n && n.coreDesire).trim(); src = 'card'; }
      if (!mo) return;
      var short = nameParts(nm).pop();
      wants.push({ line: short + 'がいま望んでいること：' + clip(mo, MAX_WANT), src: src });
    });
    wants.sort(function(a, b){ return (a.src === 'state' ? 0 : 1) - (b.src === 'state' ? 0 : 1); });
    out.wants = wants.slice(0, 2);
    /* 前にあったこと: recentScenes（直近 2 回）より前のプレイヤーの入力 */
    var nameTok = {}; names.concat([hero]).forEach(function(nm){ nameParts(nm).forEach(function(p){ nameTok[p] = 1; }); });
    var cand = [];
    for (var i = turns.length - 3; i >= 0; i--){
      var t = turns[i], pt = str(t && t.playerText).trim();
      if (!pt || pt === CONT_TEXT || (t && t.inputKind === 'cont')) continue;
      var toks = (pt.match(RX_TOKEN) || []).filter(function(x){ return !nameTok[x]; });
      var active = false; for (var k = 0; k < toks.length; k++) if (lastText.indexOf(toks[k]) >= 0) { active = true; break; }
      if (active) continue;
      cand.push({ ago: turns.length - i, text: pt, score: (RX_THREAD.test(pt) ? 2 : 0) + (toks.length ? 1 : 0) });
    }
    cand.sort(function(a, b){ return (b.score - a.score) || (a.ago - b.ago); });
    var past = [];
    cand.forEach(function(c){ if (past.length < 2 && c.score >= 2) past.push({ line: '前にあったこと（' + c.ago + ' 回前）：' + clip(c.text, MAX_PAST), src: 'input' }); });
    if (past.length < 2) npcs.forEach(function(n){
      if (past.length >= 2) return; var nm = str(n && n.name).trim(); if (!nm || nm === hero) return;
      var s7 = storeOf(nm), mi = s7 ? str(s7.mikaiketsu || s7['未解決']).trim() : ''; if (!mi || placeholder(mi)) return;
      past.push({ line: nameParts(nm).pop() + 'が抱えていること：' + clip(mi, MAX_WANT), src: 'state' });
    });
    out.past = past;
    return out;
  }
  function itemsOf(b){
    var lines = [], total = 0;
    b.wants.concat(b.past).forEach(function(x){ if (total + x.line.length <= MAX_TOTAL) { lines.push(x.line); total += x.line.length; } });
    return lines;
  }
  function apply(parsed, state){
    try {
      st.calls++;
      var m = mode(), b = build(parsed, state), items = itemsOf(b);
      var turnNo = (state && Array.isArray(state.turns)) ? state.turns.length + 1 : 0;
      var rec = { t: turnNo, cont: b.cont, wants: b.wants.length, wantsState: b.wants.filter(function(x){ return x.src === 'state'; }).length, past: b.past.length, pastInput: b.past.filter(function(x){ return x.src === 'input'; }).length, chars: items.join('').length, mode: m };
      if (m) rec.items = items.slice();   /* 文面は鍵が入っているときだけ持つ（画面にも保存にも出さない・メモリの中だけ） */
      if (!m) { push(rec); return parsed; }
      var o = parsed;
      if (items.length){
        o = {}; var placed = false, k;
        var rule = RULE + (b.cont ? RULE_CONT : '');
        for (k in parsed){ if (!Object.prototype.hasOwnProperty.call(parsed, k) || k === 'sceneMaterial') continue; if (k === 'deltaInstruction' && !placed){ o.sceneMaterial = { rule: rule, items: items }; placed = true; } o[k] = parsed[k]; }
        if (!placed) o.sceneMaterial = { rule: rule, items: items };
        st.withItems++;
      }
      push(rec);
      return o;
    } catch(e){ st.err++; return parsed; }
  }
  function push(r){ st.log.push(r); if (st.log.length > 80) st.log.shift(); }
  window.__v292DfixPLOT1 = { VER: VER, mode: mode, on: function(){ return !!mode(); }, apply: apply, core: { build: build, itemsOf: itemsOf, RULE: RULE, RULE_CONT: RULE_CONT },
    status: function(){ return { ver: VER, mode: mode(), calls: st.calls, withItems: st.withItems, err: st.err, log: st.log.slice() }; } };
})();
