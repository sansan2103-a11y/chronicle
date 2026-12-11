/* ★A2READ1（2026-12-11・GPT #FUN1-31 GO_WITH_FIXES・kill: localStorage v292DfixA2READ1Off='1'）
 * 手直し版（A2）の物語で、AI が書いた新しい回の本文の読点を、保存の前に 1 回だけならす。★既定 OFF（有効にするかは別の判断・#FUN1-33 ⑤）。ON は v292DfixA2READ1On='1'。
 * - 有効になる条件: A2SEND1 の active() と同じ（物語の scene.a2send === 1・Owner・A2SEND1 の kill が無い）＋ この kill が無い。
 * - 入口: index.html の TURN_COMMIT で S.save() の直前に呼ばれる __v292Dfix458.cleanTurn(turn) を包む（ダッシュの清書の後に動く）。
 *   対象は今 S.turns の末尾に積まれた新しい回の turn.narrative だけ。入力（playerText）・会話ログ（_convSays）・状態・plan・過去の回には触れない（遡って直さない）。
 * - 規則は PUNCT1 と同じ 1 つ（A2SEND1 の punct.line・規則 B・GPT #FUN1-33）: 「」『』の外の地の文で、1 行 40 字以上・読点 100 字あたり 12 以上・不自然な読点 3 以上の行だけ、
 *   直前の区切りが 6 字未満で助詞で終わる（または 2 字以下）・前後が接続の語でない・並べた語でない読点だけを外す。値は A2SEND1 の PC・PART。
 * - 「」『』の深さは PUNCT1 と同じく前の行から持ち越す（閉じない「があれば、そこから後ろは変えない）。PUNCT1 との違い（安全側だけ）:
 *   ① 印（<say>・<state>・<react> など < > を含む行・その印が広がる行）は 1 字も変えない
 *   ② 同じ行に規則を変化が無くなるまで当てる（2 回当てても 1 回と同じ＝冪等。保存後の本文に PUNCT1 を当てても変わらない）。
 * - 置き換える前に「違いは外した 、 だけ・「」『』の中の文字と印は同じ」を機械で確かめ、合わなければ元のまま。
 * - 記録はメモリの件数だけ（本文は持たない）。検証口: window.__v292DfixA2READ1.stats() / .smoothText(文字列)
 */
