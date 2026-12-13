/* ★PUNCTVIEW1（20261214-vg1b・既定 OFF。VG1b＝Vault の関門つき）— 長いプレイで刻み崩れた読点を「画面に出すときだけ」見せない。
 * 保存された本文・AI に送る本文・会話データは 1 字も変えない（S・localStorage・fetch には触れない。読むのは鍵 2 つだけ）。
 * 有効になる条件: kill の鍵 v292DfixPUNCTVIEW1Off='1' が無く、かつ
 *   (a) 端末の鍵 v292DfixPUNCTVIEW1On='1'、または
 *   (b) 下の定数 OWNER_GO が true で、Owner のアカウント（A2SEND1 と同じ読み方: OWNERON1.owner().on と fix893 serverMe の accountId・entitlement 'owner'・status 'active'）。
 *   OWNER_GO は出荷 false（＝鍵の無い端末では何もしない）。
 * やり方:
 *   ・展開の描写: index.html の UI.renderNarr（1 行を <p> にする元の式）の中から narr() が呼ばれる。規則（PUNCTR の plan・表示用の段）が
 *     「見せない」と決めた読点だけを <span class="pv1c">、</span> で包み、CSS（html.pv1-on .pv1c{display:none}）で隠す。字は DOM に残るので、
 *     段落の textContent は元の本文と同じ（fix438・PTAP1・fix66 などの、画面の字と保存の字の突き合わせはそのまま通る）。
 *     包む前に「包みを外すと、PUNCTVIEW1 が無いときの HTML と 1 字残らず同じ」ことを確かめ、違えば何もしない。
 *   ・会話ログの添え書き（.dlg-beat）: fix66 が添え書きを作る所で fillBeat を呼ぶ（まだ画面に入れる前の要素に、同じ包みを作る）。
 *     台詞（.dlg-text）・名前・カードの数と順番・data 属性には触れない。その回の本文が「崩れた回」のときだけ。
 *   ・「」『』（）の中、括弧の対応が崩れた本文、読点の少ない回は触らない（規則の側の判定）。★VG1b（GPT #FUN1-82／85）: 隠していない物語と確定したとき（VAULTGATE2.hidden(id)===false・施錠中は最後の Vault の合図より新しい CopyGate の一覧）だけ有効。Vault・不明・部品なし・例外・VAULTGATE2 の kill・物語 id 不定は OFF。毎回の描画と 2 秒ごとに判定し直す（結果が同じなら DOM に触らない）。Vault の合図・アカウントの答えで即座に判定し直す。
 * 止め方: kill の鍵を入れると、次の描画から包みを作らない。すでに画面にある包みは 2 秒以内に CSS が外れて読点が見える（読み込み直し不要）。
 * 最初の描画より後に有効になったとき（Owner の答えが後から届いた・鍵を後から入れた）は、今出ている本文の段落と添え書きに包みを入れ直す
 *   （UI.renderAll は呼ばない＝ほかの部品の描画フックを動かさない。描いたままの形の段落だけ・textContent は同じ）。
 * 検証口: window.__v292DfixPUNCTVIEW1 = { enabled(), stats(), sync(), mark(text), narr(text, base), fillBeat(el, text, ti) } */
