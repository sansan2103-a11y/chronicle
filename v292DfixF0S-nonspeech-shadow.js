/* =====================================================================
 * v292DfixF0S-nonspeech-shadow.js — 「声に出した台詞ではない」引用の行方を数える影モード（F0'・2026-12-11・GPT #FUN1-37 Q3 / #FUN1-38 Q3）
 * ---------------------------------------------------------------------
 * ■なぜ: A2 の記録係は、看板・写真の裏書き・手紙のような「声に出していない「」」に who="なし" と答える。
 *   今はそれを「話者不明」と同じに扱い、<say who="???"> の会話カードにする（LEAN1 fillOne）。
 *   また本文が 120 字未満のターンでは記録係そのものが呼ばれず、印の無い「」は後段（fix464 など）の推定に任される。
 *   「非発話」と「話者不明」を分ける前に、いま実際にどうなっているかを数える（変更はしない）。
 * ■やること（記録だけ・メモリだけ）:
 *   LEAN1 が 2 か所から知らせる（どちらも 1 行の呼び出し・戻り値は使わない）:
 *     noteNone(引用) … 記録係がその「」に who="なし"（無し）と答えた
 *     noteSkip(本文の長さ, 引用の一覧) … 本文が短く、記録係を呼ばなかった
 *   ターンが確定したら（S.turns が増えたら）その「」のカードを探し、確定直後と 4 秒後の 2 回見る:
 *     card: none（カード無し）/ unk（???・不明）/ reg（登録人物の札）/ other（登録されていない名前の札）
 *     by:   fix464（say-tag-promoted）/ tag（記録係の印のまま）/ その他の sourceKind
 *     later: 確定直後から 4 秒後までに札が変わった（fix469・fix620・SPKQ1 など後段が触った）。そのあいだの fix469・fix620 の数の増えも残す。
 *   残すのは数だけ（と直近 20 件の 分類・ハッシュ）。引用の文・名前は残さない。localStorage・サーバー・AI には何も書かない。
 *   判定を待つあいだだけ、引用の文をメモリに持つ（判定したら捨てる）。待っている間にアカウント（ログアウト・ログイン・別のアカウント）か
 *   物語（この画面の物語の鍵・URL の story）が変わったら、待っている分を判定せずにすぐ捨てる（dropped に数だけ足す・FUN1-39 Q3-a(2)）。
 * ■しないこと: 本文・会話カード・保存・送信・表示を 1 つも変えない（読むだけ）。
 * ■鍵: 既定 ON（記録だけ）。kill: localStorage v292DfixF0SOff='1'（LEAN1 の呼び出しは何もしなくなる）。
 * ■診断: window.__v292DfixF0S.stats() / .recent() / .flush()（待っている分をいますぐ判定）
 * ===================================================================== */