(function(){
  var G = window;
  if (G.__v292DfixA2READ1) return;
  var VER = 'a2read1-20261211b';
  var MAX_PASS = 8;   /* 1 行に規則を当てる回数の上限（読点を外すだけなので必ず止まる。上限に届いたら元の行のまま） */
  var st = { ver: VER, hooked: 0, calls: 0, killed: 0, notEnabled: 0, inactive: 0, notLast: 0, dup: 0, noText: 0, turns: 0, unchanged: 0, lines: 0, commas: 0, multiPass: 0, skippedMarkupLines: 0, verifyFail: 0, noConv: 0, noRule: 0, err: 0, last: null };
  var seen = (typeof WeakSet === 'function') ? new WeakSet() : null;
  function ls(k){ try { return G.localStorage.getItem(k); } catch(e){ return null; } }
  /* ★#FUN1-33 ⑤: 保存の前の整えは、PUNCT1 とは別に有効化を決める。決まるまでは既定 OFF（DEFAULT_ON=false）。
     試験の端末だけ localStorage v292DfixA2READ1On='1' で ON。kill（v292DfixA2READ1Off='1'）がいつも勝つ。 */
  var DEFAULT_ON = false;
  function killed(){ return ls('v292DfixA2READ1Off') === '1'; }
  function enabled(){ return !killed() && (DEFAULT_ON || ls('v292DfixA2READ1On') === '1'); }
  function rule(){ var A = G.__v292DfixA2SEND1; return (A && A.punct && typeof A.punct.line === 'function') ? A.punct.line : null; }
  function isQ(ch){ return ch === '「' || ch === '『'; }
  function isQc(ch){ return ch === '」' || ch === '』'; }
  function depthAfter(line, d){ for (var i = 0; i < line.length; i++){ var ch = line.charAt(i); if (isQ(ch)) d++; else if (isQc(ch) && d > 0) d--; } return d; }
  /* 印に触れている行（< か > を含む行・<say>…</say>／<react>…</react>／<…> が広がる行） */
  function markupLines(text, starts){
    var hit = {}, spans = [], m, res = [/<say\b[^>]*>[\s\S]*?<\/say>/gi, /<react\b[^>]*>[\s\S]*?<\/react>/gi, /<[^>]*>/g];
    res.forEach(function(re){ re.lastIndex = 0; while ((m = re.exec(text))){ spans.push([m.index, m.index + m[0].length]); if (!m[0].length) re.lastIndex++; } });
    spans.forEach(function(s){ for (var i = 0; i < starts.length; i++){ var a = starts[i], b = (i + 1 < starts.length) ? starts[i + 1] - 1 : text.length; if (s[0] <= b && s[1] > a) hit[i] = 1; } });
    return hit;
  }
  /* 「」『』の中の文字（行をまたいで数える）と印の並び。置き換えの前後で同じでなければならない */
  function insideChars(text){ var d = 0, o = ''; for (var i = 0; i < text.length; i++){ var ch = text.charAt(i); if (isQ(ch)){ d++; continue; } if (isQc(ch)){ if (d > 0) d--; continue; } if (d > 0) o += ch; } return o; }
  function tagSeq(text){ return (text.match(/<[^>]*>/g) || []).join('\u0001'); }
  /* b は a から 、 を外しただけか。外した数を返す（違えば -1） */
  function removedOnly(a, b){ var i = 0, j = 0, rm = 0; while (i < a.length){ if (j < b.length && a.charCodeAt(i) === b.charCodeAt(j)){ i++; j++; continue; } if (a.charAt(i) === '、'){ i++; rm++; continue; } return -1; } return j === b.length ? rm : -1; }

  /* 本文 1 つをならす（判定・書き込みはしない純粋な関数）。返り値 { text, lines, commas, passes, skipped, ok } */
  function smoothText(text){
    var L = rule(); if (typeof text !== 'string') return { text: text, lines: 0, commas: 0, passes: 0, skipped: 0, ok: false, why: 'not-string' };
    if (!L) return { text: text, lines: 0, commas: 0, passes: 0, skipped: 0, ok: false, why: 'no-rule' };
    var lines = text.split('\n'), starts = [], p = 0;
    for (var i = 0; i < lines.length; i++){ starts.push(p); p += lines[i].length + 1; }
    var mk = markupLines(text, starts), first = -1, last = -1;
    /* 送る写しの頭と末尾: 印だけの行（<state> など・untag で消える）と空白だけの行を除いた、最初と最後の行 */
    for (var k = 0; k < lines.length; k++){ if (/\S/.test(lines[k].replace(/<react\b[^>]*>[\s\S]*?<\/react>/gi, '').replace(/<[^>]*>/g, ''))){ if (first < 0) first = k; last = k; } }
    var d = 0, nLines = 0, passes = 0, skipped = 0, noConv = 0, out = [];
    for (var j = 0; j < lines.length; j++){ var line = lines[j], d0 = d;
      d = depthAfter(line, d0);
      if (mk[j]){ if (line.indexOf('、') >= 0) skipped++; out.push(line); continue; }
      /* A2SEND1 は送る写しを untag（全体の頭と末尾の空白を落とす）してから行ごとに見る。最初と最後の行は同じ形で判定する */
      var lead = '', trail = '', view = line;
      if (j === first){ lead = (/^\s*/.exec(view) || [''])[0]; view = view.slice(lead.length); }
      if (j === last){ trail = (/\s*$/.exec(view) || [''])[0]; view = view.slice(0, view.length - trail.length); }
      var cur = view, n = 0, conv = false;
      while (n < MAX_PASS){ var r = L(cur, d0); if (r.s === cur){ conv = true; break; } cur = r.s; n++; }
      if (!conv){ noConv++; out.push(line); continue; }
      if (cur !== view){ nLines++; if (n > passes) passes = n; out.push(lead + cur + trail); } else out.push(line);
    }
    var res = out.join('\n');
    if (res === text) return { text: text, lines: 0, commas: 0, passes: 0, skipped: skipped, noConv: noConv, ok: true };
    var rm = removedOnly(text, res);
    if (rm <= 0 || insideChars(text) !== insideChars(res) || tagSeq(text) !== tagSeq(res)) return { text: text, lines: 0, commas: 0, passes: 0, skipped: skipped, noConv: noConv, ok: false, why: 'verify' };
    return { text: res, lines: nLines, commas: rm, passes: passes, skipped: skipped, noConv: noConv, ok: true };
  }
  function getS(){ try { return typeof G.__chronicleGetState === 'function' ? G.__chronicleGetState('a2read1') : null; } catch(e){ return null; } }
  function active(){ var A = G.__v292DfixA2SEND1; try { return !!(A && typeof A.active === 'function' && A.active(true)); } catch(e){ return false; } }
  function apply(t){
    st.calls++;
    if (killed()){ st.killed++; return; }
    if (!enabled()){ st.notEnabled++; return; }
    if (!active()){ st.inactive++; return; }
    var S = getS(), tt = S && S.turns; if (!tt || !tt.length || tt[tt.length - 1] !== t){ st.notLast++; return; }   /* 今積まれた新しい回だけ */
    if (seen){ if (seen.has(t)){ st.dup++; return; } seen.add(t); }
    if (!t || typeof t.narrative !== 'string'){ st.noText++; return; }
    var r = smoothText(t.narrative);
    st.skippedMarkupLines += r.skipped || 0; if (r.noConv) st.noConv += r.noConv;
    if (!r.ok){ if (r.why === 'verify') st.verifyFail++; else if (r.why === 'no-rule') st.noRule++; st.last = { t: Date.now(), ok: false, why: r.why }; return; }
    if (r.text === t.narrative){ st.unchanged++; st.last = { t: Date.now(), ok: true, lines: 0, commas: 0 }; return; }
    t.narrative = r.text; st.turns++; st.lines += r.lines; st.commas += r.commas; if (r.passes > 1) st.multiPass++;
    st.last = { t: Date.now(), ok: true, lines: r.lines, commas: r.commas, passes: r.passes };
  }
  function hook(){
    var F = G.__v292Dfix458; if (!F || typeof F.cleanTurn !== 'function') return false;
    if (F.cleanTurn.__a2read1) return true;
    var orig = F.cleanTurn;
    var w = function(t){ var r = orig.apply(this, arguments); try { apply(t); } catch(e){ st.err++; } return r; };
    w.__a2read1 = 1; F.cleanTurn = w; st.hooked++; return true;
  }
  if (!hook()){ try { G.addEventListener('DOMContentLoaded', hook); G.addEventListener('load', hook); } catch(e){} }
  G.__v292DfixA2READ1 = { ver: VER, stats: function(){ return JSON.parse(JSON.stringify(st)); }, smoothText: smoothText, off: killed, enabled: enabled, active: active, hooked: function(){ return !!(G.__v292Dfix458 && G.__v292Dfix458.cleanTurn && G.__v292Dfix458.cleanTurn.__a2read1); } };
})();
