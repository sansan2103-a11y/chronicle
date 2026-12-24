/* v292Dfix108 (early placement): install the console-noise filter FIRST,
 * before any other v292 module logs, so it also silences the one-time
 * startup "[v292DfixNN] installed" lines — not just runtime churn. The
 * duplicate fix108 IIFE at the end of this file no-ops via the window flag.
 * console.warn / console.error are deliberately untouched. */
/* v292Dfix200: 会話ログ単一権威レンダラ(fix66)モード。
 * 点滅の真因 = 多重レンダラの綱引き(実測: fix73が重複削除→fix66 peak検知が再追加→
 * fix70bが全カード並べ替え→新カード毎にlegacy avatar fetch=402嵐)。
 * この旗が立つと base renderStream / fix56入力カード / fix64restore / fix70b並べ替え /
 * fix73dedup は会話ログDOMに一切触れず、fix66だけが書く。
 * ロールバック: localStorage.setItem('v292ConvlogSoloOff','1') してリロード。 */
(function v292Dfix200soloFlag(){
  try { window.__v292ConvlogSolo = (localStorage.getItem('v292ConvlogSoloOff') === '1') ? false : true; }
  catch(e){ window.__v292ConvlogSolo = true; }
})();

(function v292Dfix108early(){
  if (window.__v292Dfix108) return;
  window.__v292Dfix108 = true;
  var origLog = console.log.bind(console);
  console.log = function(){
    try {
      var first = (arguments.length && typeof arguments[0] === 'string') ? arguments[0] : '';
      // hide framework status/churn logs: "[v292...]", bare "v292Dfix... ",
      // "[v100...]", and per-call "[OpenRouter] ..." chatter. warn/error untouched.
      if (/^\s*\[?v\d/i.test(first) || /^\s*\[OpenRouter\]/.test(first)) return;
    } catch(e){}
    return origLog.apply(console, arguments);
  };
})();

// =====================================================================
// Chronicle v292 features (Phase 4-B) — 10 features + v292Dfix17 patches
// =====================================================================
// v292Dfix17 patches (2026-05-14):
//   - fix16 fixPronouns: quote-aware + mixed-gender-line bypass + v292Dfix19 local-antecedent guard
//   - fix15 extractDialoguesEnhanced: 〝〟『』 quote class + Pattern E/F/G/H (post-quote attribution: NAMEの/から, 代名詞のbody-part; v292Dfix20: remove に particle)
//   - fix14 extractFromRaw Stage 2: branchCandidates label exclusion filter
// 設計思想: モデル(Hermes 4 405B)の表現自由度を尊重し、機械的書換は高信頼な場合のみ。
// =====================================================================
// Each feature is an IIFE that registers itself into the hook system.
// No Planner.build wrapping, no setInterval watchdogs, no __state aliases.
//
// v292 が用意している hook 一覧:
//   Planner._extensions       : ({sys, state}) => string
//   Planner._userExtensions   : ({user, state}) => string
//   Planner._parseExtensions  : (rawResponse) => parsed
//   UI._renderHooks           : (turn) => void
//   Api._preCallHooks         : (reqBody) => reqBody
//   PromptRegistry.add({ key, priority, text })
//   UserMessageRegistry.set(key, text)
//
// priority 目安: 100=core role / 80=cast/setting / 60=rules / 40=style / 20=fallback
// =====================================================================

(function bootstrap(){
  'use strict';

  // ---- 共通: 1 回だけ init を走らせるヘルパ ----------------------------
  function whenReady(fn){
    if (document.readyState === 'loading'){
      document.addEventListener('DOMContentLoaded', fn, { once: true });
    } else {
      // 既に読み込み完了 → 即時 1 回だけ実行
      try { fn(); } catch(e){ console.warn('[v292] feature init err:', e && e.message); }
    }
  }

  // ====================================================================
  // 1. cast_lock
  // 目的: writer/story/say/do turn で cast 外のキャラ名 hallucination を防ぐ
  //       (例: cast=「ミコト」なのに narrative に「ミソト」「美琴」が湧く)
  // 旧パッチ: v274 / v274e / v276 / v276e の本質統合
  // hook 使用: PromptRegistry.add (priority=80 cast/setting)
  //            → Planner._extensions 経由で sys 末尾に 1 度だけ挿入される。
  // ====================================================================
  (function castLock(){
    function getCastRoster(){
      try {
        /* ★fix551(2026-07-25・features.js 分類1「純粋な状態取得」): 正式API(fix539)を先頭に。
           以降の経路(lexical S → window.S)はそのまま。**追加のみ**で挙動は変わらない。 */
        var st = (function(){ try { var a = window.__chronicleGetState ? window.__chronicleGetState('features') : null; if (a) return a; } catch(e){} return null; })()
               || ((typeof S !== 'undefined' && S) ? S
               : (typeof window !== 'undefined' && window.S) ? window.S
               : null);
        if (!st || !st.cast) return [];
        var names = [];
        if (st.cast.hero && st.cast.hero.name){
          names.push(String(st.cast.hero.name).trim());
        }
        if (Array.isArray(st.cast.npcs)){
          st.cast.npcs.forEach(function(n){
            if (n && n.name) names.push(String(n.name).trim());
          });
        }
        return names.filter(function(n){ return !!n; });
      } catch(e){
        return [];
      }
    }

    function buildCastLockBlock(roster){
      if (!roster || !roster.length) return '';
      var listed = roster.map(function(n, i){
        return '  ' + (i + 1) + '. 「' + n + '」';
      }).join('\n');
      return [
        '【キャストロック (作家ターン用) — 厳守】',
        '物語に登場できる固有名詞のキャラクターは以下のみ。これ以外の名前を発明してはならない。',
        '',
        listed,
        '',
        '【絶対禁止】',
        '・上記の名前を 1 文字でも変えた似た名前を作る',
        '   (例: 「ミコト」を「ミソト」「ミコ」「ミコトン」「美琴」などに変えるのは禁止)',
        '・上記の名前を漢字化・カタカナ化・かな書き化・ローマ字化する',
        '・上記以外の新キャラ名 (店員、通行人、敵対者など) を発明し、',
        '   固有名詞・愛称として呼ぶ',
        '・例示用プレースホルダ (キャラA / 太郎 / 花子 / リナ / カエデ 等) を物語に出す',
        '',
        '【書き方】',
        '・台詞の話者名は上記キャストの 1 名そのままを使う (表記ブレ厳禁)',
        '・地の文での名前参照も上記の表記そのまま',
        '・既知キャラを「彼」「彼女」「兄」「姉」「お兄さん」など代名詞で呼ぶのは OK',
        '・どうしても新キャラに言及する必要があれば、固有名詞ではなく',
        '   一般名詞で「店員」「通行人の男」「年配の婦人」のように書く',
        '・地の文中で表記が安定するか必ず確認してから出力する'
      ].join('\n');
    }

    function register(){
      if (!window.PromptRegistry || typeof PromptRegistry.add !== 'function'){
        console.warn('[v292:cast_lock] PromptRegistry missing — feature disabled');
        return;
      }
      // priority 80 = cast/setting。roster が空のときは空文字を返し、
      // base 側で 0-len エントリは無視される想定 (PromptRegistry.build の責務)。
      PromptRegistry.add({
        key: 'cast_lock',
        priority: 80,
        get text(){
          // ターンごとに roster を読み直すため getter で遅延評価。
          // PromptRegistry.add が getter を扱えない実装の場合に備え、
          // Planner._extensions にも 1 本だけ登録する (key で dedup される前提)。
          return buildCastLockBlock(getCastRoster());
        }
      });

      // フォールバック: PromptRegistry が getter を解釈しない場合の保険として
      // 軽量な _extensions も併用 (sys を直接書き換えるのでなく、roster が変動
      // したケースでも最新名を反映できる)。
      if (Array.isArray(Planner && Planner._extensions)){
        Planner._extensions.push(function castLockExt(ctx){
          try {
            var block = buildCastLockBlock(getCastRoster());
            if (!block) return ctx.sys;
            // PromptRegistry 側で既に同 key を入れてあるなら sys に既出。
            // 二重挿入回避のため、sys 内に「【キャストロック」が無い場合のみ追記。
            if (ctx.sys && ctx.sys.indexOf('【キャストロック') >= 0) return ctx.sys;
            return (ctx.sys || '') + '\n' + block;
          } catch(e){ return ctx.sys; }
        });
      }
      console.log('[v292:cast_lock] registered');
    }

    whenReady(register);
  })();

  // ====================================================================
  // 2. verbatim (v290)
  // 目的: プレイヤーの SAY / DO / STORY 入力を narrative に逐語反映させる。
  //       ただし wrap cascade で 35 回反復した v290 の轍は踏まない。
  //       user message 末尾に **1 回だけ** 指示を追加する (UserMessageRegistry.set)。
  // 旧パッチ: v290 (HANDOFF 無し。rebuild plan §真の原因 / Phase1 architecture §6 参照)
  // hook 使用: UserMessageRegistry.set (key で dedup される)
  // ====================================================================
  (function verbatim(){
    var VERBATIM_TEXT = [
      '',
      '━━━━━━━━━━━━━━━━━━━━━━━━━',
      '【プレイヤー入力の逐語反映 — 厳守】',
      '━━━━━━━━━━━━━━━━━━━━━━━━━',
      'プレイヤーが SAY (発話) / DO (行動) / STORY (展開) で書いた本文は、',
      '**そのままの言い回し・固有名詞・順序** で narrative に反映すること。',
      '',
      '・SAY 入力 → 該当キャラの台詞として、引用形式で逐語的に登場させる',
      '  (要約・言い換え・敬体↔常体の自動変換は禁止)',
      '・DO 入力 → 該当キャラの行動として、地の文に逐語的に書き込む',
      '・STORY 入力 → 場面/出来事として、地の文に逐語的に組み込む',
      '・プレイヤーが指定した固有名詞・状態・場所・小道具は省略不可',
      '',
      'narrative は、プレイヤー入力で起きること（入力が「続きを自然に進めて」等の"継続の合図"なら、直前ターンの状態・感情・未完の動きを引き継いだ上での【次の展開】）を今ターンの起点にする。',
      '直前ターン(recentScenes)の本文を再演・コピー・言い換えして書き始めてはならない。継続の合図のときも同じ場面・同じ文を書き直さず、状況を必ず次の段階へ前進させる。',
      '━━━━━━━━━━━━━━━━━━━━━━━━━'
    ].join('\n');

    function register(){
      if (!window.UserMessageRegistry || typeof UserMessageRegistry.set !== 'function'){
        console.warn('[v292:verbatim] UserMessageRegistry missing — feature disabled');
        return;
      }
      // set は dedup される → 何度呼ばれても 1 回だけ末尾に挿入される。
      UserMessageRegistry.set('verbatim', VERBATIM_TEXT);
      console.log('[v292:verbatim] registered (user message tail, single instance)');
    }

    whenReady(register);
  })();

  // ====================================================================
  // 3. input_priority (v282)
  // 目的: プレイヤー入力を LLM に拾わせる + 書き出し反復を防ぐ。
  //       前ターン narrative の冒頭 60 字を「…」で省略し、
  //       「【プレイヤーの展開】」ラベルを「【★今ターンの中身★】」へ強調。
  // 旧パッチ: v282
  // hook 使用: Planner._userExtensions (user 文字列を変換する純関数)
  // ====================================================================
  (function inputPriority(){
    // 注: User prompt には「直近の流れと整合性を保ちつつ、退屈なループから
    //     脱出する方向で。」が **2 回** 出現する (Chronicle prompt 設計上の重複)。
    //     書き出し反復の元凶は 2 回目側なので lastIndexOf で target する。
    var MARKER = '直近の流れと整合性を保ちつつ、退屈なループから脱出する方向で。\n';
    var END_MARKER = '\n\n【プレイヤーの展開】\n';
    var SUFFIX_MARKER = '\n\n↓ 続きを書け（地の文と台詞のみ。JSONや見出し禁止）。';

    function transformUser(u){
      if (!u || typeof u !== 'string') return u;

      // 1. 最後の "直近の流れと..." 直後の narrative を冒頭省略
      var lastMarkerIdx = u.lastIndexOf(MARKER);
      if (lastMarkerIdx > -1){
        var narrStart = lastMarkerIdx + MARKER.length;
        var narrEnd = u.indexOf(END_MARKER, narrStart);
        if (narrEnd > -1 && narrEnd > narrStart){
          var prevNarr = u.substring(narrStart, narrEnd);
          // idempotent: 既に処理済みならスキップ
          if (prevNarr.indexOf('(参考・直前ターンの様子') < 0){
            var trimmed = prevNarr.length > 60 ? '…' + prevNarr.slice(60) : prevNarr;
            u = u.substring(0, narrStart) +
                '\n(参考・直前ターンの様子 / 冒頭は省略してあります)\n' +
                trimmed +
                u.substring(narrEnd);
          }
        }
      }

      // 2. プレイヤー入力ラベルを強調 + 後置きの指示文を修正
      var playerLabelIdx = u.indexOf('【プレイヤーの展開】\n');
      var suffixIdx = u.indexOf(SUFFIX_MARKER, playerLabelIdx > -1 ? playerLabelIdx : 0);
      if (playerLabelIdx > -1 && suffixIdx > -1){
        var plrStart = playerLabelIdx + '【プレイヤーの展開】\n'.length;
        var plrEnd = suffixIdx;
        var plr = u.substring(plrStart, plrEnd);
        u = u.substring(0, playerLabelIdx) +
            '【★今ターンの中身★ プレイヤーの新しい指示】\n' +
            plr +
            '\n\n↓ 上記のプレイヤーの新しい指示を中身として、続きを書け（地の文と台詞のみ。JSONや見出し禁止）。' +
            u.substring(suffixIdx + SUFFIX_MARKER.length);
      }

      return u;
    }

    function register(){
      if (!Planner || !Array.isArray(Planner._userExtensions)){
        console.warn('[v292:input_priority] Planner._userExtensions missing — feature disabled');
        return;
      }
      Planner._userExtensions.push(function inputPriorityExt(ctx){
        try {
          return transformUser(ctx.user);
        } catch(e){
          console.warn('[v292:input_priority] transform err:', e && e.message);
          return ctx.user;
        }
      });
      console.log('[v292:input_priority] registered');
    }

    whenReady(register);
  })();

  // ====================================================================
  // 4. mind_repair (v288)
  // 目的: Hermes 4 が JSON object のキー値ペア間で `,` を落としたときに自動修復。
  //       `{ "ミコト": "..." "アリア": "..." }` → `{ "ミコト": "...", "アリア": "..." }`
  // 旧パッチ: v288 (元実装は fetch wrap だったが、v292 では Planner._parseExtensions に乗せる)
  // hook 使用: Planner._parseExtensions ((rawResponse) => parsed)
  //            v288 の repairMissingCommas / repairContent ロジックをそのまま使用。
  // ====================================================================
  (function mindRepair(){
    // キー値ペア間の missing comma を補修。
    // "value"<ws>"key": → "value",<ws>"key":
    function repairMissingCommas(text){
      if (!text || typeof text !== 'string'){
        return { text: text, fixCount: 0 };
      }
      var fixCount = 0;
      var repaired = text.replace(
        /("(?:[^"\\]|\\.)*")(\s+)("[^"\n]{1,40}")(\s*):/g,
        function(m, val, ws, key, ws2){
          fixCount++;
          return val + ',' + ws + key + ws2 + ':';
        }
      );
      return { text: repaired, fixCount: fixCount };
    }

    // mind/seed shape 検出: object 内に `"key": "value"` 形式が 1 個以上
    function looksLikeKvObject(content){
      if (!content) return false;
      var s = String(content).trim();
      // コードフェンス除去
      s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
      if (!/^\s*\{/.test(s)) return false;
      return /"[^"\n]{1,40}"\s*:\s*"/.test(s);
    }

    // content の JSON 風部分のみ修復し、残り (前後説明文等) は保持。
    // 修復不要なら null を返す (idempotent)。
    function repairContent(content){
      if (!content) return null;
      if (!looksLikeKvObject(content)) return null;
      var firstBrace = content.indexOf('{');
      var lastBrace = content.lastIndexOf('}');
      if (firstBrace < 0 || lastBrace <= firstBrace) return null;
      var head = content.slice(0, firstBrace);
      var jsonPart = content.slice(firstBrace, lastBrace + 1);
      var tail = content.slice(lastBrace + 1);
      var r = repairMissingCommas(jsonPart);
      if (r.fixCount === 0) return null;
      return { newContent: head + r.text + tail, fixCount: r.fixCount };
    }

    function register(){
      if (!Planner || !Array.isArray(Planner._parseExtensions)){
        console.warn('[v292:mind_repair] Planner._parseExtensions missing — feature disabled');
        return;
      }
      // raw が string (LLM content そのもの) のとき repair。
      // 既に parse 済みオブジェクトが来る場合は内部の content 文字列を探す。
      Planner._parseExtensions.unshift(function mindRepairExt(rawResponse){
        try {
          if (typeof rawResponse === 'string'){
            var rep = repairContent(rawResponse);
            if (rep){
              window.__v292MindRepairCount = (window.__v292MindRepairCount || 0) + 1;
              if (window.__v292MindRepairCount <= 5){
                console.log('[v292:mind_repair] repaired +' + rep.fixCount +
                            ' commas (total=' + window.__v292MindRepairCount + ')');
              }
              return rep.newContent;
            }
            return rawResponse;
          }
          // OpenRouter style envelope
          if (rawResponse && rawResponse.choices &&
              rawResponse.choices[0] && rawResponse.choices[0].message){
            var c = rawResponse.choices[0].message.content;
            if (typeof c === 'string'){
              var rep2 = repairContent(c);
              if (rep2){
                rawResponse.choices[0].message.content = rep2.newContent;
                window.__v292MindRepairCount = (window.__v292MindRepairCount || 0) + 1;
                if (window.__v292MindRepairCount <= 5){
                  console.log('[v292:mind_repair] repaired +' + rep2.fixCount +
                              ' commas (envelope, total=' + window.__v292MindRepairCount + ')');
                }
              }
            }
          }
          return rawResponse;
        } catch(e){
          console.warn('[v292:mind_repair] err:', e && e.message);
          return rawResponse;
        }
      });

      // Public API (デバッグ用)
      window.__v292 = window.__v292 || {};
      window.__v292.mindRepair = {
        repairMissingCommas: repairMissingCommas,
        repairContent: repairContent,
        looksLikeKvObject: looksLikeKvObject,
        getRepairCount: function(){ return window.__v292MindRepairCount || 0; }
      };

      console.log('[v292:mind_repair] registered');
    }

    whenReady(register);
  })();

  // ====================================================================
  // 5. onomatopoeia (悲鳴・絶叫の引用展開)
  // 目的: 「悲鳴が響いた」だけの抽象描写で終わらせず、必ず引用形式で
  //       「キャラ名「ひぃぃぃっ！…」」と展開させる soft prompt。
  // 旧パッチ: v220 (EXTREME_PAIN_RULE / retry) + v279 (toggle) + v280 (引用展開 prompt) + v281 (抽象検出 retry)
  // hook 使用: PromptRegistry.add (priority=40 style hint)
  //            v292 アーキテクチャ方針 (architecture §retry 撤廃) に従い、retry は廃止。
  //            v279 toggle (localStorage 'chr_v279_screamEnabled') は維持する。
  // ====================================================================
  (function onomatopoeia(){
    var LS_KEY = 'chr_v279_screamEnabled';

    function isEnabled(){
      try {
        var v = localStorage.getItem(LS_KEY);
        return v === null ? true : v === 'true';  // default ON
      } catch(e){ return true; }
    }

    function buildScreamQuoteBlock(){
      return [
        '【悲鳴・絶叫の引用展開ルール (会話ログに流すために重要)】',
        'narrative で悲鳴・絶叫・うめき・呻吟・金切り声・叫び声・嗚咽などを書く場合、',
        '**必ず該当キャラのセリフを引用形式で展開** してください。',
        '抽象的な「○○の悲鳴が響いた」だけで終わるのは禁止。',
        '',
        '好ましい (引用展開あり — 会話ログに流れる):',
        '  > 彼女の喉から金切り声が迸った。彼女「ひぃぃぃっ！や、やめて、やめてぇぇ！」',
        '  > 悲鳴が教室に響いた。彼女「いやぁああ！痛い、痛いよぉっ！」',
        '  > 彼は絶叫した。彼「ぎゃああああ！」',
        '  > 彼女は呻き声を漏らした。彼女「んぐぅ……っ、痛、痛い……」',
        '',
        '避けたい (抽象だけ — 会話ログに何も流れない):',
        '  > 「金切り声が迸った」だけで中身なし',
        '  > 「悲鳴が響いた」だけで中身なし',
        '  > 「絶叫した」だけで中身なし',
        '  > 「呻き声を漏らした」だけで中身なし',
        '',
        '## 書き方のルール',
        '- 長音は **3 文字以上** 重ねる (「あぁぁ」「いやぁああ」「ひぃぃぃ」)',
        '- 引用形式: narrative 内なら **キャラ名「セリフ」** または **キャラ名『セリフ』**',
        '- JSON dialogues 配列に入れる場合は speaker + text に分けて',
        '- 同じ悲鳴を繰り返さず、毎ターン違う表現で (痛い系/恐怖系/絶望系/呻吟系/絶叫系を混ぜる)',
        '',
        '## 補足',
        '- 抽象表現を使うこと自体は OK。ただし **必ず引用展開とセット** で。'
      ].join('\n');
    }

    function register(){
      if (!window.PromptRegistry || typeof PromptRegistry.add !== 'function'){
        console.warn('[v292:onomatopoeia] PromptRegistry missing — feature disabled');
        return;
      }
      // priority 40 = style hint。v279 トグルが OFF のときは空文字を返して
      // PromptRegistry 側で skip させる。トグル切替後はターン単位で評価される。
      PromptRegistry.add({
        key: 'onomatopoeia',
        priority: 40,
        get text(){
          return isEnabled() ? buildScreamQuoteBlock() : '';
        }
      });

      // PromptRegistry が getter を見ない場合の保険 (cast_lock と同じ idiom)。
      if (Array.isArray(Planner && Planner._extensions)){
        Planner._extensions.push(function onomatopoeiaExt(ctx){
          try {
            if (!isEnabled()) return ctx.sys;
            if (ctx.sys && ctx.sys.indexOf('【悲鳴・絶叫の引用展開ルール') >= 0) return ctx.sys;
            return (ctx.sys || '') + '\n' + buildScreamQuoteBlock();
          } catch(e){ return ctx.sys; }
        });
      }

      // Public API (toggle 制御用)
      window.__v292 = window.__v292 || {};
      window.__v292.onomatopoeia = {
        isEnabled: isEnabled,
        setEnabled: function(b){
          try { localStorage.setItem(LS_KEY, b ? 'true' : 'false'); } catch(e){}
        },
        buildScreamQuoteBlock: buildScreamQuoteBlock
      };

      console.log('[v292:onomatopoeia] registered (retry-less, toggle=' +
                  (isEnabled() ? 'ON' : 'OFF') + ')');
    }

    whenReady(register);
  })();

  // ====================================================================
  // 6. npc_freedom (v283)
  // 目的: 「全 NPC を毎ターン強制登場」プレッシャーを外す。ラベルを肯定文化し、
  //       「自由に選んでよい」を明示する。禁止文言・強制ロジック追加なし。
  // 旧パッチ: v283 (Planner.build wrap + 4-tier setTimeout watchdog) を refactor
  // hook 使用: PromptRegistry.add (priority=60 behavioral rules)
  //            元実装は orig.sys を文字列置換していたが、v292 では PromptRegistry に
  //            「自由度ヒント」を独立ブロックとして登録する (置換ターゲット文字列が
  //            base sys に存在しなくても効果が出るよう肯定文だけ追加する形)。
  // ====================================================================
  (function npcFreedom(){
    function buildFreedomBlock(){
      return [
        '【NPC 登場の自由度 — 設計思想】',
        '・登録されている NPC の心理プロファイルは「演じ得る引き出し」として参照する',
        '・全員を毎ターン登場させる必要はない。場面の流れに必要な者だけ自然に登場させてよい',
        '・場面に不要な NPC を無理やり出すより、必要な NPC を厚く描く方を優先する',
        '・「制約より刺激」: 強制ではなく、世界に居る人々として自由に選ぶ'
      ].join('\n');
    }

    function register(){
      if (!window.PromptRegistry || typeof PromptRegistry.add !== 'function'){
        console.warn('[v292:npc_freedom] PromptRegistry missing — feature disabled');
        return;
      }
      PromptRegistry.add({
        key: 'npc_freedom',
        priority: 60,
        text: buildFreedomBlock()
      });
      if (Array.isArray(Planner && Planner._extensions)){
        Planner._extensions.push(function npcFreedomExt(ctx){
          try {
            if (ctx.sys && ctx.sys.indexOf('【NPC 登場の自由度') >= 0) return ctx.sys;
            return (ctx.sys || '') + '\n' + buildFreedomBlock();
          } catch(e){ return ctx.sys; }
        });
      }
      window.__v292 = window.__v292 || {};
      window.__v292.npcFreedom = { buildFreedomBlock: buildFreedomBlock };
      console.log('[v292:npc_freedom] registered');
    }

    whenReady(register);
  })();

  // ====================================================================
  // 7. seed_aware (v284 / v285 / v286 / v286c 統合)
  // 目的: 🎲 ボタンで未入力フィールドを LLM に充実させる。
  //       「種 (seed)」を保ったまま豊かに膨らませる + 性別整合性 + blank-prefix 検出。
  // 旧パッチ: v284 (LLM ask) + v285 (seed POV + retry) + v286 (seed expand + gender)
  //          + v286c (blank-prefix 検出)。元実装は 3-way UI.randomFill wrap +
  //          500-1300ms Api.call stub の「timing war」だった。v292 はこれを drop し、
  //          UI.randomFill を **1 度だけ** clean wrap して 1 本のパイプラインで完結。
  // hook 使用: UI.randomFill を一度だけ clean wrap (timing war 廃止)。
  //            実 LLM 呼び出しは Api.call を直接使う (wrap せず)。
  // ====================================================================
  (function seedAware(){
    var TAG = '[v292:seed_aware]';
    var SEED_EXPAND_THRESHOLD = 50;

    function val(id){
      var el = document.getElementById(id);
      return el ? el.value.trim() : '';
    }
    function setVal(el, v){
      if (!el || v === undefined || v === null) return false;
      var s = String(v).trim();
      if (!s) return false;
      el.value = s;
      try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch(e){}
      return true;
    }
    function setById(id, v){ return setVal(document.getElementById(id), v); }

    var GENDER_RE = /^性別\s*[:：]\s*[^。\n]*。?\s*$/;
    function stripGenderPrefix(s){
      return String(s || '').replace(/^性別\s*[:：]\s*[^。\n]*。\s*/, '').trim();
    }
    function isEffectivelyBlank(s){
      if (!s) return true;
      var t = String(s).trim();
      if (!t) return true;
      if (GENDER_RE.test(t)) return true;
      if (!stripGenderPrefix(t)) return true;
      return false;
    }

    function snapshotBlanks(){
      var blank = {
        sceneLore: !val('cfgLore'),
        sceneLoc:  !val('cfgLoc'),
        sceneObj:  !val('cfgObj'),
        sceneTone: !val('cfgTone'),
        hName: !val('cfgHName'),
        hDesc: !val('cfgHDesc'),
        oldNpcCount: 0,
        npcs: []
      };
      var cards = document.querySelectorAll('#npcList .npc-card');
      blank.oldNpcCount = cards.length;
      cards.forEach(function(card){
        var n = card.querySelector('[data-f="name"]');
        var d = card.querySelector('[data-f="desc"]');
        blank.npcs.push({
          name: n ? !n.value.trim() : false,
          desc: d ? !d.value.trim() : false
        });
      });
      if (!blank.hDesc && isEffectivelyBlank(val('cfgHDesc'))) blank.hDesc = true;
      cards.forEach(function(card, i){
        if (!blank.npcs[i] || blank.npcs[i].desc) return;
        var dc = card.querySelector('[data-f="desc"]');
        if (dc && isEffectivelyBlank(dc.value)) blank.npcs[i].desc = true;
      });
      return blank;
    }

    function extendBlanksForNewNpcs(blank){
      var cards = document.querySelectorAll('#npcList .npc-card');
      for (var i = blank.oldNpcCount; i < cards.length; i++){
        blank.npcs[i] = { name: true, desc: true };
      }
    }

    function clearGenderPlaceholders(blank){
      if (blank.hDesc){
        var hDesc = document.getElementById('cfgHDesc');
        if (hDesc && GENDER_RE.test(hDesc.value.trim())){
          hDesc.value = '';
          try { hDesc.dispatchEvent(new Event('input', {bubbles:true})); } catch(e){}
        }
      }
      document.querySelectorAll('#npcList .npc-card').forEach(function(card, i){
        if (blank.npcs[i] && blank.npcs[i].desc){
          var dc = card.querySelector('[data-f="desc"]');
          if (dc && GENDER_RE.test(dc.value.trim())){
            dc.value = '';
            try { dc.dispatchEvent(new Event('input', {bubbles:true})); } catch(e){}
          }
        }
      });
    }

    function getHeroDescSeed(blank){
      if (blank.hDesc) return '';
      return stripGenderPrefix(val('cfgHDesc'));
    }
    function getNpcDescSeed(blank, i){
      if (!blank.npcs[i] || blank.npcs[i].desc) return '';
      var card = document.querySelectorAll('#npcList .npc-card')[i];
      if (!card) return '';
      var dc = card.querySelector('[data-f="desc"]');
      return dc ? stripGenderPrefix(dc.value.trim()) : '';
    }
    function shouldExpandHDesc(blank){
      var s = getHeroDescSeed(blank);
      return !!s && s.length < SEED_EXPAND_THRESHOLD;
    }
    function shouldExpandNpcDesc(blank, i){
      var s = getNpcDescSeed(blank, i);
      return !!s && s.length < SEED_EXPAND_THRESHOLD;
    }
    function shouldWriteHDesc(blank){
      return blank.hDesc || shouldExpandHDesc(blank);
    }
    function shouldWriteNpcDesc(blank, i){
      return (blank.npcs[i] && blank.npcs[i].desc) || shouldExpandNpcDesc(blank, i);
    }

    function readHeroGender(){
      try {
        var ch = document.querySelector('input[name="v108g_hero"]:checked');
        var v = ch ? String(ch.value).trim() : '';
        return (v === '女性' || v === '男性') ? v : '';
      } catch(e){ return ''; }
    }
    function readNpcGender(i){
      try {
        var ch = document.querySelector('input[name="v108g_npc' + i + '"]:checked');
        var v = ch ? String(ch.value).trim() : '';
        return (v === '女性' || v === '男性') ? v : '';
      } catch(e){ return ''; }
    }
    function writeGenderRadio(name, g){
      if (g !== '女性' && g !== '男性') return false;
      var radios = document.querySelectorAll('input[name="' + name + '"]');
      if (!radios || !radios.length) return false;
      var changed = false;
      radios.forEach(function(r){
        var should = (r.value === g);
        if (r.checked !== should){
          r.checked = should;
          try { r.dispatchEvent(new Event('change', { bubbles: true })); } catch(e){}
          if (should) changed = true;
        }
      });
      return changed;
    }
    function inferGenderFromDesc(desc){
      if (!desc) return '';
      var s = String(desc);
      if (/^\s*性別\s*[:：]\s*女/.test(s)) return '女性';
      if (/^\s*性別\s*[:：]\s*男/.test(s)) return '男性';
      var fHits = (s.match(/(少女|令嬢|乙女|女王|王女|魔女|尼僧|シスター|聖女|淑女|姉(?!弟)|妹|母|妻|娘|女性|女子|お嬢|彼女)/g) || []).length;
      var mHits = (s.match(/(少年|青年|男性|男子|男(?!装|爵)|父(?!権)|兄(?!妹)|弟|息子|王子|武士|武人|彼は|彼が|彼を)/g) || []).length;
      if (fHits > mHits) return '女性';
      if (mHits > fHits) return '男性';
      return '';
    }
    function getHeroGenderConstraint(blank){
      var seed = getHeroDescSeed(blank);
      if (seed){
        var inferred = inferGenderFromDesc(seed);
        if (inferred) return { gender: inferred, source: 'seed' };
      }
      var rg = readHeroGender();
      if (rg) return { gender: rg, source: 'radio' };
      return { gender: '', source: '' };
    }
    function getNpcGenderConstraint(blank, i){
      var seed = getNpcDescSeed(blank, i);
      if (seed){
        var inferred = inferGenderFromDesc(seed);
        if (inferred) return { gender: inferred, source: 'seed' };
      }
      var rg = readNpcGender(i);
      if (rg) return { gender: rg, source: 'radio' };
      return { gender: '', source: '' };
    }

    function listAskFields(blank){
      var ask = [];
      if (blank.sceneLore) ask.push('scene.lore');
      if (blank.sceneLoc)  ask.push('scene.loc');
      if (blank.sceneObj)  ask.push('scene.obj');
      if (blank.sceneTone) ask.push('scene.tone');
      if (blank.hName) ask.push('hero.name');
      if (shouldWriteHDesc(blank)) ask.push('hero.desc');
      blank.npcs.forEach(function(n, i){
        if (n.name) ask.push('npcs[' + i + '].name');
        if (shouldWriteNpcDesc(blank, i)) ask.push('npcs[' + i + '].desc');
      });
      return ask;
    }
    function listExpandFields(blank){
      var exp = [];
      if (shouldExpandHDesc(blank)) exp.push('hero.desc');
      blank.npcs.forEach(function(n, i){
        if (shouldExpandNpcDesc(blank, i)) exp.push('npcs[' + i + '].desc');
      });
      return exp;
    }

    function collectSeeds(blank){
      var seeds = [];
      if (!blank.sceneLore && val('cfgLore')) seeds.push('世界観の種: 「' + val('cfgLore') + '」');
      if (!blank.sceneLoc  && val('cfgLoc'))  seeds.push('場所の種: 「'  + val('cfgLoc') + '」');
      if (!blank.sceneObj  && val('cfgObj'))  seeds.push('目的の種: 「'  + val('cfgObj') + '」');
      if (!blank.sceneTone && val('cfgTone')) seeds.push('トーンの種: 「' + val('cfgTone') + '」');
      if (!blank.hName && val('cfgHName')) seeds.push('主人公名の種: 「' + val('cfgHName') + '」');
      var hSeed = getHeroDescSeed(blank);
      if (hSeed){
        if (hSeed.length < SEED_EXPAND_THRESHOLD){
          seeds.push('主人公像の種: 「' + hSeed + '」 → これを 50〜120 字に膨らませる');
        } else {
          seeds.push('主人公像 (確定): 「' + hSeed + '」 (LLM は触らない)');
        }
      }
      var hGc = getHeroGenderConstraint(blank);
      if (hGc.gender){
        seeds.push('主人公の性別: 「' + hGc.gender + '」 → 必ずその性別の人物として書く');
      }
      document.querySelectorAll('#npcList .npc-card').forEach(function(card, i){
        var nm = card.querySelector('[data-f="name"]');
        if (nm && nm.value.trim() && blank.npcs[i] && !blank.npcs[i].name){
          seeds.push('NPC[' + i + ']名の種: 「' + nm.value.trim() + '」');
        }
        var nSeed = getNpcDescSeed(blank, i);
        if (nSeed){
          if (nSeed.length < SEED_EXPAND_THRESHOLD){
            seeds.push('NPC[' + i + ']像の種: 「' + nSeed + '」 → これを 50〜100 字に膨らませる');
          } else {
            seeds.push('NPC[' + i + ']像 (確定): 「' + nSeed + '」 (LLM は触らない)');
          }
        }
        var nGc = getNpcGenderConstraint(blank, i);
        if (nGc.gender){
          seeds.push('NPC[' + i + ']の性別: 「' + nGc.gender + '」 → 必ずその性別の人物として書く');
        }
      });
      return seeds;
    }

    function buildSeedPrompt(blank){
      var ask = listAskFields(blank);
      if (ask.length === 0) return null;
      var expand = listExpandFields(blank);
      var seeds = collectSeeds(blank);
      var sys = [
        'TRPG セッションの世界観とキャラクター一式を作ってください。',
        '',
        '【最重要 — 設計思想】',
        '・プレイヤーの「種(seed)」は、その意図を絶対に保つ。キーワード・含意を消したり言い換えたりしない',
        '・短い種は、その方向に世界を豊かに広げる。空欄は種に馴染むよう自由に発明してよい',
        '・「制約より刺激」: 種を否定する形ではなく、種を肯定し膨らませる方向で書く',
        '',
        '【種を膨らませるフィールド — 厳守】',
        '・「種を膨らませるフィールド」リストにあるフィールドは、既存の値を「種」として、',
        '  キーワード・含意を必ず保ったまま指定の文字数まで具体性を加えて膨らませる',
        '・例: 種「呪われた少女」→「16歳、左目に呪印を持つ寡黙な少女。母方に伝わる呪いを断ち切るため旅に出た」',
        '・新しい desc は種を完全に置き換える形で書き直す',
        '',
        '【性別の整合性 — 厳守】',
        '・seeds で性別が明示されたキャラの desc は、必ずその性別の人物として書く',
        '・指定と矛盾する性別語 (男性指定なのに「少女」「彼女」、女性指定なのに「青年」「彼は」) は不可',
        '',
        '【視点 (POV)】',
        '・hero.desc は「主人公本人の像」(年齢/性別/職能/特徴/小さな秘密)。他者視点 NG',
        '・npc[].desc は「外から見た第一印象」(役割/関係/癖/雰囲気)',
        '・scene.lore は「世界の根本ルール」として客観的に',
        '',
        '【desc の量】',
        '・hero.desc は 50〜120 文字、npc[].desc は 50〜100 文字',
        '・「性別: ◯」だけで終わるのは絶対に不可',
        '',
        '・出力は厳密に JSON のみ。前後に説明文・コードフェンス・コメントは付けない',
        '・JSON 値内の引用符は「」や『』を使う (素の " は JSON が壊れる)'
      ].join('\n');
      var user = [
        '【プレイヤーの種 (seed) — 意図を保ってください】',
        seeds.length ? seeds.join('\n') : '(なし — 完全に自由に発明してよい)',
        '',
        '【生成してほしいフィールド】',
        JSON.stringify(ask),
        '',
        '【種を膨らませるフィールド】',
        expand.length ? JSON.stringify(expand) : '(なし)',
        '',
        '【NPC 数】 ' + blank.npcs.length,
        '',
        '【出力 JSON 形式】',
        '{"scene":{"lore":"...","loc":"...","obj":"...","tone":"..."},"hero":{"name":"...","desc":"..."},"npcs":[{"name":"...","desc":"..."}]}',
        '',
        '※ ask に含まれるフィールドだけ含めればよい。',
        '※ 文字列値の中に " を使わない。代わりに「」を使う。'
      ].join('\n');
      return { sys: sys, user: user };
    }

    function escapeJpInlineQuotes(s){
      var out = '';
      for (var i = 0; i < s.length; i++){
        var c = s[i];
        if (c === '"'){
          var prev = i > 0 ? s.charCodeAt(i - 1) : 0;
          var next = i + 1 < s.length ? s.charCodeAt(i + 1) : 0;
          var isJp = function(cc){
            return (cc >= 0x3040 && cc <= 0x309F) ||
                   (cc >= 0x30A0 && cc <= 0x30FF) ||
                   (cc >= 0x4E00 && cc <= 0x9FFF) ||
                   (cc >= 0xFF01 && cc <= 0xFF60) ||
                   (cc >= 0x3000 && cc <= 0x303F);
          };
          if (isJp(prev) && isJp(next)){
            out += '\\"';
            continue;
          }
        }
        out += c;
      }
      return out;
    }
    function safeParseJson(text){
      if (!text) return null;
      var s = String(text).trim();
      s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
      try { return JSON.parse(s); } catch (e) {}
      var lo = s.indexOf('{'), hi = s.lastIndexOf('}');
      var trimmed = (lo >= 0 && hi > lo) ? s.slice(lo, hi + 1) : s;
      try { return JSON.parse(trimmed); } catch (e) {}
      var repaired = escapeJpInlineQuotes(trimmed);
      try { return JSON.parse(repaired); } catch (e) {}
      return null;
    }

    function applyResult(blank, parsed){
      if (!parsed || typeof parsed !== 'object') return 0;
      var changed = 0;
      if (parsed.scene && typeof parsed.scene === 'object'){
        if (blank.sceneLore && setById('cfgLore', parsed.scene.lore)) changed++;
        if (blank.sceneLoc  && setById('cfgLoc',  parsed.scene.loc))  changed++;
        if (blank.sceneObj  && setById('cfgObj',  parsed.scene.obj))  changed++;
        if (blank.sceneTone && setById('cfgTone', parsed.scene.tone)) changed++;
      }
      if (parsed.hero){
        if (blank.hName && setById('cfgHName', parsed.hero.name)) changed++;
        if (shouldWriteHDesc(blank) && parsed.hero.desc && setById('cfgHDesc', parsed.hero.desc)) changed++;
      }
      var cards = document.querySelectorAll('#npcList .npc-card');
      var pNpcs = (parsed.npcs && Array.isArray(parsed.npcs)) ? parsed.npcs : [];
      blank.npcs.forEach(function(b, i){
        var card = cards[i]; if (!card) return;
        var p = pNpcs[i] || {};
        if (b.name && setVal(card.querySelector('[data-f="name"]'), p.name)) changed++;
        if (shouldWriteNpcDesc(blank, i) && p.desc && setVal(card.querySelector('[data-f="desc"]'), p.desc)) changed++;
      });
      return changed;
    }

    function syncGenderRadiosToDesc(blank){
      var synced = 0;
      if (shouldWriteHDesc(blank)){
        var hd = val('cfgHDesc');
        var inferred = inferGenderFromDesc(hd);
        if (inferred){
          var current = readHeroGender();
          if (current !== inferred && writeGenderRadio('v108g_hero', inferred)) synced++;
        }
      }
      blank.npcs.forEach(function(b, i){
        if (!shouldWriteNpcDesc(blank, i)) return;
        var card = document.querySelectorAll('#npcList .npc-card')[i];
        if (!card) return;
        var dc = card.querySelector('[data-f="desc"]');
        if (!dc) return;
        var nd = dc.value.trim();
        var inf = inferGenderFromDesc(nd);
        if (!inf) return;
        var cur = readNpcGender(i);
        if (cur !== inf && writeGenderRadio('v108g_npc' + i, inf)) synced++;
      });
      return synced;
    }

    function syncStateFromForm(){
      try {
        if (!window.S) return;
        if (S.cast && S.cast.hero){
          S.cast.hero.name = val('cfgHName');
          S.cast.hero.desc = val('cfgHDesc');
        }
        if (S.scene){
          S.scene.lore = val('cfgLore');
          S.scene.loc  = val('cfgLoc');
          S.scene.obj  = val('cfgObj');
          S.scene.tone = val('cfgTone');
        }
        if (S.cast){
          S.cast.npcs = S.cast.npcs || [];
          document.querySelectorAll('#npcList .npc-card').forEach(function(card, i){
            S.cast.npcs[i] = S.cast.npcs[i] || {};
            var nameEl = card.querySelector('[data-f="name"]');
            var descEl = card.querySelector('[data-f="desc"]');
            if (nameEl) S.cast.npcs[i].name = nameEl.value.trim();
            if (descEl) S.cast.npcs[i].desc = descEl.value.trim();
          });
        }
        if (S.save) (typeof S.saveD==='function'?S.saveD('features.syncStateFromForm'):S.save());
      } catch(e){
        console.warn(TAG, 'state sync failed:', e && e.message);
      }
    }

    function hasApiKey(){
      try {
        if (!window.S || !S.cfg) return false;
        var prov = S.cfg.provider || '';
        if (prov === 'openrouter') return !!(S.cfg.orKey && S.cfg.orKey.trim());
        if (prov === 'novelai')    return !!(S.cfg.naiKey && S.cfg.naiKey.trim());
        return !!(S.cfg.key && S.cfg.key.trim());
      } catch(e){ return false; }
    }
    function showStatus(msg){
      try {
        if (typeof UI !== 'undefined' && UI && typeof UI.setStatus === 'function') UI.setStatus(msg);
      } catch(e){}
    }

    function runEnhance(blank){
      extendBlanksForNewNpcs(blank);
      if (!hasApiKey()){
        console.log(TAG, 'no API key — keep base random fill');
        return;
      }
      clearGenderPlaceholders(blank);
      var pr = buildSeedPrompt(blank);
      if (!pr){
        console.log(TAG, 'no blank/expand fields — skip LLM');
        return;
      }
      if (typeof Api !== 'object' || !Api || typeof Api.call !== 'function'){
        console.warn(TAG, 'Api.call not available');
        return;
      }
      var ask = listAskFields(blank);
      var expand = listExpandFields(blank);
      showStatus(expand.length ? '🌱 種を膨らませて世界を編む…' : '🌱 世界とキャラを生成中…');
      console.log(TAG, 'LLM ask=', ask.length, 'expand=', expand.length, 'seeds=', collectSeeds(blank).length);

      Api.call(pr.sys, pr.user, 2400).then(function(r){
        if (!r || !r.text){
          console.warn(TAG, 'empty LLM response');
          showStatus('🎲 ランダム生成 (LLM 応答なし)');
          return;
        }
        var parsed = safeParseJson(r.text);
        if (!parsed){
          console.warn(TAG, 'parse failed:', String(r.text).slice(0, 200));
          showStatus('🎲 ランダム生成 (解析失敗)');
          return;
        }
        var n = applyResult(blank, parsed);
        syncGenderRadiosToDesc(blank);
        syncStateFromForm();
        showStatus('🌱 ' + n + ' 件の種を世界に咲かせました');
        console.log(TAG, 'applied', n, 'fields');
      }).catch(function(e){
        console.warn(TAG, 'LLM error:', e && e.message);
        showStatus('🎲 ランダム生成 (LLM スキップ)');
      });
    }

    function bindRandomFill(){
      if (typeof UI !== 'object' || !UI) return false;
      if (typeof UI.randomFill !== 'function') return false;
      if (UI.__v292SeedAwareBound) return true;
      var orig = UI.randomFill.bind(UI);
      UI.randomFill = function(){
        var blank = snapshotBlanks();
        console.log(TAG, 'snapshot', blank);
        var r = orig.apply(this, arguments);
        setTimeout(function(){ runEnhance(blank); }, 100);
        return r;
      };
      UI.__v292SeedAwareBound = true;
      console.log(TAG, 'UI.randomFill clean-bound (single wrap, no timing war)');
      return true;
    }

    function register(){
      if (!bindRandomFill()){
        setTimeout(bindRandomFill, 0);
      }
      window.__v292 = window.__v292 || {};
      window.__v292.seedAware = {
        snapshotBlanks: snapshotBlanks,
        buildSeedPrompt: buildSeedPrompt,
        safeParseJson: safeParseJson,
        runEnhance: runEnhance,
        SEED_EXPAND_THRESHOLD: SEED_EXPAND_THRESHOLD
      };
      console.log(TAG, 'registered');
    }

    whenReady(register);
  })();

  // ====================================================================
  // 8. auto_bootstrap (v289)
  // 目的: 設定パネルを使わず STORY モードでいきなり開始した場合、narrative から
  //       カタカナ名・場所・目的をヒューリスティック抽出し S.cast / S.scene に
  //       初期アンカーを埋める。
  // 旧パッチ: v289 (Planner.build wrap + 4-tier setTimeout watchdog)
  // hook 使用: UI._renderHooks (各ターン render 後に bootstrap チェック 1 回)
  //            S.cast.hero.name が既に入っていれば即 return (idempotent)。
  // ====================================================================
  (function autoBootstrap(){
    var TAG = '[v292:auto_bootstrap]';

    var KATAKANA_BLACKLIST = {
      'ランプ':1,'カウンター':1,'グラス':1,'ガラス':1,'ドア':1,'テーブル':1,'ベッド':1,
      'テスト':1,'ベル':1,'ポーチ':1,'シャツ':1,'スカート':1,'ハンカチ':1,'チケット':1,
      'チラシ':1,'ケース':1,'スーツ':1,'ノート':1,'ペン':1,'ボタン':1,'ボール':1,
      'スマホ':1,'タオル':1,'ナイフ':1,'フォーク':1,'スプーン':1,'コーヒー':1,'ティー':1,
      'ワイン':1,'ビール':1,'メニュー':1,'レジ':1,'チェア':1,'ソファ':1,'カーテン':1,
      'ベランダ':1,'バルコニー':1,'マンション':1,'アパート':1,'ホテル':1,'ホール':1,
      'ロビー':1,'コリドー':1,'カフェ':1,'バー':1,'クラブ':1,'パブ':1,'プラザ':1,
      'パーク':1,'プール':1,'シャワー':1,'バスルーム':1,'トイレ':1,'パソコン':1,
      'ケータイ':1,'モニター':1,'カメラ':1,'レンズ':1,'マスク':1,'コート':1,'ブーツ':1,
      'スニーカー':1,'ベルト':1,'バッグ':1,'リュック':1,'ハット':1,'キャップ':1,
      'マフラー':1,'ガード':1,'シールド':1,'アーマー':1,'ヘルム':1,'ロッド':1,
      'ポーション':1,'マナ':1,'ヒール':1,'バフ':1,'デバフ':1
    };

    function extractKatakanaNames(text){
      if (!text) return [];
      var rx = /([ァ-ヺ][ァ-ヺー]{1,5})(?=[はがのとをにと、。\s」｜・]|$)/g;
      var out = [], seen = {}, m;
      while ((m = rx.exec(text)) !== null){
        var n = m[1];
        if (!n || n.length < 2) continue;
        if (KATAKANA_BLACKLIST[n]) continue;
        if (seen[n]) continue;
        seen[n] = true;
        out.push(n);
      }
      return out;
    }

    function extractDescBefore(text, name){
      if (!text || !name) return '';
      var idx = text.indexOf(name);
      if (idx < 0) return '';
      var head = text.slice(0, idx);
      var cut = Math.max(
        head.lastIndexOf('、'),
        head.lastIndexOf('。'),
        head.lastIndexOf('\n'),
        head.lastIndexOf('「')
      );
      var fragment = head.slice(cut + 1).trim();
      if (fragment.length < 2 || fragment.length > 60) return '';
      return fragment;
    }

    function collectDialogueSpeakers(turns){
      var counts = {};
      (turns || []).forEach(function(t){
        var dlg = (t && t.dialogues) || (t && t.plan && t.plan.dialogues) || [];
        dlg.forEach(function(d){
          var w = (d && (d.who || d.speaker || d.name)) || '';
          if (w) counts[w] = (counts[w] || 0) + 1;
        });
      });
      return counts;
    }

    function extractSceneLoc(text){
      if (!text) return '';
      var locRx = /((?:深夜|夜|早朝|朝|昼|夕|真昼|真夜中)?の?[぀-ゟ゠-ヿ一-鿿]{2,18}(?:町|村|市|国|城|館|学校|学園|寮|宿|邸|港|森|林|湖|山|海岸|海辺|平原|地下|塔|塞|路地|広場|室|店|喫茶店|酒場|宿屋|遊園地|庭|公園|寺|神社|教会|礼拝堂|工場|研究所|病院|駅|空港|空き地|廃墟|霊廟|地下室|食堂|厨房|寝室|書斎|書店|図書館|雑貨屋|ジム|ジャングル|砂漠|渓谷|洞窟))/;
      var m = text.match(locRx);
      return m ? m[0].trim() : '';
    }

    function extractSceneObj(text){
      if (!text) return '';
      var objRx = /([^、。\n「」]{2,32})(?:を探|を捜|を求|を討|を倒|を解|に向か|に至|を持ち帰|から救|を取り戻|を奪い返|を見つけ)/;
      var m = text.match(objRx);
      return m ? m[0].trim() : '';
    }

    function isEmpty(s){ return !s || (typeof s === 'string' && s.trim().length === 0); }

    function extractFromState(){
      if (!window.S) return null;
      var prevTurns = Array.isArray(S.turns) ? S.turns : [];
      if (!prevTurns.length) return null;
      var sources = [];
      prevTurns.forEach(function(t){
        if (t && t.playerText) sources.push(t.playerText);
        if (t && t.narrative)  sources.push(t.narrative);
      });
      var combined = sources.join('\n');
      var primary = sources[0] || '';
      var names = extractKatakanaNames(combined);
      var dlgSpk = collectDialogueSpeakers(prevTurns);

      var heroName = '';
      for (var i = 0; i < names.length; i++){
        if (primary.indexOf(names[i]) >= 0){ heroName = names[i]; break; }
      }
      if (!heroName) heroName = names[0] || '';

      var hero = heroName ? {
        name: heroName,
        desc: extractDescBefore(primary, heroName) || extractDescBefore(combined, heroName) || ''
      } : null;

      var npcSet = {}, npcs = [];
      names.forEach(function(n){
        if (n === heroName) return;
        if (npcSet[n]) return;
        npcSet[n] = true;
        npcs.push({ name: n, desc: extractDescBefore(combined, n) || '' });
      });
      Object.keys(dlgSpk).forEach(function(sp){
        if (sp === heroName || npcSet[sp]) return;
        npcSet[sp] = true;
        npcs.push({ name: sp, desc: '' });
      });

      return {
        hero: hero,
        npcs: npcs,
        scene: {
          loc: extractSceneLoc(primary) || extractSceneLoc(combined),
          obj: extractSceneObj(primary) || extractSceneObj(combined)
        }
      };
    }

    function applyBootstrap(extracted){
      if (!extracted || !window.S || !S.cast) return false;
      var changed = false;
      if (extracted.hero){
        S.cast.hero = S.cast.hero || {};
        if (isEmpty(S.cast.hero.name)){ S.cast.hero.name = extracted.hero.name; changed = true; }
        if (isEmpty(S.cast.hero.desc) && extracted.hero.desc){ S.cast.hero.desc = extracted.hero.desc; changed = true; }
      }
      if (extracted.npcs && extracted.npcs.length){
        S.cast.npcs = S.cast.npcs || [];
        var existing = {};
        S.cast.npcs.forEach(function(n){ if (n && n.name) existing[n.name] = true; });
        extracted.npcs.forEach(function(np){
          if (existing[np.name]) return;
          S.cast.npcs.push({ name: np.name, desc: np.desc || '' });
          existing[np.name] = true;
          changed = true;
        });
      }
      if (extracted.scene){
        S.scene = S.scene || {};
        if (isEmpty(S.scene.loc) && extracted.scene.loc){ S.scene.loc = extracted.scene.loc; changed = true; }
        if (isEmpty(S.scene.obj) && extracted.scene.obj){ S.scene.obj = extracted.scene.obj; changed = true; }
      }
      return changed;
    }

    function maybeBootstrap(){
      try {
        if (!window.S || !S.cast) return;
        if (S.cast.hero && S.cast.hero.name && String(S.cast.hero.name).trim()) return;
        var ex = extractFromState();
        if (!ex) return;
        if (!ex.hero && (!ex.npcs || !ex.npcs.length) && !ex.scene.loc && !ex.scene.obj) return;
        var changed = applyBootstrap(ex);
        if (changed){
          try { if (S.save) (typeof S.saveC==='function'?S.saveC('features.maybeBootstrap'):S.save()); } catch(e){}
          console.log(TAG, 'bootstrapped:',
            'hero=', ex.hero ? ex.hero.name : '(none)',
            'npcs=', (ex.npcs || []).map(function(n){ return n.name; }).join(','),
            'loc=', ex.scene.loc,
            'obj=', ex.scene.obj);
        }
      } catch(e){
        console.warn(TAG, 'bootstrap fail:', e && e.message);
      }
    }

    function register(){
      if (!Array.isArray(UI && UI._renderHooks)){
        console.warn(TAG, 'UI._renderHooks missing — feature disabled');
        return;
      }
      UI._renderHooks.push(function autoBootstrapHook(){
        maybeBootstrap();
      });
      setTimeout(maybeBootstrap, 0);

      window.__v292 = window.__v292 || {};
      window.__v292.autoBootstrap = {
        extractKatakanaNames: extractKatakanaNames,
        extractSceneLoc: extractSceneLoc,
        extractSceneObj: extractSceneObj,
        extractFromState: extractFromState,
        maybeBootstrap: maybeBootstrap
      };
      console.log(TAG, 'registered (render hook + initial sweep)');
    }

    whenReady(register);
  })();

  // ====================================================================
  // 9. memory (v219)
  // 目的: 各キャラの長期 state (場所/服装/拘束/怪我/心理プロファイル/トラウマ) を
  //       narrative から正規表現で抽出し、毎ターン累積する。sys prompt に
  //       「キャラクター継続状態」ブロックとして注入することで、LLM に状態を
  //       忘れさせない。
  // 旧パッチ: v219 (元実装は fetch wrap も setInterval も使わない素直な構造)
  // hook 使用: UI._renderHooks (毎ターン updateAllStates)
  //            Planner._extensions (sys に動的 buildStateBlock を inject)
  //            PromptRegistry は静的 text のみ → _extensions の方が毎ターン最新を読める。
  // ====================================================================
  (function memory(){
    var TAG = '[v292:memory]';

    var LOC = {
      '図書館': /図書館|書架|書庫|本棚/,
      '森':     /森|樹海|木立/,
      '洞窟':   /洞窟|岩穴|地底/,
      '城':     /城|王宮/,
      '酒場':   /酒場|宿屋|宿/,
      '神殿':   /神殿|聖堂|教会/,
      '部屋':   /部屋|寝室|ベッドルーム/,
      '廊下':   /廊下|通路/,
      '地下室': /地下室|地下牢|牢獄/
    };
    var CLO = {
      '服が破れている': /服が[^\n]{0,10}(破れ|裂け|引き裂か)/,
      '半裸':           /(半裸|肌着|下着姿)/,
      '全裸':           /(全裸|裸|何も身に[^\n]{0,5}着け)/,
      '服が乱れている': /(服|衣服)が[^\n]{0,10}乱れ/,
      '濡れている':     /(濡れ[てた]|びしょ濡れ|ずぶ濡れ)/
    };
    var REST = {
      '両手を縛られている': /(両?手[をが])[^\n]{0,10}(縛|拘束|繋|結ば)/,
      '足を縛られている':   /(両?足[をが])[^\n]{0,10}(縛|拘束|繋)/,
      '猿轡':                /(猿轡|口を塞|口を封)/,
      '吊るされている':       /(吊られ|吊るさ|宙吊り)/,
      '押さえつけられている': /(押さえつけ|床に倒|地面に倒)/
    };
    var INJ = {
      '出血':   /(血が[^\n]{0,5}(流|滴|溢|噴)|血まみれ|流血)/,
      '打撲':   /(打撲|殴られ|蹴られ|顔[をが][^\n]{0,5}腫れ)/,
      '擦り傷': /(擦り傷|引っ掛[きか]れ|擦りむ)/,
      '切り傷': /(切り傷|刺し傷|切られ|刺され)/,
      '気絶':   /(気絶|意識を[^\n]{0,5}失|気を失)/
    };
    var EVT = {
      '怪異に襲われた': /(怪異|化け物|魔物)[^\n]{0,15}(襲|掴|押し倒|捕)/,
      '弄ばれた':       /(弄[ばれればはん]|玩具にさ|嬲)/,
      '助けに来た':     /(助けに来|救出|駆けつけ)/,
      '逃げ出した':     /(逃げ[出だ]|脱出|逃走)/,
      '泣き出した':     /(泣[いきく][だてた]|嗚咽|涙[があ])/
    };

    function ensureState(c){
      if (!c.state){
        c.state = {
          location: '',
          clothing: '',
          restraints: [],
          injuries: [],
          mentalProfile: {
            fear: c.stress || 0,
            trust: c.trust || 50,
            tension: 0,
            despair: 0
          },
          trauma: [],
          recentEvents: [],
          lastUpdate: 0
        };
      }
      if (!c.state.restraints)    c.state.restraints = [];
      if (!c.state.injuries)      c.state.injuries = [];
      if (!c.state.trauma)        c.state.trauma = [];
      if (!c.state.recentEvents)  c.state.recentEvents = [];
      if (!c.state.mentalProfile) c.state.mentalProfile = { fear: 0, trust: 50, tension: 0, despair: 0 };
      return c.state;
    }

    function updateChar(c, narr){
      if (!c || !c.name || !narr) return false;
      var st = ensureState(c);
      var changed = false;
      var idx = narr.indexOf(c.name);
      if (idx < 0) return false;
      var passage = narr.substring(Math.max(0, idx - 100), Math.min(narr.length, idx + 300));
      Object.keys(LOC).forEach(function(k){
        if (LOC[k].test(passage) && st.location !== k){ st.location = k; changed = true; }
      });
      Object.keys(CLO).forEach(function(k){
        if (CLO[k].test(passage) && st.clothing !== k){ st.clothing = k; changed = true; }
      });
      Object.keys(REST).forEach(function(k){
        if (REST[k].test(passage) && st.restraints.indexOf(k) < 0){ st.restraints.push(k); changed = true; }
      });
      Object.keys(INJ).forEach(function(k){
        if (INJ[k].test(passage) && st.injuries.indexOf(k) < 0){ st.injuries.push(k); changed = true; }
      });
      Object.keys(EVT).forEach(function(k){
        if (EVT[k].test(passage)){
          if (st.recentEvents[st.recentEvents.length - 1] !== k){
            st.recentEvents.push(k);
            if (st.recentEvents.length > 5) st.recentEvents.shift();
            changed = true;
          }
          if (['弄ばれた','怪異に襲われた','気絶'].indexOf(k) >= 0 && st.trauma.indexOf(k) < 0){
            st.trauma.push(k);
            changed = true;
          }
        }
      });
      var fearM = (passage.match(/恐怖|怯え|震え|戦慄|怖[いく]/g) || []).length;
      var despM = (passage.match(/絶望|諦め|もう駄目|もう無理/g) || []).length;
      if (fearM > 0){
        st.mentalProfile.fear = Math.min(100, st.mentalProfile.fear + fearM * 5);
        changed = true;
      }
      if (despM > 0){
        st.mentalProfile.despair = Math.min(100, st.mentalProfile.despair + despM * 8);
        changed = true;
      }
      if (typeof c.stress === 'number') st.mentalProfile.fear = Math.max(st.mentalProfile.fear, c.stress);
      if (typeof c.trust  === 'number') st.mentalProfile.trust = c.trust;
      if (changed) st.lastUpdate = Date.now();
      return changed;
    }

    function updateAllStates(){
      try {
        if (!window.S || !S.cast || !Array.isArray(S.turns)) return;
        var turns = S.turns;
        if (!turns.length) return;
        var last = turns[turns.length - 1];
        if (!last || !last.narrative) return;
        var all = [];
        if (S.cast.hero) all.push(S.cast.hero);
        if (S.cast.npcs) all = all.concat(S.cast.npcs);
        var anyChanged = false;
        all.forEach(function(c){
          if (updateChar(c, last.narrative)) anyChanged = true;
        });
        if (anyChanged){
          try { if (S.save) (typeof S.saveC==='function'?S.saveC('features.updateAllStates'):S.save()); } catch(e){}
          console.log(TAG, 'states updated');
        }
      } catch(e){
        console.warn(TAG, 'updateAllStates err:', e && e.message);
      }
    }

    function buildStateBlock(){
      try {
        if (!window.S || !S.cast) return '';
        var lines = ['# 🧠 キャラクター継続状態 (絶対遵守)', ''];
        var any = false;
        function describe(c, role){
          if (!c || !c.name || !c.state) return;
          any = true;
          var st = c.state;
          lines.push('**' + c.name + '** (' + role + (c.gender ? '・' + c.gender : '') + ')：');
          if (st.location) lines.push('- 場所：' + st.location);
          if (st.clothing) lines.push('- 服装：' + st.clothing);
          if (st.restraints && st.restraints.length) lines.push('- 拘束：' + st.restraints.join('、'));
          if (st.injuries   && st.injuries.length)   lines.push('- 怪我：' + st.injuries.join('、'));
          var mp = st.mentalProfile || {};
          var psy = [];
          if (mp.fear)    psy.push('恐怖' + mp.fear);
          if (mp.tension) psy.push('緊張' + mp.tension);
          if (mp.despair) psy.push('絶望' + mp.despair);
          if (typeof mp.trust === 'number') psy.push('信頼' + mp.trust);
          if (psy.length) lines.push('- 心理：' + psy.join('、'));
          if (st.trauma && st.trauma.length) lines.push('- 累積トラウマ：' + st.trauma.join('、'));
          if (st.recentEvents && st.recentEvents.length){
            lines.push('- 直近：' + st.recentEvents.slice(-3).join(' → '));
          }
          lines.push('');
        }
        if (S.cast.hero) describe(S.cast.hero, '主人公');
        (S.cast.npcs || []).forEach(function(n){ describe(n, 'NPC'); });
        if (!any) return '';
        lines.push('## 状態の継続性ルール');
        lines.push('- 上記の状態は **継続している現実**');
        lines.push('- 服が破れている・裸のキャラを **勝手に着直させない**');
        lines.push('- 拘束されているキャラを **勝手に解放しない**');
        lines.push('- 怪我は時間が経っても治らない');
        lines.push('- 心理状態は急変させず、徐々に変動');
        lines.push('- 累積トラウマは完全に忘れさせない');
        return lines.join('\n');
      } catch(e){
        return '';
      }
    }

    function register(){
      if (Array.isArray(UI && UI._renderHooks)){
        UI._renderHooks.push(function memoryHook(){
          updateAllStates();
        });
      } else {
        console.warn(TAG, 'UI._renderHooks missing');
      }
      if (Array.isArray(Planner && Planner._extensions)){
        Planner._extensions.push(function memoryExt(ctx){
          try {
            var block = buildStateBlock();
            if (!block) return ctx.sys;
            if (ctx.sys && ctx.sys.indexOf('# 🧠 キャラクター継続状態') >= 0) return ctx.sys;
            return (ctx.sys || '') + '\n\n' + block;
          } catch(e){ return ctx.sys; }
        });
      } else {
        console.warn(TAG, 'Planner._extensions missing');
      }

      window.__v292 = window.__v292 || {};
      window.__v292.memory = {
        updateChar: updateChar,
        updateAllStates: updateAllStates,
        buildStateBlock: buildStateBlock,
        ensureState: ensureState
      };
      console.log(TAG, 'registered (render hook + sys extension)');
    }

    whenReady(register);
  })();

  // ====================================================================
  // 10. state_inference (v259)
  // 目的: 各ターン narrative 受信後、追加 LLM 呼び出しでキャラ状態 (alive /
  //       conscious / canSpeak / canAct / hpEstimate / condition) を JSON 推論。
  //       結果を S.cast.*.state に永続化し、sys prompt に注入することで、
  //       死亡キャラが台詞を発するなどの矛盾を防ぐ。
  // 旧パッチ: v259 (Planner.build wrap + localStorage setItem hook +
  //          setInterval(decorateCards, 2500) + hook-retry setInterval × 30)
  // hook 使用: UI._renderHooks (新 turn 検出 + 推論トリガー + card 装飾)
  //            Planner._extensions (sys に動的 state block 注入)
  //            すべての setInterval を廃止。decorate は render 内で 1 回。
  // 注意: 追加 API call を発生させるためデフォルト OFF。
  //       window.__v292.stateInference.setEnabled(true) で ON。
  // ====================================================================
  (function stateInference(){
    var TAG = '[v292:state_inference]';
    var LS_KEY = 'chr_v259_enabled';

    function isEnabled(){
      try {
        var v = localStorage.getItem(LS_KEY);
        return v === 'true';
      } catch(e){ return false; }
    }
    function setEnabled(b){
      try { localStorage.setItem(LS_KEY, b ? 'true' : 'false'); } catch(e){}
    }

    var DEATH_RX  = /死んだ|死亡|息絶え|絶命|事切れ|骨と皮|皮と骨|食われた|肉片|首が[^。\n]{0,5}飛|心臓を[^。\n]{0,5}貫/;
    var DYING_RX  = /瀕死|虫の息|血の海|致命傷|意識が薄れ|呼吸が浅く|もう保たない/;
    var KO_RX     = /気絶|失神|意識を失|昏倒|崩れ落ち|意識が遠の/;
    var SILENT_RX = /口を縫われ|声が出せ|声を奪わ|猿轡|呪縛|喉を潰さ|口を塞がれ/;

    function inferStateByKeyword(name, narrative){
      if (!narrative) return null;
      var idx = narrative.indexOf(name);
      if (idx < 0) return null;
      var passage = narrative.substring(Math.max(0, idx - 60), Math.min(narrative.length, idx + 200));
      var st = { alive: true, conscious: true, canSpeak: true, canAct: true, hpEstimate: 80, condition: '', reason: 'keyword' };
      if (DEATH_RX.test(passage)){
        st.alive = false; st.conscious = false; st.canSpeak = false; st.canAct = false;
        st.hpEstimate = 0; st.condition = '死亡';
      } else if (DYING_RX.test(passage)){
        st.hpEstimate = 5; st.condition = '瀕死'; st.canAct = false;
      } else if (KO_RX.test(passage)){
        st.conscious = false; st.canSpeak = false; st.canAct = false;
        st.hpEstimate = 20; st.condition = '気絶';
      }
      if (SILENT_RX.test(passage)){
        st.canSpeak = false;
        if (!st.condition) st.condition = '発声不可';
      }
      return st;
    }

    function buildInferPrompt(narrative, names){
      var sys = [
        'あなたは TRPG ゲームマスターです。直前の narrative を読み、各キャラクターの現在の状態を JSON 配列で推論してください。',
        '',
        '【出力フォーマット — 厳守】',
        '[{"name":"キャラ名","alive":true,"conscious":true,"canSpeak":true,"canAct":true,"hpEstimate":80,"condition":"無傷","reason":"narrative の根拠1行"}]',
        '',
        '・alive=false の場合、conscious/canSpeak/canAct もすべて false に。hpEstimate=0',
        '・気絶しているなら conscious=false, canSpeak=false, canAct=false',
        '・声を奪われている (猿轡/呪縛/喉を潰される) なら canSpeak=false',
        '・narrative に登場していないキャラは前回状態を維持する想定で「変化なし」相当の値を返す',
        '・出力は JSON 配列のみ。前後に説明文・コードフェンス禁止。'
      ].join('\n');
      var user = [
        '【narrative】',
        narrative,
        '',
        '【推論対象キャラクター】',
        JSON.stringify(names)
      ].join('\n');
      return { sys: sys, user: user };
    }

    function safeParseJsonArray(text){
      if (!text) return null;
      var s = String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
      try { return JSON.parse(s); } catch(e){}
      var lo = s.indexOf('['), hi = s.lastIndexOf(']');
      if (lo >= 0 && hi > lo){
        var t = s.slice(lo, hi + 1);
        try { return JSON.parse(t); } catch(e){}
      }
      return null;
    }

    // v292-D fix9: state transition の severity rank.
    //   旧 v264-266 相当 — 死亡/負傷の永続化のため、
    //   condition は severity を下げる方向の遷移を block する。
    var SEV_RANK = {
      '': 0, '無傷': 0,
      '軽傷': 1, '発声不可': 1,
      '重傷': 2,
      '気絶': 3,
      '瀕死': 4,
      '死亡': 5
    };
    function sevOf(cond){
      if (cond == null) return 0;
      var v = SEV_RANK[cond];
      return (typeof v === 'number') ? v : 0;
    }

    function applyInferred(arr){
      if (!arr || !Array.isArray(arr) || !window.S || !S.cast) return 0;
      var n = 0;
      function findChar(name){
        if (!name) return null;
        if (S.cast.hero && S.cast.hero.name === name) return S.cast.hero;
        var npcs = S.cast.npcs || [];
        for (var i = 0; i < npcs.length; i++){
          if (npcs[i] && npcs[i].name === name) return npcs[i];
        }
        return null;
      }
      arr.forEach(function(it){
        if (!it || !it.name) return;
        var c = findChar(it.name);
        if (!c) return;
        c.state = c.state || {};
        var prev = c.state;

        // v292-D fix9 (旧 v264-266 相当): 死亡/負傷の永続化
        //   LLM は narrative に登場していないキャラに対しても default
        //   ("alive":true,"hpEstimate":80,"condition":"無傷") を返すことが多く、
        //   前ターンで死亡/瀕死だったキャラが「復活」してしまう。
        //   state 遷移を monotonic に固定する:
        //     - alive: false → true への遷移を禁止 (永続死亡)
        //     - canSpeak: false → true への遷移を禁止 (失声/呪縛/猿轡の永続)
        //     - condition: severity を下げる方向の遷移を禁止
        //     - hpEstimate: 急回復 (+5/turn 超) を抑制

        // (1) 既に alive=false なら、以降の上書きは原則ブロック
        if (prev.alive === false){
          prev.alive      = false;
          prev.conscious  = false;
          prev.canSpeak   = false;
          prev.canAct     = false;
          prev.hpEstimate = 0;
          if (sevOf(prev.condition) < SEV_RANK['死亡']) prev.condition = '死亡';
          if (typeof it.reason === 'string') prev.reasonV259 = it.reason;
          prev.lastInferTurn = (S.turns || []).length;
          n++;
          return;
        }

        // (2) alive=false への新規遷移は無条件で許可。他フラグも強制 false に統一。
        if (it.alive === false){
          prev.alive      = false;
          prev.conscious  = false;
          prev.canSpeak   = false;
          prev.canAct     = false;
          prev.hpEstimate = 0;
          prev.condition  = '死亡';
          if (typeof it.reason === 'string') prev.reasonV259 = it.reason;
          prev.lastInferTurn = (S.turns || []).length;
          n++;
          return;
        }

        // (3) 生存中の更新: severity は下げない、急回復は抑制
        if (typeof it.alive === 'boolean') prev.alive = it.alive;

        if (typeof it.conscious === 'boolean') prev.conscious = it.conscious;

        if (typeof it.canSpeak === 'boolean'){
          // 失声系は永続。回復は revive() 経由のみ。
          if (prev.canSpeak === false){
            // keep false
          } else {
            prev.canSpeak = it.canSpeak;
          }
        }

        if (typeof it.canAct === 'boolean') prev.canAct = it.canAct;

        if (typeof it.hpEstimate === 'number'){
          var pHp = (typeof prev.hpEstimate === 'number') ? prev.hpEstimate : 80;
          // 回復は最大 +5/turn まで。減少は無制限。
          if (it.hpEstimate > pHp + 5) prev.hpEstimate = pHp + 5;
          else                          prev.hpEstimate = it.hpEstimate;
        }

        if (typeof it.condition === 'string'){
          // severity が下がる方向 (例: 瀕死 → 無傷) は無視。同等以上なら更新。
          if (sevOf(it.condition) >= sevOf(prev.condition)){
            prev.condition = it.condition;
          }
        }

        if (typeof it.reason === 'string') prev.reasonV259 = it.reason;
        prev.lastInferTurn = (S.turns || []).length;
        n++;
      });
      if (n > 0){
        try { if (S.save) (typeof S.saveC==='function'?S.saveC('features.inferState'):S.save()); } catch(e){}
      }
      return n;
    }

    // v292-D fix9: 死亡/負傷を明示的に解除するデバッグヘルパー。
    //   ゲームリセット時や手動修正用。
    //   window.__v292.stateInference.revive(name) で呼ぶ。
    //   name を省略すると全キャラを revive。
    function revive(name){
      if (!window.S || !S.cast) return 0;
      var targets = [];
      if (S.cast.hero && (!name || S.cast.hero.name === name)) targets.push(S.cast.hero);
      (S.cast.npcs || []).forEach(function(c){
        if (c && (!name || c.name === name)) targets.push(c);
      });
      var n = 0;
      targets.forEach(function(c){
        if (!c.state) return;
        c.state.alive      = true;
        c.state.conscious  = true;
        c.state.canSpeak   = true;
        c.state.canAct     = true;
        c.state.hpEstimate = 80;
        c.state.condition  = '';
        c.state.reasonV259 = 'manual revive';
        n++;
      });
      if (n > 0){
        try { if (S.save) (typeof S.saveD==='function'?S.saveD('features.revive'):S.save()); } catch(e){}
        try {
          if (typeof UI !== 'undefined' && UI && typeof UI.renderAll === 'function') UI.renderAll();
        } catch(e){}
      }
      console.log(TAG, 'revived', n, 'char(s)' + (name ? ' (' + name + ')' : ''));
      return n;
    }

    function buildInferStateBlock(){
      try {
        if (!window.S || !S.cast) return '';
        var lines = ['# 🩻 現在のキャラクター状態 (v259 GM 推論)', ''];
        var any = false;
        function describe(c, role){
          if (!c || !c.name || !c.state) return;
          var st = c.state;
          if (st.alive === undefined && st.condition === undefined) return;
          any = true;
          var tag = '';
          if (st.alive === false) tag = ' [死亡]';
          else if (st.condition === '瀕死') tag = ' [瀕死]';
          else if (st.conscious === false) tag = ' [気絶]';
          else if (st.canSpeak === false) tag = ' [発声不可]';
          lines.push('- **' + c.name + '** (' + role + ')' + tag);
          var info = [];
          if (typeof st.hpEstimate === 'number') info.push('HP≈' + st.hpEstimate);
          if (st.condition) info.push(st.condition);
          if (st.canSpeak === false) info.push('話せない');
          if (st.canAct === false)   info.push('行動不能');
          if (info.length) lines.push('  状態: ' + info.join(' / '));
        }
        if (S.cast.hero) describe(S.cast.hero, '主人公');
        (S.cast.npcs || []).forEach(function(n){ describe(n, 'NPC'); });
        if (!any) return '';
        lines.push('');
        lines.push('## 状態厳守ルール');
        lines.push('- 死亡したキャラに台詞を発言させない (canSpeak=false → dialogue から除外)');
        lines.push('- 気絶/瀕死/発声不可のキャラは「……」「(声にならない呻き)」程度に留める');
        lines.push('- 行動不能 (canAct=false) のキャラに能動的な動作を取らせない');
        return lines.join('\n');
      } catch(e){ return ''; }
    }

    function decorateCards(){
      try {
        if (!window.S || !S.cast) return;
        var cards = document.querySelectorAll('#npcList .npc-card, .hero-card, [data-char-card]');
        if (!cards || !cards.length) return;
        function findStateByName(name){
          if (!name) return null;
          if (S.cast.hero && S.cast.hero.name === name) return S.cast.hero.state || null;
          var npcs = S.cast.npcs || [];
          for (var i = 0; i < npcs.length; i++){
            if (npcs[i] && npcs[i].name === name) return npcs[i].state || null;
          }
          return null;
        }
        cards.forEach(function(card){
          var nameEl = card.querySelector('[data-f="name"], .char-name');
          var name = '';
          if (nameEl){
            name = (nameEl.value || nameEl.textContent || '').trim();
          }
          if (!name) return;
          var st = findStateByName(name);
          if (!st) return;
          if (st.alive === false){
            card.style.opacity = '0.4';
            card.style.filter = 'grayscale(1)';
          } else if (st.condition === '瀕死'){
            card.style.opacity = '0.7';
            card.style.filter = '';
          } else if (st.conscious === false){
            card.style.opacity = '0.6';
            card.style.filter = '';
          } else {
            card.style.opacity = '';
            card.style.filter = '';
          }
        });
      } catch(e){
        console.warn(TAG, 'decorateCards err:', e && e.message);
      }
    }

    var lastInferredTurn = -1;
    function maybeInfer(){
      try {
        if (!isEnabled()) return;
        if (!window.S || !S.cast || !Array.isArray(S.turns)) return;
        var turns = S.turns;
        if (!turns.length) return;
        var curTurnIdx = turns.length - 1;
        if (curTurnIdx === lastInferredTurn) return;
        var last = turns[curTurnIdx];
        if (!last || !last.narrative) return;
        lastInferredTurn = curTurnIdx;

        var names = [];
        if (S.cast.hero && S.cast.hero.name) names.push(S.cast.hero.name);
        (S.cast.npcs || []).forEach(function(n){ if (n && n.name) names.push(n.name); });
        if (!names.length) return;

        var narrative = last.narrative;

        var fallbackApplied = 0;
        names.forEach(function(name){
          var st = inferStateByKeyword(name, narrative);
          if (st){
            applyInferred([Object.assign({ name: name }, st)]);
            fallbackApplied++;
          }
        });

        if (typeof Api !== 'object' || !Api || typeof Api.call !== 'function') return;

        var pr = buildInferPrompt(narrative, names);
        Api.call(pr.sys, pr.user, 1000).then(function(r){
          if (!r || !r.text) return;
          var arr = safeParseJsonArray(r.text);
          if (!arr){
            console.log(TAG, 'LLM parse failed; fallback already applied (' + fallbackApplied + ')');
            return;
          }
          var n = applyInferred(arr);
          console.log(TAG, 'inferred', n, 'chars (LLM)');
          decorateCards();
          try {
            if (typeof UI !== 'undefined' && UI && typeof UI.renderAll === 'function'){
              UI.renderAll();
            }
          } catch(e){}
        }).catch(function(e){
          console.warn(TAG, 'LLM error:', e && e.message);
        });
      } catch(e){
        console.warn(TAG, 'maybeInfer err:', e && e.message);
      }
    }

    function register(){
      if (Array.isArray(UI && UI._renderHooks)){
        UI._renderHooks.push(function stateInferenceHook(){
          decorateCards();
          maybeInfer();
        });
      } else {
        console.warn(TAG, 'UI._renderHooks missing — feature disabled');
        return;
      }
      if (Array.isArray(Planner && Planner._extensions)){
        Planner._extensions.push(function stateInferExt(ctx){
          try {
            if (!isEnabled()) return ctx.sys;
            var block = buildInferStateBlock();
            if (!block) return ctx.sys;
            if (ctx.sys && ctx.sys.indexOf('# 🩻 現在のキャラクター状態') >= 0) return ctx.sys;
            return (ctx.sys || '') + '\n\n' + block;
          } catch(e){ return ctx.sys; }
        });
      }

      window.__v292 = window.__v292 || {};
      window.__v292.stateInference = {
        isEnabled: isEnabled,
        setEnabled: setEnabled,
        inferStateByKeyword: inferStateByKeyword,
        buildInferStateBlock: buildInferStateBlock,
        decorateCards: decorateCards,
        maybeInfer: maybeInfer,
        // v292-D fix9: 死亡/負傷の永続化を解除するヘルパー
        revive: revive,
        sevOf: sevOf
      };
      console.log(TAG, 'registered (toggle=' + (isEnabled() ? 'ON' : 'OFF') +
                  '; default OFF — enable via window.__v292.stateInference.setEnabled(true))');
    }

    whenReady(register);
  })();

  // ====================================================================
  // 11. dialogue_layout (Phase 4-C — restored from v101)
  // 目的: PC 横並び 2 列 (会話ログ + 展開の描写) / スマホ縦 50/50。
  //       narrative から「name「dialogue」と言/答/叫…」を抽出して
  //       左カラムに speaker + avatar カードで表示。
  // 旧パッチ: v101 (UI.renderAll / UI.appendTurn wrap) → v292 _renderHooks に変換
  // hook 使用: UI._renderHooks (毎 turn render 後にカラム再生成)
  // 設計憲法準拠:
  //   - wrap なし (UI._renderHooks.push のみ)
  //   - setInterval watchdog なし (whenReady の 1 回 init)
  //   - state は S.turns 直参照 (window.S は base が alias 済み)
  //   - DOM 再構築は #content-cols が無いときだけ 1 度
  // ====================================================================
  (function dialogueLayout(){
    var TAG = '[v292:dialogue_layout]';
    var INITIALIZED = false;

    /* --- CSS 注入 (v101 css string をほぼそのまま) --- */
    function injectCss(){
      if (document.getElementById('dialogueLayoutCss')) return;
      var css = ''
        // PC 横並び (>= 761px)
        + '@media (min-width: 761px){'
        +   'body{max-width:1200px !important}'
        +   '#content-cols{display:flex;flex:1;gap:12px;padding:12px;min-height:0;overflow:hidden}'
        +   '#dialogue-col{flex:1 1 50%;display:flex;flex-direction:column;'
        +     'background:rgba(160,138,240,.04);border:1px solid var(--border);'
        +     'border-radius:12px;overflow:hidden}'
        +   '#narrative-col{flex:1 1 50%;display:flex;flex-direction:column;'
        +     'background:var(--s1);border:1px solid var(--border);'
        +     'border-radius:12px;overflow:hidden}'
        +   '#dialogue-col .col-hdr,#narrative-col .col-hdr{'
        +     'padding:8px 14px;font-size:12px;font-weight:600;color:var(--dim);'
        +     'border-bottom:1px solid var(--border);flex:0 0 auto;'
        +     'display:flex;justify-content:space-between;align-items:center}'
        +   '.col-hdr-sub{font-weight:400;opacity:0.7;font-size:11px}'
        +   '#dialogue-stream{flex:1;overflow-y:auto;padding:10px;'
        +     'display:flex;flex-direction:column;gap:8px}'
        +   '#narrative-col #story{flex:1;overflow-y:auto;padding:16px}'
        +   'body{display:flex;flex-direction:column;height:100dvh;max-height:100dvh}'
        + '}'
        // モバイル縦 50/50 (<= 760px) — body.v292-mobile クラスで適用
        + '@media (max-width:760px){'
        +   'body.v292-mobile{height:100dvh;max-height:100dvh;overflow:hidden;'
        +     'display:flex;flex-direction:column}'
        +   'body.v292-mobile #content-cols{flex:1 1 auto;min-height:0;'
        +     'display:flex;flex-direction:column;gap:4px;padding:4px}'
        +   'body.v292-mobile #narrative-col{flex:1 1 50%;min-height:0;max-height:50%;'
        +     'display:flex;flex-direction:column;border:1px solid var(--border);'
        +     'border-radius:8px;overflow:hidden;order:1}'
        +   'body.v292-mobile #dialogue-col{flex:1 1 50%;min-height:0;max-height:50%;'
        +     'display:flex;flex-direction:column;background:rgba(160,138,240,.04);'
        +     'border:1px solid var(--border);border-radius:8px;overflow:hidden;order:2}'
        +   'body.v292-mobile #narrative-col #story,'
        +     'body.v292-mobile #dialogue-stream{flex:1;overflow-y:auto;padding:8px}'
        +   'body.v292-mobile #dialogue-stream{display:flex;flex-direction:column;gap:6px}'
        + '}'
        // dialogue card 共通スタイル
        + '.v292-dlg-card{display:flex;gap:8px;align-items:flex-start;padding:8px;'
        +   'background:var(--s2);border-radius:10px;border-left:3px solid var(--say)}'
        + '.v292-dlg-card.hero-card{border-left-color:var(--acc)}'
        + '.v292-dlg-card .dlg-av{width:40px;height:40px;flex:0 0 40px;border-radius:50%;'
        +   'background:#333;display:flex;align-items:center;justify-content:center;'
        +   'overflow:hidden;font-size:18px;color:var(--dim)}'
        + '.v292-dlg-card .dlg-av img{width:100%;height:100%;object-fit:cover}'
        + '.v292-dlg-card .dlg-body{flex:1;min-width:0}'
        + '.v292-dlg-card .dlg-name{font-size:11px;color:var(--say);'
        +   'font-weight:600;margin-bottom:2px}'
        + '.v292-dlg-card.hero-card .dlg-name{color:var(--acc)}'
        + '.v292-dlg-card .dlg-text{font-size:14px;color:var(--tx);'
        +   'line-height:1.5;word-break:break-word}';
      var st = document.createElement('style');
      st.id = 'dialogueLayoutCss';
      st.textContent = css;
      document.head.appendChild(st);
    }

    /* --- DOM 再構築: #story を #narrative-col で囲み、隣に #dialogue-col を作る --- */
    function restructure(){
      if (document.getElementById('content-cols')) return; // 既に構築済み
      var story = document.getElementById('story');
      if (!story || !story.parentNode) return;

      var wrap = document.createElement('div');
      wrap.id = 'content-cols';

      var dCol = document.createElement('div');
      dCol.id = 'dialogue-col';
      dCol.innerHTML =
        '<div class="col-hdr">会話ログ <span class="col-hdr-sub">キャラクターの発言</span></div>'
        + '<div id="dialogue-stream"></div>';

      var nCol = document.createElement('div');
      nCol.id = 'narrative-col';
      nCol.innerHTML =
        '<div class="col-hdr">展開の描写 <span class="col-hdr-sub">物語の進行・記録</span></div>';

      story.parentNode.insertBefore(wrap, story);
      wrap.appendChild(dCol);
      wrap.appendChild(nCol);
      nCol.appendChild(story); // story を narrative-col の中に移動

      // モバイルクラスのトグル (resize は 1 回だけ listener 登録)
      function updateMobileClass(){
        if (window.innerWidth <= 760) document.body.classList.add('v292-mobile');
        else document.body.classList.remove('v292-mobile');
      }
      updateMobileClass();
      window.addEventListener('resize', updateMobileClass);
    }

    /* --- 補助関数 --- */
    function getState(){
      try {
        if (typeof S !== 'undefined' && S) return S;
        return JSON.parse(localStorage.getItem(window.__chr6Key ? window.__chr6Key() : 'chr6') || '{}');
      } catch(e){ return {}; }
    }

    function isHero(name){
      if (!name) return false;
      var st = getState();
      var h = ((st.cast || {}).hero || {}).name;
      return !!(h && (h === name || name.indexOf(h) !== -1));
    }

    function avatarUrlLocal(name, desc, gender){
      if (!name) return '';
      var prompt = 'anime portrait of ';
      prompt += (gender === '男性') ? 'a young man, ' : 'a young woman, ';
      prompt += name + ', ';
      if (desc){
        var d = String(desc).replace(/^性別:\s*[男女][性]?[。、]?/, '').slice(0, 60);
        prompt += d + ', ';
      }
      prompt += 'character portrait, head and shoulders, visible clothing, detailed face, dark fantasy, dim moody lighting, muted desaturated colors, dark shadowy background, pale skin, somber gothic horror atmosphere, high quality'; /* v292Dfix285: 顔アップ緩和+服が見える(リナ基準) */
      var seed = 0;
      for (var i = 0; i < name.length; i++) seed = (seed * 31 + name.charCodeAt(i)) & 0x7fffffff;
      return 'https://image.pollinations.ai/prompt/' + encodeURIComponent(prompt) +
             '?width=384&height=384&seed=' + seed + '&nologo=true&model=flux';
    }

    function getAvatar(name){
      if (!name) return '';
      var st = getState();
      var cast = st.cast || {};
      // v292-D fix7: avatarUrl は index.html の IIFE 内 local function で
      //   window に露出してないので、ローカル実装 avatarUrlLocal を使う。
      //   Pollinations URL は name+desc+gender から決定的なので、⟳ 未クリックでも
      //   ⟳ 済みと同じ URL が出る後方互換。
      function genUrl(c){
        try { return avatarUrlLocal(c.name || '', c.desc || '', c.gender || ''); }
        catch(e){ return ''; }
      }
      if (cast.hero && cast.hero.name === name){
        return cast.hero.avatar || genUrl(cast.hero);
      }
      var npcs = cast.npcs || [];
      if (Array.isArray(npcs)){
        for (var i = 0; i < npcs.length; i++){
          var n = npcs[i];
          if (n && n.name && (n.name === name || name.indexOf(n.name) !== -1)){
            return n.avatar || genUrl(n);
          }
        }
      }
      return '';
    }

    function escHtml(s){
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    /* --- narrative から (speaker, dialogue) を抽出 --- */
    function extractDialogues(narrSrc, turn){
      if (!narrSrc) return [];
      var src = Array.isArray(narrSrc) ? narrSrc.join('\n') : String(narrSrc);
      // v292-D fix4 (bug #2): Markdown bold (**) を strip して Pattern A/B/C 全部で
      // 「**「セリフ」**」のような装飾付き dialogue を拾えるようにする。
      // src はマッチ用のローカル変数なので display 側に影響しない。
      src = src.replace(/\*\*/g, '');
      var out = [];
      var seen = Object.create(null);
      function hasText(text){
        for (var k in seen){ if (k.indexOf('|' + text) === k.length - text.length - 1) return true; }
        return false;
      }
      function pushUnique(speaker, text, isHero){
        var k = (speaker||'') + '|' + text;
        if (seen[k]) return;
        // 同 text が既に他 speaker で取れていれば、speaker 空のものは破棄
        if (!speaker && hasText(text)) return;
        seen[k] = true;
        var item = { speaker: speaker, text: text };
        if (isHero) item.isHero = true;
        out.push(item);
      }
      // 既知キャラ名リストを構築
      // v292-D fix3: const S は window にバインドされないため、bare S を最初に試す
      // (castLock 等他 feature と同じ安全パターン)
      var cast = {};
      var names = [];
      try {
        /* ★fix551(2026-07-25・features.js 分類1「純粋な状態取得」): 正式API(fix539)を先頭に。
           以降の経路(lexical S → window.S)はそのまま。**追加のみ**で挙動は変わらない。 */
        var st = (function(){ try { var a = window.__chronicleGetState ? window.__chronicleGetState('features') : null; if (a) return a; } catch(e){} return null; })()
               || ((typeof S !== 'undefined' && S) ? S
               : (typeof window !== 'undefined' && window.S) ? window.S
               : null);
        if (st && st.cast) cast = st.cast;
        if (cast.hero && cast.hero.name) names.push(cast.hero.name);
        if (Array.isArray(cast.npcs)) {
          cast.npcs.forEach(function(n){ if (n && n.name) names.push(n.name); });
        }
      } catch(e) {}
      var namePat = names
        .filter(function(n){ return n && n.length > 0; })
        .map(function(n){ return n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); })
        .join('|');
      // v292-D fix4 (bug #1): SAY モードで playerText のエコーを抑止。
      // renderStream 側が addCard('主人公', t.playerText) で先に hero カードを描画するため、
      // narrative 内の同一 dialogue を pattern A/B/C/fallback で拾い直すと重複表示になる。
      // seen に pre-seed して pushUnique/hasText が skip するよう仕込む。
      if (turn && turn.inputType === 'SAY' && turn.playerText) {
        var pt = String(turn.playerText).trim();
        if (pt) {
          seen['|' + pt] = true;
          seen['主人公|' + pt] = true;
          var heroName = cast.hero && cast.hero.name;
          if (heroName && heroName !== '主人公') seen[heroName + '|' + pt] = true;
        }
      }
      // パターン A: name「dialogue」と言/答/叫/問/呼/応/笑/囁/吐/怒鳴/命...
      var rxA = /([一-鿿ぁ-ゖァ-ヺ々ー・]+?)(?:は|が|の)?「([^「」]+?)」(?:と[^」]*?(?:言|答|命|叫|問|呼|尋|応|返|笑|囁|吐|怒鳴))/g;
      var m;
      while ((m = rxA.exec(src))){
        pushUnique((m[1] || '').trim(), (m[2] || '').trim());
      }
      // パターン B (v292-D): 既知名直後の「dialogue」(suffix 不要)
      if (namePat){
        var rxB = new RegExp('(?:^|\\n|。|、|」|\\s)(' + namePat + ')(?:は|が|の)?「([^「」]+?)」', 'g');
        while ((m = rxB.exec(src))){
          pushUnique(m[1].trim(), m[2].trim());
        }
      }
      // パターン C (v292-D): speaker 名なし bare dialogue
      // aidungeon_style の極端な省略で「「ここは……どこ？」言葉は～」のような
      // 完全に bare な発話が出る。直前 150 chars 内で最後に言及された
      // 既知名 (or 彼/彼女) から speaker を推測する。
      var rxC = /(?:^|[\n。、！？])「([^「」]{2,80})」/g;
      while ((m = rxC.exec(src))){
        var dlg = m[1].trim();
        if (hasText(dlg)) continue;
        // v292Dfix89: skip non-speech quotes — 「X」という事実 / のような / みたいな 等は
        // 引用・概念であって発話ではないので会話ログに出さない。
        var __afterC = src.slice(m.index + m[0].length, m.index + m[0].length + 10);
        if (/^(?:という(?:事実|言葉|もの|こと|名前?|概念|感覚|感じ|気持ち|思い|考え|意味|響き|噂|話|風|点|わけ|の)|といった(?:もの|こと)|のような|のように|みたいな|みたいに|的な)/.test(__afterC)) continue;
        var pos = m.index;
        var preStart = Math.max(0, pos - 150);
        var preContext = src.substring(preStart, pos);
        var speaker = '';
        if (namePat){
          var nameRx = new RegExp('(' + namePat + ')', 'g');
          var lastMatch = null, nm;
          while ((nm = nameRx.exec(preContext))) lastMatch = nm[1];
          if (lastMatch) speaker = lastMatch;
        }
        // 名前が見つからなければ「彼女/彼」を hero/npc[0] で簡易解決
        if (!speaker){
          if (/彼女/.test(preContext) && cast.hero && cast.hero.name) speaker = cast.hero.name;
          else if (/彼[^女]/.test(preContext)){
            if (cast.npcs && cast.npcs[0] && cast.npcs[0].name) speaker = cast.npcs[0].name;
            else if (cast.hero && cast.hero.name) speaker = cast.hero.name;
          }
        }
        pushUnique(speaker, dlg);
      }
      // フォールバック: SAY 入力時、最初の鉤括弧を主人公の台詞として拾う
      if (out.length === 0 && turn && turn.inputType === 'SAY' && turn.playerText){
        var q = src.match(/「([^「」]+?)」/);
        var __heroName2 = (cast.hero && cast.hero.name) ? cast.hero.name : '主人公';
        if (q) pushUnique(__heroName2, q[1], true);
      }
      // v292Dfix89: stable reading order — sort extracted dialogue by first
      // occurrence in source so the log matches narrative order (Pattern A/B/C
      // run in pattern order, not text order) and stays stable as turns grow.
      out.sort(function(a,b){
        var ia = src.indexOf(a.text); if (ia === -1) ia = Number.MAX_SAFE_INTEGER;
        var ib = src.indexOf(b.text); if (ib === -1) ib = Number.MAX_SAFE_INTEGER;
        return ia - ib;
      });
      return out;
    }

    /* --- 1 ターン分の dialogue cards を stream に描画 --- */
    function addCard(speaker, text, isHeroFlag){
      var stream = document.getElementById('dialogue-stream');
      if (!stream) return;
      var av = getAvatar(speaker);
      var avHtml = av
        ? '<img src="' + escHtml(av) + '" alt="' + escHtml(speaker) + '" loading="lazy"'
          + ' onerror="this.parentNode.textContent=String.fromCharCode(63)">'
        : '?';
      var card = document.createElement('div');
      card.className = 'v292-dlg-card' + (isHeroFlag ? ' hero-card' : '');
      card.innerHTML =
        '<div class="dlg-av">' + avHtml + '</div>'
        + '<div class="dlg-body">'
        +   '<div class="dlg-name">' + escHtml(speaker || '???') + '</div>'
        +   '<div class="dlg-text">' + escHtml(text) + '</div>'
        + '</div>';
      stream.appendChild(card);
    }

    /* --- 全 turns を回して dialogue-stream を再構築 --- */
    function renderStream(){
      if (window.__v292ConvlogSolo) return;   // v292Dfix200: fix66 が唯一の書き手
      var stream = document.getElementById('dialogue-stream');
      if (!stream) return;
      stream.innerHTML = '';
      var st = getState();
      var turns = st.turns || [];
      for (var i = 0; i < turns.length; i++){
        var t = turns[i];
        if (!t) continue;
        // SAY モードでプレイヤーの直接発言があれば主人公カードを先に
        if (t.playerText && t.inputType === 'SAY'){
          var __heroName1 = (st && st.cast && st.cast.hero && st.cast.hero.name) ? st.cast.hero.name : '主人公';
          addCard(__heroName1, t.playerText, true);
        }
        var ds = extractDialogues(t.narrative, t);
        for (var j = 0; j < ds.length; j++){
          var d = ds[j];
          addCard(d.speaker, d.text, d.isHero || isHero(d.speaker));
        }
      }
      stream.scrollTop = stream.scrollHeight;
    }

    function register(){
      try {
        injectCss();
        restructure();
        renderStream(); // 初回描画
        INITIALIZED = true;
      } catch(e){
        console.warn(TAG, 'init err:', e && e.message);
        return;
      }

      // 毎ターン render 後に dialogue-stream を更新
      if (Array.isArray(UI && UI._renderHooks)){
        UI._renderHooks.push(function dialogueLayoutHook(/* turn */){
          if (!INITIALIZED) return;
          try { renderStream(); }
          catch(e){ console.warn(TAG, 'render err:', e && e.message); }
        });
      } else {
        console.warn(TAG, 'UI._renderHooks missing — dialogue stream will not update');
      }

      window.__v292 = window.__v292 || {};
      window.__v292.dialogueLayout = {
        renderStream: renderStream,
        restructure: restructure,
        extractDialogues: extractDialogues
      };
      console.log(TAG, 'registered (PC 2-col + mobile vsplit; hooked into UI._renderHooks)');
    }

    whenReady(register);
  })();

  // ====================================================================
  // 12. aidungeon_style (Phase 4-C — port of v228)
  // 目的: AI Dungeon 級の没入描写ルール (五感・身体感覚・断片セリフ・POV 切替) を
  //       sys prompt に注入。v228 は fetch wrap で同等のことをしていたので、
  //       v292 では PromptRegistry に静的テキストとして登録する。
  // 旧パッチ: v228 (fetch wrap on every API call) → PromptRegistry に統合
  // hook 使用: PromptRegistry.add (priority=40 style/voice hint)
  //            + _extensions fallback (PromptRegistry が読まれないケース保険)
  // toggle: localStorage 'v292_aidungeon_style' で ON/OFF (デフォルト ON)
  // ====================================================================
  (function aidungeonStyle(){
    var TAG = '[v292:aidungeon_style]';
    var LS_KEY = 'v292_aidungeon_style';

    function isEnabled(){
      try { return localStorage.getItem(LS_KEY) !== 'false'; }
      catch(e){ return true; }
    }

    function buildBlock(){
      return [
        '',
        '# 🎭 AI Dungeon 級の生々しい没入描写ルール',
        '',
        '## 1. 五感・身体感覚を物理的に描写',
        '- 拘束・接触: 「鎖が肉に食い込む」「縄が皮膚を擦る」「冷気が肌を刺す」のように、接触面の物理感を必ず書く',
        '- 内側の生体感覚: 「内側の肉壁が痙攣する」「血の気が引いていく」「胃の奥がせり上がる」など、観察者視点で冷静に',
        '- 呼吸・反応: 「呼吸が荒くなる」「喉から細い音が漏れる」「歯がカチカチ鳴る」',
        '',
        '## 2. 意識の朦朧と限界反応',
        '- 「意識が遠のく」「視界が霞む」「思考が断片化していく」',
        '- 限界の生理反応: 嘔吐 / 白目 / 気絶寸前 / 涙と唾液で潰れる声',
        '',
        '## 3. 弱々しい・断片的なセリフ',
        '- 点リーダー「……」で息切れと弱さを表現',
        '- 例: 「……やめて」「あ……っ」「ひっ……」「もう……許して……」',
        '- 声の物理化: 「声は嗚咽に変わり、もはや言葉になっていない」',
        '',
        '## 4. 心理状態の物理化 (感情 → 生理現象)',
        '- 「声がかすれ、涙が頬を伝う」「視線が定まらず瞳が震える」',
        '- 「指先が小刻みに痙攣する」「見るのも耐えられず目を背けた」',
        '',
        '## 5. 強制・被害者視点の状況描写',
        '- 「頭を掴まれ、無理やり顔を向けさせられる」「拒否できず見せつけられる」',
        '- 「視界を塞がれ、何が起きるか分からない恐怖に身を竦める」',
        '',
        '## 6. POV (視点) 切替で没入感を増す',
        '- 主人公以外の登場人物の視点も適宜挿入',
        '- 観察される側 ＋ 観察する側の双方向描写',
        '- 同じ瞬間を異なる人物の知覚から描く',
        '',
        '## 7. 環境・余波の描写',
        '- 「血まみれの床」「響く嗚咽」など空間に残る余波',
        '- 静けさと音、光と影のコントラスト',
        '',
        '## 必須ルール',
        '- 触覚 (接触面の物理) ＋ 生理反応 ＋ 断片セリフ ＋ 意識描写 の 4 層を毎ターン最低 1 回',
        '- 「縛られていた」「怖がっていた」のような状態説明だけで終えない',
        '- 必ず能動的・運動的描写 (「○○が○○に食い込む」「○○が○○を伝う」)',
        '- セリフは「……」を多用、息切れと弱さを表現',
        '- 1 場面 3〜5 文で情景・身体・感情・意識を多層化'
      ].join('\n');
    }

    function register(){
      if (!window.PromptRegistry || typeof PromptRegistry.add !== 'function'){
        console.warn(TAG, 'PromptRegistry missing — feature disabled');
        return;
      }
      // priority 40 = style hint。下げ目にして cast_lock (80) や npc_freedom (60)
      // よりは後に挿入させる。OFF 時は空文字で skip。
      PromptRegistry.add({
        key: 'aidungeon_style',
        priority: 40,
        get text(){ return isEnabled() ? buildBlock() : ''; }
      });

      // _extensions fallback (PromptRegistry が getter を解釈しない実装に保険)
      if (Array.isArray(Planner && Planner._extensions)){
        Planner._extensions.push(function aidungeonExt(ctx){
          try {
            if (!isEnabled()) return ctx.sys;
            if (ctx.sys && ctx.sys.indexOf('# 🎭 AI Dungeon 級の生々しい没入描写ルール') >= 0) {
              return ctx.sys; // 二重挿入回避
            }
            return (ctx.sys || '') + '\n' + buildBlock();
          } catch(e){ return ctx.sys; }
        });
      }

      window.__v292 = window.__v292 || {};
      window.__v292.aidungeonStyle = {
        isEnabled: isEnabled,
        setEnabled: function(b){
          try { localStorage.setItem(LS_KEY, b ? 'true' : 'false'); }
          catch(e){}
        },
        buildBlock: buildBlock
      };
      console.log(TAG, 'registered (toggle=' + (isEnabled() ? 'ON' : 'OFF') + ')');
    }

    whenReady(register);
  })();

  // ====================================================================
  // 13. gender_radio (v292-D fix6: 旧 v108 相当)
  // 目的: 設定 overlay に「女性 / 男性 / 未設定」ラジオを挿入。
  //       UI.randomFill を wrap して性別固定 random (名前/desc 女性用/男性用プール) を実現。
  // features.js 既存の readHeroGender / readNpcGender / writeGenderRadio はこの UI を探す reader。
  // ====================================================================
  (function genderRadio(){
    var TAG = '[v292:gender_radio]';
    var FNAMES_F = ['アリア','スピカ','エチカ','セシリア','ノエル','オリヴィア','ケイト','ローズ','クララ','ミコト'];
    var FNAMES_M = ['ノクス','シャドウ','ジャード','カイラス','イザク','ソーラ','ケンジ','タオラ','ジン','チオ'];
    var DESCS_F = ['18歳。意志が強い記録官見習い。','16歳。他人の感情に敏感。','20歳。踊り手。','17歳。天才的だが壊れやすい魔法使い。','少女のような外見の珍財ハンター。'];
    var DESCS_M = ['老齢の元兵士。皮肉屋。','15歳の魔法使い見習い。','真面目な役人。','無口だが仲間思いの元傭兵。'];
    function pick(a){ return a[Math.floor(Math.random()*a.length)]; }
    /* ■fixNGS（NPC_GENDER_POSITIONAL_SHIFT_ON_DELETE, offline candidate・未出荷）:
       NPC の性別を「保存済み localStorage の写しの並び順」で引かない。カードは毎回 S.cast.npcs から描かれ
       card.dataset.npcIdx が描画時の位置なので、その位置の **in-memory の NPC object** を使う（character_id があればそれを優先）。
       kill = localStorage v292DngsOff='1'（旧挙動）。 */
    function ngsOff(){ try { return localStorage.getItem('v292DngsOff') === '1'; } catch(e){ return false; } }
    function ngsArr(){ try { if (typeof S !== 'undefined' && S && S.cast && Array.isArray(S.cast.npcs)) return S.cast.npcs; } catch(e){} return null; }
    function ngsObjForCard(card, fallbackIdx){
      var arr = ngsArr(); if (!arr || !card) return null;
      var cid = card.getAttribute && card.getAttribute('data-ngs-cid');
      if (cid){ var hit = null, n = 0; for (var q = 0; q < arr.length; q++){ if (arr[q] && arr[q].character_id === cid){ hit = arr[q]; n++; } } if (n === 1) return hit; if (n > 1) return null; }
      var i = parseInt(card.getAttribute && card.getAttribute('data-npc-idx'), 10); if (!(i >= 0)) i = fallbackIdx;
      return (i >= 0 && arr[i]) ? arr[i] : null;
    }
    /* ★fix694: read/write ともこの document の権限キーへ固定。権限が無ければ触らない */
    function f694key(){ try { return window.__chr6WriteKey ? window.__chr6WriteKey() : (window.__chr6Key ? window.__chr6Key() : 'chr6'); } catch(e){ return null; } }
    function getCast(){ try { var k = f694key(); if (!k) return {}; return JSON.parse(localStorage.getItem(k) || '{}'); } catch(e){ return {}; } }
    function setCast(s){ try { var k = f694key(); if (!k) return; localStorage.setItem(k, JSON.stringify(s)); } catch(e){} }

    var __busy = false;
    function injectOnce(){
      if (__busy) return;
      __busy = true;
      try {
        var ov = document.getElementById('settingsOv');
        if (!ov || getComputedStyle(ov).display === 'none'){ __busy = false; return; }
        ov.querySelectorAll('.v292-grow').forEach(function(n){ n.remove(); });
        var heroDesc = ov.querySelector('#cfgHDesc');
        var heroName = ov.querySelector('#cfgHName');
        if (heroName){
          var heroRow = buildRow('主人公', 'hero', function(){ return ((getCast().cast || {}).hero || {}).gender || ''; });
          var anchor = heroDesc || heroName;
          if (anchor.parentNode) anchor.parentNode.insertBefore(heroRow, anchor.nextSibling);
        }
        ov.querySelectorAll('.npc-card').forEach(function(card, idx){
          var anchor = card.querySelector('textarea') || card.querySelector('input');
          if (!anchor) return;
          if (!ngsOff()){ try { var __o0 = ngsObjForCard(card, idx); if (__o0 && __o0.character_id) card.setAttribute('data-ngs-cid', String(__o0.character_id)); else card.removeAttribute('data-ngs-cid'); } catch(e){} }
          var npcRow = buildRow('NPC', 'npc' + idx, function(){
            if (!ngsOff()){ var __o = ngsObjForCard(card, idx); return (__o && __o.gender) || ''; }
            var n = ((getCast().cast || {}).npcs || [])[idx] || {};
            return n.gender || '';
          });
          if (anchor.parentNode) anchor.parentNode.insertBefore(npcRow, anchor.nextSibling);
        });
      } catch(e){ console.warn(TAG, e); }
      setTimeout(function(){ __busy = false; }, 100);
    }

    function buildRow(label, target, getter){
      var row = document.createElement('div');
      row.className = 'v292-grow';
      row.style.cssText = 'display:flex;gap:8px;align-items:center;margin:6px 0;flex-wrap:wrap';
      row.innerHTML =
        '<span style="font-size:11px;color:var(--dim);min-width:60px">' + label + '性別:</span>'
        + '<label style="font-size:12px;display:flex;align-items:center;gap:3px;cursor:pointer">'
        +   '<input type="radio" name="v108g_' + target + '" value="女性">女性</label>'
        + '<label style="font-size:12px;display:flex;align-items:center;gap:3px;cursor:pointer">'
        +   '<input type="radio" name="v108g_' + target + '" value="男性">男性</label>'
        + '<label style="font-size:12px;display:flex;align-items:center;gap:3px;cursor:pointer;opacity:.7">'
        +   '<input type="radio" name="v108g_' + target + '" value="">未設定</label>';
      var cur = getter() || '';
      row.querySelectorAll('input').forEach(function(r){
        if (r.value === cur) r.checked = true;
        r.addEventListener('change', function(){
          var s = getCast();
          s.cast = s.cast || {};
          if (target === 'hero'){
            s.cast.hero = s.cast.hero || {};
            s.cast.hero.gender = r.value;
          } else if (!ngsOff()) {
            /* fixNGS: 選んだ値（'' = 未設定を含む）をそのカードの in-memory object に入れる。localStorage の写しへ位置で直書きしない
               （確定は保存操作 = UI.saveSettings / fix351 commit が行う）。 */
            try { var __oc = ngsObjForCard(r.closest('.npc-card')); if (__oc) __oc.gender = r.value; } catch(e){}
            return;
          } else {
            // v292Dfix201b: index は記名時の値でなく変更時のDOM位置から取る（カード削除でズレるため）
            var i = parseInt(target.replace('npc', ''), 10);
            try {
              var __card = r.closest('.npc-card');
              if (__card){
                var __all = document.querySelectorAll('#npcList .npc-card');
                for (var __k = 0; __k < __all.length; __k++){ if (__all[__k] === __card){ i = __k; break; } }
              }
            } catch(__e){}
            s.cast.npcs = s.cast.npcs || [];
            if (!s.cast.npcs[i]) s.cast.npcs[i] = {};
            s.cast.npcs[i].gender = r.value;
          }
          setCast(s);
        });
      });
      return row;
    }

    function hookUI(){
      if (typeof UI !== 'object' || !UI || UI.__v292GR) return false;
      if (typeof UI.openSettings === 'function'){
        var orig = UI.openSettings.bind(UI);
        UI.openSettings = function(){
          var r = orig.apply(this, arguments);
          setTimeout(injectOnce, 150);
          setTimeout(injectOnce, 500);
          return r;
        };
      }
      if (typeof UI._renderNpcList === 'function'){
        var orig2 = UI._renderNpcList.bind(UI);
        UI._renderNpcList = function(){
          var r = orig2.apply(this, arguments);
          setTimeout(injectOnce, 100);
          return r;
        };
      }
      if (typeof UI.addNpc === 'function'){
        var orig3 = UI.addNpc.bind(UI);
        UI.addNpc = function(){
          var r = orig3.apply(this, arguments);
          setTimeout(injectOnce, 200);
          return r;
        };
      }
      if (typeof UI.saveSettings === 'function' && !UI.__v292GR_SS){
        var origSS = UI.saveSettings.bind(UI);
        UI.saveSettings = function(){
          // v292-D fix8: form の性別ラジオから gender を読んで S.cast に入れる。
          //   原本 saveSettings は cast.hero.name/desc と NPC name/desc/psych のみ書き込み、
          //   gender を touch しないので、ラジオ checked が失われていた。
          // v292Dfix201b: 性別が勝手に「未設定」へ戻るバグの根治。
          //   旧実装は (1) ラジオを v108g_npc{idx} の記名で引くため、カード削除/fix149自動掃除で
          //   indexがずれると null → '' 上書き＝未設定化 (2) origSSがnpcs配列を再構築するので
          //   ラジオ不在時の保険も無かった。新設計＝非破壊: チェック済みラジオが実在する時だけ
          //   その値を書く。無ければ保存前の名前→gender スナップショットから復元する。
          //   ユーザーが「未設定」を選んだ場合はそのラジオ(value='')がchecked＝意図として尊重される。
          var __gsnap = {};
          try {
            if (typeof S !== 'undefined' && S.cast){
              (S.cast.npcs || []).forEach(function(n){ if (n && n.name && n.gender !== undefined) __gsnap[n.name] = n.gender; });
              if (S.cast.hero && S.cast.hero.gender !== undefined) __gsnap['\u0000hero'] = S.cast.hero.gender;
            }
          } catch(e){}
          try {
            var hg = document.querySelector('input[name="v108g_hero"]:checked');
            if (typeof S !== 'undefined' && S.cast && S.cast.hero && hg){
              S.cast.hero.gender = hg.value;
            }
          } catch(e){}
          /* fixNGS: origSS（名前の無い NPC を filter で落とす）の **前に**、カードごとに「どの NPC object か」と選ばれている値を対にしておく。 */
          var __ngsPairs = null;
          if (!ngsOff()){
            try {
              __ngsPairs = [];
              document.querySelectorAll('#npcList .npc-card').forEach(function(card, idx){
                var o = ngsObjForCard(card, idx); if (!o) return;
                var gv = null; var rads = card.querySelectorAll('.v292-grow input[type="radio"]');
                for (var q = 0; q < rads.length; q++){ if (rads[q].checked){ gv = rads[q].value; break; } }
                __ngsPairs.push({ o: o, g: gv });
              });
            } catch(e){ __ngsPairs = null; }
          }
          var r = origSS.apply(this, arguments);
          if (__ngsPairs){
            try {
              if (typeof S !== 'undefined' && S.cast && S.cast.hero && S.cast.hero.gender === undefined && __gsnap['\u0000hero'] !== undefined){
                S.cast.hero.gender = __gsnap['\u0000hero'];
              }
              var arrNow = (typeof S !== 'undefined' && S.cast && Array.isArray(S.cast.npcs)) ? S.cast.npcs : [];
              /* 落とされた（名前の無い）NPC の object は配列に居ないので書かない。radio が無い（null）なら object の値をそのまま残す。 */
              __ngsPairs.forEach(function(pr){ if (pr.g !== null && arrNow.indexOf(pr.o) >= 0) pr.o.gender = pr.g; });
              if (typeof S !== 'undefined' && typeof S.save === 'function') (typeof S.saveD==='function'?S.saveD('features.npcGenderForm'):S.save());
            } catch(e){}
            return r;
          }
          // origSS が S.cast.npcs を rebuild した後、NPC ごとの gender を入れる
          try {
            if (typeof S !== 'undefined' && S.cast && S.cast.hero && S.cast.hero.gender === undefined && __gsnap['\u0000hero'] !== undefined){
              S.cast.hero.gender = __gsnap['\u0000hero'];
            }
            document.querySelectorAll('#npcList .npc-card').forEach(function(card, idx){
              if (typeof S !== 'undefined' && S.cast && S.cast.npcs && S.cast.npcs[idx]){
                var __gv = null;
                var __rads = card.querySelectorAll('.v292-grow input[type="radio"]');
                for (var __ri = 0; __ri < __rads.length; __ri++){ if (__rads[__ri].checked){ __gv = __rads[__ri].value; break; } }
                if (__gv !== null){ S.cast.npcs[idx].gender = __gv; }
                else if (__gsnap[S.cast.npcs[idx].name] !== undefined){ S.cast.npcs[idx].gender = __gsnap[S.cast.npcs[idx].name]; }
              }
            });
            if (typeof S !== 'undefined' && typeof S.save === 'function') (typeof S.saveD==='function'?S.saveD('features.npcGenderForm'):S.save());
          } catch(e){}
          return r;
        };
        UI.__v292GR_SS = true;
      }
      if (typeof UI.randomFill === 'function' && !UI.__v292GR_RF){
        var origRF = UI.randomFill.bind(UI);

        // v292-D fix7: 種を広げた gender 別プール (旧 v108 + α、姓名コンビ含む)
        var HERO_NAMES_F = [
          'アリア・フェイン','ソフィア・クレア','エリナ・ルーン','ユア・ミスト',
          'スピカ・ヴァレン','エチカ・モルガナ','セシリア・ノクト','ノエル・ヴェント',
          'オリヴィア・グレイ','ローズ・アルブ','クララ・ヴォルフ','ミコト・ハル',
          'リリス・ストーン','イリア・カノン','メリル・ダスク','カレン・ロウ',
          'ナノ・シュリ','フィオラ・ベル','エルザ・リム','ヴィオラ・ノヴァ',
          'シエル・ガラン','ティアナ・ペル','レイア・モルト','カミラ・セレナ'
        ];
        var HERO_NAMES_M = [
          'レン・ヴォルク','カイル・ドレイク','ファウスト・グリム','ゼイン・コルト',
          'ルカ・セルト','ノクス・ヴァイン','シャドウ・グレイ','ジャード・ロウ',
          'カイラス・ベル','イザク・ノクト','ソーラ・リム','ケンジ・アスタ',
          'タオラ・カノン','ジン・ヴォルフ','チオ・グリム','ヴォルガ・ハル',
          'アシュ・モル','ラギ・ダスク','レオ・ストーン','クロウ・ノヴァ',
          'カデル・フォン','エドガー・ヴェル','イグナス・ベル','ザイル・ペル'
        ];
        var HERO_DESCS_F = [
          '18歳の見習い記録官。慎重だが好奇心旺盛。秘密を抱えている。',
          '没落貴族の末裔。誇り高く、しかし孤独。居場所を求めている。',
          '行商人の娘。人懐っこいが目が鋭い。生き残るためなら何でもする。',
          '記憶を失った旅人。素性不明。断片的な過去が夢に現れる。',
          '魔法使いの助手。才能はあるが自信がない。師匠を探している。',
          '神殿の見習い司祭。真面目だが脆さを隠している。',
          '少女のような外見の珍財ハンター。鋭い直感を持つ。',
          '踊り手として旅をする旅芸人。本当の名前を隠している。',
          '貴族の影として育てられた暗殺者見習い。命令以外を知らない。',
          '記憶を売り買いする街で生きる17歳。自分の過去を取り戻したい。',
          '森の辺境に住む薬師の娘。動物と話せると噂される。'
        ];
        var HERO_DESCS_M = [
          '元傭兵の青年。無口だが仲間想い。過去に後悔がある。',
          '老齢の元兵士。皮肉屋。失った仲間を引きずる。',
          '15歳の魔法使い見習い。真面目で堅物。',
          '無口だが仲間思いの元傭兵。剣を捨てたばかり。',
          '若き隊商の主。算術に長け、危険を嗅ぎ分ける。',
          '失踪した王子の影武者。本物を知る者を探している。',
          '街を流れる旅楽士。歌と引き換えに情報を集める。',
          '禁忌の研究を続ける学者。代償として記憶を失いつつある。',
          '酒場の用心棒だった青年。理由あって街を出てきた。',
          '没落した家の三男坊。出世を諦め旅に出た。',
          '魔導書を盗んだ罪で追われる元神官。償いの旅の途中。'
        ];
        var NPC_NAMES_F = [
          'イルム','セイラ','ミア','フィーネ','エナ','ルカ','クレア','ノア',
          'ティナ','リア','カナ','エミ','レイ','サラ','ユキ','ハル',
          'ジア','ナナ','イヴ','メイ','ロザ','ヴェラ','エルナ','シズク','アシュ'
        ];
        var NPC_NAMES_M = [
          'カデル','ヴォルグ','ロイ','ガイア','ライ','カイ','テオ','ラフ',
          'ジン','クラウ','ダレン','レオン','ヴェル','ザイ','コル','ゲン',
          'ハイク','マル','レナ','ノル','オーレン','ベルゴ','カラム','ディオン','エヴァン'
        ];
        var NPC_DESCS_F = [
          '銀髪の少女。感情が読みにくく、言葉が少ない。',
          '神殿の見習い司祭。真面目だが脆さを隠している。',
          '少年のような外見の少女。素早く動き、嘘をつく。',
          '酒場の歌い手。客の秘密を集めている。',
          '路地裏に住む占い師。本当の力は別にある。',
          '宿屋の娘。明るいが家族の問題を抱えている。',
          '魔法学院の同期。優秀だが嫉妬深い。',
          '辺境の薬師。村人に慕われているが過去を隠す。',
          '元修道女。今は流浪の癒し手として旅をしている。',
          '盗賊団の紅一点。気まぐれだが情に脆い。'
        ];
        var NPC_DESCS_M = [
          '壮年の行商人。愛想がよいが目が笑っていない。',
          '老齢の元兵士。片足が不自由。皮肉屋。',
          '王宮警備隊の若い隊長。誠実だが融通が利かない。',
          '盗賊団の頭目。残忍だが部下には情がある。',
          '隠居した賢者。多くを語らないが知識は深い。',
          '酒場の主人。元冒険者。客の身の上話を聞き続ける。',
          '隠遁中の元宮廷魔術師。失策で追われている。',
          '裏稼業を仕切る老人。表向きは小さな店主。',
          '若い書記官。出世のためなら手段を選ばない。',
          '街の鍛冶屋。寡黙だが鍛えた剣には魂が宿ると言う。'
        ];
        // 心理プロファイルの種 (NPC 用、性別問わず使える形に)
        var NPC_PERSONALITY = [
          '無口・内向・観察眼が鋭い','社交的・計算高い・表裏がある','誠実・完璧主義・自罰的',
          'シニカル・経験豊富・情に厚い','活発・ずる賢い・本当は臆病','楽天的・直感型・衝動的',
          '冷静・分析的・他人を信じない','理想主義・正義感が強い・脆い','寡黙・忠誠心・武人気質',
          '好奇心旺盛・浮き沈み激しい・天真爛漫'
        ];
        var NPC_DESIRE = [
          '誰かに本当の自分を認めてもらいたい','安全と財を手に入れ、誰にも頭を下げない生活',
          '善い人間であり続けること、誰かを救うこと','かつて失った仲間の死に意味を見つけたい',
          '自由に、誰にも縛られず生きること','故郷を取り戻す','真実を知る',
          '自分の才能を世に証明する','誰かに必要とされ続けたい','静かに余生を過ごす'
        ];
        var NPC_FEAR = [
          'また見捨てられること','貧困と無力感','自分が悪であると知られること',
          '無駄死にだったと気づくこと','檻に入れられること・管理されること','信じていた者の裏切り',
          '老いと衰え','自分が空虚であると気付くこと','他人に依存してしまうこと','過去が暴かれること'
        ];
        var NPC_WOUND = [
          '幼い頃、親に棄てられた経験がある。以来、人を信じることが怖い。',
          '若い頃の失敗で大切な人を失い、それ以来感情を切り離して生きている。',
          '信じていた師が腐敗していた。信仰と現実の間で今も揺れている。',
          '唯一の親友を自分の命令ミスで死なせた。今もその責任を引きずっている。',
          '孤児院で厳しく管理された幼少期。自由を奪われることへの恐怖が根深い。',
          '故郷を戦火で失った。誰にも語れない罪悪感を抱える。',
          '愛した人に裏切られ、それ以来心を閉ざしている。'
        ];

        UI.randomFill = function(){
          // v292-D fix7: form 直接操作 (cast 経由でなく) して未入力ガードを尊重。
          //   openSettings 再呼び出しは廃止 (それが「上書き」バグの原因だった)。
          try {
            // 主人公 (性別ラジオ checked 時のみ、ここで埋める)
            var hgEl = document.querySelector('input[name="v108g_hero"]:checked');
            var hg = hgEl ? hgEl.value : '';
            var hNameEl = document.getElementById('cfgHName');
            var hDescEl = document.getElementById('cfgHDesc');
            if (hg && hNameEl && !hNameEl.value.trim()){
              hNameEl.value = pick(hg === '男性' ? HERO_NAMES_M : HERO_NAMES_F);
            }
            if (hg && hDescEl && !hDescEl.value.trim()){
              hDescEl.value = '性別: ' + hg + '。' + pick(hg === '男性' ? HERO_DESCS_M : HERO_DESCS_F);
            }

            // NPC: DOM 上の全 .npc-card を iterate (cast.npcs[] ではなく)
            var npcCards = document.querySelectorAll('#npcList .npc-card');
            npcCards.forEach(function(card, idx){
              var ngEl = card.querySelector('input[name="v108g_npc' + idx + '"]:checked');
              var ng = ngEl ? ngEl.value : '';
              if (!ng) return;  // 性別未設定の NPC は origRF に任せる
              function fillField(f, pool){
                var el = card.querySelector('[data-f="' + f + '"]');
                if (el && !el.value.trim()) el.value = pick(pool);
              }
              fillField('name', ng === '男性' ? NPC_NAMES_M : NPC_NAMES_F);
              var descEl = card.querySelector('[data-f="desc"]');
              if (descEl && !descEl.value.trim()){
                descEl.value = '性別: ' + ng + '。' + pick(ng === '男性' ? NPC_DESCS_M : NPC_DESCS_F);
              }
              fillField('personality', NPC_PERSONALITY);
              fillField('coreDesire', NPC_DESIRE);
              fillField('coreFear', NPC_FEAR);
              fillField('wound', NPC_WOUND);
            });
          } catch(e){ console.warn(TAG, 'pre-fill', e); }

          // 残り (lore/loc/obj/tone/性別未設定 hero/NPC の name/desc) を origRF で埋める
          try { origRF(); } catch(e){}

          // 性別ラジオ UI のみ refresh (openSettings は呼ばない！上書きバグの原因)
          try { setTimeout(injectOnce, 100); } catch(e){}

          console.log(TAG, 'random fill done (gender-aware, form-based)');
        };
        UI.__v292GR_RF = true;
      }
      UI.__v292GR = true;
      return true;
    }

    function register(){
      // UI がまだ未イニシの場合はリトライ
      var hooked = hookUI();
      if (!hooked){
        setTimeout(register, 500);
        return;
      }
      console.log(TAG, 'registered (gender radio + gender-aware randomFill)');
    }

    whenReady(register);
  })();


  // ====================================================================
  // 14. narrative_recovery (v292-D fix10)
  // 目的: LLM 応答が truncate されて JSON parse 失敗 → narrative が「...」のみ
  //       になるバグを修正。Planner._parseExtensions で raw text から narrative
  //       配列を救済抽出し、最低限の plan オブジェクトを合成する。
  // ====================================================================
  (function narrativeRecovery(){
    var TAG = '[v292-D fix10]';

    function extractPartialNarrative(rawText){
      if (!rawText || typeof rawText !== 'string') return null;
      var m = rawText.match(/"narrative"\s*:\s*\[([\s\S]*?)(?:\]|$)/);
      if (!m) return null;
      var arrText = m[1];
      var strs = [];
      var rx = /"((?:[^"\\]|\\.)*?)"/g;
      var match;
      while ((match = rx.exec(arrText)) !== null) {
        try {
          var parsed = JSON.parse('"' + match[1] + '"');
          if (parsed && parsed.length > 0) strs.push(parsed);
        } catch(e){}
      }
      return strs.length > 0 ? strs : null;
    }

    function extractFromAnyJapanese(rawText){
      if (!rawText) return null;
      var out = [];
      var rx = /"((?:[^"\\]|\\.)*?)"/g;
      var match;
      while ((match = rx.exec(rawText)) !== null && out.length < 10){
        try {
          var s = JSON.parse('"' + match[1] + '"');
          if (typeof s !== 'string') continue;
          if (s.length < 4) continue;
          if (!/[ぁ-んァ-ヶー一-龥]/.test(s)) continue;
          if (/^(playerIntent|branchCandidates|narrative|kind|tone|label|type|id|main)$/.test(s)) continue;
          out.push(s);
        } catch(e){}
      }
      return out.length > 0 ? out : null;
    }

    function tryParse(s){
      try { JSON.parse(s); return true; } catch(e){ return false; }
    }

    function register(){
      if (typeof Planner !== 'object' || !Planner || !Array.isArray(Planner._parseExtensions)){
        console.warn(TAG, 'Planner._parseExtensions missing — feature disabled');
        return;
      }
      Planner._parseExtensions.push(function recoveryExt(rawResponse){
        try {
          var content = null;
          var isEnvelope = false;
          if (typeof rawResponse === 'string'){
            content = rawResponse;
          } else if (rawResponse && rawResponse.choices && rawResponse.choices[0] && rawResponse.choices[0].message){
            content = rawResponse.choices[0].message.content;
            isEnvelope = true;
          }
          if (!content || typeof content !== 'string') return rawResponse;
          if (tryParse(content)) return rawResponse;
          var nar = extractPartialNarrative(content);
          if (!nar) nar = extractFromAnyJapanese(content);
          if (!nar || nar.length === 0) return rawResponse;
          var rescued = {
            playerIntent: { kind: 'other', tone: 'neutral' },
            branchCandidates: [],
            narrative: nar
          };
          var newContent = JSON.stringify(rescued);
          console.log(TAG, 'rescued narrative from broken JSON,', nar.length, 'lines');
          if (isEnvelope){
            rawResponse.choices[0].message.content = newContent;
            return rawResponse;
          }
          return newContent;
        } catch(e){
          console.warn(TAG, 'err:', e && e.message);
          return rawResponse;
        }
      });
      window.__v292 = window.__v292 || {};
      window.__v292.narrativeRecovery = {
        extractPartialNarrative: extractPartialNarrative,
        extractFromAnyJapanese: extractFromAnyJapanese
      };
      console.log(TAG, 'narrative recovery registered');
    }

    whenReady(register);
  })();

  // ====================================================================
  // 14b. narrative_salvage (v292Dfix155① 2026-05-30)
  // 目的: 空応答bug #77 の救済。実機調査で判明:
  //   (1) 上の fix10 narrativeRecovery は (rawResponse) 前提だが、現行 parsePlan は
  //       extension を (plan, ctx) で呼ぶため plan を rawResponse 扱いして不発（死コード）。
  //   (2) 現行出力は prose + fix77 の <state> タグ形式で、モデルは本文を書けているのに
  //       parse/strip 過程で本文ごと捨てられ narrative=[] になるケースが3回中2回発生。
  //   対策: parsePlan をラップし、全 extension 適用後に narrative が空/フォールバックなら
  //   raw 応答から <state>/<summary>/各種タグを除去して prose を救済する（<say>中身は保持）。
  //   正常ターン（narrative非空）には一切触れないので副作用なし。
  // ====================================================================
  (function narrativeSalvage155(){
    var TAG = '[v292Dfix155:salvage]';
    function rescueFromRaw(raw){
      if (!raw || typeof raw !== 'string') return null;
      var s = raw;
      s = s.replace(/```[\s\S]*?```/g, ' ');
      // <say ...>TEXT</say> の中身は会話本文なので 「TEXT」 として温存
      s = s.replace(/<say\b[^>]*>([\s\S]*?)<\/say>/gi, '「$1」');
      // fix77 の状態プロトコル <state>…</state> と、モデルが勝手に出す <summary> を除去
      s = s.replace(/<state\b[\s\S]*?<\/state>/gi, ' ')
           .replace(/<state\b[^>]*>/gi, ' ')
           .replace(/<summary\b[\s\S]*?<\/summary>/gi, ' ')
           .replace(/<summary\b[^>]*>/gi, ' ');
      // 残りのタグを除去
      s = s.replace(/<\/?[A-Za-z][^>]*>/g, ' ');
      // JSON っぽいキー（"narrative": 等）を除去
      s = s.replace(/"[A-Za-z_][A-Za-z0-9_]*"\s*:/g, ' ');
      // 文・行に分割して日本語の地の文だけ残す
      var parts;
      try { parts = s.split(/\n+|(?<=[。！？」])/); }
      catch(_re){ parts = s.split(/\n+/); }   // 古い環境で lookbehind 不可なら行分割のみ
      parts = parts.map(function(x){ return x.replace(/\s+/g, ' ').trim(); })
        .filter(function(x){ return x && x.length >= 2 && /[぀-ゟ゠-ヿ一-龥]/.test(x); });
      var out = [];
      for (var i = 0; i < parts.length; i++){ if (parts[i] !== out[out.length - 1]) out.push(parts[i]); }
      return out.length ? out.slice(0, 40) : null;
    }
    function install(){
      var P = (typeof Planner !== 'undefined') ? Planner : (window.Planner || null);
      if (!P || typeof P.parsePlan !== 'function') return false;
      if (P.__salvage155) return true;
      var orig = P.parsePlan.bind(P);
      P.parsePlan = function(rawText, inputType){
        var plan = orig(rawText, inputType);
        try {
          var narr = (plan && Array.isArray(plan.narrative)) ? plan.narrative.join('').trim() : '';
          var emptyish = !narr || /^(…|物語が続く…|物語が続く)$/.test(narr);
          if (emptyish){
            var resc = rescueFromRaw(rawText);
            if (resc && resc.length){
              plan.narrative = resc;
              try { console.log(TAG, 'salvaged', resc.length, 'lines from raw (#77 rescue)'); } catch(_){}
            }
          }
        } catch(e){ try { console.warn(TAG, e && e.message); } catch(_){} }
        return plan;
      };
      P.__salvage155 = true;
      try { console.log(TAG, 'parsePlan salvage installed'); } catch(_){}
      return true;
    }
    if (!install()){
      var n = 0, iv = setInterval(function(){ if (install() || ++n > 80) clearInterval(iv); }, 100);
    }
    window.__v292 = window.__v292 || {};
    window.__v292.narrativeSalvage155 = { rescueFromRaw: rescueFromRaw };
  })();

  // ====================================================================
  // 14c. reaction_voice (v292Dfix157① 2026-05-30・案A)
  // 目的: セリフ/反応の淡白さ対策。本文の後にモデルが出力する
  //   <voice who="名前" 心="内心" 声="セリフ"/> を解析し、会話ログ用に
  //   <say who="名前">声</say> と <say who="名前(心)">心</say> へ展開して
  //   narrative 末尾に注入する（既存の会話ログ抽出 fix66 がそのまま拾う）。
  //   禁止リストで縛らず「この展開を受けて何を思い何を言うか」を生成させる方式。
  // ====================================================================
  (function reactionVoice157(){
    var TAG = '[v292Dfix157:voice]';
    function attrOf(s, name){
      try { var mm = s.match(new RegExp(name + '\\s*=\\s*["’”\'"]?([^"’”\'>]*)["’”\'"]?')); return mm ? String(mm[1]).trim() : ''; }
      catch(e){ return ''; }
    }
    // v292Dfix164: 「声」フィールドに状態描写(地の文)が入る件の検出。実際の発話/叫びでなく
    //   ナレーション的な状態記述（〜震える/〜身悶える、自分の無力さ 等の三人称的描写）は会話ログに
    //   セリフとして出さず内心(反応)へ回す。短い叫び・命乞いは誤判定しないよう長さで除外。
    function looksStateDescription(t){
      t = String(t || '').trim().replace(/[。、！？…\s]+$/,'');
      if (!t || t.length < 12) return false;   // 短い叫び・命乞いは実発話として残す
      if (/(震え[るた]|震わせ[るた]?|身悶え[るた]|崩れ落ち[るた]|木霊し?た|途切れ[るた]|していた|だった|滲[むんだ]|溢れ[るた]|竦[むんだ]|凍[るっ]た?|見つめ[るた]|揺れ[るた]|痙攣させ[るた]|痙攣す[るた]|こわば[るっ]た?|強ば[るっ]た?|引きつ[るった]|喘[ぐいだ]|感じ(?:る|た|ている))$/.test(t)) return true;
      if (/(自分の(?:無力|身体|意識|存在)|彼女の(?:身体|声|顔|意識)|その身体|肉体が|裸の身体|全裸のまま|体を[^」]{0,20}(?:させ|痙攣|震わせ|縮))/.test(t)) return true;
      return false;
    }
    function register(){
      if (typeof Planner !== 'object' || !Planner || !Array.isArray(Planner._parseExtensions)) return false;
      if (Planner.__voice157) return true;
      Planner._parseExtensions.push(function reactionVoiceExt(plan, ctx){
        try {
          var raw = (ctx && ctx.raw) ? String(ctx.raw) : '';
          // v292Dfix162: <react who 反応 声>(新・因果順) と 旧<voice who 心 声> の両対応。
          if (!raw || (raw.indexOf('<voice') < 0 && raw.indexOf('<react') < 0)) return plan;
          if (!plan || !Array.isArray(plan.narrative)) return plan;
          // v292Dfix163: 反応タグは本文の後にまとめて置かれる設計なので、本文側は「最初の
          //   <react>/<voice> マーカー以降を全部カット」する。これで閉じていない/複数行に
          //   またがった暴走タグ（fix162で反応に超長文メタ分析を書いてタグが閉じない事故）も
          //   確実に本文から除去できる。<state>等も後ろにあるが内部用なので消えてよい。
          var _joined = plan.narrative.join('\n');
          var _cut = _joined.search(/<(?:voice|react)\b/i);
          if (_cut >= 0){
            _joined = _joined.slice(0, _cut);
          }
          // v292Dfix179: モデルが反応セクションに「【ミリアの反応】」「【…本能的反応】」等の
          //   見出しを付け、それが <react> マーカーより前にあると上のカットで残ってしまう
          //   (プロンプトが【…】見出しだらけなのを真似て出力に書く)。本文末尾にぶら下がる
          //   反応系の見出しを掃除する。地の文(文学的散文)は【】見出しで終わらないので安全。
          if (_cut >= 0 || /【[^】]*(?:反応|発声)[^】]*】\s*$/.test(_joined)){
            _joined = _joined.replace(/[\s　]*【[^】]{0,24}(?:反応|発声|セリフ|声|内心|状態|心)[^】]{0,12}】[\s　]*$/,'');
          }
          plan.narrative = _joined.split('\n')
            .map(function(l){ return String(l).trim(); })
            .filter(function(l){ return l && l.length > 0; });
          // 行全体が【…】見出しだけの行が末尾に残っていれば除去(地の文ではありえない)。
          while (plan.narrative.length &&
                 /^【[^】]*】$/.test(plan.narrative[plan.narrative.length - 1])){
            plan.narrative.pop();
          }
          // extract each <voice|react who 反応/心 声> from raw → conv-log <say> lines
          // v292Dfix163: 値長をキャップ（暴走した超長文がカード化されないように）。
          function cap(s, n){ s = String(s||'').trim(); return s.length > n ? s.slice(0, n) : s; }
          var rx = /<(?:voice|react)\b([^>]*?)\/?>/gi, m, adds = [], seen = {}, rvKoe = [];
          while ((m = rx.exec(raw)) !== null){
            var body = m[1] || '';
            var who = attrOf(body, 'who') || attrOf(body, '誰');
            if (!who) continue;
            var koe = cap(attrOf(body, '声') || attrOf(body, 'koe') || attrOf(body, 'say'), 60);
            // v292Dfix162: 反応(身体+感情+内心)は (心) カード扱い＝会話ログから除外され右の展開に残る。
            var kokoro = cap(attrOf(body, '反応') || attrOf(body, '心') || attrOf(body, 'kokoro') || attrOf(body, 'react'), 80);
            // v292Dfix164: 「声」に状態描写が入っていたら発話扱いにせず反応(内心)へ降格＝会話ログに出さない。
            if (koe && looksStateDescription(koe)){ if (!kokoro) kokoro = koe; koe = ''; }
            var key = who + '|' + koe + '|' + kokoro;
            if (seen[key]) continue; seen[key] = 1;
            // v292Dfix175: 声(koe)を本文に <say> で注入するのを停止。fix169で会話ログはgenConvLog
            //   由来になり本文のsay-tagは不要。モデルのreact声属性が途中で切れると
            //   `<say who="X"><say who=\</say>` のような不完全タグが本文に注入され表示に漏れていた
            //   (「<say who=¥」)。声は既に地の文の「」に入っているので本文側は不要。rvKoeは旧ターン
            //   互換(fix66 fallback)で記録のみ残す。
            if (koe){ rvKoe.push(koe); }
            // v292Dfix170B: 反応(心)も同様に本文へ注入しない(状態描写のセリフ偽装の元だった)。
          }
          // v292Dfix168: 会話ログ一本化用に、反応生成の「声」テキスト集合を turn(plan) に記録する。
          //   fix66 はこれを使い、本文の「」(状態描写含む)を会話ログから外して反応の声だけ表示する。
          try { plan._rvVoices = (Array.isArray(plan._rvVoices) ? plan._rvVoices : []).concat(rvKoe); } catch(_rv){}
          if (adds.length){
            plan.narrative = plan.narrative.concat(adds);
            try { console.log(TAG, 'injected', adds.length, 'reaction lines'); } catch(_){}
          }
        } catch(e){ try { console.warn(TAG, e && e.message); } catch(_){} }
        return plan;
      });
      Planner.__voice157 = true;
      try { console.log(TAG, 'reaction-voice extension registered'); } catch(_){}
      return true;
    }
    if (!register()){
      var n = 0, iv = setInterval(function(){ if (register() || ++n > 80) clearInterval(iv); }, 100);
    }
  })();

  // ====================================================================
  // 14d. meta_strip (v292Dfix159 2026-05-30)
  // 目的: 本文へのメタ/構造漏れを除去。実機で2種確認:
  //   (1) メタ前置き「（この物語は…という展開です／…として位置付けられています）」
  //       = モデルが物語でなく作品解説を括弧書きで出す(特に新ゲーム1ターン目)。
  //   (2) 構造ラベル「（身体）…（頭）…（心）…」= fix77(からだ/こころ/本能) や
  //       fix157(心/声) の構造を <state>/<voice> タグにせず日本語ラベルで地の文に漏らす。
  //   narrative から両方を除去する（タグ漏れは fix157/strip が別途処理）。
  // ====================================================================
  (function metaStrip159(){
    var TAG = '[v292Dfix159:metastrip]';
    var LABELS = /[（(]\s*(?:身体|頭|心|からだ|こころ|本能|声|思考|感情|内心|状態)\s*[）)]\s*/g;
    var LEAD_META = /^\s*[（(][^）)]*?(?:この物語は|プレイヤーが入力した|として位置付け|という(?:不可解な)?(?:時間軸の)?展開|を踏まえた展開)[\s\S]*?[）)]\s*/;
    /* ★INNERFORM1（fix623・2026-12-14・GPT #FUN1-83 Q2・既定 ON・kill v292DfixINNERFORM1Off='1'＝前の動き）:
       独白の印「名前(心)」を構造ラベルと取り違えて消していた（名前(心)「…」・<say who="名前(心)">…）。消えると独白が普通の台詞のカードになる。
       ・fix159: 人名の文字の直後に付いて、すぐ後ろに「・who の閉じ・say の印が来る (心) だけは消さない。行頭・句読点の後ろ・単独の（身体）（心）等の見出しは従来どおり消す。
       ・会話ログの収穫（index.html）・記録係の包み（LEAN1）: 同じ判定の独白はカードにしない／包まない。本文には「名前(心)「…」」の形で主体と内容が残る（表示は fix158・INNER1 が会話ログから外す）。
       判定はこの 1 か所（下の endsMark・whoMark）を 3 か所が共有する。保存項目は増やさない。 */
    var IF623 = (function(){
      var NM = /[^\s　「」『』<>()（）。、，,．.！？!?…‥"'：:【】\uE000-\uE00F]/;   /* 人名の側に来うる文字（空白・括弧・句読点・保護形の印は除く） */
      var st = { keep: 0, skipSay: 0, skipBare: 0, wrapSkip: 0, fbDrop: 0, narrWho: 0 };
      function on(){ try { return localStorage.getItem('v292DfixINNERFORM1Off') !== '1'; } catch(e){ return true; } }
      function endsMark(pre){ var m = /([\s\S])[（(]\s*心\s*[）)][ \t　]*$/.exec(String(pre == null ? '' : pre).slice(-40)); return !!(m && NM.test(m[1])); }   /* 台詞・say の直前が 名前(心) */
      function whoMark(w){ var m = /([\s\S])[（(]\s*心\s*[）)]\s*$/.exec(String(w == null ? '' : w)); return !!(m && NM.test(m[1])); }   /* who="名前(心)" */
      function keepLabel(m0, off, whole){
        if (!on() || !/^[（(]\s*心\s*[）)]/.test(m0) || !(off > 0) || !NM.test(whole.charAt(off - 1))) return false;
        var nx = whole.slice(off + m0.length), pv = whole.slice(Math.max(0, off - 40), off);
        if (/^「/.test(nx) || /^(?:<say\b|\uE000)/.test(nx)) return true;                       /* 名前(心)「…」・名前(心)<say …>（記録係の包みの後） */
        if (/^\uE001/.test(nx) && /\uE000[^\uE001\uE002]*$/.test(pv)) return true;              /* fix61 の保護形の who */
        if (/^"/.test(nx) && /\bwho\s*=\s*"[^"<>]*$/.test(pv)) return true;                      /* <say who="名前(心)"> */
        return false;
      }
      function monoTexts(t){   /* 予備の収穫（fix276・genConvLog）用: 本文の独白の台詞の集合（位置で判定した上で文字で引く） */
        var set = Object.create(null); t = String(t == null ? '' : t);
        try { var re = /<say\b[^>]*?\bwho\s*=\s*"([^"]*)"[^>]*>([\s\S]*?)<\/say>|「([^「」]{1,400})」/g, m;
          while ((m = re.exec(t))) { var pre = t.slice(Math.max(0, m.index - 40), m.index), q = (m[1] != null) ? ((whoMark(m[1]) || endsMark(pre)) ? m[2] : null) : (endsMark(pre) ? m[3] : null); if (q != null) { var k = key(q); if (k) set[k] = 1; } } } catch(e){}
        return set;
      }
      function key(q){ return String(q == null ? '' : q).replace(/<[^>]*>/g, '').replace(/[\s　「」『』]/g, ''); }
      function dropMono(list, t){ if (!on() || !Array.isArray(list) || !list.length) return list; var set = monoTexts(t); if (!Object.keys(set).length) return list; var out = list.filter(function(c){ return !(c && set[key(c.say)]); }); st.fbDrop += list.length - out.length; return out; }
      function note(k){ try { st[k] = (st[k] || 0) + 1; } catch(e){} }
      return { on: on, endsMark: endsMark, whoMark: whoMark, keepLabel: keepLabel, monoTexts: monoTexts, dropMono: dropMono, note: note, stats: function(){ return JSON.parse(JSON.stringify(st)); }, ver: 'innerform1-20261214' };
    })();
    try { window.__v292DfixINNERFORM1 = IF623; } catch(_if623){}
    function stripLine(s){
      s = String(s).replace(LABELS, function(m0, off, whole){ try { if (IF623.keepLabel(m0, off, whole)) { IF623.note('keep'); return m0; } } catch(_k623){} return ''; });   // 構造ラベル除去（★INNERFORM1: 独白の印 名前(心) は残す）
      s = s.replace(LEAD_META, '');                 // 行頭メタ前置き括弧を除去
      return s.trim();
    }
    // v292Dfix159b(2026-05-30): AI作業報告・自己言及メタ。今日プロンプト指示を増やした副作用で
    //   モデルが「〜に基づいて創作しています／修正箇所をご確認ください／調整いたしました」のように
    //   システム指示へ"返答"する作業報告を本文に漏らす。これらは確実にメタなので行ごと除去。
    var WORK_REPORT = /に基づいて(?:創作|執筆|生成|作成)|修正箇所|調整(?:いた)?しました|あらためて調整|プレイヤー(?:の)?入力「|再度ご確認ください|ご確認ください|創作して(?:います|おります)/;
    function isPureMeta(s){
      if (/^(?:この物語は|プレイヤーが入力した「)/.test(s)) return true;
      if (/として位置付けられています[。\.]?$/.test(s) && s.length > 25) return true;
      if (/という(?:不可解な)?(?:時間軸の)?展開です[。\.]?$/.test(s) && s.length > 25) return true;
      if (WORK_REPORT.test(s)) return true;   // 作業報告・自己説明メタ
      if (/模擬シミュレーション|シミュレーション的|思考実験|メタ認知|思考ループ|思考ルーブ/.test(s)) return true;   // v292Dfix163: メタ認知的暴走（反応フィールド由来）
      if (/戦術記憶|収容開始|敵性存在|状態へ移行|「観察中」|次なる動作へシフト|関心ゼロ|情報として処理|解析に入った/.test(s)) return true;   // v292Dfix169: 状態機械的メタ漏れ（fix77状態の本文漏れ）
      // v292Dfix184: 行全体が「【…】」見出しだけの行は、地の文(文学的散文)には絶対に現れない
      //   ＝モデルが発明した構造/メタ見出し(【出力チェックリスト】【ミクロな時間軸で描写】【…の反応】等)
      //   の漏れ。種類を問わず一律ドロップ(キーワードのモグラ叩きをやめ一般化)。
      if (/^【[^】]{0,40}】$/.test(s.trim())) return true;
      // v292Dfix183: 自己採点・チェックリスト項目の漏れ（優先順位ツリー等を真似て本文に書く）。
      if (/^[-・*●○]?\s*\[[ xX✓○●　]\]/.test(s.trim())) return true;   // 「- [x] …」「・[ ] …」形式のチェック項目
      if (/^[①②③④⑤⑥⑦⑧⑨]\s*(?:破綻|連続性|前進|文体|満た|チェック|確認|OK|済)/.test(s.trim())) return true;   // ①②③ の優先順位ツリーを自己確認として復唱した行
      // v292Dfix186b: 「『…』という直近の入力」「プレイヤー入力を踏まえ…」型の入力メタ参照の漏れ
      //   （モデルが本文末等で入力/指示を引用してメタ的に言及する）。地の文は入力を参照しない。
      if (/という(?:直近の|今回の)?(?:入力|プレイヤー入力|指示|展開指示)/.test(s)) return true;
      if (/プレイヤー(?:の)?入力(?:を|に|の|は)/.test(s)) return true;
      return false;
    }
    function register(){
      if (typeof Planner !== 'object' || !Planner || !Array.isArray(Planner._parseExtensions)) return false;
      if (Planner.__metastrip159) return true;
      Planner._parseExtensions.push(function metaStripExt(plan){
        try {
          if (!plan || !Array.isArray(plan.narrative)) return plan;
          var out = [], removed = 0;
          for (var i = 0; i < plan.narrative.length; i++){
            var s = stripLine(plan.narrative[i]);
            if (!s){ removed++; continue; }
            if (isPureMeta(s)){ removed++; continue; }
            out.push(s);
          }
          if (out.length) plan.narrative = out;   // 全消ししない安全策
          if (removed) { try { console.log(TAG, 'stripped', removed, 'meta/label fragments'); } catch(_){} }
        } catch(e){ try { console.warn(TAG, e && e.message); } catch(_){} }
        return plan;
      });
      Planner.__metastrip159 = true;
      try { console.log(TAG, 'meta-strip extension registered'); } catch(_){}
      return true;
    }
    if (!register()){
      var n = 0, iv = setInterval(function(){ if (register() || ++n > 80) clearInterval(iv); }, 100);
    }
    window.__v292 = window.__v292 || {};
    window.__v292.metaStrip159 = { stripLine: stripLine, isPureMeta: isPureMeta };
  })();

  // ====================================================================
  // 14e. NPC humanity — 永続state (傷/関係/未解決) on top of fix77  v292Dfix190
  // 目的(おしんのnpc_humanity_system): NPCを「傷つき・覚え・迷い・それでも動く存在」に。
  //   fix77(からだ/こころ/本能=毎ターン上書きの瞬間状態)に、消えない【永続】フィールドを
  //   相乗りさせる(captureStateがmerge=cur読み→該当属性だけ更新→書き戻し なので安全に共存):
  //     傷       … 損傷/ショックの記録(部位・重症度・原因・治療状況)。治療まで残る。
  //     関係     … 主人公/他キャラへの信頼・警戒。
  //     未解決   … 抱えた感情の負債。
  //   反応のダメージ別変化・話す理由・掛け合いは "ルールを足さず" この state から駆動する。
  //   保存は fix77 と同じ window.__v292Dfix77Store / localStorage 'v292Dfix77States'(=①相乗り)。
  // ====================================================================
  (function npcHumanity190(){
    var TAG = '[v292Dfix190:npc-state]';
    var LSKEY = 'v292Dfix77States';
    var FIELDS = [['傷','kizu'], ['関係','kankei'], ['未解決','mikaiketsu']];
    function store(){ try { window.__v292Dfix77Store = window.__v292Dfix77Store || {}; return window.__v292Dfix77Store; } catch(e){ return {}; } }
    function attrOf(tag, name){ try { var m = String(tag).match(new RegExp(name + '\\s*=\\s*"([^"]*)"')); return m ? m[1].trim() : ''; } catch(e){ return ''; } }

    /* ★fix938（STATE_TAG_SYNTAX_NORMALIZATION・候補・未出荷、GPT 裁定 871、kill: v292Dfix938Off）:
       model が <state> に書いた key / value の「表記の揺れ」だけを、正規の key="value" へ戻す（意味の推測はしない）。
         ・全角引用符  key=“値” / key=”値”
         ・コロン形    key:"値" / key："値"
         ・引用 key    "key"="値" / "key":"値"
       who は対象外（壊れた who は救済しない＝その tag は従来どおり保存されない）。
       その key が既に正規形（key=" …）で書かれている tag では触らない（重複 field の優先順位を新設しない）。
       置換は key ごとに最初の 1 箇所だけ。保存契約（fix77 / fix190）は不変。 */
    var KEYS938_190 = ['からだ','こころ','本能','目的','傷','関係','未解決'];
    function off938_190(){ try { return localStorage.getItem('v292Dfix938Off') === '1'; } catch(e){ return false; } }
    function norm938_190(tag){
      var t = String(tag == null ? '' : tag);
      if (off938_190()) return t;
      try {
        for (var i = 0; i < KEYS938_190.length; i++){
          var k = KEYS938_190[i];
          if (new RegExp(k + '\\s*=\\s*"').test(t)) continue;                      /* 正規形がある key は触らない */
          var r = t.replace(new RegExp('"' + k + '"\\s*[=:：]\\s*"([^"]*)"'), k + '="$1"');
          if (r === t) r = t.replace(new RegExp('(^|[\\s,、，])' + k + '\\s*[:：]\\s*"([^"]*)"'), '$1' + k + '="$2"');
          if (r === t) r = t.replace(new RegExp(k + '\\s*[=:：]\\s*[“”]([^“”"]*)[“”]'), k + '="$1"');
          t = r;
        }
      } catch(e){ return String(tag); }
      return t;
    }

    /* ★★fix748 + 裁定11 GATE1 の再分類: fix190 は **Class D** です。
       当初 Class C（SOURCE = 共有ストア）としましたが、裁定11 の
       「memory object を durable source と数えない」に照らすと成立しません:
         傷/関係/未解決 の出どころは LLM 応答の <state> タグであり、
         turn.dbg.raw は `S.cfg.debug` が ON のときしか本体へ載りません（index.html:2129）。
         つまり persist を skip した直後に context death すると、次 boot で再構成できません。
       → Class D（write0 + 上位の semantic operation を成功扱いしない）へ格上げ。
       ★実運用の唯一の caller は captureExt（_parseExtensions）で、これは turn pipeline の
         TURN_PARSE admission の内側です。したがって admission が取れないときは
         **turn 自体が成立しない**ので、値が失われることもありません。 */
    function persist(){
      try {
        var A = window.__v292DfixDAdm;
        if (A && typeof A.syncGuard === 'function'){
          var g = A.syncGuard('fix190.persist');
          if (g && g.hold) return g;                  /* ★write 0 */
        }
      } catch(e){}
      try { if(!window.__v292DfixE64?.stageWrite?.(LSKEY,store())) localStorage.setItem(LSKEY, JSON.stringify(store())); } catch(e){}
      return true;
    }

    /* ★R118F-G(RULING R118F — FIX190 PROMPT OWNERSHIP): fix190 prompt determinism。
       flag v292Dfix190Det='1' のときだけ有効。既定OFF＝従来経路と1バイトも変わらない。
       ・G1: flag ON では Planner.build wrapper と selfHeal を使わない（捕捉側 captureExt は不変）
       ・G2: 永続state semantics を readonly canonical contract として1箇所に置く（新schemaは足さない）
       ・G3: engineMode0 の注入は keeper(__f379reg) prio1 の決定論的登録へ。engineMode1 では空文字
       ・G4: engineMode1 は fix192 が唯一の state-prompt owner。fix190 の late injection は無し */
    function detOn(){ try { return localStorage.getItem('v292Dfix190Det') === '1'; } catch(e){ return false; } }
    function engineOn190(){
      try { if (window.__v292NewEngine && typeof window.__v292NewEngine.engineOn === 'function') return !!window.__v292NewEngine.engineOn(); } catch(e){}
      try { return localStorage.getItem('v292EngineMode') === '1'; } catch(e){ return false; }
    }

    /* ★v292Dfix834 FIX190_WRAPPER_ORDER_CONVERGENCE_V1（lane: FIX190_LEGACY_REATTACH_DUPLICATION）
       公開バイトでの実測: fix190 と fix192 が互いに Planner.build を包み直し続けるため、
       (A) どちらが最外かで sys が変わり、fix190 が最外の turn だけ fix192 の stateBlock と
           fix190 の legacy block が二重に載る（実測 sysLen 3541 ⇄ 4454・同じ「関係」値が 2 回）。
       (B) 包み直しが収束せず層が線形に増える（実測: 60 秒で fix192 層 ≒ 48。
           1 turn あたりの buildSys 再構築回数がそのまま増える）。
       直すのは既存契約 R118F-G/G4「engineMode1 では fix192 が唯一の state-prompt owner。
       fix190 の late injection は無し」の**適用漏れ**だけ。新しい schema も engine も足さない。
       v292Dfix190Det は触らない（裁定 237 で既定 ON 化は HOLD）。
       kill: v292Dfix834Off='1' → 従来動作（順序依存・二重載り含む）へ 1 キーで戻る。 */
    var F834_DEFAULT_ON = true;
    function on834(){ try { return F834_DEFAULT_ON && localStorage.getItem('v292Dfix834Off') !== '1'; } catch(e){ return false; } }
    function d834(k){ try { var o = window.__v292Dfix834 = window.__v292Dfix834 || { skipped: 0, healSkipped: 0 }; o[k]++; } catch(e){} }
    /* fix192 が実際に読み込まれていて、かつ engineMode1 を自ら報告している時だけ true。
       localStorage へフォールバックしない＝fix192 が居なければ従来どおり fix190 が注入する（fail-open）。 */
    function owner192(){
      try { var E = window.__v292NewEngine;
        return !!(E && typeof E.engineOn === 'function' && E.engineOn()); } catch(e){ return false; }
    }

    // --- 捕捉: ctx.raw の <state> から 傷/関係/未解決 を読み store[who] に merge ---
    //   ctx.raw から読むので、fix77 が plan.narrative の <state> を strip する順序に依存しない。
    function captureExt(plan, ctx){
      try {
        var raw = (ctx && typeof ctx.raw === 'string') ? ctx.raw : '';
        if (!raw && plan && Array.isArray(plan.narrative)) raw = plan.narrative.join('\n');
        if (!raw || raw.indexOf('<state') < 0) return plan;
        var st = store(), found = 0, re = /<state\b[^>]*?\/?>/g, m;
        /* ★STATEQ1（laneQUALB）: SREP1 は fix77 と同じ読み方（v292DfixSREP1Off='1' で従来）。PH1 は型の文字の値を取り込まない（v292DfixPH1Off='1' で従来）。 */
        var Q1 = null; try { Q1 = window.__v292DfixSTATEQ1 || null; } catch(_q1){}
        var q1On = !!(Q1 && typeof Q1.parseRaw === 'function' && !Q1.offSREP1()), q1L = q1On ? Q1.parseRaw(raw) : null, q1I = 0;
        var ph1On = !!(Q1 && typeof Q1.isPlaceholder === 'function' && !Q1.offPH1());
        while ((m = re.exec(raw)) !== null){
          var q1P = q1On ? q1L[q1I++] : null;
          var tag = q1On ? '' : norm938_190(m[0]), who = q1On ? (q1P ? q1P.who : '') : attrOf(tag, 'who');
          if (!q1On && who && ph1On && Q1.phWho(who)) who = '';
          if (!who) continue;
          try { if (window.__v292Dfix961 && window.__v292Dfix961.hold(who, st, 'fix190')) continue; } catch(_961){}   /* ★fix961 */
          var cur = st[who] || {};
          FIELDS.forEach(function(f){ var v = q1On ? (q1P.fields[f[0]] || '') : attrOf(tag, f[0]); if (v && !q1On && ph1On && Q1.isPlaceholder(v)) v = ''; if (v && f[1] === 'kizu'){ try { var S2 = window.__v292DfixSTATE2; if (S2 && S2.on() && S2.generic(v)) v = ''; } catch(_s2){} } if (v) cur[f[1]] = v; });  // 該当があった時だけ更新=永続 / ★STATE2（v292DfixSTATE2Off='1' で従来）: 部位も原因も無い 傷="負傷している" 等は取り込まない（判定は fix192）
          st[who] = cur; found++;
        }
        if (found) persist();
      } catch(e){ try { console.warn(TAG, e && e.message); } catch(_){} }
      return plan;
    }

    // --- 注入: 出力指示(永続フィールド) + 現在の永続state ---
    var EMIT = [
      '', '',
      '【状態の出力・拡張（永続フィールド／fix190）】',
      '<state> には からだ/こころ/本能 に加え、次の永続フィールドを使う。「からだ」は"今この瞬間の様子"（毎ターン変わる）、下の3つは"消えない記録"。混同せず使い分ける:',
      '傷="負傷・損傷・精神的ショックを受けた瞬間に【必ず】記入。部位・重症度・原因を簡潔に。例: 左眼球摘出(重傷)/妖怪/未治療。からだに書くだけで済ませず傷にも残す。一度書いたら治療されるまで毎ターン同じ傷を保持する"',
      '関係="主人公や他キャラへの今の関係・信頼/警戒。例: カエデ:命を握られ警戒 ／ ミリア:庇いたい"',
      '未解決="抱えている感情の負債。例: ミリアを救えなかった負い目"',
      '・傷/関係/未解決は【永続】。治療・和解・解消などの出来事が起きるまで毎ターン保持し、勝手に消さない。中身が空の属性（傷=""等）は書かず、内容がある時だけ付ける。',
      '',
      '【NPCは人間らしく会話する】',
      '・NPCは説明対象でなく、生きた人物。状況が許せば悲鳴・反応だけで終わらせず、目的・関係・感情に沿って【言葉で話す】（問いかけ・要求・拒絶・取引・告白・皮肉・弱音・強がり等）。',
      '・同じ場にいるNPC同士も、入力を待たず自然に会話・衝突・協力・沈黙する（2〜4往復程度で関係や次の行動が見えるように）。主人公にも自分から話しかける（助けを乞う・詰る・確認する・情報を伝える等）。',
      '・ただし型に嵌めない。激痛・強い恐怖の極限では言葉にならず声が途切れるのも自然。毎ターン全員を喋らせる必要はなく、その場・その人物に必要なやり取りだけでよい。'
    ].join('\n');
    function buildBlock(){
      try {
        var st = store(), names = Object.keys(st), lines = [];
        names.forEach(function(n){
          var s = st[n]; if (!s) return;
          var parts = [];
          var ph = function(v){ try { var Q = window.__v292DfixSTATEQ1; return !!(Q && !Q.offPH1() && Q.isPlaceholder(v)); } catch(_p){ return false; } };   /* ★STATEQ1 PH1: 型の文字の値は載せない（保存値はそのまま） */
          if (s.kizu && !ph(s.kizu)) parts.push('傷:' + s.kizu);
          if (s.kankei && !ph(s.kankei)) parts.push('関係:' + s.kankei);
          if (s.mikaiketsu && !ph(s.mikaiketsu)) parts.push('未解決:' + s.mikaiketsu);
          if (parts.length) lines.push(n + '｜' + parts.join(' ／ '));
        });
        var cur = lines.length ? (
          '\n\n【各キャラの永続状態（傷・関係・未解決／必ず踏まえる）】\n' +
          lines.join('\n') +
          '\n・傷の重症度に応じて反応・行動・発言を自然に変える（軽傷は堪える、重傷は声が途切れ動作が制限される等。型に嵌めず、その人物・その傷に固有の出方で）。' +
          '\n・関係・未解決は各キャラが自分から動く/話す動機になる。NPCは入力待ちでなく、傷・恐怖・対立・助けを求める場面で自発的に発言・掛け合いする。話しかける理由はこれらの状態から生まれる。'
        ) : '';
        return EMIT + cur;
      } catch(e){ return ''; }
    }
    var MARK190 = '状態の出力・拡張（永続フィールド／fix190）';
    // 注入は build を wrap して最終 sys に追記する（fix105 と同方式＝確実）。
    //   _extensions への遅延 push は反映されない実装なので避ける。捕捉は _parseExtensions のまま。
    function install(){
      try {
        var P = window.Planner; if (!P || typeof P.build !== 'function') { setTimeout(install, 250); return; }
        // capture (parse側・実submitで発火、fix77と同じ仕組み)。
        if (Array.isArray(P._parseExtensions) && !P._parseExtensions.some(function(f){ return f && f.__v292Dfix190; })){
          captureExt.__v292Dfix190 = true; P._parseExtensions.push(captureExt);
        }
        /* ★R118F-G/G1: flag ON では build wrap を装着しない（order-sensitive な注入をやめる）。
           捕捉(_parseExtensions)は上で済んでおり、semantics は不変。 */
        if (detOn()){ P.__v292Dfix190 = true;
          try { console.log(TAG, 'installed (deterministic mode: parse capture only)'); } catch(_){}
          return; }
        // inject (build wrap)。二重 wrap 防止。
        if (!P.build.__v292Dfix190){
          var orig = P.build.bind(P);
          var wrapped = function(){
            var r = orig.apply(this, arguments);
            /* ★fix834/(A): engineMode1 で fix192 が sys を所有している間は追記しない（R118F-G/G4）。 */
            try { if (on834() && owner192()){ d834('skipped'); return r; } } catch(e834){}
            try { if (r && typeof r.sys === 'string' && r.sys.indexOf(MARK190) < 0){ r.sys = r.sys + buildBlock(); } } catch(e){}
            return r;
          };
          wrapped.__v292Dfix190 = true;
          P.build = wrapped;
        }
        P.__v292Dfix190 = true;
        try { console.log(TAG, 'installed (build-wrap inject + parse capture)'); } catch(_){}
      } catch(e){}
    }
    install();
    // selfHeal: build が他fixで再wrapされて自分のwrapが外れたら入れ直す。
    setInterval(function(){ try { if (detOn()) return; var P = window.Planner; if (!P || !P.build) return;
      if (P.build.__v292Dfix190) return;
      /* ★fix834/(B): fix192 の wrapper が最外で、fix190 が既に chain 内に居るなら包み直さない（収束）。
         別の fix が包んだ場合は __v292NewEngine が最外に無いので従来どおり自己修復する。 */
      if (on834() && P.__v292Dfix190 && P.build.__v292NewEngine){ d834('healSkipped'); return; }
      install(); } catch(e){} }, 2500);   /* R118F-G/G1: flag ON では selfHeal しない */
    /* ★R118F-G/G2: readonly canonical contract。既存文言をそのまま1箇所へ集約する。
       fieldShort 系は fix192 の allowed field list が現在使っている文字列と完全に同一
       （＝参照へ切り替えても engineMode1 の sys は1バイトも変わらない）。新 semantics は足さない。 */
    var CONTRACT190 = { version: 'R118F-G/1',
      kizuFieldShort:        '負傷した瞬間だけ記入・治るまで保持',
      kankeiFieldShort:      '主人公や他者への今の関係',
      mikaiketsuFieldShort:  '抱えた感情の負債',
      retentionRuleShort:    '・傷/関係/未解決は中身がある時だけ書く（空なら省く）。一度書いた傷は治療されるまで毎ターン保持する。',
      persistentContractText: EMIT,
      buildPersistentBlock:  buildBlock };
    try { Object.freeze(CONTRACT190); } catch(e){}
    try { window.__v292Dfix190Contract = CONTRACT190; } catch(e){}

    /* ★R118F-G/G3: engineMode0 の注入を keeper の決定論的登録へ。
       identity は専用 marker で一意化する（substring dedup の偶然に依存しない）。
       engineMode1 では text を空文字にし、fix192 を唯一の state-prompt owner にする。
       flag OFF のときは text が常に空＝登録が在っても sys は1バイトも変わらない。 */
    try {
      window.__f379reg = window.__f379reg || [];
      if (!window.__f379reg.some(function(e){ return e && e.__v292Dfix190det; })){
        var ent190 = { off: 'v292Dfix190Off', marker: MARK190, prio: 1,
          text: function(){ try { if (!detOn()) return ''; if (engineOn190()) return ''; return buildBlock(); } catch(e){ return ''; } } };
        ent190.__v292Dfix190det = true;
        window.__f379reg.push(ent190);
      }
    } catch(e){}

    window.__v292Dfix190 = { store: store, buildBlock: buildBlock, detOn: detOn,
                             engineOn: engineOn190, contract: CONTRACT190 };
  })();

  // ====================================================================
  // 15. avatar_autofill (v292-D fix11)
  // 目的: ランダム生成 / saveSettings / addNpc 後、c.avatar が未設定なら
  //       Pollinations URL を自動生成して S.cast.*.avatar に格納する。
  //       これで設定 UI のアイコン枠の「?」が消える。
  // ====================================================================
  (function avatarAutofill(){
    var TAG = '[v292-D fix11]';

    function genUrl(name, desc, gender){
      if (!name) return '';
      var prompt = 'anime portrait of ';
      prompt += (gender === '男性') ? 'a young man, ' : 'a young woman, ';
      prompt += name + ', ';
      if (desc){
        var d = String(desc).replace(/^性別:\s*[男女][性]?[。、]?/, '').slice(0, 60);
        prompt += d + ', ';
      }
      prompt += 'character portrait, head and shoulders, visible clothing, detailed face, dark fantasy, dim moody lighting, muted desaturated colors, dark shadowy background, pale skin, somber gothic horror atmosphere, high quality'; /* v292Dfix285: 顔アップ緩和+服が見える(リナ基準) */
      var seed = 0;
      for (var i = 0; i < name.length; i++) seed = (seed * 31 + name.charCodeAt(i)) & 0x7fffffff;
      return 'https://image.pollinations.ai/prompt/' + encodeURIComponent(prompt) +
             '?width=384&height=384&seed=' + seed + '&nologo=true&model=flux';
    }

    function autofill(){
      try {
        if (typeof S === 'undefined' || !S || !S.cast) return 0;
        /* ★av2d (GPT 913 Q2: SCHEMA2_PORTRAIT_AUTHORITY = ASSET_V2_ONLY / EFXF run1): never write a legacy avatar URL into an Asset-v2 (or undecidable) document */
        try { var __av2m = window.__v292Dav2Map; if (__av2m && typeof __av2m.docSchema2 === 'function' && __av2m.docSchema2() !== false) return 0; } catch(__e){}
        var n = 0;
        function fillFor(c){
          if (!c || !c.name) return;
          if (!c.avatar){
            var u = genUrl(c.name, c.desc || '', c.gender || '');
            if (u){ c.avatar = u; n++; }
          }
        }
        if (S.cast.hero) fillFor(S.cast.hero);
        if (Array.isArray(S.cast.npcs)) S.cast.npcs.forEach(fillFor);
        if (n > 0){
          try { if (S.save) (typeof S.saveC==='function'?S.saveC('features.avatarFill3258'):S.save()); } catch(e){}
          try { if (typeof UI !== 'undefined' && UI && typeof UI.renderAll === 'function') UI.renderAll(); } catch(e){}
        }
        return n;
      } catch(e){
        console.warn(TAG, 'autofill err:', e && e.message);
        return 0;
      }
    }

    function register(){
      if (typeof UI !== 'object' || !UI || UI.__v292Fix11) return;

      if (typeof UI.saveSettings === 'function' && !UI.__v292Fix11SS){
        var origSS = UI.saveSettings.bind(UI);
        UI.saveSettings = function(){
          var r = origSS.apply(this, arguments);
          setTimeout(autofill, 50);
          return r;
        };
        UI.__v292Fix11SS = true;
      }

      if (typeof UI.randomFill === 'function' && !UI.__v292Fix11RF){
        var origRF = UI.randomFill.bind(UI);
        UI.randomFill = function(){
          var r = origRF.apply(this, arguments);
          setTimeout(autofill, 600);
          return r;
        };
        UI.__v292Fix11RF = true;
      }

      if (Array.isArray(UI._renderHooks)){
        UI._renderHooks.push(function avatarFillHook(){
          autofill();
        });
      }

      window.__v292 = window.__v292 || {};
      window.__v292.avatarAutofill = {
        genUrl: genUrl,
        autofill: autofill
      };
      UI.__v292Fix11 = true;
      console.log(TAG, 'avatar autofill registered');
    }

    whenReady(register);
  })();

  console.log('[v292] 15 features loaded (Phase 4-C: +dialogue_layout +aidungeon_style +gender_radio +narrative_recovery +avatar_autofill[v292-D fix8/9/10/11])');
})();

// === v292Dfix12 ===
(function(){
  if (window.__v292Dfix12Active) return;
  window.__v292Dfix12Active = true;
  
  // ----- Bug 1: narrative recovery V2 with (plan, ctx) signature -----
  function isNarrativeEmpty(narr) {
    if (!Array.isArray(narr) || narr.length === 0) return true;
    const joined = narr.join('').trim();
    if (joined.length < 4) return true;
    if (narr.every(n => /^[…\.\s物語が続]+$/.test(n))) return true;
    return false;
  }
  
  function isJapaneseValid(text) {
    if (!text || typeof text !== 'string') return false;
    if (!/[ぁ-ん]/.test(text)) return false;
    if (/[a-zA-Z]{3,}/.test(text)) return false;
    if (/[一-鿿]/.test(text) && !/[ぁ-んァ-ヶー]/.test(text)) return false;
    return true;
  }
  
  function recoveryExtV2(plan, ctx) {
    if (!plan || !ctx || !ctx.raw) return plan;
    if (!isNarrativeEmpty(plan.narrative)) return plan;
    
    const raw = ctx.raw;
    const match = raw.match(/"narrative"\s*:\s*\[([^\]]+)\]/);
    if (!match) return plan;
    
    try {
      const arrStr = '[' + match[1] + ']';
      const extracted = JSON.parse(arrStr.replace(/,\s*$/, ''));
      const cleaned = extracted
        .filter(s => typeof s === 'string' && isJapaneseValid(s))
        .slice(0, 40);
      if (cleaned.length > 0) {
        plan.narrative = cleaned;
        console.log('[v292Dfix12] narrative recovered from raw, lines:', cleaned.length);
      }
    } catch(e) {
      console.warn('[v292Dfix12] recovery JSON parse failed:', e);
    }
    return plan;
  }
  
  // Hook into Planner._parseExtensions
  function installRecovery() {
    if (!window.Planner || !window.Planner._parseExtensions) {
      setTimeout(installRecovery, 200);
      return;
    }
    if (!window.Planner._parseExtensions.__v292Dfix12) {
      window.Planner._parseExtensions.push(recoveryExtV2);
      window.Planner._parseExtensions.__v292Dfix12 = true;
      console.log('[v292Dfix12] narrative recovery V2 installed');
    }
  }
  installRecovery();
  
  // ----- Bug 2: gender radio CSS fix -----
  function injectCSS() {
    if (document.getElementById('v292Dfix12-style')) return;
    const style = document.createElement('style');
    style.id = 'v292Dfix12-style';
    style.textContent = `
      .v292-grow, .v292-grow label, #settingsOv label.v292-grow,
      .v292-grow > label {
        white-space: nowrap !important;
        flex: 0 0 auto !important;
        word-break: keep-all !important;
        min-width: max-content !important;
      }
      .v292-grow input[type="radio"] {
        flex: 0 0 auto !important;
        min-width: 16px !important;
      }
      @media (max-width: 480px) {
        .v292-grow label, #settingsOv label {
          font-size: 16px !important;
          min-height: 36px !important;
        }
      }
      @media (max-width: 360px) {
        .v292-grow label, #settingsOv label {
          font-size: 14px !important;
        }
      }
    `;
    document.head.appendChild(style);
    console.log('[v292Dfix12] gender radio CSS injected');
  }
  
  // Re-inject at multiple times to handle late-rendered overlays
  injectCSS();
  if (document.readyState !== 'complete') {
    document.addEventListener('DOMContentLoaded', injectCSS);
  }
  setTimeout(injectCSS, 500);
  setTimeout(injectCSS, 1500);
})();


// ====================================================================
// v292Dfix13 — gender radio overlap fix (radio circle covering label text)
// ====================================================================
// Session 9 報告: v292Dfix12 (white-space:nowrap + min-width:max-content)
//   を当てた後でも、設定 overlay の Hero/NPC 性別ラジオで
//   「女性」「男性」の 2 文字目 (性) が input[type=radio] の描画円に
//   visually 重なって読めない症状が残る。
// 原因: label の display:flex (gap:3px) では gap が radio の円と text
//   baseline の真上重ねを防げていない。Mobile WebKit 上で <input
//   type=radio> の rendered glyph が左方向にはみ出して描画される時、
//   gap だけでは間隔が確保されない。
// 修正: head に <style> sheet を !important 付きで注入し、
//   .v292-grow > label を display:inline-flex / gap:6px /
//   white-space:nowrap / min-width:max-content / position:relative にし、
//   input[type=radio] を flex:0 0 auto / position:static / float:none /
//   margin:0 / 固定 14x14 サイズで強制。これで radio 円と文字が分離。
// __v292Dfix13Active フラグで二重 inject 防止。fix12 と競合しない設計。
(function v292Dfix13(){
  if (window.__v292Dfix13Active) return;
  window.__v292Dfix13Active = true;
  var TAG = "[v292:Dfix13]";
  var STYLE_ID = "v292Dfix13-style";
  function buildCss(){
    return [
      "/* v292Dfix13: gender radio overlap fix */",
      ".v292-grow{",
      "  display:flex !important;",
      "  flex-wrap:wrap !important;",
      "  align-items:center !important;",
      "  column-gap:14px !important;",
      "  row-gap:6px !important;",
      "  margin:6px 0 !important;",
      "  width:100% !important;",
      "  box-sizing:border-box !important;",
      "}",
      ".v292-grow > span{",
      "  flex:0 0 auto !important;",
      "  min-width:60px !important;",
      "  font-size:11px !important;",
      "  color:var(--dim,#888) !important;",
      "  white-space:nowrap !important;",
      "  line-height:1.4 !important;",
      "}",
      ".v292-grow label{",
      "  display:inline-flex !important;",
      "  align-items:center !important;",
      "  gap:6px !important;",
      "  flex:0 0 auto !important;",
      "  min-width:-webkit-max-content !important;",
      "  min-width:max-content !important;",
      "  white-space:nowrap !important;",
      "  font-size:12px !important;",
      "  line-height:1.4 !important;",
      "  cursor:pointer !important;",
      "  padding:2px 4px 2px 2px !important;",
      "  margin:0 !important;",
      "  position:relative !important;",
      "  background:transparent !important;",
      "  color:var(--tx,#eee) !important;",
      "}",
      ".v292-grow label input[type=\"radio\"]{",
      "  -webkit-appearance:radio !important;",
      "  -moz-appearance:radio !important;",
      "  appearance:auto !important;",
      "  flex:0 0 auto !important;",
      "  width:14px !important;",
      "  height:14px !important;",
      "  min-width:14px !important;",
      "  min-height:14px !important;",
      "  max-width:14px !important;",
      "  max-height:14px !important;",
      "  margin:0 !important;",
      "  padding:0 !important;",
      "  position:static !important;",
      "  float:none !important;",
      "  vertical-align:middle !important;",
      "  transform:none !important;",
      "  top:auto !important;",
      "  left:auto !important;",
      "  right:auto !important;",
      "  bottom:auto !important;",
      "  inset:auto !important;",
      "  display:inline-block !important;",
      "  box-sizing:border-box !important;",
      "  opacity:1 !important;",
      "  visibility:visible !important;",
      "  pointer-events:auto !important;",
      "  cursor:pointer !important;",
      "  accent-color:var(--acc,#a08af0) !important;",
      "}",
      "@media (max-width: 420px){",
      "  .v292-grow{ column-gap:10px !important; }",
      "  .v292-grow label{ padding:3px 6px 3px 2px !important; }",
      "}"
    ].join("\n");
  }
  function inject(){
    try {
      var head = document.head || document.documentElement;
      if (!head) return false;
      var existing = document.getElementById(STYLE_ID);
      var css = buildCss();
      if (existing){ if (existing.textContent !== css) existing.textContent = css; return true; }
      var s = document.createElement("style");
      s.id = STYLE_ID; s.textContent = css; head.appendChild(s);
      console.log(TAG, "CSS injected (" + css.length + " chars)");
      return true;
    } catch(e){ console.warn(TAG, "inject error", e); return false; }
  }
  function whenDOM(fn){ if (document.readyState !== "loading") { fn(); return; } document.addEventListener("DOMContentLoaded", fn, { once: true }); }
  whenDOM(function(){ inject(); var n = 0; var iv = setInterval(function(){ if (!document.getElementById(STYLE_ID)) inject(); if (++n >= 20) clearInterval(iv); }, 500); });
  inject();
  console.log(TAG, "loaded (radio/label overlap fix active)");
})();

// =====================================================================
// === v292Dfix14 ===
// Goal: SAY/DO/STORY 後の narrative が「...」「…」 等の placeholder だけに
//       なる problem を確実に rescue する safety net。
//
// 背景 (fix12/13 で解消されなかった原因):
//   - fix12 の installRecovery は `window.Planner` を check していたが、
//     Planner は top-level `let`/`const` (グローバル lexical binding) で
//     window には属さない。よって polling が **永続的に空振り** し、
//     recoveryExtV2 が Planner._parseExtensions に push されていなかった。
//   - parsePlan が実際に extension を call するのは
//        Planner._parseExtensions[i](plan, { inputType, state: S, raw: rawText })
//     つまり **(plan, ctx)** signature。fix10 の `recoveryExt(rawResponse)`
//     は (rawResponse) 単一引数を想定していたため silently no-op。
//
// fix14 の対策:
//   A. `window.Planner = Planner` を set し、fix12 の polling 永続 retry を
//      retroactively 成功させる (V2 も入る)。
//   B. fix14 自体は (plan, ctx) signature の **recoveryExtV4** を末尾に push。
//      V2 でも救えない (raw 自体が空 or プレースホルダーのみ) ケースで
//      `synthFallback` で playerText/inputType ベースの最低限 narrative
//      を合成する。
//   C. detection を緩める: 「.」「…」「。」「..」 のみ / 6 文字未満 /
//      「物語が続く」「物語の続き」「（続く）」「(続く)」「to be continued」
//      「続く」を empty 扱い。
//   D. playerText 取得用に `#inp` textarea を watch して
//      `window.__v292Dfix14LastInput` に lock-in。
//   E. Setter trap で **後から Planner._parseExtensions が replace** された
//      ケースでも自動 reinstall (defense in depth)。
// =====================================================================
(function v292Dfix14(){
  if (window.__v292Dfix14Active) return;
  window.__v292Dfix14Active = true;

  var TAG = '[v292Dfix14]';
  var __e65rec = { n: 0, cur: null };   /* ★E6-5（laneE65-b）: stage3 で代替文を作った回数と、いま進行中の 1 回の parse 試行（guard の中）で作った代替文の行（cur）。メモリだけ・保存も送信もしない */

  // ----- Detection -----
  function isNarrativeEmpty(narr){
    if (!Array.isArray(narr)) return true;
    if (narr.length === 0) return true;
    var joined = narr.map(function(s){ return String(s||'').trim(); }).join('').trim();
    if (joined.length < 6) return true;
    // 記号・空白のみ
    if (/^[\.…。、・\s\n\r]+$/.test(joined)) return true;
    // 既知 placeholder 文字列
    if (/^(\.\.\.|\.\.|…+|。+|（続く）|\(続く\)|物語が続く|物語の続き|物語は続く|to\s*be\s*continued|続く|つづく)$/i.test(joined)) return true;
    return false;
  }

  function isJapaneseValid(text){
    if (!text || typeof text !== 'string') return false;
    var t = text.trim();
    if (t.length < 4) return false;
    if (!/[ぁ-ん]/.test(t)) return false;
    if (/[a-zA-Z]{4,}/.test(t)) return false;
    // 漢字のみ (ひらがな・カタカナ無し) は schema key の可能性が高い
    if (/[一-鿿]/.test(t) && !/[ぁ-んァ-ヶー]/.test(t)) return false;
    return true;
  }

  // ----- Recovery (Stage 1+2): ctx.raw から narrative を抽出 -----
  function extractFromRaw(raw){
    if (!raw || typeof raw !== 'string') return null;
    // Stage 1: "narrative":[...] regex
    var m1 = raw.match(/"narrative"\s*:\s*\[([\s\S]*?)\]/);
    if (m1){
      try {
        var arr = JSON.parse('[' + m1[1] + ']');
        var cleaned = arr
          .filter(function(s){ return typeof s === 'string' && isJapaneseValid(s); })
          .map(function(s){ return s.trim(); })
          .slice(0, 40);
        if (cleaned.length > 0) return cleaned;
      } catch(e){}
    }
    // Stage 2: 任意の quoted Japanese string を gather
    try {
      var rx = /"((?:[^"\\]|\\.){4,300})"/g;
      var match;
      var out = [];
      var seen = {};
      while ((match = rx.exec(raw)) !== null){
        try {
          var parsed = JSON.parse('"' + match[1] + '"');
          if (typeof parsed !== 'string') continue;
          var t = parsed.trim();
          if (t.length < 6) continue;
          if (!isJapaneseValid(t)) continue;
          if (/^(playerIntent|branchCandidates|narrative|kind|tone|label|type|id|main|side|talk|other|explore|aggressive|neutral|act|do|say|story)$/i.test(t)) continue;
          // v292Dfix17: branchCandidates の label が narrative に紛れ込むのを除外
          // ex: "リアの反応をじっと見つめる（DO）" / "(SAY)" 末尾 など
          if (/[（(]\s*(DO|SAY|STORY)\s*[）)]\s*$/i.test(t)) continue;
          if (/^[:：]\s/.test(t)) continue;
          if (seen[t]) continue;
          seen[t] = true;
          out.push(t);
          if (out.length >= 6) break;
        } catch(e){}
      }
      if (out.length > 0) return out;
    } catch(e){}
    return null;
  }

  // ----- Recovery (Stage 3): synth fallback -----
  function safeStr(s, max){
    if (s == null) return '';
    var t = String(s).trim();
    if (max && t.length > max) t = t.slice(0, max);
    return t;
  }

  function pickHeroName(S){
    try {
      if (S && S.cast){
        if (S.cast.hero && S.cast.hero.name) return safeStr(S.cast.hero.name, 30);
        if (S.cast.pc && S.cast.pc.name) return safeStr(S.cast.pc.name, 30);
        var keys = Object.keys(S.cast);
        for (var i = 0; i < keys.length; i++){
          var c = S.cast[keys[i]];
          if (c && (c.role === 'hero' || c.role === 'pc' || c.isHero) && c.name) return safeStr(c.name, 30);
        }
      }
    } catch(e){}
    return 'キャラクター';
  }

  function pickPlayerText(ctx){
    // 1. fix14 input watcher が捕まえた直近 input
    try {
      var x = window.__v292Dfix14LastInput;
      if (x && typeof x === 'string' && x.trim().length > 0) return safeStr(x, 200);
    } catch(e){}
    // 2. ctx に明示されたもの (将来拡張)
    if (ctx){
      if (ctx.playerText && typeof ctx.playerText === 'string') return safeStr(ctx.playerText, 200);
      if (ctx.userText && typeof ctx.userText === 'string') return safeStr(ctx.userText, 200);
    }
    // 3. 現在の input field の値 (まだ clear されていない場合)
    try {
      var el = document.getElementById('inp');
      if (el && el.value) return safeStr(el.value, 200);
    } catch(e){}
    return '';
  }

  function synthFallback(plan, ctx){
    try {
      var S = (ctx && ctx.state) || (typeof window !== 'undefined' && window.__v292Dfix14_S) || null;
      if (!S){ try { S = (0,eval)('typeof S !== "undefined" ? S : null'); } catch(e){} }
      var hero = pickHeroName(S);
      var inputType = (ctx && ctx.inputType) || 'STORY';
      var playerText = pickPlayerText(ctx);

      if (inputType === 'SAY'){
        if (playerText){
          return [
            '「' + playerText + '」と' + hero + 'は静かに口にした。',
            '声は場の空気にわずかに溶け、短い余韻だけが残る。',
            '相手の反応を待つあいだ、時間がゆるやかに引き伸ばされた。'
          ];
        }
        return [
          hero + 'は言葉を選びながら口を開いた。',
          '声は短く、しかし場の空気をかすかに揺らした。',
          '相手の反応を窺いながら、視線をそらさずにいる。'
        ];
      }
      if (inputType === 'DO'){
        if (playerText){
          return [
            hero + 'は「' + playerText + '」を試みた。',
            'その動作は短く、しかし場に小さな変化を残す。',
            '次に何が起きるかは、まだ定かではない。'
          ];
        }
        return [
          hero + 'は身を動かし、状況に小さな変化を加えた。',
          '次に起きることを見定めるように、視線を巡らせる。'
        ];
      }
      if (inputType === 'STORY'){
        if (playerText){
          return [
            playerText,
            '物語は静かに次の場面へと続いていく。'
          ];
        }
        return [
          '物語は息をひそめ、次の展開を待っている。',
          ' ' + hero + 'は、まだ動かない景色のなかに身を置いていた。'
        ];
      }
      return [
        hero + 'はその場で次の動きを伺っている。',
        '物語は静かに進み、わずかな気配だけが流れていく。'
      ];
    } catch(e){
      console.warn(TAG, 'synthFallback error', e);
      return ['物語は静かに進む。'];
    }
  }

  // ----- The actual extension -----
  function recoveryExtV4(plan, ctx){
    try {
      if (!plan) return plan;
      // narrative を array に強制
      if (!Array.isArray(plan.narrative)){
        plan.narrative = plan.narrative ? [String(plan.narrative)] : [];
      }
      if (!isNarrativeEmpty(plan.narrative)) return plan;

      // Stage 1+2: ctx.raw から救済
      if (ctx && ctx.raw){
        try {
          var rescued = extractFromRaw(ctx.raw);
          if (rescued && rescued.length > 0){
            plan.narrative = rescued;
            console.log(TAG, 'V4 stage12: rescued from raw, lines=' + rescued.length);
            if (!isNarrativeEmpty(plan.narrative)) return plan;
          }
        } catch(e){ console.warn(TAG, 'V4 stage12 err', e); }
      }

      // Stage 3: synth fallback
      try {
        var synth = synthFallback(plan, ctx);
        if (synth && synth.length > 0){
          plan.narrative = synth;
          try { __e65rec.n++; if (__e65rec.cur) Array.prototype.push.apply(__e65rec.cur, synth); } catch(_e65r){}   /* ★E6-5: 代替文を作った印（origin）。guard の試行の中でだけ行を控える。本文・plan には何も足さない */
          console.log(TAG, 'V4 stage3: synthesized fallback, lines=' + synth.length);
        }
      } catch(e){ console.warn(TAG, 'V4 stage3 err', e); }
    } catch(e){
      console.warn(TAG, 'recoveryExtV4 error', e);
    }
    return plan;
  }
  recoveryExtV4.__v292Dfix14 = true;

  // ----- Planner ref (handles top-level let/const not on window) -----
  function getPlannerRef(){
    try {
      var P = (0, eval)('typeof Planner !== "undefined" ? Planner : null');
      return P;
    } catch(e){ return null; }
  }

  // ----- Install V4 (idempotent + reinstallable) -----
  function ensureInstalled(){
    var P = getPlannerRef();
    if (!P || !Array.isArray(P._parseExtensions)) return false;

    // Expose to window so fix12's broken installRecovery (which polls
    // window.Planner) can finally succeed and push recoveryExtV2 too.
    // We use Object.defineProperty so we don't clobber later assignments.
    try {
      if (!window.Planner){
        try {
          Object.defineProperty(window, 'Planner', {
            value: P, writable: true, configurable: true, enumerable: false
          });
        } catch(e){ try { window.Planner = P; } catch(e2){} }
      }
    } catch(e){}

    if (P._parseExtensions.__v292Dfix14) return true;

    // Mark + push
    P._parseExtensions.push(recoveryExtV4);
    P._parseExtensions.__v292Dfix14 = true;
    console.log(TAG, 'V4 installed at position', P._parseExtensions.length - 1, 'of', P._parseExtensions.length);
    return true;
  }

  if (!ensureInstalled()){
    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      if (ensureInstalled()){
        console.log(TAG, 'V4 installed after', tries, 'polls');
        clearInterval(iv);
      } else if (tries > 600){ // 120s
        console.warn(TAG, 'V4 install timeout after', tries, 'polls');
        clearInterval(iv);
      }
    }, 200);
  }

  // Defense-in-depth: periodic re-check (in case _parseExtensions gets replaced)
  setInterval(function(){
    var P = getPlannerRef();
    if (!P || !Array.isArray(P._parseExtensions)) return;
    if (!P._parseExtensions.__v292Dfix14){
      P._parseExtensions.push(recoveryExtV4);
      P._parseExtensions.__v292Dfix14 = true;
      console.log(TAG, 'V4 re-installed (array was replaced)');
    }
  }, 3000);

  // ----- Input watcher to capture playerText for synth fallback -----
  function startInputWatcher(){
    var lastVal = '';
    function tick(){
      try {
        var el = document.getElementById('inp');
        if (!el) return;
        var v = el.value || '';
        if (v.trim().length > 0 && v !== lastVal){
          window.__v292Dfix14LastInput = v;
        }
        if ((!v || v.trim().length === 0) && lastVal && lastVal.trim().length > 0){
          // 直前まで text があって今 空 = submit 直後
          window.__v292Dfix14LastInput = lastVal;
        }
        lastVal = v;
      } catch(e){}
    }
    setInterval(tick, 100);
  }
  if (document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', startInputWatcher, { once: true });
  } else {
    startInputWatcher();
  }

  // Expose for diag
  window.__v292Dfix14 = {
    isNarrativeEmpty: isNarrativeEmpty,
    isJapaneseValid: isJapaneseValid,
    extractFromRaw: extractFromRaw,
    synthFallback: synthFallback,
    recoveryExtV4: recoveryExtV4,
    ensureInstalled: ensureInstalled,
    pickPlayerText: pickPlayerText
  };

  /* ★E6-5（laneE65-b・GPT #127-MC M6・P1／#127-MO C）: fix235/fix216 の書き直しの parse で stage3 の代替文しか出なかったら、その書き直しを「採らない」。
     実測: 書き直しの応答が「<say who=…>「……」</say>」や英語の断り文だけだと、parse で本文が空→上の stage3 が代替文（40 字超）を入れ→
     G.submit の採る条件（narrative.join('').length > 40）を通り、まともな 1 回目を定型文で置き換えていた。
     guard(fn) = 書き直しの parse をそのまま呼び、その parse の間に stage3 が走ったときだけ、代替文の行を除いた長さで同じ 40 字の条件を見る。
     足りなければ null を返す（G.submit は null を「採らない」と扱う＝1 回目を採る。E64 の alt も accept(null)=false で「採らない」側の戻しをする）。
     stage3 が走らなかった parse・OFF・kill では fn() の戻り値をそのまま返す＝44-b と同一。代替文を入れる側（stage3）の動きは不変。
     既定 E65_DEFAULT_ON（下の定数）／kill: localStorage v292DfixE65Off='1'（常に優先）／定数 false のときの opt-in: v292DfixE65On='1'。 */
  var E65_DEFAULT_ON = true;
  var __e65st = { calls: 0, synth: 0, dropped: 0, keptOwn: 0, errors: 0 }, __e65last = null;
  function __e65on(){ try { if (localStorage.getItem('v292DfixE65Off') === '1') return false; return E65_DEFAULT_ON || localStorage.getItem('v292DfixE65On') === '1'; } catch(e){ return false; } }
  window.__v292DfixE65 = {
    VER: '20261024-laneE65-b',
    on: __e65on,
    guard: function(fn){
      if (!__e65on()) return fn();
      /* 印の有効範囲 = この 1 回の parse 試行だけ（GPT #127-MO C）。試行ごとに新しい控え（mine）を作り、終わったら（例外でも）前の値へ戻す。
         前の試行・1 回目の parse・別の書き直しで作った代替文はここに入らない。 */
      var prev = __e65rec.cur, mine = [], p;
      __e65rec.cur = mine;
      try { p = fn(); } finally { __e65rec.cur = prev; }
      __e65st.calls++;
      if (!mine.length) return p;               /* この試行では代替文を作っていない＝そのまま */
      try {
        __e65st.synth++;
        if (!p || !Array.isArray(p.narrative)) return p;
        var sy = {}; mine.forEach(function(l){ sy[String(l == null ? '' : l).trim()] = 1; });
        var own = p.narrative.filter(function(l){ return !sy[String(l == null ? '' : l).trim()]; }).join('').length;
        __e65last = { lines: p.narrative.length, synthLines: mine.length, own: own };
        if (own > 40){ __e65st.keptOwn++; __e65last.ok = 'kept-own'; return p; }
        __e65st.dropped++; __e65last.ok = 'dropped'; return null;
      } catch(e){ __e65st.errors++; return p; }
    },
    last: function(){ return __e65last ? JSON.parse(JSON.stringify(__e65last)) : null; },
    stats: function(){ return JSON.parse(JSON.stringify(__e65st)); }
  };

  console.log(TAG, 'IIFE loaded — narrative recovery V4 active');
})();


// ====================================================================
// v292Dfix15 — dialogue pronoun resolver
// ====================================================================
// Session report: narrative 内の「彼女「あっ……！？」」「彼「ぐっ」」
//   のような代名詞付きセリフが会話ログに抽出されない。
// 原因:
//   - dialogue_layout の Pattern A は と言/答/叫 等の suffix 必須
//     → 「彼女「あっ」」(suffix なし) はマッチしない
//   - Pattern B は cast 登録名のみ → 「彼女」は cast にない
//   - Pattern C は ^/。/、/！/？/\n 直後の bare 「」 のみ
//     → 「彼女「」」前に文字があるので不発
//   結果: 代名詞付きセリフが完全にスルーされる。
// 修正:
//   - 既存 dialogue_layout の renderStream hook を取り外し
//   - enhanced renderStream を新 hook として install
//   - Pattern A verb list 拡張 (呟/漏/喚/喘/呻/吼/吠/喝/促)
//   - Pattern A の name 末尾が代名詞なら resolve
//   - Pattern D 新設: pronoun + 「」 (suffix 不要) → resolve
//   - resolvePronoun: 直前 pre-context の同性別 named speaker
//     → cast 内最初の同性別 NPC → 最近言及名、の 3 段階 fallback
//   - 性別は cast.gender (gender_radio 由来) と desc heuristic 両用
//   - Markdown ** strip は既存 fix4 のまま継承
//   - SAY playerText echo 抑止も既存通り
// __v292Dfix15Active フラグで二重 install 防止。fix12/13/14 と非競合。
// ====================================================================
(function v292Dfix15(){
  if (window.__v292Dfix15Active) return;
  window.__v292Dfix15Active = true;
  var TAG = '[v292:Dfix15]';

  var FEMALE_PRONOUNS = ['彼女','あの女','あの少女','少女'];
  var MALE_PRONOUNS   = ['彼','あの男','あの少年','少年'];
  var ALL_PRONOUNS    = FEMALE_PRONOUNS.concat(MALE_PRONOUNS);

  function isFemalePronoun(p){ return FEMALE_PRONOUNS.indexOf(p) >= 0; }
  function isMalePronoun(p){ return MALE_PRONOUNS.indexOf(p) >= 0; }

  function whenDom(fn){
    if (document.readyState === 'loading'){
      document.addEventListener('DOMContentLoaded', fn, { once: true });
    } else {
      try { fn(); } catch(e){ console.warn(TAG, 'init err:', e && e.message); }
    }
  }

  function getState(){
    try {
      /* ★fix551: 正式API(fix539)を先頭に。以降の経路は従来どおり(追加のみ)。 */
      var a = window.__chronicleGetState ? window.__chronicleGetState('features') : null; if (a) return a;
    } catch(e){}
    try {
      if (typeof S !== 'undefined' && S) return S;
      if (typeof window !== 'undefined' && window.S) return window.S;
      return JSON.parse(localStorage.getItem(window.__chr6Key ? window.__chr6Key() : 'chr6') || '{}');
    } catch(e){ return {}; }
  }

  function escHtml(s){
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function isHero(name){
    if (!name) return false;
    var st = getState();
    var h = ((st.cast || {}).hero || {}).name;
    return !!(h && (h === name || name.indexOf(h) !== -1));
  }

  function avatarUrlLocal(name, desc, gender){
    if (!name) return '';
    var prompt = 'anime portrait of ';
    prompt += (gender === '男性') ? 'a young man, ' : 'a young woman, ';
    prompt += name + ', ';
    if (desc){
      var d = String(desc).replace(/^性別:\s*[男女][性]?[。、]?/, '').slice(0, 60);
      prompt += d + ', ';
    }
    prompt += 'character portrait, head and shoulders, visible clothing, detailed face, dark fantasy, dim moody lighting, muted desaturated colors, dark shadowy background, pale skin, somber gothic horror atmosphere, high quality'; /* v292Dfix285: 顔アップ緩和+服が見える(リナ基準) */
    var seed = 0;
    for (var i = 0; i < name.length; i++) seed = (seed * 31 + name.charCodeAt(i)) & 0x7fffffff;
    return 'https://image.pollinations.ai/prompt/' + encodeURIComponent(prompt) +
           '?width=384&height=384&seed=' + seed + '&nologo=true&model=flux';
  }

  function getAvatar(name){
    if (!name) return '';
    var st = getState();
    var cast = st.cast || {};
    function genUrl(c){
      try { return avatarUrlLocal(c.name || '', c.desc || '', c.gender || ''); }
      catch(e){ return ''; }
    }
    if (cast.hero && cast.hero.name === name){
      return cast.hero.avatar || genUrl(cast.hero);
    }
    var npcs = cast.npcs || [];
    if (Array.isArray(npcs)){
      for (var i = 0; i < npcs.length; i++){
        var n = npcs[i];
        if (n && n.name && (n.name === name || name.indexOf(n.name) !== -1)){
          return n.avatar || genUrl(n);
        }
      }
    }
    return '';
  }

  function castInfo(){
    var st = getState();
    var cast = st.cast || {};
    var names = [];
    var byName = {};
    if (cast.hero && cast.hero.name){
      names.push(cast.hero.name);
      byName[cast.hero.name] = cast.hero;
    }
    if (Array.isArray(cast.npcs)){
      cast.npcs.forEach(function(n){
        if (n && n.name){
          names.push(n.name);
          byName[n.name] = n;
        }
      });
    }
    return { cast: cast, names: names, byName: byName };
  }

  function inferGenderFromDesc(c){
    if (!c) return '';
    if (c.gender === '女性' || c.gender === '男性') return c.gender;
    var s = (c.desc || '') + ' ' + (c.name || '') + ' ' + (c.personality || '');
    var fHits = (s.match(/(少女|令嬢|乙女|女王|王女|魔女|尼僧|シスター|聖女|淑女|姉|妹|母|妻|娘|女性|女子|お嬢|彼女)/g) || []).length;
    var mHits = (s.match(/(少年|青年|男性|男子|彼[^女]|王子|騎士|戦士|兄|弟|父|夫|息子|青年|若者)/g) || []).length;
    if (fHits > mHits) return '女性';
    if (mHits > fHits) return '男性';
    return '';
  }

  function resolvePronoun(pronoun, preContext, info){
    if (!info || !info.names || !info.names.length) return null;
    var female = isFemalePronoun(pronoun);
    var male   = isMalePronoun(pronoun);

    var pat = info.names.map(function(n){
      return n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('|');
    if (!pat) return null;
    var rx = new RegExp('(' + pat + ')', 'g');

    var matches = [];
    var m;
    while ((m = rx.exec(preContext))) matches.push(m[1]);

    // 1) Most recent same-gender name in pre-context
    for (var i = matches.length - 1; i >= 0; i--){
      var nm = matches[i];
      var c = info.byName[nm];
      var g = c ? (c.gender || inferGenderFromDesc(c)) : '';
      if (female && g === '女性') return nm;
      if (male && g === '男性') return nm;
    }
    // 2) Pronoun has definite gender — fall back to first same-gender cast member
    if (female || male){
      for (var k = 0; k < info.names.length; k++){
        var name2 = info.names[k];
        var c2 = info.byName[name2];
        var g2 = c2 ? (c2.gender || inferGenderFromDesc(c2)) : '';
        if (female && g2 === '女性') return name2;
        if (male && g2 === '男性') return name2;
      }
    }
    // 3) Last resort: most recent name regardless of gender
    if (matches.length) return matches[matches.length - 1];
    return null;
  }

  function extractDialoguesEnhanced(narrSrc, turn){
    if (!narrSrc) return [];
    var src = Array.isArray(narrSrc) ? narrSrc.join('\n') : String(narrSrc);
    src = src.replace(/\*\*/g, '');
    var out = [];
    var seen = Object.create(null);
    var info = castInfo();
    var cast = info.cast;
    var names = info.names;

    function hasText(text){
      for (var k in seen){
        if (k.indexOf('|' + text) === k.length - text.length - 1) return true;
      }
      return false;
    }
    function pushUnique(speaker, text, isHeroFlag){
      text = (text == null ? '' : String(text)).trim();
      if (!text) return;
      speaker = (speaker == null ? '' : String(speaker)).trim();
      if (ALL_PRONOUNS.indexOf(speaker) >= 0){
        speaker = '';
      }
      var k = (speaker || '') + '|' + text;
      if (seen[k]) return;
      if (!speaker && hasText(text)) return;
      seen[k] = true;
      var item = { speaker: speaker, text: text };
      if (isHeroFlag) item.isHero = true;
      out.push(item);
    }

    var namePat = names.filter(function(n){ return n; }).map(function(n){
      return n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('|');

    // SAY echo suppression
    if (turn && turn.inputType === 'SAY' && turn.playerText){
      var pt = String(turn.playerText).trim();
      if (pt){
        seen['|' + pt] = true;
        seen['主人公|' + pt] = true;
        var heroName = cast.hero && cast.hero.name;
        if (heroName && heroName !== '主人公') seen[heroName + '|' + pt] = true;
      }
    }

    // v292Dfix17: quote class unified to 「」『』〝〟 (Hermes 4 uses 〝〟 heavily).
    // 各パターンの open/close を character class に拡張し、Pattern E/F (post-quote attribution) を追加。

    // Pattern A: name + [「『〝]QUOTE[」』〟] + と...verb
    var rxA = /([一-鿿ぁ-ゖァ-ヺ々ー・]+?)(?:は|が|の)?[「『〝]([^」』〟]+?)[」』〟](?:と[^」』〟]*?(?:言|答|命|叫|問|呼|尋|応|返|笑|囁|吐|怒鳴|呟|漏|喚|喘|呻|吼|吠|喝|促))/g;
    var m;
    while ((m = rxA.exec(src))){
      var spA = (m[1] || '').trim();
      var dlgA = (m[2] || '').trim();
      var pronounSuffix = null;
      for (var pi = 0; pi < ALL_PRONOUNS.length; pi++){
        var pr = ALL_PRONOUNS[pi];
        if (spA === pr || (spA.length > pr.length && spA.slice(-pr.length) === pr)){
          pronounSuffix = pr;
          break;
        }
      }
      if (pronounSuffix){
        var resolvedA = resolvePronoun(pronounSuffix, src.substring(0, m.index), info);
        if (resolvedA) spA = resolvedA;
        else spA = '';
      }
      pushUnique(spA, dlgA);
    }

    // Pattern B: cast name + [「『〝]QUOTE[」』〟] (no verb suffix)
    if (namePat){
      var rxB = new RegExp('(?:^|\\n|。|、|」|』|〟|\\s)(' + namePat + ')(?:は|が|の)?[「『〝]([^」』〟]+?)[」』〟]', 'g');
      while ((m = rxB.exec(src))){
        pushUnique(m[1].trim(), m[2].trim());
      }
    }

    // Pattern D: pronoun + [「『〝]QUOTE[」』〟] → resolve to recent named speaker
    var rxD = /(彼女|あの女|あの少女|少女|彼|あの男|あの少年|少年)(?:は|が|の)?[「『〝]([^」』〟]+?)[」』〟]/g;
    while ((m = rxD.exec(src))){
      var pronoun = m[1];
      var dlgD = (m[2] || '').trim();
      if (!dlgD) continue;
      var pre = src.substring(0, m.index);
      var resolvedD = resolvePronoun(pronoun, pre, info);
      if (resolvedD){
        pushUnique(resolvedD, dlgD);
      } else if (cast.hero && cast.hero.name){
        var hero = cast.hero;
        var hg = hero.gender || inferGenderFromDesc(hero);
        if (isFemalePronoun(pronoun) && hg === '女性'){
          pushUnique(hero.name, dlgD);
        } else if (isMalePronoun(pronoun) && hg === '男性'){
          pushUnique(hero.name, dlgD);
        } else if (cast.npcs && cast.npcs[0] && cast.npcs[0].name){
          pushUnique(cast.npcs[0].name, dlgD);
        } else {
          pushUnique(hero.name, dlgD);
        }
      } else {
        pushUnique(pronoun, dlgD);
      }
    }

    // Pattern E (NEW v292Dfix17): [「『〝]QUOTE[」』〟] + NAME + は/が + ...verb (post-quote attribution)
    // 例: 「……感じるよ」リアはそう答えた / 〝なんだろう〟イヴが呟いた
    if (namePat){
      var rxE = new RegExp('[「『〝]([^」』〟]+?)[」』〟]\\s*(' + namePat + ')(?:は|が)(?:[^。]{0,40})?(?:言|答|応|呟|尋|叫|呼|笑|囁|返|促|命|問|怒鳴|喚)', 'g');
      while ((m = rxE.exec(src))){
        var dlgE = (m[1] || '').trim();
        var spE = (m[2] || '').trim();
        if (dlgE && spE) pushUnique(spE, dlgE);
      }
    }

    // Pattern F (NEW v292Dfix17): [「『〝]QUOTE[」』〟] + 代名詞は/が (post-quote pronoun)
    var rxF = /[「『〝]([^」』〟]+?)[」』〟]\s*(彼女|あの女|あの少女|少女|彼|あの男|あの少年|少年)(?:は|が)/g;
    while ((m = rxF.exec(src))){
      var dlgF = (m[1] || '').trim();
      var prnF = m[2];
      if (!dlgF) continue;
      var preF = src.substring(0, m.index);
      var resolvedF = resolvePronoun(prnF, preF, info);
      if (resolvedF) pushUnique(resolvedF, dlgF);
    }

    // Pattern G (NEW v292Dfix18+20): [「Q」](と)?(、)?NAME(の|から)…(声|言葉|呟き|呼びかけ|応答|問い|返事|叫び|囁き|嘆息|溜息|怒鳴り|喘ぎ|呻き|笑み|笑い)
    // 例: 「気づかなかった？」と、セルジオの低い声が静寂を破った
    //     「やめて」と、リアの呟きが漏れた
    //     「ここよ」リアの声が答えた
    // Pattern E が NAME(は|が) しか拾わなかった漏れを補完。属格 / 起点 助詞 + 発話関連名詞 で attribute。
    var ATTR_NOUNS_BASE = '声|言葉|呟き|つぶやき|呼びかけ|応答|問い|返事|叫び|囁き|嘆息|溜息|怒鳴り|喘ぎ|呻き|笑み|笑い';
    if (namePat){
      var rxG = new RegExp('[「『〝]([^」』〟]+?)[」』〟]\\s*と?\\s*[、,。]?\\s*(' + namePat + ')(?:の|から)(?:[^。]{0,40})?(?:' + ATTR_NOUNS_BASE + ')', 'g');
      while ((m = rxG.exec(src))){
        var dlgG = (m[1] || '').trim();
        var spG = (m[2] || '').trim();
        if (dlgG && spG) pushUnique(spG, dlgG);
      }
    }

    // Pattern H (NEW v292Dfix21): [「Q」](と)?(、)?PRONOUN(の)…(body-part|attribute-noun)
    //   ex: 「う…」と、彼の喉が小さく震えた / 「あぁ」と、彼女の唇が動いた
    //   代名詞 + の + 発話源 (喉/口/唇/息/呼吸/etc.) または ATTR_NOUNS。
    //   代名詞 → 直前の同性別 named char に解決して attribute。
    var ATTR_NOUNS_H = ATTR_NOUNS_BASE + '|喉|口|唇|息|呼吸|表情|顔|声音|口元';
    var rxH = new RegExp('[「『〝]([^」』〟]+?)[」』〟]\\s*と?\\s*[、,。]?\\s*(彼女|彼)(?:の)(?:[^。]{0,40})?(?:' + ATTR_NOUNS_H + ')', 'g');
    while ((m = rxH.exec(src))){
      var dlgH = (m[1] || '').trim();
      var prnH = m[2];
      if (!dlgH) continue;
      var preH = src.substring(0, m.index);
      var resolvedH = resolvePronoun(prnH, preH, info);
      if (resolvedH) pushUnique(resolvedH, dlgH);
    }

    // Pattern C: bare [「『〝]QUOTE[」』〟] after sentence boundary, with post-quote NAME peek
    var rxC = /(?:^|[\n。、！？])[「『〝]([^」』〟]{2,80})[」』〟]/g;
    while ((m = rxC.exec(src))){
      var dlgC = m[1].trim();
      if (hasText(dlgC)) continue;
      // v292Dfix89: skip non-speech quotes (「X」という事実 / のような / みたいな 等は
      // 引用・概念であって発話ではない)。Pattern C の bare quote 拾いが地の文を
      // 会話ログに混ぜる原因だったので除外する。
      var __afterEC = src.slice(m.index + m[0].length, m.index + m[0].length + 10);
      if (/^(?:という(?:事実|言葉|もの|こと|名前?|概念|感覚|感じ|気持ち|思い|考え|意味|響き|噂|話|風|点|わけ|の)|といった(?:もの|こと)|のような|のように|みたいな|みたいに|的な)/.test(__afterEC)) continue;
      var pos = m.index;
      var preContext = src.substring(Math.max(0, pos - 200), pos);
      var speaker = '';
      // v292Dfix17: post-quote NAME peek (handles "「Q」NAMEは...verb" patterns Pattern E may have missed)
      var quoteEndMatch = src.slice(pos).match(/[「『〝][^」』〟]+[」』〟]/);
      if (quoteEndMatch){
        var quoteEndIdx = pos + quoteEndMatch.index + quoteEndMatch[0].length;
        var afterCtx = src.substring(quoteEndIdx, Math.min(src.length, quoteEndIdx + 40));
        if (namePat){
          var postNameRx = new RegExp('^\\s*(' + namePat + ')(?:は|が)');
          var postM = afterCtx.match(postNameRx);
          if (postM) speaker = postM[1];
        }
      }
      if (!speaker && namePat){
        var nameRx = new RegExp('(' + namePat + ')', 'g');
        var lastMatch = null, nm2;
        while ((nm2 = nameRx.exec(preContext))) lastMatch = nm2[1];
        if (lastMatch) speaker = lastMatch;
      }
      if (!speaker){
        var lastPronoun = null, lastPronounIdx = -1;
        for (var ppi = 0; ppi < ALL_PRONOUNS.length; ppi++){
          var pp = ALL_PRONOUNS[ppi];
          var idx = preContext.lastIndexOf(pp);
          if (idx > lastPronounIdx){ lastPronoun = pp; lastPronounIdx = idx; }
        }
        if (lastPronoun){
          var resolvedC = resolvePronoun(lastPronoun, preContext, info);
          if (resolvedC) speaker = resolvedC;
        }
      }
      pushUnique(speaker, dlgC);
    }

    // SAY fallback
    if (out.length === 0 && turn && turn.inputType === 'SAY' && turn.playerText){
      var q = src.match(/「([^「」]+?)」/);
      var __heroName2 = (cast.hero && cast.hero.name) ? cast.hero.name : '主人公';
      if (q) pushUnique(__heroName2, q[1], true);
    }

    // v292Dfix89: stable reading order — sort by first occurrence in source
    // so the conversation log follows narrative order and stays stable as
    // turns accumulate (Pattern A–H+C run in pattern order, not text order).
    out.sort(function(a,b){
      var ia = src.indexOf(a.text); if (ia === -1) ia = Number.MAX_SAFE_INTEGER;
      var ib = src.indexOf(b.text); if (ib === -1) ib = Number.MAX_SAFE_INTEGER;
      return ia - ib;
    });
    return out;
  }

  function addCard(speaker, text, isHeroFlag){
    var stream = document.getElementById('dialogue-stream');
    if (!stream) return;
    var av = getAvatar(speaker);
    var avHtml = av
      ? '<img src="' + escHtml(av) + '" alt="' + escHtml(speaker) + '" loading="lazy"'
        + ' onerror="this.parentNode.textContent=String.fromCharCode(63)">'
      : '?';
    var card = document.createElement('div');
    card.className = 'v292-dlg-card' + (isHeroFlag ? ' hero-card' : '');
    card.innerHTML =
      '<div class="dlg-av">' + avHtml + '</div>'
      + '<div class="dlg-body">'
      +   '<div class="dlg-name">' + escHtml(speaker || '???') + '</div>'
      +   '<div class="dlg-text">' + escHtml(text) + '</div>'
      + '</div>';
    stream.appendChild(card);
  }

  function renderStreamV15(){
    // v292Dfix200: 単一権威モードでは base は描かない(wipeもしない)。fix66 が全責任を持つ。
    if (window.__v292ConvlogSolo){
      try { var __ns66 = window.__v292Dfix66; if (__ns66 && typeof __ns66.repair === 'function') __ns66.repair(); } catch(__e200){}
      return;
    }
    var stream = document.getElementById('dialogue-stream');
    if (!stream) return;
    stream.innerHTML = '';
    var st = getState();
    var turns = st.turns || [];
    for (var i = 0; i < turns.length; i++){
      var t = turns[i];
      if (!t) continue;
      // v292Dfix178: fix169対象ターン(t._convSaysが配列=会話ログはgenConvLog由来)は、
      //   このbaseレンダラーで本文「」から抽出してカードを作らない。fix66が_convSaysから描く。
      //   baseが本文「」を拾うと、解決不能な発話を???話者にしたり、fix66の正規カードと二重になる。
      //   旧ターン(_convSays無し)は従来通りbaseが描く(互換)。生成スキップなのでカード削除は起きずfix128ループ無し。
      if (Array.isArray(t._convSays)) continue;
      if (t.playerText && t.inputType === 'SAY'){
        var __heroName1 = (st && st.cast && st.cast.hero && st.cast.hero.name) ? st.cast.hero.name : '主人公';
        addCard(__heroName1, t.playerText, true);
      }
      var ds = extractDialoguesEnhanced(t.narrative, t);
      for (var j = 0; j < ds.length; j++){
        var d = ds[j];
        addCard(d.speaker, d.text, d.isHero || isHero(d.speaker));
      }
    }
    stream.scrollTop = stream.scrollHeight;
  }

  function removeOldHook(UI){
    if (!UI || !Array.isArray(UI._renderHooks)) return 0;
    var removed = 0;
    for (var i = UI._renderHooks.length - 1; i >= 0; i--){
      var h = UI._renderHooks[i];
      if (h && h.name === 'dialogueLayoutHook'){
        UI._renderHooks.splice(i, 1);
        removed++;
      }
    }
    return removed;
  }

  function getUIRef(){
    try {
      var U = (0, eval)('typeof UI !== "undefined" ? UI : null');
      return U;
    } catch(e){ return null; }
  }

  function tryInstall(){
    var UI = getUIRef();
    if (!UI || !Array.isArray(UI._renderHooks)) return false;
    if (!window.__v292 || !window.__v292.dialogueLayout) return false;
    if (UI._renderHooks.__v292Dfix15) return true;

    var removed = removeOldHook(UI);

    window.__v292.dialogueLayout.renderStream = renderStreamV15;
    window.__v292.dialogueLayout.extractDialogues = extractDialoguesEnhanced;

    UI._renderHooks.push(function dialogueLayoutHookV15(/* turn */){
      try { renderStreamV15(); }
      catch(e){ console.warn(TAG, 'render err:', e && e.message); }
    });
    UI._renderHooks.__v292Dfix15 = true;

    try { renderStreamV15(); }
    catch(e){ console.warn(TAG, 'initial render err:', e && e.message); }

    window.__v292 = window.__v292 || {};
    window.__v292.dfix15 = {
      renderStream: renderStreamV15,
      extractDialogues: extractDialoguesEnhanced,
      resolvePronoun: resolvePronoun,
      castInfo: castInfo
    };

    console.log(TAG, 'pronoun resolver active (removed=' + removed +
                ' old dialogueLayoutHook(s), installed dialogueLayoutHookV15)');
    return true;
  }

  function init(){
    if (tryInstall()) return;
    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      if (tryInstall()){
        console.log(TAG, 'installed after', tries, 'polls');
        clearInterval(iv);
      } else if (tries > 600){ // 120s
        console.warn(TAG, 'install timeout after', tries, 'polls');
        clearInterval(iv);
      }
    }, 200);
  }

  whenDom(init);
})();

// ====================================================================
// v292Dfix16 — character gender enforcement (キャラ性別違反バグ修正)
// ====================================================================
// Bug report 2026-05-14 (BUG_REPORT_2026-05-14_char_setting_drift.md):
//   ユーザーが gender_radio で設定したキャラ性別と LLM 描写が食い違う。
//   例: 「ガイア（男性）」NPC が narrative で「彼女」と書かれる、
//       「イヴ（女性）」設定なのに男性的描写、など。
//
// Hypothesis A 確定 (実機検証 2026-05-14):
//   1. Planner.build の user payload は { name, desc, personality, coreDesire,
//      coreFear, wound } のみで **gender フィールド自体が含まれない**
//   2. sys プロンプトに「キャラの声」内で「ガイア（男性、...）」と書かれては
//      いるが、attention が低い「口調指示」の文脈に埋もれる
//   3. 直前 narrative に LLM の誤用が含まれると、次ターンの recentHistory で
//      再強化されて誤用が継続する (Hypothesis C も寄与)
//
// 修正アプローチ:
//   A. sys プロンプト先頭に【キャラ性別（絶対遵守 — 最優先ルール）】ブロックを挿入
//      → Planner._extensions に登録 (sys を mutate)
//   B. user payload の cast.protagonist と cast.npcs[] に gender フィールドを注入
//      → Planner._userExtensions に登録 (user JSON を rebuild)
//   C. user payload の recentHistory 内の誤用代名詞を、cast 設定に基づき正解に
//      置換 (例: 男性ガイアの直後の「彼女」→「彼」)
//      → 同じく _userExtensions 内で処理
//   D. parsePlan 結果 plan.narrative に対しても同じ pronoun fix を実行
//      → Planner._parseExtensions に登録、S.turns に保存される前に修正
//
// 既存機能との非競合:
//   - fix15 dialogue_pronoun_resolver は display 時 (renderStream) の代名詞→
//     名前置換。本 fix16 は prompt と保存 narrative を対象とする preventive 層。
//     互いに介入レイヤが異なり競合しない。
//   - fix14 narrative recovery V4 は plan.narrative が空のときの synth fallback。
//     本 fix16 の parse ext は plan.narrative が非空のときに pronoun を正規化する。
//     fix14 が V4 で push されるのに対し fix16 は最後に push されるため、
//     fix14 の rescue 結果に対しても fix16 の pronoun fix が掛かる。
//
// __v292Dfix16Active flag で IIFE 二重実行防止。
// _extensions / _userExtensions / _parseExtensions それぞれに __v292Dfix16* flag。
// 3 秒 polling で配列 replace されても自動 reinstall。
// ====================================================================
(function v292Dfix16(){
  if (window.__v292Dfix16Active) return;
  window.__v292Dfix16Active = true;
  var TAG = '[v292:Dfix16]';

  function getState(){
    try {
      /* ★fix551: 正式API(fix539)を先頭に。以降の経路は従来どおり(追加のみ)。 */
      var a = window.__chronicleGetState ? window.__chronicleGetState('features') : null; if (a) return a;
    } catch(e){}
    try {
      if (typeof S !== 'undefined' && S) return S;
      if (typeof window !== 'undefined' && window.S) return window.S;
    } catch(e){}
    return null;
  }

  function getCast(){
    var st = getState();
    if (!st || !st.cast) return null;
    var hero = st.cast.hero || {};
    var npcs = Array.isArray(st.cast.npcs) ? st.cast.npcs : [];
    return { hero: hero, npcs: npcs };
  }

  // ヒューリスティック: gender 未設定キャラに対し desc/name から推測
  function inferGender(c){
    if (!c) return '';
    if (c.gender === '男性' || c.gender === '女性') return c.gender;
    var s = (c.desc || '') + ' ' + (c.name || '') + ' ' + (c.personality || '');
    var fHits = (s.match(/(少女|令嬢|乙女|女王|王女|魔女|尼僧|シスター|聖女|淑女|姉(?!弟)|妹|母|妻|娘|女性|女子|お嬢)/g) || []).length;
    var mHits = (s.match(/(少年|青年|男性|男子|王子|騎士|兄(?!弟)|弟|父|夫|息子|若者|郎)/g) || []).length;
    if (fHits > mHits) return '女性';
    if (mHits > fHits) return '男性';
    return '';
  }

  function buildGenderBlock(cast){
    var entries = [];
    if (cast.hero && cast.hero.name){
      var hg = cast.hero.gender || inferGender(cast.hero);
      if (hg) entries.push('・**' + cast.hero.name + '**:**' + hg + '** (主人公)');
    }
    cast.npcs.forEach(function(n){
      if (n && n.name){
        var ng = n.gender || inferGender(n);
        if (ng) entries.push('・**' + n.name + '**:**' + ng + '**');
      }
    });
    if (!entries.length) return '';
    return [
      '',
      '━━━━━━━━━━━━━━━━━━━━━━━━━',
      '【キャラ性別（絶対遵守 — 最優先ルール）】',
      '━━━━━━━━━━━━━━━━━━━━━━━━━',
      entries.join('\n'),
      '',
      '★以下のルールを厳格に守ること。違反した行は無効として破棄される:',
      '・男性キャラを「彼女」「あの女」「少女」「女の子」「彼女の◯」等の女性的代名詞・呼称で呼ばない',
      '・女性キャラを「彼」「あの男」「少年」「男の子」「彼の◯」等の男性的代名詞・呼称で呼ばない',
      '・身体的描写（体格・声色・服装・所作）も指定された性別と整合させる',
      '・「兄/姉」「弟/妹」「お兄さん/お姉さん」も上記性別に合わせる',
      '・直前 narrative に過去の誤用が残っていても、上記の性別設定を最優先する',
      '・指定された性別と矛盾する代名詞・呼称・身体描写は creative writing の自由度を超える事実誤認である',
      '━━━━━━━━━━━━━━━━━━━━━━━━━',
      ''
    ].join('\n');
  }

  // v292Dfix17+19: quote-aware + mixed-gender bypass + local-antecedent guard
  // 修正方針:
  //   (a) 「」『』〝〟 内の人物名では lastG を更新しない / クオート内の代名詞は触らない
  //   (b) 1 行内に 男性/女性 両キャラが登場する行は曖昧なのでモデル尊重で書換しない
  //   (c) v292Dfix19: 名前と代名詞の間に句読点 (、。!?) がある or 名前が 20 文字以上前なら
  //       オフ行の別キャラを指している可能性が高いので書換しない (model freedom 重視)
  //   (d) (a)(b)(c) を満たした上で残ったケース(明白な隣接ミス)だけ元のアルゴリズム適用
  function fixPronouns(text, allChars){
    if (!text || typeof text !== 'string') return text;
    if (!allChars.length) return text;
    var lines = text.split('\n');
    for (var li = 0; li < lines.length; li++){
      var line = lines[li];

      // (b) mixed-gender-line bypass
      var seenGenders = {};
      for (var sgi = 0; sgi < allChars.length; sgi++){
        var snm = allChars[sgi].name, sg = allChars[sgi].gender;
        if (snm && sg && line.indexOf(snm) >= 0) seenGenders[sg] = true;
      }
      if (seenGenders['男性'] && seenGenders['女性']){
        continue;
      }

      var lastG = '';
      var lastNameIdx = -999;
      var out = '';
      var i = 0;
      var qDepth = 0;
      while (i < line.length){
        var ch = line[i];
        if (ch === '「' || ch === '『' || ch === '〝'){ qDepth++; out += ch; i += 1; continue; }
        if (ch === '」' || ch === '』' || ch === '〟'){ if (qDepth > 0) qDepth--; out += ch; i += 1; continue; }
        if (qDepth > 0){ out += ch; i += 1; continue; }

        var matched = false;
        for (var ci = 0; ci < allChars.length; ci++){
          var nm = allChars[ci].name;
          if (nm && line.substr(i, nm.length) === nm){
            lastG = allChars[ci].gender || '';
            lastNameIdx = i;
            out += nm;
            i += nm.length;
            matched = true;
            break;
          }
        }
        if (matched) continue;

        // (c) v292Dfix19 local-antecedent guard
        var localOk = (i - lastNameIdx) < 20;
        if (localOk){
          var between = line.substring(lastNameIdx, i);
          if (/[、。！？!?]/.test(between)) localOk = false;
        }

        if (line.substr(i, 2) === '彼女'){
          if (localOk && lastG === '男性'){ out += '彼'; i += 2; continue; }
          out += '彼女'; i += 2; continue;
        }
        if (line[i] === '彼' && line[i+1] !== '女'){
          if (localOk && lastG === '女性'){ out += '彼女'; i += 1; continue; }
          out += '彼'; i += 1; continue;
        }
        if (line.substr(i, 2) === '少女' && localOk && lastG === '男性'){ out += '少年'; i += 2; continue; }
        if (line.substr(i, 2) === '少年' && localOk && lastG === '女性'){ out += '少女'; i += 2; continue; }
        out += line[i];
        i += 1;
      }
      lines[li] = out;
    }
    return lines.join('\n');
  }

  function buildAllCharsWithGender(cast){
    var list = [];
    if (cast.hero && cast.hero.name){
      list.push({ name: String(cast.hero.name).trim(), gender: cast.hero.gender || inferGender(cast.hero) });
    }
    cast.npcs.forEach(function(n){
      if (n && n.name){
        list.push({ name: String(n.name).trim(), gender: n.gender || inferGender(n) });
      }
    });
    return list;
  }

  function genderEnforceSysExt(ctx){
    try {
      var cast = getCast();
      if (!cast) return ctx.sys;
      var block = buildGenderBlock(cast);
      if (!block) return ctx.sys;
      var s = ctx.sys || '';
      if (s.indexOf('【キャラ性別（絶対遵守 — 最優先ルール）】') >= 0) return s;
      // 先頭の見出し直前に挿入: 最初の「【」または冒頭に配置
      var idx = s.indexOf('\n\n【');
      if (idx === -1){
        idx = s.indexOf('【');
        return s.slice(0, idx >= 0 ? idx : 0) + block + s.slice(idx >= 0 ? idx : 0);
      }
      return s.slice(0, idx + 2) + block + s.slice(idx + 2);
    } catch(e){
      console.warn(TAG, 'sys ext err:', e && e.message);
      return ctx.sys;
    }
  }

  function genderEnforceUserExt(ctx){
    try {
      var cast = getCast();
      if (!cast) return ctx.user;
      var user = ctx.user;
      var allChars = buildAllCharsWithGender(cast);

      // Try parse as JSON (index.html Planner.build emits JSON)
      var parsed = null;
      try { parsed = JSON.parse(user); } catch(e){}

      if (parsed && typeof parsed === 'object'){
        if (parsed.cast){
          if (parsed.cast.protagonist && cast.hero){
            var hg = cast.hero.gender || inferGender(cast.hero);
            if (hg) parsed.cast.protagonist.gender = hg;
          }
          if (Array.isArray(parsed.cast.npcs)){
            parsed.cast.npcs.forEach(function(n, i){
              var src = cast.npcs[i];
              if (src){
                var g = src.gender || inferGender(src);
                if (g) n.gender = g;
              }
            });
          }
        }
        if (parsed.recentHistory && typeof parsed.recentHistory === 'string'){
          parsed.recentHistory = fixPronouns(parsed.recentHistory, allChars);
        }
        return JSON.stringify(parsed, null, 2);
      }

      // Non-JSON user (prose-mode): only fix recentHistory-like content embedded
      return user;
    } catch(e){
      console.warn(TAG, 'user ext err:', e && e.message);
      return ctx.user;
    }
  }

  function genderFixParseExt(plan, ctx){
    try {
      if (!plan || !Array.isArray(plan.narrative)) return;
      var cast = getCast();
      if (!cast) return;
      var allChars = buildAllCharsWithGender(cast);
      var hasGendered = allChars.some(function(c){ return c.gender === '男性' || c.gender === '女性'; });
      if (!hasGendered) return;
      var fixedCount = 0;
      plan.narrative = plan.narrative.map(function(line){
        var fx = fixPronouns(line, allChars);
        if (fx !== line) fixedCount++;
        return fx;
      });
      if (fixedCount) console.log(TAG, 'narrative pronoun fixes applied:', fixedCount);
    } catch(e){
      console.warn(TAG, 'parse ext err:', e && e.message);
    }
  }

  function getPlanner(){
    try { return (0, eval)('typeof Planner !== "undefined" ? Planner : null'); }
    catch(e){ return null; }
  }

  function install(){
    var P = getPlanner();
    if (!P){ setTimeout(install, 200); return; }

    // sys extension — unshift to apply early (before other extensions may modify sys)
    if (Array.isArray(P._extensions) && !P._extensions.__v292Dfix16Sys){
      P._extensions.unshift(genderEnforceSysExt);
      P._extensions.__v292Dfix16Sys = true;
    }
    // user extension — push at end so we mutate after others
    if (Array.isArray(P._userExtensions) && !P._userExtensions.__v292Dfix16User){
      P._userExtensions.push(genderEnforceUserExt);
      P._userExtensions.__v292Dfix16User = true;
    }
    // parse extension — push at end so it runs after fix14 recovery
    if (Array.isArray(P._parseExtensions) && !P._parseExtensions.__v292Dfix16Parse){
      P._parseExtensions.push(genderFixParseExt);
      P._parseExtensions.__v292Dfix16Parse = true;
    }

    console.log(TAG, 'gender enforcement installed',
      '(sys=' + ((P._extensions||[]).length) + ', user=' + ((P._userExtensions||[]).length) + ', parse=' + ((P._parseExtensions||[]).length) + ')');
  }

  install();

  // Periodic re-check (defends against array-replace by other patches)
  setInterval(function(){
    try {
      var P = getPlanner();
      if (!P) return;
      var needs = false;
      if (Array.isArray(P._extensions) && !P._extensions.__v292Dfix16Sys) needs = true;
      if (Array.isArray(P._userExtensions) && !P._userExtensions.__v292Dfix16User) needs = true;
      if (Array.isArray(P._parseExtensions) && !P._parseExtensions.__v292Dfix16Parse) needs = true;
      if (needs) install();
    } catch(e){}
  }, 3000);

  console.log(TAG, 'IIFE loaded — gender drift enforcement active');
})();


// =====================================================================
// v292Dfix17 marker — set window flag and emit boot log to confirm patches active
// =====================================================================
(function v292Dfix17Marker(){
  if (window.__v292Dfix17Active) return;
  window.__v292Dfix17Active = true;
  try {
    console.log('[v292:Dfix17+18+19+20+21] patches active (fix16 quote-aware + local-antecedent guard, fix15 〝〟 + Pattern E/F/G/H [pronoun possessive], fix14 branch filter)');
  } catch(e){}
})();


// =====================================================================
// v292Dfix22 — avatar gender enforcement
// 問題: avatar 生成プロンプトで gender が反映されず、男性キャラに女性アイコンが付く。
// 原因:
//   1) avatarUrlLocal/genUrl が「gender === '男性' ? man : woman」で
//      gender 空時に女性 fallback
//   2) desc 本文に「謎多き女性」など gender 矛盾語が含まれると prompt に混入
//   3) 既存 c.avatar がセットされてると autofill は再生成しないため、
//      過去に作られた誤性別アイコンがそのまま残る
// 対策:
//   A. desc から性別矛盾語を全削除 (先頭の「性別:」prefix だけでなく body 内も)
//   B. gender token を "young man, male, masculine features" 等の3連で強化
//   C. window.__v292.avatarAutofill.genUrl / autofill を上書き
//   D. window.regenerateAvatars() で c.avatar を強制再生成する手段を提供
//   E. window.__v292.previewAvatarPrompt() で生成プロンプトを目視確認可
// =====================================================================
(function v292Dfix22(){
  if (window.__v292Dfix22Active) return;
  var TAG = '[v292Dfix22]';

  function genUrlV22(name, desc, gender){
    if (!name) return '';
    var isM = (gender === '男性');
    var isF = (gender === '女性');
    var prompt = 'anime portrait of ';
    if (isM)      prompt += 'a young man, male, masculine features, ';
    else if (isF) prompt += 'a young woman, female, feminine features, ';
    else          prompt += 'a young person, ';
    prompt += name + ', ';
    if (desc){
      var d = String(desc);
      // 「性別: 男性。」「性別:女」等を全位置で削除
      d = d.replace(/性別\s*[:：]\s*[男女][性]?[。、.]?/g, '');
      // gender と矛盾する語を削除
      if (isM){
        d = d.replace(/女性|女の子|女の人|お姉さん|お嬢様|お嬢|乙女/g, '');
      } else if (isF){
        d = d.replace(/男性|男の子|男の人|お兄さん|青年|少年|男児/g, '');
      }
      d = d.trim().slice(0, 80);
      if (d) prompt += d + ', ';
    }
    prompt += 'character portrait, head and shoulders, visible clothing, detailed face, dark fantasy, dim moody lighting, muted desaturated colors, dark shadowy background, pale skin, somber gothic horror atmosphere, high quality'; /* v292Dfix285: 顔アップ緩和+服が見える(リナ基準) */
    var seed = 0;
    for (var i = 0; i < name.length; i++) seed = (seed * 31 + name.charCodeAt(i)) & 0x7fffffff;
    return 'https://image.pollinations.ai/prompt/' + encodeURIComponent(prompt) +
           '?width=384&height=384&seed=' + seed + '&nologo=true&model=flux';
  }

  function autofillV22(opts){
    opts = opts || {};
    try {
      if (typeof S === 'undefined' || !S || !S.cast) return 0;
      /* ★av2d (GPT 913 Q2: SCHEMA2_PORTRAIT_AUTHORITY = ASSET_V2_ONLY / EFXF run1): never write a legacy avatar URL into an Asset-v2 (or undecidable) document */
      try { var __av2m = window.__v292Dav2Map; if (__av2m && typeof __av2m.docSchema2 === 'function' && __av2m.docSchema2() !== false) return 0; } catch(__e){}
      var n = 0;
      function fillFor(c){
        if (!c || !c.name) return;
        if (opts.force || !c.avatar){
          var u = genUrlV22(c.name, c.desc || '', c.gender || '');
          if (u && u !== c.avatar){ c.avatar = u; n++; }
        }
      }
      if (S.cast.hero) fillFor(S.cast.hero);
      if (Array.isArray(S.cast.npcs)) S.cast.npcs.forEach(fillFor);
      if (n > 0){
        try { if (S.save) (typeof S.saveC==='function'?S.saveC('features.avatarFill4797'):S.save()); } catch(e){}
        try { if (typeof UI !== 'undefined' && UI && typeof UI.renderAll === 'function') UI.renderAll(); } catch(e){}
      }
      return n;
    } catch(e){
      console.warn(TAG, 'autofill err:', e && e.message);
      return 0;
    }
  }

  // window.__v292.avatarAutofill が登録されたら上書き
  function install(){
    window.__v292 = window.__v292 || {};
    if (window.__v292.avatarAutofill){
      window.__v292.avatarAutofill.genUrl   = genUrlV22;
      window.__v292.avatarAutofill.autofill = autofillV22;
    } else {
      // fix11 がまだ初期化されてない場合 — 後で再試行
      setTimeout(install, 500);
      return;
    }
    // 強制再生成ヘルパー (Console から呼ぶ用)
    window.regenerateAvatars = function(){
      var changed = autofillV22({force: true});
      console.log(TAG, 'regenerated avatars:', changed);
      return changed;
    };
    // プロンプト確認用
    window.__v292.previewAvatarPrompt = function(name, desc, gender){
      return decodeURIComponent(genUrlV22(name, desc, gender).split('?')[0])
        .replace('https://image.pollinations.ai/prompt/', '');
    };
    window.__v292Dfix22Active = true;
    console.log(TAG, 'avatar gender enforcement installed.',
      'Call window.regenerateAvatars() to force-refresh existing avatars.');
  }
  install();
})();

/* v292Dfix23: Hermes JSON-mode sampling conservatization
 * response_format=json_object は既存実装だが、temperature 0.85 +
 * frequency/presence_penalty 0.4 では Hermes 4 が JSON 構文を時折破壊する。
 * Hermes 系 + json_object モード時のみ temperature=0.5, penalty=0 に下げる。
 */
(function(){
  if (window.__v292Dfix23Active) return;
  const origFetch = window.fetch;
  window.fetch = function(url, opts){
    try {
      if (typeof url === 'string' && url.indexOf('openrouter.ai') !== -1
          && opts && opts.body && typeof opts.body === 'string') {
        const b = JSON.parse(opts.body);
        if (b && b.model && /hermes/i.test(b.model)
            && b.response_format && b.response_format.type === 'json_object') {
          b.temperature = 0.5;
          b.frequency_penalty = 0;
          b.presence_penalty = 0;
          opts.body = JSON.stringify(b);
        }
      }
    } catch(e){}
    return origFetch.apply(this, arguments);
  };
  window.__v292Dfix23Active = true;
  console.log('[v292Dfix23] installed — Hermes JSON-mode sampling conservatized');
})();

/* v292Dfix24: Phase 1 — input atomization + psych profile injection
 * fix22/23 後の課題に対応 — narrative の没入感とキャラ固有性を高める。
 * Planner._userExtensions に push して user message に inputSeed と psychAnchors を追加、
 * Planner._extensions に push して system に「入力を種に展開する」枠組みを追記する。
 * 既存 Planner.build をラップせず、hook 配列のみ使う(wrap-detector 警告を出さない)。
 */
(function(){
  if (window.__v292Dfix24Active) return;
  window.Planner = window.Planner || {};
  Planner._userExtensions = Planner._userExtensions || [];
  Planner._extensions = Planner._extensions || [];

  // user side: enrich with input atomization + psych anchors
  Planner._userExtensions.push(function(ctx){
    try {
      const user = ctx.user;
      const state = ctx.state;
      if (typeof user !== 'string' || !user.trim().startsWith('{')) return user;
      const obj = JSON.parse(user);
      const input = obj.currentInput && obj.currentInput.text || '';
      const inputType = obj.currentInput && obj.currentInput.type || '';
      if (!input) return user;

      obj.inputSeed = {
        text: input,
        type: inputType,
        instruction: 'プレイヤー入力は物語の次の3秒の起点である。なぞり書き(同じ内容を別の表現で繰り返す/言い換え反復)は禁止。入力に含まれる動詞・身体動作・感情ヒントを「種」として、その直後のミクロな展開(0.5〜3秒の範囲)を超解像で描く。'
      };

      const hero = state && state.cast && state.cast.hero;
      const npcs = (state && state.cast && state.cast.npcs) || [];
      const anchors = [];
      if (hero && (hero.coreFear || hero.coreDesire || hero.wound)) {
        anchors.push({
          who: (hero.name || '主人公') + '(主人公)',
          coreFear: hero.coreFear || null,
          coreDesire: hero.coreDesire || null,
          wound: hero.wound || null
        });
      }
      npcs.forEach(function(n){
        if (n.coreFear || n.coreDesire || n.wound) {
          anchors.push({
            who: (n.name || 'NPC') + '(NPC)',
            coreFear: n.coreFear || null,
            coreDesire: n.coreDesire || null,
            wound: n.wound || null
          });
        }
      });
      if (anchors.length) {
        obj.psychAnchors = {
          note: '各キャラの恐怖・欲望・傷は narrative の地の文に間接的に滲ませる。クリシェ反応(鼓動が速まる/息を呑む/身体が冷える 等)ではなく、そのキャラ固有の身体記憶・連想・過去の傷との結びつきで表現する。',
          chars: anchors
        };
      }

      return JSON.stringify(obj, null, 2);
    } catch(e){
      console.warn('[v292Dfix24] user-ext err:', e && e.message);
      return ctx.user;
    }
  });

  // system side: input-as-seed framing (additive, short)
  Planner._extensions.push(function(ctx){
    try {
      const sys = ctx.sys;
      const addendum = '\n\n【入力を種に展開する(fix24)】\n' +
        '- プレイヤー入力(DO/SAY/STORY)は物語の次の3秒の起点である\n' +
        '- 入力テキストをなぞり書き(同じ内容の言い換え反復)せず、その直後のミクロな展開(0.5〜3秒範囲)を描く\n' +
        '- 入力中の動詞・身体動作・感情ヒントを素材として、その先の枝を広げる\n' +
        '【キャラ固有性(fix24)】\n' +
        '- user message の psychAnchors(各キャラの coreFear / coreDesire / wound)を毎ターン参照する\n' +
        '- 同じ恐怖/痛みの反応でも、キャラごとに表出は固有である(過去の傷や記憶想起と結びつけて描き分ける)';
      return sys + addendum;
    } catch(e){
      return ctx.sys;
    }
  });

  window.__v292Dfix24Active = true;
  console.log('[v292Dfix24] installed — input-as-seed + psych anchors active');
})();

/* v292Dfix25: Phase 2 — remove negative example section + positive framing
 * fix24 で入力素材分解と心理 anchor は注入できたが、system prompt 内の
 * 「お手本となる正しいnarrative出力例」セクションが文体テンプレートとして
 * Hermes に強く影響し、クリシェ(鼓動が速まる/モナリザの微笑/無機質な動作 等)
 * を再生産していた。このセクションを削除して positive framing に置換する。
 * 削除対象は例示セクションのみ。narrative 注意・言語制約・主人公ロック等は維持。
 */
(function(){
  if (window.__v292Dfix25Active) return;
  window.Planner = window.Planner || {};
  Planner._extensions = Planner._extensions || [];

  Planner._extensions.push(function(ctx){
    try {
      let sys = ctx.sys || '';
      const before = sys.length;
      sys = sys.replace(
        /【お手本となる正しいnarrative出力例】[\s\S]*?これと同じ品質でnarrativeを生成すること。/,
        ''
      );
      const removed = before - sys.length;

      const positive = '\n\n【表現の自由度(fix25)】\n' +
        '- narrative の文体・語彙・比喩・身体描写はモデルの判断に委ねる\n' +
        '- 慣用化された反応表現(鼓動が速まる/息を呑む/身体が冷える/モナリザの微笑/無機質な動作 等)に依存せず、別角度の感覚で表現する\n' +
        '- 五感の微細な変化、キャラ固有の過去/記憶/連想、環境との物理的接触の質感を、文ごとに別の組み合わせで選ぶ\n' +
        '- 1ターン内で同じ慣用句・同じ身体反応を繰り返さない(別の局面では別の表現を選ぶ)\n' +
        '- narrative の各文は完結し、自然な文末で終わること(これは引き続き守る)';

      if (removed > 0) {
        console.log('[v292Dfix25] removed example section, ' + removed + ' bytes');
      } else {
        console.warn('[v292Dfix25] example section not found, only adding positive framing');
      }
      return sys + positive;
    } catch(e){
      console.warn('[v292Dfix25] err:', e && e.message);
      return ctx.sys;
    }
  });

  window.__v292Dfix25Active = true;
  console.log('[v292Dfix25] installed — example section removed, positive framing added');
})();

/* v292Dfix26: Phase 3 — dialogue schema extension + dedup guard
 * fix24/25 で narrative の品質と没入感は大幅改善。残る問題:
 *   1. 会話ログの speaker が ? になることがある(pronoun resolver の限界)
 *   2. 同一台詞が複数回出ることがある
 * 根本対策として narrative element に object 形式 {type, speaker, text} を許容、
 * Hermes が speaker を明示すれば原理的に解決する。
 * 既存の文字列形式も完全サポート(後方互換)。
 * parse 側で object → '<speaker>「<text>」' 文字列化 + 完全一致重複を dedup。
 * _structuredNarrative に構造化版を保存(将来 UI が直接読める)。
 */
(function(){
  if (window.__v292Dfix26Active) return;
  window.Planner = window.Planner || {};
  Planner._extensions = Planner._extensions || [];
  Planner._parseExtensions = Planner._parseExtensions || [];

  // 1. system side: schema 拡張の指示
  Planner._extensions.push(function(ctx){
    try {
      const addendum = '\n\n【dialogue 構造化スキーマ(fix26)】\n' +
        '- narrative 配列の各要素は次のどちらかでよい:\n' +
        '  - 文字列(従来形式の地の文)\n' +
        '  - オブジェクト: {"type":"dialogue", "speaker":"<キャラ名(主人公名 または NPC 名)>", "text":"<台詞のみ。鉤括弧不要>"}\n' +
        '- 「誰が話したか曖昧」になる台詞は必ず dialogue オブジェクトで返し、speaker を明示する\n' +
        '- 地の文に含めるセリフ(動作と一体化した台詞)は従来通り文字列内に「…」で記述してよい\n' +
        '- 1ターン内で同じ台詞(text 完全一致)を繰り返さない';
      return ctx.sys + addendum;
    } catch(e) { return ctx.sys; }
  });

  // 2. parse side: object 要素を文字列化 + 重複ガード
  Planner._parseExtensions.push(function(plan, meta){
    try {
      if (!plan || !Array.isArray(plan.narrative)) return plan;
      // RESAY / 3239 A: independent, attributed speech only. Keep legacy handling of objects.
      var rsOn=false, rsCast=new Set(), rsLast=new Map();
      try {
        if (localStorage.getItem('v292DfixRESAYOff')!=='1' && plan.narrative.every(function(l){return typeof l==='string';})){
          var rsC=meta.state.cast;
          [rsC.hero].concat(rsC.npcs||[]).forEach(function(n){if(n&&n.name)rsCast.add(n.name);});
          rsOn=!!rsCast.size;
        }
      } catch(_rs){}
      function rsSpoken(k){
        var m=/^\uE000([^\uE000-\uE002\n]{1,24})\uE001([^\uE000-\uE002\n<>]+)\uE002$/u.exec(k);
        return !!(m && rsCast.has(m[1]) && !/^(?:なし|無し|不明|[?？]+)$/.test(m[1]) && m[2].trim());
      }
      function rsBetween(k){
        for(var a=rsLast.get(k)+1;a<out.length;a++){
          var r=out[a].trim();
          if(rsSpoken(r)||(!/[<>\uE000-\uE002]/u.test(r)&&!/^(?:【|\[|#|>|[a-z_]+\s*=)/i.test(r)&&/[\p{L}\p{N}]/u.test(r)))return true;
        }
        return false;
      }
      const seenText = new Set();
      const out = [];
      const structured = [];
      plan.narrative.forEach(function(el){
        if (el == null) return;
        if (typeof el === 'string') {
          const norm = el.trim();
          if (!norm) return;
          if (seenText.has(norm) && !(rsOn && rsSpoken(norm) && rsBetween(norm))) {
            console.log('[v292Dfix26] dedup string:', norm.slice(0,30));
            return;
          }
          if(rsOn)rsLast.set(norm,out.length);
          seenText.add(norm);
          out.push(el);
          structured.push({type:'prose', text: el});
        } else if (typeof el === 'object') {
          const type = el.type || '';
          const speaker = (el.speaker || '').trim();
          const text = (el.text || '').trim();
          if (!text) return;
          if (seenText.has(text)) {
            console.log('[v292Dfix26] dedup dialogue:', text.slice(0,30));
            return;
          }
          seenText.add(text);
          if (type === 'dialogue' && speaker) {
            out.push(speaker + '「' + text + '」');
            structured.push({type:'dialogue', speaker: speaker, text: text});
          } else if (type === 'dialogue') {
            out.push('「' + text + '」');
            structured.push({type:'dialogue', speaker: null, text: text});
          } else {
            out.push(text);
            structured.push({type:'prose', text: text});
          }
        }
      });
      plan.narrative = out;
      plan._structuredNarrative = structured;
      return plan;
    } catch(e) {
      console.warn('[v292Dfix26] parse ext err:', e && e.message);
      return plan;
    }
  });

  window.__v292Dfix26Active = true;
  console.log('[v292Dfix26] installed — dialogue schema extension + dedup active');
})();

/* v292Dfix27: Phase 4 — vocative/dedup/STORY-quote correction + cross-turn cliche/verbatim guard
 * fix26 後の実機テストで残る課題:
 *   C-1 自名 vocative の speaker 入れ替え (例: セイラ「セイラ！」)
 *   C-2 正規化不足で素通りする重複登録 (text 揺れで素通り)
 *   C-3 STORY 入力に含まれる「」が新規 speaker として昇格してしまう
 *   M-1 pronoun antecedent が同性最寄り選択で誤マッチ
 *   M-2 動的挿入された dialogue card で avatar autofill が発火しない
 *   M-3 fix25 で除いたクリシェがまだ出る
 *   M-4 同一文 verbatim の複数ターン再出力
 *   M-5 やり直す経路でも同種バグが再発
 * Planner._extensions / _userExtensions / _parseExtensions + 単独 MutationObserver で処理。
 * Planner.build はラップしない(既存原則維持)。後方互換 OK。
 */
(function(){
  if (window.__v292Dfix27Active) return;
  var TAG = '[v292Dfix27]';
  window.Planner = window.Planner || {};
  Planner._extensions = Planner._extensions || [];
  Planner._userExtensions = Planner._userExtensions || [];
  Planner._parseExtensions = Planner._parseExtensions || [];

  if (!window.__v292Dfix27History) {
    window.__v292Dfix27History = { lines: [], cap: 60 };
  }

  // 1. SYSTEM-SIDE: C-1 / C-3 / M-1 / M-3 / M-4 を予防
  Planner._extensions.push(function(ctx){
    try {
      var addendum =
        '\n\n【vocative 区別 (fix27 C-1)】\n' +
        '- speaker の text は「呼びかけ」と「発話」を厳格に区別する\n' +
        '- speaker 自身の名前で text が始まる場合(例: セイラ「セイラ！」)は\n' +
        '  vocative の誤帰属である。その台詞は「呼ばれる側」ではなく「呼びかける側」を speaker にする\n' +
        '- 自分で自分の名前を呼ぶ dialogue オブジェクトは作らない\n' +
        '【STORY 入力内の「」(fix27 C-3)】\n' +
        '- user message 内 currentInput.type === "STORY" の場合、その text に含まれる\n' +
        '  「…」はナレーションの一部であり、新規 dialogue として抽出しない\n' +
        '- STORY 内の「」内テキストや任意フレーズを speaker name に昇格させてはならない\n' +
        '- speaker が cast.hero/npcs.name のいずれにも一致しない場合でも、名無しの存在(怪物/異形/正体不明の声/謎の人物)が喋るなら「異形」「謎の声」「何か」等その存在の呼称を speaker にしてよい(人間キャラに無理に割り当てない)。それ以外で speaker が定まらないときのみ prose に流す\n' +  // v292Dfix160
        '【pronoun 禁止 (fix27 M-1)】\n' +
        '- dialogue.speaker フィールドには代名詞(彼/彼女/少女/少年/あの男/あの女 等)を入れない\n' +
        '- 既存キャラのセリフには cast 登録名を使う。ただし登録外の名無しの存在のセリフは「異形」「謎の声」等その存在の呼称でよい\n' +  // v292Dfix160
        '- 地の文で代名詞を使った直後の dialogue は、直前文の動作主体(主語)と一致させる\n' +
        '【cliche 強化 (fix27 M-3)】\n' +
        '- 次の慣用表現は使用禁止: 鼓動が速[くまっ]/息を呑[んみ]/身体が冷え/体が冷え/\n' +
        '  モナリザの(微笑|笑み)/無機質な(動作|表情|声)/何かが弾けた/目を見開いた/\n' +
        '  ぞくりとした/背筋が凍/声にならない悲鳴/空気が凍/時が止ま\n' +
        '- 同等の心理描写は別語彙・別アングル(具体的身体部位/環境物質との接触/過去想起 等)で書く\n' +
        '【verbatim 反復禁止 (fix27 M-4)】\n' +
        '- 直前 2 ターンと同一の文(完全一致 or 句読点・空白を除いて一致)を再出力しない\n' +
        '- 象徴的フレーズ(モナリザ/触手/海/夕暮れ 等)を 2 ターンに 1 回より高頻度で使わない';
      return ctx.sys + addendum;
    } catch(e) { return ctx.sys; }
  });

  // 2. USER-SIDE: STORY 入力にメタを付与 (C-3)
  Planner._userExtensions.push(function(ctx){
    try {
      var user = ctx.user;
      if (typeof user !== 'string' || !user.trim().startsWith('{')) return user;
      var obj = JSON.parse(user);
      var ci = obj.currentInput || {};
      var text = ci.text || '';
      var type = String(ci.type || '').toUpperCase();
      if (type === 'STORY' && /「[^」]*」/.test(text)) {
        obj.storyQuoteNote = {
          warning: 'currentInput.text は STORY 種別。内部の「…」はナレーションの一部であり、新規 dialogue speaker として抽出してはならない。speaker は必ず cast 既存名と一致させること。'
        };
      }
      return JSON.stringify(obj);
    } catch(e){
      console.warn(TAG, 'user-ext err:', e && e.message);
      return ctx.user;
    }
  });

  // 3. PARSE-SIDE: 後段補正
  function castNamesFromState(){
    try {
      var st = (typeof S !== 'undefined' && S) ? S
            : (typeof window !== 'undefined' && window.S) ? window.S : null;
      if (!st || !st.cast) return [];
      var out = [];
      if (st.cast.hero && st.cast.hero.name) out.push(st.cast.hero.name);
      if (Array.isArray(st.cast.npcs)) st.cast.npcs.forEach(function(n){
        if (n && n.name) out.push(n.name);
      });
      return out;
    } catch(_){ return []; }
  }
  var PRONOUNS = ['彼','彼女','少女','少年','あの男','あの女','あの少女','あの少年'];
  function isPronoun(s){
    if (!s) return false;
    var t = String(s).trim();
    return PRONOUNS.indexOf(t) >= 0;
  }
  function extractSubject(proseText, knownNames){
    if (!proseText || !knownNames || !knownNames.length) return '';
    for (var i = knownNames.length - 1; i >= 0; i--){
      var nm = knownNames[i];
      var re = new RegExp(nm + '(は|が|の|を|に|へ|と)');
      if (re.test(proseText)) return nm;
    }
    return '';
  }
  function isSelfVocative(speaker, text){
    if (!speaker || !text) return false;
    var s = String(speaker).trim();
    var t = String(text).trim();
    if (t.indexOf(s) !== 0) return false;
    var rest = t.slice(s.length);
    return /^[！!?？…・、\s　]/.test(rest) || rest === '';
  }
  function normText(t){
    return String(t || '')
      .replace(/[\s　]+/g, '')
      .replace(/[！!?？.,、。…・「」『』]+/g, '')
      .toLowerCase();
  }
  var CLICHES = [
    /鼓動が速[くまっ]/,
    /息を呑[んみ]/,
    /身体が冷え/,
    /体が冷え/,
    /モナリザの(微笑|笑み)/,
    /無機質な(動作|表情|声)/,
    /何かが弾けた/,
    /背筋が凍/,
    /声にならない悲鳴/,
    /空気が凍/,
    /時が止ま/,
    /ぞくりとした/,
    /目を見開いた/
  ];
  function isCliche(text){
    if (!text) return false;
    var s = String(text);
    for (var i=0;i<CLICHES.length;i++){
      if (CLICHES[i].test(s)) return true;
    }
    return false;
  }

  Planner._parseExtensions.push(function(plan, meta){
    try {
      if (!plan) return plan;
      var structured = Array.isArray(plan._structuredNarrative) ? plan._structuredNarrative : null;
      if (!structured && Array.isArray(plan.narrative)){
        structured = plan.narrative.map(function(el){
          if (typeof el === 'string') return { type: 'prose', text: el };
          if (el && typeof el === 'object') return el;
          return null;
        }).filter(Boolean);
      }
      if (!structured) return plan;

      var names = castNamesFromState();
      var history = (window.__v292Dfix27History && window.__v292Dfix27History.lines) || [];

      var seenNorm = {};
      var prevProse = '';
      var fixed = [];
      var counts = { vocFix:0, dedup:0, cliche:0, verbatim:0, pronounFix:0, storyDrop:0 };
      /* ★CLICHE2 / DEDUPQ1（laneFLOW3・v292Dfix68-cliche-sentence-aware.js に本体）: 言い回しで要素を消さない／台詞を重複で消さない
         （同じ台詞が直前の要素と続けて同じときだけ従来どおり）。kill: v292DfixCLICHE2Off / v292DfixDEDUPQ1Off（どちらも '1' で従来どおり） */
      var _c2 = window.__v292DfixCLICHE2, _q1 = window.__v292DfixDEDUPQ1, _raw27 = (meta && meta.raw) || '';
      var keepCliche = !!(_c2 && _c2.on());
      var isDlgQ1 = function(t){ return !!(_q1 && _q1.on() && _q1.isDlg(t, _raw27)); };
      var lastNorm27 = null;

      structured.forEach(function(el){
        if (!el || typeof el !== 'object') return;
        var type = el.type || '';
        var speaker = (el.speaker || '').trim();
        var text = (el.text || '').trim();

        if (type === 'dialogue'){
          if (!text) return;

          // C-3 残処理: speaker が cast にも代名詞にも一致しない場合は prose に格下げ
          if (speaker && names.length && names.indexOf(speaker) < 0 && !isPronoun(speaker)){
            counts.storyDrop++;
            type = 'prose';
            text = speaker + '「' + text + '」';
            speaker = '';
          }

          // M-1: pronoun in speaker
          if (type === 'dialogue' && isPronoun(speaker)){
            var resolved = extractSubject(prevProse, names);
            if (resolved){
              counts.pronounFix++;
              speaker = resolved;
            }
          }

          // C-1: self-vocative
          if (type === 'dialogue' && speaker && names.indexOf(speaker) >= 0 && isSelfVocative(speaker, text)){
            var altNames = names.filter(function(n){ return n !== speaker; });
            var alt = extractSubject(prevProse, altNames);
            if (!alt){
              for (var i=fixed.length-1;i>=0;i--){
                if (fixed[i].type === 'dialogue' && fixed[i].speaker && fixed[i].speaker !== speaker){
                  alt = fixed[i].speaker; break;
                }
              }
            }
            counts.vocFix++;
            speaker = alt || '';
          }

          if (type === 'dialogue'){
            if (isCliche(text) && !keepCliche){ counts.cliche++; return; }
            var nk = normText(text);
            var k1 = (speaker||'')+'|'+nk;
            var k2 = 'd|'+nk;
            if (_q1 && _q1.on()){   /* ★DEDUPQ1: 台詞は「直前の要素と同じ」ときだけ落とす。全ターン照合（history）では落とさない */
              if (lastNorm27 === nk){ counts.dedup++; return; }
              if (seenNorm[k1] || seenNorm[k2] || history.indexOf(nk) >= 0) { try { _q1.noteKept(); } catch(_q){} }
              seenNorm[k1] = 1; seenNorm[k2] = 1; lastNorm27 = nk;
              fixed.push({ type:'dialogue', speaker: speaker, text: text });
              return;
            }
            if (seenNorm[k1] || seenNorm[k2]){ counts.dedup++; return; }
            seenNorm[k1] = 1; seenNorm[k2] = 1;
            if (history.indexOf(nk) >= 0){ counts.verbatim++; return; }
            fixed.push({ type:'dialogue', speaker: speaker, text: text });
            return;
          }
        }

        // prose (元 prose または C-3 格下げ)
        if (!text) return;
        if (isCliche(text) && !keepCliche){ counts.cliche++; return; }
        var pk = normText(text);
        if (isDlgQ1(text)){   /* ★DEDUPQ1: この段階で「X…」の形になった <say> の行（台詞）。直前の要素と同じときだけ落とす */
          if (lastNorm27 === pk){ counts.dedup++; return; }
          if (seenNorm['p|'+pk] || history.indexOf(pk) >= 0) { try { _q1.noteKept(); } catch(_q){} }
          seenNorm['p|'+pk] = 1; lastNorm27 = pk;
          fixed.push({ type:'prose', text: text });
          prevProse = text;
          return;
        }
        if (seenNorm['p|'+pk]){ counts.dedup++; return; }
        seenNorm['p|'+pk] = 1;
        if (history.indexOf(pk) >= 0){ counts.verbatim++; return; }
        fixed.push({ type:'prose', text: text });
        prevProse = text; lastNorm27 = pk;
      });

      plan.narrative = fixed.map(function(el){
        if (el.type === 'dialogue'){
          return el.speaker ? (el.speaker + '「' + el.text + '」') : ('「' + el.text + '」');
        }
        return el.text;
      });
      plan._structuredNarrative = fixed;

      try {
        var hist = window.__v292Dfix27History.lines;
        fixed.forEach(function(el){ hist.push(normText(el.text)); });
        var cap = window.__v292Dfix27History.cap || 60;
        if (hist.length > cap) hist.splice(0, hist.length - cap);
      } catch(_){}

      if (counts.vocFix||counts.dedup||counts.cliche||counts.verbatim||counts.pronounFix||counts.storyDrop){
        console.log(TAG, 'corrections:', counts);
      }
    } catch(e){
      console.warn(TAG, 'parse-ext err:', e && e.message);
    }
    return plan;
  });

  // 4. AVATAR MUTATION OBSERVER (M-2)
  function installAvatarObserver(){
    try {
      function runFill(){
        try {
          var aaf = window.__v292 && window.__v292.avatarAutofill;
          if (aaf && typeof aaf.autofill === 'function') aaf.autofill();
        } catch(_){}
      }
      var target = document.body;
      if (!target || !window.MutationObserver) return false;
      if (window.__v292Dfix27Observer) return true;
      var pending = null;
      var obs = new MutationObserver(function(muts){
        var any = false;
        for (var i=0;i<muts.length && !any;i++){
          var m = muts[i];
          if (m.addedNodes && m.addedNodes.length){
            for (var j=0;j<m.addedNodes.length;j++){
              var n = m.addedNodes[j];
              if (n && n.nodeType === 1){
                var cls = (n.className && typeof n.className==='string')?n.className:'';
                if (/(dialogue|speaker|chat|log|message|card|avatar)/i.test(cls) ||
                    (n.querySelector && n.querySelector('[class*="speaker"],[class*="avatar"],[class*="dialogue"]'))){
                  any = true; break;
                }
              }
            }
          }
        }
        if (any){
          if (pending) return;
          pending = setTimeout(function(){ pending = null; runFill(); }, 80);
        }
      });
      obs.observe(target, { childList:true, subtree:true });
      window.__v292Dfix27Observer = obs;
      console.log(TAG, 'avatar MutationObserver installed');
      return true;
    } catch(e){
      console.warn(TAG, 'observer err:', e && e.message);
      return false;
    }
  }
  if (document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', installAvatarObserver, { once:true });
  } else {
    installAvatarObserver();
  }

  // 5. M-5: retry path stability — hooks are idempotent and on Planner.build path
  window.__v292Dfix27Active = true;
  console.log(TAG, 'installed — C-1/C-2/C-3/M-1..M-5 corrections active');
})();
/* v292Dfix28: Bug 1 (target-indicator-aware speaker resolver) + Bug 2 (読点 dedup hint)
 * 観察された症状:
 *   B-1 narrative の「Aは...Bに向けて...動詞」構文の後の dialogue が
 *       B(target=受け手) を speaker として登録される (本来は A=主体)
 *       例: 「レナは、かすかな笑みを、カエデに向けて、浮かべた」
 *            → 「やっと、会えたね」の speaker が カエデ(誤) → レナ(正) であるべき
 *   B-2 narrative の文体が読点(、) 過多で不自然
 *       例: 「彼女の目は、カエデのものと、廊下の先で、ふと、合った」(読点 4 個)
 *
 * 対策:
 *   1. Planner._extensions に system prompt addendum を追加
 *      - subject/target 区別ガイド + NG/OK 例示
 *      - 読点制御 NG/OK 例示
 *   2. Planner._parseExtensions に後段補正 IIFE を push (fix27 の後に実行)
 *      - prevProse から target indicator(「に向けて」「を見て」等) を検出
 *      - speaker がそのフレーズの target に該当する場合、prevProse から
 *        真の subject 候補(は/が マーカー優先) を探して speaker を補正
 *      - 読点 ratio が高い narrative line を console.warn (post-process 監視)
 *
 * 設計原則:
 *   - __v292Dfix28Active フラグで二重 install 防止
 *   - fix27 と非競合: fix28 は fix27 が処理した後の _structuredNarrative を読む
 *   - prose 文体は変更しない (Bug 2 は監視 + prompt hint のみ)
 *   - speaker 補正は cast名→cast名 の置換のみ。pronoun resolver(fix15/27) と非競合
 */
(function v292Dfix28(){
  if (window.__v292Dfix28Active) return;
  var TAG = '[v292Dfix28]';
  window.Planner = window.Planner || {};
  Planner._extensions = Planner._extensions || [];
  Planner._userExtensions = Planner._userExtensions || [];
  Planner._parseExtensions = Planner._parseExtensions || [];

  // ---- target indicator パターン (particle + verb stem) ----
  // prose 中に <name>+<particle>+(任意読点)+<verb stem> の形で現れたら、name は target(受け手)
  // 例: "カエデに向けて" / "カエデに、向けて" / "カエデを見つめた" / "カエデの肩を叩いた"
  var TARGET_PATTERNS = [
    ['に', ['向けて','向かって','向き','対して','対し','呼びかけ','声をかけ','話しかけ','問いかけ','語りかけ','囁','微笑']],
    ['を', ['見て','見つめ','見据え','見上げ','見下ろし','覗き込','抱き','抱え','引き寄せ']],
    ['の', ['目を見','顔を見','方を見','方を向','方向を','手を取','肩を','腕を','頬に','額に','名を呼']]
  ];

  function castNames(){
    try {
      var st = (typeof S !== 'undefined' && S) ? S
            : (typeof window !== 'undefined' && window.S) ? window.S : null;
      if (!st || !st.cast) return [];
      var out = [];
      if (st.cast.hero && st.cast.hero.name) out.push(String(st.cast.hero.name).trim());
      if (Array.isArray(st.cast.npcs)) st.cast.npcs.forEach(function(n){
        if (n && n.name) out.push(String(n.name).trim());
      });
      return out.filter(function(n){ return !!n; });
    } catch(_){ return []; }
  }

  function escRe(s){ return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function isTargetOfPhrase(prose, name){
    if (!prose || !name) return false;
    var nm = escRe(name);
    for (var i = 0; i < TARGET_PATTERNS.length; i++){
      var particle = TARGET_PATTERNS[i][0];
      var verbs = TARGET_PATTERNS[i][1];
      for (var j = 0; j < verbs.length; j++){
        var pat = new RegExp(nm + escRe(particle) + '[、,\\s　]{0,3}' + escRe(verbs[j]));
        if (pat.test(prose)) return true;
      }
    }
    return false;
  }

  function findSubjectCandidate(prose, names){
    if (!prose || !names || !names.length) return '';
    // Priority 1: name+は (topic marker)
    for (var i = 0; i < names.length; i++){
      var n = names[i];
      if (new RegExp(escRe(n) + 'は').test(prose) && !isTargetOfPhrase(prose, n)) return n;
    }
    // Priority 2: name+が (subject marker)
    for (var j = 0; j < names.length; j++){
      var n2 = names[j];
      if (new RegExp(escRe(n2) + 'が').test(prose) && !isTargetOfPhrase(prose, n2)) return n2;
    }
    // Priority 3: any name not in target position
    for (var k = 0; k < names.length; k++){
      var n3 = names[k];
      if (prose.indexOf(n3) >= 0 && !isTargetOfPhrase(prose, n3)) return n3;
    }
    return '';
  }

  // ---- 1. SYSTEM-SIDE: prompt addendum ----
  function sysExt(ctx){
    try {
      var add =
        '\n\n【subject/target 区別 (fix28 Bug-1)】\n' +
        '- 地の文(prose)で動作を描く時、subject(動作主) と target(対象/受け手) を厳格に区別する\n' +
        '- 構文「Aは…Bに向けて/に対して/を見て/を見つめて/に呼びかけて…動詞」では\n' +
        '  A が動作主体である。B は受け手・対象であって動作主ではない\n' +
        '- 直後の dialogue の speaker は A(主体) を選ぶこと。B(対象) を speaker にしない\n' +
        '- 例: 「レナは、笑みをカエデに向けて浮かべた。」→ 直後の台詞 speaker は レナ\n' +
        '       「カエデは、レナの目を見つめた。」→ 直後の台詞 speaker は カエデ\n' +
        '【日本語の読点制御 (fix28 Bug-2)】\n' +
        '- 読点(、) の多用を避け、自然な日本語の文章で書く\n' +
        '- 1 文に読点を 3 個以上連続で使わない\n' +
        '- 短いフレーズや修飾語を区切るために読点を入れない\n' +
        '- NG例: 「彼女の目は、カエデのものと、廊下の先で、ふと、合った。」(読点 4 個 = 過剰)\n' +
        '- OK例: 「彼女の目がカエデのそれと、廊下の先で重なった。」(読点 1 個 = 自然)\n' +
        '- NG例: 「レナは、かすかな笑みを、カエデに向けて、浮かべた。」(読点 3 個 = 装飾過剰)\n' +
        '- OK例: 「レナはかすかな笑みをカエデに向けて浮かべた。」(読点 0 個 = 簡潔)\n' +
        '- 文学的効果を狙う場合でも、意味の区切りでのみ読点を使う';
      return ctx.sys + add;
    } catch(e){ return ctx.sys; }
  }
  if (!Planner._extensions.__v292Dfix28){
    Planner._extensions.push(sysExt);
    Planner._extensions.__v292Dfix28 = true;
  }

  // ---- 2. PARSE-SIDE: 後段補正 (fix27 の後で動く) ----
  function parseExt(plan, ctx){
    try {
      if (!plan) return plan;
      var structured = plan._structuredNarrative;
      if (!Array.isArray(structured)) return plan;
      var names = castNames();
      if (!names.length) return plan;

      var prevProse = '';
      var corrections = 0;
      var rebuilt = structured.map(function(el){
        if (!el || typeof el !== 'object') return el;
        if (el.type === 'prose'){
          prevProse = (el.text || '').trim();
          return el;
        }
        if (el.type !== 'dialogue') return el;
        if (!prevProse) return el;
        var speaker = (el.speaker || '').trim();
        if (!speaker || names.indexOf(speaker) < 0) return el;
        // speaker が prevProse の target 位置にあるか
        if (!isTargetOfPhrase(prevProse, speaker)) return el;
        // 真の subject を探す
        var candidate = findSubjectCandidate(prevProse, names);
        if (!candidate || candidate === speaker) return el;
        console.log(TAG, 'target->subject correction: "' + speaker + '" -> "' + candidate +
                    '" (prose: ' + prevProse.slice(0, 60) + '...)');
        corrections++;
        return { type: 'dialogue', speaker: candidate, text: el.text };
      });

      if (corrections > 0){
        plan._structuredNarrative = rebuilt;
        plan.narrative = rebuilt.map(function(el){
          if (el && el.type === 'dialogue'){
            return el.speaker ? (el.speaker + '「' + el.text + '」') : ('「' + el.text + '」');
          }
          return el && el.text;
        }).filter(function(x){ return x != null; });
        console.log(TAG, 'speaker corrections applied:', corrections);
      }

      // Bug-2 monitor: warn lines with too many 読点 (no rewrite)
      if (Array.isArray(plan.narrative)){
        var heavy = 0;
        plan.narrative.forEach(function(line, idx){
          if (typeof line !== 'string') return;
          var commas = (line.match(/、/g) || []).length;
          var chars = line.length;
          if (chars > 20 && commas >= 3 && (commas / chars) > 0.05){
            heavy++;
            if (heavy <= 3){
              console.warn(TAG, '読点過多 line ' + idx + ' (commas=' + commas + ', chars=' + chars + '):',
                line.slice(0, 80));
            }
          }
        });
        if (heavy > 0){
          console.log(TAG, '読点過多 lines total:', heavy, '(prompt addendum will improve next turns)');
        }
      }
    } catch(e){
      console.warn(TAG, 'parse-ext err:', e && e.message);
    }
    return plan;
  }
  if (!Planner._parseExtensions.__v292Dfix28){
    Planner._parseExtensions.push(parseExt);
    Planner._parseExtensions.__v292Dfix28 = true;
  }

  // 定期再 install (fix14 系と同様、Planner._parseExtensions が replace された時の保険)
  setInterval(function(){
    try {
      if (Array.isArray(Planner._extensions) && !Planner._extensions.__v292Dfix28){
        Planner._extensions.push(sysExt);
        Planner._extensions.__v292Dfix28 = true;
        console.log(TAG, 'sysExt reinstalled');
      }
      if (Array.isArray(Planner._parseExtensions) && !Planner._parseExtensions.__v292Dfix28){
        Planner._parseExtensions.push(parseExt);
        Planner._parseExtensions.__v292Dfix28 = true;
        console.log(TAG, 'parseExt reinstalled');
      }
    } catch(_){}
  }, 3000);

  window.__v292Dfix28Active = true;
  console.log(TAG, 'installed - target-indicator speaker resolver + 読点 dedup hint active');
})();

/* v292Dfix29: post-quote「Q」と<NAME>(は|が)<verb> attribution fixer
 *
 * 観察された症状:
 *   narrative: 「ど、どこから……？」とサクラが呟く。
 *   会話ログ: フィオナ「ど、どこから……？」 (誤)
 *   期待:    サクラ「ど、どこから……？」
 *
 * 真の原因 (features.js 構造解析):
 *   extractDialoguesEnhanced 内の Pattern E (line 3661) は
 *     [「『〝]QUOTE[」』〟]\s*NAME(は|が)...verb
 *   で が-particle を catch するが、quote と NAME の間に "と" が入る場合
 *   \s* が許容してないため match しない。
 *   Pattern G (line 3687) は \s*と?\s* を許容するが (の|から) 限定で、
 *   (は|が) は対象外。
 *   結果、Pattern C fallback で preContext の最後の cast 名(別キャラ)を
 *   speaker として拾ってしまう。
 *
 * 対策:
 *   UI._renderHooks に fix29 hook を push (fix15 dialogueLayoutHookV15 の後ろ)。
 *   fix15 が dialogue cards を生成した後、DOM を sweep し、
 *   narrative を再 parse して "「Q」と<NAME>(は|が)<verb>" を catch、
 *   dialogue cards の speaker/avatar/hero-card class を訂正する。
 *
 * 設計原則:
 *   - __v292Dfix29Active フラグで二重 install 防止
 *   - fix15/fix17 の hook を破壊しない (push のみ、削除なし)
 *   - DOM 更新のみ (extractDialoguesEnhanced は touch しない)
 *   - 3 秒ごとの periodic re-install で UI._renderHooks が replace された時の保険
 *   - fix28 と非競合: fix28 は target-indicator (異なるパターン)
 */
(function v292Dfix29(){
  if (window.__v292Dfix29Active) return;
  var TAG = '[v292Dfix29]';

  function escRe(s){ return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function castInfo(){
    try {
      var st = (typeof S !== 'undefined' && S) ? S
            : (typeof window !== 'undefined' && window.S) ? window.S : null;
      if (!st || !st.cast) return { names: [], hero: null, members: [] };
      var members = [];
      if (st.cast.hero && st.cast.hero.name) members.push(st.cast.hero);
      if (Array.isArray(st.cast.npcs)) {
        st.cast.npcs.forEach(function(n){ if (n && n.name) members.push(n); });
      }
      return {
        names: members.map(function(m){ return String(m.name).trim(); }).filter(function(n){ return !!n; }),
        hero: st.cast.hero || null,
        members: members
      };
    } catch(_){ return { names: [], hero: null, members: [] }; }
  }

  // 「Q」と<NAME>(は|が)<verb> パターンを catch
  function extractToParticleAttributions(src, names){
    if (!src || !names || !names.length) return [];
    var namePat = names.map(escRe).join('|');
    var SPEAK_VERBS = '言|答|応|呟|尋|叫|呼|笑|囁|返|促|命|問|怒鳴|喚|発|告|漏|諭|頷|拒|嘆|溜|呻|喘';
    var rxE2 = new RegExp(
      '[「『〝]([^」』〟]+?)[」』〟]\\s*と\\s*[、,。]?\\s*(' + namePat + ')(?:は|が)(?:[^。]{0,40})?(?:' + SPEAK_VERBS + ')',
      'g'
    );
    var out = [];
    var m;
    while ((m = rxE2.exec(src))){
      out.push({ text: (m[1] || '').trim(), speaker: (m[2] || '').trim() });
    }
    return out;
  }

  // narrative (string | array) を全部走査して { text: speaker } map を返す
  function buildCorrectionMap(narrative, names, ambOut){   /* ★SAMELINE1: ambOut（任意）に、同じ台詞を別の人が言っている台詞を入れる */
    var srcs = [];
    if (typeof narrative === 'string') srcs.push(narrative);
    else if (Array.isArray(narrative)) {
      for (var i = 0; i < narrative.length; i++){
        var n = narrative[i];
        if (typeof n === 'string') srcs.push(n);
        else if (n && typeof n === 'object' && typeof n.text === 'string') srcs.push(n.text);
      }
    }
    var map = {};
    for (var k = 0; k < srcs.length; k++){
      var matches = extractToParticleAttributions(srcs[k], names);
      for (var j = 0; j < matches.length; j++){
        if (matches[j].text && matches[j].speaker){
          if (ambOut && Object.prototype.hasOwnProperty.call(map, matches[j].text) && map[matches[j].text] !== matches[j].speaker) ambOut[matches[j].text] = 1;
          map[matches[j].text] = matches[j].speaker;
        }
      }
    }
    return map;
  }

  // DOM の dialogue cards を sweep して訂正
  function fixDomCards(){
    var stream = document.getElementById('dialogue-stream');
    if (!stream) return 0;
    var ci = castInfo();
    if (!ci.names.length) return 0;
    var st = (typeof S !== 'undefined' && S) ? S
          : (typeof window !== 'undefined' && window.S) ? window.S : null;
    if (!st || !st.turns) return 0;

    // 全 turn の narrative から global correction map を構築
    var globalMap = {};
    /* ★SAMELINE1（2026-12-13・kill localStorage v292DfixSAMELINE1Off='1' → 前の動き）: 同じ短い台詞（「そうだね」「……」「うん」）を
       2 人が言うと、台詞の文字だけで引く表が後に書かれた人で上書きされ、もう 1 人のカードの名前を書き換えていた（fix66 がそれを「足りない」と見て 1 枚足す）。
       カードのターン（data-t66 → data-ti）が分かればそのターンの本文の表で引き、同じ範囲で別の人も同じ台詞を言っていれば直さない。 */
    var sl1 = false; try { sl1 = localStorage.getItem('v292DfixSAMELINE1Off') !== '1'; } catch(_sl){ sl1 = false; }
    var perTurn = sl1 ? [] : null, ambTurn = sl1 ? [] : null, ambAll = sl1 ? {} : null;
    for (var ti = 0; ti < st.turns.length; ti++){
      var t = st.turns[ti];
      if (!t || !t.narrative) continue;
      var tAmb = sl1 ? {} : null;
      var tm = buildCorrectionMap(t.narrative, ci.names, tAmb);
      if (sl1){ perTurn[ti] = tm; ambTurn[ti] = tAmb; for (var ak in tAmb) ambAll[ak] = 1; }
      for (var key in tm){
        if (Object.prototype.hasOwnProperty.call(tm, key)){
          if (sl1 && Object.prototype.hasOwnProperty.call(globalMap, key) && globalMap[key] !== tm[key]) ambAll[key] = 1;
          globalMap[key] = tm[key];
        }
      }
    }

    var corrections = 0;
    var cards = stream.querySelectorAll('.v292-dlg-card');
    for (var i = 0; i < cards.length; i++){
      var card = cards[i];
      var textEl = card.querySelector('.dlg-text');
      var nameEl = card.querySelector('.dlg-name');
      if (!textEl || !nameEl) continue;
      var text = (textEl.textContent || '').trim();
      var currentSpeaker = (nameEl.textContent || '').trim();
      var correctSpeaker = globalMap[text];
      if (sl1){   /* ★SAMELINE1 */
        var cti = card.getAttribute('data-t66'); if (cti == null || cti === '') cti = card.getAttribute('data-ti');
        cti = (cti != null && /^\d+$/.test(cti)) ? +cti : -1;
        if (cti >= 0 && perTurn[cti] && Object.prototype.hasOwnProperty.call(perTurn[cti], text)) correctSpeaker = ambTurn[cti][text] ? null : perTurn[cti][text];
        else if (ambAll[text]) correctSpeaker = null;
      }
      if (!correctSpeaker || currentSpeaker === correctSpeaker) continue;
      try { var _sfl1 = window.__v292DfixSFL1; if (_sfl1 && typeof _sfl1.protectsCard === 'function' && _sfl1.protectsCard(card, currentSpeaker, text)) continue; } catch(_sfl1e){}   /* ★SFL-01: 人手で直した話者のカードは表示層でも書き換えない（保存済みの有効な訂正が無いカードでは従来どおり（flag の ON/OFF/kill と無関係・止めるキーは無い・r4）） */

      // 訂正: name 表示
      nameEl.textContent = correctSpeaker;

      // 訂正: avatar
      var img = card.querySelector('.dlg-av img');
      var avatarDiv = card.querySelector('.dlg-av');
      var newAvatarUrl = null;
      for (var mi = 0; mi < ci.members.length; mi++){
        if (ci.members[mi].name === correctSpeaker && ci.members[mi].avatar){
          newAvatarUrl = ci.members[mi].avatar;
          break;
        }
      }
      if (img && newAvatarUrl){
        img.src = newAvatarUrl;
        img.alt = correctSpeaker;
      } else if (avatarDiv && newAvatarUrl){
        avatarDiv.innerHTML = '<img src="' + String(newAvatarUrl).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;') + '" alt="' + String(correctSpeaker).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;') +
          '" loading="lazy" onerror="this.parentNode.textContent=String.fromCharCode(63)">';
      } else if (img){
        img.alt = correctSpeaker;
      }

      // 訂正: hero-card class
      var isHero = !!(ci.hero && ci.hero.name === correctSpeaker);
      if (isHero) card.classList.add('hero-card');
      else card.classList.remove('hero-card');

      console.log(TAG, 'と+(は|が) correction: "' + currentSpeaker + '" -> "' +
        correctSpeaker + '" for text "' + text.slice(0, 30) + '"');
      corrections++;
    }

    if (corrections > 0){
      console.log(TAG, 'corrections applied:', corrections);
    }
    return corrections;
  }

  function getUIRef(){
    try {
      var U = (0, eval)('typeof UI !== "undefined" ? UI : null');
      return U;
    } catch(_){ return null; }
  }

  function installHook(){
    var UI = getUIRef();
    if (!UI || !Array.isArray(UI._renderHooks)) return false;
    if (UI._renderHooks.__v292Dfix29) return true;
    UI._renderHooks.push(function dialogueLayoutHookV29(){
      try { fixDomCards(); }
      catch(e){ console.warn(TAG, 'hook err:', e && e.message); }
    });
    UI._renderHooks.__v292Dfix29 = true;
    return true;
  }

  function init(){
    var ok = installHook();
    if (!ok){
      var tries = 0;
      var iv = setInterval(function(){
        tries++;
        if (installHook()){
          clearInterval(iv);
          // initial sweep (in case render already happened)
          try { fixDomCards(); } catch(_){}
          window.__v292Dfix29Active = true;
          console.log(TAG, 'installed (deferred ' + tries + ' tries) - post-quote と+(は|が) attribution active');
        } else if (tries > 50){
          clearInterval(iv);
          console.warn(TAG, 'install gave up after 50 tries (UI._renderHooks not found)');
        }
      }, 200);
      return;
    }
    // initial sweep
    try { fixDomCards(); } catch(_){}
    window.__v292Dfix29Active = true;
    console.log(TAG, 'installed - post-quote と+(は|が) attribution active');
  }

  // 定期再 install (UI._renderHooks が replace された時の保険)
  setInterval(function(){
    try {
      var UI = getUIRef();
      if (UI && Array.isArray(UI._renderHooks) && !UI._renderHooks.__v292Dfix29){
        UI._renderHooks.push(function dialogueLayoutHookV29(){
          try { fixDomCards(); }
          catch(e){ console.warn(TAG, 'hook err:', e && e.message); }
        });
        UI._renderHooks.__v292Dfix29 = true;
        console.log(TAG, 'hook reinstalled');
      }
    } catch(_){}
  }, 3000);

  // 検証用 API
  window.__v292Dfix29 = {
    fixDomCards: fixDomCards,
    buildCorrectionMap: buildCorrectionMap,
    extractToParticleAttributions: extractToParticleAttributions
  };

  init();
})();

/* v292Dfix29b: ensure fix29 catches initial render via MutationObserver
 *
 * 観察された問題 (fix29 deploy 後):
 *   ページ初回ロード時、fix15 の renderStreamV15 が fix29 の hook install より
 *   早く dialogue cards を render するケースで、fix29 の auto-sweep が空打ちになり、
 *   ユーザーが UI action (turn 進行等) するまで誤帰属が画面に残る。
 *
 * 対策:
 *   #dialogue-stream に MutationObserver を install し、cards 追加 (childList) を
 *   catch したら window.__v292Dfix29.fixDomCards() を実行。
 *   fix29 の DOM 訂正 (textContent 変更, classList toggle, img.src/alt 変更, 内部
 *   innerHTML on .dlg-av) は #dialogue-stream 自体の childList に影響しないので
 *   feedback loop は発生しない。
 *   加えて、install 後に setTimeout (+200/+800/+2000ms) で delayed sweep を実行
 *   (observer install 自体が遅延するケースの保険)。
 *
 * 設計原則:
 *   - __v292Dfix29bActive フラグで二重 install 防止
 *   - window.__v292Dfix29 (fix29 の API) が ready になるまで wait
 *   - 5 秒ごとの periodic re-install で observer が disconnect された時の保険
 *   - fix29 とは別 IIFE として共存 (fix29 本体は touch しない)
 */
(function v292Dfix29b(){
  if (window.__v292Dfix29bActive) return;
  var TAG = '[v292Dfix29b]';
  var observer = null;

  function trySweep(){
    try {
      if (window.__v292Dfix29 && typeof window.__v292Dfix29.fixDomCards === 'function'){
        window.__v292Dfix29.fixDomCards();
      }
    } catch(_){}
  }

  function installObserver(){
    var stream = document.getElementById('dialogue-stream');
    if (!stream) return false;
    if (!window.__v292Dfix29 || typeof window.__v292Dfix29.fixDomCards !== 'function') return false;
    if (stream.__v292Dfix29bObserved) return true;

    observer = new MutationObserver(function(mutations){
      // Trigger sweep on any childList mutation (cards added/removed by renderStreamV15)
      var hasChange = false;
      for (var i = 0; i < mutations.length; i++){
        if (mutations[i].type === 'childList' &&
            (mutations[i].addedNodes.length > 0 || mutations[i].removedNodes.length > 0)){
          hasChange = true;
          break;
        }
      }
      if (hasChange){
        // Defer slightly so all batched mutations complete first
        setTimeout(trySweep, 0);
      }
    });
    observer.observe(stream, { childList: true });
    stream.__v292Dfix29bObserved = true;

    // Initial sweeps (in case cards are already present at install time)
    trySweep();
    setTimeout(trySweep, 200);
    setTimeout(trySweep, 800);
    setTimeout(trySweep, 2000);
    return true;
  }

  function init(){
    if (installObserver()){
      window.__v292Dfix29bActive = true;
      console.log(TAG, 'installed - MutationObserver on #dialogue-stream + delayed sweeps');
      return;
    }
    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      if (installObserver()){
        clearInterval(iv);
        window.__v292Dfix29bActive = true;
        console.log(TAG, 'installed (deferred ' + tries + ' tries)');
      } else if (tries > 100){
        clearInterval(iv);
        console.warn(TAG, 'install gave up after 100 tries');
      }
    }, 100);
  }

  // 定期再 install (observer disconnect / stream replace 保険)
  setInterval(function(){
    try {
      var stream = document.getElementById('dialogue-stream');
      if (stream && !stream.__v292Dfix29bObserved &&
          window.__v292Dfix29 && typeof window.__v292Dfix29.fixDomCards === 'function'){
        installObserver();
        console.log(TAG, 'observer reinstalled');
      }
    } catch(_){}
  }, 5000);

  init();
})();

/* v292Dfix30: multi-slot save + JSON export/import
 *
 * 目的:
 *   既存の単一 localStorage 'chr6' 保存に上書きしない形で、複数 save スロット
 *   (default + 3 named slots) と JSON エクスポート / インポートを追加。
 *   ユーザーが「別シナリオ試したいけど今の進行は残したい」を可能にする。
 *
 * 設計:
 *   - 'chr6' は default slot として温存 (後方互換、既存ユーザーに影響なし)
 *   - 'chr6_slot_<id>' に named slots を保存 (id: 'a', 'b', 'c')
 *   - 'chr6_slots_meta' に slot メタデータ array [{id, name, key, updatedAt}]
 *   - 'chr6_active_slot' に現在アクティブな slot id (default / a / b / c)
 *   - S.save をラップして active slot key に書き込む
 *   - slot 切替時: その slot の data を localStorage から読んで S に Object.assign
 *
 * UI:
 *   - topbar 右側 (設定 ボタンの左) に「📁」ボタンを inject
 *   - クリックで overlay modal: 現在の slot + slot 一覧 + Export/Import
 *
 * 安全:
 *   - すべての破壊的操作は confirm() で確認
 *   - import 前に JSON schema を validate
 *   - export ファイル名に timestamp 含めて履歴復元しやすく
 *
 * 設計原則:
 *   - __v292Dfix30Active フラグで二重 install 防止
 *   - 既存 S.save / S.load は touch せず、ラップで slot 対応
 *   - fix28/29/29b と非競合 (UI レイヤ追加のみ)
 */
(function v292Dfix30(){
  if (window.__v292Dfix30Active) return;
  var TAG = '[v292Dfix30]';

  var SLOT_IDS = ['a', 'b', 'c'];
  var META_KEY = 'chr6_slots_meta';
  var ACTIVE_KEY = 'chr6_active_slot';
  var DEFAULT_SLOT_KEY = 'chr6';
  var SCHEMA_VERSION = 'v292Dfix30';

  // ---- Storage helpers ----
  function lsGet(k, def){
    try { var v = localStorage.getItem(k); return v != null ? JSON.parse(v) : def; }
    catch(_){ return def; }
  }
  function lsSet(k, v){
    try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch(_){ return false; }
  }
  function lsRemove(k){
    try { localStorage.removeItem(k); } catch(_){}
  }

  // ---- Slot meta management ----
  function getMeta(){
    var meta = lsGet(META_KEY, null);
    if (!Array.isArray(meta) || !meta.length){
      meta = [
        { id: 'default', name: 'デフォルト', key: DEFAULT_SLOT_KEY, updatedAt: null }
      ];
      SLOT_IDS.forEach(function(id){
        meta.push({ id: id, name: 'スロット ' + id.toUpperCase(), key: 'chr6_slot_' + id, updatedAt: null });
      });
      lsSet(META_KEY, meta);
    }
    return meta;
  }
  function setMeta(meta){ lsSet(META_KEY, meta); }
  function getActive(){ return lsGet(ACTIVE_KEY, 'default') || 'default'; }
  function setActive(id){ lsSet(ACTIVE_KEY, id); }
  function findSlot(id){ return getMeta().find(function(s){ return s.id === id; }) || null; }
  function activeSlot(){ return findSlot(getActive()) || getMeta()[0]; }

  function touchSlot(id){
    var meta = getMeta();
    var s = meta.find(function(x){ return x.id === id; });
    if (s){ s.updatedAt = new Date().toISOString(); setMeta(meta); }
  }
  function renameSlot(id, newName){
    var meta = getMeta();
    var s = meta.find(function(x){ return x.id === id; });
    if (s && newName){
      s.name = String(newName).slice(0, 40);
      setMeta(meta);
      /* ★★fix729(RULING56 §5-§6・§18): local meta 更新が成功した後にだけ、
         「この story の title が変わった」ことを title-sync module へ通知する。
         ここに network protocol は書かない。fresh getstory / CAS / validation は module 側。
         module が無ければ何も起きない（local rename は従来どおり成功する）。 */
      try { if (window.__chronicleTitleRename) window.__chronicleTitleRename(id, s.name); } catch(e){}
    }
  }
  /* ★fix577(2026-07-26・GPT裁定): 本体1キーだけを消す旧実装は危険なので無効化した。
     旧実装の問題:
       ・サイドストア(12家族)を1つも消さない
       ・**metaにエントリを残す**(updatedAt=null)ため、fix402c が「サーバmetaに有る」と判断して
         doomed にせず、他端末が持つ本体が push→pull で戻ってくる（最悪の復活経路）
     削除経路を3系統のまま新しいtombstone方式へ移行すると、旧経路が新設計を迂回するため先に塞ぐ。
     正規サービスが未搭載なら**削除せず fail-closed**（旧実装へは戻さない）。 */
  function clearSlot(id){
    var s = findSlot(id);
    if (!s) return false;
    var g = null; try { g = window.__v292Dfix577; } catch(e){}
    if (!(g && typeof g.requestDelete === 'function')){
      try { console.warn('[features] 削除の入口ガード(fix577)が未搭載のため削除しません'); } catch(e){}
      try { alert('削除機能を安全な手順へ移行中です。ホーム画面の一覧から削除してください。'); } catch(e){}
      return false;
    }
    return g.requestDelete(id, { source: 'features-clearSlot' }) === true;
  }
  /* ★2026-08-18 fix695 LIBRARY_SLOT_BODY_KEY
     実測(META_KEY_CONSUMER_STATIC_001): meta entry の .key を本体アクセスに使うと、
     key 欠落 entry で `getItem(undefined)` となり **literal キー 'undefined'** を読み書きする。
     当該キーには 37T の historical blob が実在するため、
     ・loadSlot が foreign 本体を runtime S へ載せる（WRONG SOURCE READ）
     ・importToSlot が literal 'undefined' へ書く（IMPORT DESTINATION）
     が静的に成立していた。
     対策: **library 上で明示選択された slot の本体キーを canonical 導出だけで決める**。
     ・meta.key は body access authority として使わない（fallback もしない）
     ・deleted(墓標) は key 導出前に null
     ・null のときは読まない / 書かない
     ※ __chr6WriteKey()（= この document の mutation authority・fix694）とは**統合しない**。
       役割が違う: あちらは「今の document が書いてよい先」、これは「明示選択された slot の本体」 */
  function f695BodyKey(slot){
    if (!slot || typeof slot !== 'object') return null;
    if (slot.deleted === true) return null;
    var id = slot.id;
    if (typeof id !== 'string' || !id) return null;
    if (id === 'default' || id === 'chr6') return DEFAULT_SLOT_KEY;
    return 'chr6_slot_' + id;
  }
  function slotHasData(id){
    var s = findSlot(id);
    if (!s) return false;
    var k = f695BodyKey(s);            /* ★fix695: meta.key を使わない */
    if (!k) return false;
    var raw = null;
    try { raw = localStorage.getItem(k); } catch(_){}
    return !!raw;
  }

  // ---- fixORG helpers（document 内だけの read-only cache。書込は S.save の payload に 2 key を足すだけ）----
  var orgCache = {}, orgStat = { kept: 0, fromCache: 0, unreadable: 0, parseFail: 0, refusedNotMasked: 0, refusedTomb: 0, refusedKey: 0 };
  function orgValid(o){
    if (!o || typeof o !== 'object' || Object.prototype.toString.call(o) === '[object Array]') return null;
    var oid = o.scenarioId, orv = o.scenarioRev;
    if (typeof oid === 'string' && oid.length >= 1 && oid.length <= 64 && /^[A-Za-z0-9_-]+$/.test(oid) &&
        typeof orv === 'number' && isFinite(orv) && Math.floor(orv) === orv && orv >= 0 && orv <= 2147483647) return { scenarioId: oid, scenarioRev: orv };
    return null;
  }
  function orgCacheSet(k, v){ orgCache[k] = v ? { scenarioId: v.scenarioId, scenarioRev: v.scenarioRev } : null; }
  function orgCacheGet(k){ return Object.prototype.hasOwnProperty.call(orgCache, k) ? orgCache[k] : null; }
  /* cache を使ってよいのは「対象 slot が一時的に隠されている」と確証できるときだけ（#125-R B）:
     ・この document の authority key（__chr6WriteKey）が同じ key（= story ID 完全一致）
     ・key は localStorage に実在する（enumerate に出る）のに getItem だけ null = mask（実削除なら key 自体が無い）
     ・meta が tombstone（deleted:true）でない
     どれか欠ければ cache は使わない（= 従来どおり origin なしで書く）。 */
  function orgMaskConfirmed(k){
    try {
      var cur = (typeof window.__chr6WriteKey === 'function') ? window.__chr6WriteKey() : null;
      if (cur !== k){ orgStat.refusedKey++; return false; }
      var present = false;
      for (var i = 0; i < localStorage.length; i++){ if (localStorage.key(i) === k){ present = true; break; } }
      if (!present){ orgStat.refusedNotMasked++; return false; }
      var sid = k.indexOf('chr6_slot_') === 0 ? k.slice(10) : null; if (!sid){ orgStat.refusedKey++; return false; }
      var meta = []; try { meta = JSON.parse(localStorage.getItem('chr6_slots_meta') || '[]') || []; } catch(e){ meta = []; }
      for (var j = 0; j < meta.length; j++){ var e2 = meta[j]; if (e2 && String(e2.id) === sid && e2.deleted === true){ orgStat.refusedTomb++; return false; } }
      return true;
    } catch(e){ return false; }
  }
  try { window.__v292DfixOrg = { stats: function(){ return JSON.parse(JSON.stringify(orgStat)); }, cached: function(k){ return orgCacheGet(k); }, build: 'org3' }; } catch(e){}

  // ---- S.save wrapping ----
  function wrapSave(){
    if (typeof S === 'undefined' || !S || typeof S.save !== 'function') return false;
    if (S.__v292Dfix30Wrapped) return true;
    var origSave = S.save.bind(S);
    /* ★★fix748(Phase C / C9 = Class D 既定): S.save は chr6_slot_<id>（物語本体）の唯一の funnel。
       ・sync 契約は壊さない（呼び出し側 30 箇所以上が同期前提。Promise を漏らさない）。
       ・意味的所有者（turn commit / undo / retryRollback / 設定保存 など）が
         GWS Class D admission を取り、その内側でこの同期 save が走る形にする。
       ・admission の外から呼ばれた S.save は **この段階では従来どおり実行する**が、
         誰がそこに居るのかを必ず記録する（Class C 監査 = 裁定 §「audited S.save callers」の入力）。
         記録だけで挙動は 1 バイトも変えない。silent success を許すためではなく、
         分類前の caller を勝手に壊さないため。分類後に refuse へ切り替える。 */
    var f748Audit = { total:0, inAdmission:0, outsideAdmission:0, legacy:0, callers:{} };
    function f748Note(){
      try {
        var A = window.__v292DfixDAdm;
        f748Audit.total++;
        if (!A || typeof A.required !== 'function' || !A.required()){ f748Audit.legacy++; return; }
        if (A.inTransaction()){ f748Audit.inAdmission++; return; }
        f748Audit.outsideAdmission++;
        var site = '?';
        try {
          var st = String(new Error().stack || '').split('\n');
          for (var i = 1; i < st.length; i++){
            if (st[i].indexOf('f748Note') >= 0 || st[i].indexOf('S.save') >= 0) continue;
            site = st[i].trim().slice(0, 160); break;
          }
        } catch(e){}
        f748Audit.callers[site] = (f748Audit.callers[site] || 0) + 1;
      } catch(e){}
    }
    /* ★★fix748(Phase C / C9 最終形): S.save の caller を 3 つに分けた。
         S.saveD(who) … Class D。ユーザー操作・確定系。admission を **自分で取る**。
                        取れなければ書かず、humanReason を画面に出す（silent success 禁止）。
         S.saveC(who) … Class C。メモリ側に既に反映済みの後追い補正。
                        admission 外ならこの 1 回の persist を飛ばす（次の S.save で必ず載る）。
         S.save()     … 未分類。C1/GWS required かつ admission 外なら **refuse**（write0）。
                        裁定「分類不能caller は Class D へ倒す」の実装。
                        kill switch: v292Dfix748SaveRefuseOff='1'（緊急時のみ。既定は refuse 有効） */
    /* ★★裁定11 FINAL GATE 2: この kill switch で C1/GWS required 中に raw S.save を
       再許可してはいけない（safety switch が safety を壊す）。
         serializationRequired()===false … legacy emergency switch として許可（従来どおり）
         serializationRequired()===true  … switch が立っていても refuse を維持し、
                                           理由を CLASS_D_SAFETY_DISABLED_HOLD に切り替える */
    function f748RefuseOffRaw(){
      try { return localStorage.getItem('v292Dfix748SaveRefuseOff') === '1'; } catch(e){ return false; }
    }
    function f748RefuseOff(){
      if (!f748RefuseOffRaw()) return false;
      try {
        var A = window.__v292DfixDAdm;
        if (A && typeof A.required === 'function' && A.required()) return false;   /* ★required 中は効かせない */
      } catch(e){}
      return true;
    }
    S.save = function(){
      if (window.__chrUndoGuard && !window.__chrUndoGuard.allow(arguments[0]))
        return { hold:true, code:'UNDO_SAVE_UNCONFIRMED', wrote:0, mutated:false };
      f748Note();
      try {
        var A748 = window.__v292DfixDAdm;
        if (A748 && typeof A748.syncGuard === 'function' && !f748RefuseOff()){
          var g748 = A748.syncGuard('S.save(unclassified)');
          if (g748 && g748.hold){
            f748Audit.refused = (f748Audit.refused || 0) + 1;
            if (f748RefuseOffRaw()){
              /* ★裁定11 GATE2: switch は立っているが required 中なので効かせなかった。
                 「安全装置を切ったのに止まった」ことを診断できるよう別コードで返す。 */
              g748 = { hold:true, code:'CLASS_D_SAFETY_DISABLED_HOLD', who:'S.save(unclassified)',
                       reason:'SAFETY_SWITCH_IGNORED_WHILE_REQUIRED', wrote:0, mutated:false,
                       detail:'C1/GWS required 中は v292Dfix748SaveRefuseOff で raw S.save を再許可しません。'
                            + '先に C1 を OFF にしてください' };
              f748Audit.safetyDisabledHold = (f748Audit.safetyDisabledHold || 0) + 1;
            }
            try { console.warn(TAG, 'fix748: 未分類の S.save が admission 外から呼ばれたので書かない（write0）'); } catch(e){}
            return g748;                      /* ★write 0 */
          }
        }
      } catch(e){}
      /* ★fix694: 保存先は chr6_active_slot ではなく document の権限キー(INV-A/B/C)。
         権限が無い document(bare index / 墓標 / 不明 story)では保存しない。 */
      if (typeof window.__chr6WriteKey !== 'function'){
        try { console.warn(TAG, 'fix694 authority missing - skip body save'); } catch(e){}
        return;                       /* fail-closed: activeSlot() へ fallback しない */
      }
      var wk = null;
      try { wk = window.__chr6WriteKey(); } catch(e){ wk = null; }
      if (!wk) return;                /* 権限なし document は保存しない */
      if (wk === DEFAULT_SLOT_KEY){
        // default slot: use original behavior (writes to 'chr6')
        var r = origSave.apply(this, arguments);
        touchSlot('default');
        return r;
      }
      // named slot: write to the authority key
      try {
        var payload = { cfg: this.cfg, cast: this.cast, scene: this.scene, turns: this.turns, mode: this.mode };
        /* ★fixORG（GPT #125-O / #125-Q ORIGIN_PRESERVATION LOCAL_FIRST、2026-10-09）: fix819 instantiate が slot に書いた
           body.origin（scenarioId / scenarioRev = シナリオ由来の provenance）を、engine の保存が丸ごと上書きで落としていた。
           既存 slot に **妥当な** origin があるときだけ、同じ whitelist（fix871 と同一: id は英数 _ - 1〜64 字、rev は 0〜2^31-1
           の整数）を通した 2 key だけを引き継ぐ。無ければ何も足さない（合成しない）。kill = v292DfixOrgOff='1'。
           ・slot が読めない（null）とき、mask と確証できた場合（orgMaskConfirmed）だけ、この document で同じ key から最後に読めた origin を使う。
             読めた slot に origin が無ければ cache も null（消えた origin を後から復活させない）。壊れた slot は補わない。永続 cache・timer なし。 */
        try {
          if (localStorage.getItem('v292DfixOrgOff') !== '1'){
            var prevRaw = localStorage.getItem(wk), oKeep = null;
            if (prevRaw == null){ orgStat.unreadable++; oKeep = orgMaskConfirmed(wk) ? orgCacheGet(wk) : null; orgStat.fromCache += oKeep ? 1 : 0; }
            else { var prevD = null, prevOk = false; try { prevD = JSON.parse(prevRaw); prevOk = true; } catch(eP){ prevOk = false; }
                   if (prevOk){ oKeep = orgValid(prevD && typeof prevD === 'object' ? prevD.origin : null); orgCacheSet(wk, oKeep); }
                   else { oKeep = null; orgStat.parseFail++; } }
            if (oKeep){ payload.origin = { scenarioId: oKeep.scenarioId, scenarioRev: oKeep.scenarioRev }; orgStat.kept++; }
          }
        } catch(eO){}
        lsSet(wk, payload);
        touchSlot(wk.indexOf('chr6_slot_') === 0 ? wk.slice(10) : 'default');
      } catch(e){
        console.warn(TAG, 'save error:', e && e.message);
      }
    };
    /* ★fix748: await できる意味的所有者のための入口。中身は同期 save をそのまま呼ぶだけ。
       戻り: Promise<{ran:true} | {ran:false, reason, ...}>。BUSY / isolation HOLD なら **書かない**。 */
    S.saveGws = function(){
      var self = this;
      var A = window.__v292DfixDAdm;
      if (!A || typeof A.run !== 'function')
        return Promise.resolve({ ran:true, result: S.save.call(self), legacy:true });
      return A.run('S_SAVE', function(){ return S.save.call(self); });
    };
    /* ★★Class D caller 用。admission を自分で取り、取れなければ画面に理由を出す。
       同期 caller は戻り Promise を無視してよい（写り込むのは「保存できなかった」表示だけ）。 */
    S.saveD = function(who){
      var self = this === undefined ? S : this;
      var A = window.__v292DfixDAdm;
      if (!A || typeof A.run !== 'function')
        return Promise.resolve({ ran:true, result: S.save.call(self), legacy:true });
      return A.run('S_SAVE_D:' + String(who || '?'), function(){ return S.save.call(self); })
        .then(function(x){
          if (!x || x.ran !== true){
            f748Audit.dRefused = (f748Audit.dRefused || 0) + 1;
            try {
              var msg = (typeof A.humanReason === 'function') ? A.humanReason(x) : 'この操作は保存できませんでした。';
              if (typeof showToast === 'function') showToast(msg, true);
              else if (typeof window.showToast === 'function') window.showToast(msg, true);
            } catch(e){}
          }
          return x;
        });
    };
    /* ★★Class C caller 用。admission 外ならこの 1 回の persist を飛ばす。
       ★共通 proof（この family は全部同じ）:
           RECOMPUTATION_SOURCE  = S.turns / S.cast / S.cfg（メモリ）。
             この family は「メモリ側の値を先に書き換えてから save を呼ぶ」形しか無いので、
             persist を飛ばしても値そのものは失われない。
           RECOMPUTATION_TRIGGER = 次の S.save（ターン確定 TURN_COMMIT は必ず来る。
             加えて各 module 自身の timer / repair 再実行）。 */
    S.saveC = function(who){
      var self = this === undefined ? S : this;
      var A = window.__v292DfixDAdm;
      if (!A || typeof A.persistC !== 'function') return S.save.call(self);
      /* ★裁定11 GATE1: admission 外でも **実際に lock を取りに行く**。BUSY のときだけ飛ばす。
         同期契約は persistC が保つ（caller へ Promise を漏らさない）。 */
      var r = A.persistC('S.saveC', function(){ S.save.call(self); });
      if (r && (r.deferred || r.skip || r.hold)){
        f748Audit.cSkipped = (f748Audit.cSkipped || 0) + 1;
        f748Audit.cSkippedBy = f748Audit.cSkippedBy || {};
        f748Audit.cSkippedBy[String(who || '?')] = (f748Audit.cSkippedBy[String(who || '?')] || 0) + 1;
      }
      return r;
    };
    (function(){
      try {
        var A = window.__v292DfixDAdm;
        if (A && typeof A.registerC === 'function')
          A.registerC('S.saveC',
            'S.turns / S.cast / S.cfg（メモリ。この family は必ずメモリを先に更新してから save を呼ぶ）',
            '次の S.save（ターン確定 TURN_COMMIT は必ず来る）+ 各 module 自身の timer / repair 再実行',
            'C9 audited recomputable S.save callers');
      } catch(e){}
    })();
    S.__v292Dfix748SaveAudit = function(){ try { return JSON.parse(JSON.stringify(f748Audit)); } catch(e){ return null; } };
    S.__v292Dfix30Wrapped = true;
    console.log(TAG, 'S.save wrapped for multi-slot support');
    return true;
  }

  function loadSlot(id){
    var s = findSlot(id);
    if (!s) return false;
    var k = f695BodyKey(s);            /* ★fix695: canonical 本体のみ読む */
    if (!k) return false;
    var data = lsGet(k, null);
    if (!data || typeof data !== 'object') return false;
    // Apply to S
    try {
      if (data.cfg) Object.assign(S.cfg, data.cfg);
      if (data.cast){
        Object.assign(S.cast, data.cast);
        // ensure npcs is array
        if (!Array.isArray(S.cast.npcs)) S.cast.npcs = [];
      }
      if (data.scene) Object.assign(S.scene, data.scene);
      S.turns = Array.isArray(data.turns) ? data.turns : [];
      S.mode = data.mode || 'DO';
      setActive(id);
      triggerReRender();
      return true;
    } catch(e){
      console.warn(TAG, 'loadSlot err:', e && e.message);
      return false;
    }
  }

  function triggerReRender(){
    try {
      if (typeof UI !== 'undefined' && Array.isArray(UI._renderHooks)){
        UI._renderHooks.forEach(function(h){ try { h({}); } catch(_){} });
      }
      // Also try to render via known UI functions
      if (typeof UI !== 'undefined' && typeof UI.render === 'function'){
        try { UI.render(); } catch(_){}
      }
    } catch(_){}
  }

  // ---- JSON export / import ----
  function exportCurrent(){
    var slot = activeSlot();
    var payload = {
      _meta: {
        version: SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        slotId: slot.id,
        slotName: slot.name,
        scenarioHint: (S.scene && (S.scene.loc || S.scene.lore)) || ''
      },
      cfg: S.cfg,
      cast: S.cast,
      scene: S.scene,
      turns: S.turns,
      mode: S.mode
    };
    /* ★★fix726(RULING48 §11): export copy だけから secret4 を落とす。
       runtime S.cfg は変更しない（sanitizeStoryExport が deep copy を返す）。
       policy の authority は fix726 側に一本化。ここに第二の scrub logic を書かない。 */
    var G726 = window.__v292Dfix726;
    if (!G726){
      try { showToast('保護機能が読み込めないため書き出しを中止したよ'); } catch(e){}
      console.warn(TAG, 'export aborted: fix726 guard missing');
      return;                                   /* ★FAIL CLOSED */
    }
    if (G726.on()){
      var sr726 = G726.sanitizeStoryExport(payload);
      if (!sr726.ok){
        try { showToast('書き出しを中止したよ'); } catch(e){}
        console.warn(TAG, 'export aborted:', sr726.error);
        return;                                 /* ★download 0 */
      }
      payload = sr726.payload;
    }
    var json = JSON.stringify(payload, null, 2);
    if (G726.on()){
      var vr726 = G726.verifyExportText(json);
      if (!vr726.ok){
        try { showToast('書き出しを中止したよ'); } catch(e){}
        console.warn(TAG, 'export invariant violation:', vr726.found);
        return;                                 /* ★download 0 */
      }
    }
    var blob = new Blob([json], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    var stamp = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').slice(0, 19);
    var safeName = (slot.name || 'chronicle').replace(/[^\w぀-ゟ゠-ヿ一-龯a-zA-Z0-9_-]/g, '_');
    a.download = 'chronicle-' + safeName + '-' + stamp + '.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(function(){
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
    console.log(TAG, 'exported slot "' + slot.name + '" to ' + a.download);
  }

  function validateImportData(d){
    if (!d || typeof d !== 'object') return { ok: false, err: 'invalid JSON' };
    if (!d.cfg || typeof d.cfg !== 'object') return { ok: false, err: 'cfg 欠落' };
    if (!d.cast || typeof d.cast !== 'object') return { ok: false, err: 'cast 欠落' };
    if (!d.scene || typeof d.scene !== 'object') return { ok: false, err: 'scene 欠落' };
    if (!Array.isArray(d.turns)) return { ok: false, err: 'turns が array じゃない' };
    if (typeof d.mode !== 'string') return { ok: false, err: 'mode が string じゃない' };
    return { ok: true };
  }

  /* ★★fix721.3(STEP4G-A / RULING34): SLOT IMPORT MINIMAL SAFETY
     この経路は FULL RESTORE ではなく「1つのセーブスロットを利用者が意図して差し替える操作」。
     しかし従来は以下が無く、契約違反（墓標復活）と取消不能上書きが可能だった:
       §7 tombstone/delete-control slot への取込禁止（UI非表示 + runtime拒否の二重防御）
       §8 full restore transaction中（v292Dfix721_txn=PREPARED/APPLYING）の取込禁止
       §9 既存body上書き前の fix564 snapshot 必須（失敗したら書込0）
       §10 body書込後の readback verify（不一致/Quotaは成功扱いにしない）
       §11 墓標entryへの meta touch 禁止 / import JSON内のmeta・controlは受理しない
       §12 active document への取込後は reload（旧memoryのS.saveで巻き戻さない）
       §13 SLOT_IMPORT_DIRECT_CLOUD_WRITE = 0
           → 書込は fix654 の native setItem（fix698 bus/fix402 wrapper を経由しない）で行う。
             cloud commit の起動は本経路の責務ではない（RULING34 §13-14。canonical反映は別issue）。
     判定regexやfield listはここに複製せず、fix721 の単一policy(slotImportGuard)へ委譲する。 */
  function slotImportGuard(targetSlotId){
    try {
      var SR = window.__v292Dfix721;
      if (!SR || typeof SR.slotImportGuard !== 'function')
        return { allowed: false, reason: 'SAFETY_MODULE_MISSING' };      /* fail-closed */
      var g = SR.slotImportGuard(targetSlotId);
      if (!g || typeof g !== 'object') return { allowed: false, reason: 'GUARD_INVALID' };
      return { allowed: g.allowed === true, reason: String(g.reason || '') };
    } catch(e){ return { allowed: false, reason: 'GUARD_THREW' }; }
  }
  function slotImportGuardMsg(reason){
    if (reason === 'CURRENT_TOMBSTONE_OR_DELETE_CONTROL') return '削除済みの物語には取り込めません';
    if (reason === 'RESTORE_HOLD_ACTIVE') return '復元処理の実行中は取り込めません';
    if (reason === 'SAFETY_MODULE_MISSING' || reason === 'GUARD_INVALID' || reason === 'GUARD_THREW')
      return '安全モジュール未読込のため取り込めません（ページを再読み込みしてください）';
    return '取り込めません (' + reason + ')';
  }
  /* ★§13: fix698 layer1 / fix402 wrapper を発火させない native writer（fix721/fix705 と同じ primitive） */
  function nativeSet(k, v){
    try {
      var f654 = window.__v292Dfix654;
      var nat = (f654 && typeof f654._native === 'function') ? f654._native('setItem') : null;
      if (typeof nat !== 'function') return { ok: false, err: 'NO_NATIVE_SETITEM' };
      nat.call(localStorage, String(k), String(v));
      return { ok: true };
    } catch(e){ return { ok: false, err: 'WRITE_FAILED: ' + (e && e.message || e) }; }
  }
  function activeDocumentBodyKey(){
    try { var k = window.__chronicleDocumentStoryKey; return (typeof k === 'string' && k) ? k : null; } catch(e){ return null; }
  }

  function importToSlot(targetSlotId, data){
    var s = findSlot(targetSlotId);
    if (!s) return { ok: false, err: 'slot 未定義: ' + targetSlotId };
    /* ★§7-8 runtime guard（UI非表示だけに依存しない） */
    var g = slotImportGuard(targetSlotId);
    if (!g.allowed) return { ok: false, err: slotImportGuardMsg(g.reason), code: g.reason };
    var v = validateImportData(data);
    if (!v.ok) return v;
    var payload = { cfg: data.cfg, cast: data.cast, scene: data.scene, turns: data.turns, mode: data.mode };
    var k = f695BodyKey(s);            /* ★fix695: literal 'undefined' へ書かない */
    if (!k) return { ok: false, err: '保存先キーを決められない slot: ' + targetSlotId };
    /* ★§9: 既存bodyがあるなら上書き前に snapshot 必須（新規slotは不要） */
    var hadBody = false;
    try { hadBody = (localStorage.getItem(k) != null); } catch(_){ hadBody = false; }
    var snapId = null;
    if (hadBody){
      var snap = window.__v292Dfix564;
      if (!snap || typeof snap.create !== 'function')
        return { ok: false, err: '安全な控えを作れないため中止しました', code: 'SNAPSHOT_PRIMITIVE_UNAVAILABLE' };
      var sr = null;
      try { sr = snap.create(targetSlotId, { reason: 'fix721.3-slot-import', now: Date.now() }); }
      catch(e){ sr = { ok: false }; }
      if (!sr || !sr.ok)
        return { ok: false, err: '控えの作成に失敗したため中止しました', code: 'SNAPSHOT_FAILED' };
      snapId = sr.id || null;
    }
    /* ★§13: bus を通さない native write */
    var body = JSON.stringify(payload);
    var w = nativeSet(k, body);
    if (!w.ok) return { ok: false, err: w.err, code: 'WRITE_FAILED', snapshotId: snapId };
    /* ★§10: readback verify（silent failure / Quota を成功扱いにしない） */
    var back = null;
    try { back = localStorage.getItem(k); } catch(_){ back = null; }
    if (back !== body)
      return { ok: false, err: '取込内容を確認できませんでした（保存されていません）', code: 'READBACK_MISMATCH', snapshotId: snapId };
    /* ★§11: meta touch は live slot のみ（墓標/control entry は guard で既に除外済み） */
    touchSlot(targetSlotId);
    return { ok: true, snapshotId: snapId, activeDocument: (activeDocumentBodyKey() === k) };
  }

  function handleImportFile(file, targetSlotId, onDone){
    var reader = new FileReader();
    reader.onload = function(ev){
      try {
        var data = JSON.parse(ev.target.result);
        var r = importToSlot(targetSlotId, data);
        onDone(r, data);
      } catch(e){
        onDone({ ok: false, err: 'JSON parse error: ' + e.message }, null);
      }
    };
    reader.onerror = function(){ onDone({ ok: false, err: 'file read error' }, null); };
    reader.readAsText(file, 'UTF-8');
  }

  // ---- UI: floating manager modal ----
  function fmtTs(iso){
    if (!iso) return '未保存';
    try {
      var d = new Date(iso);
      var pad = function(n){ return n < 10 ? '0' + n : '' + n; };
      return d.getFullYear() + '/' + pad(d.getMonth()+1) + '/' + pad(d.getDate()) + ' ' +
             pad(d.getHours()) + ':' + pad(d.getMinutes());
    } catch(_){ return iso; }
  }

  function buildScenarioPreview(slot){
    var key = f695BodyKey(slot);       /* ★fix695 */
    if (!key) return '';
    var data = lsGet(key, null);
    if (!data) return '';
    var hero = (data.cast && data.cast.hero && data.cast.hero.name) || '';
    var loc = (data.scene && data.scene.loc) || '';
    var turns = (Array.isArray(data.turns) ? data.turns.length : 0);
    var bits = [];
    if (hero) bits.push('主: ' + hero);
    if (loc) bits.push('場: ' + loc);
    bits.push(turns + ' turn');
    return bits.join(' / ');
  }

  function ensureStyles(){
    if (document.getElementById('v292Dfix30-style')) return;
    var style = document.createElement('style');
    style.id = 'v292Dfix30-style';
    style.textContent = [
      '.v30-overlay{position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:9999;display:flex;align-items:center;justify-content:center;font-family:"Hiragino Kaku Gothic ProN","Hiragino Sans","Yu Gothic UI",sans-serif}',
      '.v30-modal{background:var(--s1,#111119);color:var(--tx,#e0dcf0);border:1px solid var(--border,rgba(139,118,240,.3));border-radius:8px;padding:20px;width:520px;max-width:92vw;max-height:88vh;overflow-y:auto;box-shadow:0 8px 32px rgba(0,0,0,.6)}',
      '.v30-modal h2{margin:0 0 12px;font-size:16px;color:var(--acc,#8b76f0);font-weight:600;display:flex;align-items:center;gap:8px}',
      '.v30-modal h3{margin:18px 0 8px;font-size:13px;color:var(--dim,#8888a0);font-weight:600;text-transform:uppercase;letter-spacing:.5px}',
      '.v30-close{margin-left:auto;background:none;border:none;color:var(--dim,#888);font-size:18px;cursor:pointer;padding:4px 8px;border-radius:4px}',
      '.v30-close:hover{background:var(--s2,#17172a);color:var(--tx,#e0dcf0)}',
      '.v30-slot{border:1px solid var(--border,rgba(139,118,240,.2));border-radius:6px;padding:10px 12px;margin-bottom:8px;background:var(--bg,#09090f);transition:border-color .2s}',
      '.v30-slot.active{border-color:var(--acc,#8b76f0);background:var(--s2,#17172a)}',
      '.v30-slot-head{display:flex;align-items:center;gap:8px;margin-bottom:6px}',
      '.v30-slot-name{flex:1;font-weight:600;font-size:14px}',
      '.v30-slot-name input{background:var(--bg,#09090f);color:var(--tx);border:1px solid var(--border);border-radius:4px;padding:2px 6px;font-size:14px;font-family:inherit;width:100%;box-sizing:border-box}',
      '.v30-slot-active-badge{font-size:10px;background:var(--acc,#8b76f0);color:#fff;padding:2px 6px;border-radius:3px;font-weight:600}',
      '.v30-slot-meta{font-size:11px;color:var(--dim,#888);margin-bottom:8px}',
      '.v30-slot-preview{font-size:11px;color:var(--tx,#e0dcf0);opacity:.7;margin-bottom:8px;font-style:italic}',
      '.v30-slot-actions{display:flex;gap:6px;flex-wrap:wrap}',
      '.v30-btn{background:var(--s2,#17172a);color:var(--tx,#e0dcf0);border:1px solid var(--border,rgba(139,118,240,.2));border-radius:4px;padding:5px 10px;font-size:12px;cursor:pointer;font-family:inherit;transition:all .15s}',
      '.v30-btn:hover:not(:disabled){background:var(--acc,#8b76f0);color:#fff;border-color:var(--acc,#8b76f0)}',
      '.v30-btn:disabled{opacity:.4;cursor:not-allowed}',
      '.v30-btn-primary{background:var(--acc,#8b76f0);color:#fff;border-color:var(--acc,#8b76f0)}',
      '.v30-btn-danger{color:var(--err,#e06060);border-color:rgba(224,96,96,.3)}',
      '.v30-btn-danger:hover:not(:disabled){background:var(--err,#e06060);color:#fff;border-color:var(--err,#e06060)}',
      '.v30-toolbar{display:flex;gap:8px;margin-top:14px;padding-top:14px;border-top:1px solid var(--border,rgba(139,118,240,.2))}',
      '.v30-toolbar button{flex:1;padding:8px}',
      '.v30-hint{font-size:11px;color:var(--dim,#888);margin-top:8px;line-height:1.5}',
      '.v30-toast{position:fixed;top:20px;left:50%;transform:translateX(-50%);background:var(--acc,#8b76f0);color:#fff;padding:10px 18px;border-radius:6px;font-size:13px;z-index:10000;box-shadow:0 4px 12px rgba(0,0,0,.4);font-family:"Hiragino Kaku Gothic ProN","Hiragino Sans","Yu Gothic UI",sans-serif}',
      '.v30-toast.err{background:var(--err,#e06060)}',
      '.v30-topbar-btn{background:var(--s2,#17172a);color:var(--tx);border:1px solid var(--border,rgba(139,118,240,.3));border-radius:6px;padding:6px 10px;font-size:13px;cursor:pointer;margin-right:8px;font-family:inherit}',
      '.v30-topbar-btn:hover{background:var(--acc,#8b76f0);color:#fff;border-color:var(--acc)}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function showToast(msg, isErr){
    var t = document.createElement('div');
    t.className = 'v30-toast' + (isErr ? ' err' : '');
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function(){
      if (t.parentNode) t.parentNode.removeChild(t);
    }, 2400);
  }

  function renderManager(){
    closeManager();
    ensureStyles();
    var overlay = document.createElement('div');
    overlay.className = 'v30-overlay';
    overlay.id = 'v30-overlay';
    overlay.addEventListener('click', function(e){ if (e.target === overlay) closeManager(); });

    var modal = document.createElement('div');
    modal.className = 'v30-modal';

    var meta = getMeta();
    var activeId = getActive();

    var html = [];
    html.push('<h2>📁 セーブ管理 <button class="v30-close" id="v30-close-x">×</button></h2>');
    html.push('<h3>セーブスロット</h3>');

    meta.forEach(function(slot){
      var isActive = slot.id === activeId;
      var hasData = slotHasData(slot.id);
      var preview = hasData ? buildScenarioPreview(slot) : '';
      html.push('<div class="v30-slot ' + (isActive ? 'active' : '') + '" data-id="' + slot.id + '">');
      html.push('<div class="v30-slot-head">');
      html.push('<div class="v30-slot-name"><input data-act="rename" data-id="' + slot.id + '" value="' + escAttr(slot.name) + '"' + (slot.id === 'default' ? ' disabled' : '') + '></div>');
      if (isActive) html.push('<span class="v30-slot-active-badge">ACTIVE</span>');
      html.push('</div>');
      html.push('<div class="v30-slot-meta">更新: ' + fmtTs(slot.updatedAt) + (hasData ? '' : ' (空)') + '</div>');
      if (preview) html.push('<div class="v30-slot-preview">' + escHtml(preview) + '</div>');
      html.push('<div class="v30-slot-actions">');
      html.push('<button class="v30-btn ' + (isActive ? '' : 'v30-btn-primary') + '" data-act="load" data-id="' + slot.id + '"' + (!hasData || isActive ? ' disabled' : '') + '>読込</button>');
      html.push('<button class="v30-btn" data-act="saveto" data-id="' + slot.id + '">現在の状態を保存</button>');
      /* ★fix721.3(STEP4G-A §7): current tombstone / delete-control の slot には取込入口を出さない
         （runtime guard と二重防御。判定は fix721 の単一policy） */
      if (slotImportGuard(slot.id).allowed)
        html.push('<button class="v30-btn" data-act="import" data-id="' + slot.id + '">JSON 取込</button>');
      if (slot.id !== 'default'){
        html.push('<button class="v30-btn v30-btn-danger" data-act="clear" data-id="' + slot.id + '"' + (hasData ? '' : ' disabled') + '>削除</button>');
      }
      html.push('</div>');
      html.push('</div>');
    });

    html.push('<div class="v30-toolbar">');
    html.push('<button class="v30-btn v30-btn-primary" data-act="export-current">📤 現在を JSON エクスポート</button>');
    html.push('<button class="v30-btn" data-act="close">閉じる</button>');
    html.push('</div>');
    html.push('<div class="v30-hint">');
    html.push('• 「現在の状態を保存」で active slot のデータをそのスロットへ書き込み<br>');
    html.push('• 「読込」で他スロットの内容を画面に呼び出し (active が切り替わる)<br>');
    html.push('• 「JSON 取込」でファイルからインポート (現在のスロットの内容を上書き)<br>');
    html.push('• エクスポートはダウンロード形式 — クラウド同期や別環境への移行用<br>');
    html.push('• デフォルトスロット (chr6) は既存ユーザーとの互換のため固定');
    html.push('</div>');

    modal.innerHTML = html.join('');
    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    bindManagerEvents(modal);
  }

  function closeManager(){
    var overlay = document.getElementById('v30-overlay');
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
  }

  function bindManagerEvents(modal){
    var closeX = modal.querySelector('#v30-close-x');
    if (closeX) closeX.addEventListener('click', closeManager);

    modal.addEventListener('click', function(e){
      var t = e.target;
      if (!t || !t.dataset || !t.dataset.act) return;
      var act = t.dataset.act;
      var id = t.dataset.id || '';

      if (act === 'close'){ closeManager(); return; }
      if (act === 'export-current'){ exportCurrent(); showToast('JSON ダウンロードしたよ'); return; }

      if (act === 'load'){
        var s = findSlot(id);
        if (!s) return;
        if (!confirm('「' + s.name + '」を読み込む？\n現在の状態は active slot に自動 save される前の状態に戻る (注: 現セッションでまだ save してない変更は失われる)')){
          return;
        }
        // Auto-save current to active slot first
        try { if (typeof S !== 'undefined' && typeof S.save === 'function') (typeof S.saveD==='function'?S.saveD('features.bindManagerEvents.a'):S.save()); } catch(_){}
        var ok = loadSlot(id);
        if (ok){
          showToast('「' + s.name + '」を読み込んだ');
          closeManager();
          setTimeout(function(){ try { triggerReRender(); } catch(_){} }, 50);
        } else {
          showToast('読み込み失敗 (スロットが空かも)', true);
        }
        return;
      }

      if (act === 'saveto'){
        var s2 = findSlot(id);
        if (!s2) return;
        var hasExisting = slotHasData(id);
        if (hasExisting && id !== getActive()){
          if (!confirm('「' + s2.name + '」を現在の状態で上書き保存する？')) return;
        }
        // Temporarily switch active, save, restore
        var prevActive = getActive();
        setActive(id);
        try { if (typeof S !== 'undefined' && typeof S.save === 'function') (typeof S.saveD==='function'?S.saveD('features.bindManagerEvents.b'):S.save()); } catch(_){}
        setActive(prevActive);
        showToast('「' + s2.name + '」に保存した');
        renderManager(); // refresh
        return;
      }

      if (act === 'rename'){
        // input - handled via blur event below
        return;
      }

      if (act === 'clear'){
        var s3 = findSlot(id);
        if (!s3) return;
        if (!confirm('「' + s3.name + '」を完全削除する？ この操作は取り消せない。')) return;
        /* ★fix577: clearSlot は正規サービスへ委譲する。断られたら「削除した」と表示しない。 */
        if (!clearSlot(id)) return;
        showToast('「' + s3.name + '」を削除');
        renderManager();
        return;
      }

      if (act === 'import'){
        promptImport(id);
        return;
      }
    });

    // Rename via blur
    Array.from(modal.querySelectorAll('input[data-act="rename"]')).forEach(function(inp){
      inp.addEventListener('blur', function(){
        var newName = inp.value.trim();
        if (newName){
          renameSlot(inp.dataset.id, newName);
        } else {
          inp.value = findSlot(inp.dataset.id).name;
        }
      });
      inp.addEventListener('keydown', function(e){
        if (e.key === 'Enter'){ inp.blur(); }
      });
    });
  }

  function promptImport(targetSlotId){
    var slot = findSlot(targetSlotId);
    if (!slot) return;
    /* ★fix721.3(STEP4G-A §7-8): file選択を開く前に拒否する（誤操作の入口自体を閉じる） */
    var g0 = slotImportGuard(targetSlotId);
    if (!g0.allowed){ showToast(slotImportGuardMsg(g0.reason), true); return; }
    var fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.json,application/json';
    fileInput.style.display = 'none';
    document.body.appendChild(fileInput);
    fileInput.addEventListener('change', function(){
      var file = fileInput.files && fileInput.files[0];
      if (!file){ document.body.removeChild(fileInput); return; }
      handleImportFile(file, targetSlotId, function(r, data){
        document.body.removeChild(fileInput);
        if (!r.ok){
          showToast('取込失敗: ' + r.err, true);
          return;
        }
        var hint = '';
        if (data && data._meta){
          hint = ' (元: ' + (data._meta.slotName || '?') + ' / ' + (data._meta.exportedAt || '') + ')';
        }
        /* ★fix721.3(STEP4G-A §12): 取込先が「いま開いている物語」なら、旧memoryのSが
           次のS.saveで取込内容を巻き戻すため、必ず再読み込みしてから操作を続けさせる。 */
        if (r.activeDocument === true){
          showToast('「' + slot.name + '」に取込完了' + hint + ' — 再読み込みします');
          try { setTimeout(function(){ try { location.reload(); } catch(e){} }, 600); } catch(e){}
          return;
        }
        showToast('「' + slot.name + '」に取込完了' + hint);
        renderManager();
      });
    });
    fileInput.click();
  }

  // ---- Topbar button injection ----
  function injectTopbarButton(){
    if (document.getElementById('v30-topbar-btn')) return true;
    // Find the 設定 button or topbar
    var settingsBtn = null;
    var allBtns = document.querySelectorAll('button');
    for (var i = 0; i < allBtns.length; i++){
      var b = allBtns[i];
      var txt = (b.textContent || '').trim();
      if (txt === '⚙ 設定' || txt === '設定' || txt.indexOf('設定') >= 0){
        settingsBtn = b;
        break;
      }
    }
    if (!settingsBtn) return false;
    ensureStyles();
    var saveBtn = document.createElement('button');
    saveBtn.id = 'v30-topbar-btn';
    saveBtn.className = 'v30-topbar-btn';
    saveBtn.textContent = '📁 セーブ';
    saveBtn.title = 'セーブ管理 (複数スロット + JSON エクスポート/インポート)';
    saveBtn.addEventListener('click', renderManager);
    settingsBtn.parentNode.insertBefore(saveBtn, settingsBtn);
    return true;
  }

  function escAttr(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function escHtml(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  // v292Dfix205: 起動ロードのスロット対応（保存と読込の対称性回復）。
  //   fix30は S.save だけをラップし、ページロード時の S.load() は常にデフォルトキー
  //   'chr6' を読む非対称だった。アクティブスロットが a/b/c のユーザーでは
  //   「物語リセット→slot_aは空になるのに、リロードでデフォルトの旧物語が画面に蘇る」
  //   ＝リセットが効かないように見える（おしん実報告・slot_a=0ターン/chr6=7ターンを実測確認）。
  //   起動時にアクティブスロットのデータを読み直して表示・メモリを一致させる。
  function bootLoadActiveSlot(){
    try {
      if (typeof S === 'undefined' || !S) return false;
      var act = getActive();
      /* ★fix205g (2026-10-11, GPT #125-CR part 2 FIX205_CANONICAL_STORY_GUARD): when this document has a canonical
         story key (fix694 / fix527: the URL story), never boot a DIFFERENT story from the shared compat mirror
         chr6_active_slot. The mirror can be stale (its write refused / failed, back-forward, another tab); booting it
         put story A's body into story B's document (shown / sent / saved under B). S.load already reads the document
         key (fix784); this makes the fix205 re-load use the same authority. No document key => unchanged (legacy).
         kill: localStorage v292Dfix205gOff='1'. */
      try {
        if (localStorage.getItem('v292Dfix205gOff') !== '1'){
          var dk205 = window.__chronicleDocumentStoryKey;
          var did205 = (typeof dk205 === 'string' && dk205) ? (dk205 === 'chr6' ? 'default' : (dk205.indexOf('chr6_slot_') === 0 ? dk205.slice(10) : null)) : null;
          if (did205 && did205 !== act){
            window.__v292Dfix205g = { mismatch: true, mirror: String(act).slice(0, 40), doc: did205.slice(0, 40), at: Date.now() };
            try { console.warn('[v292Dfix205g] stale active-slot mirror ignored; booting the document story'); } catch(e){}
            act = did205;
          }
        }
      } catch(e205){}
      if (!act || act === 'default') return true;   // デフォルトは従来通り(S.loadが読み済み)
      var ok;
      if (!slotHasData(act)){
        // スロットにデータが無い＝空の新規スロット。デフォルトの内容を引きずらないよう
        // turns だけ空にする（cfg/cast はスロット作成時の状態を尊重して残す）。
        S.turns = []; if (S.scene) S.scene.branches = [];
        try { triggerReRender(); } catch(e){}
        ok = true;
      } else {
        ok = loadSlot(act);
      }
      // v292Dfix205c: スロット読込後に起動時の振り分けを再実行。index.htmlのinitは
      //   デフォルトスロットの中身で welcome/「▶物語を始める」を判定し終えているため、
      //   スロット切替で0ターンになった場合は _showIntro を呼び直す（ボタン消失の修正）。
      try {
        if ((!S.turns || !S.turns.length) && typeof UI !== 'undefined' && UI && typeof UI._showIntro === 'function'){
          var hasKey205 = S.cfg && (S.cfg.key || S.cfg.naiKey || S.cfg.orKey);
          if (hasKey205) UI._showIntro();
        }
      } catch(e){}
      return ok;
    } catch(e){ return false; }
  }
  function init(){
    var wrapped = wrapSave();
    var injected = injectTopbarButton();
    if (wrapped) { try { bootLoadActiveSlot(); } catch(e){} }   // v292Dfix205
    if (wrapped && injected){
      window.__v292Dfix30Active = true;
      console.log(TAG, 'installed - multi-slot save + JSON export/import active');
      return;
    }
    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      if (wrapSave() && injectTopbarButton()){
        clearInterval(iv);
        try { bootLoadActiveSlot(); } catch(e){}   // v292Dfix205
        window.__v292Dfix30Active = true;
        console.log(TAG, 'installed (deferred ' + tries + ' tries)');
      } else if (tries > 80){
        clearInterval(iv);
        console.warn(TAG, 'install gave up after 80 tries');
      }
    }, 200);
  }

  // 定期再 install (UI 再構築で button が消えたケース等)
  setInterval(function(){
    try {
      if (window.__v292Dfix30Active && !document.getElementById('v30-topbar-btn')){
        if (injectTopbarButton()){
          console.log(TAG, 'topbar button reinjected');
        }
      }
    } catch(_){}
  }, 5000);

  // 検証用 API
  window.__v292Dfix30 = {
    openManager: renderManager,
    closeManager: closeManager,
    getMeta: getMeta,
    getActive: getActive,
    loadSlot: loadSlot,
    exportCurrent: exportCurrent,
    importToSlot: importToSlot
  };

  init();
})();

/* v292Dfix31: keyboard shortcuts
 *
 * 目的: パワーユーザー向けにキーボード操作を追加。Phase 1 UI/UX 強化の一環。
 *
 * Shortcuts:
 *   Ctrl/Cmd + S        現在の状態を active slot に保存
 *   Ctrl/Cmd + Shift+S  セーブ管理 modal を開く
 *   Ctrl/Cmd + E        現在の状態を JSON エクスポート
 *   Esc                 開いている modal/overlay を閉じる
 *   ? (Shift+/) / F1    ショートカット help を表示
 *
 * 設計原則:
 *   - __v292Dfix31Active フラグで二重 install 防止
 *   - input/textarea/contenteditable focus 時は Esc 以外は通過 (typing 邪魔しない)
 *   - Ctrl+S はブラウザの「ページ保存」を上書き → preventDefault
 *   - Ctrl+E はブラウザの「アドレスバー検索」(Firefox 等) を上書き → preventDefault
 *   - 全アクションで discrete toast 表示 (アクション確認)
 *   - fix30 の API (window.__v292Dfix30.openManager/exportCurrent) に依存
 *   - fix30 未 install でも crash しない (機能制限のみ)
 */
(function v292Dfix31(){
  if (window.__v292Dfix31Active) return;
  var TAG = '[v292Dfix31]';

  function isMac(){ return /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent || ''); }
  function modKey(e){ return isMac() ? e.metaKey : e.ctrlKey; }
  function isTypingTarget(t){
    if (!t) return false;
    if (t.isContentEditable) return true;
    var tag = (t.tagName || '').toUpperCase();
    if (tag === 'INPUT'){
      var type = (t.type || '').toLowerCase();
      if (['text','textarea','search','url','email','password','tel','number',''].indexOf(type) >= 0) return true;
    }
    if (tag === 'TEXTAREA') return true;
    return false;
  }

  function showToast(msg, isErr){
    var t = document.createElement('div');
    t.className = 'v30-toast' + (isErr ? ' err' : '');
    t.textContent = msg;
    if (!document.getElementById('v292Dfix30-style')){
      t.style.cssText = 'position:fixed;top:20px;left:50%;transform:translateX(-50%);' +
        'background:' + (isErr ? '#e06060' : '#8b76f0') + ';color:#fff;padding:10px 18px;' +
        'border-radius:6px;font-size:13px;z-index:10000;box-shadow:0 4px 12px rgba(0,0,0,.4);' +
        'font-family:"Hiragino Kaku Gothic ProN","Hiragino Sans","Yu Gothic UI",sans-serif';
    }
    document.body.appendChild(t);
    setTimeout(function(){ if (t.parentNode) t.parentNode.removeChild(t); }, 2400);
  }

  function actSave(){
    try {
      if (typeof S !== 'undefined' && typeof S.save === 'function'){
        /* ★SAVEUI（GPT #127-SC (B)）: 書けたときだけ「保存しました」。断られた（理由は saveD が出す）・書かずに hold（fix635 の混入止め・fix945 の古いタブ）
           のときは成功と言わない。差分の帯が未選択の間は「この端末にだけ」と言う。kill v292DfixSAVEUIOff → 前と同じ（いつも「保存しました」） */
        var _su = window.__v292DfixSAVEUI;
        if (!_su || typeof _su.on !== 'function' || !_su.on()){
          (typeof S.saveD==='function'?S.saveD('features.actSave'):S.save());
          showToast('💾 保存しました');
          return;
        }
        var _p = (typeof S.saveD==='function') ? S.saveD('features.actSave') : { ran:true, result: S.save() };
        Promise.resolve(_p).then(function(x){
          try {
            if (!x || x.ran !== true) return;
            var w = _su.reasonText(x.result);
            if (w){ showToast('保存できませんでした（' + w + '）', true); return; }
            var lo = _su.localOnlyText('物語');
            showToast(lo || '💾 保存しました', false);
          } catch(e2){}
        }, function(e3){ showToast('save 失敗: ' + ((e3 && e3.message) || e3), true); });
      } else {
        showToast('S.save 未定義 (state 未初期化?)', true);
      }
    } catch(e){ showToast('save 失敗: ' + e.message, true); }
  }
  function actOpenManager(){
    try {
      if (window.__v292Dfix30 && typeof window.__v292Dfix30.openManager === 'function'){
        window.__v292Dfix30.openManager();
      } else {
        showToast('fix30 (セーブ管理) が未 install', true);
      }
    } catch(e){ showToast('open manager err: ' + e.message, true); }
  }
  function actExport(){
    try {
      if (window.__v292Dfix30 && typeof window.__v292Dfix30.exportCurrent === 'function'){
        window.__v292Dfix30.exportCurrent();
        showToast('📤 JSON ダウンロード開始');
      } else {
        showToast('fix30 (エクスポート) が未 install', true);
      }
    } catch(e){ showToast('export err: ' + e.message, true); }
  }
  function actCloseModal(){
    var v30 = document.getElementById('v30-overlay');
    if (v30 && v30.parentNode){ v30.parentNode.removeChild(v30); return true; }
    var v31help = document.getElementById('v31-help-overlay');
    if (v31help && v31help.parentNode){ v31help.parentNode.removeChild(v31help); return true; }
    var allBtns = document.querySelectorAll('button');
    for (var i = 0; i < allBtns.length; i++){
      var b = allBtns[i];
      if ((b.textContent || '').trim() === '閉じる' && b.offsetParent !== null){
        try { b.click(); return true; } catch(_){}
      }
    }
    return false;
  }
  function actShowHelp(){
    var existing = document.getElementById('v31-help-overlay');
    if (existing){ existing.parentNode.removeChild(existing); return; }
    var mod = isMac() ? '⌘' : 'Ctrl';
    var overlay = document.createElement('div');
    overlay.id = 'v31-help-overlay';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:9999;' +
      'display:flex;align-items:center;justify-content:center;' +
      'font-family:"Hiragino Kaku Gothic ProN","Hiragino Sans","Yu Gothic UI",sans-serif';
    overlay.addEventListener('click', function(e){
      if (e.target === overlay) overlay.parentNode.removeChild(overlay);
    });
    var box = document.createElement('div');
    box.style.cssText = 'background:#111119;color:#e0dcf0;border:1px solid rgba(139,118,240,.3);' +
      'border-radius:8px;padding:20px 24px;width:440px;max-width:92vw;' +
      'box-shadow:0 8px 32px rgba(0,0,0,.6)';
    var rows = [
      [mod + ' + S',         '現在の状態を保存'],
      [mod + ' + Shift + S', 'セーブ管理を開く'],
      [mod + ' + E',         'JSON エクスポート'],
      ['Esc',                '開いている modal を閉じる'],
      ['? / F1',             'このヘルプを表示']
    ];
    var html = ['<h2 style="margin:0 0 14px;font-size:16px;color:#8b76f0;font-weight:600;">⌨️ キーボードショートカット <span style="float:right;cursor:pointer;color:#888;font-size:18px;font-weight:normal;" id="v31-help-close">×</span></h2>'];
    html.push('<table style="width:100%;border-collapse:collapse;font-size:13px;">');
    rows.forEach(function(r){
      html.push('<tr>');
      html.push('<td style="padding:8px 10px;border-bottom:1px solid rgba(139,118,240,.15);width:42%;"><kbd style="background:#17172a;border:1px solid rgba(139,118,240,.3);border-radius:4px;padding:3px 8px;font-family:monospace;font-size:12px;color:#e0dcf0;">' + r[0] + '</kbd></td>');
      html.push('<td style="padding:8px 10px;border-bottom:1px solid rgba(139,118,240,.15);color:#e0dcf0;">' + r[1] + '</td>');
      html.push('</tr>');
    });
    html.push('</table>');
    html.push('<div style="margin-top:14px;font-size:11px;color:#888;line-height:1.5;">入力欄に focus 中は ' + mod + ' + 系のみ動作 (Esc/?/F1 は無効化)</div>');
    box.innerHTML = html.join('');
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    var closeBtn = document.getElementById('v31-help-close');
    if (closeBtn) closeBtn.addEventListener('click', function(){ overlay.parentNode.removeChild(overlay); });
  }

  function onKeyDown(e){
    var typing = isTypingTarget(e.target);
    if (e.key === 'Escape'){
      if (actCloseModal()){ e.preventDefault(); return; }
      return;
    }
    if (!typing && (e.key === 'F1' || (e.key === '?' && e.shiftKey))){
      e.preventDefault();
      actShowHelp();
      return;
    }
    if (modKey(e)){
      if (e.shiftKey && (e.key === 'S' || e.key === 's')){
        e.preventDefault();
        actOpenManager();
        return;
      }
      if (!e.shiftKey && (e.key === 'S' || e.key === 's')){
        e.preventDefault();
        actSave();
        return;
      }
      if (!e.shiftKey && (e.key === 'E' || e.key === 'e')){
        e.preventDefault();
        actExport();
        return;
      }
    }
  }

  function install(){
    if (window.__v292Dfix31Installed) return;
    window.addEventListener('keydown', onKeyDown, { capture: true });
    window.__v292Dfix31Installed = true;
    window.__v292Dfix31Active = true;
    console.log(TAG, 'installed - keyboard shortcuts active (' + (isMac() ? 'Cmd' : 'Ctrl') + ' + S/E, Shift+? for help)');
  }

  window.__v292Dfix31 = {
    showHelp: actShowHelp,
    save: actSave,
    export: actExport,
    openManager: actOpenManager
  };

  install();
})();

/* v292Dfix32: mobile UI optimization
 *
 * 目的: 狭画面 (≤ 768px) での体験を改善。
 *   - #content-cols (会話ログ + 展開の描写) を 2-col → 1-col 縦並びに
 *   - topbar / composer / 設定 modal のレイアウト調整
 *   - タップ領域を 44px 以上確保 (アクセシビリティ準拠)
 *   - 設定 overlay を全幅化
 *
 * 設計原則:
 *   - __v292Dfix32Active フラグで二重 install 防止
 *   - CSS injection のみ (DOM / JS state は touch しない)
 *   - !important で既存スタイルを優先上書き
 *   - desktop (> 768px) では効果なし
 */
(function v292Dfix32(){
  if (window.__v292Dfix32Active) return;
  var TAG = '[v292Dfix32]';
  var STYLE_ID = 'v292Dfix32-style';

  function inject(){
    if (document.getElementById(STYLE_ID)) return true;
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      '/* === v292Dfix32: mobile UI (≤ 768px) === */',
      '@media (max-width: 768px) {',
      '  body { max-width: 100% !important; padding: 0 !important; }',
      '  #topbar { padding: 8px 12px !important; gap: 6px !important; flex-wrap: wrap !important; }',
      '  #topbar > * { font-size: 13px !important; }',
      '  #content-cols { flex-direction: column !important; gap: 8px !important; padding: 0 8px !important; }',
      '  #content-cols > * { width: 100% !important; min-width: 0 !important; max-width: 100% !important; }',
      '  #dialogue-col { max-height: 35vh !important; overflow-y: auto !important; }',
      '  #branches { flex-wrap: wrap !important; padding: 4px 8px !important; gap: 6px !important; }',
      '  #branches button { font-size: 12px !important; padding: 6px 10px !important; }',
      '  #composer { padding: 8px !important; gap: 6px !important; }',
      '  #composer button { min-height: 44px !important; font-size: 14px !important; }',
      '  #composer input, #composer textarea { font-size: 16px !important; min-height: 44px !important; }',
      '  #settingsOv > div, #editOv > div { width: 96vw !important; max-width: 96vw !important; max-height: 92vh !important; margin: 2vh auto !important; padding: 14px !important; box-sizing: border-box !important; }',
      '  #settingsOv input, #settingsOv textarea, #editOv input, #editOv textarea { font-size: 16px !important; }',
      '  #settingsOv button, #editOv button { min-height: 40px !important; }',
      '  .v30-modal { width: 96vw !important; max-width: 96vw !important; padding: 14px !important; }',
      '  .v30-btn { min-height: 36px !important; padding: 7px 12px !important; font-size: 13px !important; }',
      '  .v30-slot-actions { gap: 4px !important; }',
      '  #v31-help-overlay > div { width: 96vw !important; padding: 16px !important; }',
      '  .badge, [class*="badge"] { font-size: 10px !important; }',
      '}',
      '@media (max-width: 480px) {',
      '  #topbar { padding: 6px 8px !important; }',
      '  #v30-topbar-btn { padding: 6px 8px !important; }',
      '  .v292-dlg-card { padding: 6px !important; gap: 6px !important; }',
      '  .dlg-name { font-size: 12px !important; }',
      '  .dlg-text { font-size: 13px !important; }',
      '  .dlg-av img { width: 32px !important; height: 32px !important; }',
      '}'
    ].join('\n');
    document.head.appendChild(style);
    return true;
  }
  function init(){
    if (inject()){ window.__v292Dfix32Active = true; console.log(TAG, 'installed - mobile UI CSS injected (≤ 768px responsive)'); return; }
    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      if (inject()){ clearInterval(iv); window.__v292Dfix32Active = true; console.log(TAG, 'installed (deferred ' + tries + ' tries)'); }
      else if (tries > 30){ clearInterval(iv); console.warn(TAG, 'install gave up'); }
    }, 200);
  }
  setInterval(function(){
    if (window.__v292Dfix32Active && !document.getElementById(STYLE_ID)){ if (inject()) console.log(TAG, 'style reinjected'); }
  }, 5000);
  window.__v292Dfix32 = { reinject: function(){ var s = document.getElementById(STYLE_ID); if (s) s.parentNode.removeChild(s); return inject(); } };
  init();
})();

/* v292Dfix33: undo 履歴強化 + redo
 *
 * 目的:
 *   既存の G.undo() は単発 pop で、popped turn が失われると戻せない。
 *   fix33 は popped turn を undoStack に capture し、redo (やり戻す) を可能にする。
 *
 * 設計:
 *   - G.undo を wrap: pop 前の turn を deep clone で snapshot、pop 成功後 undoStack に push
 *   - undoStack 上限 N=10 (FIFO)
 *   - redo: undoStack.pop() を S.turns に push、UI 再描画 + S.save
 *   - 新 turn 追加検知 (S.turns.length 増加) で redo stack を clear
 *
 * 設計原則:
 *   - __v292Dfix33Active フラグで二重 install 防止
 *   - G.undo wrap は二重防止 (G.__v292Dfix33Wrapped)
 *   - fix30 が S.save をすでに wrap してるが競合なし
 *   - 5 秒ごとの button re-install + 1 秒ごとの new-turn poll
 */
(function v292Dfix33(){
  if (window.__v292Dfix33Active) return;
  var TAG = '[v292Dfix33]';
  var MAX_UNDO = 10;
  var undoStack = [];
  var lastTurnsLen = -1;
  function deepClone(o){ try { return JSON.parse(JSON.stringify(o)); } catch(_){ return o; } }
  function wrapUndo(){
    if (typeof G === 'undefined' || !G || typeof G.undo !== 'function') return false;
    if (G.__v292Dfix33Wrapped) return true;
    if (paired) return true;
    var origUndo = G.undo.bind(G);
    G.undo = function(){
      if (typeof S === 'undefined' || !S || !Array.isArray(S.turns) || S.turns.length === 0) return origUndo();
      var lenBefore = S.turns.length;
      var snapshot = deepClone(S.turns[lenBefore - 1]);
      origUndo();
      if (window.__chrUndoGuard?.blocked()) return;
      if (S.turns.length < lenBefore){
        undoStack.push(snapshot);
        if (undoStack.length > MAX_UNDO) undoStack.shift();
        lastTurnsLen = S.turns.length;
        updateRedoButton();
        console.log(TAG, 'captured to undoStack, size=', undoStack.length);
      }
    };
    G.__v292Dfix33Wrapped = true;
    return true;
  }
  // REDOSTATE1　10件の本文と人物記録は文字列の控え。前史と保存値は先頭の照合用に1組だけ持つ。
  var restoring = null, paired = true, base = null, busy = false;
  try { paired = localStorage.getItem('v292DfixREDOSTATE1Off') !== '1'; } catch (_) {}
  var stateKey = 'v292Dfix77States';
  function clearStack(){ undoStack.length = 0; base = null; updateRedoButton(); }
  function identity(){
    var w = window, sc = w.__v292DfixSC1, route = w.__v292Dfix532;
    var key = w.__chr6WriteKey(), acct = w.__v292Dfix893.serverMe()?.accountId;
    if (!key || !acct || key !== w.__chronicleDocumentStoryKey || !route.curSfx() || route.curSfx() !== route.loadedSfx() ||
        !w.__v292Dfix77Store || w.__chrUndoGuardOff || S.inFlight || S.editIdx >= 0 || G._tkWait() ||
        w.__v292Dfix543?.unsaved?.()?.active || w.__v292DfixE64.stopped() ||
        sc._busy() || sc._pending() || sc._diverged() || w.__v292DfixDAdm.syncGuard('redo')?.hold)
      throw Error('hold');
    return JSON.stringify([key,acct,route.curSfx(),localStorage.getItem('chr6_epoch'),S.reqId]);
  }
  function current(){
    var id = identity(), rows = S.turns, ref = window.__v292Dfix77Store;
    var body = localStorage.getItem(window.__chr6WriteKey()), disk = JSON.parse(body);
    var data = JSON.stringify(ref), prev = localStorage.getItem(stateKey);
    if (!disk || JSON.stringify(disk.turns) !== JSON.stringify(rows) ||
        (data !== prev && !(prev === null && data === '{}'))) throw Error('different');
    return {id:id,rows:rows,last:rows[rows.length-1],ref:ref,data:data,prev:prev,body:body,
      scene:JSON.stringify([S.cast,S.scene.branches])};
  }
  function same(a,b){
    return !!a && !!b && a.id===b.id && a.rows===b.rows && a.last===b.last && a.ref===b.ref &&
      a.body===b.body && a.prev===b.prev && a.scene===b.scene;
  }
  function captureUndo(run){
    var pre, turn, n = S.turns.length;
    try {
      pre = current();
      if (!same(pre,base)) clearStack();
      turn = JSON.stringify(S.turns[n-1]);
    } catch(_){ clearStack(); }
    run();
    if (S.turns.length !== n-1 || window.__chrUndoGuard.blocked()) return;
    try {
      var after = current();
      if (!turn || pre.id!==after.id || pre.rows!==after.rows || pre.ref!==after.ref) throw Error('changed');
      undoStack.push({text:turn,data:pre.data,back:after.data});
      if (undoStack.length>MAX_UNDO) undoStack.shift();
      base = after; lastTurnsLen = S.turns.length; updateRedoButton();
    } catch(_){ clearStack(); showToast('人物記録を確認できないため、この取消は戻せません。',true); }
  }
  function applyRedo(item,prior){
    var w=window, api=w.__v292Dfix302api;
    if (!item || base!==prior || undoStack[undoStack.length-1]!==item || !same(prior,current()) ||
        item.back!==prior.data || !w.__chrUndoGuard.redoPair || !api?.redoReady?.() || w.__chrUndoGuard.blocked()) return false;
    var turn=JSON.parse(item.text), target=JSON.parse(item.data), ref=prior.ref;
    var rows=prior.rows, n=rows.length, scene=S.scene, before=scene.branches;
    var next=turn.plan?.branchCandidates || [], key=w.__chr6WriteKey();
    if (!key || key!==w.__chronicleDocumentStoryKey) return false;
    var marker={turn:turn,rows:rows,n:n+1,key:key,state:S}, ok;
    function stage(){
      restoring=marker;
      rows.push(turn);
      scene.branches=next;
      if (!restoringTurn(S,turn) || scene!==S.scene || scene.branches!==next) throw Error('changed');
    }
    function discard(){
      // 保存呼出前に限り、自分の変更だけを取り消す。異常時の停止は維持。
      if (!restoringTurn(S,turn) || scene!==S.scene ||
          localStorage.getItem(key)!==prior.body || localStorage.getItem(stateKey)!==prior.prev) return;
      rows.pop();
      if (scene.branches===next) scene.branches=before;
    }
    try { ok=w.__chrUndoGuard.save(function(body){
      if (identity()!==prior.id || ref!==w.__v292Dfix77Store || prior.rows!==S.turns ||
          JSON.stringify(ref)!==prior.data || localStorage.getItem(window.__chr6WriteKey())!==body || localStorage.getItem(stateKey)!==prior.prev) return false;
      if (item.data!==prior.prev) localStorage.setItem(stateKey,item.data);
      if (localStorage.getItem(stateKey)!==item.data || identity()!==prior.id || ref!==w.__v292Dfix77Store ||
          JSON.stringify(ref)!==prior.data || S.turns[S.turns.length-1]!==turn) return false;
      Object.keys(ref).forEach(function(k){ delete ref[k]; });
      Object.keys(target).forEach(function(k){ Object.defineProperty(ref,k,{value:target[k],configurable:true,enumerable:true,writable:true}); });
      var after=current();
      if (after.body!==body || after.data!==item.data || after.id!==prior.id || after.rows!==prior.rows || !api.redoCommit(turn)) return false;
      base=after;
      return true;
    },stage,discard); } finally { restoring=null; }
    if (!ok) return false;
    undoStack.pop();
    if (!undoStack.length) base=null;
    lastTurnsLen=S.turns.length;
    return true;
  }
  function restoringTurn(state,turn){
    return !!restoring && restoring.state===state && restoring.turn===turn &&
      restoring.rows===state.turns && restoring.n===state.turns.length &&
      state.turns[restoring.n-1]===turn && restoring.key===window.__chronicleDocumentStoryKey;
  }
  async function redoPair(){
    if (busy || !undoStack.length || window.__chrUndoGuard.blocked()) return;
    var item=undoStack[undoStack.length-1], prior=base, result;
    busy=true;
    try { result=await G._dadmRun('REDO',function(){ return applyRedo(item,prior); }); }
    catch(_){} finally { busy=false; updateRedoButton(); }
    if (window.__chrUndoGuard.blocked()) return;
    if (!result?.ran || result.result!==true) {
      showToast('保存先や記録の一致を確認できません。変更を守るため、取消を戻しませんでした。',true);
      return;
    }
    UI.renderAll(); UI.renderBranches(S.scene.branches); UI.setStatus('戻しました');
    showToast('↪ 1 ターン戻した');
  }
  function actRedo(event){
    if (paired) { if (!(event && event.detail>1)) return redoPair(); return; }
    if (window.__chrUndoGuard?.blocked()) return;
    if (!undoStack.length){ showToast('戻すターンがありません', true); return; }
    if (typeof S === 'undefined' || !S || !Array.isArray(S.turns)){ showToast('S 未初期化', true); return; }
    var turn = undoStack.pop();
    S.turns.push(turn);
    try { if (S.scene){ S.scene.branches = (turn.plan && turn.plan.branchCandidates) || []; } } catch(_){}
    try { if (typeof S.save === 'function') (typeof S.saveD==='function'?S.saveD('features.actRedo'):S.save()); } catch(_){}
    try {
      if (typeof UI !== 'undefined'){
        if (typeof UI.renderAll === 'function') UI.renderAll();
        if (typeof UI.renderBranches === 'function') UI.renderBranches(S.scene.branches);
        if (typeof UI.setStatus === 'function') UI.setStatus('戻しました');
      }
    } catch(_){}
    lastTurnsLen = S.turns.length;
    updateRedoButton();
    showToast('↪ 1 ターン戻した');
  }
  function showToast(msg, isErr){
    var t = document.createElement('div');
    t.className = 'v30-toast' + (isErr ? ' err' : '');
    t.textContent = msg;
    if (!document.getElementById('v292Dfix30-style')){
      t.style.cssText = 'position:fixed;top:20px;left:50%;transform:translateX(-50%);background:' + (isErr ? '#e06060' : '#8b76f0') + ';color:#fff;padding:10px 18px;border-radius:6px;font-size:13px;z-index:10000;box-shadow:0 4px 12px rgba(0,0,0,.4);font-family:"Hiragino Kaku Gothic ProN","Hiragino Sans","Yu Gothic UI",sans-serif';
    }
    document.body.appendChild(t);
    setTimeout(function(){ if (t.parentNode) t.parentNode.removeChild(t); }, 2400);
  }
  function injectRedoButton(){
    if (document.getElementById('v33-redo-btn')) return true;
    var undoBtn = null;
    var btns = document.querySelectorAll('button.tbtn');
    for (var i = 0; i < btns.length; i++){
      var t = (btns[i].textContent || '').trim();
      if (t === '↩ 取消' || t.indexOf('取消') >= 0){ undoBtn = btns[i]; break; }
    }
    if (!undoBtn) return false;
    var redoBtn = document.createElement('button');
    redoBtn.id = 'v33-redo-btn';
    redoBtn.className = 'tbtn';
    redoBtn.textContent = '↪ 戻す';
    redoBtn.title = 'やり直した内容を戻す (redo)';
    redoBtn.disabled = undoStack.length === 0;
    redoBtn.style.cssText = 'opacity:' + (undoStack.length ? '1' : '.5');
    redoBtn.addEventListener('click', actRedo);
    undoBtn.parentNode.insertBefore(redoBtn, undoBtn.nextSibling);
    return true;
  }
  function updateRedoButton(){
    var btn = document.getElementById('v33-redo-btn');
    if (!btn) return;
    var hasStack = undoStack.length > 0;
    btn.disabled = !hasStack;
    btn.style.opacity = hasStack ? '1' : '.5';
    btn.title = hasStack ? 'やり直した内容を戻す (' + undoStack.length + ' ターン分 保持)' : '戻すターンがありません';
  }
  function pollNewTurn(){
    // 保存を確認できず停止した復元を、新しい分岐として消費しない。
    if (paired && (busy || window.__chrUndoGuard?.blocked())) return;
    if (typeof S === 'undefined' || !S || !Array.isArray(S.turns)) return;
    var len = S.turns.length;
    if (lastTurnsLen < 0){ lastTurnsLen = len; return; }
    if (len > lastTurnsLen && undoStack.length > 0){
      clearStack();
      console.log(TAG, 'new turn — cleared redo');
    }
    lastTurnsLen = len;
  }
  function init(){
    var ok = wrapUndo() && injectRedoButton();
    if (ok){ window.__v292Dfix33Active = true; lastTurnsLen = (S && S.turns) ? S.turns.length : 0; console.log(TAG, 'installed'); return; }
    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      if (wrapUndo() && injectRedoButton()){ clearInterval(iv); window.__v292Dfix33Active = true; lastTurnsLen = (S && S.turns) ? S.turns.length : 0; console.log(TAG, 'installed (deferred ' + tries + ')'); }
      else if (tries > 80){ clearInterval(iv); console.warn(TAG, 'gave up'); }
    }, 200);
  }
  setInterval(pollNewTurn, 1000);
  setInterval(function(){
    if (window.__v292Dfix33Active){
      if (!document.getElementById('v33-redo-btn')){ if (injectRedoButton()){ updateRedoButton(); console.log(TAG, 'reinjected'); } }
      if (typeof G !== 'undefined' && G && typeof G.undo === 'function' && !G.__v292Dfix33Wrapped){ if (wrapUndo()) console.log(TAG, 'G.undo re-wrapped'); }
    }
  }, 5000);
  window.__v292Dfix33 = { redo: actRedo, restoringTurn: restoringTurn, capture: paired ? captureUndo : null,
    getStack: function(){ return paired ? undoStack.map(function(x){return JSON.parse(x.text);}) : undoStack.slice(); }, clear: clearStack, getStackSize: function(){ return undoStack.length; } };
  init();
})();

/* v292Dfix34: チャプター/シーンナビゲーション
 *
 * 目的:
 *   長くなった narrative の見通しを良くする。各 turn にユーザーが章タイトルを付け、
 *   一覧から任意の turn へ瞬時にジャンプできる。
 *
 * 設計:
 *   - 「📑 章」ボタンを topbar に inject (📁 セーブ ボタンの左)
 *   - クリックで右側スライドイン panel: 全 turn を chronological list
 *     各エントリ: 「第N章 [title]」(editable, blur で保存) + inputType badge + preview
 *     クリック → 該当 .turn 要素を scrollIntoView + flash highlight
 *   - 章タイトル保存: localStorage.chr6_chapter_titles_<slotId> = {turnIdx: title}
 *     active slot に紐付け (slot 切替で章タイトルも切替)
 *   - 自動推測: title 未設定なら narrative 先頭から「。」までの短い文を default
 *
 * 設計原則:
 *   - __v292Dfix34Active フラグで二重 install 防止
 *   - fix30 の active slot 概念を活用 (window.__v292Dfix30 が無くても default 動作)
 *   - .turn DOM 要素は既存構造を読むだけで触らない
 *   - 5 秒ごとの button re-install + slot 切替時の panel 再描画
 */
(function v292Dfix34(){
  if (window.__v292Dfix34Active) return;
  var TAG = '[v292Dfix34]';

  function getActiveSlotId(){
    try {
      if (window.__v292Dfix30 && typeof window.__v292Dfix30.getActive === 'function'){
        return window.__v292Dfix30.getActive();
      }
    } catch(_){}
    return 'default';
  }

  function titlesKey(){ return 'chr6_chapter_titles_' + getActiveSlotId(); }

  function loadTitles(){
    try { var v = localStorage.getItem(titlesKey()); return v ? JSON.parse(v) : {}; }
    catch(_){ return {}; }
  }
  function saveTitles(t){
    try { localStorage.setItem(titlesKey(), JSON.stringify(t)); } catch(_){}
  }
  function setTitle(idx, title){
    var t = loadTitles();
    if (title && title.trim()){ t[idx] = String(title).slice(0, 60); }
    else { delete t[idx]; }
    saveTitles(t);
  }

  function autoTitle(turn){
    if (!turn) return '';
    var src = '';
    if (typeof turn.narrative === 'string') src = turn.narrative;
    else if (Array.isArray(turn.narrative)){
      for (var i = 0; i < turn.narrative.length; i++){
        var n = turn.narrative[i];
        if (typeof n === 'string'){ src = n; break; }
        if (n && typeof n === 'object' && typeof n.text === 'string'){ src = n.text; break; }
      }
    }
    if (!src) src = turn.playerText || '';
    var m = src.match(/^([^。！？\n]{0,30}[。！？]?)/);
    return m ? m[1].trim() : src.slice(0, 30);
  }

  function getTurnElems(){
    var story = document.getElementById('story');
    if (!story) return [];
    return Array.from(story.querySelectorAll(':scope > .turn'));
  }

  function ensureStyles(){
    if (document.getElementById('v292Dfix34-style')) return;
    var style = document.createElement('style');
    style.id = 'v292Dfix34-style';
    style.textContent = [
      '.v34-overlay{position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:9998;display:none;font-family:"Hiragino Kaku Gothic ProN","Hiragino Sans","Yu Gothic UI",sans-serif}',
      '.v34-overlay.open{display:block}',
      '.v34-panel{position:fixed;top:0;right:0;height:100vh;width:380px;max-width:92vw;background:var(--s1,#111119);color:var(--tx,#e0dcf0);border-left:1px solid var(--border,rgba(139,118,240,.3));box-shadow:-4px 0 16px rgba(0,0,0,.4);overflow-y:auto;z-index:9999;transform:translateX(100%);transition:transform .25s ease-out;display:flex;flex-direction:column}',
      '.v34-overlay.open .v34-panel{transform:translateX(0)}',
      '.v34-head{padding:14px 16px;border-bottom:1px solid var(--border,rgba(139,118,240,.2));display:flex;align-items:center;gap:10px}',
      '.v34-head h2{margin:0;font-size:15px;color:var(--acc,#8b76f0);font-weight:600;flex:1}',
      '.v34-close{background:none;border:none;color:var(--dim,#888);font-size:18px;cursor:pointer;padding:4px 8px;border-radius:4px}',
      '.v34-close:hover{background:var(--s2,#17172a);color:var(--tx)}',
      '.v34-list{flex:1;overflow-y:auto;padding:8px}',
      '.v34-item{border:1px solid var(--border,rgba(139,118,240,.15));border-radius:6px;padding:10px;margin-bottom:6px;background:var(--bg,#09090f);cursor:pointer;transition:all .15s}',
      '.v34-item:hover{border-color:var(--acc,#8b76f0);background:var(--s2,#17172a)}',
      '.v34-item-head{display:flex;align-items:center;gap:6px;margin-bottom:6px;font-size:11px;color:var(--dim,#888)}',
      '.v34-item-num{font-weight:600;color:var(--acc,#8b76f0)}',
      '.v34-item-type{background:var(--s2,#17172a);padding:1px 6px;border-radius:3px;font-size:10px}',
      '.v34-item-type.STORY{color:#c49040}',
      '.v34-item-type.SAY{color:#5a8ef0}',
      '.v34-item-type.DO{color:#6aaf78}',
      '.v34-item-title{font-size:14px;font-weight:600;color:var(--tx,#e0dcf0);margin-bottom:4px;word-break:break-word}',
      '.v34-item-title input{background:transparent;border:none;color:inherit;font:inherit;font-weight:inherit;width:100%;padding:2px 4px;border-radius:3px;border:1px solid transparent}',
      '.v34-item-title input:focus{outline:none;background:var(--s2,#17172a);border-color:var(--acc,#8b76f0)}',
      '.v34-item-preview{font-size:11px;color:var(--dim,#888);line-height:1.4;opacity:.8}',
      '.v34-hint{padding:10px 16px;font-size:11px;color:var(--dim,#888);border-top:1px solid var(--border,rgba(139,118,240,.15));background:var(--bg,#09090f)}',
      '@keyframes v34-flash{0%,100%{background:transparent}50%{background:rgba(139,118,240,.18)}}',
      '.v34-flash{animation:v34-flash 1.2s ease-out 1}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function renderPanel(){
    closePanel();
    ensureStyles();
    var overlay = document.createElement('div');
    overlay.className = 'v34-overlay';
    overlay.id = 'v34-overlay';
    overlay.addEventListener('click', function(e){
      if (e.target === overlay) closePanel();
    });

    var panel = document.createElement('div');
    panel.className = 'v34-panel';
    panel.innerHTML = '<div class="v34-head"><h2>📑 シーン</h2>' +
      '<button class="v34-close" id="v34-close-x">×</button></div>' +
      '<div class="v34-list" id="v34-list"></div>' +
      '<div class="v34-hint">クリックで該当シーンへジャンプ。タイトルは自由編集可能</div>';
    overlay.appendChild(panel);
    document.body.appendChild(overlay);

    var st = (typeof S !== 'undefined' && S) ? S : (window.S || null);
    if (!st || !Array.isArray(st.turns)){
      document.getElementById('v34-list').innerHTML = '<div style="padding:12px;color:#888;font-size:12px;">turn データ無し</div>';
    } else {
      var titles = loadTitles();
      var list = document.getElementById('v34-list');
      var html = [];
      st.turns.forEach(function(turn, idx){
        var customTitle = titles[idx] || '';
        var displayTitle = customTitle || autoTitle(turn);
        var inputType = turn.inputType || '?';
        var preview = '';
        if (typeof turn.narrative === 'string') preview = turn.narrative;
        else if (Array.isArray(turn.narrative)){
          for (var i = 0; i < turn.narrative.length; i++){
            var n = turn.narrative[i];
            if (typeof n === 'string'){ preview += n + ' '; }
            else if (n && typeof n === 'object' && typeof n.text === 'string'){ preview += n.text + ' '; }
            if (preview.length > 120) break;
          }
        }
        preview = preview.slice(0, 100) + (preview.length > 100 ? '…' : '');
        html.push('<div class="v34-item" data-idx="' + idx + '">');
        html.push('<div class="v34-item-head">');
        html.push('<span class="v34-item-num">第' + (idx+1) + '章</span>');
        html.push('<span class="v34-item-type ' + escAttr(inputType) + '">' + escHtml(inputType) + '</span>');
        html.push('</div>');
        html.push('<div class="v34-item-title"><input data-idx="' + idx + '" value="' + escAttr(displayTitle) + '" placeholder="タイトル"></div>');
        html.push('<div class="v34-item-preview">' + escHtml(preview) + '</div>');
        html.push('</div>');
      });
      list.innerHTML = html.join('');
      list.addEventListener('click', function(e){
        var item = e.target.closest('.v34-item');
        if (!item) return;
        if (e.target.tagName === 'INPUT') return;
        var idx = parseInt(item.dataset.idx, 10);
        jumpToTurn(idx);
      });
      Array.from(list.querySelectorAll('input[data-idx]')).forEach(function(inp){
        inp.addEventListener('blur', function(){
          var idx = parseInt(inp.dataset.idx, 10);
          var newVal = inp.value.trim();
          if (newVal && newVal === autoTitle(st.turns[idx])){
            setTitle(idx, '');
          } else {
            setTitle(idx, newVal);
          }
        });
        inp.addEventListener('keydown', function(e){
          if (e.key === 'Enter') inp.blur();
        });
        inp.addEventListener('click', function(e){ e.stopPropagation(); });
      });
    }

    var closeBtn = document.getElementById('v34-close-x');
    if (closeBtn) closeBtn.addEventListener('click', closePanel);

    requestAnimationFrame(function(){ overlay.classList.add('open'); });
  }

  function closePanel(){
    var ov = document.getElementById('v34-overlay');
    if (ov && ov.parentNode){ ov.parentNode.removeChild(ov); }
  }

  function jumpToTurn(idx){
    var elems = getTurnElems();
    if (idx < 0 || idx >= elems.length){ console.warn(TAG, 'jump idx out of range:', idx); return; }
    var el = elems[idx];
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.classList.add('v34-flash');
    setTimeout(function(){ el.classList.remove('v34-flash'); }, 1300);
    closePanel();
  }

  function injectTopbarButton(){
    if (document.getElementById('v34-topbar-btn')) return true;
    var saveBtn = document.getElementById('v30-topbar-btn');
    var settingsBtn = null;
    if (!saveBtn){
      var allBtns = document.querySelectorAll('button');
      for (var i = 0; i < allBtns.length; i++){
        if ((allBtns[i].textContent || '').indexOf('設定') >= 0){ settingsBtn = allBtns[i]; break; }
      }
    }
    var anchor = saveBtn || settingsBtn;
    if (!anchor) return false;
    ensureStyles();
    var btn = document.createElement('button');
    btn.id = 'v34-topbar-btn';
    btn.className = 'v30-topbar-btn';
    btn.textContent = '📑 シーン';
    btn.title = 'シーン/章ナビゲーション (全 turn へジャンプ)';
    btn.style.cssText = 'background:var(--s2,#17172a);color:var(--tx,#e0dcf0);' +
      'border:1px solid var(--border,rgba(139,118,240,.3));border-radius:6px;' +
      'padding:6px 10px;font-size:13px;cursor:pointer;margin-right:8px;font-family:inherit';
    btn.addEventListener('click', renderPanel);
    anchor.parentNode.insertBefore(btn, anchor);
    return true;
  }

  function escAttr(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function escHtml(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  function init(){
    if (injectTopbarButton()){
      window.__v292Dfix34Active = true;
      console.log(TAG, 'installed - scene/chapter navigation active');
      return;
    }
    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      if (injectTopbarButton()){
        clearInterval(iv);
        window.__v292Dfix34Active = true;
        console.log(TAG, 'installed (deferred ' + tries + ' tries)');
      } else if (tries > 80){
        clearInterval(iv);
        console.warn(TAG, 'install gave up');
      }
    }, 200);
  }

  setInterval(function(){
    if (window.__v292Dfix34Active && !document.getElementById('v34-topbar-btn')){
      if (injectTopbarButton()) console.log(TAG, 'topbar button reinjected');
    }
  }, 5000);

  window.__v292Dfix34 = {
    openPanel: renderPanel,
    closePanel: closePanel,
    jumpToTurn: jumpToTurn,
    loadTitles: loadTitles,
    setTitle: setTitle,
    autoTitle: autoTitle
  };

  init();
})();

/* v292Dfix35: 長期記憶 — turn 要約 + prompt 注入
 *
 * 目的 (Phase 2 narrative 深化の核):
 *   長セッションで context window を超えた古い turn を LLM が忘れる問題に対処。
 *   各 turn の narrative を 1 文程度に自動要約し、直近 N turn 分を
 *   prompt の system 末尾に「これまでの経緯」として注入する。
 *   ユーザーは UI で各要約を手動上書き可能 (より正確/簡潔にする等)。
 *
 * 設計:
 *   - 自動要約: narrative の先頭から「。」「！」「？」 まで or 80 char (lightweight, deterministic)
 *     → S.turns[i] には書かない (schema 不侵入)、別 localStorage に override のみ保存
 *   - 直近 N=8 turn を「【これまでの経緯】」block として system prompt 末尾に注入
 *   - Planner._extensions に push (fix24/25/26/28 と同じパターン)
 *   - UI: topbar 「🧠 メモリ」ボタン → panel で全 turn 要約一覧 + 編集可
 *   - 上書き保存: localStorage.chr6_turn_summaries_<slotId> = {turnIdx: customSummary}
 *
 * 設計原則:
 *   - __v292Dfix35Active フラグで二重 install 防止
 *   - Planner._extensions の二重 push 防止 (__v292Dfix35 marker)
 *   - 5 秒ごとの periodic re-install (extensions が replace されたケース)
 *   - schema 改変なし (S.turns は触らない)、localStorage に override 別管理
 *   - fix30 active slot 連動 (slot 切替で要約上書きも切替)
 */
(function v292Dfix35(){
  if (window.__v292Dfix35Active) return;
  var TAG = '[v292Dfix35]';
  var MEMORY_WINDOW = 8;
  function getActiveSlotId(){ try { if (window.__v292Dfix30 && typeof window.__v292Dfix30.getActive === 'function') return window.__v292Dfix30.getActive(); } catch(_){} return 'default'; }
  function overridesKey(){ return 'chr6_turn_summaries_' + getActiveSlotId(); }
  function loadOverrides(){ try { var v = localStorage.getItem(overridesKey()); return v ? JSON.parse(v) : {}; } catch(_){ return {}; } }
  function saveOverrides(o){ try { localStorage.setItem(overridesKey(), JSON.stringify(o)); } catch(_){} }
  function setOverride(idx, summary){ var o = loadOverrides(); if (summary && summary.trim()) o[idx] = String(summary).trim().slice(0, 200); else delete o[idx]; saveOverrides(o); }
  function autoSummary(turn){
    if (!turn) return '';
    var src = '';
    if (typeof turn.narrative === 'string') src = turn.narrative;
    else if (Array.isArray(turn.narrative)){
      for (var i = 0; i < turn.narrative.length; i++){
        var n = turn.narrative[i];
        if (typeof n === 'string') src += n + ' ';
        else if (n && typeof n === 'object' && typeof n.text === 'string') src += n.text + ' ';
        if (src.length > 200) break;
      }
    }
    src = String(src || '').trim();
    if (!src) return (turn.playerText || '').slice(0, 80);
    var m = src.match(/^([^。！？\n]{1,80}[。！？])/);
    if (m) return m[1].trim();
    return src.slice(0, 80) + '…';
  }
  function getSummary(turn, idx){ var ov = loadOverrides(); if (ov[idx]) return ov[idx]; return autoSummary(turn); }
  function buildMemoryContext(turns){
    if (!Array.isArray(turns) || !turns.length) return '';
    var start = Math.max(0, turns.length - MEMORY_WINDOW);
    var lines = ['【これまでの経緯 (直近 ' + (turns.length - start) + ' turn)】'];
    for (var i = start; i < turns.length; i++){
      var t = turns[i];
      var typeBadge = t.inputType || '?';
      var summary = getSummary(t, i);
      lines.push((i+1) + '. [' + typeBadge + '] ' + summary);
    }
    if (start > 0) lines.push('(さらに古い ' + start + ' turn は省略)');
    lines.push('');
    lines.push('上記の経緯を踏まえ、矛盾なく自然に続きを書くこと。キャラクターの関係性・心理・場所の連続性を保つ。');
    return lines.join('\n');
  }
  function sysExt(ctx){
    try {
      var st = (typeof S !== 'undefined' && S) ? S : (typeof window !== 'undefined' && window.S) ? window.S : null;
      if (!st || !Array.isArray(st.turns) || !st.turns.length) return ctx.sys;
      var memBlock = buildMemoryContext(st.turns);
      if (!memBlock) return ctx.sys;
      return ctx.sys + '\n\n' + memBlock;
    } catch(e){ console.warn(TAG, 'sysExt err:', e && e.message); return ctx.sys; }
  }
  function installPlannerExt(){
    if (typeof window.Planner === 'undefined' || !window.Planner) return false;
    window.Planner._extensions = window.Planner._extensions || [];
    if (window.Planner._extensions.__v292Dfix35) return true;
    window.Planner._extensions.push(sysExt);
    window.Planner._extensions.__v292Dfix35 = true;
    return true;
  }
  function ensureStyles(){
    if (document.getElementById('v292Dfix35-style')) return;
    var style = document.createElement('style');
    style.id = 'v292Dfix35-style';
    style.textContent = ['.v35-overlay{position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9998;display:flex;align-items:center;justify-content:center;font-family:"Hiragino Kaku Gothic ProN","Hiragino Sans","Yu Gothic UI",sans-serif}','.v35-modal{background:var(--s1,#111119);color:var(--tx,#e0dcf0);border:1px solid var(--border,rgba(139,118,240,.3));border-radius:8px;width:600px;max-width:96vw;max-height:88vh;display:flex;flex-direction:column;box-shadow:0 8px 32px rgba(0,0,0,.6)}','.v35-head{padding:14px 18px;border-bottom:1px solid var(--border,rgba(139,118,240,.2));display:flex;align-items:center;gap:10px}','.v35-head h2{margin:0;font-size:15px;color:var(--acc,#8b76f0);font-weight:600;flex:1}','.v35-close{background:none;border:none;color:var(--dim,#888);font-size:18px;cursor:pointer;padding:4px 8px;border-radius:4px}','.v35-close:hover{background:var(--s2,#17172a);color:var(--tx)}','.v35-body{flex:1;overflow-y:auto;padding:12px 18px}','.v35-intro{font-size:11px;color:var(--dim,#888);line-height:1.6;margin-bottom:12px;padding:8px 10px;background:var(--bg,#09090f);border-radius:4px;border-left:3px solid var(--acc,#8b76f0)}','.v35-item{border-bottom:1px solid var(--border,rgba(139,118,240,.1));padding:10px 0}','.v35-item:last-child{border-bottom:none}','.v35-item-head{display:flex;align-items:center;gap:6px;margin-bottom:6px;font-size:11px;color:var(--dim,#888)}','.v35-item-num{font-weight:600;color:var(--acc,#8b76f0);min-width:40px}','.v35-item-type{background:var(--s2,#17172a);padding:1px 6px;border-radius:3px;font-size:10px}','.v35-item-type.STORY{color:#c49040}','.v35-item-type.SAY{color:#5a8ef0}','.v35-item-type.DO{color:#6aaf78}','.v35-item-window{margin-left:auto;font-size:10px;color:var(--acc,#8b76f0);background:rgba(139,118,240,.15);padding:1px 6px;border-radius:3px}','.v35-summary{display:flex;gap:6px;align-items:center}','.v35-summary textarea{flex:1;background:var(--bg,#09090f);color:var(--tx,#e0dcf0);border:1px solid var(--border,rgba(139,118,240,.2));border-radius:4px;padding:6px 8px;font-size:13px;font-family:inherit;line-height:1.4;resize:vertical;min-height:36px}','.v35-summary textarea:focus{outline:none;border-color:var(--acc,#8b76f0)}','.v35-summary textarea.custom{border-color:var(--acc,#8b76f0);box-shadow:0 0 0 1px rgba(139,118,240,.3)}','.v35-reset{background:none;border:1px solid var(--border,rgba(139,118,240,.2));color:var(--dim,#888);padding:4px 8px;border-radius:4px;font-size:11px;cursor:pointer;font-family:inherit;white-space:nowrap}','.v35-reset:hover{color:var(--tx);border-color:var(--acc,#8b76f0)}','.v35-foot{padding:12px 18px;border-top:1px solid var(--border,rgba(139,118,240,.2));font-size:11px;color:var(--dim,#888)}'].join('\n');
    document.head.appendChild(style);
  }
  function renderPanel(){
    closePanel(); ensureStyles();
    var overlay = document.createElement('div'); overlay.className = 'v35-overlay'; overlay.id = 'v35-overlay';
    overlay.addEventListener('click', function(e){ if (e.target === overlay) closePanel(); });
    var modal = document.createElement('div'); modal.className = 'v35-modal';
    var st = (typeof S !== 'undefined' && S) ? S : null;
    var turns = (st && Array.isArray(st.turns)) ? st.turns : [];
    var overrides = loadOverrides();
    var windowStart = Math.max(0, turns.length - MEMORY_WINDOW);
    var html = ['<div class="v35-head"><h2>🧠 長期記憶 (要約)</h2><button class="v35-close" id="v35-close-x">×</button></div>'];
    html.push('<div class="v35-body">');
    html.push('<div class="v35-intro">');
    html.push('各 turn の自動要約を「これまでの経緯」として AI に毎回注入します。直近 <b>' + MEMORY_WINDOW + ' turn</b> 分が文脈として使われます。');
    html.push('要約は自由編集可能。空にすれば自動推測に戻ります。');
    html.push('</div>');
    if (!turns.length){ html.push('<div style="padding:20px;text-align:center;color:#888;">turn がまだありません</div>'); }
    else {
      turns.forEach(function(turn, idx){
        var inWindow = idx >= windowStart;
        var inputType = turn.inputType || '?';
        var hasCustom = !!overrides[idx];
        var displaySummary = hasCustom ? overrides[idx] : autoSummary(turn);
        html.push('<div class="v35-item"><div class="v35-item-head"><span class="v35-item-num">第' + (idx+1) + '章</span><span class="v35-item-type ' + escAttr(inputType) + '">' + escHtml(inputType) + '</span>');
        if (inWindow) html.push('<span class="v35-item-window">プロンプト注入中</span>');
        html.push('</div><div class="v35-summary"><textarea data-idx="' + idx + '" class="' + (hasCustom ? 'custom' : '') + '" placeholder="要約 (自動推測)" rows="2">' + escHtml(displaySummary) + '</textarea>');
        if (hasCustom) html.push('<button class="v35-reset" data-act="reset" data-idx="' + idx + '">自動に戻す</button>');
        html.push('</div></div>');
      });
    }
    html.push('</div><div class="v35-foot">💡 編集した内容はテキストエリアからフォーカスが外れたタイミングで自動保存されます</div>');
    modal.innerHTML = html.join('');
    overlay.appendChild(modal); document.body.appendChild(overlay);
    var closeBtn = document.getElementById('v35-close-x');
    if (closeBtn) closeBtn.addEventListener('click', closePanel);
    modal.addEventListener('click', function(e){
      var t = e.target;
      if (t && t.dataset && t.dataset.act === 'reset'){ setOverride(parseInt(t.dataset.idx, 10), ''); renderPanel(); }
    });
    Array.from(modal.querySelectorAll('textarea[data-idx]')).forEach(function(ta){
      ta.addEventListener('blur', function(){
        var idx = parseInt(ta.dataset.idx, 10);
        var val = ta.value.trim();
        var auto = autoSummary(turns[idx]);
        if (val && val !== auto) setOverride(idx, val);
        else setOverride(idx, '');
      });
    });
  }
  function closePanel(){ var ov = document.getElementById('v35-overlay'); if (ov && ov.parentNode) ov.parentNode.removeChild(ov); }
  function injectTopbarButton(){
    if (document.getElementById('v35-topbar-btn')) return true;
    var anchor = document.getElementById('v34-topbar-btn') || document.getElementById('v30-topbar-btn');
    if (!anchor){
      var allBtns = document.querySelectorAll('button');
      for (var i = 0; i < allBtns.length; i++){
        if ((allBtns[i].textContent || '').indexOf('設定') >= 0){ anchor = allBtns[i]; break; }
      }
    }
    if (!anchor) return false;
    var btn = document.createElement('button');
    btn.id = 'v35-topbar-btn'; btn.className = 'v30-topbar-btn';
    btn.textContent = '🧠 メモリ';
    btn.title = '長期記憶 (turn 要約) を確認・編集';
    btn.style.cssText = 'background:var(--s2,#17172a);color:var(--tx,#e0dcf0);border:1px solid var(--border,rgba(139,118,240,.3));border-radius:6px;padding:6px 10px;font-size:13px;cursor:pointer;margin-right:8px;font-family:inherit';
    btn.addEventListener('click', renderPanel);
    anchor.parentNode.insertBefore(btn, anchor);
    return true;
  }
  function escAttr(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function escHtml(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function init(){
    var pe = installPlannerExt(); var bi = injectTopbarButton();
    if (pe && bi){ window.__v292Dfix35Active = true; console.log(TAG, 'installed'); return; }
    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      if (installPlannerExt() && injectTopbarButton()){ clearInterval(iv); window.__v292Dfix35Active = true; console.log(TAG, 'installed (deferred ' + tries + ')'); }
      else if (tries > 80){ clearInterval(iv); console.warn(TAG, 'gave up'); }
    }, 200);
  }
  setInterval(function(){
    if (window.__v292Dfix35Active){
      if (!document.getElementById('v35-topbar-btn')){ if (injectTopbarButton()) console.log(TAG, 'btn reinjected'); }
      if (window.Planner && window.Planner._extensions && !window.Planner._extensions.__v292Dfix35){ if (installPlannerExt()) console.log(TAG, 'sysExt reinstalled'); }
    }
  }, 5000);
  window.__v292Dfix35 = { openPanel: renderPanel, closePanel: closePanel, autoSummary: autoSummary, getSummary: getSummary, buildMemoryContext: buildMemoryContext, loadOverrides: loadOverrides, setOverride: setOverride, MEMORY_WINDOW: MEMORY_WINDOW };
  init();
})();

/* v292Dfix36: 関係性マトリクス
 *
 * 目的 (Phase 2-B):
 *   キャラ間の関係性を構造化して持ち、prompt に注入することで
 *   narrative が「Fiona ⇄ Sakura は守る/守られる関係」「Miria は無口だが信頼厚い」等の
 *   relational continuity を維持できるようにする。fix35 の経緯記憶と相補。
 *
 * 設計:
 *   - schema: localStorage.chr6_relations_<slotId> = { "from||to": { trust, intimacy, label, notes } }
 *     方向性あり (asymmetric)、trust/intimacy は 0-10 整数、label 短い形容、notes 補足
 *   - UI: topbar 「💞 関係」ボタン → matrix grid modal、セルクリックで個別編集
 *   - prompt 注入: Planner._extensions push、ctx.sys 末尾に「【キャラクター関係性】」block
 *
 * 設計原則:
 *   - __v292Dfix36Active フラグで二重 install 防止
 *   - S.cast schema 不侵入 (localStorage 外部保存)
 *   - fix30 active slot 連動
 */
(function v292Dfix36(){
  if (window.__v292Dfix36Active) return;
  var TAG = '[v292Dfix36]';
  function getActiveSlotId(){ try { if (window.__v292Dfix30 && typeof window.__v292Dfix30.getActive === 'function') return window.__v292Dfix30.getActive(); } catch(_){} return 'default'; }
  function relKey(){ return 'chr6_relations_' + getActiveSlotId(); }
  function loadRelations(){ try { var v = localStorage.getItem(relKey()); return v ? JSON.parse(v) : {}; } catch(_){ return {}; } }
  function saveRelations(r){ try { localStorage.setItem(relKey(), JSON.stringify(r)); } catch(_){} }
  function pairKey(from, to){ return from + '||' + to; }
  function getRelation(from, to){ var r = loadRelations(); return r[pairKey(from, to)] || null; }
  function clamp(v, lo, hi){ return Math.max(lo, Math.min(hi, v)); }
  function setRelation(from, to, data){
    var r = loadRelations(); var k = pairKey(from, to);
    if (data && (data.label || data.trust != null || data.intimacy != null || data.notes)){
      r[k] = { trust: clamp(parseInt(data.trust, 10) || 0, 0, 10), intimacy: clamp(parseInt(data.intimacy, 10) || 0, 0, 10), label: (data.label || '').slice(0, 40), notes: (data.notes || '').slice(0, 200) };
    } else { delete r[k]; }
    saveRelations(r);
  }
  function castNames(){
    try { var st = (typeof S !== 'undefined' && S) ? S : null; if (!st || !st.cast) return [];
      var out = []; if (st.cast.hero && st.cast.hero.name) out.push(String(st.cast.hero.name).trim());
      if (Array.isArray(st.cast.npcs)){ st.cast.npcs.forEach(function(n){ if (n && n.name) out.push(String(n.name).trim()); }); }
      return out.filter(function(n){ return !!n; });
    } catch(_){ return []; }
  }
  function buildRelationsContext(){
    var rels = loadRelations(); var names = castNames(); if (!names.length) return '';
    var entries = [];
    for (var i = 0; i < names.length; i++){
      for (var j = 0; j < names.length; j++){
        if (i === j) continue;
        var r = rels[pairKey(names[i], names[j])];
        if (r && (r.label || r.trust || r.intimacy || r.notes)){
          var parts = []; if (r.label) parts.push(r.label);
          var meta = []; if (r.trust) meta.push('信頼 ' + r.trust + '/10'); if (r.intimacy) meta.push('親密 ' + r.intimacy + '/10');
          if (meta.length) parts.push('(' + meta.join(', ') + ')');
          if (r.notes) parts.push('— ' + r.notes);
          entries.push('- ' + names[i] + ' → ' + names[j] + ': ' + parts.join(' '));
        }
      }
    }
    if (!entries.length) return '';
    var lines = ['【キャラクター関係性 (現在)】'].concat(entries);
    lines.push(''); lines.push('上記の関係性を踏まえて、各キャラの言動・心理がそれぞれの相手に対して一貫するように描くこと。');
    return lines.join('\n');
  }
  function sysExt(ctx){ try { var block = buildRelationsContext(); if (!block) return ctx.sys; return ctx.sys + '\n\n' + block; } catch(e){ return ctx.sys; } }
  function installPlannerExt(){
    if (typeof window.Planner === 'undefined' || !window.Planner) return false;
    window.Planner._extensions = window.Planner._extensions || [];
    if (window.Planner._extensions.__v292Dfix36) return true;
    window.Planner._extensions.push(sysExt); window.Planner._extensions.__v292Dfix36 = true;
    return true;
  }
  function ensureStyles(){
    if (document.getElementById('v292Dfix36-style')) return;
    var style = document.createElement('style'); style.id = 'v292Dfix36-style';
    style.textContent = ['.v36-overlay{position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9998;display:flex;align-items:center;justify-content:center;font-family:"Hiragino Kaku Gothic ProN","Hiragino Sans","Yu Gothic UI",sans-serif}','.v36-modal{background:var(--s1,#111119);color:var(--tx,#e0dcf0);border:1px solid var(--border,rgba(139,118,240,.3));border-radius:8px;width:720px;max-width:96vw;max-height:88vh;display:flex;flex-direction:column;box-shadow:0 8px 32px rgba(0,0,0,.6)}','.v36-head{padding:14px 18px;border-bottom:1px solid var(--border,rgba(139,118,240,.2));display:flex;align-items:center;gap:10px}','.v36-head h2{margin:0;font-size:15px;color:var(--acc,#8b76f0);font-weight:600;flex:1}','.v36-close{background:none;border:none;color:var(--dim,#888);font-size:18px;cursor:pointer;padding:4px 8px;border-radius:4px}','.v36-close:hover{background:var(--s2,#17172a);color:var(--tx)}','.v36-body{flex:1;overflow:auto;padding:14px 18px}','.v36-intro{font-size:11px;color:var(--dim,#888);line-height:1.6;margin-bottom:14px;padding:8px 10px;background:var(--bg,#09090f);border-radius:4px;border-left:3px solid var(--acc,#8b76f0)}','.v36-matrix{width:100%;border-collapse:collapse;font-size:12px}','.v36-matrix th{padding:6px 8px;border:1px solid var(--border,rgba(139,118,240,.2));background:var(--bg,#09090f);color:var(--dim,#888);font-weight:600;text-align:left;white-space:nowrap}','.v36-matrix th.corner{background:transparent;border:none}','.v36-matrix th.rowhead{font-weight:600;color:var(--tx);background:var(--bg,#09090f);min-width:90px}','.v36-matrix td{padding:0;border:1px solid var(--border,rgba(139,118,240,.15));vertical-align:top;width:140px}','.v36-cell{display:block;padding:8px;cursor:pointer;height:100%;min-height:60px;background:var(--bg,#09090f);transition:background .15s;color:var(--tx,#e0dcf0)}','.v36-cell:hover{background:var(--s2,#17172a)}','.v36-cell.empty{color:var(--dim,#888);font-style:italic;font-size:11px}','.v36-cell.diag{background:#0a0a13;color:#555;cursor:default;text-align:center;font-size:18px}','.v36-cell-label{font-weight:600;font-size:12px;line-height:1.3;margin-bottom:4px;word-break:break-word}','.v36-cell-bar{display:flex;gap:4px;font-size:10px;color:var(--dim,#888)}','.v36-cell-bar span{padding:1px 5px;background:var(--s2,#17172a);border-radius:3px;white-space:nowrap}','.v36-cell-bar span.t{color:#c49040}','.v36-cell-bar span.i{color:#5a8ef0}','.v36-edit-overlay{position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:10000;display:flex;align-items:center;justify-content:center;font-family:inherit}','.v36-edit-modal{background:var(--s1,#111119);color:var(--tx,#e0dcf0);border:1px solid var(--acc,#8b76f0);border-radius:8px;padding:18px;width:420px;max-width:92vw;box-shadow:0 8px 32px rgba(0,0,0,.7)}','.v36-edit-modal h3{margin:0 0 12px;font-size:14px;color:var(--acc,#8b76f0);font-weight:600}','.v36-edit-row{margin-bottom:10px;font-size:12px}','.v36-edit-row label{display:block;color:var(--dim,#888);font-size:11px;margin-bottom:4px}','.v36-edit-row input[type="text"], .v36-edit-row textarea{width:100%;background:var(--bg,#09090f);color:var(--tx);border:1px solid var(--border,rgba(139,118,240,.2));border-radius:4px;padding:6px 8px;font-size:13px;font-family:inherit;box-sizing:border-box}','.v36-edit-row input[type="text"]:focus, .v36-edit-row textarea:focus{outline:none;border-color:var(--acc,#8b76f0)}','.v36-edit-row textarea{resize:vertical;min-height:60px}','.v36-edit-row .num-row{display:flex;gap:14px;align-items:center}','.v36-edit-row input[type="range"]{width:100%;accent-color:var(--acc,#8b76f0)}','.v36-edit-row .num-val{color:var(--acc,#8b76f0);font-weight:600;text-align:right;font-size:13px}','.v36-edit-actions{display:flex;gap:8px;justify-content:flex-end;margin-top:14px}','.v36-btn{background:var(--s2,#17172a);color:var(--tx);border:1px solid var(--border,rgba(139,118,240,.2));border-radius:4px;padding:6px 14px;font-size:12px;cursor:pointer;font-family:inherit}','.v36-btn:hover{background:var(--acc,#8b76f0);color:#fff;border-color:var(--acc)}','.v36-btn-primary{background:var(--acc,#8b76f0);color:#fff;border-color:var(--acc)}','.v36-btn-danger{color:#e06060;border-color:rgba(224,96,96,.3)}','.v36-btn-danger:hover{background:#e06060;color:#fff;border-color:#e06060}'].join('\n');
    document.head.appendChild(style);
  }
  function escAttr(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function escHtml(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function renderMatrix(){
    closeMatrix(); ensureStyles();
    var names = castNames(); var rels = loadRelations();
    var overlay = document.createElement('div'); overlay.className = 'v36-overlay'; overlay.id = 'v36-overlay';
    overlay.addEventListener('click', function(e){ if (e.target === overlay) closeMatrix(); });
    var modal = document.createElement('div'); modal.className = 'v36-modal';
    var html = ['<div class="v36-head"><h2>💞 関係性マトリクス</h2><button class="v36-close" id="v36-close-x">×</button></div>'];
    html.push('<div class="v36-body"><div class="v36-intro">行のキャラ <b>→</b> 列のキャラ への関係性。セルクリックで編集。label・信頼 0-10・親密 0-10・notes が AI に毎ターン注入されます。</div>');
    if (!names.length){ html.push('<div style="padding:20px;text-align:center;color:#888;">キャラ未設定</div>'); }
    else {
      html.push('<table class="v36-matrix"><tr><th class="corner"></th>');
      names.forEach(function(c){ html.push('<th>' + escHtml(c) + '</th>'); });
      html.push('</tr>');
      names.forEach(function(from){
        html.push('<tr><th class="rowhead">' + escHtml(from) + '</th>');
        names.forEach(function(to){
          if (from === to){ html.push('<td><div class="v36-cell diag">—</div></td>'); return; }
          var r = rels[pairKey(from, to)];
          if (r && (r.label || r.trust || r.intimacy || r.notes)){
            html.push('<td><div class="v36-cell" data-from="' + escAttr(from) + '" data-to="' + escAttr(to) + '">');
            if (r.label) html.push('<div class="v36-cell-label">' + escHtml(r.label) + '</div>');
            html.push('<div class="v36-cell-bar">');
            if (r.trust) html.push('<span class="t">信 ' + r.trust + '</span>');
            if (r.intimacy) html.push('<span class="i">親 ' + r.intimacy + '</span>');
            html.push('</div></div></td>');
          } else {
            html.push('<td><div class="v36-cell empty" data-from="' + escAttr(from) + '" data-to="' + escAttr(to) + '">+ 編集</div></td>');
          }
        });
        html.push('</tr>');
      });
      html.push('</table>');
    }
    html.push('</div>');
    modal.innerHTML = html.join(''); overlay.appendChild(modal); document.body.appendChild(overlay);
    document.getElementById('v36-close-x').addEventListener('click', closeMatrix);
    modal.addEventListener('click', function(e){
      var cell = e.target.closest('.v36-cell:not(.diag)');
      if (cell){ renderEdit(cell.dataset.from, cell.dataset.to); }
    });
  }
  function closeMatrix(){ var ov = document.getElementById('v36-overlay'); if (ov && ov.parentNode) ov.parentNode.removeChild(ov); }
  function renderEdit(from, to){
    closeEdit(); ensureStyles();
    var r = getRelation(from, to) || { trust: 0, intimacy: 0, label: '', notes: '' };
    var overlay = document.createElement('div'); overlay.className = 'v36-edit-overlay'; overlay.id = 'v36-edit-overlay';
    overlay.addEventListener('click', function(e){ if (e.target === overlay) closeEdit(); });
    var modal = document.createElement('div'); modal.className = 'v36-edit-modal';
    modal.innerHTML = '<h3>' + escHtml(from) + ' → ' + escHtml(to) + ' の関係性</h3>' +
      '<div class="v36-edit-row"><label>label (短い形容、40字まで)</label><input type="text" id="v36-label" maxlength="40" value="' + escAttr(r.label) + '" placeholder="例: 守りたい妹分 / 警戒する敵 / 旧知の友"></div>' +
      '<div class="v36-edit-row"><label>信頼 <span class="num-val" id="v36-trust-val">' + r.trust + '</span> / 10</label><input type="range" id="v36-trust" min="0" max="10" value="' + r.trust + '"></div>' +
      '<div class="v36-edit-row"><label>親密 <span class="num-val" id="v36-intimacy-val">' + r.intimacy + '</span> / 10</label><input type="range" id="v36-intimacy" min="0" max="10" value="' + r.intimacy + '"></div>' +
      '<div class="v36-edit-row"><label>notes (補足、200字まで)</label><textarea id="v36-notes" maxlength="200" placeholder="共有した過去 / 秘密 / きっかけ等">' + escHtml(r.notes) + '</textarea></div>' +
      '<div class="v36-edit-actions"><button class="v36-btn v36-btn-danger" id="v36-edit-clear">クリア</button><button class="v36-btn" id="v36-edit-cancel">キャンセル</button><button class="v36-btn v36-btn-primary" id="v36-edit-save">保存</button></div>';
    overlay.appendChild(modal); document.body.appendChild(overlay);
    var trustEl = document.getElementById('v36-trust'), trustVal = document.getElementById('v36-trust-val');
    var intimacyEl = document.getElementById('v36-intimacy'), intimacyVal = document.getElementById('v36-intimacy-val');
    trustEl.addEventListener('input', function(){ trustVal.textContent = trustEl.value; });
    intimacyEl.addEventListener('input', function(){ intimacyVal.textContent = intimacyEl.value; });
    document.getElementById('v36-edit-cancel').addEventListener('click', closeEdit);
    document.getElementById('v36-edit-clear').addEventListener('click', function(){
      if (!confirm(from + ' → ' + to + ' の関係性をクリア?')) return;
      setRelation(from, to, null); closeEdit(); renderMatrix();
    });
    document.getElementById('v36-edit-save').addEventListener('click', function(){
      setRelation(from, to, { label: document.getElementById('v36-label').value, trust: trustEl.value, intimacy: intimacyEl.value, notes: document.getElementById('v36-notes').value });
      closeEdit(); renderMatrix();
    });
  }
  function closeEdit(){ var ov = document.getElementById('v36-edit-overlay'); if (ov && ov.parentNode) ov.parentNode.removeChild(ov); }
  function injectTopbarButton(){
    if (document.getElementById('v36-topbar-btn')) return true;
    var anchor = document.getElementById('v35-topbar-btn') || document.getElementById('v34-topbar-btn') || document.getElementById('v30-topbar-btn');
    if (!anchor){
      var allBtns = document.querySelectorAll('button');
      for (var i = 0; i < allBtns.length; i++){
        if ((allBtns[i].textContent || '').indexOf('設定') >= 0){ anchor = allBtns[i]; break; }
      }
    }
    if (!anchor) return false;
    var btn = document.createElement('button');
    btn.id = 'v36-topbar-btn'; btn.className = 'v30-topbar-btn';
    btn.textContent = '💞 関係'; btn.title = 'キャラクター関係性マトリクス';
    btn.style.cssText = 'background:var(--s2,#17172a);color:var(--tx,#e0dcf0);border:1px solid var(--border,rgba(139,118,240,.3));border-radius:6px;padding:6px 10px;font-size:13px;cursor:pointer;margin-right:8px;font-family:inherit';
    btn.addEventListener('click', renderMatrix);
    anchor.parentNode.insertBefore(btn, anchor);
    return true;
  }
  function init(){
    if (installPlannerExt() && injectTopbarButton()){ window.__v292Dfix36Active = true; console.log(TAG, 'installed'); return; }
    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      if (installPlannerExt() && injectTopbarButton()){ clearInterval(iv); window.__v292Dfix36Active = true; console.log(TAG, 'installed (deferred ' + tries + ')'); }
      else if (tries > 80){ clearInterval(iv); console.warn(TAG, 'gave up'); }
    }, 200);
  }
  setInterval(function(){
    if (window.__v292Dfix36Active){
      if (!document.getElementById('v36-topbar-btn')){ if (injectTopbarButton()) console.log(TAG, 'btn reinjected'); }
      if (window.Planner && window.Planner._extensions && !window.Planner._extensions.__v292Dfix36){ if (installPlannerExt()) console.log(TAG, 'sysExt reinstalled'); }
    }
  }, 5000);
  window.__v292Dfix36 = { openMatrix: renderMatrix, closeMatrix: closeMatrix, openEdit: renderEdit, loadRelations: loadRelations, getRelation: getRelation, setRelation: setRelation, buildRelationsContext: buildRelationsContext };
  init();
})();

/* v292Dfix37: シーン境界 + 過去シーン圧縮
 *
 * 目的 (Phase 2-C):
 *   長セッションで turn 数が増えると、fix35 の「直近 N turn」だけでは古い文脈が失われる。
 *   fix37 では turn を「シーン」単位にグループ化し、過去シーンを 1-2 行要約として
 *   prompt に注入することで、長期 continuity を維持する。
 *
 * 設計:
 *   - シーン境界: localStorage.chr6_scene_breaks_<slotId> = [turnIdx, ...] (新シーン開始 turn)
 *   - シーン要約: localStorage.chr6_scene_summaries_<slotId> = {sceneIdx: "..."}
 *   - buildScenes(turns): 境界をもとに scenes = [{idx, startTurn, endTurn, summary}] を構築
 *   - prompt 注入: 「【過去シーン要約】」block を ctx.sys 末尾に追加 (現在シーンは除く)
 *     fix35 の「これまでの経緯 (直近 N turn)」と coexist — fix35 = 詳細 / fix37 = 高レベル
 *   - UI: topbar 「🎬 シーン管理」ボタン → modal (シーン list + 境界 toggle)
 *
 * 設計原則:
 *   - __v292Dfix37Active フラグで二重 install 防止
 *   - S.turns schema 不侵入 (境界 + 要約 とも localStorage 外部保存)
 *   - fix30 active slot 連動 / fix34 fix35 と非競合
 */
(function v292Dfix37(){
  if (window.__v292Dfix37Active) return;
  var TAG = '[v292Dfix37]';
  function getActiveSlotId(){ try { if (window.__v292Dfix30 && typeof window.__v292Dfix30.getActive === 'function') return window.__v292Dfix30.getActive(); } catch(_){} return 'default'; }
  function breaksKey(){ return 'chr6_scene_breaks_' + getActiveSlotId(); }
  function summariesKey(){ return 'chr6_scene_summaries_' + getActiveSlotId(); }
  function loadBreaks(){ try { var v = localStorage.getItem(breaksKey()); var arr = v ? JSON.parse(v) : []; return Array.isArray(arr) ? arr.sort(function(a,b){ return a-b; }) : []; } catch(_){ return []; } }
  function saveBreaks(arr){ try { localStorage.setItem(breaksKey(), JSON.stringify((arr || []).sort(function(a,b){ return a-b; }))); } catch(_){} }
  function toggleBreak(turnIdx){ var arr = loadBreaks(); var pos = arr.indexOf(turnIdx); if (pos >= 0) arr.splice(pos, 1); else arr.push(turnIdx); saveBreaks(arr); }
  function loadSummaries(){ try { var v = localStorage.getItem(summariesKey()); return v ? JSON.parse(v) : {}; } catch(_){ return {}; } }
  function saveSummaries(o){ try { localStorage.setItem(summariesKey(), JSON.stringify(o)); } catch(_){} }
  function setSummary(sceneIdx, summary){ var o = loadSummaries(); if (summary && summary.trim()) o[sceneIdx] = String(summary).trim().slice(0, 200); else delete o[sceneIdx]; saveSummaries(o); }
  function autoSceneSummary(scene, turns){
    if (window.__v292Dfix35 && typeof window.__v292Dfix35.autoSummary === 'function'){
      var firstTurn = turns[scene.startTurn]; if (firstTurn) return window.__v292Dfix35.autoSummary(firstTurn);
    }
    var t = turns[scene.startTurn]; if (!t) return '';
    var src = (typeof t.narrative === 'string') ? t.narrative : (t.playerText || '');
    return String(src).slice(0, 60) + '…';
  }
  function buildScenes(turns){
    if (!Array.isArray(turns) || !turns.length) return [];
    var rawBreaks = loadBreaks();
    var breaks = [0].concat(rawBreaks.filter(function(i){ return i > 0 && i < turns.length; }));
    breaks = Array.from(new Set(breaks)).sort(function(a,b){ return a-b; });
    var summaries = loadSummaries();
    var scenes = [];
    for (var i = 0; i < breaks.length; i++){
      var startTurn = breaks[i];
      var endTurn = (i + 1 < breaks.length) ? (breaks[i+1] - 1) : (turns.length - 1);
      var scene = { idx: i, startTurn: startTurn, endTurn: endTurn, customSummary: summaries[i] || '' };
      scene.summary = scene.customSummary || autoSceneSummary(scene, turns);
      scenes.push(scene);
    }
    return scenes;
  }
  function buildPastScenesContext(){
    var st = (typeof S !== 'undefined' && S) ? S : null;
    if (!st || !Array.isArray(st.turns) || !st.turns.length) return '';
    var scenes = buildScenes(st.turns);
    if (scenes.length <= 1) return '';
    var pastScenes = scenes.slice(0, -1);
    var lines = ['【過去シーン要約 (高レベル)】'];
    pastScenes.forEach(function(s){
      var rangeNote = '(turn ' + (s.startTurn+1) + (s.endTurn !== s.startTurn ? '-' + (s.endTurn+1) : '') + ')';
      lines.push('- 第' + (s.idx+1) + 'シーン ' + rangeNote + ': ' + s.summary);
    });
    var current = scenes[scenes.length - 1];
    lines.push(''); lines.push('現在のシーン: 第' + (current.idx+1) + 'シーン (turn ' + (current.startTurn+1) + ' から) — 詳細は別途「これまでの経緯」を参照。');
    lines.push('過去シーンとの一貫性を保ち、過去の出来事を踏まえて現在を描くこと。');
    return lines.join('\n');
  }
  function sysExt(ctx){ try { var block = buildPastScenesContext(); if (!block) return ctx.sys; return ctx.sys + '\n\n' + block; } catch(e){ return ctx.sys; } }
  function installPlannerExt(){
    if (typeof window.Planner === 'undefined' || !window.Planner) return false;
    window.Planner._extensions = window.Planner._extensions || [];
    if (window.Planner._extensions.__v292Dfix37) return true;
    window.Planner._extensions.push(sysExt); window.Planner._extensions.__v292Dfix37 = true;
    return true;
  }
  function ensureStyles(){
    if (document.getElementById('v292Dfix37-style')) return;
    var style = document.createElement('style'); style.id = 'v292Dfix37-style';
    style.textContent = ['.v37-overlay{position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9998;display:flex;align-items:center;justify-content:center;font-family:"Hiragino Kaku Gothic ProN","Hiragino Sans","Yu Gothic UI",sans-serif}','.v37-modal{background:var(--s1,#111119);color:var(--tx,#e0dcf0);border:1px solid var(--border,rgba(139,118,240,.3));border-radius:8px;width:660px;max-width:96vw;max-height:88vh;display:flex;flex-direction:column;box-shadow:0 8px 32px rgba(0,0,0,.6)}','.v37-head{padding:14px 18px;border-bottom:1px solid var(--border,rgba(139,118,240,.2));display:flex;align-items:center;gap:10px}','.v37-head h2{margin:0;font-size:15px;color:var(--acc,#8b76f0);font-weight:600;flex:1}','.v37-close{background:none;border:none;color:var(--dim,#888);font-size:18px;cursor:pointer;padding:4px 8px;border-radius:4px}','.v37-close:hover{background:var(--s2,#17172a);color:var(--tx)}','.v37-body{flex:1;overflow:auto;padding:14px 18px}','.v37-intro{font-size:11px;color:var(--dim,#888);line-height:1.6;margin-bottom:14px;padding:8px 10px;background:var(--bg,#09090f);border-radius:4px;border-left:3px solid var(--acc,#8b76f0)}','.v37-section-title{font-size:11px;color:var(--dim,#888);text-transform:uppercase;letter-spacing:.5px;font-weight:600;margin:14px 0 8px;padding-bottom:4px;border-bottom:1px solid var(--border,rgba(139,118,240,.15))}','.v37-scene{border:1px solid var(--border,rgba(139,118,240,.15));border-radius:6px;padding:10px 12px;margin-bottom:8px;background:var(--bg,#09090f)}','.v37-scene.current{border-color:var(--acc,#8b76f0);background:var(--s2,#17172a)}','.v37-scene-head{display:flex;align-items:center;gap:8px;margin-bottom:6px}','.v37-scene-num{font-weight:600;color:var(--acc,#8b76f0);font-size:13px}','.v37-scene-range{font-size:11px;color:var(--dim,#888)}','.v37-scene-badge{margin-left:auto;font-size:10px;background:var(--acc,#8b76f0);color:#fff;padding:1px 6px;border-radius:3px;font-weight:600}','.v37-scene-summary{margin-top:6px}','.v37-scene-summary textarea{width:100%;background:var(--bg,#09090f);color:var(--tx,#e0dcf0);border:1px solid var(--border,rgba(139,118,240,.2));border-radius:4px;padding:6px 8px;font-size:12px;font-family:inherit;line-height:1.4;resize:vertical;min-height:34px;box-sizing:border-box}','.v37-scene-summary textarea:focus{outline:none;border-color:var(--acc,#8b76f0)}','.v37-scene-summary textarea.custom{border-color:var(--acc,#8b76f0)}','.v37-breaks{margin-top:10px}','.v37-turn-row{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:4px;font-size:12px;border-bottom:1px solid var(--border,rgba(139,118,240,.1))}','.v37-turn-row:hover{background:var(--s2,#17172a)}','.v37-turn-num{font-weight:600;color:var(--dim,#888);min-width:50px}','.v37-turn-preview{flex:1;color:var(--tx,#e0dcf0);opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:11px}','.v37-toggle-btn{background:var(--s2,#17172a);color:var(--dim,#888);border:1px solid var(--border,rgba(139,118,240,.2));border-radius:4px;padding:3px 8px;font-size:11px;cursor:pointer;font-family:inherit;white-space:nowrap}','.v37-toggle-btn.on{background:var(--acc,#8b76f0);color:#fff;border-color:var(--acc,#8b76f0)}','.v37-toggle-btn:hover{border-color:var(--acc,#8b76f0)}'].join('\n');
    document.head.appendChild(style);
  }
  function escAttr(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function escHtml(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function renderManager(){
    closeManager(); ensureStyles();
    var st = (typeof S !== 'undefined' && S) ? S : null;
    var turns = (st && Array.isArray(st.turns)) ? st.turns : [];
    var scenes = buildScenes(turns); var breaks = loadBreaks();
    var overlay = document.createElement('div'); overlay.className = 'v37-overlay'; overlay.id = 'v37-overlay';
    overlay.addEventListener('click', function(e){ if (e.target === overlay) closeManager(); });
    var modal = document.createElement('div'); modal.className = 'v37-modal';
    var html = ['<div class="v37-head"><h2>🎬 シーン管理</h2><button class="v37-close" id="v37-close-x">×</button></div>'];
    html.push('<div class="v37-body"><div class="v37-intro">長い物語を <b>シーン</b> 単位で区切ります。<b>過去シーン</b>は要約として AI に注入され、<b>現在シーン</b>は fix35 の詳細経緯として注入されます。要約は手動編集可能 (空にすれば自動推測)。</div>');
    html.push('<div class="v37-section-title">シーン一覧 (' + scenes.length + ' 個)</div>');
    if (!scenes.length){ html.push('<div style="padding:14px;color:#888;text-align:center;font-size:12px;">turn なし</div>'); }
    else {
      scenes.forEach(function(s, sceneIdx){
        var isCurrent = (sceneIdx === scenes.length - 1);
        var hasCustom = !!s.customSummary;
        var displaySummary = hasCustom ? s.customSummary : s.summary;
        var rangeNote = 'turn ' + (s.startTurn+1) + (s.endTurn !== s.startTurn ? '〜' + (s.endTurn+1) : '');
        html.push('<div class="v37-scene' + (isCurrent ? ' current' : '') + '" data-scene="' + sceneIdx + '"><div class="v37-scene-head"><span class="v37-scene-num">第' + (sceneIdx+1) + 'シーン</span><span class="v37-scene-range">' + rangeNote + '</span>');
        if (isCurrent) html.push('<span class="v37-scene-badge">現在</span>');
        html.push('</div><div class="v37-scene-summary"><textarea data-scene="' + sceneIdx + '" class="' + (hasCustom ? 'custom' : '') + '" rows="2" placeholder="要約 (自動推測)">' + escHtml(displaySummary) + '</textarea></div></div>');
      });
    }
    if (turns.length > 1){
      html.push('<div class="v37-section-title">シーン境界の設定</div><div class="v37-breaks">');
      turns.forEach(function(t, idx){
        if (idx === 0) return;
        var isBreak = breaks.indexOf(idx) >= 0;
        var preview = '';
        if (typeof t.narrative === 'string') preview = t.narrative.slice(0, 60);
        else if (Array.isArray(t.narrative)){
          for (var i = 0; i < t.narrative.length; i++){
            var n = t.narrative[i];
            if (typeof n === 'string'){ preview = n.slice(0, 60); break; }
            if (n && typeof n === 'object' && typeof n.text === 'string'){ preview = n.text.slice(0, 60); break; }
          }
        }
        if (!preview) preview = (t.playerText || '').slice(0, 60);
        html.push('<div class="v37-turn-row"><span class="v37-turn-num">turn ' + (idx+1) + '</span><span class="v37-turn-preview">' + escHtml(preview) + '</span><button class="v37-toggle-btn ' + (isBreak ? 'on' : '') + '" data-act="toggle-break" data-idx="' + idx + '">' + (isBreak ? '✓ 区切り中' : 'シーン区切り') + '</button></div>');
      });
      html.push('</div>');
    }
    html.push('</div>');
    modal.innerHTML = html.join(''); overlay.appendChild(modal); document.body.appendChild(overlay);
    document.getElementById('v37-close-x').addEventListener('click', closeManager);
    modal.addEventListener('click', function(e){
      var t = e.target;
      if (t && t.dataset && t.dataset.act === 'toggle-break'){ toggleBreak(parseInt(t.dataset.idx, 10)); renderManager(); }
    });
    Array.from(modal.querySelectorAll('textarea[data-scene]')).forEach(function(ta){
      ta.addEventListener('blur', function(){
        var sceneIdx = parseInt(ta.dataset.scene, 10);
        var val = ta.value.trim();
        var auto = autoSceneSummary({ startTurn: scenes[sceneIdx].startTurn }, turns);
        if (val && val !== auto) setSummary(sceneIdx, val);
        else setSummary(sceneIdx, '');
      });
    });
  }
  function closeManager(){ var ov = document.getElementById('v37-overlay'); if (ov && ov.parentNode) ov.parentNode.removeChild(ov); }
  function injectTopbarButton(){
    if (document.getElementById('v37-topbar-btn')) return true;
    var anchor = document.getElementById('v36-topbar-btn') || document.getElementById('v35-topbar-btn') || document.getElementById('v34-topbar-btn') || document.getElementById('v30-topbar-btn');
    if (!anchor){
      var allBtns = document.querySelectorAll('button');
      for (var i = 0; i < allBtns.length; i++){
        if ((allBtns[i].textContent || '').indexOf('設定') >= 0){ anchor = allBtns[i]; break; }
      }
    }
    if (!anchor) return false;
    var btn = document.createElement('button');
    btn.id = 'v37-topbar-btn'; btn.className = 'v30-topbar-btn';
    btn.textContent = '🎬 シーン管理'; btn.title = 'シーン境界 + 過去シーン要約';
    btn.style.cssText = 'background:var(--s2,#17172a);color:var(--tx,#e0dcf0);border:1px solid var(--border,rgba(139,118,240,.3));border-radius:6px;padding:6px 10px;font-size:13px;cursor:pointer;margin-right:8px;font-family:inherit';
    btn.addEventListener('click', renderManager);
    anchor.parentNode.insertBefore(btn, anchor);
    return true;
  }
  function init(){
    if (installPlannerExt() && injectTopbarButton()){ window.__v292Dfix37Active = true; console.log(TAG, 'installed'); return; }
    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      if (installPlannerExt() && injectTopbarButton()){ clearInterval(iv); window.__v292Dfix37Active = true; console.log(TAG, 'installed (deferred ' + tries + ')'); }
      else if (tries > 80){ clearInterval(iv); console.warn(TAG, 'gave up'); }
    }, 200);
  }
  setInterval(function(){
    if (window.__v292Dfix37Active){
      if (!document.getElementById('v37-topbar-btn')){ if (injectTopbarButton()) console.log(TAG, 'btn reinjected'); }
      if (window.Planner && window.Planner._extensions && !window.Planner._extensions.__v292Dfix37){ if (installPlannerExt()) console.log(TAG, 'sysExt reinstalled'); }
    }
  }, 5000);
  window.__v292Dfix37 = { openManager: renderManager, closeManager: closeManager, buildScenes: buildScenes, buildPastScenesContext: buildPastScenesContext, loadBreaks: loadBreaks, saveBreaks: saveBreaks, toggleBreak: toggleBreak, loadSummaries: loadSummaries, setSummary: setSummary };
  init();
})();

/* v292Dfix38: キャラクター状態 (emotional/physical soft stat) + prompt 注入
 *
 * 目的 (Phase 3-A):
 *   各キャラに soft な状態軸を持たせ、narrative に滲ませる。
 *   D&D 的な HP/MP ではなく narrative-friendly な軸:
 *     体力 (stamina), 怪我 (injury), 集中 (focus), 動揺 (agitation), 気力 (resolve), 気分 (mood)
 *   行動を gate せず、AI が「状態に応じた表現の選択」をするためのヒントとして prompt 注入。
 *
 * 設計:
 *   - schema: localStorage.chr6_char_states_<slotId> = { name: { stamina, injury, focus, agitation, resolve, mood, notes } }
 *   - prompt 注入: Planner._extensions で「【現在のキャラクター状態】」block を ctx.sys 末尾に push
 *   - UI: topbar 「💪 状態」ボタン → modal で全キャラ状態 (slider + notes) 編集
 *   - fix30 active slot 連動 / fix35-37 と coexist
 *
 * 設計原則:
 *   - __v292Dfix38Active フラグで二重 install 防止
 *   - S.cast schema 不侵入 (localStorage 外部保存)
 */
(function v292Dfix38(){
  if (window.__v292Dfix38Active) return;
  var TAG = '[v292Dfix38]';
  var STAT_AXES = [
    { key: 'stamina', label: '体力', lo: '疲労困憊', hi: '元気', defaultV: 7, color: '#6aaf78' },
    { key: 'injury', label: '怪我', lo: '無傷', hi: '重傷', defaultV: 0, color: '#e06060' },
    { key: 'focus', label: '集中', lo: '散漫', hi: '研ぎ澄ま', defaultV: 6, color: '#5a8ef0' },
    { key: 'agitation', label: '動揺', lo: '冷静', hi: 'パニック', defaultV: 3, color: '#c49040' },
    { key: 'resolve', label: '気力', lo: '絶望', hi: '決意', defaultV: 6, color: '#8b76f0' },
    { key: 'mood', label: '気分', lo: '憂鬱', hi: '高揚', defaultV: 5, color: '#a060a0' }
  ];
  function getActiveSlotId(){ try { if (window.__v292Dfix30 && typeof window.__v292Dfix30.getActive === 'function') return window.__v292Dfix30.getActive(); } catch(_){} return 'default'; }
  function statesKey(){ return 'chr6_char_states_' + getActiveSlotId(); }
  function loadStates(){ try { var v = localStorage.getItem(statesKey()); return v ? JSON.parse(v) : {}; } catch(_){ return {}; } }
  function saveStates(s){ try { localStorage.setItem(statesKey(), JSON.stringify(s)); } catch(_){} }
  function defaultState(){ var o = { notes: '' }; STAT_AXES.forEach(function(ax){ o[ax.key] = ax.defaultV; }); return o; }
  function getCharState(name){ var all = loadStates(); return all[name] || defaultState(); }
  function setCharStat(name, key, value){ var all = loadStates(); all[name] = all[name] || defaultState(); all[name][key] = Math.max(0, Math.min(10, parseInt(value, 10) || 0)); saveStates(all); }
  function setCharNotes(name, notes){ var all = loadStates(); all[name] = all[name] || defaultState(); all[name].notes = (notes || '').slice(0, 60); saveStates(all); }
  function resetChar(name){ var all = loadStates(); delete all[name]; saveStates(all); }
  function castNames(){
    try { var st = (typeof S !== 'undefined' && S) ? S : null; if (!st || !st.cast) return [];
      var out = []; if (st.cast.hero && st.cast.hero.name) out.push(String(st.cast.hero.name).trim());
      if (Array.isArray(st.cast.npcs)){ st.cast.npcs.forEach(function(n){ if (n && n.name) out.push(String(n.name).trim()); }); }
      return out.filter(function(n){ return !!n; });
    } catch(_){ return []; }
  }
  function describeState(state){
    if (!state) return '';
    var parts = [];
    if (state.stamina <= 3) parts.push('体力低下'); else if (state.stamina >= 8) parts.push('元気');
    if (state.injury >= 7) parts.push('重傷'); else if (state.injury >= 4) parts.push('負傷');
    if (state.focus >= 8) parts.push('集中状態'); else if (state.focus <= 3) parts.push('注意散漫');
    if (state.agitation >= 7) parts.push('動揺/パニック'); else if (state.agitation >= 5) parts.push('やや動揺');
    if (state.resolve >= 8) parts.push('決意'); else if (state.resolve <= 3) parts.push('意気消沈');
    if (state.mood >= 8) parts.push('高揚'); else if (state.mood <= 3) parts.push('憂鬱');
    return parts.join(' / ');
  }
  function buildStateContext(){
    var names = castNames(); if (!names.length) return '';
    var states = loadStates(); var entries = [];
    names.forEach(function(name){
      var s = states[name]; if (!s) return;
      var desc = describeState(s);
      var line = '- ' + name + ':'; if (desc) line += ' ' + desc;
      var nums = STAT_AXES.map(function(ax){ return ax.label + ' ' + (s[ax.key] != null ? s[ax.key] : ax.defaultV); }).join(' / ');
      line += ' [' + nums + ']';
      if (s.notes) line += '\n  メモ: ' + s.notes;
      entries.push(line);
    });
    if (!entries.length) return '';
    var lines = ['【現在のキャラクター状態】'].concat(entries);
    lines.push(''); lines.push('上記の状態を narrative に反映すること: 動揺中なら震える/声がうわずる、疲労中なら息切れする、決意中なら毅然と振る舞う、負傷中ならかばう動作、等。');
    lines.push('状態を数字で書かず、表現として自然に滲ませる。');
    return lines.join('\n');
  }
  function sysExt(ctx){ try { var block = buildStateContext(); if (!block) return ctx.sys; return ctx.sys + '\n\n' + block; } catch(e){ return ctx.sys; } }
  function installPlannerExt(){
    if (typeof window.Planner === 'undefined' || !window.Planner) return false;
    window.Planner._extensions = window.Planner._extensions || [];
    if (window.Planner._extensions.__v292Dfix38) return true;
    window.Planner._extensions.push(sysExt); window.Planner._extensions.__v292Dfix38 = true;
    return true;
  }
  function ensureStyles(){
    if (document.getElementById('v292Dfix38-style')) return;
    var style = document.createElement('style'); style.id = 'v292Dfix38-style';
    style.textContent = ['.v38-overlay{position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9998;display:flex;align-items:center;justify-content:center;font-family:"Hiragino Kaku Gothic ProN","Hiragino Sans","Yu Gothic UI",sans-serif}','.v38-modal{background:var(--s1,#111119);color:var(--tx,#e0dcf0);border:1px solid var(--border,rgba(139,118,240,.3));border-radius:8px;width:660px;max-width:96vw;max-height:88vh;display:flex;flex-direction:column;box-shadow:0 8px 32px rgba(0,0,0,.6)}','.v38-head{padding:14px 18px;border-bottom:1px solid var(--border,rgba(139,118,240,.2));display:flex;align-items:center;gap:10px}','.v38-head h2{margin:0;font-size:15px;color:var(--acc,#8b76f0);font-weight:600;flex:1}','.v38-close{background:none;border:none;color:var(--dim,#888);font-size:18px;cursor:pointer;padding:4px 8px;border-radius:4px}','.v38-close:hover{background:var(--s2,#17172a);color:var(--tx)}','.v38-body{flex:1;overflow:auto;padding:14px 18px}','.v38-intro{font-size:11px;color:var(--dim,#888);line-height:1.6;margin-bottom:14px;padding:8px 10px;background:var(--bg,#09090f);border-radius:4px;border-left:3px solid var(--acc,#8b76f0)}','.v38-char{border:1px solid var(--border,rgba(139,118,240,.15));border-radius:6px;padding:12px;margin-bottom:10px;background:var(--bg,#09090f)}','.v38-char-head{display:flex;align-items:center;gap:8px;margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid var(--border,rgba(139,118,240,.1))}','.v38-char-name{font-weight:600;font-size:14px;color:var(--tx,#e0dcf0);flex:1}','.v38-char-summary{font-size:11px;color:var(--acc,#8b76f0);font-style:italic}','.v38-reset{background:none;border:1px solid var(--border,rgba(139,118,240,.2));color:var(--dim,#888);padding:3px 8px;border-radius:4px;font-size:11px;cursor:pointer;font-family:inherit}','.v38-reset:hover{color:#e06060;border-color:rgba(224,96,96,.4)}','.v38-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px 14px}','.v38-stat{display:flex;flex-direction:column;gap:3px}','.v38-stat-head{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--dim,#888)}','.v38-stat-label{font-weight:600;color:var(--tx,#e0dcf0);min-width:34px}','.v38-stat-val{margin-left:auto;font-weight:600;font-size:12px}','.v38-stat-band{font-size:10px;color:var(--dim,#888)}','.v38-stat input[type="range"]{width:100%;accent-color:var(--acc,#8b76f0);height:14px}','.v38-notes{margin-top:8px}','.v38-notes label{display:block;font-size:11px;color:var(--dim,#888);margin-bottom:3px}','.v38-notes input{width:100%;background:var(--bg,#09090f);color:var(--tx);border:1px solid var(--border,rgba(139,118,240,.2));border-radius:4px;padding:5px 8px;font-size:12px;font-family:inherit;box-sizing:border-box}','.v38-notes input:focus{outline:none;border-color:var(--acc,#8b76f0)}'].join('\n');
    document.head.appendChild(style);
  }
  function escAttr(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function escHtml(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function renderPanel(){
    closePanel(); ensureStyles();
    var names = castNames(); var states = loadStates();
    var overlay = document.createElement('div'); overlay.className = 'v38-overlay'; overlay.id = 'v38-overlay';
    overlay.addEventListener('click', function(e){ if (e.target === overlay) closePanel(); });
    var modal = document.createElement('div'); modal.className = 'v38-modal';
    var html = ['<div class="v38-head"><h2>💪 キャラクター状態</h2><button class="v38-close" id="v38-close-x">×</button></div>'];
    html.push('<div class="v38-body"><div class="v38-intro">各キャラの <b>体力 / 怪我 / 集中 / 動揺 / 気力 / 気分</b> を 0-10 で設定。AI は状態を数字ではなく <b>表現</b> として narrative に滲ませます (動揺中なら声が震える、決意中なら毅然と、等)。状態未設定のキャラは prompt に含まれません。</div>');
    if (!names.length){ html.push('<div style="padding:20px;text-align:center;color:#888;font-size:12px;">キャラ未設定</div>'); }
    else {
      names.forEach(function(name){
        var s = states[name] || defaultState();
        var summary = describeState(s) || '平静';
        html.push('<div class="v38-char" data-char="' + escAttr(name) + '"><div class="v38-char-head"><span class="v38-char-name">' + escHtml(name) + '</span><span class="v38-char-summary">' + escHtml(summary) + '</span>');
        if (states[name]) html.push('<button class="v38-reset" data-act="reset" data-char="' + escAttr(name) + '">リセット</button>');
        html.push('</div><div class="v38-stats">');
        STAT_AXES.forEach(function(ax){
          var v = (s[ax.key] != null) ? s[ax.key] : ax.defaultV;
          html.push('<div class="v38-stat" data-key="' + ax.key + '"><div class="v38-stat-head"><span class="v38-stat-label" style="color:' + ax.color + '">' + ax.label + '</span><span class="v38-stat-band">' + ax.lo + ' ↔ ' + ax.hi + '</span><span class="v38-stat-val" style="color:' + ax.color + '">' + v + '/10</span></div><input type="range" min="0" max="10" value="' + v + '" data-char="' + escAttr(name) + '" data-key="' + ax.key + '"></div>');
        });
        html.push('</div><div class="v38-notes"><label>現在の様子 (短いメモ、60字まで)</label><input type="text" maxlength="60" data-char="' + escAttr(name) + '" data-key="notes" value="' + escAttr(s.notes || '') + '" placeholder="例: 怪異への恐怖でフィオナにしがみつく"></div></div>');
      });
    }
    html.push('</div>');
    modal.innerHTML = html.join(''); overlay.appendChild(modal); document.body.appendChild(overlay);
    document.getElementById('v38-close-x').addEventListener('click', closePanel);
    modal.addEventListener('input', function(e){
      var t = e.target;
      if (t && t.dataset && t.dataset.char && t.dataset.key){
        if (t.type === 'range'){ setCharStat(t.dataset.char, t.dataset.key, t.value); var valEl = t.parentElement.querySelector('.v38-stat-val'); if (valEl) valEl.textContent = t.value + '/10'; }
      }
    });
    modal.addEventListener('change', function(e){
      var t = e.target;
      if (t && t.dataset && t.dataset.char && t.dataset.key === 'notes'){ setCharNotes(t.dataset.char, t.value); }
    });
    modal.addEventListener('blur', function(e){
      var t = e.target;
      if (t && t.dataset && t.dataset.char && t.dataset.key === 'notes'){ setCharNotes(t.dataset.char, t.value); }
    }, true);
    modal.addEventListener('click', function(e){
      var t = e.target;
      if (t && t.dataset && t.dataset.act === 'reset'){
        if (!confirm(t.dataset.char + ' の状態を完全リセットしますか?')) return;
        resetChar(t.dataset.char); renderPanel();
      }
    });
  }
  function closePanel(){ var ov = document.getElementById('v38-overlay'); if (ov && ov.parentNode) ov.parentNode.removeChild(ov); }
  function injectTopbarButton(){
    if (document.getElementById('v38-topbar-btn')) return true;
    var anchor = document.getElementById('v37-topbar-btn') || document.getElementById('v36-topbar-btn') || document.getElementById('v35-topbar-btn') || document.getElementById('v30-topbar-btn');
    if (!anchor){
      var allBtns = document.querySelectorAll('button');
      for (var i = 0; i < allBtns.length; i++){
        if ((allBtns[i].textContent || '').indexOf('設定') >= 0){ anchor = allBtns[i]; break; }
      }
    }
    if (!anchor) return false;
    var btn = document.createElement('button');
    btn.id = 'v38-topbar-btn'; btn.className = 'v30-topbar-btn';
    btn.textContent = '💪 状態'; btn.title = 'キャラクター状態 (体力/集中/動揺/気力 等)';
    btn.style.cssText = 'background:var(--s2,#17172a);color:var(--tx,#e0dcf0);border:1px solid var(--border,rgba(139,118,240,.3));border-radius:6px;padding:6px 10px;font-size:13px;cursor:pointer;margin-right:8px;font-family:inherit';
    btn.addEventListener('click', renderPanel);
    anchor.parentNode.insertBefore(btn, anchor);
    return true;
  }
  function init(){
    if (installPlannerExt() && injectTopbarButton()){ window.__v292Dfix38Active = true; console.log(TAG, 'installed'); return; }
    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      if (installPlannerExt() && injectTopbarButton()){ clearInterval(iv); window.__v292Dfix38Active = true; console.log(TAG, 'installed (deferred ' + tries + ')'); }
      else if (tries > 80){ clearInterval(iv); console.warn(TAG, 'gave up'); }
    }, 200);
  }
  setInterval(function(){
    if (window.__v292Dfix38Active){
      if (!document.getElementById('v38-topbar-btn')){ if (injectTopbarButton()) console.log(TAG, 'btn reinjected'); }
      if (window.Planner && window.Planner._extensions && !window.Planner._extensions.__v292Dfix38){ if (installPlannerExt()) console.log(TAG, 'sysExt reinstalled'); }
    }
  }, 5000);
  window.__v292Dfix38 = { openPanel: renderPanel, closePanel: closePanel, loadStates: loadStates, getCharState: getCharState, setCharStat: setCharStat, setCharNotes: setCharNotes, resetChar: resetChar, describeState: describeState, buildStateContext: buildStateContext, STAT_AXES: STAT_AXES };
  init();
})();

/* v292Dfix39: ステータスフラグ (status flags / narrative tags)
 *
 * 目的 (Phase 3-B): fix38 数値 stat より具体的な「物語タグ」を char ごとに付与。
 *   例: 「怪我 (左肩)」「魅了されてる」「決意した」「呪われている」「酔っている」
 *   AI は narrative の前提として参照する。
 *
 * 設計:
 *   - schema: localStorage.chr6_char_flags_<slotId> = { name: [tag1, tag2, ...] }
 *   - prompt 注入: Planner._extensions で「【現在の状態フラグ】」block を ctx.sys 末尾に push
 *   - UI: topbar 「🏷 タグ」 → modal で char ごとの list 編集 (Enter で追加、× で削除)
 *   - fix30 active slot 連動 / fix38 と coexist
 *
 * 設計原則: __v292Dfix39Active フラグ、S.cast schema 不侵入、各 12 タグまで
 */
(function v292Dfix39(){
  if (window.__v292Dfix39Active) return;
  var TAG = '[v292Dfix39]';
  function getActiveSlotId(){ try { if (window.__v292Dfix30 && typeof window.__v292Dfix30.getActive === 'function') return window.__v292Dfix30.getActive(); } catch(_){} return 'default'; }
  function flagsKey(){ return 'chr6_char_flags_' + getActiveSlotId(); }
  function loadFlags(){ try { var v = localStorage.getItem(flagsKey()); return v ? JSON.parse(v) : {}; } catch(_){ return {}; } }
  function saveFlags(f){ try { localStorage.setItem(flagsKey(), JSON.stringify(f)); } catch(_){} }
  function getCharFlags(name){ var all = loadFlags(); return Array.isArray(all[name]) ? all[name] : []; }
  function addFlag(name, tag){
    var all = loadFlags(); var arr = Array.isArray(all[name]) ? all[name] : [];
    tag = (tag || '').trim().slice(0, 40); if (!tag) return;
    if (arr.indexOf(tag) >= 0) return;
    arr.push(tag); if (arr.length > 12) arr.shift();
    all[name] = arr; saveFlags(all);
  }
  function removeFlag(name, tag){
    var all = loadFlags(); if (!Array.isArray(all[name])) return;
    all[name] = all[name].filter(function(t){ return t !== tag; });
    if (!all[name].length) delete all[name];
    saveFlags(all);
  }
  function castNames(){
    try { var st = (typeof S !== 'undefined' && S) ? S : null; if (!st || !st.cast) return [];
      var out = []; if (st.cast.hero && st.cast.hero.name) out.push(String(st.cast.hero.name).trim());
      if (Array.isArray(st.cast.npcs)){ st.cast.npcs.forEach(function(n){ if (n && n.name) out.push(String(n.name).trim()); }); }
      return out.filter(function(n){ return !!n; });
    } catch(_){ return []; }
  }
  function buildFlagsContext(){
    var names = castNames(); if (!names.length) return '';
    var all = loadFlags(); var entries = [];
    names.forEach(function(name){
      var flags = Array.isArray(all[name]) ? all[name] : [];
      if (!flags.length) return;
      entries.push('- ' + name + ': ' + flags.map(function(t){ return '[' + t + ']'; }).join(' '));
    });
    if (!entries.length) return '';
    var lines = ['【現在の状態フラグ (narrative の前提)】'].concat(entries);
    lines.push(''); lines.push('上記のフラグは各キャラの現在進行中の状態。narrative で動作・台詞・反応に反映すること (怪我フラグなら該当部位をかばう、魅了フラグなら相手の言動への抵抗が弱まる、等)。');
    return lines.join('\n');
  }
  function sysExt(ctx){ try { var block = buildFlagsContext(); if (!block) return ctx.sys; return ctx.sys + '\n\n' + block; } catch(e){ return ctx.sys; } }
  function installPlannerExt(){
    if (typeof window.Planner === 'undefined' || !window.Planner) return false;
    window.Planner._extensions = window.Planner._extensions || [];
    if (window.Planner._extensions.__v292Dfix39) return true;
    window.Planner._extensions.push(sysExt); window.Planner._extensions.__v292Dfix39 = true;
    return true;
  }
  function ensureStyles(){
    if (document.getElementById('v292Dfix39-style')) return;
    var style = document.createElement('style'); style.id = 'v292Dfix39-style';
    style.textContent = ['.v39-overlay{position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9998;display:flex;align-items:center;justify-content:center;font-family:"Hiragino Kaku Gothic ProN","Hiragino Sans","Yu Gothic UI",sans-serif}','.v39-modal{background:var(--s1,#111119);color:var(--tx,#e0dcf0);border:1px solid var(--border,rgba(139,118,240,.3));border-radius:8px;width:560px;max-width:96vw;max-height:88vh;display:flex;flex-direction:column;box-shadow:0 8px 32px rgba(0,0,0,.6)}','.v39-head{padding:14px 18px;border-bottom:1px solid var(--border,rgba(139,118,240,.2));display:flex;align-items:center;gap:10px}','.v39-head h2{margin:0;font-size:15px;color:var(--acc,#8b76f0);font-weight:600;flex:1}','.v39-close{background:none;border:none;color:var(--dim,#888);font-size:18px;cursor:pointer;padding:4px 8px;border-radius:4px}','.v39-close:hover{background:var(--s2,#17172a);color:var(--tx)}','.v39-body{flex:1;overflow:auto;padding:14px 18px}','.v39-intro{font-size:11px;color:var(--dim,#888);line-height:1.6;margin-bottom:12px;padding:8px 10px;background:var(--bg,#09090f);border-radius:4px;border-left:3px solid var(--acc,#8b76f0)}','.v39-char{border:1px solid var(--border,rgba(139,118,240,.15));border-radius:6px;padding:10px 12px;margin-bottom:8px;background:var(--bg,#09090f)}','.v39-char-name{font-weight:600;font-size:13px;color:var(--tx,#e0dcf0);margin-bottom:8px;display:flex;align-items:center;gap:8px}','.v39-char-count{font-size:10px;color:var(--dim,#888);font-weight:normal}','.v39-tags{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:8px;min-height:28px;align-items:center}','.v39-tag{background:rgba(139,118,240,.15);border:1px solid rgba(139,118,240,.3);color:var(--tx,#e0dcf0);padding:3px 8px 3px 10px;border-radius:12px;font-size:12px;display:inline-flex;align-items:center;gap:6px}','.v39-tag-remove{background:none;border:none;color:var(--dim,#888);cursor:pointer;font-size:14px;padding:0;line-height:1;font-family:inherit}','.v39-tag-remove:hover{color:#e06060}','.v39-empty{font-size:11px;color:var(--dim,#888);font-style:italic}','.v39-add{display:flex;gap:6px}','.v39-add input{flex:1;background:var(--bg,#09090f);color:var(--tx);border:1px solid var(--border,rgba(139,118,240,.2));border-radius:4px;padding:5px 8px;font-size:12px;font-family:inherit;box-sizing:border-box}','.v39-add input:focus{outline:none;border-color:var(--acc,#8b76f0)}','.v39-add button{background:var(--acc,#8b76f0);color:#fff;border:1px solid var(--acc,#8b76f0);border-radius:4px;padding:5px 12px;font-size:12px;cursor:pointer;font-family:inherit;white-space:nowrap}','.v39-add button:hover{filter:brightness(1.15)}'].join('\n');
    document.head.appendChild(style);
  }
  function escAttr(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function escHtml(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function renderPanel(){
    closePanel(); ensureStyles();
    var names = castNames(); var all = loadFlags();
    var overlay = document.createElement('div'); overlay.className = 'v39-overlay'; overlay.id = 'v39-overlay';
    overlay.addEventListener('click', function(e){ if (e.target === overlay) closePanel(); });
    var modal = document.createElement('div'); modal.className = 'v39-modal';
    var html = ['<div class="v39-head"><h2>🏷 状態フラグ</h2><button class="v39-close" id="v39-close-x">×</button></div>'];
    html.push('<div class="v39-body"><div class="v39-intro">各キャラに <b>具体的な状態タグ</b> を付与 (例: 「怪我 (左肩)」「魅了されてる」「決意した」「呪い」)。fix38 の数値 stat と組み合わせると AI がより具体的な narrative を書きます。各 12 個まで保持、Enter で追加。</div>');
    if (!names.length){ html.push('<div style="padding:20px;text-align:center;color:#888;font-size:12px;">キャラ未設定</div>'); }
    else {
      names.forEach(function(name){
        var flags = all[name] || [];
        html.push('<div class="v39-char"><div class="v39-char-name">' + escHtml(name) + '<span class="v39-char-count">' + flags.length + ' タグ</span></div><div class="v39-tags">');
        if (!flags.length){ html.push('<span class="v39-empty">タグなし</span>'); }
        else {
          flags.forEach(function(tag){
            html.push('<span class="v39-tag">' + escHtml(tag) + ' <button class="v39-tag-remove" data-act="remove" data-name="' + escAttr(name) + '" data-tag="' + escAttr(tag) + '">×</button></span>');
          });
        }
        html.push('</div><div class="v39-add"><input type="text" data-char="' + escAttr(name) + '" maxlength="40" placeholder="新しいタグ (Enter で追加)"><button data-act="add" data-name="' + escAttr(name) + '">追加</button></div></div>');
      });
    }
    html.push('</div>');
    modal.innerHTML = html.join(''); overlay.appendChild(modal); document.body.appendChild(overlay);
    document.getElementById('v39-close-x').addEventListener('click', closePanel);
    modal.addEventListener('click', function(e){
      var t = e.target;
      if (t && t.dataset && t.dataset.act === 'remove'){ removeFlag(t.dataset.name, t.dataset.tag); renderPanel(); return; }
      if (t && t.dataset && t.dataset.act === 'add'){
        var inp = t.parentElement.querySelector('input[data-char="' + (t.dataset.name).replace(/"/g, '\\"') + '"]');
        if (inp && inp.value.trim()){ addFlag(t.dataset.name, inp.value); renderPanel(); }
      }
    });
    modal.addEventListener('keydown', function(e){
      var t = e.target;
      if (e.key === 'Enter' && t && t.dataset && t.dataset.char){
        if (t.value.trim()){ addFlag(t.dataset.char, t.value); renderPanel(); }
      }
    });
  }
  function closePanel(){ var ov = document.getElementById('v39-overlay'); if (ov && ov.parentNode) ov.parentNode.removeChild(ov); }
  function injectTopbarButton(){
    if (document.getElementById('v39-topbar-btn')) return true;
    var anchor = document.getElementById('v38-topbar-btn') || document.getElementById('v37-topbar-btn') || document.getElementById('v30-topbar-btn');
    if (!anchor){
      var allBtns = document.querySelectorAll('button');
      for (var i = 0; i < allBtns.length; i++){
        if ((allBtns[i].textContent || '').indexOf('設定') >= 0){ anchor = allBtns[i]; break; }
      }
    }
    if (!anchor) return false;
    var btn = document.createElement('button');
    btn.id = 'v39-topbar-btn'; btn.className = 'v30-topbar-btn';
    btn.textContent = '🏷 タグ'; btn.title = '状態フラグ';
    btn.style.cssText = 'background:var(--s2,#17172a);color:var(--tx,#e0dcf0);border:1px solid var(--border,rgba(139,118,240,.3));border-radius:6px;padding:6px 10px;font-size:13px;cursor:pointer;margin-right:8px;font-family:inherit';
    btn.addEventListener('click', renderPanel);
    anchor.parentNode.insertBefore(btn, anchor);
    return true;
  }
  function init(){
    if (installPlannerExt() && injectTopbarButton()){ window.__v292Dfix39Active = true; console.log(TAG, 'installed'); return; }
    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      if (installPlannerExt() && injectTopbarButton()){ clearInterval(iv); window.__v292Dfix39Active = true; console.log(TAG, 'installed (deferred ' + tries + ')'); }
      else if (tries > 80){ clearInterval(iv); console.warn(TAG, 'gave up'); }
    }, 200);
  }
  setInterval(function(){
    if (window.__v292Dfix39Active){
      if (!document.getElementById('v39-topbar-btn')){ if (injectTopbarButton()) console.log(TAG, 'btn reinjected'); }
      if (window.Planner && window.Planner._extensions && !window.Planner._extensions.__v292Dfix39){ if (installPlannerExt()) console.log(TAG, 'sysExt reinstalled'); }
    }
  }, 5000);
  window.__v292Dfix39 = { openPanel: renderPanel, closePanel: closePanel, loadFlags: loadFlags, getCharFlags: getCharFlags, addFlag: addFlag, removeFlag: removeFlag, buildFlagsContext: buildFlagsContext };
  init();
})();

/* v292Dfix40: 軽量ダイス判定 (soft skill check)
 *
 * 目的 (Phase 3-C): 決定的瞬間に「成功/失敗」を ロール で決め、結果を narrative に反映。
 *   行動を gate しない (失敗しても物語が止まらず別方向に進む)。
 *
 * 設計:
 *   - 4 段階難易度: 易 (60%), 普 (40%), 難 (20%), 極難 (10%)
 *   - localStorage.chr6_pending_dice_<slotId> = { difficulty, roll, success, threshold, timestamp }
 *   - Planner._userExtensions で user message 末尾に「【ダイス判定結果】...」を 1 turn 限定注入
 *   - 注入後自動 clear
 *   - UI: topbar 「🎲 判定」 → 難易度選択 → ロール結果表示
 *
 * 設計原則: __v292Dfix40Active フラグ、fix30 active slot 連動、soft (gate なし)
 */
(function v292Dfix40(){
  if (window.__v292Dfix40Active) return;
  var TAG = '[v292Dfix40]';
  var DIFFICULTIES = [
    { key: 'easy', label: '易', threshold: 60, color: '#6aaf78', desc: '日常的、得意分野' },
    { key: 'normal', label: '普', threshold: 40, color: '#5a8ef0', desc: '通常の挑戦' },
    { key: 'hard', label: '難', threshold: 20, color: '#c49040', desc: '困難、訓練が必要' },
    { key: 'epic', label: '極難', threshold: 10, color: '#e06060', desc: '奇跡的、運頼み' }
  ];
  function getActiveSlotId(){ try { if (window.__v292Dfix30 && typeof window.__v292Dfix30.getActive === 'function') return window.__v292Dfix30.getActive(); } catch(_){} return 'default'; }
  function pendingKey(){ return 'chr6_pending_dice_' + getActiveSlotId(); }
  function loadPending(){ try { var v = localStorage.getItem(pendingKey()); return v ? JSON.parse(v) : null; } catch(_){ return null; } }
  /* ★★fix748(Phase C / C10 = Class D): chr6_pending_dice_<slot> は
     「ダイス1回の消費」という再構成できない mutation。よって Class D。
     ・意味的所有者は 3 つだけ: ①判定ボタン(roll) ②キャンセル ③ターン送信(userExt→clearPending)。
     ・③は G.submit の TURN_BUILD admission の内側で走る（fix748）。
     ・①②はこのファイル内の handler が admission を取る。
     ・admission の外から呼ばれたら **1 バイトも書かない**（silent success 禁止）。 */
  function f748(){ try { return window.__v292DfixDAdm || null; } catch(e){ return null; } }
  function f748Guard(who){
    var A = f748();
    if (!A || typeof A.syncGuard !== 'function') return null;
    return A.syncGuard(who);
  }
  function f748Run(label, fn){
    var A = f748();
    if (!A || typeof A.run !== 'function') return Promise.resolve({ ran:true, result: fn(), legacy:true });
    return A.run(label, fn);
  }
  function f748Notice(x){
    try {
      var A = f748();
      var msg = (A && typeof A.humanReason === 'function') ? A.humanReason(x) : 'この操作は行いませんでした。';
      if (typeof showToast === 'function') showToast(msg, true);
      else if (typeof window.showToast === 'function') window.showToast(msg, true);
    } catch(e){}
  }
  function savePending(p){
    var h = f748Guard('fix40.savePending');
    if (h && h.hold) return h;                    /* ★write 0 / 成功扱いしない */
    if (!p) try { localStorage.removeItem(pendingKey()); } catch(_){} else try { localStorage.setItem(pendingKey(), JSON.stringify(p)); } catch(_){}
    return true;
  }
  function clearPending(){ return savePending(null); }
  function roll(difficultyKey){
    var d = DIFFICULTIES.find(function(x){ return x.key === difficultyKey; });
    if (!d) return null;
    var rollVal = Math.floor(Math.random() * 100) + 1;
    var success = rollVal <= d.threshold;
    var result = { difficulty: difficultyKey, difficultyLabel: d.label, threshold: d.threshold, roll: rollVal, success: success, timestamp: Date.now() };
    savePending(result);
    return result;
  }
  function userExt(ctx){
    try {
      var p = loadPending(); if (!p) return ctx.user;
      clearPending();
      var hint = '\n\n【ダイス判定結果】\n直前にプレイヤーが「' + p.difficultyLabel + '判定」を行い、結果は ' + (p.success ? '成功' : '失敗') + ' (ロール値 ' + p.roll + '/100、必要 ' + p.threshold + ' 以下)。\n次の narrative でこの ' + (p.success ? '成功' : '失敗') + ' を自然に物語に組み込むこと:\n- 成功なら: 行動が首尾よく運んだ結末を描く\n- 失敗なら: 別方向の展開、予想外の反応、副次的な結果に turn 物語が止まらないように\n結果を直接「ダイスは X だった」と書かず、narrative の出来事として滲ませる。';
      return ctx.user + hint;
    } catch(e){ return ctx.user; }
  }
  function installPlannerExt(){
    if (typeof window.Planner === 'undefined' || !window.Planner) return false;
    window.Planner._userExtensions = window.Planner._userExtensions || [];
    if (window.Planner._userExtensions.__v292Dfix40) return true;
    window.Planner._userExtensions.push(userExt); window.Planner._userExtensions.__v292Dfix40 = true;
    return true;
  }
  function ensureStyles(){
    if (document.getElementById('v292Dfix40-style')) return;
    var style = document.createElement('style'); style.id = 'v292Dfix40-style';
    style.textContent = ['.v40-overlay{position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9998;display:flex;align-items:center;justify-content:center;font-family:"Hiragino Kaku Gothic ProN","Hiragino Sans","Yu Gothic UI",sans-serif}','.v40-modal{background:var(--s1,#111119);color:var(--tx,#e0dcf0);border:1px solid var(--border,rgba(139,118,240,.3));border-radius:8px;width:480px;max-width:96vw;display:flex;flex-direction:column;box-shadow:0 8px 32px rgba(0,0,0,.6)}','.v40-head{padding:14px 18px;border-bottom:1px solid var(--border,rgba(139,118,240,.2));display:flex;align-items:center;gap:10px}','.v40-head h2{margin:0;font-size:15px;color:var(--acc,#8b76f0);font-weight:600;flex:1}','.v40-close{background:none;border:none;color:var(--dim,#888);font-size:18px;cursor:pointer;padding:4px 8px;border-radius:4px}','.v40-close:hover{background:var(--s2,#17172a);color:var(--tx)}','.v40-body{padding:18px}','.v40-intro{font-size:11px;color:var(--dim,#888);line-height:1.6;margin-bottom:14px;padding:8px 10px;background:var(--bg,#09090f);border-radius:4px;border-left:3px solid var(--acc,#8b76f0)}','.v40-diff-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px}','.v40-diff-btn{background:var(--bg,#09090f);border:2px solid;border-radius:6px;padding:14px 10px;text-align:center;cursor:pointer;transition:all .15s;font-family:inherit}','.v40-diff-btn:hover{filter:brightness(1.2);transform:translateY(-1px)}','.v40-diff-label{font-size:18px;font-weight:600;margin-bottom:4px}','.v40-diff-pct{font-size:11px;color:var(--dim,#888);margin-bottom:2px}','.v40-diff-desc{font-size:10px;color:var(--dim,#888);font-style:italic}','.v40-result{padding:18px 14px;border-radius:6px;text-align:center;margin-bottom:14px;background:var(--bg,#09090f);border:2px solid var(--border,rgba(139,118,240,.3))}','.v40-result.success{border-color:#6aaf78;background:rgba(106,175,120,.08)}','.v40-result.fail{border-color:#e06060;background:rgba(224,96,96,.08)}','.v40-result-status{font-size:22px;font-weight:600;margin-bottom:6px}','.v40-result-status.success{color:#6aaf78}','.v40-result-status.fail{color:#e06060}','.v40-result-detail{font-size:12px;color:var(--dim,#888);line-height:1.5}','.v40-result-roll{font-size:32px;font-weight:600;color:var(--acc,#8b76f0);margin:4px 0}','.v40-hint{font-size:11px;color:var(--dim,#888);line-height:1.5;padding:10px;background:var(--bg,#09090f);border-radius:4px;border-left:3px solid var(--acc,#8b76f0)}','.v40-actions{display:flex;gap:8px;margin-top:12px}','.v40-actions button{flex:1;background:var(--s2,#17172a);color:var(--tx);border:1px solid var(--border,rgba(139,118,240,.2));border-radius:4px;padding:8px;font-size:12px;cursor:pointer;font-family:inherit}','.v40-actions button:hover{background:var(--acc,#8b76f0);color:#fff;border-color:var(--acc)}'].join('\n');
    document.head.appendChild(style);
  }
  function escAttr(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function escHtml(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function renderDicePanel(result){
    closeDicePanel(); ensureStyles();
    var overlay = document.createElement('div'); overlay.className = 'v40-overlay'; overlay.id = 'v40-overlay';
    overlay.addEventListener('click', function(e){ if (e.target === overlay) closeDicePanel(); });
    var modal = document.createElement('div'); modal.className = 'v40-modal';
    var html = ['<div class="v40-head"><h2>🎲 判定 (Skill Check)</h2><button class="v40-close" id="v40-close-x">×</button></div><div class="v40-body">'];
    if (!result){
      var pending = loadPending();
      if (pending){
        html.push('<div class="v40-intro">⚠️ 前回のロール (' + escHtml(pending.difficultyLabel) + ' / ' + (pending.success ? '成功' : '失敗') + ' / ロール ' + pending.roll + ') は次の送信で AI に反映されます。新しくロールするとそれが上書きされます。</div>');
      } else {
        html.push('<div class="v40-intro">行動の難易度を選んでロール。結果は <b>次の送信</b> で AI に伝わり、narrative に反映されます。<b>失敗しても物語は止まりません</b> (別方向に展開)。</div>');
      }
      html.push('<div class="v40-diff-grid">');
      DIFFICULTIES.forEach(function(d){
        html.push('<button class="v40-diff-btn" data-act="roll" data-diff="' + d.key + '" style="border-color:' + d.color + '"><div class="v40-diff-label" style="color:' + d.color + '">' + d.label + '</div><div class="v40-diff-pct">成功率 ' + d.threshold + '%</div><div class="v40-diff-desc">' + d.desc + '</div></button>');
      });
      html.push('</div>');
    } else {
      var resClass = result.success ? 'success' : 'fail';
      var statusText = result.success ? '✓ 成功' : '✗ 失敗';
      html.push('<div class="v40-result ' + resClass + '"><div class="v40-result-status ' + resClass + '">' + statusText + '</div><div class="v40-result-detail">' + escHtml(result.difficultyLabel) + '判定 (' + result.threshold + '/100 以下で成功)</div><div class="v40-result-roll">' + result.roll + '</div><div class="v40-result-detail">/ 100</div></div>');
      html.push('<div class="v40-hint">この結果は <b>次の送信</b> で AI に伝わります。「DO 行動」「STORY 描写」のいずれかで次のアクションを送信してください。AI が結果を踏まえた展開を描きます。</div>');
      html.push('<div class="v40-actions"><button data-act="reroll">もう一度</button><button data-act="cancel">キャンセル (ロール無効化)</button><button data-act="close">閉じる</button></div>');
    }
    html.push('</div>');
    modal.innerHTML = html.join(''); overlay.appendChild(modal); document.body.appendChild(overlay);
    document.getElementById('v40-close-x').addEventListener('click', closeDicePanel);
    modal.addEventListener('click', function(e){
      var t = e.target.closest('button'); if (!t || !t.dataset || !t.dataset.act) return;
      /* ★fix748 D2(C10): 判定ロールとキャンセルは「ユーザーが意味を持たせた 1 回の消費」= Class D。
         admission が取れなければロールもキャンセルも **行わない**（画面もそのまま）。 */
      if (t.dataset.act === 'roll'){
        var _d748 = t.dataset.diff;
        f748Run('DICE_ROLL', function(){ return roll(_d748); }).then(function(x){
          if (!x.ran){ f748Notice(x); return; }
          renderDicePanel(x.result);
        });
        return;
      }
      if (t.dataset.act === 'reroll'){ renderDicePanel(null); return; }
      if (t.dataset.act === 'cancel'){
        f748Run('DICE_CANCEL', function(){ return clearPending(); }).then(function(x){
          if (!x.ran){ f748Notice(x); return; }
          closeDicePanel();
        });
        return;
      }
      if (t.dataset.act === 'close'){ closeDicePanel(); return; }
    });
  }
  function closeDicePanel(){ var ov = document.getElementById('v40-overlay'); if (ov && ov.parentNode) ov.parentNode.removeChild(ov); }
  function injectTopbarButton(){
    if (document.getElementById('v40-topbar-btn')) return true;
    var anchor = document.getElementById('v39-topbar-btn') || document.getElementById('v38-topbar-btn') || document.getElementById('v37-topbar-btn') || document.getElementById('v30-topbar-btn');
    if (!anchor){
      var allBtns = document.querySelectorAll('button');
      for (var i = 0; i < allBtns.length; i++){
        if ((allBtns[i].textContent || '').indexOf('設定') >= 0){ anchor = allBtns[i]; break; }
      }
    }
    if (!anchor) return false;
    var btn = document.createElement('button');
    btn.id = 'v40-topbar-btn'; btn.className = 'v30-topbar-btn';
    btn.textContent = '🎲 判定'; btn.title = '軽量ダイス判定 — 次のターンに反映';
    btn.style.cssText = 'background:var(--s2,#17172a);color:var(--tx,#e0dcf0);border:1px solid var(--border,rgba(139,118,240,.3));border-radius:6px;padding:6px 10px;font-size:13px;cursor:pointer;margin-right:8px;font-family:inherit';
    btn.addEventListener('click', function(){ renderDicePanel(null); });
    anchor.parentNode.insertBefore(btn, anchor);
    return true;
  }
  function init(){
    if (installPlannerExt() && injectTopbarButton()){ window.__v292Dfix40Active = true; console.log(TAG, 'installed'); return; }
    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      if (installPlannerExt() && injectTopbarButton()){ clearInterval(iv); window.__v292Dfix40Active = true; console.log(TAG, 'installed (deferred ' + tries + ')'); }
      else if (tries > 80){ clearInterval(iv); console.warn(TAG, 'gave up'); }
    }, 200);
  }
  setInterval(function(){
    if (window.__v292Dfix40Active){
      if (!document.getElementById('v40-topbar-btn')){ if (injectTopbarButton()) console.log(TAG, 'btn reinjected'); }
      if (window.Planner && window.Planner._userExtensions && !window.Planner._userExtensions.__v292Dfix40){ if (installPlannerExt()) console.log(TAG, 'userExt reinstalled'); }
    }
  }, 5000);
  window.__v292Dfix40 = { openPanel: function(){ renderDicePanel(null); }, closePanel: closeDicePanel, roll: roll, loadPending: loadPending, clearPending: clearPending, DIFFICULTIES: DIFFICULTIES };
  init();
})();

/* v292Dfix41: シナリオテンプレートライブラリ
 * 目的 (Phase 4-A): 6 種のプリセット (廃墟探索/古城ミステリ/異世界転生/学園ホラー/SF/江戸怪奇譚) でユーザーが空状態から即ゲーム開始可能に
 * 設計: templates IIFE 内 hardcode、UI: topbar 「📚 シナリオ」 → modal、適用 (上書き) / 新規 slot 作成、fix30 連携
 */
(function v292Dfix41(){
  if (window.__v292Dfix41Active) return;
  var TAG = '[v292Dfix41]';
  var TEMPLATES = [
    { id: 'ruins', title: '🏚 廃墟と化した遊園地', summary: 'ホラー / サバイバル — かつて賑わった遊園地の廃墟で目覚めた仲間たち', tags: ['ホラー', '探索', '仲間'],
      scene: { loc: '廃墟と化した遊園地', obj: '怪異から逃れ、出口を見つける', tone: '不気味で緊張感のある', lore: '夜の廃墟。観覧車は錆び、メリーゴーラウンドは雨に濡れている。', branches: [] },
      cast: { hero: { name: 'フィオナ', desc: '金髪碧眼の踊り手。芯は強靭。仲間を守ることを最優先。', personality: '誠実で勇敢', coreDesire: '誰一人欠けることなく全員で出口を見つけ出す', coreFear: 'また見捨てられる', wound: '幼少期に家族を失った' },
        npcs: [{ id: 'a', name: 'ミリア', desc: '銀髪の無口な少女。観察力鋭く冷静。', personality: '寡黙だが芯がある', coreDesire: '大切な人を守る', coreFear: '自分の力が及ばない', wound: '言葉で人を救えなかった' },
          { id: 'b', name: 'サクラ', desc: '小柄で怯えがちな少女。優しいが恐怖に弱い。', personality: '怖がりだが内に優しさ', coreDesire: '誰かに守られたい', coreFear: '一人ぼっち', wound: '親に見放された' }] } },
    { id: 'castle', title: '🏰 古城ミステリ', summary: '中世風 / 謎解き — 嵐の夜に避難した古城で発生した不可解な事件', tags: ['ミステリ', '中世', '謎解き'],
      scene: { loc: '雨に閉ざされた中世の古城', obj: '事件の真相を解明し、生き残る', tone: '陰鬱で疑心暗鬼', lore: '13世紀ヨーロッパ風の城。城主は数年前に行方不明、今は使用人と客のみ。', branches: [] },
      cast: { hero: { name: 'セルジオ', desc: '黒髪の旅人、優れた観察眼。元騎士で剣の心得あり。', personality: '寡黙で観察的', coreDesire: '真実を明らかにする', coreFear: '自分の判断ミス', wound: '過去の裁定で人を死なせた' },
        npcs: [{ id: 'a', name: 'リア', desc: '修道女然とした女性、城に長く仕える。秘密を抱える。', personality: '優しいが何かを隠す', coreDesire: '城の秘密を守る', coreFear: '過去が暴かれる', wound: '若い頃の罪' },
          { id: 'b', name: 'カエデ', desc: '若い貴族の客。鋭い舌鋒、誰もを疑う。', personality: '皮肉屋で頭が切れる', coreDesire: '誰よりも先に真実に辿り着く', coreFear: '騙されること', wound: '信じた人に裏切られた' }] } },
    { id: 'isekai', title: '🌌 異世界転生', summary: 'ファンタジー — 突然見知らぬ世界に放り込まれた現代日本人', tags: ['ファンタジー', '冒険', '魔法'],
      scene: { loc: '見知らぬ森の入り口、遠くに塔', obj: '元の世界に戻る方法を探す', tone: '驚きと不安、徐々に高揚', lore: '魔法と剣の世界。3 つの月、青い太陽。「異邦人」は神話的存在。', branches: [] },
      cast: { hero: { name: 'カナデ', desc: '20代の現代日本人。理系の知識を持つ。冷静沈着だが内心パニック。', personality: '理性的だが好奇心旺盛', coreDesire: '世界の橋渡しを理解する', coreFear: '永遠に帰れない', wound: '大切な人を一人残してきた' },
        npcs: [{ id: 'a', name: 'エルナ', desc: 'エルフの若き魔術師、好奇心からカナデに近づく。', personality: '研究熱心で明るい', coreDesire: '異邦人の謎を解明', coreFear: '長命ゆえに友を失う', wound: '前世代の異邦人を看取った' },
          { id: 'b', name: 'グレン', desc: '元傭兵の中年男性。カナデを警戒しつつ守る。', personality: '皮肉屋で慎重', coreDesire: '家族を再び見つけたい', coreFear: '無力さ', wound: '内戦で家族を失った' }] } }
  ];
  TEMPLATES.push({ id: 'school', title: '🏫 学園ホラー', summary: '青春+怪奇 — 放課後の学校に閉じ込められた生徒たち', tags: ['学園', 'ホラー', '青春'],
    scene: { loc: '深夜の私立高校', obj: '校舎から朝までに脱出', tone: '日常が崩れていく恐怖', lore: '創立 80 年の私立高校、7 不思議が囁かれる。', branches: [] },
    cast: { hero: { name: '春香', desc: '高校 2 年、生徒会副会長。責任感強く仲間思い。', personality: '優等生風だが熱い', coreDesire: '全員で朝を迎える', coreFear: '判断ミスで仲間を危険に', wound: '小学生時代に妹を迷子にした' },
      npcs: [{ id: 'a', name: '凛太郎', desc: '同級生、飄々としているが芯は強い。春香を密かに想う。', personality: 'クールだが優しい', coreDesire: '春香を守る', coreFear: '本心を伝えられない', wound: '幼少期の母との別れ' },
        { id: 'b', name: '美波', desc: '春香の親友、明るく行動的、霊感やや強い。', personality: '陽気で勘が鋭い', coreDesire: '皆で笑い合える日常', coreFear: '見えないものに引きずられる', wound: '霊感ゆえに孤立した時期' }] } });
  TEMPLATES.push({ id: 'spaceship', title: '🚀 宇宙船 SF', summary: 'SF — 深宇宙を航行する研究船で発生した謎', tags: ['SF', '宇宙', 'サスペンス'],
    scene: { loc: '深宇宙航行中の研究船 ARGO 号', obj: '船を制御し、地球に生還', tone: '密閉空間の閉塞感', lore: '2087 年、太陽系外探査 20 年。ARGO は 6 名で半年任務中、3 日前に未知信号受信。', branches: [] },
    cast: { hero: { name: 'ルカ', desc: '機関主任、35 歳、技術者として一流。家族残して任務参加。', personality: '実直で技術的', coreDesire: '無事に娘の元へ帰る', coreFear: '判断ミスで仲間死亡', wound: '前任務で同僚を失った' },
      npcs: [{ id: 'a', name: 'アイラ', desc: '生物学者、28 歳、未知生命体研究。好奇心と慎重さ。', personality: '探求心旺盛だが慎重', coreDesire: '人類の知識を拓く発見', coreFear: '取り返しのつかない侵食', wound: '実験で同僚を危険に晒した' },
        { id: 'b', name: 'コーエン', desc: '船長代理、軍出身。規律を重んじる。', personality: '厳格だが正義感強い', coreDesire: '全員を生かして帰還', coreFear: '指揮の責任で失う', wound: '若い頃の作戦で部下を失った' }] } });
  TEMPLATES.push({ id: 'edo', title: '🏯 江戸怪奇譚', summary: '時代劇+怪奇 — 江戸の長屋で起こる怪異', tags: ['時代劇', '怪奇', '江戸'],
    scene: { loc: '江戸の下町、ある長屋の界隈', obj: '怪異の正体を突き止め、鎮める', tone: '夜の灯篭、生と死の薄い境', lore: '寛政年間 (1789-1801)。江戸の下町、夜中の泣き声・消える子供。', branches: [] },
    cast: { hero: { name: '紫苑', desc: '20代の女岡っ引、男装で町を駆ける。義理人情に厚い。', personality: '気風がよく芯が強い', coreDesire: '弱き者を守りたい、義を貫く', coreFear: '自分の正義が間違いだったら', wound: '幼少期に家族を辻斬りに失った' },
      npcs: [{ id: 'a', name: '宗右衛門', desc: '40代の浪人、剣の腕は確か。気だるげだが誠実。', personality: '皮肉屋だが芯は熱い', coreDesire: '失った家名を取り戻す', coreFear: '無意味に生き続ける', wound: '主家を失った過去' },
        { id: 'b', name: 'お春', desc: '近所の若い娘、明るく好奇心旺盛、紫苑を慕う。', personality: '元気で素直', coreDesire: '広い世界を見たい', coreFear: '長屋の閉じた日常', wound: '病弱で外出制限された幼少期' }] } });

  function getActiveSlotId(){ try { if (window.__v292Dfix30 && typeof window.__v292Dfix30.getActive === 'function') return window.__v292Dfix30.getActive(); } catch(_){} return 'default'; }
  function applyTemplate(tpl, options){
    /* ============================================================
     * ★★ v292DfixP0 (L0) : シナリオテンプレ適用の緊急封鎖 (hard stop)
     *  fix527 が chr6_active_slot の別ID書込みを捨てるため「新規 slot へ」でも
     *  切替が成立せず、いま開いている物語を上書きする。
     *  closure内2呼出し / 公開API / 将来追加される呼出元を、
     *  発生源で一括して停止する。
     *  ★依存なし・副作用なし。画面通知は L1/L2/L2b 側が行う。
     *  ★S.scene / S.cast / S.turns / S.save() / chr6_active_slot /
     *    localStorage へ触れるより前に必ず停止する。
     *  ★OFFスイッチは意図的に設けない（安全封鎖の例外）。
     * ========================================================== */
    try { console.warn('[v292DfixP0][L0] Scenario template application is disabled for safety.'); } catch (e) {}
    return false;
    /* 以下の旧処理は緊急封鎖中のため到達不能 */
    options = options || {};
    if (typeof S === 'undefined' || !S){ alert('S 未初期化'); return false; }
    try {
      var t = JSON.parse(JSON.stringify(tpl));
      if (S.scene){ S.scene.loc = t.scene.loc; S.scene.obj = t.scene.obj; S.scene.tone = t.scene.tone; S.scene.lore = t.scene.lore; S.scene.branches = []; }
      if (S.cast){ S.cast.hero = t.cast.hero; S.cast.npcs = t.cast.npcs; }
      if (options.resetTurns !== false) S.turns = [];
      if (typeof S.save === 'function') (typeof S.saveD==='function'?S.saveD('features.applyTemplate'):S.save());
      try { if (typeof UI !== 'undefined' && typeof UI.renderAll === 'function') UI.renderAll(); } catch(_){}
      try { if (typeof UI !== 'undefined' && Array.isArray(UI._renderHooks)){ UI._renderHooks.forEach(function(h){ try { h({}); } catch(_){} }); } } catch(_){}
      return true;
    } catch(e){ console.warn(TAG, 'apply err:', e && e.message); return false; }
  }
  function ensureStyles(){
    if (document.getElementById('v292Dfix41-style')) return;
    var style = document.createElement('style'); style.id = 'v292Dfix41-style';
    style.textContent = ['.v41-overlay{position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9998;display:flex;align-items:center;justify-content:center;font-family:"Hiragino Kaku Gothic ProN","Hiragino Sans","Yu Gothic UI",sans-serif}','.v41-modal{background:var(--s1,#111119);color:var(--tx,#e0dcf0);border:1px solid var(--border,rgba(139,118,240,.3));border-radius:8px;width:760px;max-width:96vw;max-height:88vh;display:flex;flex-direction:column;box-shadow:0 8px 32px rgba(0,0,0,.6)}','.v41-head{padding:14px 18px;border-bottom:1px solid var(--border,rgba(139,118,240,.2));display:flex;align-items:center;gap:10px}','.v41-head h2{margin:0;font-size:15px;color:var(--acc,#8b76f0);font-weight:600;flex:1}','.v41-close{background:none;border:none;color:var(--dim,#888);font-size:18px;cursor:pointer;padding:4px 8px;border-radius:4px}','.v41-close:hover{background:var(--s2,#17172a);color:var(--tx)}','.v41-body{flex:1;overflow:auto;padding:14px 18px}','.v41-intro{font-size:11px;color:var(--dim,#888);line-height:1.6;margin-bottom:14px;padding:8px 10px;background:var(--bg,#09090f);border-radius:4px;border-left:3px solid var(--acc,#8b76f0)}','.v41-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}','.v41-card{background:var(--bg,#09090f);border:1px solid var(--border,rgba(139,118,240,.15));border-radius:6px;padding:12px;display:flex;flex-direction:column;gap:8px}','.v41-card:hover{border-color:var(--acc,#8b76f0);background:var(--s2,#17172a)}','.v41-card-title{font-size:14px;font-weight:600;color:var(--tx,#e0dcf0)}','.v41-card-summary{font-size:11px;color:var(--dim,#888);line-height:1.5;flex:1}','.v41-card-tags{display:flex;flex-wrap:wrap;gap:4px}','.v41-card-tag{font-size:10px;background:rgba(139,118,240,.15);color:var(--tx);padding:2px 6px;border-radius:3px;border:1px solid rgba(139,118,240,.2)}','.v41-card-meta{font-size:10px;color:var(--dim,#888);font-style:italic}','.v41-card-actions{display:flex;gap:6px;margin-top:6px}','.v41-btn{flex:1;background:var(--s2,#17172a);color:var(--tx);border:1px solid var(--border,rgba(139,118,240,.2));border-radius:4px;padding:6px 8px;font-size:11px;cursor:pointer;font-family:inherit}','.v41-btn:hover{background:var(--acc,#8b76f0);color:#fff;border-color:var(--acc)}','.v41-btn-primary{background:var(--acc,#8b76f0);color:#fff;border-color:var(--acc)}'].join('\n');
    document.head.appendChild(style);
  }
  function escAttr(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function escHtml(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function renderLibrary(){
    closeLibrary(); ensureStyles();
    var overlay = document.createElement('div'); overlay.className = 'v41-overlay'; overlay.id = 'v41-overlay';
    overlay.addEventListener('click', function(e){ if (e.target === overlay) closeLibrary(); });
    var modal = document.createElement('div'); modal.className = 'v41-modal';
    var html = ['<div class="v41-head"><h2>📚 シナリオテンプレート</h2><button class="v41-close" id="v41-close-x">×</button></div>'];
    html.push('<div class="v41-body"><div class="v41-intro">テンプレ選択でシナリオ一括設定。「適用」は現在 slot に上書き、「新規 slot に作成」は空 slot に書き込み。turns はリセット。</div><div class="v41-grid">');
    TEMPLATES.forEach(function(tpl){
      html.push('<div class="v41-card" data-id="' + escAttr(tpl.id) + '"><div class="v41-card-title">' + escHtml(tpl.title) + '</div><div class="v41-card-summary">' + escHtml(tpl.summary) + '</div><div class="v41-card-tags">');
      tpl.tags.forEach(function(t){ html.push('<span class="v41-card-tag">' + escHtml(t) + '</span>'); });
      html.push('</div><div class="v41-card-meta">主: ' + escHtml(tpl.cast.hero.name) + ' / NPC: ' + tpl.cast.npcs.map(function(n){ return n.name; }).join(', ') + '</div><div class="v41-card-actions"><button class="v41-btn v41-btn-primary" data-act="apply" data-id="' + escAttr(tpl.id) + '">適用 (上書き)</button><button class="v41-btn" data-act="apply-to-slot" data-id="' + escAttr(tpl.id) + '">新規 slot へ</button></div></div>');
    });
    html.push('</div></div>');
    modal.innerHTML = html.join(''); overlay.appendChild(modal); document.body.appendChild(overlay);
    document.getElementById('v41-close-x').addEventListener('click', closeLibrary);
    modal.addEventListener('click', function(e){
      var t = e.target.closest('button'); if (!t || !t.dataset || !t.dataset.act) return;
      var tpl = TEMPLATES.find(function(x){ return x.id === t.dataset.id; }); if (!tpl) return;
      if (t.dataset.act === 'apply'){
        if (!confirm('「' + tpl.title + '」を現在の slot に適用しますか？\n現在の scene/cast/turns は完全上書きされます。')) return;
        if (applyTemplate(tpl, { resetTurns: true })){ showToast('「' + tpl.title + '」を適用しました'); closeLibrary(); }
        else { showToast('適用失敗', true); }
      }
      if (t.dataset.act === 'apply-to-slot'){
        if (!window.__v292Dfix30){ showToast('fix30 未 install', true); return; }
        var meta = window.__v292Dfix30.getMeta();
        var emptySlots = meta.filter(function(s){ if (s.id === 'default') return false; var k = f695BodyKey(s); if (!k) return false; /* ★fix695 */ var raw = null; try { raw = localStorage.getItem(k); } catch(_){} return !raw; });
        if (!emptySlots.length){ showToast('空 slot がありません', true); return; }
        var choice = prompt('適用する slot を選択:\n' + emptySlots.map(function(s, i){ return (i+1) + ': ' + s.name; }).join('\n') + '\n\n番号 (1-' + emptySlots.length + '):');
        var idx = parseInt(choice, 10) - 1;
        if (isNaN(idx) || idx < 0 || idx >= emptySlots.length) return;
        var target = emptySlots[idx]; var prevActive = window.__v292Dfix30.getActive();
        try {
          localStorage.setItem('chr6_active_slot', JSON.stringify(target.id));
          if (applyTemplate(tpl, { resetTurns: true })){ showToast('slot 「' + target.name + '」に適用 (active 切替)'); closeLibrary(); }
          else { localStorage.setItem('chr6_active_slot', JSON.stringify(prevActive)); showToast('適用失敗', true); }
        } catch(e){ localStorage.setItem('chr6_active_slot', JSON.stringify(prevActive)); showToast('err: ' + e.message, true); }
      }
    });
  }
  function closeLibrary(){ var ov = document.getElementById('v41-overlay'); if (ov && ov.parentNode) ov.parentNode.removeChild(ov); }
  function showToast(msg, isErr){
    var t = document.createElement('div'); t.className = 'v30-toast' + (isErr ? ' err' : ''); t.textContent = msg;
    if (!document.getElementById('v292Dfix30-style')){ t.style.cssText = 'position:fixed;top:20px;left:50%;transform:translateX(-50%);background:' + (isErr ? '#e06060' : '#8b76f0') + ';color:#fff;padding:10px 18px;border-radius:6px;font-size:13px;z-index:10000;box-shadow:0 4px 12px rgba(0,0,0,.4);font-family:inherit'; }
    document.body.appendChild(t); setTimeout(function(){ if (t.parentNode) t.parentNode.removeChild(t); }, 2800);
  }
  function injectTopbarButton(){
    if (document.getElementById('v41-topbar-btn')) return true;
    var anchor = document.getElementById('v40-topbar-btn') || document.getElementById('v39-topbar-btn') || document.getElementById('v38-topbar-btn') || document.getElementById('v30-topbar-btn');
    if (!anchor){
      var allBtns = document.querySelectorAll('button');
      for (var i = 0; i < allBtns.length; i++){ if ((allBtns[i].textContent || '').indexOf('設定') >= 0){ anchor = allBtns[i]; break; } }
    }
    if (!anchor) return false;
    var btn = document.createElement('button');
    btn.id = 'v41-topbar-btn'; btn.className = 'v30-topbar-btn';
    btn.textContent = '📚 シナリオ'; btn.title = 'シナリオテンプレートライブラリ';
    btn.style.cssText = 'background:var(--s2,#17172a);color:var(--tx,#e0dcf0);border:1px solid var(--border,rgba(139,118,240,.3));border-radius:6px;padding:6px 10px;font-size:13px;cursor:pointer;margin-right:8px;font-family:inherit';
    btn.addEventListener('click', renderLibrary);
    anchor.parentNode.insertBefore(btn, anchor);
    return true;
  }
  function init(){
    if (injectTopbarButton()){ window.__v292Dfix41Active = true; console.log(TAG, 'installed - ' + TEMPLATES.length + ' templates'); return; }
    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      if (injectTopbarButton()){ clearInterval(iv); window.__v292Dfix41Active = true; console.log(TAG, 'installed (deferred ' + tries + ')'); }
      else if (tries > 80){ clearInterval(iv); console.warn(TAG, 'gave up'); }
    }, 200);
  }
  setInterval(function(){
    if (window.__v292Dfix41Active && !document.getElementById('v41-topbar-btn')){ if (injectTopbarButton()) console.log(TAG, 'btn reinjected'); }
  }, 5000);
  window.__v292Dfix41 = { openLibrary: renderLibrary, closeLibrary: closeLibrary, applyTemplate: applyTemplate, TEMPLATES: TEMPLATES };
  init();
})();


/* v292Dfix42: キャラクター生成 wizard
 * Phase 4-B: archetype 選択で desc + 心理プロフィールを一括生成
 * topbar 「🧬 キャラ生成」 → modal、archetype card クリックで Hero/NPC に適用
 */
(function v292Dfix42(){
  if (window.__v292Dfix42Active) return;
  var TAG = '[v292Dfix42]';
  var ARCHETYPES = [
    { id: 'seeker', label: '🔍 探求者', desc: '真理を求めて旅をする学者、知識欲が人より強く、本物を見極める眼を持つ。探査隰長として仕入れられることも。', personality: '好奇心旺盛で冷静、謎に魅せられると他を忘れる', coreDesire: '未知を明らかにし、世界の真姿を知る', coreFear: '無知のまま死ぬこと、重要な事実を見逃すこと', wound: '重要な真実を気づけないうちに誰かを失った', nameSamples: ['アキラ', 'ノエル', 'コウジ', 'スピカ', 'イグナツ'] },
    { id: 'protector', label: '🛡 守護者', desc: '仲間と弱者を守ることを使命とする倉、頭は柔軟だが身体は鋭く鋨えられている。騎士道や武術の心得あり。', personality: '誠実で勇敢、責任感が重い、さうさうそりゃうされる', coreDesire: '托された者を必ず生して帰す', coreFear: '自分の豍弱さで守るべきものを失うこと', wound: '以前守り切れず誰かを失った', nameSamples: ['ゲイル', 'レオン', 'アイダ', '三郎', 'ロイ'] },
    { id: 'healer', label: '✨ 治癒者', desc: '病と傷を癒すことに人生を捧げる者。薬草の知識 or 治癒魔法もしくは医術を修める。心も身体も見てしまう。', personality: '穏やかで忍耐強い、しかし誰かが傷つけられると鬼になる', coreDesire: 'この世から不必要な苦しみを減らす', coreFear: '手の及ばない者を見送ること', wound: '救えなかった者の記憶を背負う', nameSamples: ['スズナ', 'ジュリア', '七月', 'エッサ', 'さくら'] },
    { id: 'rebel', label: '🔥 反逆者', desc: '権力や伝統に反抵する者。誰かが決めたルールに従わず、自分の道を進む。剣も口も鋭い。', personality: '独立心強く反骨精神、人を挨拶はしないが打ち解けるのに時間がかかる', coreDesire: '自分の選択で生き、他者にもその自由をもたらす', coreFear: 'システムに吐き込まれ、何者でもなくなること', wound: '見せしめのために大切な人を許せなかった', nameSamples: ['レイ', 'ツバサ', '咲夜', 'シン', 'アキ'] },
    { id: 'mage', label: '🌟 魔術師', desc: '魔法、同限術、もしくはテクノロジーを操る者。人よりも学問に近しい面もある。思考が独特。', personality: '離脱的だが全力で追求するとスタミナ無限、謎を隠し事と見る', coreDesire: '未知のものを理解し、自分のものにする', coreFear: '他者の価値観で推し退けられ、思考をやめること', wound: '未熟な魔法で誰かを傷つけた', nameSamples: ['セリカ', 'ザック', '零', 'オフィーリア', 'サラス'] },
    { id: 'trickster', label: '🎭 道化師', desc: '軽妙な言動で周りをよく笑わせるが、その裏側に鮮やかな冷めさを勘ぐ者もいる。人間観察が鋭い。', personality: '陽気かつ鋭い、堆かためず、本心を洩らさない', coreDesire: '人を笑わせ、そしてその隣で生きる', coreFear: '本当の自分を見られ、拒絶されること', wound: '頭脱してもと人との街道に二度と交わらないと誓った', nameSamples: ['キロ', 'トキメ', '凪柳', 'ジル', 'ひより'] },
    { id: 'avenger', label: '⚖ 復讐者', desc: '過去の傷を背負い、重要な誰かを追う者。野心と罪悪感に引き裂かれている。誰より宇宙一髪の迷いがある。', personality: '陰鬱だが業りは上質、雠したターゲットには容赦なし', coreDesire: '複讐を果たし、魂を休める', coreFear: '復讐のサイクルに本当の自分を失うこと', wound: '世界を崩壊させた下手人の迸を見ても、逆护しが出る', nameSamples: ['クロエ', 'ダーク', '震', 'リアテリア', '雷'] },
    { id: 'wanderer', label: '🌦 流浪者', desc: 'どこにも属さず、風のように旅し続ける者。見てきたものは計り知れず、読みも言は逆、何を考えているか誠に不明。', personality: '静かで中立、來計と生活のため一点集中するとプロだがそれを誰にも語らない', coreDesire: '期待に肌されず見たいものを見、続ける', coreFear: '一つの場所、一つの人間関係に損とられること', wound: '根を下ろした者たちが一夜で消えていき魔法を見た', nameSamples: ['カケル', 'ダイ', '友', 'オリコ', 'イオン'] }
  ];
  function randName(arch){ var s = arch.nameSamples || ['名前']; return s[Math.floor(Math.random()*s.length)]; }
  function applyToHero(arch){
    if (typeof S === 'undefined' || !S || !S.cast) return false;
    if (!confirm('Hero を「' + arch.label + '」アーキタイプで上書きしますか？\n名前: ' + randName(arch) + ' / 既存 Hero の設定は失われます')) return false;
    S.cast.hero = { name: randName(arch), desc: arch.desc, personality: arch.personality, coreDesire: arch.coreDesire, coreFear: arch.coreFear, wound: arch.wound };
    try { if (S.save) (typeof S.saveD==='function'?S.saveD('features.applyToHero'):S.save()); } catch(_){}
    try { if (typeof UI !== 'undefined' && UI._renderHooks) UI._renderHooks.forEach(function(h){ try { h({}); } catch(_){} }); } catch(_){}
    return true;
  }
  function applyToNpc(arch){
    if (typeof S === 'undefined' || !S || !S.cast) return false;
    if (!S.cast.npcs) S.cast.npcs = [];
    if (S.cast.npcs.length >= 5){ alert('NPC は最大 5 名まで'); return false; }
    var id = String.fromCharCode(97 + S.cast.npcs.length);
    var npc = { id: id, name: randName(arch), desc: arch.desc, personality: arch.personality, coreDesire: arch.coreDesire, coreFear: arch.coreFear, wound: arch.wound };
    S.cast.npcs.push(npc);
    try { if (S.save) (typeof S.saveD==='function'?S.saveD('features.applyToNpc'):S.save()); } catch(_){}
    try { if (typeof UI !== 'undefined' && UI._renderHooks) UI._renderHooks.forEach(function(h){ try { h({}); } catch(_){} }); } catch(_){}
    return true;
  }
  function ensureStyles(){
    if (document.getElementById('v292Dfix42-style')) return;
    var style = document.createElement('style'); style.id = 'v292Dfix42-style';
    style.textContent = ['.v42-overlay{position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9998;display:flex;align-items:center;justify-content:center;font-family:"Hiragino Kaku Gothic ProN","Hiragino Sans","Yu Gothic UI",sans-serif}','.v42-modal{background:var(--s1,#111119);color:var(--tx,#e0dcf0);border:1px solid var(--border,rgba(139,118,240,.3));border-radius:8px;width:780px;max-width:96vw;max-height:88vh;display:flex;flex-direction:column;box-shadow:0 8px 32px rgba(0,0,0,.6)}','.v42-head{padding:14px 18px;border-bottom:1px solid var(--border,rgba(139,118,240,.2));display:flex;align-items:center;gap:10px}','.v42-head h2{margin:0;font-size:15px;color:var(--acc,#8b76f0);font-weight:600;flex:1}','.v42-close{background:none;border:none;color:var(--dim,#888);font-size:18px;cursor:pointer;padding:4px 8px;border-radius:4px}','.v42-close:hover{background:var(--s2,#17172a);color:var(--tx)}','.v42-body{flex:1;overflow:auto;padding:14px 18px}','.v42-intro{font-size:11px;color:var(--dim,#888);line-height:1.6;margin-bottom:14px;padding:8px 10px;background:var(--bg,#09090f);border-radius:4px;border-left:3px solid var(--acc,#8b76f0)}','.v42-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}','.v42-card{background:var(--bg,#09090f);border:1px solid var(--border,rgba(139,118,240,.15));border-radius:6px;padding:12px;display:flex;flex-direction:column;gap:8px}','.v42-card:hover{border-color:var(--acc,#8b76f0)}','.v42-title{font-size:14px;font-weight:600;color:var(--tx,#e0dcf0)}','.v42-desc{font-size:11px;color:var(--dim,#888);line-height:1.5}','.v42-meta{font-size:10px;color:var(--dim,#888);font-style:italic}','.v42-actions{display:flex;gap:6px;margin-top:6px}','.v42-btn{flex:1;background:var(--s2,#17172a);color:var(--tx);border:1px solid var(--border,rgba(139,118,240,.2));border-radius:4px;padding:6px 8px;font-size:11px;cursor:pointer;font-family:inherit}','.v42-btn:hover{background:var(--acc,#8b76f0);color:#fff;border-color:var(--acc)}','.v42-btn-primary{background:var(--acc,#8b76f0);color:#fff;border-color:var(--acc)}'].join('\n');
    document.head.appendChild(style);
  }
  function escAttr(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function escHtml(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function renderWizard(){
    closeWizard(); ensureStyles();
    var overlay = document.createElement('div'); overlay.className = 'v42-overlay'; overlay.id = 'v42-overlay';
    overlay.addEventListener('click', function(e){ if (e.target === overlay) closeWizard(); });
    var modal = document.createElement('div'); modal.className = 'v42-modal';
    var html = ['<div class="v42-head"><h2>🧬 キャラクター生成 wizard</h2><button class="v42-close" id="v42-close-x">×</button></div><div class="v42-body">'];
    html.push('<div class="v42-intro">archetype を選んで <b>Hero に適用</b> (上書き) or <b>NPC に追加</b>。名前はサンプルからランダム、後で 設定 で編集可能。</div>');
    html.push('<div class="v42-grid">');
    ARCHETYPES.forEach(function(arch){
      html.push('<div class="v42-card" data-id="' + escAttr(arch.id) + '"><div class="v42-title">' + escHtml(arch.label) + '</div><div class="v42-desc">' + escHtml(arch.desc) + '</div><div class="v42-meta">名前例: ' + arch.nameSamples.join(' / ') + '</div><div class="v42-actions"><button class="v42-btn v42-btn-primary" data-act="hero" data-id="' + escAttr(arch.id) + '">Hero に適用</button><button class="v42-btn" data-act="npc" data-id="' + escAttr(arch.id) + '">NPC に追加</button></div></div>');
    });
    html.push('</div></div>');
    modal.innerHTML = html.join(''); overlay.appendChild(modal); document.body.appendChild(overlay);
    document.getElementById('v42-close-x').addEventListener('click', closeWizard);
    modal.addEventListener('click', function(e){
      var t = e.target.closest('button'); if (!t || !t.dataset || !t.dataset.act) return;
      var arch = ARCHETYPES.find(function(x){ return x.id === t.dataset.id; }); if (!arch) return;
      if (t.dataset.act === 'hero'){ if (applyToHero(arch)) closeWizard(); }
      else if (t.dataset.act === 'npc'){ if (applyToNpc(arch)){ alert('NPC「' + arch.label + '」を追加しました'); closeWizard(); } }
    });
  }
  function closeWizard(){ var ov = document.getElementById('v42-overlay'); if (ov && ov.parentNode) ov.parentNode.removeChild(ov); }
  function injectTopbarButton(){
    if (document.getElementById('v42-topbar-btn')) return true;
    var anchor = document.getElementById('v41-topbar-btn') || document.getElementById('v40-topbar-btn') || document.getElementById('v30-topbar-btn');
    if (!anchor){ var allBtns = document.querySelectorAll('button'); for (var i = 0; i < allBtns.length; i++){ if ((allBtns[i].textContent || '').indexOf('設定') >= 0){ anchor = allBtns[i]; break; } } }
    if (!anchor) return false;
    var btn = document.createElement('button');
    btn.id = 'v42-topbar-btn'; btn.className = 'v30-topbar-btn';
    btn.textContent = '🧬 キャラ生成'; btn.title = 'キャラクター生成 wizard';
    btn.style.cssText = 'background:var(--s2,#17172a);color:var(--tx,#e0dcf0);border:1px solid var(--border,rgba(139,118,240,.3));border-radius:6px;padding:6px 10px;font-size:13px;cursor:pointer;margin-right:8px;font-family:inherit';
    btn.addEventListener('click', renderWizard);
    anchor.parentNode.insertBefore(btn, anchor);
    return true;
  }
  function init(){
    if (injectTopbarButton()){ window.__v292Dfix42Active = true; console.log(TAG, 'installed - ' + ARCHETYPES.length + ' archetypes'); return; }
    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      if (injectTopbarButton()){ clearInterval(iv); window.__v292Dfix42Active = true; console.log(TAG, 'installed (deferred ' + tries + ')'); }
      else if (tries > 80){ clearInterval(iv); console.warn(TAG, 'gave up'); }
    }, 200);
  }
  setInterval(function(){
    if (window.__v292Dfix42Active && !document.getElementById('v42-topbar-btn')){ if (injectTopbarButton()) console.log(TAG, 'btn reinjected'); }
  }, 5000);
  window.__v292Dfix42 = { openWizard: renderWizard, closeWizard: closeWizard, applyToHero: applyToHero, applyToNpc: applyToNpc, ARCHETYPES: ARCHETYPES };
  init();
})();


/* v292Dfix43: シーン画像生成 (背景イラスト)
 * Phase 4-C: 各 turn の narrative から Pollinations で scene 画像を生成
 * topbar 「🖤 描写画」トグル、UI._renderHooks で .turn に <img> を inject
 * fix22 avatar gen と同じ Pollinations API、turn idx を seed に使うことでキャッシュ
 */
(function v292Dfix43(){
  if (window.__v292Dfix43Active) return;
  var TAG = '[v292Dfix43]';
  var STORAGE_KEY = 'chr6_v43_scene_enabled';
  function isEnabled(){ try { return localStorage.getItem(STORAGE_KEY) === 'true'; } catch(_){ return false; } }
  function setEnabled(b){ try { localStorage.setItem(STORAGE_KEY, b ? 'true' : 'false'); } catch(_){} }
  function buildPrompt(narrative, scene){
    var src = '';
    if (typeof narrative === 'string') src = narrative;
    else if (Array.isArray(narrative)){
      for (var i = 0; i < narrative.length; i++){
        var n = narrative[i];
        if (typeof n === 'string') src += n + ' ';
        else if (n && typeof n === 'object' && typeof n.text === 'string') src += n.text + ' ';
        if (src.length > 200) break;
      }
    }
    src = src.replace(/「[^」]*」/g, '').slice(0, 120).trim();
    var sceneHint = scene && (scene.loc || scene.tone) ? (scene.loc || '') + ' ' + (scene.tone || '') : '';
    return 'cinematic illustration, ' + sceneHint + ', ' + src + ', atmospheric, detailed, no text, no people focus';
  }
  function urlFor(turnIdx, narrative, scene){
    var prompt = buildPrompt(narrative, scene);
    var encoded = encodeURIComponent(prompt);
    return 'https://image.pollinations.ai/prompt/' + encoded + '?width=512&height=288&seed=' + (turnIdx + 100) + '&nologo=true&model=flux';
  }
  function injectImages(){
    if (!isEnabled()) return;
    var st = (typeof S !== 'undefined' && S) ? S : null;
    if (!st || !Array.isArray(st.turns)) return;
    var story = document.getElementById('story');
    if (!story) return;
    var turnEls = Array.from(story.querySelectorAll(':scope > .turn'));
    turnEls.forEach(function(el, idx){
      if (el.dataset.v43imgDone === 'true') return;
      var t = st.turns[idx]; if (!t) return;
      var img = document.createElement('img');
      img.className = 'v43-scene-img';
      img.src = urlFor(idx, t.narrative, st.scene);
      img.alt = 'scene';
      img.style.cssText = 'width:100%;max-width:512px;height:auto;border-radius:6px;margin:8px 0;display:block;border:1px solid var(--border,rgba(139,118,240,.2));loading:lazy';
      img.loading = 'lazy';
      // insert after first child (header)
      var firstChild = el.firstElementChild;
      if (firstChild) firstChild.insertAdjacentElement('afterend', img);
      else el.insertBefore(img, el.firstChild);
      el.dataset.v43imgDone = 'true';
    });
  }
  function removeImages(){
    var story = document.getElementById('story'); if (!story) return;
    Array.from(story.querySelectorAll('.v43-scene-img')).forEach(function(im){ im.parentNode && im.parentNode.removeChild(im); });
    Array.from(story.querySelectorAll('.turn')).forEach(function(t){ delete t.dataset.v43imgDone; });
  }
  function installRenderHook(){
    try {
      var UI = (0, eval)('typeof UI !== "undefined" ? UI : null');
      if (!UI || !Array.isArray(UI._renderHooks)) return false;
      if (UI._renderHooks.__v292Dfix43) return true;
      UI._renderHooks.push(function v43Hook(){ try { setTimeout(injectImages, 100); } catch(_){} });
      UI._renderHooks.__v292Dfix43 = true;
      return true;
    } catch(e){ return false; }
  }
  function injectTopbarButton(){
    if (document.getElementById('v43-topbar-btn')) return true;
    var anchor = document.getElementById('v42-topbar-btn') || document.getElementById('v41-topbar-btn') || document.getElementById('v30-topbar-btn');
    if (!anchor){ var allBtns = document.querySelectorAll('button'); for (var i = 0; i < allBtns.length; i++){ if ((allBtns[i].textContent || '').indexOf('設定') >= 0){ anchor = allBtns[i]; break; } } }
    if (!anchor) return false;
    var btn = document.createElement('button');
    btn.id = 'v43-topbar-btn'; btn.className = 'v30-topbar-btn';
    function updateLabel(){ btn.textContent = isEnabled() ? '🖼 描写画 ON' : '🖼 描写画'; btn.title = isEnabled() ? 'シーン画像生成 ON (クリックで OFF)' : 'シーン画像生成 OFF (クリックで ON)'; }
    updateLabel();
    btn.style.cssText = 'background:var(--s2,#17172a);color:var(--tx,#e0dcf0);border:1px solid var(--border,rgba(139,118,240,.3));border-radius:6px;padding:6px 10px;font-size:13px;cursor:pointer;margin-right:8px;font-family:inherit';
    btn.addEventListener('click', function(){
      var was = isEnabled(); setEnabled(!was); updateLabel();
      if (!was){ if (confirm('シーン画像生成を ON にします。Pollinations API を turn ごとに呼び出します (無料、但 1-3 秒/img)。進める？')){ injectImages(); } else { setEnabled(false); updateLabel(); } }
      else { removeImages(); }
    });
    anchor.parentNode.insertBefore(btn, anchor);
    return true;
  }
  function init(){
    if (installRenderHook() && injectTopbarButton()){
      window.__v292Dfix43Active = true;
      if (isEnabled()) setTimeout(injectImages, 500);
      console.log(TAG, 'installed - scene image generation', (isEnabled() ? 'ON' : 'OFF'));
      return;
    }
    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      if (installRenderHook() && injectTopbarButton()){ clearInterval(iv); window.__v292Dfix43Active = true; if (isEnabled()) setTimeout(injectImages, 500); console.log(TAG, 'installed (deferred ' + tries + ')'); }
      else if (tries > 80){ clearInterval(iv); console.warn(TAG, 'gave up'); }
    }, 200);
  }
  setInterval(function(){
    if (window.__v292Dfix43Active){
      if (!document.getElementById('v43-topbar-btn')){ if (injectTopbarButton()) console.log(TAG, 'btn reinjected'); }
      try { var UI = (0, eval)('typeof UI !== "undefined" ? UI : null'); if (UI && Array.isArray(UI._renderHooks) && !UI._renderHooks.__v292Dfix43){ installRenderHook(); } } catch(_){}
    }
  }, 5000);
  window.__v292Dfix43 = { isEnabled: isEnabled, setEnabled: setEnabled, injectImages: injectImages, removeImages: removeImages, urlFor: urlFor, buildPrompt: buildPrompt };
  init();
})();


/* v292Dfix44: JSON parse 失敗時の dialogue 救出
 * Hermes JSON が壊れた時に raw text から {type:"dialogue",speaker,text} を regex 抽出して会話ログに追加
 */
(function v292Dfix44(){
  if (window.__v292Dfix44Active) return;
  var TAG = '[v292Dfix44]';
  function extractJsonDialogues(text){
    if (!text || typeof text !== 'string') return [];
    var out = [];
    var rx = /\{\s*\\?"?type\\?"?\s*:\s*\\?"dialogue\\?"\s*,\s*\\?"?speaker\\?"?\s*:\s*\\?"([^"\\]+)\\?"\s*,\s*\\?"?text\\?"?\s*:\s*\\?"([^"]+?)\\?"\s*\}/g;
    var m;
    while ((m = rx.exec(text))){
      var sp = (m[1] || '').trim();
      var tx = (m[2] || '').trim().replace(/\\n/g, '\n');
      if (sp && tx) out.push({ speaker: sp, text: tx });
    }
    return out;
  }
  function getNarrText(narrative){
    if (typeof narrative === 'string') return narrative;
    if (Array.isArray(narrative)){
      var s = '';
      for (var i = 0; i < narrative.length; i++){
        var n = narrative[i];
        if (typeof n === 'string') s += n + '\n';
        else if (n && typeof n === 'object' && typeof n.text === 'string') s += n.text + '\n';
      }
      return s;
    }
    return '';
  }
  function castInfo(){
    var st = (typeof S !== 'undefined' && S) ? S : null;
    if (!st || !st.cast) return { hero: null, members: [] };
    var members = [];
    if (st.cast.hero && st.cast.hero.name) members.push(st.cast.hero);
    if (Array.isArray(st.cast.npcs)) st.cast.npcs.forEach(function(n){ if (n && n.name) members.push(n); });
    return { hero: st.cast.hero || null, members: members };
  }
  function escHtml(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function addCard(speaker, text, stream){
    var ci = castInfo();
    var isHero = !!(ci.hero && ci.hero.name === speaker);
    var avatarUrl = '';
    for (var i = 0; i < ci.members.length; i++){
      if (ci.members[i].name === speaker && ci.members[i].avatar){ avatarUrl = ci.members[i].avatar; break; }
    }
    var card = document.createElement('div');
    card.className = 'v292-dlg-card' + (isHero ? ' hero-card' : '');
    card.setAttribute('data-v44-rescued', 'true');
    var avHtml = avatarUrl ? '<img src="' + escHtml(avatarUrl) + '" alt="' + escHtml(speaker) + '" loading="lazy" onerror="this.parentNode.textContent=String.fromCharCode(63)">' : '?';
    card.innerHTML = '<div class="dlg-av">' + avHtml + '</div><div class="dlg-body"><div class="dlg-name">' + escHtml(speaker || '???') + '</div><div class="dlg-text">' + escHtml(text) + '</div></div>';
    stream.appendChild(card);
  }
  function rescueMissingDialogues(){
    var stream = document.getElementById('dialogue-stream');
    if (!stream) return 0;
    var st = (typeof S !== 'undefined' && S) ? S : null;
    if (!st || !Array.isArray(st.turns) || !st.turns.length) return 0;
    var allFragments = [];
    st.turns.forEach(function(t){
      if (!t || !t.narrative) return;
      var txt = getNarrText(t.narrative);
      var frags = extractJsonDialogues(txt);
      frags.forEach(function(f){ allFragments.push(f); });
    });
    if (!allFragments.length) return 0;
    var existingTexts = Array.from(stream.querySelectorAll('.v292-dlg-card .dlg-text')).map(function(el){ return el.textContent.trim(); });
    var added = 0;
    allFragments.forEach(function(f){
      if (existingTexts.indexOf(f.text) >= 0) return;
      addCard(f.speaker, f.text, stream);
      existingTexts.push(f.text);
      added++;
    });
    if (added > 0) console.log(TAG, 'rescued ' + added + ' missing dialogue(s)');
    return added;
  }
  function getUIRef(){ try { return (0, eval)('typeof UI !== "undefined" ? UI : null'); } catch(_){ return null; } }
  function installHook(){
    var UI = getUIRef(); if (!UI || !Array.isArray(UI._renderHooks)) return false;
    if (UI._renderHooks.__v292Dfix44) return true;
    UI._renderHooks.push(function dialogueLayoutHookV44(){ try { setTimeout(rescueMissingDialogues, 60); } catch(_){} });
    UI._renderHooks.__v292Dfix44 = true;
    return true;
  }
  function init(){
    if (installHook()){ try { rescueMissingDialogues(); } catch(_){} window.__v292Dfix44Active = true; console.log(TAG, 'installed'); return; }
    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      if (installHook()){ clearInterval(iv); try { rescueMissingDialogues(); } catch(_){} window.__v292Dfix44Active = true; console.log(TAG, 'installed (deferred ' + tries + ')'); }
      else if (tries > 80){ clearInterval(iv); console.warn(TAG, 'gave up'); }
    }, 200);
  }
  setInterval(function(){
    if (window.__v292Dfix44Active){
      var UI = getUIRef();
      if (UI && Array.isArray(UI._renderHooks) && !UI._renderHooks.__v292Dfix44){ installHook(); console.log(TAG, 'hook reinstalled'); }
    }
  }, 5000);
  window.__v292Dfix44 = { rescueMissingDialogues: rescueMissingDialogues, extractJsonDialogues: extractJsonDialogues };
  init();
})();

/* v292Dfix45: 物語推進力 prompt 強化
 * AI が描写だけで turn 消費 / NPC 背景化 / dialogue 無し を改善
 * system prompt に「毎 turn dialogue 必須 / NPC 能動 / 矛盾防止」addendum を push
 */
(function v292Dfix45(){
  if (window.__v292Dfix45Active) return;
  var TAG = '[v292Dfix45]';
  function sysExt(ctx){
    try {
      var add = '\n\n【物語推進ルール (重要)】\n' +
        '1. **毎 turn で最低 1 つ dialogue を含める** — 描写だけで終わらせない。主人公独白/NPC反応/呟き何でも良い。形式: {"type":"dialogue","speaker":"<cast の name>","text":"<セリフ>"}\n' +
        '2. **NPC を背景化させない** — 主人公以外のキャラも能動的に動く・発言する・反応する。「無言で見ている」だけにしない。各 NPC の personality/coreDesire/coreFear を踏まえた言動を引き出す\n' +
        '3. **状況を前進させる** — atmospheric な描写の連続で turn を消費しない。1 turn で必ず: 状況変化 (誰かが動く/新事象/緊張変化) を 1 つ以上\n' +
        '4. **矛盾防止** — これまでの経緯と矛盾する展開を書かない。キャラの coreDesire/coreFear に反する行動を不自然に取らせない。既存の関係性を急変させない\n' +
        '5. **speaker 名は cast の name と完全一致** — 苗字省略・あだ名禁止。不明な speaker は出さない';
      return ctx.sys + add;
    } catch(e){ return ctx.sys; }
  }
  function installPlannerExt(){
    if (typeof window.Planner === 'undefined' || !window.Planner) return false;
    window.Planner._extensions = window.Planner._extensions || [];
    if (window.Planner._extensions.__v292Dfix45) return true;
    window.Planner._extensions.push(sysExt); window.Planner._extensions.__v292Dfix45 = true;
    return true;
  }
  function init(){
    if (installPlannerExt()){ window.__v292Dfix45Active = true; console.log(TAG, 'installed'); return; }
    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      if (installPlannerExt()){ clearInterval(iv); window.__v292Dfix45Active = true; console.log(TAG, 'installed (deferred ' + tries + ')'); }
      else if (tries > 80){ clearInterval(iv); console.warn(TAG, 'gave up'); }
    }, 200);
  }
  setInterval(function(){
    if (window.__v292Dfix45Active && window.Planner && window.Planner._extensions && !window.Planner._extensions.__v292Dfix45){
      if (installPlannerExt()) console.log(TAG, 'sysExt reinstalled');
    }
  }, 5000);
  window.__v292Dfix45 = { reinstall: installPlannerExt };
  init();
})();

/* v292Dfix46: topbar アイコン削減
 * manual-entry panel ボタンを CSS で hide、API は window.__v292Dfix* に残す
 */
(function v292Dfix46(){
  if (window.__v292Dfix46Active) return;
  var TAG = '[v292Dfix46]';
  var STYLE_ID = 'v292Dfix46-style';
  function inject(){
    if (document.getElementById(STYLE_ID)) return true;
    var style = document.createElement('style'); style.id = STYLE_ID;
    style.textContent = '#v34-topbar-btn,#v35-topbar-btn,#v36-topbar-btn,#v37-topbar-btn,#v38-topbar-btn,#v39-topbar-btn,#v40-topbar-btn,#v43-topbar-btn { display: none !important; }';
    document.head.appendChild(style); return true;
  }
  function init(){ if (inject()){ window.__v292Dfix46Active = true; console.log(TAG, 'installed - 8 manual-entry buttons hidden'); } }
  setInterval(function(){ if (window.__v292Dfix46Active && !document.getElementById(STYLE_ID)){ if (inject()) console.log(TAG, 'style reinjected'); } }, 5000);
  window.__v292Dfix46 = { show: function(){ var s = document.getElementById(STYLE_ID); if (s) s.parentNode.removeChild(s); }, hide: function(){ inject(); } };
  init();
})();


/* v292Dfix47: fix44 拡張 — 壊れ JSON (empty key) 形式 dialogue 救出
 * 実機で Hermes が {"":"","":"speaker","":"text"} 形式で出してるので fix44 regex で拾えない。fix47 で キー名空の壊れ pattern にもマッチするれて追加 regex を実装。cast 名フィルタで false positive 防止。
 */
(function v292Dfix47(){
  if (window.__v292Dfix47Active) return;
  var TAG = '[v292Dfix47]';
  function castNames(){
    try { var st = (typeof S !== 'undefined' && S) ? S : null; if (!st || !st.cast) return [];
      var out = []; if (st.cast.hero && st.cast.hero.name) out.push(String(st.cast.hero.name).trim());
      if (Array.isArray(st.cast.npcs)) st.cast.npcs.forEach(function(n){ if (n && n.name) out.push(String(n.name).trim()); });
      return out.filter(function(n){ return !!n; });
    } catch(_){ return []; }
  }
  function extractBrokenDialogues(text){
    if (!text || typeof text !== 'string') return [];
    var names = castNames(); if (!names.length) return [];
    var nameSet = {}; names.forEach(function(n){ nameSet[n] = true; });
    var out = [];
    var rx = /\{\s*\\?"\\?"\s*:\s*\\?"([^"\\]*?)\\?"\s*,\s*\\?"\\?"\s*:\s*\\?"([^"\\]+?)\\?"\s*,\s*\\?"\\?"\s*:\s*\\?"([^"]+?)\\?"\s*\}/g;
    var m;
    while ((m = rx.exec(text))){
      var sp = (m[2] || '').trim();
      var tx = (m[3] || '').trim().replace(/\\n/g, '\n');
      if (sp && tx && nameSet[sp]) out.push({ speaker: sp, text: tx });
    }
    return out;
  }
  function extractRobustDialogues(text){
    if (!text || typeof text !== 'string') return [];
    var names = castNames(); if (!names.length) return [];
    var nameSet = {}; names.forEach(function(n){ nameSet[n] = true; });
    var out = [];
    var rx = /\{[^{}]*?speaker\s*:\s*\\?"([^"\\]+?)\\?"[^{}]*?text\s*:\s*\\?"([^"]+?)\\?"[^{}]*?\}/g;
    var m;
    while ((m = rx.exec(text))){
      var sp = (m[1] || '').trim();
      var tx = (m[2] || '').trim().replace(/\\n/g, '\n');
      if (sp && tx && nameSet[sp]) out.push({ speaker: sp, text: tx });
    }
    return out;
  }
  function getNarrText(narrative){
    if (typeof narrative === 'string') return narrative;
    if (Array.isArray(narrative)){
      var s = '';
      for (var i = 0; i < narrative.length; i++){
        var n = narrative[i];
        if (typeof n === 'string') s += n + '\n';
        else if (n && typeof n === 'object' && typeof n.text === 'string') s += n.text + '\n';
      }
      return s;
    }
    return '';
  }
  function castInfo(){
    var st = (typeof S !== 'undefined' && S) ? S : null;
    if (!st || !st.cast) return { hero: null, members: [] };
    var members = [];
    if (st.cast.hero && st.cast.hero.name) members.push(st.cast.hero);
    if (Array.isArray(st.cast.npcs)) st.cast.npcs.forEach(function(n){ if (n && n.name) members.push(n); });
    return { hero: st.cast.hero || null, members: members };
  }
  function escHtml(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function addCard(speaker, text, stream){
    var ci = castInfo();
    var isHero = !!(ci.hero && ci.hero.name === speaker);
    var avatarUrl = '';
    for (var i = 0; i < ci.members.length; i++){
      if (ci.members[i].name === speaker && ci.members[i].avatar){ avatarUrl = ci.members[i].avatar; break; }
    }
    var card = document.createElement('div');
    card.className = 'v292-dlg-card' + (isHero ? ' hero-card' : '');
    card.setAttribute('data-v47-rescued', 'true');
    var avHtml = avatarUrl ? '<img src="' + escHtml(avatarUrl) + '" alt="' + escHtml(speaker) + '" loading="lazy" onerror="this.parentNode.textContent=String.fromCharCode(63)">' : '?';
    card.innerHTML = '<div class="dlg-av">' + avHtml + '</div><div class="dlg-body"><div class="dlg-name">' + escHtml(speaker) + '</div><div class="dlg-text">' + escHtml(text) + '</div></div>';
    stream.appendChild(card);
  }
  function rescueBrokenJsonDialogues(){
    var stream = document.getElementById('dialogue-stream'); if (!stream) return 0;
    var st = (typeof S !== 'undefined' && S) ? S : null; if (!st || !Array.isArray(st.turns) || !st.turns.length) return 0;
    var allFragments = [];
    st.turns.forEach(function(t){
      if (!t || !t.narrative) return;
      var txt = getNarrText(t.narrative);
      var f1 = extractBrokenDialogues(txt);
      var f2 = extractRobustDialogues(txt);
      f1.concat(f2).forEach(function(f){ allFragments.push(f); });
    });
    if (!allFragments.length) return 0;
    var existingTexts = Array.from(stream.querySelectorAll('.v292-dlg-card .dlg-text')).map(function(el){ return el.textContent.trim(); });
    var added = 0;
    allFragments.forEach(function(f){
      if (existingTexts.indexOf(f.text) >= 0) return;
      addCard(f.speaker, f.text, stream);
      existingTexts.push(f.text);
      added++;
    });
    if (added > 0) console.log(TAG, 'rescued ' + added + ' missing dialogue(s) from broken JSON');
    return added;
  }
  function getUIRef(){ try { return (0, eval)('typeof UI !== "undefined" ? UI : null'); } catch(_){ return null; } }
  function installHook(){
    var UI = getUIRef(); if (!UI || !Array.isArray(UI._renderHooks)) return false;
    if (UI._renderHooks.__v292Dfix47) return true;
    UI._renderHooks.push(function dialogueLayoutHookV47(){ try { setTimeout(rescueBrokenJsonDialogues, 80); } catch(_){} });
    UI._renderHooks.__v292Dfix47 = true;
    return true;
  }
  function init(){
    if (installHook()){ try { rescueBrokenJsonDialogues(); } catch(_){} window.__v292Dfix47Active = true; console.log(TAG, 'installed'); return; }
    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      if (installHook()){ clearInterval(iv); try { rescueBrokenJsonDialogues(); } catch(_){} window.__v292Dfix47Active = true; console.log(TAG, 'installed (deferred ' + tries + ')'); }
      else if (tries > 80){ clearInterval(iv); console.warn(TAG, 'gave up'); }
    }, 200);
  }
  setInterval(function(){
    if (window.__v292Dfix47Active){
      var UI = getUIRef();
      if (UI && Array.isArray(UI._renderHooks) && !UI._renderHooks.__v292Dfix47){ installHook(); console.log(TAG, 'hook reinstalled'); }
    }
  }, 5000);
  window.__v292Dfix47 = { rescueBrokenJsonDialogues: rescueBrokenJsonDialogues, extractBrokenDialogues: extractBrokenDialogues, extractRobustDialogues: extractRobustDialogues };
  init();
})();


/* v292Dfix49: JSON 残骸 narrative cleaner
 * fix48 で parsePlan の TypeError は解消したが、Hermes 4 が JSON parse 失敗時、
 * fallback 経路で raw text が 1 本の巨大文字列として narrative に格納される。
 * 言語フィルタで英字は消えるが JSON 構文 ("," "{":""}" 等) は残る。
 * これにより extractDialoguesEnhanced の Pattern E ([」]\s*NAMEはverb) が
 * "," を吞めず 0 件抽出 → 会話ログ panel が空 + narrative panel に JSON 残骸露出。
 *
 * 対策: Planner._parseExtensions の position 0 に preprocessor を unshift。
 * JSON 残骸密度 5%+ の行を検出 → "," で split → 両端 JSON 文字 strip
 * → 日本語含むフラグメントだけ残す + branchCandidate label (DO)/()/(SAY)/(STORY)/(TALK) も除去。
 * 通常 (parse 成功時) narrative は ratio < 5% で完全 no-op。
 */
(function v292Dfix49(){
  if (window.__v292Dfix49Active) return;
  var TAG = '[v292Dfix49]';

  function cleanJsonGarbageOnLine(line) {
    if (typeof line !== 'string') return [line];
    var jsonChars = (line.match(/["{}\[\]]/g) || []).length;
    var ratio = jsonChars / Math.max(1, line.length);
    if (ratio < 0.05) return [line];
    var fragments = line
      .split(/"\s*,\s*"/g)
      .map(function(f) { return f.replace(/^[{}\[\]":,\s]+|[{}\[\]":,\s]+$/g, ''); })
      .filter(function(f) { return f && /[぀-ゟ゠-ヿ]/.test(f) && f.length >= 2; })
      .filter(function(f) {
        var t = f.trim();
        return !/\((?:DO|SAY|STORY|TALK)?\)\s*$/.test(t);
      });
    return fragments.length ? fragments : [line];
  }

  function cleanPlanNarrative(plan, meta) {
    try {
      if (!plan || !Array.isArray(plan.narrative)) return plan;
      var out = [];
      var rescued = 0;
      for (var i = 0; i < plan.narrative.length; i++) {
        var line = plan.narrative[i];
        if (typeof line !== 'string') { out.push(line); continue; }
        var jsonChars = (line.match(/["{}\[\]]/g) || []).length;
        var ratio = jsonChars / Math.max(1, line.length);
        if (ratio < 0.05) { out.push(line); continue; }
        var fragments = cleanJsonGarbageOnLine(line);
        if (fragments.length > 1 || (fragments.length === 1 && fragments[0] !== line)) rescued++;
        for (var j = 0; j < fragments.length; j++) out.push(fragments[j]);
      }
      if (rescued > 0) console.log(TAG, 'rescued', rescued, 'JSON-garbage line(s) →', out.length, 'fragments');
      plan.narrative = out;
      return plan;
    } catch (e) {
      console.warn(TAG, 'parse ext err:', e && e.message);
      return plan;
    }
  }

  function install() {
    var P = window.Planner;
    if (!P || !Array.isArray(P._parseExtensions)) return false;
    if (P._parseExtensions.__v292Dfix49) return true;
    P._parseExtensions.unshift(cleanPlanNarrative);
    P._parseExtensions.__v292Dfix49 = true;
    console.log(TAG, 'installed (parseExt position 0 of', P._parseExtensions.length, ')');
    return true;
  }

  if (!install()) {
    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      if (install()) { clearInterval(iv); window.__v292Dfix49Active = true; }
      else if (tries > 80) { clearInterval(iv); console.warn(TAG, 'gave up'); }
    }, 200);
  } else {
    window.__v292Dfix49Active = true;
  }

  setInterval(function(){
    var P = window.Planner;
    if (!P || !Array.isArray(P._parseExtensions)) return;
    if (!P._parseExtensions.__v292Dfix49 || P._parseExtensions.indexOf(cleanPlanNarrative) < 0) {
      P._parseExtensions.unshift(cleanPlanNarrative);
      P._parseExtensions.__v292Dfix49 = true;
      console.log(TAG, 'reinstalled');
    }
  }, 5000);

  window.__v292Dfix49 = {
    cleanJsonGarbageOnLine: cleanJsonGarbageOnLine,
    cleanPlanNarrative: cleanPlanNarrative
  };
})();

  // =====================================================================
  // v292Dfix50: Natural Conversation Architecture (自然な会話アーキテクチャ)
  // ---------------------------------------------------------------------
  // 目的: NPC との対話を「単発反応」から「会話のラリー」に進化させる。
  //       Hermes 4 405B の構造化指示への追従性を活かし、system prompt に
  //       (A) Voice Signature, (B) NPC 主導性, (C) サブテキスト,
  //       (D) 連鎖反応, (E) 会話フック の 5 要素を明示的に注入する。
  //
  // 既存 fix12～49 とは独立(__v292Dfix50Active フラグで idempotent)。
  // Planner._extensions に push する純粋な hook(Planner.build を wrap しない)。
  // =====================================================================
  (function(){
    if (window.__v292Dfix50Active) return;
    window.__v292Dfix50Active = true;
    var TAG = '[v292Dfix50]';
    var MARKER = '【自然な会話アーキテクチャ v292Dfix50】';

    // ----- A. Voice Signature ----------------------------------------
    // desc から声紋を heuristic に推定。明示値があればそれを尊重。
    function deriveVoiceSignature(name, desc){
      var d = String(desc || '');
      var sig = {
        formality: '混在',
        speech_tics: [],
        vocabulary: '普通',
        sentence_length: '普通',
        emotional_default: '中立'
      };
      // formality
      if (/敬語|丁寧|執事|騎士|貴族|令嬢|王女|王子|司祭|軍人|司令官|教官/.test(d)) sig.formality = '敬語';
      else if (/タメ口|乱暴|無頼|無頼漢|不良|盗賊|盗っ人|傭兵|子供|幼/.test(d)) sig.formality = 'タメ口';
      // vocabulary
      if (/学者|博士|魔術師|賢者|司書|錬金術師|学院/.test(d)) sig.vocabulary = '学術的';
      else if (/兵|軍|戦士|傭兵|騎士団/.test(d)) sig.vocabulary = '軍人風';
      else if (/子供|幼|少年|少女|童|わんぱく/.test(d)) sig.vocabulary = '子供っぽい';
      else if (/大人|長|老|村長|族長|爺|婆/.test(d)) sig.vocabulary = '大人びてる';
      // sentence_length
      if (/口数少|寡黙|無口|寡言/.test(d)) sig.sentence_length = '短い';
      else if (/饒舌|話好き|おしゃべり|多弁/.test(d)) sig.sentence_length = '長い';
      // emotional_default
      if (/怯え|不安|内気|気弱|引っ込み|オドオド/.test(d)) sig.emotional_default = '怯え';
      else if (/冷静|沈着|無表情|クール|冷淡/.test(d)) sig.emotional_default = '冷静';
      else if (/明る|快活|元気|陽気|無邪気/.test(d)) sig.emotional_default = '快活';
      else if (/皮肉|嫌味|斜に構|シニカル/.test(d)) sig.emotional_default = '皮肉';
      else if (/激し|怒|短気|猛/.test(d)) sig.emotional_default = '激情';
      // speech_tics
      if (/恥ずか|内気|気弱|オドオド/.test(d)) sig.speech_tics.push('……っ', 'あの');
      if (/陽気|無邪気/.test(d)) sig.speech_tics.push('えへへ');
      if (/老人|爺|婆|長老/.test(d)) sig.speech_tics.push('じゃ', 'のう');
      if (/軍人|戦士|騎士/.test(d)) sig.speech_tics.push('了解した', '承知');
      if (/学者|博士|魔術師/.test(d)) sig.speech_tics.push('つまり', 'すなわち');
      if (/皮肉|斜に構/.test(d)) sig.speech_tics.push('ふん', 'へえ');
      if (sig.speech_tics.length === 0) sig.speech_tics = ['—(特有の口癖なし)'];
      return sig;
    }

    function ensureVoiceSignature(ch){
      if (!ch) return null;
      // 既に詳細が設定されているなら尊重(ユーザ手動上書き対応)
      var existing = ch.voice_signature;
      if (existing && existing.formality && existing.vocabulary
          && existing.sentence_length && existing.emotional_default
          && Array.isArray(existing.speech_tics) && existing.speech_tics.length > 0){
        return existing;
      }
      var derived = deriveVoiceSignature(ch.name, ch.desc);
      // マージ: existing で部分指定がある場合は優先
      if (existing && typeof existing === 'object'){
        ['formality','vocabulary','sentence_length','emotional_default'].forEach(function(k){
          if (existing[k]) derived[k] = existing[k];
        });
        if (Array.isArray(existing.speech_tics) && existing.speech_tics.length){
          derived.speech_tics = existing.speech_tics.slice();
        }
      }
      ch.voice_signature = derived;
      return derived;
    }

    function formatVoiceBlock(roster){
      if (!roster || !roster.length) return '';
      var lines = ['【キャラクター声紋(Voice Signature)】'];
      lines.push('各キャラ固有の話し方を必ず保つこと。話者を変えたら声紋も切り替える。');
      roster.forEach(function(ch){
        var sig = ensureVoiceSignature(ch);
        if (!sig) return;
        lines.push('●' + ch.name);
        lines.push('    - 言葉遣い: ' + sig.formality);
        lines.push('    - 語彙: ' + sig.vocabulary);
        lines.push('    - 文の長さ: ' + sig.sentence_length);
        lines.push('    - デフォルト感情: ' + sig.emotional_default);
        lines.push('    - 口癖/言い回し: ' + sig.speech_tics.join(' / '));
      });
      return lines.join('\n');
    }

    // ----- B. NPC 主導性ルール ---------------------------------------
    var INITIATIVE_BLOCK = [
      '【NPC 主導性ルール】',
      '・NPC は受動的に反応するだけでなく、能動的に対話を進める。',
      '・適切な場面で次の選択肢から自然に行動を選ぶ:',
      '    - 質問する: 「それって本当?」「どうしてそう思うの?」',
      '    - 話題転換する: 「……ねえ、別のこと聞いてもいい?」',
      '    - 沈黙する: 「……」とだけ書き、次への余韻を残す。',
      '    - 行動で応える: セリフではなく身体動作(首振り・視線逸らし・後ずさり)。',
      '・NPC は自分の感情・記憶・目的に基づいて主体的に動く。',
      '・「ユーザのセリフを待つだけの NPC」は禁止。'
    ].join('\n');

    // ----- C. サブテキスト指示 ---------------------------------------
    var SUBTEXT_BLOCK = [
      '【サブテキスト】',
      '・セリフの直後の地の文で「言葉と内心の乖離」を描写する。',
      '・素直なセリフ(怒り・喜び・恐怖を素直に表すもの)にはサブテキスト不要。',
      '・強がり・嘘・建前・遠慮のセリフには内心を地の文で表現する。',
      '・例:',
      '    「大丈夫……」',
      '    彼女の声は震えていた。手のひらに爪を立てて、何かを我慢している。',
      '・例(逆パターン・素直):',
      '    「怖いよ……」',
      '    本当に怖いのだ、と伝わる声色だった。'
    ].join('\n');

    // ----- D. 連鎖反応 -----------------------------------------------
    var CHAIN_BLOCK = [
      '【連鎖反応(会話のラリー)】',
      '・各キャラのセリフは直前のセリフを直接参照する。',
      '・意味的にも感情的にも反応し、独立した独白を並べない。',
      '・良い例:',
      '    A「行こう」',
      '    B「……どこに?」(A への質問)',
      '    A「分からない、でも、ここにいたくない」(B の問いに弱音で返す)',
      '    B「私も……でも、足が動かない」(共感 + 自己開示)',
      '・悪い例(禁止):',
      '    A「行こう」',
      '    B「今日はいい天気だな」(A と無関係な独白)'
    ].join('\n');

    // ----- E. 会話フック露出 -----------------------------------------
    var HOOK_BLOCK = [
      '【会話フック露出】',
      '・narrative の最後に、ユーザーが次に取れる行動・対話のヒントを 2〜3 個埋め込む。',
      '・観察可能な身体描写・小さな動作・視線・声色変化として埋め込む(指示文ではなく描写)。',
      '・例:',
      '    - 「相手の肩が震えている」(→ DO「肩を抱く」を誘導)',
      '    - 「相手は何か言いたそうにしている」(→ SAY「どうしたの?」を誘導)',
      '    - 「商人は値札を指でとんとんと叩いた」(→ SAY「もう少し負けてくれない?」を誘導)',
      '・これでユーザーが次の手を選びやすくなる。',
      '・露骨な選択肢提示(「A) ... B) ...」)はせず、あくまで描写に紛れさせる。'
    ].join('\n');

    // ----- Roster 取得 -----------------------------------------------
    function getRoster(){
      var S = (typeof window !== 'undefined' && window.S) ? window.S : null;
      if (!S || !S.cast) return [];
      var list = [];
      if (S.cast.hero && S.cast.hero.name) list.push(S.cast.hero);
      if (Array.isArray(S.cast.npcs)){
        S.cast.npcs.forEach(function(n){ if (n && n.name) list.push(n); });
      }
      return list;
    }

    // ----- Planner._extensions hook ----------------------------------
    function fix50Ext(ctx){
      try {
        var sys = (ctx && ctx.sys) ? ctx.sys : '';
        if (sys.indexOf(MARKER) >= 0) return sys; // double-injection guard

        var roster = getRoster();
        var voiceBlock = formatVoiceBlock(roster);

        var parts = [sys, MARKER];
        if (voiceBlock) parts.push(voiceBlock);
        parts.push(INITIATIVE_BLOCK);
        parts.push(SUBTEXT_BLOCK);
        parts.push(CHAIN_BLOCK);
        parts.push(HOOK_BLOCK);
        return parts.filter(Boolean).join('\n\n');
      } catch(e){
        console.warn(TAG, 'ext error', e);
        return (ctx && ctx.sys) ? ctx.sys : '';
      }
    }

    // ----- 登録 ------------------------------------------------------
    function tryRegister(){
      if (!window.Planner || !Array.isArray(window.Planner._extensions)) return false;
      var already = window.Planner._extensions.some(function(fn){
        return fn && (fn === fix50Ext || fn.name === 'fix50Ext');
      });
      if (!already){
        window.Planner._extensions.push(fix50Ext);
      }
      // expose 検査用 API
      window.Planner.v292Dfix50 = {
        deriveVoiceSignature: deriveVoiceSignature,
        ensureVoiceSignature: ensureVoiceSignature,
        formatVoiceBlock: formatVoiceBlock,
        getRoster: getRoster,
        fix50Ext: fix50Ext,
        MARKER: MARKER
      };
      console.log(TAG, 'registered');
      return true;
    }

    function whenReady(fn){
      if (document.readyState === 'loading'){
        document.addEventListener('DOMContentLoaded', fn, {once:true});
      } else {
        try { fn(); } catch(e){ console.warn(TAG, 'init err', e); }
      }
    }

    whenReady(function(){
      if (tryRegister()) return;
      // Planner がまだ存在しない場合は遅延リトライ
      var tries = 0;
      var iv = setInterval(function(){
        tries++;
        if (tryRegister()){ clearInterval(iv); return; }
        if (tries > 50){ clearInterval(iv); console.warn(TAG, 'gave up'); }
      }, 200);
    });
  })();


// === v292Dfix51 ===
(function(){
  if (window.__v292Dfix51Active) return;
  window.__v292Dfix51Active = true;
  
  // Robust state resolver
  function resolveState() {
    if (window.__state && window.__state.cast) return window.__state;
    if (window._state && window._state.cast) return window._state;
    if (window.S && window.S.cast) return window.S;
    try { return (typeof S !== 'undefined' && S.cast) ? S : null; } catch(e) { return null; }
  }
  
  // Voice signature heuristic
  function inferVoice(c) {
    if (!c) return null;
    const desc = (c.desc || '').toLowerCase();
    const name = c.name || '';
    
    let voice = {
      formality: 'タメ口',
      speech_tics: [],
      vocabulary: '普通',
      sentence_length: '普通',
      emotional_default: '普通'
    };
    
    // Heuristic patterns
    if (/商人|商売|店主/.test(desc)) {
      voice.formality = '敬語';
      voice.vocabulary = '商人風';
      voice.speech_tics = ['いかがでしょう', 'お客様', 'お買い得'];
    }
    if (/魔法使い|魔導士|学者|賢者/.test(desc)) {
      voice.vocabulary = '学術的';
      voice.speech_tics = ['ふふ', '運命というものは', '真理'];
    }
    if (/騎士|軍人|戦士/.test(desc)) {
      voice.formality = '敬語';
      voice.vocabulary = '軍人風';
      voice.sentence_length = '短い';
    }
    if (/控えめ|内向|大人しい|神秘的/.test(desc)) {
      voice.sentence_length = '短い';
      voice.emotional_default = '抑制';
    }
    if (/子供|幼|無邪気|快活/.test(desc)) {
      voice.vocabulary = '子供っぽい';
      voice.formality = 'タメ口';
    }
    if (/怯え|臆病|不安/.test(desc)) {
      voice.emotional_default = '怯え';
      voice.speech_tics.push('……っ', 'ぁ');
    }
    if (/皮肉|冷笑|傲慢/.test(desc)) {
      voice.emotional_default = '皮肉';
    }
    if (/礼儀正しい|丁寧/.test(desc)) {
      voice.formality = '敬語';
    }
    if (/好奇心/.test(desc)) {
      voice.emotional_default = '好奇心';
    }
    
    // Use explicit voice_signature if provided
    if (c.voice_signature) {
      Object.assign(voice, c.voice_signature);
    }
    
    return voice;
  }
  
  function buildVoiceBlock(cast) {
    if (!cast) return '';
    const lines = ['【キャラ声紋】'];
    [cast.hero, ...(cast.npcs || [])].filter(c => c && c.name).forEach(c => {
      const v = inferVoice(c);
      if (!v) return;
      lines.push(`${c.name}: formality=${v.formality}, vocabulary=${v.vocabulary}, sentence=${v.sentence_length}, emotion=${v.emotional_default}${v.speech_tics.length ? ', tics=' + v.speech_tics.join('/') : ''}`);
    });
    return lines.join('\n');
  }
  
  // Build the conversation architecture prompt block
  function buildArchBlock(state) {
    let block = '';
    
    // A. Voice Signature
    if (state && state.cast) {
      block += buildVoiceBlock(state.cast) + '\n\n';
    }
    
    // B-E. Static rules
    block += `【NPC 主導性ルール】
- NPC は受動的でなく能動的に対話する
- 質問・話題転換・沈黙・身体動作で対話する

【サブテキスト】
- 強がり/嘘/建前のセリフ直後に内心を地の文で描写

【連鎖反応】
- 各セリフは直前のセリフを直接参照

【会話フック】
- narrative 末尾に次の選択肢ヒント 2-3 個を埋める`;
    
    return block;
  }
  
  // Hook into Planner._extensions
  function installHook() {
    if (typeof window.Planner === 'undefined') {
      // Try to bridge from top-level const
      const p = (function(){ try { return (typeof Planner !== 'undefined') ? Planner : null; } catch(e){ return null; }})();
      if (p) window.Planner = p;
    }
    if (!window.Planner || !window.Planner._extensions) {
      setTimeout(installHook, 300);
      return;
    }
    
    // Remove old fix50/51 if present (hot-swap).
    // v292Dfix92: splice IN PLACE instead of reassigning the array. Reassigning
    // (= ...filter(...)) created a NEW array, dropping every other module's
    // __v292DfixNN self-heal flag, which made all their setInterval reinstallers
    // re-fire (log spam + transient duplicate sysExts that fix90 then had to clean).
    // In-place splice preserves the array identity + flag props, so no cascade.
    if (Array.isArray(window.Planner._extensions)) {
      const _ex = window.Planner._extensions;
      for (let _i = _ex.length - 1; _i >= 0; _i--) {
        const _fn = _ex[_i];
        if (_fn && (_fn.__v292Dfix51 === true || _fn.__v292Dfix50 === true)) _ex.splice(_i, 1);
      }
    }
    
    const fix51Ext = function(plan, ctx) {
      const state = resolveState();
      if (!plan) return plan;
      if (typeof plan.sys === 'string') {
        const block = buildArchBlock(state);
        if (block && !plan.sys.includes('【キャラ声紋】') && !plan.sys.includes('【NPC 主導性')) {
          plan.sys = block + '\n\n' + plan.sys;
        }
      }
      return plan;
    };
    fix51Ext.__v292Dfix51 = true;
    
    window.Planner._extensions.push(fix51Ext);
    console.log('[v292Dfix51] conversation architecture installed (with state resolver fix)');
  }
  installHook();
  
  // Expose API
  if (!window.Planner) window.Planner = {};
  window.Planner.v292Dfix51 = {
    resolveState,
    inferVoice,
    buildVoiceBlock,
    buildArchBlock
  };
})();

/* =====================================================================
 * v292Dfix93: reset hygiene — clear accumulated scenario state on reset
 * ---------------------------------------------------------------------
 * Root cause of "設定スルー" (settings/old-characters bleeding into a new
 * scenario): character/scenario state accumulates across scenarios in MANY
 * stores — localStorage (v292Dfix77States [GLOBAL], chr6_char_states_*,
 * chr6_char_flags_*, chr6_relations_*, chr6_*_summaries_*, etc.) AND in-memory
 * caches (window.__v292Dfix77Store) AND saved few-shot examples. The reset
 * buttons only cleared the main "chr6" save, so every other store survived and
 * old characters (e.g. ミリア/フィオナ from a previous game) kept getting
 * injected into a fresh scene's system prompt.
 *
 * Earlier attempt (build-time localStorage pruning) was INEFFECTIVE because the
 * worst offender reads an in-memory cache, not localStorage, and names are also
 * baked into output-format examples. The robust, source-agnostic fix is to make
 * reset clear EVERY accumulating store and then RELOAD — a reload re-initialises
 * all in-memory caches from the (now-cleared) localStorage, so nothing stale can
 * survive a reset. resetAll wipes everything; resetStory keeps cfg + cast + scene
 * settings (the "chr6" main save) and only wipes per-scenario state.
 * ===================================================================== */
(function v292Dfix93(){
  if (window.__v292Dfix93) return;
  window.__v292Dfix93 = true;
  var TAG = '[v292Dfix93]';

  // Per-scenario state stores (safe to wipe on 物語リセット; cfg/cast/scene live
  // in the main "chr6" key and in slot meta, which are preserved).
  function scenarioStoreKeys(){
    var out = [];
    try {
      for (var i = 0; i < localStorage.length; i++){
        var k = localStorage.key(i);
        if (k === 'v292Dfix77States' ||
            /^chr6_(char_states|char_flags|relations|scene_summaries|scene_breaks|turn_summaries|chapter_titles|pending_dice)_/.test(k)){
          out.push(k);
        }
      }
    } catch(e){}
    // v292Dfix246: fix77状態はスロット分離(実キー=v292Dfix77States_slot_x)になり上の
    //   スキャン完全一致では拾えない。base名を明示追加すると fix246ラッパーが remove を
    //   activeスロットへリダイレクト=正しいスロットだけクリアされる(OFF時はbaseを直接削除)。
    try { if (out.indexOf('v292Dfix77States') < 0) out.push('v292Dfix77States'); } catch(e){}
    return out;
  }
  // Everything this app owns (for 完全リセット).
  function allAppKeys(){
    var out = [];
    try {
      for (var i = 0; i < localStorage.length; i++){
        var k = localStorage.key(i);
        if (/^chr6/.test(k) || /^v292Dfix/.test(k) || /^v100/.test(k) || /^_dbg/.test(k) || /^__torture/.test(k)){
          out.push(k);
        }
      }
    } catch(e){}
    return out;
  }
  function removeKeys(keys){
    var n = 0;
    keys.forEach(function(k){ try { localStorage.removeItem(k); n++; } catch(e){} });
    return n;
  }
  function clearScenarioStores(){ var n = removeKeys(scenarioStoreKeys()); try { console.log(TAG, 'cleared', n, 'scenario stores'); } catch(e){} return n; }

  // expose for manual / diagnostic use
  window.__v292Dfix93 = { clearScenarioStores: clearScenarioStores, scenarioStoreKeys: scenarioStoreKeys, allAppKeys: allAppKeys };

  // ---------- v292Dfix258: confirm非依存のリセット確認(iOS Chrome/Brave=WebKit対策) ----------
  //   真因: iOS Safari/WebKit(=iOSのChrome/Braveも中身はWebKit)は、サイトが何度かダイアログを
  //   出すと「このサイトのダイアログを表示しない」抑制が効き、以降 window.confirm() が即 false を
  //   返す。resetStory/resetAll は先頭が `if(!confirm())return` なので、confirmが抑制されると
  //   ボタンを押しても1行も実行されず「リセットが発動しない」(おしん実報告)。
  //   対策: confirm を使わず、タップで操作する独自モーダルで確認。DOM生成失敗時のみ従来confirmへ。
  //   OFF(従来confirmに戻す): localStorage v292ResetModalOff='1'
  function __v292ResetConfirm(msg, onYes){
    try { if (localStorage.getItem('v292ResetModalOff') === '1'){ if (confirm(msg)) onYes && onYes(); return; } } catch(e){}
    try {
      var ov = document.createElement('div');
      ov.setAttribute('data-v292-reset-modal','1');
      ov.style.cssText = 'position:fixed;inset:0;z-index:2147483600;background:rgba(0,0,0,.62);display:flex;align-items:center;justify-content:center;padding:20px;-webkit-tap-highlight-color:transparent;';
      var box = document.createElement('div');
      box.style.cssText = 'background:#17172a;color:#e0dcf0;border:1px solid #8b76f0;border-radius:12px;padding:20px;max-width:340px;width:100%;font-size:14px;line-height:1.7;box-shadow:0 8px 40px rgba(0,0,0,.5);';
      var p = document.createElement('div'); p.textContent = msg; p.style.cssText = 'white-space:pre-wrap;margin-bottom:18px;';
      var row = document.createElement('div'); row.style.cssText = 'display:flex;gap:10px;justify-content:flex-end;';
      var no = document.createElement('button'); no.textContent = 'キャンセル'; no.style.cssText = 'padding:10px 16px;border-radius:8px;border:1px solid #6868a0;background:transparent;color:#e0dcf0;font-size:14px;';
      var yes = document.createElement('button'); yes.textContent = 'リセット'; yes.style.cssText = 'padding:10px 18px;border-radius:8px;border:none;background:#8b76f0;color:#fff;font-size:14px;font-weight:bold;';
      function close(){ try { ov.parentNode && ov.parentNode.removeChild(ov); } catch(e){} }
      no.addEventListener('click', function(){ close(); });
      yes.addEventListener('click', function(){ close(); try { onYes && onYes(); } catch(e){} });
      ov.addEventListener('click', function(ev){ if (ev.target === ov) close(); });
      row.appendChild(no); row.appendChild(yes); box.appendChild(p); box.appendChild(row); ov.appendChild(box);
      (document.body || document.documentElement).appendChild(ov);
    } catch(e){ try { if (confirm(msg)) onYes && onYes(); } catch(_){} }
  }
  try { window.__v292ResetConfirm = __v292ResetConfirm; } catch(e){}

  function wrapReset(){
    if (typeof G === 'undefined' || !G) return false;

    // 物語リセット（設定は保持）: clear turns + ALL per-scenario stores, then reload
    // so in-memory caches (e.g. window.__v292Dfix77Store) re-init empty.
    if (typeof G.resetStory === 'function' && !G.__v292Dfix93RS){
      G.resetStory = function(force){
        if (!force){ __v292ResetConfirm('物語をリセットしますか？\n設定・APIキー・NPC設定は保持されます。\n（蓄積された旧シナリオの状態も消去します）', function(){ try { G.resetStory(true); } catch(e){} }); return; } /* v292Dfix258: confirm非依存(iOS抑制回避) */
        // NOTE: S is a top-level const, NOT on window — must use the lexical binding,
        // not window.S (which is undefined → would skip clearing turns → reset no-op).
        var _S = (typeof S !== 'undefined' && S) ? S : (window.S || null);
        try {
          if (_S){
            _S.turns = [];
            if (_S.scene) _S.scene.branches = [];
            // v292Dfix95: reset NPC appearance — a fresh story starts with all NPCs
            // dormant again (they re-enter when their name is mentioned).
            if (_S.cast && Array.isArray(_S.cast.npcs)) _S.cast.npcs.forEach(function(n){ if (n) delete n.appeared; });
            if (typeof _S.save === 'function') (typeof _S.saveD==='function'?_S.saveD('features.wrapReset'):_S.save());
          }
        } catch(e){}
        // v292Dfix204: このwrapがfix154版resetStoryを丸ごと置換していたため、
        //   chr6_epoch更新(=多タブclobberガードfix170Dの起動スイッチ)とlongmem消去が
        //   死んでいた。→開きっぱなしの古いタブがreloadも保存ブロックもされず、
        //   古い物語を表示し続け/保存し直して「リセットが効かない」(実測確認)。
        //   index.html側の G._clearDerivedState(epoch bump+longmem+fix77同期クリア)を必ず呼ぶ。
        try { if (typeof G._clearDerivedState === 'function') G._clearDerivedState(); } catch(e){}
        try { clearScenarioStores(); } catch(e){}
        location.reload();
      };
      G.__v292Dfix93RS = true;
    }

    // 完全リセット: wipe every app-owned key, then reload.
    if (typeof G.resetAll === 'function' && !G.__v292Dfix93RA){
      G.resetAll = function(force){
        if (!force){ __v292ResetConfirm('すべてのデータ（APIキー・設定を含む）を削除しますか？\nこの操作は取り消せません。', function(){ try { G.resetAll(true); } catch(e){} }); return; } /* v292Dfix258: confirm非依存(iOS抑制回避) */
        try { if (typeof G._clearDerivedState === 'function') G._clearDerivedState(); } catch(e){}   // v292Dfix204
        try { removeKeys(allAppKeys()); } catch(e){}
        // v292Dfix204: allAppKeysでchr6_epochも消えるので、再bumpして古いタブの保存をブロック
        try { localStorage.setItem('chr6_epoch', String(Date.now())); } catch(e){}
        try { location.reload(); } catch(e){}
      };
      G.__v292Dfix93RA = true;
    }
    return true;
  }

  if (!wrapReset()){
    var tries = 0;
    var iv = setInterval(function(){ tries++; if (wrapReset() || tries > 120) clearInterval(iv); }, 200);
  }
  try { console.log(TAG, 'reset hygiene armed'); } catch(e){}
})();

/* =====================================================================
 * v292Dfix94: flag-preserving extension-array guard (stops reinstaller spam)
 * ---------------------------------------------------------------------
 * Several modules "hot-swap" themselves via
 *   Planner._extensions = Planner._extensions.filter(fn => !fn.__v292DfixNN)
 * (confirmed: fix55[now splice], fix83-name-truncation-repair, fix85-reaction-
 * spectrum, and likely more). That `.filter()` returns a FRESH array which drops
 * EVERY other module's `__v292DfixNN` self-heal flag, so all their setInterval
 * reinstallers re-fire forever — endless "[v292DfixNN] sysExt reinstalled" console
 * spam that buries real errors (and needless churn fix90 then has to dedup).
 *
 * Fix: make `_extensions`/`_parseExtensions` accessor properties whose SETTER, on
 * any whole-array reassignment, copies the previous array's `__v292Dfix*` flag
 * properties onto the new array before accepting it. The reassignment still works
 * (the new/filtered array is stored, so each module's own hot-swap still happens),
 * but the OTHER modules' flags survive → their reinstallers see themselves as
 * installed and stay quiet. NON-DESTRUCTIVE: array CONTENTS are never merged or
 * altered, only the flag props are carried across. Lives in features.js because it
 * loads before fix52–85, so the guard is in place before they reassign.
 * (General catch-all; supersedes the need for per-file splice fixes like fix92.)
 * ===================================================================== */
(function v292Dfix94(){
  if (window.__v292Dfix94) return;
  window.__v292Dfix94 = true;

  function arm(P){
    if (!P) return false;
    ['_extensions', '_parseExtensions'].forEach(function(name){
      try {
        var d = Object.getOwnPropertyDescriptor(P, name);
        if (d && d.get) return; // already an accessor — idempotent
        var backing = Array.isArray(P[name]) ? P[name] : [];
        Object.defineProperty(P, name, {
          configurable: true,
          get: function(){ return backing; },
          set: function(v){
            if (Array.isArray(v) && v !== backing){
              for (var k in backing){
                if (/^__v292Dfix/.test(k) && !(k in v)){ try { v[k] = backing[k]; } catch(e){} }
              }
              backing = v;
            }
            // non-array / same-ref assignments are ignored (keep the live array)
          }
        });
      } catch(e){}
    });
    try { console.log('[v292Dfix94] flag-preserving extension guard armed'); } catch(e){}
    return true;
  }

  var P = window.Planner || (typeof Planner !== 'undefined' ? Planner : null);
  if (!arm(P)){
    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      var p = window.Planner || (typeof Planner !== 'undefined' ? Planner : null);
      if (arm(p) || tries > 120) clearInterval(iv);
    }, 100);
  }
})();

/* =====================================================================
 * v292Dfix95: name-triggered NPC appearance (AI-Dungeon "Story Card" style)
 * ---------------------------------------------------------------------
 * Problem: every configured NPC was injected into the prompt from turn 1, so the
 * AI introduced/used them all immediately — a "boss" NPC would show up at the
 * start and tend to be treated as present/ally. User wants NPCs to enter at THEIR
 * chosen timing.
 *
 * Design (matches AI Dungeon's World Info / Story Cards, no role tags): each NPC
 * is DORMANT (kept out of the prompt) until its NAME appears in the player's input
 * or recent narrative — then it "appears" and is injected from then on (STICKY:
 * stays once introduced, even after the name scrolls out, for TRPG continuity).
 * Ally/enemy is left to the narrative flow + the user's input (no forced tags).
 * The hero and scene are always present. 物語リセット clears the appeared flags
 * (handled in fix93), so a fresh story starts with all NPCs dormant again.
 *
 * Implementation: wrap Planner.build; before it runs, temporarily reduce
 * S.cast.npcs to only the "appeared" NPCs (sticky flag n.appeared) plus any whose
 * name is found in (inputText + last 8 turns); newly-appeared ones get n.appeared
 * set + saved; S.cast.npcs is restored in finally{}. Non-destructive (the full
 * roster is never lost). build is synchronous so other sysExts during the build
 * also only see the appeared NPCs (consistent).
 * ===================================================================== */
(function v292Dfix95(){
  if (window.__v292Dfix95) return;
  window.__v292Dfix95 = true;

  function getState(){ try { if (typeof S !== 'undefined' && S) return S; } catch(e){} return window.S || null; }
  function getPlanner(){ return window.Planner || (typeof Planner !== 'undefined' ? Planner : null); }
  function recentCtx(st){
    try {
      return (st.turns || []).slice(-8).map(function(t){
        return ((t && t.playerText) || '') + ' ' + ((t && t.narrative) || '');
      }).join(' ');
    } catch(e){ return ''; }
  }

  // ★v292Dfix955（2026-10-14・Local・GPT #125-GY ⑥）: fix95 の誤爆止め。短い名前（2 字以下）・漢字を含まない名前（かなだけ等）が、
  //   別の語の一部（例: アン→アンテナ／マリアン、ひなた→ひなたぼっこ、澪→澪標）に当たり、消えない appeared 印を立てていた。
  //   ・これから立てる印についてだけ、名前の前後を見る（前が漢字・カタカナ・英数・長音でない／後ろが行末・空白・括弧・引用符・句読点・助詞・敬称）。
  //   ・3 字以上で漢字を含む名前は従来どおり素の一致（判定は 1 バイトも変わらない）。既に立っている印は読むだけで、書き換えも消去もしない。
  //   ・名前の形（名・姓・別名）は増やさない（印が増える方向の変更はしない）。
  //   戻し: localStorage v292Dfix955Off='1' → 従来の ctx.indexOf(n.name) >= 0 に戻る。
  var F955_HAS_KANJI = /[\u4E00-\u9FFF\u3400-\u4DBF]/;
  var F955_PRE_BAD = /[\u4E00-\u9FFF\u3400-\u4DBF\u3005\u3006\u30A0-\u30FF\uFF66-\uFF9DA-Za-z0-9\uFF10-\uFF19\uFF21-\uFF3A\uFF41-\uFF5A]/;
  var F955_POST_OK = /[\s\u3000\u300D\u300F\uFF09)\u3011\]\u3009\u300B\u3015\uFF5D}\u30FB\u2026\u2014\u2015\u3001\u3002\uFF0C\uFF0E\uFF01\uFF1F!?:\uFF1A;\uFF1B"'<>\uFF02\u300C\u300E]/;
  var F955_POST_PARTICLE = /^(?:\u306F|\u304C|\u3092|\u306B|\u3078|\u3068|\u3082|\u3067|\u306E|\u3084|\u306D|\u3088|\u304B|\u304B\u3089|\u307E\u3067|\u3088\u308A|\u3053\u305D|\u3055\u3048|\u3057\u304B|\u3060\u3051|\u3055\u3093|\u3061\u3083\u3093|\u304F\u3093|\u541B|\u69D8|\u3055\u307E|\u6BBF|\u6C0F|\u5148\u8F29|\u5148\u751F|\u305F\u3061|\u9054|\u3089)/;
  //   ★BUNDLE2（2026-10-15）: 既定 OFF。有効化は端末の localStorage v292Dfix955On='1'。v292Dfix955Off='1' が最優先で停止。全体で既定 ON にするときは DEFAULT_ON955 = true の 1 行だけ変える。
  var DEFAULT_ON955 = true;   // ★BUNDLE3（2026-10-15）: 既定 ON。停止 v292Dfix955Off=1
  function f955off(){ try { if (localStorage.getItem('v292Dfix955Off') === '1') return true; if (DEFAULT_ON955) return false; return localStorage.getItem('v292Dfix955On') !== '1'; } catch(e){ return true; } }
  function nameHit955(ctx, name){
    ctx = String(ctx || ''); name = String(name || '');
    if (!name) return false;
    if (f955off() || (name.length >= 3 && F955_HAS_KANJI.test(name))) return ctx.indexOf(name) >= 0;   // 従来どおり
    var i = ctx.indexOf(name);
    while (i >= 0){
      var before = (i === 0) ? '' : ctx.charAt(i - 1), rest = ctx.slice(i + name.length);
      if ((before === '' || !F955_PRE_BAD.test(before)) && (rest === '' || F955_POST_OK.test(rest.charAt(0)) || F955_POST_PARTICLE.test(rest))) return true;
      i = ctx.indexOf(name, i + 1);
    }
    return false;
  }
  try { window.__v292Dfix955 = { version: 'fix955-r1b-20261015', nameHit: nameHit955, isOff: f955off }; } catch(e){}

  function wrap(){
    var P = getPlanner();
    if (!P || typeof P.build !== 'function') return false;
    if (P.__v292Dfix95Build) return true;
    var orig = P.build.bind(P);
    P.build = function(inputType, inputText){
      var st = getState();
      if (!st || !st.cast || !Array.isArray(st.cast.npcs) || st.cast.npcs.length === 0){
        return orig(inputType, inputText);
      }
      var npcs = st.cast.npcs;
      var ctx = (inputText || '') + ' ' + recentCtx(st);
      var changed = false;
      var active = npcs.filter(function(n){
        if (!n || !n.name) return false;
        if (n.appeared === true) return true;
        if (nameHit955(ctx, n.name)){ n.appeared = true; changed = true; return true; }
        return false;
      });
      if (changed){ try { if (typeof st.save === 'function') (typeof st.saveC==='function'?st.saveC('features.npcAppearedMark'):st.save()); } catch(e){} }
      if (active.length === npcs.length){ return orig(inputType, inputText); } // all appeared — no swap needed
      st.cast.npcs = active;
      try { window.__v292Dfix95Roster = npcs; } catch(_r95){}   /* ★CAST1/CALL1（laneCAST1）: build の間だけ全 NPC の名簿を見せる（読むだけ・保存しない・appeared 印は従来どおり）。鍵が無ければ誰も読まない */
      try { return orig(inputType, inputText); }
      finally { st.cast.npcs = npcs; try { window.__v292Dfix95Roster = null; } catch(_r95b){} }
    };
    P.__v292Dfix95Build = true;
    try { console.log('[v292Dfix95] name-triggered NPC appearance guard armed'); } catch(e){}
    return true;
  }

  if (!wrap()){
    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      if (wrap() || tries > 120) clearInterval(iv);
    }, 150);
  }
})();

/* =====================================================================
 * v292Dfix96: "sound vs speech" prompt rule (keep SFX out of the conv log)
 * ---------------------------------------------------------------------
 * Problem: the model sometimes wraps a non-human SOUND in a speech marker
 * (e.g. <say who="アカネ">……ピタ</say>), so an ambient sound shows up in the
 * conversation log as a character's line. Source-level fix (no risky extractor
 * filter): a system-prompt block telling the model to reserve 「」/<say> for words
 * a character actually SPEAKS, and to write sounds/SFX/non-human noises as plain
 * narration. Screams/groans (a character's voice) and a non-human SPEAKER's real
 * lines are explicitly still allowed, so we don't lose legitimate dialogue.
 * Added as a Planner._extensions sysExt (appends to ctx.sys), idempotent.
 * ===================================================================== */
(function v292Dfix96(){
  if (window.__v292Dfix96) return;
  window.__v292Dfix96 = true;
  var MARK = '【セリフと物音の区別';
  var BLOCK = [
    // v292Dfix161: 軽量化。冗長な重複を圧縮（趣旨は保持）。
    '【セリフと物音の区別（会話ログ用・厳守）】',
    '・「」/<say> は登場人物が口に出した言葉だけに使う。物音・効果音・気配（ピタ/ガタッ/コツコツ/ヒタヒタ等）は地の文で書き、「」/<say>で囲まない。',
    '・悲鳴・うめき・荒い息（きゃあっ/うっ/ひっ）はセリフなので「」/<say>でよい。怪異やモンスターが言葉を発する場合は who にその名前を付けてセリフにしてよい。',
    '',
    '【苦痛・損傷・恐怖の発声】',
    '・痛み・損傷・強い恐怖の瞬間は、考える前に身体が反応する。声が漏れる場面ならそのまま文字化してよい（「ぎっ……！」「あ———……っ」等、濁音・促音・長音で肉声の崩れを）。',
    '・ただし毎回絶叫させる必要はない。呻き・押し殺した息・硬直・無言など、そのキャラと場面に合った出方を選び、同じ叫びを繰り返さない。生の声と言葉での発話を場面に応じて混ぜる。'
  ].join('\n');

  // NOTE: a Planner._extensions sysExt was tried first but a later sysExt
  // (genderPronounExt / PromptRegistry dedup) replaced _sys and dropped the block.
  // So instead we wrap Planner.build and append the rule to the FINAL sys, after
  // all extensions + dedup have run — nothing downstream can remove it.
  function wrap(){
    var P = window.Planner || (typeof Planner !== 'undefined' ? Planner : null);
    if (!P || typeof P.build !== 'function') return false;
    if (P.__v292Dfix96Build) return true;
    var orig = P.build.bind(P);
    P.build = function(){
      var r = orig.apply(this, arguments);
      try {
        if (r && typeof r.sys === 'string' && r.sys.indexOf(MARK) < 0){
          r.sys = r.sys + '\n\n' + BLOCK;
        }
      } catch(e){}
      return r;
    };
    P.__v292Dfix96Build = true;
    try { console.log('[v292Dfix96] sound-vs-speech rule armed (build-append)'); } catch(e){}
    return true;
  }
  if (!wrap()){
    var tries = 0;
    var iv = setInterval(function(){ tries++; if (wrap() || tries > 120) clearInterval(iv); }, 150);
  }
})();

/* =====================================================================
 * v292Dfix105: "narrative momentum + autonomous cast + readability"
 * ---------------------------------------------------------------------
 * Problem (おしん report 2026-05-27): the story stalls and re-describes
 * the same beat every turn; entities that have appeared sit as props and
 * don't speak unless directed; long dense prose without forward motion
 * becomes hard to read. The base prompt over-weights psychological prose
 * and has only a weak, STORY-only anti-stagnation line, plus an explicit
 * "no need to make them speak every turn" brake.
 * Fix: append THREE rule groups to the FINAL sys via build-wrap (same as
 * fix96), so nothing downstream removes them and they sit AFTER the base
 * prompt (later/explicit instructions win):
 *   A 進行エンジン  — force one new beat per turn, end on a hook
 *   B 自律発話      — appeared entities act/speak on their own (overrides
 *                     the earlier "機械的に喋らせる必要はない" brake)
 *   C 読みやすさ    — 1 turn = 1 focus, no re-saying, structured beat
 * Literary density is explicitly PRESERVED (おしん: 今の濃さを保つ).
 * Idempotent via MARK check. Wraps Planner.build; chains harmlessly with
 * fix96 / fix66 wraps (each only appends + calls orig).
 * ===================================================================== */
(function v292Dfix105(){
  if (window.__v292Dfix105) return;
  window.__v292Dfix105 = true;
  var MARK = '【展開を前に進める';
  var BLOCK = [
    // v292Dfix161: 軽量化圧縮（趣旨保持）。
    '【展開を前に進める（進行エンジン）】',
    '・前ターンの状態・感情を引き継いだ上で、状況を一段階前へ動かす。新しい展開ビートを1つ起こす（力関係の変化／新たな脅威・人物・情報／誰かの決断・行動／状況の悪化好転／場所・時間の移動 のいずれか）。同じ相手への加害や同じ膠着を言い換えて描き直すだけにしない（それは「前進」ではない）。',
    '・narrative の最後は次への変化のフックで終える（近づく足音、選択を迫る声、独りでに動く扉等）。「続きを進めて」のときは特に、今の局面から次の局面へ確実に動かす。',
    '・描写の濃さ（五感・心理・具体）は保つ。ただし描写を重ねることが目的化して話が止まらないように。「濃いまま止まらず前へ」。',
    '',
    '【場にいる者は“生きている”】',
    '・場にいる全存在（NPC・怪異・人ならぬ者）は意志・欲求・恐怖を持ち、指定がなくても自分から考え動く。状況が促せば自発的に喋るが、抑圧・解離・気絶・警戒・沈黙が自然な場面では無理に喋らせない。',
    '・各存在のセリフは性格・口調・核心欲求/恐怖から生まれる固有の言い回しにし、複数体で被らせない。',
    '',
    '【読みやすさ（1ターン1焦点・厳守）】',
    '・1ターンは「①新しい出来事→②各キャラの反応・セリフ→③次への変化（フック）」で構成。同じ情報・感情を言い換えて重ねず、比喩を積みすぎず、焦点を1つに絞る（濃さは保ったまま伝わりやすく）。',
    '',
    '【描写の芯（具体・五感・反応）】',
    '・直接「○○を恐れた／感じた」と名指すより、身体に出る兆候で見せる方が没入する（指先が冷える/呼吸が浅い/視線が落ちる/喉が動く/肩が硬くなる）。ただし禁止ではない——一読で伝わることを優先し、明晰さが勝つなら直接書いてよい。読み返さないと意味が取れない凝った言い回しは詩的でも失敗。',
    '・毎ターン視覚以外の感覚を最低1つ（触/聴/嗅/体感）。抽象名詞は具体に（「縄」→「麻縄」、「声」→「掠れた喉音」）。',
    '・主語と述語が実際に噛み合う組合せに。「月光が瞼を貫く」「冷気が瞼からこぼれる」のような物理的に起きない主語-動詞や、無理な使役/受身（浮き上がらせて/湧き上げさせる）を避け、主語が普通にする動詞で書く。各文は述語で言い切り（て止めの断片で終えない）、一文に節を詰め込みすぎず原則1文1情報。',
    '・痛み・恐怖・衝撃は、まず体が反応してから言葉（反射が先・言葉は後）。激痛の最中は流暢に喋れず、声は途切れ単語になる。ただし毎回同じ型・同じ絶叫にせず、その人物・その傷に固有の反応を毎回新鮮に書く（型に嵌めない）。傷を受けた当事者の反応を最も濃く正面から、傍観者はその後に短く。',
    '・物理的に破綻させない（無生物が泣く/血を流す、位置・人物・負傷・痛みの主体が前ターンと食い違う等）。何が起きたか・誰がどうしたかは読んで明確に分かるよう保つ。',
    '',
    '【出力の鉄則】',
    '・このメッセージの全ルールは内部指示であり本文に出力しない。ルールの列挙・自己点検・チェックリスト・要約・メモ・【】管理ブロック・英単語(turn/once等)を本文に書かない。出力は物語の地の文と登場人物のセリフ（「」/<say who="名前">）だけ。',
    '',
    '【★最終判断の優先順位（指示が衝突したら必ずこの順で決める）★】',
    'このメッセージには多くの指示がある。複数の指示を同時に満たせない・矛盾を感じたときは、必ず次の優先順位で判断する：',
    '①破綻させない：直前ターン(recentScenes)の本文をコピー・再演・言い換えしない／物理的に矛盾させない／ルール・メタ・【】等を本文に出さない。',
    '②連続性：直前の場所・負傷・拘束・所持・感情・位置を引き継ぐ。',
    '③前進：状況を必ず次の段階へ動かす（同じ場面の描き直し・足踏み・一文だけの要約で終えない）。',
    '④文体：①〜③を満たした上で、五感と心理のある濃い描写にする。ただし一読で伝わることを優先し、凝った言い回しで②③を犠牲にしない。',
    '他のブロックが「最優先」と書いていても、衝突時はこの①〜④の順位を上位とする。'
  ].join('\n');

  // Wrap Planner.build and append the block to the FINAL sys (after all
  // extensions + dedup + earlier wraps like fix96), so nothing removes it
  // and it sits after the base prompt. Idempotent via MARK.
  function wrap(){
    var P = window.Planner || (typeof Planner !== 'undefined' ? Planner : null);
    if (!P || typeof P.build !== 'function') return false;
    if (P.__v292Dfix105Build) return true;
    var orig = P.build.bind(P);
    P.build = function(){
      var r = orig.apply(this, arguments);
      try {
        if (r && typeof r.sys === 'string'){
          // v292Dfix188: プロンプト大改修（おしん指示）。質感ガイドのShow-not-tell禁止リスト＋
          //   機械的Staging（Stage0-3）＋冗長な反応/前進ブロックを最終sysから除去する。
          //   これらは(a)purple proseの元凶(禁止リスト)(b)負傷描写の単調化(機械Staging)
          //   (c)tree/進行エンジンと重複(場面前進)。代わりに下の BLOCK の【描写の芯】が
          //   具体描写を"肯定形＋型に嵌めない"で担い、優先順位ツリーが順位を担う。
          //   repoの土台ファイルは無傷＝この後処理を外せば元通り（可逆）。
          [
            /【物語の質感ガイド[\s\S]*?(?=【|$)/,
            /【損傷・激痛時の反応[\s\S]*?(?=【|$)/,
            /【反応の強度スケール[\s\S]*?(?=【|$)/,
            /【場面前進と反応の鮮度[\s\S]*?(?=【|$)/,
            /【苦痛・損傷・恐怖の発声[\s\S]*?(?=【|$)/
          ].forEach(function(_re){ r.sys = r.sys.replace(_re, ''); });
          if (r.sys.indexOf(MARK) < 0){ r.sys = r.sys + '\n\n' + BLOCK; }
          // v292Dfix108b: scrub the hardcoded sample names in fix58's <say>
          // format example (repo-only file). Targets the full example phrases
          // so it never touches user-chosen NPC names. Idempotent.
          r.sys = r.sys
            .split('<say who="ミリア">走れ！振り向くな！</say> ミリアはナイフを構えた。').join('<say who="相手">走れ！振り向くな！</say> 相手はナイフを構えた。')
            .split('<say who="フィオナ">置いていけない</say>').join('<say who="主人公">置いていけない</say>')
            .split('サクラは小さく頷いた。').join('相手は小さく頷いた。');
          // v292Dfix111: anti-repetition (always) + drama engine scaled by
          // S.cfg.dramaLevel (0 off / 1 弱 / 2 標準 / 3 強, default 2), chosen via
          // the topbar "進行" selector. Re-read each build so changes take effect.
          if (r.sys.indexOf('【反復の禁止') < 0){
            var _rep = '【反復の禁止】直近ターンの文・言い回し・同じ動作を繰り返さない。同じ対象に同じ行為を再描写しない。毎ターン新しい言葉と絵で書く。';
            var _lvl = 2;
            try { var _c = (typeof S !== 'undefined' && S.cfg) ? S.cfg : ((window.S && window.S.cfg) || {}); if (_c && _c.dramaLevel != null) _lvl = +_c.dramaLevel; } catch(_e){}
            var _drama = '';
            if (_lvl === 1){
              _drama = ['【物語の推進（弱め）】',
                '・時々でよいので、目的・賭け・緊張を思い出させ、単調な繰り返しを避けて変化をつける。プレイヤーの自由と雰囲気を最優先。'].join('\n');
            } else if (_lvl >= 3){
              _drama = '【物語の推進＝強め】前の局面を引き継いだ上で、毎ターン状況を次の段階へ動かす（転換点/新事実/急変/賭けの上昇/場面転換）。同じ局面の足踏みや、同じ相手への加害・同じ行為を細かく描き直すだけにしない。プレイヤー入力は尊重し主人公は勝手に動かさない。';
            } else if (_lvl === 2){
              _drama = '【物語の推進＝標準】前の局面を引き継いだ上で、状況を一歩前へ動かす（場所・状況・登場人物・時間のどれかが変わる）。同じ局面の足踏みや同じ行為の再描写だけで終えない。';
            }
            // v292Dfix138: 「続きを書く」(playerText が「続きを進めて」「続きを自然に〜」「続きを書〜」)
            // 検知時、進行ブロックを最強モードに上書き。ボタンを押した時だけ大きな展開を強制し、
            // 自由入力ターンでは通常レベルを維持する。fix105/111 のセレクタとは独立。
            // v292Dfix138A(2026-05-30): 続きを書く連発で本文がsummary風要約に劣化する件
            //   (「〜寸前まで追い込まれる」「〜が忍び込んできた」みたいな短い説明文)
            //   → _continueHint ブロックで「転換点6選 + 主人公五感で密度高く描く + 要約口調禁止」を明示。
            var _continueHint138 = '';
            try {
              var _pt138 = arguments[1] ? String(arguments[1]) : '';
              if (/続きを(?:自然に)?進めて/.test(_pt138) || /^続きを書/.test(_pt138)){
                // v292Dfix161: 軽量化圧縮（fix138/153b 趣旨保持）。
                // v292Dfix191(2026-06-02): 「続きを書く」の進み幅を📖進行セレクタ(dramaLevel)に連動。
                //   弱め(=①小さく一歩) / 標準 / 強め(=②大胆に転がす)。"横に広げる"原則は全レベル共通で、
                //   進行レベルが変えるのは「持ち込む新要素の数」と「動かす勢い」だけ。ユーザーは進行
                //   セレクタ一つで①↔②を切り替えられる。
                var _横原則 = '重要な原則："縦"（同じ行為・同じ被害の強度を上げる＝グロや痛みを激しくするだけ）は前進ではない。"横"＝新しい要素（新キャラや存在の登場／場所の移動・転換／脱出や追跡／時間経過／重要な事実・謎の発覚／力関係や関係性の変化／思いがけない選択肢や申し出）で世界を広げること。主人公は受け身の観察に留めず、状況に応じて自分から動く（抵抗・逃走・対峙・利用・取引・救出・探索・呼びかけ等。冷静なキャラなら計算ずくの選択として）。同じ被害描写の反復で終えない。';
                var _幅;
                if (_lvl <= 1){
                  // ① 小さく一歩（弱め）
                  _幅 = '前ターンを丁寧に引き継いだ上で、新しい要素を1つだけ、控えめに小さく持ち込む（1ビート）。一気に話を飛ばさず、プレイヤーが次の大きな選択をしやすいよう半歩〜一歩だけ進める。';
                } else if (_lvl >= 3){
                  // ② 大胆に転がす（強め）
                  _幅 = '前ターンを引き継いだ上で、新しい要素を2つ以上持ち込み、複数の展開を一気に動かして話を大胆に転がす（場面転換＋新事実、追跡＋関係の急変などを組み合わせてよい）。足踏みは厳禁。';
                } else {
                  // 標準
                  _幅 = '前ターンを引き継いだ上で、新しい要素を1つ持ち込み、状況を一段階はっきり進める。';
                }
                _drama = '【続きを書く＝物語を"横"に広げる】' + _幅 + ' ' + _横原則;
                _continueHint138 = '【続きの転換点】前ターン末の発言/動作/各キャラの状態（負傷・拘束等）を今ターン冒頭で引き継いでから、状況を次へ動かす。動かし方の例：場所/移動・新人物や物の登場・時間経過・状況急変（逃走/拘束変化/治療/別の脅威の出現）・重要事実判明・関係性の変化。直近数ターンと同じ種類の転換は避ける。起きる出来事を主人公の五感で具体的に描き、「〜寸前まで追い込まれる」のような要約で済ませない。';
              }
            } catch(_e138){}
            // v292Dfix112: character REACTION intensity, scaled by S.cfg.reactionLevel
            // (0 控えめ / 1 標準 / 2 濃いめ, default 1), chosen via the topbar "反応"
            // selector. Controls how vividly/immediately characters react.
            var _rl = 1;
            try { var _c2 = (typeof S !== 'undefined' && S.cfg) ? S.cfg : ((window.S && window.S.cfg) || {}); if (_c2 && _c2.reactionLevel != null) _rl = +_c2.reactionLevel; } catch(_e2){}
            var _react = '';
            if (_rl <= 0){
              _react = ['【キャラの反応（控えめ）】',
                '・反応は抑制的に。声や身体反応は最小限にし、淡々と描く。'].join('\n');
            } else if (_rl >= 2){
              _react = '【反応=濃いめ】場の各キャラを即座に濃く反応させる（感情＋身体反応＋声を重ね、要約で流さない。性格ごとに違う反応）。';
            } else {
              _react = ['【キャラの反応（標準）】',
                '・場にいるキャラは毎ターン、出来事に感情・身体・声のいずれかで具体的に反応する。淡々とした要約で流さない。'].join('\n');
            }
            // v292Dfix113: DIALOGUE quality, scaled by S.cfg.dialogueLevel
            // (0 控えめ / 1 標準 / 2 濃いめ, default 1), chosen via the topbar
            // "セリフ" selector. Controls how characterful/substantive spoken lines are.
            var _dl = 1;
            try { var _c3 = (typeof S !== 'undefined' && S.cfg) ? S.cfg : ((window.S && window.S.cfg) || {}); if (_c3 && _c3.dialogueLevel != null) _dl = +_c3.dialogueLevel; } catch(_e3){}
            var _dlg = '';
            if (_dl <= 0){
              _dlg = ['【セリフ（控えめ）】',
                '・セリフは短く最小限でよい。'].join('\n');
            } else if (_dl >= 2){
              _dlg = '【セリフ=濃いめ】性格・口調から生まれる固有の言い回しで、呻きだけでなく中身ある言葉（問い/拒絶/懇願/皮肉/独白）を最低1つ。言外の含みを込める。発話不能な者のみ省く。';
            } else {
              _dlg = ['【セリフ（標準）】',
                '・キャラが喋るときは、その性格・口調が表れた自然なセリフにする。誰でも同じ言い回しにしない。'].join('\n');
            }
            // v292Dfix114: re-inject the per-character VOICE profile that fix58's
            // prompt-rebuild dropped (personality / desire / fear), and push the
            // active NPCs to speak proactively in their own voice. Only NPCs whose
            // name is ALREADY in the prompt are listed (so fix95's "appear when
            // named" gating is respected — a not-yet-introduced NPC like サヤ stays
            // out). The hero is player-controlled, so it's NOT pushed to self-talk.
            var _voice = '';
            try {
              var _cast = (typeof S !== 'undefined' && S.cast) ? S.cast : ((window.S && window.S.cast) || null);
              if (_cast && Array.isArray(_cast.npcs)){
                var _vl = [];
                for (var _ni = 0; _ni < _cast.npcs.length; _ni++){
                  var _n = _cast.npcs[_ni];
                  if (!_n || !_n.name) continue;
                  if (r.sys.indexOf(_n.name) < 0) continue;   // not active in this scene → skip (fix95)
                  var _bits = [];
                  if (_n.personality) _bits.push('性格: ' + _n.personality);
                  if (_n.coreDesire)  _bits.push('欲求: ' + _n.coreDesire);
                  if (_n.coreFear)    _bits.push('恐怖: ' + _n.coreFear);
                  _vl.push('・' + _n.name + (_bits.length ? '（' + _bits.join(' ／ ') + '）' : ''));
                }
                if (_vl.length){
                  _voice = ['【登場キャラの声（場にいる者・性格に沿って喋る）】']
                    .concat(_vl)
                    .concat([
                      '・上記キャラや登場済みの怪異等は、場面が促せば自分の意志で発言する（呻きだけでなく言葉も交える）。全員が沈黙するのが自然な場面では無理に喋らせない。主人公の新セリフは勝手に作らない。'
                    ]).join('\n');
                }
              }
            } catch(_ev){}
            // v292Dfix122: liveliness — おしん「機会あっても会話が弾まない」=発言数が少ない
            // ／掛け合いがない／展開が動かない。簡潔な常時ブロックで①1ターンの発話数②互いに
            // 噛み合う往復③次を誘う締め を底上げ（重くしすぎると進まなくなるので最小限）。
            var _banter = ['【掛け合い・テンポ（会話を弾ませる）】',
              '・会話が自然に弾む場面では、複数人の短い往復で掛け合いを作る（数のノルマではない。緊迫・沈黙・1対1が活きる場面はそれを優先）。',
              '・セリフを交わすときは直前の誰かの発言や行動に噛み合わせる（問い→応答、挑発→反発、提案→同意/拒否）。独白の羅列にしない。',
              '・掛け合いが起きる場面では、短い往復で会話を前へ転がし、次の発言や行動を誘う一言・問いで締めると弾みやすい。'].join('\n');
            // v292Dfix131: 描写改善（圧縮版・fix115教訓で1行に詰めて sys 膨張回避）。
            var _depict = '【描写・没入】STORY/DO指示の事象は冒頭1-2文で具体動詞で直接描く（結果のみ禁）。主人公の五感（視/聴/触/痛/嗅/内感）を毎ターン最低1つ混ぜる。婉曲（〜が起きる/〜があった/〜のような声/〜が漏れた）禁・具体動詞優先（突き刺す/引き抜く/押し込む/噛み砕く/滴る）。短文連発禁・動作→感覚→反応の流れで繋ぐ。';
            // v292Dfix134: Few-shot 4例（グロ/心理/移動/官能）を sys に同梱。モデルが
            // ルール羅列より「お手本」を真似る傾向を利用して、比喩癖・婉曲癖・神視点を
            // 根本から矯正する。例文中の "主人公"/"相手" は cast 名で動的置換し具体感UP。
            // 例は3-5文に圧縮、合計sys+700字程度（fix115閾値9282以下を維持）。
            var _hN134 = '主人公', _rN134 = '相手';
            try {
              var _stF = null;
              try { if (typeof S !== 'undefined' && S) _stF = S; } catch(_es134){}
              if (!_stF) _stF = window.S || null;
              if (_stF && _stF.cast){
                if (_stF.cast.hero && _stF.cast.hero.name) _hN134 = _stF.cast.hero.name;
                if (Array.isArray(_stF.cast.npcs) && _stF.cast.npcs[0] && _stF.cast.npcs[0].name) _rN134 = _stF.cast.npcs[0].name;
              }
            } catch(_e134){}
            // v292Dfix143: scene-adaptive few-shot. Compression mode → 2 examples that match
            // the current scene tone (gore/quiet/move/intimate); normal mode → all 4.
            var _ex1 = '例1（グロ・痛覚）：怪異の指が、' + _rN134 + 'の瞼を押し開いた。爪先が眼窩の奥へ沈み込む湿った音が、廊下に響く。' + _hN134 + 'の胃の底が、氷を呑むように冷たくなった。鼻腔を血の匂いが刺し、震える手の中で懐中電灯の光円が壁の上を頼りなく揺れる。引き抜かれた眼球が、骨の指の間で揺れた。視神経の細い糸が、ぶつりと音を立てて千切れる。';
            var _ex2 = '例2（静か・心理）：' + _rN134 + 'の手が、' + _hN134 + 'の袖を掴んだ。指先が震えていた。「ねえ……これ、本当に大丈夫なの」。廊下の埃が、懐中電灯の光の中で舞う。' + _hN134 + 'は黙って首を振った。返事の代わりに、靴底が床板を踏む乾いた音だけが響いた。';
            var _ex3 = '例3（移動・場面転換）：' + _hN134 + 'は懐中電灯を握り直し、' + _rN134 + 'の手を引いて廊下を駆けた。古い木の床が悲鳴を上げる。曲がり角を抜けた先には、開け放たれた階段室が口を開けていた。背後で扉が軋み、何かが擦れる音が追ってくる。冷たい空気が、二人の肌を撫でた。';
            var _ex4 = '例4（官能・接触）：' + _rN134 + 'の指が、' + _hN134 + 'の頬に触れた。冷たいはずの指先が、なぜか熱を帯びている。息が混じり合い、唇のすぐ手前で止まった。' + _hN134 + 'の胸が、内側から鈍く跳ねる。' + _rN134 + 'の瞳が揺れた。睫毛の影が、頬に薄く落ちる。「……いい？」と、囁くような声。';
            var _exHdr = '【目指す描写の例（このスタイル・密度・視点を参考にする。コピーせず状況に合わせて作る）】';
            var _fewshotList;
            if (_compress143){
              // pick 2 examples scoring against the recent narrative tone
              var _toneText = _lastN143 || '';
              var _scores = [
                { ex: _ex1, score: (_toneText.match(/[血肉裂突刺抜砕折痛斬切刃骨咆嗚]/g) || []).length * 3 + 1 },
                { ex: _ex2, score: (_toneText.match(/[震囁沈黙息恐怖不安怯尋ねためら]/g) || []).length * 3 + 1 },
                { ex: _ex3, score: (_toneText.match(/[走逃移動階段廊下道扉開抜駆]/g) || []).length * 3 + 0.5 },
                { ex: _ex4, score: (_toneText.match(/[触熱濡濃胸唇肌髪重抱寄背]/g) || []).length * 3 + 0.5 }
              ];
              _scores.sort(function(a, b){ return b.score - a.score; });
              _fewshotList = [_exHdr, _scores[0].ex, _scores[1].ex];
            } else {
              _fewshotList = [_exHdr, _ex1, _ex2, _ex3, _ex4];
            }
            var _fewshot = _fewshotList.join('\n');
            // v292Dfix132: 継承（圧縮版）。直前ターンの状況/負傷/拘束/所持/場所を引き継ぐ。
            var _continuity = '【継承】直前ターンの場所・拘束・負傷・所持・感情・位置を必ず引き継ぎ矛盾なし。負傷者は怪我を抱えたまま動かす、拘束者は脱出描写なしに自由にしない。場所/時間を急に飛ばさない（移動の1文を必ず挟む）。直前の重要事象（殺害/脱出/登場/決定的セリフ）の影響を必ず反映。';
            // v292Dfix153a(2026-05-30): 直前ターン連続性=最強モード。おしん指摘「展開が前と繋がらない」
            //   + Claude実機調査で判明した3大課題（[A]キャラ消失 [C]状態の漸進的劣化 + 物理状態/進行中
            //   アクションの切り捨て）への対策。fix132 _continuity は「矛盾するな」程度で弱かったので、
            //   直近3-5ターンの精読・キャラ点呼（消失禁止）・状態詳細度維持・進行中アクション継続・
            //   既登場キャラの「???」再導入禁止 を明示する強いブロックを追加する。
            //   キャラ点呼は直近3ターンの narrative に名前が出た cast を動的に列挙し具体化する。
            //   このブロックは fix150 緊急圧縮の削減対象に含めない（連続性は最優先で常時保持）。
            var _continuityNeo = '';
            try {
              var _ssN = null;
              try { if (typeof S !== 'undefined' && S) _ssN = S; } catch(_esN){}
              if (!_ssN) _ssN = window.S || null;
              var _rollNames = [];
              if (_ssN && _ssN.cast){
                var _allN = [];
                if (_ssN.cast.hero && _ssN.cast.hero.name) _allN.push(_ssN.cast.hero.name);
                if (Array.isArray(_ssN.cast.npcs)) _ssN.cast.npcs.forEach(function(n){ if (n && n.name) _allN.push(n.name); });
                _allN = _allN.filter(function(n, i, a){ return n && a.indexOf(n) === i; });
                var _t3 = (_ssN.turns || []).slice(-3);
                var _txt3 = _t3.map(function(t){ return (t && t.narrative) || ''; }).join('\n');
                _allN.forEach(function(nm){ if (_txt3.indexOf(nm) >= 0) _rollNames.push(nm); });
              }
              // v292Dfix161: 軽量化圧縮（趣旨保持）。
              var _neoLines = [
                '【直前ターン連続性】今ターン前に直近3〜5ターンを精読し引き継ぐ。ただし引き継ぎは停滞ではない＝引き継いだ上で状況は前へ動かす（今の局面を次の段階へ進めるのは前進であり推奨、前ターンと無関係な展開を唐突に始めるのだけ避ける）：未完了の発言/問いは応答か意図的回避を描く／負傷・拘束・移動・位置・死亡などの物理状態は変化を描かない限り保持（負傷者を無傷で動かさない・死者を生存扱いしない・掴まれた者を脱出描写なしに自由にしない）／感情は急に消さず変化なら理由を描く／「掴まれている」等の進行中アクションは完了・変化まで描き続ける／直前の最後の発言・動作に反応する形で始める。'
              ];
              if (_rollNames.length){
                _neoLines.push('【キャラ点呼＝消失禁止】直近2〜3ターンに登場した次のキャラを今ターンで最低1回、内部メモ(体・心・本能＝現在状態)を踏まえ状態描写する（沈黙・気絶でも「今どうしているか」を示す）：' + _rollNames.join('、') + '。一人も取りこぼさない。状態の詳細度は前ターン同等以上を保ち漸進的フェードアウト禁止。既登場・命名済みキャラを「???」「謎の少女」等の新キャラ扱いで再登場させず必ず名前で扱う。');
              } else {
                _neoLines.push('【キャラ点呼＝消失禁止】直近2〜3ターンに登場した全キャラを今ターンで最低1回、内部メモの体・心・本能を踏まえ描写（消失・無言フェードアウト禁止）。詳細度は前ターン同等以上、既登場キャラを「???」等の新キャラ扱いで再導入しない。');
              }
              _continuityNeo = _neoLines.join('\n');
            } catch(_eNeo){}
            // v292Dfix133: 直近キャラ状態の自動注入（軽量版・heuristic抽出）。
            // 過去N=5ターンの narrative から各キャラの最終登場文を拾い、「現在の状態」として
            // sys に同梱する。LLM extraction を使わないので追加コストゼロ。
            var _charState = '';
            try {
              var _ssH = null;
              try { if (typeof S !== 'undefined' && S) _ssH = S; } catch(_es){}
              if (!_ssH) _ssH = window.S || null;
              if (_ssH && _ssH.cast){
                var _names133 = [];
                if (_ssH.cast.hero && _ssH.cast.hero.name) _names133.push(_ssH.cast.hero.name);
                if (Array.isArray(_ssH.cast.npcs)) _ssH.cast.npcs.forEach(function(n){ if (n && n.name) _names133.push(n.name); });
                _names133 = _names133.filter(function(n,i,a){ return n && a.indexOf(n) === i; });
                var _turns133 = (_ssH.turns || []).slice(-5);
                var _lastSentFor = {};
                for (var _ti133 = _turns133.length - 1; _ti133 >= 0; _ti133--){
                  var _n133 = (_turns133[_ti133] && _turns133[_ti133].narrative) || '';
                  if (!_n133) continue;
                  var _sents = _n133.replace(/<[^>]+>/g, ' ').split(/[。\n]/).map(function(s){ return s.trim(); }).filter(Boolean);
                  for (var _si = _sents.length - 1; _si >= 0; _si--){
                    var _s = _sents[_si];
                    for (var _ni = 0; _ni < _names133.length; _ni++){
                      var _nm = _names133[_ni];
                      if (!_lastSentFor[_nm] && _s.indexOf(_nm) >= 0 && _s.length <= 120){
                        _lastSentFor[_nm] = _s.length > 90 ? _s.slice(-90) : _s;
                      }
                    }
                  }
                }
                var _stateLines = [];
                _names133.forEach(function(nm){ if (_lastSentFor[nm]) _stateLines.push('・' + nm + '：' + _lastSentFor[nm] + '。'); });
                if (_stateLines.length){
                  _charState = ['【現在のキャラ状態（直近の登場文・必ず引き継ぐ）】'].concat(_stateLines).join('\n');
                }
              }
            } catch(_e133){}
            // v292Dfix112b: re-assert the output guard as the VERY LAST thing,
            // AFTER the drama/reaction rules — otherwise the model echoes those
            // strong structured rules into the prose as a "【重要ルール監査】" block.
            // v292Dfix157①(2026-05-30・案A): セリフ/反応の淡白さ対策。おしん案＝禁止リストで縛らず
            //   「この展開を受けてキャラは何を思い何を言うか」をポジティブに生成させる。本文の後に
            //   各登場キャラの反応を <voice who="名前" 心="内心" 声="セリフ"/> で出力させ、parse側(reactionVoiceExt)
            //   で <say who="名前">声</say> と <say who="名前(心)">心</say> に展開して会話ログに反映する。
            //   この反応ブロックには fix69 の感情命名禁止を適用しない＝痛み/恐怖/絶望/呼びかけを率直に。
            // v292Dfix161: 軽量化圧縮（趣旨保持）。
            // v292Dfix162(2026-05-30): おしん設計＝人間の自然な順「展開→反応→声」でキャラの反応を作る。
            //   「声」を"考えた末の独白"でなく"反応として口から漏れたもの"に定義し直す。整った抽象的独白
            //   (後悔/選択/存在 等)は「反応」(内心)に回し、声は生の発声(悲鳴/呻き/嗚咽/断片)に寄せる。
            //   ルールで細かく縛らず、出力の順序(反応→声)で自然に導く。reactionVoiceExt が <react> を解析。
            var _reactVoice = ['【キャラの反応＝本文の後に必ず出力（会話ログ用）】',
              '本文を書き終えたら、各登場キャラについて「展開→反応→声」の順に、1行で短く出力する（本文の後・<state>の前）：',
              '<react who="名前" 反応="身体反応＋感情を1文で短く（竦む/涙/息が詰まる/震え＋恐怖・絶望など）" 声="反応として口から漏れた音・言葉。悲鳴・呻き・嗚咽・断片。何も発さないなら空"/>',
              '・最重要: 各属性は**短く1文以内**。「反応」に長い分析・思考ループ・自問自答を延々書かない。メタ認知/思考実験/シミュレーション/深層心理のような語や説明は禁止。必ず `/>` で閉じる。',
              '・「声」は"反応として口から漏れたもの"であり整った独白ではない。「後悔」「選択」「存在」のような抽象的な文や、「〜身体が震える」「〜苦痛に身悶える」「自分の無力さ」のような状態描写（地の文）は声に書かず「反応」へ。声は実際に口に出した言葉・叫び・呻きだけ、短く生々しく途切れてよい。',
              '・恐怖・激痛・絶望の瞬間は、考える前に身体が反応する。声・呻き・息の乱れ・硬直など、そのキャラ固有の出方で表し、毎回同じ絶叫にしない。場面によっては短い言葉や沈黙が自然なこともある。',
              '・場にいて反応しうるキャラは全員ぶん（1人1行）。<react>は本文に混ぜず後にまとめる。主人公の声はプレイヤー入力と矛盾しない範囲に。',
              '・反応の前に「【ミリアの反応】」「【…の反応】」のような見出し・ラベルを書かない。本文の直後に <react .../> タグだけを並べる（見出し行は出力しない）。'].join('\n');
            // v292Dfix160(2026-05-30): 名無しの存在(怪物/異形/謎の声)のセリフが、近くの人間cast
            //   (カエデ/ミリア等)の発言として会話ログに誤割り当てされる問題。原因=別ファイル(fix74)の
            //   「who には必ず cast に登録された名前を入れる（??? や代名詞は不可）」制約。ここで例外を
            //   明示して上書きし、モデルが文脈通りに正しい話者を出せるようにする。
            // v292Dfix161: 軽量化圧縮（趣旨保持）。
            var _speakerExc = ['【話者ラベルの例外＝最優先（先の「who は登録名のみ」より優先）】',
              'セリフの話者(<say who="…">)は原則 登録キャラ（' +
                (function(){ try { var c=(typeof S!=='undefined'&&S.cast)?S.cast:(window.S&&window.S.cast); var ns=[]; if(c){ if(c.hero&&c.hero.name)ns.push(c.hero.name); if(Array.isArray(c.npcs))c.npcs.forEach(function(n){if(n&&n.name)ns.push(n.name);}); } return ns.join('、'); } catch(e){ return '登録キャラ'; } })() + '）の名前を使う。ただし登録キャラに居ない"名無しの存在"（怪物・異形・正体不明の声・まだ名前のない人物）が喋るときは、人間キャラの名前を絶対に当てず、その存在の呼称（「異形」「謎の声」「何か」「？」）を who に使う。文脈から誰のセリフかを判断し、登場人物でない存在のセリフを人物（特に主人公）に割り当てない。'].join('\n');
            // v292Dfix161: 軽量化圧縮（趣旨保持）。fix155②/fix159 の要点を統合。
            var _guard = ['【最重要・出力の鉄則（最後に必ず確認）】',
              '・自然で文法的に正しい日本語で書く（主述のねじれ・位置関係の矛盾・意味の通らない文を避け、凝るより明確に通る文を優先）。',
              '・ここまでの全ルールは内部指示であり本文に出力しない。ルールの列挙・自己点検・チェックリスト・メモ・【】管理ブロック・自己講評（「フィードバック：」「評価：」「〜準拠」「正しく機能している」等）を本文に書かない。',
              '・本文として出すのは物語の地の文と登場人物のセリフ（「」/<say>）だけ。まず本文を十分な分量で書き切り、次にキャラ反応<react .../>、最後に<state>…</state> の順で本文の後に置く（本文より前に置かない・本文をタグで置き換えない）。<summary>等のメモ用タグは本文に書かない。',
              '・「（この物語は…）」「（…として位置付けられています）」型の作品解説・前置き・時間軸説明を本文（特に冒頭）に書かず、いきなり場面から始める。状態や反応は地の文と<voice>で描き、「（身体）」「（頭）」「（心）」のような括弧ラベルで箇条書きにしない。'].join('\n');
            // v292Dfix135+136+137: long-term memory blocks (summary / world info / events).
            // v292Dfix141: switched 【〜】 headers to plain "--- ---" to avoid model paraphrasing.
            // v292Dfix143: compression mode — when sys is bloated (long-term play accumulates
            // worldinfo/events), shrink limits 8→3 / 6→2 so sysLen stays under fix115's 9282
            // "stuck-loop" threshold. Decision: if estimated baseline sysLen > 8500, compress.
            // Recent-text scoring inside __longmem also keeps the MOST RELEVANT entries.
            var _summary = '', _worldInfo = '', _events = '';
            var _lastN143 = '';
            try {
              var _stL = (typeof S !== 'undefined' && S) ? S : window.S;
              var _tL = _stL && _stL.turns && _stL.turns[_stL.turns.length - 1];
              if (_tL) _lastN143 = (_tL.playerText || '') + ' ' + (_tL.narrative || '');
            } catch(_eL){}
            // Compression mode: estimate sysLen so far + expected longmem & few-shot, decide.
            var _baseSysLen143 = (r.sys || '').length;  // baseline before any append
            var _compress143 = _baseSysLen143 > 5500;   // empirically tuned: pre-append ~5500+ likely overflows
            var _wiLimit = _compress143 ? 3 : 8;
            var _evLimit = _compress143 ? 2 : 6;
            try {
              if (window.__longmem){
                var _sum = window.__longmem.getSummary();
                if (_sum) _summary = '--- 内部メモ：あらすじ（本文に絶対書かない・参考のみ） ---\n' + _sum + '\n--- 内部メモここまで ---';
                var _wi = window.__longmem.getWorldInfoFor(_lastN143, _wiLimit);
                if (_wi && _wi.length){
                  _worldInfo = '--- 内部メモ：登場人物・場所・物（本文に絶対書かない・整合性維持用） ---\n' + _wi.map(function(w){ return '・' + w.name + '（' + w.type + '）：' + w.desc; }).join('\n') + '\n--- 内部メモここまで ---';
                }
                var _ev = window.__longmem.getKeyEvents(_evLimit);
                if (_ev && _ev.length){
                  _events = '--- 内部メモ：重要事象（本文に絶対書かない・必ず引き継ぐ） ---\n' + _ev.map(function(e){ return '・T' + e.turnIdx + '：' + e.event; }).join('\n') + '\n--- 内部メモここまで ---';
                }
              }
            } catch(_e135){}
            r.sys = r.sys + '\n\n' + _rep + (_drama ? ('\n\n' + _drama) : '') + (_continueHint138 ? ('\n\n' + _continueHint138) : '') + (_react ? ('\n\n' + _react) : '') + (_dlg ? ('\n\n' + _dlg) : '') + (_voice ? ('\n\n' + _voice) : '') + '\n\n' + _banter + '\n\n' + _depict + '\n\n' + _continuity + (_continuityNeo ? ('\n\n' + _continuityNeo) : '') /* v292Dfix155③: _charState(fix133)はfix77状態ブロック+点呼と重複しsysを膨らませる主因なのでassemblyから除外 */ + (_summary ? ('\n\n' + _summary) : '') + (_worldInfo ? ('\n\n' + _worldInfo) : '') + (_events ? ('\n\n' + _events) : '') + '\n\n' + _fewshot + '\n\n' + _reactVoice + '\n\n' + _speakerExc + '\n\n' + _guard;

            // v292Dfix150(2026-05-30): post-assembly safety net. fix143 の圧縮判定は
            // `r.sys.length > 5500` で base prompt のみ見てたので、長期プレイで longmem
            // 追加後の最終 sys が 10000+ 字になっても圧縮モード未発動だった。ここでは
            // 完成した sys の長さを見て、9000 字超なら更に worldinfo/events/few-shot
            // を絞り込んで再構築する（緊急圧縮）。これで turn 数や cast 数に依存せず
            // 最終 sysLen を fix115 閾値以下に保てる。
            try {
              if (r.sys.length > 9000){
                // emergency shrink: worldinfo 1件、events 1件、few-shot 2例
                var _wi150 = (window.__longmem && window.__longmem.getWorldInfoFor) ? window.__longmem.getWorldInfoFor(_lastN143, 1) : [];
                var _ev150 = (window.__longmem && window.__longmem.getKeyEvents) ? window.__longmem.getKeyEvents(1) : [];
                var _worldInfo2 = (_wi150 && _wi150.length) ? '--- 内部メモ：登場人物・場所・物（本文に絶対書かない・整合性維持用） ---\n' + _wi150.map(function(w){ return '・' + w.name + '（' + w.type + '）：' + w.desc; }).join('\n') + '\n--- 内部メモここまで ---' : '';
                var _events2 = (_ev150 && _ev150.length) ? '--- 内部メモ：重要事象（本文に絶対書かない・必ず引き継ぐ） ---\n' + _ev150.map(function(e){ return '・T' + e.turnIdx + '：' + e.event; }).join('\n') + '\n--- 内部メモここまで ---' : '';
                // shrink few-shot to 2 (scene-aware: keep top 2 by tone score from fix143)
                var _fewshot2;
                try {
                  if (_scores && _scores.length >= 2){
                    _fewshot2 = [_exHdr, _scores[0].ex, _scores[1].ex].join('\n');
                  } else {
                    _fewshot2 = [_exHdr, _ex1, _ex2].join('\n');
                  }
                } catch(_e){ _fewshot2 = _fewshot; }
                // re-assemble with tighter blocks (drop summary on extreme overflow)
                var _summary2 = (r.sys.length > 11000) ? '' : _summary;
                r.sys = r.sys.replace(_fewshot, _fewshot2);
                if (_worldInfo && _worldInfo2 && _worldInfo !== _worldInfo2) r.sys = r.sys.replace(_worldInfo, _worldInfo2);
                if (_events && _events2 && _events !== _events2) r.sys = r.sys.replace(_events, _events2);
                if (_summary && _summary2 === '' && r.sys.indexOf(_summary) >= 0) r.sys = r.sys.replace('\n\n' + _summary, '');
                try { console.log('[v292Dfix150] emergency shrink applied, sysLen now', r.sys.length); } catch(_){}
              }
            } catch(_e150){}
          }
        }
      } catch(e){}
      return r;
    };
    P.__v292Dfix105Build = true;
    try { console.log('[v292Dfix105] momentum + autonomous-cast + readability rules armed (build-append)'); } catch(e){}
    return true;
  }
  if (!wrap()){
    var tries = 0;
    var iv = setInterval(function(){ tries++; if (wrap() || tries > 120) clearInterval(iv); }, 150);
  }
})();

/* =====================================================================
 * v292Dfix106: protect user-typed NPC fields from 🎲 random-fill
 * ---------------------------------------------------------------------
 * おしん report 2026-05-27: clicking "未入力をランダム生成" overwrites NPC
 * names she had already typed. The in-page randomFill() guards each field
 * with !value.trim() in BOTH local and live index.html (verified), yet the
 * overwrite still happens for her — exact mechanism not reproducible from
 * code alone (and we won't run a destructive repro on her live game).
 * Robust DOM-level belt, independent of the page's randomFill internals:
 * a document capture-phase click listener fires BEFORE the button's inline
 * onclick="UI.randomFill()". On the dice button it snapshots every NON-EMPTY
 * field in #npcList; shortly after (covering randomFill's sync run + its
 * 50ms async _fillNpcRandom branch) it restores any snapshotted value that
 * changed. Empty-before fields keep the random data → "fill empty only".
 * Pure DOM, no lexical UI/S access needed. Idempotent.
 * ===================================================================== */
(function v292Dfix106(){
  if (window.__v292Dfix106) return;
  window.__v292Dfix106 = true;
  var FIELDS = ['name','desc','personality','coreDesire','coreFear','wound'];

  function snapshot(){
    var snap = [];
    var cards = document.querySelectorAll('#npcList .npc-card');
    for (var i = 0; i < cards.length; i++){
      var rec = {};
      for (var j = 0; j < FIELDS.length; j++){
        var el = cards[i].querySelector('[data-f="' + FIELDS[j] + '"]');
        if (el && el.value && el.value.trim()) rec[FIELDS[j]] = el.value;
      }
      snap[i] = rec;
    }
    return snap;
  }

  function restore(snap){
    var cards = document.querySelectorAll('#npcList .npc-card');
    for (var i = 0; i < snap.length; i++){
      var card = cards[i]; if (!card) continue;
      var rec = snap[i] || {};
      for (var j = 0; j < FIELDS.length; j++){
        var f = FIELDS[j];
        if (!Object.prototype.hasOwnProperty.call(rec, f)) continue;
        var el = card.querySelector('[data-f="' + f + '"]');
        if (el && el.value !== rec[f]){
          el.value = rec[f];
          try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch(e){}
        }
      }
    }
  }

  function isDiceBtn(btn){
    if (!btn) return false;
    var tx = (btn.textContent || '');
    return tx.indexOf('未入力をランダム') > -1 ||
           (tx.indexOf('ランダム生成') > -1 && tx.indexOf('🎲') > -1) ||
           (btn.hasAttribute && btn.hasAttribute('data-b37-dice'));   /* ★B37-C: 「🎲 設定の空欄をAIで埋める」 */
  }

  document.addEventListener('click', function(e){
    var t = e.target;
    var btn = (t && t.closest) ? t.closest('button') : null;
    if (!isDiceBtn(btn)) return;
    var snap = snapshot();                         // taken BEFORE randomFill (capture phase)
    setTimeout(function(){ try { restore(snap); } catch(e){} }, 130);
    setTimeout(function(){ try { restore(snap); } catch(e){} }, 400);
  }, true);

  try { console.log('[v292Dfix106] NPC typed-field protector armed (capture-phase guard)'); } catch(e){}
})();

/* =====================================================================
 * v292Dfix107: stop NPC add/delete from wiping unsaved NPC edits
 * ---------------------------------------------------------------------
 * おしん report 2026-05-27: adding NPC2 erases NPC1's typed info.
 * Root cause: UI.addNpc() pushes an empty npc to S.cast.npcs then calls
 * _renderNpcList(), which does el.innerHTML='' and rebuilds every card
 * from S.cast.npcs. Field text the user typed but hasn't Saved lives only
 * in the DOM inputs (Save = saveSettings writes DOM->S.cast). So the
 * rebuild repopulates existing cards from the still-empty S.cast and the
 * typed data vanishes. Same hazard on _delNpc (delete re-renders too).
 * Fix (root cause, via the only safe channel — index.html is uneditable):
 * UI/S are reachable from this classic script's global lexical scope, so
 * wrap UI.addNpc & UI._delNpc to first commit the current DOM card values
 * into S.cast.npcs (what saveSettings does, minus the empty-name filter &
 * without persisting), THEN run the original. The rebuild now has the
 * latest values and keeps them. Idempotent. Retries until UI exists.
 * ===================================================================== */
(function v292Dfix107(){
  if (window.__v292Dfix107) return;
  var FIELDS = ['name','desc','personality','coreDesire','coreFear','wound'];

  function getUI(){ try { if (typeof UI !== 'undefined') return UI; } catch(e){} return (window.UI || null); }
  function getS(){ try { if (typeof S !== 'undefined') return S; } catch(e){} return (window.S || null); }

  function commitDomToCast(){
    try {
      var st = getS();
      if (!st || !st.cast || !st.cast.npcs) return;
      var cards = document.querySelectorAll('#npcList .npc-card');
      for (var i = 0; i < cards.length; i++){
        if (!st.cast.npcs[i]) continue;
        for (var j = 0; j < FIELDS.length; j++){
          var el = cards[i].querySelector('[data-f="' + FIELDS[j] + '"]');
          if (el) st.cast.npcs[i][FIELDS[j]] = el.value;
        }
        /* fixNGS: 性別もカードと一緒に object へ移す（'' = 未設定を含む）。値が変わるときだけ書く（性別の key が無い旧 NPC に '' を足して canonical を動かさない。独立監査 F1）。kill = v292DngsOff */
        try { if (localStorage.getItem('v292DngsOff') !== '1'){ var gr = cards[i].querySelector('.v292-grow input[type="radio"]:checked'); if (gr && gr.value !== (st.cast.npcs[i].gender || '')) st.cast.npcs[i].gender = gr.value; } } catch(e){}
      }
    } catch(e){}
  }

  function arm(){
    var U = getUI();
    if (!U || typeof U.addNpc !== 'function') return false;
    if (U.__v292Dfix107) return true;
    var origAdd = U.addNpc.bind(U);
    U.addNpc = function(){ commitDomToCast(); return origAdd.apply(this, arguments); };
    if (typeof U._delNpc === 'function'){
      var origDel = U._delNpc.bind(U);
      U._delNpc = function(){ commitDomToCast(); return origDel.apply(this, arguments); };
    }
    U.__v292Dfix107 = true;
    window.__v292Dfix107 = true;
    try { console.log('[v292Dfix107] NPC add/delete now commits DOM->cast first (no edit loss)'); } catch(e){}
    return true;
  }

  if (!arm()){
    var n = 0;
    var iv = setInterval(function(){ n++; if (arm() || n > 200) clearInterval(iv); }, 200);
  }
})();

/* =====================================================================
 * v292Dfix108: quiet the console (hide v292 framework status/churn logs)
 * ---------------------------------------------------------------------
 * おしん 2026-05-27: the console is noisy — startup "[v292DfixNN] installed"
 * lines plus per-render/per-turn repeats ("[v292Dfix70:dialogue-order]
 * wrapped fix66.repair", "[v292Dfix58] hooks ensured at array tail",
 * "[v292Dfix66...] repaired N dialogue cards", state-memory/avatar-fix/
 * rescued chatter). These are harmless dev logs (the reinstaller SPAM
 * itself was already fixed by fix94). Silence them by filtering console.log
 * for messages whose first arg starts with a [v292...] tag. console.warn
 * and console.error are deliberately UNTOUCHED so real problems still
 * surface. Idempotent.
 * ===================================================================== */
(function v292Dfix108(){
  if (window.__v292Dfix108) return;
  window.__v292Dfix108 = true;
  var origLog = console.log.bind(console);
  console.log = function(){
    try {
      var first = (arguments.length && typeof arguments[0] === 'string') ? arguments[0] : '';
      if (/^\s*\[v292/.test(first)) return;   // hide all v292 framework status/churn logs
    } catch(e){}
    return origLog.apply(console, arguments);
  };
  try { origLog('[v292Dfix108-init] console noise filter active — v292 dev logs hidden; warn/error untouched'); } catch(e){}
})();

/* =====================================================================
 * v292Dfix111: topbar "進行" (drama-strength) selector + hide unused buttons
 * ---------------------------------------------------------------------
 * おしん 2026-05-27: she doesn't use the topbar "📚 シナリオ" (fix41 template
 * loader) and "🧬 キャラ生成" (fix42 wizard) buttons, and wants the story-
 * progression strength adjustable right there in the header. So: hide those
 * two buttons (display:none — reversible, code untouched) and inject a small
 * <select> bound to S.cfg.dramaLevel (0 オフ /1 弱め /2 標準 /3 強め, default 2).
 * The fix105 build-wrap reads S.cfg.dramaLevel each turn (see above), so the
 * choice takes effect on the next generation. Persisted via S.save().
 * ===================================================================== */
(function v292Dfix111(){
  if (window.__v292Dfix111) return;
  window.__v292Dfix111 = true;
  var LABELS = ['オフ','弱め','標準','強め'];
  function getCfg(){ try { if (typeof S !== 'undefined' && S.cfg) return S.cfg; } catch(e){} return (window.S && window.S.cfg) || null; }
  function curLevel(){ var c = getCfg(); var v = c && c.dramaLevel; return (v == null) ? 2 : (+v); }
  function hideUnwanted(){
    try {
      var btns = document.querySelectorAll('button');
      for (var i = 0; i < btns.length; i++){
        var t = (btns[i].textContent || '');
        if ((t.indexOf('シナリオ') > -1 || t.indexOf('キャラ生成') > -1) && btns[i].style.display !== 'none'){
          btns[i].style.display = 'none';
        }
      }
    } catch(e){}
  }
  // v292Dfix112: reaction-intensity selector alongside the drama one.
  var REACT_LABELS = ['控えめ','標準','濃いめ'];
  function curReaction(){ var c = getCfg(); var v = c && c.reactionLevel; return (v == null) ? 1 : (+v); }
  function curDialogue(){ var c = getCfg(); var v = c && c.dialogueLevel; return (v == null) ? 1 : (+v); }
  // v292Dfix121: art-style index for AI avatars (0=アニメ/1=リアル/2=水彩/3=従来 既定)
  function curStyle(){ var c = getCfg(); var v = c && c.artStyle; return (v == null) ? 3 : (+v); }
  function mkSel(id, labelText, title, labels, curVal, cfgKey, onAfter){
    var wrap = document.createElement('span');
    wrap.style.cssText = 'display:inline-flex;align-items:center;gap:4px;margin-right:6px;font-size:12px;color:var(--dim,#888);';
    var lab = document.createElement('span'); lab.textContent = labelText;
    var sel = document.createElement('select');
    sel.id = id;
    sel.title = title;
    sel.style.cssText = 'background:var(--s2,#222);color:var(--tx,#eee);border:1px solid var(--border,#444);border-radius:6px;padding:3px 6px;font-size:12px;cursor:pointer;';
    for (var k = 0; k < labels.length; k++){ var o = document.createElement('option'); o.value = String(k); o.textContent = labels[k]; sel.appendChild(o); }
    sel.value = String(curVal);
    sel.addEventListener('change', function(){
      var c = getCfg(); if (!c) return;
      c[cfgKey] = +sel.value;
      try { if (typeof S !== 'undefined' && typeof S.save === 'function') (typeof S.saveD==='function'?S.saveD('features.mkSel'):S.save()); } catch(e){}
      try { if (typeof onAfter === 'function') onAfter(+sel.value); } catch(e){}
    });
    wrap.appendChild(lab); wrap.appendChild(sel);
    return wrap;
  }
  function injectSelector(){
    try {
      if (document.getElementById('v292-drama-sel')) return true;
      var setBtn = null, btns = document.querySelectorAll('button');
      for (var i = 0; i < btns.length; i++){ if ((btns[i].textContent || '').indexOf('設定') > -1){ setBtn = btns[i]; break; } }
      if (!setBtn || !setBtn.parentNode) return false;
      var w1 = mkSel('v292-drama-sel', '📖 進行', '物語の進行の強さ（オフ=雰囲気漂流 ←→ 強め=ドラマ重視）', LABELS, curLevel(), 'dramaLevel');
      var w2 = mkSel('v292-react-sel', '💬 反応', 'キャラの反応の濃さ（控えめ ←→ 濃いめ）', REACT_LABELS, curReaction(), 'reactionLevel');
      var w3 = mkSel('v292-dlg-sel', '🗨 セリフ', 'セリフのキャラ立ち・中身（控えめ ←→ 濃いめ）', REACT_LABELS, curDialogue(), 'dialogueLevel');
      var curAv = (function(){ var c = getCfg(); return (c && c.aiAvatar != null) ? +c.aiAvatar : 0; })();
      var w4 = mkSel('v292-avatar-sel', '🎨 アイコン', 'アバター生成（標準テンプレ / AIがキャラに合わせて生成）', ['標準','AI'], curAv, 'aiAvatar', function(v){ try { if (v === 1 && window.__aiAvatar && window.__aiAvatar.refreshAll) window.__aiAvatar.refreshAll(); } catch(e){} });
      var w5 = mkSel('v292-style-sel', '🖌 画風', 'AIアイコンの絵柄（アニメ / リアル / 水彩 / 従来=以前のダークファンタジー調）。切替で全キャラ即反映・作り直し不要', ['アニメ','リアル','水彩','従来'], curStyle(), 'artStyle', function(v){ try { if (window.__aiAvatar && window.__aiAvatar.refreshAll) window.__aiAvatar.refreshAll(); } catch(e){} });
      setBtn.parentNode.insertBefore(w1, setBtn);
      setBtn.parentNode.insertBefore(w2, setBtn);
      setBtn.parentNode.insertBefore(w3, setBtn);
      setBtn.parentNode.insertBefore(w4, setBtn);
      setBtn.parentNode.insertBefore(w5, setBtn);
      return true;
    } catch(e){ return false; }
  }
  function arm(){ hideUnwanted(); injectSelector(); }
  arm();
  var n = 0;
  var iv = setInterval(function(){ n++; arm(); if (n > 40) clearInterval(iv); }, 250);
})();

/* =====================================================================
 * v292Dfix117: AI-generated random fill (replaces hardcoded array picks)
 * ---------------------------------------------------------------------
 * おしん 2026-05-27: the 🎲 random-fill repeats from small fixed arrays.
 * Have the LLM invent a coherent, genre-varied scenario instead — far more
 * variety + internally consistent (hero + NPCs + world/loc/obj/tone). Fills
 * ONLY empty fields (typed fields preserved, per おしん). XHR to OpenRouter
 * (same key/model as fix104, high temperature for variety). Falls back to the
 * original array-based randomFill when no OpenRouter key or on any failure.
 * ===================================================================== */
(function v292Dfix117(){
  if (window.__v292Dfix117) return;
  function getUI(){ try { if (typeof UI !== 'undefined') return UI; } catch(e){} return window.UI || null; }
  function getS(){ try { if (typeof S !== 'undefined') return S; } catch(e){} return window.S || null; }
  function $(id){ return document.getElementById(id); }
  function setVal(id, v){ var e = $(id); if (e && !e.value.trim() && v) e.value = String(v); }
  function setStatus(msg, err){ try { var U = getUI(); if (U && U.setStatus) U.setStatus(msg, err); } catch(e){} }

  function applyScenario(sc, capN){
    try {
      if (!sc) return;
      if (sc.hero){ setVal('cfgHName', sc.hero.name); setVal('cfgHDesc', sc.hero.desc); }
      if (sc.scene){ setVal('cfgLore', sc.scene.lore); setVal('cfgLoc', sc.scene.loc); setVal('cfgObj', sc.scene.obj); setVal('cfgTone', sc.scene.tone); }
      var U = getUI();
      var npcs = Array.isArray(sc.npcs) ? sc.npcs : [];
      // v292Dfix201(第2弁): LLMが指示人数を超えて返しても上限を強制（一括4人追加バグの根治）
      // v292Dfix202: capN=0(全カード入力済み=新キャラ禁止)も有効にする
      if (typeof capN === 'number' && npcs.length > capN) npcs = npcs.slice(0, capN);
      var cards = document.querySelectorAll('#npcList .npc-card');
      // v292Dfix147: when ALL existing cards already have a name (i.e. the user is mid-play
      // and added NPCs in advance OR clicked random AFTER adding a fresh blank NPC),
      // we need to TARGET THE EMPTY CARDS. Previously this loop tried to fill the first
      // min(cards, npcs) cards which mapped LLM output onto already-filled cards → setVal
      // refused (value not empty) → empty new card never reached. Fix: scan for cards
      // whose name field is empty and only fill those; if none exist AND no cards exist,
      // add npcs.length blank cards first (initial-creation case).
      var fields = ['name','desc','personality','coreDesire','coreFear','wound'];
      function emptyCardList(){
        var arr = [];
        var cs = document.querySelectorAll('#npcList .npc-card');
        for (var i = 0; i < cs.length; i++){
          var nameEl = cs[i].querySelector('[data-f="name"]');
          if (nameEl && !nameEl.value.trim()) arr.push(cs[i]);
        }
        return arr;
      }
      var emptyCards = emptyCardList();
      if (emptyCards.length === 0 && U && typeof U.addNpc === 'function'){
        // initial-creation case or no empty slots — add fresh cards to receive npcs
        var need = npcs.length - emptyCards.length;
        for (var a = 0; a < need; a++){ U.addNpc(); }
        emptyCards = emptyCardList();
      }
      // Now fill each EMPTY card with the next npcs entry in order
      for (var i = 0; i < emptyCards.length && i < npcs.length; i++){
        var nd = npcs[i] || {};
        for (var j = 0; j < fields.length; j++){
          var el = emptyCards[i].querySelector('[data-f="' + fields[j] + '"]');
          if (el && !el.value.trim() && nd[fields[j]]) el.value = String(nd[fields[j]]);
        }
      }
      setStatus('🎲 AIでシナリオを生成しました。内容を確認して保存してください。');
    } catch(e){}
  }

  function parseJson(t){
    if (!t) return null;
    var m = String(t).match(/\{[\s\S]*\}/);
    if (!m) return null;
    try { return JSON.parse(m[0]); } catch(e){ return null; }
  }

  function fallback(){ var U = getUI(); if (U && typeof U.__origRandomFill === 'function') U.__origRandomFill(); }

  /* ===================================================================
     ★v292Dfix855(2026-09-16): 「AI失敗を成功表示しない」 — fix117 側。
     真因(runtime 実測 / gold/DS_UX_FIRSTRUN_P0P1_SWEEP_v1.md §B):
       fallback() は元の UI.randomFill を呼び、その **最終行が**
       UI.setStatus('🎲 ランダム生成しました。…') である。
       fix117 は失敗文言を出した **直後に** fallback() を呼ぶので、その成功文言に上書きされる。
       実測の setStatus 列: [ERR]AI生成に失敗→固定ランダムで埋めます → [ok]🎲 ランダム生成しました。
       ＝ ユーザーには **AI 失敗が成功として** 見える。鍵なし経路は文言自体が無く同じ結果になる。
     対処(最小・順序と文言だけ / fallback の挿入自体は削除しない):
       fallback() を **先に** 実行し、そのあとで状況を setStatus する。
     OFF: localStorage v292Dfix855Off='1' → 従来の順序・文言へ戻る。 */
  function f855Off(){ try { return localStorage.getItem('v292Dfix855Off') === '1'; } catch(e){ return false; } }
  var F855_TAIL = 'ローカルの雛形を入力しました。';
  function f855Reason(why){
    var w = String(why == null ? '' : why);
    if (/^HTTP 40[13]$/.test(w))               return 'APIキーが未設定または無効です。';
    if (/^HTTP /.test(w))                      return 'AIサーバがエラーを返しました(' + w + ')。';
    if (/parse/i.test(w))                      return 'AIの応答を解釈できませんでした。';
    return 'AI生成に失敗しました。';
  }
  function f855Fail(msgLegacy, msgNew){
    if (f855Off()){ setStatus(msgLegacy, true); fallback(); return; }
    fallback();                       /* ★先に雛形を入れ… */
    setStatus(msgNew, true);          /* ★…その後に状況を出す(旧経路の成功文言に上書きされない) */
  }

  function aiGenerate(){
    var st = getS(); var cfg = (st && st.cfg) || {};
    if (cfg.provider !== 'openrouter' || !cfg.orKey){
      f855Fail('', (!cfg.orKey ? 'AI生成は使えません(OpenRouter APIキーが未設定)。'
                               : 'AI生成は OpenRouter 選択時のみ利用できます。') + F855_TAIL);
      return;
    }
    var filled = {};
    [['主人公名','cfgHName'],['主人公の説明','cfgHDesc'],['世界観','cfgLore'],['場所','cfgLoc'],['目的','cfgObj'],['雰囲気','cfgTone']].forEach(function(p){ var e = $(p[1]); if (e && e.value.trim()) filled[p[0]] = e.value.trim(); });
    // v292Dfix117b: 世界観(lore)が入力済みなら、それを最優先の前提にして登場人物・場所・
    // 雰囲気を「その世界の住人」として深く根ざして創作する（勝手に別ジャンルにしない）。
    // 世界観が空のときだけ、ジャンルをランダムに選ぶ。おしん要望=世界観を汲み取った設定生成。
    var hasLore = !!filled['世界観'];
    // v292Dfix201(第1弁): 生成人数をUIの実態から決める。
    //   カード0枚(初期作成)=従来通り2〜3人 / 空カードあり=その数だけ / 全カード入力済み=1人だけ追加。
    //   おしん報告「一人追加しようとランダム入力したら一気に増えた」の根治: 旧実装は常に
    //   「2〜3人」を要求し、空カード0なら返ってきた人数分(超過4人でも)addNpcしていた。
    var __cards201 = document.querySelectorAll('#npcList .npc-card');
    var __empty201 = 0;
    for (var __ci = 0; __ci < __cards201.length; __ci++){
      var __ne201 = __cards201[__ci].querySelector('[data-f="name"]');
      if (__ne201 && !__ne201.value.trim()) __empty201++;
    }
    // v292Dfix202: 全カード入力済みなら新キャラは一人も作らない。ボタンの約束は
    //   「未入力の欄を埋める」であり、キャラ追加ではない(おしん報告: 作った覚えのないシモン出現)。
    //   キャラを増やしたい時は「＋NPC追加」で空カードを作ってから🎲(空カードの数だけ生成)。
    var capN = __cards201.length === 0 ? 3 : __empty201;
    var npcCountTxt = __cards201.length === 0 ? 'NPCは2〜3人'
      : (capN === 0 ? 'NPCは一人も作らない。"npcs"は必ず空配列[]で返す'
                    : ('NPCはちょうど' + capN + '人だけ。絶対に' + capN + '人を超えない'));
    var sys = hasLore
      ? 'あなたはTRPGのシナリオ設計者。日本語で、整合した1つのシナリオ設定を作りJSONのみ返す。【最重要】既に与えられた「世界観」を絶対の前提とし、登場人物・場所・雰囲気をその世界に深く根ざした形で創作する。世界観のジャンル・時代・文化・空気感に必ず合わせ、勝手に別ジャンルや無関係な題材にしない。キャラの名前・外見・服装・立場・価値観・恐怖は、その世界観から自然に導けるものにする。'
      : 'あなたはTRPGのシナリオ設計者。日本語で、整合した1つのシナリオ設定を作りJSONのみ返す。多様なジャンル（ダークファンタジー/ホラー/SF/現代/歴史/ミステリ/和風怪異 等）からランダムに選び、毎回違う題材にする。世界観・登場人物・場所・雰囲気を一つの世界として整合させる。';
    var user = '既に決まっている項目（' + (hasLore ? '特に「世界観」を最優先の前提とし、矛盾させず、むしろそこから発想する' : 'あれば矛盾しないように') + '）:\n' + JSON.stringify(filled) + '\n\n空の項目だけを創作し、次の形式のJSONのみで返せ:\n{"hero":{"name":"","desc":""},"npcs":[{"name":"","desc":"","personality":"","coreDesire":"","coreFear":"","wound":""}],"scene":{"lore":"","loc":"","obj":"","tone":""}}\n' + npcCountTxt + '。descは外見・立場（' + (hasLore ? 'その世界観に合った服装・種族・職業で' : '') + '簡潔に1〜2文）。各項目は簡潔に。';
    setStatus('🎲 AIで生成中…（数秒）');
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('POST', 'https://openrouter.ai/api/v1/chat/completions', true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.setRequestHeader('Authorization', 'Bearer ' + cfg.orKey);
      xhr.timeout = 60000;
      xhr.onload = function(){
        try {
          if (xhr.status !== 200) throw new Error('HTTP ' + xhr.status);
          var j = JSON.parse(xhr.responseText);
          var txt = (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
          var sc = parseJson(txt);
          if (!sc) throw new Error('parse');
          applyScenario(sc, capN);
        } catch(e){ f855Fail('AI生成に失敗→固定ランダムで埋めます', f855Reason(e && e.message) + F855_TAIL); }
      };
      xhr.onerror = function(){ f855Fail('通信失敗→固定ランダムで埋めます', 'AIに接続できませんでした。' + F855_TAIL); };
      xhr.ontimeout = function(){ f855Fail('生成タイムアウト→固定ランダムで埋めます', 'AI生成がタイムアウトしました。' + F855_TAIL); };
      xhr.send(JSON.stringify({ model: /* v292Dm3: 退役 ID literal を廃し model routing を registry へ集約。resolve('') は primary を返すので || フォールバックは不要。legacy 保存値もここで effective mapping される（S1〜S5 と同値）。registry 不在時は従来どおり保存値そのまま=fail-open。 */ (window.__CHR_MODEL_REGISTRY ? window.__CHR_MODEL_REGISTRY.resolve(cfg.orModel) : (cfg.orModel || '')), temperature: 1.05, max_tokens: 1200, messages: [{ role: 'system', content: sys }, { role: 'user', content: user }] }));
    } catch(e){ fallback(); }
  }

  function arm(){
    var U = getUI();
    if (!U || typeof U.randomFill !== 'function') return false;
    if (U.__v292Dfix117) return true;
    U.__origRandomFill = U.randomFill.bind(U);
    U.randomFill = aiGenerate;
    U.__v292Dfix117 = true;
    window.__v292Dfix117 = true;
    try { console.log('[v292Dfix117] AI random-fill armed'); } catch(e){}
    return true;
  }
  if (!arm()){ var n2 = 0; var iv2 = setInterval(function(){ n2++; if (arm() || n2 > 200) clearInterval(iv2); }, 200); }
})();

/* =====================================================================
 * v292Dfix149: auto-clean empty NPCs on settings save/close
 * ---------------------------------------------------------------------
 * User added an NPC via "+NPC追加" but typed nothing → S.cast.npcs gets an
 * empty {name:'', desc:'', ...} that lingers forever (and shows up the next
 * time settings are opened). We clean these up after saveSettings & before
 * closeSettings — name-empty entries get filtered out + S.save() persists.
 * Original wraps in fix11 / GR / etc. all run first; this is the final pass.
 * ===================================================================== */
(function v292Dfix149(){
  if (window.__v292Dfix149) return;
  function getUI(){ try { if (typeof UI !== 'undefined') return UI; } catch(e){} return window.UI || null; }
  function getS(){ try { if (typeof S !== 'undefined') return S; } catch(e){} return window.S || null; }
  function cleanEmpty(){
    var st = getS();
    if (!st || !st.cast || !Array.isArray(st.cast.npcs)) return 0;
    var before = st.cast.npcs.length;
    st.cast.npcs = st.cast.npcs.filter(function(n){
      return n && n.name && String(n.name).trim();
    });
    var removed = before - st.cast.npcs.length;
    if (removed > 0){
      try { if (typeof st.save === 'function') (typeof st.saveC==='function'?st.saveC('fix149.removeEmptyNpc'):st.save()); } catch(e){}
      try { console.log('[v292Dfix149] removed', removed, 'empty NPC(s)'); } catch(e){}
    }
    return removed;
  }
  function arm(){
    var U = getUI();
    if (!U) return false;
    if (U.__v292Dfix149) return true;
    if (typeof U.saveSettings === 'function'){
      var origSS = U.saveSettings.bind(U);
      U.saveSettings = function(){
        var r = origSS.apply(this, arguments);
        try { cleanEmpty(); } catch(e){}
        return r;
      };
    }
    if (typeof U.closeSettings === 'function'){
      var origCS = U.closeSettings.bind(U);
      U.closeSettings = function(){
        try { cleanEmpty(); } catch(e){}
        return origCS.apply(this, arguments);
      };
    }
    U.__v292Dfix149 = true;
    window.__v292Dfix149 = true;
    try { console.log('[v292Dfix149] empty-NPC auto-cleanup armed'); } catch(e){}
    return true;
  }
  if (!arm()){ var n149 = 0; var iv149 = setInterval(function(){ n149++; if (arm() || n149 > 200) clearInterval(iv149); }, 200); }
})();

/* =====================================================================
 * v292Dfix118: switchable AI-generated avatar prompts
 * ---------------------------------------------------------------------
 * Avatars used a fixed template (cast="anime portrait of young woman… dark
 * fantasy", non-cast="dark eerie horror creature") → samey. When S.cfg.aiAvatar
 * is on (header "🎨 アイコン" = AI), the LLM writes ONE tailored English image
 * prompt per character (varying art style/mood/framing by appearance/personality/
 * scene tone), cached per name, and the rendered avatar is swapped in place when
 * ready. fix66's lookupAvatar routes its built URL through window.__aiAvatar.urlFor
 * when enabled. No key / disabled / failure → keep the standard template (safe).
 * ===================================================================== */
(function v292Dfix118(){
  if (window.__aiAvatar) return;
  function getS(){ try { if (typeof S !== 'undefined') return S; } catch(e){} return window.S || null; }
  // v292Dfix120: look up a character's description so refreshAll regenerates with the
  // real appearance/role, not an empty prompt (which produced mismatched AI avatars).
  function descFor(name){
    try {
      var st = getS(); if (!st || !st.cast) return '';
      if (st.cast.hero && st.cast.hero.name === name) return st.cast.hero.desc || '';
      var arr = st.cast.npcs || [];
      for (var i = 0; i < arr.length; i++){ if (arr[i] && arr[i].name === name) return arr[i].desc || ''; }
    } catch(e){}
    return '';
  }
  var cache = Object.create(null);
  var pending = Object.create(null);
  /* ★FANOUT1（同じアカウントから同時に何本も文章の要求を出さない）: 旧 AI アイコンの外見文（genAsync）を 1 本ずつ送る。
     前の応答（失敗・時間切れを含む）が返ってから FO_GAP ミリ秒あけて次。失敗した名前の送り直しは 1 名につき FO_RETRY 回まで
     （それを超えたら、その名前は ↻ で作り直すまで送らない）。本文の送信（Api）が送信中（S.inFlight）の間は待つ。
     既定 ON・kill: localStorage v292DfixFANOUT1Off='1' → 土台の動き（名前ごとに同時・失敗は 1.2 秒の見回りで上限なく出し直す）。
     送る中身（prompt・model・max_tokens）は変えない。観測: window.__v292DfixFANOUT1.status()（数だけ・名前は返さない） */
  var FO = { q: [], busy: false, lastEnd: 0, fails: Object.create(null), gaveUp: Object.create(null), timer: null, sent: 0, failed: 0, gaveUpN: 0, waitedInFlight: 0 };
  var FO_GAP = 1100, FO_RETRY = 2, FO_WATCHDOG = 75000;
  function foOn(){ try { return localStorage.getItem('v292DfixFANOUT1Off') !== '1'; } catch(e){ return true; } }
  var cacheHash = Object.create(null);   // name -> description-hash that cache[name] was built from
  // v292Dfix121: persist the (style-NEUTRAL) character description prompt so the avatar
  // is STABLE across reloads (おしん: 毎回変わる"迷走"). Art style is applied separately at
  // buildUrl time → switching 画風 restyles instantly, no regen.
  // v292Dfix121e: KEY the cache by name + a hash of the character's 説明(desc). So when
  // おしん rewrites a character's description, the key changes → the old avatar is dropped
  // and a NEW one is generated from the new description (previously the avatar stayed
  // frozen on the first description). Bumped to v4 for the new key format.
  var LSP = 'chrAiAv4:';
  function hashDesc(name){ return hash(descFor(name) || ''); }
  function lsKey(name){ return LSP + name + '::' + hashDesc(name); }
  // have(): is a prompt cached for this name AT ITS CURRENT description? If the desc
  // changed, drop the stale in-memory entry so a fresh generation kicks in.
  function have(name){
    var h = hashDesc(name);
    if (cache[name] && cacheHash[name] === h) return true;
    var v = null; try { v = localStorage.getItem(LSP + name + '::' + h); } catch(e){}
    if (v){ cache[name] = v; cacheHash[name] = h; return true; }
    if (cache[name] && cacheHash[name] !== h){ delete cache[name]; delete pending[name]; }
    return false;
  }
  function saveCache(name, prompt){ var h = hashDesc(name); cacheHash[name] = h; try { localStorage.setItem(LSP + name + '::' + h, prompt); } catch(e){} }
  // v292Dfix121e: force a regenerate for a character (used by the ↻ button / desc edit).
  // v292Dfix121g: ALSO remove the persisted entry — otherwise have() just reloads it from
  // localStorage and nothing regenerates (↻ appeared to do nothing for the AI icon).
  function invalidate(name){ try { localStorage.removeItem(LSP + name + '::' + hashDesc(name)); } catch(e){} try { delete cache[name]; delete cacheHash[name]; delete pending[name]; } catch(e){} try { delete FO.fails[name]; delete FO.gaveUp[name]; } catch(e){} }   /* ★FANOUT1: ↻ で作り直すときは送り直しの回数も戻す */
  // art-style selector (S.cfg.artStyle index → fixed style suffix appended to every prompt)
  // v292Dfix121c: おしんが「以前の絵柄(標準テンプレのダークファンタジー調)が好み」→
  // 'darkfantasy' を選択肢に追加し既定にする。元テンプレの style tail を再現。
  var STYLE_LIST = ['anime', 'realistic', 'watercolor', 'darkfantasy'];
  var STYLE_SUFFIX = {
    anime: ', high quality anime art style, clean detailed anime illustration, head and shoulders, visible clothing, vibrant',
    realistic: ', realistic digital painting, head and shoulders, visible clothing, cinematic lighting, highly detailed',
    watercolor: ', soft watercolor illustration, head and shoulders, visible clothing, delicate brushwork, artistic',
    darkfantasy: ', dark fantasy anime character portrait, head and shoulders, visible clothing, detailed face, dim moody lighting, muted desaturated colors, dark shadowy background, pale skin, somber gothic horror atmosphere, high quality'
  }; /* v292Dfix285: 全画風に head and shoulders + visible clothing を追加(顔アップ緩和・服が見える・リナ基準) */
  function styleKey(){ var st = getS(); var i = (st && st.cfg && st.cfg.artStyle != null) ? (+st.cfg.artStyle) : 3; return STYLE_LIST[i] || 'darkfantasy'; }
  function hash(s){ var h = 0; s = String(s || ''); for (var i = 0; i < s.length; i++){ h = ((h << 5) - h + s.charCodeAt(i)) | 0; } return Math.abs(h); }
  function buildUrl(prompt, name){
    var full = prompt + (STYLE_SUFFIX[styleKey()] || STYLE_SUFFIX.anime);
    return 'https://image.pollinations.ai/prompt/' + encodeURIComponent(full)
      + '?width=384&height=384&seed=' + (hash(name) % 1000000) + '&nologo=true&model=flux';
  }
  function speakerOfCard(c){
    var nm = c.querySelector('.dlg-name');
    if (!nm) return '';
    var fc = nm.firstChild;
    return (fc && fc.nodeType === 3) ? (fc.textContent || '').trim() : (nm.textContent || '').trim();
  }
  // v292Dfix121d: the path (before '?') identifies "our AI image for this name+style",
  // ignoring the &r= cache-bust used on retries. Comparing the PATH (not the full URL)
  // means: (a) a card still showing the crude v100 TEMPLATE gets replaced with the AI
  // image (おしん: テンプレでなく生成版を使いたい), but (b) an AI image that's merely
  // retrying (same path, different &r=) is left alone → no flicker, no churn.
  function aiPathOf(u){ return String(u || '').split('?')[0]; }
  // On Pollinations 402/503 (intermittent free-tier limit) retry the SAME AI image with
  // a cache-bust (flux regenerates on each request, so a retry usually 200s). Never fall
  // back to the template. After several tries, show "?" rather than loop forever.
  function attachRetry(img, url){
    img.onerror = function(){
      var n = +(img.getAttribute('data-r') || 0);
      if (n >= 6){ try { if (img.parentNode) img.parentNode.textContent = String.fromCharCode(63); } catch(e){} return; }
      img.setAttribute('data-r', String(n + 1));
      setTimeout(function(){ try { img.src = url + '&r=' + Date.now(); } catch(e){} }, 1800 * (n + 1));
    };
  }
  // v292Dfix121f: a small spinning SVG (data-URI) shown WHILE a character's avatar is
  // being generated, so おしん can see it's working (and it replaces the old/template
  // icon, removing the "一瞬以前のアイコンが出る" flash when settings opens).
  var GEN_SVG = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48'%3E%3Ccircle cx='24' cy='24' r='15' fill='none' stroke='%23b39ddb' stroke-width='4' stroke-linecap='round' stroke-dasharray='71' stroke-dashoffset='30'%3E%3CanimateTransform attributeName='transform' type='rotate' from='0 24 24' to='360 24 24' dur='0.9s' repeatCount='indefinite'/%3E%3C/circle%3E%3C/svg%3E";
  function showGen(img){ if (!img) return; if (img.getAttribute('data-gen') === '1') return; try { img.onerror = null; } catch(e){} img.removeAttribute('data-r'); img.setAttribute('data-gen', '1'); img.title = '生成中…'; img.src = GEN_SVG; }
  function showGenAv(av, name){ var img = av.querySelector('img'); if (!img){ av.textContent = ''; img = document.createElement('img'); img.alt = name; img.setAttribute('loading', 'lazy'); av.appendChild(img); } showGen(img); }
  function applyAvatar(av, name, url, aiPath){
    var img = av.querySelector('img');
    if (img && img.getAttribute('data-gen') !== '1' && (aiPathOf(img.getAttribute('src') || '') === aiPath || /api\.dicebear\.com|^data:|^blob:/.test(img.getAttribute('src') || ''))) return; // already our AI image, OR fix197/199が貼ったDiceBear/生成画像(data:|blob:)(402嵐防止: 再適用しない) — leave it
    if (!img){ av.textContent = ''; img = document.createElement('img'); img.alt = name; img.setAttribute('loading', 'lazy'); av.appendChild(img); }
    if (!img) return;
    img.removeAttribute('data-r');
    img.removeAttribute('data-gen');
    img.title = '';
    attachRetry(img, url);
    img.src = url;
  }
  function swapAvatar(name){
    try {
      if (!cache[name]) return;
      var url = buildUrl(cache[name], name);
      var aiPath = aiPathOf(url);
      var cards = document.querySelectorAll('.v292-dlg-card');
      for (var i = 0; i < cards.length; i++){
        if (speakerOfCard(cards[i]) !== name) continue;
        var av = cards[i].querySelector('.dlg-av');
        if (av) applyAvatar(av, name, url, aiPath);
      }
    } catch(e){}
  }
  // v292Dfix123: is this a registered cast member (has a desc) or an unregistered story
  // entity (creature / mob / spirit)? Cast → person-centric prompt; non-cast → let the
  // LLM infer the entity TYPE from the story context and depict it faithfully.
  function isCast(name){
    try { var f = window.__v292Dfix66; if (f && typeof f.isCast === 'function') return f.isCast(name); } catch(e){}
    try { var st = getS(); if (st && st.cast){ if (st.cast.hero && st.cast.hero.name === name) return true; var a = st.cast.npcs || []; for (var i = 0; i < a.length; i++){ if (a[i] && a[i].name === name) return true; } } } catch(e){}
    return false;
  }
  function entityContext(name){
    try { var f = window.__v292Dfix66; if (f && typeof f.ncAppearanceFor === 'function') return f.ncAppearanceFor(name) || ''; } catch(e){}
    return '';
  }
  /* ★FANOUT1: 列（1 本ずつ）。genNow の終わり（成功・失敗・送らなかった）で fin が 1 回だけ呼ばれる */
  function foPump(){
    if (FO.busy || !FO.q.length) return;
    if (FO.timer) return;
    var st0 = null; try { st0 = getS(); } catch(e){}
    if (st0 && st0.inFlight){ FO.waitedInFlight++; FO.timer = setTimeout(function(){ FO.timer = null; foPump(); }, 500); return; }   /* 本文の送信中は待つ */
    var wait = FO.lastEnd + FO_GAP - Date.now();
    if (wait > 0){ FO.timer = setTimeout(function(){ FO.timer = null; foPump(); }, wait); return; }
    var it = FO.q.shift(); FO.busy = true;
    var done = false, sentAny = false, wd = null;
    function fin(kind){
      if (done) return; done = true; if (wd) { try { clearTimeout(wd); } catch(e){} }
      if (kind === 'ok'){ delete FO.fails[it.name]; }
      else if (kind === 'fail'){ FO.failed++; FO.fails[it.name] = (FO.fails[it.name] || 0) + 1;
        if (FO.fails[it.name] > FO_RETRY){ FO.gaveUp[it.name] = true; FO.gaveUpN++; pending[it.name] = true; } }   /* 上限を超えた名前は pending のまま（見回りが出し直さない） */
      if (sentAny) FO.lastEnd = Date.now();
      FO.busy = false; foPump();
    }
    wd = setTimeout(function(){ fin('fail'); }, FO_WATCHDOG);
    try { genNow(it.name, it.desc, function(kind){ if (kind === 'sent'){ sentAny = true; FO.sent++; return; } fin(kind); }); } catch(e){ fin('fail'); }
  }
  function genAsync(name, desc){
    if (!foOn()) return genNow(name, desc, null);
    if (FO.gaveUp[name]){ pending[name] = true; return; }
    for (var i = 0; i < FO.q.length; i++){ if (FO.q[i].name === name) return; }
    FO.q.push({ name: name, desc: desc }); foPump();
  }
  try { window.__v292DfixFANOUT1 = { VER: 'fanout1-20261116-a', on: foOn, status: function(){ var g = 0; for (var k in FO.gaveUp) g++; return { on: foOn(), queued: FO.q.length, busy: FO.busy, sent: FO.sent, failed: FO.failed, gaveUp: g, waitedInFlight: FO.waitedInFlight, gapMs: FO_GAP, retryMax: FO_RETRY }; } }; } catch(e){}
  function genNow(name, desc, cb){
    var fin0 = function(k){ if (cb) { try { cb(k); } catch(e){} } };   /* ★FANOUT1（cb が無い＝kill: 土台と同じ） */
    /* ★fix634r1 (FIX634_AIAV_CROSS_DEVICE_OVERWRITE_RACE / AV2_WRAP118_BOOT_ORDER_GAP):
       (1) Asset v2 document（docSchema2() === true）では legacy AI avatar を生成しない。av2-portrait の wrap118 と同じ規約
           （undecidable = null も fail-closed）。wrap118 は最初の sweep（MutationObserver +40ms）で入るため、boot 直後の
           fix66 lookupAvatar → urlFor → genAsync が wrap より先に走って schema2 文書でも LLM 生成していた（本番 2 call の正体）。
       (2) schema1 文書では fix634 の authority gate（server 束の pull 完了前）を待つ。どちらも pending を解いて return
           するので、gate 解除後の 1.2s sweep が拾い直す（従来の生成は遅延するだけで失われない）。 */
    try { var M634 = window.__v292Dav2Map; if (M634 && typeof M634.docSchema2 === 'function'){ var d634 = M634.docSchema2(); if (d634 === true){ delete pending[name]; fin0('skip'); return; } if (d634 === null){ var li634 = false; try { li634 = !!((typeof window.__chronicleSessionId === 'function' && window.__chronicleSessionId()) || (typeof window.__chronicleGoogleId === 'function' && window.__chronicleGoogleId()) || (window.__v292Dfix634 && typeof window.__v292Dfix634.loggedIn === 'function' && window.__v292Dfix634.loggedIn())); } catch(e634){}   /* ★r4 (audit R3-1 / B-5): same logged-in predicate as fix634 (session | google token | pass), evaluated only while undecidable */ if (li634){ delete pending[name]; fin0('skip'); return; } } } } catch(e){}   /* ★r3 (audit D-3): schema2 = never; undecidable = hold only for logged-in users (anonymous keeps production timing) */
    try { var F634 = window.__v292Dfix634; if (F634 && typeof F634.holdGen === 'function' && F634.holdGen()){ delete pending[name]; fin0('skip'); return; } } catch(e){}
    var st = getS(); var cfg = (st && st.cfg) || {};
    if (cfg.provider !== 'openrouter' || !cfg.orKey){ delete pending[name]; fin0('skip'); return; }
    var tone = ''; try { if (st && st.scene && st.scene.tone) tone = String(st.scene.tone).trim(); } catch(e){}
    var cast = isCast(name);
    var sys, user;
    if (cast){
      sys = 'You write ONE concise English description of a single character for a square portrait: their gender, age, hair, build, clothing, and a fitting facial expression. Be faithful to the stated gender and appearance. Do NOT mention art style, medium, rendering, lighting or camera — only the character. Output ONLY the description, no quotes or preamble.';
      user = 'Character name: ' + name + '\nAppearance / role: ' + (desc || 'unknown figure') + '\nMood/tone (for expression only): ' + (tone || 'neutral') + '\nWrite the character description now.';
    } else {
      // unregistered story entity — infer what it IS from the context, then depict it
      var ctx = (typeof desc === 'string' && desc.trim()) ? desc : entityContext(name);
      sys = 'You write ONE concise English image prompt for an entity that appears in a story. FIRST infer from the context what it is — an ordinary person, a creature/monster, a ghost/spirit, or an object/phenomenon — then describe its appearance faithfully and appropriately for that type: a person becomes a character portrait; a creature is depicted as that creature; a spirit/object as fitting. Do NOT force it to be human, and do NOT force it to be a monster — follow the context. Do NOT mention art style, medium, rendering or camera. Output ONLY the description, no quotes or preamble.';
      user = 'Entity name/label: ' + name + '\nStory context describing THIS entity: ' + (ctx || 'an unknown presence in the scene') + '\nStory tone: ' + (tone || 'neutral') + '\nWrite the appearance description now.';
    }
    try {
      var xhr = new XMLHttpRequest();
      xhr.__chrPurpose = 'img';   /* ★VAULTSEND1: the appearance judge for a picture — SendGate asks VAULTGATE2 first */
      xhr.open('POST', 'https://openrouter.ai/api/v1/chat/completions', true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.setRequestHeader('Authorization', 'Bearer ' + cfg.orKey);
      xhr.timeout = 60000;
      xhr.onload = function(){
        var okF = false;   /* ★FANOUT1 */
        try {
          if (xhr.status !== 200) throw new Error('http ' + xhr.status);
          var j = JSON.parse(xhr.responseText);
          var t = (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
          t = String(t).replace(/^[\s"'`]+|[\s"'`]+$/g, '').replace(/\s+/g, ' ').slice(0, 400);
          if (t){ cache[name] = t; saveCache(name, t); swapAvatar(name); okF = true; }
        } catch(e){}
        delete pending[name];
        fin0(okF ? 'ok' : 'fail');
      };
      xhr.onerror = function(){ delete pending[name]; fin0('fail'); };
      xhr.ontimeout = function(){ delete pending[name]; fin0('fail'); };
      xhr.send(JSON.stringify({ model: /* v292Dm3: 同上（__aiAvatar 経路）。 */ (window.__CHR_MODEL_REGISTRY ? window.__CHR_MODEL_REGISTRY.resolve(cfg.orModel) : (cfg.orModel || '')), temperature: 0.5, max_tokens: 160, messages: [{ role: 'system', content: sys }, { role: 'user', content: user }] }));
      fin0('sent');
    } catch(e){ delete pending[name]; fin0('fail'); }
  }
  window.__aiAvatar = {
    enabled: function(){ var st = getS(); return !!(st && st.cfg && (+st.cfg.aiAvatar) === 1); },
    urlFor: function(name, fallbackUrl, desc){
      if (!name) return fallbackUrl;
      if (have(name)) return buildUrl(cache[name], name);
      if (!pending[name]){ pending[name] = true; genAsync(name, desc); }
      return fallbackUrl;
    },
    regen: function(name){ if (name) invalidate(name); },
    refreshAll: function(){
      try {
        var cards = document.querySelectorAll('.v292-dlg-card');
        var seen = {};
        for (var i = 0; i < cards.length; i++){
          var nm = speakerOfCard(cards[i]);
          if (!nm || nm === '???' || seen[nm]) continue;
          seen[nm] = 1;
          if (have(nm)) swapAvatar(nm);
          else {
            if (!pending[nm]){ pending[nm] = true; genAsync(nm, descFor(nm)); }
            // show 生成中 spinner on this speaker's cards while generating
            for (var k = 0; k < cards.length; k++){ if (speakerOfCard(cards[k]) === nm){ var gav = cards[k].querySelector('.dlg-av'); if (gav) showGenAv(gav, nm); } }
          }
        }
      } catch(e){}
    }
  };
  try { console.log('[v292Dfix118] AI avatar prompt system ready'); } catch(e){}
  // v292Dfix120c: the SETTINGS panel renders its own avatars (.v100-img for the hero,
  // .v100-npc-img for NPCs) from the STORED standard-template URL — it does NOT go
  // through __aiAvatar. So with AI mode on, the same character showed the anime
  // template in settings but an AI-tailored portrait in the conv-log (おしん: "設定と
  // アイコンが違う"). Sync them: any generated-portrait <img> outside a dialogue card
  // carries the character name in alt → swap to the AI-tailored URL (kick gen if needed).
  function sweepSettingsAvatars(){
    try {
      var imgs = document.querySelectorAll('img');
      for (var i = 0; i < imgs.length; i++){
        var img = imgs[i];
        if (img.closest('.v292-dlg-card')) continue;        // conv-log handled by refreshAll
        var src = img.getAttribute('src') || '';
        // process generated-portrait imgs AND our 生成中 spinner imgs (data-gen=1) — the
        // latter is a data: URI, so without this it'd be skipped and stay stuck on spinner
        // forever even after generation finishes (v292Dfix121h).
        if (src.indexOf('/prompt/') < 0 && img.getAttribute('data-gen') !== '1') continue;
        var nm = (img.getAttribute('alt') || '').trim();
        if (!nm) continue;
        if (have(nm)){
          var url = buildUrl(cache[nm], nm);
          // replace template/spinner with AI image; leave it if already our AI image (path match)
          if (img.getAttribute('data-gen') === '1' || (aiPathOf(src) !== aiPathOf(url) && !/api\.dicebear\.com|^data:|^blob:/.test(src))){ img.removeAttribute('data-r'); img.removeAttribute('data-gen'); img.title = ''; attachRetry(img, url); img.src = url; }
        } else {
          if (!pending[nm]){ pending[nm] = true; genAsync(nm, descFor(nm)); }
          showGen(img);   // 生成中スピナー（テンプレ/旧アイコンのチラ見えも防ぐ）
        }
      }
    } catch(e){}
  }
  // v292Dfix121e: the settings "↻ で再生成" button regenerates the v100 template avatar,
  // but our AI cache is keyed separately, so it didn't refresh the AI icon. Capture clicks
  // on a regenerate control, find the character (alt of the card's avatar img, or its 名前
  // field), and invalidate its AI cache → the sweep then regenerates from the CURRENT
  // description (おしん: 説明を細かく書き換えてもアイコンが変わらない). Editing the desc and
  // pressing 保存 also regenerates automatically via the desc-hash key.
  try {
    document.addEventListener('click', function(ev){
      try {
        var t = ev.target; if (!t || !t.closest) return;
        var probe = t.closest('button,[role="button"],a') || t;
        var txt = (probe.textContent || '') + ' ' + ((probe.getAttribute && (probe.getAttribute('title') || probe.getAttribute('aria-label'))) || '');
        // only a small control (not a big wrapper that merely CONTAINS the regen button)
        if (txt.length > 40) return;
        if (!/再生成|↻|↺|⟳|🔄/.test(txt)) return;
        var card = t.closest('.npc-card') || t.closest('.v100-clean') || t.closest('[class*="card"]') || t.parentNode;
        var nm = '';
        var img = card && card.querySelector ? card.querySelector('img[alt]') : null;
        if (img) nm = (img.getAttribute('alt') || '').trim();
        if (!nm && card && card.querySelector){ var ni = card.querySelector('input[type="text"]'); if (ni) nm = (ni.value || '').trim(); }
        if (nm){
          // v292Dfix524: ↻一本化。fix197がv292av2_(データ画像=fix517bローカル優先の権威)を持つキャラは
          //   同じ↻でfix197.regenForが権威画像を作り直すため、fix118側(OpenRouter prompt + pollinations)の
          //   二重生成(二重課金)を抑止。権威画像が無いキャラはfix118が唯一のアバターなので従来どおり再生成(退行なし)。
          var __f524skip = false;
          try {
            var __f197c = window.__v292Dfix197;
            if (__f197c && typeof __f197c.keyFor === 'function'){
              var __av524 = localStorage.getItem('v292av2_' + __f197c.keyFor(nm));
              if (typeof __av524 === 'string' && __av524.indexOf('data:') === 0) __f524skip = true;
            }
          } catch(e){}
          if (!__f524skip) invalidate(nm);
        }
      } catch(e){}
    }, true);
  } catch(e){}
  // v292Dfix121f: apply AI avatars the INSTANT the settings panel / new cards render,
  // rather than waiting up to 1.2s for the next sweep tick — this removes the flash of
  // the old/template icon when おしん opens 設定 (cached avatars apply immediately; not-
  // yet-ready ones show the 生成中 spinner instead of the old icon).
  try {
    var moPend = false;
    function moRun(){ moPend = false; try { if (window.__aiAvatar && window.__aiAvatar.enabled && window.__aiAvatar.enabled()){ window.__aiAvatar.refreshAll(); sweepSettingsAvatars(); } } catch(e){} }
    function moSchedule(){ if (moPend) return; moPend = true; (window.requestAnimationFrame || function(cb){ setTimeout(cb, 16); })(moRun); }
    var mo2 = new MutationObserver(function(muts){
      for (var i = 0; i < muts.length; i++){
        var a = muts[i].addedNodes; if (!a) continue;
        for (var j = 0; j < a.length; j++){
          var n = a[j]; if (!n || n.nodeType !== 1) continue;
          var hit = (n.matches && n.matches('.settingsPanel,.npc-card,.v292-dlg-card,.v100-img,.v100-npc-img,img'))
                 || (n.querySelector && n.querySelector('.settingsPanel,.npc-card,.v292-dlg-card,.v100-img,.v100-npc-img,img'));
          if (hit){ moSchedule(); return; }
        }
      }
    });
    if (document.body) mo2.observe(document.body, { childList: true, subtree: true });
  } catch(e){}
  // v292Dfix120b: the LLM prompt finishes async; the single swapAvatar at onload can
  // miss a card that rendered (or got re-rendered by fix66/fix110/fix119) on another
  // tick — so the icon stays stuck on the fallback template. A low-frequency sweep
  // re-applies cached prompts to conv-log cards AND settings avatars. Idempotent:
  // src is only rewritten when different; gen is only kicked for uncached names
  // (so failed gens also retry). No-op when AI off.
  try {
    setInterval(function(){
      try {
        if (window.__aiAvatar && window.__aiAvatar.enabled && window.__aiAvatar.enabled()){
          window.__aiAvatar.refreshAll();
          sweepSettingsAvatars();
        }
      } catch(e){}
    }, 1200);
  } catch(e){}
})();

/* =====================================================================
 * v292Dfix119: symbol-only dialogue order repair
 * ---------------------------------------------------------------------
 * おしん 2026-05-27「ちょっと会話ログおかしいんよね」：会話ログのカードが
 * 物語と逆順に並ぶ。原因は fix70(dialogue-order) の norm() が「」『』（）…⋯。、
 * 等を全部除去するため、「………」のような記号だけのセリフ（無言・沈黙）が
 * 空文字に正規化される点。fix70 は空文字を順序indexから除外し、さらにカードを
 * その空キーで照合できず fallback(=末尾)に飛ばすので、記号セリフだけが会話ログの
 * 一番下に落ちて順序が崩れる。
 *
 * 本fixは __v292Dfix66.repair を（全スクリプトのwrap後＝window load後に）最外周で
 * もう一度wrapし、fix70 のリオーダー後に「補正リオーダー」を最後に走らせる。
 * キーは key(t)=norm(t) が空なら §sym§+生テキスト(空白除去) をフォールバックに使う
 * ので、記号のみセリフでも物語内の正しい位置を保持して照合できる。物語側
 * (S.turns の narrative / playerText) とカード側で同じ key() を使うため一致する。
 * 既に整列済みなら DOM 操作をスキップ（冪等・flicker防止）。fix70 自体は無改変
 * （repo専用ファイルのため）。fix70→本fix の二重整列だが最終DOMは本fixが決める。
 * ===================================================================== */
(function v292Dfix119(){
  if (window.__v292Dfix119) return;
  function norm(t){ return String(t == null ? '' : t).replace(/[「」『』（）\(\)\s　…⋯。、！？!.,]/g, ''); }
  function key(t){ var n = norm(t); if (n) return n; return '§sym§' + String(t == null ? '' : t).replace(/\s+/g, ''); }
  function getTurns(){
    try { if (typeof S !== 'undefined' && S && S.turns) return S.turns; } catch(e){}
    try { var r = localStorage.getItem(window.__chr6Key ? window.__chr6Key() : 'chr6'); if (r){ var p = JSON.parse(r); if (p && p.turns) return p.turns; } } catch(e){}
    return [];
  }
  function extractOrdered(narr){
    if (!narr) return [];
    var s = String(narr), out = [], m;
    var re = /<say\s+who="[^"]*"\s*>([\s\S]*?)<\/say>/g;
    while ((m = re.exec(s)) !== null) out.push({ pos: m.index, text: m[1].trim() });
    var re2 = /[「（(]([^「」（）()]{1,60})[」）)]/g;
    while ((m = re2.exec(s)) !== null) out.push({ pos: m.index, text: m[1].trim() });
    out.sort(function(a, b){ return a.pos - b.pos; });
    var seen = {}, res = [];
    out.forEach(function(x){ var k = key(x.text); if (!seen[k]){ seen[k] = 1; res.push(x.text); } });
    return res;
  }
  function buildOI(){
    var turns = getTurns(), oi = {}, idx = 0;
    turns.forEach(function(t){
      if (t && t.playerText){ var k = key(t.playerText); if (!(k in oi)) oi[k] = idx++; }
      extractOrdered(t && t.narrative).forEach(function(dt){ var k = key(dt); if (!(k in oi)) oi[k] = idx++; });
    });
    return oi;
  }
  function cardKey(c){ var e = c.querySelector('.dlg-text'); return key(e ? e.textContent : ''); }
  function reorderFixed(){
    try {
      var stream = document.getElementById('dialogue-stream');
      if (!stream) return;
      var oi = buildOI();
      var cards = Array.prototype.slice.call(stream.querySelectorAll('.v292-dlg-card'));
      if (cards.length < 2) return;
      var dec = cards.map(function(c, di){ var k = cardKey(c); return { c: c, o: (k in oi) ? oi[k] : (10000 + di), di: di }; });
      var sorted = dec.slice().sort(function(a, b){ return a.o !== b.o ? a.o - b.o : a.di - b.di; });
      var changed = false;
      for (var i = 0; i < sorted.length; i++){ if (sorted[i].di !== dec[i].di){ changed = true; break; } }
      if (!changed) return;
      sorted.forEach(function(d){ stream.appendChild(d.c); });
      try { console.log('[v292Dfix119] symbol-order corrected', sorted.length, 'cards'); } catch(_){}
    } catch(e){}
  }
  // NOTE: do NOT wrap __v292Dfix66.repair — later fixes (dedup) re-assign it on a
  // timer and clobber the wrap (the classic "timing war"). Instead observe the
  // stream directly: a MutationObserver fires reorderFixed after any card change,
  // and a low-frequency interval re-attaches the observer if the stream node is
  // replaced and acts as a safety net. reorderFixed is idempotent (no DOM op when
  // already sorted) so it can't loop on its own mutations.
  var scheduled = false;
  function schedule(){
    if (scheduled) return;
    scheduled = true;
    var raf = window.requestAnimationFrame || function(cb){ return setTimeout(cb, 16); };
    raf(function(){ scheduled = false; reorderFixed(); });
  }
  var observed = null, mo = null;
  function attach(){
    var stream = document.getElementById('dialogue-stream');
    if (!stream) return false;
    if (stream === observed && mo) return true;   // already watching this node
    try { if (mo) mo.disconnect(); } catch(e){}
    observed = stream;
    try {
      mo = new MutationObserver(function(){ schedule(); });
      mo.observe(stream, { childList: true });
    } catch(e){ mo = null; }
    reorderFixed();
    return true;
  }
  function install(){
    if (window.__v292Dfix119) return;
    window.__v292Dfix119 = true;
    // v292Dfix189b: fix119 を停止。fix119 は narrative(本文)から順序を抽出して会話ログを
    //   並べ替える旧実装だが、これは fix70b(_convSays 由来＝正しい時系列) とは別ソースで、
    //   両者が互いの並べ替えに MutationObserver で反応し合い、毎秒数十回カードを付け替えて
    //   会話ログが「点滅」する(実測 16〜48 mutations/秒の無限churn)。しかも本文ベースの順序は
    //   fix70 と同じく誤り(時系列バグの元)。順序は fix70b に一本化し、fix119 は observer/interval
    //   を張らずに停止する(install を no-op)。フラグは立てて再installも抑止。
    try { console.log('[v292Dfix119] disabled by fix189b — ordering unified to fix70b'); } catch(_){}
    return;
  }
  if (document.readyState === 'complete') install();
  else window.addEventListener('load', install);
})();

// v292Dfix262: narrative救済キャップ8→40 (fix155/12/14のslice(0,8)。DeepSeek長文=毎ターン11〜18段落で本文後半欠落の真因) 2026-06-11
