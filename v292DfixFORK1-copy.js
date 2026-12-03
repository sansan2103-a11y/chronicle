/*
 * v292DfixFORK1-copy.js — 「この版を新しい物語として開く」（FORK1・HOME だけ・2026-12-03・作業用の枝）
 *
 * 目的: 前の版に戻せない版（この版のあとで登場人物が増えた 'cast-changed'・題名が違う 'title-differs'）や、戻したくはないが
 *   読み返したい版を、元の物語を変えずに「新しい物語」としてクラウドに複製して開く（GPT #127-ZS 案 B・#127-ZT 条件付き GO）。
 *
 * 流れ（新しい取り込み処理は作らない）:
 *   1. RESTORE1（前の版に戻す）の版の確認画面と、断った画面（cast-changed・title-differs）に「この版を新しい物語として開く」。
 *      出すのは on(id) のときだけ（下）。押すと、この部品の確認シート（window.confirm などのダイアログは使わない）。
 *   2. 「新しい物語として開く」→ 確認をやり直し（Owner・段階・kill・Worker のルートの copyHistory・Vault がその場で visible）→
 *      新しい id（HOME の newStory と同じ作り方）と mid（'fk1:' + 新しい id）を決め、localStorage に「送りかけ」{ newId, mid, title } を置いてから
 *      fix697 copyHistoryOnce（op 'copyhistory'）を 1 回だけ送る。
 *   3. 200 → getstory(newId) で「クラウドの正本（canonical）として在る」ことを確かめる → HOME の一覧を取り直し（fix757 refresh）→
 *      「クラウドにだけある物語を開く」いつもの道（__v292DhomeRS1.open = openStory）で開く。取り込みは fix705。
 *   4. 答えが来ない（通信断・25 秒の時間切れ・5xx）→ 送り直さない。getstory(newId) で確かめるだけ。在れば成功、無ければ「送りかけ」を残し、
 *      利用者が「もう一度試す」を押したときだけ、同じ newId・mid・題名で 1 回送る（サーバーの冪等で 2 つ目の物語は作られない）。
 *   ★r2（GPT #127-ZU）: 結果が決まるまで（getstory(newId) で在る＝成功／何も作っていないと分かる Worker の断り）は、時間がたっても
 *     別の id では送らない。idem-processing は「決まった」ではない（送りかけを残し、あとで試してもらう）。
 *   ★書くのは localStorage の決まった鍵 1 つ（v292DfixFORK1Pending）の「送りかけ」だけ（{ v:2, newId, mid, f, a, at, title }。
 *     f は 元 id・版の種類・rev・hash から作る短い指紋、a はアカウント ID から作る短い指紋で、どちらも id そのものは入れない。
 *     title は新しい物語の題名）。タブを閉じても・iOS がタブを捨てても同じ端末に残る。同じ端末の別の HOME のタブも同じ送りかけを使う。
 *     違うアカウントの送りかけは読まずに消す。成功・断り（決まった結果）で消す。IndexedDB には書かない。本文・人物の情報は端末に残さない。
 *     別の版の送りかけが残っているあいだは、それを getstory で確かめ、在れば片づけて進む。無い・分からないときは新しく送らない（'other-pending'）。
 *
 * 題名: 「元の題名（M月D日 H:MM の版）」。40 字に収まるよう元の題名を切り詰める（末尾に「…」）。元の題名は HOME の一覧の題名
 *   （無ければ版の題名、それも無ければ「無題」）。
 *
 * 誰に効くか on(id): サーバーが答えた entitlement が 'owner' のアカウントで、かつ（試験の鍵 v292DfixFORK1On='1' または FK_OWNER_GO）、
 *   Worker のルート（GET /）の JSON に copyHistory: 'ch1' があり、その物語が VAULTGATE2 で 'visible'（隠した物語には出さない）。
 *   FK_OWNER_GO は出荷 false（= 試験の鍵の端末だけ）。FK_VAULT_GO も出荷 false（Vault で隠した物語は解錠中でも扱わない・Worker も 'copy-vault-hold'）。
 * kill: v292DfixFORK1Off='1'（読み込み時に入口も global も作らない・途中でも次の操作から止まる）。
 * 観測: __v292DfixFORK1.status()（数と理由コードだけ。物語の id・題名・本文は持たない）。
 */
