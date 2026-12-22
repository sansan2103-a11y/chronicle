/* v292DfixTURNKEEP1 — 届いた応答を持ったまま、同じ関門に入り直す（GPT #COWORK-3187 A2・B-a・2026-12-22）
 * ------------------------------------------------------------------------------------------------------------------
 * 困っていたこと（実測）: 別のタブで新しい物語の初回保存が進んでいる間（成功する途中でも）、または 503 などで失敗の記録
 *   （v292Dfix750_matTxn）が残っている間に、この物語の本文の応答が届くと、TURN_PARSE / TURN_COMMIT の関門（fix748）が断り、
 *   生成済み・精算済みの応答が捨てられて、どこからも戻せなかった。
 * すること: 断られたとき、応答（＝関門に渡す関数 fn が閉じ込めている値）を **メモリに持ったまま** 待ち、断られた理由が無くなったら
 *   **同じ関門** にもう一度入る。時間がたったから通すのではない。関門が断る間は 1 度も通らない。
 *   ・fn は断られた間 1 度も走っていない（fix748.run の契約）。通ったとき 1 回だけ走る（ran の印でも守る）。
 *   ・本文 AI・記録係を呼び直さない。精算に触らない。失敗の記録（journal）を読む・消す・書き換えることはしない（有無だけを見る）。
 *   ・応答を localStorage / sessionStorage / IndexedDB に書かない。このページを閉じる・読み込み直すと失われる（閉じる前に確認を出す）。
 * 入り直す前に毎回確かめること（1 つでも違えば、応答は使わず、理由を画面に出す）:
 *   同じ S・同じ物語・全部のターンの入力と本文・別のタブで進んでいない（fix945）・同じ送信の試行（CP1）・同じアカウント・使える状態。
 *   ★r2（GPT #COWORK-3198 L2）: 「変わった」と分かったときだけ破棄し、「確かめられない」（確認の部品の例外・答えが来ない）ときは保留する。
 *   待った後だけ、サーバーに /auth/me を 1 回聞く（この端末の覚えだけで決めない）。Vault は VAULTGATE2.authorize（毎回新しい答え）が
 *   visible / open のときだけ進む。hidden・分からない = 進まない（通信か施錠の状態が戻るのを待つ）。画面に本文は出さない。
 * 待つ間: S.inFlight = true（送信・続き・やり直しは既存の関門で止まる）。waiting() を G.submit / cont / retry の入口でも見る。
 * 関門が最初から通る普通のターン: run() を 1 回呼ぶだけ（通信・待ち・画面の追加 0）。
 * kill: localStorage v292DfixTURNKEEP1Off='1'（待っている最中・関門の中で走らせる直前でも効く。断られたら捨てる従来の動き）。部品が無いときも従来どおり。
 * 検証口: window.__v292DfixTURNKEEP1.status()（件数と理由だけ。本文・物語の名前を持たない）
 * ------------------------------------------------------------------------------------------------------------------ */