(function () {
  'use strict';
  var G = window;
  if (G.__v292DfixPUNCTVIEW1) return;
  var VER = 'punctview1-20261214-vg1b', OWNER_GO = false, SENT = '', SPAN = '<span class="pv1c">、</span>';
  var st = { ver: VER, ownerGo: OWNER_GO, renders: 0, turnsOn: 0, hidden: 0, verifyFail: 0, err: 0, cacheHit: 0, beats: 0, beatHidden: 0, ms: 0, lastSync: 0, flips: 0, lateRender: 0, lateTurns: 0, lateSkip: 0, lateBeats: 0, why: '' };
  function ls(k) { try { return G.localStorage.getItem(k); } catch (e) { return null; } }
  function rule() { var R = G.__punctRule; return (R && typeof R.plan === 'function') ? R : null; }
  function ownerNow() { try { var O = G.__v292DfixOWNERON1, r = (O && typeof O.owner === 'function') ? O.owner() : null; if (!r || r.on !== true) return false;
    var F = G.__v292Dfix893, me = (F && typeof F.serverMe === 'function') ? F.serverMe() : null, a = me && me.accountId != null ? String(me.accountId) : '';
    return !!(a && me.entitlement === 'owner' && me.status === 'active'); } catch (e) { return false; } }
  var _en = false, _enAt = 0;
  /* ★VG1（Vault の関門・GPT #FUN1-82 Q2）: 「隠していない物語」と確定したときだけ ON。Vault・分からない・部品が無い・例外・VAULTGATE2 の kill・物語 id が決まらないときは OFF。
     「一度隠していないと分かったら ON のまま」はしない（毎回の描画と 2 秒ごとの見回りで判定し直す。結果が前と同じなら DOM に触らない）。
     物語 id は sendgate と同じ読み方（文書の物語の鍵が先・URL の story と食い違えば決まらない＝OFF）。 */
  function storyId() {
    try { var k = G.__chronicleDocumentStoryKey, q = new URL(location.href).searchParams.get('story'), d = null;
      if (typeof k === 'string' && k) { if (k === 'chr6') d = 'default'; else if (k.indexOf('chr6_slot_') === 0) d = k.slice(10); else return null; }
      if (q != null && !/^[A-Za-z0-9_-]{1,80}$/.test(q)) return null;
      if (d && q && d !== q) return null;
      return d || q || null; } catch (e) { return null; }
  }
  var _holdUntil = 0, _lastSig = 0;
  function vaultWhy() {   /* '' = 隠していないと確定。それ以外 = OFF の理由 */
    try { if (Date.now() < _holdUntil) return 'vault-signal';
      var id = storyId(); if (!id) return 'vault-no-id';
      var V = G.__v292DfixVAULTGATE2; if (!V || typeof V.hidden !== 'function') return 'vault-no-gate';
      if (V.killed === true) return 'vault-gate-killed';
      if (V.hidden(id) !== false) return 'vault-or-unknown';
      /* VG1b: 施錠中の「隠していない」は CopyGate の一覧（15 秒ごと）に頼る。Vault が動いた合図を見た後は、その後に届いた一覧でなければ信じない
         （隠してすぐ施錠したとき、古い一覧で「隠していない」と読まないため） */
      if (_lastSig) { var gs = typeof V.status === 'function' ? V.status() : null;
        if (!gs || !gs.v2) return 'vault-v2-none';
        if (gs.v2.unlocked !== true) { var C = G.__v292Dvault2CopyGate, cs = (C && typeof C.status === 'function') ? C.status() : null; if (!cs || !(+cs.answeredAt > _lastSig)) return 'vault-locked-stale'; } }
      return '';
    } catch (e) { return 'vault-threw'; }
  }
  function readEnabled() {
    if (ls('v292DfixPUNCTVIEW1Off') === '1') { st.why = 'kill'; return false; }
    if (!rule()) { st.why = 'no-rule'; return false; }
    var on = ls('v292DfixPUNCTVIEW1On') === '1' ? 'key' : ((OWNER_GO === true && ownerNow()) ? 'owner' : '');
    if (!on) { st.why = 'off'; return false; }
    var vw = vaultWhy(); if (vw) { st.why = vw; st.vOff = (st.vOff || 0) + 1; return false; }
    st.why = on; return true;
  }
  function enabled() { sync(); return _en; }   /* VG1: 描画のたびに判定（DOM は結果が変わったときだけ） */
  function getS() { try { return typeof G.__chronicleGetState === 'function' ? G.__chronicleGetState('punctview') : null; } catch (e) { return null; } }
  /* 最初の描画より後に有効になったとき（Owner の答えが後から届いた・鍵を後から入れた）、今出ている本文と添え書きに包みを入れる。
     UI.renderAll は呼ばない（ほかの部品の描画フックを動かさない）。段落の字と HTML が「描いたままの形」と同じ段落だけ、同じ字の包み入りに置き換える。 */
  function lateRender() {
    try { if (!_en) return; var story = document.getElementById('story'); if (!story) return;
      var S = getS(); if (!S || !S.turns || !S.turns.length) return; if (S.inFlight) { setTimeout(lateRender, 1500); return; }
      var U = (0, eval)('typeof UI !== "undefined" ? UI : null'); if (!U || typeof U.renderNarr !== 'function') return;
      var divs = story.querySelectorAll('.turn'), done = 0, skip = 0, i, k;
      for (i = 0; i < divs.length; i++) {
        var idx = parseInt(divs[i].getAttribute('data-idx'), 10), t = S.turns[idx], block = divs[i].querySelector('.narr-block');
        if (!t || !block || !t.narrative || block.querySelector('.pv1c')) continue;
        var html = U.renderNarr(t.narrative); if (typeof html !== 'string' || html.indexOf(SPAN) < 0) continue;
        var a = document.createElement('div'), b = document.createElement('div'); a.innerHTML = html; b.innerHTML = html.split(SPAN).join('\u3001');
        var ps = []; for (k = 0; k < block.children.length; k++) if (block.children[k].tagName === 'P' && !block.children[k].className) ps.push(block.children[k]);
        var ok = ps.length === a.children.length && ps.length === b.children.length;
        for (k = 0; ok && k < ps.length; k++) if (ps[k].innerHTML !== b.children[k].innerHTML || ps[k].textContent !== a.children[k].textContent) ok = false;
        if (!ok) { skip++; continue; }
        for (k = 0; k < ps.length; k++) if (ps[k].innerHTML !== a.children[k].innerHTML) ps[k].innerHTML = a.children[k].innerHTML;
        done++;
      }
      var beats = document.querySelectorAll('#dialogue-stream .v292-dlg-card .dlg-beat'), bd = 0;
      for (i = 0; i < beats.length; i++) { var el = beats[i]; if (el.children.length) continue; var card = el.closest ? el.closest('.v292-dlg-card') : null, tx = el.textContent; if (card && tx && fillBeat(el, tx, card.getAttribute('data-t66'))) bd++; }
      st.lateRender++; st.lateTurns += done; st.lateSkip += skip; st.lateBeats += bd;
    } catch (e) { st.err++; }
  }
  function sync() {   /* 鍵と Owner の今の答えを読み直して、CSS の印（html.pv1-on）を合わせる */
    var was = _en; _en = readEnabled(); _enAt = Date.now(); st.lastSync = _enAt;
    try { var h = document.documentElement, has = h.classList.contains('pv1-on'); if (_en && !has) { h.classList.add('pv1-on'); st.onFlips = (st.onFlips || 0) + 1; } else if (!_en && has) { h.classList.remove('pv1-on'); st.offFlips = (st.offFlips || 0) + 1; } } catch (e) {}
    if (_en && !was) { st.flips++; try { setTimeout(lateRender, 0); } catch (e) {} }
    return _en;
  }
  try { var css = document.createElement('style'); css.id = 'v292DfixPUNCTVIEW1-css'; css.textContent = 'html.pv1-on .pv1c{display:none}'; (document.head || document.documentElement).appendChild(css); } catch (e) {}

  /* 本文 → 見せない読点を目印の字に替えた写し（無ければ null）。同じ本文は覚えておく（描き直しのたびに数え直さない） */
  var cache = new Map(), CACHE_MAX = 4000;
  function mark(text) {
    if (typeof text !== 'string' || text.length < 40 || text.indexOf('、') < 0 || text.indexOf(SENT) >= 0) return null;
    if (cache.has(text)) { st.cacheHit++; return cache.get(text); }
    var R = rule(), out = null;
    if (R) {
      var p = R.plan(text, { level: 'view' });
      if (p && p.idx && p.idx.length) {
        var s = '', b = 0, ok = true;
        for (var i = 0; i < p.idx.length; i++) { if (text.charAt(p.idx[i]) !== '、') { ok = false; break; } s += text.slice(b, p.idx[i]) + SENT; b = p.idx[i] + 1; }
        if (ok) out = { text: s + text.slice(b), n: p.idx.length, mode: p.gate && p.gate.mode };
      }
    }
    if (cache.size >= CACHE_MAX) cache.clear();
    cache.set(text, out);
    return out;
  }
  /* その回の判定（添え書き用）: true＝W と C／'w'＝W だけ／false＝触らない */
  var gateCache = new Map();
  function turnGate(ti) {
    try {
      if (ti == null || !/^\d+$/.test(String(ti))) return false;
      var S = getS(), t = S && S.turns && S.turns[parseInt(ti, 10)];
      var n = t && t.narrative; if (Array.isArray(n)) n = n.join('\n'); if (typeof n !== 'string' || !n) return false;
      if (gateCache.has(n)) return gateCache.get(n);
      var p = rule().plan(n, { level: 'view' }), g = (p.gate && p.gate.on) ? (p.gate.mode === 'w' ? 'w' : true) : false;
      if (gateCache.size >= CACHE_MAX) gateCache.clear();
      gateCache.set(n, g); return g;
    } catch (e) { st.err++; return false; }
  }
  /* fix66 が添え書きの要素（まだ画面に入っていない div）を渡す。包みを作ったら true（fix66 は textContent を入れない）。それ以外は false（今までどおり） */
  function fillBeat(el, text, ti) {
    try {
      if (!enabled() || !el || typeof text !== 'string' || text.indexOf('、') < 0) return false;
      var g = turnGate(ti); if (!g) return false;
      var R = rule(), p = R.plan(text, { level: 'view', forceGate: g });
      if (!p.idx.length) return false;
      var frag = document.createDocumentFragment(), b = 0, joined = '';
      for (var i = 0; i < p.idx.length; i++) {
        if (text.charAt(p.idx[i]) !== '、') return false;
        var a = text.slice(b, p.idx[i]); if (a) frag.appendChild(document.createTextNode(a)); joined += a + '、';
        var sp = document.createElement('span'); sp.className = 'pv1c'; sp.textContent = '、'; frag.appendChild(sp); b = p.idx[i] + 1;
      }
      var rest = text.slice(b); if (rest) frag.appendChild(document.createTextNode(rest)); joined += rest;
      if (joined !== text) { st.verifyFail++; return false; }
      el.textContent = ''; el.appendChild(frag);
      if (el.textContent !== text) { st.verifyFail++; el.textContent = text; return true; }
      st.beats++; st.beatHidden += p.idx.length; return true;
    } catch (e) { st.err++; return false; }
  }
  /* index.html の UI.renderNarr（いちばん内側＝画面に出る直前の文字）から呼ばれる。base は元の式（1 行 → <p>…</p>）。
     返り値: 包みを入れた HTML。何もしないときは null（呼び出し側が今までどおり base(text) を返す）。 */
  function narr(text, base) {
    try {
      if (!enabled() || typeof base !== 'function') return null;
      st.renders++;
      var t0 = (G.performance && performance.now) ? performance.now() : 0;
      var m = mark(text);
      if (!m) { if (t0) st.ms += performance.now() - t0; return null; }
      var plain = base(text), out = base(m.text);
      if (typeof out !== 'string' || out.split(SENT).length - 1 !== m.n || out.split(SENT).join('、') !== plain) { st.verifyFail++; return null; }   /* 包みを外すと元の HTML と同じ、でなければやめる */
      st.turnsOn++; st.hidden += m.n;
      var res = out.split(SENT).join(SPAN);
      if (t0) st.ms += performance.now() - t0;
      return res;
    } catch (e) { st.err++; return null; }
  }
  sync();
  try { setInterval(sync, 2000); } catch (e) {}
  try { G.addEventListener('storage', function (ev) { if (ev && /^v292DfixPUNCTVIEW1O(n|ff)$/.test(String(ev.key))) sync(); }); } catch (e) {}
  /* VG1: Vault が動いた合図（既存の合図だけ・新しい通信なし）→ その場で OFF にして、少し後に判定し直す（VAULTGATE2 が古い答えを捨てた後に読む） */
  function vsig(why) { try { _lastSig = Date.now(); _holdUntil = _lastSig + 300; st.vSig = (st.vSig || 0) + 1; st.vSigLast = why; sync(); setTimeout(sync, 350); } catch (e) {} }
  try { G.addEventListener('chr:vault2-blocked', function () { vsig('blocked'); }); } catch (e) {}
  try { if (typeof BroadcastChannel === 'function') { var bc1 = new BroadcastChannel('v292DvaultChange'); bc1.onmessage = function () { vsig('change'); }; var bc2 = new BroadcastChannel('v292DfixLE4'); bc2.onmessage = function () { vsig('le4'); }; } } catch (e) {}
  try { G.addEventListener('storage', function (ev) { if (ev && (ev.key === 'v292DvaultChangeSig' || ev.key === 'v292DfixLE4sig')) vsig('storage'); }); } catch (e) {}
  try { G.addEventListener('chr:account-me', function () { sync(); }); } catch (e) {}
  G.__v292DfixPUNCTVIEW1 = { ver: VER, enabled: function () { return sync(); }, stats: function () { var o = JSON.parse(JSON.stringify(st)); o.ms = Math.round(o.ms * 10) / 10; o.cache = cache.size; o.rule = rule() ? rule().ver : null; return o; },
    sync: sync, mark: mark, narr: narr, fillBeat: fillBeat, turnGate: turnGate };
})();
