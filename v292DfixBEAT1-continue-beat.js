/* v292DfixBEAT1 — 「続きを書く」の回だけ、語り手へのメモを 1 つ足す（BEAT・FIX_INDEX 666・試用専用・既定 OFF）
   裁定: GPT #COWORK-3201 R3（比較 36 本）→ #COWORK-3209／#COWORK-3210 V1・V2（乙＝合格。文面と 6 種類の型を維持）→ #COWORK-3213 ② R1〜R3（B1〜B3 を直して試用の形で出荷 GO）。
   やること: 手直し版（A2）の送信で、「続きを書く」のボタンから出た回だけ、A2SEND1 の組み立ての後・LEAN1 の前に、user の末尾へ '\n\n'＋メモを 1 回足す。
     メモの文と 6 種類の型・選び方は 12-13 の比較（乙）と 1 字も違わない。
   この部品は、ページの関数を 1 つも包まない・置き換えない（r2・#3213 B2）。A2SEND1 が組み立ての直後に after() を呼ぶだけ。after() は読むだけで、何も書かない。
   動く条件（全部そろった端末・物語だけ）:
     localStorage v292DfixBEAT1On がちょうど '1' ＋ Owner（fix893 serverMe: entitlement が 'owner'・status が 'active'・アカウント ID あり。どれか欠ければ OFF）
     ＋ v292DfixBEAT1Stories に書いた物語 ID（完全一致。区切りは空白・改行・半角カンマ）＋ A2 の送信。
     kill: v292DfixBEAT1Off に何か値がある（'1' と書く）→ 常に OFF。鍵は送信のたびに読む。
   足さない回（＝今の送信と 1 バイトも同じ）:
     通常の入力（DO・SAY・STORY。決まり文句で始まる文を入力欄から送ったときも）／0 回目／書き直しの再送（A2SEND1 が書き直し・再生成の指示を運ぶ回: fix216/235・fix643・fix797・fix333・fix482）／
     「生成し直す」／対象外の物語／鍵なし／kill／Owner でない・状態が分からない／A2 でない物語／EVMEM1（出来事の記憶の試用）が同じ物語で ON。
   「続きを書く」のボタンの見分け: index.html の G.cont が、送信の間だけ立てる印 window.__v292DfixSCENE1Kind==='cont'（SCENE1 の ON/OFF に関係なく立つ）。
   「生成し直す」の見分け: G.retry が巻き戻しの直後に預ける控え（RETRYKEEP1.status().armed）。RETRYKEEP1 が無い・kill のときは、見分けられないので足さない。
     生成し直しが確定すると、RETRYKEEP1 は 1 秒以内に控えを下ろす＝次の「続きを書く」からまた足す。
   型の決め方（保存しない）: 物語 ID から種を作り、その物語の「続きを書く」の回（履歴では inputType が STORY で、入力がちょうど決まり文句のターン）を 1 回目から数え直して決める。
     直前 3 回に使った型は選ばない（12-13 と同じ）。読み込み直しても、同じ回には同じ型。回数に上限は置かない（履歴にあるターンの数まで）。
   しないこと: 追加の AI 呼び出し・localStorage や物語への書き込み・保存の形の変更・通信・タイマー。数（件数と型の記号）はこのページのメモリだけ。
   診断: window.__v292DfixBEAT1.stats() / .on() / .typeAt(物語の鍵, 何回目) */
