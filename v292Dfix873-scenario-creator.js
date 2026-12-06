// =====================================================================
// Chronicle TRPG - v292Dfix873: SCENARIO_CREATOR_DEPTH_V1（home 専用・lane 13 / GPT 裁定 #L13entry）
// ---------------------------------------------------------------------
// ■ これは何か
//   「＋ シナリオを作る」を押したときに、いきなり全項目のエディタを出すのをやめ、
//   **深さを 3 つだけ**選ばせる。3 つとも行き着く先は **同じ fix820.create()**（schema 変更 0）。
//     [1] おまかせで作る      … OMAKASE_CREATE → 下書きを見せる → 始める / 少し直す
//     [2] 物語の種から作る    … 世界・主人公を一言ずつ → EXPAND_EXISTING → 同じ確認カード
//     [3] しっかり作る        … 今までの SC_EDIT（1 バイトも変えない）
//
// ■ 壊さない約束（1 つでも破ったら実装ミス）
//   NO_FIX825_REWRITE  … fix825 の node / handler / view / overlay を書き換えない。
//                        入口は #scView への **capture phase** listener 1 つだけで、
//                        [data-sc-act="new"] を拾って stopPropagation する（fix825 は bubble phase）。
//                        kill 中はこの listener が何もしないので、click は素通りで従来の openNew() に届く。
//   OWN_CONTAINER      … 描画は自前の #sc873View（#scView の兄弟）だけ。class 'mid' を **付けない**
//                        （fix825 wire() が section.mid から listSec を拾うため）。
//                        .card / [data-open] / [data-v] / #newCard / #playBtn も使わない。
//   OVERLAY_NOT_MINE   … #scOverlay に触らない（confirm / review / offer / fix872 衝突ダイアログは fix825 の持ち物）。
//                        closeOverlay() 相当を 1 度も呼ばない。
//   ADOPT_BEFORE_SAVE  … 確認カードが **採用の瞬間**。候補は fix825 の S.candidate に居るだけで、
//                        「▶」を押すまで store には 1 バイトも書かない（AI EXPAND != SAVE / fix825 契約）。
//   NO_STORY_BEFORE_ADOPTION … fix819.instantiate は api.start() 経由だけ。確認カードを見る前には呼ばれない。
//   LS_WRITE_0         … localStorage へ 1 バイトも書かない（読むのは自分の kill key だけ）。
//                        auth 系 key（v292ProxyUrl / v292ProxyPass / v292GoogleToken 等）は **読まない**。
//   NO_CODES_NO_AUTH   … 画面に内部 code を出さない。「Google ログイン」「アクセスコード」「合言葉」
//                        「プロキシ」を creator の文面に **1 度も**出さない（公開導線の目標）。
//   TRANSPORT_AUTHORITY … AI 可否は fix823 が呼び出し時に自分で見る。fix873 は再計算しない。
//                        3 枚のカードは **auth 状態で出し分けない**（隠さない・無効化しない）。
//   ONE_CLICK_ONE_GENERATION … 「🎲 別の案を作る」は 1 click = 1 生成。生成中は disabled。自動再試行 0。
//   FIX872_UNTOUCHED   … 同期（cloudRev 0 / dirty）は fix820.create() がやる。fix873 は meta を触らない。
//
// 検証口: window.__v292Dfix873 = { version, state, api }
// kill: localStorage['v292Dfix873Off'] = '1' → 深さ選択を出さず、従来どおり SC_EDIT へ直行。
// =====================================================================
(function(){
  'use strict';
  if (window.__v292Dfix873) return;
  var TAG = '[v292Dfix873:scenario-creator]';
  var VERSION = 'v292Dfix873-20261020-creator-v1.0a';   /* v1.0a: uifix-a #sc873View のスクロール箱化（フッター重なり・スクロール不可の修正） */

  var DEFAULT_TITLE = '新しい物語';

  /* ---------- 文面（GPT 裁定 #L13entry でそのまま確定した文字列） ---------- */
  var COPY = {
    head: 'どうやって作りますか？',
    cards: [
      { key: 'OMAKASE', t: 'おまかせで作る',     d: '何も決めなくて大丈夫。Chronicleがシナリオ案を作ります。' },
      { key: 'SEED',    t: '物語の種から作る',   d: '世界と主人公をひとことずつ。残りをChronicleが広げます。' },
      { key: 'FULL',    t: 'しっかり作る',       d: '世界やキャラを細かく決めます。必要なところはAIにも任せられます。' }
    ],
    foot: 'どれを選んでも、できあがるのは同じ「シナリオ」です。',
    back: '← もどる',
    seedHead: '物語の種',
    seedLore: 'どんな世界ですか？',
    seedHero: 'どんな主人公ですか？',
    seedNpc: 'いっしょに出る人（任意）',
    seedGo: 'つづける',
    /* ★SEEDWORLD1（物語の種 段 1） */
    swLoreHint: '場所も書けます。例：高校の旧校舎で、昔から怪談が残っている／廃墟になった遊園地で、夜だけ観覧車が回る',
    // ★GUIDE1（Owner 2026-11-14 iPhone 実機「何を入れたらいいか迷う」）: 欄の下に常に見える書き方の案内（kill v292DfixGUIDE1Off='1'）
    swLoreGuide: '思いついたことを自由に書いて大丈夫です。一言だけでも、長くても構いません。場所・時代・雰囲気（ホラー、恋愛、冒険など）・いま起きていること・その世界の決まりごと、書けるものだけで OK です。足りないところは Chronicle が補い、次の画面で確かめて直せます。',
    swMore: 'もっと細かく決める（任意）',
    swLoc: '舞台（どこから始まる？）',        swLocEx: '例：高校の旧校舎の三階／廃墟になった遊園地の観覧車の下',
    swTone: '雰囲気',                           swToneEx: '例：じわじわ怖い学園ホラー／明るい日常に少しの不思議',
    swStart: '始まりの場面',                    swStartEx: '例：放課後、忘れ物を取りに旧校舎へ戻ると、三階の廊下だけ明かりがついていた',
    swRules: '世界のきまり（物語の間ずっと守る約束）', swRulesEx: '例：幽霊は鏡越しにしか見えない',
    swNote: '空いている欄は Chronicle が世界に合わせて考えます。書いた欄はそのまま使います。',
    swOver: '世界のきまりが長すぎます。300文字までにしてください。',
    swMine: 'あなたが書いた',
    /* ★SEEDWORLD2（物語の種 段 2） */
    s2Check: 'AI で世界観を広げる',
    s2Note: 'チェックすると、あなたの文はそのまま残し、そのあとに Chronicle が世界観のつづき（150〜250字ほど）を足します。足した部分は次の画面で見分けられ、直したり消したりできます。',
    s2Head: 'Chronicle が足した世界観',
    s2Tag: 'AI が補った設定',
    s2Keep: 'あなたの書いた文はそのまま先頭に残ります。ここは「▶」を押す前に直せます。',
    s2Del: 'この補足を使わない',
    s2Strip: '禁止の文を外す',
    s2Warn: '禁止の決まりが含まれます。AI が足したつづきに「〜してはいけない」型の文があります。このまま始めると、物語の中で「世界の掟」として扱われることがあります（「世界のきまり」の欄には入りません）。要らなければ、下で消すか「禁止の文を外す」を押してください。',
    s2Gone: 'つづきは使いません。あなたの書いた文だけで始まります。「🎲 別の案を作る」でもう一度広げられます。',
    s2Why: { TOO_LONG: 'つづきが長すぎたため', DUP: '内容があなたの文とほぼ同じだったため', EMPTY: 'つづきが空だったため', MISSING: 'AI からつづきが返らなかったため', TOO_SHORT: 'つづきが短すぎたため', LORE_FULL: 'あなたの世界観がすでに長いため', PREFIX_BROKEN: '安全のため', BUDGET: 'ほかの欄（登場人物など）を優先したため', NO_LORE: '世界観が空だったため', MODE: '' },
    s2NotAdded: '世界観のつづきは今回は足されませんでした（%s）。他の欄は広がっています。「🎲 別の案を作る」でもう一度ためせます。',
    s2Long: '合計が{cap}文字を超えています。超えた分は、物語の途中の指示には入りません（保存はされます）。',   /* ★LORECAP1: {cap} = LORE1 が届ける上限（2000・kill で 400） */
    /* ★SEEDHERO1（種の主人公）／★SEEDNPC1e（呼び名だけの人に名前を付ける） */
    h1Head: 'Chronicle が足した主人公の説明',
    h1Tag: 'AI が補った設定',
    h1Keep: 'あなたの書いた説明はそのまま先頭に残ります。性格・外見・立場と口調の行は、「▶」を押す前にここで直せます。',
    h1Del: 'この補足を使わない',
    h1Gone: '補足は使いません。あなたの書いた説明だけで始まります。「🎲 別の案を作る」でもう一度足せます。',
    h1Why: { TOO_LONG: '補足が長すぎたため', DUP: '内容があなたの説明とほぼ同じだったため', EMPTY: '補足が空だったため', MISSING: 'AI から補足が返らなかったため', TOO_SHORT: '補足が短すぎたため',
             AGENCY: '主人公の決意や行動予定の文だけだったため（主人公の意思はあなたのものなので足しません）', HERO_FULL: 'あなたの説明が十分長いため', BUDGET: '出力の余裕が足りなかったため', PREFIX_BROKEN: '安全のため' },
    h1NotAdded: '主人公の説明の補足は今回は足されませんでした（%s）。他の欄は広がっています。',
    h1Cnt: '全体 %n 文字（目安 120 字まで）',
    n1Head: '名前を付けた人',
    n1Tag: 'AI が付けた名前',
    n1Label: '登場人物 %n の名前',
    n1Note: '「%s」は呼び名として説明に残しています。名前はここで直せます。',
    n1Keep: '「%s」のままにする',
    swRulesRow: '世界のきまり',
    genOmakase: 'シナリオを組み立てています…',
    genSeed: '物語を広げています…',
    revHead: 'できました',
    revTitle: 'タイトル',
    start: '▶ このシナリオで始める',
    tweak: '✎ 少し直す',
    again: '🎲 別の案を作る',
    revNote: '「▶」を押すと、このシナリオが保存されて物語が始まります。',
    randomNote: '自動生成を使えなかったため、ランダムに作りました。',
    seedKept: '自動補完を今は使えません。入力した内容はそのまま残しています。',
    seedKeptGo: '✎ 自分で書きつづける',
    failHead: 'うまく作れませんでした',
    failBody: 'もう一度ためすか、自分で作ることもできます。',
    retry: 'もう一度ためす',
    manual: '✎ 自分で作る',
    /* ★UI4c: 保存に失敗したときの画面（見出し・理由・書いた内容は残っていること） */
    sfHead: '保存できませんでした',
    sfKeep: '書いた内容と作った案は消えていません。',
    sfRetry: 'もう一度保存する',
    sfFix: '✎ 内容を見直す',
    sfWhy: { NO_TITLE: 'タイトルが空です。', NPC_WITHOUT_NAME: '名前の無い登場人物がいます。', START_RULES_TOO_LONG: '世界のきまりが長すぎます。',
             ID_ALLOCATION_EXHAUSTED: 'シナリオの番号をうまく決められませんでした。', ID_COLLISION_EXHAUSTED: 'シナリオの番号をうまく決められませんでした。',
             META_WRITE_FAILED: 'この端末に書き込めませんでした（空き容量が足りないのかもしれません）。', BODY_WRITE_FAILED: 'この端末に書き込めませんでした（空き容量が足りないのかもしれません）。',
             ROLLBACK_FAILED: 'ページを読み込み直してから、もう一度お試しください。', HARD_STOP: 'ページを読み込み直してから、もう一度お試しください。' },
    sfWhyDefault: 'この端末にシナリオを保存できませんでした。',
    sfFixOnly: { NO_TITLE: 1, NPC_WITHOUT_NAME: 1, START_RULES_TOO_LONG: 1, ROLLBACK_FAILED: 1, HARD_STOP: 1 }
  };
  /* 画面に出してはいけない語（自己検査。harness も同じ表を使う） */
  var FORBIDDEN = ['Google', 'ログインし', 'アクセスコード', '合言葉', 'プロキシ', 'proxy', 'token', 'API'];

  /* ---------- deps（呼ぶだけ・無ければ黙って従来動作） ---------- */
  function lsg(k){ try { return localStorage.getItem(k); } catch(e){ return null; } }
  function loreCap(){ return lsg('v292DfixLORE1CapOff') === '1' ? 400 : 2000; }   /* ★LORECAP1（2026-12-06）: 表示だけ。LORE1 の送る上限と同じ数 */
  function off(){ return lsg('v292Dfix873Off') === '1'; }
  /* ★UI4c (2026-11-12 Owner): 「▶ このシナリオで始める」の保存に失敗したとき、見出しを「保存できませんでした」にして ▶ を出さない。
     理由はやさしい日本語だけ（code は console だけ）。書いた内容（fix825 の下書き）はそのまま。やり直しは既存の save() をもう一度呼ぶか、既存の編集画面へ。
     kill: localStorage v292DfixUI4cOff='1' → 従来どおり（確認カードを描き直して下に 1 行）。 */
  function ui4cOff(){ return lsg('v292DfixUI4cOff') === '1'; }
  function M825(){ var m = window.__v292Dfix873TestHook825 || window.__v292Dfix825; return (m && m.api) ? m : null; }
  function A(){ var m = M825(); return m ? m.api : null; }
  function str(v){ return (v == null) ? '' : String(v); }
  function trim(v){ return str(v).replace(/^\s+|\s+$/g, ''); }
  function isObj(o){ return !!o && typeof o === 'object' && Object.prototype.toString.call(o) !== '[object Array]'; }
  function isArr(o){ return Object.prototype.toString.call(o) === '[object Array]'; }
  function esc(t){ return str(t).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function el(id){ try { return document.getElementById(id); } catch(e){ return null; } }

  /* ---------- ★SEEDWORLD1（2026-11-10・Local 候補・物語の種 段 1・GPT #127-RQ ③ GO） ----------
     要望（Owner 実例）: 種から作った物語の世界観メモが「辺鄙な島にある高校の怪異」の 1 行だけになり、詳しい世界観を入れる場所が無かった。
     直し方（ここだけ・fix823 / fix436 / fix820 / fix825 / 保存の形は 1 バイトも変えない・AI 呼び出しは増やさない）:
       ① 「どんな世界ですか？」を複数行（textarea）にして、場所も書けると分かる見本を出す。
       ② 「もっと細かく決める（任意）」（<details>・最初は閉じている）に 4 欄:
            舞台 → scene.loc ／ 雰囲気 → scene.tone ／ 始まりの場面 → startCondition ／ 世界のきまり → startRules（300 code point）
          書いた欄は fix823 の filled／fix436 の protected_ に乗る＝AI は上書きしない。空の欄は今までどおり AI が埋める。
          世界のきまりは 300 を超えたら「つづける」の前に止める（超えたまま進むと保存で START_RULES_TOO_LONG になり、AI の 1 回が無駄になるため）。
       ③ 確認カードに「世界のきまり」の行と、ユーザーが書いた行への小さな印「あなたが書いた」（表示だけ・保存 0）。
     kill: localStorage v292DfixSEEDWORLD1Off='1' → 種の画面（HTML）も seededDraft も 93-m とバイト単位で同じ。
     診断: window.__v292DfixSEEDWORLD1 = { version, on(), rulesCount(text), status() }（localStorage へ書かない・入力の文字は残さない） */
  var SW = { version: 'seedworld1-a-20261110' };
  var SW_RULES_MAX = 300;
  function skwOff(){ return lsg('v292DfixSEEDWORLD1Off') === '1'; }
  /* fix820 の normRules / codePoints と同じ数え方（SC_EDIT の「n / 300」と一致）。fix820 があればそれを使う */
  function normRulesLocal(v){
    try { var m = window.__v292Dfix820; if (m && typeof m.normRules === 'function') return m.normRules(v); } catch(e){}
    return (v == null) ? '' : String(v).replace(/\r\n?/g, '\n').replace(/^\s+|\s+$/g, '');
  }
  function cpCount(v){
    try { var m = window.__v292Dfix820; if (m && typeof m.codePoints === 'function') return m.codePoints(v); } catch(e){}
    var n = 0, t = String(v == null ? '' : v);
    for (var i = 0; i < t.length; i++){
      var c = t.charCodeAt(i);
      if (c >= 0xD800 && c <= 0xDBFF && i + 1 < t.length){ var d = t.charCodeAt(i + 1); if (d >= 0xDC00 && d <= 0xDFFF) i++; }
      n++;
    }
    return n;
  }
  function nl(v){ return str(v).replace(/\r\n?/g, '\n'); }

  /* ---------- ★SEEDWORLD2（2026-11-10・Local 候補・物語の種 段 2・GPT #127-RQ ③ 段 2 の条件つき） ----------
     要望（Owner 実例）: 種から作ると世界観メモが「辺鄙な島にある高校の怪異」の 1 行だけで物足りない。
     直し方: 種の画面に「AI で世界観を広げる」（既定 OFF・入れた人だけ）。ON のとき、**既存の 1 回の AI 呼び出しの中で**
       世界観のつづき（150〜250字ほど）を作らせ、scene.lore ＝ ユーザーの原文 + 改行 + 「（AI が補った設定）」+ 改行 + つづき。
       ・原文は 1 文字も変えず先頭に（fix823 が indexOf===0 を自己検査）。AI 呼び出しの増加 0。
       ・確認カードでつづきを枠で区別して見せ、その場で編集・削除できる（編集は候補を直接直す＝「▶」「少し直す」はそのまま使う）。
       ・つづきの「〜てはいけない」型の文は startRules に **入らない**（startRules は原文のまま）。ただし lore に入る以上 fix444 が
         掟として拾いうるので、確認カードに「禁止の決まりが含まれます」と出し、「禁止の文を外す」ボタンを付ける。
       ・fix825 は 1 バイトも変えない: expand の直前に fix823.armLoreAppend()（1 回限りの合図）を出し、直後に必ず消す。
     kill: localStorage v292DfixSEEDWORLD2Off='1' → チェック自体を出さない（= SEEDWORLD1 と同じ画面・同じ HTML）。v292DfixSEEDWORLD1Off も効く（段 1 ごと戻る）。
     診断: window.__v292DfixSEEDWORLD2 = { version, on(), status() }（入力の文字は残さない） */
  var SW2 = { version: 'seedworld2-a-20261110', armed: 0 };
  function sw2On(){ return !skwOff() && lsg('v292DfixSEEDWORLD2Off') !== '1'; }
  function F823(){ return window.__v292Dfix823 || null; }
  function loreSep(){ var f = F823(); return (f && f.LORE_ADD_SEP) || '\n（AI が補った設定）\n'; }
  /* 候補の lore を「原文 / つづき」に分ける（区切りが無ければ add は null） */
  function splitLore(lore){
    var l = str(lore), sep = loreSep(), i = l.indexOf(sep);
    if (i < 0) return { user: l, add: null };
    return { user: l.slice(0, i), add: l.slice(i + sep.length) };
  }
  function prohibList(t){ var f = F823(); try { return (f && f.loreProhibitions) ? f.loreProhibitions(t) : []; } catch(e){ return []; } }

  /* ---------- state（memory only。LS / sessionStorage / 新 key 0） ---------- */
  var S = {
    installed: false, view: null,           /* null | 'PICK' | 'SEED' | 'GEN' | 'REVIEW' | 'FAIL' | 'SEEDKEPT' */
    mode: null,                             /* 'OMAKASE' | 'SEED' */
    busy: false, gens: 0, picks: 0,
    candidate: null, report: null, title: '',
    seed: { lore: '', hero: '', npc: '', title: '', loc: '', tone: '', start: '', rules: '', expandLore: false },   /* ★SEEDWORLD1: loc/tone/start/rules を足した ／ ★SEEDWORLD2: expandLore（チェック・メモリだけ） */
    loreSplit: null, addOff: false,          /* ★SEEDWORLD2: 確認カードの「原文 / つづき」。メモリだけ */
    heroSplit: null, heroOff: false, nicks: [], aliasRes: [],   /* ★SEEDHERO1 / SEEDNPC1e: メモリだけ */
    worldOpen: false,                       /* ★SEEDWORLD1: 「もっと細かく決める」の開閉（メモリだけ・保存しない） */
    lastFail: null                          /* code は **画面に出さない**。console / state 用 */
  };

  var host = null;                          /* #sc873View */

  /* ---------- style（新しい <style> 1 枚。#scStyle は 1 バイトも触らない） ---------- */
  function injectStyle(){
    if (el('sc873Style')) return;
    var s = document.createElement('style'); s.id = 'sc873Style';
    s.textContent =
      '#sc873View{flex:1;min-width:0}' +
      /* ★uifix-a(2026-10-20・iPhone 実機で発覚): #sc873View は class 'mid' を付けない約束なので、
         section.mid の overflow:auto を**受け継いでいなかった**。HOME は body{height:100%;overflow:hidden} の
         画面固定レイアウトで、スクロールできるのは section.mid / aside だけ。そのため長い「できました」が
         main の外へはみ出して下のフッター（#v888footer）の上に重なって描かれ、ページもスクロールできなかった。
         → section.mid と同じく「自分の中でスクロールする箱」にする（min-height:0 は縦並びの flex で縮めるため）。
         中身が箱に収まる時は見た目 1px も変わらない。 */
      '#sc873View{min-height:0;overflow:auto}' +
      /* ★uifix-a: 携帯幅では section.mid と同じ 14px の余白（無いとカードの右端が画面の縁に貼りつき、切れて見える）。
         PC / iPad 幅（641px 以上）は 1px も変えない。 */
      '@media(max-width:640px){#sc873View{padding:14px}}' +
      '.sc873-cards{display:flex;flex-direction:column;gap:8px;margin:4px 0 12px}' +
      '.sc873-card{display:block;width:100%;text-align:left;padding:14px;border:1px solid var(--line);' +
        'border-radius:10px;background:var(--panel);color:var(--tx);cursor:pointer;font:inherit}' +
      '.sc873-card:hover{border-color:var(--acc2)}' +
      '.sc873-card:disabled{opacity:.45;cursor:default}' +
      '.sc873-ct{font-size:15px;font-weight:700;display:flex;align-items:center;gap:8px;flex-wrap:wrap}' +
      '.sc873-cd{font-size:12.5px;color:var(--dim);line-height:1.55;margin-top:4px}' +
      '.sc873-foot{font-size:12px;color:var(--dim);line-height:1.6;padding:2px 0 8px}' +
      '.sc873-gen{padding:34px 0;text-align:center;color:var(--dim);font-size:13.5px}' +
      '.sc873-rev{border:1px solid var(--line);border-radius:10px;background:var(--panel);padding:14px;margin:4px 0 12px}' +
      '.sc873-grid{display:grid;grid-template-columns:auto 1fr;gap:6px 12px;font-size:13px;line-height:1.6;margin-top:10px}' +
      '@media(max-width:420px){.sc873-grid{grid-template-columns:1fr;gap:2px 0}}' +
      '.sc873-k{color:var(--dim);font-size:11.5px;white-space:nowrap}' +
      '.sc873-v{overflow-wrap:anywhere;word-break:break-word}' +
      '.sc873-cta{padding:11px 16px;font-size:14px}' +
      '.sc873-note{font-size:12px;color:var(--dim);line-height:1.6;margin-top:8px}' +
      /* ★SEEDWORLD1: 折りたたみ・数え・「あなたが書いた」の印（新しい class だけ。既存の規則は 1 バイトも変えない） */
      '.sc873-det{margin:12px 0 4px;border:1px solid var(--line);border-radius:10px;background:var(--panel);min-width:0}' +
      '.sc873-det>summary{cursor:pointer;padding:12px 14px;font-size:13.5px;font-weight:700;list-style-position:inside}' +
      '.sc873-det .sc-form{padding:0 14px 6px}' +
      '.sc873-det .sc873-note{padding:0 14px 12px;margin-top:4px}' +
      '.sc873-det textarea,.sc873-det input{min-width:0;max-width:100%;box-sizing:border-box}' +
      '#sc873View textarea{min-width:0;max-width:100%;box-sizing:border-box}' +
      '.sc873-cnt{font-size:11.5px;color:var(--dim);text-align:right}' +
      '.sc873-cnt.over{color:#e5484d;font-weight:700}' +
      /* ★SEEDWORLD2: チェック・AI が足した部分の枠（新しい class だけ） */
      '.sc873-chk{display:flex;gap:10px;align-items:flex-start;padding:8px 0 2px;font-size:13.5px;line-height:1.5;cursor:pointer;min-height:32px}' +
      '.sc873-chk input[type=checkbox]{width:20px;height:20px;min-width:20px;margin:1px 0 0;flex:none;accent-color:var(--acc2,#8b76f0)}' +
      '.sc873-ai{margin-top:12px;padding:10px 12px;border:1px dashed var(--acc2,#8b76f0);border-radius:10px;min-width:0}' +
      '.sc873-ai-h{font-size:13px;font-weight:700;display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px}' +
      '.sc873-ai-tag{padding:0 6px;border:1px solid var(--acc2,#8b76f0);border-radius:8px;font-size:10.5px;font-weight:400;color:var(--acc2,#8b76f0);white-space:nowrap}' +
      '.sc873-ai textarea{width:100%}' +
      '.sc873-ai [hidden]{display:none!important}' +
      '.sc873-warn{margin-top:8px;padding:8px 10px;border-radius:8px;background:rgba(229,160,60,.14);border:1px solid rgba(229,160,60,.55);font-size:12.5px;line-height:1.6}' +
      '.sc873-ai-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}' +
      '.sc873-mine{display:inline-block;margin-left:8px;padding:0 6px;border:1px solid var(--line);border-radius:8px;font-size:10.5px;color:var(--dim);white-space:nowrap}';
    (document.head || document.documentElement).appendChild(s);
  }

  /* ---------- container ---------- */
  function scView(){ return el('scView'); }
  function ensureHost(){
    if (host && host.parentNode) return host;
    var sc = scView(); if (!sc || !sc.parentNode) return null;
    host = el('sc873View');
    if (!host){
      host = document.createElement('div');
      host.id = 'sc873View';                 /* ★class 'mid' を付けない（fix825 wire() の listSec 誤認防止） */
      sc.parentNode.insertBefore(host, sc.nextSibling);
    }
    return host;
  }
  /* 自分を出す = #scView を隠す（これで fix825 の expand() が review overlay を出さない） */
  function showSelf(){
    injectStyle();
    var h = ensureHost(), sc = scView();
    if (!h || !sc) return false;
    sc.hidden = true; h.hidden = false;
    return true;
  }
  /* 自分を畳んで fix825 へ返す */
  function handBack(){
    var sc = scView();
    if (host) { host.hidden = true; host.innerHTML = ''; }
    if (sc) sc.hidden = false;
    S.view = null;
  }

  /* ---------- render ---------- */
  function headHtml(title){
    return '<div class="sc-head"><div class="sc-h1">' + esc(title) + '</div>' +
           '<button class="sc-btn" data-c873="back">' + esc(COPY.back) + '</button></div>';
  }
  function renderPick(){
    if (!showSelf()) return;
    S.view = 'PICK';
    var h = headHtml('シナリオを作る');
    h += '<div class="sc873-foot">' + esc(COPY.head) + '</div><div class="sc873-cards">';
    for (var i = 0; i < COPY.cards.length; i++){
      var c = COPY.cards[i];
      h += '<button class="sc873-card" data-c873="pick" data-c873-k="' + esc(c.key) + '">' +
           '<span class="sc873-ct">' + esc(c.t) + '</span>' +
           '<span class="sc873-cd">' + esc(c.d) + '</span></button>';
    }
    h += '</div><div class="sc873-foot">' + esc(COPY.foot) + '</div>';
    host.innerHTML = h;
  }
  function fieldHtml(k, label, v){
    return '<div class="sc-f sc-wide"><label for="sc873_' + esc(k) + '">' + esc(label) + '</label>' +
           '<input id="sc873_' + esc(k) + '" type="text" data-c873-f="' + esc(k) + '" value="' + esc(v) + '"></div>';
  }
  /* ★SEEDWORLD1: 複数行の欄（textarea）。先頭の改行は HTML の textarea が 1 つ落とすので 1 つ足して守る */
  function guide1Off(){ try { return localStorage.getItem('v292DfixGUIDE1Off') === '1'; } catch(e){ return false; } }
  function areaHtml(k, label, v, ph, rows, extra){
    return '<div class="sc-f sc-wide"><label for="sc873_' + esc(k) + '">' + esc(label) + '</label>' +
           '<textarea id="sc873_' + esc(k) + '" rows="' + rows + '" data-c873-f="' + esc(k) + '" placeholder="' + esc(ph).replace(/\n/g, '&#10;') + '">\n' + esc(v) + '</textarea>' +
           (extra || '') + '</div>';
  }
  function inputHtml(k, label, v, ph){
    return '<div class="sc-f sc-wide"><label for="sc873_' + esc(k) + '">' + esc(label) + '</label>' +
           '<input id="sc873_' + esc(k) + '" type="text" data-c873-f="' + esc(k) + '" value="' + esc(v) + '" placeholder="' + esc(ph) + '"></div>';
  }
  function rulesCount(v){ return cpCount(normRulesLocal(v)); }
  function expandHtml(){
    return '<div class="sc-f sc-wide"><label class="sc873-chk" for="sc873_expandLore"><input type="checkbox" id="sc873_expandLore" data-c873-f="expandLore"' + (S.seed.expandLore ? ' checked' : '') + '>' +
           '<span>' + esc(COPY.s2Check) + '</span></label><div class="sc873-note" style="margin-top:2px">' + esc(COPY.s2Note) + '</div></div>';
  }
  function cntHtml(){
    var n = rulesCount(S.seed.rules), over = n > SW_RULES_MAX;
    return '<div class="sc873-cnt' + (over ? ' over' : '') + '" data-c873-cnt>' + n + ' / ' + SW_RULES_MAX + ' 文字</div>';
  }
  function worldBlockHtml(){
    return '<details class="sc873-det" data-c873-det' + (S.worldOpen ? ' open' : '') + '>' +
      '<summary>' + esc(COPY.swMore) + '</summary><div class="sc-form">' +
      inputHtml('loc', COPY.swLoc, S.seed.loc, COPY.swLocEx) +
      inputHtml('tone', COPY.swTone, S.seed.tone, COPY.swToneEx) +
      areaHtml('start', COPY.swStart, S.seed.start, COPY.swStartEx, 2) +
      areaHtml('rules', COPY.swRules, S.seed.rules, COPY.swRulesEx, 2, cntHtml()) +
      '</div><div class="sc873-note">' + esc(COPY.swNote) + '</div></details>';
  }
  function renderSeed(){
    if (!showSelf()) return;
    S.view = 'SEED';
    var h = headHtml(COPY.seedHead);
    var on = !skwOff();
    h += '<div class="sc-form">' +
      (on ? areaHtml('lore', COPY.seedLore, S.seed.lore, COPY.swLoreHint, 3, guide1Off() ? '' : '<div class="sc873-note" data-c873-guide1 style="margin-top:6px">' + esc(COPY.swLoreGuide) + '</div>') : fieldHtml('lore', COPY.seedLore, S.seed.lore)) +
      (sw2On() ? expandHtml() : '') +
      fieldHtml('hero', COPY.seedHero, S.seed.hero) +
      fieldHtml('npc', COPY.seedNpc, S.seed.npc) +
      '</div>' +
      (on ? worldBlockHtml() + '<div class="sc873-note" data-c873-seedmsg></div>' : '') +
      '<div class="sc-acts"><button class="sc-btn sc-primary sc873-cta" data-c873="seedGo">' + esc(COPY.seedGo) + '</button></div>';
    host.innerHTML = h;
  }
  function renderGen(){
    if (!showSelf()) return;
    S.view = 'GEN';
    host.innerHTML = headHtml('シナリオを作る') +
      '<div class="sc873-gen">' + esc(S.mode === 'SEED' ? COPY.genSeed : COPY.genOmakase) + '</div>';
  }
  function row(label, v, mine){
    if (!trim(v)) return '';
    return '<div class="sc873-k">' + esc(label) + '</div><div class="sc873-v">' + esc(v) +
           (mine ? '<span class="sc873-mine">' + esc(COPY.swMine) + '</span>' : '') + '</div>';
  }
  /* ★SEEDWORLD1: ユーザーが書いた欄か（表示だけ。候補の値が入力と同じ＝ユーザーの文のまま） */
  function isMine(userVal, candVal){
    if (skwOff()) return false;
    var u = trim(nl(userVal)); return !!u && u === trim(nl(candVal));
  }
  function renderReview(){
    if (!showSelf()) return;
    S.view = 'REVIEW';
    var c = S.candidate || {}, sc = isObj(c.scene) ? c.scene : {};
    var cast = isObj(c.cast) ? c.cast : {}, hero = isObj(cast.hero) ? cast.hero : {};
    var npcs = isArr(cast.npcs) ? cast.npcs : [];
    var g = '';
    /* ★SEEDWORLD2: 世界の行は原文だけ（つづきは下の枠）。つづきが無いとき sp.user === sc.lore なので従来と同じ */
    var sp = splitLore(sc.lore); S.loreSplit = sp;
    g += row('世界', sp.user, isMine(S.seed.lore, sp.user));
    g += row('舞台', sc.loc, isMine(S.seed.loc, sc.loc));
    g += row('雰囲気', sc.tone, isMine(S.seed.tone, sc.tone));
    g += row('目的', sc.obj);
    var hsp = sh1On() ? (S.heroSplit || { user: str(hero.desc), add: null }) : null;   /* ★SEEDHERO1: 主人公の行は利用者の文だけ（足した分は下の枠）。足しが無ければ従来と同じ */
    var hdesc = hsp ? hsp.user : hero.desc;
    g += row('主人公', trim(hero.name) + (trim(hdesc) ? '／' + hdesc : ''));
    for (var i = 0; i < npcs.length; i++){
      var n = isObj(npcs[i]) ? npcs[i] : {};
      g += row('登場人物 ' + (i + 1), trim(n.name) + (trim(n.desc) ? '／' + n.desc : ''));
    }
    g += row('はじまり', c.startCondition, isMine(S.seed.start, c.startCondition));
    if (!skwOff()) g += row(COPY.swRulesRow, c.startRules, isMine(S.seed.rules, c.startRules));
    var isRandom = !!(S.report && S.report.generationMode === 'RANDOM_FALLBACK');
    var h = headHtml(COPY.revHead);
    h += '<div class="sc873-rev">' +
      '<div class="sc-f sc-wide"><label for="sc873_title">' + esc(COPY.revTitle) + '</label>' +
      '<input id="sc873_title" type="text" data-c873-f="title" value="' + esc(S.title) + '"></div>' +
      '<div class="sc873-grid">' + g + '</div>' +
      (isRandom ? '<div class="sc873-note">' + esc(COPY.randomNote) + '</div>' : '') +
      heroBoxHtml() + nickBoxHtml() + aiBlockHtml() +
      '</div>';
    h += '<div class="sc-acts">' +
      '<button class="sc-btn sc-start sc873-cta" data-c873="start">' + esc(COPY.start) + '</button>' +
      '<button class="sc-btn sc873-cta" data-c873="tweak">' + esc(COPY.tweak) + '</button>' +
      '<button class="sc-btn" data-c873="again"' + (S.busy ? ' disabled' : '') + '>' + esc(COPY.again) + '</button>' +
      '</div>';
    h += '<div class="sc873-note">' + esc(COPY.revNote) + '</div>';
    h += '<div data-c873-msg></div>';
    host.innerHTML = h;
    if (sw2On() && S.loreSplit && S.loreSplit.add != null) refreshAiMeta(trim(nl(S.loreSplit.add)));   /* ★SEEDWORLD2: 数えと警告の初期表示 */
    if (sh1On() && S.heroSplit && S.heroSplit.add != null) refreshHeroMeta();   /* ★SEEDHERO1 */
  }
  /* ★SEEDWORLD2: 確認カードの「Chronicle が足した世界観」枠（つづきがあるときだけ）／足されなかった理由（頼んだのに無かったとき） */
  function aiBlockHtml(){
    if (!sw2On()) return '';
    var sp = S.loreSplit || { user: '', add: null }, la = S.report && S.report.loreAppend;
    if (sp.add == null){
      if (S.addOff) return '<div class="sc873-note" data-c873-gone>' + esc(COPY.s2Gone) + '</div>';
      if (la && la.requested && la.asked){
        var why = COPY.s2Why[la.reason] || '';
        return '<div class="sc873-note" data-c873-notadded>' + esc(COPY.s2NotAdded.replace('%s', why || '理由は表示できません')) + '</div>';
      }
      return '';
    }
    var pl = prohibList(sp.add);
    return '<div class="sc873-ai" data-c873-ai>' +
      '<div class="sc873-ai-h">' + esc(COPY.s2Head) + '<span class="sc873-ai-tag">' + esc(COPY.s2Tag) + '</span></div>' +
      '<div class="sc-f sc-wide"><textarea id="sc873_loreAdd" rows="5" data-c873-f="loreAdd">\n' + esc(sp.add) + '</textarea></div>' +
      '<div class="sc873-cnt" data-c873-lorecnt></div>' +
      '<div class="sc873-warn" data-c873-warn' + (pl.length ? '' : ' hidden') + '>' + esc(COPY.s2Warn) + '</div>' +
      '<div class="sc873-ai-acts"><button class="sc-btn" data-c873="delAdd">' + esc(COPY.s2Del) + '</button>' +
      '<button class="sc-btn" data-c873="stripAdd" data-c873-strip' + (pl.length ? '' : ' hidden') + '>' + esc(COPY.s2Strip) + '</button></div>' +
      '<div class="sc873-note">' + esc(COPY.s2Keep) + '</div></div>';
  }
  /* 枠の中身を直したあと、候補の lore を作り直す（候補を直接直す。fix825 の S.candidate と同じ参照）＋数え・警告の表示更新（再描画しない） */
  function applyAddEdit(val){
    var c = S.candidate, sp = S.loreSplit; if (!c || !isObj(c.scene) || !sp) return;
    var add = trim(nl(val));
    c.scene.lore = add ? sp.user + loreSep() + add : sp.user;
    refreshAiMeta(add);
  }
  function refreshAiMeta(add){
    if (!host) return;
    var sp = S.loreSplit || { user: '' };
    var capL = loreCap(), total = cpCount(sp.user + loreSep() + add), over = total > capL;
    var c = host.querySelector('[data-c873-lorecnt]');
    if (c){ c.textContent = '全体 ' + total + ' / ' + capL + ' 文字' + (over ? '　' + COPY.s2Long.replace('{cap}', String(capL)) : ''); c.className = 'sc873-cnt' + (over ? ' over' : ''); }
    var pl = prohibList(add), w = host.querySelector('[data-c873-warn]'), b = host.querySelector('[data-c873-strip]');
    if (w) w.hidden = !pl.length; if (b) b.hidden = !pl.length;
  }
  /* 種を入れたのに AI が使えなかった → **入力を 1 文字も捨てない**で SC_EDIT へ渡す */
  function renderSeedKept(){
    if (!showSelf()) return;
    S.view = 'SEEDKEPT';
    host.innerHTML = headHtml(COPY.seedHead) +
      '<div class="sc873-rev"><div class="sc873-v">' + esc(COPY.seedKept) + '</div></div>' +
      '<div class="sc-acts"><button class="sc-btn sc-primary sc873-cta" data-c873="toEdit">' + esc(COPY.seedKeptGo) + '</button></div>';
  }
  function renderFail(){
    if (!showSelf()) return;
    S.view = 'FAIL';
    host.innerHTML = headHtml(COPY.failHead) +
      '<div class="sc873-rev"><div class="sc873-v">' + esc(COPY.failBody) + '</div></div>' +
      '<div class="sc-acts">' +
      '<button class="sc-btn sc-primary sc873-cta" data-c873="retry"' + (S.busy ? ' disabled' : '') + '>' + esc(COPY.retry) + '</button>' +
      '<button class="sc-btn sc873-cta" data-c873="toEdit">' + esc(COPY.manual) + '</button>' +
      '</div>';
  }
  function setCardMsg(text){
    if (!host) return;
    var box = host.querySelector('[data-c873-msg]');
    if (box) box.innerHTML = text ? '<div class="sc-msg sc-err">' + esc(text) + '</div>' : '';
  }

  /* ---------- title 自動補完（AI call 0。候補の中身から作るだけ） ---------- */
  function deriveTitle(cand){
    var c = isObj(cand) ? cand : {};
    var cast = isObj(c.cast) ? c.cast : {}, hero = isObj(cast.hero) ? cast.hero : {};
    var sc = isObj(c.scene) ? c.scene : {};
    if (trim(hero.name)) return trim(hero.name) + 'の物語';
    if (trim(sc.loc)) return trim(sc.loc) + 'の物語';
    return DEFAULT_TITLE;
  }

  /* ---------- ★SEEDNPC1（2026-11-09・Local 候補）: 「いっしょに出る人」の 1 行を人ごとに分ける ----------
     不具合（本番 93-i で実測）: 「パン屋の娘 汐里（しおり）：18歳、…／老灯台守 源三：70歳、…」が
       **名前 61 文字の NPC 1 人**になった。真因 = 下の seededDraft が欄の全文をそのまま npcs[0].name に入れていた。
       fix823 の EXPAND_EXISTING は「埋まっている欄 = 確定（LOCKED）」「NPC の人数は増やさない」契約なので、
       AI は名前を直せず人数も増やせない → 合体した 1 人のまま保存・物語の登録 NPC になる。
     直し方（ここだけ・fix823 / fix436 / fix820 / 保存の形は 1 バイトも変えない）:
       ① 強い区切り（改行 ／ / ； ; ｜ |）で切り、「名前：説明」で始まるかたまりが **2 つ以上**（最大 6）
          あり、しかも先頭のかたまりも「名前：説明」のときだけ、人ごとに分ける。
          「名前：説明」で始まらないかたまり（説明の中の ／・「性格：明るい」のような項目名）は直前の人の説明へ戻す。
       ② 分けないとき（1 人）: 「名前：説明」なら名前と説明に分ける。名前の後ろのかな読み「（しおり）」は
          説明の先頭へ「（読み：しおり）」として移す。
       ③ それでも名前が 20 文字を超えるなら、名前は空にして全文を説明に入れる（名前は AI が説明から決める。
          AI が使えないときは「自分で書きつづける」で名前の欄が空のまま見える）。
       ・「、」「・」「。」「空白」では切らない（説明の中・「ユア・ミスト」型の名前・「パン屋の娘 汐里」型の肩書きを守る）。
       ・項目名（性格・年齢・口癖 など）は名前として扱わない。「18:00」のような時刻の : も区切りにしない。
       ・20 文字以下で「：」も読みも無い入力は従来と 1 バイトも同じ（名前 = 入力全文）。
     kill: localStorage v292DfixSEEDNPC1Off='1' → 従来どおり（全文を 1 人の名前に）。
     診断: window.__v292DfixSEEDNPC1 = { version, on(), parse(text), status() }（localStorage へ書かない・名前は残さない） */
  var SN1 = { version: 'seednpc1-a-20261109', last: null };
  var SN1_NAME_MAX = 20;                 /* code point */
  var SN1_MAX_PEOPLE = 6;
  var SN1_SEP_RE = /([\n／\/；;｜|])/;
  var SN1_HEAD_BAD = /[、。，,．.!?！？「」『』（）()\[\]【】<>＜＞\n／\/；;｜|：:]/;
  var SN1_LABELS = (function(){
    var a = ['名前','氏名','名','よみ','読み','ふりがな','フリガナ','年齢','歳','年','性別','性格','外見','容姿','見た目','顔',
             '髪','髪型','髪色','目','瞳','服','服装','身長','体型','体格','職業','仕事','立場','役割','役職','身分','所属',
             '出身','種族','関係','関係性','間柄','口調','口癖','一人称','二人称','呼び方','好き','嫌い','好物','苦手',
             '得意','趣味','特技','能力','武器','特徴','過去','経歴','背景','秘密','目的','目標','願い','欲求','動機',
             '恐怖','傷','弱点','癖','信条','夢','悩み','家族','声','備考','補足','説明','設定','メモ','注意','例','NG'];
    var o = {}; for (var i = 0; i < a.length; i++) o[a[i]] = 1; return o;
  })();
  function sn1Off(){ return lsg('v292DfixSEEDNPC1Off') === '1'; }
  function sn1Len(s){ return str(s).replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '_').length; }
  /* 名前の後ろのかな読み「（しおり）」「(シオリ)」だけを外す（漢字・英字の括弧は外さない） */
  function sn1Reading(head){
    var m = /^([\s\S]*?)[ 　]*[（(][ 　]*([ぁ-ゖァ-ヺー・ 　]+?)[ 　]*[）)]$/.exec(trim(head));
    if (m && trim(m[1])) return { name: trim(m[1]), reading: trim(m[2]) };
    return { name: trim(head), reading: '' };
  }
  /* かたまりが「名前：説明」で始まるか。始まるなら { name, reading, body } */
  function sn1Head(seg){
    var s = trim(seg), i = s.search(/[：:]/);
    if (i <= 0) return null;
    var head = trim(s.slice(0, i)), body = trim(s.slice(i + 1));
    if (!head || !body) return null;
    if (s.charAt(i) === ':' && /\d$/.test(head) && /^\d/.test(body)) return null;   /* 18:00 */
    var rd = sn1Reading(head);
    if (!rd.name || sn1Len(rd.name) > SN1_NAME_MAX || SN1_HEAD_BAD.test(rd.name)) return null;
    if (/^[0-9０-９]/.test(rd.name)) return null;                                     /* 「20年前：…」は名前ではない */
    if (SN1_LABELS[rd.name.replace(/[ 　]+/g, '')]) return null;
    return { name: rd.name, reading: rd.reading, body: body, head: head, colon: s.charAt(i) };
  }

  /* ---------- ★SEEDNPC1b（2026-11-09・Local 候補）: 名前の無い「説明だけの人」 ----------
     不具合（本番 93-j・Owner 実プレイ）: 「生徒会委員長のまじめな女子高生」と説明だけ書くと、その文がそのまま
       NPC の **名前** になった（20 文字以下なので SEEDNPC1a の「長すぎる名前は空に」に当たらない）。
     直し方（ここだけ）: 「人を表す語で終わり、その前に修飾（の・な・い・を・が など）がある」ものだけを
       **説明** と判定し、name を空・desc に全文を入れる（SEEDNPC1a の TOO_LONG と同じ形 → fix823 が AI で名前を埋める）。
       迷うものは今までどおり名前のまま（本物の名前を説明へ回す方が害が大きい）。
       ・ひらがなの「の」で終わる名前（ひなの・あやの）や「姓＋ひらがなの名」（日向のぞみ・田中なな）を
         説明と見ないため、「の」「な」は **漢字・カタカナの直後** のときだけ修飾として数え、
         その後ろに続くひらがなが決まった語尾（まじめな・優しい 等）でなければ数えない。
       ・先輩・先生・姫・隊長などの **敬称になる語** は、さらに厳しく（「剣道部の先輩」「優しい先生」だけ）。
         「あやの先輩」「ひなの先生」「春な先輩」は名前のまま。
       ・複数人: 区切り（改行 ／ / ； ; ｜ |、または 、 ，）で 2〜6 個に分かれ、**全部が** 説明のときだけ人ごとに分ける。
         「名前：説明」の並び（SEEDNPC1a）では、名前の側が説明なら（「港町の老漁師：70歳」）その人の name を空にする。
         名前だけの項目が混ざる列（「汐里／港町の老漁師」）は今までどおり（分けない）。
     kill: localStorage v292DfixSEEDNPC1bOff='1' → SEEDNPC1a と同じ（説明だけの人も名前になる）。
           v292DfixSEEDNPC1Off='1' は今までどおり全部止める（93-i と同じ）。 */
  var SN1B = { version: 'seednpc1-b-20261109' };
  function sn1bOff(){ return lsg('v292DfixSEEDNPC1bOff') === '1'; }
  var SN1B_ROLE = ('女子高生 男子高生 女子高校生 男子高校生 高校生 中学生 小学生 大学生 女子大生 学生 生徒 転校生 新入生 同級生 上級生 下級生 '+
    '少年 少女 青年 若者 老人 老婆 老女 老爺 老紳士 紳士 淑女 男 女 男性 女性 男の子 女の子 子ども 子供 赤ん坊 幼女 幼児 娘 息子 '+
    '漁師 猟師 農夫 農家 商人 店主 店員 職人 鍛冶屋 鍛冶師 医者 医師 看護師 薬師 教師 騎士 兵士 剣士 戦士 魔法使い 魔女 魔術師 魔導士 錬金術師 '+
    '僧侶 神父 牧師 巫女 神官 修道女 シスター 執事 メイド 侍女 召使い 使用人 盗賊 海賊 山賊 傭兵 冒険者 旅人 吟遊詩人 詩人 探偵 警官 警察官 '+
    '記者 作家 画家 歌手 歌姫 踊り子 アイドル 女王 王女 令嬢 お嬢様 貴族 村人 町人 住人 隣人 友人 友達 親友 幼なじみ 幼馴染 同僚 上司 部下 '+
    '相棒 仲間 恋人 婚約者 夫 妻 兄 姉 弟 妹 母 父 祖母 祖父 叔父 叔母 伯父 伯母 母親 父親 兄貴 姉貴 おばあさん おじいさん おばあちゃん '+
    'おじいちゃん おばさん おじさん お姉さん お兄さん 研究者 科学者 学者 技術者 技師 案内人 管理人 番人 守り人 灯台守 墓守 門番 船乗り 水夫 '+
    '運転手 料理人 料理長 板前 パン屋 花屋 看板娘 女将 主人 女主人 大家 少年兵 勇者 魔王 人物 キャラ キャラクター 人 者 '+
    '猫 黒猫 犬 狐 狼 幽霊 亡霊 妖精 精霊 竜 ドラゴン ロボット アンドロイド 人形').split(' ');
  /* 敬称・肩書きになる語（「あやの先輩」のように名前の直後に付く）= 厳しい判定 */
  var SN1B_TITLE = ('先輩 後輩 先生 師匠 姫 姫様 王子 王 王様 殿下 陛下 委員長 会長 副会長 部長 隊長 団長 社長 船長 艦長 署長 院長 '+
    '校長 教頭 店長 局長 博士 教授 刑事 警部 少尉 中尉 大尉 少佐 中佐 大佐 将軍 司令 兄さん 姉さん 兄ちゃん 姉ちゃん 兄様 姉様 お姉様 お兄様').split(' ');
  var SN1B_NOUNS = (function(){
    var a = [], i, t = {};
    for (i = 0; i < SN1B_ROLE.length; i++) a.push({ w: SN1B_ROLE[i], title: false });
    for (i = 0; i < SN1B_TITLE.length; i++){ a.push({ w: SN1B_TITLE[i], title: true }); t[SN1B_TITLE[i]] = 1; }
    a.sort(function(x, y){ return y.w.length - x.w.length; });   /* 長い語を先に（「老漁師」より「漁師」… 「お姉さん」より「姉さん」は後） */
    return a;
  })();
  /* 漢字の直後に続くひらがなが、これと **ちょうど同じ** ときだけ修飾（「田中なな」「鈴木いずみ」は当たらない） */
  var SN1B_ADJ = (function(){
    var a = ('な い しい た だ る う く す つ む ぬ ぐ ぶ ない らない わない かない さない たない まない がない した った いた んだ れた けた えた '+
      'きた ちた めた せた てた ねた える ける げる せる てる ねる める れる いる きる そうな げな しげな っぽい らしい がちな がる っている ている '+
      'ていた ってる かな やかな らかな ような みたいな').split(' ');
    var o = {}; for (var i = 0; i < a.length; i++) o[a[i]] = 1; return o;
  })();
  var SN1B_KAN = '一-龯々〆ヵヶ';
  var SN1B_BAD = /[：:「」『』（）()\[\]【】<>＜＞"“”'‘’\n／\/；;｜|，,。．.!?！？…]/;
  /* 修飾の手がかり。strict = 敬称の語の前（「剣道部の先輩」「優しい先生」だけ） */
  function sn1bEvid(P, strict){
    var re, m;
    /* ① 漢字・カタカナ・数字の直後の の/を/が */
    re = new RegExp('[' + SN1B_KAN + 'ァ-ヺー0-9０-９]([のをが])([ぁ-ゖ]*)', 'g');
    while ((m = re.exec(P))){
      var run = m[2];
      if (strict){ if (run === '') return true; continue; }               /* 敬称の前: 助詞の直後が漢字・カタカナ・語の終わり */
      if (m[1] !== 'の') return true;                                     /* を・が: 名前には入らない */
      /* の: 直後が漢字・カタカナ・語の終わり、または「まじめな」「やさしい」のような 3〜6 字の語尾つきひらがな（「日向のぞみ」は当たらない） */
      if (run === '' || SN1B_ADJ[run] || (run.length >= 3 && run.length <= 6 && /(な|い|た)$/.test(run))) return true;
    }
    /* ② 漢字の直後の決まった語尾（無口な・優しい・喋る・眼鏡をかけた の「た」は ① で済む） */
    re = new RegExp('([' + SN1B_KAN + ']+)([ぁ-ゖ]+)', 'g');
    while ((m = re.exec(P))){
      var r2 = m[2];
      if (strict){ if (r2 === 'しい' || r2 === 'い' || (r2 === 'な' && m[1].length >= 2)) return true; continue; }   /* 敬称の前: 優しい・元気な（漢字 2 字以上 + な）。「春な先輩」は数えない */
      if (SN1B_ADJ[r2] || (r2.length >= 2 && r2.length <= 5 && /[いな]$/.test(r2))) return true;   /* 人懐っこい・賑やかな */
    }
    /* ③ カタカナの直後の「な」（ドジな・クールな） */
    if (new RegExp('[ァ-ヺー]な(?![ぁ-ゖ])').test(P)) return true;
    /* ④ ひらがなだけの修飾（まじめな・かわいい）。敬称の前では数えない（「あやな先輩」を守る） */
    if (!strict && /^[ぁ-ゖー]{3,}(な|い)$/.test(P) && sn1Len(P) >= 4) return true;
    return false;
  }
  /* 説明だけの人か。true のときだけ name を空にする（迷えば false = 今までどおり名前）。
     ★SEEDNPC1c: 93-k（1b）の判定が false のときだけ、下の sn1cIsDesc（複合語）を足す＝1c は「名前→説明」へしか変えない。 */
  function sn1bIsDesc(raw){
    if (sn1bOff()) return false;
    if (sn1bIsDescK(raw)) return true;
    if (sn1cIsDesc(raw)) return true;
    return sn1dIsDesc(raw);
  }
  /* 93-k の sn1bIsDesc そのもの（1 バイトも変えずに名前だけ K を付けた） */
  function sn1bIsDescK(raw){
    if (sn1bOff()) return false;
    var t = trim(str(raw)).replace(/[。．.！!]+$/, '');
    var n = sn1Len(t);
    if (n < 2 || n > 60) return false;
    if (SN1B_BAD.test(t)) return false;
    /* 「、」の前のかたまりが言いさし（無口で、・18歳、）でなければ説明と見ない（「汐里、港町の老漁師」は名前の並びかもしれない＝今までどおり） */
    var segs = t.split('、');
    for (var si = 0; si < segs.length - 1; si++){ var sg = trim(segs[si]); if (!sg || !(/[でてくしりいなたがもやら歳代]$/.test(sg))) return false; }
    var tc = t.replace(/[ 　]+$/, '');
    for (var i = 0; i < SN1B_NOUNS.length; i++){
      var w = SN1B_NOUNS[i].w;
      if (tc.length < w.length || tc.slice(tc.length - w.length) !== w) continue;
      var P = trim(tc.slice(0, tc.length - w.length).replace(/[、 　]+$/, ''));
      if (!P){
        /* 語だけ（「女子高生」「幼なじみ」）: 2 文字以上・敬称でない語だけ説明とみなす */
        return !SN1B_NOUNS[i].title && sn1Len(w) >= 2;
      }
      return sn1bEvid(P, SN1B_NOUNS[i].title);
    }
    return false;
  }
  /* ---------- ★SEEDNPC1c（2026-11-10・Local 候補）: 「の・な」なしで直接つながる複合語 ----------
     不具合（本番 93-k・Owner の iPhone）: 「ヤンキー女子高生」が名前のまま登録された。真因 = 1b は「人を表す語の前に
       修飾（の・を・が・な・い…）がある」ことを求めるので、修飾語が直接つながる複合語（ヤンキー＋女子高生・不良＋少年・
       老＋漁師）は手がかりが無く「名前」側に落ちていた。「男子」「女子」も人を表す語の表に無かった（オタク男子）。
     直し方（ここだけ・1b が false のときだけ足す＝名前→説明の向きにしか変えない）:
       ① 人を表す語の前が **全部** 下の修飾語の表（SN1C_MOD）の語の並び、または「〜系」（クール系・癒し系）のときだけ説明。
          長さ・形（カタカナなら何でも）では判断しない（「ミナ少女」「アリス先輩」のような名前＋語を守るため）。
       ② 1 文字の語（男・女・人・娘・猫・犬 …）の前は 2 文字以上（「元男」「美女」「老猫」は名前のまま。「ヤンキー娘」「野良猫」は説明）。
       ③ 敬称（先輩・後輩・先生・師匠）の前は、2 文字以上の修飾語だけ（「ヤンキー先輩」は説明、「元先輩」「美先生」は名前のまま。
          元＝はじめ・げん、美＝み のように 1 文字の修飾語は名前にもなるため）。
          姫・姫様・王・王子・王様・殿下・陛下・兄さん・姉さん などは複合語では **説明にしない**（「白雪姫」「ヤンキー姫」は名前のまま）。
          刑事・部長・社長・船長・博士などの肩書きの前は表のどの語でもよい（新人刑事・元刑事・老船長）。
       ④ 表に足した人を表す語（男子 女子 ヤンキー ギャル オタク 不良 吸血鬼）は、1b と同じく前に修飾があるか、語だけのとき説明（転校生の男子・金髪のヤンキー）。
          どれも 93-k の語の後ろ側（語尾）と重ならないので、93-k で説明だった入力の判定は変わらない。
     kill: localStorage v292DfixSEEDNPC1cOff='1' → 93-k と同じ。v292DfixSEEDNPC1bOff・v292DfixSEEDNPC1Off は今までどおり（1c も止まる）。 */
  var SN1C = { version: 'seednpc1-c-20261110' };
  function sn1cOff(){ return lsg('v292DfixSEEDNPC1cOff') === '1'; }
  var SN1C_MOD = (function(){
    var a = ('ヤンキー ギャル オタク 不良 金髪 銀髪 黒髪 茶髪 白髪 赤髪 青髪 眼鏡 メガネ 天才 秀才 熱血 ツンデレ ヤンデレ クーデレ ダウナー '+
      '地味 病弱 不思議 小悪魔 文学 ゴスロリ 美人 メイド 魔法 新人 新米 見習い 若手 ベテラン 転校生 野良 迷子 男装 女装 '+
      '元 老 美 女 男').split(' ');
    var o = {}; for (var i = 0; i < a.length; i++) o[a[i]] = 1; return o;
  })();
  var SN1C_MODMAX = 4;
  var SN1C_ROLE_ADD = 'ヤンキー ギャル オタク 不良 男子 女子 吸血鬼'.split(' ');
  var SN1C_NEVER = ('姫 姫様 王 王子 王様 殿下 陛下 兄さん 姉さん 兄ちゃん 姉ちゃん 兄様 姉様 お姉様 お兄様').split(' ');
  var SN1C_HON = ('先輩 後輩 先生 師匠').split(' ');
  var SN1C_NOUNS = (function(){
    var a = [], i, nv = {}, hn = {};
    for (i = 0; i < SN1C_NEVER.length; i++) nv[SN1C_NEVER[i]] = 1;
    for (i = 0; i < SN1C_HON.length; i++) hn[SN1C_HON[i]] = 1;
    for (i = 0; i < SN1B_NOUNS.length; i++){
      var w = SN1B_NOUNS[i].w;
      a.push({ w: w, title: SN1B_NOUNS[i].title, add: false, cls: nv[w] ? 'never' : (hn[w] ? 'hon' : (SN1B_NOUNS[i].title ? 'occ' : 'role')) });
    }
    for (i = 0; i < SN1C_ROLE_ADD.length; i++) a.push({ w: SN1C_ROLE_ADD[i], title: false, add: true, cls: 'role' });
    a.sort(function(x, y){ return y.w.length - x.w.length; });
    return a;
  })();
  /* P が修飾語の表の語（と「〜系」）だけの並びか。minTok = 1 語の最小の長さ（敬称の前は 2） */
  function sn1cChain(P, minTok){
    var s = P.replace(/[ 　]+/g, ''), n = s.length, ok = [true], i, j;
    if (!n) return false;
    for (i = 1; i <= n; i++) ok[i] = false;
    for (i = 0; i < n; i++){
      if (!ok[i]) continue;
      for (j = i + 1; j <= n && j - i <= SN1C_MODMAX; j++){
        var w = s.slice(i, j);
        if (SN1C_MOD[w] && sn1Len(w) >= minTok) ok[j] = true;
      }
      /* 「〜系」: 系の前が 2〜6 文字（かな・カタカナ・漢字）で、系をふくまない */
      for (j = i + 3; j <= n && j - i <= 7; j++){
        if (s.charAt(j - 1) !== '系') continue;
        var x = s.slice(i, j - 1);
        if (x.indexOf('系') < 0 && new RegExp('^[ぁ-ゖァ-ヺー' + SN1B_KAN + ']+$').test(x)) ok[j] = true;
      }
    }
    return ok[n] === true;
  }
  function sn1cIsDesc(raw){
    if (sn1bOff() || sn1cOff()) return false;
    var t = trim(str(raw)).replace(/[。．.！!]+$/, '');
    var n = sn1Len(t);
    if (n < 2 || n > 60) return false;
    if (SN1B_BAD.test(t)) return false;
    var segs = t.split('、');
    for (var si = 0; si < segs.length - 1; si++){ var sg = trim(segs[si]); if (!sg || !(/[でてくしりいなたがもやら歳代]$/.test(sg))) return false; }
    var tc = t.replace(/[ 　]+$/, '');
    for (var i = 0; i < SN1C_NOUNS.length; i++){
      var N = SN1C_NOUNS[i], w = N.w;
      if (tc.length < w.length || tc.slice(tc.length - w.length) !== w) continue;
      var P = trim(tc.slice(0, tc.length - w.length).replace(/[、 　]+$/, ''));
      if (!P) return N.add && sn1Len(w) >= 2;                  /* 足した語だけ（「男子」「ヤンキー」）。93-k の語だけは 1b が判定済み */
      if (N.add && sn1bEvid(P, false)) return true;             /* 足した語の前の修飾（転校生の男子・金髪のヤンキー） */
      if (N.cls === 'never') return false;
      if (sn1Len(w) === 1 && sn1Len(P.replace(/[ 　]+/g, '')) < 2) return false;
      return sn1cChain(P, N.cls === 'hon' ? 2 : 1);
    }
    return false;
  }
  /* ---------- ★SEEDNPC1d（2026-11-10・Local 候補）: 動詞の連体形で終わる関係節 ----------
     不具合（本番 fix873 SEEDNPC1b/1c 入り）: 「昔からこの港町に住んでいる女子高生」（17 字）が名前のまま登録された（AI が名前を付けなかった）。
     真因 = 1b/1c は「の・を・が」「〜な／〜い」の形容詞、修飾語の表しか見ない。「住んでいる」のような動詞の連体形（関係節）には手がかりが無かった。
     直し方（1b/1c が false のときだけ足す＝名前→説明の向きにしか変えない）:
       人を表す語（SN1C_NOUNS の role 類。敬称・肩書き・姫王類は対象外＝今までどおり厳しい規則）の直前（P）が、次のどれかで終わるとき説明:
         ① 「て／で＋いる・いた・きた・くる・る」（住んでいる・知っている・笑っている・転校してきた・営んでいた）。直前は漢字・かな・カタカナ。
         ② 漢字・カタカナ＋活用語尾の決まった形：1 字 る た だ す く ぐ む ぶ つ う（住む・営む・見守る・生きた）、2 字 ろす らす かす った んだ いだ いた
            した きた ちた めた れた けた えた せた てた べた じた ぎた りた みた える ける げる せる てる ねる める れる べる じる ぎる きる いる
            （見下ろす・笑った・飛んだ・デートした）。ひらがなだけの名前（ひなた・はると）は漢字・カタカナが前に無いので当たらない。
         ③ 「（た|だ）ばかりの」（転校してきたばかりの）。
       1 文字の語（男・女・娘・猫…）の前は P が 2 文字以上。P は空でないこと。
     kill: localStorage v292DfixSEEDNPC1dOff='1' → 1c と同じ。v292DfixSEEDNPC1cOff・1bOff・SEEDNPC1Off も 1d を止める（b→c→d の重ね）。 */
  var SN1D = { version: 'seednpc1-d-20261110' };
  function sn1dOff(){ return lsg('v292DfixSEEDNPC1dOff') === '1'; }
  var SN1D_TAIL1 = 'るただすくぐむぶつう';
  var SN1D_TAIL2 = ('ろす らす かす った んだ いだ いた した きた ちた めた れた けた えた せた てた べた じた ぎた りた みた '+
    'える ける げる せる てる ねる める れる べる じる ぎる きる いる').split(' ');
  var SN1D_TAIL2_SET = (function(){ var o = {}; for (var i = 0; i < SN1D_TAIL2.length; i++) o[SN1D_TAIL2[i]] = 1; return o; })();
  var SN1D_KATA = 'ァ-ヺー';
  function sn1dVerbEnd(P){
    var s = P.replace(/[ 　]+/g, ''), m;
    if (s.length < 2) return false;
    /* ③ 来たばかりの */
    if (/[ぁ-ゖ一-龯々ァ-ヺー](?:た|だ)ばかりの$/.test(s)) return true;
    /* ① て／で＋いる… */
    if (/[ぁ-ゖ一-龯々ァ-ヺー](?:て|で)(?:いる|いた|きた|くる|る)$/.test(s)) return true;
    /* ② 漢字・カタカナ＋活用語尾（2 字は決まった形だけ） */
    m = new RegExp('[' + SN1B_KAN + SN1D_KATA + ']([ぁ-ゖ]{2})$').exec(s);
    if (m && SN1D_TAIL2_SET[m[1]]) return true;
    m = new RegExp('[' + SN1B_KAN + ']([ぁ-ゖ])$').exec(s);
    if (m && SN1D_TAIL1.indexOf(m[1]) >= 0) return true;
    return false;
  }
  function sn1dIsDesc(raw){
    if (sn1bOff() || sn1cOff() || sn1dOff()) return false;
    var t = trim(str(raw)).replace(/[。．.！!]+$/, '');
    var n = sn1Len(t);
    if (n < 2 || n > 60) return false;
    if (SN1B_BAD.test(t)) return false;
    var segs = t.split('、');
    for (var si = 0; si < segs.length - 1; si++){ var sg = trim(segs[si]); if (!sg || !(/[でてくしりいなたがもやら歳代]$/.test(sg))) return false; }
    var tc = t.replace(/[ 　]+$/, '');
    for (var i = 0; i < SN1C_NOUNS.length; i++){
      var N = SN1C_NOUNS[i], w = N.w;
      if (tc.length < w.length || tc.slice(tc.length - w.length) !== w) continue;
      var P = trim(tc.slice(0, tc.length - w.length).replace(/[、 　]+$/, ''));
      if (!P) return false;
      if (N.cls !== 'role') return false;                       /* 敬称・肩書き・姫王類は今までどおり（1b/1c の厳しい規則） */
      if (sn1Len(w) === 1 && sn1Len(P.replace(/[ 　]+/g, '')) < 2) return false;
      return sn1dVerbEnd(P);
    }
    return false;
  }
  /* ---------- ★SEEDNPC1e（2026-11-11・Local 候補）: 「性格・様子の語＋役割の名詞」の呼び名に名前を付ける ----------
     不具合（Owner の実例）: 「おてんば女子高生」と書くと NPC の名前が「おてんば女子高生」のまま登録された（1b/1c/1d の手がかり＝の・な・表の語・関係節が無い）。
     直し方（単語表は足さない。「役割の名詞で終わる ＋ 前が名前らしくない」の形だけで判断・名前→説明の向きにしか変えない・迷えば変えない）:
       呼び名と見なす = ① 1b/1c/1d がまだ「説明」と見ていない ② 全体 4〜14 字・空白と記号なし ③ 末尾が人を表す語（1b/1c の「role」類。敬称・肩書き・姫王類は対象外）
                         ④ その前（P）が **ひらがなだけ 3〜8 字**（おてんば・いたずら・わんぱく・ひょうきん）で、末尾が の・な・こ・み・か・え でない
                            （あやの・ひなこ・あやか・まりえ のような名前らしい終わりは名前のまま）。漢字・カタカナの P（田中少年・ミナ少女・アリス…）は名前かもしれないので **変えない**。
       呼び名と見なしたら: 同じ 1 回の AI 呼び出しで「日本人らしい姓＋名」を付けさせ、元の呼び名は説明に「（呼び名：…）」で残す（利用者が説明を書いていたら末尾に足すだけ）。
       AI の名前が 空・呼び名と同じ/含む・役割の名詞で終わる・記号や数字・説明の再掲・2〜12 字の外 なら **元の名前（呼び名）のまま**。
       確認カードに「名前を付けた人」の枠が出て、その場で直せる／「呼び名のままにする」で戻せる。
     kill: localStorage v292DfixSEEDNPC1eOff='1' → 1d と同じ（呼び名のまま）。SEEDNPC1Off・1bOff・1cOff・1dOff も 1e を止める（重ね）。
     診断: window.__v292DfixSEEDNPC1e = { version, on(), isNick(text), status() }（名前は残さない） */
  var SN1E = { version: 'seednpc1-e-20261111', last: null };
  function sn1eOff(){ return lsg('v292DfixSEEDNPC1eOff') === '1' || sn1Off() || sn1bOff() || sn1cOff() || sn1dOff(); }
  /* 末尾の人を表す語（role 類のみ）で切って { P, noun } を返す。当たらなければ null */
  function sn1eSplit(t){
    for (var i = 0; i < SN1C_NOUNS.length; i++){
      var N = SN1C_NOUNS[i], w = N.w;
      if (t.length <= w.length || t.slice(t.length - w.length) !== w) continue;
      if (N.cls !== 'role') return null;
      return { P: t.slice(0, t.length - w.length), noun: w };
    }
    return null;
  }
  function sn1eNick(raw){
    if (sn1eOff()) return false;
    var t = trim(str(raw));
    var n = sn1Len(t);
    if (n < 4 || n > 14) return false;
    if (SN1B_BAD.test(t) || /[ 　]/.test(t)) return false;
    if (sn1bIsDesc(t)) return false;                       /* 1b/1c/1d が説明と見るものは従来の経路（ここでは扱わない） */
    var sp = sn1eSplit(t); if (!sp) return false;
    if (!/^[ぁ-ゖー]{3,8}$/.test(sp.P)) return false;      /* ひらがなだけ 3〜8 字（漢字・カタカナは名前かもしれない） */
    if (/[のなこみかえた]$/.test(sp.P)) return false;        /* あやの・ひなこ・あやか・まりえ 等の名前らしい終わり */
    return true;
  }
  /* AI が付けた名前として使えるか（使えなければ呼び名のまま） */
  function sn1eNameOk(name, alias){
    var t = trim(str(name)), n = sn1Len(t);
    if (n < 2 || n > 12) return false;
    if (!/^[ぁ-ゖァ-ヺー一-龯々・ 　]+$/.test(t)) return false;      /* 記号・数字・英字・括弧は不可 */
    if (t === alias || t.indexOf(alias) >= 0 || alias.indexOf(t) >= 0) return false;
    var sp = sn1eSplit(alias); if (sp && sn1Len(sp.P) >= 3 && t.indexOf(sp.P) >= 0) return false;   /* 呼び名の修飾語の再掲（おてんば ひな） */
    var tc = t.replace(/[ 　]+/g, '');
    if (sn1bIsDesc(tc) || sn1eNick(tc)) return false;
    for (var i = 0; i < SN1C_NOUNS.length; i++){ var w = SN1C_NOUNS[i].w; if (tc.length >= w.length && tc.slice(tc.length - w.length) === w) return false; }   /* 役割の名詞で終わる＝説明の再掲 */
    return true;
  }
  function nickTag(alias){ return '（呼び名：' + alias + '）'; }
  /* 候補の NPC を後処理: 名前が付いたら「（呼び名：…）」を説明へ。使えない名前は呼び名のまま。結果を返す（表示用） */
  function sn1ePost(cand){
    var out = []; if (!S.nicks.length || !cand || !isObj(cand.cast) || !isArr(cand.cast.npcs)) return out;
    for (var i = 0; i < S.nicks.length; i++){
      var nk = S.nicks[i], npc = cand.cast.npcs[nk.n - 1]; if (!isObj(npc)) continue;
      var cur = trim(npc.name);
      if (!cur || cur === nk.alias){ npc.name = nk.alias; out.push({ n: nk.n, alias: nk.alias, applied: false, reason: cur ? 'SAME' : 'NONAME' }); continue; }
      if (!sn1eNameOk(cur, nk.alias)){ npc.name = nk.alias; out.push({ n: nk.n, alias: nk.alias, applied: false, reason: 'BAD_NAME' }); continue; }
      var tag = nickTag(nk.alias), d = trim(npc.desc);
      npc.desc = nk.userDesc ? (d + '\n' + tag) : (tag + d);
      out.push({ n: nk.n, alias: nk.alias, applied: true, tag: tag, userDesc: !!nk.userDesc });
    }
    return out;
  }
  function sn1eKeep(n){
    var c = S.candidate, r = null; if (!c || !isObj(c.cast) || !isArr(c.cast.npcs)) return;
    for (var i = 0; i < S.aliasRes.length; i++){ if (S.aliasRes[i].n === n) r = S.aliasRes[i]; }
    var npc = c.cast.npcs[n - 1]; if (!r || !r.applied || !isObj(npc)) return;
    var d = str(npc.desc);
    if (d.indexOf(r.tag) === 0) d = d.slice(r.tag.length); else if (d.length >= r.tag.length + 1 && d.slice(d.length - r.tag.length - 1) === '\n' + r.tag) d = d.slice(0, d.length - r.tag.length - 1);
    npc.desc = trim(d); npc.name = r.alias; r.applied = false; r.reason = 'KEPT';
    renderReview();
  }
  function sn1eEdit(n, val){
    var c = S.candidate; if (!c || !isObj(c.cast) || !isArr(c.cast.npcs)) return;
    var npc = c.cast.npcs[n - 1]; if (!isObj(npc)) return;
    var r = null; for (var i = 0; i < S.aliasRes.length; i++){ if (S.aliasRes[i].n === n) r = S.aliasRes[i]; }
    var v = trim(nl(val)).replace(/\n/g, ''); npc.name = v || (r ? r.alias : npc.name);
  }
  window.__v292DfixSEEDNPC1e = {
    version: SN1E.version,
    on: function(){ return !sn1eOff(); },
    isNick: function(t){ return sn1eNick(t); },
    nameOk: function(n, a){ return sn1eNameOk(n, a); },
    status: function(){ var ap = 0; for (var i = 0; i < S.aliasRes.length; i++){ if (S.aliasRes[i].applied) ap++; }
      return { on: !sn1eOff(), version: SN1E.version, nicks: S.nicks.length, applied: ap, kept: S.aliasRes.length - ap }; }
  };
  /* 区切られた項目が全部「説明だけの人」なら、その項目の列（2〜6）。それ以外は null */
  function sn1bList(text, sepRe){
    var items = text.split(sepRe), out = [];
    for (var i = 0; i < items.length; i++){
      var it = trim(items[i]);
      if (!it) continue;
      if (!sn1bIsDesc(it)) return null;
      out.push(it);
    }
    return (out.length >= 2 && out.length <= SN1_MAX_PEOPLE) ? out : null;
  }
  function sn1Desc(reading, body){
    var b = trim(body);
    return reading ? ('（読み：' + reading + '）' + b) : b;
  }
  function sn1Parse(raw){
    var text = trim(str(raw).replace(/\r\n?/g, '\n'));
    if (!text) return { mode: 'EMPTY', people: [] };
    var parts = text.split(SN1_SEP_RE);   /* 偶数 = かたまり / 奇数 = 区切り文字 */
    if (parts.length >= 3){
      var people = [], cur = null, okFirst = true;
      for (var i = 0; i < parts.length; i += 2){
        var h = sn1Head(parts[i]);
        if (h){ cur = { name: h.name, reading: h.reading, body: h.body, head: h.head, colon: h.colon }; people.push(cur); continue; }
        if (!cur){ okFirst = false; break; }
        cur.body = cur.body + parts[i - 1] + parts[i];      /* 説明の中の ／ 等は区切り文字ごと元へ戻す */
      }
      if (okFirst && people.length >= 2 && people.length <= SN1_MAX_PEOPLE){
        var out = [];
        for (var j = 0; j < people.length; j++){
          /* ★SEEDNPC1b: 名前の側が説明（「港町の老漁師：70歳」）なら name を空・そのかたまりを丸ごと説明へ */
          if (sn1bIsDesc(people[j].head)) out.push({ name: '', desc: people[j].head + people[j].colon + people[j].body });
          else out.push({ name: people[j].name, desc: sn1Desc(people[j].reading, people[j].body) });
        }
        return { mode: 'SPLIT', people: out };
      }
      /* ★SEEDNPC1b: 区切られた項目が全部「説明だけの人」→ 人ごとに name 空 */
      var dl = sn1bList(text, /[\n／\/；;｜|]/);
      if (dl) return { mode: 'DESC_LIST', people: dl.map(function(x){ return { name: '', desc: x }; }) };
    }
    if (!/[\n／\/；;｜|]/.test(text) && /[、，,]/.test(text)){
      var dl2 = sn1bList(text, /[、，,]/);
      if (dl2) return { mode: 'DESC_LIST', people: dl2.map(function(x){ return { name: '', desc: x }; }) };
    }
    var one = sn1Head(text);
    if (one){
      if (sn1bIsDesc(one.head)) return { mode: 'DESC_HEAD', people: [{ name: '', desc: text }] };
      return { mode: 'NAME_DESC', people: [{ name: one.name, desc: sn1Desc(one.reading, one.body) }] };
    }
    var rd = sn1Reading(text);
    if (sn1Len(rd.name) <= SN1_NAME_MAX){
      if (sn1bIsDesc(text)) return { mode: 'DESC_ONLY', people: [{ name: '', desc: text }] };
      if (rd.reading) return { mode: 'READING', people: [{ name: rd.name, desc: sn1Desc(rd.reading, '') }] };
      return { mode: 'AS_IS', people: [{ name: text, desc: '' }] };
    }
    return { mode: 'TOO_LONG', people: [{ name: '', desc: text }] };
  }
  window.__v292DfixSEEDNPC1 = {
    version: SN1.version,
    on: function(){ return !sn1Off(); },
    parse: function(t){ return sn1Parse(t); },
    status: function(){ return { on: !sn1Off(), version: SN1.version, last: SN1.last ? { mode: SN1.last.mode, count: SN1.last.count } : null,
                                 b: { on: !sn1Off() && !sn1bOff(), version: SN1B.version },
                                 c: { on: !sn1Off() && !sn1bOff() && !sn1cOff(), version: SN1C.version },
                                 d: { on: !sn1Off() && !sn1bOff() && !sn1cOff() && !sn1dOff(), version: SN1D.version } }; },
    isDesc: function(t){ return sn1bIsDesc(t); }
  };

  /* ---------- ★SEEDHERO1（2026-11-11・Local 候補）: 種の主人公を AI が埋める ----------
     要望（Owner）: 「シナリオを種から作ったけど主人公のところ埋めて欲しかった」。実例: 主人公の説明が「色白ギャル女子高生」だけ・口調が空。
     直し方（SEEDWORLD2 と同じ考え方・AI 呼び出し増 0）: 利用者が主人公の説明を書いたとき、既存の 1 回の呼び出しの JSON に heroAdd（性格・外見・立場）と
       heroVoice（口調 1 行・説明に口調の手がかりが無いときだけ）を足す。cast.hero.desc ＝ 利用者の文 + 改行 + 足した分（+ 改行 + 「口調：…」）。全体で 120 字ほどまで。
       名前・性別は触らない（空なら今までの自動）。決意・目的・行動予定の文は fix823 が文ごとに外す（AGENCY）。出力予算が足りなければ短く／足さない。
       確認カードに別枠「Chronicle が足した主人公の説明」（編集・「この補足を使わない」）。
       ★口調は専用の欄ではなく説明の中の 1 行（シナリオの保存の形に voice 欄が無いため。保存の形は変えない）。
     kill: localStorage v292DfixSEEDHERO1Off='1' → 合図なし・枠なし（出荷前とバイト一致）。診断: window.__v292DfixSEEDHERO1 = { version, on(), status() } */
  var SH1 = { version: 'seedhero1-a-20261111' };
  function sh1On(){ return lsg('v292DfixSEEDHERO1Off') !== '1'; }
  /* 候補の主人公の説明を「利用者の文 / 足した分」に分ける（足しが採用されたときだけ。分けられなければ add は null） */
  function sh1Split(cand){
    var c = isObj(cand) ? cand : {}, cast = isObj(c.cast) ? c.cast : {}, hero = isObj(cast.hero) ? cast.hero : {};
    var d = str(hero.desc), ha = S.report && S.report.heroAppend;
    if (!sh1On() || !ha || !(ha.appliedAdd || ha.appliedVoice)) return { user: d, add: null };
    var user = trim(nl(S.seed.hero)), sep = '\n';
    if (user && d.indexOf(user + sep) === 0) return { user: user, add: d.slice(user.length + sep.length) };
    return { user: d, add: null };
  }
  function heroBoxHtml(){
    if (!sh1On()) return '';
    var hs = S.heroSplit, ha = S.report && S.report.heroAppend; if (!hs || !ha) return '';
    if (hs.add == null){
      if (S.heroOff) return '<div class="sc873-note" data-c873-herogone>' + esc(COPY.h1Gone) + '</div>';
      if (!ha.appliedAdd && !ha.appliedVoice){
        var rs = ha.reason || ha.addReason; if (!rs) return '';
        return '<div class="sc873-note" data-c873-heronot>' + esc(COPY.h1NotAdded.replace('%s', COPY.h1Why[rs] || '理由は表示できません')) + '</div>';
      }
      return '';
    }
    return '<div class="sc873-ai" data-c873-heroai>' +
      '<div class="sc873-ai-h">' + esc(COPY.h1Head) + '<span class="sc873-ai-tag">' + esc(COPY.h1Tag) + '</span></div>' +
      '<div class="sc-f sc-wide"><textarea id="sc873_heroAdd" rows="5" data-c873-f="heroAdd">\n' + esc(hs.add) + '</textarea></div>' +
      '<div class="sc873-cnt" data-c873-herocnt></div>' +
      '<div class="sc873-ai-acts"><button class="sc-btn" data-c873="delHero">' + esc(COPY.h1Del) + '</button></div>' +
      '<div class="sc873-note">' + esc(COPY.h1Keep) + '</div></div>';
  }
  function refreshHeroMeta(){
    if (!host) return; var hs = S.heroSplit; if (!hs) return;
    var c = host.querySelector('[data-c873-herocnt]'); if (!c) return;
    var cur = S.candidate && S.candidate.cast && S.candidate.cast.hero ? str(S.candidate.cast.hero.desc) : '';
    var n = cpCount(cur), over = n > 150;
    c.textContent = COPY.h1Cnt.replace('%n', String(n)); c.className = 'sc873-cnt' + (over ? ' over' : '');
  }
  function applyHeroEdit(val){
    var c = S.candidate, hs = S.heroSplit; if (!c || !isObj(c.cast) || !isObj(c.cast.hero) || !hs) return;
    var add = trim(nl(val));
    c.cast.hero.desc = add ? hs.user + '\n' + add : hs.user;
    refreshHeroMeta();
  }
  function delHero(){
    var c = S.candidate, hs = S.heroSplit; if (!c || !isObj(c.cast) || !isObj(c.cast.hero) || !hs || S.busy) return;
    c.cast.hero.desc = hs.user; S.heroSplit = { user: hs.user, add: null }; S.heroOff = true;
    renderReview();
  }
  function nickBoxHtml(){
    if (sn1eOff()) return '';
    var h = '', c = S.candidate, npcs = (c && isObj(c.cast) && isArr(c.cast.npcs)) ? c.cast.npcs : [];
    for (var i = 0; i < S.aliasRes.length; i++){
      var r = S.aliasRes[i]; if (!r.applied) continue;
      var npc = isObj(npcs[r.n - 1]) ? npcs[r.n - 1] : {};
      h += '<div class="sc873-ai" data-c873-nick="' + r.n + '">' +
        '<div class="sc873-ai-h">' + esc(COPY.n1Head) + '<span class="sc873-ai-tag">' + esc(COPY.n1Tag) + '</span></div>' +
        '<div class="sc-f sc-wide"><label for="sc873_nick' + r.n + '">' + esc(COPY.n1Label.replace('%n', String(r.n))) + '</label>' +
        '<input id="sc873_nick' + r.n + '" type="text" data-c873-f="nick" data-c873-n="' + r.n + '" value="' + esc(trim(npc.name)) + '"></div>' +
        '<div class="sc873-note">' + esc(COPY.n1Note.replace('%s', r.alias)) + '</div>' +
        '<div class="sc873-ai-acts"><button class="sc-btn" data-c873="nickKeep" data-c873-n="' + r.n + '">' + esc(COPY.n1Keep.replace('%s', r.alias)) + '</button></div></div>';
    }
    return h;
  }
  window.__v292DfixSEEDHERO1 = {
    version: SH1.version,
    on: function(){ return sh1On(); },
    status: function(){ var ha = S.report && S.report.heroAppend;
      return { on: sh1On(), version: SH1.version, last: ha ? { requested: !!ha.requested, askedAdd: !!ha.askedAdd, askedVoice: !!ha.askedVoice, appliedAdd: !!ha.appliedAdd, appliedVoice: !!ha.appliedVoice, reason: ha.reason || null, addReason: ha.addReason || null, voiceReason: ha.voiceReason || null, addLen: ha.addLen || 0, droppedAgency: ha.droppedAgency || 0 } : null }; }
  };

  /* ---------- 生成 ---------- */
  function seededDraft(){
    var a = A(); if (!a) return null;
    var d = a.draft(); if (!d) return null;
    d.scene.lore = S.seed.lore;
    d.cast.hero.desc = S.seed.hero;
    /* ★NPC slot は「名前か説明が入っているときだけ」作る（空の slot は作らない）。
       名前の無い slot は fix820.validate が NPC_WITHOUT_NAME で落とすし、
       EXPAND_EXISTING は slot を消せない（裁定 26）。SEEDNPC1a/1b の「name 空・desc あり」は
       fix823 が AI で名前を埋める（AI が使えないときは編集画面で名前の欄が空のまま見える）。 */
    d.cast.npcs = [];
    S.nicks = [];
    if (sn1Off()){
      if (trim(S.seed.npc)) d.cast.npcs.push({ name: trim(S.seed.npc), desc: '', personality: '', coreDesire: '', coreFear: '', wound: '', gender: '' });
    } else {
      /* ★SEEDNPC1: 「いっしょに出る人」の 1 行を人ごとに分ける（名前と説明も分ける）。入力の文字は 1 文字も捨てない */
      var pr = sn1Parse(S.seed.npc);
      SN1.last = { mode: pr.mode, count: pr.people.length };
      for (var pi = 0; pi < pr.people.length; pi++){
        d.cast.npcs.push({ name: pr.people[pi].name, desc: pr.people[pi].desc, personality: '', coreDesire: '', coreFear: '', wound: '', gender: '' });
      }
    }
    if (!sn1eOff()){   /* ★SEEDNPC1e: 呼び名だけの名前（おてんば女子高生）を控える。draft は従来どおり名前＝呼び名のまま（AI が使えなければそのまま残る） */
      for (var ni = 0; ni < d.cast.npcs.length; ni++){ var nm = trim(d.cast.npcs[ni].name); if (nm && sn1eNick(nm)) S.nicks.push({ n: ni + 1, alias: nm, userDesc: trim(d.cast.npcs[ni].desc) }); }
    }
    if (trim(S.seed.title)) d.title = trim(S.seed.title);
    if (!skwOff()){
      /* ★SEEDWORLD1: 書いた欄だけ入れる（空は触らない＝AI が今までどおり埋める）。前後の空白だけ落とし、中身は 1 文字も変えない */
      if (trim(S.seed.loc))   d.scene.loc = trim(nl(S.seed.loc));
      if (trim(S.seed.tone))  d.scene.tone = trim(nl(S.seed.tone));
      if (trim(S.seed.start)) d.startCondition = trim(nl(S.seed.start));
      if (trim(S.seed.rules)) d.startRules = normRulesLocal(S.seed.rules);
    }
    return d;
  }
  function generate(){
    var a = A();
    if (!a || S.busy) return;
    S.busy = true; S.candidate = null; S.report = null;
    renderGen();
    var mode = (S.mode === 'SEED') ? 'EXPAND_EXISTING' : 'OMAKASE_CREATE';
    var done = false;
    S.addOff = false; S.loreSplit = null;
    /* ★SEEDWORLD2: チェックが入っていて世界観が非空のときだけ、expand の直前に 1 回限りの合図。直後に必ず消す（同期呼び出し） */
    var f823 = F823(), armed = false;
    if (S.mode === 'SEED' && sw2On() && S.seed.expandLore === true && trim(S.seed.lore) && f823 && typeof f823.armLoreAppend === 'function') armed = !!f823.armLoreAppend();
    if (armed) SW2.armed++;
    /* ★SEEDHERO1 / SEEDNPC1e: 種のときだけ、主人公の説明があれば hero、呼び名だけの NPC があれば npcAlias を 1 回限りで合図（同期呼び出し・直後に必ず消す） */
    var xArmed = false; S.heroSplit = null; S.heroOff = false; S.aliasRes = [];
    if (S.mode === 'SEED' && f823 && typeof f823.armSeedExtras === 'function'){
      var heroOn = sh1On() && !!trim(S.seed.hero), amap = null;
      if (!sn1eOff() && S.nicks.length){ amap = {}; for (var ai = 0; ai < S.nicks.length; ai++) amap[S.nicks[ai].n] = S.nicks[ai].alias; }
      if (heroOn || amap) xArmed = !!f823.armSeedExtras({ hero: heroOn, npcAlias: amap });
    }
    try { a.expand(mode, genCb); } finally { if (armed && f823.disarmLoreAppend) f823.disarmLoreAppend(); if (xArmed && f823.disarmSeedExtras) f823.disarmSeedExtras(); }
    function genCb(res){
      if (done) return; done = true;
      S.busy = false; S.gens++;
      if (!res || !res.ok){
        S.lastFail = (res && res.code) || 'EXPAND_FAILED';
        try { console.warn(TAG, 'GENERATION_FAILED', S.lastFail); } catch(e){}
        /* ★裁定 #L13entry: 種を入れているときは RANDOM_FALLBACK が **構造的に起きない**
           （fix823: explicitSeedCount > 0 → omakaseZero = false → finishRandom が即 fail）。
           だから「ランダムで作り直す」ことはせず、**入力を保ったまま** SC_EDIT へ渡す。 */
        if (S.mode === 'SEED') return renderSeedKept();
        return renderFail();
      }
      if (res.noBlanks || !res.candidate){
        /* 埋める空欄が無い = 種がそのまま完成形。SC_EDIT へ渡す（write 0） */
        if (S.mode === 'SEED') return toEdit();
        S.lastFail = 'NO_BLANKS';
        return renderFail();
      }
      S.candidate = res.candidate; S.report = res.report || {};
      S.aliasRes = sn1ePost(res.candidate);   /* ★SEEDNPC1e */
      S.heroSplit = sh1Split(res.candidate);  /* ★SEEDHERO1 */
      S.title = deriveTitle(res.candidate);
      renderReview();
    }
  }

  /* ---------- 採用 → 保存 → 開始 ---------- */
  function applyTitle(){
    var a = A(); if (!a) return;
    var d = a.draft(); if (!d) return;
    d.title = trim(S.title) || DEFAULT_TITLE;
    a.setDraft(d);                       /* draft だけ。store write 0・SC_EDIT を再描画 */
  }
  function doStart(){
    var a = A(); if (!a || S.busy) return;
    /* ★採用（suppressEnrichOffer）: 「始める」の途中に ✒ offer overlay を割り込ませない */
    var ac = a.acceptCandidate({ suppressEnrichOffer: true });
    if (!ac || !ac.ok){ S.lastFail = (ac && ac.code) || 'ACCEPT_FAILED'; return renderFail(); }
    applyTitle();
    var sv = a.save();
    if (!sv || !sv.ok){
      /* 保存できない理由は fix825 の利用者向け文面をそのまま見せる（code は出さない）。
         直す場所はエディタなので「✎ 少し直す」へ誘導する。 */
      S.lastFail = (sv && sv.code) || 'SAVE_FAILED';
      try { console.warn(TAG, 'SAVE_FAILED', S.lastFail); } catch(e){}
      S.candidate = null;
      if (!ui4cOff()) return renderSaveFail();   /* ★UI4c */
      renderReview();
      setCardMsg(saveFailText());
      return;
    }
    startAfterSave(a);
  }
  /* ★UI4c: 保存のあとに始める（doStart の後半と同じ。分けただけ） */
  function startAfterSave(a){
    var st = a.start();
    if (!st || !st.ok){
      S.lastFail = (st && st.code) || 'START_FAILED';
      try { console.warn(TAG, 'START_FAILED', S.lastFail); } catch(e){}
      /* gate 等は fix825 が自分の文面 / 自分の overlay で面倒を見る。ここは SC_EDIT へ返すだけ。 */
      return handBack();
    }
    handBack();
  }
  /* fix825 の state().lastErrorCode ではなく、利用者向けの短い一文だけを出す（code 0） */
  function saveFailText(){
    return 'このままでは保存できませんでした。「' + COPY.tweak + '」で直してください。';
  }
  /* ★UI4c: 保存に失敗した画面。▶ は出さない。「もう一度保存する」= 既存の a.save() をもう一度（下書きは fix825 にある）。「✎ 内容を見直す」= 既存の編集画面（toEdit） */
  function renderSaveFail(){
    if (!showSelf()) return;
    S.view = 'SAVEFAIL';
    var code = String(S.lastFail || ''), why = COPY.sfWhy[code] || COPY.sfWhyDefault, fixOnly = !!COPY.sfFixOnly[code];
    host.innerHTML = headHtml(COPY.sfHead) +
      '<div class="sc873-rev"><div class="sc-msg sc-err" data-c873-sfwhy>' + esc(why) + '</div>' +
      '<div class="sc873-v">' + esc(COPY.sfKeep) + '</div></div>' +
      '<div class="sc-acts">' +
      (fixOnly ? '' : '<button class="sc-btn sc-primary sc873-cta" data-c873="saveRetry"' + (S.busy ? ' disabled' : '') + '>' + esc(COPY.sfRetry) + '</button>') +
      '<button class="sc-btn' + (fixOnly ? ' sc-primary' : '') + ' sc873-cta" data-c873="toEdit">' + esc(COPY.sfFix) + '</button>' +
      '</div>';
  }
  function doSaveRetry(){
    var a = A(); if (!a || S.busy) return;
    var sv = a.save();
    if (!sv || !sv.ok){
      S.lastFail = (sv && sv.code) || 'SAVE_FAILED';
      try { console.warn(TAG, 'SAVE_FAILED', S.lastFail, 'retry'); } catch(e){}
      return renderSaveFail();
    }
    startAfterSave(a);
  }
  function doTweak(){
    var a = A(); if (!a || S.busy) return;
    var ac = a.acceptCandidate();        /* ここは従来どおり（✒ offer を出してよい） */
    if (!ac || !ac.ok){ S.lastFail = (ac && ac.code) || 'ACCEPT_FAILED'; return renderFail(); }
    applyTitle();
    handBack();                          /* 未保存のまま SC_EDIT を見せる */
  }
  function toEdit(){ handBack(); }
  /* ★SEEDWORLD2: 「この補足を使わない」＝つづきを候補から外す（原文だけに戻す）。「禁止の文を外す」＝禁止の型の文だけ外す */
  function delAdd(){
    var c = S.candidate, sp = S.loreSplit; if (!c || !isObj(c.scene) || !sp || S.busy) return;
    c.scene.lore = sp.user; S.loreSplit = { user: sp.user, add: null }; S.addOff = true;
    renderReview();
  }
  function stripAdd(){
    var c = S.candidate, sp = S.loreSplit, f = F823(); if (!c || !isObj(c.scene) || !sp || sp.add == null || !f || S.busy) return;
    var cur = host && host.querySelector('#sc873_loreAdd'), now = cur ? cur.value : sp.add;
    var r = f.stripProhibitions(trim(nl(now)));
    if (!trim(r.text)) return delAdd();
    c.scene.lore = sp.user + loreSep() + trim(r.text); S.loreSplit = { user: sp.user, add: trim(r.text) };
    renderReview();
  }

  /* ---------- 入口 ---------- */
  function openPick(){
    if (off()) return { ok: false, code: 'OFF' };
    var a = A(); if (!a) return { ok: false, code: 'FIX825_UNAVAILABLE' };
    var r = a.openNew();                 /* draft を空に（store write 0・view = SC_EDIT） */
    if (r && r.ok === false) return r;
    S.picks++; S.mode = null; S.busy = false;
    S.candidate = null; S.report = null; S.title = '';
    S.seed = { lore: '', hero: '', npc: '', title: '', loc: '', tone: '', start: '', rules: '', expandLore: false };
    S.worldOpen = false; S.loreSplit = null; S.addOff = false;
    S.heroSplit = null; S.heroOff = false; S.nicks = []; S.aliasRes = [];
    renderPick();
    return { ok: true };
  }
  function pick(key){
    if (S.busy) return;
    if (key === 'FULL'){ S.mode = 'FULL'; return handBack(); }   /* 今までの SC_EDIT に 1 バイトも触らない */
    if (key === 'SEED'){ S.mode = 'SEED'; return renderSeed(); }
    S.mode = 'OMAKASE'; return generate();
  }
  function seedGo(){
    if (S.busy) return;
    var a = A(); if (!a) return;
    /* ★SEEDWORLD1: 世界のきまりが 300 を超えるなら AI を呼ぶ前に止める（入力は 1 文字も捨てない） */
    if (!skwOff() && rulesCount(S.seed.rules) > SW_RULES_MAX){
      S.lastFail = 'START_RULES_TOO_LONG_PRE';
      var box = host && host.querySelector('[data-c873-seedmsg]');
      if (box) box.innerHTML = '<div class="sc-msg sc-err">' + esc(COPY.swOver) + '</div>';
      var det = host && host.querySelector('[data-c873-det]'); if (det) { det.open = true; S.worldOpen = true; }
      return;
    }
    var d = seededDraft(); if (!d) return;
    a.setDraft(d);                        /* 種を draft へ（store write 0） */
    generate();
  }

  /* ---------- wiring ---------- */
  function onHostClick(e){
    var t = e.target;
    var b = t && t.closest && t.closest('[data-c873]');
    if (!b) return;
    e.preventDefault();
    var act = b.getAttribute('data-c873');
    switch (act){
      case 'back':
        if (S.view === 'SEED' || S.view === 'REVIEW' || S.view === 'FAIL' || S.view === 'SEEDKEPT' || S.view === 'SAVEFAIL'){
          if (S.busy) return;
          S.candidate = null; S.report = null;
          return renderPick();
        }
        return backToList();
      case 'pick':   return pick(b.getAttribute('data-c873-k'));
      case 'seedGo': return seedGo();
      case 'start':  return doStart();
      case 'tweak':  return doTweak();
      case 'again':  if (!S.busy) generate(); return;
      case 'retry':  if (!S.busy) generate(); return;
      case 'toEdit': return toEdit();
      case 'saveRetry': return doSaveRetry();                               /* ★UI4c */
      case 'delAdd': return delAdd();
      case 'stripAdd': return stripAdd();
      case 'delHero': return delHero();                                     /* ★SEEDHERO1 */
      case 'nickKeep': return sn1eKeep(+b.getAttribute('data-c873-n'));     /* ★SEEDNPC1e */
    }
  }
  function onHostInput(e){
    var t = e.target, k = t && t.getAttribute && t.getAttribute('data-c873-f');
    if (!k) return;
    if (k === 'title') S.title = t.value;
    else if (k === 'expandLore') { S.seed.expandLore = !!t.checked; return; }   /* ★SEEDWORLD2 */
    else if (k === 'loreAdd') { applyAddEdit(t.value); return; }                /* ★SEEDWORLD2 */
    else if (k === 'heroAdd') { applyHeroEdit(t.value); return; }               /* ★SEEDHERO1 */
    else if (k === 'nick') { sn1eEdit(+t.getAttribute('data-c873-n'), t.value); return; }   /* ★SEEDNPC1e */
    else if (S.seed.hasOwnProperty(k)) S.seed[k] = t.value;
    if (k === 'rules' && !skwOff()){
      /* ★SEEDWORLD1: 数えだけ更新（再描画しない＝入力中のフォーカスと変換を壊さない） */
      var c = host && host.querySelector('[data-c873-cnt]');
      if (c){ var n = rulesCount(S.seed.rules), over = n > SW_RULES_MAX; c.textContent = n + ' / ' + SW_RULES_MAX + ' 文字'; c.className = 'sc873-cnt' + (over ? ' over' : ''); }
      if (rulesCount(S.seed.rules) <= SW_RULES_MAX){ var m = host && host.querySelector('[data-c873-seedmsg]'); if (m) m.innerHTML = ''; }
    }
  }
  /* ★SEEDWORLD1: <details> の開閉をメモリに持つ（toggle は bubble しないので capture で拾う） */
  function onHostToggle(e){
    var t = e.target;
    if (t && t.getAttribute && t.getAttribute('data-c873-det') !== null) S.worldOpen = !!t.open;
  }
  function backToList(){
    var a = A();
    handBack();
    if (a) a.openList();
  }
  /* ★capture phase。fix825 の root listener（bubble）より先に走り、stopPropagation で止める。
     kill 中 / 依存不在のときは **何もしない**ので、click は素通りで従来の openNew() に届く。 */
  function onScViewCaptureClick(e){
    if (off()) return;
    var t = e.target;
    var b = t && t.closest && t.closest('[data-sc-act="new"]');
    if (!b) return;
    if (!A()) return;
    e.preventDefault(); e.stopPropagation();
    openPick();
  }
  function install(){
    if (S.installed) return;
    var sc = scView();
    if (!sc){ try { console.log(TAG, 'loaded (host DOM not present; inactive)'); } catch(e){} return; }
    sc.addEventListener('click', onScViewCaptureClick, true);   /* ★capture */
    var h = ensureHost();
    if (h){
      h.hidden = true;
      h.addEventListener('click', onHostClick, false);
      h.addEventListener('input', onHostInput, false);
      h.addEventListener('change', function(e){ var t = e.target; if (t && t.getAttribute && t.getAttribute('data-c873-f') === 'expandLore') onHostInput(e); }, false);   /* ★SEEDWORLD2: チェックは change でも拾う */
      h.addEventListener('toggle', onHostToggle, true);
    }
    S.installed = true;
    try { console.log(TAG, 'loaded (' + (off() ? 'OFF: depth chooser hidden' : 'depth chooser active') + ')'); } catch(e){}
  }

  window.__v292DfixSEEDWORLD1 = {
    version: SW.version,
    on: function(){ return !skwOff(); },
    rulesCount: function(t){ return rulesCount(t); },
    status: function(){ return { on: !skwOff(), version: SW.version, worldOpen: S.worldOpen, rulesMax: SW_RULES_MAX,
                                 filled: { loc: !!trim(S.seed.loc), tone: !!trim(S.seed.tone), start: !!trim(S.seed.start), rules: !!trim(S.seed.rules) } }; }
  };

  window.__v292DfixSEEDWORLD2 = {
    version: SW2.version,
    on: function(){ return sw2On(); },
    status: function(){ var la = S.report && S.report.loreAppend; return { on: sw2On(), version: SW2.version, expandLore: !!S.seed.expandLore, armedCount: SW2.armed,
      lastAppend: la ? { requested: !!la.requested, asked: !!la.asked, applied: !!la.applied, reason: la.reason || null, addLen: la.addLen || 0, prohibitions: (la.prohibitions || []).length } : null }; }
  };

  window.__v292Dfix873 = {
    version: VERSION,
    state: function(){
      return { off: off(), installed: S.installed, view: S.view, mode: S.mode, busy: S.busy,
               gens: S.gens, picks: S.picks, hasCandidate: !!S.candidate, title: S.title,
               seed: (skwOff() ? { lore: S.seed.lore, hero: S.seed.hero, npc: S.seed.npc }
                                : (sw2On() ? { lore: S.seed.lore, hero: S.seed.hero, npc: S.seed.npc, loc: S.seed.loc, tone: S.seed.tone, start: S.seed.start, rules: S.seed.rules, expandLore: S.seed.expandLore }
                                           : { lore: S.seed.lore, hero: S.seed.hero, npc: S.seed.npc, loc: S.seed.loc, tone: S.seed.tone, start: S.seed.start, rules: S.seed.rules })),
               lastFail: S.lastFail,
               deps: { fix825: !!A(), hostEl: !!el('sc873View') } };
    },
    /* fixture / 診断用: DOM を通さず同じ core を呼ぶ */
    api: { openPick: openPick, pick: pick, seedGo: seedGo, generate: generate,
           start: doStart, tweak: doTweak, toEdit: toEdit, back: backToList,
           setTitle: function(t){ S.title = str(t); return { ok: true }; },
           setSeed: function(o){ if (isObj(o)) { for (var k in o){ if (k === 'expandLore') { S.seed.expandLore = (o[k] === true || o[k] === '1' || o[k] === 'true'); continue; } if (S.seed.hasOwnProperty(k)) S.seed[k] = str(o[k]); } } return { ok: true }; },
           editAdd: function(v){ applyAddEdit(v); return { ok: true }; }, delAdd: delAdd, stripAdd: stripAdd,
           editHero: function(v){ applyHeroEdit(v); return { ok: true }; }, delHero: delHero, editNick: function(n, v){ sn1eEdit(n, v); return { ok: true }; }, keepNick: sn1eKeep,
           candidate: function(){ return S.candidate ? JSON.parse(JSON.stringify(S.candidate)) : null; },
           deriveTitle: deriveTitle, forbiddenWords: function(){ return FORBIDDEN.slice(); },
           install: install }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, false); else install();
})();
