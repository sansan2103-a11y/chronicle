/* v292DfixINPEDIT1-input-edit.js — ★INPEDIT1（2026-12-22・Owner「Do、Say、Storyでユーザーが入力した内容も簡単に編集できるようにしたい」）
 * 展開の描写の、自分の入力の行（.player-line）を押すと、その行の中（文のすぐ右）に「✎ 入力を直す」が出る。押すと小さな画面でその文だけを直せる。
 * ふだんは何も出さない（Owner 決定 2026-12-22・B 案）。ボタンは行の中に置くので本文を隠さない。別の所を押す・スクロール・6 秒・Esc で消える。
 * ボタンは行の中にいつもあり（見えないだけ）、Tab と読み上げで届く。Tab で来たときは見える。文字を選んでいる間は出さない。
 * 直すもの: S.turns[i].playerText。SAY のときだけ、会話ログの主人公のカード（_convSays の入力の写し）も同じ 1 回の保存で直す。
 * 変えないもの: 本文・ほかのターン・入力の種類・傷や状態などの記録。新しい保存の項目・鍵・通信は無い。AI は呼ばない。
 * 保存: 会話カードの ✕（EDIT01）と同じ S.saveD。書けなかった・hold・例外のときはメモリも元に戻し、画面は閉じない。
 * 守り（GPT #COWORK-3191 S8・#COWORK-3197 J2・#COWORK-3203 T1）: 開いた後に、履歴のどこか・物語・アカウントが変わったら書かない。物語の鍵（Vault）は、保存のたびに VAULTGATE2.authorize で確かめる。
 *   施錠・アカウントの変更・ページを離れるときは、画面を閉じて書きかけの文を消す。書きかけの文・入力の文は、ログにも端末の記録にも残さない。
 * SAY でカードを特定できず、入力の写しらしいカードが残るときは、知らせを「入力を直しました。会話ログの台詞は変更していません。」にする（#3203 T3）。
 * 対象外: アプリが作った入力（「続きを書く」・始まりの場面）。空にはできない（空の入力のまま「生成し直す」を押すと、前のターンを消した後に送信が止まるため）。
 * 既定 ON（全端末）。kill: localStorage v292DfixINPEDIT1Off='1'（押すたびに見る＝その場で止まる）。診断: window.__v292DfixINPEDIT1.stats()（件数だけ。文は持たない） */