(function(){
  'use strict';
  var G = (typeof window !== 'undefined') ? window : this; if (!G || G.__v292DfixBEAT1) return;
  var VER = 'beat1-20261222-r2';
  var CONT_TEXT = '続きを自然に進めてください。';
  /* ---- 12-13 の比較（乙）のまま: 型の表・文・乱数 ---- */
  var BEAT_TYPES = [
    { k: 'arrive', label: '来訪・登場', gloss: '誰か、または何かがこの場に来る・姿を見せる' },
    { k: 'find', label: '発見', gloss: '何かが見つかる・明らかになる' },
    { k: 'npc', label: 'NPC の決断と行動', gloss: 'その場の人物の誰かが、自分で決めて動く' },
    { k: 'threat', label: '脅威が近づく', gloss: '危険や不穏なものが近づいてくる' },
    { k: 'deadline', label: '約束・期限が迫る', gloss: '約束や期限、時間の制約が迫ってくる' },
    { k: 'thread', label: '前に出た糸が戻る', gloss: 'これまでの本文に出たことが、もう一度関わってくる。本文に出ていない過去は作らない' }
  ];
  function beatText(t) {
    return '【この回の進め方（語り手へのメモ・本文には書かない）】\n'
      + '今回は世界か人物の側が一つ動く番。候補：' + t.label + '（' + t.gloss + '）。場面に自然でなければ別の形でよい。確定した事実・人物の状態・その場の条件と矛盾させない。';
  }
  function rng(seed) { var a = (seed >>> 0) || 1; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  /* 12-13 の pickBeat と同じ式（鎖の番号 idx は 0）。beats＝それまでに選んだ型 */
  function pickBeat(seed, beats) { var recent = beats.slice(-3), c = BEAT_TYPES.filter(function (t) { return recent.indexOf(t.k) < 0; }); var r = rng(seed + 7919 * (0 + 1) + 104729 * (beats.length + 1))(); return c[Math.floor(r * c.length)]; }
  /* ---- ここから BEAT1 ---- */
  var HEAD = '【この回の進め方（語り手へのメモ・本文には書かない）】', A2_LINE = 'あなたはテキストアドベンチャーの語り手です';
  var st = { seen: 0, added: 0, skip: {}, err: 0, last: null };
  function note(k){ st.skip[k] = (st.skip[k] || 0) + 1; }
  function ls(k){ try { return G.localStorage.getItem(k); } catch(e){ return '__ERR__'; } }
  /* ★B1（#3213）: Owner は、entitlement・status・アカウント ID の 3 つがはっきり読めたときだけ。欠けている・空・別の値は OFF */
  function owner(){ try { var f = G.__v292Dfix893, me = (f && typeof f.serverMe === 'function') ? f.serverMe() : null;
      return !!me && typeof me === 'object' && me.entitlement === 'owner' && me.status === 'active' && me.accountId != null && String(me.accountId) !== ''; } catch(e){ return false; } }
  function docKey(){ try { var k = G.__chronicleDocumentStoryKey; return (typeof k === 'string' && k) ? k : null; } catch(e){ return null; } }
  function storyId(k){ return String(k || '').replace(/^chr6_slot_/, ''); }
  function urlOk(k){ try { var q = new G.URL(String(G.location.href)).searchParams.get('story'); return !q || q === storyId(k); } catch(e){ return true; } }   /* URL の物語 ID が読めるときは、開いている物語の鍵と同じであること */
  function inQa(){ var k = docKey(); if (!k || !storyId(k) || !urlOk(k)) return false; var v = ls('v292DfixBEAT1Stories'); if (typeof v !== 'string' || v === '__ERR__') return false;
    var L = v.split(/[\s,]+/).filter(Boolean); return L.length > 0 && (L.indexOf(k) >= 0 || L.indexOf(storyId(k)) >= 0); }
  function on(){ try { if (ls('v292DfixBEAT1Off') !== null) return false; return ls('v292DfixBEAT1On') === '1' && owner() && inQa(); } catch(e){ return false; } }   /* kill の鍵は、値が何でも（読めないときも）止める */
  function getS(){ try { return typeof G.__chronicleGetState === 'function' ? G.__chronicleGetState('beat1') : null; } catch(e){ return null; } }
  function hash(s){ var a = 0x811c9dc5; s = String(s); for (var i = 0; i < s.length; i++){ a ^= s.charCodeAt(i); a = Math.imul(a, 0x01000193); } return a >>> 0; }   /* FNV-1a 32 */
  /* その物語の n 回目（0 から）の「続きを書く」の型。保存しない・毎回 1 回目から数え直す。★B3: 回数を丸めない（同じ型が続く原因になる） */
  function typeAt(key, n){ if (typeof n !== 'number' || !(n >= 0) || n !== Math.floor(n) || n > 1000000) return null; var seed = hash(storyId(key)), beats = []; for (var i = 0; i <= n; i++) beats.push(pickBeat(seed, beats).k); var k = beats[n]; for (var j = 0; j < BEAT_TYPES.length; j++) if (BEAT_TYPES[j].k === k) return BEAT_TYPES[j]; return null; }
  /* ★B3（#3213）: 履歴の「続きを書く」は、ボタンが確定する形だけ（inputType が STORY・入力がちょうど決まり文句）。決まり文句で始まる DO・SAY・長い STORY は数えない */
  function isCont(t){ return !!t && typeof t === 'object' && String(t.inputType || '').toUpperCase() === 'STORY' && String(t.playerText == null ? '' : t.playerText).replace(/^\s+|\s+$/g, '') === CONT_TEXT; }
  function contsBefore(turns){ var n = 0; for (var i = 0; i < turns.length; i++) if (isCont(turns[i])) n++; return n; }
  /* ★B2（#3213）: G.retry は包まない。「生成し直す」は、アプリ自身が預ける控え（RETRYKEEP1）で見分ける。→ 'no'（生成し直しではない）｜'yes'｜'unknown'（見分けられない＝足さない） */
  function retrying(){ try { var R = G.__v292DfixRETRYKEEP1; if (!R || typeof R.on !== 'function' || typeof R.status !== 'function' || R.on() !== true) return 'unknown'; var s = R.status(); if (!s || typeof s.armed !== 'boolean') return 'unknown'; return s.armed ? 'yes' : 'no'; } catch(e){ return 'unknown'; } }
  function evmemOn(){ try { var E = G.__v292DfixEVMEM1; if (E && typeof E.on === 'function') return E.on() === true; return ls('v292DfixEVMEM1On') === '1'; } catch(e){ return true; } }   /* 分からないときは「ON かもしれない」＝足さない */
  function a2Active(){ try { var A = G.__v292DfixA2SEND1; return !!(A && typeof A.active === 'function' && A.active(true) === true); } catch(e){ return false; } }
  /* A2SEND1 が、組み立ての直後に呼ぶ。足すときだけ新しい body の文字列を返す。足さないときは null（＝A2SEND1 は組み立てたものをそのまま送る） */
  function after(body, info, rwx){
    try {
      if (!on()) return null;
      st.seen++;
      if (!info || info.kind !== 'CONT') { note('not-cont'); return null; }
      if ((rwx && rwx.length) || info.rw) { note('rewrite'); return null; }
      if (G.__v292DfixSCENE1Kind !== 'cont') { note('not-button'); return null; }   /* 「続きを書く」のボタン（G.cont）から出た送信だけ */
      var rk = retrying(); if (rk !== 'no') { note(rk === 'yes' ? 'retry' : 'no-retry-signal'); return null; }
      if (!a2Active()) { note('not-a2'); return null; }
      if (evmemOn()) { note('evmem1'); return null; }
      var S = getS(), turns = S && S.turns; if (!Array.isArray(turns) || !turns.length || turns.length !== info.turns) { note('turns'); return null; }
      var key = docKey(); if (!key) { note('no-story'); return null; }
      if (typeof body !== 'string') { note('shape'); return null; }
      var j = JSON.parse(body), ms = j && j.messages;
      if (!Array.isArray(ms) || ms.length !== 2 || !ms[0] || ms[0].role !== 'system' || typeof ms[0].content !== 'string' || String(ms[0].content.split('\n')[1] || '').indexOf(A2_LINE) !== 0 || !ms[1] || ms[1].role !== 'user' || typeof ms[1].content !== 'string') { note('shape'); return null; }
      var n = contsBefore(turns), t = typeAt(key, n); if (!t) { note('no-type'); return null; }
      var memo = beatText(t), u = ms[1].content;
      if (u.slice(-memo.length) === memo || u.slice(u.lastIndexOf('\n\n') + 2).indexOf(HEAD) === 0) { note('already'); return null; }   /* 末尾にもう付いている（二重に足さない） */
      ms[1].content = u + '\n\n' + memo;
      st.added++; st.last = { turn: turns.length, n: n, type: t.k };
      return JSON.stringify(j);
    } catch(e){ st.err++; return null; }
  }
  G.__v292DfixBEAT1 = { VER: VER, on: on, after: after, typeAt: function(key, n){ var t = typeAt(key, n); return t ? t.k : null; }, text: function(k){ for (var i = 0; i < BEAT_TYPES.length; i++) if (BEAT_TYPES[i].k === k) return beatText(BEAT_TYPES[i]); return null; },
    types: function(){ return BEAT_TYPES.map(function(t){ return t.k; }); }, retrying: retrying, stats: function(){ return JSON.parse(JSON.stringify(st)); } };
})();
