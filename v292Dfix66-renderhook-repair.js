// =====================================================================
// Chronicle TRPG - v292Dfix66: render-hook based repair
// (fix103: non-cast avatar prompt → eerie/horror creature style + scene tone)
// ---------------------------------------------------------------------
// 症状 (実機 iPhone, ?cb=v292Dfix65b):
//   - 会話ログにカードが累積しない。各ターン送信ごとに直近1ターン分
//     しか表示されず、過去ターンの dialogue カードが消える。
//
// 確定したルート原因 (fix54-65 の 5重 wrap cascade 解析結果):
//   features.js の IIFE-local renderStreamV15 (line ~3779) は IIFE-local
//   raw extractDialoguesEnhanced を closure 直参照で呼ぶ。
//   UI._renderHooks に push されたフック (dialogueLayoutHookV15) も
//   IIFE-local renderStreamV15 を closure 直参照する。
//
//   この renderStreamV15 は毎ターン:
//     1. stream.innerHTML = '' で会話ログを完全クリア
//     2. 全 turns を raw extractor で再構築
//   raw extractor は <say> タグ非対応 + 内側マッチで取りこぼし多数のため
//   結果として「直近1ターン分の少数のカードしか残らない」状態になる。
//
//   v292Dfix64 は __v292.dialogueLayout.renderStream を wrap して
//   post-render repair を仕込んだが、hook は dl.renderStream を呼ばず
//   IIFE-local renderStreamV15 を直接呼ぶため、fix64 wrap は dead code。
//   (fix65 init で呼ばれる 1 回分の repair しか効かない)
//
// 修正方針 (独立 IIFE, render-hook based repair):
//   (A) UI._renderHooks の末尾に独自フックを push
//       features.js の dialogueLayoutHookV15 が動いた直後に必ず走る
//   (B) フック内では window.__v292Dfix66.repair を live binding で呼ぶ
//       (再注入や hot-patch で stale closure にならない)
//   (C) repair: 全 turns を回し、preprocess (<say> -> 「」) →
//       dl.extractDialogues (fix65-wrapped) で抽出 → 既存カードと diff →
//       欠落分のみ append
//   (D) dedup は (speaker|text) のみ。bare-key は廃止
//       (誤って NPC 発話が hero text と衝突した場合の取りこぼし防止)
//   (E) SAY echo 判定は hero speaker のみに限定
//       (NPC が偶然 player text と一致した場合の誤除外を防ぐ)
//   (F) setInterval(selfHeal, 2000) で末尾位置維持
//       (他フィーチャが後から push しても末尾を保ち、必ず features.js
//        の clear/re-render の後に動く)
//
// 互換性:
//   - v292Dfix50..65 は触らない (純追加 hook + 独立 IIFE)
//   - flag: window.__v292Dfix66Active
//   - export: window.__v292Dfix66 = { repair, preprocessNarrative,
//                                       lookupAvatar }
// =====================================================================
(function v292Dfix66(){
  'use strict';
  if (window.__v292Dfix66Active) return;
  window.__v292Dfix66Active = true;

  var TAG = '[v292Dfix66:renderhook-repair]';

  // v292Dfix91: 会話ログのカードに、引用に隣接する地の文（動作・トーン）を
  // sub-text として添えるためのスタイル。--dim は有効な配色なので fallback 付きで使用。
  (function injectBeatStyle(){
    try {
      if (document.getElementById('v292Dfix91-beat-style')) return;
      var st = document.createElement('style');
      st.id = 'v292Dfix91-beat-style';
      st.textContent =
        '.v292-dlg-card .dlg-beat{font-size:12px;color:var(--dim,#6868a0);'
        + 'line-height:1.4;margin-top:3px;font-style:italic;opacity:.92;'
        + 'word-break:break-word}';
      (document.head || document.documentElement).appendChild(st);
    } catch(e){}
  })();

  // ---------- helpers ----------
  function escHtml(s){
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // v292Dfix205b: アクティブスロット(fix30)対応のストレージキー。
  //   保存はfix30がアクティブスロットへ書くのに、ここのLSフォールバックは常に'chr6'を
  //   読んでいた＝スロットa使用時、window.S確立前の初回repairがデフォルトスロットの
  //   旧物語から会話カードを作ってしまう(リセット不全の残党・実測)。
  /* ■fix783(2026-09-01) MULTI_TAB_CROSS_STORY_CFG_CONTAMINATION
     真因: activeStoreKey() は共有ポインタ chr6_active_slot 由来。別タブが物語を開くと
       ①LS fallback の読みが別 story の本体になる
       ②migrateConvSaysPostfix の LS 直書き(下方 `localStorage.setItem(activeStoreKey(), ...)`)が
         **この document の S を別 story の本体へ書き込む**(= fix694 S.save を迂回する
         CROSS_DOCUMENT_BODY_WRITE)。
     対処: key 解決だけを fix694 document authority へ固定する。**分岐ロジックは不変**。
       authority 無し document(home 等)では null を返し、呼び手が読まない/書かない。
     kill: localStorage v292Dfix783Off='1' → 旧 __chr6Key/chr6_active_slot 挙動へ戻る。 */
  function f783Off(){ try{ return localStorage.getItem('v292Dfix783Off')==='1'; }catch(e){ return false; } }
  function activeStoreKey(){
    if (!f783Off()){
      try { var dk = window.__chronicleDocumentStoryKey; if (typeof dk === 'string' && dk) return dk; } catch(e){}
      return null;                                   /* authority 無し = 読まない/書かない */
    }
    try {
      var act = JSON.parse(localStorage.getItem('chr6_active_slot') || 'null');
      if (act && act !== 'default') return 'chr6_slot_' + act;
    } catch(e){}
    return 'chr6';
  }
  function getState(){
    /* ★fix550(2026-07-25・バッチ3): 正式API(fix539)を最初に試す。**追加のみ**で、
       以降の経路(window.S / localStorage フォールバック)は一切変えていない。
       なお下方(1338/1339行)にある「turns の持ち主かどうか」を見る分岐は
       「メモリ上の状態がこの turns の持ち主かどうか」を見る**別の判断**なので、
       ここでは触らない(機械置換すると LS 直書きの経路が消える)。 */
    try {
      var a0 = window.__chronicleGetState ? window.__chronicleGetState('fix66') : null;
      if (a0 && a0.turns) return a0;
    } catch(e){}
    // 1) IIFE-local S が window 経由で見えれば使う (旧パッチで漏らしたケース)
    try {
      if (window.S && window.S.turns) return window.S;
    } catch(e){}
    // 2) features.js IIFE-local S は外から見えないので LS fallback（スロット対応）
    try {
      var _ask = activeStoreKey();
      var raw = _ask ? localStorage.getItem(_ask) : null;
      if (raw){
        var parsed = JSON.parse(raw);
        if (parsed && parsed.turns) return parsed;
      }
    } catch(e){}
    return { turns: [], cast: {} };
  }

  function getHero(st){
    if (st && st.cast && st.cast.hero && st.cast.hero.name) return st.cast.hero.name;
    return '主人公';
  }

  // ---------- preprocess: <say> タグ -> X「text」 ----------
  function preprocessNarrative(narr){
    if (!narr) return '';
    var s = Array.isArray(narr) ? narr.join('\n') : String(narr);

    // v292Dfix101: the model sometimes emits ESCAPED output (literal \n, \", \t)
    // that no upstream step un-escapes, so a real newline shows up as the text "\n"
    // and a tag as <say who=\"X\">. Un-escape first: this restores real newlines
    // (so the speaker resolvers' sentence-splitting on \n works again) AND turns
    // \"  into " so the <say who="X"> regex below can match & convert it.
    if (s.indexOf('\\') >= 0){
      s = s.replace(/\\r\\n/g, '\n').replace(/\\r/g, '\n').replace(/\\n/g, '\n')
           .replace(/\\t/g, ' ').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    }

    function isInnerMonologue(t){
      return /^\s*[\(（][^\)）]*[\)）]\s*$/.test(t);
    }

    // 完全な <say who="X">text</say>
    s = s.replace(
      /<say\s+who="([^"]*)"\s*>([\s\S]*?)<\/say>/g,
      function(_, who, content){
        var t = String(content || '').trim();
        var w = String(who || '').trim();
        if (!t) return '';
        if (isInnerMonologue(t)){
          return w ? (w + '「' + t + '」') : t;
        }
        return w ? (w + '「' + t + '」') : ('「' + t + '」');
      }
    );

    // alpha-strip 後の corrupted 形: <  ="X">text</> / < ="X">text</>
    s = s.replace(
      /<\s*="([^"]*)"\s*>([\s\S]*?)<\s*\/\s*>/g,
      function(_, who, content){
        var t = String(content || '').trim();
        var w = String(who || '').trim();
        if (!t) return '';
        if (isInnerMonologue(t)){
          return w ? (w + '「' + t + '」') : t;
        }
        return w ? (w + '「' + t + '」') : ('「' + t + '」');
      }
    );

    // 余分な < ...> / </> 残骸を除去
    s = s.replace(/<\s*\/?\s*>/g, '');
    s = s.replace(/<say[^>]*>/g, '');
    s = s.replace(/<\/say>/g, '');

    return s;
  }

  // ---------- v292Dfix99: non-cast (entity) avatar auto-generation ----------
  // Cast avatars are Pollinations URLs (anime portrait of <appearance>, ... ?model=flux).
  // Non-cast speakers labeled by fix98 (人形/妖怪/モンスター/custom) have no avatar →
  // show '?'. Generate one for them too, from the appearance the PROSE gives at the
  // entity's first mention. Deterministic seed per name = same entity, same image,
  // stable across re-renders. In-memory cache; new story (turns cleared) = fresh.
  var NC_AVATARS = Object.create(null);   // name -> pollinations url
  var NC_NARR = '';                       // all-turns narrative, set by repair()
  /* ★F66P（会話ログ組み立ての重さ・2026-12-11・kill localStorage v292Dfix66POff='1' → 前の動き。切替は次の repair／見回りから）:
     長い物語ほど 2 乗で重くなっていた所だけを、結果を変えずに速くする（作るカード・順番・属性・文字は同じ）。
     ①ncAppearance を「名前＋本文」ごとに覚える（カード 1 枚ごとに全本文を読み直していた）
     ②全本文の「」の最初の位置を 1 回の走査で表にする（カード 1 枚ごとに全本文を indexOf していた）
     ③ターンの前処理済み本文を 1 回の repair の中で使い回す
     ④添え書きの「同じ台詞の何番目か」を前から数え上げる表で引く・本文の分割を 1 回にする
     ⑤足すカードをまとめて 1 回で入れる（1 枚ずつ入れると、ページ全体を見張る他の部品が 1 枚ごとに全画像を見直していた） */
  var F66P = { on: true };
  function f66pRefresh(){ try { F66P.on = localStorage.getItem('v292Dfix66POff') !== '1'; } catch(e){ F66P.on = false; } return F66P.on; }   // 読めないときは元の計算（GPT #FUN1-51）
  f66pRefresh();
  function f66pQuoteIndex(narr){   // narr.indexOf('「' + text + '」') と同じ値を返す表（「」を含む text は indexOf のまま）
    var map = new Map(), re = /「([^「」]*)」/g, r;
    narr = String(narr || '');
    while ((r = re.exec(narr)) !== null){ if (!map.has(r[1])) map.set(r[1], r.index); }
    return function(text){
      text = String(text);
      if (text.indexOf('「') >= 0 || text.indexOf('」') >= 0) return narr.indexOf('「' + text + '」');
      var v = map.get(text); return v === undefined ? -1 : v;
    };
  }
  function f66pTwice(hay, needle){   // hay.split(needle).length > 2 と同じ（needle は空でない）
    var a = hay.indexOf(needle); if (a < 0) return false;
    return hay.indexOf(needle, a + needle.length) >= 0;
  }
  var NCAP = { narr: null, map: null };
  /* ★F66P ⑦（QA で発見・2026-12-12）: 元のコードは処理が遅かったので、カードを足した後のどこかで fix295 の位置の復元が
     「枠の大きさが決まった後」に走ることが多く、（偶然）最下部へ届いていた。F66P で速くなると、その前に処理が終わり、
     (a) 足した瞬間に会話ログが隠れている（高さ 0：UI1 が空の会話ログを畳んでいる等）と上端に残る、
     (b) 足した直後に会話ログの枠の高さが変わる（下の欄が後から出る等・実測 479→424px）と最下部から少し離れたまま残る、が起きた。
     カードを実際に足した repair の後 3 秒だけ、会話ログの枠の大きさが変わったら（ResizeObserver）、利用者が最新を追っている
     （fix222 の __convPinned が true で、かつ fix295 の記録が最下部。どちらかを確かめられないときは動かさない）ときに限り最下部へ寄せる。
     書き込みは fix222 の門を通る。読み返し中・3 秒を過ぎた後は何もしない。何も足さない repair・見回りは監視を始めも延ばしもしない。
     kill は F66P と同じ v292Dfix66POff（kill 後の最初の repair／見回りで見張りも止める）。 */
  var F66PF = { until: 0, ro: null, el: null, snapped: 0, timer: null, poll: false, starts: 0 };
  /* 利用者が最新を追っていると fix222・fix295 の両方から確かめられるときだけ true（CONVGRP1 r2 の following() と同じ条件）。
     どちらかが無い・読めない・true でないときは動かさない（GPT #FUN1-59）。 */
  function f66pFollowing(){
    try {
      var p = window.__v292ConvStability && typeof window.__v292ConvStability.peek === 'function' ? window.__v292ConvStability.peek() : null;
      return window.__convPinned === true && !!p && p.atBottom === true;
    } catch(e){ return false; }
  }
  function f66pFollowStop(){ try { if (F66PF.ro) F66PF.ro.disconnect(); } catch(e){} try { clearTimeout(F66PF.timer); } catch(e){} F66PF.ro = null; F66PF.el = null; F66PF.timer = null; F66PF.poll = false; F66PF.until = 0; }
  function f66pFollowCheck(stream){
    try {
      if (!F66P.on || Date.now() > F66PF.until || !stream.isConnected){ f66pFollowStop(); return; }
      if (!(stream.clientHeight > 0 && stream.scrollHeight > 0)) return;
      if (!f66pFollowing()) return;
      if (stream.scrollHeight - stream.scrollTop - stream.clientHeight > 4){ stream.scrollTop = stream.scrollHeight; F66PF.snapped++; }
    } catch(e){}
  }
  function f66pFollow(stream){   /* 呼ぶのは「カードを実際に足した repair」だけ（added > 0）。何も足さない repair・見回りは監視を始めも延ばしもしない */
    if (!stream || !F66P.on) return;
    F66PF.starts++;
    try { clearTimeout(F66PF.timer); } catch(e){}
    var __same = (F66PF.el === stream && (F66PF.ro || F66PF.poll));
    if (!__same) f66pFollowStop();
    F66PF.until = Date.now() + 3000;
    if (!__same){
      F66PF.el = stream;
      try { if (typeof ResizeObserver === 'function'){ F66PF.ro = new ResizeObserver(function(){ f66pFollowCheck(stream); }); F66PF.ro.observe(stream); } } catch(e){ F66PF.ro = null; }
      if (!F66PF.ro){ F66PF.poll = true; var n = 0; (function poll(){ if (!F66PF.poll || F66PF.el !== stream || Date.now() > F66PF.until) return; f66pFollowCheck(stream); if (++n < 30) setTimeout(poll, 100); })(); }   /* ResizeObserver の無い端末 */
    }
    F66PF.timer = setTimeout(f66pFollowStop, 3100);
  }
  try { window.__v292Dfix66P = { status: function(){ return { on: F66P.on, following: !!(F66PF.ro || F66PF.poll), msLeft: F66PF.until ? Math.max(0, F66PF.until - Date.now()) : 0, starts: F66PF.starts, snapped: F66PF.snapped }; } }; } catch(e){}
  function ncHash(s){
    var h = 0; s = String(s || '');
    for (var i = 0; i < s.length; i++){ h = ((h << 5) - h + s.charCodeAt(i)) | 0; }
    return Math.abs(h);
  }
  // Pull the entity's appearance from its FIRST mention: the sentence containing the
  // name plus up to 2 following sentences (intros usually describe looks right after),
  // with any 「dialogue」 stripped so speech doesn't pollute the image prompt.
  // v292Dfix123: give the LLM a GENEROUS, stable context window so it can infer what the
  // entity IS (person / creature / spirit / object) and depict it faithfully — instead of
  // the old 1-3 sentence scrape forced into a "horror creature" template.
  // v292Dfix151(2026-05-30): the old "surrounding chunk" approach picks up nearby OTHER
  // characters' descriptions, so a human rescuer showing up in a skeleton-infested hallway
  // would inherit skeleton imagery → human got generated as a horror creature.
  // NEW: prefer sentences that contain `name` itself. Fall back to the chunk approach only
  // when no sentences mention the name. This isolates the entity's own description from
  // adjacent characters/scenery.
  function ncAppearance(name, narr){
    if (!F66P.on || !name || !narr) return ncAppearance0(name, narr);
    if (NCAP.narr !== narr){ NCAP.narr = narr; NCAP.map = new Map(); } else NCAP.narr = narr;   // 同じ中身なら表をそのまま使う（次から同じ文字列として速く比べる）
    var k = String(name);
    if (NCAP.map.has(k)) return NCAP.map.get(k);
    var v = ncAppearance0(name, narr); NCAP.map.set(k, v); return v;
  }
  function ncAppearance0(name, narr){
    if (!name || !narr) return '';
    var src = String(narr).replace(/<[^>]+>/g, ' ').replace(/[「『〝][^」』〟]*[」』〟]/g, ' ');
    // v292Dfix151: try name-bearing sentences first
    if (name !== '???' && name !== '?' && name !== '？'){
      try {
        var sentences = src.split(/[。\n]/).map(function(s){return s.trim();}).filter(Boolean);
        var mine = [];
        for (var i = 0; i < sentences.length; i++){
          if (sentences[i].indexOf(name) >= 0) mine.push(sentences[i]);
        }
        if (mine.length){
          // join 1-5 of the entity's own sentences, max 300 chars
          var joined = mine.slice(0, 5).join('。');
          joined = joined.replace(/\s+/g, ' ').trim();
          if (joined.length > 300) joined = joined.slice(0, 300);
          if (joined.length >= 8) return joined;  // need a minimal context to be useful
        }
      } catch(e){}
    }
    // Fallback: original chunk-based logic (initial mention + surrounding)
    var pos = (name === '???' || name === '?' || name === '？') ? -1 : narr.indexOf(name);
    if (pos < 0){
      // unnamed / not found by name → best-effort: use the most recent narrative as context
      var tail = String(narr).slice(-450).replace(/<[^>]+>/g, ' ').replace(/[「『〝][^」』〟]*[」』〟]/g, ' ').replace(/\s+/g, ' ').trim();
      return tail.slice(-320);
    }
    var s1 = narr.lastIndexOf('。', pos), s2 = narr.lastIndexOf('\n', pos);
    var start = Math.max(s1, s2) + 1;
    var chunk = narr.slice(start, start + 400);
    var m = chunk.match(/^(?:[^。\n]*[。\n]){1,5}/);
    var appear = (m ? m[0] : chunk);
    appear = appear.replace(/<[^>]+>/g, ' ');                  // drop any tags
    appear = appear.replace(/[「『〝][^」』〟]*[」』〟]/g, ' ');  // drop quoted speech
    appear = appear.replace(/\s+/g, ' ').trim();
    if (appear.length > 300) appear = appear.slice(0, 300);
    return appear;
  }
  function ncBuildAvatar(name){
    if (!name) return '';   // v292Dfix123: allow '???'/unnamed too (best-effort from context)
    if (NC_AVATARS[name]) return NC_AVATARS[name];
    var appear = ncAppearance(name, NC_NARR);
    // v292Dfix103: non-cast entities are usually creatures/threats, not pretty cast
    // characters — the old "anime portrait of X, fantasy, high quality" wrapper made
    // 怪異/モンスター look cute. Use an eerie/menacing wrapper instead, and fold in the
    // scene's tone (e.g. 不気味) so the mood matches the story.
    var tone = '';
    try { var st = getState(); if (st && st.scene && st.scene.tone) tone = String(st.scene.tone).trim(); } catch(e){}
    // v292Dfix239: 旧fix103の「dark eerie horror creature art of...」固定枠は、未登録の
    // 人間(少女/通行人/店主)まで怪物として描かせていた。さらにこのURLは運搬(carrier)として
    // fix197/199に捕捉され、genAsync(fix123のAI型判定)が答える前に怪物像がキャッシュ確定する
    // レースの燃料でもあった。→ 型を強制しない中立枠に変更。実体の性質(怪異/人間/物)は
    // appear(本文文脈)とtoneが運ぶ。怪異は文脈が怪異と言っていれば怪異として描かれる。
    var subject = appear ? (name + ', ' + appear) : (name + ', a figure appearing in the scene');
    var prompt = 'detailed depiction of ' + subject
               + (tone ? ', ' + tone : '')
               + ', faithful to the description, atmospheric, detailed';
    var seed = ncHash(name) % 1000000;
    var url = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(prompt)
            + '?width=384&height=384&seed=' + seed + '&nologo=true&model=flux';
    NC_AVATARS[name] = url;
    return url;
  }

  // ---------- avatar lookup (fix62 と協調) ----------
  // v292Dfix118: when the AI-avatar toggle is on, route the resolved URL through
  // window.__aiAvatar (LLM-written prompt, cached per name). Off/no-key → unchanged.
  function aiHook(name, url, desc){
    try { if (url && window.__aiAvatar && window.__aiAvatar.enabled && window.__aiAvatar.enabled()) return window.__aiAvatar.urlFor(name, url, desc || ''); } catch(e){}
    return url;
  }
  // v292Dfix120: resolve a character's description (gender/appearance/role) for the
  // AI-avatar prompt. Without this, the dfix15 cache branch passed an EMPTY desc and
  // the LLM invented a mismatched look (おしん: "アイコンが設定とあってない").
  function castDescFor(name){
    try {
      var st = getState();
      if (st && st.cast){
        if (st.cast.hero && st.cast.hero.name === name) return st.cast.hero.desc || '';
        var arr = st.cast.npcs || [];
        for (var i = 0; i < arr.length; i++){ if (arr[i] && arr[i].name === name) return arr[i].desc || ''; }
      }
    } catch(e){}
    return '';
  }
  /* ★fix808（UNKNOWN_AVATAR_MINISTAGE v1・GPT 裁定 2026-09-05）: UNKNOWN SPEAKER = attribution state, not character identity。
   *   who（trim 後）が /^[?？]+$/ の card は、人物 avatar pipeline（dfix15 cache → cast → ncBuildAvatar(本文 tail prompt) → aiHook/fix118 生成）へ
   *   入る前に neutral silhouette へ短絡する。性別・年齢・人種・外見を推定しない／本文から prompt を作らない／生成 call 0／
   *   既存の人物画像 cache（chrAiAv4 / v292av2_）を使わない・消さない（lookup で無視するだけ）。
   *   placeholder = fix487 の Owner 承認 silhouette（localStorage v292Dfix487sil0 の dataURL）を index 0 固定で流用（'???'／'？？？'／'?' すべて同一）。
   *   無ければ fix487 と同じ SVG fallback。'男'／'スーツの男'／cast は従来経路（不触）。kill: v292Dfix808Off='1'。 */
  var UNKNOWN_SIL_FALLBACK = "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2048%2048%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22b%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%220%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%2333304a%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%2316141f%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20width%3D%2248%22%20height%3D%2248%22%20fill%3D%22url%28%23b%29%22%2F%3E%3Cg%20fill%3D%22%233a3652%22%3E%3Ccircle%20cx%3D%2224%22%20cy%3D%2219%22%20r%3D%227.5%22%2F%3E%3Cpath%20d%3D%22M9%2044c0-8%206.5-13%2015-13s15%205%2015%2013z%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E";
  function isUnknownLabel(name){ return /^[?？]+$/.test(String(name == null ? '' : name).trim()); }   // GPT MINOR_REVISE: 空白のみは UNKNOWN ではない
  function fix808Off(){ try { return localStorage.getItem('v292Dfix808Off') === '1'; } catch(e){ return false; } }
  function unknownPlaceholder(){
    try { var ls0 = localStorage.getItem('v292Dfix487sil0'); if (ls0 && ls0.indexOf('data:image') === 0) return ls0; } catch(e){}
    return UNKNOWN_SIL_FALLBACK;
  }
  function lookupAvatar(name){
    if (!name) return '';
    if (isUnknownLabel(name) && !fix808Off()) return unknownPlaceholder();   // ★fix808: 人物 pipeline へ入らない
    try {
      if (window.__v292 && window.__v292.dfix15 &&
          typeof window.__v292.dfix15.getAvatar === 'function'){
        var v = window.__v292.dfix15.getAvatar(name);
        if (v) return aiHook(name, v, castDescFor(name) || ncAppearance(name, NC_NARR));
      }
    } catch(e){}
    try {
      var st = getState();
      if (st && st.cast){
        if (st.cast.hero && st.cast.hero.name === name && st.cast.hero.avatar){
          return aiHook(name, st.cast.hero.avatar, st.cast.hero.desc);
        }
        var arr = st.cast.npcs || [];
        for (var i = 0; i < arr.length; i++){
          if (arr[i] && arr[i].name === name && arr[i].avatar) return aiHook(name, arr[i].avatar, arr[i].desc);
        }
      }
    } catch(e){}
    // v292Dfix99: not a cast member → auto-generate an avatar from the prose
    try {
      var nc = ncBuildAvatar(name);
      if (nc) return aiHook(name, nc, ncAppearance(name, NC_NARR));
    } catch(e){}
    return '';
  }

  // v292Dfix209: legacy pollinations URL を初期srcに入れない（挿入と同時にブラウザが
  //   fetch=ロード時402嵐の最後の発生源だった）。キャッシュ済みAIアイコン(data:)があれば
  //   それを、無ければDiceBearを初期srcにし、legacy URLは data-av-legacy 属性で運ぶ
  //   （fix197がそこからプロンプト/seedを読んで課金API生成→data:に差し替える）。
  function avatarImgHtml(name, url){
    if (!url) return '';
    var attr = '';
    if (url.indexOf('image.pollinations.ai') >= 0){
      var f197 = window.__v292Dfix197;
      var cached = '';
      try { if (f197 && typeof f197.cachedFor === 'function') cached = f197.cachedFor(name) || ''; } catch(e){}
      var dice = '';
      try { if (f197 && typeof f197.diceUrl === 'function') dice = f197.diceUrl(name); } catch(e){}   // ★fix457b: ローカルSVG(CORS/429ゼロ)
      if (!dice) dice = 'https://api.dicebear.com/9.x/lorelei/svg?seed=' + encodeURIComponent(String(name||'character'));
      attr = ' data-av-legacy="' + escHtml(url) + '"';
      url = cached || dice;
    }
    return '<img src="' + escHtml(url) + '" alt="' + escHtml(name) + '"' + attr + ' loading="lazy"'
      + ' onerror="if(this.parentNode)this.parentNode.textContent=String.fromCharCode(63)">';
  }

  function buildCard(speaker, text, isHeroFlag){
    /* ★fix457: カードは最初から【正名】で生まれる（後からラベルを書き換えない＝churn 0）。
     *   同一性は data-spk（正名・空白除去）に持たせ、以後は表示文字列を解析しない。 */
    var disp = canon457(speaker) || speaker;
    var av = lookupAvatar(disp) || lookupAvatar(speaker);
    var avHtml = avatarImgHtml(disp, av) || '?';
    var card = document.createElement('div');
    card.className = 'v292-dlg-card' + (isHeroFlag ? ' hero-card' : '') +
                     ' v292Dfix66-restored';
    try { card.setAttribute('data-spk', idKey457(speaker)); } catch(e){}
    card.innerHTML =
      '<div class="dlg-av">' + avHtml + '</div>'
      + '<div class="dlg-body">'
      +   '<div class="dlg-name">' + escHtml(disp || '???') + '</div>'
      +   '<div class="dlg-text">' + escHtml(text) + '</div>'
      + '</div>';
    return card;
  }

  // ---------- v292Dfix102: upgrade stale / cold-start "?" avatars ----------
  // repair() only ADDS new cards; it never rebuilds existing ones. So a card rendered
  // before fix99 (no avatar) — or one whose Pollinations image failed on first load
  // during cold-start (30-40s), tripping onerror → "?" — stays "?" forever. This walks
  // existing "?" cards and, if lookupAvatar now yields a URL, re-inserts a fresh <img>
  // (the same path a fresh build uses, so fix86 converts it to a blob). Re-runs via the
  // bounded delayed repair() calls below, so a cold image is retried until it warms up.
  function nameOfCard(card){
    var nameEl = card.querySelector('.dlg-name');
    if (!nameEl) return '';
    var fc = nameEl.firstChild;
    var name = (fc && fc.nodeType === 3) ? (fc.textContent || '').trim() : '';
    if (!name) name = (nameEl.textContent || '').trim().split(/\s|📖|⚔|💭|🎭|✨/)[0];
    return name;
  }
  function upgradeMissingAvatars(stream){
    try {
      if (!stream) return;
      if (!NC_NARR){
        try { var st = getState(); var ts = (st && st.turns) || []; var a = '';
          for (var k = 0; k < ts.length; k++){ if (ts[k]) a += '\n' + preprocessNarrative(ts[k].narrative); }
          NC_NARR = a; } catch(e){}
      }
      var cards = stream.querySelectorAll('.v292-dlg-card');
      for (var i = 0; i < cards.length; i++){
        var card = cards[i];
        var av = card.querySelector('.dlg-av');
        if (!av || av.querySelector('img')) continue;     // already has an image
        var name = nameOfCard(card);
        if (!name || name === '???') continue;
        var url = lookupAvatar(name);
        if (url){
          // v292Dfix109: cache-bust each retry so a transient Pollinations 402
          // (rate-limit) isn't reused from cache — forces a genuinely fresh
          // request. The image's seed stays in the URL so content is identical;
          // Pollinations ignores the extra _r param.
          var fresh = url + (url.indexOf('?') > -1 ? '&' : '?') + '_r=' + Date.now();
          av.innerHTML = avatarImgHtml(name, fresh)
            || ('<img src="' + escHtml(fresh) + '" alt="' + escHtml(name) + '" loading="lazy" onerror="if(this.parentNode)this.parentNode.textContent=String.fromCharCode(63)">');
        }
      }
    } catch(e){}
  }

  // v292Dfix110: the same line often recurs across turns and gets resolved with
  // slightly different speaker labels — a resolver name-doubling glitch
  // ("人体模型は人体模型") or an inner-monologue suffix ("マリア(心)"). The exact
  // (speaker|text) dedup then misses them and the SAME line shows twice.
  // cleanSpeakerName fixes the doubling for DISPLAY; dedupSpeaker further drops
  // the (心) suffix for the dedup KEY only, so spoken+inner of one line collapse.
  function cleanSpeakerName(s){
    s = (s || '').trim();
    var m = s.match(/^(.+?)(?:は|が|も|と)\1$/);   // "AはA" / "AがA" ... -> "A"
    if (m) s = m[1];
    return s;
  }
  function dedupSpeaker(s){
    return cleanSpeakerName(s).replace(/[（(]\s*心\s*[）)]$/, '').trim();
  }
  /* ★v292Dfix457(2026-07-13): 話者の「同一性」を1本化する。
   *   表示ラベル・重複判定キー・孤児判定キー・アイコンキーが別々の名前解決を持っていたため、
   *   ラベルだけ「杏子」→「氷川 杏子」に直ってキーが外れ、消す→足し直すの追加/削除ループ
   *   （＝残っていた点滅）になっていた。以後は canon457() が唯一の窓口。
   *   OFF: localStorage v292Dfix457Off='1' */
  function canon457(n){
    var raw = String(n == null ? '' : n).trim();
    try {
      if (localStorage.getItem('v292Dfix457Off') === '1') return raw;
      var f = window.__v292Dfix445;
      if (f && typeof f.canonLive === 'function'){ var c = f.canonLive(raw); if (c) return c; }
    } catch(e){}
    return raw;
  }
  function idKey457(n){ return canon457(n).replace(/[\s\u3000]/g, ''); }

  function dialogueKey(speaker, text){
    /* ★v292Dfix456b(2026-07-13): 重複カードの無限増殖の根治。
     *   fix456でラベル正規化が効き始めた結果、DOM側のラベルは「桐生 悠真」(正名)、
     *   データ側の who は「桐生悠真」(空白なし) となり、既存キーの照合が外れて
     *   **repairが同じセリフのカードを毎回足し続けた**（実測: 15ターンでカード401枚）。
     *   dialogueKey は【重複判定のキー】専用（表示には使わない）ので、空白を落として
     *   両者を同じキーに畳む。OFF: v292Dfix456Off で従来キーに戻す。 */
    return idKey457(dedupSpeaker(speaker)) + '|' + (text || '');   // ★fix457: 正名→空白除去で同一性キー
  }

  // v292Dfix158(2026-05-30): おしんA＝会話ログは「口に出したセリフ」だけ。内心独白
  //   (<say who="X(心)">… / X(心)「…」) は会話ログから除外し、右の「展開の描写」にだけ残す。
  //   会話ログのカード表示名は (心) が剥がれて "X" になるため名前では判定できない。よって
  //   narrative 側で (心) 話者に紐づくテキスト集合を作り、カードのテキストが一致したら除去する。
  //   括弧は半角(心)/全角（心）両対応。
  var IMT = { key: null, set: null };   // ★F66P: 同じ本文なら前回の結果を使う（呼び手は読むだけ）
  function innerMonologueTexts(rawConcat){
    if (F66P.on && rawConcat && typeof rawConcat === 'string'){
      if (IMT.key === rawConcat){ IMT.key = rawConcat; return IMT.set; }
      var s0 = innerMonologueTexts0(rawConcat); IMT.key = rawConcat; IMT.set = s0; return s0;
    }
    return innerMonologueTexts0(rawConcat);
  }
  function innerMonologueTexts0(rawConcat){
    var set = Object.create(null);
    if (!rawConcat) return set;
    try {
      var m;
      var rx1 = /<say\b[^>]*\bwho\s*=\s*["'][^"']*[（(]\s*心\s*[）)][^"']*["'][^>]*>([\s\S]*?)<\/say>/gi;
      while ((m = rx1.exec(rawConcat)) !== null){
        var t = (m[1] || '').replace(/<[^>]+>/g, '').trim();
        if (t) set[t] = true;
      }
      var rx2 = /[^\s「」<>()（）]{1,12}[（(]\s*心\s*[）)]\s*「([^」]{1,160})」/g;
      while ((m = rx2.exec(rawConcat)) !== null){
        var t2 = (m[1] || '').trim();
        if (t2) set[t2] = true;
      }
    } catch(e){}
    return set;
  }
  function rawNarrConcat(turns){
    var s = '';
    try { for (var i = 0; i < turns.length; i++){ if (turns[i]) s += '\n' + (turns[i].narrative || ''); } } catch(e){}
    return s;
  }

  // v292Dfix164: 会話ログから「状態描写（地の文）がセリフ化されたカード」を除外する。
  //   モデルが「全裸にされたまま…身体が震える」「眼窩を貫かれて…苦痛に身悶える」のような
  //   ナレーション的状態記述を発話扱いで出すと、キャラがそれを声に出したように見えて不自然。
  //   実際の叫び・命乞い（短い・呼びかけ）は誤除外しないよう長さと語尾で判定する。
  function looksStateDescriptionCard(t){
    t = String(t || '').trim().replace(/[。、！？…\s]+$/,'');
    if (!t || t.length < 12) return false;
    // ナレーション的な描写の語尾（人がセリフで言わない形）— v292Dfix166で痙攣/こわばる等を追加
    if (/(震え[るた]|震わせ[るた]?|身悶え[るた]|崩れ落ち[るた]|木霊し?た|途切れ[るた]|していた|だった|滲[むんだ]|溢れ[るた]|竦[むんだ]|凍[るっ]た?|見つめ[るた]|揺れ[るた]|痙攣させ[るた]|痙攣す[るた]|こわば[るっ]た?|強ば[るっ]た?|引きつ[るった]|喘[ぐいだ]|感じ(?:る|た|ている))$/.test(t)) return true;
    // 三人称的な状態記述・体の描写
    if (/(自分の(?:無力|身体|意識|存在)|彼女の(?:身体|声|顔|意識)|その身体|肉体が|裸の身体|全裸のまま|体を[^」]{0,20}(?:させ|痙攣|震わせ|縮))/.test(t)) return true;
    return false;
  }

  // 既存 stream 内のカードを (speaker|text) のみで集計
  // (bare-key '|text' は廃止: NPC text と hero text 衝突時の取りこぼし防止)
  // v292Dfix178c: 重複判定は「fix66自身が出したカード」だけを対象にする。base/fix64(repo-only)が
  //   出したカードまで既存扱いすると、fix66が自分のカードを追加せず、結果 base/fix64 の
  //   (最新ターンを最上部に置く等の)誤った順序のカードがそのまま残る。fix66が常に自分のカードを
  //   ターン順で追加し、base/fix64 の重複は dedup パス(下)で隠す方針。
  function countExistingKeys(stream){   /* ★LP1b: collectExistingKeys と同じ鍵で、枚数を数える */
    var cnt = Object.create(null);
    var cards = stream.querySelectorAll('.v292Dfix66-restored');
    for (var i = 0; i < cards.length; i++){
      var c = cards[i], nameEl = c.querySelector('.dlg-name'), textEl = c.querySelector('.dlg-text');
      if (!textEl) continue;
      var name = '';
      if (nameEl){ var fc = nameEl.firstChild; if (fc && fc.nodeType === 3) name = (fc.textContent || '').trim(); if (!name) name = (nameEl.textContent || '').trim().split(/\s|📖|⚔|💭|🎭|✨/)[0]; }
      var text = (textEl.textContent || '').trim();
      if (text){ var k = dialogueKey(name, text); cnt[k] = (cnt[k] || 0) + 1; }
    }
    return cnt;
  }
  function collectExistingKeys(stream){
    var set = Object.create(null);
    var cards = stream.querySelectorAll('.v292Dfix66-restored');
    for (var i = 0; i < cards.length; i++){
      var c = cards[i];
      var nameEl = c.querySelector('.dlg-name');
      var textEl = c.querySelector('.dlg-text');
      if (!textEl) continue;
      var name = '';
      if (nameEl){
        // dfix56 input card は <span> バッジを含むので最初の text node のみ取る
        var fc = nameEl.firstChild;
        if (fc && fc.nodeType === 3){
          name = (fc.textContent || '').trim();
        }
        if (!name){
          name = (nameEl.textContent || '').trim().split(/\s|📖|⚔|💭|🎭|✨/)[0];
        }
      }
      var text = (textEl.textContent || '').trim();
      if (text){
        set[dialogueKey(name, text)] = true;
      }
    }
    return set;
  }

  // v292Dfix89: a 「quote」 immediately followed by these is a citation/concept,
  // not speech (e.g. 「襲われた」という事実). Used to drop non-dialogue from the log.
  function isNonSpeechQuote(narr, text){
    if (!text || !narr) return false;
    var QO = '「『〝', QC = '」』〟';
    for (var o = 0; o < QO.length; o++){
      for (var c = 0; c < QC.length; c++){
        var needle = QO.charAt(o) + text + QC.charAt(c);
        var idx = narr.indexOf(needle);
        if (idx !== -1){
          var after = narr.slice(idx + needle.length, idx + needle.length + 10);
          return /^(?:という(?:事実|言葉|もの|こと|名前?|概念|感覚|感じ|気持ち|思い|考え|意味|響き|噂|話|風|点|わけ|の)|といった(?:もの|こと)|のような|のように|みたいな|みたいに|的な)/.test(after);
        }
      }
    }
    return false;
  }

  /* ★NSQ1 r2（2026-12-06・GPT #CAP2-1・kill v292DfixNSQ1Off='1' → 前の動き）: 台詞でない引用かどうかを、足す側と消す側で同じに見る。
     ・その引用が本文（そのターン）に出てくる場所を全部見る。どれか 1 つでも「という言葉 …」等が続かない＝普通の台詞として書かれている → 台詞（同じ語が台詞と引用の両方に出るとき、台詞は残す）。
     ・「という言葉が口をついて出た／漏れた／こぼれた／飛び出した」は口に出した台詞として扱う。
     ・強い話者の根拠（fix922 と同じ: モデルの say タグそのまま・人手で直した話者）があるカードは、台詞として残す。
     前: 消す側は最初の 1 か所だけを見て消し、足す側は検査なしで作り直していた（見回り 1 回おきに出る）。 */
  var NSQ1_CITE = /^(?:という(?:事実|言葉|もの|こと|名前?|概念|感覚|感じ|気持ち|思い|考え|意味|響き|噂|話|風|点|わけ|の)|といった(?:もの|こと)|のような|のように|みたいな|みたいに|的な)/;
  var NSQ1_SAID = /^という言葉が[^。、「」]{0,6}(?:口をついて|口から|漏れ|こぼれ|飛び出)/;
  function nsq1Cited(narr, text){   // true = 本文に出てくる場所が全部「引用語」の形（1 か所も無ければ false）
    if (!text || !narr) return false;
    var QO = '「『〝', QC = '」』〟', seen = 0;
    for (var o = 0; o < QO.length; o++){
      for (var c = 0; c < QC.length; c++){
        var needle = QO.charAt(o) + text + QC.charAt(c), idx = narr.indexOf(needle);
        while (idx !== -1){
          var after = narr.slice(idx + needle.length, idx + needle.length + 24);
          if (!NSQ1_CITE.test(after) || NSQ1_SAID.test(after)) return false;
          seen++; idx = narr.indexOf(needle, idx + needle.length);
        }
      }
    }
    return seen > 0;
  }
  function nsq1StrongByText(t, text){   // そのターンの _convSays のうち、同じ台詞で強い話者の根拠があるものがあるか
    try { var cs = t && Array.isArray(t._convSays) ? t._convSays : null; if (!cs) return false;
      for (var j = 0; j < cs.length; j++){ if (cs[j] && String(cs[j].say || '').trim() === text && strongTag922(t, j)) return true; } } catch(e){}
    return false;
  }

  // ---------- v292Dfix91: dialogue beat (会話ログに地の文の動作/トーンを添える) ----------
  // 引用に隣接する地の文（動作・表情・トーン）を1文抜き出して sub-text にする。
  // narrative 本体に書かれた "reaction" を会話ログにも反映し、bare quote だけの薄さを解消。
  // 発話の実体は地の文に書かれるが、<say>/「」は独立行になりがちで、動作プロセは
  // 隣の行にある。よって「引用の直後(次行)のプロセを次の引用/タグまで跨いで拾い、
  // 無ければ直前のプロセ」を beat とし、最初の1文に整える。
  /* ★SP1-A（kill: localStorage v292DfixSP1Off='1'）: 補足描写(beat)の行動者が話者と別人なら付けない。
     同文引用は「n 番目の出現」で引く（enhanceBeats が同文カードの序数を渡す）。 */
  function sp1Off(){ try { return localStorage.getItem('v292DfixSP1Off') === '1'; } catch(e){ return false; } }
  function sp1Toks(n, all){
    var f = String(n||'').replace(/[\s\u3000]/g,''), o = [f];
    String(n||'').split(/[\s\u3000・]+/).forEach(function(p){ if (p.length >= 2) o.push(p); });
    if (/^[一-鿿]{3,4}$/.test(f)){ o.push(f.slice(-2)); o.push(f.slice(0,2)); }
    return o.filter(function(t){ return t.length >= 2 && !all.some(function(m){ var g = String(m).replace(/[\s\u3000]/g,''); return g !== f && g.indexOf(t) >= 0; }); });
  }
  /* ★SP1x（2026-12-06・Owner の実プレイ・kill v292DfixSP1xOff='1' → 前の動き）: 「別人」を登録キャラだけでなく、未登録の人物にも広げる。
     前は登録キャラの名前しか見ておらず、途中から出てきた人物・異形（ロスターにいる・会話ログで喋っている）が主語の文は、別人の動作でも添え書きに付いていた。
     足す名前 = ロスター（fix307）の呼び名 ＋ 会話ログの話者名。使うのは「名前そのもの」と、「姓 名」の形のときの姓・名だけ（説明的な長い呼び名を単語に割って場所の名前などに当てない）。
     掛けるのは、カードの話者が「誰だか分かっている」（登録キャラか、ロスターにいる呼び名）ときだけ。話者が仮の呼び名のまま保存されたカード
     （あとで名前が分かった人物の、名乗る前の台詞など）は、主語の名前が話者本人のことがあるので、今までどおりにする（試験物語 157 ターンの実測: 該当 43 件）。
     表示（.dlg-beat）だけ。話者の判定・保存には使わない。 */
  function sp1xOff(){ try { return localStorage.getItem('v292DfixSP1xOff') === '1'; } catch(e){ return false; } }
  var SP1X = { key: '', at: 0, list: [] };
  function sp1xOthers(){
    if (sp1xOff()) return [];
    try {
      var st = getState(), turns = (st && st.turns) || [], ros = [];
      try { var A = window.__v292Dfix307api; if (A && typeof A.loadRoster === 'function') ros = A.loadRoster() || []; } catch(e){ ros = []; }
      var key = turns.length + ':' + ros.length, now = Date.now();
      if (SP1X.key === key && now - SP1X.at < 3000) return SP1X.list;
      var cast = castNameList().map(function(n){ return String(n).replace(/[\s\u3000]/g,''); }), seen = {}, out = [];
      var add = function(raw, isRos){
        var n = String(raw == null ? '' : raw).trim(), f = n.replace(/[\s\u3000]/g,'');
        if (f.length < 2 || f.length > 12 || /[?？]/.test(f) || seen[f]) return;
        seen[f] = 1;
        if (cast.indexOf(f) >= 0) return;
        var toks = [f], m = n.match(/^([一-鿿ぁ-んァ-ヶー]{2,4})[\s\u3000]+([一-鿿ぁ-んァ-ヶー]{2,4})$/);
        if (m){ toks.push(m[1]); toks.push(m[2]); }
        out.push({ name: n, toks: toks, flat: f, ros: !!isRos });
      };
      for (var r = 0; r < ros.length; r++){ if (ros[r] && typeof ros[r].handle === 'string') add(ros[r].handle, true); }
      for (var i = 0; i < turns.length; i++){ var cs = turns[i] && turns[i]._convSays; if (!Array.isArray(cs)) continue; for (var j = 0; j < cs.length; j++){ if (cs[j] && cs[j].who) add(cs[j].who); } }
      SP1X.key = key; SP1X.at = now; SP1X.list = out;
      return out;
    } catch(e){ return []; }
  }
  function sp1Actor(beat, speaker){     // beat の主語(Xが/Xは)が話者以外の登録人物なら その名前
    var all = castNameList(), sp = String(speaker||'').replace(/[\s\u3000]/g,'');
    var spT = sp ? sp1Toks(speaker, all).concat([sp]) : [];
    var xs = sp1xOthers();
    var spKnown = !!sp && (all.some(function(m){ return String(m).replace(/[\s\u3000]/g,'') === sp; }) || xs.some(function(o){ return o.ros && o.flat === sp; }));
    for (var x = 0; spKnown && x < xs.length; x++){
      for (var y = 0; y < xs[x].toks.length; y++){
        var tk = xs[x].toks[y];
        if (spT.indexOf(tk) >= 0 || (sp && (sp.indexOf(tk) >= 0 || tk.indexOf(sp) >= 0))) continue;   // 話者自身（呼び名の一部が同じ人も）は別人にしない
        if (all.some(function(m){ return String(m).replace(/[\s\u3000]/g,'').indexOf(tk) >= 0; })) continue;   // 登録キャラの名前の一部と同じ語は、下の従来の判定に任せる
        var q = beat.indexOf(tk);
        if (q >= 0 && /^[がはも]/.test(beat.slice(q + tk.length))) return xs[x].name;
      }
    }
    for (var i = 0; i < all.length; i++){
      var ts = sp1Toks(all[i], all);
      for (var j = 0; j < ts.length; j++){
        if (spT.indexOf(ts[j]) >= 0) continue;
        var p = beat.indexOf(ts[j]);
        if (p >= 0 && /^[がはも]/.test(beat.slice(p + ts[j].length))) return all[i];
      }
    }
    return '';
  }
  /* ★BEAT1（kill: localStorage v292DfixBEAT1Off='1' → 従来どおり）: 添え書きは「人物の気配がある文」だけにする。
     後ろ：同じターンの「引用の行の続き」はそのまま。行が変わったら「直後の1段落」（文の途中の改行は続ける）だけを見て、
           人物の気配（話者の名前・主人公なら「あなた」・彼/彼女・声や手などの身体の語・話者と同じ呼び名「男は」など）が
           ある文だけ採る。2段落先・次のターンへは行かない。次の台詞の話者名だけの行（X「…」の X）は採らない。
     前：後ろで採れなかったときの従来の「前の文」も、同じ気配の検査を通ったときだけ（前のターンへは戻らない）。
     SP1-A/A2（別人の動作は付けない）はそのまま上に掛かる。表示（.dlg-beat）だけで、保存・次ターンには流れない。 */
  function beat1Off(){ try { return localStorage.getItem('v292DfixBEAT1Off') === '1'; } catch(e){ return false; } }
  function cap2Off(){ try { return localStorage.getItem('v292DfixCAP2Off') === '1'; } catch(e){ return false; } }
  function capdup1Off(){ try { return localStorage.getItem('v292DfixCAPDUP1Off') === '1'; } catch(e){ return false; } }
  function nsq1Off(){ try { return localStorage.getItem('v292DfixNSQ1Off') === '1'; } catch(e){ return false; } }
  function beat1Mine(line, speaker){   // その行に人物の気配があるか（無ければ情景の文とみなす）
    var ln = String(line||'').replace(/<\/?[^>]*>/g,'').replace(/[「『〝][^「」『』〝〟]*[」』〟]/g,'').replace(/[\s\u3000]/g,'');
    if (!ln) return false;
    var sp = String(speaker||'').replace(/[\s\u3000]/g,'');
    if (sp){
      var ts = sp1Toks(speaker, castNameList()).concat([sp]);
      for (var i = 0; i < ts.length; i++){ if (ts[i] && ln.indexOf(ts[i]) >= 0) return true; }
      try { var st = getState(); if (st && sp === String(getHero(st)).replace(/[\s\u3000]/g,'') && /あなた/.test(ln)) return true; } catch(e){}
    }
    var gm = sp ? ln.match(/(男|女|娘|老人|老婆|少年|少女|青年)(?=[はがの])/g) : null;   // 呼び名は話者の呼び名と同じ語のときだけ（「若い男」の話者に「男は」）
    if (gm){ for (var g = 0; g < gm.length; g++){ if (sp.slice(-gm[g].length) === gm[g]) return true; } }
    return /(彼女|彼[はがもの]|声|喉|息|唇|口元|口調|指|手[がはをもでの]|腕|肩|背中|目[がはをもでの]|瞳|視線|眉|顔|頬|髪|膝|足(?!音)|爪先|まぶた|睫|表情|笑|涙|首|胸|額|拳)/.test(ln);
  }
  function beat1NameOnly(str, speaker){   // 台詞の前に付く話者名（<say who="X"> → X「…」の X）だけの断片か
    var t = String(str||'').replace(/[\s\u3000]/g,'');
    if (!t) return false;
    if (t === String(speaker||'').replace(/[\s\u3000]/g,'') || castNameList().some(function(n){ return String(n).replace(/[\s\u3000]/g,'') === t; })) return true;
    return t.length <= 20 && !/[。！？!?、，,はがをもにへでと]/.test(t);
  }
  function findBeat(narr, speaker, text, nth){
    if (!narr || !text) return '';
    var _b1 = !beat1Off();
    var QO = '「『〝', QC = '」』〟';
    var idx = -1, needleLen = 0;
    for (var o = 0; o < QO.length && idx === -1; o++){
      for (var c = 0; c < QC.length && idx === -1; c++){
        var needle = QO.charAt(o) + text + QC.charAt(c);
        var pp = narr.indexOf(needle);
        if (pp !== -1){ idx = pp; needleLen = needle.length; }
      }
    }
    if (idx === -1) return '';
    if (nth > 0 && !sp1Off()){ var _nd = narr.substr(idx, needleLen); for (var _k = 0; _k < nth; _k++){ idx = narr.indexOf(_nd, idx + 1); if (idx < 0) return ''; } }   // SP1-A: n番目の出現
    // 残存タグ・引用スパン・話者名を除去し、前後の余分な記号を整える
    function clean(str){
      if (!str) return '';
      var b = str.split('\u0001').join('').replace(/<\/?[^>]*>/g, '').replace(/[「『〝][^「」『』〝〟]*[」』〟]/g, '');
      if (speaker){
        var sp = String(speaker).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (cap2Off()) b = b.replace(new RegExp(sp + '(?:は|が|の|も|に|へ|と|を|、)?', 'g'), '');
        else {
          /* ★CAP2（2026-12-06・Owner の実プレイ・kill v292DfixCAP2Off='1' → 前の動き）: 話者の名前を消すのは、消しても文が壊れない場所だけにする（GPT #CAP2-1: 名前の重複より文の自然さ。迷ったら残す）。
             消す: 文の頭（先頭か 。！？改行 の直後）の「名前＋は／の／、」（本文が「森 灯里 は」と名前の後に空白を入れても同じ）、文の頭の「名前。」、
                   文の頭の「名前＋が／も」（その文の残りに「は」が無いとき＝名前が文の主語のとき。「岸 一葉が綱を握った。」→「綱を握った。」）。
             残す: それ以外すべて。文の途中の名前（「背の高い男、岸 一葉の声だった。」「彼は岸 一葉が震えていることに気づいた。」）、
                   文の頭でも「名前が…ことに彼は…」（残りに「は」がある＝名前は従属節の中）、「名前に／へ／と／を」（消すと意味が変わる）、「名前さん」。
             前は文のどこでも「名前＋助詞」を消していた（「背の高い男、声だった。」「は綱に手をかけていた。」）。残した名前の中の空白はそのまま。 */
          b = b.replace(new RegExp('(^|[。！？!?\\n])([ \\t\\u3000]*)' + sp + '(?:[ \\t\\u3000]*(?:は|の|、)|(?=[ \\t\\u3000]*(?:[。！？!?\\n]|$)))', 'g'), '$1$2');
          b = b.replace(new RegExp('(^|[。！？!?\\n])([ \\t\\u3000]*)' + sp + '[ \\t\\u3000]*(?:が|も)(?=[^。！？!?\\nは]*(?:[。！？!?\\n]|$))', 'g'), '$1$2');
          b = b.replace(new RegExp(sp, 'g'), function(m){ return m.replace(/[ \t\u3000]/g, '\u0002'); });
        }
      }
      return b.replace(/\s+/g, '').split('\u0002').join(' ')
              .replace(/^[、。，,・…ー—\-]+/, '')
              .replace(/[、，]+$/, '')
              .trim();
    }
    // 引用の直後(次行のプロセ)を、次の引用/タグまで跨いで拾う
    function fwd(from){
      var s = narr.slice(from, from + 140);
      var m = s.search(/[「『〝]|<say|<\s*="/);
      s = m !== -1 ? s.slice(0, m) : s;
      if (!_b1) return s;
      var tb = s.indexOf('\u0001'); if (tb >= 0) s = s.slice(0, tb);         // BEAT1: ターンの境目で止める
      var nl = s.indexOf('\n'); if (nl < 0) return s;                        // 引用の行の残り（同じ段落）
      if (clean(s.slice(0, nl)).length >= 2) return s.slice(0, nl);
      var rs = s.slice(nl + 1).split('\n'), nx = rs[0], k = 1;                // 直後の1行（段落）だけ。その先の段落へは行かない
      while (k < rs.length && k < 4 && !/[。！？!?」』〟）)…―—]\s*$/.test(nx) && rs[k].replace(/[\s\u3000]/g,'')){ nx += rs[k]; k++; }   // 文の途中の改行は同じ段落として続ける
      if (rs.length === 1 && m !== -1 && beat1NameOnly(nx, speaker)) return '';   // 次の台詞の話者名（X「…」の X）だけ → 採らない
      return beat1Mine(nx, speaker) ? nx : '';                                // 人物のいない情景の文は採らない
    }
    // 直前のプロセ(前の引用/タグ以降)を拾う
    function bwd(from){
      var st = Math.max(0, from - 140), s = narr.slice(st, from);
      var last = -1, mm, re = /[」』〟]|<\/say>|<\s*\/\s*>/g;
      while ((mm = re.exec(s))) last = mm.index + mm[0].length;
      s = last !== -1 ? s.slice(last) : s;
      if (_b1){ var _tb = s.lastIndexOf('\u0001'); if (_tb >= 0) return s.slice(_tb + 1); }   // BEAT1: 前のターンへは戻らない
      if (last === -1 && st > 0 && !sp1Off() && !/[。！？\n」』〟\u0001]/.test(narr.charAt(st - 1))){ var pe = s.search(/[。！？\n]/); s = pe >= 0 ? s.slice(pe + 1) : ''; }   // SP1-A2: 窓の頭が文の途中なら その断片は捨てる
      return s;
    }
    var beat = clean(fwd(idx + needleLen)), _back = false;        // 発話の「後」の反応プロセを優先
    if (beat.length < 2){ beat = clean(bwd(idx)); _back = true; }   // 無ければ「前」のプロセ
    if (beat.length < 2) return '';
    if (_b1 && _back){   // BEAT1: 前の文も、人物の気配がある文のときだけ採る（情景の文は付けない）
      var _rr = String(bwd(idx)).replace(/[「『〝][^「」『』〝〟]*[」』〟]/g,'');
      var _rt = _rr.match(/(^|[\n。！？])([^\n。！？]*)$/); if (_rt && beat1NameOnly(_rt[2], speaker)) _rr = _rr.slice(0, _rr.length - _rt[2].length);   // 引用の直前の話者名（X「…」の X）は外して見る
      var _rb = _rr.split(/[。！？\n]/).filter(function(x){ return x.replace(/[\s\u3000]/g,'').length; });
      var _rl = _rb.length ? _rb[_rb.length - 1] : '';
      if (_rl.replace(/[\s\u3000]/g,'').length < 6 && _rb.length > 1) _rl = _rb[_rb.length - 2] + _rl;
      if (!beat1Mine(_rl, speaker)) return '';
    }
    var _ctx2 = beat;   // SP1-A2: 直前プロセは「引用に最も近い文」を採る（窓の先頭＝最も遠い文ではない）。行為者判定は直近2文で見る
    if (_back && !sp1Off()){ var _ss = beat.match(/[^。！？]+[。！？]?/g) || [beat]; _ss = _ss.filter(function(x){ return x.length; }); _ctx2 = _ss.slice(-2).join(''); var _nr = _ss[_ss.length - 1]; if (_nr.length < 6 && _ss.length > 1) _nr = _ss[_ss.length - 2] + _nr; beat = _nr; }
    // 最初の文(。！？)で切って1文の beat にする
    var re2 = /[。！？]/g, m2, cut = -1;
    while ((m2 = re2.exec(beat))){ if (m2.index + 1 >= 10){ cut = m2.index + 1; break; } cut = m2.index + 1; }
    if (cut !== -1 && cut >= 6) beat = beat.slice(0, cut);
    if (beat.length > 42) beat = beat.slice(0, 42) + '…';
    if (!sp1Off() && (sp1Actor(beat, speaker) || sp1Actor((_back ? _ctx2 : beat).replace(/の(手|腕|指|肩|声|背|瞳|目|唇|髪)(?=が|は)/g, ''), speaker))) return '';   // SP1-A: 別人の行動はカードに付けない（本文には残る）
    return beat;
  }

  // 全カードに beat を後付け（base レンダラー由来も fix66 追記分も一律に処理）。
  // data-beat-checked で再処理を防ぐ（selfHeal 2s ループでの flicker/重複を回避）。
  function lp1cOn(){ try { return localStorage.getItem('v292DfixLP1cOff') !== '1'; } catch(e){ return false; } }
  function enhanceBeats(stream, allNarr, pending){   // pending: ★F66P ⑤ まだ入れていない新しいカード（DocumentFragment）。入れた後の並びと同じ順で扱う
    if (!stream || !allNarr) return;
    try {
      var cards = stream.querySelectorAll('.v292-dlg-card');
      if (pending && pending.firstChild){ cards = Array.prototype.slice.call(cards).concat(Array.prototype.slice.call(pending.querySelectorAll('.v292-dlg-card'))); }
      /* ★F66P ④: 本文の分割は 1 回だけ。「前のカードのうち同じ台詞が何枚あるか」は、前から 1 度だけ数え上げる表で引く
         （.dlg-text の文字と data-t66 はこのループの中で変わらないので、前のカードを毎回数え直すのと同じ数になる）。 */
      var _p4 = F66P.on, _segsAll = null, _pfUpTo = 0, _pfByX = new Map(), _pfByT = new Map();
      var _pfAdvance = function(upTo){
        while (_pfUpTo < upTo){
          var _cq = cards[_pfUpTo++], _tq = _cq.querySelector('.dlg-text'); if (!_tq) continue;
          var _xq = (_tq.textContent || '').trim(), _aq = _cq.getAttribute('data-t66');
          _pfByX.set(_xq, (_pfByX.get(_xq) || 0) + 1);
          if (_aq != null){ var _mq = _pfByT.get(_aq); if (!_mq){ _mq = new Map(); _pfByT.set(_aq, _mq); } _mq.set(_xq, (_mq.get(_xq) || 0) + 1); }
        }
      };
      for (var i = 0; i < cards.length; i++){
        var c = cards[i];
        if (c.getAttribute('data-beat-checked')) continue;
        var nameEl = c.querySelector('.dlg-name');
        var textEl = c.querySelector('.dlg-text');
        var bodyEl = c.querySelector('.dlg-body');
        if (!textEl || !bodyEl) continue;
        // 展開/入力バッジカード（📖 等）は対象外
        if (nameEl && /📖|⚔|💭|🎭|✨|展開/.test(nameEl.textContent || '')){
          c.setAttribute('data-beat-checked', '1'); continue;
        }
        if (c.querySelector('.dlg-beat')){ c.setAttribute('data-beat-checked', '1'); continue; }
        var nm = '';
        if (nameEl){
          var fc = nameEl.firstChild;
          if (fc && fc.nodeType === 3) nm = (fc.textContent || '').trim();
          if (!nm) nm = (nameEl.textContent || '').trim().split(/\s|📖|⚔|💭|🎭|✨/)[0];
        }
        if (nm === '???') nm = '';
        var tx = (textEl.textContent || '').trim();
        c.setAttribute('data-beat-checked', '1');
        if (!tx) continue;
        /* ★LP1c（kill v292DfixLP1cOff）: 元のターンが分かるカードは、そのターンの本文だけから添え書きを探す（別のターンの同じ台詞の動作を付けない）。
           見つからなければ添え書きなし。元のターンが分からないカードは今までどおり。 */
        var _ti = c.getAttribute('data-t66'), _segs = lp1cOn() && _ti != null && /^\d+$/.test(_ti) && allNarr.indexOf('\u0001') >= 0 ? (_p4 ? (_segsAll || (_segsAll = allNarr.split('\u0001'))) : allNarr.split('\u0001')) : null;
        var beat;
        if (_segs){
          var _seg = _segs[parseInt(_ti, 10) + 1] || '', _nthT = 0;
          if (_p4){ _pfAdvance(i); var _mt = _pfByT.get(_ti); _nthT = (_mt && _mt.get(tx)) || 0; }
          else for (var _q = 0; _q < i; _q++){ if (cards[_q].getAttribute('data-t66') !== _ti) continue; var _t2 = cards[_q].querySelector('.dlg-text'); if (_t2 && (_t2.textContent || '').trim() === tx) _nthT++; }
          beat = _seg ? findBeat(_seg, nm, tx, _nthT) : '';
        } else if (lp1cOn() && _ti == null && (_p4 ? f66pTwice(allNarr, tx) : allNarr.split(tx).length > 2)) {
          beat = '';   /* ★LP1c r2（GPT 裁定）: 元のターンが分からず、同じ台詞が本文に 2 回以上ある → 別のターンの動作を付けるより、添え書きなし */
        } else {
        var _nth = 0; if (!sp1Off()){ if (_p4){ _pfAdvance(i); _nth = _pfByX.get(tx) || 0; } else for (var _p = 0; _p < i; _p++){ var _t = cards[_p].querySelector('.dlg-text'); if (_t && (_t.textContent || '').trim() === tx) _nth++; } }   // SP1-A: 同文カードの序数
        beat = findBeat(allNarr, nm, tx, _nth);
        }
        /* ★CAPDUP1（2026-12-06・kill v292DfixCAPDUP1Off='1'）: すぐ前のカード（同じターン）と同じ添え書きは、2 枚目には付けない。
           2 つの台詞の間にある 1 文を、前の台詞は「後ろの文」として、次の台詞は「前の文」として、両方が拾っていた。 */
        if (beat && i > 0 && !capdup1Off()){
          var _pc = cards[i - 1], _pb = _pc.querySelector('.dlg-beat');
          var _ct66 = c.getAttribute('data-t66');
          if (_pb && (_pb.textContent || '') === beat && _ct66 != null && _ct66 !== '' && _pc.getAttribute('data-t66') === _ct66) beat = '';   /* 同じターンと分かる 2 枚だけ（GPT #CAP3-1）。元のターンが分からないカードには掛けない */
        }
        if (beat){
          var bd = document.createElement('div');
          bd.className = 'dlg-beat';
          /* ★PUNCTVIEW1（既定 OFF）: 有効なときだけ、添え書きの刻みの読点を隠す包みを作る（textContent は beat と同じ）。無効・失敗時は今までどおり */
          var _pv1 = null; try { _pv1 = window.__v292DfixPUNCTVIEW1; } catch(_e){}
          if (!(_pv1 && typeof _pv1.fillBeat === 'function' && _pv1.fillBeat(bd, beat, c.getAttribute('data-t66')) === true)) bd.textContent = beat;
          bodyEl.appendChild(bd);
        }
      }
    } catch(e){
      try { console.warn(TAG, 'enhanceBeats err:', e && e.message); } catch(_){}
    }
  }

  // turn から全 dialogue を抽出 (preprocess → dl.extractDialogues = fix65-wrapped)
  // ---------- v292Dfix97: post-quote speaker attribution ----------
  // Resolve "???" speakers when the name follows the quote, e.g.
  //   「ひ——っ……！？」と、フィーネの喉が裂けるような短い悲鳴が割って入った。
  // The base extractor only catches names BEFORE the quote / <say who>, so a
  // post-positioned attribution leaves speaker="" → shown as "???". Here we read
  // the prose right after the quote and, if it is a quotative「と …<cast name>…
  // <speech/voice word>」construction, assign that cast member. Only CURRENT cast
  // names are candidates and a speech word is required, so a listener/bystander
  // mentioned after the line is not mis-attributed.
  function castNameList(){
    var out = [];
    try {
      var st = getState();
      if (st && st.cast){
        if (st.cast.hero && st.cast.hero.name) out.push(String(st.cast.hero.name).trim());
        if (Array.isArray(st.cast.npcs)) st.cast.npcs.forEach(function(n){ if (n && n.name) out.push(String(n.name).trim()); });
      }
    } catch(e){}
    // longest first so e.g. "アカネ" wins over a substring
    return out.filter(Boolean).sort(function(a,b){ return b.length - a.length; });
  }
  var SPEECH_WORD_RX = /(悲鳴|絶叫|叫|声|呻|うめ|呟|つぶや|囁|ささや|喚|わめ|喘|あえ|啜|嗚咽|呼|言|吐|漏らし|上げ|応じ|返し|続け|呟き)/;
  function resolvePostQuoteSpeaker(narr, text, names){
    if (!narr || !text || !names || !names.length) return '';
    const direct='「'+text+'」'
    let idx=narr.indexOf(direct), needle=direct
    if(idx<0){needle=text;idx=narr.indexOf(needle)}
    // A trailing name belongs to that occurrence alone. Do not reassign another identical quote.
    if(idx<0||narr.indexOf(needle,idx+1)>=0)return ''
    idx+=needle.length
    var tail = narr.slice(idx, idx + 60);
    // v292Dfix206: 「…っ！」\nミリアの金切り声が、… のような【改行を挟む後置話者】に対応。
    //   先頭の空白/改行/孤立閉じ括弧をスキップしてから文末判定する（実例: カエデに誤割当された悲鳴）。
    tail = tail.replace(/^[\s\u3000」』]+/, '');
    var stop = tail.search(/[「。\n]/);
    if (stop >= 0) tail = tail.slice(0, stop);
    // v292Dfix206: 引用助詞「と」が無い後置型「Xの金切り声が／Xの悲鳴が」: 名前が文頭で
    //   直後に「の＋声系名詞」が続く時だけ採用（誤爆防止に文頭限定・6字以内）。
    for (var j = 0; j < names.length; j++){
      var nmj = names[j];
      if (tail.indexOf(nmj) === 0){
        var esc = nmj.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp('^' + esc + 'の[^。「」]{0,6}(声|悲鳴|金切|叫|呟|囁|うめ|絶叫|嗚咽)').test(tail)) return nmj;
      }
    }
    if (!/^\s*[とっ、]*と/.test(tail)) return '';   // require quotative と right after the quote
    if (!SPEECH_WORD_RX.test(tail)) return '';        // require a speech/voice word
    for (var i = 0; i < names.length; i++){ if (tail.indexOf(names[i]) >= 0) return names[i]; }
    return '';
  }

  // ---------- v292Dfix98: non-cast (entity) speaker, from the name the prose gives ----------
  // Generalises fix97 to NON-cast speakers WITHOUT a fixed keyword list: use whatever
  // name the narrative attributes the line to (妖怪/モンスター/怪異/独自名…). Only OVERRIDES
  // the base extractor's (proximity) guess; never touches a clearly-cast line.
  //   A) 「…」と <X>(は|が) …<speech verb>   where X is not a cast member → label X
  //   B) 「…」と …(息遣い/噛む音/呼吸…) with no name → preceding sentence's non-cast subject
  var DFX98_SPEECH = /(言|叫|呟|呻|囁|唸|怒鳴|喚|吠|咆|嘶|喉|告げ|呼ん|笑|吐き捨|吐き出|応じ|返し|続け|問|答|きゃ|悲鳴|絶叫|うめ|喘|怒号|わめ|吼)/;
  var DFX98_SOUND  = /(息遣い|吐息|鼻息|寝息|呼吸|噛む音|咀嚼|啜|立てる音|立てた音|物音|呼気)/;
  function resolveNonCastSpeaker(narr, text, names){
    if (!narr || !text || !names || !names.length) return '';
    function isCastName(x){ for (var i = 0; i < names.length; i++){ if (x === names[i] || x.indexOf(names[i]) >= 0 || names[i].indexOf(x) >= 0) return true; } return false; }
    var qi = narr.indexOf('「' + text + '」'), qOpen, after;
    if (qi >= 0){ qOpen = qi; after = qi + text.length + 2; }
    else { var ti = narr.indexOf(text); if (ti < 0) return ''; qOpen = ti; after = ti + text.length; }
    var pre = narr.slice(Math.max(0, qOpen - 8), qOpen);
    for (var p = 0; p < names.length; p++){ if (pre.indexOf(names[p]) >= 0) return ''; } // cast pre-name → keep
    var tail = narr.slice(after, after + 50);
    var ts = tail.search(/[「。\n]/); if (ts >= 0) tail = tail.slice(0, ts);
    for (var c = 0; c < names.length; c++){ if (tail.indexOf(names[c]) >= 0) return ''; } // cast in tail → keep
    // A) と<X>(は|が)…<speech verb>, X not cast
    if (/^\s*[、っ]*と/.test(tail) && DFX98_SPEECH.test(tail)){
      var mA = tail.match(/^[、\s]*と[、\s]*([^、。\s「」はがをにへとのも]{1,12})(?:は|が)/);
      if (mA && !isCastName(mA[1]) && mA[1].length >= 2) return mA[1];
    }
    // B) sound attribution with no name → preceding sentence's non-cast subject
    if (DFX98_SOUND.test(tail)){
      var before = narr.slice(0, qOpen);
      var segs = before.split(/[。\n]/), prev = '';
      for (var s = segs.length - 1; s >= 0; s--){ if (segs[s].trim()){ prev = segs[s].trim(); break; } }
      var mB = prev.match(/([^、。\s「」はがをにへとのも]{2,12})(?:は|が)/);
      if (mB && !isCastName(mB[1])) return mB[1];
    }
    return '';
  }

  // ---------- v292Dfix100: pre-positioned speaker (name BEFORE the quote) ----------
  // fix97 = name AFTER quote (「…」と◯◯が); fix98 = と<X>が / sound attribution.
  // This covers the remaining ??? form: "◯◯は…(発話動詞)。 「…」" where the speaker is
  // the subject of the sentence right before the quote (e.g. 怪異は…独り言を漏らしている。
  // 「…お前も…」). FILLS empty speakers only — never overrides an existing attribution —
  // so it can only improve ??? cards. Works for cast and non-cast; non-cast names then
  // get an auto avatar via fix99.
  var DFX100_SPEECH = /(言|叫|呟|つぶや|囁|ささや|漏らし|唸|呻|うめ|告げ|呼び|口にし|吐き|紡|嘯|独り言|ぼやい|わめ|怒鳴|発し)/;
  function resolvePreSpeaker(narr, text){
    if (!narr || !text) return '';
    var qi = narr.indexOf('「' + text + '」');
    if (qi < 0){ qi = narr.indexOf(text); if (qi < 0) return ''; }
    var win = narr.slice(0, qi).slice(-160);
    var segs = win.split(/[。\n]/).filter(function(s){ return s.trim(); });
    if (!segs.length) return '';
    var lastSent = segs[segs.length - 1];
    if (!DFX100_SPEECH.test(lastSent)) return '';   // preceding sentence must be an utterance
    var m = lastSent.match(/([^、。\s「」はがをにへとのもだでも！？!?]{2,16})(?:は|が)/);
    if (!m) return '';
    var subj = m[1];
    var parts = subj.split(/(?:から|まで|より|へ|で|に|を|と|の|も)/);
    subj = parts[parts.length - 1];
    subj = subj.replace(/^(?:その|この|あの|新たな|新しい|例の|件の|赤黒い|青白い|小さな|大きな|黒い|白い|赤い|不気味な|巨大な)/, '').trim();
    if (subj.length < 2) return '';
    return subj;
  }

  // ---------- v292Dfix101: right-panel (展開の描写) escape-leak sanitizer ----------
  // The right narrative panel splits on real newlines into <p> and converts real
  // <say> tags. When the model emits ESCAPED output (literal \n, \" and an escaped
  // <say who=\"X\"> tag), the renderer can't process it → the raw "\n" and the tag
  // show as visible text. preprocessNarrative fixes the LEFT log; this cleans the
  // already-rendered RIGHT panel. Operates only on <p>/<span> (never buttons), and
  // is idempotent (after cleaning there are no artifacts left to match).
  function sanitizeNarrHtml(html){
    if (!html) return html;
    if (!/\\n|\\t|\\r|\\"|&lt;\/?say|<\/?say/i.test(html) && html.indexOf('\\') < 0) return html;
    var out = html;
    out = out.replace(/&lt;\/?say[^&]*?&gt;/gi, '');   // entity-escaped <say ...> / </say>
    out = out.replace(/<\/?say[^>]*>/gi, '');           // raw <say ...> / </say>
    out = out.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    out = out.replace(/\\r\\n/g, '<br>').replace(/\\r/g, '<br>').replace(/\\n/g, '<br>').replace(/\\t/g, ' ');
    return out;
  }
  function sanitizeRightPanel(){
    try {
      var story = document.getElementById('story');
      if (!story) return;
      var nodes = story.querySelectorAll('.narr-block p, .narr-block span, .narr-block .dial');
      for (var i = 0; i < nodes.length; i++){
        var el = nodes[i];
        if (el.querySelector && el.querySelector('button')) continue;  // never touch button hosts
        var h = el.innerHTML;
        var cleaned = sanitizeNarrHtml(h);
        if (cleaned !== h) el.innerHTML = cleaned;
      }
      // v292Dfix113b: remove a leaked 【…ルール監査】 self-audit block from the
      // right panel. It renders as trailing <p> children ("【重要ルール監査】" then
      // "・…" bullets) before the ✎編集 button. Within EACH narr-block, drop the
      // marker <p> and the following audit <p>s, but keep buttons and the prose.
      var blocks = story.querySelectorAll('.narr-block');
      for (var b = 0; b < blocks.length; b++){
        var kids = blocks[b].children;
        var hit = -1;
        for (var c = 0; c < kids.length; c++){
          var _kt = kids[c].textContent || '';
          // v292Dfix124b: also catch the PLAIN-TEXT self-audit header (no 【】), e.g. a
          // <p> starting with "フィードバック：…". Removes it + the following bullet <p>s.
          if (/【[^】\n]{0,30}(?:物語の進行|物語の推進|物語の展開|キャラの反応|反応=|セリフ|反復|ルール監査|出力の鉄則|登場キャラ|内部指示|最重要|掛け合い|テンポ|描写・没入|継承|現在のキャラ状態|前ターンを忘れない|目指す描写の例|例1|例2|例3|例4|これまでの物語|登場人物・場所・物|物語の重要事象|物語の現在地|現在地まとめ|内部メモ|あらすじ)[^】\n]{0,30}】/.test(_kt)
              || /^[\s　]*(?:フィードバック|評価|総評|講評|自己点検|自己評価|チェック(?:項目|リスト)?|補足説明|内部メモ|ルール(?:確認|準拠|チェック))[\s　]*[：:]/.test(_kt)
              // v292Dfix141: "--- 内部メモ：xxx ---" delimiter-style leak
              || /^\s*-{2,}\s*内部メモ/.test(_kt)){ hit = c; break; }
        }
        if (hit < 0) continue;
        for (var d = kids.length - 1; d >= hit; d--){
          var k = kids[d];
          if (k.tagName === 'BUTTON') continue;
          if (k.querySelector && k.querySelector('button')) continue;
          if (k.parentNode) k.parentNode.removeChild(k);
        }
      }
    } catch(e){}
  }

  // ---------- v292Dfix104: second-pass LLM dialogue extraction (Option B) ----------
  // The prose heuristics (fix97/98/100) can't catch every Japanese form (天狗 / 「空気」
  // mis-attribution / observer exclamations…). Instead, after a turn's narrative exists,
  // ask a cheap UNCENSORED model (Hermes 4 70B) to list {speaker,text} for that ONE turn,
  // and build the log from it. Falls back to the heuristics if extraction is missing or
  // fails — so nothing breaks. 展開 stays fully free (the MAIN call is untouched).
  // Key is read from chr6.cfg.orKey at call time and never logged. Uses XHR to bypass the
  // fix84 fetch-wrapper so temperature stays 0 (deterministic extraction).
  // v292Dfix104b: use the SAME model as the main call (cfg.orModel = Hermes 4 405B).
  // Validation showed 70B mis-attributes hard cases (天狗→フィーネ) while 405B gets them
  // right (天狗) and honestly returns ??? only when truly ambiguous. Extraction input is
  // one small turn, so 405B here is still cheap (~0.2 yen/turn).
  /* v292Dm3: 退役 ID literal（hermes-4-405b）を廃し、model routing を __CHR_MODEL_REGISTRY へ集約する。
     resolve('') は primary を返すので保存値が無くても退役 ID は載らない。legacy 保存値は effective mapping される。
     registry 不在時は従来どおり保存値そのまま（fail-open）。 */
  function bModel(){
    var _v = '';
    try { var _ask = activeStoreKey(); var c = JSON.parse((_ask ? localStorage.getItem(_ask) : null) || '{}').cfg || {}; _v = c.orModel || ''; } catch(e){ _v = ''; }
    try { var R = window.__CHR_MODEL_REGISTRY; if (R && R.resolve) return R.resolve(_v); } catch(e){}
    return _v;
  }
  var B_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';
  var B_CACHE_KEY = 'chr6_v292Dfix104_dlg';
  var B_OFF_KEY   = 'chr6_v292Dfix104_off';
  var B_CACHE = (function(){ try { return JSON.parse(localStorage.getItem(B_CACHE_KEY) || '{}') || {}; } catch(e){ return {}; } })();
  var B_PENDING = Object.create(null);
  var B_FAILS   = Object.create(null);
  var B_QUEUE   = [];
  var B_BUSY    = false;
  var B_DIRTY   = false;
  var B_MAX_FAILS = 3;
  function bSaveCache(){ try { localStorage.setItem(B_CACHE_KEY, JSON.stringify(B_CACHE)); } catch(e){} }
  function bGet(preNarr){ var v = B_CACHE[ncHash(preNarr)]; return (v && v.length) ? v : null; }
  function bHasQuote(s){ return /[「『][^」』]/.test(s || ''); }
  function bEnabled(){
    try {
      if (localStorage.getItem(B_OFF_KEY)) return false;
      var _ask = activeStoreKey();
      var c = (JSON.parse((_ask ? localStorage.getItem(_ask) : null) || '{}').cfg) || {};
      return c.provider === 'openrouter' && !!c.orKey;
    } catch(e){ return false; }
  }
  function bBuildPrompt(narr, names){
    return 'You extract spoken dialogue from one scene of a Japanese story.\n'
      + 'Known characters: ' + (names && names.length ? names.join(', ') : '(none listed)') + '.\n'
      + 'List EVERY line a character SPEAKS ALOUD, in the order it appears, with the speaker.\n'
      + 'Rules:\n'
      + '- Copy each line EXACTLY as written (verbatim; do NOT paraphrase, translate, or trim).\n'
      + '- speaker = whoever the prose attributes the line to. For non-cast beings, use the name the prose uses (e.g. 怪異, 天狗, 人形).\n'
      + '- Do NOT include sound effects, onomatopoeia, or narration — only real spoken words.\n'
      + '- If a line\'s speaker is genuinely unknown, use "???".\n'
      + '- Output ONLY a JSON array, nothing else: [{"speaker":"name","text":"line"}]\n'
      + 'Scene:\n' + narr;
  }
  function bParse(text){
    if (!text) return null;
    var s = String(text), i = s.indexOf('['), j = s.lastIndexOf(']');
    if (i < 0 || j < 0 || j < i) return null;
    try {
      var arr = JSON.parse(s.slice(i, j + 1));
      if (!Array.isArray(arr)) return null;
      var out = [];
      for (var k = 0; k < arr.length; k++){
        var o = arr[k];
        if (o && o.text != null && String(o.text).trim()){
          out.push({ speaker: String(o.speaker || '').trim(), text: String(o.text).trim() });
        }
      }
      return out;
    } catch(e){ return null; }
  }
  function bCall(narr, names, cb){
    var key = '';
    try { var _ask = activeStoreKey(); var c = JSON.parse((_ask ? localStorage.getItem(_ask) : null) || '{}'); key = (c.cfg && c.cfg.orKey) || ''; } catch(e){}
    if (!key){ cb(null); return; }
    var body;
    try {
      var _m = bModel();
      var _b = { model: _m, temperature: 0, max_tokens: 900,
        messages: [{ role: 'user', content: bBuildPrompt(narr, names) }] };
      /* ■RP-1 REQUEST_POLICY_COVERAGE（GPT 裁定 2026-09-29）: 主経路と同じ model-specific request policy を適用。
         未適用だと DS V4.1 Flash の推論が max_tokens 900 を使い切り content=null → 背景で空振りを繰り返す。
         registry 不在なら従来 body（fail-open）。kill: v292Drp1Off='1'。 */
      if (localStorage.getItem('v292Drp1Off') !== '1') {
        try { var _R = window.__CHR_MODEL_REGISTRY; if (_R && _R.applyRequestPolicy) _R.applyRequestPolicy(_b, _m); } catch(e){}
      }
      body = JSON.stringify(_b);
    } catch(e){ cb(null); return; }
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('POST', B_ENDPOINT, true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.setRequestHeader('Authorization', 'Bearer ' + key);
      xhr.timeout = 30000;
      xhr.onload = function(){
        if (xhr.status >= 200 && xhr.status < 300){
          try {
            var j = JSON.parse(xhr.responseText);
            var content = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
            cb(bParse(content));
          } catch(e){ cb(null); }
        } else { cb(null); }
      };
      xhr.onerror = function(){ cb(null); };
      xhr.ontimeout = function(){ cb(null); };
      xhr.send(body);
    } catch(e){ cb(null); }
  }
  function bFullRebuild(){
    try {
      var s = document.getElementById('dialogue-stream');
      if (s) s.innerHTML = '';
      var ns = window.__v292Dfix66;
      if (ns && ns.repair) ns.repair();
    } catch(e){}
  }
  function bProcess(){
    if (B_BUSY || !B_QUEUE.length) return;
    var item = B_QUEUE.shift();
    if (B_CACHE[item.hash] || B_PENDING[item.hash]){ bProcess(); return; }
    B_PENDING[item.hash] = true; B_BUSY = true;
    bCall(item.narr, item.names, function(arr){
      delete B_PENDING[item.hash]; B_BUSY = false;
      if (arr && arr.length){ B_CACHE[item.hash] = arr; bSaveCache(); B_DIRTY = true; }
      else { B_FAILS[item.hash] = (B_FAILS[item.hash] || 0) + 1; }
      if (B_QUEUE.length){ setTimeout(bProcess, 300); }
      else if (B_DIRTY){ B_DIRTY = false; try { bFullRebuild(); } catch(e){} }
    });
  }
  var RP1B = { scans: 0, queuedTotal: 0, malformedSeen: 0, last: null };   // ★RP-1b diagnostics（読み取り専用で公開）
  function bSchedule(turns, names){
    if (!turns || !turns.length){
      if (Object.keys(B_CACHE).length){ B_CACHE = {}; bSaveCache(); }  // story reset → clean
      return;
    }
    if (!bEnabled()) return;
    /* ★RP-1b: 背景backfill(LLM)の対象判定を「modern authoritative field(_convSays)の存在/validity」で行う。
         - _convSays が配列(空配列[]を含む) → modern turn。会話ログは _convSays が正本なので backfill しない。
         - _convSays が存在しない            → legacy turn。従来どおり backfill 対象。
         - _convSays が存在するが配列でない  → malformed。LLMで補完しない。diagnosticを残して skip。
         length では判定しない。kill: localStorage v292Drp1bOff='1' → 従来動作(全turn対象)。 */
    var rp1bOn = true; try { rp1bOn = localStorage.getItem('v292Drp1bOff') !== '1'; } catch(e){}
    var scan = { on: rp1bOn, turns: turns.length, modern: 0, empty: 0, malformed: 0, legacy: 0, queued: 0, malformedIdx: [] };
    for (var i = 0; i < turns.length; i++){
      var t = turns[i]; if (!t || !t.narrative) continue;
      if (rp1bOn && Object.prototype.hasOwnProperty.call(t, '_convSays')){
        if (Array.isArray(t._convSays)){ if (t._convSays.length) scan.modern++; else scan.empty++; }
        else { scan.malformed++; if (scan.malformedIdx.length < 20) scan.malformedIdx.push(i); RP1B.malformedSeen++; }
        continue;
      }
      scan.legacy++;
      var pre = preprocessNarrative(t.narrative);
      if (!bHasQuote(pre)) continue;
      var h = ncHash(pre);
      if (B_CACHE[h] || B_PENDING[h] || (B_FAILS[h] || 0) >= B_MAX_FAILS) continue;
      B_QUEUE.push({ hash: h, narr: pre, names: names }); scan.queued++;
    }
    RP1B.scans++; RP1B.last = scan; RP1B.queuedTotal += scan.queued;
    bProcess();
  }

  // v292Dfix125: heuristic-path quality (used when the LLM extraction isn't cached).
  // (a) a quote that's an onomatopoeia/sound ("カサッ" + という音/物音/声) is NOT speech.

  // Sound filters share the same decision during creation, repair and delayed cleanup.
  function soundCard(pre,text,index,turns,at,ci){
    return isOnomatopoeiaQuote(pre,text,index) && unverifiedCard(text,turns,at,ci);
  }
  function stateCard(text,turns,at,ci){
    return looksStateDescriptionCard(text) && unverifiedCard(text,turns,at,ci,true);
  }
  function unverifiedCard(text,turns,at,ci,state){
    try{
      if(typeof at==='object'){
        ci=at.getAttribute('data-ci');at=at.getAttribute('data-t66');
      }
      const t=turns[at], c=t?._convSays?.[ci];
      if(!c||c.say!==text||c._rv)return true;
      if(window.__v292DfixSFL1?.protects(t,+ci,'fix66'))return false;
      if(isOnomatopoeiaQuote('',text)||!strongTag922(t,+ci))return true;
      const p=window.__v292Dfix606, es=p.evidenceSource(t), tm=p.turnMapping(t,es);
      const m=t._convSayMeta[ci], tag=tm.tags[m.tagOrdinal];
      if(!tm.ok||es.field!=='plan'||tag?.text!==text||tag.who!==c.who||
         es.text.indexOf('>',tag.at)+1!==m.charOffset||p.paraIndexOf(es.parts,tag.at)!==m.paragraphIndex)return true;
      const marked=es.parts[m.paragraphIndex].replace(/<say\b[^>]*>([^<\n]*)<\/say>/g,'「$1」');
      const raw=p.textOf(t.narrative), key='「'+text+'」';
      if(state)return c.who==='???'||marked!==key||raw.split(key).length!==2||raw.split('\n')[m.paragraphIndex]!==key;
      return !marked.includes(key)||raw.split(key).length!==2||!raw.split('\n').includes(marked);
    }catch{return true}
  }
  function isOnomatopoeiaQuote(pre, text, qi){   // qi: ★F66P の表（pre と同じ本文から作ったもの・無ければ従来の indexOf）
    if (!text) return false;
    try {
      var i = qi ? qi(text) : pre.indexOf('「' + text + '」');
      if (i >= 0){
        var after = pre.slice(i + text.length + 2, i + text.length + 16);
        if (/^という[^。]{0,8}(?:音|物音|声|響き|轟き|悲鳴|うなり|軋み)/.test(after)) return true;
      }
    } catch(e){}
    var t = String(text).replace(/[…⋯。、！!？?\s　]/g, '');
    if (t.length <= 6 && /^[ァ-ヶ゛゜ー]+$/.test(t) && /[ッーッ]/.test(text)) return true;  // 短い純カタカナ擬音
    return false;
  }
  // (b) when a quote got attributed to the only cast member but the clause AFTER it names a
  // NON-cast entity with a speech verb ("「ここにおいで」 …骸骨は静かに告げる" → 骸骨, not ミリア),
  // re-attribute to that entity. Only overrides to a NON-cast name → safe for cast-cast cases.
  function postQuoteNonCastSpeaker(pre, text, names){
    try {
      var i = pre.indexOf('「' + text + '」');
      if (i < 0) return '';
      var after = pre.slice(i + text.length + 2, i + text.length + 2 + 60);
      after = after.split('「')[0];  // stay within this attribution clause
      var m = after.match(/([一-龯ァ-ヶ][^\s、。「」（）]{0,6})(?:は|が)[^。「」]{0,14}(?:告げ|言っ|言う|呟|囁|叫|応え|返し|呻|嗤|笑っ|尋ね|問う|怒鳴|名乗|ささや|つぶや|声を)/);
      if (!m) return '';
      var ent = m[1].replace(/^(?:その|この|あの|新たな|新しい|例の|件の|低い|高い|青白い|赤黒い|不気味な|小さな|大きな|黒い|白い|一つの|一体の)/, '').trim();
      if (ent.length < 2) return '';
      if (names && names.indexOf(ent) >= 0) return '';   // a cast name → leave to other resolvers
      return ent;
    } catch(e){}
    return '';
  }
  // v292Dfix126: collect texts the model explicitly tagged as ANONYMOUS speakers
  // (<say who="？"> / <say who="?"> / <say who="???">). The model uses ？ deliberately
  // to mark a mysterious/unknown voice; downstream resolvers (resolveNonCastSpeaker /
  // postQuoteNonCastSpeaker / fix65 proximity guess) sometimes overwrite it with the
  // nearest cast member (e.g. ミリア). This helper builds a set so we can restore the
  // intentional anonymity AFTER resolvers run.
  function anonymousTexts(narr){
    var map = Object.create(null);
    if (!narr) return map;
    try {
      var re = /<say\s+who="(\?|？|\?{2,}|？{2,})"\s*>([\s\S]*?)<\/say>/g, m;
      while ((m = re.exec(narr)) !== null){
        var t = (m[2] || '').trim();
        if (t) map[t] = true;
      }
    } catch(e){}
    return map;
  }
  function isAnonSpeakerLabel(s){
    if (!s) return false;
    var t = String(s).trim();
    return t === '？' || t === '?' || t === '???' || t === '？？？' || /^[?？]+$/.test(t);
  }
  // v292Dfix125b: is `text` an actual spoken line (inside 「」/『』) in the narrative?
  // Used to drop STORY/DO scene-direction echo cards (narration, not in quotes) while
  // keeping real spoken lines (SAY / character dialogue, which the prose puts in 「」).
  function quotedInNarr(narr, text){
    if (!narr || !text) return false;
    if (narr.indexOf('「' + text + '」') >= 0 || narr.indexOf('『' + text + '』') >= 0) return true;
    try { var re = /[「『]([^「」『』]{1,120})[」』]/g, m; while ((m = re.exec(narr)) !== null){ if (m[1].indexOf(text) >= 0 || text.indexOf(m[1]) >= 0) return true; } } catch(e){}
    return false;
  }
  function extractFromTurn(turn){
    var narr = turn && turn.narrative;
    if (!narr) return [];
    var preprocessed = preprocessNarrative(narr);
    // v292Dfix126: per-turn map of texts the model tagged as anonymous (<say who="？">)
    var _anonMap = anonymousTexts(narr);
    // v292Dfix129: estimate dialogue count from the preprocessed narrative — number of
    // 「...」 quotes (excluding obvious onomatopoeia/citation). Used to decide whether the
    // bGet cache is COMPLETE enough to trust, or if we should fall through to heuristic
    // extraction. Without this, an under-extracted cached entry (LLM only returned 1 of N
    // lines) would silently drop the missing dialogues forever, even after repair() runs.
    var _quoteEstimate = 0;
    try {
      var qre = /「([^「」\n]{1,120})」/g, qm;
      while ((qm = qre.exec(preprocessed)) !== null){
        var qt = qm[1];
        if (!isOnomatopoeiaQuote(preprocessed, qt) && !isNonSpeechQuote(preprocessed, qt)) _quoteEstimate++;
      }
    } catch(_){}
    // v292Dfix104: prefer the LLM extraction for this turn if we have it.
    // v292Dfix129: only when it covers at least the expected number of lines — otherwise
    // fall through to heuristic and merge bGet's speaker labels onto what heuristic finds.
    var bres = bGet(preprocessed);
    var _bresUseFull = !!(bres && bres.length >= _quoteEstimate);
    if (_bresUseFull){
      var bout = [], bseen = Object.create(null);
      for (var bi = 0; bi < bres.length; bi++){
        var be = bres[bi];
        if (!be || !be.text) continue;
        // v292Dfix126b: also enforce anonymity restoration in the LLM-extraction path.
        // bGet's prompt allows "???" for unknown speakers; cached extractions may also
        // attribute mystery lines to a nearby cast. Pin to '？' if the model tagged it.
        var beSp = be.speaker;
        try { if (_anonMap[String(be.text).trim()]) beSp = '？'; } catch(e){}
        var bk = dialogueKey(beSp, be.text);
        if (bseen[bk]) continue; bseen[bk] = true;
        bout.push({ speaker: beSp, text: be.text });
      }
      bout.sort(function(a, b){
        var ia = preprocessed.indexOf(a.text); if (ia === -1) ia = Number.MAX_SAFE_INTEGER;
        var ib = preprocessed.indexOf(b.text); if (ib === -1) ib = Number.MAX_SAFE_INTEGER;
        return ia - ib;
      });
      return bout;
    }
    // v292Dfix129: build a text→speaker map from the (incomplete) bGet cache so we can
    // still benefit from its speaker resolution for any line that's in both. Heuristic
    // path picks up the missing ones; if a line is in bMap, prefer that speaker.
    var _bMap = Object.create(null);
    try { if (bres) for (var _bi = 0; _bi < bres.length; _bi++){ var _be = bres[_bi]; if (_be && _be.text) _bMap[String(_be.text).trim()] = _be.speaker || ''; } } catch(_){}
    var out = [];
    var seen = Object.create(null);
    var _names = castNameList();
    try {
      var dl = window.__v292 && window.__v292.dialogueLayout;
      if (dl && typeof dl.extractDialogues === 'function'){
        var ds = dl.extractDialogues(preprocessed, turn) || [];
        for (var i = 0; i < ds.length; i++){
          var d = ds[i];
          if (!d || !d.text) continue;
          // v292Dfix89: skip non-speech quotes (citation/concept, not dialogue)
          if (isNonSpeechQuote(preprocessed, String(d.text))) continue;
          // v292Dfix125: skip onomatopoeia/sound quotes ("カサッ"→という鈍い音)
          if (isOnomatopoeiaQuote(preprocessed, String(d.text))) continue;
          // v292Dfix166: 状態描写(地の文)がセリフ化されたものはカードを作らない（＝会話ログに出さない）。
          //   抽出段階で弾くのでDOM除去が不要＝fix128 regression detectorと衝突せずスクロールも安定。
          if (looksStateDescriptionCard(String(d.text))) continue;
          // v292Dfix97: resolve post-positioned speaker (「…」と、◯◯の悲鳴…)
          if (!d.speaker){
            var rs = resolvePostQuoteSpeaker(preprocessed, String(d.text), _names);
            if (rs) d.speaker = rs;
          }
          // v292Dfix98: a non-cast entity named by the prose (妖怪/モンスター/怪異/独自名)
          // overrides a wrong proximity-guessed cast speaker (e.g. しゃ…… → 人形, not フィーネ).
          var nc = resolveNonCastSpeaker(preprocessed, String(d.text), _names);
          if (nc) d.speaker = nc;
          // v292Dfix100: pre-positioned speaker (◯◯は…発話動詞。「…」) — fill ??? only.
          if (!d.speaker){
            var pc = resolvePreSpeaker(preprocessed, String(d.text));
            if (pc) d.speaker = pc;
          }
          // v292Dfix125: a non-cast entity named right after the quote ("…骸骨は告げる")
          // overrides a wrong only-cast proximity guess.
          var pqo = postQuoteNonCastSpeaker(preprocessed, String(d.text), _names);
          if (pqo && pqo !== d.speaker) d.speaker = pqo;
          // v292Dfix126: if the model explicitly tagged this line as anonymous
          // (<say who="？">), restore '？' even if resolvers overwrote it to a cast name.
          try { if (_anonMap[String(d.text).trim()]) d.speaker = '？'; } catch(e){}
          // v292Dfix129: if bGet's incomplete cache has a speaker for this exact line, prefer it
          // (LLM extraction is generally more accurate than heuristic proximity guessing).
          // Anonymous pin from above wins — don't override '？' with a cached cast name.
          try {
            var _bsp = _bMap[String(d.text).trim()];
            if (_bsp && d.speaker !== '？' && !_anonMap[String(d.text).trim()]) d.speaker = _bsp;
          } catch(e){}
          var k = dialogueKey(d.speaker, d.text);
          if (seen[k]) continue;
          seen[k] = true;
          out.push(d);
        }
      }
    } catch(e){
      try { console.warn(TAG, 'extract err on turn:', e && e.message); } catch(_){}
    }
    // v292Dfix89: stable reading order within the turn (pattern/wrapper order
    // is not text order; sort by first occurrence so the log follows narrative).
    out.sort(function(a,b){
      var ia = preprocessed.indexOf(a.text); if (ia === -1) ia = Number.MAX_SAFE_INTEGER;
      var ib = preprocessed.indexOf(b.text); if (ib === -1) ib = Number.MAX_SAFE_INTEGER;
      return ia - ib;
    });
    return out;
  }

  // SAY echo: hero speaker のみに限定
  // (NPC 発話が偶然 player text と一致した場合の誤除外を防ぐ)
  // v292Dfix130: per おしん preference (2026-05-29), SAY input lines are now KEPT in
  // the conv-log so the player's spoken line and the NPC reply form a natural pair.
  // Disabled by always returning false. Dedup still prevents true duplicates because
  // dialogueKey is (speaker|text)-based — fix64-restore's card and repair()'s card
  // for the same line collapse into one entry.
  function isSayEcho(turn, d, hero){
    return false;
  }

  // v292Dfix113b: the model sometimes appends a "【…ルール監査】" self-audit
  // block (echoing the prompt's rules) to the narrative. The prompt guard
  // reduces but can't 100% stop it. Strip it physically from the stored
  // narrative so it never shows (right panel + conv-log) AND never feeds back
  // into recentHistory (which would reinforce the model repeating it). The
  // marker is highly specific, so false-positives on real prose are negligible.
  // v292Dfix115b: broadened from just 【…ルール監査】 to ALL of our appended
  // rule-block headers (and the model's paraphrases like 【物語の進行】) that can
  // leak into prose. Matches a 【…】 containing a rule keyword + everything after.
  function stripRuleAudit(s){
    if (!s || typeof s !== 'string') return s;
    return s
      .replace(/【[^】\n]{0,30}(?:物語の進行|物語の推進|物語の展開|キャラの反応|反応=|セリフ|反復|ルール監査|出力の鉄則|登場キャラ|内部指示|最重要|掛け合い|テンポ|描写・没入|継承|現在のキャラ状態|前ターンを忘れない|目指す描写の例|例1|例2|例3|例4|これまでの物語|登場人物・場所・物|物語の重要事象|物語の現在地|現在地まとめ|内部メモ|あらすじ)[^】\n]{0,30}】[\s\S]*$/, '')
      // v292Dfix124: also cut a trailing PLAIN-TEXT self-audit block (no 【】), e.g.
      // "フィードバック：…正しく機能している点 ・…（進行ルール準拠）（初対面セリフ禁止規則対応）".
      // Anchored on an audit header at line start + ：/: so real prose isn't touched.
      .replace(/(?:^|\n)[\s　]*[※＊*]?[\s　]*(?:フィードバック|フィードバック評価|評価|総評|講評|自己点検|自己評価|チェック(?:項目|リスト)?|補足説明|内部メモ|ルール(?:確認|準拠|チェック)|未解決事項|懸念事項|判断ポイント|GM(?:メモ|ノート|コメント)|ゲームマスター(?:メモ|ノート)|運営(?:メモ|コメント)|今後の方針|次ターンの方針|編集箇所|削除調整|修正箇所|編集ノート)[\s　]*[：:][\s\S]*$/, '')
      // v292Dfix141: cut a leaked "--- 内部メモ：xxx ---" block (echoed verbatim by the model
      // from the longmem-injection format). Matches both proper closure and unclosed trail.
      .replace(/(?:^|\n)\s*-{2,}\s*内部メモ[\s\S]*$/, '')
      // v292Dfix146: INLINE strip of psychological-label tags (【本能】【こころ】etc.) that
      // the model invents to subdivide internal states. Unlike audit headers, these tags
      // appear in the MIDDLE of sentences, so we just delete the tag itself and keep prose.
      // Whitelist of canonical psychological labels (1-4 chars between 【】); 'real' onomatopoeia
      // like 【ドンッ】【ガタッ】are 1-5 katakana so won't match this character-class.
      .replace(/【(?:本能|こころ|心理|思考|記憶|感覚|反応|内面|内心|感情|心境|心情|状態|意識|無意識|衝動|理性|本心|本音|建前|認識|印象|直感|予感|恐怖|怒り|悲しみ|喜び|嫌悪|驚き|不安|焦燥|絶望)】/g, '')
      .replace(/[\s　]+$/, '');
  }

  // ---------- main: render-hook repair ----------
  function repair(){const scope=window.__v292DfixMEM2?.during;return scope?scope(repairOnce):repairOnce()}
  function repairOnce(){
    try {
      var __p66 = f66pRefresh();   // ★F66P
      if (!__p66) f66pFollowStop();   // kill になったら、設置済みの見張り（⑦）も止める
      // v292Dfix101: clean any escape-leak (\n / <say>) from the right narrative panel
      sanitizeRightPanel();
      var stream = document.getElementById('dialogue-stream');
      if (!stream) return 0;
      var st = getState();
      var turns = st.turns || [];
      if (!turns.length) return 0;
      // v292Dfix113b: scrub any leaked 【…ルール監査】 block from stored turns
      // (clears display + conv-log + future recentHistory in one shot). Idempotent.
      for (var _ti = 0; _ti < turns.length; _ti++){
        if (turns[_ti] && typeof turns[_ti].narrative === 'string'){
          var _cl = stripRuleAudit(turns[_ti].narrative);
          if (_cl !== turns[_ti].narrative) turns[_ti].narrative = _cl;
        }
      }
      // Also scrub the LIVE lexical state (getState() above returns a localStorage
      // copy when window.S is absent, so the real S.turns — which feeds the next
      // turn's recentHistory — would keep the leak and re-trigger it). Strip it at
      // the source and persist, so the model never sees the audit block again.
      try {
        if (typeof S !== 'undefined' && S && S.turns){
          var _liveChanged = false;
          for (var _si = 0; _si < S.turns.length; _si++){
            if (S.turns[_si] && typeof S.turns[_si].narrative === 'string'){
              var _sc = stripRuleAudit(S.turns[_si].narrative);
              if (_sc !== S.turns[_si].narrative){ S.turns[_si].narrative = _sc; _liveChanged = true; }
            }
          }
          if (_liveChanged && typeof S.save === 'function'){ try { (typeof S.saveC==='function'?S.saveC('fix66.repair'):S.save()); } catch(e){} }
        }
      } catch(e){}
      var hero = getHero(st);
      var existing = collectExistingKeys(stream);
      /* ★LP1b（水守町 長期プレイ 2026-12-04・kill v292DfixLP1bOff）: 同じ人が別のターンで同じ短い台詞（「……平気」「……ありがとう」）を言うと、
         最初のターンのカードだけが「既にある」とされ、後のターンのカードが出なかった。同じ台詞のカードは「その台詞が出たターンの数」まで出す
         （同じターンの中の重複は 1 枚のまま。何度呼ばれても数は増えない）。r2（GPT 裁定 2026-12-05）: 直前のターンの長い台詞を再掲とみなす条件は外した
         （本当に同じ台詞を続けて言った回を消さない。再掲は会話データを作る入口の判定に任せる）。 */
      var lp1bOn = false; try { lp1bOn = localStorage.getItem('v292DfixLP1bOff') !== '1'; } catch(eLb){ lp1bOn = false; }
      var lp1bHave = lp1bOn ? countExistingKeys(stream) : null, lp1bOcc = Object.create(null), lp1bTurn = Object.create(null);
      /* ★SAYPART1（水守町 105〜124・2026-12-05・kill v292DfixSAYPART1Off）: SAY の回は、入力した台詞の全文が主人公の 1 枚目のカードになる（fix193）。
         AI が本文でその台詞を 2 つ以上に分けて書くと、分けた分も主人公のカードになり、同じ台詞が 3 枚並んだ（全文＋前半＋後半）。
         その回の主人公のカード（2 枚目以降）のうち、順に並べると 1 枚目（全文）とちょうど同じになる組だけを、カードにしない。
         r2（GPT 裁定 2026-12-05）: 入力から来た重なりだけが対象。全文の一部を 1 回だけ言い直した台詞（組にならない）・人が直したカード（manual／SFL の訂正）・
         由来の記録が無いカードは、そのまま出す（区別できないときは出す側）。表示だけ（保存された会話データ・本文・AI に渡す文は変えない）。ほかの人物の台詞は対象外。 */
      var sayPartOn = false; try { sayPartOn = localStorage.getItem('v292DfixSAYPART1Off') !== '1'; } catch(eSp){ sayPartOn = false; }
      var spNorm = function(x){ return String(x == null ? '' : x).replace(/[\s\u3000。、，．！？!?…‥・「」『』]/g, ''); };
      var spName = function(x){ return String(x == null ? '' : x).replace(/[\s\u3000]/g, ''); };
      var spPlan = function(t, hero){   /* その回で出さないカードの添字の表（無ければ null）。何度呼んでも同じ結果 */
        try {
          if (!t || t.inputType !== 'SAY' || !Array.isArray(t._convSays) || t._convSays.length < 3 || !hero) return null;
          var cs = t._convSays, meta = Array.isArray(t._convSayMeta) && t._convSayMeta.length === cs.length ? t._convSayMeta : null; if (!meta) return null;
          var f = cs[0], full = f ? spNorm(f.say) : ''; if (!f || spName(cleanSpeakerName(String(f.who || ''))) !== spName(hero) || full.length < 2) return null;
          var pos = 0, take = [], sfl = null; try { sfl = window.__v292DfixSFL1; } catch(eS){ sfl = null; }
          for (var q = 1; q < cs.length && pos < full.length; q++){
            var c = cs[q]; if (!c || spName(cleanSpeakerName(String(c.who || ''))) !== spName(hero)) continue;
            var cn = spNorm(c.say); if (!cn || cn.length >= full.length || full.indexOf(cn, pos) !== pos) continue;
            var m = meta[q]; if (!m || m.sourceKind !== 'say-tag') return null;
            if (sfl && typeof sfl.protects === 'function' && sfl.protects(t, q, 'fix66')) return null;
            take.push(q); pos += cn.length;
          }
          if (pos !== full.length || take.length < 2) return null;
          var o = Object.create(null); for (var z = 0; z < take.length; z++) o[take[z]] = 1; return o;
        } catch(eP){ return null; }
      };
      var spSkip = Object.create(null);
      var inner1On = false; try { inner1On = localStorage.getItem('v292DfixINNER1Off') !== '1'; } catch(eIn1){ inner1On = false; }   /* ★INNER1 */
      // v292Dfix89: fix66 runs last, so remove non-speech cards that EARLIER
      // render hooks may have injected (additive repair never removed them).
      // Citations like 「X」という事実 are not dialogue and must not stay in the log.
      try {
        var __allNarr = '', __beatNarr = '', __preArr = __p66 ? [] : null, __qi = null;
        for (var __ti = 0; __ti < turns.length; __ti++){
          if (turns[__ti]){ var __pn = preprocessNarrative(turns[__ti].narrative); __allNarr += '\n' + __pn; __beatNarr += '\n' + '\u0001' + __pn; if (__preArr) __preArr[__ti] = __pn; }   // BEAT1: 添え書き用はターン境目に印
        }
        if (__p66) __qi = f66pQuoteIndex(__allNarr);   // ★F66P ②
        var __innerSet = innerMonologueTexts(rawNarrConcat(turns));   // v292Dfix158
        var __cards = stream.querySelectorAll('.v292-dlg-card');
        for (var __ci = 0; __ci < __cards.length; __ci++){
          var __c = __cards[__ci];
          var __nm = __c.querySelector('.dlg-name');
          var __tx = __c.querySelector('.dlg-text');
          if (!__tx) continue;
          // v292Dfix158: 内心独白カードは会話ログから除外（右の展開には残る）
          if (__innerSet[(__tx.textContent || '').trim()] && __c.parentNode){
            __c.parentNode.removeChild(__c);
            continue;
          }
          // v292Dfix164: 状態描写がセリフ化されたカードを会話ログから除外
          if (stateCard(__tx.textContent || '',turns,__c) && __c.parentNode){
            __c.parentNode.removeChild(__c);
            continue;
          }
          // v292Dfix110: fix a doubled speaker name ("AはA" -> "A") in-place on
          // ANY existing card (incl. ones built by earlier render hooks), so the
          // surviving card after dedup shows the clean name.
          if (__nm){
            var __fcn = __nm.firstChild;
            if (__fcn && __fcn.nodeType === 3){
              var __raw = __fcn.textContent || '';
              var __dd = __raw.replace(/^(\s*)(.+?)(?:は|が|も|と)\2(\s*)$/, '$1$2$3');
              if (__dd !== __raw) __fcn.textContent = __dd;
            }
          }
          // v292Dfix91c: 会話ログは「発言ログ」。STORY(展開)/DO(行動) の入力echoカード
          // (fix56 製) はセリフではないので除去する。SAY(発話) は主人公の発言なので残す。
          if (__c.className.indexOf('v292Dfix56-input-card') !== -1 &&
              __nm && /展開|行動/.test(__nm.textContent || '') && __c.parentNode){
            __c.parentNode.removeChild(__c);
            continue;
          }
          // v292Dfix125b: also drop STORY/DO scene-direction echo cards that have NO visible
          // 展開/行動 badge (they slip past the rule above) — narration, not dialogue. A real
          // spoken line appears inside 「」 in the narrative; scene-direction doesn't.
          if (__c.className.indexOf('v292Dfix56-input-card') !== -1 && __c.parentNode){
            var __itx = (__tx.textContent || '').trim();
            if (__itx && !quotedInNarr(__allNarr, __itx)){ __c.parentNode.removeChild(__c); continue; }
          }
          // skip input/STORY badge cards (📖 展開 等) — only plain dialogue cards
          if (__nm && /📖|⚔|💭|🎭|✨|展開/.test(__nm.textContent || '')) continue;
          var __ct = (__tx.textContent || '').trim();
          var __nsq;
          if (nsq1Off()) __nsq = __ct && isNonSpeechQuote(__allNarr, __ct);
          else {   /* ★NSQ1 r2: 元のターンが分かるカードは、そのターンの本文で「全部が引用語の形か」を見て、強い話者の根拠があれば残す。分からないカードは今までどおり */
            var __t66 = __c.getAttribute('data-t66'), __tt = (__t66 != null && __t66 !== '' && turns[+__t66]) ? turns[+__t66] : null;
            __nsq = __ct && (__tt ? (nsq1Cited((__preArr && typeof __preArr[+__t66] === 'string') ? __preArr[+__t66] : preprocessNarrative(__tt.narrative), __ct) && !nsq1StrongByText(__tt, __ct)) : isNonSpeechQuote(__allNarr, __ct));   // ★F66P ③
          }
          if (__nsq && __c.parentNode){
            __c.parentNode.removeChild(__c);
            continue;
          }
          // v292Dfix125: drop onomatopoeia/sound cards ("カサッ"→という鈍い音) — not speech.
          if (__ct && soundCard(__allNarr,__ct,__qi,turns,__c) && __c.parentNode){
            __c.parentNode.removeChild(__c);
            continue;
          }
        }
      } catch(__e){}
      // v292Dfix99: expose all-turns narrative so lookupAvatar can derive a
      // non-cast entity's appearance for auto-generated avatars.
      try { if (typeof __allNarr === 'string') NC_NARR = __allNarr; } catch(__ne){}
      var added = 0;
      var __frag = __p66 ? document.createDocumentFragment() : null, __fragDone = false;   // ★F66P ⑤
      try {
      for (var i = 0; i < turns.length; i++){
        var t = turns[i];
        if (!t) continue;
        // v292Dfix169(案B): 会話ログのセリフ源を本文から切り離す。turn._convSays(専用の2段階生成で
        //   作った「実際に口に出した発話」リスト)があれば、それだけで会話ログを作り、本文の「」抽出は
        //   一切使わない。これで状態描写・メタが構造的に会話ログに入らない。
        var ds;
        if (t && Array.isArray(t._convSays)){
          ds = t._convSays.map(function(c, _ix){ return { speaker: String(c.who||'').trim(), text: String(c.say||'').trim(), isHero: false, _ci: _ix }; })   /* EDIT-01: data-ci 用に _convSays の添字を運ぶ */
                          .filter(function(d){ return d.text; });
        } else {
          ds = extractFromTurn(t);
          // v292Dfix168(旧ターン互換): plan._rvVoices があればその声＋SAYだけ、無ければ全抽出。
          try {
            var _rv = (t && t.plan && Array.isArray(t.plan._rvVoices)) ? t.plan._rvVoices : null;
            if (_rv){
              var _rvSet = {}; for (var _ri = 0; _ri < _rv.length; _ri++){ _rvSet[String(_rv[_ri]).trim()] = true; }
              var _sayT = (t.inputType === 'SAY' && t.playerText) ? String(t.playerText).trim() : null;
              ds = ds.filter(function(_d){ var _x = String(_d.text || '').trim(); return _rvSet[_x] || (_sayT && _x === _sayT); });
            }
          } catch(_e168){}
        }
        for (var j = 0; j < ds.length; j++){
          var d = ds[j];
          if (isSayEcho(t, d, hero)) continue;
          // v292Dfix166b: 状態描写(地の文)がセリフ化されたものは、ここ(可視カードの実追加パス
          //   =repair内 extractFromTurn ループ)でカード化をスキップする。DOM除去でなく未生成なので
          //   fix128 regression detectorと衝突せずスクロールも安定。
          if (stateCard(String(d.text || ''),turns,i,d._ci)) continue;
          /* ★INNER1（2026-12-13・kill localStorage v292DfixINNER1Off='1' → 前の動き）: 内心の独白（本文の X(心)「…」）と同じ台詞が _convSays にもあると、
             ここで足し、上の消す処理と sweepConvLogCards（fix158）が消す、を 1.2 秒ごとに繰り返していた（会話ログのカードが出たり消えたり）。
             足す側でも fix158 と同じ判定で足さない（「会話ログには出さない」に統一）。 */
          if (inner1On && __innerSet && __innerSet[String(d.text || '').trim()]) continue;
      // v292Dfix257c: 足す側ゲート再適用(fix257コミット不発の修理)。消す側line1204と同関数・同引数で判定統一
      if (typeof __allNarr === 'string' && soundCard(__allNarr,d.text,__qi,turns,i,d._ci)) continue;
      /* ★NSQ1（2026-12-06・Owner の実プレイで、本文中の引用語（「X」という言葉を …）が ??? のカードになった・kill v292DfixNSQ1Off='1' → 前の動き）:
         台詞でない引用は、足す側でも作らない（消す側と同じ判定 nsq1Cited ＋ 強い話者の根拠があれば残す）。 */
      if (!nsq1Off() && nsq1Cited((__preArr && typeof __preArr[i] === 'string') ? __preArr[i] : preprocessNarrative(t.narrative), String(d.text || '')) && !(typeof d._ci === 'number' && strongTag922(t, d._ci))) continue;   // ★F66P ③
          // v292Dfix110: clean the doubled-name glitch for display + dedup key.
          var sp = cleanSpeakerName(d.speaker);
          if (sayPartOn && typeof d._ci === 'number' && d._ci > 0){
            if (!(i in spSkip)) spSkip[i] = spPlan(t, hero);
            if (spSkip[i] && spSkip[i][d._ci]) { try { F_SAYPART.skipped++; F_SAYPART.last = { turn: i, card: d._ci }; } catch(eSp2){} continue; }
          }
          var k = dialogueKey(sp, d.text);
          if (lp1bOn){
            if(lp1bTurn[k+'#'+i]&&!window.__v292Dfix616?.positioned?.(t))continue;
            lp1bTurn[k + '#' + i] = 1; lp1bOcc[k] = (lp1bOcc[k] || 0) + 1;
            if (lp1bOcc[k] <= (lp1bHave[k] || 0)) continue;
          } else if (existing[k]) continue;
          var isHeroFlag = !!d.isHero || (sp && sp === hero);
          var card = buildCard(sp, d.text, isHeroFlag);
          if (typeof d._ci === 'number' && window.__v292DfixEDIT01 && typeof window.__v292DfixEDIT01.enabled === 'function' && window.__v292DfixEDIT01.enabled()){ try { card.setAttribute('data-ti', String(i)); card.setAttribute('data-ci', String(d._ci)); if (window.__v292DfixEDIT01 && typeof window.__v292DfixEDIT01.decorate === 'function') window.__v292DfixEDIT01.decorate(card); } catch(_e01){} }   /* EDIT-01: ✕ 手動削除の宛先(ターン番号/_convSays 添字)。kill: v292DfixEdit01Off */
          try { card.setAttribute('data-t66', String(i)); } catch(eT66){}   /* ★LP1c: 元のターン（添え書きをそのターンの本文から取る） */
          (__frag || stream).appendChild(card);
          existing[k] = true; if (lp1bOn) lp1bHave[k] = (lp1bHave[k] || 0) + 1;
          added++;
        }
      }
      __fragDone = true;
      } finally { if (__frag && !__fragDone && __frag.firstChild) stream.appendChild(__frag); }   // ★F66P ⑤: 途中で例外になっても、作ったカードは今までどおり入れる
      // v292Dfix91: 全カードに地の文 beat を後付け（__allNarr は上で構築済みを再利用）。
      //   ★F66P ⑤: 新しいカードの添え書きは、入れる前（まだ画面の外）に付けてから、まとめて 1 回で入れる（並び・中身は入れた後に付けるのと同じ）。
      try {
        if (typeof __allNarr === 'string' && __allNarr) enhanceBeats(stream, (beat1Off() || typeof __beatNarr !== 'string') ? __allNarr : __beatNarr, __frag);   // BEAT1 (kill: v292DfixBEAT1Off)
      } catch(__be){}
      if (__frag && __frag.firstChild) stream.appendChild(__frag);
      // v292Dfix102: upgrade any stale / cold-start "?" avatars on every repair.
      try { upgradeMissingAvatars(stream); } catch(__ua){}
      // v292Dfix104: queue LLM dialogue extraction for any uncached turns (async).
      try { bSchedule(turns, castNameList()); } catch(__bse){}
      if (added > 0){
        stream.scrollTop = stream.scrollHeight;
        try { if (__p66 && added > 0) f66pFollow(stream); } catch(eF7){}   // ★F66P ⑦（added＝この repair で実際に入れたカードの枚数。増やすのは appendChild の直後の 1 か所だけ）
        try { console.log(TAG, 'repaired', added, 'dialogue cards'); } catch(_){}
      }
      return added;
    } catch(e){
      try { console.warn(TAG, 'repair err:', e && e.message); } catch(_){}
      return 0;
    }
  }

  // ---------- v292Dfix200b: 保存済み _convSays の後置話者を修正 ----------
  // index.html fix196 の裸「」近接判定は引用の【前方】しか見ないため、日本語の後置話者
  // 「『…』と、カエデは冷静に呟いた」で誤割当が保存される(実例: カエデの台詞がミリアに)。
  // 既存の resolvePostQuoteSpeaker(fix97) を保存データに起動時一回適用して決定的に修正。
  // 冪等(再実行しても同じ結果)。SAY入力ターンの先頭エントリ(=主人公の実発話, fix193確定)は触らない。
  /* ■fix922 CONVLOG_SPEAKER_REWRITE_WRONG_PERSON（GPT 裁定 GO_WITH_FIXES）:
     fix915（fix670 prov915）と同じ「強い直接の話者根拠」を持つ card は、後置 heuristic（resolvePostQuoteSpeaker）で書き換えない。
     強い根拠 = _convSayMeta[j] が sourceKind 'say-tag' / tagMappingConfidence 'exact' / speakerRevision 0 /
                sourceWhoRaw（NFC）== 現在の who（NFC）/ meta と _convSays の長さが一致 / player 入力の写しではない。
     meta が無い・弱い card は従来どおり（fix66 の heuristic を殺さない）。書き換えを止めるだけで、新しい書込口は無い。
     kill: localStorage v292Dfix922Off='1' → 従来。telemetry: window.__v292Dfix922.status()。 */
  var F922 = { protectedCards: 0, rewritten: 0, last: null };
  var F_SAYPART = { skipped: 0, last: null };   /* ★SAYPART1: 数えるだけ */
  try { window.__v292DfixSAYPART1 = { status: function(){ var off = false; try { off = localStorage.getItem('v292DfixSAYPART1Off') === '1'; } catch(e){} return { off: off, skipped: F_SAYPART.skipped, last: F_SAYPART.last }; } }; } catch(e){}
  function f922Off(){ try { return localStorage.getItem('v292Dfix922Off') === '1'; } catch(e){ return false; } }
  function nfc922(x){ try { return String(x == null ? '' : x).normalize('NFC').trim(); } catch(e){ return String(x == null ? '' : x).trim(); } }
  function sayNorm922(x){ return String(x || '').replace(/[\s\u3000。、！？!?…・「」『』]/g, ''); }
  function strongTag922(t, j){
    if (f922Off()) return false;
    try { var _sfl1 = window.__v292DfixSFL1; if (_sfl1 && typeof _sfl1.protects === 'function' && _sfl1.protects(t, j, 'fix66')) return true; } catch(_sfl1e){}   /* ★SFL-01: 人手で直した話者（turn._sflCorrections の印）は後置 heuristic で書き換えない。保存済みの有効な訂正が無いカードでは従来どおり（flag の ON/OFF/kill と無関係・止めるキーは無い・r4） */
    try {
      var metaA = Array.isArray(t && t._convSayMeta) ? t._convSayMeta : null;
      var saysA = Array.isArray(t && t._convSays) ? t._convSays : null;
      if (!metaA || !saysA || metaA.length !== saysA.length) return false;
      var m = metaA[j], c = saysA[j];
      if (!m || !c) return false;
      if (m.sourceKind !== 'say-tag') return false;
      if (m.tagMappingConfidence !== 'exact') return false;
      if ((+m.speakerRevision || 0) > 0) return false;
      if (!c.who || nfc922(m.sourceWhoRaw) !== nfc922(c.who)) return false;
      var sn = sayNorm922(c.say), pn = sayNorm922(t.playerText);
      if (sn.length >= 6 && pn.indexOf(sn) >= 0) return false;   /* player の写し（fix915 player-echo）は弱い */
      return true;
    } catch(e){ return false; }
  }
  try { window.__v292Dfix922 = { status: function(){ return { off: f922Off(), protectedCards: F922.protectedCards, rewritten: F922.rewritten, last: F922.last }; }, strong: strongTag922 }; } catch(e){}
  function migrateConvSaysPostfix(){
    try {
      var st = getState();
      var turns = (st && st.turns) || [];
      if (!turns.length) return 0;
      var names = castNameList();
      if (!names.length) return 0;
      var changed = 0;
      for (var i = 0; i < turns.length; i++){
        var t = turns[i];
        if (!t || !Array.isArray(t._convSays) || !t.narrative) continue;
        var pn = preprocessNarrative(t.narrative);
        for (var j = 0; j < t._convSays.length; j++){
          if (t.inputType === 'SAY' && j === 0) continue;   // fix193: 主人公の確定発話
          var c = t._convSays[j];
          if (!c || !c.say) continue;
          var rs = resolvePostQuoteSpeaker(pn, String(c.say), names);
          if (rs && rs !== c.who){
            if (strongTag922(t, j)) { F922.protectedCards++; F922.last = { turn: i, card: j, keep: String(c.who), proposed: String(rs) }; continue; }   /* ■fix922 */
            c.who = rs; changed++; F922.rewritten++;
          }
        }
      }
      if (changed){
        /* ★★fix748(Phase C / C12 = Class C): _convSays の話者を後置話者から補正して書き戻す。
             RECOMPUTATION_SOURCE  = S.turns（本体に載っている narrative と _convSays。
                                     resolvePostQuoteSpeaker は純関数で、同じ入力から同じ補正を作る）
             RECOMPUTATION_TRIGGER = module load 時の即時実行 + setTimeout 800ms + setTimeout 2500ms
                                     （3 回の再試行が同一 session 内に必ず来る。冪等なので何度走っても同じ）
           ★skip してもメモリ上の t._convSays[j].who は補正済みなので、
             次に S.save が走った時点で（turn commit 等）補正済みの内容が本体へ載る。 */
        /* ★裁定11 GATE1: lock を実際に取りに行き、BUSY のときだけ飛ばす。 */
        var _A748 = null;
        try { _A748 = window.__v292DfixDAdm; } catch(_){}
        var _w748 = function(){
          try {
            if (window.S && window.S.turns === turns && typeof window.S.save === 'function'){ window.S.save(); }
            else if (!(window.S && window.S.turns)){ var _ask = activeStoreKey(); if (_ask) localStorage.setItem(_ask, JSON.stringify(st)); }   // v292Dfix205b / ■fix783: 権限が無ければ書かない
          } catch(e){}
        };
        if (_A748 && typeof _A748.persistC === 'function') _A748.persistC('fix66.migrateConvSaysPostfix', _w748);
        else _w748();
        // 既に古い話者で描画済みのカードを一掃して正しい話者で再構築(一回きり)
        try {
          var stream = document.getElementById('dialogue-stream');
          if (stream){
            var olds = stream.querySelectorAll('.v292-dlg-card');
            for (var k = olds.length - 1; k >= 0; k--){ if (olds[k].parentNode) olds[k].parentNode.removeChild(olds[k]); }
          }
          repair();
        } catch(e){}
        try { console.warn(TAG, 'v292Dfix200b: postfix-speaker migration fixed', changed, 'convSays entr(y/ies)'); } catch(e){}
      }
      return changed;
    } catch(e){ try { console.warn(TAG, 'v292Dfix200b err:', e && e.message); } catch(_){} return 0; }
  }
  (function(){
    try {
      var A = window.__v292DfixDAdm;
      if (A && typeof A.registerC === 'function')
        A.registerC('fix66.migrateConvSaysPostfix',
          'S.turns（narrative と _convSays。resolvePostQuoteSpeaker は純関数で同じ補正を再生成する）',
          'module load 即時 + setTimeout 800ms + setTimeout 2500ms の 3 回（冪等）。さらに次の S.save でもメモリ側の補正済み内容が載る',
          'C12 conv-says postfix migration');
    } catch(e){}
  })();
  // S/localStorage が整う前に走ると0件で終わるだけなので、初回即時+遅延リトライ(冪等)。
  try { migrateConvSaysPostfix(); } catch(e){}
  setTimeout(migrateConvSaysPostfix, 800);
  setTimeout(migrateConvSaysPostfix, 2500);

  // ---------- public API (live binding for hot-swap) ----------
  window.__v292Dfix66 = {
    repair: repair,
    preprocessNarrative: preprocessNarrative,
    lookupAvatar: lookupAvatar,
    __fix808: { isUnknownLabel: isUnknownLabel, unknownPlaceholder: unknownPlaceholder, off: fix808Off },   // ★fix808 検証口（読み取りのみ）
    // v292Dfix123: expose the entity context so fix118's generator can describe non-cast
    // entities (creatures/people/etc.) from the story prose, not a fixed horror template.
    isCast: function(name){ try { var st = getState(); if (st && st.cast){ if (st.cast.hero && st.cast.hero.name === name) return true; var a = st.cast.npcs || []; for (var i = 0; i < a.length; i++){ if (a[i] && a[i].name === name) return true; } } } catch(e){} return false; },
    ncAppearanceFor: function(name){ try { return ncAppearance(name, NC_NARR); } catch(e){} return ''; },
    // v292Dfix104: manual extraction trigger (also bypasses any repair() wrapper,
    // so it can be invoked directly to (re)build the LLM dialogue cache).
    // ★RP-1b 検証口（読み取りのみ）
    rp1bStatus: function(){ try { return JSON.parse(JSON.stringify({ rp1b: RP1B, cacheSize: Object.keys(B_CACHE).length, queue: B_QUEUE.length, pending: Object.keys(B_PENDING).length, fails: Object.keys(B_FAILS).length })); } catch(e){ return null; } },
    runExtraction: function(){
      try { var st = getState(); bSchedule((st && st.turns) || [], castNameList()); } catch(e){}
    }
  };

  // Manual re-trigger shortcut
  window.regenerateConvLogV66 = function(){ return repair(); };

  // v292Dfix125c: standalone conv-log sweep on an interval — guarantees the cleanup
  // (drop STORY/DO scene-direction echo cards + onomatopoeia cards) wins the timing war
  // with fix56/64's restore, even if they add cards AFTER repair's last run. Idempotent:
  // once removed cards stay gone; real dialogue is untouched (text appears in 「」).
  // v292Dfix127: track turn-count so sweep can force-repair when a new turn arrives
  // (covers the case where the render hook didn't fire — e.g. SAY input where the
  // narrative was written but the conv-log wasn't updated). Idempotent: repair()'s
  // existing-key dedup means re-runs cost nothing if cards are already up to date.
  var _lastSweepTurnCount = -1;
  var _lastSweepNarrLen = 0;
  // v292Dfix128: track the high-water mark of conv-log card count so we can detect a
  // drop (some other feature — fix64-restore etc. — cleared/rebuilt the stream) and
  // immediately repair, stopping the visible "ピコピコ" appear/disappear loop that
  // emerges when another feature periodically wipes cards faster than our 1.2s sweep
  // can re-add them. Reset to 0 on turn-count change (legit deletion via undo/retry).
  var _peakCardCount = 0;
  function sweepConvLogCards(){
    try {
      var stream = document.getElementById('dialogue-stream');
      if (!stream) return;
      var st = getState(); var turns = (st && st.turns) || []; if (!turns.length) return;
      // v292Dfix127: detect "new turn" or "narrative grew" since last sweep, and trigger
      // repair() to add any missing dialogue cards. Bounded — only fires on actual change.
      try {
        var _curTC = turns.length;
        var _curLastN = (turns[_curTC - 1] && turns[_curTC - 1].narrative) ? String(turns[_curTC - 1].narrative).length : 0;
        if (_curTC !== _lastSweepTurnCount || _curLastN !== _lastSweepNarrLen){
          if (_curTC !== _lastSweepTurnCount) _peakCardCount = 0;  // v292Dfix128: legit turn add/remove → reset
          _lastSweepTurnCount = _curTC;
          _lastSweepNarrLen = _curLastN;
          var _ns = window.__v292Dfix66;
          if (_ns && typeof _ns.repair === 'function'){
            try { _ns.repair(); } catch(_){}
          }
        }
      } catch(_){}
      // v292Dfix128: card-count regression detector — another feature wiped cards →
      // re-run repair() immediately so the conv-log doesn't visibly flicker between
      // "all cards" and "partial cards" while our 1.2s loop catches up.
      try {
        var _curCC = stream.querySelectorAll('.v292-dlg-card').length;
        if (_curCC < _peakCardCount){
          var _ns2 = window.__v292Dfix66;
          if (_ns2 && typeof _ns2.repair === 'function'){
            try { _ns2.repair(); } catch(_){}
            _curCC = stream.querySelectorAll('.v292-dlg-card').length;
          }
        }
        if (_curCC > _peakCardCount) _peakCardCount = _curCC;
      } catch(_){}
      var allNarr = '';
      // v292Dfix126: aggregate anonymity map across all turns (model-tagged <say who="？">)
      var anonAll = Object.create(null);
      for (var i = 0; i < turns.length; i++){
        if (!turns[i]) continue;
        var rawN = turns[i].narrative || '';
        allNarr += '\n' + preprocessNarrative(rawN);
        try { var am = anonymousTexts(rawN); for (var amk in am){ anonAll[amk] = true; } } catch(_){}
      }
      var __innerSet2 = innerMonologueTexts(rawNarrConcat(turns));   // v292Dfix158
      var __qi2 = f66pRefresh() ? f66pQuoteIndex(allNarr) : null;   // ★F66P ②
      if (!F66P.on) f66pFollowStop();   // kill になったら、設置済みの見張り（⑦）も止める
      var cards = stream.querySelectorAll('.v292-dlg-card');
      for (var c = 0; c < cards.length; c++){
        var __c = cards[c];
        var __tx = __c.querySelector('.dlg-text');
        if (!__tx) continue;
        var __t = (__tx.textContent || '').trim();
        if (!__t) continue;
        // v292Dfix158: 内心独白カードは会話ログから除外（右の展開には残る）
        if (__innerSet2[__t] && __c.parentNode){ __c.parentNode.removeChild(__c); continue; }
        // v292Dfix165: 状態描写カードの除去はsweepから外す（メインcleanup=repair内で実施）。
        //   sweepで除去するとカード数がfix128のpeakを下回り→regression検知→repair()再追加→
        //   除去…の1.2秒ループになり会話ログが再描画され続けてスクロール不能になるため。
        // STORY/DO scene-direction echo input card whose text isn't a quoted utterance → drop
        if (__c.className.indexOf('v292Dfix56-input-card') !== -1 && !quotedInNarr(allNarr, __t)){
          if (__c.parentNode) __c.parentNode.removeChild(__c);
          continue;
        }
        // onomatopoeia/sound card → drop
        if (soundCard(allNarr,__t,__qi2,turns,__c)){
          if (__c.parentNode) __c.parentNode.removeChild(__c);
          continue;
        }
        // v292Dfix126: restore '？' for cards whose text was tagged anonymous in narrative
        // v292Dfix126b: normalize ANY anon marker (?/???/？？？) to canonical '？' so the
        // user sees a consistent label across turns (model + bGet sometimes pick '???').
        try {
          if (anonAll[__t]){
            var __nm = __c.querySelector('.dlg-name');
            if (__nm){
              var __cur = (__nm.textContent || '').trim();
              if (__cur !== '？'){
                __nm.textContent = '？';
                __nm.setAttribute('data-anon', '1');
              }
            }
          }
        } catch(_){}
      }
    } catch(e){}
  }
  try { setInterval(sweepConvLogCards, 1200); } catch(e){}

  // v292Dfix128b: MutationObserver on #dialogue-stream — catches stream wipes and new
  // card insertions faster than the 1.2s sweep (sub-50ms reaction). On REMOVAL → run
  // sweep (which calls repair() via the peak-detector path → restore missing cards in
  // one tick, killing the visible ピコピコ flicker). On ADDITION → kick __aiAvatar.refreshAll
  // so any cached AI URL is swapped in immediately, eliminating the fallback-template
  // flash that otherwise shows for ~1.2s before the next refreshAll tick.
  var _v128MO = null, _v128Schedule = false;
  function installStreamObserverV128(){
    try {
      var stream = document.getElementById('dialogue-stream');
      if (!stream || _v128MO) return;
      _v128MO = new MutationObserver(function(muts){
        var rem = 0, add = 0;
        for (var i = 0; i < muts.length; i++){
          if (muts[i].removedNodes) rem += muts[i].removedNodes.length;
          if (muts[i].addedNodes)   add += muts[i].addedNodes.length;
        }
        if ((rem > 0 || add > 0) && !_v128Schedule){
          _v128Schedule = true;
          setTimeout(function(){
            _v128Schedule = false;
            try { sweepConvLogCards(); } catch(_){}
            // avatar flicker kill: refresh AI URLs for any freshly inserted card
            try { if (window.__aiAvatar && window.__aiAvatar.refreshAll) window.__aiAvatar.refreshAll(); } catch(_){}
          }, 40);
        }
      });
      _v128MO.observe(stream, { childList: true });
    } catch(e){}
  }
  setTimeout(installStreamObserverV128, 800);
  setTimeout(installStreamObserverV128, 2500);
  setTimeout(installStreamObserverV128, 6000);

  // ---------- render hook (uses live binding) ----------
  // フック内で window.__v292Dfix66.repair を呼ぶ -> 再注入時も最新版を使う
  function v292Dfix66RenderHook(){
    try {
      var ns = window.__v292Dfix66;
      var fn = ns && ns.repair;
      if (typeof fn === 'function') fn();
    } catch(e){}
  }
  v292Dfix66RenderHook.__v292Dfix66 = true;

  function getUIRef(){
    try {
      if (typeof window.UI !== 'undefined' && window.UI) return window.UI;
      // eval to access non-window-bound UI (features.js exposes UI to global)
      var u = (0, eval)('typeof UI !== "undefined" ? UI : null');
      return u;
    } catch(e){ return null; }
  }

  function installHook(){
    try {
      var UI = getUIRef();
      if (!UI || !Array.isArray(UI._renderHooks)){
        setTimeout(installHook, 200);
        return false;
      }
      var hooks = UI._renderHooks;
      // Remove any previous instance, then push at the end so we run last
      var idx = -1;
      for (var i = 0; i < hooks.length; i++){
        if (hooks[i] && hooks[i].__v292Dfix66){ idx = i; break; }
      }
      if (idx >= 0) hooks.splice(idx, 1);
      hooks.push(v292Dfix66RenderHook);
      try { console.log(TAG, 'render hook installed at idx', hooks.length - 1); } catch(_){}
      // Initial repair (don't wait for next turn)
      try { v292Dfix66RenderHook(); } catch(e){}
      return true;
    } catch(e){
      setTimeout(installHook, 300);
      return false;
    }
  }

  if (document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', installHook);
  } else {
    installHook();
  }
  // 後発フィーチャが UI._renderHooks を遅延 install するパターン対応
  setTimeout(installHook, 400);
  setTimeout(installHook, 1500);
  setTimeout(installHook, 4000);

  // v292Dfix102: bounded retries for cold-start avatars. A non-cast entity's
  // Pollinations image is generated on first request (~30-40s); the first <img>
  // load can fail → onerror → "?". These delayed repairs re-insert the <img> for
  // any "?" card once the image has had time to warm up, with no user reload needed.
  // v292Dfix109: extended retry windows (was 4/10/20/35s) so transient
  // Pollinations 402 (rate-limit) spells that last longer than 35s still
  // recover the avatar on their own — no user reload needed. 8 attempts to 180s.
  [4000, 10000, 20000, 35000, 60000, 90000, 120000, 180000].forEach(function(ms){
    setTimeout(function(){
      try {
        var s = document.getElementById('dialogue-stream');
        if (s) upgradeMissingAvatars(s);
      } catch(e){}
    }, ms);
  });

  // ---------- selfHeal: ensure our hook stays at the end ----------
  // 他フィーチャが後から push しても末尾位置を維持し、
  // features.js の clear/re-render の後に必ず動くようにする
  setInterval(function selfHeal(){
    try {
      var UI = getUIRef();
      if (!UI || !Array.isArray(UI._renderHooks)) return;
      var hooks = UI._renderHooks;
      var idx = -1;
      for (var i = 0; i < hooks.length; i++){
        if (hooks[i] && hooks[i].__v292Dfix66){ idx = i; break; }
      }
      if (idx === -1){
        hooks.push(v292Dfix66RenderHook);
        return;
      }
      if (idx !== hooks.length - 1){
        hooks.splice(idx, 1);
        hooks.push(v292Dfix66RenderHook);
      }
    } catch(e){}
  }, 2000);

  // ---------- v292Dfix178b: ???(解決不能な話者)カードのデデュープ ----------
  // 別レンダラー(repo-onlyのfix64-restore等)が本文「」から作る「???」カードが、fix66が
  //   _convSays(genConvLog由来)から出した実話者カードと同じテキストで二重に出ることがある
  //   (例: 眼球を抜かれた悲鳴「…ぁ」が ??? と ミリア の2枚)。同じテキストの実話者カードが
  //   在れば ??? カードを display:none で隠す。DOM削除でなく非表示なのでカード数は変わらず
  //   fix128 regression detector を誘発しない(=フリーズ無し)。
  function v292Dfix178bDedupAnon(){const scope=window.__v292DfixMEM2?.during;return scope?scope(v292Dfix178bDedupAnonOnce):v292Dfix178bDedupAnonOnce()}
  function v292Dfix178bDedupAnonOnce(){
    try {
      var stream = document.getElementById('dialogue-stream');
      if (!stream) return;
      var cards = stream.querySelectorAll('.v292-dlg-card');
      var i, c, nm, tx;
      // fix66が出したカードの (speaker|text) キー、及び テキスト→実話者の有無
      var fix66Keys = Object.create(null);
      var realByText = Object.create(null);
      for (i = 0; i < cards.length; i++){
        c = cards[i];
        nm = ((c.querySelector('.dlg-name') || {}).textContent || '').trim();
        tx = ((c.querySelector('.dlg-text') || {}).textContent || '').trim();
        if (!tx) continue;
        if (c.className.indexOf('v292Dfix66-restored') >= 0) fix66Keys[dialogueKey(nm, tx)] = true;
        if (!isAnonSpeakerLabel(nm)) realByText[tx] = true;
      }
      for (i = 0; i < cards.length; i++){
        c = cards[i];
        nm = ((c.querySelector('.dlg-name') || {}).textContent || '').trim();
        tx = ((c.querySelector('.dlg-text') || {}).textContent || '').trim();
        if (!tx) continue;
        var isFix66 = c.className.indexOf('v292Dfix66-restored') >= 0;
        var hide = false;
        // (A) base/fix64 のカードで、fix66 が同じ(speaker|text)を持つ → fix66側(ターン正順)を残しこれを隠す
        if (!isFix66 && fix66Keys[dialogueKey(nm, tx)]) hide = true;
        // (B) ??? カードで、同テキストの実話者カードが在る → 隠す
        if(isAnonSpeakerLabel(nm)&&realByText[tx]){
          const at=c.getAttribute('data-t66'),ci=c.getAttribute('data-ci')
          const t=isFix66&&at!=null&&ci!=null&&getState()?.turns?.[at]
          if(!t||t._convSays?.[ci]?.say!==tx||!window.__v292Dfix616?.positioned?.(t))hide=true
        }
        if (hide && c.style.display !== 'none') c.style.display = 'none';
      }
    } catch(e){}
  }
  try { setInterval(v292Dfix178bDedupAnon, 1500); } catch(e){}

  try { console.log(TAG, 'loaded'); } catch(_){}
})();

