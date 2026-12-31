// =====================================================================
// Chronicle TRPG - v292Dfix825: SCENARIO_ORIGINAL_UI_V1 + 「この物語を始める」bridge（home 専用）
// ---------------------------------------------------------------------
// GPT 裁定 2026-09-06 (31)(32):
//   SCENARIO_ORIGINAL_UI_V1 = GO_STAGE_WITH_REVISIONS / HOST = HOME_HTML / SAME_DOCUMENT = YES /
//   SEPARATE_PAGE = REJECTED_V1 / INLINE GIANT UI = REJECTED / SCENARIO_UI_OWNER = v292Dfix825-scenario-ui.js /
//   SCENARIO_ENTRY = ASIDE_ALWAYS_VISIBLE_AREA（#scBtn・モバイルでも到達可能）
//
// ■ これは何か
//   Scenario Original（fix820 store）を「作る・編集する・AI で広げる・保存する・そこから独立 Story を始める」画面。
//   home.html 内のビュー切替（LIST ⇄ SC_LIST ⇄ SC_EDIT ⇄ SC_REVIEW overlay）。既存 Story 一覧（render()/global
//   delegation）には 1 行も混ぜない。index.html には載せない（INDEX_LOAD = 0）。
//
// ■ authority（裁定 31/32・1 つでも破ったら実装ミス）
//   AI EXPAND != SAVE      … 🌱/🎲 は fix823.expand()（store 不読不書）→ 候補は SC_REVIEW で Owner が
//                            「全採用 / 全破棄」→ 採用しても **draft だけ**が変わる。expandAndSave() は使わない。
//   SAVE != START STORY    … 「保存」= fix820 create/edit（whole-value）。navigation 0。
//   SAVEABLE != STARTABLE  … 保存可否 = fix820.validate のみ（UI 独自の完成条件 0・部分入力は保存可）。
//                            開始可否 = startability()（保存済み ∧ !dirty ∧ 下流契約 = fix819 の title 必須 ∧ 依存あり）。
//   START STORY PATH       … saved read → startability → **既存 f667 auth gate（home bridge 経由）** →
//                            __chronicleHome.newStoryRuntime() → fix820.toInstantiationInput → fix819.instantiate →
//                            ★fix871: toInstantiationInput().provenance を input とは別に instantiate({origin}) へ渡す
//                            fresh ID → __chronicleHome.openInstantiatedStory(id)（&new=1 は home bridge が付ける。
//                            fix825 は URL 式を持たない = SCENARIO_START_NAVIGATION = MATCH_EXISTING_NEW_STORY_PATH）。
//   STORY_GATE_AUTHORITY = EXISTING_F667 … fix825 は googleAvailable/passAvailable/proxyOff 等から gate を再計算しない。
//                            Login / pass 認証 / credential validation を再実装しない。
//   STALE_AI_CANDIDATE     … draftRevision（単純 counter）。AI 開始時の revision と到着時が違えば候補を捨てる（write 0）。
//   SINGLE_FLIGHT          … expand / save / delete / start は busy 中に再入しない。start の二重発火 → instantiate exactly 1。
//   DRAFT = MEMORY ONLY V1 … LS / sessionStorage / 新 key 0。dirty indicator 必須。
//                            UNSAVED_DRAFT_BROWSER_RELOAD_LOSS = KNOWN_V1（beforeunload は付けない）。
//   REPEATED START         … 何度でも fresh Story。Story title = Scenario title（SCENARIO_TITLE != STORY_IDENTITY）。
//   禁止: fix41/applyTemplate 0・Scenario を active Story 化 0・Scenario body を Story として保存 0・Story ID 再利用 0・
//         既存 delegation selector（.card / [data-open] / [data-v] / #newCard / #playBtn 等）を #scView 配下で使わない。
//   fix819 / fix820 / fix823 / fix436 / fix335 / fix247 は変更 0（呼ぶだけ）。
//
// 検証口: window.__v292Dfix825 = { version, state, startability, api }（api は fixture 用・DOM を通さず同じ関数を呼ぶ）
// 既定: dormant（#scBtn は home 側で hidden。Owner reachable 解放 = hidden を外す 1 行）。kill: v292Dfix825Off='1'。
// =====================================================================
(function(){
  'use strict';
  if (window.__v292Dfix825) return;
  var TAG = '[v292Dfix825:scenario-ui]';
  var VERSION = 'v292Dfix825-20261019-s4b-ui-v1.4';   /* v1.4: S-4b 自動同期の UI（保存・削除の直後／始める直前の照合・衝突の表示） */   /* v1.2: SEED_TEXT_ENRICHMENT_V1 caller（GPT 裁定 58 / 71） */
  var SCENE_FIELDS = ['lore', 'loc', 'obj', 'tone'];
  var HERO_FIELDS  = ['name', 'desc', 'gender'];
  var NPC_FIELDS   = ['name', 'desc', 'personality', 'coreDesire', 'coreFear', 'wound', 'gender'];
  /* ★v1.1 SCENARIO_SCHEMA_V3 = GENDER_ONLY（GPT 裁定 56）
     UI は 女性 / 男性 / 未設定 の 3 択。**canonical へ書くのは 2 値だけ**で、
     「未設定」は空文字のまま持ち、fix820 が key ごと落とす（'未設定' という string は保存しない）。
     index の設定画面の性別ラジオ（値 = 女性 / 男性 / 空）と値域を揃える。
     🌱 は gender を書き換えない（fix823 が writable:false の確定情報として扱う）。 */
  var GENDER_FIELD  = 'gender';
  var GENDER_VALUES = ['女性', '男性'];
  var LABEL = {
    title: 'タイトル', lore: '世界観メモ', loc: '現在の場所', obj: '物語の前提・目的', tone: '文体・雰囲気',
    heroName: '主人公の名前', heroDesc: '主人公の説明（性格・外見・立場）', heroGender: '主人公の性別',
    startCondition: '開始時の状況（物語の最初の場面・配置・直前の出来事。1〜3文）',
    startRules: '開始ルール（作者が定めた約束。物語全体で持続する）'
  };
  var NPC_LABEL = { name: '名前', desc: '外見・立場', personality: '性格特性', coreDesire: '核心的欲求', coreFear: '核心的恐怖', wound: '傷・過去', gender: '性別' };
  var DEFAULT_TITLE = '新しい物語';

  /* ---------- deps（呼ぶだけ・無ければ機能単位で disabled） ---------- */
  function lsg(k){ try { return localStorage.getItem(k); } catch(e){ return null; } }
  function off(){ return lsg('v292Dfix825Off') === '1'; }
  // SCVIEW1: 同期の送信判定とは別に、表示・選択・操作の直前にこの画面の持ち主を照合。
  // 原本や同期側の listAll は変えない。帰属を確かめられない原本も消さない。
  function scScope(){
    try {
      var A=window.__v292Dfix893, G=window.__v292Diso2, F=f872();
      if (!(A && A.active) && !/\.pages\.dev$/.test(window.location.hostname || '')) return { legacy:true };
      var m=A && A.active && A.serverMe && A.serverMe();
      if (!m || !m.accountId || m.status!=='active' || (m.entitlement!=='owner' && m.entitlement!=='beta') ||
          !F || !G || !G.__armed || !F.accountOk(m.accountId)) return null;
      var o=G.owner();
      if (!o || !o.doc || o.bad || o.docKind!=='acct' || o.now!==o.doc) return null;
      return { acct:m.accountId, tag:o.doc, guard:G };
    } catch(_sc){ return null; }
  }
  function scOwn(ctx,id){
    if (!ctx || typeof id!=='string' || !id) return false;
    if (ctx.legacy) return true;
    try {
      var s=ctx.guard.stampOf(id,'c');
      return !!s && s.c===ctx.tag && s.w===ctx.tag;
    } catch(_s){ return false; }
  }
  function scRows(rows){
    var ctx=scScope();
    return rows.filter(function(m){return m && scOwn(ctx,m.scenarioId);});
  }
  function scList(st){
    var r=st.list();
    return r && r.ok ? {ok:true, scenarios:scRows(r.scenarios)} : r;
  }
  function scAccount(acct){
    var ctx=scScope();
    return !!ctx && (ctx.legacy || ctx.acct===acct);
  }
  function scBind(ctx){
    scDraftAcct=ctx.acct;
    scMasked=false;
    S.enrichCandidates=null; S.enrichReport=null; S.a2Pick=null;
  }
  var scDraftAcct=null, scMasked=false;
  function scDraftOk(){
    var ctx=scScope();
    return !!ctx && (ctx.legacy || (ctx.acct===scDraftAcct && (!S.scenarioId || scOwn(ctx,S.scenarioId))));
  }
  function scBlock(){
    closeOverlay();
    if (root && S.view!=='LIST'){
      scMasked=true;
      root.innerHTML='<div class="sc-msg sc-note" role="status">このアカウントで表示できるか確認できません。ログインを確認してください。アカウントを切り替えた場合はホームを再読み込みしてください。</div>'+
        '<button class="sc-btn" data-sc-act="scCheck">もう一度確認</button>';
    }
    return fail('SCENARIO_ACCOUNT_PENDING');
  }
  function scRefresh(e){
    if (e && e.type==='storage' && e.key && e.key!=='v292Dfix837_sess' && e.key!=='v292iso2_slotown') return;
    // 画面外に置かれる同期・削除・競合の確認も、一覧とは独立に破棄する。
    closeOverlay();
    S966.note=''; S966.prepNote='';
    var ok=scScope();
    if (!ok || (S.view!=='SC_LIST' && S.view!=='LIST' && !scDraftOk())){
      if (S.view!=='LIST') scBlock();
      else if (root) root.innerHTML='';
    } else if (S.view==='SC_LIST'){
      scMasked=false; renderList();
    } else if (S.view==='LIST'){
      if (root) root.innerHTML='';
    } else if (scMasked){
      scMasked=false; renderEdit();
    }
    try { if (window.__v292Dfix870) window.__v292Dfix870.apply(); } catch(_r){}
  }

  function ST(){ return window.__v292Dfix820 || null; }
  function INST(){ return window.__v292Dfix819 || null; }
  function SEED(){ return window.__v292Dfix823 || null; }
  function ENR(){ return window.__v292Dfix829 || null; }   /* SEED_TEXT_ENRICHMENT_V1 engine（無ければ機能単位で disabled） */
  function HOME(){ var h = window.__chronicleHome; return (h && typeof h === 'object') ? h : null; }
  function homeReady(){
    var h = HOME();
    return !!(h && typeof h.openInstantiatedStory === 'function' && typeof h.newStoryRuntime === 'function' && typeof h.needsStoryGate === 'function');
  }
  function str(v){ return (v == null) ? '' : String(v); }
  function trim(v){ return str(v).replace(/^\s+|\s+$/g, ''); }
  function isObj(o){ return !!o && typeof o === 'object' && Object.prototype.toString.call(o) !== '[object Array]'; }
  function isArr(o){ return Object.prototype.toString.call(o) === '[object Array]'; }
  function clone(o){ return JSON.parse(JSON.stringify(o)); }
  function esc(t){ return str(t).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fail(code, detail){ var r = { ok: false, code: code }; if (detail !== undefined) r.detail = detail; return r; }

  /* ---------- state（メモリのみ） ---------- */
  var S = {
    wired: false, view: 'LIST',
    draft: null, scenarioId: null, dirty: false, draftRevision: 0, savedSnapshot: null,
    busy: null, hardStop: false, candidate: null, candidateReport: null, lastError: null, lastNote: null,
    lastErrorCode: null,                 /* ★fix867: 画面に出さない code の置き場（memory only・LS 書込 0） */
    starts: 0, navigated: false,
    /* ---- SEED_TEXT_ENRICHMENT_V1（memory only。LS / sessionStorage / 新 key 0） ---- */
    enrichCandidates: null, enrichReport: null, enrichRevision: -1, enrichCalls: 0, offers: 0
  };

  /* ---------- draft model（文字列は常に存在。'' = 空欄） ---------- */
  function emptyNpc(){ var o = {}; for (var i = 0; i < NPC_FIELDS.length; i++) o[NPC_FIELDS[i]] = ''; return o; }
  function emptyDraft(){
    var d = { title: DEFAULT_TITLE, scene: {}, cast: { hero: {}, npcs: [] }, startCondition: '', startRules: '' };
    for (var i = 0; i < SCENE_FIELDS.length; i++) d.scene[SCENE_FIELDS[i]] = '';
    for (var h = 0; h < HERO_FIELDS.length; h++) d.cast.hero[HERO_FIELDS[h]] = '';
    return d;
  }
  /* store の read 結果 / fix823 candidate（空 key が落ちている）→ draft 形へ正規化。title は省略時 keepTitle */
  function toDraft(src, keepTitle){
    var s = isObj(src) ? src : {};
    var d = emptyDraft();
    d.title = (typeof s.title === 'string' && trim(s.title)) ? s.title : (keepTitle != null ? keepTitle : DEFAULT_TITLE);
    var sc = isObj(s.scene) ? s.scene : {};
    for (var i = 0; i < SCENE_FIELDS.length; i++) d.scene[SCENE_FIELDS[i]] = str(sc[SCENE_FIELDS[i]]);
    var cast = isObj(s.cast) ? s.cast : {};
    var hero = isObj(cast.hero) ? cast.hero : {};
    for (var h = 0; h < HERO_FIELDS.length; h++) d.cast.hero[HERO_FIELDS[h]] = str(hero[HERO_FIELDS[h]]);
    var npcs = isArr(cast.npcs) ? cast.npcs : [];
    for (var n = 0; n < npcs.length; n++){
      var src = isObj(npcs[n]) ? npcs[n] : {}, o = emptyNpc();
      for (var k = 0; k < NPC_FIELDS.length; k++) o[NPC_FIELDS[k]] = str(src[NPC_FIELDS[k]]);
      d.cast.npcs.push(o);
    }
    d.startCondition = str(s.startCondition);
    d.startRules = str(s.startRules);
    return d;
  }
  /* draft → fix820 入力（同形・whitelist と 1:1。空文字は fix820 が落とす） */
  function toStoreInput(d){ return clone(d); }
  function bump(){ S.draftRevision++; S.dirty = (S.savedSnapshot == null) ? true : (JSON.stringify(S.draft) !== S.savedSnapshot); }

  /* ---------- ★sp16 G3: 「中身」の判定（読むだけ。1 バイトも書かない） ----------
     中身 = scene.lore / scene.loc / scene.obj / cast.hero.name / cast.hero.desc /
            cast.npcs[].name の 6 つ。1 つでも非空なら「中身あり」。
     ★title は数えない（title だけで通ってしまうのが現状の穴そのものだから）。
     ★fix873 の おまかせ（OMAKASE）は scene.lore / cast.hero.desc / cast.npcs を埋めるので、
       この判定では原理的に false positive にならない（harness G3-3 が実測する）。
     ★読めないもの・壊れたものは false（＝警告を出さない）に倒す。確認ダイアログは
       「分からないときに出す」ものではない。 */
  function looksEmpty(sc){
    try {
      if (!isObj(sc)) return false;
      var scene = isObj(sc.scene) ? sc.scene : {};
      if (trim(scene.lore) || trim(scene.loc) || trim(scene.obj)) return false;
      var cast = isObj(sc.cast) ? sc.cast : {};
      var hero = isObj(cast.hero) ? cast.hero : {};
      if (trim(hero.name) || trim(hero.desc)) return false;
      var npcs = isArr(cast.npcs) ? cast.npcs : [];
      for (var i = 0; i < npcs.length; i++){ if (trim(npcs[i] && npcs[i].name)) return false; }
      return true;
    } catch(e){ return false; }
  }

  /* ---------- startability（下流契約からの導出のみ。UI 独自条件 0） ---------- */
  function startability(){
    if (S.scenarioId && !scDraftOk()) return fail('SCENARIO_ACCOUNT_PENDING');
    if (off()) return fail('OFF');
    if (S.hardStop) return fail('HARD_STOP');
    if (!S.scenarioId) return fail('NOT_SAVED');                 /* 保存済み原本のみ */
    if (S.dirty) return fail('DIRTY');                            /* 未保存の変更あり */
    var st = ST(), ins = INST();
    if (!st) return fail('FIX820_UNAVAILABLE');
    if (!ins || typeof ins.instantiate !== 'function') return fail('FIX819_UNAVAILABLE');
    try { if (ins.state && ins.state().off) return fail('FIX819_OFF'); } catch(e){}
    if (!homeReady()) return fail('HOME_BRIDGE_UNAVAILABLE');
    var r = st.read(S.scenarioId); if (!r.ok) return r;
    var ti = st.toInstantiationInput(r.scenario);
    if (!trim(ti.initialTitle)) return fail('NO_TITLE');         /* fix819 契約: initialTitle 必須 */
    var warnings = [];
    /* ★★sp16 G3 SCENARIO_LOOKS_EMPTY（lane19 §3 / story_snapshot_projection_design_v1 G3 /
       GPT 裁定 #LANE19「開始禁止でなく確認 1 枚・new LS key 0」）。
       返り値契約は変えない: ok は true のまま、warnings に code を 1 つ足すだけ。
       code は **画面に出さない**（fix867 / fix873 lastFail と同じ扱い）。 */
    if (looksEmpty(r.scenario)) warnings.push({ code: 'SCENARIO_LOOKS_EMPTY' });
    /* fix819.project は name の無い NPC を落とす（下流契約）。保存済み原本には fix820 validate 上存在しないが導出は残す */
    var npcs = (r.scenario && r.scenario.cast && isArr(r.scenario.cast.npcs)) ? r.scenario.cast.npcs : [];
    for (var i = 0; i < npcs.length; i++){ if (!trim(npcs[i] && npcs[i].name)) warnings.push({ code: 'NPC_WITHOUT_NAME_NOT_PROJECTED', index: i }); }
    /* ★★fix871 SCENARIO_PROVENANCE_V1: provenance は input の外側でそのまま運ぶ。
       ここで組み立て直さない（fix820 が唯一の出所）。kill 中や legacy では null のまま流れ、
       fix819 側が「origin を書かない」に倒れる。 */
    return { ok: true, scenario: r.scenario, input: ti.input, initialTitle: ti.initialTitle,
             provenance: (ti.provenance || null), warnings: warnings };
  }

  /* ---------- 文言 ---------- */
  /* ==================================================================================
     ★★v292Dfix867 USER_TEXT_WITHOUT_CODES_V1
     利用者向けの文に内部 code（AI_FAILED / FIX819_UNAVAILABLE / …）を混ぜない。
     読み手には意味が無く、「何か壊れた」という不安だけを残すため。
     ★code は捨てない: setError() が console.warn('[fix825]', code …) へ出し、
       S.lastErrorCode に残す（window.__v292Dfix825.state().lastErrorCode で読める）。
     ★admin 診断で画面にも出したいときだけ localStorage['v292Dfix867ShowCodes']='1'
       （Off スイッチではない。既定＝出さない、明示的に ON で従来表示へ戻る）。
     ★switch の arm は 1 つも減らさない。default arm も残す。変わるのは返す文字列だけ。
     ================================================================================== */
  function f867ShowCodes(){ return lsg('v292Dfix867ShowCodes') === '1'; }
  function f867c(code){ return f867ShowCodes() ? ('（' + str(code) + '）') : ''; }
  /* ★★裁定 P2close-L12(a): console へ出すのは **既定で code だけ**。
     detail は「number / boolean / 120 文字以下の安全な文字 class の string」、または
     「その scalar だけを値に持つ plain object（key 10 個以下）」のときに限って添える。
     それ以外は '[omitted]'。**API の生レスポンスを console へ出さない**ための関門。 */
  var F867_SAFE_RE = /^[A-Za-z0-9_:.,\- ]*$/;
  function f867SafeScalar(v){
    if (typeof v === 'number') return isFinite(v);
    if (typeof v === 'boolean') return true;
    if (typeof v === 'string') return v.length <= 120 && F867_SAFE_RE.test(v);
    return false;
  }
  function f867SafeDetail(d){
    if (d === undefined || d === null) return null;            /* 添えない */
    if (f867SafeScalar(d)) return d;
    if (!isObj(d)) return '[omitted]';                         /* 配列・関数・その他 */
    var keys = [], i;
    for (var k in d){ if (Object.prototype.hasOwnProperty.call(d, k)) keys.push(k); }
    if (keys.length > 10) return '[omitted]';
    for (i = 0; i < keys.length; i++){ if (!f867SafeScalar(d[keys[i]])) return '[omitted]'; }
    var out = {};
    for (i = 0; i < keys.length; i++) out[keys[i]] = d[keys[i]];
    return out;
  }
  function f867Warn(code, detail){
    try {
      var sd = f867SafeDetail(detail);
      if (sd === null) console.warn('[fix825]', code);
      else console.warn('[fix825]', code, { detail: sd });
    } catch(e){}
  }
  function msg(code, detail){
    switch (code){
      case 'OPEN_NOT_READY': return '通信と保存先を確認して、もう一度押してください。';
      case 'NO_TITLE': return 'タイトルを入力してください';
      case 'NPC_WITHOUT_NAME': return 'NPC ' + (detail + 1) + ' の名前が空です。名前の無い NPC はシナリオに保存できません（🌱 で埋めるか、行を削除してください）';
      case 'START_RULES_TOO_LONG': return '開始ルールが長すぎます（' + (detail && detail.codePoints) + ' / ' + (detail && detail.max) + ' 文字）';
      case 'STORY_ID_FORMAT_ASSUMPTION_VIOLATED': return 'この端末の物語 ID が想定外の形式のため、シナリオを作成できません';
      case 'ID_ALLOCATION_EXHAUSTED': case 'ID_COLLISION_EXHAUSTED': return 'ID の採番に失敗しました。もう一度お試しください';
      case 'ROLLBACK_FAILED': return '失敗し、元に戻せませんでした。ページを再読み込みしてください';
      case 'NOT_FOUND': case 'ORPHAN_META': case 'SCHEMA_VERSION_MISMATCH': case 'SCENARIO_ID_MISMATCH':
      case 'BODY_PARSE_FAILED': case 'BODY_NOT_OBJECT': return 'このシナリオは読めません' + f867c(code);
      case 'AI_UNAVAILABLE': return 'AI が使えません（Google ログインを確認してください）';
      case 'AI_FAILED': case 'BAD_JSON': case 'AI_VALUE_OVERSIZED': case 'NOTHING_APPLIED': case 'APPLY_ERROR':
        return 'AI 補完に失敗しました' + f867c(code) + '。もう一度お試しください';
      case 'GENERATION_INCOMPLETE': case 'RANDOM_INCOMPLETE': return 'NPC を揃えられませんでした。名前を入れるか、もう一度お試しください';
      /* ★fix867: ここだけ code が文の情報量の全部だったので、動詞を 1 つ足して文として成立させる */
      case 'NPC_COUNT_INVARIANT_VIOLATED': case 'BASE_MUTATED': return '内部整合性エラーが起きました' + f867c(code);
      case 'STALE_AI_CANDIDATE': return 'AI の生成中に入力が変わったため、候補を破棄しました。もう一度お試しください';
      case 'STALE_ENRICH_CANDIDATE': return 'AI が書いている間に入力が変わったため、肉付けの候補を破棄しました（入力は変わっていません）。もう一度お試しください';
      case 'FIX829_UNAVAILABLE': return 'この機能に必要な部品が読み込まれていません' + f867c(code);
      case 'NO_ENRICH_TARGET': return '肉付けできる短いキャラ設定がありません（1〜24 文字の欄が対象です）';
      case 'ENRICH_NOTHING': return 'AI から採用できる追記が返りませんでした。もう一度お試しください';
      case 'NO_BLANKS': return '埋める空欄がありません';
      case 'NOT_SAVED': return '先に保存してください';
      case 'DIRTY': return '未保存の変更があります。先に保存してください';
      case 'HOME_BRIDGE_UNAVAILABLE': return 'ホームとの接続が見つかりません（ページを再読み込みしてください）';
      case 'FIX819_UNAVAILABLE': case 'FIX819_OFF': case 'FIX820_UNAVAILABLE': case 'FIX823_UNAVAILABLE': case 'FIX436_UNAVAILABLE':
        return 'この機能に必要な部品が読み込まれていません' + f867c(code);
      case 'GATE_REQUIRED': return 'Google ログインの有効期限が切れています。ホームのログインボタンからログインしてください';
      case 'HARD_STOP': return '前の操作で復旧できない失敗が起きています。ページを再読み込みしてください';
      case 'OFF': return 'この機能は無効化されています';
      /* ★S-4b */
      case 'SCENARIO_SYNC_CONFLICT_START': return 'このシナリオは別の端末での変更と食い違っています。どちらを使うか選んでから始めてください（この端末の内容は消えていません）';
      case 'SCENARIO_REMOTE_DELETED': return 'このシナリオは別の端末で削除されました（このシナリオから始めた物語は残っています）';
      case 'SCENARIO_SYNC_CONFLICT': return '同期の食い違いを解決できませんでした。この端末のシナリオはそのままです' + f867c(detail);
      default:
        if (/_WRITE_FAILED$/.test(str(code)) || /_SERIALIZE_FAILED$/.test(str(code))) return '保存できませんでした（保存容量が不足している可能性があります）';
        return '失敗しました' + f867c(code);
    }
  }

  /* ---------- DOM ---------- */
  var root = null, btn = null, listSec = null, detailEl = null;
  function el(id){ return document.getElementById(id); }
  function q(sel, base){ return (base || root).querySelector(sel); }
  function qa(sel, base){ return Array.prototype.slice.call((base || root).querySelectorAll(sel)); }
  function injectStyle(){
    if (el('scStyle')) return;
    var s = document.createElement('style'); s.id = 'scStyle';
    s.textContent =
      '#scView{flex:1;min-width:0}' +
      '.sc-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}' +
      '.sc-head .sc-h1{font-size:18px;font-weight:700;flex:1}' +
      '.sc-btn{padding:8px 12px;border-radius:8px;border:1px solid var(--line);background:var(--bg2);color:var(--tx);font-size:13px;cursor:pointer}' +
      '.sc-btn:disabled{opacity:.45;cursor:default}' +
      '.sc-btn.sc-primary{border-color:var(--acc);color:var(--acc)}' +
      '.sc-btn.sc-start{background:var(--acc);color:#111;font-weight:700;border-color:var(--acc)}' +
      '.sc-btn.sc-danger:hover{color:#e08a8a;border-color:#a05a5a}' +
      '.sc-rows{display:flex;flex-direction:column;gap:8px}' +
      '.sc-row{display:flex;justify-content:space-between;gap:10px;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:var(--panel);cursor:pointer}' +
      '.sc-row:hover{border-color:var(--acc2)}' +
      '.sc-row .sc-t{font-weight:600}.sc-row .sc-m{font-size:11px;color:var(--dim);white-space:nowrap}' +
      '.sc-empty{color:var(--dim);font-size:13px;padding:30px 0;text-align:center}' +
      '.sc-form{display:grid;grid-template-columns:1fr 1fr;gap:12px}' +
      '@media(max-width:760px){.sc-form{grid-template-columns:1fr}}' +
      '.sc-f{display:flex;flex-direction:column;gap:4px}.sc-f.sc-wide{grid-column:1/-1}' +
      '.sc-f label{font-size:11px;color:var(--dim);letter-spacing:.04em}' +
      '.sc-f input,.sc-f textarea{background:var(--bg2);color:var(--tx);border:1px solid var(--line);border-radius:8px;padding:8px 10px;font:inherit;font-size:13px;resize:vertical}' +
      '.sc-f textarea{min-height:64px}' +
      '.sc-grow{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:6px 0}' +
      '.sc-g{display:flex;align-items:center;gap:4px;font-size:13px;cursor:pointer}' +
      '.sc-g-none{opacity:.75}' +
      '.sc-sec{grid-column:1/-1;margin-top:8px;font-size:11px;letter-spacing:.1em;color:var(--dim);border-top:1px solid var(--line);padding-top:10px;display:flex;justify-content:space-between;align-items:center}' +
      '.sc-npc{grid-column:1/-1;border:1px solid var(--line);border-radius:10px;padding:10px 12px;background:var(--panel)}' +
      '.sc-npc summary{cursor:pointer;font-size:13px;font-weight:600;display:flex;justify-content:space-between;align-items:center}' +
      '.sc-npc .sc-form{margin-top:10px}' +
      '.sc-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;align-items:center}' +
      '.sc-badge{font-size:11px;padding:3px 8px;border-radius:999px;border:1px solid var(--line);color:var(--dim)}' +
      '.sc-badge.sc-dirty{color:#ffd9a0;border-color:#a08a5a}.sc-badge.sc-saved{color:#9fd9a0;border-color:#5a8a5a}' +
      '.sc-msg{margin-top:10px;padding:10px 12px;border-radius:8px;font-size:12.5px;line-height:1.6}' +
      '.sc-msg.sc-err{background:rgba(224,138,138,.10);border:1px solid rgba(224,138,138,.3);color:#e6b4b4}' +
      '.sc-msg.sc-note{background:rgba(74,122,208,.10);border:1px solid rgba(74,122,208,.3);color:#c6d6f2}' +
      '.sc-cnt{font-size:11px;color:var(--dim);text-align:right}' +
      '.sc-overlay{position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147482000;background:rgba(0,0,0,.62);display:flex;align-items:center;justify-content:center;padding:16px}' +
      '.sc-panel{max-width:720px;width:100%;max-height:90vh;overflow:auto;background:#1b1b22;color:#eee;border-radius:12px;padding:16px;line-height:1.6;font-size:13px;box-shadow:0 8px 28px rgba(0,0,0,.5)}' +
      '.sc-panel h3{margin:0 0 8px;font-size:15px}' +
      '.sc-diff{display:grid;grid-template-columns:150px 1fr;gap:6px 10px;font-size:12.5px;margin:10px 0}' +
      '.sc-diff .sc-k{color:#aab;}.sc-diff .sc-lock{color:#9fd9a0}.sc-diff .sc-new{color:#ffd9a0}' +
      '.sc-diff .sc-en-h{grid-column:1/-1;margin-top:8px;padding-top:8px;border-top:1px solid #333;color:#cfd6e6;font-weight:600}' +
      '.sc-diff .sc-en-a{color:#ffd9a0;white-space:pre-wrap}' +
      '.sc-diff .sc-en-s{color:#9fd9a0;white-space:pre-wrap}' +
      '.sc-panel .sc-acts{justify-content:flex-end}';
    (document.head || document.documentElement).appendChild(s);
  }

  function showView(v){
    S.view = v;
    var sc = (v !== 'LIST');
    if (listSec) listSec.hidden = sc;
    if (detailEl) detailEl.hidden = sc;
    if (root) root.hidden = !sc;
  }

  /* ---- SC_LIST ---- */
  function renderList(){
    if (!scScope()) return scBlock();
    scMasked=false;
    if (!root) return;
    var st = ST();
    var html = '<div class="sc-head"><div class="sc-h1">シナリオ</div>' +
      '<button class="sc-btn" data-sc-act="toStories">← 物語一覧へ</button>' +
      '<button class="sc-btn sc-primary" data-sc-act="new">＋ シナリオを作る</button>' +
      (sync966Available() ? '<button class="sc-btn" data-sc-act="cloudSync" title="同じ Google アカウントの他の端末とシナリオを共有します"' + (S966.running ? ' disabled' : '') + '>' + (f872Auto() ? '☁ いま同期' : '☁ 端末間で同期') + '</button>' : '') +
      '</div>';
    if (S966.note) html += '<div class="sc-msg ' + (S966.err ? 'sc-err' : 'sc-note') + '">' + esc(S966.note) + '</div>';   /* ★fix966 */
    html += autoStatusHtml();   /* ★S-4b */
    if (!st){ html += '<div class="sc-msg sc-err">' + esc(msg('FIX820_UNAVAILABLE')) + '</div>'; root.innerHTML = html; return; }
    var r = scList(st);
    if (!r.ok){ html += '<div class="sc-msg sc-err">' + esc(msg(r.code, r.detail)) + '</div>'; root.innerHTML = html; return; }
    var rows = r.scenarios.slice().sort(function(a, b){ return String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')); });
    var LG = legacyInfo966(r.scenarios);   /* ★#127-FV */
    if (LG.n) html += '<div class="sc-msg sc-note" data-sc-legacy-note>この端末だけに保存されているシナリオがあります。別の端末でも使うには、☁から一度同期してください。以後は自動的に同期されます。</div>';
    if (!rows.length){
      html += '<div class="sc-empty">表示できるシナリオがありません。「＋ シナリオを作る」から作成してください。<br>' +
              '<span style="font-size:12px">少しだけ書いて 🌱 AI に広げてもらう、🎲 全部おまかせ、どちらでも。気に入ったシナリオから何度でも物語を始められます。</span></div>';
    } else {
      html += '<div class="sc-rows">' + rows.map(function(m){
        return '<div class="sc-row" data-sc-open="' + esc(m.scenarioId) + '"><div class="sc-t">' + esc(m.title || '(無題)') +
               (conflictOf966(m.scenarioId) ? ' <span class="sc-badge sc-dirty" data-sc-conflict="' + esc(m.scenarioId) + '">要確認（別の端末と食い違い）</span>' : '') +
               (LG.pending[m.scenarioId] ? ' <span class="sc-badge" data-sc-legacy="' + esc(m.scenarioId) + '">この端末だけ</span>'
                 : (LG.copied[m.scenarioId] ? (verifiedCopy966(m.scenarioId)
                      ? ' <span class="sc-badge" data-sc-legacy-copied="' + esc(m.scenarioId) + '" data-sc-legacy-verified="1">この端末のみ・自動同期なし</span>'   /* ★S4B-UI */
                      : ' <span class="sc-badge" data-sc-legacy-copied="' + esc(m.scenarioId) + '">この端末だけ（同期されるのは共有したコピー）</span>')
                 : (verifiedOrigOf966(m.scenarioId) ? ' <span class="sc-badge sc-saved" data-sc-legacy-copy="' + esc(m.scenarioId) + '">☁ 自動同期中</span>' : ''))) + '</div>' +   /* ★S4B-UI */
               '<div class="sc-m">' + dateLine966(m) + '</div></div>';   /* ★SC-DATE */
      }).join('') + '</div>';
    }
    html += '<div class="sc-msg sc-note" style="margin-top:16px">シナリオは遊んでも変わりません。「▶ このシナリオで始める」を押すたびに、シナリオから新しい独立した物語が 1 本できます。</div>';
    root.innerHTML = html;
  }
  function fmt(iso){ try { var d = new Date(iso); if (isNaN(+d)) return '—'; return d.toLocaleString('ja-JP', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch(e){ return '—'; } }

  /* ---- SC_EDIT ---- */
  function field(path, label, wide, multi){
    var v = getPath(path);
    var id = 'scf_' + path.replace(/[^a-zA-Z0-9]/g, '_');
    return '<div class="sc-f' + (wide ? ' sc-wide' : '') + '"><label for="' + id + '">' + esc(label) + '</label>' +
      (multi ? '<textarea id="' + id + '" data-sc-field="' + esc(path) + '" rows="3">' + esc(v) + '</textarea>'
             : '<input id="' + id + '" type="text" data-sc-field="' + esc(path) + '" value="' + esc(v) + '">') +
      (path === 'startRules' ? '<div class="sc-cnt" data-sc-cnt="startRules"></div>' : '') + '</div>';
  }
  /* ★性別は 3 択ラジオ。value='' が「未設定」（保存時に key ごと落ちる） */
  function genderField(path, label){
    var cur = getPath(path);
    var nm = 'scg_' + path.replace(/[^a-zA-Z0-9]/g, '_');
    var opts = '';
    for (var i = 0; i < GENDER_VALUES.length; i++){
      var v = GENDER_VALUES[i];
      opts += '<label class="sc-g"><input type="radio" name="' + nm + '" data-sc-gender="' + esc(path) + '" value="' + esc(v) + '"'
            + (cur === v ? ' checked' : '') + '>' + esc(v) + '</label>';
    }
    opts += '<label class="sc-g sc-g-none"><input type="radio" name="' + nm + '" data-sc-gender="' + esc(path) + '" value=""'
          + (GENDER_VALUES.indexOf(cur) < 0 ? ' checked' : '') + '>未設定</label>';
    return '<div class="sc-f"><label>' + esc(label) + '</label><div class="sc-grow">' + opts + '</div></div>';
  }
  function getPath(path){
    var p = path.split('.'), o = S.draft;
    for (var i = 0; i < p.length; i++){ if (o == null) return ''; o = o[p[i]]; }
    return str(o);
  }
  function setPath(path, v){
    var p = path.split('.'), o = S.draft;
    for (var i = 0; i < p.length - 1; i++){ o = o[p[i]]; if (o == null) return; }
    o[p[p.length - 1]] = str(v);
  }
  function renderEdit(){
    if (!scDraftOk()) return scBlock();
    if (!root || !S.draft) return;
    var d = S.draft;
    var html = '<div class="sc-head"><div class="sc-h1">' + (S.scenarioId ? 'シナリオを編集' : 'シナリオを作る') + '</div>' +
      '<span class="sc-badge" data-sc-badge></span>' +
      '<button class="sc-btn" data-sc-act="back">← シナリオ一覧へ</button></div>';
    var lk966 = S.scenarioId ? legacyKind966(S.scenarioId) : null, cp966 = (lk966 === 'copied') ? verifiedCopy966(S.scenarioId) : null;   /* ★S4B-UI */
    if (lk966 === 'copied') html += '<div class="sc-msg sc-err" data-sc-legacy-edit>このシナリオは<b>この端末のみ・自動同期なし</b>です。ここで変えた内容は、クラウドの共有したコピーには届きません。' +
      (cp966 ? '他の端末でも使う変更は、共有したコピーの方で行ってください。 <button class="sc-btn" data-sc-act="openCopy">共有したコピーを開く</button>' : '') + '</div>';
    html += '<div class="sc-form">' +
      field('title', LABEL.title, true, false) +
      field('scene.lore', LABEL.lore, true, true) +
      field('scene.loc', LABEL.loc, false, false) +
      field('scene.tone', LABEL.tone, false, false) +
      field('scene.obj', LABEL.obj, true, true) +
      '<div class="sc-sec"><span>主人公</span></div>' +
      field('cast.hero.name', LABEL.heroName, false, false) +
      field('cast.hero.desc', LABEL.heroDesc, true, true) +
      genderField('cast.hero.' + GENDER_FIELD, LABEL.heroGender) +
      enrichBtnHtml('hero') +
      '<div class="sc-sec"><span>NPC（' + d.cast.npcs.length + ' 人' + (d.cast.npcs.length ? '' : '・🎲 全部おまかせ なら 2 人生成') + '）</span>' +
      '<button class="sc-btn" data-sc-act="npcAdd">＋ NPC を追加</button></div>';
    for (var n = 0; n < d.cast.npcs.length; n++){
      html += '<details class="sc-npc" open><summary><span>NPC ' + (n + 1) + (trim(d.cast.npcs[n].name) ? '：' + esc(d.cast.npcs[n].name) : '（名前なし）') + '</span>' +
        '<button class="sc-btn sc-danger" data-sc-npcdel="' + n + '">この NPC を削除</button></summary><div class="sc-form">';
      for (var k = 0; k < NPC_FIELDS.length; k++){
        var f = NPC_FIELDS[k];
        if (f === GENDER_FIELD){ html += genderField('cast.npcs.' + n + '.' + f, NPC_LABEL[f]); continue; }
        html += field('cast.npcs.' + n + '.' + f, NPC_LABEL[f], f !== 'name', f !== 'name');
      }
      html += enrichBtnHtml('npc' + n);
      html += '</div></details>';
    }
    html += '<div class="sc-sec"><span>開始</span></div>' +
      field('startCondition', LABEL.startCondition, true, true) +
      field('startRules', LABEL.startRules, true, true) +
      '</div>';
    html += '<div class="sc-acts">' +
      '<button class="sc-btn" data-sc-act="expand" title="空欄だけを AI が埋めます。書いた内容は変えません">🌱 AIで残りを広げる</button>' +
      '<button class="sc-btn" data-sc-act="omakase" title="全部おまかせ。NPC が 0 人なら 2 人作ります">🎲 全部おまかせ</button>' +
      '<button class="sc-btn sc-primary" data-sc-act="save">💾 保存</button>' +
      '<button class="sc-btn sc-start" data-sc-act="start">▶ このシナリオで始める</button>' +
      (S.scenarioId ? '<button class="sc-btn sc-danger" data-sc-act="delete">削除</button>' : '') +
      '</div><div data-sc-msg></div>';
    root.innerHTML = html;
    refreshEdit();
  }
  function refreshEdit(){
    if (S.view==='SC_EDIT' && !scDraftOk()) return scBlock();
    if (S.view !== 'SC_EDIT' || !root) return;
    var badge = q('[data-sc-badge]');
    if (badge){
      badge.className = 'sc-badge ' + (S.dirty ? 'sc-dirty' : (S.scenarioId ? 'sc-saved' : ''));
      badge.textContent = S.dirty ? '未保存の変更あり' : (S.scenarioId ? '保存済み' : '未保存');
    }
    var cnt = q('[data-sc-cnt="startRules"]'), st = ST();
    if (cnt){
      var n = (st && st.codePoints && st.normRules) ? st.codePoints(st.normRules(S.draft.startRules)) : S.draft.startRules.length;
      var max = (st && st.state) ? st.state().startRulesMaxCodePoints : 300;
      cnt.textContent = n + ' / ' + max + ' 文字'; cnt.style.color = n > max ? '#e08a8a' : '';
    }
    var busy = !!S.busy, hard = S.hardStop;
    var seed = SEED(), transport = !!(seed && seed.transportAvailable && seed.transportAvailable());
    setDisabled('expand', busy || hard || !seed || !transport, !seed ? msg('FIX823_UNAVAILABLE') : (!transport ? msg('AI_UNAVAILABLE') : ''));
    setDisabled('omakase', busy || hard || !seed, !seed ? msg('FIX823_UNAVAILABLE') : '');
    setDisabled('save', busy || hard || (!S.dirty && !!S.scenarioId), '');
    var sa = startability();
    setDisabled('start', busy || hard || !sa.ok, sa.ok ? '' : msg(sa.code, sa.detail));
    setDisabled('delete', busy || hard, '');
    setDisabled('npcAdd', busy || hard, '');
    qa('[data-sc-npcdel]').forEach(function(b){ b.disabled = busy || hard; });
    /* ✒ 肉付けボタン: eligible（1〜24cp）な欄を持つキャラだけ表示。件数は現在の draft から毎回引き直す */
    var E = ENR(), tg = {}, cs = enrichTargets(), ci;
    for (ci = 0; ci < cs.length; ci++) tg[cs[ci].key] = cs[ci].count;
    var enTransport = !!(E && E.transportAvailable && E.transportAvailable());
    qa('[data-sc-enrichwrap]').forEach(function(w){
      var key = w.getAttribute('data-sc-enrichwrap'), n = tg[key] || 0, b = w.querySelector('[data-sc-enrich]');
      w.hidden = !n;
      if (!b) return;
      b.disabled = busy || hard || !enTransport || !n;
      b.textContent = '✒ この人物を詳しくする（短い欄 ' + n + ' 件）';
      b.title = !enTransport ? msg('AI_UNAVAILABLE') : 'すでに書いた内容は変えずに、続きの文を改行で書き足します';
    });
    var box = q('[data-sc-msg]');
    if (box){
      box.innerHTML = (S.lastError ? '<div class="sc-msg sc-err">' + esc(S.lastError) + '</div>' : '') +
                      (S.lastNote ? '<div class="sc-msg sc-note">' + esc(S.lastNote) + '</div>' : '');
    }
  }
  function setDisabled(act, dis, why){
    var b = q('[data-sc-act="' + act + '"]'); if (!b) return;
    b.disabled = !!dis; if (why != null) b.title = why || b.getAttribute('data-sc-title') || '';
  }
  /* ★fix867: code は画面から外すだけで、捨てない（console + state に必ず残す） */
  function setError(code, detail){
    if (code) f867Warn(code, detail);
    S.lastErrorCode = code || null;
    S.lastError = code ? msg(code, detail) : null;
    S.lastNote = null;
    refreshEdit();
  }
  function setNote(text){ S.lastNote = text || null; S.lastError = null; refreshEdit(); }

  /* ---- overlays（自前 confirm / review。window.confirm は使わない） ---- */
  function closeOverlay(){ var o = el('scOverlay'); if (o && o.parentNode) o.parentNode.removeChild(o); }
  function overlay(innerHtml, wire){
    if (!scScope() || (S.view==='SC_EDIT' && !scDraftOk())) return scBlock();
    closeOverlay();
    var w = document.createElement('div'); w.id = 'scOverlay'; w.className = 'sc-overlay';
    var p = document.createElement('div'); p.className = 'sc-panel'; p.innerHTML = innerHtml;
    w.appendChild(p); (document.body || document.documentElement).appendChild(w);
    if (wire) wire(p);
  }
  function confirmBox(text, onYes){
    overlay('<h3>確認</h3><div>' + esc(text) + '</div><div class="sc-acts"><button class="sc-btn" data-sc-c="no">いいえ</button><button class="sc-btn sc-primary" data-sc-c="yes">はい</button></div>',
      function(p){
        p.querySelector('[data-sc-c="no"]').addEventListener('click', closeOverlay, false);
        p.querySelector('[data-sc-c="yes"]').addEventListener('click', function(){ if (!p.isConnected) return; closeOverlay(); onYes(); }, false);
      });
  }
  /* ★★fix872 SCENARIO_CLOUD_SYNC_V1（sp8）— 衝突ダイアログの **最小**配線。
     ・fix872 が 409 / CONFLICT を検出したときだけ呼ばれる。自動 merge も force overwrite も無い。
     ・選択肢は Owner 承認事項 ④ のとおり **2 つだけ**:
         「クラウド版を使う」 … 相手端末の版を取り込む（この端末の未同期編集は失われることを文面で明示する）
         「新しいIDとして保存」… この端末の版を新しい Scenario として残し、元 ID にはクラウド版を入れる
     ・×（閉じる）は「今は決めない」＝ 何も書かない。次の同期でまた出る（黙って消えない）。
     ・この関数は **fix825 の既存経路から 1 か所も呼ばれない**（fix872 だけが呼ぶ）。
       fix872 が居ない / 既定 OFF のままなら、この code は 1 度も実行されない。 */
  function f872ConflictDialog(info){
    if (!info || !scOwn(scScope(),info.id)) return;
    var id = (info && info.id) ? String(info.id) : '';
    var st = ST();
    var title = '';
    try {
      var l = st && st.list && scList(st);
      if (l && l.ok){ for (var i = 0; i < l.scenarios.length; i++){ if (l.scenarios[i].scenarioId === id){ title = l.scenarios[i].title || ''; break; } } }
    } catch(e){}
    /* ★★R10 解消（Fable review 2026-09-19）: remote が「削除」のときは文面と選択肢の語を変える。
       中身の契約は同じ（2 択・自動解決なし・閉じれば 0 バイト）で、
       「更新されています」と書いて実際には削除だった、という誤解を作らないため。 */
    var remoteDeleted = !!(info && info.remoteDeleted);
    var head = remoteDeleted ? '別の端末で削除されています' : '別の端末で更新されています';
    var lead = remoteDeleted
      ? (' は、別の端末で<b>削除</b>されています。この端末にはまだ<b>クラウドへ送っていない変更</b>があります。'
         + 'どちらにするか選んでください。')
      : (' は、別の端末で先に保存されています。この端末の変更は<b>まだクラウドへ送られていません</b>。'
         + 'どちらを残すか選んでください。');
    var notes = remoteDeleted
      ? ('・「クラウドの削除を受け入れる」を選ぶと、この端末からも<b>消えます（元に戻せません）</b>。<br>'
         + '・「新しいIDとして保存」を選ぶと、この端末の版が<b>別のシナリオとして残ります</b>（削除されたシナリオは削除されたままです）。<br>'
         + '・削除済みのIDを復活させることはできません。閉じれば何も変わりません（次の同期でまた確認します）。')
      : ('・「クラウド版を使う」を選ぶと、<b>この端末の未保存の変更は失われます</b>。<br>'
         + '・「新しいIDとして保存」を選ぶと、この端末の版が別のシナリオとして残り、元のシナリオにはクラウド版が入ります。<br>'
         + '・自動で混ぜ合わせることはしません。閉じれば何も変わりません（次の同期でまた確認します）。');
    var cloudLabel = remoteDeleted ? 'クラウドの削除を受け入れる' : 'クラウド版を使う';
    overlay('<h3>' + esc(head) + '</h3>'
      + '<div>' + (title ? ('「' + esc(title) + '」') : ('ID: ' + esc(id))) + lead + '</div>'
      + '<div style="font-size:12px;color:#aab;margin-top:6px">' + notes + '</div>'
      + '<div class="sc-acts">'
      + '<button class="sc-btn" data-sc-c="close">閉じる</button>'
      + '<button class="sc-btn" data-sc-c="fork">新しいIDとして保存</button>'
      + '<button class="sc-btn sc-primary" data-sc-c="cloud">' + esc(cloudLabel) + '</button>'
      + '</div>',
      function(p){
        function pick(choice){
          if (!p.isConnected) return;
    if (!scOwn(scScope(),id)) return scBlock();
          closeOverlay();
          var sync = window.__v292Dfix872;
          if (!sync || typeof sync.resolveConflict !== 'function'){ setError('SCENARIO_SYNC_CONFLICT', 'SYNC_MODULE_MISSING'); return; }
          sync.resolveConflict(id, choice, function(r){
            if (!scOwn(scScope(),id)) return scRefresh();
            /* ★S-4b: 編集画面でこのシナリオを開いていたら、解決後の中身で開き直す（古い draft のまま保存させない） */
            if (r && r.ok && S.view === 'SC_EDIT' && S.scenarioId === id && !S.dirty){
              var st2 = ST(), rr = st2 ? st2.read(id) : null;
              if (rr && rr.ok) openExisting(id); else { S.scenarioId = null; S.draft = null; S.savedSnapshot = null; openList(); }
            }
            if (S.view === 'SC_LIST') renderList();
            if (r && r.ok) setNote(choice === 'cloud'
              ? (remoteDeleted ? 'クラウドの削除を受け入れました' : 'クラウド版を取り込みました')
              : ('新しいIDとして保存しました（' + (r.forkedTo || '') + '）'));
            else setError('SCENARIO_SYNC_CONFLICT', (r && r.code) || 'CONFLICT_RESOLVE_FAILED');
            if (S.view === 'LIST') openList();
          });
        }
        p.querySelector('[data-sc-c="close"]').addEventListener('click', closeOverlay, false);
        p.querySelector('[data-sc-c="fork"]').addEventListener('click', function(){ pick('fork'); }, false);
        p.querySelector('[data-sc-c="cloud"]').addEventListener('click', function(){ pick('cloud'); }, false);
      });
    return { ok: true, shown: true, id: id, choices: ['cloud', 'fork'],
             kind: remoteDeleted ? 'REMOTE_DELETED' : 'REMOTE_UPDATED', head: head, cloudLabel: cloudLabel };
  }
  /* fix872 は load 順に依存せずここへ届く（fix825 が先でも後でも良い） */
  try { window.__v292Dfix825ScenarioConflict = f872ConflictDialog; } catch(e){}

  function fieldLabel(key){
    var m = /^npc(\d+)_(\w+)$/.exec(key);
    if (m) return 'NPC ' + m[1] + ' の' + (NPC_LABEL[m[2]] || m[2]);
    return LABEL[key] || key;
  }
  function renderReview(){
    if (!scDraftOk()) return scBlock();
    var cand = S.candidate, rep = S.candidateReport || {};
    var applied = {}; (rep.applied || []).forEach(function(k){ applied[k] = true; });
    var cd = toDraft(cand, S.draft.title);
    var rows = [], i, k;
    function row(key, label, oldV, newV){
      var isNew = !!applied[key] || (trim(oldV) === '' && trim(newV) !== '');
      rows.push('<div class="sc-k">' + esc(label) + '</div><div class="' + (isNew ? 'sc-new' : 'sc-lock') + '">' +
        (isNew ? '🌱 ' + esc(newV) : (trim(oldV) ? '🔒 ' + esc(oldV) : '（空欄のまま）')) + '</div>');
    }
    row('heroName', LABEL.heroName, S.draft.cast.hero.name, cd.cast.hero.name);
    row('heroDesc', LABEL.heroDesc, S.draft.cast.hero.desc, cd.cast.hero.desc);
    for (i = 0; i < SCENE_FIELDS.length; i++) row(SCENE_FIELDS[i], LABEL[SCENE_FIELDS[i]], S.draft.scene[SCENE_FIELDS[i]], cd.scene[SCENE_FIELDS[i]]);
    for (i = 0; i < cd.cast.npcs.length; i++){
      var oldN = S.draft.cast.npcs[i] || emptyNpc();
      for (k = 0; k < NPC_FIELDS.length; k++) row('npc' + (i + 1) + '_' + NPC_FIELDS[k], 'NPC ' + (i + 1) + ' の' + NPC_LABEL[NPC_FIELDS[k]], oldN[NPC_FIELDS[k]], cd.cast.npcs[i][NPC_FIELDS[k]]);
    }
    row('startCondition', LABEL.startCondition, S.draft.startCondition, cd.startCondition);
    rows.push('<div class="sc-k">' + esc(LABEL.startRules) + '</div><div class="sc-lock">' + (trim(S.draft.startRules) ? '🔒 ' + esc(S.draft.startRules) : '（空欄・AI は書きません）') + '</div>');
    var mode = rep.generationMode === 'RANDOM_FALLBACK' ? '🎲 ランダム（AI が使えなかったため）' : '🌱 AI 補完';
    overlay('<h3>AI の提案（' + esc(mode) + '）</h3>' +
      '<div style="font-size:12px;color:#aab">🔒 = あなたが書いた内容（変えません）／🌱 = 提案。反映しても<b>まだ保存はされません</b>。</div>' +
      '<div class="sc-diff">' + rows.join('') + '</div>' +
      '<div class="sc-acts"><button class="sc-btn" data-sc-c="discard">破棄</button><button class="sc-btn sc-primary" data-sc-c="accept">この内容を draft に反映</button></div>',
      function(p){
        p.querySelector('[data-sc-c="discard"]').addEventListener('click', function(){ closeOverlay(); S.candidate = null; S.candidateReport = null; setNote('提案を破棄しました（入力は変わっていません）'); }, false);
        p.querySelector('[data-sc-c="accept"]').addEventListener('click', function(){ closeOverlay(); acceptCandidate(); }, false);
      });
  }

  /* ---------- 操作（DOM 非依存の core。fixture は api 経由で同じ関数を呼ぶ） ---------- */
  function ensureRoot(){ if (!root && !S.wired) wire(); return !!root; }
  function openList(){ if (off()) return fail('OFF'); if (!ensureRoot()) return fail('HOST_DOM_MISSING'); closeOverlay(); S.view = 'SC_LIST'; showView('SC_LIST'); renderList(); if (scScope()) auto966(); return { ok: true }; }
  function toStories(){ closeOverlay(); showView('LIST'); }
  function openNew(){
    var ctx=scScope(); if (!ctx) return scBlock();
    if (off()) return fail('OFF'); if (!ensureRoot()) return fail('HOST_DOM_MISSING');
    scBind(ctx); S.draft = emptyDraft(); S.scenarioId = null; S.dirty = false; S.savedSnapshot = null; S.draftRevision++;
    S.candidate = null; S.candidateReport = null; S.lastError = null; S.lastNote = null;
    S.view = 'SC_EDIT'; showView('SC_EDIT'); renderEdit();
    return { ok: true };
  }
  function openExisting(id){
    var ctx=scScope(); if (!scOwn(ctx,id)) return fail("SCENARIO_ACCOUNT_PENDING");
    if (off()) return fail('OFF'); if (!ensureRoot()) return fail('HOST_DOM_MISSING');
    var st = ST(); if (!st) return fail('FIX820_UNAVAILABLE');
    var r = st.read(id); if (!r.ok){ S.lastError = msg(r.code, r.detail); renderList(); return r; }
    if (!r.scenario || r.scenario.scenarioId!==id || !scOwn(scScope(),id)) return scBlock();
    scBind(ctx); S.draft = toDraft(r.scenario); S.scenarioId = r.scenario.scenarioId; S.savedSnapshot = JSON.stringify(S.draft); S.dirty = false; S.draftRevision++;
    S.candidate = null; S.candidateReport = null; S.lastError = null; S.lastNote = null;
    S.view = 'SC_EDIT'; showView('SC_EDIT'); renderEdit();
    /* ★S-4b: 自動同期で記録された衝突があれば、開いた時に 2 択を出す（自動で上書きしない） */
    try { var cf0 = conflictOf966(S.scenarioId); if (cf0) f872ConflictDialog(cf0); } catch(e){}
    return { ok: true, scenarioId: S.scenarioId };
  }
  function edit(path, value){
    if (!scDraftOk()) return scBlock(); if (!S.draft) return; setPath(path, value); bump(); refreshEdit(); }
  function npcAdd(){
    if (!scDraftOk()) return scBlock(); if (!S.draft || S.busy) return; S.draft.cast.npcs.push(emptyNpc()); bump(); renderEdit(); }
  function npcDel(i){
    if (!scDraftOk()) return scBlock(); if (!S.draft || S.busy) return; S.draft.cast.npcs.splice(i, 1); bump(); renderEdit(); }
  function leaveEdit(){
    if (S.dirty) confirmBox('未保存の変更があります。破棄してシナリオ一覧へ戻りますか？', function(){ S.dirty = false; openList(); });
    else openList();
  }

  function save(){
    if (!scDraftOk()) return scBlock();
    if (off() || S.busy || S.hardStop || !S.draft) return fail(off() ? 'OFF' : (S.busy ? 'BUSY' : (S.hardStop ? 'HARD_STOP' : 'NO_DRAFT')));
    if (!S.dirty && S.scenarioId) return { ok: true, saved: false, noChange: true };
    var st = ST(); if (!st) return fail('FIX820_UNAVAILABLE');
    S.busy = 'save'; refreshEdit();
    var input = toStoreInput(S.draft);
    var v = st.validate(input);                          /* 保存可否 = fix820 validate のみ（UI 独自条件 0） */
    if (!v.ok){ S.busy = null; setError(v.code, v.detail); return v; }
    var r = S.scenarioId ? st.edit(S.scenarioId, input) : st.create(input);
    S.busy = null;
    if (!r.ok){ if (r.hard) S.hardStop = true; setError(r.code, r.detail); return r; }
    if (!S.scenarioId) S.scenarioId = r.scenarioId;
    S.savedSnapshot = JSON.stringify(S.draft); S.dirty = false;
    if (S.view === 'SC_EDIT') renderEdit();
    var lk966s = legacyKind966(S.scenarioId);   /* ★S4B-UI */
    setNote(lk966s === 'copied' ? 'この端末にだけ保存しました（自動同期なし）。この変更は、クラウドの共有したコピーには届きません。'
          : lk966s === 'pending' ? 'この端末にだけ保存しました（自動同期なし）。他の端末へは届きません。'
          : '保存しました。「▶ このシナリオで始める」で、このシナリオから新しい物語を始められます。');
    afterWriteSync('save', S.scenarioId);   /* ★S-4b: local の保存が確定した後に 1 回だけ */
    return { ok: true, saved: true, scenarioId: S.scenarioId };
  }

  function expand(mode, cb){
    if (!scDraftOk()) return cb ? cb(scBlock()) : scBlock();
    cb = cb || function(){};
    if (off() || S.busy || S.hardStop || !S.draft) return cb(fail(off() ? 'OFF' : (S.busy ? 'BUSY' : (S.hardStop ? 'HARD_STOP' : 'NO_DRAFT'))));
    var seed = SEED(); if (!seed || typeof seed.expand !== 'function') return cb(fail('FIX823_UNAVAILABLE'));
    var M = seed.MODES || {};
    var m = (mode === 'OMAKASE_CREATE') ? M.OMAKASE_CREATE : M.EXPAND_EXISTING;
    if (!m) return cb(fail('MODE_REQUIRED'));
    var rev = S.draftRevision;                            /* STALE_AI_CANDIDATE guard */
    var snapshot = clone(S.draft);
    S.busy = 'expand'; S.candidate = null; S.candidateReport = null; setNote('AI が考えています…');
    var done = false;
    seed.expand(snapshot, { mode: m }, function(res){
      if (done) return; done = true;
      if (!scDraftOk()){ S.busy=null; return cb(scBlock()); }
      S.busy = null;
      if (S.draftRevision !== rev){ setError('STALE_AI_CANDIDATE'); return cb(fail('STALE_AI_CANDIDATE', { startedAt: rev, now: S.draftRevision })); }
      if (!res || !res.ok){ setError(res && res.code, res && res.detail); return cb(res || fail('EXPAND_FAILED')); }
      if (res.noBlanks || !res.candidate){ setNote(msg('NO_BLANKS')); return cb({ ok: true, noBlanks: true }); }
      S.candidate = res.candidate; S.candidateReport = res.report || {};
      S.lastNote = null; S.lastError = null; refreshEdit();
      if (S.view === 'SC_EDIT' && root && !root.hidden) renderReview();
      return cb({ ok: true, candidate: res.candidate, report: res.report });
    });
  }
  /* ★★sp9 / GPT 裁定 #L13entry: opts.suppressEnrichOffer === true のときだけ、採用後の
     ✒ 肉付け offer を **出さない**。採用そのもの（draft 置換・store write 0）は 1 バイトも変えない。
     用途 = fix873 の「▶ このシナリオで始める」。採用 → 保存 → 開始 の途中に offer overlay が
     割り込むと、利用者は「始める」を押したのに別の問いに答えさせられる。
     ★既定（引数なし・従来の呼び出し）は 1 バイトも挙動が変わらない。DOM 経路
     （SC_REVIEW の「この内容を draft に反映」）は今までどおり offer を出す。 */
  function acceptCandidate(opts){
    if (!scDraftOk()) return scBlock();
    if (!S.candidate || !S.draft) return fail('NO_CANDIDATE');
    closeOverlay();
    S.draft = toDraft(S.candidate, S.draft.title);        /* draft だけが変わる。store write 0 */
    S.candidate = null; S.candidateReport = null;
    bump(); renderEdit(); setNote('提案を draft に反映しました。内容を確認して「保存」してください。');
    if (opts && opts.suppressEnrichOffer === true) return { ok: true, offered: false, offerSuppressed: true };
    /* 裁定 58 POST_EXPAND: 採用後の draft を再 scan して、短い欄が残っていれば肉付けを **提案**する（自動発火はしない） */
    var of = maybeOfferEnrich();
    return { ok: true, offered: !!(of && of.offered), offerCount: (of && of.count) || 0 };
  }
  function discardCandidate(){ S.candidate = null; S.candidateReport = null; closeOverlay(); refreshEdit(); return { ok: true }; }

  /* =================================================================
     SEED_TEXT_ENRICHMENT_V1（GPT 裁定 58 / 71）
     すでに書かれている **短い**キャラ設定（1〜24cp）に、改行 1 個で「続き」を append する。
     ・engine = fix829（長さ / 重複 / 直列 call / STOP 境界はすべて engine 側の契約）
     ・ここは caller。draft だけを変える（Store / cloud / LS write 0）。
     ・ENRICH_NO_MEANS_ZERO_CALL: offer の「いいえ」/ Esc / 外側クリックでは engine を呼ばない。
     ・adoption には draftRevision の stale guard が必須（裁定 71）。
     ================================================================= */
  function enrichTargets(){
    if (!scDraftOk()) return [];
    var E = ENR(); if (!E || !S.draft || typeof E.eligible !== 'function') return [];
    try { return E.eligible(S.draft) || []; } catch(e){ return []; }
  }
  function enrichOfferCount(){
    var cs = enrichTargets(), n = 0;
    for (var i = 0; i < cs.length; i++) n += cs[i].count;
    return n;
  }
  function enrichBtnHtml(key){
    if (!ENR()) return '';
    return '<div class="sc-f sc-wide" data-sc-enrichwrap="' + esc(key) + '" hidden>' +
           '<button class="sc-btn" data-sc-enrich="' + esc(key) + '">✒ この人物を詳しくする</button></div>';
  }
  function enrichRun(only, cb){
    if (!scDraftOk()) return cb ? cb(scBlock()) : scBlock();
    cb = cb || function(){};
    function bail(f){ cb(f); return f; }              /* 同期で分かる失敗は戻り値でも返す（呼び手が cb を渡さない場合のため） */
    if (off()) return bail(fail('OFF'));
    if (S.hardStop) return bail(fail('HARD_STOP'));
    if (!S.draft) return bail(fail('NO_DRAFT'));
    if (S.busy) return bail(fail('BUSY'));            /* SINGLE_FLIGHT: 重複 call 0 */
    var E = ENR();
    if (!E || typeof E.enrich !== 'function'){ setError('FIX829_UNAVAILABLE'); return bail(fail('FIX829_UNAVAILABLE')); }
    var targets = enrichTargets(), i, keep = [];
    if (only){ for (i = 0; i < targets.length; i++) if (targets[i].key === only) keep.push(targets[i]); targets = keep; }
    if (!targets.length){ setNote(msg('NO_ENRICH_TARGET')); return bail(fail('NO_ENRICH_TARGET')); }

    var rev = S.draftRevision;                    /* ★STALE guard: 依頼した時点の revision */
    var snapshot = clone(S.draft);
    var done = false;
    S.busy = 'enrich'; S.enrichCandidates = null; S.enrichReport = null;
    setNote('AI がキャラクター設定に書き足しています…（' + targets.length + ' 人 / ' + targets.length + ' 回）');
    E.enrich(snapshot, { only: only || null }, function(res){
      if (done) return; done = true;
      if (!scDraftOk()){ S.busy=null; return cb(scBlock()); }
      S.busy = null; S.enrichCalls++;
      /* 依頼後に seed が変わっていたら apply 0（裁定 71） */
      if (S.draftRevision !== rev){
        S.enrichCandidates = null; S.enrichReport = null;
        setError('STALE_ENRICH_CANDIDATE', { startedAt: rev, now: S.draftRevision });
        return cb(fail('STALE_ENRICH_CANDIDATE', { startedAt: rev, now: S.draftRevision }));
      }
      if (!res || !res.ok){ setError(res && res.code, res && res.detail); return cb(res || fail('ENRICH_FAILED')); }
      S.enrichReport = res.report || {};
      if (res.noTargets || !res.candidates || !res.candidates.length){
        setNote(res.stopped ? msg(res.stopped.code) : msg('ENRICH_NOTHING'));
        return cb({ ok: true, candidates: [], report: res.report, stopped: res.stopped || null });
      }
      S.enrichCandidates = res.candidates; S.enrichRevision = rev;
      if (S.view === 'SC_EDIT' && root && !root.hidden) renderEnrichReview();
      return cb({ ok: true, candidates: res.candidates, report: res.report, stopped: res.stopped || null });
    });
    return { ok: true, started: true, chars: targets.length };
  }
  function renderEnrichReview(){
    if (!scDraftOk()) return scBlock();
    var cands = S.enrichCandidates || [], rep = S.enrichReport || {}, rows = [], i, k, c;
    for (i = 0; i < cands.length; i++){
      c = cands[i];
      rows.push('<div class="sc-en-h">' + esc(c.label) + '</div>');
      for (k in c.addenda){
        if (!Object.prototype.hasOwnProperty.call(c.addenda, k)) continue;
        rows.push('<div class="sc-k">' + esc((c.labels && c.labels[k]) || k) + '</div>' +
                  '<div class="sc-en-s">🔒 ' + esc(str(c.seeds[k])) + '</div>' +
                  '<div class="sc-k"></div>' +
                  '<div class="sc-en-a">✒ ' + esc(str(c.addenda[k])) + '</div>');
      }
    }
    /* ★fix867 / 裁定 P2close-L12(a): 停止理由の code は console と state へ（画面は admin ON のときだけ）。
       rep.stopped は engine の報告で生の応答片を含みうるので、**code だけ**を渡す。 */
    if (rep.stopped){ f867Warn('ENRICH_STOPPED', rep.stopped.code); S.lastErrorCode = rep.stopped.code || null; }
    var stopNote = rep.stopped ? '<div class="sc-msg sc-err">途中で止まりました' + esc(f867c(rep.stopped.code)) + '。ここまでの候補だけを表示しています。</div>' : '';
    overlay('<h3>AI の書き足し案（✒ 肉付け）</h3>' +
      '<div style="font-size:12px;color:#aab">🔒 = あなたが書いた内容（<b>1 文字も変えません</b>）／✒ = その下に改行で足す文。反映しても<b>まだ保存はされません</b>。</div>' +
      stopNote +
      '<div class="sc-diff">' + rows.join('') + '</div>' +
      '<div class="sc-acts"><button class="sc-btn" data-sc-c="endiscard">破棄</button>' +
      '<button class="sc-btn sc-primary" data-sc-c="enaccept">この内容を draft に反映</button></div>',
      function(p){
        p.querySelector('[data-sc-c="endiscard"]').addEventListener('click', function(){ discardEnrich(); }, false);
        p.querySelector('[data-sc-c="enaccept"]').addEventListener('click', function(){ acceptEnrich(); }, false);
      });
  }
  function acceptEnrich(){
    if (!scDraftOk()) return scBlock();
    var E = ENR();
    if (!E || typeof E.applyCandidates !== 'function') return fail('FIX829_UNAVAILABLE');
    if (!S.enrichCandidates || !S.enrichCandidates.length || !S.draft) return fail('NO_CANDIDATE');
    closeOverlay();
    /* ★裁定 71: adoption 時点でも revision を照合。ズレていたら apply 0（draft は 1 バイトも変えない） */
    if (S.draftRevision !== S.enrichRevision){
      S.enrichCandidates = null; S.enrichReport = null;
      setError('STALE_ENRICH_CANDIDATE', { startedAt: S.enrichRevision, now: S.draftRevision });
      return fail('STALE_ENRICH_CANDIDATE');
    }
    var applied = 0, i, k;
    for (i = 0; i < S.enrichCandidates.length; i++){
      for (k in S.enrichCandidates[i].addenda){ if (Object.prototype.hasOwnProperty.call(S.enrichCandidates[i].addenda, k)) applied++; }
    }
    S.draft = E.applyCandidates(S.draft, S.enrichCandidates);   /* 対象 field への差分 append（全置換ではない） */
    S.enrichCandidates = null; S.enrichReport = null;
    bump(); renderEdit();
    setNote('書き足しを draft に反映しました（' + applied + ' 欄）。内容を確認して「保存」してください。');
    return { ok: true, appliedFields: applied };
  }
  function discardEnrich(){
    S.enrichCandidates = null; S.enrichReport = null; closeOverlay();
    setNote('書き足し案を破棄しました（入力は変わっていません）');
    return { ok: true };
  }
  /* 🌱 / 🎲 の候補を採用したあとに **現在の draft を再 scan** して offer するかを決める（裁定 58）。
     ここは提案だけ。「いいえ」/ Esc / 外側クリックでは engine を 1 回も呼ばない。 */
  function maybeOfferEnrich(){
    if (!scDraftOk()) return scBlock();
    var E = ENR(); if (!E) return { ok: true, offered: false };
    var transport = !!(E.transportAvailable && E.transportAvailable());
    if (!transport) return { ok: true, offered: false, why: 'AI_UNAVAILABLE' };
    var n = enrichOfferCount();
    if (!n) return { ok: true, offered: false, why: 'NO_TARGET' };
    S.offers++;
    offerBox('短いキャラクター設定が ' + n + ' 件あります。書いた内容はそのままに、AI が続きを書き足しますか？',
             function(){ enrichRun(null); });
    return { ok: true, offered: true, count: n };
  }
  /* offer 専用の確認ダイアログ。いいえ / Esc / 外側クリック = 何もしない（model call 0） */
  function offerBox(text, onYes){
    overlay('<h3>キャラクターをもっと詳しくしますか？</h3><div>' + esc(text) + '</div>' +
      '<div style="font-size:12px;color:#aab;margin-top:8px">すでに書かれている文は 1 文字も変えません。改行して続きを足すだけです。</div>' +
      '<div class="sc-acts"><button class="sc-btn" data-sc-c="ofno">いいえ</button>' +
      '<button class="sc-btn sc-primary" data-sc-c="ofyes">✒ 書き足してもらう</button></div>',
      function(p){
        var w = el('scOverlay');
        function bye(){ document.removeEventListener('keydown', onKey, true); closeOverlay(); }
        function onKey(e){ if (e.key === 'Escape' || e.keyCode === 27){ e.stopPropagation(); bye(); } }
        document.addEventListener('keydown', onKey, true);
        if (w) w.addEventListener('click', function(e){ if (e.target === w) bye(); }, false);
        p.querySelector('[data-sc-c="ofno"]').addEventListener('click', bye, false);
        p.querySelector('[data-sc-c="ofyes"]').addEventListener('click', function(){ bye(); onYes(); }, false);
      });
  }

  function remove(){
    if (!scDraftOk()) return scBlock();
    if (off() || S.busy || S.hardStop || !S.scenarioId) return fail(off() ? 'OFF' : (S.busy ? 'BUSY' : (S.hardStop ? 'HARD_STOP' : 'NOT_SAVED')));
    var st = ST(); if (!st) return fail('FIX820_UNAVAILABLE');
    S.busy = 'delete'; refreshEdit();
    var r = st.remove(S.scenarioId);
    S.busy = null;
    if (!r.ok){ if (r.hard) S.hardStop = true; setError(r.code, r.detail); return r; }
    S.scenarioId = null; S.draft = null; S.dirty = false; S.savedSnapshot = null;
    afterWriteSync('delete', null);         /* ★S-4b: local の削除（墓標）が確定した後に 1 回だけ */
    openList();
    return { ok: true };
  }
  /* ★sp16 G3 の確認 1 枚。既存 overlay（#scOverlay）を使う（fix873 は OVERLAY_NOT_MINE なので
     こちら＝ fix825 側の実装である）。既定の選択肢は「このまま始める」＝ block ではない。
     内部 code（SCENARIO_LOOKS_EMPTY）は 1 文字も画面に出さない。 */
  /* ★A2SEND1（2026-12-10・GPT #FUN1-23 Q1）: Owner のアカウントだけ、新しい物語を始める直前に「文章の書き方」を 1 回聞く（いつもの／手直し版〔試験〕）。
     絵の自動作成の欄（STARTPICK1）の有無に関係なく出す。選んだ答えはこのシナリオの開始 1 回分だけ覚え、fix819 が新しい物語の scene.a2send に入れる。
     判定は fix893 の /auth/me の答え（entitlement owner・status active・アカウント ID）。kill v292DfixA2SEND1Off='1' で聞かない（いつもの書き方で始まる）。 */
  function a2Ask(){
    try {
      if (localStorage.getItem('v292DfixA2SEND1Off') === '1') return false;
      var A = window.__v292Dfix893, m = (A && typeof A.serverMe === 'function') ? A.serverMe() : null;
      return !!(m && m.accountId != null && String(m.accountId) !== '' && m.status === 'active' && m.entitlement === 'owner');
    } catch(e){ return false; }
  }
  function a2DefaultOn(){ try { return localStorage.getItem('v292DfixA2DEFAULT1Off') !== '1'; } catch(e){ return true; } }
  function a2Sheet(onPick){
    overlay('<h3>文章の書き方</h3><div>「手直し版」は試験中の書き方です。地の文を読みやすい語りにして、記録は自動で付けます（このアカウントだけ）。始めたあとで切り替えはできません。</div>'
          + '<div class="sc-acts"><button class="sc-btn" data-sc-a2="0">いつもの</button>'
          + '<button class="sc-btn sc-primary" data-sc-a2="1">手直し版（試験）</button></div>',
      function(p){
        p.querySelector('[data-sc-a2="0"]').addEventListener('click', function(){ closeOverlay(); onPick(false); }, false);
        p.querySelector('[data-sc-a2="1"]').addEventListener('click', function(){ closeOverlay(); onPick(true); }, false);
      });
  }
  function emptyStartConfirm(onYes){
    overlay('<h3>世界がまだ決まっていません</h3><div>このまま始めると、場所も人物も決まっていない状態から物語が動きます。</div>'
          + '<div class="sc-acts"><button class="sc-btn" data-sc-e="back">もどって書く</button>'
          + '<button class="sc-btn sc-primary" data-sc-e="go">このまま始める</button></div>',
      function(p){
        p.querySelector('[data-sc-e="back"]').addEventListener('click', closeOverlay, false);
        p.querySelector('[data-sc-e="go"]').addEventListener('click', function(){ closeOverlay(); onYes(); }, false);
      });
  }
  /* ★STARTPICK1（2026-11-25・Owner「物語を始めるタイミングで、誰のアイコンを作るか毎回決めたい」・既定 OFF: localStorage v292DfixSTARTPICK1On='1'・kill v292DfixSTARTPICK1Off）:
     「▶ このシナリオで始める」の直前（Story を 1 バイトも書く前）に、名前のある主人公・NPC を並べて、絵を作る人を選ぶ欄を 1 枚出す。
     「全員」「なし」で一度に切り替え・1 人ずつのチェック。最初は前回の選び方（全員／なし。初めては全員）。「やめる」は overlay を閉じるだけ（書込 0）。
     選んだ名前は、作った物語の id ごとに、このタブの sessionStorage 'v292DfixSTARTPICK1:<id>' に置く（STARTICON が読む。端末にも Cloud にも残さない）。
     費用・消費の文言は出さない（トークンの仕組みができたら data-sc-pk="token" の行に出す）。 */
  /* 20261125-startpick1on: 実機（2 人だけ → その 2 人だけ・約 131 秒／なし → 0 枚／全員 5 人 → 5 枚・約 232 秒・キャラ一覧は自動で開かない）→ 既定 ON（kill v292DfixSTARTPICK1Off）。
     欄を出すのは、そのアカウントで最初の絵の自動作成（鍵 starticon1・管理者画面）が ON のときだけ（OFF のアカウントに「絵を作る人」を聞かない）。
     判定は fix893 の /auth/me の答え（flagsSnap: 読むだけ）。答えがまだ無い・別アカウント・端末の STARTICON の止め → 欄は出さず、今までどおり始まる。 */
  function pickOn(){
    try {
      if (localStorage.getItem('v292DfixSTARTPICK1Off') === '1' || localStorage.getItem('v292DfixSTARTICONOff') === '1') return false;
      var F = window.__v292Dfix893; if (!F || typeof F.flagsSnap !== 'function') return false;
      var sn = F.flagsSnap(), me = typeof F.me === 'function' ? F.me() : null;
      if (!sn || sn.st !== 'ok' || !sn.flags || sn.flags.starticon1 !== 1) return false;
      if (!me || !me.accountId || String(me.accountId) !== String(sn.acct)) return false;
      return true;
    } catch(e){ return false; }
  }
  /* r3（2026-11-25・Owner の iPhone で欄が出ずに始まった件への備え）: アカウントの答え（/auth/me）がまだ届いていないだけのときは、最長 3 秒待ってから判定する。
     'wait' = fix893 はあるが flagsSnap がまだ無い。待っても来なければ、今までどおり欄なしで始める。 */
  function pickPending(){
    try {
      if (localStorage.getItem('v292DfixSTARTPICK1Off') === '1' || localStorage.getItem('v292DfixSTARTICONOff') === '1') return false;
      var F = window.__v292Dfix893; if (!F || typeof F.flagsSnap !== 'function') return false;
      return !F.flagsSnap();
    } catch(e){ return false; }
  }
  /* ★STARTPICK1 ART（既定 OFF: localStorage v292DfixSTARTPICK1ArtOn='1'・kill v292DfixSTARTPICK1ArtOff）: 欄に「絵の雰囲気」の 3 択（FG-3 と同じ 3 値・同じ呼び名）。
     最初は前回選んだもの（初めてはダーク＝選ばないときの今までの絵柄）。選んだ値は runtime.artPreset として fix819 へ渡り、新しい物語の cfg.artPreset になる。 */
  var ART_LABEL = { beautiful: 'デフォルト', cool: 'クール', dark: 'ダーク' };
  var ART_NOTE = { beautiful: 'やわらかく上品', cool: 'くっきり都会的', dark: '暗く重い雰囲気' };
  function artOn(){ try { return localStorage.getItem('v292DfixSTARTPICK1ArtOff') !== '1'; } catch(e){ return false; } }   /* 2026-11-26: 既定 ON（実機: cfg 'cool'/'beautiful'・サーバーの絵の記録 style_source 'cfg' を確認）。kill = v292DfixSTARTPICK1ArtOff */
  function pickNames(){
    var out = [], d = S.draft || {}, c = d.cast || {};
    var hn = trim(c.hero && c.hero.name); if (hn) out.push({ name: hn, hero: true });
    var ns = isArr(c.npcs) ? c.npcs : [];
    for (var i = 0; i < ns.length; i++){ var nm = trim(ns[i] && ns[i].name); if (nm) out.push({ name: nm, hero: false }); }
    return out;
  }
  function pickSheet(list, onGo){
    /* r2（GPT #127-XR・お客さまのアカウントが既にあるため）: 初めての端末は「主人公＋NPC の先頭 3 人」（＝今までの自動と同じ枚数）にチェック。以後は前回の選び方（全員／なし／主な人）。 */
    var last = 'main'; try { var _lv = localStorage.getItem('v292DfixSTARTPICK1_last'); last = (_lv === 'none' || _lv === 'all') ? _lv : 'main'; } catch(e){}
    var _npcSeen = 0;
    var rows = '';
    for (var i = 0; i < list.length; i++){
      rows += '<label style="display:flex;align-items:center;gap:10px;padding:9px 4px;border-bottom:1px solid rgba(128,128,128,.25);cursor:pointer">'
            + '<input type="checkbox" data-sc-pk="c" data-i="' + i + '"' + ((last === 'all' || (last === 'main' && (list[i].hero || _npcSeen++ < 3))) ? ' checked' : '') + ' style="width:20px;height:20px;flex:none">'
            + '<span>' + esc(list[i].name) + (list[i].hero ? '<span style="opacity:.6;font-size:12px">（主人公）</span>' : '') + '</span></label>';
    }
    overlay('<h3>登場人物の絵</h3><div>絵を作る人を選んでください。あとからキャラ一覧でも作れます。</div>'
          + '<div class="sc-acts" style="justify-content:flex-start;margin:10px 0 4px"><button class="sc-btn" data-sc-pk="all">全員</button><button class="sc-btn" data-sc-pk="none">なし</button>'
          + '<span data-sc-pk="n" style="align-self:center;opacity:.75;font-size:13px"></span></div>'
          + '<div style="max-height:40vh;overflow:auto;margin:4px 0 8px">' + rows + '</div>'
          + (artOn() ? ('<div style="margin:10px 0 4px">絵の雰囲気</div><div class="sc-acts" style="justify-content:flex-start;margin:0 0 8px" data-sc-pk="arts">'
              + ['beautiful', 'cool', 'dark'].map(function(k){ return '<button class="sc-btn" data-sc-pk="art" data-v="' + k + '">' + ART_LABEL[k] + '</button>'; }).join('') + '</div>'
              + '<div data-sc-pk="artnote" style="opacity:.75;font-size:12.5px;margin:0 0 8px"></div>') : '')
          + '<div style="opacity:.75;font-size:12.5px">外見の情報が足りない人は自動で補います。</div>'
          + '<div data-sc-pk="token" style="display:none;opacity:.75;font-size:12.5px"></div>'
          + '<div class="sc-acts"><button class="sc-btn" data-sc-pk="back">やめる</button>'
          + '<button class="sc-btn sc-primary" data-sc-pk="go">この内容で始める</button></div>',
      function(p){
        var boxes = p.querySelectorAll('input[data-sc-pk="c"]'), nEl = p.querySelector('[data-sc-pk="n"]');
        var art = null;
        if (artOn()){
          try { var _la = localStorage.getItem('v292DfixSTARTPICK1_art'); art = (_la === 'beautiful' || _la === 'cool' || _la === 'dark') ? _la : 'dark'; } catch(e){ art = 'dark'; }
          var abs = p.querySelectorAll('[data-sc-pk="art"]'), an = p.querySelector('[data-sc-pk="artnote"]');
          var paint = function(){ for (var q = 0; q < abs.length; q++){ var on = abs[q].getAttribute('data-v') === art; abs[q].className = 'sc-btn' + (on ? ' sc-primary' : ''); abs[q].setAttribute('aria-pressed', on ? 'true' : 'false'); } if (an) an.textContent = ART_NOTE[art] + '（物語の中の 🖌 であとから変えられます）'; };
          for (var q0 = 0; q0 < abs.length; q0++) abs[q0].addEventListener('click', function(ev){ art = ev.currentTarget.getAttribute('data-v'); paint(); }, false);
          paint();
        }
        function count(){ var n = 0; for (var k = 0; k < boxes.length; k++) if (boxes[k].checked) n++; if (nEl) nEl.textContent = n + ' / ' + boxes.length + ' 人'; return n; }
        function setAll(v){ for (var k = 0; k < boxes.length; k++) boxes[k].checked = v; count(); }
        for (var k = 0; k < boxes.length; k++) boxes[k].addEventListener('change', count, false);
        p.querySelector('[data-sc-pk="all"]').addEventListener('click', function(){ setAll(true); }, false);
        p.querySelector('[data-sc-pk="none"]').addEventListener('click', function(){ setAll(false); }, false);
        p.querySelector('[data-sc-pk="back"]').addEventListener('click', closeOverlay, false);
        p.querySelector('[data-sc-pk="go"]').addEventListener('click', function(){
          var sel = []; for (var k = 0; k < boxes.length; k++) if (boxes[k].checked) sel.push(list[+boxes[k].getAttribute('data-i')].name);
          try { localStorage.setItem('v292DfixSTARTPICK1_last', !sel.length ? 'none' : (sel.length === list.length ? 'all' : 'main')); } catch(e){}
          try { if (art) localStorage.setItem('v292DfixSTARTPICK1_art', art); } catch(e){}
          closeOverlay(); onGo({ names: sel, total: list.length, art: art });
        }, false);
        count();
      });
  }
  function askRemove(){
    if (!scDraftOk()) return scBlock();
    confirmBox('このシナリオを削除しますか？（このシナリオから始めた物語は残ります）', function(){ remove(); });
  }

  /* START STORY PATH（裁定 32 §9）: read → startability → f667 gate（home bridge）→ runtime → toInstantiationInput → instantiate → open */
  function start(opts){
    if (!scDraftOk()) return scBlock();
    opts = opts || {};
    if (off()) return fail('OFF');
    if (S.busy) return fail('BUSY');                      /* START_STORY_SINGLE_FLIGHT */
    var sa = startability();
    if (!sa.ok){ setError(sa.code, sa.detail); return sa; }
    /* ★★sp16 G3: 中身が 1 つも無いときだけ確認を 1 枚。ここは startability() の直後・
       S.busy を立てる前・home.newStoryRuntime() と fix819.instantiate の **前** なので、
       確認を出している間に Scenario も Story も 1 バイトも書かれない。
       「もどって書く」は overlay を閉じるだけ（書込 0 で編集画面に残る）。
       setError は呼ばない（これは失敗ではないので、赤いエラー面を出さない）。 */
    if (!opts.emptyOk){
      var _g3 = false, _w3 = sa.warnings || [];
      for (var _i3 = 0; _i3 < _w3.length; _i3++){ if (_w3[_i3] && _w3[_i3].code === 'SCENARIO_LOOKS_EMPTY') _g3 = true; }
      if (_g3){
        var _f3 = opts.force;
        emptyStartConfirm(function(){ start({ force: _f3, emptyOk: true }); });
        return { ok: false, code: 'SCENARIO_LOOKS_EMPTY_CONFIRM', pending: true };
      }
    }
    /* ★★S-4b（GPT #127-FT）: 始める直前に、このシナリオ 1 本だけクラウドと照合する。
         ・未解決の衝突 / 別の端末で削除 → 始めない（2 択・一覧へ）
         ・別の端末の新しい版を取り込んだ → 始めない（開き直して確かめてもらう）
         ・通信できない → この端末の版で始める（未同期をはっきり表示する）
       自動同期が OFF（kill / 未ログイン）で既知の衝突も無い時は、従来どおりその場で始める。 */
    var F0 = f872();
    if (!opts.syncChecked && F0 && typeof F0.preStart === 'function' && (f872Auto() || conflictOf966(S.scenarioId))){
      var sid0 = S.scenarioId, rev0 = S.draftRevision, force0 = opts.force;
      S.busy = 'startSync'; S.lastError = null; S.lastNote = 'クラウドの版と照合しています…'; refreshEdit();
      F0.preStart(sid0, function(pr){
        if (!scDraftOk()){ S.busy=null; return scBlock(); }
        S.busy = null;
        if (S.scenarioId !== sid0 || S.draftRevision !== rev0 || S.view !== 'SC_EDIT'){ S.lastNote = null; refreshEdit(); return; }
        if (pr && pr.block === 'CONFLICT'){ setError('SCENARIO_SYNC_CONFLICT_START'); try { f872ConflictDialog(pr.conflict || { id: sid0 }); } catch(e){} return; }
        if (pr && pr.block === 'DELETED'){ S.scenarioId = null; S.draft = null; S.dirty = false; S.savedSnapshot = null; openList(); note966(msg('SCENARIO_REMOTE_DELETED'), true); return; }
        if (pr && pr.block === 'UPDATED'){ openExisting(sid0); setNote('別の端末で更新された新しい版を取り込みました。内容を確かめてから、もう一度「▶ このシナリオで始める」を押してください。'); return; }
        S.lastNote = null; refreshEdit();
        var go = function(){ start({ force: force0, emptyOk: true, syncChecked: true }); };
        if (pr && pr.unsynced){ unsyncedStartNotice(sid0, pr.code, go); return; }
        go();
      });
      return { ok: true, pending: true, code: 'SYNC_CHECK' };
    }
    if (!opts.picked && !opts.pickWaited && pickPending() && pickNames().length){   /* ★STARTPICK1 r3: 答え待ち（最長 3 秒） */
      var _fw = opts.force, _t0w = Date.now();
      S.busy = 'pickWait'; S.lastNote = '準備しています…'; refreshEdit();
      (function _pw(){
        if (pickPending() && Date.now() - _t0w < 3000){ setTimeout(_pw, 200); return; }
        S.busy = null; S.lastNote = null; refreshEdit();
        start({ force: _fw, emptyOk: true, syncChecked: true, pickWaited: true });
      })();
      return { ok: false, code: 'ICON_PICK_WAIT', pending: true };
    }
    if (pickOn() && !opts.picked){   /* ★STARTPICK1: 始める直前に、絵を作る人を選ぶ（Story はまだ書かれていない） */
      var _pl = pickNames();
      if (_pl.length){
        var _fp = opts.force;
        pickSheet(_pl, function(sel){ start({ force: _fp, emptyOk: true, syncChecked: true, pickWaited: true, picked: sel }); });
        return { ok: false, code: 'ICON_PICK', pending: true };
      }
    }
    if(opts.syncChecked&&navigator.userActivation?.isActive===false){
      const sid=S.scenarioId,rev=S.draftRevision,at=Date.now()
      confirmBox('準備ができました。このシナリオで始めますか？',function(){
        if(!scDraftOk()||S.scenarioId!==sid||S.draftRevision!==rev||S.view!=='SC_EDIT'||document.hidden)return
        if(navigator.userActivation?.isActive)start(Date.now()-at<15000?opts:{})
      })
      return {ok:true,pending:true,code:'START_CONFIRM'}
    }
    var a2v = false;   /* ★A2SEND1 */
    /* ★A2DEFAULT1（2026-12-13・Owner「全部手直し版でいいよ」・GPT #FUN1-78 Q4）: Owner のアカウントでは、新しく始める物語を聞かずに手直し版（A2）で始める。
       既存の物語は変えない（scene.a2send は始めるときだけ入る）。kill localStorage v292DfixA2DEFAULT1Off='1' → 前の動き（毎回「文章の書き方」を聞く）。 */
    if (a2Ask() && a2DefaultOn()){ a2v = true; S.a2Pick = null; }
    else if (a2Ask()){
      var a2p = S.a2Pick;
      if (!a2p || a2p.sid !== S.scenarioId || Date.now() - a2p.t > 120000){
        var _oa = {}; for (var _ka in opts) _oa[_ka] = opts[_ka];
        a2Sheet(function(v){ S.a2Pick = { sid: S.scenarioId, v: !!v, t: Date.now() }; start(_oa); });
        return { ok: false, code: 'A2_PICK', pending: true };
      }
      a2v = !!a2p.v; S.a2Pick = null;
    }
    var home = HOME();
    S.busy = 'start'; refreshEdit();
    if (!opts.force){
      var needs = false;
      try { needs = home.needsStoryGate() === true; } catch(e){ needs = true; }
      if (needs){
        S.busy = null; refreshEdit();
        if (typeof home.showStoryGate === 'function'){
          home.showStoryGate({ retryHint: '▶ このシナリオで始める', onForce: function(){ start({ force: true }); } });
        } else setError('GATE_REQUIRED');
        return fail('GATE_REQUIRED');
      }
    }
    var runtime = null;
    try { runtime = home.newStoryRuntime(); } catch(e){ runtime = null; }
    try { if (a2v){ runtime = runtime && typeof runtime === 'object' ? runtime : {}; runtime.a2send = 1; } } catch(eA2){}   /* ★A2SEND1 */
    try { if (opts.picked && opts.picked.art && artOn()){ runtime = runtime && typeof runtime === 'object' ? runtime : {}; runtime.artPreset = opts.picked.art; } } catch(eArt){}   /* ★STARTPICK1 ART */
    /* ★fix871: origin は startability() が fix820 から受け取ったものをそのまま渡す。 */
    if (!scDraftOk()){ S.busy=null; return scBlock(); }
    var res = INST().instantiate({ stage: home.stageNew, scenario: sa.input, runtime: runtime, initialTitle: sa.initialTitle,
                                   origin: (sa.provenance || null) });
    if (!res || !res.ok){
      S.busy = null;
      if (res && res.hard) S.hardStop = true;
      setError(res && res.code, res && res.detail);
      return res || fail('INSTANTIATE_FAILED');
    }
    try { if (opts.picked && res.id) sessionStorage.setItem('v292DfixSTARTPICK1:' + res.id, JSON.stringify({ t: Date.now(), n: opts.picked.names || [], total: opts.picked.total || 0 })); } catch(ePk){}   /* ★STARTPICK1 */
    S.starts++; S.navigated = true;                        /* busy は解除しない（ページを離れる。戻ってきたら reload） */
    try { console.log(TAG, 'STORY_STARTED_FROM_SCENARIO', res.id); } catch(e){}
    try { home.openInstantiatedStory(res.id); } catch(e){ try { console.error(TAG, 'navigation failed (Story は作成済み)', res.id, e && e.message); } catch(_){} }
    return { ok: true, id: res.id, title: res.title };
  }

  /* ---------- wiring ---------- */
  function onRootClick(e){
    var t = e.target;
    var act = t.closest && t.closest('[data-sc-act]'); if (act){ dispatch(act.getAttribute('data-sc-act')); return; }
    var enr = t.closest && t.closest('[data-sc-enrich]'); if (enr){ e.preventDefault(); enrichRun(enr.getAttribute('data-sc-enrich')); return; }
    var del = t.closest && t.closest('[data-sc-npcdel]'); if (del){ e.preventDefault(); npcDel(+del.getAttribute('data-sc-npcdel')); return; }
    var open = t.closest && t.closest('[data-sc-open]'); if (open){ openExisting(open.getAttribute('data-sc-open')); return; }
  }
  function dispatch(act){
    if (act==='scCheck') return scRefresh();
    if (!scScope() || (S.view==='SC_EDIT' && !scDraftOk())) return scBlock();
    switch (act){
      case 'toStories': if (S.view === 'SC_EDIT' && S.dirty){ confirmBox('未保存の変更があります。破棄して物語一覧へ戻りますか？', function(){ S.dirty = false; toStories(); }); } else toStories(); return;
      case 'new': openNew(); return;
      case 'back': leaveEdit(); return;
      case 'npcAdd': npcAdd(); return;
      case 'expand': expand('EXPAND_EXISTING'); return;
      case 'omakase': expand('OMAKASE_CREATE'); return;
      case 'save': save(); return;
      case 'start': start(); return;
      case 'delete': askRemove(); return;
      case 'cloudSync': ask966(); return;   /* ★fix966 */
      case 'openCopy': { var cpx = S.scenarioId ? verifiedCopy966(S.scenarioId) : null; if (!cpx) { refreshEdit(); return; }   /* ★S4B-UI: 照合がそろわなければ何もしない */
                         if (S.dirty){ confirmBox('未保存の変更があります。破棄して共有したコピーを開きますか？', function(){ S.dirty = false; openExisting(cpx); }); } else openExisting(cpx); return; }
    }
  }

  /* ★fix966（SCN-001・2026-10-15・GPT #127-C 条件付き）シナリオを端末間で共有する入口（利用者が選んだ時だけ）。
     実測: PC の「常世百鬼夜行」（sc-muz9y9bu-lt）はこの PC の localStorage にだけあり、iPhone からは見えない。
     クラウド同期の部品（fix872・Worker の scenario 表）は本番にあるが、既定 OFF で呼び手も 0 だった。
     新しい同期の仕組みは作らず、既存の fix872 を次の条件でだけ動かす:
       ・保存先＝いまログインしているアカウント（/api/auth/me の accountId）を画面に出す
       ・クラウドへ送るシナリオは、利用者が一覧から 1 件ずつ選んだものだけ（既定は未選択）。
         他の端末で作られてクラウドから届いたシナリオ（そのアカウントのもの）は取り込む
       ・同意は「アカウントごと」に記録する（v292Dfix966Consent = {acct, ids}）。別アカウントに切り替わったら
         以前の同意は使わず、何も送らない（もう一度選び直す）
       ・以後の自動同期（一覧を開いた時 1 回）も、同じアカウントで選んだシナリオだけを送る
       ・送受信・競合の規則は fix872 のまま（上書きしない・混ぜない・ダウングレードしない・競合は 2 択）
     止め方: v292Dfix872Off='1'（同期そのもの）／ v292Dfix966Off='1'（このボタンと自動 1 回だけ） */
  var S966 = { running: false, note: '', err: false, auto: false, prepNote: '' };
  var CONSENT966 = 'v292Dfix966Consent';
  function off966(){ try { return localStorage.getItem('v292Dfix966Off') === '1'; } catch(e){ return true; } }
  function f872(){ try { return window.__v292Dfix872 || null; } catch(e){ return null; } }
  function sync966Available(){
    if (off966()) return false;
    var F = f872(); if (!F || typeof F.syncOnce !== 'function') return false;
    try { if (localStorage.getItem('v292Dfix872Off') === '1') return false; } catch(e){ return false; }
    return true;
  }
  function on966(){ try { return localStorage.getItem('v292Dfix872On') === '1'; } catch(e){ return false; } }
  /* ★★S-4b: ログイン中（owner / beta）の自動同期が有効か（fix872 が判断する。kill・AutoOff・未ログインなら false） */
  function f872Auto(){ var F = f872(); try { return !!(F && typeof F.autoActive === 'function' && F.autoActive()); } catch(e){ return false; } }
  /* ★★#127-FV: 持ち主の記録が無い「この端末だけ」の古いシナリオ。☁ で一度共有すると、作成時に今のアカウントが持ち主として
       記録された写しができ、以後はその写しが新しいシナリオと同じく自動で同期される（fix966r3b の写し方式のまま）。
       pending = まだ共有していない古い物 / copied = 共有用の写しがもうある古い物（元はそのまま・同期されるのは写し） */
  function acctNow966(){ try { var F = window.__v292Dfix893; var m = F && F.serverMe && F.serverMe(); return (m && m.accountId) ? String(m.accountId) : ''; } catch(e){ return ''; } }
  function legacyInfo966(rows){
    var out = { pending: {}, copied: {}, n: 0 };
    try {
      if (!f872Auto() || !sync966Available()) return out;
      var G = window.__v292Diso2, F = f872(); if (!G || typeof G.stampOf !== 'function') return out;
      var acct = acctNow966(), cm = copyMap966(), mine = (acct && cm[acct] && typeof cm[acct] === 'object') ? cm[acct] : {};
      var live = {}; (rows || []).forEach(function(m){ live[m.scenarioId] = 1; });
      (rows || []).forEach(function(m){
        var id = m.scenarioId, s = null; try { s = G.stampOf(id, 'c'); } catch(e){ s = null; }
        if (s) return;                                          /* 持ち主の記録あり（このアカウント＝自動／別のアカウント＝出さない） */
        if (F && F.canAutoSend && F.canAutoSend(id)) return;
        if (mine[id] && live[mine[id]]){ out.copied[id] = mine[id]; return; }
        out.pending[id] = 1; out.n++;
      });
    } catch(e){}
    return out;
  }
  /* ★S4B-UI（GPT #127-GH 2・kill v292DfixS4bUiOff='1' → BUNDLE33 の表示）: 表示と案内だけ。データ（元・写し・対応表・クラウド・持ち主の記録）は書かない。
       verifiedCopy966(元の ID) は、次が全部そろった時だけ写しの ID を返す（どれか 1 つでも欠ければ null＝案内もボタンも出さない）:
         ① ログイン中の自動同期が有効 ② いまのアカウントが server の答え・端末の印・iso2 でそろっている（fix872 accountOk）
         ③ fix966r3b の対応表 v292Dfix966CopyOf[いまのアカウント][元の ID] に写しの ID がある（★ID だけで引く。題名では探さない）
         ④ 元と写しがどちらもこの端末に live である ⑤ 元に持ち主の記録が無い ⑥ 写しはいまのアカウントが作成者・最後に書いた人として記録されている（fix872 stampOk） */
  function lcOff966(){ try { return localStorage.getItem('v292DfixS4bUiOff') === '1'; } catch(e){ return true; } }
  function verifiedCopy966(orig){
    try {
      if (lcOff966() || !orig || !f872Auto() || !sync966Available()) return null;
      var F = f872(), G = window.__v292Diso2, st = ST();
      if (!F || typeof F.accountOk !== 'function' || typeof F.canAutoSend !== 'function' || !G || typeof G.stampOf !== 'function' || !st) return null;
      var acct = acctNow966(); if (!acct || !F.accountOk(acct)) return null;
      var cm = copyMap966(), mine = (cm[acct] && typeof cm[acct] === 'object') ? cm[acct] : null;
      var cid = mine ? mine[String(orig)] : null;
      if (typeof cid !== 'string' || !cid || cid === String(orig)) return null;
      var r = scList(st); if (!r || !r.ok) return null;
      var hasO = false, hasC = false;
      r.scenarios.forEach(function(m){ if (m.scenarioId === String(orig)) hasO = true; if (m.scenarioId === cid) hasC = true; });
      if (!hasO || !hasC) return null;
      if (G.stampOf(String(orig), 'c')) return null;
      if (!F.canAutoSend(cid)) return null;
      return cid;
    } catch(e){ return null; }
  }
  function verifiedOrigOf966(cid){
    try {
      if (lcOff966() || !cid) return null;
      var acct = acctNow966(); var cm = copyMap966(), mine = (acct && cm[acct] && typeof cm[acct] === 'object') ? cm[acct] : null;
      if (!mine) return null;
      for (var o in mine){ if (Object.prototype.hasOwnProperty.call(mine, o) && mine[o] === String(cid) && verifiedCopy966(o) === String(cid)) return o; }
      return null;
    } catch(e){ return null; }
  }
  /* 元を保存した時の文言用: 持ち主の記録が無い旧シナリオ（自動同期の対象外）か・この端末の対応表に写しがあるか（ボタンは出さないので照合は ID の有無だけ） */
  function legacyKind966(id){
    try {
      if (lcOff966() || !id || !f872Auto()) return null;
      var G = window.__v292Diso2, F = f872(); if (!G || typeof G.stampOf !== 'function') return null;
      if (G.stampOf(String(id), 'c')) return null;
      if (F && typeof F.canAutoSend === 'function' && F.canAutoSend(id)) return null;
      var acct = acctNow966(), cm = copyMap966(); var mine = (acct && cm[acct] && typeof cm[acct] === 'object') ? cm[acct] : {};
      return (typeof mine[String(id)] === 'string' && mine[String(id)]) ? 'copied' : 'pending';
    } catch(e){ return null; }
  }
  /* ★SC-DATE（GPT #127-GH 4・kill v292DfixScDateOff='1' → BUNDLE33 の表示）: 作成（作った端末の記録だけ・不明は —）／クラウド登録日（別記録）／更新 */
  function dateLine966(m){
    var off = false; try { off = localStorage.getItem('v292DfixScDateOff') === '1'; } catch(e){}
    if (off) return '作成 ' + esc(fmt(m.createdAt)) + (m.updatedAt ? ' ／ 更新 ' + esc(fmt(m.updatedAt)) : '');
    var reg = null; try { var st = ST(); reg = (st && typeof st.cloudRegisteredAt === 'function') ? st.cloudRegisteredAt(m.scenarioId) : null; } catch(e){ reg = null; }
    return '<span data-sc-created>作成 ' + esc(m.createdAt ? fmt(m.createdAt) : '—') + '</span>' +
           (reg ? ' ／ <span data-sc-cloudreg>クラウド登録日 ' + esc(fmt(reg)) + '</span>' : '') +
           (m.updatedAt ? ' ／ <span data-sc-updated>更新 ' + esc(fmt(m.updatedAt)) + '</span>' : '');
  }
  function conflictOf966(id){ var F = f872(); try { return (id && F && typeof F.conflictOf === 'function') ? F.conflictOf(id) : null; } catch(e){ return null; } }
  /* 保存・削除の直後（local は確定済み）に 1 回だけ同期する。衝突はその場で 2 択（この ID を今さわっているため） */
  function afterWriteSync(reason, id){
    if (!f872Auto()) return;
    var F = f872();
    try {
      F.requestSync(reason, id ? { interactiveId: id } : {}, function(rep){
        if (!rep || rep.skipped) return;
        var failed = !!((rep.ok === false && rep.code) || (rep.errors && rep.errors.length));
        if (S.view === 'SC_EDIT' && id && S.scenarioId === id && !S.dirty && !S.lastError){
          var mine = (rep.pushedIds || []).indexOf(id) >= 0;
          if (mine) S.lastNote = (S.lastNote ? S.lastNote + ' ' : '') + 'クラウドにも保存しました（同じアカウントの他の端末でも使えます）。';
          else if (failed) S.lastNote = (S.lastNote ? S.lastNote + ' ' : '') + 'クラウドへの同期はまだです（この端末には保存済みです。次にホームを開いた時にもう一度送ります）。';
          refreshEdit();
        }
        if (S.view === 'SC_LIST') renderList();
      });
    } catch(e){}
  }
  function autoStatusHtml(){
    if (!f872Auto()) return '';
    var F = f872(), a = null; try { a = F.autoState(); } catch(e){ a = null; }
    if (!a) return '';
    var t = '', bad = false, nc = 0;
    if (a.running || a.queued) t = 'クラウドと同期しています…';
    else if (a.lastDoneAt && a.lastOk === false){ t = 'クラウドと同期できませんでした。この端末のシナリオはそのままです（次にホームを開いた時・保存した時にもう一度行います）。'; bad = true; }
    else if (a.lastDoneAt) t = 'このアカウントで作ったシナリオは、同じアカウントの端末どうしで自動で同期されます。';
    try { nc = F.conflicts().length; } catch(e){ nc = 0; }
    if (nc){ t += (t ? ' ' : '') + nc + ' 件は別の端末の変更と食い違っているため、確認が必要です（開くと選べます）。'; bad = true; }
    return t ? '<div class="sc-msg ' + (bad ? 'sc-err' : 'sc-note') + '" data-sc-autosync>' + esc(t) + '</div>' : '';
  }
  function onAutoSync(){
    try { if (S.view === 'SC_LIST') renderList(); } catch(e){}
    try { if (window.__v292Dfix870 && typeof window.__v292Dfix870.apply === 'function') window.__v292Dfix870.apply(); } catch(e){}
  }
  /* 通信できずに照合できなかった時: この端末の版で始めることをはっきり出してから始める（4 秒後に自動で続行・押せばすぐ） */
  function unsyncedStartNotice(id, code, go){
    var done = false, t = null;
    try { sessionStorage.setItem('v292DfixS4bUnsyncedStart', JSON.stringify({ id: String(id || ''), code: String(code || ''), at: Date.now() })); } catch(e){}
    var run = function(){ if (done) return; done = true;
      if (!scDraftOk()){ S.busy=null; return cb(scBlock()); } if (t) clearTimeout(t); closeOverlay(); go(); };
    overlay('<h3>クラウドと照合できませんでした</h3>' +
      '<div>通信できなかったため、<b>この端末に保存されているシナリオの版</b>で物語を始めます。' +
      'このシナリオのクラウドへの同期はまだ終わっていません（次にホームを開いた時にもう一度行います）。</div>' +
      '<div class="sc-acts"><button class="sc-btn sc-primary" data-sc-u="go">この端末の版で始める</button></div>',
      function(p){ p.setAttribute('data-sc-unsynced', '1'); p.querySelector('[data-sc-u="go"]').addEventListener('click', run, false); });
    t = setTimeout(run, 4000);
  }
  function sync966(cb, o){
    var F = f872();
    if (f872Auto() && typeof F.requestSync === 'function'){ F.requestSync('manual', { extraAllow: o && o.pushAllow }, cb); return; }
    F.syncOnce(cb, o);
  }
  function consent966(){ try { var c = JSON.parse(localStorage.getItem(CONSENT966) || 'null'); return (c && typeof c.acct === 'string' && c.acct && Array.isArray(c.ids)) ? c : null; } catch(e){ return null; } }
  function saveConsent966(c){ try { localStorage.setItem(CONSENT966, JSON.stringify(c)); return true; } catch(e){ return false; } }
  function me966(cb){
    try {
      fetch('/api/auth/me', { method: 'GET', credentials: 'same-origin', cache: 'no-store', headers: { 'x-chronicle-csrf': '1' } })
        .then(function(r){ return r.ok ? r.json() : null; }, function(){ return null; })
        .then(function(j){ cb((j && j.ok === true && typeof j.accountId === 'string' && j.accountId) ? j.accountId : null); }, function(){ cb(null); });
    } catch(e){ cb(null); }
  }
  function acctLabel966(a){ a = String(a || ''); return a ? ('ID 末尾 ' + a.slice(-6)) : '不明'; }
  function note966(t, err){ S966.note = t || ''; S966.err = !!err; if (S.view === 'SC_LIST') renderList(); }
  function run966(acct, quiet){
    if (!scAccount(acct)) return;
    var F = f872(); if (!F) return;
    if (S966.running) return;
    var c = consent966();
    if (!c || c.acct !== acct){ if (!quiet) note966('このアカウントではまだ同期の対象を選んでいません。「☁ 端末間で同期」から選んでください。', true); return; }
    var allowed = {}; c.ids.forEach(function(id){ allowed[String(id)] = 1; });
    S966.running = true; if (!quiet) note966('同期しています…');
    sync966(function(rep){
      S966.running = false;
      if (!scAccount(acct)) return;
      if (!rep || (rep.ok === false && rep.code)){
        var code = rep && rep.code;
        var m = (code === 'NOT_LOGGED_IN') ? 'Google ログインが必要です。ホームでログインしてから、もう一度押してください。'
              : (code === 'WORKER_TOO_OLD') ? 'サーバー側がまだ対応していません。'
              : (code === 'BUSY') ? '同期中です。少し待ってから押してください。'
              : '同期できませんでした（' + (code || '不明') + '）。この端末のシナリオはそのままです。';
        note966(m, true); return;
      }
      /* クラウドから届いたシナリオはこのアカウントのもの＝以後この端末から変更を送ってよい対象に加える */
      try {
        var c2 = consent966();
        if (c2 && c2.acct === acct && rep.plan){
          rep.plan.forEach(function(a){ if (a && a.action === 'PULL' && c2.ids.indexOf(a.id) < 0) c2.ids.push(a.id); });
          saveConsent966(c2);
        }
      } catch(e){}
      var parts = [];
      if (rep.pushed) parts.push('この端末から ' + rep.pushed + ' 件を保存');
      if (rep.pulled) parts.push('他の端末から ' + rep.pulled + ' 件を取り込み');
      if (rep.conflicts && rep.conflicts.length) parts.push(rep.conflicts.length + ' 件は両方で変更があったため確認待ち');
      if (rep.errors && rep.errors.length) parts.push(rep.errors.length + ' 件は失敗（元のまま）');
      var pn = S966.prepNote || ''; S966.prepNote = '';
      note966('同期しました' + (parts.length ? '：' + parts.join('、') : '（変更なし）') + '。' + (pn ? ' ' + pn : ''), !!(rep.errors && rep.errors.length));
    }, { pushAllow: function(id){ return scAccount(acct) && scOwn(scScope(),id) && !!allowed[String(id)]; } });
  }
  function ask966(){
    if (!sync966Available()) return;
    me966(function(acct){
      if (!acct){ note966('ログインしているアカウントを確認できませんでした。ホームで Google ログインしてから、もう一度押してください。', true); return; }
      if (!scAccount(acct)) return scBlock();
      var st = ST(); var r = st ? scList(st) : null;
      var rows = (r && r.ok) ? r.scenarios : [];
      var auto = f872Auto(), F2 = f872();
      /* ★S-4b: 自動で同期されるシナリオ（このアカウントが作った物）は選ばせない。持ち主の記録が無い古い物だけを出す */
      if (auto){ var LG2 = legacyInfo966(rows); rows = rows.filter(function(m){ return !!LG2.pending[m.scenarioId]; }); }   /* ★#127-FV */
      var c = consent966(); var prev = {};
      if (c && c.acct === acct) c.ids.forEach(function(id){ prev[String(id)] = 1; });
      var list = rows.length ? rows.map(function(m){
        return '<label class="sc-g" style="display:block;margin:6px 0"><input type="checkbox" data-sc966="' + esc(m.scenarioId) + '"' + (prev[m.scenarioId] ? ' checked' : '') + '> ' + esc(m.title || '(無題)') + '</label>';
      }).join('') : (auto ? '<div>選んで共有する必要がある古いシナリオはありません。「選んだシナリオで同期する」を押すと、いますぐ同期します。</div>'
                          : '<div>この端末にシナリオはありません（他の端末のシナリオの取り込みだけ行います）。</div>');
      overlay('<h3>シナリオを端末間で同期</h3>' +
        '<div>保存先：いまログインしているアカウント（' + esc(acctLabel966(acct)) + '）</div>' +
        (auto ? '<div style="margin-top:8px">このアカウントで作ったシナリオは自動で同期されます。持ち主を確認できない古いシナリオは端末に残り、ここには表示されません。</div>' : '') +
        '<div style="margin-top:8px"' + (auto ? ' hidden' : '') + '>クラウドに保存して他の端末でも使うシナリオを選んでください（選んだものだけ送ります）。この端末のシナリオは消えません。他の端末から届くシナリオはこの一覧に追加されます。同じシナリオを両方で別々に変更していた場合は、自動で上書きせず、どちらを使うか確認します。</div>' +
        '<div style="margin-top:8px" data-sc966-list>' + list + '</div>' +
        '<div class="sc-acts"><button class="sc-btn" data-sc-c="no">やめる</button><button class="sc-btn sc-primary" data-sc-c="yes">選んだシナリオで同期する</button></div>',
        function(p){
          p.querySelector('[data-sc-c="no"]').addEventListener('click', closeOverlay, false);
          p.querySelector('[data-sc-c="yes"]').addEventListener('click', function(){
            if (!p.isConnected) return;
            if (!scAccount(acct)) return scBlock();
            var ids = [];
            var cbs = p.querySelectorAll('[data-sc966]');
            for (var i = 0; i < cbs.length; i++){ if (cbs[i].checked) ids.push(cbs[i].getAttribute('data-sc966')); }
            closeOverlay();
            if (!auto){ try { localStorage.setItem('v292Dfix872On', '1'); } catch(e){ note966('この端末の設定を保存できませんでした。', true); return; } }   /* ★S-4b: 自動同期中は手動の旗を立てない */
            /* ★#127-FV: 登録の時に今のアカウントをもう一度確かめる（/auth/me の答え・この画面の server の答え・端末の印・iso2 が同じ）。違えば写しも送信も 0 */
            if (auto){ var F3 = f872(); if (!F3 || typeof F3.accountOk !== 'function' || !F3.accountOk(acct)){ note966('ログインしているアカウントを確かめられなかったため、共有しませんでした（シナリオはそのままです）。ページを読み込み直してから、もう一度押してください。', true); return; } }
            /* ★fix966r3（GPT #127-E）: 送信前の関所（iso2）で帰属を確かめる。持ち主の記録が無い古いシナリオは、
               元を変えずに「このアカウント用の写し」を作って共有する（作成時に iso2 がこのアカウントを作成者として記録する）。
               別アカウントの記録があるものは共有しない。元のシナリオ・既存の記録は 1 バイトも変えない。 */
            var res = prep966(ids, rows, acct);
            if (!saveConsent966({ acct: acct, ids: res.ids, at: Date.now() })){ note966('この端末の設定を保存できませんでした。', true); return; }
            S966.prepNote = res.note;
            run966(acct, false);
          }, false);
        });
    });
  }
  function iso2Why966(id){
    try { var G = window.__v292Diso2; if (!G || typeof G.check !== 'function') return null;
          return G.check({ op: 'putscenario', id: String(id), record: {} }, 'fix966') || null; } catch(e){ return 'ISO2_ERROR'; }
  }
  function copy966(id, title){
    if (!scOwn(scScope(),id)) return null;
    try {
      var st = ST(), F = f872(); if (!st || !F || typeof st.f872RawBody !== 'function' || typeof F.inputFromBody !== 'function') return { ok: false, code: 'NO_API' };
      var b = st.f872RawBody(id); if (!b || !b.ok) return { ok: false, code: (b && b.code) || 'READ_FAILED' };
      var c = st.create(F.inputFromBody(title, b.body));
      return (c && c.ok) ? { ok: true, id: c.scenarioId } : { ok: false, code: (c && c.code) || 'CREATE_FAILED' };
    } catch(e){ return { ok: false, code: 'EXCEPTION' }; }
  }
  /* ★fix966r3b（GPT #127-F）: 写しは「元の ID × アカウント」ごとに 1 本だけ。対応表を先に保存し、
     通信失敗→再試行→再読込→再同期でも同じ写しを使い回す（写しが消えていた時だけ作り直す）。 */
  var COPYMAP966 = 'v292Dfix966CopyOf';
  function copyMap966(){ try { var o = JSON.parse(localStorage.getItem(COPYMAP966) || 'null'); return (o && typeof o === 'object') ? o : {}; } catch(e){ return {}; } }
  function saveCopyMap966(o){ try { localStorage.setItem(COPYMAP966, JSON.stringify(o)); return true; } catch(e){ return false; } }
  function prep966(ids, rows, acct){
    if (!scAccount(acct)) return {ids:[],note:''};
    ids=ids.filter(function(id){return scOwn(scScope(),id);});
    var out = [], copied = [], refused = [], reused = [];
    var exists = {}; (rows || []).forEach(function(m){ exists[m.scenarioId] = 1; });
    var cm = copyMap966(), mine = (acct && cm[acct] && typeof cm[acct] === 'object') ? cm[acct] : {};
    var titleOf = {}; (rows || []).forEach(function(m){ titleOf[m.scenarioId] = m.title || ''; });
    ids.forEach(function(id){
      var why = iso2Why966(id);
      if (!why){ out.push(id); return; }
      if (/UNATTRIBUTED$/.test(String(why))){
        if (!acct){ refused.push(titleOf[id] || id); return; }
        var prevCopy = mine[id];
        if (prevCopy && exists[prevCopy]){ if (out.indexOf(prevCopy) < 0) out.push(prevCopy); reused.push(titleOf[id] || id); return; }
        var c = copy966(id, titleOf[id]);
        if (c.ok){
          mine[id] = c.id; cm[acct] = mine;
          if (!saveCopyMap966(cm)){ refused.push(titleOf[id] || id); return; }   /* 対応表を保存できない時は共有しない（次回の重複を防ぐ） */
          out.push(c.id); copied.push(titleOf[id] || id); return;
        }
      }
      refused.push(titleOf[id] || id);
    });
    var note = '';
    if (copied.length) note += '持ち主の記録が無い古いシナリオ（' + copied.join('・') + '）は、元をそのまま残し、選択したシナリオのコピーを現在のアカウントへ保存して共有しました。' + (f872Auto() ? '以後はこのコピーが自動で同期されます（編集はコピーの方で）。' : '');
    if (reused.length) note += (note ? ' ' : '') + '前に作ったコピー（' + reused.join('・') + '）を使いました（新しいコピーは作っていません）。';
    if (refused.length) note += (note ? ' ' : '') + '共有できなかったシナリオ: ' + refused.join('・') + '（別のアカウントの記録があるか、確認できませんでした）。';
    return { ids: out, note: note };
  }
  /* シナリオ一覧を開いた時、同じアカウントで同意済みなら 1 ページ 1 回だけ同期（選んだシナリオだけ送る） */
  function auto966(){
    try {
      /* ★S-4b: 自動同期中は一覧を開いた時も 1 回（直近に成功していれば省く）。同意の有無は問わない（送るのは持ち主＝いまのアカウントの物だけ） */
      if (f872Auto()){ if (sync966Available()) f872().requestSync('list', { minGapMs: 20000 }, function(){ if (S.view === 'SC_LIST') renderList(); }); return; }
      if (S966.auto || !sync966Available() || !on966()) return;
      var c = consent966(); if (!c) return;
      S966.auto = true;
      me966(function(acct){ if (acct && acct === c.acct) run966(acct, false); });
    } catch(e){}
  }
  function onRootInput(e){
    if (!scDraftOk()) return scBlock();
    var t = e.target; var path = t && t.getAttribute && t.getAttribute('data-sc-field');
    if (!path) return;
    setPath(path, t.value); bump();
    if (/^cast\.npcs\.\d+\.name$/.test(path)){ var sum = t.closest('details.sc-npc'); if (sum){ var sp = sum.querySelector('summary span'); var i = +path.split('.')[2]; if (sp) sp.textContent = 'NPC ' + (i + 1) + (trim(t.value) ? '：' + t.value : '（名前なし）'); } }
    refreshEdit();
  }
  /* 性別ラジオ（change でも input でも同じ経路。値は 女性 / 男性 / ''） */
  function onRootGender(e){
    if (!scDraftOk()) return scBlock();
    var t = e.target; var path = t && t.getAttribute && t.getAttribute('data-sc-gender');
    if (!path || !t.checked) return;
    var v = str(t.value);
    if (v && GENDER_VALUES.indexOf(v) < 0) return;          /* 値域外は書かない（fail-closed） */
    if (getPath(path) === v) return;
    setPath(path, v); bump(); refreshEdit();
  }
  function wire(){
    if (S.wired) return;
    if (!document.body) return;
    root = el('scView'); btn = el('scBtn'); detailEl = el('detail');
    var mids = Array.prototype.slice.call(document.querySelectorAll('section.mid')).filter(function(s){ return s.id !== 'scView'; });
    listSec = mids[0] || null;
    if (!root || !btn){ try { console.log(TAG, 'loaded (host DOM not present; inactive)'); } catch(e){} return; }
    ['storage','chr:account-me','pageshow','focus'].forEach(function(ev){ window.addEventListener(ev,scRefresh,false); });
    injectStyle();
    root.addEventListener('click', onRootClick, false);
    root.addEventListener('input', onRootInput, false);
    root.addEventListener('change', onRootGender, false);
    btn.addEventListener('click', function(){ if (S.view === 'LIST') openList(); else toStories(); }, false);
    try { window.addEventListener('chr:scenario-sync', onAutoSync, false); } catch(e){}   /* ★S-4b: 取り込み後に一覧と HOME の入口を描き直す */
    S.wired = true;
    try { console.log(TAG, 'loaded (wired to #scBtn/#scView; entry ' + (btn.hidden ? 'hidden=dormant' : 'visible') + ')'); } catch(e){}
  }

  window.__v292Dfix825 = {
    version: VERSION,
    visibleCount: function(rows){ return scRows(rows).length; },
    state: function(){
      return { off: off(), wired: S.wired, view: S.view, scenarioId: scDraftOk() ? S.scenarioId : null, dirty: S.dirty, draftRevision: S.draftRevision,
               busy: S.busy, hardStop: S.hardStop, hasCandidate: !!S.candidate, starts: S.starts, navigated: S.navigated,
               lastErrorCode: S.lastErrorCode, showCodes: f867ShowCodes(),   /* ★fix867 診断口 */
               enrich: { has: !!(S.enrichCandidates && S.enrichCandidates.length), chars: (S.enrichCandidates || []).length,
                         revision: S.enrichRevision, calls: S.enrichCalls, offers: S.offers, offerCount: enrichOfferCount() },
               deps: { fix819: !!INST(), fix820: !!ST(), fix823: !!SEED(), fix829: !!ENR(), fix247: !!(window.__v292Dfix247 && typeof window.__v292Dfix247 === 'object'), homeBridge: homeReady() },
               entryHidden: btn ? !!btn.hidden : null, uiWired: true };
    },
    startability: startability,
    /* fixture / 診断用: DOM を通さず同じ core を呼ぶ（Owner UI と同一経路） */
    api: { openList: openList, openNew: openNew, openExisting: openExisting, edit: edit, npcAdd: npcAdd, npcDel: npcDel,
           save: save, expand: expand, acceptCandidate: acceptCandidate, discardCandidate: discardCandidate,
           remove: remove, start: start, toStories: toStories, draft: function(){ return scDraftOk() && S.draft ? clone(S.draft) : null; },
           /* ★fix872（sp8）: 衝突ダイアログ。fix825 の既存経路からは呼ばれない。 */
           f872Conflict: f872ConflictDialog,
           /* ★fix966r3 検証口（選択済み ID の帰属確認と写しの作成。UI の「選んだシナリオで同期する」と同じ処理） */
           f966Prep: function(ids, acct){ var st = ST(); var r = st ? scList(st) : null; return prep966(ids || [], (r && r.ok) ? r.scenarios : [], acct); },
           /* SEED_TEXT_ENRICHMENT_V1 */
           enrich: enrichRun, acceptEnrich: acceptEnrich, discardEnrich: discardEnrich,
           enrichTargets: enrichTargets, enrichOfferCount: enrichOfferCount, maybeOfferEnrich: maybeOfferEnrich,
           enrichCandidates: function(){ return scDraftOk() && S.enrichCandidates ? clone(S.enrichCandidates) : null; },
           enrichReport: function(){ return scDraftOk() && S.enrichReport ? clone(S.enrichReport) : null; },
           setDraft: function(d){ if (!scDraftOk()) return scBlock(); S.draft = toDraft(d, (S.draft && S.draft.title) || DEFAULT_TITLE); bump(); if (S.view === 'SC_EDIT') renderEdit(); return { ok: true }; } }
  };

  if (off()){ try { console.log(TAG, 'OFF (v292Dfix825Off=1)'); } catch(e){} return; }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire, false); else wire();
})();
