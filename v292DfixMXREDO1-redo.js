/* v292DfixMXREDO1-redo.js — 自動で付いた絵の作り直し（MXREDO1・2026-12-06）
 *
 * 何をするか:
 *   途中から登場した人物・異形には自動で絵が付く（1 回だけ）。その絵が気に入らないとき、キャラ一覧のその人物の行の「🎨 作り直す」から
 *   新しい絵を 1 枚作り、今の絵と並べて見て「この絵にする／元のまま」を選べる。選んだ後も「元に戻す」ができる。
 *   押したときだけ作る（自動では作り直さない）。同じ人物は 1 日 3 枚・アカウントで 1 日 10 枚まで（数えるのは Worker）。
 *
 * 仕組み（GPT #MXREDO1 設計 GO）:
 *   Worker の op portrait.mx_redo（v46.70-mxredo1〜）を fix697 の ch_mx 専用の口（assetV2Mx）から呼ぶ。端末が送るのは物語の id と人物の id だけ。
 *   名前・種類・外見は Worker が今の絵の記録から読む＝外見・名前・同一性は変わらない。新しい絵は候補（採用するまで今の絵のまま）。
 *   絵の表示は v292Dav2-portrait.js のまま（この部品は採用の後に MIDICON の一覧を 1 回読み直すだけ・img の src は書かない）。
 *   物語の保存・本文・sys には何も書かない。localStorage にも何も書かない。
 *
 * 範囲（r4・GPT #MXREDO1-3 ④ GO・2026-12-06）: Owner のアカウントでは既定 ON（PC・iPhone 共通）。止める v292DfixMXREDO1Off='1'。
 *   ボタンを出すのは 3 つとも満たすときだけ: ① 止めていない ② サーバーが答えた /auth/me が entitlement 'owner'・status 'active'（匿名の道でない）
 *   ③ Worker のルートが mxredo: 1 と答えた。Owner 以外・答えがまだ無い・Worker が古い／止めている → ボタンは出ない（fail-closed）。
 *   試験の鍵 v292DfixMXREDO1On は、もう何も変えない（①〜③ を飛ばす道は無い）。Worker 側も Owner のアカウントだけ。Vault で隠した物語では Worker が断る。
 * 観測口: window.__v292DfixMXREDO1.status()
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || window.__v292DfixMXREDO1) return;
  var VER = 'mxredo1-20261206-r4', DEFAULT_ON = true;
  function ls(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function F697() { return window.__v292Dfix697 || null; }
  /* r4: the same Owner reading as NH2 (the server's /auth/me, never a local key), and not on the anonymous path */
  function owner() { try { var A = window.__v292Dfix893, m = (A && typeof A.serverMe === 'function') ? A.serverMe() : null;
    if (!(m && m.accountId != null && String(m.accountId) !== '' && m.status === 'active' && m.entitlement === 'owner')) return false;
    var Q = window.__v292Dfix886; if (Q && Q.api && typeof Q.api.active === 'function' && Q.api.active()) return false; return true; } catch (e) { return false; } }
  /* r4: does the Worker have the op (root mxredo: 1)? unknown = no button. Asked again at most once a minute while unknown, once in 5 minutes after a "no". */
  var cap = { v: null, p: 0, t: 0 };
  function probe() {
    if (cap.p || cap.v === true) return; var now = Date.now(); if (now - cap.t < (cap.v === false ? 300000 : 60000)) return;
    var f = F697(), ep = ''; try { ep = (f && typeof f.endpointBase === 'function') ? String(f.endpointBase() || '').replace(/\/+$/, '') : ''; } catch (e) { ep = ''; }
    if (!ep || typeof window.fetch !== 'function') return;
    cap.p = 1; cap.t = now;
    try { window.fetch(ep + '/', { method: 'GET', cache: 'no-store' }).then(function (r) { return (r && r.status === 200) ? r.json() : null; })
      .then(function (j) { cap.p = 0; if (j && typeof j === 'object') cap.v = (j.mxredo === 1); }, function () { cap.p = 0; }); } catch (e) { cap.p = 0; }
  }
  function on() { if (ls('v292DfixMXREDO1Off') === '1' || !(DEFAULT_ON || ls('v292DfixMXREDO1On') === '1') || !owner()) return false; probe(); return cap.v === true; }
  function MX() { return window.__v292DfixMIDICON || null; }
  function sid() { try { var f = F697(); var s = f && f.status ? f.status().storyId : null; return s ? String(s) : null; } catch (e) { return null; } }
  var stats = { sweeps: 0, buttons: 0, opened: 0, made: 0, adopted: 0, restored: 0, refused: 0 }, P = null;   /* P = the open panel's state */

  /* ---------- transport ---------- */
  function call(args, cb) { var f = F697(); if (!f || typeof f.assetV2Mx !== 'function') { cb(null, 'NO_PORT'); return; }
    try { f.assetV2Mx('portrait.mx_redo', args, function (r, err) { try { if (r && r.status === 501) { cap.v = false; cap.t = Date.now(); } } catch (e) {} cb(r, err); }); } catch (e) { cb(null, 'PORT_THREW'); } }   /* r4: the Worker says the op is off → the buttons go away at the next sweep */
  function picture(assetId, cb) {   /* the bytes of one picture → a data URL (the same read port as the picture display) */
    var f = F697(); if (!f || typeof f.assetV2Read !== 'function') { cb(null); return; }
    try { f.assetV2Read('asset.get', { asset_id: assetId }, function (r) {
      if (!r || r.status !== 200 || !r.bytes) { cb(null); return; }
      try { var fr = new FileReader(); fr.onload = function () { cb(String(fr.result || '')); }; fr.onerror = function () { cb(null); }; fr.readAsDataURL(new Blob([r.bytes], { type: /^image\/(png|jpeg|webp)$/.test(String(r.type || '')) ? r.type : 'image/png' })); } catch (e) { cb(null); }
    }); } catch (e) { cb(null); }
  }
  function codeOf(r, err) { var j = r && r.j; return err || (j && (j.errorCode || j.error)) || ('HTTP_' + (r && r.status)); }
  var MSG = {
    MX_CAP: '今日の作り直しはここまでです（同じ人物は 1 日 3 枚・全体で 1 日 10 枚まで）。作ってある絵を選ぶことはできます。',
    MX_REDO_CLAIMED: 'この人物は登録キャラに引き継がれています。登録キャラの「🎨 絵を変える」を使ってください。',
    MX_REDO_OFF: 'この機能は今は使えません。', MX_REDO_VAULT: '隠した物語では作り直しは使えません。', MX_THIN: '外見の情報が足りず、作れませんでした。',
    POINTER_CONFLICT: '別の操作で絵が変わりました。閉じてもう一度開いてください。', NOT_LOGGED_IN: 'ログインが必要です。', TIMEOUT: '時間がかかりすぎました。少し待ってから開き直してください（作られた絵は残ります）。',
    NETWORK_FAILED: '通信できませんでした。'
  };
  function say(r, err) { var c = String(codeOf(r, err)); if (r && r.status === 402) return '今月の利用上限に達しています。作ってある絵を選ぶことはできます。'; if (/IMGSAFE|P8E/.test(c)) return 'この外見の絵は作れませんでした。';
    return MSG[c] || ('作れませんでした（' + c.slice(0, 32) + '）'); }

  /* ---------- the button in the character list ---------- */
  function sweep() {
    stats.sweeps++;
    var cards; try { cards = document.querySelectorAll('.v292Dfix145-card[data-name]'); } catch (e) { return; }
    var id = sid(), m = MX(), live = on() && !!id && !!m && typeof m.extraFor === 'function';
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i], b = card.querySelector('[data-mxredo-btn]'), e = null;
      if (live) { try { e = m.extraFor(id, card.getAttribute('data-name')); } catch (x) { e = null; } }
      var show = !!(e && e.extra_id && e.asset_id && !e.claimed_by);
      if (!show) { if (b) { try { b.parentNode.removeChild(b); } catch (x2) {} } continue; }
      if (b) { if (b.getAttribute('data-mxredo-btn') !== e.extra_id) b.setAttribute('data-mxredo-btn', e.extra_id); continue; }
      b = document.createElement('button'); b.type = 'button'; b.setAttribute('data-mxredo-btn', e.extra_id); b.setAttribute('aria-label', '自動で付いた絵を作り直す');
      b.textContent = '🎨 作り直す';
      b.style.cssText = 'flex-shrink:0;align-self:center;margin-left:auto;padding:6px 8px;font-size:12px;line-height:1.2;color:#e8e8f0;background:#3a3a55;border:1px solid #5a5a7a;border-radius:6px;cursor:pointer;';
      (function (btn, c2) { btn.addEventListener('click', function (ev) { try { ev.preventDefault(); ev.stopPropagation(); } catch (x3) {} openPanel(c2.getAttribute('data-name'), btn.getAttribute('data-mxredo-btn')); }); })(b, card);
      card.appendChild(b); stats.buttons++;
    }
  }

  /* ---------- the panel ---------- */
  function el(tag, css, text) { var d = document.createElement(tag); if (css) d.style.cssText = css; if (text != null) d.textContent = text; return d; }
  function closePanel() { if (P && P.ov && P.ov.parentNode) { try { P.ov.parentNode.removeChild(P.ov); } catch (e) {} } P = null; }
  function openPanel(name, extraId) {
    var id = sid(); if (!on() || !id || !extraId) return;
    closePanel(); stats.opened++;
    /* r3 (real-device gate 2026-12-06): the character list is a fixed layer at the highest z-index (2147483647) — the panel uses the same value and is added to <body> after it, so it is drawn on top */
    var ov = el('div', 'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.66);display:flex;align-items:center;justify-content:center;padding:12px;');
    ov.setAttribute('data-mxredo-panel', '1'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', '自動で付いた絵の作り直し');
    var box = el('div', 'width:100%;max-width:420px;max-height:92vh;overflow:auto;background:#1c1c28;color:#e8e8f0;border:1px solid #555;border-radius:10px;padding:14px;font-size:14px;line-height:1.5;box-sizing:border-box;');
    var head = el('div', 'display:flex;align-items:center;gap:8px;margin-bottom:10px;');
    head.appendChild(el('div', 'font-weight:bold;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;', String(name || '') + '（自動アイコン）'));
    var x = el('button', 'background:none;border:none;color:#aaa;font-size:20px;cursor:pointer;padding:0 4px;', '✕'); x.type = 'button'; x.setAttribute('aria-label', '閉じる'); x.addEventListener('click', closePanel); head.appendChild(x);
    var row = el('div', 'display:flex;gap:10px;');
    function slot(label) { var w = el('div', 'flex:1;min-width:0;'); var cap = el('div', 'font-size:12px;color:#b8b8c8;margin-bottom:4px;', label);
      var fr = el('div', 'width:100%;aspect-ratio:1/1;background:#2a2a38;border:1px solid #444;border-radius:8px;overflow:hidden;display:flex;align-items:center;justify-content:center;color:#888;font-size:12px;text-align:center;');
      w.appendChild(cap); w.appendChild(fr); return { w: w, cap: cap, fr: fr }; }
    var cur = slot('現在の絵（使用中）'), cand = slot('新しい候補'); cand.fr.textContent = 'まだありません';
    row.appendChild(cur.w); row.appendChild(cand.w);
    var strip = el('div', 'margin-top:10px;display:none;'); strip.setAttribute('data-mxredo-strip', '1');   /* r2: the other pictures of this figure that are on the server (made before / used before) — a closed panel or a reload loses nothing */
    var info = el('div', 'margin-top:10px;font-size:12px;color:#b8b8c8;', '本日の作り直し：確認中…');
    var note = el('div', 'font-size:12px;color:#b8b8c8;', '新しい絵を作るたびに、画像 1 枚分の利用料がかかります。選ぶ・元に戻すのは無料です。');
    var msg = el('div', 'min-height:20px;margin-top:8px;font-size:13px;color:#ffd27a;'); msg.setAttribute('data-mxredo-msg', '1');
    var bar = el('div', 'display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;');
    function btn(text, key, bg) { var b = el('button', 'flex:1;min-width:120px;padding:10px 8px;font-size:14px;color:#fff;background:' + bg + ';border:none;border-radius:8px;cursor:pointer;', text); b.type = 'button'; b.setAttribute('data-mxredo', key); return b; }
    var bMake = btn('🎨 新しい絵を作る', 'make', '#4a4a8a'), bUse = btn('この絵にする', 'use', '#5a4a2a'), bKeep = btn('元のまま', 'keep', '#3a3a48'), bBack = btn('元に戻す', 'back', '#3a3a48');
    bar.appendChild(bMake); bar.appendChild(bUse); bar.appendChild(bKeep); bar.appendChild(bBack);
    box.appendChild(head); box.appendChild(row); box.appendChild(strip); box.appendChild(info); box.appendChild(note); box.appendChild(msg); box.appendChild(bar); ov.appendChild(box);
    ov.addEventListener('click', function (ev) { if (ev.target === ov) closePanel(); });
    (document.body || document.documentElement).appendChild(ov);
    var st = P = { ov: ov, story: id, extra: extraId, cur: null, prev: null, cand: null, left: null, busy: false, others: [], urls: {} };
    function mine() { return P === st; }
    function show(frame, assetId) { frame.textContent = '読み込み中…'; var use = function (url) { if (!mine()) return; if (url) st.urls[assetId] = url; frame.textContent = '';
      if (!url) { frame.textContent = '表示できませんでした'; return; } var im = document.createElement('img'); im.alt = ''; im.src = url; im.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;'; frame.appendChild(im); };
      if (st.urls[assetId]) use(st.urls[assetId]); else picture(assetId, use); }
    function pick(assetId) { if (st.busy) return; st.cand = assetId; cand.cap.textContent = '選んだ絵'; show(cand.fr, assetId); msg.textContent = 'この絵にするか、元のままにするかを選んでください。'; paint(); }
    function drawStrip() { strip.textContent = ''; var list = (st.others || []).filter(function (o) { return o && o.asset_id && (!st.cur || o.asset_id !== st.cur.asset_id); });
      if (!list.length) { strip.style.display = 'none'; return; } strip.style.display = '';
      strip.appendChild(el('div', 'font-size:12px;color:#b8b8c8;margin-bottom:4px;', 'ほかの絵（押すと右に出ます）')); var wrap = el('div', 'display:flex;gap:6px;overflow-x:auto;padding-bottom:2px;');
      list.forEach(function (o) { var t = el('button', 'flex:0 0 auto;width:64px;padding:0;background:#2a2a38;border:1px solid #555;border-radius:6px;overflow:hidden;cursor:pointer;color:#b8b8c8;font-size:10px;line-height:1.3;'); t.type = 'button'; t.setAttribute('data-mxredo-other', o.asset_id);
        var fr = el('div', 'width:64px;height:64px;display:flex;align-items:center;justify-content:center;'); t.appendChild(fr); t.appendChild(el('div', 'padding:1px 0;', o.was === 'USED' ? '前の絵' : '候補'));
        t.addEventListener('click', function () { pick(o.asset_id); }); wrap.appendChild(t); show(fr, o.asset_id); });
      strip.appendChild(wrap); }
    function peek(first) { call({ story_id: st.story, extra_id: st.extra, peek: true }, function (r, err) {   /* read only: the picture in use, the other pictures of this figure, how many are left */
      if (!mine()) return; var j = r && r.j;
      if (!r || r.status !== 200 || !j || !j.current || typeof j.current.asset_id !== 'string') { if (first) { stats.refused++; cur.fr.textContent = '—'; info.textContent = ''; msg.textContent = say(r, err); paint(); } return; }
      var changed = !st.cur || st.cur.asset_id !== j.current.asset_id; st.cur = { asset_id: j.current.asset_id, rev: +j.current.rev || 0 }; st.left = j.left || st.left; st.others = Array.isArray(j.others) ? j.others : [];
      if (changed) show(cur.fr, st.cur.asset_id); drawStrip(); paint(); }); }
    function paint() {
      var noLeft = !!st.left && (st.left.extra <= 0 || st.left.acct <= 0);
      info.textContent = st.left ? ('本日の作り直し：残り ' + Math.max(0, Math.min(st.left.extra, st.left.acct)) + ' 回') : '本日の作り直し：1 日 3 回まで';
      bMake.disabled = st.busy || noLeft || !st.cur; bMake.style.opacity = bMake.disabled ? '.5' : '1';
      bMake.textContent = st.busy === 'make' ? '作っています…（1 分ほど）' : (st.cand ? '🎨 もう 1 枚作る' : '🎨 新しい絵を作る');
      bUse.style.display = bKeep.style.display = st.cand ? '' : 'none'; bUse.disabled = bKeep.disabled = !!st.busy;
      bBack.style.display = (st.prev && !st.cand) ? '' : 'none'; bBack.disabled = !!st.busy;
    }
    function relist() { var m = MX(); if (m && typeof m.relist === 'function') { try { m.relist(function () {}); } catch (e) {} } }
    function adopt(assetId, okText, isBack) {
      if (st.busy || !st.cur) return; st.busy = 'adopt'; msg.textContent = ''; paint();
      call({ story_id: st.story, extra_id: st.extra, adopt: assetId, expected_rev: st.cur.rev }, function (r, err) {
        if (!mine()) return; st.busy = false;
        var p = r && r.status === 200 && r.j && r.j.pointer;
        if (!p || p.asset_id !== assetId) { stats.refused++; msg.textContent = say(r, err); paint(); return; }
        st.prev = isBack ? null : st.cur.asset_id; st.cur = { asset_id: p.asset_id, rev: +p.rev || 0 }; st.cand = null;
        if (isBack) stats.restored++; else stats.adopted++;
        show(cur.fr, st.cur.asset_id); cand.cap.textContent = '新しい候補'; cand.fr.textContent = 'まだありません'; msg.textContent = okText; paint(); relist(); peek(false);
      });
    }
    bMake.addEventListener('click', function () {
      if (st.busy || !st.cur) return; st.busy = 'make'; msg.textContent = ''; paint();
      call({ story_id: st.story, extra_id: st.extra }, function (r, err) {
        if (!mine()) return; st.busy = false; var j = r && r.j;
        if (r && r.status === 200 && j && j.status === 'IN_FLIGHT') { msg.textContent = 'いま別の絵を作っています。少し待ってから、もう一度押してください。'; paint(); return; }
        if (!r || r.status !== 200 || !j || j.status !== 'CANDIDATE_CREATED' || typeof j.candidate !== 'string') { stats.refused++; msg.textContent = say(r, err); if (j && j.errorCode === 'MX_CAP') st.left = { extra: 0, acct: 0 }; paint(); return; }
        stats.made++; st.cand = j.candidate; if (j.left) st.left = j.left; st.others = [{ asset_id: j.candidate, was: 'CANDIDATE' }].concat(st.others || []); cand.cap.textContent = '新しい候補'; show(cand.fr, st.cand); drawStrip(); msg.textContent = '新しい絵ができました。使う絵を選んでください。'; paint();
      });
    });
    bUse.addEventListener('click', function () { if (st.cand) adopt(st.cand, 'この絵にしました。', false); });
    bKeep.addEventListener('click', function () { if (st.busy) return; st.cand = null; cand.cap.textContent = '新しい候補'; cand.fr.textContent = 'まだありません'; msg.textContent = '今の絵のままにしました。作った絵は「ほかの絵」に残ります。'; paint(); });
    bBack.addEventListener('click', function () { if (st.prev) adopt(st.prev, '元の絵に戻しました。', true); });
    paint(); peek(true);
  }

  function boot() { try { sweep(); } catch (e) {} setInterval(function () { try { sweep(); } catch (e) {} }, 1200); }
  window.__v292DfixMXREDO1 = { ver: VER, on: on, status: function () { return { ver: VER, on: on(), owner: owner(), worker: cap.v, story: sid(), open: !!P, panel: P ? { extra: P.extra, cur: P.cur, cand: P.cand, prev: P.prev, left: P.left, busy: P.busy, others: (P.others || []).length } : null, stats: JSON.parse(JSON.stringify(stats)) }; },
    open: openPanel, close: closePanel, __t: { sweep: sweep, say: say } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