(function (root) {
  'use strict';
  if (!root || !root.document || root.__v292DfixFORK1) return;
  var ON = 'v292DfixFORK1On', OFF = 'v292DfixFORK1Off', SS_KEY = 'v292DfixFORK1Pending';
  var FK_OWNER_GO = false;   /* 段階: 試験の鍵 → Owner のアカウント（PC・iPhone 共通）。出荷は false（GPT の GO まで） */
  var FK_VAULT_GO = false;   /* Vault で隠した物語（解錠中 'open' を含む）は扱わない。段階 2（GPT の再裁定）まで false */
  var VERSION = 'FORK1-r2', ID_RE = /^s[0-9a-z]{8,10}$/, HEX64 = /^[0-9a-f]{64}$/, CAP = 'ch1', TITLE_MAX = 40, AUTH_MS = 10000;
  var KINDS = { last: 1, spaced: 1, preshrink: 1, prerestore: 1, devold: 1 };
  function lsg(k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } }
  function killed() { return lsg(OFF) === '1'; }
  if (killed()) return;   /* kill: このキー 1 本を読んだだけ。入口も global も作らない */
  var st = { version: VERSION, opened: 0, runs: 0, sends: 0, copied: 0, readbacks: 0, retries: 0, probes: 0, refused: {}, last: null, busy: false };
  function bump(k) { k = String(k || 'x').slice(0, 40); st.refused[k] = (st.refused[k] || 0) + 1; }

  function me() { try { var A = root.__v292Dfix893; return (A && typeof A.serverMe === 'function') ? A.serverMe() : null; } catch (e) { return null; } }
  /* 効くか（アカウントと段階だけ）: { on, why } */
  function who() {
    if (killed()) return { on: false, why: 'kill' };
    var m = me(); if (!m || m.accountId == null || String(m.accountId) === '' || m.status !== 'active') return { on: false, why: 'no-account' };
    if (m.entitlement !== 'owner') return { on: false, why: 'not-owner' };
    if (lsg(ON) === '1') return { on: true, why: 'key' };
    if (FK_OWNER_GO === true) return { on: true, why: 'owner' };
    return { on: false, why: 'not-enabled' };
  }
  function vg2() { try { var G = root.__v292DfixVAULTGATE2; return (G && typeof G.state === 'function' && typeof G.authorize === 'function') ? G : null; } catch (e) { return null; } }
  function W() { try { var x = root.__v292Dfix697; return (x && typeof x.copyHistoryOnce === 'function' && typeof x.getStoryV2Once === 'function') ? x : null; } catch (e) { return null; } }

  /* ---- Worker が copyhistory を受けるか（ルートの JSON の copyHistory: 'ch1'）。true / false は覚える・失敗（null）は覚えない ---- */
  var cap = { v: null, p: null };
  function endpoint() { try { var x = root.__v292Dfix697; var b = (x && typeof x.endpointBase === 'function') ? x.endpointBase() : ''; return (typeof b === 'string' && b) ? b.replace(/\/+$/, '') : ''; } catch (e) { return ''; } }
  function probe() {
    if (cap.v !== null) return Promise.resolve(cap.v);
    if (cap.p) return cap.p;
    var ep = endpoint(); if (!ep || typeof root.fetch !== 'function') return Promise.resolve(null);
    st.probes++;
    cap.p = new Promise(function (res) {
      var done = false, fin = function (v) { if (!done) { done = true; res(v); } };
      root.setTimeout(function () { fin(null); }, 15000);
      try {
        root.fetch(ep + '/', { method: 'GET', cache: 'no-store' }).then(function (r) {
          if (!r || r.status !== 200) { fin(null); return; }
          return r.json().then(function (j) { fin(!!(j && typeof j === 'object' && j.copyHistory === CAP)); }, function () { fin(null); });
        }, function () { fin(null); });
      } catch (e) { fin(null); }
    }).then(function (v) { cap.p = null; if (v === true || v === false) cap.v = v; return v; });
    return cap.p;
  }
  /* 入口を出すか（同期・通信なし。分からない間は出さない。ルートをまだ読んでいなければ読みに行く＝次に描くときに出る） */
  function on(id) {
    try {
      if (!who().on) return false;
      if (cap.v !== true) { if (cap.v === null && !cap.p) probe(); return false; }
      if (id === undefined) return true;
      id = String(id || ''); if (!ID_RE.test(id)) return false;
      var G = vg2(); if (!G) return false;
      return G.state(id) === 'visible';
    } catch (e) { return false; }
  }

  /* ---- 題名 ---- */
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function verLabel(savedAt) { var d = new Date(+savedAt || 0); return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + d.getHours() + ':' + p2(d.getMinutes()); }
  function cps(s) { try { return Array.from(s); } catch (e) { return String(s).split(''); } }
  function forkTitle(base, savedAt) {
    var suf = (+savedAt > 0) ? '（' + verLabel(savedAt) + ' の版）' : '（前の版）';
    var b = String(base == null ? '' : base).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, '').replace(/^\s+|\s+$/g, '');
    if (!b) b = '無題';
    var keep = cps(b), cut = false, t = b + suf;
    /* 40 字（コードポイントでも UTF-16 の長さでも）に収める。元の題名を後ろから削り「…」を付ける */
    while ((t.length > TITLE_MAX || cps(t).length > TITLE_MAX) && keep.length > 1) { keep.pop(); cut = true; t = keep.join('').replace(/\s+$/, '') + '…' + suf; }
    return t;
  }

  /* ---- 送りかけ（localStorage の決まった鍵 1 つ・{ v:2, newId, mid, f, a, at, title }。id そのものは newId だけ） ---- */
  function fnv(s) { var h = 0x811c9dc5; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); }
  function fpOf(src, row) { var s = src + '|' + row.kind + '|' + row.rev + '|' + row.hash; return fnv('a|' + s) + fnv('b|' + s); }
  function acctFp() { var m = me(); if (!m || m.accountId == null || String(m.accountId) === '') return ''; var s = 'fk1acct|' + String(m.accountId); return fnv('c|' + s) + fnv('d|' + s); }
  function okTitle(t) { return typeof t === 'string' && t.length > 0 && t.length <= TITLE_MAX && !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(t); }
  var pendMem = null;
  /* 形の正しい送りかけ（どの版・どのアカウントかは問わない）。時間では捨てない（GPT #127-ZU: 結果が決まるまで同じ id） */
  function shapeOk(o) { return !!(o && o.v === 2 && typeof o.f === 'string' && typeof o.a === 'string' && o.a && typeof o.newId === 'string' && ID_RE.test(o.newId) && o.mid === 'fk1:' + o.newId && typeof o.at === 'number' && okTitle(o.title)); }
  function lsSet(k, v) { try { root.localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function lsDel(k) { try { if (root.localStorage.getItem(k) != null) root.localStorage.removeItem(k); } catch (e) {} }
  /* 今のアカウントの送りかけ（版を問わない）。違うアカウントのものは消す。null = 無い */
  function readAny() {
    var a = acctFp(); if (!a) return null;
    var raw = lsg(SS_KEY), o = null; try { o = JSON.parse(raw || 'null'); } catch (e) { o = null; }
    if (raw != null && !shapeOk(o)) { lsDel(SS_KEY); o = null; }                 /* 壊れた・古い形（r1 は sessionStorage だったので無いはず） */
    if (o && o.a !== a) { lsDel(SS_KEY); bump('pend-other-account'); o = null; }   /* ★別のアカウントの送りかけは使わずに消す */
    if (o) return o;
    if (shapeOk(pendMem) && pendMem.a === a) return pendMem;                   /* localStorage に書けない端末: このタブの中だけ */
    return null;
  }
  function readPend(f) { var o = readAny(); return (o && o.f === f) ? o : null; }
  function writePend(o) { pendMem = o; lsSet(SS_KEY, JSON.stringify(o)); }
  function clearPend(newId) {   /* 決まった結果で消す。別のタブが別の送りかけに置き換えていたら、それは消さない */
    if (!newId || (pendMem && pendMem.newId === newId)) pendMem = null;
    var o = null; try { o = JSON.parse(lsg(SS_KEY) || 'null'); } catch (e) { o = null; }
    if (!newId || !o || o.newId === newId) lsDel(SS_KEY);
  }
  function localIds() { var h = {}; try { var m = JSON.parse(lsg('chr6_slots_meta') || '[]'); if (Array.isArray(m)) for (var i = 0; i < m.length; i++) if (m[i] && m[i].id != null) h[String(m[i].id)] = 1; } catch (e) {} return h; }
  function mint(src) {   /* HOME の newStory と同じ作り方 */
    var have = localIds();
    for (var i = 0; i < 8; i++) {
      var id = 's' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
      if (ID_RE.test(id) && id !== src && !have[id] && lsg('chr6_slot_' + id) == null) return id;
    }
    return null;
  }

  /* ---- 確認（読むだけ）。null = 通過 / 理由コード ---- */
  function timed(p, ms, dflt) { return new Promise(function (res) { var done = false, t = root.setTimeout(function () { if (!done) { done = true; res(dflt); } }, ms);
    Promise.resolve(p).then(function (v) { if (!done) { done = true; root.clearTimeout(t); res(v); } }, function () { if (!done) { done = true; root.clearTimeout(t); res(dflt); } }); }); }
  function precheck(src) {
    var w = who(); if (!w.on) return Promise.resolve('off:' + w.why);
    if (!ID_RE.test(src)) return Promise.resolve('id-shape');
    if (!W()) return Promise.resolve('no-transport');
    var G = vg2(); if (!G) return Promise.resolve('vault-unavailable');
    if (G.state(src) === 'hidden') return Promise.resolve('vault');
    return probe().then(function (c) {
      if (c !== true) return c === false ? 'copy-unavailable' : 'cap-unknown';
      return timed(G.authorize(src), AUTH_MS, 'unknown').then(function (a) {
        if (a === 'visible' || (FK_VAULT_GO === true && a === 'open')) return who().on ? null : 'off:changed';
        return a === 'unknown' ? 'vault-unknown' : 'vault';
      });
    });
  }

  /* ---- 通信 ---- */
  function call(fn) { return new Promise(function (res) { try { fn(function (r, e) { res({ r: r || null, e: e || null }); }); } catch (ex) { res({ r: null, e: 'THREW' }); } }); }
  /* getstory(newId) → { ok:true } / { why } */
  function check(X, newId) {
    st.readbacks++;
    return call(function (cb) { X.getStoryV2Once(newId, cb); }).then(function (g) {
      var r = g.r, j = r && r.j;
      if (!r) return { why: 'net' };
      if (r.status === 404) return { why: 'absent' };
      if (r.status !== 200 || !j || j.ok !== true) return { why: 'http:' + r.status };
      if (j.id != null && String(j.id) !== newId) return { why: 'id-mismatch' };
      if (String(j.authority || 'shadow') !== 'canonical') return { why: 'not-canonical' };
      if (j.deleted) return { why: 'deleted' };
      if (typeof j.rev !== 'number' || !(j.rev >= 1)) return { why: 'no-rev' };
      return { ok: true };
    });
  }
  var RETRYABLE = { 'idem-processing': 1, 'idem-race': 1 };
  /* 複製を 1 回。Promise<{ code: 'copied'|'refused'|'pending'|'unsettled'|'unverified', why?, newId? }> */
  function run(src, row, opt) {
    opt = opt || {}; src = String(src || '');
    if (st.busy) return Promise.resolve({ code: 'refused', why: 'busy' });
    if (!row || KINDS[row.kind] !== 1 || typeof row.rev !== 'number' || !(row.rev >= 1) || Math.floor(row.rev) !== row.rev || !HEX64.test(String(row.hash || ''))) return Promise.resolve({ code: 'refused', why: 'bad-row' });
    var X = W(); if (!X) return Promise.resolve({ code: 'refused', why: 'no-transport' });
    var onPhase = typeof opt.onPhase === 'function' ? opt.onPhase : function () {};
    st.busy = true; st.runs++;
    var title = (typeof opt.title === 'string' && opt.title) ? opt.title : forkTitle(opt.baseTitle, row.savedAt);
    var f = fpOf(src, row);
    /* 前に送りかけた（答えを確かめられなかった）→ まず在るかを確かめる。無いときだけ同じ newId・mid・題名（L1）で 1 回。
       時間がたっても別の id にはしない（GPT #127-ZU） */
    function retry(pend) {
      st.retries++;
      return check(X, pend.newId).then(function (c) {
        if (c.ok) { clearPend(pend.newId); return { code: 'copied', newId: pend.newId, readback: true }; }
        if (c.why !== 'absent') return { code: 'unsettled', why: 'readback:' + c.why };
        return send(X, src, row, pend.title, pend, true, onPhase);
      });
    }
    var p = precheck(src).then(function (why) {
      if (why) return { code: 'refused', why: why };
      var pend = readPend(f);
      if (pend) return retry(pend);   /* 同じ版の送りかけ（このタブ・別の HOME のタブ・閉じる前のタブのどれでも同じ newId・mid） */
      var other = readAny();
      var first = other ? check(X, other.newId) : Promise.resolve(null);
      return first.then(function (oc) {
        if (other) {   /* 別の版の送りかけ: 在れば（作れていた）片づけて進む。無い・分からないうちは新しく送らない（結果が決まるまで） */
          if (!oc || !oc.ok) return { code: 'refused', why: 'other-pending' };
          clearPend(other.newId);
        }
        if (!okTitle(title)) return { code: 'refused', why: 'bad-title' };
        var newId = mint(src); if (!newId) return { code: 'refused', why: 'mint-failed' };
        var np = { v: 2, newId: newId, mid: 'fk1:' + newId, f: f, a: acctFp(), at: Date.now(), title: title };
        if (!np.a) return { code: 'refused', why: 'off:no-account' };
        var again = readAny();   /* 別のタブが今ちょうど置いた送りかけがあれば、それを使う */
        if (again) return again.f === f ? retry(again) : { code: 'refused', why: 'other-pending' };
        writePend(np);   /* 送る前に置く（答えが来なくても、押し直しで同じ newId・mid・題名を使う） */
        var won = readAny();   /* 置いた直後に読み直す: 別のタブが上書きしていたら、そちらに合わせる（2 つ目を作らない） */
        if (won && won.newId !== np.newId) return won.f === f ? retry(won) : { code: 'refused', why: 'other-pending' };
        return send(X, src, row, title, np, false, onPhase);
      });
    });
    return p.then(function (res) {
      st.busy = false; res = res || { code: 'refused', why: 'no-result' };
      st.last = { code: res.code, why: res.why || null, at: Date.now() };   /* 理由コードだけ */
      if (res.code === 'copied') st.copied++; else bump(res.why || res.code);
      return res;
    }, function () { st.busy = false; bump('threw'); st.last = { code: 'refused', why: 'threw', at: Date.now() }; return { code: 'refused', why: 'threw' }; });
  }
  function send(X, src, row, title, pend, wasRetry, onPhase) {
    if (!who().on) return Promise.resolve({ code: 'refused', why: 'off:changed' });
    st.sends++;
    return call(function (cb) { X.copyHistoryOnce({ id: src, kind: row.kind, rev: row.rev, hash: row.hash, newId: pend.newId, title: title, mid: pend.mid }, cb); }).then(function (pc) {
      var r = pc.r, j = r && r.j, c = String((j && j.errorCode) || '');
      if (pc.e && !r && (/^BAD_/.test(String(pc.e)) || pc.e === 'NOT_LOGGED_IN')) { clearPend(pend.newId); return { code: 'refused', why: 'client:' + String(pc.e).slice(0, 30) }; }   /* 口が断った（送っていない） */
      if (r && r.status === 200 && j && j.ok === true) {
        if (j.id != null && String(j.id) !== pend.newId) return { code: 'unverified', why: 'answer-id-mismatch' };
        var info = { imagesCopied: (typeof j.imagesCopied === 'number') ? j.imagesCopied : null, memoryDropped: j.memoryDropped === true };
        return check(X, pend.newId).then(function (v) {
          if (!v.ok) return { code: 'unverified', why: 'verify:' + v.why };
          clearPend(pend.newId); return { code: 'copied', newId: pend.newId, imagesCopied: info.imagesCopied, memoryDropped: info.memoryDropped };
        });
      }
      if (r && (RETRYABLE[c] === 1 || (r.status === 409 && j && j.retryable === true))) return { code: 'pending', why: c || 'retryable' };   /* 決まっていない（idem-processing 等）→ 送りかけを残す・あとで同じ id で */
      if (r && r.status >= 400 && r.status < 500) {
        /* 押し直しで同じ newId が「使われている」／同じ mid で中身が違う（題名が変わった等）→ 前の送信で作れていたかを確かめる */
        if (wasRetry && (c === 'copy-newid-taken' || c === 'idem-key-reuse')) {
          return check(X, pend.newId).then(function (v) { if (v.ok) { clearPend(pend.newId); return { code: 'copied', newId: pend.newId, readback: true }; } clearPend(pend.newId); return { code: 'refused', why: c }; });
        }
        clearPend(pend.newId);   /* Worker の約束: 断ったときは何も書かない（何も作っていないと決まった） */
        return { code: 'refused', why: c || ('http:' + r.status) };
      }
      /* 答えが来ない（通信断・25 秒の時間切れ）／5xx: 届いたかどうか分からない → 送り直さない。getstory(newId) で確かめるだけ */
      try { onPhase('confirming'); } catch (e) {}
      return check(X, pend.newId).then(function (v) {
        if (v.ok) { clearPend(pend.newId); return { code: 'copied', newId: pend.newId, readback: true }; }
        return { code: 'unsettled', why: v.why === 'absent' ? 'readback-absent' : 'readback:' + v.why };
      });
    });
  }

  /* ================================================================ シート（RESTORE1 と同じ見た目・window.confirm は使わない） */
  var SHEET = 'fk1sheet', STY = 'fk1style', M = null;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  var NC = '何も作っていません。';
  var WHY_TEXT = {
    'copy-unavailable': 'いまはクラウドで複製できません。' + NC,
    'cap-unknown': 'クラウドが複製に対応しているかを確かめられませんでした。' + NC + '少し待ってから、もう一度お試しください。',
    'not-found': 'クラウドに元の物語が見つかりませんでした。' + NC,
    'not-canonical': 'この物語は、まだクラウドの正本として保存されていないため複製できません。' + NC,
    'copy-protected': 'パスコードのある物語は、ここからは複製できません。' + NC,
    'copy-vault-hold': 'この物語は複製できません。' + NC, 'vault': 'この物語は複製できません。' + NC,
    'STORY_UNAVAILABLE': 'この物語は複製できません。' + NC,   /* Worker の Vault の関門（op の前）が断ったとき */
    'STORY_LOCKED': 'パスコードのある物語は、ここからは複製できません。' + NC,   /* Worker のパスコードの関門（op の前） */
    'vault-unknown': '隠した物語かどうかを確かめられませんでした。' + NC + '少し待ってから、もう一度お試しください。',
    'vault-unavailable': '隠した物語かどうかを確かめられませんでした。' + NC,
    'copy-history-not-found': 'この版はクラウドにもう残っていません。ほかの版を選んでください。' + NC,
    'copy-not-schema2': 'この版は古い保存の形のため、複製できません。' + NC,
    'copy-newid-taken': '新しい物語の番号が使えませんでした。' + NC + 'もう一度お試しください。',
    'bad-new-id': '新しい物語の番号が使えませんでした。' + NC + 'もう一度お試しください。',
    'bad-title': '新しい物語の題名を受け付けてもらえませんでした。' + NC,
    'copy-incompatible': 'この版は、登場人物の記録の形がいまのアプリと合わないため複製できません。' + NC,
    'copy-foreign-id': 'この版には、ほかの物語の登場人物の記録が混ざっているため複製できません。' + NC,
    'copy-unmapped-id': 'この版には、ほかの物語の登場人物の記録が混ざっているため複製できません。' + NC,
    'cas-lost': 'クラウドの状態が途中で変わりました。' + NC + 'もう一度お試しください。',
    'idem-key-reuse': '前回の操作と内容が合いませんでした。' + NC + 'もう一度お試しください。',
    'copy-too-large': 'この版は大きすぎるため、新しい物語として作れません。' + NC,
    'copy-not-keepable': 'この版は、いまのクラウドに残せない設定を含むため複製できません。' + NC,
    'other-pending': '前に別の版で始めた複製の結果を、まだ確かめられていません。' + NC + '先にその版の画面で「新しい物語として開く」を押して確かめてください。'
  };
  function whyText(why) {
    why = String(why || '');
    if (WHY_TEXT[why]) return WHY_TEXT[why];
    if (why.indexOf('off:') === 0) return 'いまはこの操作を使えません。';
    return 'いまは複製できません。' + NC + '（' + why.slice(0, 40) + '）';
  }
  var DONE_TEXT = {
    pending: 'クラウドがまだ前回の操作を処理しています。しばらく待ってから「もう一度試す」を押してください（同じ内容で確かめます。二重には作りません）。',
    unsettled: '通信が途中で切れ、結果を確かめられませんでした。自動では送り直しません。少し待ってから「もう一度試す」を押すと、同じ内容で確かめます（二重には作りません）。',
    unverified: '「作った」という答えは来ましたが、新しい物語をクラウドで確かめられませんでした。念のため開きません。少し待ってから「もう一度試す」を押して確かめてください。'
  };
  function ensureStyle() {
    if (root.document.getElementById(STY)) return;
    var s = root.document.createElement('style'), S = '#' + SHEET; s.id = STY;
    s.textContent =
      S + '{position:fixed;inset:0;z-index:100003;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.72);padding:16px;box-sizing:border-box}' +
      S + ' .fk1card{background:#1b1b20;color:#f2f2f4;border:1px solid #3a3a44;border-radius:12px;width:100%;max-width:520px;padding:18px;box-sizing:border-box;font-size:14px;line-height:1.7;max-height:calc(100vh - 32px);overflow:auto}' +
      S + ' h2{margin:0 0 8px;font-size:17px}' + S + ' p{margin:0 0 8px;font-size:13px;color:#c8c8d0}' +
      S + ' .fk1soft{color:#ffcf7a;background:#2a2318;border:1px solid #574524;border-radius:8px;padding:8px 10px;font-size:12.5px;margin:0 0 10px}' +
      S + ' .fk1soft ul{margin:6px 0 0;padding-left:18px}' +
      S + ' .fk1msg{font-size:13px;margin:8px 0;color:#e8e8ee;min-height:1.2em}' + S + ' .fk1msg.ok{color:#9be3a8}' + S + ' .fk1msg.ng{color:#ff9d9d}' +
      S + ' .fk1btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}' +
      S + ' button{font:inherit;border-radius:8px;border:1px solid #4a4a56;background:#2a2a32;color:#f2f2f4;padding:8px 12px;cursor:pointer;min-height:44px}' +
      S + ' button.fk1go{background:#2d4a7a;border-color:#4064a0}' + S + ' button:disabled{opacity:.45;cursor:default}';
    (root.document.head || root.document.documentElement).appendChild(s);
  }
  function closeSheet() { if (M && M.phase === 'running') return; var e = root.document.getElementById(SHEET); if (e && e.parentNode) e.parentNode.removeChild(e); M = null; }
  function draw() {
    if (!M) return; ensureStyle();
    var box = root.document.getElementById(SHEET);
    if (!box) { box = root.document.createElement('div'); box.id = SHEET; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'この版を新しい物語として開く');
      box.addEventListener('click', onClick); root.document.body.appendChild(box); }
    var h = '<div class="fk1card"><h2>この版を新しい物語として開く</h2>';
    h += '<div class="fk1msg' + (M.kind ? ' ' + M.kind : '') + '" id="fk1msg">' + esc(M.msg || '') + '</div>';
    if (M.phase === 'confirm') {
      h += '<div class="fk1soft" role="note"><b>' + esc(M.label) + '</b> の版を、新しい物語として作って開きます。<br>新しい物語の題名: 「' + esc(M.newTitle) + '」' +
           '<ul><li>元の物語は変わりません（そのまま残ります）。</li>' +
           '<li>長期記憶は引き継がれません。新しい物語が、最近のターンからあらためて作ります。</li>' +
           '<li>人物の絵を写すのは、新しい形式の絵（asset v2）を使っている物語だけです。写すのはいまの絵です（この版のころの絵と違うことがあります）。それ以外の物語では、いつもどおり絵を作り直します。</li></ul></div>' +
           (M.pend ? '<p>前回の操作の結果を、まだ確かめられていません。押すと、まず同じ内容で確かめます（二重には作りません）。</p>' : '') +
           '<div class="fk1btns"><button type="button" class="fk1go" data-fk1="go">新しい物語として開く</button><button type="button" data-fk1="close">やめる</button></div>';
    } else if (M.phase === 'running') {
      h += '<div class="fk1btns"><button type="button" disabled>' + (M.confirming ? '結果を確かめています…' : '新しい物語を作っています…') + '</button></div>';
    } else {
      h += '<div class="fk1btns">' + (M.retry ? '<button type="button" class="fk1go" data-fk1="go">もう一度試す</button>' : '') + '<button type="button" data-fk1="close">閉じる</button></div>';
    }
    box.innerHTML = h + '</div>';
  }
  function onClick(e) {
    var t = e.target; if (!t || !t.closest) return;
    if (t === root.document.getElementById(SHEET)) { closeSheet(); return; }
    var b = t.closest('[data-fk1]'); if (!b || !M) return; var k = b.getAttribute('data-fk1');
    if (k === 'close') { closeSheet(); return; }
    if (k === 'go' && (M.phase === 'confirm' || (M.phase === 'done' && M.retry))) go();
  }
  function waitList(ms) {   /* HOME の一覧（fix757）を取り直し、答えが来るまで（最大 ms）待つ */
    return new Promise(function (res) {
      var F = null; try { F = root.__v292Dfix757; } catch (e) {}
      var started = false; try { started = !!(F && typeof F.refresh === 'function' && F.refresh()); } catch (e) { started = false; }
      if (!started) { res(false); return; }
      var t0 = Date.now();
      (function tick() {
        var c = null; try { c = F.status().code; } catch (e) { c = null; }
        if (c !== 'REFRESH' || Date.now() - t0 >= ms) { res(c === 'OK'); return; }
        root.setTimeout(tick, 200);
      })();
    });
  }
  function openNew(m, newId) {
    if (M !== m) return;   /* シートを閉じたら開かない */
    try { var H = root.__v292DhomeRS1; if (H && typeof H.open === 'function') H.open(newId); else root.location.href = 'index.html?story=' + encodeURIComponent(newId); } catch (e) {}
  }
  function go() {
    var m = M; m.phase = 'running'; m.msg = ''; m.kind = ''; m.confirming = false; m.retry = false; draw();
    run(m.src, m.row, { title: m.newTitle, onPhase: function (ph) { if (M === m && ph === 'confirming') { m.confirming = true; m.msg = '通信が途中で切れました（時間切れ）。結果を確かめています…（自動では送り直しません）'; draw(); } } }).then(function (res) {
      if (M !== m) return;
      m.phase = 'done'; m.confirming = false; m.pend = false;
      if (res.code === 'copied') {
        m.kind = 'ok'; m.msg = '新しい物語「' + m.newTitle + '」を作りました（元の物語はそのままです）。一覧を読み直して開きます…'; draw();
        waitList(8000).then(function () { root.setTimeout(function () { openNew(m, res.newId); }, 300); });
        return;
      }
      m.kind = 'ng';
      if (res.code === 'pending' || res.code === 'unsettled' || res.code === 'unverified') { m.retry = true; m.msg = DONE_TEXT[res.code]; draw(); return; }
      m.msg = whyText(res.why); draw();
    });
  }
  /* シートを開く（RESTORE1 の画面のボタンから）。spec = { srcId, kind, rev, hash, savedAt, turnCount, title }。Promise<{ code, why? }> */
  function openSheet(spec) {
    spec = spec || {};
    if (M && M.phase === 'running') return Promise.resolve({ code: 'busy' });
    var src = String(spec.srcId || '');
    if (!on(src)) { var w = who(); return Promise.resolve({ code: 'off', why: w.on ? (cap.v !== true ? 'cap' : 'vault') : w.why }); }
    var row = { kind: spec.kind, rev: spec.rev, hash: spec.hash, savedAt: +spec.savedAt || 0, turnCount: Math.max(0, +spec.turnCount || 0) };
    if (KINDS[row.kind] !== 1 || typeof row.rev !== 'number' || !(row.rev >= 1) || Math.floor(row.rev) !== row.rev || !HEX64.test(String(row.hash || ''))) return Promise.resolve({ code: 'refused', why: 'bad-row' });
    closeSheet();
    var label = (row.savedAt > 0 ? verLabel(row.savedAt) : '前') + (row.turnCount ? '・' + row.turnCount + 'ターン' : '');
    var pd = readPend(fpOf(src, row));   /* L1: 送りかけがあれば、その題名で（押し直しで同じ内容を送る） */
    M = { src: src, row: row, label: label, newTitle: pd ? pd.title : forkTitle(spec.title, row.savedAt), phase: 'confirm', msg: '', kind: '', pend: !!pd };
    st.opened++; draw();
    return Promise.resolve({ code: 'confirm' });
  }

  /* アカウントが分かったら、ルートを 1 回だけ読む（効く人だけ） */
  try { root.addEventListener('chr:account-me', function () { try { if (who().on && cap.v === null) probe(); } catch (e) {} }); } catch (e) {}
  try { root.setTimeout(function () { try { if (who().on && cap.v === null) probe(); } catch (e) {} }, 0); } catch (e) {}

  root.__v292DfixFORK1 = {
    version: VERSION, who: who, on: on, openSheet: openSheet, closeSheet: closeSheet, prime: function () { try { if (who().on) return probe(); } catch (e) {} return Promise.resolve(null); },
    /* 試験・コンソール用（どれも入口と同じ確認を通る） */
    run: function (src, row, opt) { return run(String(src || ''), row, opt); },
    title: forkTitle, whyText: whyText,
    status: function () { return JSON.parse(JSON.stringify({ version: VERSION, who: who(), cap: cap.v, probes: st.probes, opened: st.opened, runs: st.runs, sends: st.sends, copied: st.copied, readbacks: st.readbacks, retries: st.retries, refused: st.refused, last: st.last, busy: st.busy, sheet: M ? M.phase : null, pending: !!(lsg(SS_KEY) != null || pendMem) })); }
  };
})(typeof window !== 'undefined' ? window : null);