/* ============================================================================
 * v292Dfix222: 会話ログ自動スクロールを「単一の意図フラグ」で根治(fix220/220b置換)。
 *
 * 経緯: fix220(インスタンス装着)→fix220b(プロトタイプ装着+誕生3秒許可)と
 *   重ねたが、会話ログは頻繁に再構築され、そのたびBOOT許可窓が開いてsnapが
 *   すり抜けた=ヒューリスティックの積み重ね(対症)。
 *
 * 根底設計(チャットUIの標準作法・要素再構築に不依存):
 *   ・唯一の真実 = window.__convPinned「ユーザーは末尾に張り付いているか」。
 *     既定 true(=新着に追従)。これを**本物のユーザー操作でだけ**更新する。
 *   ・全ての自動 snap(scrollTop=scrollHeight 等)は __convPinned を見るだけ。
 *     張り付いていれば追従、読み返し中(false)なら一切動かさない。
 *   ・チョークポイント = Element.prototype.scrollTop セッター一点(#dialogue-stream
 *     だけ介入)。底へのsnap要求は __convPinned が true の時だけ通す。
 *   要素が作り直されても window フラグと document リスナーは生き続けるので
 *   無防備窓が原理的に存在しない(BOOT窓・born時刻ヒューリスティック廃止)。
 *
 * v292Dfix222b(根本修正): 意図検知を 'scroll' イベントから **wheel/touch/キー**
 *   へ移す。実測で #dialogue-stream の 'scroll' は再構築churn/環境により取りこぼし、
 *   上スクロールしても __convPinned が false にならず snap が戻していた。wheel/
 *   touchmove/キーは「ユーザー操作でしか発火しない」ので、自前snapと原理的に
 *   混ざらず PROG_WINDOW のような時間窓ヒューリスティックも不要。
 *   ・上方向(wheel deltaY<0 / PageUp/Home/ArrowUp)→ 即 pinned=false(位置読取不要=堅牢)
 *   ・下方向操作 / touchmove → 次tickで現在位置を測り atBottom なら pinned=true
 *   pinned は「ユーザーが自分で末尾へ戻る」まで sticky に false を保つ(再構築churnで
 *   勝手に true へ戻らない)。
 *
 * ロールバック: localStorage v292ScrollGuardOff='1' で無効化。
 * ========================================================================== */
