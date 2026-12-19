/* v292DfixEVMEM1 — 出来事の記憶（出来事の索引＋元の本文の参照）r2（2026-12-19・隔離実装・未出荷。r2＝GPT #COWORK-3119 の独立レビュー M1〜M6 を反映）
   設計: claude/evmem1_design_2026-12-19.md。GPT #COWORK-3111／3112／3115／3116／3117。
   既定 OFF。ON: localStorage v292DfixEVMEM1On='1' かつ Owner（fix893 serverMe＝MEM2 と同じ判定）。
   kill: v292DfixEVMEM1Off='1'（新しい記録・検索・送信への追加のすべてを止め、メモリの中の記録も捨てる）。
   選び方: v292DfixEVMEM1Mode='always'（毎回 AI に選ばせる）／それ以外＝'cue'（入力が過去を指す言い方のときだけ）。
   P1 記録: 既存の記録係（LEAN1 fillOne）の依頼に出来事の書式と入力を足す（LEAN1 から recAsk／recGot を呼ぶ）。
   P2 記録の置き場所（r4）: メモリの中だけ（物語＋アカウントごとの表: ターンの番号 → { 指紋, items:[{text,types,people,thing,holder,ended}] }）。ターンにもセーブにも送信にも書かない。再読込・物語の切替・kill で消える。
   P3 索引: 送信のたびにメモリの表から組み立て直す。指紋（入力＋本文＋手動の話者訂正。次の回ができた後は話者の並びも）が今のターンと合わない記録は捨てる。
   P4 選ぶ: 一覧を 40 行・1,600 字に絞る → AI 検索（1 回・1.5 秒で打ち切り・再送なし）→ 番号の存在と後の変化を JS で確かめ直す。
   r2: 物語・アカウントが分からないときは記録も検索もしない／記録係の依頼の時点の物語・アカウント・ターン数・入力を固定し、本文が全文一致する「次のターン」にだけ付ける／
       検索の答えは「なし」か番号だけの並びだけを受け取り、見せた一覧の番号だけを使う／検索の間に履歴が変わったら結果を捨てる／後の変化を出せないときは古い状態も出さない／
       検索の送信は決まった項目だけで組み、自前の中断の信号を持つ／保存できていない間は出来事欄を足さず、既にある欄も外す。
   P5 出す: A2SEND1 の「控え」の後ろに、選んだ回の元の本文（各 200 字まで・古い順・最大 3 回）。
   失敗・空・打ち切り・例外のときは何も足さない（A2SEND1 の送信は今までと同じ）。 */
