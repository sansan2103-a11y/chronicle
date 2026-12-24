// =====================================================================
// Chronicle TRPG - v292Dfix199b: AIアイコンを課金版APIで生成（seed固定・キャラ単位統一）
// ★fix400(2026-07-07): applyOneにサーバーURL優先を追加(window.__v292Dfix400連携)。iOS IDB回避の根本対策。OFF/ns未取得なら従来通り。
// ★fix403(2026-07-10): ↻再生成の根治。①このセッションで作った新画像(cache=data:)はサーバーURLより優先表示
//   (fix400のサーバー優先が新画像を隠す分断の解消。サーバー側はfix402が自動アップ→次回ロードから配信で一致)
//   ②明示的な↻はレシピの見た目文+【新しいseed】で本当に作り直す(自動経路は従来どおり同seed=誤再生成保護は維持)
//   ③作り直し成功時はレシピ(v292avrec_)のseedも更新(復元/画風切替で旧絵に戻らないように)。OFF=v292Dfix403Off='1'。
// ★fix411(2026-07-10深夜): サーバー未反映のローカル新画像(fix402のpending台帳あり)はサーバーURLより
//   優先表示=「再生成→リロードで旧画像に戻る」の根治(putimg失敗/取りこぼし中でも新画像を見せ続ける)。
// ★fix412(2026-07-10深夜): 明示↻のプロンプトを「現在のキャラ設定(cast desc/ロスターappr)+世界観(tone/lore)」
//   から組み直す(固定レシピ文の使い回しをやめる)。画風PREFIXはfix338がfetch層で自動付与。
//   OFF=v292Dfix412Off='1'(従来=レシピ文+新seed)。
// ★fix424(2026-07-12): 会話ログとキャラ一覧でアイコンが別になる根治。keyFor()の手前で呼称→正名の
//   名寄せ(cast登録名へ末尾/先頭一致・一意なときだけ振替)。alt="澪"とcast"白石澪"が同一キーになる。
//   OFF=v292Dfix424Off='1'。
// ★fix403b(2026-07-10): キャラ一覧の↻根治。regenForでレシピ(v292avrec_)があれば carrier(legacy URL)を
//   待たずに直接生成キューへ積む(従来はモーダルのimgにcarrierが無くjobInfo.promptが埋まらず永遠に生成が始まらなかった)。
// ★fix493(2026-07-19): 汎用ラベル(「人影」「謎の影」等=未識別キャラ)のアイコンキーだけをセーブ
//   スロット単位に分離(opt-in)。従来 keyFor はキャラ名+画風で全スロット共有のため、別セーブの
//   同名汎用ラベルが画像を共有してしまう穴があった(GPT監査指摘)。有効時のみ generic 名に
//   '_s'+hash(slotId) を付加。generic判定は window.__v292Dfix487.isGeneric を live 参照、slotIdは
//   chr6_active_slot を【読取のみ】(引用符付きJSONは正規化)。非generic名/フラグOFF時はキー完全不変。
//   有効条件: localStorage.v292Dfix493OnV1==='1' かつ v292Dfix493Off!=='1'。
// ★fix764(2026-08-31 / PHASE 4C = Entity Identity): 表記差（簡体字↔日本語漢字）だけが違う同一人物の
//   アイコンが2枚になる件の根治。実データ: 同じ人物が「渔师」(T56)と「漁師」(T62)で出た。
//   keyFor は hash(canonName(name)|style)、素材lookup(buildCurrentAppearancePrompt)は ===name の
//   完全一致なので、字形が1字違うだけで別キー・素材ゼロになっていた。
//   ★配線先を canonName ではなく **keyFor と素材lookup に局所化**した。理由: canonName は icon 以外の
//     消費者と共有されている ―― v292Dfix474-candidate.js:48/108 は canonName の戻り値を候補レコード/
//     テレメトリへ**保存**し、:267 は画面へ**表示**する。v292Dfix641:82 は cast 重複判定に使う。
//     canonName を変えると icon の外へ影響が漏れるため触らない（fix455/456 の教訓）。
//   返すのは必ず「登録済みの表示形」。fold 形そのものは 1 バイトも返さない・保存しない。
//   OFF: v292Dfix764Off='1' で従来動作。
// ★fix766/fix767(2026-08-31 / PHASE 4E = Icon System slice 1): 「同じ人物のアイコンが毎回別人」の根治。
//   外見の確定は v292Dfix766(Canonical Appearance)、prompt/seed への翻訳は v292Dfix767(IconRecipe)。
//   本ファイルは **配線だけ**（数行）。genOne で body.prompt/seed を recipe 由来へ差し替え、
//   regenFor で variantIndex++（＝同じ見た目のまま別サンプリング）を頼むだけ。
//   ★opt-in: localStorage.v292Dfix766On==='1' かつ当人の record が有るときだけ差し替わる。
//     OFF/未ロード/record無しでは body も seed も1バイトも変わらない（従来動作と完全一致）。
//   ★keyFor / v292avrec_ / v292av2_ の形は不変。style は入れない（画風の権威は fetch 層の fix484）。
// ★fix769/fix770(2026-08-31 / PHASE 4E slice 2): prompt は anime-first 語順へ（fix769。本ファイルは無変更）、
//   再生成時だけ IDENTITY_REFERENCE を渡す（fix770）。本ファイルの変更は配線の数行だけ:
//   fix767 の toProviderBody が imgProvider / style420 を返してきたときに body へ載せる。
//   返って来ない（初回・参照不能・v292Dfix770Off='1'）ときは body は従来どおり1バイトも変わらない。
//   ★コスト注記: style420 の together FLUX.2-dev は有料 model（既定 OFF の QA 限定機能）。
// ★sp24 / H-2 GENERATION_GATE（GPT裁定 PKT-20260926-RRDY-01 §2、RCA rca_H2.md §2-2/§2-3/§5(a)）:
//   「取得できなかった」≠「画像が存在しない」。applyOne の自動生成（queue.push）の直前に genGate を置く:
//   ・ログイン中で fix400 が有効なのに ns が未取得（f400.enabled()=false / urlFor 空）→ 生成しない（deferred。
//     既存の 1.5 s sweep が再評価。ns 取得は fix400 自身の ensureNs に任せ、本 gate は network を増やさない）。
//   ・server 画像 GET（<img> の onerror では status が分からない）を **1 回 fetch で probe** し、
//       200 → server 画像を採用（fix523.pullOnce で local へ取り込み）。生成しない・putimg しない（先着保護）。
//       404 → definitive。生成前に fix523.pullOnce(pk) を 1 回だけ実行して再確認し、届けば採用、
//             届かなければ従来どおり 1 回だけ生成を許可。
//       401/403/5xx/network error/timeout → 生成しない（deferred。15 s→30 s→60 s→120 s の backoff で再 probe）。
//   ・fix523 が「server に在る」と知っている鍵（既知 rev>0 / 直近 manifest）は生成しない（pull に委ねる）。
//   ・identity は fix523.identityDetail() を読む: 匿名（何も保存されていない）/ fix400 不在 / fix400 OFF は従来どおり
//     （gate を通さない = 挙動不変）。ambiguous（失効 Google token + 合言葉）/ none は生成しない（deferred）。
//   ・明示 ↻（regenFor）は本 gate の対象外（利用者の意図的な再生成。伝播は fix523 の条件付き push）。
//   観測口: window.__v292Dfix197.genGate() / __test_state(name).gate。rollback = live bytes（v292Dfix770）へ戻す。
// ★fix946 第 1 段（2026-10-14 / GPT #125-GR 段階リリース: M3 だけ）: アカウント境界（本体は v292Dfix946）。
//   キー（keyFor）は 1 バイトも変えない。持ち主が途中で変わったら（fence）表示キャッシュを捨てて仮アイコンへ戻し、
//   依頼後に持ち主が変わった生成結果は表示にも保存にも入れない。起動時の退避／復帰の間は描かない。
//   kill: v292Dfix946Off='1'（このファイルの変更点もすべて修正前と同じ挙動に戻る）。M1（物語つきキー）・M2（移行）は入れていない。
// ---------------------------------------------------------------------
// fix199 からの改良（おしんFB: 場所ごとに絵が違う／絵柄が前と違う）:
//   ・キャッシュを【キャラ名＋画風】単位に統一 → 会話ログ/設定/キャラ一覧で同じ1枚を共有。
//     （旧実装はプロンプト文字列単位 → 場所ごとに微妙に違う文言で別画像になっていた）
//   ・legacy URL の seed をそのまま API に渡す（実測: /v1/images は seed を尊重し
//     同seed=同一画像）。旧アイコンは seed=hash(name) で生成されていたので、
//     同プロンプト+同seed で以前の絵柄が再現される見込み。
//   ・キャッシュ接頭辞を v292av2_ に変更（seed無しで生成された旧世代を破棄）。
//   ・↻再生成ボタン / 🖌画風切替で再生成されるよう配線。
//
// 基本構造（fix199と同じ）:
//   課金版API gen.pollinations.ai/v1/images/generations（枠制限なし・b64返却）を
//   1枚ずつ直列で fetch → data:URL を img へ。localStorage キャッシュで再生成なし
//   （各キャラ1回 ~0.0011 pollen）。キー無し/失敗は DiceBear。legacy <img> は読ませない。
// =====================================================================
(function(){
  'use strict';
  var TAG = '[v292Dfix199b:avatar-api]';
  var DICE_STYLE = 'lorelei';
  var API = 'https://gen.pollinations.ai/v1/images/generations';
  var LS_PREFIX = 'v292av2_';

  function getS(){ try{ return window.S || (0,eval)('S'); }catch(e){ return null; } }
  /* ★fix946 第 1 段: 共通部（無い／kill 中は null = 修正前と同じ挙動） */
  function f946(){ try{ var F = window.__v292Dfix946; return (F && F.__armed && F.on() && F.m3On()) ? F : null; }catch(e){ return null; } }
  function fenced946(){ try{ var F = f946(); return !!(F && F.fenced()); }catch(e){ return false; } }
  function pollKey(){ try{ var S=getS(); var k=(S&&S.cfg&&S.cfg.pollKey)||''; return String(k).trim(); }catch(e){ return ''; } }
  function artStyle(){ try{ var S=getS(); return String((S&&S.cfg&&S.cfg.artStyle)!=null ? S.cfg.artStyle : 0); }catch(e){ return '0'; } }
  /* ★v292Dfix457b(2026-07-13): DiceBear(外部CDN)をやめ、**ローカル生成のSVG**を仮アイコンにする。
   *   真因: fix356 が CDN画像を fetch→blob 化しようとするが、DiceBearは CORS を許さないため必ず失敗し、
   *     blobCacheに載らない → **毎スキャンで再fetch** → api.dicebear.com が 429(Too Many Requests) を返し、
   *     コンソールが CORS/429 のエラーで埋まる（おしんの画面で実測: 53 issues / 73 errors）。
   *   これは仮表示（AI生成が終われば置き換わる）なので、外部依存を捨てて data: の SVG を作る。
   *   名前から色を決めるので、同じ人物は毎回同じ仮アイコンになる。ネットワーク0・CORS0・429ゼロ。
   *   OFF: localStorage v292Dfix457Off='1' で旧DiceBearに戻す。 */
  function diceUrl(name){
    var n = String(name || 'character');
    try { if (localStorage.getItem('v292Dfix457Off') === '1'){ return 'https://api.dicebear.com/9.x/' + DICE_STYLE + '/svg?seed=' + encodeURIComponent(n); } } catch(e){}
    var h = 0, i;
    for (i = 0; i < n.length; i++) h = ((h << 5) - h + n.charCodeAt(i)) | 0;
    h = Math.abs(h);
    var hue = h % 360;
    var hue2 = (hue + 40) % 360;
    var ch = n.charAt(0) || '?';
    if (ch === '<' || ch === '&' || ch === '"') ch = '?';
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
            + '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">'
            + '<stop offset="0" stop-color="hsl(' + hue + ',38%,34%)"/>'
            + '<stop offset="1" stop-color="hsl(' + hue2 + ',34%,20%)"/>'
            + '</linearGradient></defs>'
            + '<rect width="64" height="64" rx="32" fill="url(#g)"/>'
            + '<text x="32" y="43" text-anchor="middle" font-size="30" font-family="sans-serif" fill="rgba(255,255,255,.82)">' + ch + '</text>'
            + '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  function isSquareAvatar(src){ var m=/[?&]width=(\d+)&height=(\d+)/.exec(src); if(!m) return true; return m[1]===m[2]; }

  function promptOf(src){ var m=/\/prompt\/([^?]+)/.exec(src); try{ return m?decodeURIComponent(m[1]):''; }catch(e){ return m?m[1]:''; } }
  function modelOf(src){ var m=/[?&]model=([^&]+)/.exec(src); return m?m[1]:'flux'; }
  function seedOf(src){ var m=/[?&]seed=(\d+)/.exec(src); return m? +m[1] : null; }
  function hash(s){ var h=0; s=String(s); for(var i=0;i<s.length;i++){ h=((h<<5)-h+s.charCodeAt(i))|0; } return Math.abs(h).toString(36); }

  // ===== ★fix424(2026-07-12): 呼称→正名の名寄せ（会話ログとキャラ一覧でアイコンが別になる根治） =====
  //   真因: keyFor()が「話者名の文字列そのもの」からキーを作るため、会話ログの alt="澪"（本文中の
  //     呼び名）と キャラ一覧の "白石澪"（cast登録名）が【別キー】になり、別画像として生成・
  //     キャッシュされていた（本ファイル冒頭の「場所が違っても同キャラは同じ1枚」という設計意図の穴）。
  //   修正: キーを作る前に cast(hero+npcs) の登録名へ寄せる。
  //     条件（fix409 resolveCanon と同じ思想＝誤統合を避ける）:
  //       ・2文字以上 ・cast名そのものなら不触 ・cast名の末尾or先頭に完全一致 ・【一意なときだけ】振替
  //     曖昧（複数一致）なら振替しない。cast外の存在（怪異・ロスターのみの呼称）も不触。
  //   OFF: localStorage v292Dfix424Off='1'（従来の素の文字列キーへ復帰）
  //   注: 旧キー（"澪"由来）の画像は孤児になるが破棄はしない（データ損失なし・不要になるだけ）。
  var _c424 = { at: 0, names: [], map: {} };
  function off424(){ try{ return localStorage.getItem('v292Dfix424Off') === '1'; }catch(e){ return false; } }
  function castNames424(){
    var out = [];
    try{
      var S = getS(); if(!S || !S.cast) return out;
      var h = S.cast.hero;
      if (h && h.name) out.push(String(h.name).trim());
      var ns = S.cast.npcs || [];
      for (var i=0; i<ns.length; i++){ if (ns[i] && ns[i].name) out.push(String(ns[i].name).trim()); }
    }catch(e){}
    return out.filter(function(x){ return !!x; });
  }
  // 1字の呼称は日本語の下の名前として実在する（澪・蓮・葵…）ので許可するが、
  //   一般名詞（「男」「女」等）が cast名の末尾に含まれる場合（例:「顔のない男」）の誤統合を防ぐ。
  var GENERIC424 = { '男':1,'女':1,'人':1,'子':1,'声':1,'影':1,'者':1,'客':1,'僕':1,'私':1,'俺':1 };
  function canonName(name){
    var who = String(name||'').trim();
    if (!who || off424()) return String(name||'');
    if (GENERIC424[who]) return who;                // 一般名詞は不触（誤統合防止）
    // キャッシュ（keyForはsweepで毎周期・全img分呼ばれるため）: cast署名が変わるまで再利用
    var now = Date.now();
    if (now - _c424.at > 1000){
      _c424.at = now;
      var ns = castNames424(), sig = ns.join('\u0001');
      if (sig !== _c424.sig){ _c424.sig = sig; _c424.names = ns; _c424.map = {}; }
    }
    if (Object.prototype.hasOwnProperty.call(_c424.map, who)) return _c424.map[who];
    var names = _c424.names, res = who;
    /* ★v292Dfix456(2026-07-13): 空白ゆれの吸収。
     *   モデルは「桐生 悠真」を「桐生悠真」と空白なしで書くことが多い（実測: 24T中 who に
     *   両表記が混在）。旧の前方/後方一致では中央に空白があると一致せず、**同一人物が
     *   2人に分裂**（アイコンが2枚・話者帰属が乱れる）。空白だけの差は同一人物と断定できる。
     *   OFF: localStorage v292Dfix456Off='1' */
    try {
      if (localStorage.getItem('v292Dfix456Off') !== '1'){
        var ws = /[\s\u3000]/g;
        var w0 = who.replace(ws, '');
        for (var q = 0; q < names.length; q++){
          if (names[q] !== who && names[q].replace(ws, '') === w0){ _c424.map[who] = names[q]; return names[q]; }
        }
      }
    } catch(e){}
    var exact = false, matches = [];
    for (var i=0; i<names.length; i++){
      var n = names[i];
      if (n === who){ exact = true; break; }        // 既に正名＝不触
      if (n.length <= who.length) continue;
      var suf = (n.slice(n.length - who.length) === who);              // 末尾一致（下の名前呼び: 澪→白石澪）
      var pre = (who.length >= 2) && (n.slice(0, who.length) === who); // 先頭一致（姓呼び: 中島→中島ゆか）※2字以上のみ
      if (suf || pre) matches.push(n);
    }
    if (!exact && matches.length === 1) res = matches[0];   // 一意なときだけ振替（曖昧は見送り）
    _c424.map[who] = res;
    return res;
  }

  /* ============ ★fix764(2026-08-31) PHASE 4C: 字形フォールド（比較専用・icon 局所） ============
     canonName（＝fix424 の呼称→正名）で解決しなかった場合の **追加段**。
     cast 登録名（castNames424）と fix307 roster の handle に対して fold 一致を試し、
     一意に当たったら **登録済みの表示形** を返す。fold 形そのものは返さない。
     ★この関数は keyFor と buildCurrentAppearancePrompt からしか呼ばない（canonName は不触）。 */
  function f764(){ try{ var f=window.__v292Dfix764; return (f && f.__armed && typeof f.fold==='function' && !f.isOff()) ? f : null; }catch(e){ return null; } }
  function rosterHandles764(){
    var out=[];
    try{
      var ro=(window.__v292Dfix307api && window.__v292Dfix307api.loadRoster && window.__v292Dfix307api.loadRoster())||[];
      for(var i=0;i<ro.length;i++){ if(ro[i] && ro[i].handle) out.push(String(ro[i].handle).trim()); }
    }catch(e){}
    return out;
  }
  function resolveVariant764(name){
    var raw=String(name==null?'':name);
    var f=f764(); if(!f) return raw;
    var who=raw.trim(); if(!who) return raw;
    var tgt; try{ tgt=f.fold(who); }catch(e){ return raw; }
    var pool=castNames424().concat(rosterHandles764());
    var hits=[];
    for(var i=0;i<pool.length;i++){
      var n=pool[i]; if(!n) continue;
      if(n===who) return raw;                                   // 既に登録済みの表示形＝不触
      try{ if(f.fold(n)===tgt && hits.indexOf(n)<0) hits.push(n); }catch(e){}
    }
    if(hits.length===1) return hits[0];                         // 一意なときだけ振替（曖昧は見送り）
    return raw;
  }

  // キャッシュキー＝キャラ名（正名へ名寄せ）＋画風（場所が違っても同キャラは同じ1枚）
  // ★fix493(2026-07-19): 汎用ラベルのアイコンキーをslotスコープ化(opt-in)。詳細ヘッダ参照
  //   従来キー(base)は1バイトも変えない。有効条件(live評価)・generic判定(live参照)・slot取得が
  //   全て揃った場合だけ base に '_s'+hash(slotId) を付加。isGeneric/localStorage例外は従来動作へ。
  function keyFor(name){
    /* ★fix764: canonName で解決しなかった字形差だけの別名を、登録済み表示形へ寄せてからキー化する */
    var base = 'n' + hash(resolveVariant764(canonName(name)) + '|' + artStyle());
    /* ★fixRC（GPT #127-BT・R1-min）：この物語のこの人物に「候補から採用した絵」があれば、物語・人物ごとのキーを使う。
       無ければ従来どおり（kill: v292DfixRCOff='1' で scopedFor は常に ''）。名前だけで人物を推測しない（RC 側で fail-closed）。 */
    try { var RC = window.__v292DfixRC; if (RC && typeof RC.scopedFor === 'function'){ var sk = RC.scopedFor(resolveVariant764(canonName(name)), artStyle()); if (sk) return sk; } } catch(eRC){}
    try {
      if (localStorage.getItem('v292Dfix493OnV1') === '1' && localStorage.getItem('v292Dfix493Off') !== '1') {
        var f487 = window.__v292Dfix487;   // live参照(fix487はfix197より後にロード＝固定禁止)
        if (f487 && typeof f487.isGeneric === 'function' && f487.isGeneric(name)) {
          var raw = localStorage.getItem('chr6_active_slot');   // 読取のみ(書込は絶対禁止)
          var slotId = String(raw || '').replace(/^"|"$/g, '');  // 引用符付きJSON文字列を正規化
          if (slotId) return base + '_s' + hash(slotId);
        }
      }
    } catch(e){}
    return base;
  }

  function persistGet(pk){ try{ return localStorage.getItem(LS_PREFIX+pk); }catch(e){ return null; } }
  function persistSet(pk,v){ try{ localStorage.setItem(LS_PREFIX+pk, v); }catch(e){} }
  function persistDel(pk){ try{ localStorage.removeItem(LS_PREFIX+pk); }catch(e){} }

  function b64ToDataUrl(b64){
    var mime='image/png';
    if(b64.charAt(0)==='/') mime='image/jpeg';
    else if(b64.slice(0,5)==='iVBOR') mime='image/png';
    else if(b64.slice(0,6)==='R0lGOD') mime='image/gif';
    else if(b64.slice(0,4)==='UklG') mime='image/webp';
    return 'data:'+mime+';base64,'+b64;
  }

  var cache = {};     // pk -> dataURL / 'pending' / 'dice'
  var freshSeed403 = {};   // ★fix403: 明示↻されたpk(次の生成だけ新seed)
  var regenPrev = {};      // ★fix197 H-3(2026-07-11): 明示↻直前の旧画像(生成失敗時の復元用)
  var jobInfo = {};   // pk -> {prompt, model, seed, name}
  var queue = [];
  var active = 0;

  // ★fix412: 明示↻用プロンプト合成=「現在のキャラ設定+世界観」。設定が無ければ''(従来のレシピ文へ)。
  // ★fix412正規化(2026-07-11): 素材の優先順位を ①ロスターappr ②cast descの外見節 ③desc短縮 の順に。
  //   descの先頭にキャラ名そのものや「外見:」「外見：」ラベルが付いていたら剥がす。
  // ★fix197 H-2(2026-07-11): 素材合成の本体をスイッチ非依存の buildCurrentAppearancePrompt に分離。
  //   fix403c(レシピ無し↻)はこれを直接使う=v292Dfix412Off でも403cは生きる。
  function buildCurrentAppearancePrompt(name){
    try{
      if (!name) return '';
      /* ★fix764: 以下の素材lookupは全て ===name の完全一致。字形差だけの別名を
         登録済み表示形へ寄せてから引く（fold 形は入れない＝ここに入るのは常に実在の表示形）。 */
      try{ var nv764=resolveVariant764(name); if(nv764) name=nv764; }catch(e764){}
      var S=null; try{ S=window.S||(0,eval)('typeof S!=="undefined"?S:null'); }catch(e){}
      function stripLabel(t){
        t=String(t||'').trim();
        if (name){ var re=new RegExp('^\\s*'+String(name).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*[：:はがのを、,]?\\s*'); t=t.replace(re,''); }
        t=t.replace(/^\s*(外見|容姿|見た目|姿|ルックス)\s*[：:]\s*/,'');
        return t.trim();
      }
      var desc='';
      // ① ロスターappr(外見に特化した自動抽出=portrait素材として最優先)
      try{ var ro=(window.__v292Dfix307api&&window.__v292Dfix307api.loadRoster())||[]; for(var j=0;j<ro.length;j++){ if(ro[j]&&ro[j].handle===name){ desc=String(ro[j].appr||''); break; } } }catch(e){}
      // ②/③ cast desc(②外見節を優先抽出・無ければ③desc全体を短縮)
      if (!desc && S && S.cast){
        var cdesc='';
        if (S.cast.hero && S.cast.hero.name===name) cdesc=String(S.cast.hero.desc||'');
        if (!cdesc){ var ns=S.cast.npcs||[]; for(var i=0;i<ns.length;i++){ if(ns[i]&&ns[i].name===name){ cdesc=String(ns[i].desc||''); break; } } }
        if (cdesc){
          var mSec=cdesc.match(/(?:外見|容姿|見た目|ルックス)\s*[：:]\s*([^\n。]+)/);
          desc = mSec ? mSec[1] : cdesc;   // 外見節が無ければdesc全体(下で短縮)
        }
      }
      if (!desc) return '';
      desc=stripLabel(desc);
      desc=desc.replace(/【[^】]*】/g,' ').replace(/\s+/g,' ').trim().slice(0,180);
      if (!desc) return '';
      var world='';
      try{ if(S&&S.scene){ var tone=String(S.scene.tone||'').trim(); var lore=String(S.scene.lore||'').replace(/【[^】]*】/g,' ').replace(/\s+/g,' ').trim().slice(0,60); world=[tone,lore].filter(Boolean).join('、'); } }catch(e){}
      // ★fix421: 性別トークン(男性キャラが女性で生成される問題の根治)。
      //   ①S.cast[].gender(fix366と同じ正)→②desc語彙から推定→③不明なら付けない
      var gen421='';
      try{
        if (S && S.cast){
          if (S.cast.hero && S.cast.hero.name===name) gen421=String(S.cast.hero.gender||'');
          if (!gen421){ var ns421=S.cast.npcs||[]; for(var g4=0;g4<ns421.length;g4++){ if(ns421[g4]&&ns421[g4].name===name){ gen421=String(ns421[g4].gender||''); break; } } }
        }
      }catch(e){}
      if (gen421!=='男性' && gen421!=='女性'){
        var fH421=(desc.match(/(少女|娘|女性|彼女(?!ら)|巫女|シスター|王女|魔女|美女|老婆)/g)||[]).length;
        var mH421=(desc.match(/(少年|青年|男性|男子|王子|老人|紳士|髭|彼(?!女)|息子|父親|兄|弟)/g)||[]).length;
        if (mH421>fH421) gen421='男性'; else if (fH421>mH421) gen421='女性';
      }
      var gtok421 = gen421==='男性' ? ', male, 1boy' : (gen421==='女性' ? ', female, 1girl' : '');
      /* ★v292Dfix461(2026-07-13): 外見の忠実度（年齢・体格・肌・服装が絵に出ない）の根治。
       *   旧: 日本語の説明文（性格・生い立ち込み）をそのまま画像モデルへ渡していた
       *       → FLUXは日本語をほぼ解さず、英語のスタイル接頭辞だけが効いて全員「若いアニメ美形」に。
       *   新: fix461 が用意した **英語の外見タグ**（年齢を先頭に明示）があればそれを使う。
       *   ⚠ 'handsome man' は年齢を若く引き戻すので男性トークンから外した。
       *   OFF: v292Dfix461Off='1' で従来の日本語プロンプトに戻る。 */
      try {
        var f461 = window.__v292Dfix461;
        if (f461 && typeof f461.tagsFor === 'function'){
          var en = f461.tagsFor(name);
          if (en){
            /* 英文の中に年齢・性別・民族が入っている。1boy/1girl は「少年/少女」を強く示し
               70代男性と衝突するため付けない（GPT-5.6監査）。名前も付けない（絵に文字が出る事故防止）。 */
            /* ★fix480(2026-07-17): fix461英文をそのまま返すと画風タグが一切付かず、
             *   fix475(V3標準化)もfix476(3候補検品)も「art6マーカー無し」で素通しになっていた
             *   （2026-07-13以降の再生成が画風タグ無しで飛んでいた真因）。
             *   artStyle=6 のときだけ STYLE6_TAIL(fix475と同一文字列)を末尾に付与。冪等。
             *   OFF: localStorage.v292Dfix480Off='1' */
            try {
              if (localStorage.getItem('v292Dfix480Off') !== '1'){
                var as480 = String((S && S.cfg && S.cfg.artStyle) != null ? S.cfg.artStyle : '') === '6';
                var T480 = 'dark fantasy anime character portrait, head and shoulders, visible clothing, detailed face, dim moody lighting, muted desaturated colors, dark shadowy background, somber gothic horror atmosphere, high quality';
                if (as480 && en.indexOf(T480) < 0) return en.replace(/[\s.,;]+$/, '') + ', ' + T480;
              }
            } catch(e480){}
            return en;
          }
        }
      } catch(e){}
      return name+', '+desc+(world?('、世界観: '+world):'')+gtok421+', portrait';
    }catch(e){ return ''; }
  }

  // ★fix412ラッパ: v292Dfix412Off==='1' なら''(従来=レシピ文+新seedへ)。それ以外は素材合成本体へ委譲。
  function buildPrompt412(name){
    try{ if (localStorage.getItem('v292Dfix412Off')==='1') return ''; }catch(e){}
    return buildCurrentAppearancePrompt(name);
  }

  // ★fix197 F-2/F-3(2026-07-11): 明示↻の旧画像復元を1関数に集約。
  //   regenPrev[pk]があればcache/persistへ復元(DiceBearに落とさない)、無ければ'dice'。
  //   最後に必ずregenPrev[pk]を掃除(復元は1回限り)。3経路(APIキーなし早期return・
  //   GEN_BUDGET到達・生成失敗catch)すべてでこれを通す。
  function restorePreviousOrDice(pk){
    try {
      if (regenPrev[pk]){ cache[pk]=regenPrev[pk]; try{ persistSet(pk, regenPrev[pk]); }catch(e){} }
      else { cache[pk]='dice'; }
    } catch(e){ try{ cache[pk]='dice'; }catch(_){} }
    try { delete regenPrev[pk]; } catch(e){}
  }
  function __av2Doc(){ try { var M = window.__v292Dav2Map; return (M && typeof M.docSchema2 === 'function') ? M.docSchema2() : false; } catch(e){ return false; } }   /* ★av2 C2 (GPT 911): Asset-v2 document → this legacy portrait path stops (canonical-derived, never the local flag) */
  function genOne(pk){
    var __d2 = __av2Doc();   /* ★av2 C2: money backstop. Asset-v2 document → never generate; undecidable (boot) → retry later, do not drop */
    if (__d2 === true){ restorePreviousOrDice(pk); active--; applyAll(); pump(); return; }
    if (__d2 !== false){ if (on978()){ stats978.waits++; if (++waitN978 > WAIT_MAX978){ stats978.waitCapped++; restorePreviousOrDice(pk); active--; applyAll(); pump(); return; } } active--; setTimeout(function(){ if (cache[pk] === 'pending'){ queue.unshift(pk); } pump(); }, 1500); return; }   /* ★fix978: 判定待ちは予算に数えない代わりに別上限 */
    var info = jobInfo[pk] || {};
    /* ★fix946 M3: fence 中は描かない（費用 0）。開始時の epoch を覚え、届いた時に違えば捨てる */
    var F946g = f946();
    if (F946g && F946g.fenced()){ cache[pk]='dice'; active--; applyAll(); pump(); return; }
    var ep946 = F946g ? F946g.epoch() : 0;
    var key = pollKey();
    if(!key){ restorePreviousOrDice(pk); active--; applyAll(); pump(); return; }   // ★fix197 F-2: キー無しでも明示↻の旧画像を保持
    var body = { model: info.model||'flux', prompt: info.prompt||'portrait', n:1, size:'384x384' };
    if(info.seed != null) body.seed = info.seed;   // 同seed＝同一画像（旧絵柄の再現）
    var fresh403 = false;   // ★fix403: 明示↻は「レシピの見た目文＋新seed」で本当に作り直す
    if (freshSeed403[pk]) {
      delete freshSeed403[pk];
      fresh403 = true;
      try { var rec403 = JSON.parse(localStorage.getItem('v292avrec_'+pk) || 'null'); if (rec403 && rec403.p) { body.prompt = rec403.p; if (rec403.m) body.model = rec403.m; } } catch(e){}
      try { var p412 = buildPrompt412(info.name||''); if (p412) body.prompt = p412; } catch(e){}   // ★fix412: 現在の設定+世界観を優先
      body.seed = Math.floor(Math.random()*1000000000);
    }
    // ★fix766/fix767: Canonical Appearance(opt-in) が有効で当人の record があるときだけ、
    //   body.prompt/seed を IconRecipe 由来へ差し替える(明示↻の :344 ランダムseedもこれで上書き)。
    //   record が無ければ ensureFor が初回だけ作る。OFF/未ロード/失敗は従来動作のまま(全て try/catch)。
    try {
      var a766 = window.__v292Dfix766, r767 = window.__v292Dfix767;
      if (a766 && a766.__armed && a766.on() && r767 && r767.__armed) {
        try { a766.ensureFor(info.name||''); } catch(e766){}
        var rc767 = r767.buildRecipe(info.name||'');
        var pb767 = rc767 ? r767.toProviderBody(rc767) : null;
        if (pb767 && pb767.prompt) {
          body.prompt = pb767.prompt; body.seed = pb767.seed;
          // ★fix770: 参照画像つき再生成のときだけ provider 指定と style420 が返る（初回は返らない=従来body）
          if (pb767.imgProvider) body.imgProvider = pb767.imgProvider;
          if (pb767.style420) body.style420 = pb767.style420;
          try { r767.recordGeneration(pk, { providerSeed: pb767.seed, variantIndex: rc767.sampling.variantIndex, appearanceRevision: rc767.appearanceRevision, recipeVersion: rc767.recipeVersion, ref: !!pb767.style420 }); } catch(e767){}
        }
      }
    } catch(e){}
    // ★fix484: 診断タグ(mode=auto|regen)。fix484が有効なときだけ付与し、fix484が送信直前に必ず除去する
    //   （fix484不在/OFFなら付けない=外部APIへ内部フィールドを漏らさない）。秘密情報は含まない。
    try { var d484 = window.__v292Dfix484; if (d484 && d484.__armed && d484.active && d484.active()) body.__diag484 = { m: fresh403 ? 'regen' : 'auto' }; } catch(e){}
    if (on978()){ genCount++; stats978.sends++; }   // ★fix978: provider への実送信だけを GEN_BUDGET に数える
    fetch(API, { method:'POST', headers:{ 'Authorization':'Bearer '+key, 'Content-Type':'application/json' }, body: JSON.stringify(body) })
      .then(function(r){ if(!r.ok) throw r.status; return r.json(); })
      .then(function(j){ var b=j&&j.data&&j.data[0]&&j.data[0].b64_json; if(!b) throw 'nob64';
        /* ★fix946 M3: 依頼した時と持ち主が違う（途中で切り替わった）→ 表示にも保存にも入れない */
        if (F946g && !F946g.sameEpoch(ep946)){ try{ F946g.noteStale(); }catch(e){} delete regenPrev[pk]; return; }
        var d=b64ToDataUrl(b); cache[pk]=d; persistSet(pk,d);
        prov0Note(pk, d, F946g, ep946);   // ★avprov Phase 0: 書き込み専用（表示・保存・通信は変えない）
        // ★fix403: 作り直し成功→レシピのseed/prompt/modelを実際に使った値へ(復元で旧絵に戻さない)
        try { if (fresh403) { var rk403='v292avrec_'+pk, ro403=JSON.parse(localStorage.getItem(rk403)||'null'); if (ro403) { ro403.s=body.seed; ro403.p=body.prompt; ro403.m=body.model; localStorage.setItem(rk403, JSON.stringify(ro403)); } else { localStorage.setItem(rk403, JSON.stringify({ s:body.seed, p:body.prompt, m:body.model })); } } } catch(e){} })  // ★fix403c: レシピ未存在なら初回レシピを新規保存(復元/画風切替で新絵を保持)
      .catch(function(){
        // ★fix197 F-2: 明示↻の生成失敗時は共通関数で旧画像へ復元(DiceBearに落とさない)
        if (F946g && !F946g.sameEpoch(ep946)) { delete regenPrev[pk]; return; }   // ★fix946: fence 後は復元もしない
        restorePreviousOrDice(pk);
      })
      .then(function(){ delete regenPrev[pk]; active--; applyAll(); pump(); });   // 成功時のregenPrev掃除も維持(二重deleteは無害)
  }
  // v292Dfix199f: 暴走防止の遮断器。生成は直列・最小間隔つき・セッション上限あり。
  //   万一どこかが無限再生成ループに陥っても、上限で自動停止して DiceBear に退避し、
  //   pollen を燃やし続けない（嵐クラスの不具合の最終ブレーキ）。
  var GEN_BUDGET = 30;      // 1ページセッションの生成上限（★fix482: 15→30。検品パイプライン時代はテスト・作り直しで15では窮屈。暴走防止の役目は維持）
  // ★fix483: 管理者画面の設定(Worker config→fix483が起動時にlocalStorageへ同期)を優先。
  //   v292GenBudget: '0'=無制限(遮断器オフ)・正の整数=その回数・未設定/不正=既定(GEN_BUDGET)。
  function liveGenBudget(){
    try {
      var raw = localStorage.getItem('v292GenBudget');
      if (raw != null && raw !== ''){ var v = parseInt(raw, 10); if (v === 0) return Infinity; if (v > 0) return v; }
    } catch(e){}
    return GEN_BUDGET;
  }
  var MIN_INTERVAL = 1500;
  // ★iconS2（2026-10-15・BUNDLE3・GPT #126-T）: 既定 ON。kill: localStorage.v292DiconS2Off='1' で従来動作へ完全復帰（送信ごとに評価）。
  function s2On197(){ try { return localStorage.getItem('v292DiconS2Off') !== '1'; } catch(e){ return false; } }
  var s2stats197 = { localDefer: 0 };
  /* ★avprov Phase 0（2026-10-15・BUNDLE3・GPT #126-U (a)）: 出自台帳 v292avprov_v1 に「この端末で新しく生成して保存できた絵」だけを記録する。
       { pk: { s: 物語 ID（document の物語）, o: 持ち主の印（fix946 の bootOwner）, h: 画像の hash（fix523/Worker と同一式）, at } }
     ・書き込み専用。キー・読み込み先・採用・表示・通信は一切変えない。この台帳を読む処理は無い（将来の M2 の判定材料。単独では移行の証拠にしない）。
     ・記録するのは genOne の生成成功で、表示キャッシュと端末保存（v292av2_）に同じ bytes が入ったことを読み戻して確かめた時だけ。
       キャッシュの再利用・pull・復元・候補採用・保存失敗・fix946 が無い/止まっている・持ち主が決まらない・fence 後（持ち主が変わった）は書かない。
     ・上限 PROV0_MAX 件（古い順に捨てる）。kill: localStorage.v292DavProvOff='1'。fix946 は v292avprov_v1 を持ち主つきの退避対象に入れている。 */
  var PROV0 = 'v292avprov_v1', PROV0_MAX = 500;
  var prov0stats = { written: 0, skipped: {} };
  function prov0On(){ try { return localStorage.getItem('v292DavProvOff') !== '1'; } catch(e){ return false; } }
  function prov0Skip(why){ prov0stats.skipped[why] = (prov0stats.skipped[why] || 0) + 1; return false; }
  function prov0Hash(d){ var s = String(d || ''), h = 5381; for (var i = 0; i < s.length; i++){ h = ((h << 5) + h + s.charCodeAt(i)) | 0; } return String(s.length) + ':' + (h >>> 0).toString(36); }   // fix523 hashFull / Worker d1PutImg と同一
  function prov0Story(){ try { var dk = window.__chronicleDocumentStoryKey; if (typeof dk !== 'string' || !dk) return null; if (dk === 'chr6') return 'default'; var s = dk.replace(/^chr6_slot_/, ''); return s || null; } catch(e){ return null; } }
  function prov0Note(pk, d, F, ep){
    try {
      if (!prov0On()) return prov0Skip('OFF');
      if (!F) return prov0Skip('NO_946');                                  // 持ち主が分からない（fix946 が無い・止まっている）
      if (!F.sameEpoch(ep)) return prov0Skip('FENCED');                    // 依頼後に持ち主が変わった
      var o = (typeof F.bootOwner === 'function') ? F.bootOwner() : null;
      if (!o || o === 'conflict') return prov0Skip('NO_OWNER');
      try { if (typeof F.holding === 'function' && F.holding()) return prov0Skip('HOLD'); } catch(e){}
      var sid = prov0Story(); if (!sid) return prov0Skip('NO_STORY');
      if (cache[pk] !== d) return prov0Skip('NOT_CACHED');
      var saved = null; try { saved = localStorage.getItem(LS_PREFIX + pk); } catch(e){ saved = null; }
      if (saved !== d) return prov0Skip('NOT_SAVED');                     // 端末保存に失敗（容量など）＝根拠にしない
      var m = null; try { m = JSON.parse(localStorage.getItem(PROV0) || 'null'); } catch(e){ m = null; }
      if (!m || typeof m !== 'object' || Object.prototype.toString.call(m) === '[object Array]') m = {};
      m[pk] = { s: sid, o: o, h: prov0Hash(d), at: Date.now() };
      var ks = Object.keys(m);
      if (ks.length > PROV0_MAX){ ks.sort(function(a, b){ return ((m[a] && m[a].at) || 0) - ((m[b] && m[b].at) || 0); }); for (var i = 0; i < ks.length - PROV0_MAX; i++) delete m[ks[i]]; }
      try { localStorage.setItem(PROV0, JSON.stringify(m)); } catch(e){ return prov0Skip('WRITE_FAILED'); }
      prov0stats.written++; return true;
    } catch(e){ return prov0Skip('ERR'); }
  }  // 生成と生成の最小間隔(ms)
  var genCount = 0, lastGenAt = 0, pumpTimer = null;
  /* ★fix976（F1・GPT #127-AW Local GO）: 初回生成の起動を <img> の 404 error 待ちに依存させない。
       端末に画像が無いキーは、サーバ URL を表示に入れるのと同時に gate（fetch で GET /img を確認）を走らせる。
       200 → 既存どおり server（pullOnce。採用規則は従来と同じ・本 fix で採用権限は増やさない）／404 → 既存どおり生成を許可／
       それ以外 → 既存どおり deferred。200 でも Content-Type が image/* でない応答は成功扱いしない（deferred 'HTTP_200_NONIMAGE'）。
       同一キーの重複は gate の状態（probing/allowed/server）と cache 'pending' で防ぐ。kill: localStorage v292Dfix976Off='1'。
     ★fix978（F4）: GEN_BUDGET は「provider へ実際に送った回数」だけで数える（従来は pump の時点で数えていたため、
       Asset v2 判定待ちの空回りでも消費されていた）。判定待ちの再試行には別の上限 WAIT_MAX978 を設け、無限待ちにしない。
       kill: localStorage v292Dfix978Off='1'（従来の数え方へ）。 */
  function on976(){ try { return localStorage.getItem('v292Dfix976Off') !== '1'; } catch(e){ return false; } }
  function on978(){ try { return localStorage.getItem('v292Dfix978Off') !== '1'; } catch(e){ return false; } }
  var stats976 = { kicked: 0, nonImage200: 0 }, stats978 = { sends: 0, waits: 0, waitCapped: 0 };
  var WAIT_MAX978 = 200, waitN978 = 0;
  function pump(){
    if(active >= 1 || !queue.length || pumpTimer) return;
    if(genCount >= liveGenBudget()){
      while(queue.length){ var pkx = queue.shift(); if(cache[pkx]==='pending') restorePreviousOrDice(pkx); }   // ★fix197 F-3: 上限到達でも明示↻の旧画像を保持
      try{ console.warn(TAG, 'generation budget ('+liveGenBudget()+') exceeded — DiceBearに退避（暴走防止）'); }catch(e){}
      applyAll(); return;
    }
    var pk = queue.shift();
    if(cache[pk] !== 'pending'){ pump(); return; }
    active++;
    var wait = Math.max(0, MIN_INTERVAL - (Date.now() - lastGenAt));
    pumpTimer = setTimeout(function(){ pumpTimer = null; lastGenAt = Date.now(); if (!on978()) genCount++; genOne(pk); }, wait);   // ★fix978: 数えるのは実送信の直前（genOne 内）
  }

  // ===== ★sp24/H-2: 自動生成 gate（definitive 404 だけが生成できる） =====
  var genGate = {};                                   // pk -> { st:'probing'|'deferred'|'ok404'|'server', why, at, tries, status }
  var GATE_BACKOFF_MS = [15000, 30000, 60000, 120000];
  var PROBE_TIMEOUT_MS = 10000;
  var gateStats = { probes: 0, s200: 0, s404: 0, deferred: 0, serverKnown: 0, pullAdopted: 0, allowed: 0 };
  function gate523(){ try { var f = window.__v292Dfix523; return (f && f.__armed) ? f : null; } catch(e){ return null; } }
  /* identity は fix523.identityDetail()（唯一の実装）を読む。
       何も保存されていない（匿名）→ 'anon' = gate を通さず従来どおり生成。
       session / google / pass → server を確認してから生成（下の probe）。
       ambiguous（失効 Google token + 合言葉）/ none → 生成しない（deferred）。fix523 不在は fail-closed（deferred）。 */
  function gateIdentity(){
    try {
      var f = gate523(); if (!f || typeof f.identityDetail !== 'function') return 'none';
      var d = f.identityDetail();
      if (!d.hasSession && !d.hasGoogle && !d.googleStored && !d.hasPass) return 'anon';
      return String(d.state || 'none');
    } catch(e){ return 'none'; }
  }
  function gateDefer(pk, why, status){
    var g = genGate[pk] || {};
    genGate[pk] = { st: 'deferred', why: why, status: (status == null ? null : status), at: Date.now(), tries: (g.tries || 0) + 1 };
    gateStats.deferred++;
  }
  /* ★iconS2(2026-10-15): 「ns 未取得(NS_PENDING)」「URL を作れない(NO_URL)」は**この端末の状態**であって
     サーバの失敗ではない。判定は localStorage の読み取りだけ（network 0）なので、15 s→30 s→… の backoff を
     掛けずに、次の sweep（1.5 s 周期・fix400 が ns 取得直後に triggerSweep する）で再評価する。
     ・「definitive 404 を確認するまで生成しない」契約は不変（ns が無い間は false を返し続ける）
     ・tries を増やさない（後で本当にサーバが失敗したときの backoff を水増ししない）
     ・GET /img・pullOnce の本数は増えない（probe は ns 取得後に 1 回だけ。従来と同じ）
     ・gateStats.deferred は数えない（観測は s2stats.localDefer）。S1・S3（Local 案）は入れていない。 */
  function gateDeferLocal(pk, why){
    if (!s2On197()) { gateDefer(pk, why); return; }
    var g = genGate[pk] || {};
    genGate[pk] = { st: 'deferred', why: why, status: null, at: Date.now(), tries: (g.tries || 0), local: true };
    s2stats197.localDefer++;
  }
  function gateProbe(url){
    return new Promise(function(resolve){
      var ac = null, timer = null;
      try { ac = new AbortController(); timer = setTimeout(function(){ try { ac.abort(); } catch(e){} }, PROBE_TIMEOUT_MS); } catch(e){}
      var opt = { method: 'GET', cache: 'no-store' }; if (ac) opt.signal = ac.signal;
      var done = function(v){ if (timer) clearTimeout(timer); resolve(v); };
      try {
        fetch(url, opt).then(function(r){ try { if (r.body && r.body.cancel) r.body.cancel(); } catch(e){} var ct976 = ''; try { ct976 = (r.headers && r.headers.get('content-type')) || ''; } catch(e){} if (r.status === 200 && on976() && !/^image\//i.test(ct976)){ stats976.nonImage200++; done('200_NONIMAGE'); return; } done(r.status); }, function(){ done(0); });   // ★fix976: 200 でも画像でない応答は成功扱いしない
      } catch(e){ done(0); }
    });
  }
  /* 戻り値 true = 従来どおり生成してよい。false = 今回は生成しない（gate が非同期に再評価を促す）。 */
  function genGateAllows(pk){
    var f400 = null;
    try { f400 = window.__v292Dfix400; } catch(e){}
    if (!f400 || typeof f400.enabled !== 'function') return true;                               // fix400 不在 = 従来動作
    var idst = gateIdentity();
    if (idst === 'anon') return true;                                                            // 匿名（何も保存されていない）= 従来動作
    try { if (f400.status && f400.status().off) return true; } catch(e){}                       // fix400 OFF = 従来動作
    var g = genGate[pk];
    if (g){
      if (g.st === 'ok404'){ gateStats.allowed++; genGate[pk] = { st: 'allowed', why: g.why, at: Date.now(), tries: g.tries }; return true; }
      if (g.st === 'allowed' || g.st === 'server' || g.st === 'probing') return false;
      if (g.st === 'deferred' && !(g.local && s2On197())){   // ★iconS2: ローカル状態の保留は backoff を掛けない
        var wait = GATE_BACKOFF_MS[Math.min(g.tries, GATE_BACKOFF_MS.length) - 1] || GATE_BACKOFF_MS[GATE_BACKOFF_MS.length - 1];
        if (Date.now() - g.at < wait) return false;
      }
    }
    if (idst !== 'session' && idst !== 'google' && idst !== 'pass'){ gateDefer(pk, 'IDENTITY_' + idst.toUpperCase()); return false; }   // ambiguous / none → 生成しない
    var f523 = gate523();
    try {
      if (f523 && typeof f523.serverKnown === 'function' && f523.serverKnown(pk)){
        gateStats.serverKnown++;
        genGate[pk] = { st: 'server', why: 'fix523-known', at: Date.now(), tries: (g && g.tries) || 0 };
        if (typeof f523.pullOnce === 'function') f523.pullOnce(pk, function(ok){ if (ok) gateStats.pullAdopted++; applyAll(); });
        return false;
      }
    } catch(e){}
    if (!f400.enabled()){ gateDeferLocal(pk, 'NS_PENDING'); return false; }   // ★iconS2   /* ns は fix400 自身の ensureNs(2.5 s / 6 s / visible) に任せる = 本 gate は network を増やさない */
    var url = ''; try { url = f400.urlFor(pk) || ''; } catch(e){ url = ''; }
    if (!url){ gateDeferLocal(pk, 'NO_URL'); return false; }   // ★iconS2
    genGate[pk] = { st: 'probing', at: Date.now(), tries: ((g && g.tries) || 0) + 1 };
    gateStats.probes++;
    gateProbe(url).then(function(status){
      if (status === 200){
        gateStats.s200++;
        genGate[pk] = { st: 'server', why: 'GET_200', at: Date.now(), tries: genGate[pk].tries };
        var f = gate523();
        if (f && typeof f.pullOnce === 'function') f.pullOnce(pk, function(ok){ if (ok) gateStats.pullAdopted++; retryServerUrl(pk); applyAll(); });
        else { retryServerUrl(pk); applyAll(); }
        return;
      }
      if (status === 404){
        gateStats.s404++;
        var f2 = gate523();
        var finish = function(ok){
          if (ok){ gateStats.pullAdopted++; genGate[pk] = { st: 'server', why: 'PULL_OK_AFTER_404', at: Date.now(), tries: genGate[pk].tries }; }
          else genGate[pk] = { st: 'ok404', why: 'GET_404', at: Date.now(), tries: genGate[pk].tries };
          applyAll();
        };
        if (f2 && typeof f2.pullOnce === 'function') f2.pullOnce(pk, finish); else finish(false);
        return;
      }
      gateDefer(pk, status ? ('HTTP_' + status) : 'NET_FAIL', (typeof status === 'number' && status) ? status : null);
      applyAll();
    });
    return false;
  }
  /* server 画像が実在すると分かった鍵: 以前 onerror で __av400fail が立った <img> にもう一度 server URL を試させる */
  function retryServerUrl(pk){
    try { var imgs = document.querySelectorAll('img[data-avpk]'); for (var i = 0; i < imgs.length; i++){ if (imgs[i].getAttribute('data-avpk') === pk) imgs[i].__av400fail = 0; } } catch(e){}
  }

  /* ★fix946 M3: 仮アイコンへ戻す（持ち主が変わった document／起動時の退避中） */
  function placeholder946(img){
    try { var nm = img.getAttribute('alt') || 'character'; var d = diceUrl(nm); if (img.getAttribute('src') !== d){ img.onerror = null; img.src = d; } } catch(e){}
  }

  function applyOne(img){
    if (__av2Doc() === true) return; 
    if (fenced946()){ placeholder946(img); return; }   // ★fix946 M3: 持ち主が変わった document では何も見せない
    var pk = img.getAttribute('data-avpk'); if(!pk) return;
    var info = jobInfo[pk] || {}; var name = info.name || img.getAttribute('alt') || 'character';
    // ★fix400: サーバーURL優先(iOSのIndexedDB地雷を回避)。fix400が有効かつns取得済み・当imgが未失敗なら
    //   <img src>=配信URL。読めなければonerrorで従来のローカル表示(cache/DiceBear)へ後方互換フォールバック。
    try {
      var f400 = window.__v292Dfix400;
      // ★fix403: このセッションで作った新画像(cache=data:)はサーバーURLより優先(↻の結果が即見える)
      var fresh403v = (typeof cache[pk]==='string' && cache[pk].indexOf('data:')===0) && (function(){ try { return localStorage.getItem('v292Dfix403Off')!=='1'; } catch(e){ return true; } })();
      // ★fix411: サーバー未反映のローカル新画像(pending台帳)もサーバーURLより優先(リロード後の巻き戻り防止)
      if (!fresh403v) { try { if (localStorage.getItem('v292Dfix411Off')!=='1'){ var pm411=JSON.parse(localStorage.getItem('v292Dfix402_pimg')||'{}'); if (pm411 && pm411[LS_PREFIX+pk]) { var pe411=persistGet(pk); if (pe411 && pe411.indexOf('data:')===0){ cache[pk]=pe411; fresh403v=true; } } } } catch(e){} }
      if (f400 && f400.enabled() && !img.__av400fail && !fresh403v) {
        var ss = f400.urlFor(pk);
        if (ss) {
          /* ★fix976（F1）: 端末に画像が無ければ、<img> の error を待たずに gate を走らせる（下の従来経路と同じ条件・同じ gate） */
          try {
            /* ★fix976 r2（2026-10-17・WebKit 再現で発見）: 未ログイン（anon）の端末では gate がサーバを確認せずに生成を許すので、
                 F1 を通すと「サーバに画像があるのに生成する」になる（端末にサーバの ns だけが残っている場合）。anon では F1 を使わない
                 （従来どおり、サーバ画像が読めなかった時だけ下の経路で判断する）。 */
            if (on976() && info.prompt && cache[pk] !== 'pending' && cache[pk] !== 'dice' && gateIdentity() !== 'anon'){
              var pe976 = persistGet(pk);
              if (!(pe976 && pe976.indexOf('data:') === 0)){
                var Fq976 = f946();
                if (!(Fq976 && Fq976.quarantining && Fq976.quarantining()) && genGateAllows(pk)){ cache[pk] = 'pending'; queue.push(pk); stats976.kicked++; pump(); }
              }
            }
          } catch(e976){}
          if (img.getAttribute('src') !== ss) {
            img.onerror = function(){ this.onerror = null; this.__av400fail = 1; try { var nm2 = this.getAttribute('alt') || (jobInfo[pk] && jobInfo[pk].name) || 'character'; var loc2 = cache[pk]; if (!(typeof loc2 === 'string' && loc2.indexOf('data:') === 0)) { var pe2 = persistGet(pk); loc2 = (pe2 && pe2.indexOf('data:') === 0) ? pe2 : ''; } this.src = loc2 || diceUrl(nm2); } catch(e){} };  // ★fix400c: 生成経路に落とさずローカル(cache/persist)→DiceBearへ。再生成による絵柄変化を防止。
            img.src = ss;
          }
          return;
        }
      }
    } catch(e){}
    var c = cache[pk];
    if(typeof c==='string' && c.indexOf('data:')===0){ if(img.getAttribute('src')!==c){ img.onerror=null; img.src=c; } return; }
    if(c==='dice'){ var d=diceUrl(name); if(img.getAttribute('src')!==d){ img.onerror=null; img.src=d; } return; }
    if(c!=='pending'){
      var pe=persistGet(pk);
      if(pe && pe.indexOf('data:')===0){ cache[pk]=pe; if(img.getAttribute('src')!==pe){ img.onerror=null; img.src=pe; } return; }
      try { var Fq = f946(); if (Fq && Fq.quarantining && Fq.quarantining()){ placeholder946(img); return; } } catch(eq){}   // ★fix946 M3: 起動時の退避／復帰が終わるまで描かない（戻ってくる絵を描き直さない）
      if(info.prompt && genGateAllows(pk)){ cache[pk]='pending'; queue.push(pk); pump(); }  // promptが無いキーは生成しない（legacy URL待ち）/ ★sp24: gate が definitive 404 を確認するまで生成しない
    }
    // pending中: legacy pollinations を読ませない（DiceBearを仮表示）
    var dp=diceUrl(name);
    var cur=img.getAttribute('src')||'';
    if(cur.indexOf('image.pollinations.ai')>=0 || !cur){ img.onerror=null; img.src=dp; }
  }

  function fixImg(img){
    if (__av2Doc() === true) return; 
    var src = img.getAttribute('src') || '';
    // v292Dfix209: legacy URLは src でなく data-av-legacy 属性でも運べる（ブラウザにfetchさせず
    //   プロンプト/seedだけ受け取る＝ロード時402の根絶。書き手側はfix66 buildCard等）。
    var legacy209 = img.getAttribute('data-av-legacy') || '';
    var carrier = (src.indexOf('image.pollinations.ai') >= 0) ? src
                : (legacy209.indexOf('image.pollinations.ai') >= 0 ? legacy209 : '');
    // v292Dfix199c: 会話ログはimg要素を使い回すため、altが変わったらタグを付け替える
    //   （旧: ミリアのタグが残ったimgがカエデに再利用され、カエデのカードにミリアの絵が出た）
    var alt0 = img.getAttribute('alt') || '';
    var pk0 = img.getAttribute('data-avpk');
    if(pk0 && alt0){
      var expect = keyFor(alt0);
      if(pk0 !== expect){
        img.setAttribute('data-avpk', expect);
        if(!jobInfo[expect]){
          if(carrier && isSquareAvatar(carrier)){
            jobInfo[expect] = { prompt: promptOf(carrier), model: modelOf(carrier), seed: seedOf(carrier), name: alt0 };
          } else {
            jobInfo[expect] = { name: alt0 };   // prompt未取得: legacy URL が来るまで生成しない
          }
        }
      }
    }
    if(img.getAttribute('data-avpk')){
      // v292Dfix199f: 「プロンプト変化で自動再生成」は廃止。
      //   主人公アバターは2系統のコードが【別々のプロンプト】を出すため、自動再生成が
      //   A↔Bの無限ループになり（点滅・402嵐・pollen消費）危険だった。
      //   説明変更後の作り直しは ↻ボタン（regenFor）だけで行う。
      applyOne(img); return;
    }
    if(!carrier) return;
    if(!isSquareAvatar(carrier)) return;
    var name = img.getAttribute('alt') || 'character';
    var pk = keyFor(name);
    if(!jobInfo[pk]) jobInfo[pk] = { prompt: promptOf(carrier), model: modelOf(carrier), seed: seedOf(carrier), name: name };
    img.setAttribute('data-avpk', pk);
    applyOne(img);
  }

  function applyAll(){
    if (__av2Doc() === true) return; 
    try{ var imgs=document.getElementsByTagName('img'); for(var i=0;i<imgs.length;i++){ if(imgs[i].getAttribute('data-avpk')) applyOne(imgs[i]); } }catch(e){}
    // ★fix421: 会話ログのアバター(src焼き込み・data-avpk無し)にも再生成結果を即時反映。
    //   条件を「ログカード内のimg+alt一致+cacheに新data:URLあり」に絞り、他モジュールの画像に触れない。
    try{
      var logs=document.querySelectorAll('.v292-dlg-card img[alt], .dlg-av img[alt]');
      for(var L=0; L<logs.length; L++){
        var im=logs[L]; if (im.getAttribute('data-avpk')) continue;
        var al=im.getAttribute('alt')||''; if(!al) continue;
        var pkL=keyFor(al); var cv=cache[pkL];
        if (cv && typeof cv==='string' && cv.indexOf('data:')===0 && im.src!==cv) im.src=cv;
      }
    }catch(e){}
  }
  var lastStyle = artStyle();
  function sweep(){
    try{
      // 🖌画風が変わったら、タグを外して features.js に新styleのURLを再適用させる（新キーで再生成）
      var st = artStyle();
      if(st !== lastStyle){
        lastStyle = st;
        var tagged=document.querySelectorAll('img[data-avpk]');
        for(var t=0;t<tagged.length;t++){ tagged[t].removeAttribute('data-avpk'); try{ tagged[t].src=''; }catch(e){} }
      }
      var imgs=document.getElementsByTagName('img');
      for(var i=0;i<imgs.length;i++) fixImg(imgs[i]);
    }catch(e){}
  }

  // ↻ 再生成: features.js と同じクリック検知で、このキャラのキャッシュを破棄して作り直す
  function regenFor(name){
    if (__av2Doc() !== false) return; 
    if(!name) return;
    if (fenced946()) return;                         // ★fix946 M3
    var pk=keyFor(name);
    // v292Dfix524: フライトロック。同一キャラの↻連打/多重発火を2秒デバウンス(二重生成・二重課金防止・persist/putimg一回)。
    try { var _n524=Date.now(); if(!regenFor.__lock524) regenFor.__lock524={}; if(regenFor.__lock524[pk] && (_n524 - regenFor.__lock524[pk] < 2000)){ try{ console.log('[v292Dfix524] regen debounced', pk); }catch(e){} return; } regenFor.__lock524[pk]=_n524; } catch(e){}
    try { if (localStorage.getItem('v292Dfix403Off')!=='1') freshSeed403[pk]=1; } catch(e){}   // ★fix403: 明示↻は新seed
    // ★fix767: 明示↻＝「同じ見た目のまま別の絵」。fix766 On かつ record 有りのときだけ variantIndex++。
    try { var a766r=window.__v292Dfix766, r767r=window.__v292Dfix767; if (a766r&&a766r.__armed&&a766r.on()&&r767r&&r767r.__armed&&a766r.get(name)) r767r.bumpVariant(name); } catch(e){}
    var rec=null; try { rec=JSON.parse(localStorage.getItem('v292avrec_'+pk)||'null'); } catch(e){}  // ★fix403b: レシピ取得
    // ★fix197 H-3(2026-07-11): 旧画像を生成成功まで保持(生成失敗時に復元)。persistDelは即時に行わない。
    try { var _pv=persistGet(pk); if(_pv && _pv.indexOf('data:')===0) regenPrev[pk]=_pv; } catch(e){}
    delete cache[pk]; delete jobInfo[pk];
    if (rec && rec.p && localStorage.getItem('v292Dfix403Off')!=='1') {
      // ★fix403b: レシピがあればcarrier(legacy URL)を待たずに直接生成キューへ(キャラ一覧からの↻の根治)
      jobInfo[pk] = { prompt: rec.p, model: rec.m||'flux', seed: (rec.s!=null?rec.s:null), name: name };
      cache[pk] = 'pending'; queue.push(pk); pump();
      return;   // imgのdata-avpk/srcは触らない(生成完了時のapplyAllが差し替える。fix403で新画像がサーバーURLより優先表示)
    }
    // ★fix403c(2026-07-11): レシピが無いキャラの一覧↻。buildPrompt412で現在のキャラ設定+世界観から
    //   プロンプトを合成できたら、carrier(legacy URL)を待たず直接生成キューへ(新seed=先頭で立てたfreshSeed403)。
    //   成功時 genOne が初回レシピ(v292avrec_)を新規保存する。OFF=v292Dfix403cOff='1'(=従来どおりcarrier待ちで不発)。
    if (localStorage.getItem('v292Dfix403Off')!=='1' && localStorage.getItem('v292Dfix403cOff')!=='1') {   // ★fix197 H-1: 親(403)OFFで子(403c)も止める
      var p412c=''; try { p412c=buildCurrentAppearancePrompt(name)||''; } catch(e){}   // ★fix197 H-2: 412Offでも403cは生きる(素材合成本体を直接)
      if (p412c) {
        jobInfo[pk] = { prompt: p412c, model: 'flux', seed: null, name: name };
        cache[pk] = 'pending'; queue.push(pk); pump();
        return;
      }
    }
    // ★fix197 H-3: 生成しない経路(carrier待ち=不発)は旧挙動どおり旧画像を破棄。
    try { persistDel(pk); delete regenPrev[pk]; } catch(e){}
    // レシピが無くbuildCurrentAppearancePromptも空: 従来どおりimgのdata-avpk除去+src=''(carrier待ち=不発)
    try{
      var imgs=document.querySelectorAll('img[data-avpk]');
      for(var i=0;i<imgs.length;i++){ if((imgs[i].getAttribute('alt')||'')===name){ imgs[i].removeAttribute('data-avpk'); try{ imgs[i].src=''; }catch(e){} } }
    }catch(e){}
  }
  try{
    document.addEventListener('click', function(ev){
      try{
        var t=ev.target; if(!t||!t.closest) return;
        var probe=t.closest('button,[role="button"],a')||t;
        var txt=(probe.textContent||'')+' '+((probe.getAttribute&&(probe.getAttribute('title')||probe.getAttribute('aria-label')))||'');
        if(txt.length>40) return;
        if(!/再生成|↻|↺|⟳|🔄/.test(txt)) return;
        var card=t.closest('.npc-card')||t.closest('.v100-clean')||t.closest('[class*="card"]')||t.parentNode;
        var nm=''; var img=card&&card.querySelector?card.querySelector('img[alt]'):null;
        if(img) nm=(img.getAttribute('alt')||'').trim();
        if(!nm&&card&&card.querySelector){ var ni=card.querySelector('input[type="text"]'); if(ni) nm=(ni.value||'').trim(); }
        if(nm) setTimeout(function(){ regenFor(nm); }, 300);
      }catch(e){}
    }, true);
  }catch(e){}

  /* ★fix946 M3: 持ち主が変わったら、この document の表示キャッシュ・待ち行列を捨てて仮アイコンへ戻す
     ★iso1(2026-10-14): genGate は空にしない。probe（GET /img）の応答処理が genGate[pk].tries を読むため、fence が
       probe の途中で起きると TypeError（unhandled rejection）になっていた（PROD_IMGISO1 qa/gate_fence.js で再現）。
       fence 後の document は生成も表示もしない（pump・applyOne・regenFor が止まる）ので、gate の記憶が残っても使われない。 */
  try {
    var F946f = window.__v292Dfix946;
    if (F946f && F946f.__armed && typeof F946f.onFence === 'function') F946f.onFence(function(){
      cache = {}; jobInfo = {}; queue = []; regenPrev = {}; freshSeed403 = {};
      try { var imgs = document.getElementsByTagName('img'); for (var i = 0; i < imgs.length; i++){ var im = imgs[i]; if (im.getAttribute('data-avpk')) placeholder946(im); } } catch(e){}
      try { var logs = document.querySelectorAll('.v292-dlg-card img[alt], .dlg-av img[alt]'); for (var L = 0; L < logs.length; L++) placeholder946(logs[L]); } catch(e){}
      try { var V = window.__v292Dfix889; if (V && typeof V.relock === 'function') V.relock(); } catch(e){}   // 隠した物語の object URL（L13）を取り消す
    });
  } catch(e){}

  function start(){
    try{
      var obs=new MutationObserver(function(muts){
        // A delivery already sees the DOM after all insertions in this batch.
        var scanned=false, combine=false;
        if(muts.length>1){
          try { combine=localStorage.getItem('v292DfixAVBATCH1Off')!=='1'; } catch(_){}
        }
        for(var i=0;i<muts.length;i++){ var m=muts[i];
          if(m.type==='attributes' && m.target && m.target.tagName==='IMG'){ fixImg(m.target); }
          else if(m.addedNodes && m.addedNodes.length && (!combine || !scanned)){
            scanned=true;
            sweep();
          }
        }
      });
      obs.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});
      window.__v292Dfix199Observer=obs;
    }catch(e){}
    setInterval(sweep, 1500);
    sweep();
    try{ console.log(TAG,'loaded (pollKey='+(pollKey()?'set':'none')+', style='+artStyle()+')'); }catch(_){}
  }
  if(document.readyState==='loading'){ document.addEventListener('DOMContentLoaded', start); } else { start(); }

  window.__v292Dfix197 = { sweep: sweep, fixImg: fixImg, diceUrl: diceUrl, pollKey: pollKey, regenFor: regenFor, buildPrompt412: buildPrompt412, buildCurrentAppearancePrompt: buildCurrentAppearancePrompt, restorePreviousOrDice: restorePreviousOrDice,
    // v292Dfix209: 書き手(fix66等)が初期srcに使うキャッシュ済みdata:URLの取得口
    keyFor: keyFor,
    /* ★fixRC: 候補を採用したときだけ使う書き込み口（サーバの CAS 成功後に呼ぶ）。fence 中は書かない */
    adoptLocal: function(pk, d){ try { if (fenced946() || !pk || String(d||'').indexOf('data:') !== 0) return false; cache[pk] = d; persistSet(pk, d); applyAll(); return true; } catch(e){ return false; } },
    artStyleNow: function(){ return artStyle(); },
    canonName: canonName,   // ★fix424: 検証口(呼称→正名)
    resolveVariant764: resolveVariant764,   // ★fix764: 検証口(字形差→登録済み表示形・icon局所)
    __test_state: function(name){ try{ var pk=keyFor(name); var c=cache[pk]; return { pk:pk, pending:(c==='pending'), dice:(c==='dice'), dataUrl:(typeof c==='string'&&c.indexOf('data:')===0), queued:(queue.indexOf(pk)>=0), hasJob:!!jobInfo[pk], jobPrompt:(jobInfo[pk]&&jobInfo[pk].prompt)||'', gate: genGate[pk] || null }; }catch(e){ return null; } },
    /* ★sp24/H-2: 生成 gate の観測口（read-only） */
    genGate: function(){ var o = {}; for (var k in genGate) o[k] = genGate[k]; return { keys: o, stats: JSON.parse(JSON.stringify(gateStats)), genCount: genCount, f976: { on: on976(), kicked: stats976.kicked, nonImage200: stats976.nonImage200 }, f978: { on: on978(), sends: stats978.sends, waits: stats978.waits, waitCapped: stats978.waitCapped }, iconS2: s2On197(), s2stats: JSON.parse(JSON.stringify(s2stats197)), avProv: prov0On(), provStats: JSON.parse(JSON.stringify(prov0stats)) }; },
    cachedFor: function(name){ try{ if (fenced946()) return ''; var pk=keyFor(name); var c=cache[pk]; if(typeof c==='string'&&c.indexOf('data:')===0) return c; var p=persistGet(pk); return (p&&p.indexOf('data:')===0)?p:''; }catch(e){ return ''; } },
    /* ★fix579: 削除候補の列挙に Object.keys(localStorage) を使わない。
       ラッパが localStorage.removeItem = wrapped と代入するため、**メソッド名が own property として
       列挙される**（実機で removeItem/getItem/setItem が「キー」として出た）。
       正規の length + key(i) で列挙する。★列挙してから消す（列挙中に消すと添字がずれる）。 */
    clearCache: function(){
      try{
        var ks=[];
        for(var i=0;i<localStorage.length;i++){ var k=localStorage.key(i); if(k && k.indexOf('v292av')===0) ks.push(k); }
        ks.forEach(function(k){ try{ localStorage.removeItem(k); }catch(e){} });
      }catch(e){}
      cache={}; jobInfo={};
    } };
  window.__v292Dfix199 = window.__v292Dfix197;
})();