(function(){
  var NEAR = 60;           /* 末尾からこの距離以内なら「張り付き中」 */
  try { if (localStorage.getItem('v292ScrollGuardOff') === '1') return; } catch(e){}
  try {
    if (window.__v222) return;
    var desc = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop');
    if (!desc || !desc.set || !desc.get) return;
    window.__v222 = 1;
    if (window.__convPinned == null) window.__convPinned = true; /* 既定=追従 */

    function streamOf(node){ try { for (var el = node; el; el = el.parentElement){ if (el.id === 'dialogue-stream') return el; } } catch(e){} return null; }
    function atBottom(el){ try { return (el.scrollHeight - el.clientHeight - desc.get.call(el)) <= NEAR; } catch(e){ return true; } }
    function recheck(el){ try { window.__convPinned = atBottom(el); } catch(e){} }

    /* ユーザー操作の検知(自動スクロールでは絶対に発火しない信号だけを使う) */
    document.addEventListener('wheel', function(e){
      var s = streamOf(e.target); if (!s) return;
      if (e.deltaY < 0){ window.__convPinned = false; }      /* 上へ=読み返し開始(位置読取不要で確実) */
      else { setTimeout(function(){ recheck(s); }, 0); }      /* 下へ=移動後に末尾到達か再判定 */
    }, true);

    document.addEventListener('touchmove', function(e){
      var s = streamOf(e.target); if (!s) return;
      setTimeout(function(){ recheck(s); }, 0);
    }, true);

    document.addEventListener('keydown', function(e){
      var s = streamOf(e.target); if (!s) return;
      if (e.key === 'PageUp' || e.key === 'Home' || e.key === 'ArrowUp'){ window.__convPinned = false; }
      else if (e.key === 'PageDown' || e.key === 'End' || e.key === 'ArrowDown'){ setTimeout(function(){ recheck(s); }, 0); }
    }, true);

    /* scrollbar ドラッグ等の保険(wheel/touch/キー以外の手段)。'scroll' は取りこぼす
       ことがあるので主役にはしないが、来たら pinned を false 方向にだけ更新する
       (末尾から離れていれば追従解除。勝手に true へ戻すのは上の明示操作だけ)。 */
    document.addEventListener('scroll', function(e){
      var s = streamOf(e.target); if (!s) return;
      try { if (!atBottom(s)) window.__convPinned = false; } catch(_){}
    }, true);

    Object.defineProperty(Element.prototype, 'scrollTop', {
      configurable: true,
      get: function(){ return desc.get.call(this); },
      set: function(v){
        try {
          if (this && this.id === 'dialogue-stream'){
            var max = this.scrollHeight - this.clientHeight;
            if (v >= max - 2 && !window.__convPinned) return; /* 読み返し中は底snap拒否 */
          }
        } catch(e){}
        desc.set.call(this, v);
      }
    });
    try { console.log('[v292Dfix222b]', 'input-driven pinned scroll guard active'); } catch(e){}
  } catch(e){}
})();

