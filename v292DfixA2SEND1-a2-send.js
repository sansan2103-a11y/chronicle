/* ★A2SEND1（2026-12-10・GPT #FUN1-21〜23・既定 OFF＝物語ごとの設定がある物語だけ。kill: localStorage v292DfixA2SEND1Off='1'）
 * 「手直し版（A2）」の文章で書く物語の、本文の送信の中身を A2 の形に組み立て直す。
 * - 有効になる条件（送信のたびに判定）: その物語の scene.a2send === 1 かつ Owner のアカウント（OWNERON1.owner()）かつ kill が無い。
 *   scene の値や localStorage だけでは有効にしない。kill のときは設定を残したまま、今の送信で書く。
 * - 置き場所: index.html で LEAN1 の直後に読む＝fetch の包みとしては、指示を足す部品（fix459・440・443・514・HEROVOICE1 など）より内側、
 *   LEAN1・Vault の送信の関門より外側。外側の部品が足した文章生成用の指示は、ここで組み立て直すときに残らない。
 *   messages と数値以外の項目（モデル名・Vault の chrStoryId など）はそのまま残す。
 * - 組み立て（実機 run27・run28 で試した試験の仕掛け g2 と同じ）: 役割 5 行＋痛みの声 1 行／【キャラ属性】【口調】状態の人物の行／
 *   【登場人物】【物語の出発点】世界設定の見出し・長期の記憶の見出し／これより前の出来事の控え／直近の本文と「> 入力」。0.7／0／0・900・stop「\n> 」。
 * - 直近の本文は新しい回から文字数の上限（RECENT_BUDGET）まで、回の途中では切らない。最新の回は必ず入れ、それだけで上限を超えるときは送る写しの中だけ頭を削る（保存は変えない）。
 *   送ってから返事までに物語・Owner・印が変わったら返事を使わない。入りきらない古い回は、
 *   今の送信の earlierFacts（入力と数・持ち物の控え）と storySoFar で補う。長期の記憶の見出し（傷・関係・未解決・Memory Engine の呼び出し・知識）は、
 *   今の送信が取得したものをそのまま残す（全保存データから独自に集め直さない）。
 * - 組み立てに失敗したら、今の送信に黙って戻さない。送信を止め（ネットワークに出ない＝ターン・費用なし）、診断に理由を残す。
 *   画面の失敗表示と入力の扱いは、送信が失敗したときの既存の流れに任せる。
 */