(function (root) {
  'use strict';
  if (!root || root.__v292DfixF0S) return;
  var VER = 'f0s-20261211-r1';
  var SETTLE = 4000;
  function off() { try { return root.localStorage.getItem('v292DfixF0SOff') === '1'; } catch (e) { return true; } }
  function getS() { try { return typeof root.__chronicleGetState === 'function' ? root.__chronicleGetState('f0s') : null; } catch (e) { return null; } }
  function a2() { try { var A = root.__v292DfixA2SEND1; return !!(A && typeof A.active === 'function' && A.active(true)); } catch (e) { return false; } }
  function h(s) { s = String(s == null ? '' : s); var x = 0x811c9dc5; for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 0x01000193) >>> 0; } return 'h:' + ('0000000' + x.toString(16)).slice(-8); }
  function norm(s) { return String(s == null ? '' : s).replace(/[「」『』\s　。、，．,.…‥！？!?―—ー〜~・]/g, ''); }
  function zero() { return { marked: 0, judged: 0, card: { none: 0, unk: 0, reg: 0, other: 0 }, by: {}, later: 0, laterTo: { none: 0, unk: 0, reg: 0, other: 0 } }; }
  var ST = { ver: VER, none: zero(), skip: { turns: 0, a2Turns: 0, quotes: 0 }, skipQ: zero(), d469: 0, d620: 0, pending: 0, dropped: { account: 0, story: 0, rollback: 0, timeout: 0 }, err: 0 };
  var RING = [], Q = [], timer = null;

  /* いまの持ち主と物語（比べるだけ・どこにも残さない）。アカウント: fix893 の答え → 端末の印 → なし。物語: この画面の物語の鍵 ＋ URL の story */
  function acctNow() { try { var F = root.__v292Dfix893, me = F && typeof F.serverMe === 'function' ? F.serverMe() : null; if (me && me.accountId != null) return String(me.accountId); }   /* 答えの出どころ（fix893／端末の印）で区別しない＝同じアカウントなら同じ値 */ catch (e) {}
    try { var mk = JSON.parse(root.localStorage.getItem('v292Dfix837_sess') || 'null'); if (mk && mk.acct) return String(mk.acct); } catch (e) {} return 'none'; }
  function storyNow() { var k = ''; try { k = String(root.__chronicleDocumentStoryKey || ''); } catch (e) {} var q = ''; try { q = new URL(root.location.href).searchParams.get('story') || ''; } catch (e) {} return k + '|' + q; }
  function sweep(S) {   /* 持ち主・物語が変わった／ターンが減った分は、判定せずに捨てる（引用の文を持ち越さない） */
    if (!Q.length) return;
    var a = acctNow(), st = storyNow(), n = (S && Array.isArray(S.turns)) ? S.turns.length : null, keep = [];
    Q.forEach(function (it) {
      if (it.acct !== a) { ST.dropped.account++; return; }
      if (it.story !== st) { ST.dropped.story++; return; }
      if (n != null && it.first && n <= it.ti) { ST.dropped.rollback++; return; }   /* 確定したターンが取り消された */
      keep.push(it);
    });
    Q = keep; ST.pending = Q.length;
  }
  function castSet(S) { var o = {}; try { if (S.cast.hero && S.cast.hero.name) o[String(S.cast.hero.name)] = 1; (S.cast.npcs || []).forEach(function (n) { if (n && n.name) o[String(n.name)] = 1; }); } catch (e) {} return o; }
  function n469() { try { var x = root.__v292Dfix469 && root.__v292Dfix469.stats; var s = x || {}; var t = 0; for (var k in s) if (typeof s[k] === 'number') t += s[k]; return t; } catch (e) { return 0; } }
  function n620() { try { var s = root.__v292Dfix620 && root.__v292Dfix620.stats && root.__v292Dfix620.stats(); return s ? ((s.applied | 0) + (s.pastApplied | 0)) : 0; } catch (e) { return 0; } }
  function look(S, ti, q) {
    var t = S.turns[ti] || {}, cs = Array.isArray(t._convSays) ? t._convSays : [], me = Array.isArray(t._convSayMeta) ? t._convSayMeta : [];
    var nq = norm(q); if (!nq) return { card: 'none' };
    for (var i = 0; i < cs.length; i++) {
      var ns = norm(cs[i] && cs[i].say);
      if (ns && (ns === nq || (nq.length >= 4 && (ns.indexOf(nq) >= 0 || nq.indexOf(ns) >= 0)))) {
        var w = String((cs[i] && cs[i].who) || '').trim(), m = me[i] || {}, reg = castSet(S);
        var card = (!w || /^[?？]+$|^(不明|なし)$/.test(w)) ? 'unk' : (reg[w] ? 'reg' : 'other');
        return { card: card, who: w, by: m.promotedBy || m.sourceKind || 'unknown' };
      }
    }
    return { card: 'none' };
  }
  function add(kind, q, a2on) {
    if (off()) return;
    var S = getS(); if (!S || !Array.isArray(S.turns)) return;
    Q.push({ kind: kind, ti: S.turns.length, q: String(q || ''), a2: a2on, at: Date.now(), first: null, n469: n469(), n620: n620(), acct: acctNow(), story: storyNow() });
    ST.pending = Q.length; arm();
  }
  function arm() { if (timer || !Q.length) return; try { timer = root.setTimeout(tick, 700); } catch (e) { timer = null; } }
  function tick() {
    timer = null;
    try {
      var S = getS(), now = Date.now(), keep = [];
      sweep(S);
      if (S && Array.isArray(S.turns)) {
        Q.forEach(function (it) {
          if (S.turns.length <= it.ti) { if (now - it.at < 120000) keep.push(it); else ST.dropped.timeout++; return; }   /* まだ確定していない（2 分で諦める） */
          if (!it.first) { it.first = look(S, it.ti, it.q); it.firstAt = now; keep.push(it); return; }
          if (now - it.firstAt < SETTLE) { keep.push(it); return; }
          judge(S, it);
        });
      }
      Q = keep; ST.pending = Q.length;
    } catch (e) { ST.err++; Q = []; }
    arm();
  }
  function judge(S, it) {
    var r = look(S, it.ti, it.q), bucket = it.kind === 'none' ? ST.none : ST.skipQ;
    bucket.judged++; bucket.card[r.card]++; if (r.by) bucket.by[r.by] = (bucket.by[r.by] || 0) + 1;
    var later = !!(it.first && (it.first.card !== r.card || it.first.who !== r.who));
    if (later) { bucket.later++; bucket.laterTo[r.card]++; }
    var d4 = n469() - it.n469, d6 = n620() - it.n620; if (d4 > 0) ST.d469 += d4; if (d6 > 0) ST.d620 += d6;
    RING.push({ kind: it.kind, turn: it.ti + 1, a2: it.a2, card: r.card, by: r.by || null, later: later, d469: d4 > 0 ? d4 : 0, d620: d6 > 0 ? d6 : 0, q: h(norm(it.q)) });
    if (RING.length > 20) RING.shift();
  }
  function noteNone(q) { try { if (off()) return; ST.none.marked++; add('none', q, a2()); } catch (e) { ST.err++; } }
  function noteSkip(len, quotes) {
    try {
      if (off()) return;
      var a = a2(); ST.skip.turns++; if (a) ST.skip.a2Turns++;
      (quotes || []).forEach(function (q) { ST.skip.quotes++; ST.skipQ.marked++; add('skip', q, a); });
    } catch (e) { ST.err++; }
  }
  function flush() { try { var S = getS(); if (!S) return; sweep(S); Q.forEach(function (it) { if (S.turns.length > it.ti) judge(S, it); }); Q = Q.filter(function (it) { return S.turns.length <= it.ti; }); ST.pending = Q.length; } catch (e) { ST.err++; } }
  /* ログイン・ログアウト・別のタブでの印の書き換え・ページを離れるときは、すぐに見直す（待っている引用を持ち越さない） */
  try { if (typeof root.addEventListener === 'function') {
    root.addEventListener('chr:account-me', function () { try { sweep(getS()); } catch (e) {} });
    root.addEventListener('storage', function (ev) { try { if (!ev || !ev.key || ev.key === 'v292Dfix837_sess' || ev.key === 'chr6_active_slot') sweep(getS()); } catch (e) {} });
    root.addEventListener('pagehide', function () { Q = []; ST.pending = 0; });
  } } catch (e) {}
  root.__v292DfixF0S = { ver: VER, on: function () { return !off(); }, noteNone: noteNone, noteSkip: noteSkip, flush: flush, pendingCount: function () { return Q.length; }, _pendingHasText: function () { return Q.some(function (it) { return !!it.q; }); }, stats: function () { return JSON.parse(JSON.stringify(ST)); }, recent: function () { return RING.slice(); } };
})(typeof window !== 'undefined' ? window : this);