/* ============================================================================
 * v292Dfix229(P3): solo旗の執行を fix66 自身に内蔵 — 会話ログ統合。
 *   従来、solo時のbaseレンダラ停止は fix64 の wrap が担っていた(=「死んで見える
 *   抑制器」)。P3でこの執行を会話ログのオーナーである fix66 に移設し、
 *   fix64/70b/73 の3ファイルを退役する(全棚卸し分析の工程表どおり)。
 *   ・dl.renderStream を最外で wrap し、solo時は描かない(fix66 が唯一の書き手)
 *   ・interval 再装着: 他パッチが renderStream を差し替えても常に最外を維持
 *   ロールバック: 退役3ファイルのscriptタグはコメントアウト(index.html)=1行で復活可
 * ========================================================================== */
(function(){
  function arm(){
    try {
      var dl = window.__v292 && window.__v292.dialogueLayout;
      if (!dl || typeof dl.renderStream !== 'function' || dl.renderStream.__v229) return;
      var orig = dl.renderStream;
      var w = function(){ if (window.__v292ConvlogSolo) return 0; return orig.apply(this, arguments); };
      w.__v229 = 1;
      try { Object.keys(orig).forEach(function(k){ if (k.indexOf('__') === 0) w[k] = orig[k]; }); } catch(e){}
      dl.renderStream = w;
      try { console.log('[v292Dfix229]', 'solo gate installed on dl.renderStream (fix64/70b/73 retired)'); } catch(e){}
    } catch(e){}
  }
  arm();
  try { setInterval(arm, 1200); } catch(e){}
})();