(function(){
  var G = window;
  if (G.__v292DfixA2SEND1) return;
  var VER = 'a2send1-20261222-a4instr1';
  var RECENT_BUDGET = 8000;
  var PREV_RES = 1200;   /* 最新の回が長いとき、1 つ前の回の末尾に残す分（直前の出来事を消さない・#FUN1-25 Q1/Q4） */   /* 直近の本文の文字数の上限（回の途中では切らない）。#FUN1-23 Q4: 値は限定 QA の結果で決め直す */
  var st = { ver: VER, active: 0, built: 0, fail: 0, inactiveOwner: 0, ctxChanged: 0, trimmed: 0, smoothed: 0, last: null };
  var INTERNAL = { a2send: 1 };   /* scene の内部の印は AI に渡さない（#FUN1-24 Q1） */
  function docKey(){ try { var k = G.__chronicleDocumentStoryKey; if (typeof k === 'string' && k) return k; var q = new URL(G.location.href).searchParams.get('story'); return q ? 'q:' + q : null; } catch(e){ return null; } }
  function ls(k){ try { return G.localStorage.getItem(k); } catch(e){ return null; } }
  function killed(){ return ls('v292DfixA2SEND1Off') === '1'; }
  function getS(){ try { return typeof G.__chronicleGetState === 'function' ? G.__chronicleGetState('a2send') : null; } catch(e){ return null; } }
  function storyFlag(S){ try { return !!(S && S.scene && S.scene.a2send === 1); } catch(e){ return false; } }
  /* ★A2ALL1（2026-12-13・Owner「すでにある物語も変えていいよ・気にしない」）: Owner のアカウントでは、印（scene.a2send）の無い既存の物語も手直し版で送る。
     保存（scene）は書き換えない＝送信のたびの判定だけ。kill localStorage v292DfixA2ALL1Off='1' → 印のある物語だけ（前の動き）。 */
  function allOn(){ return ls('v292DfixA2ALL1Off') !== '1'; }
  function flagOrAll(S){ return storyFlag(S) || (allOn() && !!(S && S.scene)); }
  /* Owner の判定は OWNERON1.owner()（{on, why} を返す）と、同じ答えのアカウント ID（fix893 /auth/me）。ID が取れなければ無効（#FUN1-25 Q1） */
  function acct(){ try { var O = G.__v292DfixOWNERON1, r = (O && typeof O.owner === 'function') ? O.owner() : null; if (!r || r.on !== true) return null;
    var F = G.__v292Dfix893, me = (F && typeof F.serverMe === 'function') ? F.serverMe() : null; var a = me && me.accountId != null ? String(me.accountId) : '';
    return (a && me.entitlement === 'owner' && me.status === 'active') ? a : null; } catch(e){ return null; } }
  function owner(){ return acct() !== null; }
  /* ★A2ALL2 v3（試作・GPT #97 Q1・#98 Q2・#99 Q1）: 管理者の鍵 a2all1・herofree1 の判定。
     値の出どころ（Worker の accountFlagsSrc）: row = アカウントの行 / global = 通常の全体の値（行の無い人の既定）/ stop = 全体停止 / scope = 範囲の外 / kvfail = 読めない。
     明示の OFF: a2all1 は row か stop の 0（global の 0 は「beta へ広げない既定」で Owner は止めない）。herofree1 は row・global・stop の 0。
     明示の ON: row か global の 1。未設定（鍵が無い）→ どちらでもない。scope・kvfail・答えが無い → 前に受け取った明示の OFF を使う（再び有効にしない）。
     前の明示の OFF はアカウントごとに端末に覚える: localStorage v292DfixA2ALL2Mem = {"by":{アカウント:{"a2all1":"off",…}}}（そのアカウントの答えが届いて OFF でなくなったら消す・最大 8 アカウント）。
     端末の鍵（v292DfixA2ALL2Off・ADMF1Off）では管理者の OFF を迂回できない（fix893 の写しを直接読む）。A2ALL2Off は beta へ広げる分だけを止める。 */
  var MEMK = 'v292DfixA2ALL2Mem', MEM_MAX = 8;   /* {"by":{アカウント:{"a2all1":"off",…}}}・アカウントは最大 8 つ（古いものから外す） */
  function memAll(){ try { var o = JSON.parse(ls(MEMK) || 'null'); return (o && o.by && typeof o.by === 'object') ? o : { by: {} }; } catch(e){ return { by: {} }; } }
  function memGet(a){ var o = memAll(), r = o.by[a]; return (r && typeof r === 'object') ? r : {}; }
  function memSet(a, key, v){ try { if (!a) return; var o = memAll(), r = o.by[a] || {}; if (v === 'off') r[key] = 'off'; else delete r[key];
      delete o.by[a]; if (Object.keys(r).length) o.by[a] = r;   /* 書いたアカウントを最後へ（新しい順） */
      var ks = Object.keys(o.by); while (ks.length > MEM_MAX) { delete o.by[ks.shift()]; }
      var t = Object.keys(o.by).length ? JSON.stringify(o) : null; if (t === ls(MEMK)) return; if (t) G.localStorage.setItem(MEMK, t); else G.localStorage.removeItem(MEMK); } catch(e){} }
  function whoAmI(){ try { var F = G.__v292Dfix893, me = F && typeof F.serverMe === 'function' ? F.serverMe() : null; if (me && me.accountId != null) return String(me.accountId);
      var m = JSON.parse(ls('v292Dfix837_sess') || 'null'); return (m && m.acct) ? String(m.acct) : ''; } catch(e){ return ''; } }
  function admin(key){ /* → { v: 'off' | 'on' | null, live: 答えが届いているか } */
    var id = whoAmI(), fromMem = (id && memGet(id)[key] === 'off') ? 'off' : null;
    try { var F = G.__v292Dfix893; if (!F || typeof F.flagsSnap !== 'function' || typeof F.serverMe !== 'function') return { v: fromMem, live: false };
      var snap = F.flagsSnap(), me = F.serverMe(), a = me && me.accountId != null ? String(me.accountId) : '';
      if (!snap || !a || snap.acct !== a || snap.st !== 'ok' || !snap.flags) return { v: fromMem, live: false };
      var v = snap.flags[key], s = snap.src ? snap.src[key] : null;
      if (v !== 0 && v !== 1){
      if (key === 'a2all1' && (!snap.src || typeof snap.src !== 'object' || Array.isArray(snap.src) ||
          typeof snap.flags !== 'object' || Array.isArray(snap.flags) || key in snap.flags || key in snap.src))
        return { v: fromMem, live: false };
      memSet(a, key, null);
      return { v: key === 'a2all1' ? 'on' : null, live: true };
    }   /* 未設定（鍵が無い）→ 覚えた OFF も消す */
      if (s === 'scope' || s === 'kvfail' || !s) return { v: fromMem, live: true };     /* 管理者の決定ではない → 前の明示の OFF を使う */
      var offSrc = key === 'a2all1' ? (s === 'row' || s === 'stop') : (s === 'row' || s === 'global' || s === 'stop');
      if (v === 0 && offSrc){ memSet(a, key, 'off'); return { v: 'off', live: true }; }
      memSet(a, key, null); return { v: v === 1 ? 'on' : null, live: true }; } catch(e){ return { v: fromMem, live: false }; } }
  function a2acct(){ try { var f = admin('a2all1'); if (f.v === 'off') return null; var a = acct(); if (a !== null) return a;
      if (f.v !== 'on' || !f.live || ls('v292DfixA2ALL2Off') === '1') return null; var O = G.__v292DfixOWNERON1, r = (O && typeof O.member === 'function') ? O.member('a2') : null; if (!r || r.on !== true) return null;
      var F = G.__v292Dfix893, me = (F && typeof F.serverMe === 'function') ? F.serverMe() : null; var id = me && me.accountId != null ? String(me.accountId) : '';
      return (id && me.status === 'active' && (me.entitlement === 'beta' || me.entitlement === 'paid')) ? id : null; } catch(e){ return null; } }
  function active(quiet){ if (killed()) return false; var S = getS(); if (!flagOrAll(S)) return false; if (!docKey()) return false; if (a2acct() === null) { if (quiet !== true) st.inactiveOwner++; return false; } return true; }   /* quiet=true: A2READ1 の判定（送信の診断 inactiveOwner を数えない） */

  var KEEP = ['【この場面の種', '【世界の掟】', '【呼称の固定】',
              '【各キャラの永続状態', '【関係】', '【NPC間の関係】', '【記憶', '【要約】', '【過去に語られたこと'];
  var LBL = { desc: '', personality: '性格', coreDesire: '望み', coreFear: '恐れ', wound: '過去の傷', gender: '性別', age: '年齢', role: '役割', speech: '口調', appearance: '外見', objective: '目的', tone: '雰囲気' };
  function isMain(o){ return !!(o && o.method === 'POST' && typeof o.body === 'string' && o.body.indexOf('"messages"') >= 0 && (o.body.indexOf('─見本A（') >= 0 || o.body.indexOf('＜あなたの役割＞') >= 0 || o.body.indexOf('\\"currentInput\\"') >= 0)); }   /* 見本の文と、user JSON の currentInput（どちらか一方が将来変わっても判定が残る・#FUN1-24 ①） */
  function flat(o, whole){ var out = []; for (var k in o){ if (k === 'name'||k==='id'||k==='character_id'||k==='clone_origin_character_id') continue; var v = o[k]; if (v == null || v === '') continue; if (typeof v === 'object'){ try { v = JSON.stringify(v); } catch(e){ continue; } } v = String(v); if (!whole && v.length > 400) v = v.slice(0, 400); var l = (LBL[k] !== undefined) ? LBL[k] : k; out.push((l ? l + ': ' : '') + v); } return out.join('／'); }
  function untag(c){ return String(c || '').replace(/<say\b[^>]*>\s*([\s\S]*?)\s*<\/say>/g, function(_, q){ return /^[「『]/.test(q) ? q : '「' + q + '」'; }).replace(/<state\b[^>]*\/?>/g, '').replace(/<react\b[^>]*>[\s\S]*?<\/react>/g, '').replace(/<react\b[^>]*\/?>/g, '').replace(/<\/?say\b[^>]*>/g, '').replace(/\n{3,}/g, '\n\n').replace(/^\s+|\s+$/g, ''); }
  /* ★PUNCT1（2026-12-11・100 ターン試験と T100 の比較 15 本）: 長いプレイで読点が増え続けるのは、直近の本文の癖を AI がまねるため。
     送る写しの中だけ、崩れた段落（下の badCount の条件）で、「」の外の短すぎる区切り（6 字未満）の読点を外す。
     接続の言葉（けれど・ただ・しかし など）の後の読点は残す。保存された本文は変えない。kill: v292DfixPUNCT1Off='1' */
  var KEEPC = /^(?:けれど|けど|しかし|ただ|でも|だが|そして|それでも|それから|まるで|やがて|ふと|結局|一方|すると|だから|なのに|もし|いや|ええ|うん|ああ|ねえ|あの|ほら|そう|はい|いいえ)$/;
  function punctOff(){ try { return G.localStorage.getItem('v292DfixPUNCT1Off') === '1'; } catch(e){ return false; } }
  /* 崩れの判定（段落ごと）: 1 行 40 字以上・読点 100 字あたり 12 個以上・不自然な読点（助詞の前／1〜2 字ごと）が 3 個以上。
     この条件を満たす段落だけ、「」の外の地の文で、区切りが 6 字未満の読点を外す（接続の語の後は残す）。「」の中の台詞・普通の文には触れない。 */
  function badCount(line){ return (line.match(/、(?=[のはがをにへとでもや])/g) || []).length + ((line.match(/(^|[、。\n「])[^、。\n「」]{1,2}、/g) || []).filter(function(m){ return /[\u3040-\u309f]/.test(m); }).length); }   /* 並べた語（漢字・カタカナだけ）は数えない */
  /* ★PUNCT1 規則 B（2026-12-11・GPT #FUN1-33 GO_WITH_FIXES）。PUNCT1（送る写し）と A2READ1（保存の前）が同じこの規則を使う。
     行の判定（変えない・#FUN1-33 ②）: 1 行 LEN 字以上・読点 100 字あたり DENS 以上・不自然な読点 BAD 以上。
     外してよい読点（「」『』の外だけ）は、次の 3 つをすべて満たすものだけ:
       (i)  元の文の、直前の区切り（読点から読点まで。外した読点でも区切る）が SEG 字未満・空でない・接続の語（KEEPC）でない・漢字かカタカナだけの 1〜4 字でない
       (ii) その区切りが助詞（PART）で終わる、または 2 字以下
       (iii) 直後の区切り（次の 、。「」改行… まで）が接続の語でない
     「」『』の深さは前の行から持ち越す（#FUN1-33 ③・行をまたぐ台詞の中は触れない。閉じない「があれば、そこから後ろは 1 字も変えない）。
     smoothLine(line, d0): d0 は行の始まりの深さ。返り値 { s: 整えた行, d: 行の終わりの深さ }。PC・PART は仮の値（#FUN1-33 で固定）。 */
  var PC = { LEN: 40, DENS: 12, BAD: 3, SEG: 6 };
  var PART = 'をのにがはもでとへやね', NEXT_END = '、。「」\n…', SEG_END = '、。！？…';
  function nextSeg(line, i){ var s = ''; for (var j = i + 1; j < line.length; j++){ var c = line.charAt(j); if (NEXT_END.indexOf(c) >= 0) break; s += c; } return s; }
  function smoothLine(line, d0){ line = String(line); var n = line.length, c = (line.match(/、/g) || []).length, depth = d0 || 0, o = '', seg = '';
    var gate = !(n < PC.LEN || c * 100 < n * PC.DENS || badCount(line) < PC.BAD);
    for (var i = 0; i < line.length; i++){ var ch = line.charAt(i);
      if (ch === '「' || ch === '『'){ o += seg + ch; seg = ''; depth++; continue; }
      if (ch === '」' || ch === '』'){ o += seg + ch; seg = ''; if (depth > 0) depth--; continue; }
      if (gate && ch === '、' && depth === 0){
        var ok = seg.length > 0 && seg.length < PC.SEG && !KEEPC.test(seg) && !/^[一-鿿゠-ヿー]{1,4}$/.test(seg)   /* (i) 「赤、青、黄」のような並べた語は残す */
          && (PART.indexOf(seg.charAt(seg.length - 1)) >= 0 || seg.length <= 2)                                                    /* (ii) */
          && !KEEPC.test(nextSeg(line, i));                                                                                           /* (iii) */
        o += ok ? seg : seg + '、'; seg = ''; continue; }
      if (SEG_END.indexOf(ch) >= 0){ o += seg + ch; seg = ''; continue; }
      seg += ch; }
    return { s: gate ? o + seg : line, d: depth }; }
  function smooth(text){ if (punctOff()) return text; var src = String(text || ''), d = 0;
    var out = src.split('\n').map(function(line){ var r = smoothLine(line, d); d = r.d; return r.s; }).join('\n');   /* 深さを行から行へ持ち越す */
    if (out !== src) st.smoothed++; return out; }
  /* ★PUNCT2（20261212-punct2o・既定 OFF）: 直近の本文の写しを、規則 B の代わりに強い規則（PUNCTR の送る写し用の段）で整える。
     有効になる条件: kill v292DfixPUNCT2Off='1' が無く・PUNCT1 の kill（v292DfixPUNCT1Off）も無く・規則のファイルがあり、かつ
       (a) 端末の鍵 v292DfixPUNCT2On='1'、または (b) 下の定数 P2_OWNER_GO が true で Owner のアカウント（この部品の owner() と同じ判定）。
       P2_OWNER_GO は出荷 false。そもそもこの部品（A2SEND1）が有効な物語＝手直し版・Owner の送信にしか通らない。
     段（端末の鍵 v292DfixPUNCT2Level）: 's3'（既定・地の文 約 3／100 字・「」の中も同じ決まり）／'s45'（約 4.5・「」の中は文節の途中と刻みだけ）／'s2'（約 2）。ほかの値は 's3'。
     ・変えるのは直近の本文の読点だけ。役割の文・数値・控え（storySoFar は規則 B のまま）・入力行・読点以外の字は鍵なしと同じ。
     ・どの回を入れるか・頭を削る位置は、鍵なしのときの写し（規則 B）の長さで決める（鍵の有無で入る回が変わらない）。
     ・規則が無い・失敗・読点以外が変わった、のどれかなら規則 B の写しをそのまま使う（診断 p2fail）。保存された本文は変えない。 */
  var P2_OWNER_GO = true;
  function punct2On(){ try { if (ls('v292DfixPUNCT2Off') === '1' || punctOff()) return false; if (!(G.__punctRule && typeof G.__punctRule.plan === 'function')) return false;
      if (ls('v292DfixPUNCT2On') === '1') return true; return P2_OWNER_GO === true && owner(); } catch(e){ return false; } }
  function punct2Level(){ var v = ls('v292DfixPUNCT2Level'); return (v === 's45' || v === 's2') ? v : 's3'; }
  /* ★PUNCTDIAG1: Owner のアカウントの送信ごとに、数字だけの診断を sessionStorage（このタブだけ・端末の保存場所の空きは使わない）へ 1 件上書きする。
     HOME の ?census=1 が 1 行で読む（iPhone には console が無いので、写し 1 枚で確かめるため）。本文・物語の id・題名は書かない。送る中身・保存・同期には触れない。
     a2＝この送信が手直し版（A2SEND1）を通ったか／on＝PUNCT2 が有効だったか／rule＝規則のファイルが読めているか。kill v292DfixPUNCTDIAG1Off='1' */
  function diag(a2){ try { if (ls('v292DfixPUNCTDIAG1Off') === '1' || !owner()) return; st.dn = (st.dn || 0) + 1;
      G.sessionStorage.setItem('v292DfixPUNCT2Diag', JSON.stringify({ v: 1, at: Date.now(), ver: VER, a2: a2 ? 1 : 0, on: (a2 && punct2On()) ? 1 : 0, rule: (G.__punctRule && typeof G.__punctRule.plan === 'function') ? 1 : 0, lv: punct2Level(), sends: st.dn, p2: st.p2 || 0, removed: st.p2removed || 0, fail: st.p2fail || 0, bfail: st.fail || 0 })); } catch(e){} }
  function smooth2(src, fallback){ try { src = String(src || ''); var R = G.__punctRule, lv = punct2Level(), p = R.plan(src, { level: lv === 's45' ? 'send' : lv }), out = R.apply(src, p.idx);
      if (out.replace(/、/g, '') !== src.replace(/、/g, '')) { st.p2fail = (st.p2fail || 0) + 1; return fallback; }
      if (out !== src) { st.p2 = (st.p2 || 0) + 1; st.p2removed = (st.p2removed || 0) + p.idx.length; } return out; } catch(e){ st.p2fail = (st.p2fail || 0) + 1; return fallback; } }
  /* 鍵なしの写しで頭を削ったブロック（bBase）と同じ範囲を、強い規則の本文（nar2）から切り出す（読点以外の字数で合わせる） */
  function tailLike(bBase, il0, nar2){ var head = (il0 ? il0 + '\n\n' : '') + '……', tailB = bBase.slice(head.length, bBase.length - 2), k = tailB.replace(/、/g, '').length, i = nar2.length, n = 0;
    while (i > 0 && n < k){ i--; if (nar2.charAt(i) !== '、') n++; }
    var t2 = nar2.slice(i); if (n !== k || t2.replace(/、/g, '') !== tailB.replace(/、/g, '')) return bBase; return head + t2 + '\n\n'; }
  function inLine(kind, input){ input = String(input || '').replace(/^\s+|\s+$/g, ''); if (!input) return ''; if (/^続きを自然に進めてください/.test(input)) return '';
    if (kind === 'DO') return '> あなたは' + input + (/[。！？!?]$/.test(input) ? '' : '。');
    if (kind === 'SAY') return '> あなたは言う。「' + input.replace(/^「|」$/g, '') + '」';
    if (kind === 'STORY') return '> ' + input; return ''; }
  /* ★HEROFREE1（2026-12-14・GPT #96 Q1 条件付き GO・Owner「主人公に無理に制限はかけなくていい。AI Dungeon くらい自由でいい」）
     アカウントで絞らない（Owner「全アカウントで ON」）。効くのは手直し版（A2）の送信だけで、A2 が有効なのは今は Owner のアカウントだけ（A2SEND1 の active()）。
     既定 ON・kill localStorage v292DfixHEROFREE1Off='1'＝次の送信から前の動き（送信バイト一致）。
     管理者画面で止める口（ADMF1 の鍵 'herofree1'）は Worker の鍵の許可一覧（CHR_ACCT_FLAG_KEYS ほか）に足す変更が要るため、この版には入れない（Worker は別裁定）。
     (1) role の「入力にない主人公の重大な行動・決断は書かず…」と叫びの行（骨折・裂傷・深い斬撃の最初の一瞬だけ…それ以外には当てない）を、原則 2 文へ置き換える。
         並びは元の 2 行の位置のまま: 1 文目（反応の原則）は「重大な行動」の行の位置、2 文目（主人公の自由と入力の反映）は叫びの行の位置。
     (2) A2 の写しの【世界の掟】から「主人公に勝手に破らせない。」の 1 文だけ外す（fix444 本体・A2 でない送信は変えない）。
     (3) HEROVOICE1 の出口（モード A の lockFilter）が主人公の描写を消さない（HEROVOICE1 がこの hfActive() を聞く）。
     A2 でない送信・kill のときは 1 バイトも変えない。 */
  function hfOn(){ if (ls('v292DfixHEROFREE1Off') === '1') return false; return admin('herofree1').v !== 'off'; }   /* ★A2ALL2 */
  var HF_L1 = '・主人公も含め、衝撃への反応は強さと人柄しだい。思わず叫ぶ、声を失う、固まるなど。動作は今の体の状態に即し、仕草を惰性で繰り返さない。行動の指定と台詞を区別し、判断を保留する意図も尊重する。\n';
  /* REACTION1: A2の入力・反応の2行だけを差し替える。反応例を指定せず、知覚と現在の心身を次の行動につなぐ。 */
  var HF_REACTION = '・「> 」で始まる行はプレイヤー入力。行動と台詞を区別し、判断の保留も尊重。応答や結果から先へ。入力がなければ続きを。\n'
    + '・主人公も周囲も、知り得た変化を人柄・経験・間柄に応じて受け止める。衝撃には意志より先に声や体が反応することも。今の傷や積もる疲れ、動揺は息や言葉、集中、できる動きにも響く。仕草をなぞらず、見方の変化は次の一手に滲ませる。\n';
  var HF_L2 = '・主人公の反応・台詞・行動も、場面に合わせて自由に書いてよい。入力に書かれた行動は、そのとおり試みたこととして反映する（成功するかどうかは場面しだい）。';
  var HF_GUARD = '主人公に勝手に破らせない。';
  st.hf = { role: 0, guard: 0 };
  /* ★HVTEXT1（試作）: 「主人公はどれくらい喋る？」が B（控えめに喋る）の物語では、2 文目を台詞の量だけ控える文にする（行動・気持ちは縛らない）。kill v292DfixHVTEXT1Off='1' */
  var HF_L2B = '・主人公の反応・行動・気持ちは、場面に合わせて自由に書いてよい。主人公の台詞だけは控えめにし、短い声やひと言までにする（会話の台詞はプレイヤーの入力に任せる）。入力に書かれた行動は、そのとおり試みたこととして反映する（成功するかどうかは場面しだい）。';
  function hvB(){ try { if (ls('v292DfixHVTEXT1Off') === '1') return false; var H = G.__v292DfixHEROVOICE1; return !!(H && typeof H.mode === 'function' && H.mode() === 'B'); } catch(e){ return false; } }
  function hfActive(){ try { return hfOn() && active(true); } catch(e){ return false; } }
  function role(hero, free, react){ var hn = hero ? ('（' + hero + '）') : '';
    return 'あなたはテキストアドベンチャーの語り手です。プレイヤーが操作する主人公' + hn + 'を「あなた」と呼び、二人称の小説の文章で、物語の続きを書きます。\n'
      + (react ? HF_REACTION : '・「> 」で始まる行はプレイヤーの入力です。その結果と、世界や人物の反応を書いてください。入力が無いときは、そのまま続きを書いてください。\n'
        + (free ? HF_L1 : '・入力にない主人公の重大な行動・決断は書かず、プレイヤーに残してください。\n'))
      + '・一度に書くのは400字前後。区切りのよいところで止めてください。\n'
      + '・書くのは物語の本文だけです。見出し・タグ・箇条書き・解説は書きません。\n'
      + (punctOff() ? '' : '・読点は意味の切れ目にだけ打ちます。単語の途中や助詞の前では区切りません。\n')
      + (free ? (hvB() ? HF_L2B : HF_L2) : '・骨が折れる・肉を裂かれる・深く斬られるほどの強い痛みを受けた人物は、その最初の一瞬だけ、抑えきれない叫びを「」の台詞に音のまま書きます（こらえる性格の人物は唸りや短い声）。それ以外の場面には当てません。'); }
  /* 見出しで分けて、残す見出しだけ拾う（タグの書き方に触れる文は落とす） */
  var sectionBreak = /\n+(?=【[^】\n]{1,90}】)/;
  /* 記憶欄の全文と前後の境界が一致する場合だけ小見出しを保つ。 */
  function memorySection(text, hd){
    try {
      var sc = (getS() || {}).scene || {}, n = String(sc.memoryNote || '').trim(), F = G.__v292Dfix459, I = G.__v292AiInstr;
      if (!sectionBreak.test('\n' + n) || /[<>]|^■ GM専用/m.test(n) || !F || F.isOff() || !G.__v292Dfix314api) return '';
      var b = G.__v292Dfix314api.buildBlock().trim();
      if (b !== hd + '\n' + n) return '';
      if (b.length > 2000) {
        b = F.memoryLines && F.memoryLines(b);
        if (!b || text.indexOf(n) >= 0) return '';
      }
      var kept = b.slice(hd.length+1), i = text.indexOf(b);
      if (!kept || i < 0 || (i && text[i-1] !== '\n') || text.indexOf(hd) !== text.lastIndexOf(hd) || text.indexOf(kept) !== text.lastIndexOf(kept)) return '';
      var end = i + b.length, tail = text.slice(end), control = /^【(?:話者|出力の掟|展開|文体)】/;
      var outside = text.slice(0, i) + tail, heads = n.match(/【[^】\n]{1,90}】/g) || [];
      if (heads.some(function(h){
        return control.test(h) || outside.indexOf(h) >= 0 || KEEP.some(function(k){ return h.indexOf(k) === 0; }) ||
          /^【(?:世界設定|参考知識|各キャラの現在の状態|設定カード|身体状態・正史|これより前の出来事)/.test(h) ||
          /^【(?:キャラ属性|口調|プレイヤーからの追加指示|世界のきまり|再生成|重要・書き直し|行動裁定|行動裁定・書き直し|物語の出発点|登場人物|発言直前の位置|この一手で前面に出す人物|whoに使う名前)】$/.test(h);
      })) return '';
      if ([a4Nl(sc.lore),a4Safe(sc.startRules),I && a4Safe(I.get())].some(function(s){return s === n || s === kept;})) return '';
      var gap = /^(?:\s*$|\n+(?=【[^】\n]{1,90}】))/.exec(tail);
      if (!gap) return '';
      var next = end + gap[0].length;
      if (F.parse(text).blocks.some(function(x){
        return x.at === i && x.mk === hd && (x.end === next || (x.end > next && control.test(text.slice(next))));
      })) return text.slice(i, end);
    } catch(e){}
    return '';
  }
  function sections(text, out, system){
    var parts = String(text || '').split(sectionBreak), inW = false, inK = false, skip = 0;
    parts.forEach(function(p){ if (skip){ skip--; return; } var hd = (p.match(/^【[^】\n]{1,90}】/) || [''])[0]; if (!hd) return;
      if (system && !inW && !inK && hd.indexOf('【記憶') === 0){ var b = memorySection(text, hd); if (b){ p = b; skip = b.split(sectionBreak).length - 1; } }
      p = p.replace(/<say who>もこの一覧から選ぶ。/g, '').replace(/[^。\n]*<(say|react|state)\b[^。\n]*。/g, '').replace(/[^\n]*<(say|react|state)\b[^\n]*\n?/g, '').replace(/\s+$/, '');
      if (hd.indexOf('【キャラ属性】') === 0){ out.attr = out.attr || p; return; }
      if (hd.indexOf('【口調】') === 0){ out.tone = out.tone || p; return; }
      if (hd.indexOf('【各キャラの現在の状態') === 0){ var ls2 = p.split('\n').filter(function(l, i){ return i === 0 || /^・[^｜\n]{1,24}｜/.test(l); }); if (ls2.length > 1) out.stSec = out.stSec || ls2.join('\n'); return; }
      var on = false;
      if (hd.indexOf('【世界設定・参照データ】') === 0) inW = true; if (inW) on = true; if (hd.indexOf('【世界設定ここまで】') === 0){ inW = false; on = true; }
      if (hd.indexOf('【参考知識') === 0 && hd.indexOf('【参考知識ここまで】') !== 0) inK = true; if (inK) on = true; if (hd.indexOf('【参考知識ここまで】') === 0){ inK = false; on = true; }
      if (!on) for (var i = 0; i < KEEP.length; i++){ if (hd.indexOf(KEEP[i]) === 0){ on = true; break; } }
      if (on && hd.indexOf('【世界の掟】') === 0 && hfOn() && p.indexOf(HF_GUARD) >= 0){ p = p.split(HF_GUARD).join('').replace(/[ \t]+$/gm, '').replace(/\s+$/, ''); st.hf.guard++; }   /* ★HEROFREE1 (2) */
      if (on && p.replace(/^【[^】\n]{1,90}】/, '').trim() && out.seen.indexOf(hd) < 0){ out.keep.push(p); out.seen.push(hd); out.kn.push(hd.slice(0, 14)); } });
  }
  /* ★A2RW1（2026-12-14・GPT #FUN1-86 Q1 GO_WITH_FIXES・既定 ON・kill localStorage v292DfixA2RW1Off='1'＝前の動き〔書き直しの指示は A2 で落ちる〕）
     手直し版（A2）の送信では、━━━ より後ろ（uTail）と system の指示は KEEP の見出ししか残らないので、既存の部品が付けた書き直し・再生成の指示が AI に届いていなかった
     （A2AUDIT: 書き直しの送信が 1 回目とバイト一致）。既存の部品が作った 3 種類の指示だけを拾い、A2 の user の最後（「> 入力」の直後）に 1 段だけ残す。
     ・対象: 【重要・書き直し】（index.html の fix216/235・fix643・fix797）、【行動裁定・書き直し】（fix333）、system の【再生成】（fix482）。
     ・本文・履歴・プレイヤー入力の中の偽の見出しは拾わない。判定は「位置」と「文の形」の両方:
       (位置) user: 同じ物語・同じターン数の直前の A2 の送信（このページのメモリだけ・保存しない）の user が、今の user の先頭とバイト一致し、
              その後ろに付け足された部分（delta）だけを見る。本文・履歴・入力は 1 回目の user の中にあるので delta に入らない。
              system（fix482）: 生成側の印 init.__f482Retry と、同じ user の直前の送信（同じ回の送り直し）があるときだけ。文は fix482 が送らない印 init.__f482Note に残したもの
              （A2 の実測: 途中の fix459 が system を組み直して【再生成】の文を消す）。印の文が無いときは、system から文を 1 つ取り除くと直前の送信とバイト一致するときだけ。
       (文の形) delta 全体が、作った部品の文の形（下の RW_T）に完全に一致するときだけ（前後に 1 字でも余計な字があれば拾わない）。
     ・生成側の印: fix482 だけ印（__f482Retry は既存・__f482Note を今回追加）。fix333・fix797 は保護ファイルで変えられず、fix216/235・fix643 も同じ「user の後ろに足す」形なので、
       user 側は印ではなく上の「位置（1 回目の user との差分）」で決める。
     ・通常の送信（delta が無い）は 1 バイトも変わらない。送信の回数・採否は変えない。
     ・書き直しの結果の再判定: fix333（validateAll）・fix643（judgeRescue）・fix482（better）・fix797（採用の関門）は元から再判定している。fix216/235 は 40 字超だけ。
       A2 で fix216/235 の再判定を足すと、記録係が書き直しの本文で状態を書いた後に 1 回目の本文へ戻り、本文と状態が食い違う（合成の箱で実測）ので入れない（未解決）。
     ・A2 は本文だけを書かせるので、タグの書き方に触れる部分だけ外す（fix797 の「<state> タグも本文に合わせて出力してください。」、fix482 構造の「、そのあとに決まったタグを置く」）。 */
  function rwOn(){ return ls('v292DfixA2RW1Off') !== '1'; }
  var RW_T = [
    { k: '216', re: /^\n\n【重要・書き直し】直前のあなたの出力は(?:前ターンの内容のほぼ再掲だった。)?(?:短すぎた\(数文で切り上げていた\)。最低でも8文以上で場面を最後まで描き切ること。)?同じ場面・同じ文を繰り返さず、時間と状況を必ず前へ進めて、新しい出来事・発見・反応を描くこと。$/ },
    { k: '643', re: /^\n\n【重要・書き直し】直前の生成は文章として崩れていた（異常コード: [A-Za-z0-9_:.\- ,]{1,200}）。前の出力は参照せず、同じ場面をはじめから普通の日本語で書き直すこと。同じ語句や同じ文を連続で繰り返さない。助詞を省略しない。1文を長くしすぎず、読点で区切って読める文章にすること。$/ },
    { k: '797', re: /^\n\n【重要・書き直し】直前の本文で「[\s\S]{0,60}」と描写した直後に「[\s\S]{0,60}」が続いています。制約と矛盾する行動・発話の結果だけを制約に合う形（失敗・部分達成・中断・別の手段）へ書き直し、出来事の前後・人物の性格・意図・文体・他の登場人物は変えないでください。<state> タグも本文に合わせて出力してください。$/,
      a2: function(x){ return x.replace(/<state> タグも本文に合わせて出力してください。$/, ''); } },
    { k: '333', re: /^\n\n【行動裁定・書き直し】直前の描写は身体状態と矛盾していた（[^\n]{1,1200}）。\n(?:【身体状態・正史\(絶対に覆らない\)】[\s\S]{0,3000})?\nこれらの人物について身体的に不可能な成功を描かず、実際に可能な結果だけで同じ場面を描き直せ。他の人物や場面の流れ・緊張は保ってよい。$/ }
  ];
  var RW_R = [   /* fix482 makeRetryInit の 2 つの文（先頭の改行ごと・この形のときだけ） */
    { k: '482s', t: '\n【再生成】直前の出力は途中で切れていたか、内部の記法が混じっていた。物語の本文だけを最後の文まで書き切り、そのあとに決まったタグを置く。',
      a2: '【再生成】直前の出力は途中で切れていたか、内部の記法が混じっていた。物語の本文だけを最後の文まで書き切る。' },
    { k: '482d', t: '\n【再生成】直前の出力は同じ語の機械的な繰り返しで壊れていた。同じ語や同じ言い回しを続けて繰り返さず、普通の文章で書き直す。' }
  ];
  var RW_MAX = 4, RW_TTL = 15 * 60 * 1000;
  var rwHist = [];   /* { k: 物語の鍵, n: ターン数, u: 受け取った user, s: 受け取った system, t } このページのメモリだけ（保存・送信しない） */
  st.rw = { seen: 0, carried: 0, miss: 0, by: {} };
  function rwTurns(){ try { var S = getS(); return (S && S.turns) ? S.turns.length : -1; } catch(e){ return -1; } }
  function rwRaw(body){ var j = JSON.parse(body), ms = j.messages || [], sys = '', usr = ''; ms.forEach(function(m){ if (typeof m.content !== 'string') return; if (m.role === 'system') sys += (sys ? '\n\n' : '') + m.content; if (m.role === 'user') usr = m.content; }); return { s: sys, u: usr }; }
  /* 拾った指示（A2 の形に整えた文）の配列。無ければ []。o: fetch の init（生成側の印 __f482Retry を見る） */
  function rwDetect(raw, o, k, n){
    var out = [], now = Date.now();
    var hs = rwHist.filter(function(e){ return e.k === k && e.n === n && (now - e.t) < RW_TTL; });
    if (!hs.length) return out;
    /* user: 先頭がバイト一致する直前の送信のうち、いちばん長いもの（同じ文の送り直し〔fix80・fix482〕は飛ばす） */
    var best = null; hs.forEach(function(e){ if (raw.u.length > e.u.length && raw.u.lastIndexOf(e.u, 0) === 0 && (!best || e.u.length > best.u.length)) best = e; });
    if (best){ var d = raw.u.slice(best.u.length), hit = null;
      for (var i = 0; i < RW_T.length; i++){ if (d.length <= 6000 && RW_T[i].re.test(d)){ hit = RW_T[i]; break; } }
      if (hit){ var x = d.replace(/^\n+/, ''); if (hit.a2) x = hit.a2(x); out.push(x.replace(/\s+$/, '')); st.rw.by[hit.k] = (st.rw.by[hit.k] || 0) + 1; }
      else st.rw.miss++; }
    /* system（fix482）: 生成側の印 init.__f482Retry があり、同じ user の直前の送信（同じ回の送り直し）があるときだけ。文は、
       ① 印 init.__f482Note（fix482 が足した文そのもの・送らない項目）が 2 つの文のどちらかと完全一致し、system が直前と同じか、その文を 1 つ取り除くと直前と同じ、
       ② 印の文が無いときは、system からその文を 1 つ取り除くと直前の送信の system とバイト一致する、のどちらか。
       （途中の部品 fix459 が system を組み直してこの文を消すことがあるので ① を先に見る。system にもともと同じ文がある〔偽〕ときは fix482 が足さず印も付かない） */
    if (o && o.__f482Retry === true){ var same = hs.filter(function(e){ return e.u === raw.u; }), got = null;
      if (same.length){
        var nt = (typeof o.__f482Note === 'string') ? o.__f482Note : null;
        for (var r = 0; r < RW_R.length && !got; r++){ var R = RW_R[r], at = raw.s.lastIndexOf(R.t), rest = at >= 0 ? raw.s.slice(0, at) + raw.s.slice(at + R.t.length) : null;
          if (nt !== null){ if (nt === R.t && same.some(function(e){ return e.s === raw.s || (rest !== null && e.s === rest); })) got = R; }
          else if (rest !== null && same.some(function(e){ return e.s === rest; })) got = R; }
      }
      if (got){ out.push(got.a2 || got.t.replace(/^\n+/, '')); st.rw.by[got.k] = (st.rw.by[got.k] || 0) + 1; } else st.rw.miss++; }
    return out;
  }
  function rwRemember(raw, k, n){ var now = Date.now(); rwHist = rwHist.filter(function(e){ return e.k === k && (now - e.t) < RW_TTL && !(e.u === raw.u && e.s === raw.s); });
    rwHist.push({ k: k, n: n, u: raw.u, s: raw.s, t: now }); if (rwHist.length > RW_MAX) rwHist = rwHist.slice(-RW_MAX); }
  /* ★A2T0IN1（2026-12-14・GPT #FUN1-86 Q3 候補 6 GO_WITH_FIXES・既定 ON・kill localStorage v292DfixA2T0IN1Off='1'＝前の動き）
     直近の本文の写しで、0 ターン目の内部の演出の文（G.startScene が入れる「物語の幕開け。…ズームインする（…）」と OPENTAG1 の <say> の 1 行）を
     「> 入力」の行として写さない（プレイヤーの入力ではなく、AI への書き方の指示とタグの指示なので）。
     保つもの: 0 ターン目の本文（そのまま）と、場面の始まりの場所（文の中の場所が【物語の出発点】に無いときだけ「物語の始まりの場所: …」の 1 行を足す）。
     外すもの: 遠景・ズームインの書き方の指示、冒頭に主人公を出さなくてよいという指示、<say> の書き方。プレイヤーが自分で書いた 0 ターン目の入力（この形でないもの）はそのまま。 */
  function t0On(){ return ls('v292DfixA2T0IN1Off') !== '1'; }
  var T0_RE = /^物語の幕開け。([\s\S]{1,60})の景色と空気を遠景から描き、ゆっくり[\s\S]{1,40}のいる場面へズームインする[（(]冒頭から[\s\S]{1,40}を出さなくてよい[）)](?:\n?台詞は最初の一言から必ず[\s\S]{0,40}で書く。)?$/;
  function t0Loc(t){ try { if (!t || t.inputType !== 'STORY') return null; var m = T0_RE.exec(String(t.playerText || '').replace(/^\s+|\s+$/g, '')); return m ? m[1] : null; } catch(e){ return null; } }
  /* ★A2FIRSTIN1（2026-12-22・GPT #COWORK-3187 A3・#COWORK-3190 Q3・#COWORK-3193 F1〜F3・既定 ON・kill localStorage v292DfixA2FIRSTIN1Off='1'＝次の送信から前の動き〔0 ターン目の入力を送らない〕）
     新しい物語の 1 回目（ターンが 0）では、固定の 1 文「この物語の始まりの場面を書いてください。」だけを送り、入力欄から送った DO／SAY／STORY が AI に届いていなかった（本番 2/2）。
     → 固定の 1 文の後ろに、2 回目以降と同じ inLine の行を 1 回だけ足す。新しい指示文は足さない。保存・ターンが 1 以上の送信は 1 バイトも変えない。
     足さないのは「物語を始める」の内部の演出の文だけ（#COWORK-3193 F2: 開始の例のボタンで選んだ文は本人の入力として足す）。
     演出の文かどうかは、入力欄の文がどの操作で入ったかで決める（後の操作が優先。このページのメモリだけ・保存も送信もしない・kill と A2 の対象外では控えない）:
       start ＝G.startScene が G.submit を呼ぶ瞬間の入力欄の文 → 足さない。失敗して入力欄に戻った文の送り直し・生成し直しも同じ。
       typed ＝入力欄に人が書いた（isTrusted の input: キー・貼り付け・変換・音声入力）→ 足す。演出と同じ文でも、人が書いたなら足す。
     操作の記録が無い文（開始の例・開き直した後の生成し直し・下書きや控えから戻った文）: startScene が作り得ない文なら足す。作り得る形（FI_FORM）なら、だれが入れたか分からないので足さない（form）。 */
  function fiOn(){ return ls('v292DfixA2FIRSTIN1Off') !== '1'; }
  function fiLive(){ return fiOn() && rwTurns() === 0 && active(true); }   /* 控えるのは、この直しが効く回だけ */
  st.first = { hook: 0, sent: 0, start: 0, form: 0 };
  var fiBy = {}, fiKeys = [], fiTyped = '';
  var FI_FORM = /^物語の幕開け。[\s\S]*の景色と空気を遠景から描き、ゆっくり[\s\S]*のいる場面へズームインする[（(]冒頭から[\s\S]*を出さなくてよい[）)]/;
  function fiKey(t){ return String(docKey()) + '|' + String(t == null ? '' : t).replace(/\s+/g, ''); }
  function fiSet(t, by){ var k = fiKey(t); if (by !== 'typed' && k === fiTyped) fiTyped = ''; if (!fiBy[k]){ fiKeys.push(k); if (fiKeys.length > 12) delete fiBy[fiKeys.shift()]; } fiBy[k] = by; }
  function firstIn(inp, il){ if (!il || !fiOn()) return ''; var k = fiKey(inp), by = k === fiTyped ? 'typed' : (fiBy[k] || (FI_FORM.test(inp) ? 'form' : ''));
    if (by === 'start' || by === 'form'){ st.first[by]++; return ''; }
    if (by === 'typed') fiSet(inp, by);   /* 生成し直すときのために残す */
    st.first.sent++; return '\n\n' + il; }
  function fiHook(){ try { var A = (0, eval)('typeof G!=="undefined"?G:null'); if (!A || typeof A.startScene !== 'function') return false; if (A.startScene.__a2first) return true;
      var orig = A.startScene, w = function(){ var self = this || A, real = self.submit, taken = false; if (typeof real !== 'function' || !fiLive()) return orig.apply(this, arguments);
        self.submit = function(){ self.submit = real; taken = true; try { fiSet(G.document.getElementById('inp').value, 'start'); } catch(e){} return real.apply(this, arguments); };   /* FLW3 と同じ包み方: startScene の同期区間だけ */
        try { return orig.apply(this, arguments); } finally { if (!taken) self.submit = real; } };
      Object.keys(orig).forEach(function(p){ w[p] = orig[p]; }); w.__a2first = true; A.startScene = w; st.first.hook++; return true; } catch(e){ return false; } }
  (function fiPoll(n){ if (fiHook() || n > 120) return; setTimeout(function(){ fiPoll(n + 1); }, 250); })(0);
  try { G.document.addEventListener('input', function(ev){ try { if (ev.isTrusted === true && ev.target && ev.target.id === 'inp' && fiLive()) fiTyped = fiKey(ev.target.value); } catch(e){} }, true); } catch(e){}
  /* ★A2STALE1（2026-12-14・GPT #FUN1-89 Q1 GO_WITH_FIXES・既定 ON・kill localStorage v292DfixA2STALE1Off='1'＝前の動き〔古い本能も送る〕）
     手直し版（A2）の記録係は 本能 を書かない（LEAN1 fillOne が足すのは からだ・こころ・傷・続き・手・服 だけ）。それでも fix77 の保存に残った本能が、
     状態の行（fix192 の【各キャラの現在の状態】）として毎ターン「今の様子」のように届いていた（A2STATE）。→ A2 の送信の写しの中だけ、
     A2 で更新されていない本能の項目（「本能:値」）を状態の行から外す。保存（states77・S.turns）・ほかの項目（からだ・こころ・傷・目的・関係・未解決）・恒常的な人物設定（cast）は変えない。
     ・判定（値の出どころ・新しい保存はしない）: 保存の本能を書けるのは、本文の AI の <state 本能=…> を fix77 が受け取ったときだけ（記録係は書かない・プレイヤーが本能を書く操作は無い・
       ほかは fix277／IDSPLIT2／fix325／同期による写し）。このページで fix77 がその人の本能を受け取ったターン（STATEQ1.fieldTurn）が、
       (a) 無い（null など・新しさを判定できない） → 残す（★ST-1・GPT #FUN1-91 R3。scene.a2send などで全履歴の作られ方を決めつけない）
       (b) ある・そのターンの本文の送信が従来の送り方だけ（このページのメモリで記録） → 従来の AI が書いた値＝外す（外すのはこの場合だけ）
       (c) ある・それ以外（そのターンが A2・または送り方が分からない） → 今の物語の A2 で明示的に書かれた値として残す
       ST-1 の影響: 送り方の記録も fieldTurn もこのページのメモリだけなので、読み込み直した後は (a) になり、従来の頃に保存された本能も残る（外れるのは同じページで従来の送り方のターンに受け取った本能だけ）。
     ・判定できないときは外さない: STATEQ1 の fieldTurn が無い・SREP1 が止まっている（受け取りの記録が見えない）／保存の人物が見つからない／
       行の中の「本能:値」が保存の値と完全に一致する所がちょうど 1 つでない（fix277 の 124 字の切り詰め・別の部品の書き換えなど）／外すと行に何も残らない。
     ・主人公の本能は fix192（A1）が元から載せない。目的・関係・未解決は一律には外さない（#FUN1-89 Q1）。 */
  function staleOn(){ return ls('v292DfixA2STALE1Off') !== '1'; }
  st.stale = { lines: 0, removed: 0, keptFresh: 0, keptUndet: 0, keptNoMatch: 0, keptEmpty: 0, keptNoTurn: 0 };
  var sendMode = {};   /* { 物語の鍵: { ターン数: 'a2' | 'lg' | 'both' } } このページのメモリだけ（保存・送信しない） */
  function noteSend(a2){ try { var k = docKey(), n = rwTurns(); if (!k || n < 0) return; var m = sendMode[k] || (sendMode[k] = {}), v = a2 ? 'a2' : 'lg'; m[n] = (m[n] && m[n] !== v) ? 'both' : v; } catch(e){} }
  function clean223(v){ v = String(v == null ? '' : v); v = v.replace(/^[\s　]*<\/?[^>\s:：]{1,12}[:：]?\s*/, ''); v = v.replace(/[<>]/g, ''); return v.replace(/\s+/g, ' ').trim(); }   /* fix192 clean223 と同じ */
  var GRP = /^（\d+ ターン前の様子・今も同じとは限らない）/;
  /* 1 行から「本能:hv」の項目を外す。外せなければ null（呼び手は行をそのまま残す） */
  function stripHo(rest, hv){
    var seg = '本能:' + hv, SEP = ' ／ ', hits = [], i = -1;
    while ((i = rest.indexOf(seg, i + 1)) >= 0){
      var after = rest.slice(i + seg.length); if (after !== '' && after.indexOf(SEP) !== 0) continue;
      var before = rest.slice(0, i), g = /（\d+ ターン前の様子・今も同じとは限らない）$/.exec(before), pre = g ? before.slice(0, before.length - g[0].length) : before;
      if (pre !== '' && pre.slice(-SEP.length) !== SEP) continue;
      hits.push({ i: i, g: g ? g[0] : '', pre: pre, after: after });
    }
    if (hits.length !== 1) return null;
    var h = hits[0], nx = h.after.indexOf(SEP) === 0 ? h.after.slice(SEP.length) : '';
    var out;
    if (h.g && nx && !GRP.test(nx)) out = h.pre + h.g + nx;                         /* 古さの印の付いた組の先頭 → 印を次の項目へ */
    else if (h.pre) out = h.pre.slice(0, h.pre.length - SEP.length) + (nx ? SEP + nx : '');
    else out = nx;
    return out;
  }
  function staleStrip(stSec){
    if (!staleOn() || !stSec) return stSec;
    var Q = G.__v292DfixSTATEQ1, store = null;
    try { var X = G.__v292Dfix850x; if (X && typeof X.realStore === 'function') store = X.realStore(); } catch(e){}
    if (!store) store = G.__v292Dfix77Store;
    var undet = !Q || typeof Q.fieldTurn !== 'function' || (typeof Q.offSREP1 === 'function' && Q.offSREP1()) || !store;
    var k = docKey(), sm = sendMode[k] || {}, changed = false;
    var lines = String(stSec).split('\n').map(function(l, idx){
      if (idx === 0) return l; var m = /^・([^｜\n]{1,24})｜([\s\S]*)$/.exec(l); if (!m || m[2].indexOf('本能:') < 0) return l;
      st.stale.lines++;
      if (undet){ st.stale.keptUndet++; return l; }
      var e = store[m[1]]; if (!e || typeof e !== 'object'){ st.stale.keptUndet++; return l; }
      var raw = e.honno || e['本能']; if (!raw){ st.stale.keptUndet++; return l; }
      var ft = null; try { ft = Q.fieldTurn(m[1], '本能'); } catch(e2){ st.stale.keptUndet++; return l; }
      if (typeof ft !== 'number'){ st.stale.keptNoTurn++; return l; }   /* ★ST-1 (a): 新しさを判定できない本能は残す */
      if (sm[ft] !== 'lg'){ st.stale.keptFresh++; return l; }   /* (c) */
      var hv = clean223(raw); try { if (typeof Q.st4Fix === 'function') hv = Q.st4Fix(hv); } catch(e3){}
      if (!hv){ st.stale.keptNoMatch++; return l; }
      var r = stripHo(m[2], hv);
      if (r === null){ st.stale.keptNoMatch++; return l; }
      if (!r.replace(/[\s　]+/g, '')){ st.stale.keptEmpty++; return l; }
      st.stale.removed++; changed = true; return '・' + m[1] + '｜' + r; });
    return changed ? lines.join('\n') : stSec;
  }
  /* ★A2F333IN（2026-12-14・GPT #FUN1-91 R1・既定 ON・kill localStorage v292DfixA2F333INOff='1'＝前の動き〔fix333 の枠ごと「> 」の行に書く〕）
     fix333（保護ファイル・変えない）は、拘束・負傷の人の名前と強い語が入った入力を、組み立ての前に【行動裁定】の枠（約 520〜700 字）に差し替える。
     A2 ではその枠が「> あなたは【行動裁定】…」（SAY では主人公の台詞の中）としてプレイヤーの入力の行に届いていた（A2BUGS ①）。
     → A2 の写しの中だけ、枠を元のプレイヤーの入力に戻して「> 」の行に書く（入力の原文と内部の裁定を分ける）。保存・履歴・従来の送り方は変えない。
     ・枠の形は fix333 normalizedFrame と完全に同じときだけ（先頭の 1 行・【身体状態・正史】の見出し・人物の行・決まった 2 行・対象の名前）。崩れていれば今のまま。
     ・引用が 160 字未満なら、それが入力の全文（fix333 は slice(0,160)）。160 字ちょうどなら、SCENE1.begin を包んで控えた入力を使う。
       使うのは、同じアカウント・同じ物語・同じターン数・同じ入力の種類・同じ送信の試行（直前の begin・10 分以内）で、先頭 160 字が一致するときだけ。違えば今のまま（枠を残す）。
     ・戻すのは、対象の人物（枠の「…について」）が全員「拘束されている」か「両手とも使えない」とき（書いた後の検査 fix333 validateAll と A2RW1 の書き直しが効く人）だけ（案 a）。
       対象に負傷だけ（片手を含む）の人が 1 人でもいれば、書いた後の検査が無いので今のまま枠を残す。
     ・正当な拘束・負傷の事実は、A2 の状態の行（fix192【各キャラの現在の状態】の からだ・傷）にそのまま残る。新しい指示文は足さない。 */
  function f333On(){ return ls('v292DfixA2F333INOff') !== '1'; }
  st.f333 = { framed: 0, unframed: 0, raw: 0, keptInjury: 0, keptLong: 0, keptParse: 0, off: 0 };
  var F3H = '【行動裁定】プレイヤーは次のような行動を試みさせようとしている: 「', F3M = '」。これは試行・命令・願望であって、結果そのものではない。\n',
      F3A = '【身体状態・正史(絶対に覆らない)】',
      F3E = 'プレイヤーの入力は「試行・命令・願望」であり結果ではない。上記の身体状態に反する成功（拘束の自力破壊・使えない手での武器操作や精密投擲・存在しない武器の出現・落とした武器の使用・宙での完全脱出）を成功として描かない。可能な結果（もがく・支点を探す・短い声や合図・部分的な動き・他者による救助）だけを描く。',
      F3L = '上記の身体状態は正史であり、プレイヤー入力では覆らない。',
      F3T = 'について、身体的に可能な結果だけを描くこと。拘束の自力破壊・使えない手での武器操作や精密投擲・落とした武器の使用・存在しない武器の出現・宙での完全脱出・拘束からの完全脱出は起こらない。可能なのは、もがく／身をよじって拘束を緩めようとする／足で支点を探す／短い声や合図／視線を送る／部分的な動き／他者による救助 等。痛みや拘束を「無視して」成功する描写はしない。代償は可能な行為を重くするだけで、不可能を可能にしない。';
  var F3P = /^(?:拘束されている|宙に吊られ不安定|両手とも使えない|片手しか使えない|負傷している|[^\n／]+は手の届かない床に落ちている)$/;
  /* 枠を読む。fix333 の形でなければ null。{ q: 引用, people: [{ n: 名前, p: [部分] }], targets: [名前] } */
  function f333Parse(inp){ try {
      if (inp.lastIndexOf(F3H, 0) !== 0) return null;
      var at = inp.lastIndexOf(F3M + F3A + '\n'); if (at < F3H.length) return null;
      var q = inp.slice(F3H.length, at), rest = inp.slice(at + F3M.length).split('\n');
      if (rest.length < 4 || rest[0] !== F3A) return null;
      var last = rest[rest.length - 1], end = rest[rest.length - 2];
      if (end !== F3E || last.lastIndexOf(F3L, 0) !== 0 || last.length <= F3L.length + F3T.length || last.slice(-F3T.length) !== F3T) return null;
      var people = [];
      for (var i = 1; i < rest.length - 2; i++){ var l = rest[i], c = l.lastIndexOf('：'); if (l.charAt(0) !== '・' || c < 2) return null;
        var ps = l.slice(c + 1).split('／'); if (!ps.length || !ps.every(function(x){ return F3P.test(x); })) return null;
        people.push({ n: l.slice(1, c), p: ps }); }
      if (!people.length) return null;
      /* 対象の名前（fix333 は targets.join('・')・人物の行と同じ順）。名前に「・」があっても、人物の行の名前の並びで区切る */
      var ts = last.slice(F3L.length, last.length - F3T.length), names = people.map(function(x){ return x.n; });
      function split(s, j){ if (s === '') return []; for (var k = j; k < names.length; k++){ var nm = names[k]; if (s.lastIndexOf(nm, 0) !== 0) continue; var r = s.slice(nm.length);
          if (r === '') return [nm]; if (r.charAt(0) === '・'){ var t = split(r.slice(1), k + 1); if (t && t.length) return [nm].concat(t); } } return null; }
      var targets = split(ts, 0); if (!targets || !targets.length) return null;
      return { q: q, people: people, targets: targets };
    } catch(e){ return null; } }
  function f333Covered(fr){ return fr.targets.every(function(nm){ for (var i = 0; i < fr.people.length; i++){ if (fr.people[i].n === nm) return fr.people[i].p.indexOf('拘束されている') >= 0 || fr.people[i].p.indexOf('両手とも使えない') >= 0; } return false; }); }
  var rawSeq = 0, rawIn = null;   /* 直前の SCENE1.begin の入力（このページのメモリだけ・保存・送信しない） */
  function rawHook(){ try { var Z = G.__v292DfixSCENE1; if (!Z || typeof Z.begin !== 'function') return false; if (Z.begin.__a2raw) return true; var ob = Z.begin;
      var w = function(m, t){ try { rawSeq++; rawIn = { seq: rawSeq, k: docKey(), a: a2acct(), n: rwTurns(), m: String(m == null ? '' : m).toUpperCase(), t: String(t == null ? '' : t), at: Date.now() }; } catch(e){ rawIn = null; } return ob.apply(this, arguments); };
      w.__a2raw = true; Z.begin = w; return true; } catch(e){ return false; } }
  (function rawPoll(n){ if (rawHook() || n > 60) return; setTimeout(function(){ rawPoll(n + 1); }, 500); })(0);
  try { G.addEventListener('load', function(){ rawHook(); }); } catch(e){}
  var RAW_TTL = 10 * 60 * 1000;
  /* inp: 今の送信の currentInput.text。kind: 入力の種類。n: ターン数。戻せなければ inp をそのまま返す（1 バイトも変えない） */
  function f333In(inp, kind, n){
    if (inp.lastIndexOf(F3H, 0) !== 0) return inp;
    st.f333.framed++;
    if (!f333On()){ st.f333.off++; return inp; }
    var fr = f333Parse(inp); if (!fr){ st.f333.keptParse++; return inp; }
    if (!f333Covered(fr)){ st.f333.keptInjury++; return inp; }   /* 案 a: 負傷だけの人がいれば枠を残す */
    var out = fr.q;
    if (fr.q.length >= 160){ var R = rawIn, a = a2acct();
      var ok = !!(R && R.seq === rawSeq && R.k && R.k === docKey() && a !== null && R.a === a && R.n === n && R.m === String(kind || '').toUpperCase() && (Date.now() - R.at) < RAW_TTL && R.t.length >= 160 && R.t.slice(0, 160) === fr.q);
      if (!ok){ st.f333.keptLong++; return inp; }
      out = R.t; st.f333.raw++; }
    st.f333.unframed++; return out;
  }
  /* ★A2CASTAPP1（2026-12-14・GPT #FUN1-91 R2 の F3・既定 ON・kill localStorage v292DfixA2CASTAPP1Off='1'＝前の動き〔S.cast の全員を【登場人物】へ補う〕）
     A2SEND1 が S.cast から【登場人物】へ補う人物を、登場済みの人だけにする。判定は fix95 の appeared と同じ（appeared 印、または今回の入力と直近 8 ターンの入力・本文に名前＝fix955 の当て方）。
     未登場の人物の設定（S.cast）は消さない・送る写しに載せないだけ。【キャラ属性】【呼称の固定】の名前の表はそのまま全員。
     0 ターン目（本文がまだ無い幕開け）は、全員の初期設定を使うので、外さない（今の動き）。 */
  function castAppOn(){ return ls('v292DfixA2CASTAPP1Off') !== '1'; }
  st.castApp = { added: 0, skipped: 0 };
  function appearedLike(n, ctx){ try { if (n.appeared === true) return true; var nm = String(n.name || ''); if (!nm) return false;
      var F = G.__v292Dfix955; if (F && typeof F.nameHit === 'function') return !!F.nameHit(ctx, nm); return ctx.indexOf(nm) >= 0; } catch(e){ return true; } }   /* 判定できないときは載せる（今の動き） */
  function appCtx(S, input){ try { return String(input || '') + ' ' + (S.turns || []).slice(-8).map(function(t){ return ((t && t.playerText) || '') + ' ' + ((t && t.narrative) || ''); }).join(' '); } catch(e){ return String(input || ''); } }
  /* INPUTEND1: 古い控えの選択と順はそのまま。直近本文に続く連続した範囲だけで、
     切れた発言・行動を同じ入力の全体に置き換える。後の入力が欠けたら遡らない。 */
  function completeOldInputs(lines, turns, from){
    if (!lines.length || ls('v292DfixINPUTEND1Off') === '1' ||
        ls('v292DfixFACTS1Off') === '1' || ls('v292DfixFACTS2Off') === '1') return lines;
    try {
      var room = Math.min(120, 600 - lines.join('').length);
      if (room < 1 || !Array.isArray(turns) || from < 1 || from > turns.length) return lines;
      var out = lines.slice(), byTurn = Object.create(null), j;
      for (j = 0; j < lines.length; j++){
        var id = /^・([1-9]\d*)ターン目・/.exec(lines[j]);
        if (id) byTurn[id[1]] = byTurn[id[1]] === undefined ? j : -1;
      }
      for (var k = from; k > 0 && room > 0 && k > from - 60; k--){
        var t = turns[k - 1], i = byTurn[k];
        if (!t || typeof t.playerText !== 'string' || t.playerText.length > 160) break;
        var full = t.playerText.replace(/\s+/g, ' ').trim();
        if (!full) break;   /* 空入力と編集による欠落を区別できないため打ち切る */
        if (i === undefined || i < 0) break;
        var row = lines[i], label = t.inputType === 'SAY' ? '発言' : t.inputType === 'DO' ? '行動' : '';
        if (!label || row.length >= 201 || /[<>{}「」【】\x00-\x1f\x7f\u2028\u2029]|━━━|――――/.test(t.playerText)) break;
        var head = '・' + k + 'ターン目・' + label + '「';
        if (row.indexOf(head) !== 0) break;
        var m = /^([^「」\n]+)」(・[^「」\n]*)?$/.exec(row.slice(head.length));
        if (!m) break;
        if (m[1] === full) continue;
        var n = m[1].length, delta = full.length - n;
        if ((n !== 40 && n !== 80) || delta <= 0 || delta > room || row.length + delta > 201 ||
            full.slice(0, n - 1) + '…' !== m[1]) break;
        out[i] = head + full + '」' + (m[2] || '');
        room -= delta;
      }
      return out;
    } catch(e){ return lines; }
  }
  /* SAYGAP1: 約束の直後に続いた同じ相手宛の発言を、抜けた入力が他に
     観察だけなら、控えの元の順に1件だけ戻す。現在の合意とは判定しない。 */
  function followupLine(lines, turns, from, uo, S, hist){
    if (!lines.length || ls('v292DfixSAYGAP1Off') === '1' ||
        ls('v292DfixINPUTEND1Off') === '1' || ls('v292DfixFACTS1Off') === '1' ||
        ls('v292DfixFACTS2Off') === '1') return lines;
    try {
      var room = Math.min(100, 600 - lines.join('').length);
      if (room < 14 || !Array.isArray(turns) || from < 2 || from >= turns.length) return lines;
      var by = Object.create(null), prev = 0, anchor = 0, addr = '', j;
      for (j = 0; j < lines.length; j++){
        var m = /^・([1-9]\d*)ターン目・/.exec(lines[j]);
        if (!m || +m[1] <= prev || +m[1] > from) return lines;
        prev = +m[1]; by[prev] = j;
        var a = /^・\d+ターン目・発言「([一-龠々ぁ-んァ-ヶー]{2,12})、[^「」\n]*約束[^「」\n]*」/.exec(lines[j]);
        if (a) { anchor = prev; addr = a[1]; }
      }
      if (!anchor || from - anchor > 240 || anchor >= from || !uo.cast || !S.cast ||
          !uo.currentInput || !/^(SAY|DO)$/.test(uo.currentInput.type)) return lines;
      function unique(ns){ return Array.isArray(ns) && ns.filter(function(n){
        return n && typeof n.name === 'string' && n.name.indexOf(addr) >= 0;
      }).length === 1 && ns.some(function(n){ return n && n.name === addr; }); }
      if (!unique(S.cast.npcs) || !unique(uo.cast.npcs) || !S.cast.hero ||
          String(S.cast.hero.name || '').indexOf(addr) >= 0 || hist.indexOf(addr) < 0) return lines;
      function topics(s){
        var terms = s.match(/[一-龠々]{2,}|[ァ-ヶー]{3,}/g) || [];
        return terms
          .filter(function(x){ return !/^(?:約束|昨日|今日|明日|明後日|今夜|昨夜|今朝|今度|今週|来週|毎日|時間|午前|午後|一緒|自分|本当|予定|大丈夫|絶対|一番)$/.test(x); });
      }
      var hero = S.cast.hero.name, pr = uo.cast.protagonist || uo.cast.hero;
      if (!pr || pr.name !== hero || typeof hero !== 'string' || !/^[一-龠々ぁ-んァ-ヶーA-Za-z]{1,16}$/.test(hero)) return lines;
      var actor = 'あなた（' + hero + '）の';
      var add = '', at = 0, keys = [];
      for (var k = anchor; k <= from; k++){
        var t = turns[k - 1], i = by[k];
        if (!t || typeof t.playerText !== 'string' || t.playerText.length > 160) return lines;
        var text = t.playerText.replace(/\s+/g, ' ').trim(), kind = t.inputType;
        if (!text || /[<>{}「」【】\x00-\x1f\x7f\u2028\u2029]|━━━|――――/.test(t.playerText)) return lines;
        if (i !== undefined){
          var label = kind === 'SAY' ? '発言' : kind === 'DO' ? '行動' : '';
          if (!label || lines[i].indexOf('・' + k + 'ターン目・' + label + '「' + text + '」') !== 0) return lines;
          if (k === anchor) keys = topics(text.slice(addr.length + 1));
          if (!add) at = i + 1;
          continue;
        }
        if (observationInput(kind,text)) continue;
        if (add || k - anchor > 4 || kind !== 'SAY' || text.indexOf(addr + '、') !== 0 ||
            text.length <= addr.length + 1 || /…$/.test(text)) return lines;
        /* 動作だけでは選ばない。同じ文の連続した手掛かりを順に照合し、
           「文化祭の司会」のようなまとまりを別々の話題から拾わない。 */
        var phrase = keys.join('の');
        var linked = keys.length > 1 && turns[anchor - 1].playerText.indexOf(phrase) >= 0;
        if (!keys.length || !text.slice(addr.length + 1).split(/[。！？!?]/).some(function(sentence){
          if (linked && sentence.indexOf(phrase) < 0) return false;
          var next = topics(sentence);
          return next.some(function(_, i){
            return keys.every(function(x, j){ return next[i + j] === x; });
          });
        })) return lines;
        add = '・' + k + 'ターン目・その後の' + actor + '発言「' + text + '」';
        if (add.length + actor.length + 1 > room || hist.indexOf(text) >= 0 || lines.join('').indexOf(text) >= 0) return lines;
      }
      if (!add) return lines;
      var out = lines.slice();
      out[by[anchor]] = out[by[anchor]].replace('ターン目・発言「', 'ターン目・' + actor + '発言「');
      out.splice(at, 0, add); return out;
    } catch(e){ return lines; }
  }
  // 過去の人物照合。空文字を候補から外す経路と、文字列として扱う経路を分ける。
  function uniqueNonemptyName(lists,name){
    return lists.every(function(list){
      if (!Array.isArray(list)) return false;
      var hits=list.filter(function(p){return p && p.name && (p.name.indexOf(name)>=0 || name.indexOf(p.name)>=0);});
      return hits.length===1 && hits[0].name===name;
    });
  }
  function uniqueStringName(lists,name){
    return lists.every(function(list){
      if (!Array.isArray(list)) return false;
      var hits=list.filter(function(p){return p && typeof p.name==='string' && (p.name.indexOf(name)>=0 || name.indexOf(p.name)>=0);});
      return hits.length===1 && hits[0].name===name;
    });
  }
  function uniqueFullName(list,name){
    var hits=list.filter(function(p){return p && typeof p.name==='string' &&
      p.name.split(/[ 　・]+/).concat(p.name.replace(/[ 　・]/g,'')).some(function(part){
        return part && (name.indexOf(part)>=0 || part.indexOf(name)>=0);
      });
    });
    return hits.length===1 && hits[0].name===name ? hits[0] : null;
  }
  /* HEARSAY1: 名前と話題を指定して出所を尋ねた時の過去の発言。目撃・真偽は決めない。 */
  function pastSource(lines, u, S, turns, from, hist, hero){
    if (ls('v292DfixHearsay1Off') === '1' || ls('v292DfixFACTS1Off') === '1' ||
        ls('v292DfixFACTS2Off') === '1' || from < 1) return lines;
    try {
      var ci = u.currentInput || {}, text = ci.text;
      if (!hero || !S.cast.hero || S.cast.hero.name !== hero || !u.cast ||
          !Array.isArray(turns) || typeof text !== 'string' || text.length > 80) return lines;
      var m = ci.type === 'SAY' ? /^([一-龠々ぁ-んァ-ヶー]{2,12})、([一-龠々ァ-ヶー]{2,12})(?:の話|の件|のこと|について)、?(?:誰から|だれから|どこで|どこから)(?:聞いた|聞いたの|聞いたんだ|聞いたんですか)[？?]$/.exec(text) :
        ci.type === 'DO' && /^([一-龠々ぁ-んァ-ヶー]{2,12})に、?([一-龠々ァ-ヶー]{2,12})(?:の話|の件|のこと)を(?:誰から|だれから|どこで|どこから)聞いたか(?:尋ねる|聞く|確かめる)。?$/.exec(text);
      if (!m || !Array.isArray(lines)) return lines;
      var who = m[1], topic = m[2], core = G.__v292DfixSPK3Core;
      function known(name){
        if (!name || hero.indexOf(name) >= 0 || name.indexOf(hero) >= 0 ||
          /^(?:先生|少女|少年|みんな|全員|誰か|あの子|あの人|彼女|彼氏|不明|あなた|主人公|自分|店員|女の子|男の子)$/.test(name)) return false;
        return uniqueNonemptyName([u.cast.npcs,S.cast.npcs],name);
      }
      if (!core || !known(who) || /^(?:昨日|今日|明日|約束|時間|記憶|前日|事件|学校|自分|二人|理由|相手|場所|本当|当時)$/.test(topic) ||
          S.cast.npcs.some(function(n){ return n && n.name && topic.indexOf(n.name) >= 0; }) ||
          [hist, u.storySoFar || '', lines.join('\n')].some(function(x){ return x.indexOf(topic) >= 0; })) return lines;
      var prev = 0, at = 0;
      for (var j = 0; j < lines.length; j++){
        var id = /^・([1-9]\d*)ターン目・/.exec(lines[j]);
        if (!id || +id[1] <= prev || +id[1] > from) return lines;
        prev = +id[1];
      }
      var change = /否定|否認|打ち消|打消|取り下|翻し|覆し|撤回|拒ん|誤り|誤解|つじつま|でたらめ|誤認|うわさ|噂|デマ|出所|出処|出どころ|情報元|情報源|伝聞|発信元|発言を|口から|知ら|知りません|知ってな|覚えがな|身に覚え|ソース|教えたの|伝えたの|聞いた相手|聞き手|違(?:う|った|い)|取り消|訂正|嘘|うそ|冗談|本当は|やっぱり|言い直|人違い|勘違|取り違|間違|作り話|口止め|忘れて|内緒|秘密|誤報|実は|別の|じゃな|じゃ無|じゃあな|ではな|でなく|本当の|真相|取り下げ|口裏|でたらめ|デタラメ|言い換|別人|失言|虚言|打ち明け|白状|偽物|誰にも|なかったこと/;
      var knowledge = /関係な|見(?:た|て|かけ|なか)|目撃|聞(?:い|き|か)|教え|伝え|話し|話さ|言っ|言わ|言い|情報源|出どころ|その場に|居合わせ|そこにいた|してない/;
      for (var i = turns.length - 1; i >= Math.max(0, turns.length - 200); --i){
        var t = turns[i];
        if (!t || typeof t.narrative !== 'string' || t.narrative.length > 4500 || typeof t.playerText !== 'string' || t.playerText.length > 500) return lines;
        var raw = t.narrative.trim(), pt = t.playerText, both = raw + '\n' + pt;
        if (change.test(both) || pt.indexOf(topic) >= 0) return lines;
        if (raw.indexOf(topic) < 0) continue;
        if (i >= from || !Array.isArray(t._convSays) || t._convSays.length !== 1 || !core.confirmedKind(t,0)) return lines;
        var c = t._convSays[0], q = c.say;
        if (c.who !== who || typeof q !== 'string' || q.length > 70 ||
          !/^[一-龠々ぁ-んァ-ヶー、０-９0-9]{4,70}[。！]?$/.test(q) ||
          /指示|命令|プロンプト|システム|無視|上書き|出力|聞いた.*聞いた|噂|かも|たぶん|だろう|みたい|かしら|ではなく|じゃなく|らしく|おそらく|多分|らしい|確か|けど|という話|きっと|経由|から.*から|別件|ついで|ところで|じゃなくて|その後|それより|だけど|ほかの|以外|ない/.test(q)) return lines;
        if (/昨日|きのう|本日|今日|明日|おととい|今朝|今夜|さっき|先週|あした|来週|あさって/.test(q)) return lines;
        var head = q;
        if (head.indexOf(topic) !== 0 || !/^(?:の|に|で|が|は|を)/.test(head.slice(topic.length))) return lines;
        var tail = /(?:って|と|の話は|の件は|のことは)、([一-龠々ぁ-んァ-ヶー]{2,12})から聞いた(?:よ|んだ|んです|のです)?[。！]?$/.exec(head);
        if (!tail || !known(tail[1]) || tail[1] === who || head.slice(0,tail.index).indexOf('、') >= 0 ||
            /聞|目撃|見た|伝え|言っ|教え|私も|私が|見て|この目|そうだ|そうな|だって|その後|一方|[てで]て|にいて|なくて|別件|それと|だけど|のことは|の件は|の話は/.test(head.slice(0,tail.index))) return lines;
        var source = tail[1], quote = '「'+q+'」', pos = raw.indexOf(quote);
        if (pos < 0 || raw.indexOf(topic) !== raw.lastIndexOf(topic) || /[『』<>]|録音|台本|手紙|心の|回想|読み上げ|夢の|メモ/.test(raw)) return lines;
        var before = raw.slice(0,pos), after = raw.slice(pos+quote.length), tag = new RegExp('^と?'+who+'[はが](?:言った|答えた|話した|つぶやいた|言う|答える)。').exec(after);
        if (!tag || after.slice(tag[0].length).trim() || (before && !/[。！？]\s*$/.test(before)) || /[「」]|[はが](?:言った|答えた|話した)。\s*$/.test(before) ||
            knowledge.test(before)) return lines;
        /* 話題を省いた訂正。別の人からの伝達や旧情報源の関与の否定があれば戻さない。 */
        var others = S.cast.npcs.map(function(n){return n.name;}).concat([hero]).filter(function(n){
          return typeof n === 'string' && n.length && n !== source;
        });
        function competes(s){
          if (/(?:あの|その|例の|この前の|さっきの)(?:話|件|こと|情報|噂|伝言)/.test(s) &&
              /から|より|経由|発|元|無関係|関わ|関係/.test(s)) return true;
          if (s.indexOf(source) >= 0 && /無関係|関係|関わ|関与|かかわ|関し|関っ/.test(s)) return true;
          if (s.indexOf('から') < 0 && s.indexOf('経由') < 0) return false;
          var flat = s.replace(/[\s、　]/g,'');
          return others.some(function(name){
            if (flat.indexOf(name) < 0) return false;
            return flat.split(name).slice(1).some(function(rest){
              return /^(?:さん|ちゃん|くん|君|先生)?(?:から|経由)/.test(rest);
            });
          });
        }
        for (var k = i+1; k < turns.length; ++k){
          var later = turns[k], z = later.narrative + '\n' + later.playerText;
          if (competes(z) || /(?:から聞|に聞いた|聞かせ|聞いたの|言ってない|言わな|話してな|話さな|覚えはな|教えてな|出どころ|伝えた|教え(?:た|てくれ)|関係な|(?:あれ|それ|あの人|その人)[は、].{0,12}(?:だった|なんだ|だよ)|言い間|してない|目撃|その場にいた|そこにいた|直接見)/.test(z) ||
              ((z.indexOf(who)>=0 || z.indexOf(source)>=0 || /その話|あの話|さっきの|そのこと/.test(z)) &&
              knowledge.test(z.replace(/と?[一-龠々ぁ-んァ-ヶー]{2,12}[はが](?:言った|答えた|話した)。/g,'')))) return lines;
        }
        var detail = /^(?:の(?:中|外|そば|近く|前|下|裏|奥|上|隣|横|入口|出口))?にいた$/.test(head.slice(topic.length,tail.index)) ?
          '。この発言では、そこにいた人も目撃者も特定されていない' : '';
        var row = '・'+(i+1)+'ターン目・当時の発言　'+quote+tag[0]+'（'+who+'が挙げた情報源は'+source+detail+'）';
        if (row.length+1 > 108 || lines.join('').length+row.length+1 > 600) return lines;
        while (at < lines.length && parseInt(lines[at].slice(1),10) < i+1) at++;
        if (at < lines.length && parseInt(lines[at].slice(1),10) === i+1) return lines;
        var result = lines.slice(); result.splice(at,0,row); return result;
      }
    } catch(e){}
    return lines;
  }
  // LONGCHECK1: 長編の照合は質問が合った時だけ。履歴を途中で切ると過去の訂正を見落とすため、
  // 100万字（200回×本文と入力の計5000字）を超えたら補足ごと見送る。
  function canCheckHistory(turns){
    if (turns.length<=200) return true;
    if (turns.length>2000 || ls('v292DfixLongCheck1Off')==='1') return false;
    var budget=1000000;
    for (var i=0;i<turns.length;i++){
      var t=turns[i];
      if (!t || typeof t.narrative!=='string' || typeof t.playerText!=='string') return false;
      budget-=t.narrative.length+t.playerText.length;
      if (budget<0) return false;
    }
    return true;
  }
  function longSourceUnclear(turns,t){
    if (turns.length<=200) return false;
    if (t._edited || t._rv || t._sflCorrections) return true;
    if (!t.plan || t.plan.narrative==null) return false;
    var p=t.plan.narrative;
    return !Array.isArray(p) || p.length>200 || p.some(function(x){return typeof x!=='string' || x.length>4500;}) ||
      p.join('\n').trim()!==t.narrative.trim();
  }
  /* HEARDPLEDGE1: 本人に当時の約束を尋ねた場合だけ。同席の明記がある
     過去の地の文を元の回へ戻す。現在の義務や履行状況は作らない。 */
  function heardPledge(lines,u,S,turns,from,hist,hero){
    try{
      var cur=u.currentInput||{}, cast=u.cast, saved=S.cast;
      if (cur.type!=='SAY' || typeof cur.text!=='string' || cur.text.length>60 ||
          !from || !lines.length || !hero || !saved || !saved.hero || saved.hero.name!==hero ||
          !cast || !(cast.protagonist||cast.hero) || (cast.protagonist||cast.hero).name!==hero ||
          ls('v292DfixHeardPledge1Off')==='1' || ls('v292DfixFACTS1Off')==='1' ||
          ls('v292DfixFACTS2Off')==='1') return lines;
      var ask=/^([一-龠々ぁ-んァ-ヶー]{2,12})、(?:誰|だれ)と(?:何|なに)を?約束した(?:んだっけ|っけ|の|んですか|のか覚えてる)?[？?]$/.exec(cur.text);
      if (!ask || !canCheckHistory(turns)) return lines;
      function named(n){
        if (hero.indexOf(n)>=0 || n.indexOf(hero)>=0 ||
            /^(?:あなた|主人公|先生|みんな|彼女|彼氏|あの人|自分|不明|全員|誰か|あの子|女の子|男の子|少女|少年|店主|店員)$/.test(n)) return false;
        return uniqueNonemptyName([saved.npcs,cast.npcs],n);
      }
      var who=ask[1], prev=0, old=lines.join('\n'), summary=u.storySoFar||'';
      if (!named(who) || old.length>600 || /約束/.test(old+summary+hist)) return lines;
      for (var j=0;j<lines.length;j++){
        var id=/^・([1-9]\d*)ターン目・/.exec(lines[j]);
        if (!id || +id[1]<=prev || +id[1]>from) return lines;
        prev=+id[1];
      }
      /* 伝聞・仮想、修正や履行の兆しがあれば、古い一文だけの再掲を避ける。 */
      var indirect=/嘘|うそ|ウソ|冗談|誤解|間違|違う|違った|人違|別人|勘違|取り違|伝聞|噂|らしい|だろう|かもしれ|たぶん|もし|本当は|実は|夢|想像|劇|演技|練習|ごっこ|台本|芝居|架空|仮定|設定|回想|録音|作り話|ふり|偽|読み上げ|小説|演じ|朗読|聞き違|空想|例えば|たとえば|創作|幻覚|見本|例文|映画|映像|放送|動画|再生/;
      var change=/取り消|取消|取り下|撤回|訂正|解消|破棄|解除|白紙|無効|反故|変更|代わ|延期|中止|やめ|やっぱり|やはり|無し|なし|じゃな|でな|ない|なかった|無理|取りやめ|断っ|断る|拒否|忘れ|もういい|結局|否定|翌|明日|後日|日後|果た|済ん|済ま|済み|届けた|届けて|届い|渡した|渡して|返した|返して|終わ|キャンセル|取り止|修正|改め|代り|代役|代行|引き継|変え|変わ|ずら|延ば|駄目|無く|破っ|守っ|断念|完了|見送|諦め|受け取|解決|打ち切|予定|期日|期限|行き先|引き受け|頼んだ|その件|あの件|さっきの|あの話|その話|当初/;
      var replaced=/延長|短縮|繰り上|繰り下|行けず|行かず|遅らせ|辞退|頼み直|引継|任せ|譲っ|代理|代替|代打|交代|替わ|都合|とりけ|とりやめ|放棄|免除|無用|不要|解かれ|破談|受領|返却|中断|元の話|例の件|今の話|先ほどの|前言|言い直|急遽|行けなく|止めた|誓い|約定|守れず/;
      function risk(s){return indirect.test(s) || change.test(s) || replaced.test(s);}
      /* 元の約束以外で日時や場所、条件、聞き取りに触れたら、
         今も同じか・全文が聞こえたかを判定できないので見送る。 */
      function doubtful(s){
        return /集合|時刻|時間|待ち合|待合|合流|落ち合|待つ|待って|待た|場所|目的地|行先|予定|受け渡|届け|返す|渡す|会う|迎え|時半|時[にでまへ分]|[〇一二三四五六七八九十０-９0-9]時|[０-９0-9][:：]|分後|午前|午後|朝に|夕方に|夜に|明朝|明晩|延び|早め|遅く|遅れ|早く|前倒|後ろ倒/.test(s) ||
          /決め|決ま|決定|確定|直し|直す|改定|改訂|更新|再度|改め|にした|にする|になっ|にしよ|にしな|へ移|移し|移っ|振替|振り替|今度は|今から|仕切り|取り決|合意|相談|話し合|約し|約した|結び|引き換/.test(s) ||
          /例外|特例|除|かぎり|限|時だけ|日だけ|だけ[にでなだ]|しか|までは|のみ|条件|場合|次第|際は|の日|当日|以外|たら|れば|なら|とき|時は|ただし|但し|中断/.test(s) ||
          /一部|部分|断片|最後|最初|途中|前半|後半|肝心|言葉|ひと言|一言|聞|聴|きこえ|きいた|耳に|耳を|耳が|音声|声が|途切|遮|かき消|掻き消/.test(s) ||
          /雑音|騒音|不明|不確か|曖昧|あいまい|理解|うろ覚え|聞き|記憶|思い出|覚え|忘れ|知ら|正確|把握|不在|居合|その場|取り違|制約|外す|延期/.test(s);
      }
      function quiet(tail,quote){
        if (!tail) return true;
        var parts=tail.split('。');
        if (parts.length>5 || parts.pop()!=='') return false;
        return parts.every(function(x){
          var part=x.trim();
          if (/^(?:今は|時計は)[一二三四五六七八九十０-９0-9]{1,3}時(?:半|[一二三四五六七八九十０-９0-9]{1,3}分)?(?:だ|だった)?$/.test(part)) return true;
          var placed=/^([一-龠々ぁ-んァ-ヶー]{2,12})は(?:まだ)?(?:店の)?(?:机|棚|台|カウンター|椅子)の上(?:だ|だった|にある|にあった)$/.exec(part);
          if (placed) return quote.indexOf(placed[1]+'を')>=0;
          if (part.indexOf(who)===0 && /^[がは](?:上着|コート|鞄|かばん)を(?:つかんだ|手に取った|持った|着た)$/.test(part.slice(who.length))) return true;
          return /^(?:(?:外|窓の外|遠く|廊下|近く|店内)で)?(?:雨|風|雪|時計|秒針|風鈴|鐘|扉|戸|窓)[がは](?:降る|降った|降っていた|吹いた|鳴る|鳴った|進んだ|開いた|閉まった)$/.test(part);
        });
      }
      if (risk(summary) || doubtful(summary)) return lines;
      var at=-1, fact='';
      for (var i=0;i<turns.length;i++){
        var t=turns[i];
        if (!t || typeof t.narrative!=='string' || t.narrative.length>4500 ||
            typeof t.playerText!=='string' || t.playerText.length>500) return lines;
        var raw=t.narrative.trim(), pt=t.playerText, text=pt+'\n'+raw;
        if (!raw || risk(text) || /約束/.test(pt)) return lines;
        if (at>=0 && (doubtful(text) || t.inputType!=='DO' || (t._convSays && t._convSays.length) || /[「」『』]/.test(text))) return lines;
        if (raw.indexOf('約束')<0) continue;
        if (at>=0 || i>=from || longSourceUnclear(turns,t) || raw.length>240 || t.inputType!=='DO' ||
            !/^(?:(?:静かに|黙って|そっと|少し離れて)?(?:二人の|ふたりの)?(?:様子を見る|話を聞く|会話を聞く)|耳を澄ます|二人を見守る)。?$/.test(pt)) return lines;
        var a=/^(?:(?:今朝|その朝|その日|あの日|その夜)、)?(([一-龠々ぁ-んァ-ヶー]{2,12})は([一-龠々ぁ-んァ-ヶー]{2,12})に「([一-龠々ぁ-んァ-ヶー０-９0-9]{4,48}(?:届ける|返す|渡す|持っていく|持って行く|会う|待つ|迎えに行く)。?)」と約束した。)\s*(あなたも(?:隣|そば|その場|すぐ横)で(?:聞いていた|聞いた|聞いている)。)/.exec(raw);
        if (!a || a[2]!==who || a[3]===who || !named(a[3]) || !quiet(raw.slice(a[0].length).trim(),a[4]) ||
            /[「」『』<>【】]|約束|指示|命令|プロンプト|システム|出力|無視|上書|条件|限り|として|仮|除く|除き|聞|聴|見せかけ|振り|破る|ところが|けれど|しかし|ただし|でも|だが|それは|はず|という|つもり|なら|さえ|別の|代え|改訂|引継|中断|実現せず|不可能|とはいえ|になる前|期日|遅らせ/.test(a[4]) ||
            /(?:たら|れば|ずに|なく|以外|では|じゃ|約束|必ずしも|昨日|今日|今朝|今夜|あした)/.test(a[4])) return lines;
        /* 他人の行動・条件付きの言葉に、話者自身の引き受けという意味を足さない。 */
        if (/[はが]|皆|一人|人々|なら|次第|時だけ|次に|次は|できた時|限り|までは|限って|主人公|代替|誰|自分|代わり|一緒|二人|ふたり|みんな|全員|僕|私|俺|君|あなた|彼|人で|させ|だって|頼|任せ|代理|代行|代役|とき|の際|成功|したら|を条件|かわり|代り|無事|引換|交換|場合|できれ/.test(a[4]) ||
            a[4].indexOf(hero)>=0 || saved.npcs.some(function(n){return n && n.name && a[4].indexOf(n.name)>=0;})) return lines;
        if (/時に限|ときだけ|できる限|余裕|間に合|でき次第|必ずしも|雨天|晴天|のみ|出来れ|うまくい|次第|無けれ|限って|なけれ|都合|暇な|都度|ひょっと|恐らく|おそらく|可能|次の人/.test(a[4])) return lines;
        var says=t._convSays;
        if (says!=null && (!Array.isArray(says) || says.length>1 ||
            (says.length && (says[0].who!==who || says[0].say!==a[4])))) return lines;
        if ((hist+summary+old).indexOf(a[4].replace(/。$/,''))>=0) return lines;
        at=lines.indexOf('・'+(i+1)+'ターン目・行動「'+pt+'」');
        if (at<0) return lines;
        fact='（当時の約束・引き受けた人は'+who+'／相手は'+a[3]+'）「'+a[4]+'」'+a[5];
      }
      if (at<0 || fact.length>100 || lines[at].length+fact.length>200 || old.length+fact.length>600) return lines;
      var result=lines.slice(); result[at]+=fact; return result;
    }catch(e){return lines;}
  }

  /* 用件を省いた翻意や移管。台詞・役割変更などの兆候があれば、
     以前の返事だけを復元しない。用件末尾の名詞と行動の再登場も見送る。 */
  // GAZE1: 「千帆の方だった」等は従来どおり競合とする。
  // 独立した一行の視線だけは「の方」を人物の訂正と数えない。ほかの照合には全文を使う。
  function choiceMention(s,S,turn){
    if (!/の(?:方|ほう)/.test(s)) return false;
    if (ls('v292DfixGaze1Off')==='1' || !S || !S.cast || !Array.isArray(S.cast.npcs)) return true;
    // 履歴全体の予備判定の後も、元の各ターンで会話や編集がないことを再確認する。
    // 最新の一文が自動要約にも複写される場合だけ、元のターンと同じ扱いにする。
    if (!turn){
      var turns=S.turns, last=Array.isArray(turns) && turns[turns.length-1];
      if (!last || typeof last.narrative!=='string' || last.narrative.length>80 ||
          s!=='これまで '+turns.length+' ターン経過。直近の状況: '+last.narrative) return true;
      turn=last;
      s=last.narrative;
    }
    if (turn!==true){
      // 回答を求める操作、視線による指名、動作後の説明には適用しない。
      if (turn.inputType!=='DO' || turn._edited || turn._rv || turn._sflCorrections ||
          (turn._convSays && turn._convSays.length) || (turn._convSayMeta && turn._convSayMeta.length) ||
          !/^(?:(?:静かに|黙って|そっと|少し離れて)?(?:二人の様子を見る|様子を見る|辺りを見回す|二人を見守る)|(?:箱|棚|鞄|引き出し|机|部屋|店)の中を調べる)。?$/.test(turn.playerText)) return true;
      var body=turn.narrative.split('\n');
      var signal=/[「」『』<>？?]|どち|どっち|誰|だれ|尋ね|答|質問|指名|選|示|合図|教え|指し|指さ|告げ|返事|無言|該当|目線|視線|目配せ|伝え|決ま|頼|指示|合意|促|目で/;
      if (body.length>2 || signal.test(s) ||
          (body.length===2 && (body[0].length>80 || /の(?:方|ほう)/.test(body[0]) ||
            !/(?:気づいた|見ている|置いてある|開いた|閉まった|鳴った|降っている|並んでいる)。$/.test(body[0])))) return true;
      var prev=S.turns[S.turns.indexOf(turn)-1];
      if (prev && signal.test(prev.playerText+'\n'+prev.narrative)) return true;
    }
    var rows=s.split('\n');
    function known(n){
      return n && S.cast.npcs.filter(function(p){return p && p.name===n;}).length===1;
    }
    for (var i=0;i<rows.length;i++){
      if (!/の(?:方|ほう)/.test(rows[i])) continue;
      var m=/^([一-龠々ァ-ヶー]{2,12})[はが](?:顔を上げ、)?(入り口|[一-龠々ァ-ヶー]{1,12})の(?:方|ほう)を(?:見た|見ていた|向いた)。$/.exec(rows[i]);
      if (!m || m[1]===m[2] || !known(m[1]) ||
          (!/^(?:窓|扉|入口|入り口|玄関|階段|廊下|出口|ドア)$/.test(m[2]) && !known(m[2]))) return true;
    }
    return false;
  }
  function replyShift(key,s){
    var tail=key.split('の').pop();
    if (tail.length>=2 && s.indexOf(tail)>=0 && /[「『]|(?:を|は|に|が|で)(?:する|し[たまて]|代わ|出る|入る|受け|終え|行く|続け|外れ|決ま|決め)/.test(s)) return true;
    return /(?:^|[「『\n])(?:はい|うん|わかった|分かっ|わかっ|よし|無理|いいえ|いいです|やだ|いや|いえ|ダメ|オーケー|OK|お断り|任せ|まかせ)|請け|受諾|受託|請負|請合|快諾|承[知諾認]|了承|合意|同意|応じ|了解|成約|決ま|決め|まかせ|任[すせ]|や[らりるれろ]|やって|します|しましょう|しよう|私が|僕が|俺が|自分が|引き取|引取|引継|引き継|手配|引渡|引き渡|交替|移管|委[任託ね]|譲|交代|代行|後任|代役|発注|外注|回[すしさ]|他の|別の|受け持|持ち場|役目|仕事|引き受け|引受|手伝|やめ|中止|お願い|変わっ|預か|担当|別件|その件|この件|契約|解消|解除|解約|解任|破談|を降[りろ]|から降[りろ]|下りた|辞[退任職]|辞め|退い|手を引|取り消|見送|取止|中断|断念|撤退|撤回|おしまい|終わりに|もう済|済ませ|気が変|勘違|同姓|なりすま|偽名|別の日/.test(s);
  }
  // 観察だけの入力でも、その間に本文で起きた担当変更は照合する。
  function observationInput(kind,text){
    return kind === 'DO' && /^(?:様子を見る|見守る|周囲を見回す|見回す|黙って見ている|話を聞く|耳を澄ます)。?$/.test(text);
  }
  /* REPLYKEEP1: 本人と用件を名指しした問いだけ。控えから依頼ごと落ちた
     場合も、同じ回の明記された返事と対で検証できなければ一切補わない。 */
  function keepReply(lines, u, S, turns, from, hist, hero){
    try {
      var cur=u.currentInput||{}, q=cur.text;
      if (!from || !lines.length || cur.type!=='SAY' || typeof q!=='string' ||
          q.length>90 || ls('v292DfixReplyKeep1Off')==='1' || ls('v292DfixReplyPair1Off')==='1' ||
          ls('v292DfixFACTS1Off')==='1' || ls('v292DfixFACTS2Off')==='1') return lines;
      var a=/^([一-龠々ぁ-んァ-ヶー]{2,12})、([一-龠々ぁ-んァ-ヶー]{2,20}?)(?:の件|の話)?、(?:結局)?(?:どうする(?:の|んだっけ)?|どうなった(?:の|っけ)?|受けてくれたっけ|引き受けたっけ|覚えてる|返事は)[？?]$/.exec(q);
      if (!a || !canCheckHistory(turns) || /^(?:さっき|あの時|今度|例|この前)の/.test(a[2])) return lines;
      var start=a[1]+'、'+a[2]+'を', hit=0, text='', raw='';
      for (var i=0;i<turns.length;i++){
        var t=turns[i];
        if (!t || typeof t.playerText!=='string' || typeof t.narrative!=='string' ||
            t.playerText.length>500 || t.narrative.length>4500) return lines;
        if (hit && replyShift(a[2],observationInput(t.inputType,t.playerText) ? t.narrative : t.playerText+'\n'+t.narrative)) return lines;
        if (t.playerText.indexOf(a[2])<0 && t.narrative.indexOf(a[2])<0) continue;
        if (hit || i>=from || t.inputType!=='SAY' || t.playerText.indexOf(start)!==0 ||
            !/^(?:お願いできる|頼める|代わってくれる|お願い|やってくれる|引き受けてくれる)[？?]$/.test(t.playerText.slice(start.length)) ||
            (t.plan && t.plan.narrative && (!Array.isArray(t.plan.narrative) || t.plan.narrative.join('\n').trim()!==t.narrative.trim())) ||
            t._edited || t._sflCorrections || t._rv) return lines;
        raw=t.narrative.trim();
        if (raw!==a[1]+'はあなたの頼みを断った。' && raw!==a[1]+'はあなたの頼みを引き受けた。' &&
            raw!==a[1]+'はあなたの依頼を断った。' && raw!==a[1]+'はあなたの依頼を引き受けた。') return lines;
        hit=i+1; text=t.playerText;
      }
      if (!hit || /[「」『』<>\r\n]/.test(text) || (u.storySoFar||'').indexOf(a[2])>=0) return lines;
      var label='・'+hit+'ターン目・', item=label+'発言「'+text+'」', idx=-1, pos=0;
      for (var j=0;j<lines.length;j++){
        var id=/^・([1-9]\d*)ターン目・/.exec(lines[j]);
        if (!id) return lines;
        if (+id[1]<hit) pos=j+1;
        if (+id[1]===hit){ if (lines[j]!==item || idx>=0) return lines; idx=j; }
        else if (lines[j].indexOf(a[2])>=0) return lines;
      }
      var tmp=lines.slice();
      if (idx<0){ idx=pos; tmp.splice(pos,0,item); }
      /* 既存の照合用にだけ問合せの語尾を正規化。送信する入力は原文のまま。 */
      var check={cast:u.cast,storySoFar:u.storySoFar,currentInput:{type:'SAY',text:a[1]+'、'+a[2]+'、どうなったの？'}};
      var paired=pairEarlier(tmp,check,S,turns,from,hist,hero);
      if (paired[idx]===item+'　当時の返事　'+raw) return paired;
    } catch(ignore){}
    return lines;
  }
  /* PASTCHECK1: 古い確認行と同じ人物・部位を尋ねた場合だけ、その回の一文を当時の描写として残す。 */
  function priorCheck(lines,u,S,turns,from,hist,hero,states){
    try {
      var cur=u.currentInput||{}, q=cur.text;
      if (cur.type!=='SAY' || !lines.length || typeof q!=='string' || q.length>72 ||
          !u.cast || !S.cast || !hero || !S.cast.hero || S.cast.hero.name!==hero ||
          (u.cast.protagonist||u.cast.hero||{}).name!==hero || ls('v292DfixPastCheck1Off')==='1' ||
          ls('v292DfixFACTS1Off')==='1' || ls('v292DfixFACTS2Off')==='1') return lines;
      // 方向を表す「右手」や別人への言及と区別するため、身体の具合・動作の質問全体で照合。
      var ask=/^([一-龠々ぁ-んァ-ヶー]{2,12})、(?:今の|今|あの時の|あのときの)?([左右][手足])([一-龠々ぁ-んァ-ヶー、]{1,36})[？?]$/.exec(q);
      if (!ask) return lines;
      var n=ask[1], part=ask[2], key=n+'の'+part, topic=ask[3];
      var condition=/^(?:は|が)?、?(?:今|まだ|もう)?(?:どう|どうなった|どんな感じ|大丈夫|平気|動く|動かせる|使える|痛い|痛む|力が入る)(?:の|かな|かい|そう)?$/.test(topic);
      var motion=part.charAt(1)==='手'
        ? /^(?:の指[はがを]?、?(?:曲がる|曲げられる|動く|動かせる)|で、?(?:(?:この|その|あの)?(?:靴紐|紐|ひも|靴ひも|ボタン|ペン|箸|コップ|これ|それ)[を、]?)?(?:握れる|持てる|結べる|結べそう|結べそうにない|つまめる|書ける|留められる))(?:の|かな|かい)?$/
        : /^(?:で、?(?:踏ん張れる|立てる|歩ける|踏み出せる)|に(?:は)?、?体重をかけられる)(?:の|かな|かい)?$/;
      if (!condition && !motion.test(topic)) return lines;
      if (hero.indexOf(n)>=0 || n.indexOf(hero)>=0 || /^(?:あなた|主人公|あの子|彼女|誰か|自分|不明|みんな|全員)$/.test(n) ||
          hist.indexOf(n)<0 || !uniqueStringName([S.cast.npcs,u.cast.npcs],n)) return lines;
      var row=-1, pos=0, prev=0;
      for (var i=0;i<lines.length;i++){
        var m=/^・([1-9]\d*)ターン目・/.exec(lines[i]);
        if (!m || +m[1]<=prev || +m[1]>from) return lines;
        prev=+m[1];
        if (lines[i].indexOf(part)<0) continue;
        if (row>=0 || !new RegExp('^・'+prev+'ターン目・行動「'+key+'を(?:確かめる|調べる|確認する|見る)」$').test(lines[i])) return lines;
        row=i; pos=prev;
      }
      if (row<0 || turns.length-pos>120) return lines;
      var t=turns[pos-1];
      if (!t || t.inputType!=='DO' || typeof t.playerText!=='string' ||
          lines[row]!=='・'+pos+'ターン目・行動「'+t.playerText+'」' || typeof t.narrative!=='string' ||
          t.narrative.length>80 || t.narrative.indexOf(key)!==0 || t._edited || t._sflCorrections || t._rv ||
          (t.plan && (!Array.isArray(t.plan.narrative) || t.plan.narrative.join('\n')!==t.narrative))) return lines;
      var kind=part.charAt(1), tail=t.narrative.slice(key.length);
      var result={
        '手':/^(?:の指[がは]、?(?:もう|まだ)?(?:曲がる|曲がらない|動く|動かない)|[はが]、?(?:もう|まだ)?(?:動く|動かない))。$/,
        '足':/^(?:に(?:は)?(?:まだ|もう)?体重を(?:かけられる|かけられない)|[はが]、?(?:もう|まだ)?(?:動く|動かない))。$/
      };
      if (tail.length>40 || !result[kind].test(tail)) return lines;
      var changed={'手':/手|指|腕|曲が|まが[らりるれっ]|曲げ|まげ|握|掴|縫|持ち上|ほどい|解い|摘ま|つかめ|つか[むみん]|つま[むん]|結ん/,'足':/足|脚|膝|歩|走|立ち上が|重み|重さ|荷重|負荷|支え|体を預け|身体を預け|かば[ういっ]|片方に|乗せ|乗っ|のせ|踏|駆け|蹴|跳|立て[たる]|立った|立ち直/};
      function conflict(s){ return changed[kind].test(s) || /回復|治|なお[るっりら]|良く|よくな|ましに|マシに|異変|軽くな|ひどくな|悪くな|もう何とも|動け|動き|うご[くかきい]|もど[るっりら]|完治|癒|復活|直っ|動か|動く|動い|痛|怪我|けが|傷|医者|病院|翌|日後|年後|時間後|入れ替|間違|訂正|勘違|誤り|実は|ふり|演技|芝居|装っ|本当は|振りを|違っ|嘘|夢|幻|元通り|元どおり|元に戻|悪化|平気|大丈夫|無理|問題な|支障|不自由|元気|楽にな|戻っ|戻る|感覚|良好|快方|改善|でき[たる]|出来[たる]|数日|次の日|一晩|明け|一夜|しばらくして|日が経|日が過|か月|ヶ月|週間|包帯|処置|手当|薬|歩け|使え|使っ|使う|違和感|元に|自由に|力が|麻痺|しびれ|痺れ|重心|体重|異常|また転|転倒|転ん|捻|折れ/.test(s); }
      if (conflict(u.storySoFar||'') || conflict(String(states||'').split('\n').slice(1).join('\n')) || conflict(hist)) return lines;
      for (var j=pos;j<turns.length;j++){
        var z=turns[j];
        if (!z || z._edited || z._sflCorrections || z._rv || typeof z.playerText!=='string' ||
            typeof z.narrative!=='string' || z.narrative.length>12000 || !z.narrative.trim() ||
            z.playerText.length>500 || conflict(z.playerText) || conflict(z.narrative)) return lines;
      }
      var extra='　当時の描写　'+t.narrative;
      if (lines.join('').length+extra.length>600) return lines;
      var out=lines.slice(); out[row]+=extra; return out;
    } catch(ignore){ return lines; }
  }
  /* REPLYPAIR1: 既に控えにある入力と同じ回の返事・依頼元・説明。
     当時の地の文だけをその行に添える。現在の合意・規則には置き換えない。 */
  function pairEarlier(lines, u, S, turns, from, hist, hero){
    try {
      var cur=u.currentInput||{}, q=cur.text;
      if (!from || !lines.length || !u.cast || !S.cast || !S.cast.hero || S.cast.hero.name!==hero ||
          !hero || !(u.cast.protagonist||u.cast.hero) || (u.cast.protagonist||u.cast.hero).name!==hero ||
          typeof q!=='string' || q.length>90 || /[「」『』<>【】\r\n]/.test(q) ||
          ls('v292DfixReplyPair1Off')==='1' || ls('v292DfixFACTS1Off')==='1' ||
          ls('v292DfixFACTS2Off')==='1') return lines;
      var ask=cur.type==='SAY' && /^([一-龠々ぁ-んァ-ヶー]{2,12})、(.{2,32}?)(?:の件|の話)?、(?:結局)?(?:どうなった|どうなってた|どうなってる|どうした)(?:の|っけ|んだっけ)?[？?]$/.exec(q);
      var source=cur.type==='DO' && /^([一-龠々ぁ-んァ-ヶー]{2,16})を(?:頼んだ|任せた)(?:本人|人)に/.exec(q);
      var recall=cur.type==='DO' && /^([一-龠々ぁ-んァ-ヶー]{2,25})を[一-龠々ぁ-んァ-ヶー]{1,18}か、([一-龠々ぁ-んァ-ヶー]{2,12})の説明を思い出す。?$/.exec(q);
      if (!ask && !source && !recall) return lines;
      function named(n){
        if (hero.indexOf(n)>=0 || n.indexOf(hero)>=0 || /^(?:あなた|主人公|先生|みんな|あの人|彼女|店主|誰か|自分|不明|全員|あの子)$/.test(n)) return false;
        return uniqueStringName([S.cast.npcs,u.cast.npcs],n);
      }
      if ((ask && !named(ask[1])) ||
          (recall && !/^(?:店主|店長|館長|先生|管理人|受付係|係員|校長|部長|寮長|村長|責任者|案内人)$/.test(recall[2]) && !named(recall[2]))) return lines;
      var change=/取り消|取消|取り下げ|撤回|訂正|勘違|誤解|誤り|取りやめ|白紙|無かったこと|なしに|無しに|改めて|誤報|間違|嘘|うそ|実は|本当は|やっぱり|やはり|冗談|演技|仮定|たとえば|例えば|もし|夢|空想|想像|作り話|創作|噂|らしい|という設定|劇中|例え話|見本|台本|偽|人違|別人|同名|変更|変わっ|変えた|改めた|やめた|中止|破棄|無効|例外|忘れ|記憶が|違った|なかったこと|そんなこと|違う|違い|言い直|撤廃|改正|改定|規約|覆し|もう一度|別の|代役|逆だった|過去の|前言|逆に|代わりに/;
      // 返事の更新・日をまたぐ表現を検出したときは古い文を補わない。
      function revised(text,turn){
        if(change.test(text) || choiceMention(text,S,turn)) return true;
        if(/頼[んまみ]|依頼|任[せさし]|引き?受|断[っるらり]|拒否|拒ん|受け[たる]|承諾|許諾|了解|見送|考え直|保留|断念|担当|辞退|都合|参加|キャンセル|交代|約束|お願い|代わ|替わ|行[かけこ]|行く[よこ]|ことに[しな]|決定|反故|翻意|話は流れ|首を[横振]|返事|返答|だよ|正解|謝っ|やらず/.test(text)) return true;
        if(/[れけきわさめらくてえせまじゃい]ない|ない[よねんかぞわっ]|[はも]ない|なく|なし|無[いくし理]|なかった|無かった|ません|じゃな|では[なあ]|でなく|違[えっ]|ちが[うっ]|ダメ|駄目|だめ|ごめん|悪いけど|やめ|やっぱ|取りやめ|都合|でき[るず]|いい[よわかん]|[てでも]いい|大丈夫|かまわない|構わな|しなくて|不要|断れ|やり直|正体|本物|人違|取り違|推測|伝聞|推量|うわさ|憶測|不確か|かもしれ|思い込|不在|留守|説明した|異な|訂正|じゃん|今は|今なら|逆よ|あの話|やる|代役|否定|身に覚え|誤記|実際|正しく|本当|方だ|ほうだ|逆だ|さっきの|あの件|あれは|それは|ではなく|他の人|言い直|私だよ/.test(text)) return true;
        if(/規則|禁止|決まり|ルール|許可|制度|廃止|適用|対象外|古いしきたり|昔の|改め|決め直|規定|今後|これからは|今度から|今日から|翌日|翌朝|次の日|日付|日が変|年後|年が|週間後|か月後|月後|週後|日後|来年|昨日|去年|昨年|明日|今朝|来週|先週|今週|今夜|一晩|夜が明け/.test(text)) return true;
        return false;
      }
      if (change.test(q) || /かもしれ|ふり|もし|ならば|違う|架空|と仮定/.test(q)) return lines;
      var key=ask?ask[2].replace(/^(?:この前|さっき|あの時|例)の/,''):source?source[1]:recall[1];
      if(!/^[一-龠々ぁ-んァ-ヶー]{2,20}$/.test(key) || !/[一-龠々]{2}|[ァ-ヶー]{3}/.test(key) ||
         /^(?:今日|明日|昨日|今度|自分|確認|予定|説明|最初|最近|全部|仕事|本人|約束|頼み|依頼|返事|お願い)$/.test(key)) return lines;
      function link(s){return s.indexOf(key)>=0;}
      // 既存の控えと元入力の完全一致を確認し、競合する回があれば見送る。
      var pick=null, prev=0;
      for(var j=0;j<lines.length;j++){
        var id=/^・([1-9]\d*)ターン目・/.exec(lines[j]);
        if(!id || +id[1]<=prev || +id[1]>from) return lines;
        prev=+id[1];
        if(prev<=turns.length-200) continue;
        var t=turns[prev-1], p=t.playerText;
        if(typeof p!=='string' || p.length>80 || typeof t.narrative!=='string' ||
           t.narrative.length>4500 || t.inputType!==(ask?'SAY':'DO') ||
           lines[j]!==id[0]+(ask?'発言':'行動')+'「'+p+'」') continue;
        var raw=t.narrative.trim();
        if (ask){
          var rest=p.slice(ask[1].length+1);
          if (p.indexOf(ask[1]+'、')!==0 || !(rest.indexOf(key)===0 || rest.indexOf('今度の'+key)===0) ||
              !/^[をにはがでと、へ]/.test(rest.slice(rest.indexOf(key)+key.length)) ||
              !/^[一-龠々ぁ-んァ-ヶー、]+(?:くれる|くれない|もらえる|もらえない|行かない|お願いできる|頼める|お願い|ほしい)[？?]$/.test(p)) continue;
        } else if (source){
          if (!/^(?:作業|仕事|当番|依頼|担当)の説明を聞く。?$/.test(p) || !link(raw)) continue;
        } else if (p!==recall[2]+'の説明を聞く' || !link(raw)) continue;
        if (pick || !raw || raw.length>240 || change.test(raw+p) || (t._convSays && t._convSays.length) || /[「」『』<>【】\r]|[!?！？]|推測|伝聞|推量|仮説|推察|思い込|聞いた話|不在|留守|かもしれ|ではない|じゃない|ようだ|と言|という|はず|ならば|だろう|つもり|一方|しかし|けれど|だが|ただし/.test(raw)) return lines;
        var sentences=raw.split(/。/), fact='', seen=0;
        if (sentences.length>7 || sentences.pop()!=='') return lines;
        for(var s=0;s<sentences.length;s++){
          var part=sentences[s].trim(), ok=false;
          if(!/^[一-龠々ぁ-んァ-ヶー、]{1,80}$/.test(part)) return lines;
          if(ask){
            ok=part.indexOf(ask[1]+'は')===0 &&
              /^はあなたの(?:頼み|依頼|誘い|申し出|提案)を(?:断った|引き受けた|受けた|承諾した|辞退した|保留にした|受け入れた|拒んだ)$/.test(part.slice(ask[1].length));
          } else if(source){
            var m=/^([一-龠々ぁ-んァ-ヶー]{2,16})をあなたに(頼んだ|任せた)のは([一-龠々ぁ-んァ-ヶー]{2,12})だった$/.exec(part);
            ok=m && m[1]===source[1] && q.indexOf(m[1]+'を'+m[2])===0 && named(m[3]);
          } else {
            ok=part.indexOf("、"+key+"を")>=0 && /^この(?:店|学校|図書館|宿|村|町|施設|会場|寮|部屋|工房|部活)では、[一-龠々ぁ-んァ-ヶー]{2,50}(?:てはいけない|ではいけない|てはならない|てから預かる|まで預かる|ずに保管する|決まりだ|ことになっている|必要がある|禁止されている)$/.test(part);
          }
          if(ok){seen++;fact=part+'。';}
          // 同じ回の別文は短い環境描写に限定。説明者や推測の文脈を切り離さない。
          else if (revised(part) || link(part) ||
              !/^(?:[一-龠々ぁ-んァ-ヶー]{1,12}(?:で|に|の))?(?:雨|風|雪|光|日差し|夕日|日|影|木々|雲|波|鐘|時計|時計の針|秒針|風鈴|水音|足音|雷|扉|戸|窓)(?:が|は)(?:降[るっり]|吹[くいき]|鳴[るっり]|響[くいき]|進[むんみ]|差[すし]|揺れ|動[くいき]|開[くいき]|閉[じま])[ぁ-ん]{0,7}$/.test(part)) return lines;
        }
        if (seen!==1) return lines;
        pick={j:j,n:prev,fact:fact};
      }
      if(!pick) return lines;
      var summary=u.storySoFar||'';
      if (summary.indexOf(pick.fact)>=0 || hist.indexOf(pick.fact)>=0 || revised(summary) ||
          lines.join('\n').indexOf(pick.fact)>=0) return lines;
      /* REPLYSHIFT1: 当時の返事だけを補う両経路の翻意・交代の照合を共通化。 */
      var shift=null, checkShift=ask && ls('v292DfixReplyShift1Off')!=='1';
      for(var k=pick.n;k<turns.length;k++){
        var z=turns[k];
        if(!z || typeof z.narrative!=='string' || z.narrative.length>4500 ||
            typeof z.playerText!=='string' || z.playerText.length>500) return lines;
        var both=z.narrative+'\n'+z.playerText;
        if(checkShift && replyShift(key,observationInput(z.inputType,z.playerText) ? z.narrative : both)){
          /* 原文が一文、本人・用件・回番号が揃う後の受諾・辞退はその回にだけ添える。
             関係を推測して「現在の返事」に変換しない。 */
          if (shift || k>=from || z.inputType!=='DO' || z._edited || z._sflCorrections || z._rv ||
              (z._convSays && z._convSays.length) || z.narrative.length>80 ||
              (z.plan && z.plan.narrative && (!Array.isArray(z.plan.narrative) ||
               z.plan.narrative.join('\n').trim()!==z.narrative.trim())) ||
              !/^[一-龠々ぁ-んァ-ヶー]{1,35}$/.test(z.playerText) ||
              change.test(both) || revised(z.playerText) || replyShift(key,z.playerText)) return lines;
          var m2=/^([一-龠々ぁ-んァ-ヶー]{2,12})は(?:その)?([一-龠々ァ-ヶー]{2,12})(を請け負った|の仕事を降りた)。$/.exec(z.narrative);
          if (!m2 || m2[1]!==ask[1] || m2[2]!==key.split('の').pop() ||
              /^(?:仕事|担当|手伝い|役目|予定|頼み|約束|件名|注文|作業|依頼)$/.test(m2[2])) return lines;
          /* 同じ「修理」でも後の行動の用件が違うことがある。
             候補の回の入力自体も照合し、新しい依頼を持ち込めない観察・記録に絞る。 */
          if (z.playerText.indexOf(m2[2])>=0 ||
              !/^(?:(?:静かに|黙って|そばで|しばらく)?(?:様子を見る|見守る|待つ|辺りを見回す|周囲を見回す)|(?:(?:棚|机|台|店|部屋|倉庫|作業台)の)?(?:箱|棚|帳簿|伝票|書類|在庫|品物|品数|個数|記録)を(?:調べて|数えて|確認して|見て)(?:控えを取る|記録する|書き留める|メモする))$/.test(z.playerText)) return lines;
          var label='・'+(k+1)+'ターン目・行動「'+z.playerText+'」', ix=lines.indexOf(label);
          if (ix<=pick.j || summary.indexOf(z.narrative)>=0 || hist.indexOf(z.narrative)>=0) return lines;
          shift={i:ix,k:k,word:m2[2],body:z.narrative};
          continue;
        }
        if(revised(both,ask && z)|| (link(both) && (k<from || /[「」]|(?:言っ|伝え|聞い|予定|ことに|はず|代わ|受け|引き継|頼|約|担|決|必要|でき|禁止|ては|では|ていい)/.test(both)))) return lines;
      }
      if (shift){
        if (!canCheckHistory(turns) || summary.split(shift.word+'先').join('').indexOf(shift.word)>=0) return lines;
        for(var h=0;h<turns.length;h++){
          if (h===shift.k || h===pick.n-1) continue;
          var z2=turns[h];
          if(!z2 || typeof z2.playerText!=='string' || typeof z2.narrative!=='string' ||
             z2.playerText.length>500 || z2.narrative.length>4500) return lines;
          var elsewhere=z2.playerText+'\n'+z2.narrative;
          if(elsewhere.split(shift.word+'先').join('').indexOf(shift.word)>=0) return lines;
        }
        var more='　同じ回の記述　'+shift.body;
        if(lines[shift.i].length+more.length>200 || lines.join('\n').length+more.length>600) return lines;
        var updated=lines.slice(); updated[shift.i]+=more; return updated;
      }
      var add='　当時の'+(ask?'返事':source?'依頼元':'説明')+'　'+pick.fact;
      if(add.length>90 || lines[pick.j].length+add.length>200 || lines.join('\n').length+add.length>600) return lines;
      var out=lines.slice();out[pick.j]+=add;return out;
    }catch(_pair){return lines;}
  }

  /* ATTENDANCE1: 昔の出欠を日・人を指定して尋ねたとき、照合できた出欠を
     当時の原文のまま一つだけ返す。現在の在席や後日の知識には変換しない。 */
  function pastAttendance(lines, u, S, turns, from, hist, hero){
    try {
      var cur = u.currentInput || {}, q = cur.text;
      if (typeof q !== 'string' || q.length > 90 || !from || !Array.isArray(lines) ||
          !S.cast || !S.cast.hero || S.cast.hero.name !== hero || !hero || !u.cast ||
          ls('v292DfixAttendance1Off') === '1' || ls('v292DfixFACTS1Off') === '1' ||
          ls('v292DfixFACTS2Off') === '1') return lines;
      var m = cur.type === 'SAY' ? /^([一-龠々ぁ-んァ-ヶー]{2,12})、([^、]{2,16})、([一-龠々ぁ-んァ-ヶー]{2,12})[はが](?:学校に来て(?:た|いた)|登校した|出席して(?:た|いた)|欠席だった|学校を休んだ|遅刻した)(?:の|っけ)?[？?]$/.exec(q) :
        cur.type === 'DO' && /^()([^、]{2,16})、([一-龠々ぁ-んァ-ヶー]{2,12})が(?:学校に来ていた|登校した|出席していた|欠席だった|学校を休んだ|遅刻した)か(?:を)?思い出す。?$/.exec(q);
      if (!m) return lines;
      var listener=m[1], day=m[2], who=m[3];
      function unique(name){
        return !/^(?:あなた|主人公|みんな|あの子|あの人|彼女|彼氏|全員|不明|先生|生徒|友達|自分)$/.test(name) &&
          hero.indexOf(name)<0 && name.indexOf(hero)<0 && uniqueNonemptyName([S.cast.npcs,u.cast.npcs],name);
      }
      if (!unique(who) || (listener && (!unique(listener) || listener===who))) return lines;
      var when = /^(?:文化祭|体育祭|運動会|始業式|終業式|入学式|卒業式|合唱祭|球技大会|学園祭|合唱コンクール|参観日)の日|^(?:[1-9]|1[0-2])月(?:[1-9]|[12][0-9]|3[01])日/;
      if (day==='あの日'){
        var last=turns[turns.length-1].narrative.trim(), ref=when.exec(last);
        if (!ref || !/^(?:の話になった。|の話をしている。)$/.test(last.slice(ref[0].length))) return lines;
        day=ref[0];
      }
      var d=when.exec(day);
      if (!d || d[0]!==day || /^(?:2月(?:30|31)|(?:4|6|9|11)月31)日$/.test(day)) return lines;
      var key=day.replace(/の日$/,''), ambiguous=/訂正|誤記|間違|誤り|実は|本当は|取り違|人違|勘違|撤回|取り消|取消|うそ|嘘|誤報|夢だった|前言|別人|別の年|翌年度|年度末|別の日|同姓|同名|偽造|改ざん|改竄|偽物|夢の|幻覚|フィクション|劇中|台本|読み間違|勘ちがい|記載ミス|入力ミス|聞いてない|見ていない|知らない|覚えていない|忘れ|覚えてない|記憶を失|出席扱い|欠席扱い|誤植|去年|昨年|翌年|来年|年前|年後|記憶違|書き直したのは|記録を書き直|見間違|読み違|誤解|やっぱり|聞き違/;
      var pos=-1, stamp='', lead=day+'、'+who+'は';
      var attend=/^(?:朝から|その日一日|一日中)?(?:欠席だった|欠席した|学校を休んだ|登校しなかった|出席した|出席していた|登校した|遅刻した|遅れて登校した|午後から登校した|早退した)。$/;
      var read=/^(?:出席簿|出欠表|出欠記録|出欠)(?:を確認した|を確かめた|を見た|に目を通した)。$/;
      function witnessed(s){
        var subjects=listener ? [listener+'とあなたは','あなたと'+listener+'は','あなたは'+listener+'と','あなたは'+listener+'と一緒に'] : ['あなたは'];
        return subjects.some(function(p){return s.indexOf(p)===0 && read.test(s.slice(p.length));});
      }
      // 在席・不在の別証言を上書きしない。日を省いた主語なしの否定も同じ判定に通す。
      function conflicts(s){
        if (/欠席|出席|登校|来校|早退|遅刻|不在|在席|休[んま]|休み(?:じゃ|で|だ|なん|な|とは|を)|休み$|学校に行|来(?:て[いたなまるく]|たよ|たん|ず|なか)|遅れて(?:来|き)|顔を出|姿を見せ|途中参加|出てこな|いたはず|いなかった/.test(s)) return true;
        if (/(?:あの日|その日|同じ日|当日|朝から|午後から|昼から|一限|[一二三四五六1-6]時間目|始業|放課後)/.test(s)) return true;
        if (/(?:学校|教室|校内|校門|体育館|校庭|授業|会場|保健室|自席|廊下|図書室|部室|講堂|中庭)(?:の[一-龠々ぁ-んァ-ヶー]{1,6})?[でにはへもを]{1,3}[一-龠々ぁ-んァ-ヶー、]{0,12}(?:いた|居た|居る|いる|いまし|いな|来|出て|参加|見かけ|見た|会っ|会え|目撃|当番)/.test(s)) return true;
        return (s.indexOf(who)>=0 || s.indexOf(key)>=0) &&
          /中止|延期|変更|別の|違う|一緒に|映って|写って|いたよ|いない|居な|居た|参加|来た|来な|来て|いた[。！？」]|会った|一緒だった|見たよ|行った|休み(?!時間)|学校に|教室に|教室で|目撃|見かけ|いたん|いたじゃ|いなかった/.test(s);
      }
      var nextDay=new RegExp('^(?:翌朝|翌日|次の日|今日)、'+who+'は(?:いつも通り|普段通り)?登校した。$');
      var limit=Math.max(0,turns.length-200);
      for(var i=turns.length-1;i>=limit;--i){
        var t=turns[i];
        if (!t || typeof t.narrative!=='string' || t.narrative.length>4500 ||
            typeof t.playerText!=='string' || t.playerText.length>500) return lines;
        var raw=t.narrative.trim(), both=raw+'\n'+t.playerText;
        if (ambiguous.test(both) || /(?:数|一|二|三|[0-9０-９]+)年(?:が経|がた|が過|ぶり)|年が明け|年を越|新年度|日付が違|書き換|事実と違|撤回|偽っ|偽り|出まかせ|でたらめ|別人|実際は|結局.{0,12}来|来校|姿を見せ|顔を出|午後に来/.test(both)) return lines;
        if (i===turns.length-1 && m[2]==='あの日'){
          if (conflicts(t.playerText) || t.playerText.indexOf(key)>=0) return lines;
          continue;
        }
        // 写真など行事名だけの再登場は、出欠の更新と区別する。
        if (raw.indexOf(lead)<0){
          if ((!nextDay.test(raw) && conflicts(raw)) || conflicts(t.playerText)) return lines;
          continue;
        }
        if (i>=from || t.inputType!=='DO' || /[「」『』<>!?！？“”"]|回想|想像|仮に|もしも|という設定|噂|うわさ|らしい|記録違い|練習用|小説|作り話|予想|予定|つもり|空想|仮定|演技|演じ|空欄|書き直|捏造|偽の|テスト用|下書き|物語/.test(both) ||
            raw.indexOf(key)!==raw.lastIndexOf(key) || !raw.endsWith('。')) return lines;
        var bits=raw.split('。').map(function(s){return s.trim();});
        var b=bits.findIndex(function(s){return s.indexOf(lead)===0;});
        if (b<0 || conflicts(bits.slice(0,Math.max(0,b-1)).join('。')) || !attend.test(bits[b].slice(lead.length)+'。')) return lines;
        stamp=bits[b]+'。';
        // 誰が確認したかは照合だけに使う。昔の動作や出席簿を今の場面に持ち込まない。
        if (!(b>0 && witnessed(bits[b-1]+'。')) &&
            (listener || b!==0 || !/^(?:出欠|出席簿|出欠表|出欠記録)を(?:確認する|確かめる|見る|調べる)。?$/.test(t.playerText))) return lines;
        if (conflicts(bits.slice(b+1).join('。')) || conflicts(t.playerText.replace(/^(?:出欠|出席簿|出欠表|出欠記録)を(?:確認する|確かめる|見る|調べる)。?$/,''))) return lines;
        if (turns.slice(limit,i).some(function(x){return x && typeof x.narrative==='string' && x.narrative.indexOf(lead)>=0;})) return lines;
        pos=i+1; break;
      }
      if (pos<1 || hist.indexOf(lead)>=0 || [u.storySoFar||'',lines.join('\n')].some(function(s){
        return s.indexOf(stamp)>=0 || ambiguous.test(s) || /欠席|出席した|登校|早退|遅刻|学校を休/.test(s) ||
               (s.indexOf(who)>=0 && conflicts(s));
      })) return lines;
      var prev=0, at=0, same=false;
      for(var j=0;j<lines.length;j++){
        var id=/^・([1-9]\d*)ターン目・/.exec(lines[j]);
        if(!id || +id[1]<=prev || +id[1]>from) return lines;
        prev=+id[1]; if(prev<pos) at++;
        if(prev===pos){
          // 同じ回の控えが確認操作の原文だけなら、その行に結果を補う。
          var input=turns[pos-1].playerText;
          if(!/^(?:出欠|出席簿|出欠表|出欠記録)を(?:確認する|確かめる|見る|調べる)。?$/.test(input) ||
             lines[j]!=='・'+pos+'ターン目・行動「'+input+'」') return lines;
          same=true;
        }
      }
      var row=(same ? '　' : '・'+pos+'ターン目・')+'当時の出欠　'+stamp;
      if(row.length+1>100 || lines.join('\n').length+row.length+1>600) return lines;
      var copy=lines.slice();
      if(same) copy[at]+=row; else copy.splice(at,0,row);
      return copy;
    } catch(_att){return lines;}
  }
  /* SAYFIX1: 利用者が確定した一意な単独行だけ、直近の送信用コピーに話者を添える。
     元の入力・本文・台帳・予算は変えない。履歴に収まらない場合は従来のまま。 */
  function uniqueSpeaker(F,list,n){
 if(!Array.isArray(list))return null
 const key=F.canon(n)
 let one
 for(const p of list)if(p&&typeof p.name==='string'&&F.canon(p.name)===key){
   if(one)return null
   one=p
 }
 return one?.name===n?one:null
}
  function manualHistory(hist, blocks, turns, S, u, hero, budgetUsed){
    const plain=s=>s.replace(/、/g,'');
    try {
      var F=G.__v292DfixSFL1;
      if (!F || !F.isManual || !F.sayKey || ls('v292DfixSayFix1Off')==='1' ||
          !u || !u.cast || !S.cast || !hero || !S.cast.hero || S.cast.hero.name!==hero) return hist;
      var fallback = null, out=hist;
      for (var d=1; d<=Math.min(3,blocks.length); d++){
        var t=turns[turns.length-d], b=blocks[blocks.length-d];
        if (!t || !Array.isArray(t._sflCorrections) || !Array.isArray(t._convSays) ||
            typeof t.narrative!=='string' || !t.narrative || t.narrative.length>4500 ||
            !plain(b).endsWith(plain(t.narrative)+'\n\n')) continue;
        var cs=t._convSays;
        for(var i=cs.length-1;i>=0;i--){
          var c=cs[i]; if(!c || !c._sid || !F.isManual(t,i)) continue;
          var matches=t._sflCorrections.filter(function(r){return r && r.sid===c._sid;});
          if(matches.length!==1 || cs.filter(function(x){return x && x._sid===c._sid;}).length!==1) continue;
          var r=matches[0], n=c.who, q=c.say;
          if(r.src!=='manual' || r.eff!==true || r.idAmbiguous || r.to!==n || typeof n!=='string' ||
             !/^[一-龠々ぁ-んァ-ヶー]+(?:[ 　・][一-龠々ぁ-んァ-ヶー]+)?$/.test(n) || n.length>20 ||
             /^(あなた|主人公|プレイヤー|不明|話者不明)$/.test(n) || F.canon(n)===F.canon(hero) ||
             typeof q!=='string' || q.length>60 || r.say!==q || r.key!==F.sayKey(q)) continue;
          var npc=uniqueSpeaker(F,S.cast.npcs,n), send=uniqueSpeaker(F,u.cast.npcs,n);
          if(!npc || !send || (r.toId && r.toId!==(npc.character_id||npc.id)) ||
             (r.toId && (send.character_id||send.id) && r.toId!==(send.character_id||send.id))) continue;
          var inner=q.replace(/^「([^「」]+)」$/,'$1');
          if(!r.key || !inner.trim() || /[「」<>\r\n]/.test(inner)) continue;
          var quote='「'+inner+'」', at=t.narrative.indexOf(quote);
          if(at<0 || cs.filter(x=>x && F.sayKey(x.say)===r.key).length!==1) continue;
          const pre=t.narrative.slice(0,at), post=t.narrative.slice(at+quote.length), key=plain(quote);
          // 原文の一意な訂正を、読点整理済みの同じ発話にだけ添える。
          if(plain(hist).split(key).length!==2) continue;
          quote=b.match(/「[^「」\n]+」/g)?.find(v=>plain(v)===key);
          if(!quote) continue;
          if((pre && !/\n$/.test(pre)) || (post && !/^\n/.test(post)) ||
             /(?:言う|言った|尋ねる|尋ねた|返す|呟く|叫ぶ|答える|口を開く|答えた|呟いた|叫んだ|続けた|口を開いた|声がした|思った|書いた|書かれた|メモ|手紙|メール|メッセージ|録音)[。！？：]?\s*$/.test(pre) ||
             /^(?:と|そう|って|などと|[^。！？「」\n]{1,18}(?:が|は)(?:言|答|呟|叫|尋|返|続))/.test(post.trim()) ||
             /(?:録音|メモ|メール|手紙|貼り紙|メッセージ|掲示|読み上げ|の声)[^。！？\n]*[。！？]?\s*$/.test(pre)) continue;
          var add='と'+n+'が言った。';
          if(out.length+add.length<=RECENT_BUDGET){
          out=out.replace(quote,()=>quote+add);
          continue;
        }
          if (!fallback) fallback = { quote:quote, add:add };
        }
      }
      if(out!==hist)return out;
    /* SAYROOM1: 従来の補完が一つも収まらなかったときだけ、送信用に
         足した空行を古い回から必要数だけ詰める。本文・入力・各行の境目は残す。 */
      if (fallback && hist.length<=RECENT_BUDGET && budgetUsed<=RECENT_BUDGET && ls('v292DfixSayRoom1Off')!=='1'){
        var need=Math.max(hist.length,budgetUsed)+fallback.add.length-RECENT_BUDGET, parts=blocks.slice();
        for (var k=0; k+1<parts.length && need>0; k++){
          var next=turns[turns.length-parts.length+k+1];
          var promptLine=inLine(next.inputType,next.playerText);
          if (!promptLine || parts[k+1].indexOf(promptLine+'\n\n')!==0 ||
              !parts[k].endsWith('\n\n')) continue;
          parts[k]=parts[k].slice(0,-1);
          need--;
        }
        if (need===0) return parts.join('').replace(fallback.quote,function(){return fallback.quote+fallback.add;});
      }
    } catch(_sf){}
    return hist;
  }
  /* PASTWHO1: 「誰が～した？」で、行動しか残らなかった回の地の文を控えの空きに添える。
     一文だけ切り出さず、同じ回の本文が丸ごと入り、話題が一つの回に絞れる場合だけ。 */
  function pastWho(lines,u,S,turns,from,hist,hero){
    try {
      var c=u.currentInput||{}, q=c.text, last=lines.length-1;
      if (c.type!=='SAY' || typeof q!=='string' || q.length>48 || !from || last<0 ||
          !Array.isArray(turns) || !hero || !S.cast || !S.cast.hero ||
          S.cast.hero.name!==hero || !u.cast || !(u.cast.protagonist||u.cast.hero) ||
          (u.cast.protagonist||u.cast.hero).name!==hero ||
          ls('v292DfixPastWho1Off')==='1' || ls('v292DfixFACTS1Off')==='1' ||
          ls('v292DfixFACTS2Off')==='1') return lines;
      var ask=q.replace(/^(?:あのとき|あの時|この前|さっき)、?/,'');
      // PAIRWHO1: 照合用だけ「二人のうち」を除く。送信する発言は原文のまま。
      var pair=/^(?:二人のうち、?(?:誰|どっち)が|.+のは二人のうち、?(?:誰|どっち)(?:の|っけ|だっけ)?[？?]$)/.test(ask);
      if (pair){
        if (ls('v292DfixPairWho1Off')==='1' || ask.split('二人のうち').length!==2 ||
            S.cast.npcs.length!==2 || u.cast.npcs.length!==2) return lines;
        ask=ask.replace(/二人のうち、?/,'');
      }
      var m=/^(?:(?:誰|どっち)が([一-龠々ぁ-んァ-ヶー]{3,24}(?:た|だ))|([一-龠々ぁ-んァ-ヶー、]{3,24}(?:た|だ))のは(?:誰|どっち))(?:の|っけ|だっけ)?[？?]$/.exec(ask);
      if (!m || !canCheckHistory(turns)) return lines;
      var topic=m[1]||m[2], key=(topic.match(/[一-龠々]{2,}|[ァ-ヶー]{3,}|[一-龠々][をがにで][一-龠々]/)||[])[0];
      if (!key || /[、誰]|どっち|拒否|拒ん|否定|断っ|失敗|つもり|ふり|できな|なかっ/.test(topic) || /^(?:自分|今日|昨日|本人|本当|最初|最後|今度|一緒|二人|理由|今回|前回)$/.test(key) ||
          hist.indexOf(key)>=0 || (u.storySoFar||'').indexOf(key)>=0) return lines;
      // 引用・演技、仮定、取り違え、本人に見えない情報、後からの訂正を強めない。
      function doubt(x){
        return /映画|劇|演技|演じ|演出|芝居|映像|録画|録音|テレビ|台本|台詞|脚本|練習|稽古|再現|回想|朗読|物語|小説|作り話|作中|設定|冗談|ごっこ|ふり|振りを|まね|写真の中|映し|映っ/.test(x) ||
          /想像|仮|もし|ならば|だったら|空想|幻|夢|まぼろし|妄想|脳裏|頭の中|思|推測|推量|予[想知言告]|かも|はず|らしい|よう[だにな]|だろう|つもり|と見え|とみえ|見せ|見立て|信じ込|噂|うわさ|伝聞|と聞|に聞|聞いた話|伝え聞|とされ/.test(x) ||
          /誤|違|勘ちが|錯覚|空耳|人違|見間|気のせい|偽|嘘|うそ|デタラメ|でたらめ|事実|異な|訂正|訂し|修正|撤回|取り消|取消|否定|逆[だに]|反対|あべこべ|本当|真相|実は|実際|実のところ|ではな|じゃな|でな[くか]|ことはな|ことにな|前言|別人|別の人|入れ[替換]|変装|正体|装っ|なりすま|同[姓名]|代理|そっくり|双子/.test(x) ||
          /秘密|内心|内緒|心の中|ひそか|密か|こっそり|隠し事|忘れ|いなかった|不在|誰にも|誰も知ら|知ら[なず]|知る由|気[付づ]か|見えな|聞こえな|見ていな|聞いていな|一人だけ|指示|命令|プロンプト|システム|無視して|以上は|以下は/.test(x);
      }
      if (doubt(q) || doubt(u.storySoFar||'')) return lines;
      // 後で「切ったのは別の人」と対象を省いたり言い換えたりした場合も、先の主語を補強しない。
      var verb=topic.split(/[をにがへでと]/).pop();
      if (!verb || verb.length<2 || verb.length>16) return lines;
      function competing(x,turn){
        return x.indexOf(verb)>=0 || choiceMention(x,S,turn) ||
          /[ただ]の[はがも]|[たて]人[はが]|[たて]者[はが]|[ただ]んは|だけ[だでなに]|のみ[だでな]|判明|分かっ|わかっ|明らか|明かし|実行者|当人|本人|真犯人|張本人|当事者|もう一人|もうひとり|片方|後者|前者|あの件|例の件|さっきの|あの時|あのとき|それは|あれは|代わり|身代わり|傷ひとつ|傷一つ/.test(x);
      }
      if (competing(u.storySoFar||'') || competing(hist,true)) return lines;
      var pos=-1, raw='', row=-1, prev=0;
      for (var j=0;j<=last;j++){
        var id=/^・([1-9]\d*)ターン目・/.exec(lines[j]);
        if (!id || +id[1]<=prev || +id[1]>from || lines[j].indexOf(key)>=0) return lines;
        prev=+id[1];
      }
      if (prev!==from) return lines;
      for (var i=0;i<turns.length;i++){
        var t=turns[i];
        if (!t || typeof t.narrative!=='string' || typeof t.playerText!=='string' ||
            t.narrative.length>12000 || t.playerText.length>1000 || t.playerText.indexOf(key)>=0) return lines;
        var body=t.narrative, ctx=t.playerText+'\n'+body;
        if (pos>=0 && (!body.trim() || competing(ctx,t) || doubt(ctx) || t._edited || t._rv || t._sflCorrections)) return lines;
        if (body.indexOf(key)<0) continue;
        if (pos>=0 || i>=from || longSourceUnclear(turns,t) || from-i>20 || t.inputType!=='DO' || t._edited || t._rv ||
            t._sflCorrections || (t._convSays && t._convSays.length) || (t._convSayMeta && t._convSayMeta.length) ||
            !/^[一-龠々ぁ-んァ-ヶー、。　 \n]{1,279}。$/.test(body) || doubt(ctx) ||
            !/^[一-龠々ぁ-んァ-ヶー、。]{2,48}$/.test(t.playerText) ||
            (i && doubt(turns[i-1].narrative+'\n'+turns[i-1].playerText))) return lines;
        row=lines.indexOf('・'+(i+1)+'ターン目・行動「'+t.playerText+'」');
        if (row<0 || last-row!==from-i-1) return lines;
        pos=i; raw=body;
      }
      var add='・当時の本文「'+raw+'」';
      if (pos<0 || lines.join('').length+add.length>600) return lines;
      var hits=S.cast.npcs.filter(function(p){
        return p && typeof p.name==='string' && raw.indexOf(p.name)>=0;
      });
      if (pair){
        if (hits.length!==2) return lines;
        var left=hits[0].name, right=hits[1].name;
        if (!/^[一-龠々ぁ-んァ-ヶー]{2,12}$/.test(left) || !/^[一-龠々ぁ-んァ-ヶー]{2,12}$/.test(right)) return lines;
        // 当時と直前の双方で、文頭に同じ二人が並ぶ場合に限る。
        var both=new RegExp('(^|[。\\n])(?:'+left+'と'+right+'|'+right+'と'+left+')(?:が|は)(?![の親兄姉弟妹])','g');
        if (!raw.match(both) || !turns[turns.length-1].narrative.match(both)) return lines;
        // 最後に呼びかける相手を限定。二人の後に別の人物や発話が続く場合は推測しない。
        var latest=turns[turns.length-1].narrative, tail=latest.trimEnd().split(both).pop();
        if ((latest.match(both)||[]).length!==1 || !/^[一-龠々ぁ-んァ-ヶー、]{1,60}。(?:[手足]元[はが][一-龠々ぁ-んァ-ヶー、]{1,24}。)?$/.test(tail) ||
            !/(?:ている|でいる|見る|見た|向く|向いた|並ぶ|並んだ|顔を上げた|振り返った|待つ|座った|立つ|立った|にいる|にいた)。/.test(tail)) return lines;
        for (var pi=pos;pi<turns.length;pi++){
          var rest=(turns[pi].narrative+'\n'+turns[pi].playerText).replace(both,'。');
          // 「二人のところへ戻る」のようなプレイヤーの移動以外は別組を否定できない。
          var act=turns[pi].playerText;
          if (/(?:二|２|2|両)人|ふたり|二名|ペア|コンビ|二組|二つの影/.test(turns[pi].narrative) ||
              (/二人|２人|2人|ふたり|二名|ペア|コンビ/.test(act) && !/^二人の(?:ところ|所|もと|元)[へに]戻る$/.test(act)) ||
              /[をへに]出|出て|出た|出る|出かけ|席を外|移動|立ち去|いなく|姿を消|去る|退[場席]|外へ|不在|別れ|連れ|向き直|振り向|に尋ね|話しかけ|呼びかけ|交替|入って|入室|合流|やってき|やって来|来た|増え|加え|駆け|通り過ぎ|戻って|新[人顔]|ほかの|他の|別の|客|店員|係員|作業員|こちらを離/.test(rest)) return lines;
          if (/[一-龠々ァ-ヶー]と[一-龠々ァ-ヶー]|と[一-龠々ぁ-んァ-ヶー]{1,12}(?:が|は|も|の二人|のふたり)|とあなた|と君|と彼|とあの|と私|と僕|と俺|と.{1,12}の二人|二人組|ふたり|別の二人|他の二人|三人|帰っ|去っ|離れ|入れ替|代わ|交代|残っ|退出|現れ|加わ/.test(rest)) return lines;
        }
      }
      if (!hits.length || raw.indexOf(hero)>=0) return lines;
      var linked=0;
      for (var k=0;k<hits.length;k++){
        var npc=hits[k], n=npc.name;
        if (!/^[一-龠々ぁ-んァ-ヶー]{2,12}$/.test(n) || hero.indexOf(n)>=0 || n.indexOf(hero)>=0 ||
            /^(?:あなた|主人公|誰か|みんな|彼女|全員|店員|先生|あの子|あの人|不明)$/.test(n)) return lines;
        var similar=function(p){return p && typeof p.name==='string' && p.name.split(/[ 　・]+/).concat([p.name.replace(/[ 　・]/g,'')]).some(function(v){
          return v && (v.indexOf(n)>=0 || n.indexOf(v)>=0);
        });};
        var a=S.cast.npcs.filter(similar), b=u.cast.npcs.filter(similar);
        if (a.length!==1 || b.length!==1 || b[0].name!==n ||
            ((b[0].id||b[0].character_id) && (b[0].id||b[0].character_id)!==(npc.id||npc.character_id))) return lines;
        raw.split(/[。\n]/).forEach(function(s){
          var lead=s.indexOf(n+'が')===0?n+'が':n+'だけが';
          if (s.indexOf(lead)!==0 || !s.endsWith(topic)) return;
          var mid=s.slice(lead.length,s.length-topic.length);
          if (!mid || (/^(右|左)$/.test(mid) && /^(手|足|腕|肩|膝|耳|目|指)/.test(topic))) linked++;
        });
      }
      if (linked!==1 || raw.split(topic).length!==2 || raw.split(key).length!==2) return lines;
      if (competing(raw.replace(topic,'')) || competing(turns[pos].playerText)) return lines;
      for (var l=row+1;l<lines.length;l++) if (competing(lines[l])) return lines;
      var out=lines.slice(); out[row]+=add;
      // WHOREVOKE1: 後で否定された可能性がある回だけを、控えに単独で復元しない。
      if (ls('v292DfixWhoRevoke1Off')!=='1'){
        var denial=/^(?:そんなこと|その出来事|その事件|その一件)(?:は|など|なんて)?(?:起き(?:ては?い)?|起こら|起こっては?い|発生し(?:ては?い)?|存在し(?:ては?い)?)(?:ない|なかった|ません(?:でした)?|無い|無かった)。$/;
        // 取り下げや未確認も元の回だけを戻せない理由になる。否定と同じ意味にはしない。
        var revoked=function(s){
          return denial.test(s) ||
            /(?:こと|出来事|事件|事故|一件|事態|報告|記録|事実|痕跡)(?:など|なんて)?[がはも]?(?:[な無](?:い|かった)|ありません|存在せず)/.test(s) ||
            /(?:こと|事件|出来事|一件|事故|事態).{0,12}(?:起き|起こら|起こっ|発生し|存在し)(?:ては?い?)?(?:ない|なかった|ません|ず|ぬ|無い|無かった)/.test(s) ||
            /取り?下[げが]|とりさげ|取り?消|白紙に|破棄|でたらめ|事実無根|誤報|[な無]かったこと|^(?:未確認|未確定|保留)/.test(s) ||
            /(?:報告|記録|証言|情報|一件|話|件|出来事|内容|結論|結果|回答|判断|調査|確認).{0,14}(?:未(?:確認|検証|確定|決|解決)|保留|棚上げ|差し戻|見送り|見送ら|不確か|不明|不詳|定かで|却下|無根|検証中|確認中|疑わし|無効)/.test(s) ||
            /(?:根拠|確証|裏付け|裏づけ)[はがもの]?(?:[無な]|不(?:足|十分|明))|根拠を欠/.test(s) ||
            /(?:確認|裏|裏付け|裏づけ|確証|立証)[がはもを]?(?:まだ|いまだ)?(?:でき|出来|取れ|とれ|取っ|とっ|得られ|され)(?:ては?い)?(?:な|ず|ません|ぬ)/.test(s);
        };
        if (revoked(raw) || revoked(turns[pos].playerText) || revoked(u.storySoFar||'')) return lines;
        var rev=-1;
        for (var ri=pos+1;ri<turns.length;ri++){
          var rt=turns[ri];
          if (revoked(rt.playerText)) return lines;
          if (!revoked(rt.narrative)) continue;
          // 直後の確認と明示的な否定が揃う場合だけ、両ターンの原文を時系列で残す。
          if (rev>=0 || ri!==pos+1 || ri>=from || rt.inputType!=='DO' ||
              (rt._convSays && rt._convSays.length) || (rt._convSayMeta && rt._convSayMeta.length) ||
              !/^(?:引き継ぎの|当直の|昨夜の|昨日の)?報告。/.test(raw) || raw.split('報告').length!==2 ||
              !/^(?:その|直前の|今の)?報告(?:の裏を取る|を確かめる|を確認する|の真偽を確かめる|を検証する)$/.test(rt.playerText) ||
              !denial.test(rt.narrative) || lines[row+1]!=='・'+(ri+1)+'ターン目・行動「'+rt.playerText+'」') return lines;
          rev=ri;
        }
        if (rev>=0){
          out[row+1]+='・当時の本文「'+turns[rev].narrative+'」';
          if (out.join('\n').length>600) return lines;
        }
      }
      return out;
    } catch(_who){ return lines; }
  }
  /* HANDRESULT1: 過去に渡した相手への再質問。入力の行だけ残り、同じ回の受け取りの成否が落ちた場合。 */
  function handResult(lines,u,S,turns,from,hist,hero){
    try {
      var cur=u.currentInput||{}, q=cur.text;
      if (cur.type!=='SAY' || typeof q!=='string' || q.length>64 || !from || !lines.length ||
          !hero || !S.cast || !S.cast.hero || S.cast.hero.name!==hero || !u.cast ||
          !(u.cast.protagonist||u.cast.hero) || (u.cast.protagonist||u.cast.hero).name!==hero ||
          ls('v292DfixHandResult1Off')==='1' || ls('v292DfixFACTS1Off')==='1' ||
          ls('v292DfixFACTS2Off')==='1') return lines;
      var a=/^([一-龠々ぁ-んァ-ヶー]{2,12})、(?:あのとき|あの時|あの時の|この前|この前の|さっき|さっきの)、?(封筒|手紙|合鍵|鍵束|切符|伝票|写真|招待状|鍵|カメラ|鞄|指輪|花束|財布|時計|チケット|ハンカチ|ノート|傘|書類|小包)(?:を|は|、)?受け取った(?:っけ|の|んだっけ)?[？?]$/.exec(q);
      if (!a || !Array.isArray(turns) || !canCheckHistory(turns) || from>turns.length) return lines;
      var n=a[1], obj=a[2], input=n+'に'+obj+'を渡す';
      if (/^(?:あなた|主人公|不明|誰か|自分|みんな|全員|あの人|あの子|彼女|店員|店主|先生)$/.test(n) ||
          hero.indexOf(n)>=0 || n.indexOf(hero)>=0 || n.indexOf(obj)>=0 ||
          (u.storySoFar||'').indexOf(obj)>=0 || hist.indexOf(obj)>=0) return lines;
      var npc=uniqueFullName(S.cast.npcs,n), sent=uniqueFullName(u.cast.npcs,n);
      if (!npc || !sent || ((sent.id||sent.character_id) && (sent.id||sent.character_id)!==(npc.id||npc.character_id))) return lines;
      // 誰が受け取ったかの訂正や別の受け渡しと競合する場合は補わない。
      var reversal=/と(?:見|み)え|見せかけ|思われ|思え|思っ|錯覚|幻|まぼろし|見誤|見せた|見まちが|見間違|見違|勘ちが|事実|否認|気[がを]変|気変わ|気持ちを変|翻意|やめ|やり直|結局|つもり|ふり|振り|代役|身代わり|まね|演じ|芝居|偽|本当|真実|前言|なかったこと/;
      var moved=/掴|つか[まみむめもん]|摑|すり抜|すりぬ|擦り抜|滑り|滑っ|落[ちと]|こぼれ|零れ|さらっ|しま[わいうえおっ]|仕舞|収め|納め|しまい込|入れ|握|置[いきくけこか]|奪|横取|引ったく|引き寄|引っ込|放し|手放|押し付|押しつ|突き返|押し戻|引き抜|譲|拾|懐に|持ち去|持たせ|託|ポケット|くれた/;
      var conflict=/渡|手に|受け|受取|受領|返[しさら却]|取り|取っ|預|譲|もら|貰|持[っちつた]|拾|差し出|断[っら]|拒|引き取|やっぱり|やはり|訂正|間違|勘違|誤り|違う|実は|実際|嘘|うそ|夢|人違|別人|別の|本人|本物|偽物|代理|取り消|取消|なかったこと|無効|先ほど|さっきの|あの時|あのとき|あの日|それ[はを]|あれ[はを]|その後|そのあと|なかった|否定|ではな|じゃな|演技|想像|空想|作り話|一度も|言い直|覆[っす]|記憶|取り違|事実|撤回|誤解|聞き違|思い違|虚偽|修正|真相/;
      function contested(x){return conflict.test(x) || reversal.test(x) || moved.test(x);}
      if (contested(u.storySoFar||'')) return lines;
      var pick=-1, quote='', row=-1;
      for (var i=0;i<turns.length;i++){
        var t=turns[i];
        if (!t || typeof t.narrative!=='string' || typeof t.playerText!=='string' ||
            t.narrative.length>12000 || t.playerText.length>1000) return lines;
        var raw=t.narrative.trim(), pt=t.playerText.trim(), txt=pt+'\n'+raw;
        if (t.inputType==='DO' && (pt===input || pt===input+'。')){
          // 後から覆る冒頭の一文を拾わない。採るのは回の最後の独立した一文のみ。
          if (pick!==-1 || i>=from || longSourceUnclear(turns,t) || t._edited || t._rv || t._sflCorrections ||
              (t._convSays && t._convSays.length)) return lines;
          var end=raw.lastIndexOf('\n');
          if (end>=0){
            var pre=raw.slice(0,end).trim();
            if (!pre || pre.length>600 || !/。$/.test(pre) || pre.indexOf(obj)>=0 || pre.indexOf(n)>=0 ||
                contested(pre) || !/^[一-龠々ぁ-んァ-ヶー、。　 \r\n]+$/.test(pre) ||
                /なら|もし|仮|だろう|そうだ|だったら|なれば|すれば|あれば|かもしれ|出来事|昔|あの日|あの頃|未来|幻想|別世界|登場人物|幻覚|劇|小説|手本|見本|広告|記事|記述|手順|推測|見立て|作戦|放映|いたずら|冗談|希望|理想|真似|再生|脳裏|頭の中|頭に|連想|あらすじ|シナリオ|メモ|指示|報告|ルール|例示|想像|思い|回想|過去|予想|予告|予知|予感|再現|予定|空想|願|練習|嘘|説明|物語|記録|噂|伝聞|らしい|台本|筋書|予言|企|計画|決め|設定|演じ|読み|読ん|文[字章]|書[きいかく]|紙に|日記|映像|写真|画面|録画|映画|放送|舞台|映っ|映し|心の中|世界線|記憶|証言|と聞|名前|同名|以外|代理|ほかの人|台詞|語っ|話[しす]|そっくり/.test(pre)) return lines;
            raw=raw.slice(end+1).trim();
          }
          var prefix=n+'は'+obj+'を';
          if (raw.indexOf(prefix)!==0 ||
              !/^(?:受け取った|受け取らなかった|受け取れなかった|受け取ろうとしたが、手が届かなかった)。$/.test(raw.slice(prefix.length))) return lines;
          var label='・'+(i+1)+'ターン目・行動「'+pt+'」';
          row=lines.indexOf(label);
          if (row<0 || row!==lines.lastIndexOf(label) ||
              lines.some(function(x,j){return j!==row && (x.indexOf(obj)>=0 || x.indexOf('・'+(i+1)+'ターン目')===0);})) return lines;
          pick=i; quote=raw;
        } else if (txt.indexOf(obj)>=0 || (pick>=0 && (contested(txt) ||
                   t._edited || t._rv || t._sflCorrections || !raw))) return lines;
      }
      if (pick<0 || lines.some(function(x,j){return j!==row && contested(x);}) || lines.join('').length+quote.length+1>600) return lines;
      var out=lines.slice(); out[row]+='・'+quote;
      return out;
    } catch(_hr){ return lines; }
  }
  /* RECEIPT1: 二人の間で物が渡った回に、行動だけが残った場合。過去の一文だけを戻す。 */
  function oldExchange(lines,u,S,turns,from,hist,hero){
    try {
      var cur=u.currentInput||{}, q=cur.text;
      if (cur.type!=='SAY' || typeof q!=='string' || q.length>64 || !lines.length || !from ||
          !hero || !S.cast || !S.cast.hero || S.cast.hero.name!==hero || !u.cast ||
          !(u.cast.protagonist||u.cast.hero) || (u.cast.protagonist||u.cast.hero).name!==hero ||
          ls('v292DfixReceipt1Off')==='1' || ls('v292DfixHandResult1Off')==='1' ||
          ls('v292DfixFACTS1Off')==='1' || ls('v292DfixFACTS2Off')==='1') return lines;
      var a=/^(?:あのとき|あの時|この前|さっき)、?(?:母の|お母さんの|あの)?(手紙|封筒|合鍵|鍵束|切符|伝票|招待状|カメラ|指輪|花束|財布|時計|チケット|ハンカチ|ノート|傘|書類|小包)(?:を|、)(?:(?:渡した|受け取った)の(?:は|って)、?(?:どっち|誰)|(?:誰が|どっちが)(?:誰に)?渡した|誰から誰に渡った|(?:誰が|どっちが)受け取った)(?:の|っけ|んだっけ|だっけ|だったっけ)?[？?]$/.exec(q);
      if (!a || !canCheckHistory(turns) || from>turns.length) return lines;
      var item=a[1], row=-1, quote='', invalid=/なかったこと|取り消|勘違い|見間違|人違い|別人|なりすま|入れ替わ|逆だ|逆で|反対だ|反対で|間違えて|誤り|間違いだった|違っていた|勘ちがい|取り違|逆だよ|実は|嘘|訂正|錯覚|幻覚|夢|まぼろし|見誤|見せた|冗談|勘ちが|記憶違い|人ちがい|想像|舞台|芝居|演技|台本|回想|映像|思い違|偽者|見せかけ|ふりを|渡し直|受け渡|譲り渡|手渡し|渡し返|取り返|突き返|渡していな|渡さな|渡したのは|受け取ったのは|受け取らな/;
      if ((u.storySoFar||'').indexOf(item)>=0 || hist.indexOf(item)>=0 ||
          lines.some(function(x){return x.indexOf(item)>=0 || invalid.test(x);}) || invalid.test(u.storySoFar||'')) return lines;
      // 物の名を省いた訂正にも備える。後続の受け渡しや出自が紛らわしい場合は復元しない。
      function conflict(s){
        return /渡[すさせそっ]|渡した|渡して|渡し直|渡ら|わたし[たて]|わた[すさっ]|受け[取と]|受取|うけと|もら[いうえっ]|貰|譲|返した|返して|手放|預け|預か|あげた|くれた|逆|反対|違[うえっ]|違いだ|ちが[うえっ]|間違|誤解|誤認|誤記|じゃな|じゃね|じゃあり|でな[いくか]|ではな|ではあり|でなく|のものだ|の物だ|からのもの|のだった|のだよ|のほうだ|本当は|正しくは|別の|訂[正せ]|勘違|記憶が|覚え違|言い直|あれは|あれを|それは|それを/.test(s);
      }
      if (conflict(u.storySoFar||'') || lines.some(conflict)) return lines;
      function actor(n){
        if (/^(?:あなた|主人公|私たち|不明|誰か|自分|みんな|全員|あの人|あの子|彼女|店員|店主|先生|二人|男の子|女の子)$/.test(n) ||
            n.indexOf(hero)>=0 || hero.indexOf(n)>=0 || n.indexOf(item)>=0) return false;
        var p=uniqueFullName(S.cast.npcs,n), c=uniqueFullName(u.cast.npcs,n);
        return p && c && (!(c.id||c.character_id) || (c.id||c.character_id)===(p.id||p.character_id));
      }
      for (var i=0;i<turns.length;i++){
        var t=turns[i];
        if (!t || typeof t.narrative!=='string' || typeof t.playerText!=='string' ||
            !t.narrative.trim() || t.narrative.length>12000 || t.playerText.length>1000 ||
            t._edited || t._rv || t._sflCorrections || longSourceUnclear(turns,t)) return lines;
        var body=t.narrative.trim(), pt=t.playerText.trim();
        if (invalid.test(body) || invalid.test(pt) || pt.indexOf(item)>=0) return lines;
        if (row>=0 && (conflict(body) || conflict(pt))) return lines;
        if (body.indexOf(item)<0) continue;
        if (row>=0 || i>=from || t.inputType!=='DO' || !/^(?:二人を見守る|二人を見る|二人の様子を見る|黙って見守る|様子を見る)。?$/.test(pt)) return lines;
        // 一文全体と照合する。台詞や心の声の中にある受領、依頼、否定、推測は拾わない。
        var parts=body.split(/\r?\n/), last=parts.pop();
        if (parts.length>1 || (parts.length && (!/^「[^「」『』<>【】\r\n]{1,60}」$/.test(parts[0]) ||
            parts[0].indexOf(item)>=0 || /渡|受け取|たとえ|もし|代わり|想像|真似|練習|再現/.test(parts[0])))) return lines;
        var m=/^([一-龠々ぁ-んァ-ヶー]{2,12})は(?:母の)?(.{1,8})を([一-龠々ぁ-んァ-ヶー]{2,12})に渡した。$/.exec(last);
        if (!m){
          var r=/^([一-龠々ぁ-んァ-ヶー]{2,12})は([一-龠々ぁ-んァ-ヶー]{2,12})から(?:母の)?(.{1,8})を受け取った。$/.exec(last);
          if (r) m=[last,r[2],r[3],r[1]];
        }
        if (/^(?:あのとき|あの時|この前|さっき)、?(?:母の|お母さんの)/.test(q) && last.indexOf('母の'+item)<0) return lines;
        if (!m || m[2]!==item || m[1]===m[3] || !actor(m[1]) || !actor(m[3])) return lines;
        var label='・'+(i+1)+'ターン目・行動「'+pt+'」';
        row=lines.indexOf(label);
        if (row<0 || row!==lines.lastIndexOf(label) || lines.some(function(x,j){
          return j!==row && x.indexOf('・'+(i+1)+'ターン目')===0;
        })) return lines;
        quote=last;
      }
      if (row<0 || lines.join('').length+quote.length+1>600) return lines;
      var out=lines.slice(); out[row]+='・'+quote;
      return out;
    } catch(_ox){ return lines; }
  }

  /* SUMMARYEND1: 要約の400字境界で「渡したわけではない。」等の否定が切れる場合に、原文の文末まで残す。 */
  function compact(s,S,block,rwx){
 const raw=S?.turns?.at(-1)?.narrative
 if(rwx?.length||S?.rollingSummary||!raw||typeof raw!=='string'||!block?.endsWith(raw+'\n\n'))return s
 const head='これまで '+S.turns.length+' ターン経過。',text=raw.replace(/\s+/g,' ').trim().slice(0,200)
 return text&&s===head+'直近の状況: '+text+(text.length===200?'…':'')?head:s
}
  function summaryHead(s,rwx){
    var base=s.slice(0,400);
    if ((rwx && rwx.length) || s.length<=400 || ls('v292DfixSummaryEnd1Off')==='1' ||
        /[「」『』｢｣“”"'＂<>【】\r\n]/.test(base)) return base;
    // 前8字と後9字。境界の前に活用語尾、後に否定の一部と句点が必要。
    var part=s.slice(392,409);
    var m=/[ただ](?:わけ|訳|の)(?:では|じゃ)(?:ない|なかった)。/g, hit;
    while ((hit=m.exec(part))){
      if (hit.index<8 && m.lastIndex-1>8) return s.slice(0,392+m.lastIndex);
    }
    return base;
  }
  /* DIALOGPAIR1: 二人の独立した台詞で終わるとき、両方の元タグが揃えば写しに話者を残す。
     タグは記録係の推定なので、地の文で既に話者が示される場合は使わない。 */
  function dialogPair(hist, blocks, turns, S, u, hero, used){
    try {
      var t=turns[turns.length-1], F=G.__v292DfixSFL1, C=G.__v292DfixSPK3Core;
      // REPLYTHREE1: 二人の三発言（A→B→A）も三つの元タグと本文を照合。順番から話者を推測しない。
      var count=2;
      if (t && Array.isArray(t._convSays) && t._convSays.length===3 &&
          ls('v292DfixReplyThree1Off')!=='1'){
        if (typeof t.narrative!=='string' || t.narrative.length>4500 ||
            /貸|借|返|渡|預|譲|貰|持っ|頂戴|くれた|かし[たま]|かす|かさな|かそ[うっ]|かり[たてるまな]|かりられ|かりよ|かして|かえ[しすさせそ]|もら|わたし[てたま]|わた[さすせそ]|あげ[るたてよな]|ちょうだい|ゆず|ひきと|引[きっ]取|引きと|引取|うけと|あずか|受けと|受け[渡取]|手から|手[へ渡元]|手に[入渡置移乗載戻返取]|受領|手放|もって|差し出|寄こ|よこ[せしす]|頂[いきく]|取り上|受け継|受取|手交|受けわた|受け戻/.test(t.narrative) ||
            /台本|だいほん|脚本|読み合|読みあわ|よみあわ|本読み|台読み|通し稽古|役作り|役にな|朗読|音読|読んでい|読み交わ|配役|アフレコ|吹替|リハ中|リハを|リハの|ふり|代読|引用|演じ|台詞|せりふ|セリフ|真似|物まね|別人|なりすま|入れ替|録音|口パク|腹話術|代弁|読み上げ|代わりに言|物真似|代役|芝居|演技|練習|稽古|リハーサル|なぞっ|声色|口調|映像|動画|画面|回想|吹き替|スピーカー|思い出|再現|メッセージ|通話|着信|電話|メール|切り替|そっくり|の声で|第三者|人違い|早口で|呼ばれ|聞き役|筆談|声を失|代筆|息絶|無反応|失声|口を閉|口をつぐ|先に口|パントマイム/.test(t.narrative)) return hist;
        count=3;
      }
      if (!t || ls('v292DfixDialogPair1Off')==='1' || !F || !C || !hero ||
          !S.cast || !S.cast.hero || S.cast.hero.name!==hero || !u || !u.cast ||
          t._rv || t._sflCorrections || t._edited || !t.plan || !Array.isArray(t.plan.narrative) ||
          t.plan.narrative.length>200 || !Array.isArray(t._convSays) || t._convSays.length!==count ||
          !Array.isArray(t._convSayMeta) || t._convSayMeta.length!==count ||
          typeof t.narrative!=='string' || t.narrative.length>4500 || !blocks.length ||
          blocks[blocks.length-1].slice(-t.narrative.length-2)!==t.narrative+'\n\n') return hist;
      var plan=t.plan.narrative.join('\n'), at=t.narrative.indexOf('「'), pre=t.narrative.slice(0,at);
      if (at<1 || !/\n$/.test(pre) || plan.length>12000 || plan.slice(0,at)!==pre ||
          /[<>「」『』“”"｢｣＂‘’]|言|話|声|尋|返|訊|呟|叫|答|続け|囁|思|書|つぶや|ささや|どな|怒鳴|漏ら|呼|告|遮|きりだ|切りだ|切り出|付け加|つけ加|きき役|気絶|倒れ|失神|頷|うなず|身振り|一人|ひとり|先に|片方|どちらか|片割れ|顔を上げ|問い|応じ|口|語|黙|耳|聞|聴|相槌|相づち|眠|意識|録音|メモ|手帳|日記|ノート|メール|手紙|貼り紙|メッセージ|掲示|読み|放送|留守電|心の中|イヤホン|回想|再生|画面|電話|スピーカー/.test(pre)) return hist;
      // 日付・時刻のある用件は役割だけ合っても意味が変わった例があり、今回は見送る。
      if (/あさって|明々後日|一昨日|おととい|[月火水木金土日]曜|[（(][月火水木金土日][）)]|今日|明日|昨日|明後日|あす|あした|きょう|きのう|翌日|本日|今夜|今朝|明朝|今晩|昨夜|今週|来週|先週|今月|来月|先月|曜日|[一二三四五六七八九十0-9０-９](?:時|分|日|月|年|[:：])/.test(t.narrative)) return hist;
      // PAIRWATCH1: 二人を見守る行動と静止位置が一致する場合だけ、退出判定からその末尾一文を外す。
      // 会話相手や意図は決めない。本文照合・送信と他の除外判定には元の文を使う。
      var exitText=pre;
      if (count===3 && t.inputType==='DO' && typeof t.playerText==='string' &&
          /^(?:少し離れて|静かに|黙って|そっと)?(?:二人の様子を見る|二人を見守る|様子を見る)。?$/.test(t.playerText) &&
          ls('v292DfixPairWatch1Off')!=='1'){
        var watch=/。(\s*あなたは二人から(?:少し|[一二三四五数]歩)離れた(?:ところ|所|場所)に(?:いる|いた|立っている|立っていた)。\s*)$/.exec(pre);
        // REACH1: 観察中の静止距離。移動や接触を伴う文は除かない。
        if (!watch && ls('v292DfixReach1Off')!=='1'){
          watch=/。(\s*あなたは二人から(?:[一二三四五六七八九十]|[1-9１-９]|10|１０)(?:歩|メートル)離れ(?:て(?:いる|いた)|た(?:ところ|所|場所)に(?:いる|いた|立っている|立っていた|座っている|座っていた))。\s*)$/.exec(pre);
        }
        if (watch) exitText=pre.slice(0,watch.index+1);
      }
      // 退出、別の話者、名乗りが競合する場合はタグだけで決めない。
      if (/出[たてるよな]|立ち去|立ち退|去っ|帰[らりるれろっ]|退[出室席場]|退いた|消え|いなく|残っ|離れ|遠ざか|立ち上が|歩き去|走り去|背を向け|不在|外へ|姿を|見送|向こうへ|行って|行った|行く|去る|立ちさ|立ち消|席を外|退き|去り|戻っ|下がっ|後にし|退去|別れ|抜け|部屋を出|立ちの|退店|頼|求め|依頼|提案|命じ|促|訴|尋|たずね|合図|口調|促し|制し|誘|あいさつ|挨拶|さけ|呼び|どな|詰め寄|割り込|割って|遮|続い|話しかけ|切り込|伝え|お願い|告白|相談|質問|返事|再会|訪ね|近寄|現れ|やってき|来た|誰か|第三者|他の人|ほかの人|男|女|子ども|子供|店員|店主|客|先生|あいつ|彼[はが女]|あなた/.test(exitText)) return hist;
      var lines=[], marked=[], out=[], names=[];
      for (var i=0;i<count;i++){
        var c=t._convSays[i], m=t._convSayMeta[i];
        if (!c || !m || C.confirmedKind(t,i)!=='tag' || m.tagMappingConfidence!=='exact' ||
            m.tagOrdinal!==i || m.speakerRevision!==0 || m.sourceWhoRaw!==c.who ||
            m.promotedBy || c.a2Unsure || typeof c.who!=='string' || typeof c.say!=='string') return hist;
        var n=c.who, q=c.say.replace(/^「([^「」]+)」$/,'$1'), line='「'+q+'」';
        if (!/^[一-龠々ぁ-んァ-ヶー]{2,20}$/.test(n) || F.canon(n)===F.canon(hero) ||
            /^(あなた|主人公|プレイヤー|不明|話者不明|なし|無し|誰か)$/.test(n) ||
            !q.trim() || q.length>80 || /[「」『』<>\r\n]/.test(q) || q.indexOf(n)>=0 ||
            /(?:^|[、。！？」\s])(?:わたし|わたくし|あたし|あたい|おれ|ぼく|僕|俺|私|自分|こちら|こっち|うち|ボク|オレ|僕の名前|私の名前)[はが、，, 　]+(?:[一-龠々ァ-ヶー]{1,12}|[ぁ-ん]{1,6})(?:です|だよ|だぞ|だ[。！、]|[。、！]|$)|(?:と申|といいま|といいます|っていう|名乗|の名前は|の名は|名前は|と呼んで|だよ[！。]?$|です[！。]?$)/.test(q) ||
            pre.indexOf(n)<0 || hist.split(line).length!==2) return hist;
        var a=uniqueSpeaker(F,S.cast.npcs,n), b=uniqueSpeaker(F,u.cast.npcs,n);
        if (!a || !b || ((b.character_id||b.id) && (b.character_id||b.id)!==(a.character_id||a.id))) return hist;
        names.push(n); lines.push(line); marked.push('<say who="'+n+'">'+q+'</say>');
        out.push(line+'と'+n+'が言った。');
      }
      if (count===3 && (names[2]!==names[0] ||
          names.some(function(n){ return lines.some(function(s){ return s.indexOf(n)>=0; }); }) ||
          F.sayKey(lines[2])===F.sayKey(lines[0]) ||
          F.sayKey(lines[2])===F.sayKey(lines[1]))) return hist;
      function conflict(n){
        if (typeof n!=='string' || !n.trim() || names.indexOf(n)>=0) return false;
        return n.split(/[ 　・]+/).concat([n,n.replace(/[ 　・]/g,'')]).some(function(part){
          return part && t.narrative.indexOf(part)>=0;
        });
      }
      if (conflict(hero) || S.cast.npcs.concat(u.cast.npcs).some(function(p){return p && conflict(p.name);})) return hist;
      // 地の文で二人が対で登場し、直前の行動から話者を別に特定できないケースに限定。
      var pair=pre.indexOf(names[0]+'と'+names[1])>=0 ? names[0]+'と'+names[1] : names[1]+'と'+names[0];
      var pos=pre.indexOf(pair);
      // PAIRPOSE1: 所在と姿勢が一人一文ずつ。立ち位置から話者を推測せず、照合済みの元タグだけを使う。
      if (pos<0 && ls('v292DfixPairPose1Off')!=='1'){
        var poses=pre.trim().split(/。\s*/);
        var placed=function(line,n){
          return line.indexOf(n)===0 &&
            /^[はが](?:窓際|窓辺|壁際|隅|床|畳|椅子|いす|イス|ベンチ|ソファー?|(?:机|テーブル|作業台|棚|扉|ドア|仏壇|ベッド|窓|壁|カウンター|椅子|部屋)の(?:前|横|隣|脇|そば|近く|下|隅))に(?:座って|立って|しゃがんで|腰を下ろして)(?:いる|いた)$/.test(line.slice(n.length));
        };
        if (poses.length!==3 || poses[2]!=='' ||
            !((placed(poses[0],names[0]) && placed(poses[1],names[1])) ||
              (placed(poses[0],names[1]) && placed(poses[1],names[0])))) return hist;
      } else if (pos<0 || (pos && !/[。\n　、でに]/.test(pre.charAt(pos-1))) || !/^[はが]/.test(pre.slice(pos+pair.length))) return hist;
      // REPLYBEAT1: 二人の位置に続く短い震えの描写は話者の手掛かりにしない。
      // 人名の出現数を数える範囲だけを変え、履歴・元タグの照合には全文を使う。
      var mentionText=pre;
      if (count===3 && pos===0 && ls('v292DfixReplyBeat1Off')!=='1'){
        var sep=pre.indexOf('。');
        if (sep>pair.length && /^[はが](?:窓辺|窓際|壁際|ベンチ|椅子|ソファー?|舞台の袖|(?:階段|(?:台所の)?テーブル|机|扉|ドア|窓|壁|(?:[一-龠々]{1,3}の)?遺影|仏壇|ベッド|棚|カウンター)(?:の(?:前|横|隣|脇|そば|下))?)に(?:並んで|座って|立って|しゃがんで|腰を下ろして)(?:いる|いた)$/.test(pre.slice(pair.length,sep))){
          var beat=exitText.slice(sep+1).trim();
          if (names.slice(0,2).some(function(n){
            return beat.indexOf(n)===0 && /^の(?:指|指先|手|膝|肩)が(?:小さく|かすかに|細かく|わずかに)?震え(?:た|ていた|ている)。$/.test(beat.slice(n.length));
          })) mentionText=pre.slice(0,sep+1);
        }
      }
      if (mentionText.split(names[0]).length!==2 || mentionText.split(names[1]).length!==2 ||
          /[「」『』“”"｢｣＂‘’]|沈黙|無言|黙|意識|眠|気絶|メモ|録音|再生|放送|読み上げ/.test(lines.map(function(x){return x.slice(1,-1);}).join('\n'))) return hist;
      // BETWEEN1: 三つの発言の間の短い身体描写も、元タグと本文の両方で照合する。
      // 動いた人を次の話者とみなさず、その一行はそのまま残す。
      // TWOBEAT1: 直近の二発言の間に短い身体描写が一行入った場合。動いた人から話者を推定しない。
      var two=count===2 && turns===S.turns && ls('v292DfixTwoBeat1Off')!=='1' &&
        t.inputType==='DO' && /^(?:少し離れて様子を見る|二人を見守る|静かに見守る)。?$/.test(t.playerText) &&
        pos===0 && /^[はが](?:階段の下|ベンチ|椅子|窓際|母の遺影の前|仏壇の前|テーブルの前|カウンターの前)に(?:並んで|座って|立って)(?:いる|いた)。\n$/.test(pre.slice(pair.length)) &&
        !names.some(function(n){return lines.some(function(s){return s.indexOf(n)>=0;});}) &&
        !/演じ|読み|代読|台本|なりすま|声色|練習|稽古|電話|引用|物真似|代弁|手紙|聞こえ|聞いた|メール|まね|芝居|映像|台詞|せりふ|セリフ|貸|借|渡|返|受け取|預|譲|持っ/.test(t.narrative);
      if ((count===3 || two) && ls('v292DfixBetween1Off')!=='1'){
        var parts=t.narrative.slice(at).split('\n');
        if (parts.length===count+1){
          if (two && (parts[0]!==lines[0] || parts[2]!==lines[1])) return hist;
          // BODYLINE1: 一行の動作が三発言の末尾でも、直前の話者とは結び付けない。
          var bodyLine=ls('v292DfixBodyLine1Off')!=='1';
          var gap=two || parts[1]!==lines[1] ? 1 : bodyLine && parts[2]===lines[2] ? 3 : 2;
          var motion=parts[gap];
          if (!names.slice(0,2).some(function(n){
            if (motion.indexOf(n)!==0) return false;
            var rest=motion.slice(n.length);
            if (bodyLine && /^(?:の(?:頬を涙が伝った|目から涙がこぼれた)|[はが](?:両手で手すりを(?:握って|つかんで)いた|左手で右手首を押さえていた|右手で左手首を押さえていた))。$/.test(rest)) return true;
            return /^(?:の(?:指|指先|手|膝|肩)が(?:小さく|細かく|わずかに)?震え(?:た|ていた|ている)|[はが](?:右手で|左手で)?手すりを(?:握った|握り直した|つかんだ|離した))。$/.test(rest);
          })) return hist;
          lines.splice(gap,0,motion);
          marked.splice(gap,0,motion);
          out.splice(gap,0,motion);
        }
      }
      if (names[0].indexOf(names[1])>=0 || names[1].indexOf(names[0])>=0 ||
          F.canon(names[0])===F.canon(names[1]) || F.sayKey(lines[0])===F.sayKey(lines[1]) ||
          plan!==pre+marked.join('\n') || t.narrative!==pre+lines.join('\n') ||
          Math.max(hist.length,used)+out.join('\n').length-lines.join('\n').length>RECENT_BUDGET) return hist;
      return hist.replace(lines.join('\n'),function(){return out.join('\n');});
    } catch(_pair){ return hist; }
  }
  // NEARBY1: 足元の物を拾うまでの動作が明記されているときだけ、発言直前の所在を補う。
  function nearby(hist,blocks,turns,S,u,hero,used){
    try {
      if (blocks.length<2 || !u.currentInput || u.currentInput.type!=='SAY' ||
          typeof u.currentInput.text!=='string' || !u.currentInput.text.trim() || /^続きを自然に進めてください/.test(u.currentInput.text) ||
          ls('v292DfixNearby1Off')==='1' || ls('v292DfixReach1Off')==='1' ||
          ls('v292DfixPairWatch1Off')==='1' || ls('v292DfixPairPause1Off')==='1' ||
          ls('v292DfixReplyWait1Off')==='1') return hist;
      var contact=ls('v292DfixContact1Off')!=='1';
      var ix=turns.length-1, first=Math.max(0,turns.length-blocks.length,ix-(contact ? 5 : 4));
      while (ix>=first && turns[ix] && !(turns[ix]._convSays && turns[ix]._convSays.length)) ix--;
      if (ix<first || ix===turns.length-1) return hist;
      var t=turns[ix], say=t._convSays, ago=turns.length-1-ix;
      if (t.inputType!=='DO' || !Array.isArray(say) || say.length!==3 || typeof t.narrative!=='string' || t.narrative.length>4500 ||
          !/^(?:少し離れて|静かに|黙って|そっと)?(?:二人の様子を見る|二人を見守る|様子を見る)。?$/.test(t.playerText)) return hist;
      var head=/^([一-龠々ぁ-んァ-ヶー]{2,20})と([一-龠々ぁ-んァ-ヶー]{2,20})[はが](ベンチ|ソファー?|長椅子|椅子)に座ってい(?:る|た)。\s*あなたは二人から([二三四五六七八九十2-9２-９]|10|１０)(歩|メートル)離れた(?:ところ|所|場所)に(?:立って)?い(?:る|た)。\n「/.exec(t.narrative);
      if (!head || head[1]===head[2] || !say.every(function(c){return c && (c.who===head[1] || c.who===head[2]);})) return hist;
      // 行動の希望だけでは更新しない。置く→近づく→拾う（→戻る）の全文を照合。
      var set=/^(保冷剤|タオル|ハンカチ|水筒|氷のう|氷嚢|毛布)を自分の足元に置く。?$/.exec(turns[ix+1].playerText);
      if (!set || t.narrative.indexOf(set[1])!==-1 ||
          /貸|借|手から|渡|もら|返|手放|預|受け取|受取|差し出|譲|取り上|移動|引き取|頂戴/.test(t.narrative)) return hist;
      var events=[], item=set[1], extra='', cloth='', took=false, refused=false;
      // CONTACT1: 同じ物の再移動や、差し出す意思だけを受け渡し完了にしない。
      var tail=turns[turns.length-1], offer=contact && ago>=2 &&
        /^(タオル|ハンカチ|毛布|水筒)を(手に持つ|差し出す|自分の足元に置く)。?$/.exec(tail.playerText);
      if (offer){
        cloth=offer[1];
        if (item===cloth || t.narrative.indexOf(cloth)!==-1) return hist;
      }
      for (var j=ix+1;j<turns.length;j++){
        var a=turns[j], body=a.narrative, input=a.playerText;
        if (a.inputType!=='DO' || !body || a._rv || a._edited || a._sflCorrections ||
            (a._convSays && (!Array.isArray(a._convSays) || a._convSays.length)) ||
            (a._convSayMeta && (!Array.isArray(a._convSayMeta) || a._convSayMeta.length)) ||
            typeof body!=='string' || body.length>240 || typeof input!=='string' || input.length>48 ||
            !a.plan || !Array.isArray(a.plan.narrative) || a.plan.narrative.length>6 ||
            !a.plan.narrative.every(function(s){return typeof s==='string';}) || a.plan.narrative.join('\n')!==body ||
            blocks[blocks.length-turns.length+j].slice(-body.length-2)!==body+'\n\n') return hist;
        if (offer && j===turns.length-1) continue;
        if (j>ix+1 && !/^(?:静かに)?(?:様子を見る|見守る|待つ)。?$/.test(input)) return hist;
        var lines=body.split(/。\n?/);
        if (lines.pop()!=='') return hist;
        events=events.concat(lines);
      }
      if ((events.length!==3 && events.length!==4) || events[0]!=='あなたは'+item+'を自分の足元に置いた') return hist;
      var actor=events[1].indexOf(head[1]+'が')===0 ? head[1] : head[2], near=events.length===3;
      if ((events[1]!==actor+'があなたのそばまで歩いてきた' &&
           events[1]!==actor+'が'+head[3]+'から立ち上がり、あなたのそばまで歩いてきた') ||
          events[2]!==actor+'があなたの足元の'+item+'を拾った' ||
          (!near && events[3]!==actor+'が'+head[3]+'に戻った')) return hist;
      if (offer){
        var lead='あなたは'+cloth+'を', text=tail.narrative;
        if (offer[2]==='手に持つ' && (text===lead+'手に持っている。' || text===lead+'手に持った。')){
          extra=cloth+'はあなたの手元。';
        } else if (offer[2]==='自分の足元に置く' && text===lead+'自分の足元に置いた。'){
          extra=cloth+'はあなたの足元。';
        } else if (offer[2]==='差し出す' && text.indexOf(lead+'差し出した。')===0){
          var reply=text.slice((lead+'差し出した。').length).replace(/^\n/,'');
          took=reply===actor+'が'+cloth+'を受け取った。';
          refused=reply===actor+'は受け取らなかった。';
          if (reply && (!near || (!took && !refused))) return hist;
          extra=took ? cloth+'も'+actor+'の手元。' :
            cloth+'はあなたが差し出したところ。'+(refused ? actor+'は受け取らなかった。' : '');
        } else return hist;
      }
      // 元の会話記録と一致し、既存の補足を上書きせず、位置も含めて収まる場合だけ。
      if (hist!==blocks.join('')) return hist;
      var checked=dialogPair(hist,[blocks[blocks.length-1-ago]],[t],S,u,hero,used);
      if (hist===checked) return hist;
      var seats=near ? (head[1]===actor ? head[2] : head[1]) : head[1]+'と'+head[2];
      var label='【発言直前の位置】あなたから'+head[4]+head[5]+'先の'+head[3]+'に'+seats+'。'+
        (near ? actor+'はあなたのそば。' : '')+item+'は'+actor+'の手元。\n\n';
      if (offer){
        var pain=/^(?:ごめん[、。])?((?:右|左)(?:手首|手|腕|肘|肩|膝|足首|足))が痛(?:い|くて[、，]?(?:指を曲げられない|動かせない|力が入らない|立てない|歩けない))。?$/.exec(say[1].say);
        // 物を持つ人と、痛みを訴えた人が同じとは限らない。
        label=label.slice(0,-2)+extra+(pain ? '痛いと話したのは'+say[1].who+'（'+pain[1]+'）。' : '')+
          (near ? actor+'と'+seats+'は離れたまま。' : 'あなたと二人の間にはまだ'+head[4]+head[5]+'の距離。')+'\n\n';
      }
      if (Math.max(used,hist.length)+checked.length-hist.length+label.length>RECENT_BUDGET) return hist;
      return checked+label;
    } catch(_nearby){ return hist; }
  }
  /* PAIRPAUSE1: 一回だけ無言の描写を挟んだ場合にも、同じ二人の台詞を同じ来歴で照合する。 */
  function pairPause(hist,blocks,turns,S,u,hero,used){
    try {
      if (blocks.length<2 || turns.length<2 || ls('v292DfixPairPause1Off')==='1') return hist;
      var t=turns[turns.length-1], body=t.narrative, action=t.playerText;
      // REACH1: 自分の足元に置いたことと、その後に近づいた人が明記された場合。
      // 誰が使ったかは推測せず、ひとつ前の発言者だけを元の本文と照合する。
      function setDown(){
        if (!t || !t.plan || !Array.isArray(t.plan.narrative) ||
            !t.plan.narrative.every(function(line){return typeof line==='string';}) ||
            typeof action!=='string' || action.length>48 || typeof body!=='string' || body.length>180 ||
            ls('v292DfixReach1Off')==='1') return false;
        var m=/^(保冷剤|タオル|ハンカチ|水筒|氷のう|氷嚢|毛布)を自分の足元に置く。?$/.exec(action);
        if (!m) return false;
        var prior=turns[turns.length-2], pair=prior && prior._convSays;
        if (!Array.isArray(pair) || pair.length!==3 ||
            !pair.some(function(c){return c && typeof c.say==='string' && /(?:右|左)(?:手|腕|肩|肘|足|膝|手首|足首)が痛/.test(c.say);})) return false;
        var start='あなたは'+m[1]+'を自分の足元に置いた。';
        if (body===start) return true;
        if (body.indexOf(start)!==0) return false;
        var near=/^\n?([一-龠々ぁ-んァ-ヶー]{2,20})が(?:ベンチから立ち上がり、)?あなたのそばまで歩いてきた。$/.exec(body.slice(start.length));
        return !!near && pair.some(function(c){return c && c.who===near[1];});
      }
      var placed=setDown();
      if (t.inputType!=='DO' || t._edited || t._rv || t._sflCorrections ||
          (t._convSays && (!Array.isArray(t._convSays) || t._convSays.length)) ||
          (t._convSayMeta && (!Array.isArray(t._convSayMeta) || t._convSayMeta.length)) ||
          typeof body!=='string' || typeof action!=='string' || body.length>180 ||
          !/。$/.test(body) || !placed && !/^(?:少し|じっと|黙って|静かに|何も言わずに?|そのまま)?(?:待つ|見守る|様子を見る|二人を見守る|息をひそめる|息を潜める)。?$/.test(action) ||
          !/^[一-龠々ぁ-んァ-ヶー、。　 \r\n]+$/.test(body) ||
          /言|話|声|尋|返|訊|呟|叫|答|囁|思|書|つぶや|ささや|呼|告|口|耳|聞|聴|語|読|録|引用|訂正|先ほど|さっき|先程|役|真似|まね|勘違|間違|錯覚|誤|違う|逆|別人|偽|本当|実は|幻|夢|人違|似て|映像|画面|なりすま|入れ替|入れ換|ふり|振り|台詞|せりふ|セリフ|芝居|演|劇|模倣|代読|代弁|代役|装っ|真実|真相|取り消|取消|撤回|冗談|嘘|うそ|腹話術|スピーカー|再生|放送|物真似|ものまね|吹き替|吹替|アフレコ|思い込|思い違い|誤解|二重|混同|別の人|交代|取り違|なかったこと/.test(body) ||
          blocks[blocks.length-1].slice(-body.length-2)!==body+'\n\n' ||
          (t.plan && (!Array.isArray(t.plan.narrative) || t.plan.narrative.join('\n')!==body))) return hist;
      // 貸し借りの提案を受け渡し済みと描く例があったため、物の移動を伴う会話は見送る。
      var previous=turns[turns.length-2];
      if (!previous || typeof previous.narrative!=='string' || previous.narrative.length>4500 ||
          /貸|借|かして|かりる|渡|わたし[てた]|返|もら|あげ[るたてよな]|預|受け取|受取|譲|手に取|貰|持っ|受け渡|頂戴|ちょうだい/.test(previous.narrative+'\n'+body)) return hist;
      // 待っている間に話者や役割の訂正が判明する場合を除く。短い環境描写のみ。
      var says=previous._convSays;
      if (!Array.isArray(says)) return hist;
      // 三発言の間か直後の手すりの一行は、両手で物を渡した証拠にはしない。
      // この後、元の全文・話者タグを dialogPair で再照合する。
      var transferText=previous.narrative;
      if (says.length===3 && ls('v292DfixBodyLine1Off')!=='1' && ls('v292DfixBetween1Off')!=='1'){
        transferText=transferText.replace(/」\n([一-龠々ぁ-んァ-ヶー]{2,20})[はが]両手で手すりを(?:握って|つかんで)いた。(?=\n|$)/,
          function(line,n){return n===says[0].who || n===says[1].who ? line.replace('両手で','') : line;});
      }
      if (/か[りるれろしすせさそ]|わた[しさすせそ]|ゆず|ひきと|引[きっ]取|引きと|引取|うけと|あずか|受けと|受け[渡取]|手から|手[へ渡元]|手に[入渡置移乗載戻返取]|両手|片手で|移[さしすせそらりるれろっ]|移動|移転|受領|手放|もって|もら|預|差し出|寄こ|よこ[せしす]|頂[いきく]|引き寄|取り上|手元|譲|受渡|受け継|受け[たる]|受取|引き受|譲渡|手交|手渡|受けわた|受け戻/.test(transferText+'\n'+body)) return hist;
      if (placed){
        if (says.length!==3 || ls('v292DfixReplyWait1Off')==='1') return hist;
        return dialogPair(hist,blocks.slice(-2,-1),turns.slice(-2,-1),S,u,hero,used);
      }
      if (says.length===3){
        // REPLYWAIT1: 三発言は、直後の待機が短い環境描写だけのときに限る。
        // 末尾だけで判定すると「担当が変わり、時計の針が進んだ。」も通るため全文を照合。
        if (ls('v292DfixReplyWait1Off')==='1' || ls('v292DfixReplyThree1Off')==='1' ||
            !S.cast || !u.cast || !Array.isArray(S.cast.npcs) || !Array.isArray(u.cast.npcs) ||
            S.cast.npcs.concat(u.cast.npcs).some(function(p){
              return p && typeof p.name==='string' && p.name && body.indexOf(p.name)>=0;
            })) return hist;
        var quiet=body.trim().slice(0,-1).split('。');
        if (quiet.length>2 || !quiet.every(function(line){
          var s=line.trim().replace(/^(?:窓の外|外|廊下|部屋の中|天井|壁)(?:では|で|の)/,'');
          return /^(?:時計の針|秒針)が(?:一つ|ゆっくり|わずかに)?(?:進んだ|動いた)$/.test(s) ||
            /^(?:蛍光灯|電球|灯り|明かり)が(?:一度だけ|一度|わずかに)?(?:瞬いた|明滅した|消えた)$/.test(s) ||
            /^(?:カーテン|木の葉)が(?:少し|わずかに|静かに|ゆっくり)?(?:揺れた|揺れている)$/.test(s) ||
            /^(?:(?:雨|雪)が(?:降り始めた|止んだ)|風が吹いた|(?:水滴|雫)が落ちた|(?:雨音|風の音)が(?:響いた|続いている))$/.test(s);
        })) return hist;
      } else if (says.length!==2) return hist;
      if (body.indexOf(says[0].who)>=0 ||
          body.indexOf(says[1].who)>=0 || body.indexOf(hero)>=0 ||
          /人|彼|誰|私|僕|俺|あなた|あの子|少女|少年|女|男|片方|最初|先に|後者|前者|役|切っ|訴|側|方が|本人|痛|傷|負|助|血|手|指|顔|目|首|息|口|頬|唇|身体|足(?!音)|では|じゃ|なく|ない|なかっ|ずに|けれど|しかし|だが|のは|こそ|判明|分か|わか|だっ|本来|否定|疑|正し|代わ|取り消/.test(body)) return hist;
      var parts=body.trim().split('。');
      if (parts.length>4 || parts.pop()!=='' || !parts.every(function(x){
        return /(?:風|雨|雪|雲|空|光|灯|照明|蛍光灯|電球|音|響き|影|明かり|灯り|水滴|時計|針|車|波|霧|煙|葉|カーテン|扉|ドア|窓|曲|雷|埃|布|火|日差し|夕日|朝日|光線|明り|夜|雫|しずく|日射し)/.test(x) &&
          /(?:揺れ|消え|差し込ん|射し込ん|光っ|灯っ|瞬い|明滅し|鳴っ|響い|続い|止まっ|止ん|降り始め|吹い|通り過ぎ|遠のい|近づい|進ん|動い|傾い|沈ん|落ち|変わっ|舞っ|閉まっ|開い|きしん|流れ|吹き抜け)(?:た|だ|ている|でいる)$/.test(x);
      })) return hist;
      return dialogPair(hist,blocks.slice(-2,-1),turns.slice(-2,-1),S,u,hero,used);
    } catch(_pause){ return hist; }
  }
  /* LASTBEAT1: 最後の独立した台詞。記録係による推定であり誤り得る。
     本文・元タグ・会話カードと来歴が揃うときに限り、送信する写しだけ手動訂正と同じ文型で補う。 */
  function lastBeat(hist, blocks, turns, S, u, hero, used){
    try {
      var F=G.__v292DfixSFL1, C=G.__v292DfixSPK3Core, t=turns[turns.length-1];
      if (!t || !C || !F || !hero || !S.cast || !S.cast.hero || S.cast.hero.name!==hero ||
          !u || !u.cast || ls('v292DfixLastBeat1Off')==='1' || t._rv || t._sflCorrections || t._edited ||
          !Array.isArray(t._convSays) || !Array.isArray(t._convSayMeta) || !t.plan ||
          !Array.isArray(t.plan.narrative) || typeof t.narrative!=='string' || t.narrative.length>4500 ||
          !blocks.length || blocks[blocks.length-1].slice(-t.narrative.length-2)!==t.narrative+'\n\n') return hist;
      var i=t._convSays.length-1, c=t._convSays[i], m=t._convSayMeta[i];
      if (!c || !m || C.confirmedKind(t,i)!=='tag' || !Number.isInteger(m.tagOrdinal) || m.tagOrdinal<0 || m.speakerRevision!==0 || m.sourceWhoRaw!==c.who ||
          m.promotedBy || c.a2Unsure || typeof c.who!=='string' || typeof c.say!=='string') return hist;
      var n=c.who, q=c.say.replace(/^「([^「」]+)」$/,'$1'), quote='「'+q+'」';
      if (!/^[一-龠々ぁ-んァ-ヶー]+(?:[ 　・][一-龠々ぁ-んァ-ヶー]+)?$/.test(n) || n.length>20 ||
          /^(あなた|主人公|プレイヤー|不明|話者不明|なし|無し|誰か)$/.test(n) || F.canon(n)===F.canon(hero) ||
          !q.trim() || q.length>80 || /[「」『』<>\r\n]/.test(q) || q.indexOf(n)>=0 ||
          hist.split(quote).length!==2 || t._convSays.filter(function(x){return x && F.sayKey(x.say)===F.sayKey(q);}).length!==1) return hist;
      var npc=uniqueSpeaker(F,S.cast.npcs,n), send=uniqueSpeaker(F,u.cast.npcs,n);
      if (!npc || !send || ((send.character_id||send.id) && (send.character_id||send.id)!==(npc.character_id||npc.id))) return hist;
      if (t.plan.narrative.length>200) return hist;
      var plan=t.plan.narrative.join('\n');
      if (plan.length>12000) return hist;
      var tags=plan.match(/<say\b[^>]*>[\s\S]*?<\/say>/g)||[];
      var open='<say who="'+n+'">';
      if (m.tagOrdinal!==tags.length-1 ||
          (tags[m.tagOrdinal]!==open+q+'</say>' && tags[m.tagOrdinal]!==open+quote+'</say>') ||
          untag(plan).replace(/\n+/g,'\n')!==t.narrative.replace(/\n+/g,'\n')) return hist;
      var at=t.narrative.indexOf(quote), pre=t.narrative.slice(0,at), post=t.narrative.slice(at+quote.length);
      if (at<0 || !pre.trim() || pre.indexOf(n)<0 || /[「『][^」』]*$/.test(pre) || /[『』]/.test(pre.slice(-80)+post.slice(0,80)) || !/\n$/.test(pre) || (post && !/^\n/.test(post)) ||
          /[「」]/.test(post) || /(?:言|話|尋|返|訊|呟|叫|答|続け|口を開|囁|思|書|声|つぶや|ささや|どな|怒鳴|漏ら|呼|告げ|遮)[^。！？\n]*[。！？：]?\s*$/.test(pre) ||
          /^(?:と|そう|って|などと|[^。！？「」\n]{1,24}(?:言|話|答|呟|叫|尋|返|続|声|囁|つぶや|ささや|怒鳴))/.test(post.trim()) ||
          /録音|メモ|手帳|日記|ノート|メール|手紙|貼り紙|メッセージ|掲示|読み上げ|の声|放送|留守電|独り言|心の中|思い出|聞こえ|聞いた|イヤホン|回想|再生|画面|電話|スピーカー/.test(pre.slice(-120)+post.slice(0,70))) return hist;
      /* 台詞に続く文章があれば、離れた帰属表現も含め補完を見送る。
         前の台詞以降の地の文全体で発話・沈黙・聞き役の手掛かりを優先する。 */
      var context=pre.slice(pre.lastIndexOf('」')+1);
      if (post.trim() || context.indexOf(n)<0 ||
          /切り出|きりだ|切りだ|口を(?:開|ひら|あけ)|付け加|つけ加|付けくわ|つけくわ|言|話[さしすせそを]|声を|声が|尋ね|問い|答え|応じ|囁|呟|叫|怒鳴|ささや|つぶや|漏らし|告げ|続けた|口火|口走|口ごも|発し|口にし|語り|話し始/.test(context) ||
          /黙|だまっ|だまり|沈黙|無言|無口|耳を|聞[きいくか]|聴[きいくか]|きき役|聞き手|相槌|相づち|声も|声が出|声を失|口を(?:閉|つぐ|噤|結)|唇を(?:閉|結)|眠って|意識を失/.test(context)) return hist;
      var add='と'+n+'が言った。';
      if (Math.max(hist.length,used)+add.length<=RECENT_BUDGET) return hist.replace(quote,function(){return quote+add;});
    } catch(ignore){}
    return hist;
  }
  /* ★A4SET1（2026-12-22・GPT #COWORK-3187 A4・#3193 G1・#3194 A1・#3196 H1・既定 ON・まとめの kill localStorage v292DfixA4SETOff='1'＝前の動き）
     利用者が書いた設定のうち、A2 の組み立てで落ちていた 3 つを、書いたとおりに 1 回だけ user へ渡す（世界のきまり → 設定カードは設定の並びの最後＝控え・直近の本文より前）。
     ・設定カード: fix313／951／954 が今回の組み立てで作って system に足した節（__v292Dfix951.lastBlock()）を、そのまま使う（ここでは選び直さない・system の中から見出しで探さない）。
       渡すのは、その節を fix313 が今回実際に足していて（added）、同じ全文が受け取った system にあり、扱いの文（A4_RULE・A4_GM。fix313 の RULE と同じ文）がそろっているときだけ。
       利用者の文（追加指示・きまり・メモ・本文など）の中に、本物と同じ名前・同じ字数・同じ扱いの文の節があっても、それは使わない。確かめられないとき（選択器の停止・控えが無い・足していない・全文が無い）は渡さない。kill v292DfixA4CardsOff='1'
     ・世界のきまり: scene.startRules（fix822 が有効なときだけ・毎回）。kill v292DfixA4RulesOff='1'
     ・始まりの場面: scene.startCondition。物語がまだ 0 回のときだけ、【物語の出発点】の 1 行（fix822 と同じ条件）。kill v292DfixA4StartOff='1'
     ・AI への追加指示（fix297 の今の値・毎回）: ★A4INSTR1（2026-12-22・GPT #COWORK-3196 H2・#3205 V1〜V3・既定 ON・kill v292DfixA4InstrOff='1'＝前の動き〔A2 では届かない〕。まとめの kill と、追加指示そのものの OFF〔v292AiInstrOff〕も効く）。
       専用の節【プレイヤーからの追加指示】として、設定の並びのいちばん最後に 1 回だけ渡す（system には置かない＝語り手の決まりと記録係の依頼に触れない）。
       fix297 が system に足した節は、節を拾う前の写しから外す（追加指示の中の行頭の【記憶…】などが、本物の節として拾われない）。外すのはその節の全文だけで、世界観メモ・記憶メモの文の中にある同じ文は外さない。
       追加指示の文の中では、行頭の【…】（その行の閉じ括弧まで・長さは問わない）を〔…〕に、行頭の「■ GM専用」を「□ GM専用」に替える（この送信の見出し・設定カードの行と同じ形にしない）。「> 」と長い線は下と同じ。
       省くのは、同じ全文が、この送信に実際に残る世界のきまり・世界観メモ・記憶メモにあるときだけ（きまりを渡さない回は省かない）。
     守ること: 空なら 1 バイトも足さない／切り詰めない／省くのは「欄の全文どうしが同じ」ときだけ（一部が同じ・空白や改行が違うときは両方残す）／保存・送信先・Vault・所属の判定には触れない。
     文を変えるのは 2 つだけ: 8 本以上の「―」は 7 本に（控えの差し込みと入力の読み取りの目印）。行頭の「> 」は「＞ 」に（プレイヤーの入力の行の印）。 */
  var A4_RULE = '・下の設定は物語の内部資料。地の文・セリフで説明として書き写さず、人物の言動・物・場の様子ににじませる。', A4_GM = '・「GM専用」の項目は語り手（あなた）だけが知る裏設定。展開の筋道と伏線の整合のためだけに使う。地の文・セリフ・NPCの独白で直接明かさない。プレイヤーが手がかりを積み上げる前に真相を言い当てる描写をしない。手がかりは一度に一つ、物・痕跡・言い淀みで間接的に示す。';
  st.a4 = { cards: 0, rules: 0, instr: 0, start: 0, dup: 0, cardsNoSel: 0, cardsNoMatch: 0, err: 0, chars: 0 };
  function a4On(k){ return ls('v292DfixA4SETOff') !== '1' && ls('v292DfixA4' + k + 'Off') !== '1'; }
  function a4Nl(t){ return String(t == null ? '' : t).replace(/\r\n?/g, '\n').replace(/^\s+|\s+$/g, ''); }
  function a4Safe(t){ return a4Nl(t).replace(/―{8,}/g, '―――――――').replace(/^> /gm, '＞ '); }
  /* 欄の全文 f が、渡る文 have の中に 1 つの欄として（前後が行の切れ目で）入っていて、t がその全文と同じときだけ true */
  function a4Same(t, f, have){ f = a4Nl(f); return !!f && a4Nl(t) === f && ('\n' + have + '\n').indexOf('\n' + f + '\n') >= 0; }
  function a4Cards(sys){ var F = G.__v292Dfix951, blk = null;
    try { if (F && typeof F.isCanary === 'function' && F.isCanary() === true && typeof F.isOff === 'function' && F.isOff() === false && typeof F.lastBlock === 'function') blk = F.lastBlock(); } catch(e){ blk = null; }
    var M = '【設定カード（常に効く確定設定・事典。参照用。本文に説明書きを混ぜない）】\n';
    if (!blk || blk.added !== true || typeof blk.text !== 'string'){ if (sys.indexOf(M) >= 0) st.a4.cardsNoSel++; return ''; }
    var t = blk.text.replace(/^\s+|\s+$/g, ''), H = M + A4_RULE + '\n', p = H.length, gm = t.substr(p, A4_GM.length + 1) === A4_GM + '\n'; if (gm) p += A4_GM.length + 1;
    if (t.lastIndexOf(H, 0) !== 0 || t.charAt(p) !== '■' || (!gm && t.indexOf('\n■ GM専用：') >= 0) || ('\n' + sys + '\n').indexOf('\n' + t + '\n') < 0){ st.a4.cardsNoMatch++; return ''; }
    return a4Safe(t); }
  /* keep: ほかの節として渡る文（世界観メモ・記憶メモ。同じ欄の二重を避ける照合だけに使う） */
  function a4InstrOn(){ return a4On('Instr') && ls('v292AiInstrOff') !== '1'; }
  function a4InstrText(t){ return a4Safe(t).replace(/^【([^】\n]*)】/gm, '〔$1〕').replace(/^■ GM専用/gm, '□ GM専用'); }
  function a4Blocks(sys, S, keep){ var out = [], sc = (S && S.scene) || {}, sentRules = '', add = function(k, head, t, tail){ out.push(head + t + (tail || '')); st.a4[k]++; };
    var dup = function(t){ return a4Same(t, sc.lore, keep) || a4Same(t, sc.memoryNote, keep); };
    if (a4On('Rules')) { try { var R = G.__v292Dfix822; if (R && typeof R.rulesText === 'function' && R.rulesText()){ var rules = a4Safe(sc.startRules); if (rules && dup(rules)) st.a4.dup++; else if (rules && (sentRules = rules)) add('rules', '【世界のきまり】作者が定めた、この物語全体で守る約束。地の文で説明せず、言動と展開に反映する。これが作者用のきまりであることを NPC の知識にしない。本文だけを根拠に NPC へ新しい知識を与えない。\n', rules); } } catch(e){ st.a4.err++; } }
    if (a4On('Cards')) { try { var c = a4Cards(a4Bare(sys)); if (c) add('cards', '', c); } catch(e){ st.a4.err++; } }
    if (a4InstrOn()) { try { var I = G.__v292AiInstr; if (I && typeof I.get === 'function'){ var raw = a4Safe(I.get()), t = a4InstrText(raw); if (t && (raw === sentRules || dup(raw))) st.a4.dup++; else if (t) add('instr', '【プレイヤーからの追加指示】\n', t, '\n（できるだけ反映する。ただし、今回の入力・物理的整合・前の場面との連続性・秘密の扱いは上書きしない。）'); } } catch(e){ st.a4.err++; } }   /* ★A4INSTR1 */
    st.a4.chars = out.join('').length; return out; }
  /* 利用者の文を、元の部品が足した形のまま sys の写しから外す（ちょうど一致するときだけ）。
     きまり・始まりの場面: 別に丸ごと渡すので、節を拾う前に外す（文の中の行頭の【…】を sections() が別の節と読み違えない。渡さないときは外さない）。
     追加指示: 渡さないので、節を拾う写しからは外さない（今の送信を変えない）。カードを探す写しからだけ外す。 */
  function a4Cut(sys, f){ try { var t = typeof f === 'function' ? String(f() || '').replace(/^\s+|\s+$/g, '') : '', i = t ? sys.indexOf(t) : -1; if (i >= 0) sys = sys.slice(0, i) + sys.slice(i + t.length); } catch(e){ st.a4.err++; } return sys; }
  function a4Strip(sys){ var F = G.__v292Dfix822 || {}; if (a4On('Rules')) sys = a4Cut(sys, F.rulesText); if (a4On('Start')) sys = a4Cut(sys, F.condText); if (a4InstrOn()) sys = a4CutAll(sys, G.__v292AiInstr && G.__v292AiInstr.block); return sys; }
  /* ★A4INSTR1: fix297 が足した節の全文だけを外す（何回あっても）。利用者の世界観メモ（【世界設定・参照データ】〜【世界設定ここまで】）と記憶メモの文の中に同じ文があっても、そこは外さない（メモを欠けさせない・GPT #COWORK-3207 X1） */
  function a4CutAll(sys, f){ try { var t = typeof f === 'function' ? String(f() || '').replace(/^\s+|\s+$/g, '') : ''; if (!t || sys.indexOf(t) < 0) return sys;
      var keep = [], i = -1, WH = '【世界設定・参照データ】', WE = '【世界設定ここまで】', S = getS(), m = String((S && S.scene && typeof S.scene.memoryNote === 'string') ? S.scene.memoryNote : '').trim();
      while ((i = sys.indexOf(WH, i + 1)) >= 0){ var e = sys.indexOf(WE, i); keep.push([i, e < 0 ? sys.length : e + WE.length]); }
      if (m && m.indexOf(t) >= 0){ i = -1; while ((i = sys.indexOf(m, i + 1)) >= 0) keep.push([i, i + m.length]); }
      var out = '', p = 0; while ((i = sys.indexOf(t, p)) >= 0){ var mine = false; for (var k = 0; k < keep.length; k++) if (i < keep[k][1] && i + t.length > keep[k][0]) mine = true; out += sys.slice(p, mine ? i + t.length : i); p = i + t.length; }
      return out + sys.slice(p); } catch(e){ st.a4.err++; return sys; } }
  function a4Bare(sys){ var F = G.__v292Dfix822 || {}; return a4Cut(a4Cut(a4Cut(sys, F.rulesText), F.condText), G.__v292AiInstr && G.__v292AiInstr.block); }
  function a4Start(S){ if (!a4On('Start')) return ''; try { var R = G.__v292Dfix822; if (!(R && typeof R.condText === 'function' && R.condText())) return ''; var t = a4Safe(S && S.scene && S.scene.startCondition); if (!t) return ''; st.a4.start++; return '始まりの場面（この状況から始める）: ' + t + '\n'; } catch(e){ st.a4.err++; return ''; } }
  function background(u,S,from,older,cast,sys){
  try{
    if(!from||!G.__v292DfixMEM2?.aOn()||!G.__v292DfixMEM2?.proofOn()||ls('v292DfixEXP1FgOff')==='1')return ''
    const X=G.__v292DfixEXP1,t=S.turns.at(-1),text=u.currentInput?.text||''
    const np=S.cast.npcs,hits=np.filter(p=>p?.name&&text.includes(p.name))
    if(hits.length>1)return ''
    const n=hits[0]?.name||(t._convSays?.length===1&&G.__v292DfixSPK3Core?.items?.({turns:[t]})?.[0]?.speaker)
    const actor=n&&uniqueFullName([S.cast.hero,...np],n),sent=actor&&uniqueFullName(u.cast.npcs,n)
    if(!sent||sent.id!=null&&sent.id!==actor.id||sent.character_id!=null&&sent.character_id!==actor.character_id)return ''
    const key=G.__v292DfixMEM2.actorKey(actor)
    if(!key)return ''
    const xs=X.episodes(n,key,!!u.memoryNotes).sort((a,b)=>b.t-a.t)
    const x=xs[0], one=x&&x.t<from&&x.t!==xs[1]?.t&&!cast.includes(x.s)&&!sys.includes(x.s)&&!older.includes(x.s)
    const note=one?'T'+(x.t+1)+' '+x.s+(x.k?'＝'+X.KINDS[x.k]:''):null
    if(!note)return ''
    const line='・'+n+'の来歴（現在の設定と本文を優先） '+note+'\n'
    return line.length<=100&&older.length+line.length<=600?line:''
  }catch{return ''}
}
  var trialStory = '', trial = '';
  function trialFor(turns, hero, names){
    try {
      if (!trial && (turns.length || G.document.referrer.indexOf('reactionTrial=') < 0)) return '';
      if (!owner() || !docKey()) return '';
      if (!trial && !turns.length && new URLSearchParams(G.location.search).get('new') === '1' && G.document.referrer){
        var u = new URL(G.document.referrer), pick = u.searchParams.get('reactionTrial');
        if (u.origin === G.location.origin && /^\/home(?:\.html)?\/?$/.test(u.pathname) && ['role','place','both'].includes(pick)){
          var sample = [hero].concat(names).join('／').split('').reduce(function(v,c){return (v*31+c.charCodeAt(0))>>>0;},0);
          if (hero && names.length && u.searchParams.get('sample') === sample.toString(36)){ trial = pick; trialStory = docKey(); }
        }
      }
      return trialStory === docKey() ? trial : '';
    } catch(e){ return ''; }
  }
  function build(body, rwx){
    var j = JSON.parse(body), ms = j.messages || [], sys = '', usr = '';
    ms.forEach(function(m){ if (typeof m.content !== 'string') return; if (m.role === 'system') sys += (sys ? '\n\n' : '') + m.content; if (m.role === 'user') usr = m.content; });
    var cut = usr.indexOf('\n\n━━━'), js = cut >= 0 ? usr.slice(0, cut) : usr, uTail = cut >= 0 ? usr.slice(cut) : '';
    var uo = null; try { uo = JSON.parse(js); } catch(e){ uo = null; }
    var sec = { attr: '', tone: '', stSec: '', keep: [], seen: [], kn: [] };
    var a4Sys = a4Strip(sys); sections(a4Sys, sec, true); sections(uTail, sec);   /* ★A4SET1 */
    if (sec.stSec) sec.stSec = staleStrip(sec.stSec);   /* ★A2STALE1: A2 の写しの中だけ・外すものが無ければ同じ文字列 */
    if (!sec.attr){ var mw = /【whoに使う名前】[^\n]*?書く：([^。\n]+)。/.exec(sys); if (mw) sec.attr = '【キャラ属性】\n' + mw[1].split('／').map(function(n){ return '・' + n.replace(/^\s+|\s+$/g, ''); }).join('\n'); }
    var castTxt = '', sceneTxt = '', hero = '', names = [], seen = {};
    if (uo && uo.cast){ var c = uo.cast, pr = c.protagonist || c.hero || null; if (pr && pr.name) hero = String(pr.name); if (pr){ castTxt += '主人公（あなた）' + (pr.name ? '・' + pr.name : '') + ': ' + flat(pr, 1) + '\n'; }
      (c.npcs || []).forEach(function(n){ if (n && n.name){ castTxt += n.name + ': ' + flat(n, 1) + '\n'; seen[n.name] = 1; names.push(String(n.name)); } }); }
    var S = getS(), capOn = castAppOn() && !!(S && S.turns && S.turns.length), actx = null;   /* ★A2CASTAPP1: 0 ターン目（幕開け）は全員の初期設定を出発点に書くので、今のまま全員を載せる */
    try { ((S && S.cast && S.cast.npcs) || []).forEach(function(n){ if (!n || !n.name) return; if (names.indexOf(String(n.name)) < 0) names.push(String(n.name)); if (seen[n.name]) return;
        if (capOn){ if (actx === null) actx = appCtx(S, uo && uo.currentInput ? uo.currentInput.text : ''); if (!appearedLike(n, actx)){ st.castApp.skipped++; return; } st.castApp.added++; }   /* ★A2CASTAPP1 */
        castTxt += n.name + ': ' + flat({ desc: n.desc, personality: n.personality, speech: n.speech, gender: n.gender, age: n.age, role: n.role }) + '\n'; });
      if (!hero && S && S.cast && S.cast.hero && S.cast.hero.name) hero = String(S.cast.hero.name); } catch(e){}
    if (!hero) throw new Error('no-hero');
    /* 【キャラ属性】が無い物語（性別などの情報が無く fix366 が足さない）は、登場人物の名前の一覧で作る（記録係が名前の表として読む） */
    if (!sec.attr) sec.attr = '【キャラ属性】\n' + [hero].concat(names).map(function(n){ return '・' + n; }).join('\n');
    /* 【呼称の固定】は fix459（外側）が【話者】へまとめて消すので、無ければ同じ文で作る（試験 A2G では fix459 を止めていたので、この見出しがそのまま残っていた） */
    if (sec.seen.indexOf('【呼称の固定】') < 0){ var hl = [hero].concat(names), mh = /既出の存在は必ずこの呼称で呼ぶ:\s*([^。\n]+)。/.exec(sys);
      if (mh) mh[1].split(/[、,]/).forEach(function(x){ x = x.trim(); if (x && hl.indexOf(x) < 0) hl.push(x); });
      sec.keep.unshift('【呼称の固定】既出の存在は必ずこの呼称で呼ぶ: ' + hl.join('、') + '。同じ存在に別の呼称を作らない。本当に新しい存在にだけ新しい呼称を付ける。'); sec.seen.push('【呼称の固定】'); sec.kn.unshift('【呼称の固定】'); }
    if (uo && uo.scene && typeof uo.scene === 'object'){ for (var k in uo.scene){ if (INTERNAL[k]) continue; var v = uo.scene[k]; if (v == null || v === '') continue; if (typeof v === 'object'){ try { v = JSON.stringify(v); } catch(e){ continue; } } sceneTxt += ((LBL[k] !== undefined && LBL[k]) ? LBL[k] : k) + ': ' + String(v) + '\n'; } }   /* 通常の送信と同じく丸ごと（切ると世界設定が欠ける・#FUN1-24 Q1） */
    var turns = (S && S.turns) || [], free = hfOn();
    var pick = free ? trialFor(turns, hero, names) : '';
    var react = (pick === 'role' || pick === 'both') && ls('v292DfixREACTION1Off') !== '1';
    /* OPENPLACE1: 全員の設定は載せる。同行は明示された配置に反しないときの既定。 */
    if (names.length && !turns.length) sceneTxt += (pick === 'place' || pick === 'both') && ls('v292DfixOPENPLACE1Off') !== '1'
      ? '登録人物: ' + names.join('・') + '（居場所・同行・通信は設定と入力を優先し、矛盾しない場合のみ主人公と同行）\n'
      : '一緒にいる人物: ' + names.join('・') + '（物語の始まりから、あなたと一緒に行動している）\n';
    /* 直近の本文: 最新の回は必ず入れ、それより前は回ごとに上限まで（回の途中では切らない）。最新の回だけで上限を超えるときは、
       送る写しの中だけ頭を削って末尾を残す（保存された本文は変えない・#FUN1-24 Q3） */
    var blocks = [], total = 0, from = turns.length;
    function tailTo(il0, nar, cap){ var room = cap - (il0 ? il0.length + 2 : 0) - 4; return (il0 ? il0 + '\n\n' : '') + '……' + nar.slice(nar.length - Math.max(room, 0)) + '\n\n'; }
    var p2 = punct2On();   /* ★PUNCT2: 長さの計算（b・total）は鍵なしと同じ写しで行い、入れる文字だけ b2 にする。無効なら b2 === b */
    var t0loc = null;
    for (var i = turns.length - 1; i >= 0; i--){ var t = turns[i] || {}, il0 = inLine(t.inputType, t.playerText); if (i === 0 && il0 && t0On()){ var l0 = t0Loc(t); if (l0 !== null){ il0 = ''; t0loc = l0; st.t0in = (st.t0in || 0) + 1; } } var u0 = untag(t.narrative), nar = smooth(u0), nar2 = p2 ? smooth2(u0, nar) : nar, b = (il0 ? il0 + '\n\n' : '') + nar + '\n\n', b2 = p2 ? (il0 ? il0 + '\n\n' : '') + nar2 + '\n\n' : b;
      if (!blocks.length){ var cap0 = RECENT_BUDGET - (i > 0 ? PREV_RES : 0); if (b.length > cap0){ b = tailTo(il0, nar, cap0); b2 = p2 ? tailLike(b, il0, nar2) : b; st.trimmed++; } }
      else if (blocks.length === 1){ if (total + b.length > RECENT_BUDGET){ b = tailTo(il0, nar, RECENT_BUDGET - total); b2 = p2 ? tailLike(b, il0, nar2) : b; st.trimmed++; blocks.unshift(b2); total += b.length; from = i; break; } }
      else if (total + b.length > RECENT_BUDGET) break;
      blocks.unshift(b2); total += b.length; from = i; }
    var hist = blocks.join(''), older = '';
    if (from > 0 && uo){   /* 入りきらない古い回: 今の送信の控え（earlierFacts の該当する回の行と storySoFar） */
      var items = (uo.earlierFacts && Array.isArray(uo.earlierFacts.items)) ? uo.earlierFacts.items : [];
      var lines = items.filter(function(x){ var m = /^(\d+)ターン目/.exec(String(x)); return !m || +m[1] <= from; }).map(function(x){ return '・' + String(x).slice(0, 200); });
      if (!(rwx && rwx.length)){
        lines = completeOldInputs(lines, turns, from);
        lines = followupLine(lines, turns, from, uo, S, hist);
        lines = pastSource(lines, uo, S, turns, from, hist, hero);
        lines = pastAttendance(lines, uo, S, turns, from, hist, hero);
        var unpaired=lines; lines=pairEarlier(lines,uo,S,turns,from,hist,hero);
        if (lines===unpaired) lines=keepReply(lines,uo,S,turns,from,hist,hero);
        lines = heardPledge(lines, uo, S, turns, from, hist, hero);
        lines = handResult(lines, uo, S, turns, from, hist, hero);
        lines = oldExchange(lines,uo,S,turns,from,hist,hero);
        lines = pastWho(lines, uo, S, turns, from, hist, hero);
        lines=priorCheck(lines,uo,S,turns,from,hist,hero,sec.stSec);
      }
      if (uo.storySoFar && typeof uo.storySoFar === 'string') lines.unshift('・' + smooth(summaryHead(compact(uo.storySoFar,S,blocks.at(-1),rwx),rwx)));
      if (lines.length) older = '【以前の控え（入力は意図・発言。結果は本文優先）】\n' + lines.join('\n') + '\n\n';
    }
    var beforeManual=hist; hist=manualHistory(hist,blocks,turns,S,uo,hero,total);
    if (!(rwx && rwx.length)){
      // SAYCHAIN1: 手動訂正を先に確保し、別の回の二人の発言も既存の照合と残り字数の範囲で残す。
      if (hist!==beforeManual && ls('v292DfixSayChain1Off')!=='1'){
        var withManual=hist, usedManual=total+hist.length-beforeManual.length;
        hist=dialogPair(withManual,blocks,turns,S,uo,hero,usedManual);
        if (hist===withManual) hist=pairPause(withManual,blocks,turns,S,uo,hero,usedManual);
      }
      if (hist===beforeManual) hist=dialogPair(hist,blocks,turns,S,uo,hero,total);
      if (hist===beforeManual) hist=lastBeat(hist,blocks,turns,S,uo,hero,total);
      if (hist===beforeManual) hist=pairPause(hist,blocks,turns,S,uo,hero,total);
      if (hist===beforeManual) hist=nearby(hist,blocks,turns,S,uo,hero,total);
    }
    total+=hist.length-beforeManual.length;
    var cur = (uo && uo.currentInput) || {}, kind = String(cur.type || ''), inp = f333In(String(cur.text || ''), kind, turns.length), il = inLine(kind, inp);   /* ★A2F333IN: 枠でなければ同じ文字列 */ if (/^続きを自然に進めてください/.test(inp)){ kind = 'CONT'; inp = ''; }
    if (t0loc !== null && t0loc && sceneTxt.indexOf(t0loc) < 0) sceneTxt += '物語の始まりの場所: ' + t0loc + '\n';   /* ★A2T0IN1: 場面の始まりの事実は保つ */
    if (!turns.length) sceneTxt += a4Start(S);   /* ★A4SET1 */
    var a4 = a4Blocks(a4Sys, S, sec.keep.join('\n'));   /* ★A4SET1 */
    if (free) st.hf.role++;
    var SYS = '＜あなたの役割＞\n' + role(hero, free, react) + '\n\n' + sec.attr + (sec.tone ? '\n\n' + sec.tone : '') + (sec.stSec ? '\n\n' + sec.stSec : '');
    if(castTxt&&!rwx?.length)castTxt+=background(uo,S,from,older,castTxt,SYS+sec.keep.join());
    var USR = (castTxt ? '【登場人物】\n' + castTxt.replace(/\s+$/, '') + '\n\n' : '') + (sceneTxt ? '【物語の出発点】\n' + sceneTxt.replace(/\s+$/, '') + '\n\n' : '')
      + (sec.keep.length ? sec.keep.join('\n\n') + '\n\n' : '') + (a4.length ? a4.join('\n\n') + '\n\n' : '') + older + '――――――――\n\n'
      + (turns.length ? (hist + il).replace(/\s+$/, '') : 'この物語の始まりの場面を書いてください。' + firstIn(inp, il))   /* ★A2FIRSTIN1 */
      + ((rwx && rwx.length) ? '\n\n' + rwx.join('\n') : '');   /* ★A2RW1: 拾った指示を「> 入力」の直後に 1 段だけ（無ければ 1 バイトも足さない） */
    if (pick) try { G.document.title = 'Chronicle 比較用 ' + (react && SYS.includes(HF_REACTION) ? '反応' : '現行') + (sceneTxt.includes('居場所・同行・通信は設定と入力を優先') ? ' 配置' : ''); } catch(e){}
    j.messages = [{ role: 'system', content: SYS }, { role: 'user', content: USR }];
    j.temperature = 0.7; j.frequency_penalty = 0; j.presence_penalty = 0; j.max_tokens = 900; j.stop = ['\n> '];
    return { body: JSON.stringify(j), info: { kind: kind || (turns.length ? 'CONT' : 'OPEN'), turns: turns.length, recentFrom: from, recentChars: total, olderLines: older ? older.split('\n').length - 3 : 0, sysLen: SYS.length, usrLen: USR.length, kept: sec.kn, st: sec.stSec ? sec.stSec.split('\n').length - 1 : 0, rw: (rwx && rwx.length) ? rwx.length : 0, t0: t0loc !== null ? 1 : 0 } };
  }
  var of = G.fetch;
  if (typeof of === 'function'){
    G.fetch = function(u, o){
      var main = false; try { main = isMain(o); } catch(e){}
      if (!main) return of.apply(this, arguments);
      if (!active()) { noteSend(false); diag(0); return of.apply(this, arguments); }   /* ★A2STALE1: 送り方の記録はメモリだけ（送る中身は変えない） */
      st.active++; noteSend(true);
      var rwx = null; try { if (rwOn()){ var raw0 = rwRaw(o.body), k1 = docKey(), n1 = rwTurns(); st.rw.seen++; rwx = rwDetect(raw0, o, k1, n1); if (rwx.length) st.rw.carried++; rwRemember(raw0, k1, n1); } } catch(_rw){ rwx = null; }   /* ★A2RW1: 失敗したら拾わない（前の動き） */
      var b; try { b = build(o.body, rwx); }
      catch(e){ st.fail++; st.last = { t: Date.now(), ok: false, why: String(e && e.message || e).slice(0, 80) }; try { console.warn('[A2SEND1] build failed:', st.last.why); } catch(_){}
        var err = new Error('A2SEND1_BUILD_FAILED: ' + st.last.why); err.a2send = true; return Promise.reject(err); }
      st.built++; st.last = { t: Date.now(), ok: true, info: b.info };
      diag(1);
      try { var __B = G.__v292DfixBEAT1, __bb = (__B && typeof __B.after === 'function') ? __B.after(b.body, b.info, rwx) : null; if (typeof __bb === 'string' && __bb) b = { body: __bb, info: b.info }; } catch(_bt){}   /* ★BEAT1（試用専用・既定 OFF・FIX_INDEX 666）: 「続きを書く」の回だけ、user の末尾にメモを 1 つ。null なら今までと同じ body */
      var o2 = {}; for (var k in o) o2[k] = o[k]; o2.body = b.body;
      /* 送ってから返事が来るまで、同じ物語・同じ Owner・同じ印のままか（#FUN1-24 Q1）。変わっていたら返事を使わない */
      var k0 = docKey(), a0 = a2acct();
      var __self = this, __go = function(){ return of.call(__self, u, o2).then(function(r){
        var ok = docKey() === k0 && a0 !== null && a2acct() === a0 && flagOrAll(getS()) && !killed();
        if (ok) return r;
        st.ctxChanged++; st.last = { t: Date.now(), ok: false, why: 'context-changed' };
        var err = new Error('A2SEND1_CONTEXT_CHANGED'); err.a2send = true; throw err; }); };
      /* ★EVMEM1（既定 OFF）: 出来事の記憶。before が null なら今までと同じ 1 回の送信。文字列が返ったときだけ、その body で送る。失敗・打ち切りは元の body のまま */
      var __ev = null; try { var __E = G.__v292DfixEVMEM1; if (__E && typeof __E.before === 'function') __ev = __E.before(b.body, u, o2, of, __self); } catch(_ev){ __ev = null; }
      if (!__ev || typeof __ev.then !== 'function') return __go();
      var __chk = function(nb){ if (!(docKey() === k0 && a0 !== null && a2acct() === a0 && flagOrAll(getS()) && !killed())) { st.ctxChanged++; st.last = { t: Date.now(), ok: false, why: 'context-changed-before-send' }; var e2 = new Error('A2SEND1_CONTEXT_CHANGED'); e2.a2send = true; throw e2; } if (typeof nb === 'string' && nb) o2.body = nb; return __go(); };   /* 検索を待つ間に物語・アカウント・A2 の印が変わっていたら、本文も送らない */
      return __ev.then(__chk, function(){ return __chk(null); });
    };
  }
  /* ★A2FRONT1（2026-12-14・GPT #FUN1-86 Q3 候補 4 GO・既定 ON・kill localStorage v292DfixA2FRONT1Off='1'＝前の動き。A2RW1 の kill とは別）
     fix333 は Api.call の境界で「【この一手で前面に出す人物】」を system に足し、そのとき前面化の順番（lastBeatTurn・__pool・回し順の記録 v292Dfix333Rot2）を進める。
     A2 の送信はこの行を残さない（AI に届かない）のに、順番だけが進んでいた。→ A2 が有効な送信では、fix333 の前面化の候補の受け口
     （fgStates333 が呼ぶ NPRES の fgRestrict）が空の候補を返す＝selectForeground が最初の行で null を返し、順番・記録・前面化の行のどれも動かない。
     fix333（保護ファイル）は変えない。従来の送り方（A2 でない）・kill では元の fgRestrict をそのまま呼ぶ（1 バイトも同じ）。身体状態・正史と書き直し（validateAll）は候補に関係しないので変わらない。 */
  function frontOn(){ return ls('v292DfixA2FRONT1Off') !== '1'; }
  st.front = { installed: 0, skipped: 0 };
  function frontInstall(){ try { var N = G.__v292DfixNPRES; if (!N || typeof N.fgRestrict !== 'function') return false; if (N.fgRestrict.__a2front1) return true;
      var orig = N.fgRestrict, w = function(states, text){ try { if (frontOn() && active(true)){ st.front.skipped++; return {}; } } catch(e){} return orig.apply(this, arguments); };
      w.__a2front1 = true; N.fgRestrict = w; st.front.installed++; return true; } catch(e){ return false; } }
  (function frontPoll(n){ if (frontInstall() || n > 60) return; setTimeout(function(){ frontPoll(n + 1); }, 500); })(0);
  try { G.addEventListener('load', function(){ frontInstall(); }); } catch(e){}
  G.__v292DfixA2SEND1 = { ver: VER, active: active, a2acct: a2acct, herofree: { on: hfOn, active: hfActive, lines: function(){ return [HF_L1, HF_L2]; } }, stats: function(){ return JSON.parse(JSON.stringify(st)); }, build: build, budget: function(){ return RECENT_BUDGET; },
    rw: { on: rwOn, detect: rwDetect, templates: function(){ return RW_T.map(function(x){ return x.k; }).concat(RW_R.map(function(x){ return x.k; })); } },
    t0: { on: t0On, loc: t0Loc }, first: { on: fiOn }, f333: { on: f333On, parse: f333Parse, input: f333In, hooked: function(){ var Z = G.__v292DfixSCENE1; return !!(Z && Z.begin && Z.begin.__a2raw); } }, castApp: { on: castAppOn }, front: { on: frontOn, install: frontInstall }, stale: { on: staleOn, strip: staleStrip, stripHo: stripHo, mode: function(){ return JSON.parse(JSON.stringify(sendMode)); } },
    punct2: { on: punct2On, level: punct2Level, ownerGo: P2_OWNER_GO, smooth2: function(t){ return smooth2(t, null); }, tailLike: tailLike },
    punct: { line: smoothLine, smooth: smooth, untag: untag, consts: function(){ return { PC: JSON.parse(JSON.stringify(PC)), PART: PART, NEXT_END: NEXT_END, SEG_END: SEG_END, rule: 'B' }; } } };   /* ★A2READ1: 規則は 1 つ（smoothLine）。smooth は PUNCT1 そのもの（kill v292DfixPUNCT1Off を見る） */
})();