(function () {
  'use strict';
  if (window.__v292DfixTURNKEEP1) return;
  var VER = 'turnkeep1-20261222-r4', KILL = 'v292DfixTURNKEEP1Off', JOURNAL = 'v292Dfix750_matTxn', SESS = 'v292Dfix837_sess', NOTE = 'v292DfixTURNKEEP1-note';
  var TICK = 300, LONG = 15000, ASK_LIMIT = 10000,   /* 確認と再入場 1 回の期限。過ぎたら無効にして、後で新しく聞き直す */
      BACKOFF = [1000, 2000, 5000, 10000], PLAY = { beta: 1, paid: 1, owner: 1 };   /* PLAY = fix893 と同じ */
  var CUR = null, st = { waits: 0, passed: 0, dropped: {}, asks: 0, unsure: {}, maxMs: 0, last: null };
  function lsg(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function off() { try { return localStorage.getItem(KILL) === '1'; } catch (e) { return true; } }
  function killedNow() { return lsg(KILL) === '1'; }   /* 待っている間: 読めないときは「止められた」とは決めない（保留のまま） */
  function journal() { try { return localStorage.getItem(JOURNAL) != null; } catch (e) { return true; } }
  function bump(o, k) { k = String(k).slice(0, 40); o[k] = (o[k] || 0) + 1; }
  function storyId() { var k = null; try { k = window.__chronicleDocumentStoryKey || null; } catch (e) {} return k ? (String(k).indexOf('chr6_slot_') === 0 ? String(k).slice(10) : 'default') : null; }
  /* 全部のターンの比べ方（M2・r4 = GPT #COWORK-3209 Z2）。入力の種類・入力文は 1 字でも違えば変更。本文は、次の「消してよいもの」だけの違いなら変更としない。ほかは 1 字でも違えば変更:
       ・空白・改行・句読点「、」「。」・三点リーダー「…」「‥」・2 つ以上続くダッシュ「——」「――」（自動の表記の直し fix458・fix555・fix648・A2READ1 が足し引きする字だけ）
         ただし両側が数字（漢数字も）か英字のときは、そこに区切りがあったことを残す（「1、2時間」と「12時間」・「a way」と「away」は別）
       ・表示の飾りのタグ（下の INLINE・BLOCK）
     消さないもの（＝変更とみなす）: 長音「ー」・小数点・符号・範囲の「〜」・疑問符と感嘆符・中黒・かっこ・「っ」「ゃ」・濁点・全角と半角の違い・1 つだけのダッシュ。
     飾り以外のタグは名前と属性を比べる。属性は外側の引用符と並び順・空白だけをそろえ、値の中の字は 1 字も変えない。
     利用者が会話ログで話者を直した記録（SFL1 の _sflCorrections の有効な分）も比べる。時刻・版などは見ない。自動の話者の付け直し（_convSays・_convSayMeta）・人物の設定・要約などは見ない。
     文字列は参照で持つ（変わらなければ比較は一瞬） */
  function txt(v) { return typeof v === 'string' ? v : (v == null ? '' : JSON.stringify(v)); }
  function prose(v) { return Array.isArray(v) && v.every(function (x) { return typeof x === 'string'; }) ? v.join('\n') : txt(v); }
  var INLINE = /^(b|i|em|strong|u|mark|span|font)$/, BLOCK = /^(br|p|div)$/, TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9_:-]*)((?:\s(?:"[^"]*"|'[^']*'|[^<>"'])*)?)(\/?)>|<(\/?)([a-zA-Z][a-zA-Z0-9_:-]*)([^<>]*)>/g;
  var EDGE = '[0-9０-９〇零一二三四五六七八九十百千万億兆A-Za-zＡ-Ｚａ-ｚ]', SOFT = '(?:[\\s\\u3000、。…‥]|[—―─]{2,}(?![—―─]))+', GAP = new RegExp('(' + EDGE + ')' + SOFT + '(?=' + EDGE + ')', 'g'), SOFTS = new RegExp(SOFT, 'g');
  function attrsOf(s) { var out = [], re = /([^\s=\/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+)))?/g, m, left = s;
    while ((m = re.exec(s))) { out.push([m[1].toLowerCase(), m[2] != null ? m[2] : m[3] != null ? m[3] : m[4] != null ? m[4] : null]); left = left.replace(m[0], ''); }
    return left.replace(/[\s\/]/g, '') ? ['?', s] : out.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; }); }   /* 読み切れない書き方は、そのままの字で比べる */
  /* 意味を持つ字と印だけの列にする。印は U+0000 で始め、本文に元からある U+0000 は別の印に逃がす（取り違えない） */
  function bare(v) {
    var tags = [], s = prose(v); try { s = s.normalize('NFC'); } catch (e) {}
    s = s.replace(/\u0000/g, '\u0000z').replace(TAG, function (m, c1, n1, a1, e1, c2, n2, a2) { var name = (n1 || n2).toLowerCase(), close = c1 || c2 || '', at = n1 ? a1 : a2;
      if (INLINE.test(name)) return ''; if (BLOCK.test(name)) return ' '; tags.push([close, name, close ? '' : attrsOf(at.replace(/\/\s*$/, ''))]); return '\u0000t'; });
    s = s.replace(GAP, '$1\u0000n').replace(SOFTS, '');
    return JSON.stringify([s, tags]);
  }
  function printOf(S) { return S.turns.map(function (t) { return t ? [txt(t.inputType), txt(t.playerText), prose(t.narrative), fixes(t)] : null; }); }
  /* 話者の訂正: [どの札か, 直した先]。sid は札の番号で、番号だけが付け直されたとき（同じ台詞の中で同じ順番の札を指している）は同じとみなす */
  function fixes(t) {
    var c = t._sflCorrections, cs = Array.isArray(t._convSays) ? t._convSays : []; if (c == null) return []; if (!Array.isArray(c)) return [{ odd: JSON.stringify(c) }];
    return c.filter(function (r) { return r && r.eff !== false; }).map(function (r) { var at = -1, nth = null, k = 0; for (var i = 0; i < cs.length; i++) if (cs[i] && r.sid && cs[i]._sid === r.sid) { at = i; break; }
      if (at >= 0) { nth = 0; for (; k < at; k++) if (cs[k] && cs[k].say === cs[at].say) nth++; nth = nth + '/' + txt(cs[at].say); }
      return { same: JSON.stringify([r.ci, r.key, r.to, r.toId || null]), sid: r.sid == null ? null : String(r.sid), nth: nth }; });
  }
  function sameFixes(a, b) { return a.length === b.length && a.every(function (x, i) { var y = b[i]; return x.odd === y.odd && x.same === y.same && (x.sid === y.sid || (x.nth !== null && x.nth === y.nth)); }); }
  function sameTurns(S, p) {
    if (S.turns.length !== p.length) return false;
    for (var i = 0; i < p.length; i++) { var t = S.turns[i], q = p[i]; if (!t || !q) { if (!t && !q) continue; return false; }
      if (txt(t.inputType) !== q[0] || txt(t.playerText) !== q[1] || !sameFixes(fixes(t), q[3])) return false; var n = prose(t.narrative); if (n !== q[2] && bare(n) !== bare(q[2])) return false; }
    return true;
  }
  /* 別のタブで同じ物語が進んだか（fix945）→ '' | 'drop:…' | 'wait:…'。M1: 有効なのに答えが得られない（例外・真偽でない答え・部品が無い）ときは保留 */
  function generation(id, deep) {
    if (lsg('v292Dfix945Off') === '1') return '';   /* fix945 を止めている端末: 保存の側も確かめない（従来どおり） */
    try { var X = window.__v292Dfix945; if (!X || X.state().on !== true) return 'wait:generation-unknown';
      var a = X.isStale(id); if (a === true) return 'drop:advanced-in-another-tab'; if (a !== false) return 'wait:generation-unknown';
      if (deep) { var b = X.check(id); if (b === true) return 'drop:advanced-in-another-tab'; if (b !== false) return 'wait:generation-unknown'; }
      return '';
    } catch (e) { return 'wait:generation-unknown'; }
  }

  /* ---- アカウント。local = アカウントの無い配信先 ---- */
  function acctNow() {
    var F = null; try { F = window.__v292Dfix893; } catch (e) {} if (!F || F.active !== true) return { local: true };
    var m = null, mk = null, raw = null; try { m = F.serverMe(); raw = localStorage.getItem(SESS); } catch (e) { return { unknown: true }; } try { var o = JSON.parse(raw || 'null'); mk = (o && o.acct) ? String(o.acct) : null; } catch (e) {}
    return { local: false, me: (m && m.accountId) ? String(m.accountId) : null, status: m ? m.status : null, ent: m ? m.entitlement : null, mark: mk };
  }
  function acctChanged(a, id0) {   /* a = 待ち始めたとき */
    var b = acctNow(); if (b.unknown) return 'account-unreadable'; if (a.local && b.local) return ''; if (a.local !== b.local) return 'other-account';
    if ((b.me && b.me !== id0) || (b.mark && b.mark !== id0)) return 'other-account';
    if ((a.me && !b.me) || (a.mark && !b.mark)) return 'signed-out';
    if (b.me && (String(b.status) !== 'active' || !PLAY[b.ent])) return 'rights-changed';
    return '';
  }
  /* '' = 待ち始めたときと同じ ／ 'drop:<why>' = 変わったと分かった ／ 'wait:<why>' = 確かめられない */
  function changed(k, deep) {
    var S = null; try { S = k.c.state(); } catch (e) { return 'wait:state-unknown'; }
    if (!S || !S.turns || S !== k.S) return 'drop:state-replaced';
    if (storyId() !== k.id) return 'drop:other-story';
    var a = acctChanged(k.acct, k.acctId); if (a) return (a === 'account-unreadable' ? 'wait:' : 'drop:') + a;
    try { if (!k.c.alive()) return 'drop:superseded'; } catch (e) { return 'wait:attempt-unknown'; }
    /* 編集の保存が断られると、本文は一瞬だけ変わってすぐ戻る（saveEdit）→ 続けて 2 回違ったときだけ「変わった」とする。1 回目は通さず待つ */
    if (!sameTurns(S, k.print)) { if (k.diffAt && Date.now() - k.diffAt >= TICK) return 'drop:turns-changed'; if (!k.diffAt) k.diffAt = Date.now(); return 'wait:turns-differ'; }
    k.diffAt = 0;
    return generation(k.id, deep);
  }
  /* 待った後だけ: サーバーに今のアカウントを聞き、Vault の新しい答えを取る → 'ok' | 'wait:<why>' | 'drop:<why>'。期限は呼ぶ側が持つ（M4） */
  function authorize(k, ac) {
    st.asks++; if (k.acct.local) return Promise.resolve('ok');
    return fetch('/api/auth/me', { method: 'GET', credentials: 'same-origin', cache: 'no-store', headers: { 'x-chronicle-csrf': '1' }, signal: ac ? ac.signal : undefined })
      .then(function (r) { return r.json().then(function (j) { return { s: r.status, j: j || {} }; }, function () { return { s: r.status, j: {} }; }); }, function () { return { s: 0, j: {} }; })
      .then(function (x) {
        if (x.s === 401) { try { window.__v292Dfix893.refreshMe(); } catch (e) {} return 'drop:signed-out'; }
        if (x.s === 403 && /^(ACCOUNT_SUSPENDED|ENTITLEMENT_REQUIRED|ACCOUNT_LEDGER_MISSING)$/.test(String(x.j.errorCode))) return 'drop:rights-changed';
        if (x.s !== 200 || x.j.ok !== true || !x.j.accountId) return 'wait:account-unknown';
        if (String(x.j.accountId) !== k.acctId) return 'drop:other-account';
        if (String(x.j.status) !== 'active' || !PLAY[x.j.entitlement]) return 'drop:rights-changed';
        var V = window.__v292DfixVAULTGATE2; if (!V || typeof V.authorize !== 'function') return 'wait:vault-unknown';
        return Promise.resolve(V.authorize(k.id)).then(function (v) { return (v === 'visible' || v === 'open') ? 'ok' : 'wait:vault-' + (v === 'hidden' ? 'closed' : 'unknown'); });
      });
  }
  /* 施錠・隠す操作の合図。確認の後・確定の前に届いたら、その確認は使わない */
  var VSIG = 0; try { window.addEventListener('chr:vault2-blocked', function () { VSIG++; }); window.addEventListener('storage', function (ev) { if (ev && (ev.key === 'v292DfixLE4sig' || ev.key === 'v292DvaultChangeSig')) VSIG++; }); } catch (e) {}

  /* ---- 画面（本文・物語の名前は出さない。fix827 の「自動では再開しません」の板は、ここでは事実と違うので出さない） ---- */
  function say(text) {
    try {
      var d = document.getElementById(NOTE); if (!text) { if (d) d.remove(); return; } if (d && d.textContent === text) return;
      if (!d) { d = document.createElement('div'); d.id = NOTE; d.setAttribute('role', 'status'); d.setAttribute('aria-live', 'polite');
        d.style.cssText = 'position:fixed;left:50%;top:calc(60px + env(safe-area-inset-top));transform:translateX(-50%);z-index:99997;width:max-content;max-width:min(90vw,520px);box-sizing:border-box;background:#1f3144;color:#e3efff;border:1px solid #4a6078;border-radius:10px;padding:10px 14px;font-size:13px;line-height:1.6;box-shadow:0 4px 16px rgba(0,0,0,.5)';
        (document.body || document.documentElement).appendChild(d); }
      d.textContent = text;
    } catch (e) {}
  }
  var T_SHORT = '文章は届いています。別の物語の保存が終わるのを待って、続きに加えます。';
  var T_LONG = '文章は届いていますが、まだ続きに加えていません（保存もまだです）。別の物語の最初の保存が終わっていないためです。その物語を別のタブで開いて解消すると、ここで自動で続きに加えます。このページは閉じたり読み込み直したりしないでください（届いた文章が失われます）。';
  var T_UNSURE = '文章は届いていますが、いまの状態を確かめられないため、まだ続きに加えていません。確かめられると、自動で続きに加えます。このページは閉じたり読み込み直したりしないでください（届いた文章が失われます）。';
  function dropText(why) {
    if (acctWhy(why)) return '届いていた文章は、待っている間にアカウントの状態が変わったため、続きに加えませんでした。';
    return '届いていた文章は、待っている間に物語が変わったため、続きに加えませんでした。送った文は入力欄に戻しました。';
  }
  function acctWhy(why) { return /^(other-account|signed-out|rights-changed)$/.test(why); }
  function guardClose(ev) { if (!CUR) return; try { ev.preventDefault(); ev.returnValue = ''; } catch (e) {} return ''; }

  /* c = { state(): S, alive(): この送信の試行がまだ最新か, held(): 待ち始めたときに 1 回呼ぶ, setMode(m) } */
  function runKeep(run, label, fn, c) {
    return run(label, fn).then(function (x) {
      if ((x && x.ran) || off() || !c || CUR) return x;
      if (!x || !/^(MATERIALIZATION_RECONCILE_REQUIRED|CROSS_CONTEXT_BUSY)$/.test(String(x.reason))) return x;   /* 自然に、または利用者の操作で無くなる理由だけ */
      var S = null; try { S = c.state(); } catch (e) {} var id = storyId(), a = acctNow(), aid = a.unknown ? null : a.local ? 'local' : (a.me || a.mark); if (!S || !S.turns || !id || !aid) return x;
      var k = { c: c, S: S, id: id, acct: a, acctId: aid, print: printOf(S), diffAt: 0, t0: Date.now(), busy0: S.inFlight, mode0: S.mode, ran: false };
      CUR = k; st.waits++; st.last = { label: String(label), reason: String(x.reason) };
      try { if (c.held) c.held(); } catch (e) {} try { window.addEventListener('beforeunload', guardClose); } catch (e) {}
      return new Promise(function (resolve, reject) {
        var last = x, fails = 0, nextAsk = 0, unsure = false, done = false, ask = null;   /* ask = いま有効な確認（1 つだけ）。{ t, sig, ac }。無効にする = ask を別のものに替える */
        function close() { done = true; CUR = null; forget(); st.maxMs = Math.max(st.maxMs, Date.now() - k.t0); S.inFlight = k.busy0; say(''); try { window.removeEventListener('beforeunload', guardClose); } catch (e) {} }
        function forget() { var a = ask; ask = null; if (a && a.ac) try { a.ac.abort(); } catch (e) {} }
        /* 使わずに終わる。アカウントが変わっていたら、前の人の入力文を入力欄に戻させない（keepNoInput → _dadmHold） */
        function giveUp(reason, why) { if (done) return; close(); st.last.end = why; var r = {}; for (var p in last) r[p] = last[p]; r.ran = false; if (reason) r.reason = reason; r.keepWhy = why; if (acctWhy(why) || acctChanged(k.acct, k.acctId)) r.keepNoInput = true;
          if (reason && why !== 'superseded') r.keepText = dropText(why); resolve(r); }
        function drop(why) { if (done) return; bump(st.dropped, why); giveUp('TURNKEEP_DROPPED', why); }
        function hold(why) { bump(st.unsure, why); unsure = true; }
        function later(why) { forget(); hold(why); nextAsk = Date.now() + BACKOFF[Math.min(fails++, BACKOFF.length - 1)]; }
        function live(a) { return !done && ask === a && Date.now() - a.t <= ASK_LIMIT && a.sig === VSIG && !journal(); }
        /* TICK ごとに必ず回る。確認の答えを待っている間も、止める鍵・物語・アカウントの変化を見る */
        function tick() {
          if (done) return;
          try { step(); } catch (e) { later('threw'); }
          if (!done) setTimeout(tick, TICK);
        }
        function step() {
          if (k.ran) return;   /* もう走った。関門の約束が返るのを待つだけ（ここで捨てると、確定したのに「加えなかった」と出る） */
          if (killedNow()) return giveUp('', 'killed');
          var c1 = changed(k, false); if (c1.indexOf('drop:') === 0) return drop(c1.slice(5));
          S.inFlight = true;   /* 裏の別の通信が終わって false に戻しても、待つ間は送信中のまま */
          if (journal()) { if (ask) forget(); unsure = false; return say(Date.now() - k.t0 < LONG ? T_SHORT : T_LONG); }
          if (c1) hold(c1.slice(5));
          if (unsure) say(T_UNSURE);
          if (ask && Date.now() - ask.t > ASK_LIMIT) later('no-answer');
          if (ask || c1 || Date.now() < nextAsk) return;
          enter();
        }
        function enter() {
          var a = ask = { t: Date.now(), sig: VSIG, ac: null }; try { a.ac = new AbortController(); } catch (e) {}
          Promise.resolve().then(function () { return authorize(k, a.ac); }).then(function (v) {
            if (!live(a)) { if (!done && ask === a) later('expired'); return; }   /* 期限の後・合図の後・記録が戻った後に届いた答えは使わない */
            if (v.indexOf('drop:') === 0) return drop(v.slice(5));
            if (v !== 'ok') return later(v.slice(5));
            var stop = null;
            return run(label, function () {   /* 関門の中（同期）。もう一度だけ全部を確かめてから、1 回だけ走らせる */
              if (k.ran || !live(a)) { stop = 'wait:expired'; return null; }
              if (killedNow()) { stop = 'killed'; return null; }
              stop = changed(k, true); if (stop) return null;
              if (killedNow()) { stop = 'killed'; return null; }   /* 確かめている間に止められた */
              S.inFlight = k.busy0; if (S.mode !== k.mode0 && c.setMode) c.setMode(k.mode0);   /* 待つ間に入力の種類を押し替えていても、送ったときの種類で確定する */
              k.ran = true; stop = '';
              return fn();
            }).then(function (y) {
              if (stop === '') { if (done) return; if (y && y.ran) { st.passed++; close(); st.last.end = 'passed'; return resolve(y); } close(); st.last.end = String(y && y.reason); return resolve(y); }   /* 走った（または走って失敗した）= 従来の出口 */
              if (done || ask !== a) return;
              if (stop === 'killed') return giveUp('', 'killed');
              if (stop) return stop.indexOf('drop:') === 0 ? drop(stop.slice(5)) : later(stop.slice(5));
              if (/^(MATERIALIZATION_RECONCILE_REQUIRED|CROSS_CONTEXT_BUSY)$/.test(String(y && y.reason))) { last = y; fails = 0; return forget(); }   /* 同じ理由でまた断られた = 待ち続ける */
              last = y; close(); st.last.end = String(y && y.reason); var r = {}; for (var p in y) r[p] = y[p]; if (acctChanged(k.acct, k.acctId)) r.keepNoInput = true; resolve(r);   /* 別の理由の断り = 従来の出口 */
            });
          }).catch(function (e) { if (done) return; if (k.ran) { close(); st.last.end = 'threw'; return reject(e); } if (ask === a) later('threw'); });   /* fn の例外は従来どおり送信の失敗の出口へ。確認の側の例外は保留 */
        }
        tick();
      });
    });
  }
  window.__v292DfixTURNKEEP1 = { VER: VER, off: off, runKeep: runKeep, waiting: function () { return !!CUR; }, status: function () { return { off: off(), waiting: !!CUR, st: JSON.parse(JSON.stringify(st)) }; } };
})();