/* ============================================================================
 * v292Dfix233: 孤児カードのreconcile(やり直し/取消の会話ログ反映)。
 *   実測(2026-06-07): やり直しでターンが差し替わると、保存データ(_convSays)は
 *   正しく更新されるが、レンダラは「足りないカードの追加」しかしないため、
 *   破棄された旧世代のカード(ミリア「ふざけないで！」等)が画面に残留する。
 *   修正: 全ターンの正データ(各_convSaysの話者|正規化テキスト + 主人公|playerText)
 *   と突合し、どこにも属さないカードを除去する。S.inFlight中はスキップ(描画レース回避)。
 *   OFF: localStorage v292ReconcileOff='1'
 * ========================================================================== */
(function(){
  try { if (localStorage.getItem('v292ReconcileOff') === '1') return; } catch(e){}
  var norm233 = function(s){ return String(s || '').replace(/[\s　。、！？!?…・「」『』]/g, ''); };
  /* ★CL1-a（GPT #125-BF DIALOGUE_ORPHAN_FIX）: この IIFE は fix457 の idKey457（上の別 IIFE・L447-456 の内側）を
     参照していたため、カードが 1 枚でもあると ReferenceError → 下の catch(e){} が握りつぶし、fix457 以降
     reconcile は一度も動いていなかった（合成 fixture で再現）。グローバルへは出さず、同じ規則をここに置く。
     規則は L447-456 と同一（変える時は両方）: v292Dfix457Off='1' なら素の名前、そうでなければ fix445 canonLive の正名 → 空白除去。
     OFF: localStorage v292DfixCL1aOff='1' → 従来（＝参照エラーで何もしない）と同じ挙動。 */
  function offCL1a(){ try { return localStorage.getItem('v292DfixCL1aOff') === '1'; } catch(e){ return false; } }
  function canon457r(n){
    var raw = String(n == null ? '' : n).trim();
    try {
      if (localStorage.getItem('v292Dfix457Off') === '1') return raw;
      var f = window.__v292Dfix445;
      if (f && typeof f.canonLive === 'function'){ var c = f.canonLive(raw); if (c) return c; }
    } catch(e){}
    return raw;
  }
  function idKey457(n){ if (offCL1a()) throw new ReferenceError('idKey457 is not defined'); return canon457r(n).replace(/[\s\u3000]/g, ''); }
  function getStateSafe(){
    try { var a = window.__chronicleGetState ? window.__chronicleGetState('fix66') : null; if (a) return a; } catch(e){}
    try { return window.S || (0,eval)('typeof S!=="undefined"?S:null'); } catch(e){ return null; }
  }
  function reconcile(){const scope=window.__v292DfixMEM2?.during;return scope?scope(reconcileOnce):reconcileOnce()}
  function reconcileOnce(){
    try {
      var S = getStateSafe(); if (!S || !Array.isArray(S.turns)) return;
      if (S.inFlight) return;
      var stream = document.getElementById('dialogue-stream'); if (!stream) return;
      var valid = {};
      var heroN = (S.cast && S.cast.hero && S.cast.hero.name) || '';
      /* ★v292Dfix456c: 空白ゆれ（データ側 who「桐生悠真」／表示ラベル「桐生 悠真」）で
       *   孤児と誤判定して削除→repairが再追加、の小さな追加/削除ループが残っていた。
       *   valid に「空白を抜いた話者名」のキーも登録し、照合側も空白を抜いて突き合わせる。 */
      var WS456 = /[\s\u3000]/g;
      S.turns.forEach(function(t){
        if (!t) return;
        ((t._convSays) || []).forEach(function(c){
          if (!c || !c.who) return;
          var w = String(c.who), nt = norm233(c.say);
          valid[w + '|' + nt] = 1;
          valid[w.replace(WS456, '') + '|' + nt] = 1;
          valid[idKey457(w) + '|' + nt] = 1;              // ★fix457: 正名の同一性キー
        });
        if (heroN && t.playerText){
          var pt = norm233(t.playerText);
          valid[heroN + '|' + pt] = 1;
          valid[heroN.replace(WS456, '') + '|' + pt] = 1;
          valid[idKey457(heroN) + '|' + pt] = 1;
        }
      });
      /* ★v292Dfix455(2026-07-13): 会話ログの点滅の真因。
       *   旧実装は話者ラベルを /\s|📖.../ で split して [0] を採用していた。
       *   → 名前に半角/全角スペースを含む話者（例「湊 海斗」「水島 朱里」）は
       *      「湊」に切り詰められ、valid（who|say から作った正当キー）に一致せず
       *      **正当なカードが毎2.5秒すべて削除** → fix66 repair が約1秒後に足し直す
       *      → 追加/削除の無限戦争 ＝ 会話ログが「湊 海斗」と「女」で交互に点滅。
       *   実測(本番・25ターン): 30枚中21枚(＝フルネーム話者の全カード)を毎回削除していた。
       *   修正: (a) スペースで切らない。バッジ絵文字以降だけを落とす。
       *         (b) 話者名の表記ゆれ(fix445のラベル正規化等)で消さないよう、
       *            本文テキストが _convSays のどれかに一致すれば残す（孤児カード
       *            ＝やり直し/取消で消えたターンの本文、は依然として除去される）。
       *   OFF: localStorage v292Dfix455Off='1' で旧挙動に戻す。
       */
      var f455 = true;
      try { f455 = (localStorage.getItem('v292Dfix455Off') !== '1'); } catch(e){}
      var validText = {};
      if (f455){
        S.turns.forEach(function(t){
          if (!t) return;
          ((t._convSays) || []).forEach(function(c){ if (c && c.say) validText[norm233(c.say)] = 1; });
          if (t.playerText) validText[norm233(t.playerText)] = 1;
        });
      }
      /* ★CL1-a: _convSays を持たない旧形式ターンのカード（本文の「」抽出・backfill 由来）は、そのターンの本文に
         含まれていれば正当（reconcile が実際に動くようになったため、旧ターンのカードを消して repair が足し直す
         点滅を起こさない）。 */
      var legacyNarr = '';
      if (!offCL1a()) S.turns.forEach(function(t){ if (t && !Array.isArray(t._convSays) && t.narrative) legacyNarr += norm233(Array.isArray(t.narrative) ? t.narrative.join('') : t.narrative) + '\u0001'; });
      var cards = stream.querySelectorAll('.v292-dlg-card');
      var removed = 0;
      for (var i = 0; i < cards.length; i++){
        var card = cards[i];
        var nameEl = card.querySelector('.dlg-name'), textEl = card.querySelector('.dlg-text');
        if (!nameEl || !textEl) continue;
        var raw233 = (nameEl.textContent || '').trim();
        var name = f455 ? raw233.replace(/[📖⚔💭🎭✨].*$/, '').trim()
                        : raw233.split(/\s|📖|⚔|💭|🎭|✨/)[0];
        if (!name) continue;
        var ntext = norm233(textEl.textContent);
        var spk457 = '';
        try { spk457 = card.getAttribute('data-spk') || ''; } catch(e){}
        if (!spk457) spk457 = idKey457(name);                                  // ★fix457: 表示名を解析しない
        if (valid[spk457 + '|' + ntext]) continue;
        if (valid[name + '|' + ntext]) continue;
        if (f455 && valid[name.replace(WS456, '') + '|' + ntext]) continue;   // ★fix456c: 空白ゆれ
        // 話者表記ゆれは許容（本文が正なら残す）。ただし「はい」等の短い共通台詞は
        // 別話者・別ターンで衝突しうるため、6文字以上の本文に限る（GPT-5.6監査の指摘）。
        if (f455 && ntext && ntext.length >= 6 && validText[ntext]) continue;
        if (!offCL1a()){
          if (legacyNarr && ntext && legacyNarr.indexOf(ntext) >= 0) continue;
          /* ★CL1-a 安全網: 同じカードを 3 回以上消している＝別の処理が足し直している（追加/削除の点滅）。以後は消さず記録だけ。 */
          var rk = spk457 + '|' + ntext;
          reconcile.__rm = reconcile.__rm || {};
          if ((reconcile.__rm[rk] = (reconcile.__rm[rk] || 0) + 1) > 2){
            if (!reconcile.__loopNoted){ reconcile.__loopNoted = true; try { console.warn('[v292Dfix233]', 'add/remove loop suspected; stop removing', rk.slice(0, 40)); } catch(_){} }
            continue;
          }
        }
        try { card.remove(); removed++; } catch(e){}
      }
      if (removed){ try { console.log('[v292Dfix233]', 'removed', removed, 'orphan card(s) (retry/undo reconcile)'); } catch(e){} }
      return removed;
    } catch(e){
      /* ★CL1-a: 黙って握りつぶさない（1 回だけ記録）。 */
      if (!reconcile.__err){ reconcile.__err = true; try { console.warn('[v292Dfix233]', 'reconcile error', e && e.message); } catch(_){} }
      return -1;
    }
  }
  try { setInterval(reconcile, 2500); } catch(e){}
  setTimeout(reconcile, 1500);
  /* ★CL1-a: 取消・やり直しの直後に同期で 1 回（2.5 秒周期と S.inFlight 中の skip を待たない）。 */
  function wireCL1a(){
    try {
      var g = window.G || (0,eval)('typeof G!=="undefined"?G:null');
      if (!g) return false;
      ['undo', 'retryRollback'].forEach(function(fn){
        if (typeof g[fn] !== 'function' || g[fn].__cl1a) return;
        var o = g[fn];
        g[fn] = function(){ var r = o.apply(this, arguments); try { if (!offCL1a()) reconcile(); } catch(e){} return r; };
        g[fn].__cl1a = true;
      });
      return true;
    } catch(e){ return false; }
  }
  (function w(){ w._n = (w._n || 0) + 1; if (wireCL1a()) return; if (w._n > 120) return; setTimeout(w, 500); })();
  try { window.__v292Dfix233 = { reconcile: reconcile }; } catch(e){}   /* 検証口（関数 1 つ。idKey457 は出さない） */
})();