(function (root) {
  'use strict';
  if (root.__v292DfixINPEDIT1) return;
  var VER = 'inpedit1-20261223i', DEFAULT_ON = true;
  var CONT = '続きを自然に進めてください。';
  var st = { taps: 0, opens: 0, saves: 0, undos: 0, same: 0, refused: 0, reverted: 0, closed: 0, drift: 0, err: 0 };
  function ls(k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } }
  function on() { try { return ls('v292DfixINPEDIT1Off') !== '1' && (DEFAULT_ON || ls('v292DfixINPEDIT1On') === '1'); } catch (e) { return false; } }
  function acct() {   /* 使っている人の目印（答えの写し＋別タブでも変わる印）。どちらかが変われば別の人・ログアウトとして扱う */
    var a = '', b = ''; try { var f = root.__v292Dfix893, m = f && typeof f.me === 'function' ? f.me() : null; a = m ? String(m.accountId || m.acct || '') : ''; } catch (e) {}
    try { var o = JSON.parse(ls('v292Dfix837_sess') || 'null'); b = o && o.sid === 'cookie' ? String(o.acct || '') : ''; } catch (e) {}
    return a + '|' + b;
  }
  /* 'ok' | 'hidden'（隠した物語・施錠中）| 'unknown'（確かめられない）。Vault の無い人では通信は増えない（VAULTGATE2 の決まり） */
  function allowed(story) {
    try { var V = root.__v292DfixVAULTGATE2; if (!V || typeof V.authorize !== 'function') return Promise.resolve('unknown');
      return Promise.resolve(V.authorize(story.replace(/^chr6_slot_/, ''))).then(function (x) { return x === 'visible' || x === 'open' ? 'ok' : x === 'hidden' ? 'hidden' : 'unknown'; }, function () { return 'unknown'; });
    } catch (e) { return Promise.resolve('unknown'); }
  }
  function getS() { try { return typeof root.__chronicleGetState === 'function' ? root.__chronicleGetState('inpedit1') : null; } catch (e) { return null; } }
  function storyKey() { try { return String(root.__chronicleDocumentStoryKey || ''); } catch (e) { return ''; } }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function norm(s) { return String(s == null ? '' : s).replace(/[\s　。、，．！？!?…‥・「」『』]/g, ''); }
  function fnv(h, s) { for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h; }
  /* 履歴の目印（ターンの数＋全ターンの種類・入力・本文）。メモリだけ */
  function history(S) { var h = 0x811c9dc5, T = S.turns; for (var i = 0; i < T.length; i++) { var t = T[i] || {}; h = fnv(h, String(t.inputType) + '\u0001' + String(t.playerText) + '\u0001' + String(t.narrative) + '\u0002'); } return T.length + ':' + (h >>> 0).toString(36); }
  function cleanSay(s) { return String(s).replace(/^[「『]|[」』]$/g, ''); }   /* index.html fix193 がカードを作るときと同じ */

  /* ---------- 純関数 ---------- */
  function editable(turn, idx) {
    if (!turn || typeof turn.playerText !== 'string' || !turn.playerText.trim() || !/^(DO|SAY|STORY)$/.test(String(turn.inputType))) return false;
    var t = turn.playerText.trim();
    if (turn.inputKind === 'cont' || (turn.inputType === 'STORY' && t.replace(/。$/, '') === CONT.replace(/。$/, ''))) return false;
    if (idx === 0 && turn.inputType === 'STORY' && /^物語の幕開け。[\s\S]{0,140}ズームインする/.test(t)) return false;
    return true;
  }
  /* アプリが作った文（続きを書く・始まりの場面）と見分けられなくなる文。種類やターンの番号によらず、書き換え先としては使わせない（送信・表示・控えが同じ扱いをするため） */
  function appText(x) { x = String(x).replace(/\s+/g, ''); return x.indexOf(CONT.replace(/。$/, '')) === 0 || x.indexOf('物語の幕開け。') === 0; }
  /* 入力の写しのカードの番号。特定できなければ -1（触らない）。文の一致は「1 字も違わない」か「記号と空白を除いて同じ」だけ（一部が含まれるだけでは一致としない・#3203 N2）。
     出所の記録（_convSayMeta）があるのにカードと枚数が合わないときは見送る（N1）。枚数がそろうときは出所を優先し、'hero-utterance' がちょうど 1 枚で、今も主人公のもの・入力と一致しているときだけ。
     人が話者を直したカード（'manual'）は、元の出所で数える＝別の人へ直してあれば、同じ台詞の別のカードを代わりに選ばない。
     出所で決まらないとき（記録が無い古いターンなど）は、記号を除いて同じ文のカードが **全員の中で 1 枚だけ** で、それが主人公のもの・手で直した記録が無いときだけ（N1）。 */
  function originOf(m) { return m ? (m.sourceKind === 'manual' ? (m.manual && m.manual.prevKind) : m.sourceKind) : null; }
  function sameSay(say, src, k) { return String(say).trim() === src || (!!k && norm(say) === k); }   /* 記号だけの文（k が空）は 1 字も違わないときだけ */
  function heroCard(turn, hero) {
    var cs = turn._convSays, mm = turn._convSayMeta, who = hero || '主人公', src = cleanSay(turn.playerText).trim(), k = norm(src), hit = [], i, c, m;
    if (turn.inputType !== 'SAY' || !Array.isArray(cs)) return -1;
    if (mm != null && !(Array.isArray(mm) && mm.length === cs.length)) return -1;
    if (Array.isArray(mm)) {
      for (i = 0; i < cs.length; i++) if (originOf(mm[i]) === 'hero-utterance') hit.push(i);
      if (hit.length > 1) return -1;
      if (hit.length === 1) { c = cs[hit[0]]; return c && typeof c === 'object' && c.who === who && sameSay(c.say, src, k) ? hit[0] : -1; }
    }
    if (Array.isArray(turn._sflCorrections) && turn._sflCorrections.length) return -1;
    for (i = 0; i < cs.length; i++) { c = cs[i]; if (c && typeof c === 'object' && (String(c.say).trim() === src || norm(c.say) === k)) hit.push(i); }   /* 記号だけの入力では、記号だけのカードを全部数える */
    if (hit.length !== 1) return -1;
    c = cs[hit[0]]; if (c.who !== who || !sameSay(c.say, src, k)) return -1;
    m = Array.isArray(mm) ? mm[hit[0]] : null;
    return m && /^(?:say-tag|react|manual)/.test(String(m.sourceKind)) ? -1 : hit[0];
  }
  /* かぎかっこを外すと何も残らない台詞（「」・『』・「 」など）。カードが空になるので保存しない（N4）。「……」「！？」は残る */
  function blank(type, text) { return !String(text).trim() || (type === 'SAY' && !String(text).replace(/[「」『』\s　]/g, '')); }
  function metaSig(turn, ci) { var mm = turn._convSayMeta, cs = turn._convSays; try { return Array.isArray(mm) && Array.isArray(cs) && mm.length === cs.length ? JSON.stringify(mm[ci] === undefined ? null : mm[ci]) : 'none'; } catch (e) { return '?'; } }

  /* 直したカードが、今も同じ物・同じ話者・直した直後の文・同じ出所のときだけ、その番号（違えば -1＝触らない）。b = { card, say, who, now, meta } */
  function cardAt(turn, b) {
    var cs = turn._convSays, i = b && b.card && Array.isArray(cs) ? cs.indexOf(b.card) : -1;
    return i >= 0 && cs[i].who === b.who && cs[i].say === b.now && metaSig(turn, i) === b.meta ? i : -1;
  }
  /* カードを特定できなかった SAY のターンに、入力の写しらしいカード（同じ文・または出所が入力の写し）が残っているか */
  function leftCopy(turn, from) {
    var cs = turn._convSays, mm = turn._convSayMeta, src = cleanSay(from).trim(), k = norm(src), ok = Array.isArray(mm) && Array.isArray(cs) && mm.length === cs.length;
    return turn.inputType === 'SAY' && Array.isArray(cs) && cs.some(function (c, i) { var m = ok ? mm[i] : null;
      return !!c && typeof c === 'object' && (String(c.say).trim() === src || (k && norm(c.say) === k) || originOf(m) === 'hero-utterance'); });
  }

  /* ---------- 保存 ---------- */
  function unsaved() { try { var f = root.__v292Dfix543, u = f && typeof f.unsaved === 'function' && !(f.off && f.off()) ? f.unsaved() : null; return !!(u && u.active); } catch (e) { return false; } }
  var BUSY = '物語を作っている間は直せません。終わってからもう一度押してください';
  /* 生成の最初から確定まで（通信の合間も）。送信ボタンが押せない間と、TURNKEEP1 が届いた応答を持って待っている間は、前のターンを変えない。
     待つ間に過去のターンが変わると TURNKEEP1 は応答を捨てる＝利用者の精算済みの応答を、編集（「元に戻す」を含む）で失わせない。確かめられないときも変えない */
  function keeping() { try { var K = root.__v292DfixTURNKEEP1; return !!(K && typeof K.waiting === 'function' && K.waiting()); } catch (e) { return true; } }
  function working(S) { var b = root.document && root.document.getElementById('sendBtn'); return !!(S.inFlight || (b && b.disabled) || keeping()); }
  function refuse(why, msg) { st.refused++; return Promise.resolve({ ok: false, why: why, msg: msg }); }
  function moved(o, S) { return !S || !Array.isArray(S.turns) || storyKey() !== o.story || S.turns[o.idx] !== o.turn || o.turn.playerText !== o.from || !editable(o.turn, o.idx) || history(S) !== o.hist; }
  /* 使ってよい編集か（入っている・閉じられていない・同じ人・同じ物語）。書く前と、保存が終わった後の両方で見る */
  function live(o) { return on() && !o.dead && (!o.live || o.live()) && acct() === o.acct && storyKey() === o.story; }
  /* o = { story, acct, idx, turn, hist, from, to, live（画面が同じ世代か）, back:{ card, say, who, now, meta }（元に戻すとき: 直したカードそのもの・元の文・直した直後の話者と文と出所。カードを直していなければ {}） } → Promise<{ ok, why, msg, undo, kept, drift, stale }> */
  function commit(o) {
    function pre() {
      var S = getS();
      if (!on()) return ['off', '今は直せません'];
      if (o.dead || (o.live && !o.live()) || acct() !== o.acct) return ['account', 'アカウントが変わったため、直していません'];
      if (moved(o, S)) return ['changed', '物語が変わったため、直していません。閉じて、もう一度開いてください'];
      if (working(S)) return ['busy', BUSY];
      if (unsaved()) return ['unsaved', '前の変更がまだ保存できていません。画面下の［再保存］のあとで直してください'];
      if (typeof S.saveD !== 'function') return ['no-saveD', '保存できませんでした'];
      if (!o.back && blank(o.turn.inputType, o.to)) return ['empty', o.to.trim() ? 'かぎかっこだけの台詞は保存できません' : '空にはできません'];
      return !o.back && o.to !== o.from && appText(o.to) ? ['app-text', 'この文は「続きを書く」などの操作と同じ扱いになるため、使えません。書き方を少し変えてください'] : null;
    }
    var w = pre(); if (w) return refuse(w[0], w[1]);
    if (o.to === o.from) { st.same++; return Promise.resolve({ ok: true, same: true }); }
    return allowed(o.story).then(function (v) {
      if (v === 'hidden') return refuse('locked', '鍵がかかったため、直していません');
      if (v !== 'ok') return refuse('unknown', 'この物語を開いてよいか確かめられず、保存していません。通信を確かめて、もう一度押してください');
      const apply=()=>{w=pre();return w?refuse(w[0],w[1]):write(o,getS())}
      if(!root.__v292Dfix697?.checkChanges)return apply()
      const blocked=()=>refuse('wait','保存先を確認できません。入力を残したまま、通信と他の画面の状態を確認してください。')
      if(typeof G==='undefined'||!G.qaLink?.before||typeof UI==='undefined'||!UI.pendingEdit)return blocked()
      return G.qaLink.before('edit',getS(),null,apply).then(r=>r||blocked(),blocked);   /* 確かめている間に変わったことを、書く直前にもう一度見る */
    });
  }
  function write(o, S) {
    var turn = o.turn, hero = (S.cast && S.cast.hero && S.cast.hero.name) || '', prev = turn._convSays, next = null, was = null, nc = null, mark = null, js = '', ci, kept;
    if (!o.back) { ci = heroCard(turn, hero); kept = ci < 0 && leftCopy(turn, o.from); }
    else { ci = cardAt(turn, o.back); kept = !!o.back.card && ci < 0; }   /* 元に戻す: 違うカードになっていたら触らない（N3） */
    if (ci >= 0) {
      var k; was = prev[ci]; nc = {}; for (k in was) if (has(was, k)) nc[k] = was[k];
      nc.say = o.back ? o.back.say : cleanSay(o.to); next = prev.slice(); next[ci] = nc;
    }
    turn.playerText = o.to; if (next) turn._convSays = next;
    /* ★J1（#COWORK-3221）: 「元に戻す」と、保存できなかったときの戻しに使う照合は、直した直後・保存を呼ぶ前のここで決める。保存の後の値では取り直さない */
    if (nc) { mark = { card: nc, say: was.say, who: nc.who, now: nc.say, meta: metaSig(turn, ci) }; js = JSON.stringify(nc); }
    var h1 = history(S);
    /* 自分が変えた所だけを戻す。待つ間に直されたカード（話者・文・出所・差し替え）は触らず、そう知らせる。返り値 = 足す知らせ */
    function revert() {
      var own = turn.playerText === o.to, i = mark ? cardAt(turn, mark) : -1; st.reverted++;
      if (own) turn.playerText = o.from;
      if (i >= 0) { if (JSON.stringify(nc) === js) turn._convSays[i] = was; else nc.say = mark.say; }
      return own && mark && i < 0 ? (o.back ? '。会話ログの台詞は変更していません' : '。入力を元に戻しました。会話ログの台詞は変更していません') : '';
    }
    function failed(why, msg) { var add = revert(); return { ok: false, why: why, msg: why === 'changed' ? msg : msg + add }; }
    var p; try { p = S.saveD('INPEDIT1.save'); } catch (e) { p = Promise.reject(e); }
    return Promise.resolve(p).then(function (x) {
      var U = root.__v292DfixSAVEUI, r = x && x.result, held = !!(r && typeof r === 'object' && r.hold === true), why = held && U && U.reasonText ? U.reasonText(r) : null;
      if (!x || x.ran !== true || held || unsaved()) return failed('save', why ? ('保存できませんでした（' + why + '）') : '保存できませんでした。もう一度お試しください');
      st.saves++;
      if(root.__v292Dfix697?.checkChanges&&live(o))UI.pendingEdit();
      /* 保存は済んだ。画面・控え・「元に戻す」に進む前に、鍵・人・物語・この編集がまだ有効かを確かめ直す（J3）。だめでも保存し直さない・書き戻さない */
      return allowed(o.story).then(function (may) {
        var S1 = getS();
        if (storyKey() === o.story && (!S1 || !Array.isArray(S1.turns) || S1.turns[o.idx] !== turn)) return failed('changed', '物語が変わったため、直していません');   /* 待つ間に、そのターンが取り消された・替わった: 成功にしない・生き返らせない */
        if (may !== 'ok' || !live(o)) return { ok: true, card: ci >= 0, kept: kept, stale: true, undo: null };
        try { var F = root.__v292Dfix302api; if (F && typeof F.snap1Follow === 'function') F.snap1Follow('inpedit1'); } catch (e) {}   /* SNAP1FOLLOW1（あれば）: 取り消し用の状態の控えの目印を、直した入力に合わせる。状態そのものは読まない・変えない */
        /* 保存の完了時にも履歴を照合する（#3203）。この文はもう保存に入っているので取り消さないが、ほかの所が変わっていたら「元に戻す」は出さず、そう知らせる */
        if (history(S1) !== h1) { st.drift++; return { ok: true, card: ci >= 0, kept: kept, drift: true, undo: null }; }
        return { ok: true, card: ci >= 0, kept: kept, undo: { story: o.story, acct: o.acct, idx: o.idx, turn: turn, hist: h1, from: o.to, to: o.from, back: mark || {} } };
      });
    }, function () { return failed('reject', '保存できませんでした。もう一度お試しください'); });
  }

  var api = { VER: VER, on: on, editable: editable, heroCard: heroCard, blank: blank, history: history, commit: commit, stats: function () { return JSON.parse(JSON.stringify(st)); } };
  root.__v292DfixINPEDIT1 = api;
  if (!root.document || !root.document.addEventListener || !on()) return;   /* OFF・kill で読み込んだページでは、画面にも合図にも何も足さない */

  /* ---------- 画面 ---------- */
  var d = root.document, ov = null, edit = null, busy = false, toastTimer = null, epoch = 0;   /* epoch: 施錠・人の変更・ページを離れるたびに進む。古い番号で始まった保存の結果は、画面に何も出さない */
  var KIND = { DO: '行動', SAY: '台詞', STORY: '描写' };
  function el(tag, cls, text) { var e = d.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function css() {
    if (d.getElementById('inpedit1-css')) return;
    var s = el('style'); s.id = 'inpedit1-css';
    var SHOWN = 'position:static;width:auto;height:auto;clip:auto;clip-path:none;overflow:visible;flex:0 0 auto;align-self:flex-start;min-height:40px;margin:-9px 0 -9px 2px;padding:5px 14px;font:14px/1.2 "Hiragino Kaku Gothic ProN","Hiragino Sans",sans-serif;border:1px solid rgba(196,144,64,.9);border-radius:20px;background:#1b1b2a;color:#ececf4;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.5)';
    s.textContent = '#story .player-line.inpe1-can{cursor:pointer;border-radius:6px;-webkit-tap-highlight-color:rgba(196,144,64,.22)}'
      + '@media(hover:hover){#story .player-line.inpe1-can:hover{background:rgba(196,144,64,.07);box-shadow:0 0 0 4px rgba(196,144,64,.07)}}'
      + '#story .player-line.inpe1-can:active,#story .player-line.inpe1-on{background:rgba(196,144,64,.14);box-shadow:0 0 0 4px rgba(196,144,64,.14)}'
      + '#story .player-line .inpe1-btn{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap}'   /* 見えないだけで、Tab と読み上げには届く */
      + '#story .player-line.inpe1-on .inpe1-btn,#story .player-line .inpe1-btn:focus-visible{' + SHOWN + '}'
      + '@media(max-width:520px){#story .turn > .player-line.inpe1-on[data-tn1]::after{display:none}}@media(max-width:359px){#story .player-line .inpe1-btn span{display:none}}'   /* 狭い画面では、出ている間だけ「N ターン目」を引っ込めて文の幅を残す */
      + '#inpe1Ov{position:fixed;left:0;right:0;top:0;height:100%;z-index:200;background:rgba(0,0,0,.8);display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box}'
      + '#inpe1Ov .p{background:var(--s1,#151523);color:#ececf4;border-radius:14px;padding:18px;width:100%;max-width:560px;max-height:100%;overflow:auto;box-sizing:border-box}'
      + '#inpe1Ov h3{margin:0 0 10px;font-size:17px}#inpe1Ov h3 span{margin-left:8px;font-size:12px;font-weight:400;opacity:.75}'
      + '#inpe1Ov textarea{display:block;width:100%;box-sizing:border-box;min-height:96px;height:120px;max-height:50vh;padding:12px;font-size:16px;line-height:1.7;font-family:inherit;resize:vertical;background:var(--s2,#1c1c2e);color:#ececf4;border:1px solid var(--border,#444);border-radius:8px}'
      + '#inpe1Ov textarea:focus{outline:2px solid var(--acc,#8972e7);outline-offset:1px}'
      + '#inpe1Ov .h{margin:8px 0 0;font-size:13px;line-height:1.6;opacity:.8}#inpe1Ov .h.e{color:#ffb4b4;opacity:1}'
      + '#inpe1Ov .a{display:flex;gap:8px;margin-top:12px}#inpe1Ov .a button{min-height:44px}#inpe1Ov .a button:disabled{opacity:.45;cursor:default}'
      + '@media(max-width:520px){#inpe1Ov{align-items:flex-start;padding:8px}#inpe1Ov .p{padding:12px}}'
      + '#inpe1Toast{position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:100000;box-sizing:border-box;width:max-content;max-width:92vw;background:#222;color:#fff;border-radius:10px;padding:8px 14px;font-size:13px;line-height:1.5;display:flex;gap:12px;align-items:center;box-shadow:0 4px 16px rgba(0,0,0,.4)}'
      + '#inpe1Toast button{flex:none;min-height:36px;background:transparent;border:1px solid #aaa;color:#fff;border-radius:6px;padding:4px 10px;font-size:13px;cursor:pointer}';
    d.head.appendChild(s);
  }
  function rowOf(line) { var row = line && line.parentNode, i = row && row.dataset ? Number(row.dataset.idx) : NaN, S = getS(); return S && Array.isArray(S.turns) && row.classList.contains('turn') && editable(S.turns[i], i) ? { idx: i, turn: S.turns[i] } : null; }
  function decorate() {   /* 描画の後の合図（UI._renderHooks）で、対象の行にだけ、押せる印（クラス）と見えないボタンを足す */
    try {
      if (!on()) return; css();
      d.querySelectorAll('#story > .turn > .player-line').forEach(function (line) {
        if (line.querySelector('.inpe1-btn') || !rowOf(line)) return;
        var b = el('button', 'inpe1-btn', '✎ '); b.appendChild(el('span', '', '入力を')); b.appendChild(d.createTextNode('直す')); b.type = 'button';   /* とても狭い画面では「✎ 直す」 */ b.setAttribute('aria-label', '入力を直す'); line.classList.add('inpe1-can'); line.appendChild(b);
      });
      focusBack();
    } catch (e) { st.err++; }
  }
  var cur = null, chipTimer = null, shownAt = 0;
  function hide() { if (cur) cur.classList.remove('inpe1-on'); cur = null; clearTimeout(chipTimer); }
  function offer(line) { hide(); cur = line; shownAt = Date.now(); line.classList.add('inpe1-on'); st.taps++; chipTimer = setTimeout(hide, 6000); }
  function strip() { hide(); d.querySelectorAll('.inpe1-btn').forEach(function (x) { x.parentNode.classList.remove('inpe1-can'); x.remove(); }); }   /* 開いたまま kill されたとき */
  function fit() { var v = root.visualViewport; if (ov && v) { ov.style.top = Math.round(v.offsetTop) + 'px'; ov.style.height = Math.round(v.height) + 'px'; } }
  function close(back) { var e = edit; if (ov) { var t = ov.querySelector('textarea'); if (t) t.value = ''; ov.remove(); } ov = edit = null; busy = false;
    if (back && e && e.byKey) { refocus = { idx: e.idx, t: Date.now() }; focusBack(); } }   /* キーボードで開いて自分で閉じたときは、開いたボタンを見せてフォーカスを戻す（位置を失わない）。マウス・タッチでは何もしない */
  /* 戻す先のボタンは、保存の後の描き直しで作り直されることがある → 2 秒の間、フォーカスがどこにも無いときだけ、もう一度戻す（利用者が動かしたフォーカスは取らない） */
  var refocus = null;
  function focusBack() {
    try { if (!refocus || Date.now() - refocus.t > 2000) { refocus = null; return; }
      var b = d.querySelector('#story > .turn[data-idx="' + refocus.idx + '"] > .player-line .inpe1-btn'), a = d.activeElement;
      if (b && a !== b && (!a || a === d.body)) { offer(b.parentNode); b.focus({ preventScroll: true }); } } catch (x) {}
  }
  function mask(m) { if (ov) ov.querySelector('textarea').style.visibility = m ? 'hidden' : ''; }
  /* 鍵やアカウントが動いた合図: まず文を隠し、確かめてから戻す。開いてよいと言われなければ閉じて文を消す */
  function shut(e) { epoch++; e.dead = true; st.closed++; close(); }   /* 確かめている途中の保存も、書く前に止める */
  function recheck(now) {
    if (now) epoch++;
    var t = d.getElementById('inpe1Toast'); if (now && t) t.remove();
    if (!edit) return; var e = edit;
    if (now || acct() !== e.acct || storyKey() !== e.story) { shut(e); return; }
    mask(true); allowed(e.story).then(function (v) { if (edit !== e) return; if (v === 'ok' && acct() === e.acct) mask(false); else shut(e); });
  }
  function hint(msg, bad) { var h = ov && ov.querySelector('.h'); if (h) { h.textContent = msg; h.classList.toggle('e', !!bad); } }
  var HINT = '入力文だけを変更します。生成済みの本文や人物の状態は変わりません（次の続きから反映）。';
  function open(line, byKey) {
    var o = rowOf(line), S = getS(); if (!o || ov) return;
    if (working(S)) { toast(BUSY); return; }
    css(); st.opens++;
    edit = { story: storyKey(), acct: acct(), idx: o.idx, turn: o.turn, hist: history(S), from: o.turn.playerText, byKey: !!byKey };
    ov = el('div'); ov.id = 'inpe1Ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', '入力を直す');
    var p = el('div', 'p'), h3 = el('h3', '', '入力を直す'), ta = el('textarea'), a = el('div', 'a'), sv = el('button', 'btn-p', '保存'), cn = el('button', 'btn-s', 'キャンセル');
    h3.appendChild(el('span', '', (o.idx + 1) + 'ターン目・' + KIND[o.turn.inputType])); ta.setAttribute('aria-label', '入力を直す'); ta.value = edit.from; ta.autocomplete = 'off'; sv.type = cn.type = 'button';
    a.appendChild(sv); a.appendChild(cn); p.appendChild(h3); p.appendChild(ta); var hn = el('div', 'h', HINT); hn.setAttribute('role', 'status'); p.appendChild(hn); p.appendChild(a); ov.appendChild(p); d.body.appendChild(ov);
    ta.addEventListener('input', function () { var e = blank(o.turn.inputType, ta.value); sv.disabled = e; hint(!e ? HINT : ta.value.trim() ? 'かぎかっこだけの台詞は保存できません' : '空にはできません', e); });
    ov.addEventListener('keydown', function (e) {   /* Enter は改行だけ（送信も保存もしない）。Tab は画面の中だけを回る（後ろのボタンへ出ない） */
      e.stopPropagation(); if (e.key === 'Escape' && !e.isComposing && !busy) { close(true); return; }
      if (e.key !== 'Tab') return; var f = [ta, sv, cn].filter(function (x) { return !x.disabled; }), a = f.indexOf(d.activeElement), n = f.length;
      e.preventDefault(); if (n) f[a < 0 ? 0 : (a + (e.shiftKey ? n - 1 : 1)) % n].focus();
    });
    ov.addEventListener('mousedown', function (e) { if (e.target === ov) e.preventDefault(); });   /* 暗い所を押しても、フォーカスを後ろへ逃がさない */
    cn.onclick = function () { if (!busy) close(true); }; sv.onclick = function () { save(ta, sv, cn); };
    fit(); ta.focus({ preventScroll: true }); ta.setSelectionRange(ta.value.length, ta.value.length);
  }
  function save(ta, sv, cn) {
    if (busy || !edit) return;
    var v = ta.value.replace(/\r\n/g, '\n'), to = v === edit.from ? edit.from : v.trim();   /* 送信のとき（G.submit）と同じく前後の空白を落とす */
    var mine = edit, ep = epoch; edit.to = to; edit.live = function () { return ep === epoch; }; busy = true; sv.disabled = cn.disabled = ta.disabled = true;
    commit(edit).then(function (r) {
      if (edit !== mine || ep !== epoch) return;   /* 保存の途中で閉じられた（施錠など）: 描き直しも知らせも出さない */
      busy = false;
      if (r.why === 'locked' || r.why === 'account') { close(); toast(r.msg); return; }
      mask(r.why === 'unknown');
      if (!r.ok) { sv.disabled = cn.disabled = ta.disabled = false; hint(r.msg, true); return; }
      if (r.same) { close(true); return; }
      mask(true); show(mine, r, function () { var S = getS(), last = mine.idx === S.turns.length - 1; close(true);
        done(r.drift ? '入力を直しました。保存の間に物語のほかの所が変わったため、「元に戻す」は出していません' : r.kept ? '入力を直しました。会話ログの台詞は変更していません。' + (last ? '本文も変えるときは「生成し直す」' : '') : '入力を直しました' + (last ? '。本文も変えるときは「生成し直す」' : ''), r.undo); });
    }).catch(function () { if (edit !== mine) return; busy = false; st.err++; sv.disabled = cn.disabled = ta.disabled = false; });
  }
  /* 書けた後の描き直し。画面に出してよいかは commit が保存の後に確かめ直している（r.stale）。だめなら、文を出さずに閉じる */
  function show(o, r, then) {
    if (r.stale) { epoch++; close(); toast('この端末に記録しました。次に開いたときに内容を確認してください'); return; }
    redraw(o.idx, r.card); then();
  }
  function done(msg, undo) {
    var U = root.__v292DfixSAVEUI, lo = null; try { lo = U && U.localOnlyText ? U.localOnlyText('入力の編集') : null; } catch (e) {}
    toast(lo || msg, undo && function () { var ep = epoch; undo.live = function () { return ep === epoch; }; commit(undo).then(function (r) { if (ep !== epoch) return; if (!r.ok) { toast(r.msg); return; } st.undos++; show(undo, r, function () { toast(r.kept ? '入力を元に戻しました。会話ログの台詞は変更していません。' : '元に戻しました'); }); }); });
  }
  /* 見出しの文だけを描き直す（全体は描き直さない＝スクロールは動かない）。SAY は会話ログも turns から作り直す（EDIT01 と同じ道） */
  function redraw(idx, card) {
    try {
      var S = getS(), q = d.querySelector('#story > .turn[data-idx="' + idx + '"] > .player-line .ptext');
      if (q) { q.removeAttribute('data-ui3orig'); q.textContent = S.turns[idx].playerText; }
      if (!card) return;
      var ds = d.getElementById('dialogue-stream'); if (ds) ds.innerHTML = '';
      if (typeof root.regenerateConvLogV66 === 'function') root.regenerateConvLogV66(); else if (root.__v292Dfix66 && root.__v292Dfix66.repair) root.__v292Dfix66.repair();
    } catch (e) { st.err++; }
  }
  function toast(msg, undo) {
    css(); var t = d.getElementById('inpe1Toast'); if (t) t.remove();
    t = el('div'); t.id = 'inpe1Toast'; t.setAttribute('role', 'status'); t.appendChild(el('span', '', msg));
    if (undo) { var b = el('button', '', '元に戻す'); b.type = 'button'; b.onclick = function () { t.remove(); undo(); }; t.appendChild(b); }
    var cp = d.getElementById('composer'), ct = cp ? cp.getBoundingClientRect().top : 0; if (ct > 120) t.style.bottom = Math.round(root.innerHeight - ct + 8) + 'px';   /* 入力欄と送信ボタンを隠さない */
    d.body.appendChild(t); clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.remove(); }, 8000);
  }
  d.addEventListener('click', function (ev) {
    try {
      var t = ev.target, b = t && t.closest ? t.closest('.inpe1-btn') : null, line = b ? b.parentNode : t && t.closest ? t.closest('#story > .turn > .player-line.inpe1-can') : null;
      if (!on()) { if (b) { ev.preventDefault(); ev.stopPropagation(); } strip(); return; }
      if (b) { ev.preventDefault(); ev.stopPropagation(); hide(); open(line, ev.detail === 0); return; }   /* detail 0 = キーボード・読み上げからの決定 */
      if (!line || line === cur || !rowOf(line) || String(root.getSelection ? root.getSelection() : '')) { hide(); return; }   /* 文字を選んでいる間は出さない。同じ行をもう一度押すと消える */
      offer(line);
    } catch (e) { st.err++; }
  }, false);
  root.addEventListener('scroll', function () { if (cur && Date.now() - shownAt > 300) hide(); }, true);   /* 出した直後の、行の折り返しによる位置合わせは数えない */
  root.addEventListener('resize', function () { if (cur) hide(); });
  d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && cur) hide(); });
  try { var U0 = root.UI || (0, eval)('typeof UI!=="undefined"?UI:null'); if (U0) (U0._renderHooks = U0._renderHooks || []).push(decorate); } catch (e) { st.err++; }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', decorate); else decorate();
  root.addEventListener('chr:vault2-blocked', function () { recheck(true); });
  ['chr:account-me', 'chr:account-flags'].forEach(function (n) { root.addEventListener(n, function () { if (edit && acct() !== edit.acct) recheck(true); }); });
  root.addEventListener('storage', function (e) { if (e.key === 'v292DfixLE4sig' || e.key === 'v292DvaultChangeSig') recheck(false); else if ((e.key === 'v292Dfix837_sess' || e.key === null) && edit && acct() !== edit.acct) recheck(true); });
  try { if (typeof BroadcastChannel === 'function') ['v292DfixLE4', 'v292DvaultChange'].forEach(function (n) { new BroadcastChannel(n).onmessage = function () { recheck(false); }; }); } catch (e) {}
  root.addEventListener('pagehide', function () { recheck(true); });
  if (root.visualViewport) { root.visualViewport.addEventListener('resize', fit); root.visualViewport.addEventListener('scroll', fit); }
})(typeof window !== 'undefined' ? window : globalThis);