(function(){
  'use strict';
  var G = (typeof window !== 'undefined') ? window : this; if (!G || G.__v292DfixEVMEM1) return;
  var VER = 'EVMEM1-r4.3', MEMO_MS = 120000, TMO = 1500, MAX_ITEMS = 2, MAX_TURNS = 3, CUT = 200, PEND_MS = 60000;
  var st = { ask: 0, got: 0, items: 0, drop: 0, attach: 0, search: 0, hit: 0, timeout: 0, late: 0, reuse: 0, shared: 0, edited: 0, bad: 0, changed: 0, fpMiss: 0, inval: 0, err: 0, skip: {}, last: null };
  function note(k){ st.skip[k] = (st.skip[k] || 0) + 1; }
  function ls(k){ try { return G.localStorage.getItem(k); } catch(e){ return null; } }
  function owner(){ try { var f = G.__v292Dfix893, me = (f && typeof f.serverMe === 'function') ? f.serverMe() : null; return !!me && me.entitlement === 'owner' && (!me.status || me.status === 'active'); } catch(e){ return false; } }
  function stories(){ var v = ls('v292DfixEVMEM1Stories'); return v ? String(v).split(/[\s,]+/).filter(Boolean) : []; }
  function inQa(){ var k = docKey(); if (!k) return false; var L = stories(); return L.length > 0 && (L.indexOf(k) >= 0 || L.indexOf(k.replace(/^chr6_slot_/, '')) >= 0); }   /* r4.1（R7）: 試用の対象は、鍵 v292DfixEVMEM1Stories に ID を書いた物語だけ。書いていない・今の物語が分からないときは動かない */
  function on(){ return ls('v292DfixEVMEM1Off') !== '1' && ls('v292DfixEVMEM1On') === '1' && owner() && inQa(); }
  function mode(){ return ls('v292DfixEVMEM1Mode') === 'always' ? 'always' : 'cue'; }
  function getS(){ try { return typeof G.__chronicleGetState === 'function' ? G.__chronicleGetState('evmem1') : null; } catch(e){ return null; } }
  function docKey(){ try { var k = G.__chronicleDocumentStoryKey; return (typeof k === 'string' && k) ? k : null; } catch(e){ return null; } }
  function acct(){ try { var f = G.__v292Dfix893, me = (f && typeof f.serverMe === 'function') ? f.serverMe() : null; return (me && me.accountId != null && me.accountId !== '') ? String(me.accountId) : null; } catch(e){ return null; } }
  function full(){ try { var f = G.__v292Dfix543, u = (f && typeof f.unsaved === 'function') ? f.unsaved() : null; return !!(u && u.active); } catch(e){ return false; } }   /* 保存できていない（容量不足など）の間は、出来事欄を足さない */
  function hash(s){ var a = 0x811c9dc5; s = String(s); for (var i = 0; i < s.length; i++){ a ^= s.charCodeAt(i); a = Math.imul(a, 0x01000193); } return (a >>> 0).toString(36) + '.' + s.length.toString(36); }
  /* r4.3（#COWORK-3125 Q2）: 段階ごとの件数だけを数える（本文・入力・出来事の文・人物名は残さない。メモリだけ） */
  function cm(g, k){ try { var m = st.m || (st.m = { t: {}, e: {}, s: {}, x: {}, d: {} }); m[g][k] = (m[g][k] || 0) + 1; } catch(e){} }
  function noteT(k){ note(k); cm('t', k); }
  function plain(s){ return String(s || '').replace(/<[^>]+>/g, ''); }
  function norm(s){ return plain(s).replace(/\s+/g, ''); }
  function normSay(s){ return String(s || '').replace(/<say\b[^>]*\bwho\s*=\s*"([^"]{1,24})"[^>]*>/g, '〔$1〕').replace(/<[^>]+>/g, '').replace(/\s+/g, ''); }
  function wOf(t){ try { return ((t && t._convSays) || []).map(function(x){ return String((x && (x.who || x.speaker)) || ''); }).join('|'); } catch(e){ return '?'; } }
  function coreFp(t){ var c = ''; try { c = (t && t._sflCorrections) ? JSON.stringify(t._sflCorrections) : ''; } catch(e){ c = '?'; } return hash(String((t && t.playerText) || '') + '\u0001' + normSay(t && t.narrative) + '\u0001' + c); }   /* 入力・本文（話者タグ付き）・手動の話者訂正 */
  function fp(t){ return hash(coreFp(t) + '\u0001' + wOf(t)); }
  /* r4.2（R10b）: 話者の確かめ。本文の <say who> の並び／その回に分かっている話者の顔ぶれ／出来事の人物との突き合わせ */
  function whoSeq(s){ var out = [], re = /<say\b[^>]*\bwho\s*=\s*"([^"]{1,24})"/g, m; s = String(s || ''); while ((m = re.exec(s))) out.push(m[1].replace(/\s+/g, '')); return out; }
  function bare(x){ return norm(x).replace(/[「」『』]/g, ''); }
  function sayPairs(s){ var out = [], re = /<say\b[^>]*\bwho\s*=\s*"([^"]{1,24})"[^>]*>([\s\S]*?)<\/say\s*>/g, m; s = String(s || ''); while ((m = re.exec(s))) out.push({ w: m[1].replace(/\s+/g, ''), x: bare(m[2]) }); return out; }   /* 本文の <say who="…">台詞</say> の（話者・台詞）の並び */
  function convPairs(t){ var out = []; try { ((t && t._convSays) || []).forEach(function(x){ out.push({ w: String((x && (x.who || x.speaker)) || '').replace(/\s+/g, ''), x: bare(x && (x.say || x.text)) }); }); } catch(e){} return out; }   /* アプリが控えた会話ログの（話者・台詞）の並び。アプリは本文の <say> を「」に直し、話者をここへ移す */
  function sameLine(a, b){ return !!a && !!b && (a === b || (a.length >= 4 && b.indexOf(a) >= 0) || (b.length >= 4 && a.indexOf(b) >= 0)); }
  function spkKept(ans, t, hero){   /* r4.2（R10b）: AI の答えで話者が分かっていた台詞が、確定した回でも全部同じ話者のまま残っているか。'ok'｜'changed'（話者が変わった）｜'missing'（台詞が見つからない）｜'extra'（答えに無い、主人公以外の話者の台詞が増えた） */
    var fin = sayPairs(t && t.narrative); if (!fin.length) fin = convPairs(t); var h = String(hero || '').replace(/\s+/g, ''), i, j, m, used = [];
    for (i = 0; i < ans.length; i++){ m = []; for (j = 0; j < fin.length; j++) if (sameLine(ans[i].x, fin[j].x)){ m.push(fin[j]); used[j] = 1; } if (!m.length) return 'missing'; if (!m.some(function(f){ return f.w === ans[i].w; })) return 'changed'; }
    for (j = 0; j < fin.length; j++) if (!used[j] && !(fin[j].w === 'あなた' || fin[j].w === '主人公' || (h && samePerson(fin[j].w, h)))) return 'extra';
    return 'ok'; }
  function speakersOf(t){ var out = whoSeq(t && t.narrative); try { ((t && t._convSays) || []).forEach(function(x){ var w = String((x && (x.who || x.speaker)) || '').replace(/\s+/g, ''); if (w) out.push(w); }); } catch(e){} return out.filter(function(x, i){ return out.indexOf(x) === i; }); }
  function samePerson(a, b){ a = String(a || ''); b = String(b || ''); return !!a && !!b && (a === b || (b.length >= 2 && a.length > b.length && (a.indexOf(b) === 0 || a.lastIndexOf(b) === a.length - b.length)) || (a.length >= 2 && b.length > a.length && (b.indexOf(a) === 0 || b.lastIndexOf(a) === b.length - a.length))); }   /* 「柊真白」と「真白」（姓か名のどちらか）。途中だけの一致は同じ人にしない */
  function spkOk(it, sp, hero){ var h = String(hero || '').replace(/\s+/g, ''); return sp.every(function(n){ return n === 'あなた' || n === '主人公' || (h && samePerson(n, h)) || (it.people || []).some(function(p){ return samePerson(n, String(p).replace(/\s+/g, '')); }); }); }   /* その回に話した人が、全員その出来事の人物に入っているときだけ「話者と食い違わない」とみなす（確かめられない出来事は見送る） */   /* ＋会話ログの話者の並び */
  /* ---- r4: 記録の置き場所はメモリの中だけ（ターンにもセーブにも書かない）。物語・アカウントが変わる／kill／再読込で消える ---- */
  var mem = { key: null, acct: null, by: {} }, gen = 0, memo = null, flight = null, pend = [];
  function invalidate(){ gen++; memo = null; flight = null; pend.length = 0; st.inval++; }
  function killAll(){ if (mem.key !== null || memo || flight || pend.length) invalidate(); mem = { key: null, acct: null, by: {} }; }   /* kill・Owner でなくなった・ログアウト: 記録も、検索の結果も、待ちも全部捨てる */
  function store(){ var k = docKey(), a = acct(); if (mem.key !== k || mem.acct !== a){ if (mem.key !== null) invalidate(); mem = { key: k, acct: a, by: {} }; } return mem.by; }
  function inLine2(kind, input){ input = String(input || '').replace(/^\s+|\s+$/g, ''); if (!input || /^続きを自然に進めてください/.test(input)) return ''; if (kind === 'DO') return 'あなたは' + input + (/[。！？!?]$/.test(input) ? '' : '。'); if (kind === 'SAY') return 'あなたは言う。「' + input.replace(/^「|」$/g, '') + '」'; if (kind === 'STORY') return input; return ''; }   /* A2SEND1 が送信に書く「> 入力」の行と同じ形 */
  function inKey(t){ var l = inLine2(t && t.inputType, t && t.playerText).replace(/\s+$/, ''); return (l.indexOf('\n') >= 0 || l.length > 300) ? null : norm(l); }   /* r4.1（R9）: 入力の全体で照合する。複数行・300 字を超える入力は照合できないので、記録の対象外 */
  function fullInput(usr){ usr = String(usr || ''); var i = usr.lastIndexOf('\n> '); if (i < 0){ if (usr.indexOf('> ') !== 0) return { ok: true, line: '' }; i = -1; }   /* 入力の行が無い送信（始まりの回など） */
    var t = usr.slice(i + 3).split('\n\n【重要・書き直し】')[0].replace(/\s+$/, ''); return (t.indexOf('\n') >= 0 || t.length > 300) ? { ok: false, line: '' } : { ok: true, line: t }; }   /* 「> 入力」の行から送信の終わりまでが、1 行・300 字以内のときだけ、今回の入力として扱う（「続きを書く」の回・長い入力は対象外） */
  function castNames(S){ var out = []; try { if (S && S.cast){ if (S.cast.hero && S.cast.hero.name) out.push(String(S.cast.hero.name)); (S.cast.npcs || []).forEach(function(x){ if (x && x.name) out.push(String(x.name)); }); } } catch(e){} return out; }
  function heroName(S){ try { return (S && S.cast && S.cast.hero && S.cast.hero.name) ? String(S.cast.hero.name) : ''; } catch(e){ return ''; } }
  function toks(s, names){ var out = [], re = /[一-龥々]+|[ァ-ヶー]{2,}/g, m; s = String(s || ''); while ((m = re.exec(s))){ var w = m[0]; if (names && names.indexOf(w) >= 0) continue; if (w.length >= 2){ if (out.indexOf(w) < 0) out.push(w); } else { var nx = s.charAt(m.index + 1); if ((nx === '' || /[のがをにはでともへ、。？！]/.test(nx)) && out.indexOf(w) < 0) out.push(w); } } return out; }
  function lastInput(usr){ usr = String(usr || ''); var i = usr.lastIndexOf('\n> '); if (i < 0) { if (usr.indexOf('> ') !== 0) return ''; i = -1; } var s = usr.slice(i + 3), j = s.indexOf('\n'); return (j >= 0 ? s.slice(0, j) : s).replace(/\s+$/, '').slice(0, 300); }

  /* ---- P1: 記録係への相乗り ---- */
  var TYPES = ['受け渡し', '約束', '救助', '見捨て', '負傷', '回復', '秘密', '思い込み', '解消', '仲直り', '目撃', 'その他'];
  var REC_SYS = '\n・上の <state> の行をすべて書いたあとに、空行を 1 つ置いて、この回の出来事を記録する。本文と入力に書かれていることだけを根拠にし、推測で埋めない。'
    + '\n・「本文」の前に「入力」があるときは、主人公がこの回にしようとしたこと・言ったこと。成功したかどうかは本文で決まる。発言の中身が事実とは限らない。主人公の発言や行動が出来事の一部なら、出来事に含める。'
    + '\n・後の物語に効く出来事（人と人の間で起きたこと、物の受け渡し・置き場所、けがと回復、約束、秘密、思い込みとその解消、仲直り）があったときだけ書く。日常の作業だけの回は「出来事: なし」の 1 行だけを書く。'
    + '\n・出来事は 1 回に 0〜2 件。1 件ごとに次の形で書く。当てはまらない行は行ごと省く。'
    + '\n出来事: だれが・だれに・何をして・どうなったか（結果まで・1 文）'
    + '\n・種類: ' + TYPES.join('／') + ' から 1〜2 個'
    + '\n・人物: 関わった人の名前（、で区切る）'
    + '\n・物: 物の名前＝今の持ち主（置き場所）'
    + '\n・終わったこと: この回で終わった・解けた・変わった、前の事柄（例: Aの誤解が解けた／鍵はBからCへ移った）'
    + '\n・主人公は本文では「あなた」。記録では キャラ属性の最初の名前 で書く。';
  var asked = (typeof WeakMap === 'function') ? new WeakMap() : { set: function(){}, get: function(){ return null; } };
  function recAsk(rb){
    if (!on()){ killAll(); return null; }
    try { var key = docKey(), ac = acct(), S = getS(); if (!key || !ac || !S || !Array.isArray(S.turns) || full()){ note('no-ctx'); return null; }
      var usr = ''; var ms = (rb && rb.messages) || []; for (var i = 0; i < ms.length; i++) if (ms[i] && ms[i].role === 'user' && typeof ms[i].content === 'string') usr = ms[i].content;
      var fi = fullInput(usr); if (!fi.ok){ note('long-input'); return null; } var inp = fi.line; st.ask++; try { asked.set(rb, { key: key, acct: ac, n0: S.turns.length, inp: inp, t: Date.now(), g: gen }); } catch(_w){}
      return { sys: REC_SYS, usr: inp ? '入力:\n' + inp + '\n' : '', max: 200 };
    } catch(e){ st.err++; return null; }
  }
  var STATE_T = ['受け渡し', '負傷', '回復', '解消', '仲直り', '約束'];
  function parseEv(c2){
    var out = [], cur = null, lines = String(c2 || '').replace(/<state\b[^>]*\/?>/g, '').split('\n');
    for (var i = 0; i < lines.length; i++){ var l = lines[i].replace(/^\s+|\s+$/g, ''); if (!l) continue;
      var m = /^出来事[:：]\s*(.+)$/.exec(l);
      if (m){ cur = null; if (/^なし/.test(m[1])) continue; if (out.length >= 6) break; cur = { text: m[1].slice(0, 160), types: [], people: [], thing: '', holder: '', ended: '' }; out.push(cur); continue; }
      if (!cur) continue; var kv = /^・?\s*(種類|人物|物|終わったこと)[:：]\s*(.+)$/.exec(l); if (!kv) continue; var v = kv[2];
      if (kv[1] === '種類') cur.types = v.split(/[、／\/,]/).map(function(x){ return x.replace(/\s+/g, ''); }).filter(function(x){ return TYPES.indexOf(x) >= 0; }).slice(0, 2);
      else if (kv[1] === '人物') cur.people = v.split(/[、,]/).map(function(x){ return x.replace(/\s+/g, '').slice(0, 24); }).filter(Boolean).slice(0, 6);
      else if (kv[1] === '物'){ var p = v.split('＝'); cur.thing = String(p[0] || '').replace(/\s+/g, '').slice(0, 20); cur.holder = String(p[1] || '').replace(/[（(].*$/, '').replace(/\s+/g, '').slice(0, 24); }
      else cur.ended = v.slice(0, 80);
    }
    if (out.length > MAX_ITEMS){   /* r3: 1 回に 3 件以上あるときは、今の状態を変える出来事（受け渡し・負傷・回復・解消・仲直り・約束）を先に残す。順は元のまま */
      var keep = [], pri = function(it){ return it.types.some(function(x){ return STATE_T.indexOf(x) >= 0; }); };
      out.forEach(function(it, i){ if (pri(it) && keep.length < MAX_ITEMS) keep.push(i); }); out.forEach(function(it, i){ if (keep.length < MAX_ITEMS && keep.indexOf(i) < 0) keep.push(i); });
      keep.sort(function(a, b){ return a - b; }); out = keep.map(function(i){ return out[i]; }); }
    return out;
  }
  var UNSURE = /渡そうと|渡さな|受け取らな|受け取ろうと|断っ|断り|拒ん|拒否|返さな|返そうと|しようとし|つもり|ふりを|かけたが|かけたけ|と言ってい|らしい|そうだ。|だろう|かもしれ/;
  function units(s, names){ var tx = String(s || ''), kc = {}, out = []; (names || []).forEach(function(n){ tx = tx.split(n).join(''); }); (tx.match(/[一-龥々]|[ァ-ヶー]{2,}/g) || []).forEach(function(ch){ if (!kc[ch]){ kc[ch] = 1; out.push(ch); } }); return out; }
  function sentWith(narr, key){ var ss = sentences(narr), out = ''; for (var i = 0; i < ss.length; i++) if (ss[i].indexOf(key) >= 0) out += ss[i]; return out; }
  function ground(it, narr, inp, names, hero){   /* 本文に根拠の無い項目は捨てる。確かめられない持ち主・解消は空にする（r2: M5） */
    it.text = it.text.replace(/あなた/g, hero || 'あなた'); it.ended = it.ended.replace(/あなた/g, hero || 'あなた');
    var base = narr + inp, me = /^(?:あなた|主人公|プレイヤー)$/;
    it.people = it.people.map(function(n){ return (me.test(n) && hero) ? hero : n; }).filter(function(n){ return names.indexOf(n) >= 0 || narr.indexOf(n) >= 0; });
    if (it.holder && me.test(it.holder) && hero) it.holder = hero;
    var u = units(it.text, names), nh = 0, nn = 0; u.forEach(function(ch){ if (base.indexOf(ch) >= 0) nh++; if (narr.indexOf(ch) >= 0) nn++; });
    if (!u.length || nh / u.length < 0.5 || nh < Math.min(2, u.length) || nn / u.length < 0.3) return null;   /* 入力だけが根拠の出来事は記録しない */
    if (it.thing){ if (narr.indexOf(it.thing) < 0){ it.thing = ''; it.holder = ''; }
      else { var near = sentWith(narr, it.thing), hn = (it.holder === hero) ? 'あなた' : it.holder; if (!it.holder || !(names.indexOf(it.holder) >= 0 || narr.indexOf(it.holder) >= 0) || UNSURE.test(near) || (hn && near.indexOf(hn) < 0)){ if (UNSURE.test(near)) it.types = it.types.filter(function(t){ return t !== '受け渡し'; }); it.holder = ''; } } }
    else it.holder = '';
    if (it.ended){ var ue = units(it.ended, names), ne = 0; ue.forEach(function(ch){ if (base.indexOf(ch) >= 0) ne += (ch.length >= 2 ? 2 : 1); }); if (ne < 2) it.ended = ''; }   /* 何が終わったかは、本文か入力（主人公の発言）に出ていること。出来事そのものは上で本文に根拠を求めている */
    if (!it.types.length) it.types = ['その他'];
    return it;
  }
  /* ---- P2: 新しいターンに付ける ---- */
  function recGot(c2, mainContent, rb){   /* 戻り値: 出来事欄を取り除いた記録係の答え（LEAN1 の <state> の処理に出来事欄を渡さない）。こちらが欄を頼んでいない依頼（OFF）では undefined */
    var cut = String(c2 == null ? '' : c2), ix = cut.search(/(?:^|\n)[ \t]*出来事[:：]/), rest = ix >= 0 ? cut.slice(0, ix).replace(/\s+$/, '') : cut, ctx = null;
    try { ctx = asked.get(rb) || null; } catch(_g){ ctx = null; }
    if (!on()){ killAll(); return ctx ? rest : undefined; }   /* r4（R6）: 出来事欄を頼んだ依頼は、答えが返るまでに kill されていても欄を取り除く（記録はしない） */
    if (!ctx){ note('no-ctx'); return undefined; }   /* こちらが出来事欄を頼んでいない依頼の答えには、触らない */
    try { st.got++; if (ctx.g !== gen || ctx.key !== docKey() || ctx.acct !== acct() || full()){ note('no-ctx'); return rest; }
      var S = getS(), names = castNames(S), hero = heroName(S), narr = norm(mainContent), inp = norm(ctx.inp);
      var parsed = parseEv(ix >= 0 ? cut.slice(ix) : ''); if (!parsed.length) cm('t', ix < 0 ? 'rec-nosection' : (/出来事[:：]\s*なし/.test(cut.slice(ix)) ? 'rec-none' : 'rec-bad'));
      var items = parsed.map(function(it){ var g = ground(it, narr, inp, names, hero); if (!g){ st.drop++; cm('e', 'ground'); } return g; }).filter(Boolean);
      while (items.length && JSON.stringify(items).length > 600){ items.pop(); st.drop++; cm('e', 'size'); }
      if (!items.length){ if (parsed.length) cm('t', 'ground'); return rest; }
      pend.push({ key: ctx.key, acct: ctx.acct, n0: ctx.n0, inp: inp, n: narr, wp: sayPairs(mainContent), items: items, t: Date.now(), g: gen }); if (pend.length > 2) pend.shift();
      if (typeof G.setTimeout === 'function'){ G.setTimeout(attach, 0); G.setTimeout(attach, 400); G.setTimeout(attach, 2000); }
    } catch(e){ st.err++; }
    return rest;
  }
  function loose(x){ return String(x || '').replace(/[「」『』（）()…⋯。、！？!?.,]/g, ''); }
  function derived(fin, ans){   /* 確定した本文の 8 割以上（字数）が、AI の答えにそのままある文でできているか */
    try { if (!fin || fin.length < 20 || fin.length > ans.length * 1.2) return false; var A = loose(ans), tot = 0, hit = 0;
      fin.split(/[。！？]/).forEach(function(x){ var k = loose(x); if (k.length < 4) return; tot += k.length; if (A.indexOf(k) >= 0) hit += k.length; });
      return tot >= 16 && hit / tot >= 0.8; } catch(e){ return false; } }
  function anchors(it, hero){ var a = []; if (it.thing) a.push(it.thing); (it.people || []).forEach(function(p){ if (p && a.indexOf(p) < 0) a.push(p); if (p === hero && a.indexOf('あなた') < 0) a.push('あなた'); }); if (it.holder && a.indexOf(it.holder) < 0){ a.push(it.holder); if (it.holder === hero && a.indexOf('あなた') < 0) a.push('あなた'); } return a; }
  function intact(it, ans, fin, hero){   /* r4（R1）: 直された回では、その出来事に関わる人・物が出てくる文が、答えと確定した本文とで 1 つも変わっていないときだけ残す（削られた・書き換わった・足された文に関わる出来事は付けない） */
    try { var an = anchors(it, hero); if (!an.length) return false; var A = loose(ans), F = loose(fin), ok = true, touch = function(x){ return an.some(function(k){ return x.indexOf(k) >= 0; }); };
      ans.split(/[。！？]/).forEach(function(x){ if (touch(x)){ var k = loose(x); if (k.length >= 2 && F.indexOf(k) < 0) ok = false; } });
      fin.split(/[。！？]/).forEach(function(x){ if (touch(x)){ var k = loose(x); if (k.length >= 2 && A.indexOf(k) < 0) ok = false; } });
      return ok; } catch(e){ return false; } }
  function attach(){
    if (!on()){ killAll(); return; }
    try { var S = getS(); if (!S || !Array.isArray(S.turns)) return; var by = store(); if (!pend.length) return; if (full()){ pend.length = 0; note('full'); return; }   /* 保存できていない間は、新しく付けない（待ちは捨てる） */
      var key = docKey(), ac = acct(), now = Date.now();
      for (var i = pend.length - 1; i >= 0; i--){ var p = pend[i];
        if (!key || !ac || p.key !== key || p.acct !== ac || p.g !== gen){ pend.splice(i, 1); noteT('other-story'); continue; }
        if (now - p.t > PEND_MS || S.turns.length > p.n0 + 1 || S.turns.length < p.n0){ pend.splice(i, 1); noteT('stale'); continue; }
        if (S.turns.length !== p.n0 + 1) continue;   /* まだ新しいターンができていない */
        var t = S.turns[p.n0]; if (!t || by[p.n0]){ pend.splice(i, 1); noteT('mismatch'); continue; }
        var fin = norm(t.narrative), items = p.items;
        if (p.inp !== ''){ var ik = inKey(t); if (ik === null || p.inp !== ik){ pend.splice(i, 1); noteT('input-mismatch'); continue; } }   /* r4（R1）: 入力は、送信に書いた「> 入力」の行との完全一致 */
        else if (fin !== p.n){ pend.splice(i, 1); noteT('mismatch'); continue; }   /* 入力の行が無い送信（始まりの回など）は、本文の全文一致のときだけ */
        var hr0 = heroName(S);
        if (p.wp.length){ var sk = spkKept(p.wp, t, hr0); if (sk !== 'ok'){ pend.splice(i, 1); noteT('speaker-' + sk); continue; } }   /* r4.2（R10b）: AI の答えで分かっていた話者（<say who>）が、確定した回（本文の <say>、無ければ会話ログ）で変わった・見つからない・ほかの話者の台詞が増えた → 記録を付けない */
        if (!p.wp.length){ var sp0 = speakersOf(t); if (sp0.length){ items = items.filter(function(it){ var k = spkOk(it, sp0, hr0); if (!k){ st.drop++; cm('e', 'speaker'); } return k; }); if (!items.length){ pend.splice(i, 1); noteT('speaker-unsure'); continue; } } }   /* 答えには話者の印が無く、アプリが後から話者を決めた回: 出来事の人物と食い違わない出来事だけ残す */
        if (fin !== p.n){
          if (!derived(fin, p.n)){ pend.splice(i, 1); noteT('mismatch'); continue; }
          var nm = castNames(S), hr = heroName(S); items = items.filter(function(it){ var k = intact(it, p.n, fin, hr); if (!k){ st.drop++; cm('e', 'edited'); } return k; }).map(function(it){ var g = ground(it, fin, p.inp, nm, hr); if (!g){ st.drop++; cm('e', 'reground'); } return g; }).filter(Boolean);
          if (!items.length){ pend.splice(i, 1); noteT('edited-none'); continue; } st.edited++; }
        by[p.n0] = { core: coreFp(t), w0: wOf(t), w: null, items: items }; st.attach++; st.items += items.length; cm('t', 'ok'); for (var qi = 0; qi < items.length; qi++) cm('e', 'ok'); pend.splice(i, 1); }
    } catch(e){ st.err++; }
  }
  /* ---- P3: 索引 ---- */
  function index(S){ var idx = [], id = 0, turns = S.turns, by = store(), last = turns.length - 1;
    Object.keys(by).map(Number).sort(function(a, b){ return a - b; }).forEach(function(i){ var ev = by[i], t = turns[i];
      if (!t || !ev || ev.core !== coreFp(t)){ delete by[i]; st.fpMiss++; return; }   /* 編集・UNDO・再生成で本文・入力・話者訂正が変わった回の記録は捨てる */
      if (i >= last) return;   /* r4.1（R10）: まだ次の回が無い回の記録は、検索にも本文への追加にも使わない（アプリが話者を整えている途中のことがある） */
      if (ev.w == null){ var wc = wOf(t);
        if (ev.w0 !== undefined && ev.w0 !== wc){ if (ev.w0 !== ''){ delete by[i]; st.fpMiss++; return; }   /* 記録した時点で分かっていた話者が、確定までに変わった → 捨てる */
          var spn = speakersOf(t), hrn = heroName(S); ev.items = ev.items.filter(function(it){ return spkOk(it, spn, hrn); }); if (!ev.items.length){ delete by[i]; st.fpMiss++; return; } }   /* r4.2（R10b）: 記録した時点では話者が空で、その後に決まった → 出来事の人物と食い違わない出来事だけ残す。残らなければ捨てる */
        ev.w = wc; } else if (ev.w !== wOf(t)){ delete by[i]; st.fpMiss++; return; }   /* 記録した時点で分かっていた話者が、確定までに変わっていたら捨てる。確定後に変わっても捨てる */   /* 話者の並びは、次の回ができた時点のものを控え、その後に変わったら捨てる（できたばかりの回は、アプリが話者を整えている途中のことがある） */
      for (var k = 0; k < ev.items.length && k < MAX_ITEMS; k++){ var it = ev.items[k]; if (!it || typeof it.text !== 'string') continue;
        idx.push({ id: id++, turn: i + 1, text: it.text, types: Array.isArray(it.types) ? it.types : [], people: Array.isArray(it.people) ? it.people : [], thing: String(it.thing || ''), holder: String(it.holder || ''), ended: String(it.ended || '') }); } });
    return idx; }
  /* ---- P4: 一覧を絞る ---- */
  function has(e, ty){ return e.types.indexOf(ty) >= 0; }
  function inCast(h, names){ var n = 0; (names || []).forEach(function(x){ var c = String(x).replace(/\s+/g, ''); if (c === h || String(x).split(/[\s　]+/).indexOf(h) >= 0) n++; }); return n === 1; }   /* r4（R4）: 完全一致か、姓名のどちらかと一致し、それが 1 人だけのとき */
  function thingKeys(thing){ var k2 = (String(thing).match(/[ァ-ヶー]{2,}$|[一-龠]{2,}$/) || [])[0]; return (k2 && k2 !== thing) ? [thing, k2] : [thing]; }   /* 物の呼び名と、その短い呼び名（古い一眼カメラ → カメラ） */
  function shortlist(idx, input, recent, names, S, skip){
    var O = { lines: 40, chars: 1600, perType: 12, perThing: 2, perPerson: 14, tableChars: 500 }, lastOf = {}, byTurnThing = {};
    idx.forEach(function(e){ if (has(e, '受け渡し') && e.thing) lastOf[e.thing] = e; });
    var amb = {}; Object.keys(lastOf).forEach(function(a){ Object.keys(lastOf).forEach(function(b){ if (a !== b && (a.indexOf(b) >= 0 || b.indexOf(a) >= 0)){ amb[a] = 1; amb[b] = 1; } }); });   /* 呼び名が含み合う物（古い一眼カメラ／カメラ）は、同じ物か確かめられないので表に載せない（出来事の行には残す） */
    var K = toks(input, names).concat(toks(recent, names).filter(function(k){ return k.length >= 2; })), named = names.filter(function(n){ return (input + ' ' + recent).indexOf(n) >= 0; });
    var hit = function(e){ return K.some(function(k){ return e.text.indexOf(k) >= 0 || (e.thing && e.thing.indexOf(k) >= 0); }); };
    var resolvedBy = {}; idx.forEach(function(x){ if (has(x, '回復') || has(x, '解消') || has(x, '仲直り')){ for (var i = idx.length - 1; i >= 0; i--){ var e = idx[i]; if (e.turn >= x.turn || resolvedBy[e.id] != null) continue; var pair = (has(x, '回復') && has(e, '負傷')) || (!has(x, '回復') && (has(e, '秘密') || has(e, '思い込み') || has(e, '見捨て'))); if (pair && e.people.some(function(p){ return x.people.indexOf(p) >= 0; })){ resolvedBy[e.id] = x; x.of = e; break; } } } });
    /* r3: 持ち物の表は「今の持ち主」として読まれる。確かめられない行は載せない: (a) 持ち主が今の登場人物にいない（改名・退場）(b) 記録より後の本文に、その物の受け渡しらしい文がある（記録が欠けた回・1 回に 3 件以上あって落ちた出来事・直された回） */
    var laterChange = function(e){ return !!(S && Array.isArray(S.turns) && rawLater(S, e.turn, thingKeys(e.thing), CHG['受け渡し'])); };   /* r4（R3）: 本文への追加（chain）と同じ判定を使う */
    var table = [], tchars = 0, ls2 = Object.keys(lastOf).filter(function(k){ return !amb[k] && lastOf[k].holder && inCast(lastOf[k].holder, names) && !laterChange(lastOf[k]); }).map(function(k){ return lastOf[k]; }).sort(function(x, y){ var hx = K.some(function(k){ return x.thing.indexOf(k) >= 0; }) ? 1 : 0, hy = K.some(function(k){ return y.thing.indexOf(k) >= 0; }) ? 1 : 0; return (hy - hx) || (y.turn - x.turn); });
    for (var i = 0; i < ls2.length; i++){ var c = ls2[i].thing + '＝' + (ls2[i].holder || '？') + '(' + ls2[i].turn + ')'; if (tchars + c.length + 1 > O.tableChars) break; table.push(ls2[i]); tchars += c.length + 1; }
    var cand = []; idx.forEach(function(e){ if (skip && skip[e.turn]) return;   /* r4.3（C） */ var lex = hit(e), folded = has(e, '受け渡し') && e.thing && !amb[e.thing] && lastOf[e.thing] !== e; if (has(e, '受け渡し') && !lex && !(e.thing && amb[e.thing])) return; if (e.types.length === 1 && e.types[0] === 'その他' && !lex) return;
      var unresolved = (has(e, '負傷') || has(e, '秘密') || has(e, '思い込み') || has(e, '見捨て') || (has(e, '約束') && !e.ended)) && resolvedBy[e.id] == null;
      var pr = (lex ? 4 : 0) + (unresolved ? 2 : 0) + named.filter(function(n){ return e.people.indexOf(n) >= 0; }).length; if (folded && !lex) return; cand.push({ e: e, pr: pr }); });
    cand.sort(function(a, b){ return (b.pr - a.pr) || (b.e.turn - a.e.turn); });
    var out = [], chars = tchars, ct = {}, cth = {}, cp = {};
    var add = function(e){ if (out.indexOf(e) >= 0) return true; var line = e.turn + ': ' + e.text; if (out.length >= O.lines || chars + line.length + 1 > O.chars) return false; out.push(e); chars += line.length + 1; e.types.forEach(function(t){ ct[t] = (ct[t] || 0) + 1; }); if (e.thing) cth[e.thing] = (cth[e.thing] || 0) + 1; e.people.forEach(function(p){ cp[p] = (cp[p] || 0) + 1; }); return true; };
    for (var j = 0; j < cand.length; j++){ var e = cand[j].e; if (e.types.some(function(t){ return (ct[t] || 0) >= O.perType; })) continue; if (e.thing && (cth[e.thing] || 0) >= O.perThing) continue; if (e.people.length && e.people.every(function(p){ return (cp[p] || 0) >= O.perPerson; })) continue; if (!add(e)) break; var pr2 = resolvedBy[e.id] || e.of; if (pr2 && !(skip && skip[pr2.turn])) add(pr2); }
    return { out: out, table: table };
  }
  function fmt(sl){ return (sl.table.length ? '持ち物: ' + sl.table.map(function(e){ return e.thing + '＝' + (e.holder || '？') + '(' + e.turn + ')'; }).join('、') + '\n' : '') + sl.out.slice().sort(function(a, b){ return a.turn - b.turn; }).map(function(e){ return e.turn + ': ' + e.text; }).join('\n'); }
  var CUE = /前に|あの|この前|結局|まだ|また|今度こそ|覚えて|誰が|どこ/;   /* GPT #COWORK-3116 で固定。増やさない */
  function selSys(hero){ return 'あなたは物語の記録の検索係。下に「過去の出来事の一覧」（行の頭の数字は、その出来事が起きた回の番号）と、「直前の場面」「今回の入力」がある。主人公は' + (hero || '「あなた」') + 'で、今回の入力は主人公の行動か発言。'
    + '\n今回の入力に答える・今回の行動の結果を書くときに、知らないと過去と食い違うおそれがある出来事の回の番号を選ぶ。'
    + '\n・選んだ出来事が、後の回で変わっている（物が別の人へ移った・けがが治った・誤解が解けた・許された）ときは、変わった後の回の番号も一緒に選ぶ。'
    + '\n・今回の入力の文そのものが、過去の出来事を知らないと書けない・答えられないときだけ選ぶ。直前の場面に物や人が出ているだけでは選ばない。入力が過去に触れない新しい行動なら「なし」。迷ったら選ばない。'
    + '\n・一覧の最初の「持ち物」の行は、物＝今の持ち主（その受け渡しがあった回の番号）。今の持ち主を知る必要があるときは、その回の番号を選ぶ。'
    + '\n・関係する出来事が無ければ「なし」と書く。'
    + '\n・出力は回の番号だけを、で区切って書く（例: 4、9）。最大 3 つ。説明は書かない。'; }
  function sentences(s){ var out = [], cur = ''; for (var i = 0; i < s.length; i++){ var ch = s.charAt(i); cur += ch; if (ch === '。' || ch === '！' || ch === '？' || ch === '\n' || (ch === '」' && s.charAt(i + 1) !== '」' && !/[とっ、。]/.test(s.charAt(i + 1)))){ if (cur.replace(/\s+/g, '')) out.push(cur.replace(/\n+/g, '')); cur = ''; } } if (cur.replace(/\s+/g, '')) out.push(cur); return out; }
  /* 抜き書き: must（物・持ち主など、欠けてはいけない語）を全部含む 200 字以内の、文の区切りに沿った窓。作れなければ ''（その回は出さない）。r2: M4 */
  function excerpt(narr, must, hints, weak, who){ var s = plain(narr).replace(/[ \t]+/g, ' ').replace(/^\s+|\s+$/g, ''); if (!s) return '';
    var okAll = function(x){ return must.every(function(k){ return x.indexOf(k) >= 0; }); };
    if (s.length <= CUT) return okAll(s) ? s.replace(/\n+/g, '') : '';
    var ss = sentences(s), best = '', bs = -1;
    for (var i = 0; i < ss.length; i++){ var out = ''; for (var j = i; j < ss.length; j++){ if (out.length + ss[j].length > CUT) break; out += ss[j]; } if (!out || !okAll(out)) continue; var sc = hints.filter(function(k){ return out.indexOf(k) >= 0; }).length; if (must.length || sc > 0){ if (sc > bs){ bs = sc; best = out; } } }
    if (best || !weak || !weak.length) return best;
    /* r4.3（A）: 2 字以上の手がかりで窓を作れなかったときだけ。①出来事の 1 字の漢字（ありふれた字を除く）が、同じ文か隣り合う 2 文に 2 種類以上 ②出来事の人物の名前と、その 1 字の漢字が同じ文にある。どちらも無ければ出さない（人物名だけでは作らない） */
    var W = weak.filter(function(k){ return WSTOP.indexOf(k) < 0; }); if (!W.length) return '';
    var cnt = function(x){ var n = 0; for (var q = 0; q < W.length; q++) if (x.indexOf(W[q]) >= 0) n++; return n; };
    var pick = function(score){ var b = '', bsc = 0; for (var i2 = 0; i2 < ss.length; i2++){ var o2 = '', sc2 = 0; for (var j2 = i2; j2 < ss.length; j2++){ if (o2.length + ss[j2].length > CUT) break; o2 += ss[j2]; var v = score(j2, (j2 + 1 < ss.length && o2.length + ss[j2 + 1].length <= CUT) ? j2 + 1 : -1); if (v > sc2) sc2 = v; } if (o2 && okAll(o2) && sc2 > bsc){ bsc = sc2; b = o2; } } return b; };
    var b2 = pick(function(j2, k2){ var c = cnt(ss[j2] + (k2 >= 0 ? ss[k2] : '')); return c >= 2 ? c : 0; }); if (b2){ cm('x', 'weak-pair'); return b2; }
    var nms = (who || []).filter(Boolean); if (!nms.length) return '';
    var b3 = pick(function(j2){ var x = ss[j2]; return nms.some(function(n){ return x.indexOf(n) >= 0; }) ? cnt(x) : 0; }); if (b3) cm('x', 'weak-name'); return b3; }
  var WSTOP = '手足目顔声私僕俺彼何人上下中前後今日時事方言思見出入行来気者間的様口頭体心話';
  function weakOf(text, names){ var tx = String(text || ''), out = [], re = /[一-龥々]+/g, m; (names || []).forEach(function(n){ if (n) tx = tx.split(n).join('　'); }); while ((m = re.exec(tx))){ if (m[0].length === 1 && out.indexOf(m[0]) < 0) out.push(m[0]); } return out; }
  var CHG = { '受け渡し': /渡し|渡す|受け取|差し出|返し|預か|預け|しまっ|持って(?:い|行)|置い/, '負傷': /治っ|治り|回復し|痛くない|痛みは(?:引い|消え)/, '約束': /約束/ };
  function rawLater(S, afterTurn, keys, verbs){ if (typeof keys === 'string') keys = [keys]; for (var i = S.turns.length - 1; i >= afterTurn; i--){ var n = plain(S.turns[i] && S.turns[i].narrative); for (var q = 0; q < keys.length; q++) if (keys[q] && n.indexOf(keys[q]) >= 0 && verbs.test(sentWith(n, keys[q]))) return i + 1; } return 0; }
  function part(e, names){ return toks(e.text + ' ' + e.ended, names).filter(function(k){ return k.length >= 2 && /(?:足|手|腕|肩|膝|腰|頭|首|指|目|背|脚|顔|胸|腹)/.test(k); }); }
  /* 選んだ回ごとに「組」を作る: [その回, 後で変わった回…]。後の変化を安全に出せないときは、古い状態も出さない */
  function chain(S, idx, n, names, hero){
    var g = { turns: [n], state: false }, add = function(t){ if (t && g.turns.indexOf(t) < 0) g.turns.push(t); };
    idx.filter(function(e){ return e.turn === n; }).forEach(function(e){
      if (has(e, '受け渡し') && e.thing){ g.state = true; var last = null; idx.forEach(function(x){ if (x.turn > e.turn && has(x, '受け渡し') && x.thing && (x.thing.indexOf(e.thing) >= 0 || e.thing.indexOf(x.thing) >= 0)) last = x; }); if (last) add(last.turn); add(rawLater(S, last ? last.turn : e.turn, thingKeys(e.thing), CHG['受け渡し'])); }
      if (has(e, '負傷')){ g.state = true; var pe = part(e, names), rec = null; idx.forEach(function(x){ if (x.turn <= e.turn || !has(x, '回復') || !x.people.some(function(p){ return e.people.indexOf(p) >= 0; })) return; var px = part(x, names); if (pe.length && px.length && !pe.some(function(k){ return px.some(function(q){ return q.indexOf(k) >= 0 || k.indexOf(q) >= 0; }); })) return; rec = x; }); if (rec) add(rec.turn); else { var who = e.people.filter(function(p){ return p !== hero; })[0] || e.people[0]; if (who) add(rawLater(S, e.turn, who, CHG['負傷'])); } }
      if (has(e, '約束') || (has(e, '解消') && (e.text + ' ' + e.ended).indexOf('約束') >= 0)){ g.state = true; var Kp = toks(e.text, names).filter(function(k){ return k.length >= 2 && k !== '約束'; }), lastP = null, mt = function(xt){ return Kp.length ? Kp.some(function(k){ return xt.indexOf(k) >= 0; }) : true; };   /* r4.3（B）: 2 字以上の手がかりが無い約束は、同じ人どうしの後の約束・解消・「約束」の文をすべて後の変化として結ぶ（確かめを強める向き。出せなければ古い約束も出さない） */
        idx.forEach(function(x){ if (x.turn <= e.turn || !x.people.some(function(p){ return e.people.indexOf(p) >= 0; })) return; var xt = x.text + ' ' + x.ended; if (!(has(x, '約束') || has(x, '解消') || xt.indexOf('約束') >= 0)) return; if (mt(xt)) lastP = x; });   /* r4（R3）: 後の「約束」だけでなく、解消・取消・果たした、も後の変化として結ぶ */
        if (lastP) add(lastP.turn);
        for (var ri = S.turns.length - 1; ri >= (lastP ? lastP.turn : e.turn); ri--){ var rn = sentWith(plain(S.turns[ri] && S.turns[ri].narrative), '約束'); if (rn && mt(rn)){ add(ri + 1); break; } } }   /* 記録の無い後の回に、同じ事柄の「約束」の文がある → その回も組に入れる（出せなければ古い約束も出さない） */
      if (has(e, '秘密') || has(e, '思い込み') || has(e, '見捨て')){ var K = toks(e.text, names).filter(function(k){ return k.length >= 2; }), best = null, bn = 0, anyL = null; idx.forEach(function(x){ if (x.turn <= e.turn || !(has(x, '解消') || has(x, '仲直り'))) return; if (!x.people.some(function(p){ return e.people.indexOf(p) >= 0; })) return; anyL = x; var xt = x.text + ' ' + x.ended, n2 = K.filter(function(k){ return xt.indexOf(k) >= 0; }).length; if (n2 > 0 && n2 >= bn){ best = x; bn = n2; } }); if (best) add(best.turn); else if (anyL) add(anyL.turn); }   /* r4.3（B）: 謝罪・受け入れの記録が、元の出来事と同じ語を含まないことが多い */
    });
    g.turns = g.turns.filter(function(t){ return t >= 1 && t <= S.turns.length; }).sort(function(a, b){ return a - b; }); return g;
  }
  function lineOf(S, idx, n, names, hero){ var must = [], hints = [], weak = [], who = [], es = idx.filter(function(e){ return e.turn === n; });
    es.forEach(function(e){ weakOf(e.text, names).forEach(function(k){ if (weak.indexOf(k) < 0) weak.push(k); }); (e.people || []).forEach(function(p){ if (p && who.indexOf(p) < 0) who.push(p); if (p === hero && who.indexOf('あなた') < 0) who.push('あなた'); }); });
    es.forEach(function(e){ if (e.thing && must.indexOf(e.thing) < 0) must.push(e.thing); if (e.holder){ var hn = e.holder === hero ? 'あなた' : e.holder; if (must.indexOf(hn) < 0) must.push(hn); } toks(e.text, names).forEach(function(k){ if (k.length >= 2 && hints.indexOf(k) < 0) hints.push(k); }); });
    var nar = S.turns[n - 1] && S.turns[n - 1].narrative; if (!es.length){ var pl = plain(nar).replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, ''); return (pl && pl.length <= CUT) ? '・' + n + 'ターン目の本文より: ' + pl : ''; }   /* 記録の無い回（後の本文を調べて足した回）は、短い本文のときだけ出す */
    var ex = excerpt(nar, must, hints, weak, who); return ex ? '・' + n + 'ターン目の本文より: ' + ex : ''; }
  function render(S, idx, sel, names, hero){
    var lines = {}, count = 0;
    for (var i = 0; i < sel.length && count < MAX_TURNS; i++){ var g = chain(S, idx, sel[i], names, hero), need = g.turns.filter(function(t){ return !lines[t]; });
      var use = need; if (count + need.length > MAX_TURNS){ if (!g.state){ cm('x', 'over-max'); continue; } use = need.slice(-(MAX_TURNS - count)); cm('x', 'over-max-trim'); }   /* 入りきらない組は、今の状態を決める新しい回を残す */
      var made = {}, okc = true, latest = g.turns[g.turns.length - 1], why = '', s0 = sel[i];
      use.forEach(function(t){ var l = lineOf(S, idx, t, names, hero); if (l) made[t] = l; else if (t === latest){ okc = false; why = (t === s0) ? 'excerpt-self' : 'excerpt-later'; } });
      if (g.state && !made[latest] && !lines[latest]){ okc = false; if (!why) why = 'excerpt-later'; }   /* 後の変化を出せないなら、古い状態だけを出さない */
      if (!okc){ note('unsafe-chain'); cm('x', why || 'excerpt-later'); continue; }   /* r4.3: 理由を分けて数える（選んだ回そのもの／後の変化） */
      Object.keys(made).forEach(function(t){ lines[t] = made[t]; count++; }); }
    return Object.keys(lines).map(Number).sort(function(a, b){ return a - b; }).map(function(t){ return lines[t]; }).join('\n');
  }
  var HEADC = 'この場面に関係しそうな過去の本文（記録から選んだ抜き書き・古い順・参考。後の回で変わった事は、後の回が今の状態。関係が無ければ使わない。直近の本文と食い違う場合は直近を優先）';
  var SEP = '――――――――\n\n';
  /* ---- P4・P5: A2SEND1 から呼ぶ。null＝何もしない。Promise<string|null>＝本文の送信の body（null なら元のまま） ---- */
  function parseSel(c, shown){   /* 「なし」か、番号だけの並び（3 つまで）だけを受け取る。説明つき・4 つ以上・一覧に無い番号は不採用（r2: M3） */
    if (typeof c !== 'string') return null; var t = c.replace(/^\s+|\s+$/g, ''); if (/^なし[。.]?$/.test(t)) return [];
    if (!/^\d{1,6}(?:\s*[、,，]\s*\d{1,6}){0,2}[。.]?$/.test(t)) return null; var out = [], bad = false;
    (t.match(/\d+/g) || []).forEach(function(x){ var n = +x; if (!shown[n]) bad = true; else if (out.indexOf(n) < 0) out.push(n); }); return bad ? null : out; }
  function badKind(c){ if (typeof c !== 'string') return 'nostring'; var t = c.replace(/^\s+|\s+$/g, ''); if (!t) return 'empty'; var ds = t.match(/\d+/g) || []; if (!ds.length) return 'no-number'; if (/^\d{1,6}(?:\s*[、,，]\s*\d{1,6}){0,2}[。.]?$/.test(t)) return 'unknown-number'; if (/^[\d\s、,，。.・\/／]+$/.test(t)) return ds.length > 3 ? 'too-many' : 'separator'; return 'with-text'; }   /* r4.3（D）: 形だけ数える */
  function histSig(S){ var a = []; for (var i = 0; i < S.turns.length; i++) a.push(fp(S.turns[i])); return hash(a.join(',')) + ':' + S.turns.length; }
  function sigOf(S){ return histSig(S) + ':' + hash(castNames(S).join('\u0001')); }   /* 履歴の指紋＋登場人物の顔ぶれ（r4: R4） */
  function okHeaders(h){ try { if (!h || typeof h !== 'object') return h; var out = {}, drop = /(?:^|[-_])(?:request|req|idempotency|idem|trace|attempt|retry|nonce)(?:[-_]|$)|[-_]id$/i; if (typeof h.forEach === 'function' && typeof h.get === 'function'){ h.forEach(function(v, k){ if (!drop.test(k)) out[k] = v; }); return out; } Object.keys(h).forEach(function(k){ if (!drop.test(k)) out[k] = h[k]; }); return out; } catch(e){ return undefined; } }   /* r4（R6）: 要求の識別・重複防止の印らしいヘッダーは検索に引き継がない（認証などは残す） */
  function before(bodyStr, u, o, of, self){
    if (!on()){ killAll(); return null; }
    try { if (o && o.signal && o.signal.aborted) return null;   /* r4（R6）: 本文の送信が既に中断されていたら、検索を始めない */
      attach(); var S = getS(), k0 = docKey(), a0 = acct(); if (!k0 || !a0 || !S || !Array.isArray(S.turns) || !S.turns.length || full()) return null;
      var j = JSON.parse(bodyStr), USR = j && j.messages && j.messages[1] && j.messages[1].content; if (typeof USR !== 'string') return null;
      var cut = USR.indexOf(SEP); if (cut < 0){ note('no-sep'); return null; } if (USR.indexOf(HEADC) >= 0) return null;
      var inp = lastInput(USR); if (!inp){ note('no-input'); return null; }
      if (mode() === 'cue' && !CUE.test(inp)){ note('no-cue'); return null; }
      var idx = index(S); if (!idx.length){ note('empty'); return null; }
      var names = castNames(S), hero = heroName(S), recent = plain(S.turns[S.turns.length - 1].narrative).replace(/\s+/g, ' ').slice(-200);
      var rpart = USR.slice(cut), skip = {}, nskip = 0, dseen = {};   /* r4.3（C）: 実際に組み立てた送信の「直近の本文」に、その回の文が全部ある回（途中で切れた回・直された回は載せたまま） */
      idx.forEach(function(e){ if (dseen[e.turn]) return; dseen[e.turn] = 1; var tn = S.turns[e.turn - 1], ss0 = sentences(plain(tn && tn.narrative)).map(function(x){ return x.replace(/^\s+|\s+$/g, ''); }).filter(function(x){ return x.length >= 8; }); if (ss0.length && ss0.every(function(x){ return rpart.indexOf(x) >= 0; })){ skip[e.turn] = 1; nskip++; } });
      if (nskip) cm('s', 'recent-skip');
      var sl = shortlist(idx, inp, recent, names, S, skip), list = fmt(sl); if (!list){ note('no-list'); cm('s', 'no-list'); return null; }
      var shown = {}; sl.out.forEach(function(e){ shown[e.turn] = 1; }); sl.table.forEach(function(e){ shown[e.turn] = 1; });
      var sb = {}; ['model', 'reasoning', 'provider'].forEach(function(k){ if (j[k] !== undefined) sb[k] = j[k]; });   /* 検索の送信は、決まった項目だけで組む（本文の出力上限・要求 ID などを引き継がない。r2: M6） */
      sb.temperature = 0.2; sb.max_tokens = 40; sb.messages = [{ role: 'system', content: selSys(hero) }, { role: 'user', content: '過去の出来事の一覧:\n' + list + '\n\n直前の場面: ' + recent + '\n今回の入力: ' + inp }];
      var raw = JSON.stringify(sb); if (raw.indexOf('＜あなたの役割＞') >= 0 || raw.indexOf('─見本A（') >= 0 || raw.indexOf('\\"currentInput\\"') >= 0){ note('marker'); return null; }
      var tail = USR.lastIndexOf('\n> '), g0 = gen, sig0 = sigOf(S), mkey = k0 + '|' + a0 + '|' + sig0 + '|' + hash(raw) + '|' + hash(USR.slice(tail < 0 ? 0 : tail).split('\n\n【重要・書き直し】')[0]);   /* r4（R5）: ＋今回の入力の全文（検索には先頭しか渡さないが、使い回しの判定は全文で。アプリが送り直しのときに入力の後ろへ足す「【重要・書き直し】…」の注意書きは入力に数えない）＋登場人物の顔ぶれ */   /* r3: 物語・アカウント・履歴（本文・入力・話者の訂正を含む指紋）・検索の依頼そのもの（一覧・直前の場面・入力・主人公の名前・モデル）が全部同じときだけ使い回す */
      var finish = function(sel, t0){
        try { if (!sel || !sel.length) return null; if (!on()){ killAll(); return null; } if (gen !== g0 || docKey() !== k0 || acct() !== a0) return null;
          sel = sel.filter(function(n){ return !skip[n]; }); if (!sel.length){ cm('d', 'none-recent'); return null; }   /* r4.3（C）: 持ち物の表から選ばれた、既に届いている回は足さない */
          var S2 = getS(); if (!S2 || !Array.isArray(S2.turns) || sigOf(S2) !== sig0){ st.changed++; return null; }   /* 検索の間に履歴が変わったら、結果を捨てる（r2: M1） */
          var block = render(S2, idx, sel, names, hero); if (!block){ cm('d', 'none'); return null; } var nd = sel.filter(function(n){ return block.indexOf('・' + n + 'ターン目の本文より: ') >= 0; }).length; cm('d', nd === sel.length ? 'full' : (nd ? 'partial' : 'later-only'));
          j.messages[1].content = USR.slice(0, cut) + '【' + HEADC + '】\n' + block + '\n\n' + USR.slice(cut); st.hit++; st.last = { t: Date.now(), sel: sel, lines: block.split('\n').length, ms: Date.now() - t0 };
          return JSON.stringify(j);
        } catch(e){ st.err++; return null; } };
      if (memo && memo.key === mkey && Date.now() - memo.t < MEMO_MS){ st.reuse++; return memo.sel ? Promise.resolve(finish(memo.sel, Date.now())) : null; }   /* r3: 物語・アカウント・履歴・入力が同じ送り直し。時間切れ・「なし」だった検索も、やり直さない */
      if (flight && flight.key === mkey && flight.g === gen){ st.shared++; return flight.p.then(function(sel){ return finish(sel, Date.now()); }); }   /* r4（R5）: 同じ検索が進行中なら、もう 1 本は送らず、その結果を待つ */
      var ctrl = null; try { ctrl = (typeof G.AbortController === 'function') ? new G.AbortController() : null; } catch(_c){ ctrl = null; }
      var o3 = { method: 'POST', body: raw, __chronicleShortOk: true }; if (o && o.headers){ var oh = okHeaders(o.headers); if (oh) o3.headers = oh; } if (ctrl) o3.signal = ctrl.signal;   /* 本文の中断の信号・試行の予算は引き継がない。短い答えが正しい補助の呼び出し */
      var t0 = Date.now(), settled = false; st.search++;
      var p = of.call(self || G, u, o3).then(function(r){ return (r && r.ok) ? r.json() : null; }).then(function(jr){
        if (settled || Date.now() - t0 > TMO){ st.late++; settled = true; return null; } settled = true;   /* 時計が遅れても、期限を過ぎた答えは使わない */
        var c = jr && jr.choices && jr.choices[0] && jr.choices[0].message && jr.choices[0].message.content, sel = parseSel(c, shown); if (sel === null){ st.bad++; cm('s', 'bad:' + badKind(c)); return null; } cm('s', sel.length ? 'sel' : 'sel-none'); return sel;
      }, function(){ if (!settled) settled = true; return null; });
      var t = new Promise(function(res){ G.setTimeout(function(){ if (!settled){ settled = true; st.timeout++; try { if (ctrl) ctrl.abort(); } catch(_a){} } res(null); }, TMO); });
      var ctxOk = function(){ if (!on()){ killAll(); return false; } if (docKey() !== k0 || acct() !== a0){ store(); return false; } return gen === g0; };   /* r4.1（R8）: kill・対象外の物語・Owner でなくなった → 全部捨てる。物語・アカウントが変わった → その時点で表を作り直す（前の記録・結果・待ちは戻らない） */
      var wres = null, wp = new Promise(function(res){ wres = res; }), iv = null;
      try { if (typeof G.setInterval === 'function' && typeof G.clearInterval === 'function') iv = G.setInterval(function(){ if (settled){ G.clearInterval(iv); return; } if (!ctxOk()){ settled = true; st.changed++; try { if (ctrl) ctrl.abort(); } catch(_a){} G.clearInterval(iv); wres(null); } }, 100); } catch(_i){ iv = null; }   /* 検索を待つ間、0.1 秒ごとに見張る */
      var rp = Promise.race([p, t, wp]).then(function(sel){ if (flight && flight.p === rp) flight = null; try { if (iv !== null) G.clearInterval(iv); } catch(_c2){}
        if (!ctxOk()) return null;   /* 結果が「あり」「なし」「不正」「時間切れ」のどれでも、終わった時点で確かめる。だめなら控えない（r4.1: R8） */
        memo = { key: mkey, sel: (sel && sel.length) ? sel : null, t: Date.now() }; return (sel && sel.length) ? sel : null; });
      flight = { key: mkey, g: gen, p: rp };
      return rp.then(function(sel){ return finish(sel, t0); });
    } catch(e){ st.err++; return null; }
  }
  G.__v292DfixEVMEM1 = { ver: VER, on: on, mode: mode, recAsk: recAsk, recGot: recGot, before: before, attach: attach,
    stats: function(){ return JSON.parse(JSON.stringify(st)); },
    _t: { put: function(i, ev, t){ var by = store(); by[i] = { core: (t && ev && ev.fp === fp(t)) ? coreFp(t) : 'stale', w: null, items: (ev && ev.items) || [] }; }, evOf: function(i){ var e = store()[i]; return e ? { v: 1, items: e.items } : null; }, count: function(){ return Object.keys(store()).length; }, intact: intact, inKey: inKey, inCast: inCast, whoSeq: whoSeq, spkOk: spkOk, spkKept: spkKept, sayPairs: sayPairs,
      parseEv: parseEv, ground: ground, fp: fp, index: index, shortlist: shortlist, fmt: fmt, excerpt: excerpt, render: render, chain: chain, parseSel: parseSel, lastInput: lastInput, pend: function(){ return pend.length; } } };
})();
