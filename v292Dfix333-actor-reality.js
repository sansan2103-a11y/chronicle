// =====================================================================
// Chronicle TRPG - v292Dfix333: 身体の現実エンジン + NPCアンサンブル(foregroundSelector)
// A(Phase2.1): actor-state compiler + 入力正規化 + prose delta validator + repair。
//   ★核=不可能命令は「試行フレーム+身体状態正史」に入力を差し替えてから生成(=userパス)。既定ON。OFF=v292Dfix333Off='1'。
// C(Phase2.2 v2): foregroundSelector。importanceで1-2人前面化、lullはPooled-Orderローテ+沈黙streak≥Nでハード強制。
//   DeepResearch接地: recencyは加算でなくeligibility層。指示はApi.call境界(最後尾)に注入=定着最大。専用フラグv292Dfix333Npc='1'。
// v292Dfix333h(2026-06-30・DeepResearch改善版)
// =====================================================================
(function(){
  'use strict';
  if (window.__v292Dfix333) return; window.__v292Dfix333 = true;
  var TAG='[v292Dfix333:actor-reality]';
  function mode(){ try{ if(localStorage.getItem('v292Dfix333Off')==='1') return 'off'; var m=localStorage.getItem('v292Dfix333'); if(m==='off') return 'off'; if(m==='observe') return 'observe'; return 'active'; }catch(e){ return 'active'; } }
  function isOff(){ return mode()==='off'; }
  function npcAutonomyOn(){ try{ var v=localStorage.getItem('v292Dfix333Npc'); return v!=='0' && v!=='off'; }catch(e){ return true; } }
  function getS(){ try{ return window.S || (0,eval)('S') || null; }catch(e){ return null; } }
  function store(){ try{ return window.__v292Dfix77Store||{}; }catch(e){ return {}; } }
  /* ★fix333n(2026-09-15・NPC_AUTONOMY_LANE / RC-1): hero に名前が無い story では
     従来 heroName() が '' を返していたため `n !== hero` の除外が効かず、
     **主人公が NPC として前面化候補に入っていた**（live 実測: 12 turn 中 6 turn で fg に主人公、
     前面化枠の 28% を消費し rotation の公平指標も汚染）。
     features.js が既に使っている確立した規約 `hero.name || '主人公'` に合わせるだけ。
     名前つき hero では戻り値が変わらない＝挙動は 1 バイトも変わらない。
     OFF: v292Dfix333HeroLabelOff='1' で従来どおり '' を返す。 */
  function heroLabelOff(){ try{ return localStorage.getItem('v292Dfix333HeroLabelOff')==='1'; }catch(e){ return false; } }
  function heroName(){ try{ var S=getS(); var n=(S&&S.cast&&S.cast.hero&&S.cast.hero.name)||'';
    if(n) return n; return heroLabelOff()?'':'主人公'; }catch(e){ return ''; } }
  function turnNow(){ try{ var S=getS(); return (S&&S.turns)?S.turns.length:0; }catch(e){ return 0; } }
  function presentNames(){
    try{ var S=getS(); if(!S||!S.cast) return Object.keys(store());
      var ns=[]; if(S.cast.hero&&S.cast.hero.name) ns.push(S.cast.hero.name);
      if(Array.isArray(S.cast.npcs)) S.cast.npcs.forEach(function(n){ if(n&&n.name) ns.push(n.name); });
      Object.keys(store()).forEach(function(k){ if(ns.indexOf(k)<0) ns.push(k); });
      return ns;
    }catch(e){ return Object.keys(store()); }
  }
  function compileActorStates(){
    var st=store(), out={};
    presentNames().forEach(function(name){
      var v=st[name]||{}; var k=String(v.karada||''); var kizu=String(v.kizu||'');
      if(!k && !kizu) return;
      var restrained = /締め上げ|拘束|縛ら|絡め取ら|吊ら|吊り上げ|押さえ込ま|身動きが取れ|拘束され|羽交い締め|組み伏せ|押さえつけ|引き倒/.test(k);
      var suspended  = /宙に吊|吊られ|吊り上げ|宙づり|宙吊り/.test(k);
      var bothHandsBound = /両(腕|手)[^。]{0,16}(締め上げ|拘束|縛|絡め取|使えな|動かせ|塞|頭上)|両手とも[^。]{0,8}(使えな|拘束|縛|塞|動かせ)|後ろ手に縛|全身[^。]{0,8}(縛|拘束|締め)|簀巻き/.test(k);
      var oneHandFree    = /(自由な(左|右)?手|片(腕|手)[^。]{0,4}(だけ|のみ)|左手だけ|右手だけ|一方の(腕|手)[^。]{0,6}(自由|使え|動))/.test(k);
      var oneHandBound   = /(片|左|右)(腕|手|手首)[^。]{0,8}(締め上げ|拘束|縛|絡め取|使えな|失|潰|折|押さえつけ|弾き飛ば)/.test(k);
      var freeHands  = bothHandsBound?0:(oneHandFree?1:(oneHandBound?1:2));
      var dropped=[]; var dm=k.match(/(短刀|刃|ナイフ|剣|武器|銃|杖|棒)[^。]{0,8}(落と|落ち|手放|滑り落|零れ落)/); if(dm) dropped.push(dm[1]);
      var injured = (/(出血|骨折|刺さ|裂け|抉|損傷|負傷|折れ|潰れ|火傷)/.test(k+kizu)) && !/^なし|なし（|負傷なし/.test(kizu);
      var posture = suspended?'suspended':(/硬直|立ちすく|凍りつ/.test(k)?'frozen':(/倒れ|崩れ落|うずくま|這|床に伏/.test(k)?'prone':(/後退|踏み出せ|構え|立っ/.test(k)?'standing':'unknown')));
      out[name]={restrained:restrained, suspended:suspended, freeHands:freeHands, dropped:dropped, injured:injured, posture:posture, karada:k, kizu:kizu};
    });
    return out;
  }
  function proseOnly(text){ try{ return String(text||'').split(/<react|<state|<summary/)[0]; }catch(e){ return String(text||''); } }
  function validateOne(name, a, narr){
    var v=[]; var n=String(narr||'');
    if(a.restrained){ if(new RegExp('(引きちぎ|引き千切|振り切|自力で.{0,6}解|拘束を.{0,4}(破|引き))').test(n)) v.push(name+':拘束を自力で破壊/引きちぎる描写'); }
    if(a.freeHands===0){ if(/(両手で.{0,8}(構|握|振|投)|正確に.{0,6}(投|突|貫|狙)|精密に.{0,6}(投|突|貫|狙)|一突きで.{0,4}貫|構えて.{0,8}投げ)/.test(n)) v.push(name+':両手不自由なのに武器操作/精密投擲'); }
    if(/(二本目の(短刀|刃|武器|ナイフ)|もう一本.{0,4}(短刀|刃|抜)|別の(短刀|刃|武器)を.{0,3}(抜|取り出|構))/.test(n)) v.push(name+':存在しない新武器の出現');
    (a.dropped||[]).forEach(function(it){ if(new RegExp(it+'(を|で)[^。]{0,6}(構|投|握|抜|振|貫)').test(n)) v.push(name+':落とした'+it+'を使用'); });
    return v;
  }
  function validateAll(states, narr){
    var viol=[]; Object.keys(states).forEach(function(nm){ var a=states[nm]; if(a.restrained||a.freeHands===0||(a.dropped&&a.dropped.length)) viol=viol.concat(validateOne(nm,a,narr)); });
    return {ok:viol.length===0, violations:viol};
  }
  function constrainedChars(states){ return Object.keys(states).filter(function(nm){ var a=states[nm]; return a.restrained||a.freeHands===0||a.injured; }); }
  function authorityBlock(states){
    var cc=constrainedChars(states); if(!cc.length) return '';
    var lines=['【身体状態・正史(絶対に覆らない)】'];
    cc.forEach(function(nm){ var a=states[nm]; var parts=[];
      if(a.restrained) parts.push('拘束されている');
      if(a.suspended) parts.push('宙に吊られ不安定');
      if(a.freeHands===0) parts.push('両手とも使えない'); else if(a.freeHands===1) parts.push('片手しか使えない');
      if(a.dropped&&a.dropped.length) parts.push(a.dropped.join('・')+'は手の届かない床に落ちている');
      if(a.injured) parts.push('負傷している');
      if(parts.length) lines.push('・'+nm+'：'+parts.join('／'));
    });
    lines.push('プレイヤーの入力は「試行・命令・願望」であり結果ではない。上記の身体状態に反する成功（拘束の自力破壊・使えない手での武器操作や精密投擲・存在しない武器の出現・落とした武器の使用・宙での完全脱出）を成功として描かない。可能な結果（もがく・支点を探す・短い声や合図・部分的な動き・他者による救助）だけを描く。');
    return lines.join('\n');
  }
  function repairInstruction(states, violations){
    return '【行動裁定・書き直し】直前の描写は身体状態と矛盾していた（'+violations.join('；')+'）。\n' + authorityBlock(states) + '\nこれらの人物について身体的に不可能な成功を描かず、実際に可能な結果だけで同じ場面を描き直せ。他の人物や場面の流れ・緊張は保ってよい。';
  }
  /* ★ROLE1A（20261214-role1a・GPT #FUN1-93 Q5・#94 条件付き GO・負傷の枝だけ・kill: localStorage v292Dfix333RoleOff='1'＝従来と同じ判定）:
     従来は「負傷の人の名前」と「強い語」が同じ入力にあるだけで当たり、名前が主人公の行為の相手（手当て・抱き起こす 等）でも【行動裁定】の枠が付いた。
     負傷だけの枝（拘束・両手不可の枝は変えない）で、名前のどの出現も「相手・持ち主・場所」の形（直後が を／に／の／へ／から／より／まで／で）のときだけ、その人を対象から外す。
     使役・依頼（〜させる・もらう・頼む・〜てほしい・〜てくれ・〜ように）、受け身（〜に…される・〜の…に…される）、言葉で命じた相手（〜に…言う・叫ぶ）、「〜の左手が」の形、は・が・も・呼びかけ・と・や・続く語・判定できない形は、従来どおり（枠を付ける側）。
     診断は件数だけ（人物名は持たない）: window.__v292Dfix333api.role1() */
  function roleOff(){ try{ return localStorage.getItem('v292Dfix333RoleOff')==='1'; }catch(e){ return true; } }
  var ROLE1={ checked:0, skipped:0 };
  function objectOnly(text, nm){ try{
    var t=String(text||''), e=String(nm).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'), re=new RegExp(e+'(?:さん|ちゃん|くん|君|様|殿)?','g'), m, any=false;
    while((m=re.exec(t))){ any=true; var r=t.slice(m.index+m[0].length);
      if(/^[をに][^。！？!?」』]{0,24}?(?:させ|らせ|かせ|わせ|たせ|なせ|ばせ|ませ|がせ|もらう|もらっ|もらえ|もらお|頼|命じ|指示|任せ|お願い)/.test(r)) return false;   /* 使役・依頼＝その人が行為者 */
      if(/^[をにの][^。！？!?」』]{0,30}?(?:[てで](?:ほしい|欲しい|ほし|くれ|くださ|下さ|もら|ちょうだい|頂戴|いただ|頂)|ように|よう(?:に)?(?:頼|言|命|求|伝|願))/.test(r)) return false;   /* r2（GPT #96 Q2）: 〜てほしい・〜てくれ・〜てもらう・〜ように＝その人に行動を求める入力は従来どおり */
      if(/^(?:の[^をにへで。、！？!?」』]{1,8}?)?に[^。！？!?」』]{0,24}?(?:され|られ|[かがさたなばまらわ]れ(?:る|た|て|そう))/.test(r)) return false;   /* 受け身＝その人（の持ち物）が行為者 */
      if(/^に[^。！？!?」』]{0,24}?(?:言|叫|告げ|怒鳴|囁|呼びかけ|命|指示|頼|促|合図|伝え|話)/.test(r)) return false;   /* 言葉で命じた相手 */
      if(/^の[^をにへで。、！？!?」』]{1,8}?[がは]/.test(r)) return false;   /* 「リオの左手が」＝その人の体が主語 */
      if(/^(?:を|に|の|へ|から|より|まで|で(?!は|も))/.test(r)) continue;   /* 相手・持ち主・場所 */
      return false; }
    return any; }catch(e2){ return false; } }
  function role1Skip(text, nm){ if(roleOff()) return false; ROLE1.checked++; if(objectOnly(text, nm)){ ROLE1.skipped++; return true; } return false; }
  /* ★WOUNDHEAL1（試験専用・既定 OFF・GPT #COWORK-3127 Q3）: STORY の入力が、その人の記録にある傷を全部「治った」と事実として述べているときだけ、その人のけがを理由にした裁定を外す。拘束・両手不可・DO・SAY は今のまま */
  function healDecl(text, nm, a, bmode, states){ try{ if(String(bmode||'').toUpperCase()!=='STORY') return false; var H=window.__v292DfixLEAN1&&window.__v292DfixLEAN1.heal; if(!H||typeof H.declared!=='function') return false; return !!H.declared(text, nm, a.kizu, Object.keys(states)); }catch(e){ return false; } }
  function inputAssertsImpossible(text, states, bmode){
    if(!text) return null;
    var verbs=/(引きちぎ|引き千切|振り切|脱出|完全に|一瞬で|貫く|貫いて|精密|正確に[^。]{0,4}(投|突|貫|狙)|両手で[^。]{0,6}(構|投|握)|新たな(武器|短刀|刃)|二本目|無視して|意に介さ|難なく|たやすく)/;
    var injuryVerbs=/(精密|正確|両手で|全力で|渾身|思い切り|力任せ|きっちり|寸分|繊細に)/;
    var hit=[];
    Object.keys(states).forEach(function(nm){ var a=states[nm]; if(text.indexOf(nm)<0) return;
      if((a.restrained||a.freeHands===0) && verbs.test(text)) hit.push(nm);
      else if(a.injured && injuryVerbs.test(text) && verbs.test(text)){ if(!role1Skip(text, nm) && !healDecl(text, nm, a, bmode, states)) hit.push(nm); }   /* ★ROLE1A */
      else if(a.injured && a.freeHands<2 && injuryVerbs.test(text)){ if(!role1Skip(text, nm) && !healDecl(text, nm, a, bmode, states)) hit.push(nm); }   /* ★ROLE1A */
    });
    return hit.length?hit:null;
  }
  function normalizedFrame(text, states, targets){
    return ['【行動裁定】プレイヤーは次のような行動を試みさせようとしている: 「'+String(text).slice(0,160)+'」。これは試行・命令・願望であって、結果そのものではない。',
      authorityBlock(states),
      '上記の身体状態は正史であり、プレイヤー入力では覆らない。'+targets.join('・')+'について、身体的に可能な結果だけを描くこと。拘束の自力破壊・使えない手での武器操作や精密投擲・落とした武器の使用・存在しない武器の出現・宙での完全脱出・拘束からの完全脱出は起こらない。可能なのは、もがく／身をよじって拘束を緩めようとする／足で支点を探す／短い声や合図／視線を送る／部分的な動き／他者による救助 等。痛みや拘束を「無視して」成功する描写はしない。代償は可能な行為を重くするだけで、不可能を可能にしない。'
    ].join('\n');
  }
  var __prevKarada={};
  /* ★FGISO1（2026-11-26・GPT #127-XY 優先 1・既定 ON・kill: localStorage v292Dfix333FgIsoOff='1' で今までの共通の鍵へ）:
     回し順の記録（v292Dfix333Fg・v292Dfix333Rot）は端末で 1 つで、物語をまたいで混ざっていた（実測: 231 人・別の物語のターン番号）。
     → 物語 id ごとに分ける（新しい鍵 v292Dfix333Fg2／Rot2 の中に物語ごとの枠・新しい順に 8 物語まで）。古い共通の記録は読まない・写さない・消さない。
     Vault で隠した物語（VAULTGATE2.hidden が false 以外）では端末に書かず、このページのメモリだけに持つ（人物名を端末の平文の鍵に残さない）。 */
  var FGISO={ mem:{}, memRot:{} };
  function fgIsoOn(){ try{ return localStorage.getItem('v292Dfix333FgIsoOff')!=='1'; }catch(e){ return false; } }
  function fgSid(){ try{ var m=/[?&]story=([A-Za-z0-9_-]+)/.exec(String(location.search||'')); if(m) return m[1]; }catch(e){} try{ var F=window.__v292Dfix697; var st=F&&typeof F.status==='function'?F.status():null; if(st&&st.storyId) return String(st.storyId); }catch(e2){} return '_'; }
  function fgHidden(id){ try{ var V=window.__v292DfixVAULTGATE2; if(V&&typeof V.hidden==='function') return V.hidden(id)!==false; }catch(e){ return true; } return false; }
  /* r2（実 AI 試験_FACT1 の実測: 回し順の記録がターンによって足されない・最後だけ hidden true）: VAULTGATE2.hidden は「まだ答えが無い」間も true を返すので、
     端末とメモリを行き来して記録が途切れていた。→ このページのメモリを正にして毎回そこへ書き、端末へは「隠していない」と分かっているときだけ写す。読むのはメモリが先。 */
  function isoRead(key, id, mem){ if(mem[id]) return mem[id]; if(fgHidden(id)) return null; try{ var o=JSON.parse(localStorage.getItem(key)||'null'); return (o&&o.by&&o.by[id])?o.by[id].d:null; }catch(e){ return null; } }
  function isoWrite(key, id, mem, d){ mem[id]=d; if(fgHidden(id)) return; try{ var o=JSON.parse(localStorage.getItem(key)||'null'); if(!o||typeof o!=='object'||!o.by) o={v:2,by:{}}; o.by[id]={d:d,at:Date.now()};
      var ids=Object.keys(o.by); if(ids.length>8){ ids.sort(function(x,y){ return (o.by[y].at||0)-(o.by[x].at||0); }); ids.slice(8).forEach(function(z){ delete o.by[z]; }); }
      localStorage.setItem(key, JSON.stringify(o)); }catch(e){} }
  function loadFg(){ if(fgIsoOn()){ return isoRead('v292Dfix333Fg2', fgSid(), FGISO.mem)||{}; } try{ return JSON.parse(localStorage.getItem('v292Dfix333Fg')||'{}'); }catch(e){ return {}; } }
  function saveFg(o){ if(fgIsoOn()){ isoWrite('v292Dfix333Fg2', fgSid(), FGISO.mem, o); return; } try{ localStorage.setItem('v292Dfix333Fg', JSON.stringify(o)); }catch(e){} }
  function rotLoad(){ if(fgIsoOn()){ return isoRead('v292Dfix333Rot2', fgSid(), FGISO.memRot)||{win:[]}; } try{ return JSON.parse(localStorage.getItem('v292Dfix333Rot')||'{"win":[]}'); }catch(e){ return {win:[]}; } }
  function rotSave(r){ if(fgIsoOn()){ isoWrite('v292Dfix333Rot2', fgSid(), FGISO.memRot, r); return; } try{ localStorage.setItem('v292Dfix333Rot', JSON.stringify(r)); }catch(e){} }
  function isDenseTurn(states){
    // dense=戦闘/救出の「今まさに動いている」状態=能動的な脅威語のみ(拘束/負傷が在るだけではdenseにしない=緊張の休止でローテを殺さない・DeepResearch)。
    try{ var S=getS(); var last=S&&S.turns&&S.turns.length?(S.turns[S.turns.length-1].narrative||''):'';
      return /襲(い|う|っ)|攻撃|斬りかか|斬りつけ|斬り(下ろ|上げ)|刃を(振|突|向)|悲鳴|絶叫|咆哮|迫っ(て|た)|掴みかか|飛びかか|振り下ろ|突進|交戦|殴りかか|喰らいつ|牙を|爪を(振|立)/.test(last.slice(-220));
    }catch(e){ return false; } }
  var __lbNow=null;   /* r5: 回し順の記録（v292Dfix333Fg）は端末で 1 つで、ほかの物語のターン番号が混ざる（実測 231 人）。今のターンより先の番号は、ほかの物語のものとして「出ていない」扱いにする */
  function lastBeat(fg,n){ var v=(fg[n]&&typeof fg[n].lastBeatTurn==='number')?fg[n].lastBeatTurn:-99; try{ if(__lbNow!=null && v>__lbNow && localStorage.getItem('v292Dfix333RelOff')!=='1') return -99; }catch(e){} return v; }
  // Phase2.2 ①: eligibility候補制約(DeepResearch 3回目)。反応できないNPC(意識なし/死亡/不在)を前面化候補から外す物理ゲート。矯正再生成はしない・背景としては残る。OFF退避=v292Dfix333Elig='0'
  function eligOff(){ try{ return localStorage.getItem('v292Dfix333Elig')==='0'; }catch(e){ return false; } }
  function isEligible(a){ var k=(a&&a.karada)||''; if(/気絶|失神|意識を失|昏倒|気を失|昏睡|生き絶え|絶命|事切れ|死亡|死んで/.test(k)) return false; if(/その場にいない|立ち去っ|退場|姿を消し|去っていっ|不在/.test(k)) return false; return true; }
  /* ★REL2（2026-11-26・既定 OFF: localStorage v292Dfix333RelOn='1'・kill v292Dfix333RelOff='1'）: 実 AI 試験_R16c_ON T9 の実測 —
     入力「『…誰に教わったんでしたっけ』と律が紬に言う」で前面が「店主・霧島 冴」になり、話しかけた相手の紬が外れた（紬の経験の行も送られなかった）。
     原因: 名指しの判定が登録名の全体（「渡瀬 紬」）の一致だけ。入力は「紬」「渡瀬さん」と書く。
     直し: 空白を除いた全体・姓・名のどれかが入力にあれば名指しとみる。1 字の名は、直前が漢字でなく、直後が助詞・敬称・区切りのときだけ。 */
  function rel2On(){ try{ return localStorage.getItem('v292Dfix333RelOff')!=='1'; }catch(e){ return false; } }   /* 20261126-rel2on: 実 AI 1 本＋GPT #127-XW の 3 条件を Local で確認 → 既定 ON */
  /* r2（GPT #127-XW の 3 条件）: (1) 姓や名が、ほかの人物（主人公を含む）と同じなら、その形だけでは当てない (2) 名前の直後が「に・へ・、（呼びかけ）」なら話しかけ先として 2 を返す
     (3) 候補は states にいる人だけ（退出・不在は fgStates333 と isEligible が先に外す）＝名指しで同席扱いにはならない。 */
  function nameHit(text, n, all){ try{
    var SUF='(さん|ちゃん|くん|君|様|殿)?', best=0;
    function esc(p){ return p.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'); }
    function partsOf(x){ return String(x).split(/[\s　・]+/).filter(Boolean); }
    /* r5（2026-11-26・実 AI 試験_R17_REL4 の切り分け）: 候補の一覧には、状態の記録の名札（「紬」「霧島」のような短い形）も混ざる。
       それを「同じ名を持つ別の人物」と数えると、本人の名（紬）が毎回使えなくなり、話しかけても当たらない。
       1 語だけの名札で、本人の姓か名とちょうど同じものは、別の人物に数えない（2 語以上の別の登録名に同じ語があるときだけ「同じ姓・名」とみる）。 */
    function shared(p){ var c=0, mine=partsOf(n); (all||[]).forEach(function(o){ if(o===n) return; var po=partsOf(o); if(po.length<2 && mine.indexOf(String(o).replace(/[\s　・]+/g,''))>=0) return; if(po.indexOf(p)>=0) c++; }); return c>0; }
    function grade(p, one){ var e=esc(p), pre=one?'(^|[^一-鿿々])':'()';
      if(new RegExp(pre+e+SUF+'(に(?!な|よ|つ|お|と|対|関)|へ(?!ん)|、|，|,|！|!|？|\\?)').test(text)) return 2;
      /* ★REL2 r6（2026-11-26・既定 OFF・鍵 v292Dfix333Rel6On・kill v292Dfix333Rel6Off）: Owner の実プレイ — SAY「ほのか命令だ。ひなたの顔を舐めろ」（名前の後ろに読点が無い呼びかけ）で、
         命じられた ほのか でなく ひなた が動いた。入力（かぎ括弧の頭を含む）の先頭が名前で、その直後が助詞（は・が・を・の・と・も・に・へ・で・や・か）でも敬称＋助詞でもないとき、
         呼びかけ（話しかけた相手）として数える。 */
      try{ if(localStorage.getItem('v292Dfix333Rel6Off')!=='1' && localStorage.getItem('v292Dfix333Rel6On')==='1'){
        var m6=new RegExp('^[\\s　「『（(…‥・ー―—]*'+e+SUF+'(.?)').exec(text);
        if(m6 && m6[2] && !/[はがをのともにへでやかっ]/.test(m6[2]) && !/[ぁ-ん]/.test(m6[2]) ) return 2;
        if(m6 && m6[2] && /[ぁ-ん]/.test(m6[2]) && !/[はがをのともにへでやかっ]/.test(m6[2]) && /^(?:お願|頼|命令|聞い|来|見|待|座|立|行|やめ|止ま|答え|教え|起き|黙|逃げ|走|手伝|頼ん|ねえ|なあ|おい|さあ|ほら|よく|もう|ちょっと|こっち|そこ|今|早く|すぐ|まず|次|後|先|一緒|お前|君|あなた|あんた)/.test(text.slice(m6[0].length-1))) return 2;
      } }catch(e6){}
      if(one){ if(new RegExp(pre+e+'(さん|ちゃん|くん|君|様|殿|は|が|を|と|も|の|。|」|』|$)').test(text)) return 1; return 0; }
      return new RegExp(e).test(text)?1:0; }
    var full=String(n).replace(/[\s　・]+/g,''); if(full.length>=2){ best=Math.max(best, grade(full,false)); var sp=String(n); if(sp!==full && text.indexOf(sp)>=0) best=Math.max(best, grade(sp,false)||1); }
    var ps=partsOf(n); if(ps.length>=2){ for(var i=0;i<ps.length;i++){ var p=ps[i]; if(shared(p)) continue; best=Math.max(best, grade(p, p.length<2)); } }
    return best; }catch(e){ return 0; } }
  /* ★REL4（2026-11-26・既定 OFF: localStorage v292Dfix333Rel4On='1'・kill v292Dfix333Rel4Off='1'。REL2 が止まっていれば働かない）:
     実 AI 観察用_1126b（40 ターン）の実測 — T24〜T36 の前面人物は毎回「早瀬 透」だけで、「律が紬に『…』と言う」「紬さん、…」と話しかけても紬が入らない
     （紬の経験の行も送られず、「誰に教わったの」が誤答）。原因: 前面の候補は「身体・負傷の状態の記録がある人」だけ（compileActorStates）。状態の記録が無い人は候補にすらならない。
     直し: 入力で話しかけた相手（nameHit が 2）が登録人物で、候補に居なければ、状態なしの候補として足す。足した後に、今までどおりの不在の絞り込み
     （CP1・NPRES・SCENE1 の fgFilter）を通すので、退出・不在の人は落ちる。人数の上限は selectForeground のまま。 */
  function rel4On(){ try{ return rel2On() && localStorage.getItem('v292Dfix333Rel4Off')!=='1'; }catch(e){ return false; } }   /* 20261126-rel4on: GPT #127-XY の 4 条件を Local で確認・鍵 ON の実 AI 3 本（R17・REL5・FACT1）で人数は 2 まで・不自然な反応の強要なし → 既定 ON */
  var REL4 = { added: 0, last: null, calls: 0, noText: 0, names: 0 };
  function rel4Aug(states, text){ try{
    try{ REL4.calls++; if(!text) REL4.noText++; }catch(eD){}
    if(!rel4On() || !text || !states || typeof states!=='object') return states;
    var hero=heroName(), all=presentNames(), add=[];
    REL4.names=all.length;
    /* r6（GPT #127-XY の条件）: 足すのは「いまの場面に居ると本文で確かめられる人」だけ ＝ 直近 3 ターンの本文か会話ログの話者に、その人の名前（空白なしの全体・姓・名）が出ている。
       所在が分からない人・まだ出ていない人・しばらく出ていない人は、名指しでも足さない（同席を勝手に決めない）。足す候補に身体の状態は付けない（karada は空）。 */
    var recent=''; try{ var S6=getS(), ts=(S6&&S6.turns)||[]; ts.slice(-3).forEach(function(t){ recent+='\n'+String((t&&t.narrative)||'')+'\n'+(Array.isArray(t&&t._convSays)?t._convSays.map(function(c){ return c?String(c.who||''):''; }).join('\n'):''); }); }catch(eR){ recent=''; }
    function seen6(n){ var full=String(n).replace(/[\s　・]+/g,''); if(full && recent.indexOf(full)>=0) return true; if(recent.indexOf(String(n))>=0) return true; var ps=String(n).split(/[\s　・]+/).filter(Boolean); if(ps.length<2) return false; return ps.some(function(p){ return p.length>=2 ? recent.indexOf(p)>=0 : new RegExp('(^|[^一-鿿々])'+p+'(さん|ちゃん|くん|君|様|は|が|に|を|へ|と|も|の|、|。|\\n|$)').test(recent); }); }
    all.forEach(function(n){ if(n===hero || Object.prototype.hasOwnProperty.call(states,n)) return; if(nameHit(String(text), n, all)!==2) return; if(!seen6(n)){ REL4.notSeen=(REL4.notSeen||0)+1; return; } add.push(n); });
    if(!add.length) return states;
    var o={}; Object.keys(states).forEach(function(k){ o[k]=states[k]; });
    add.forEach(function(n){ o[n]={restrained:false, suspended:false, freeHands:2, dropped:[], injured:false, posture:'unknown', karada:''}; });
    REL4.added+=add.length; REL4.last=add.slice(0,3);
    return o; }catch(e){ return states; } }
  function selectForeground(states, playerText, turnNum){
    var hero=heroName();
    var allNames=Object.keys(states).filter(function(n){ return n!==hero; });
    if(!allNames.length) return null;
    // eligibility候補制約: 反応可能なNPCだけを前面化候補に(全滅時は全員にフォールバック)。bgは全present。
    var names = eligOff() ? allNames : allNames.filter(function(n){ return isEligible(states[n]); });
    if(!names.length) names = allNames;
    var fg=loadFg(); __lbNow=(typeof turnNum==='number')?turnNum:null;
    var dense=isDenseTurn(states);
    var budget=dense?1:2;
    var scored=names.map(function(n){ var a=states[n]; var k=a.karada||'';
      var relevance=(playerText && String(playerText).indexOf(n)>=0)?1.0:0;
      if(playerText && rel2On()){ var h2=nameHit(String(playerText), n, allNames.concat(hero?[hero]:[])); if(h2===2) relevance=3.0;   /* r3（実 AI 観察用_1126b T32・T39: 話しかけた相手 1.3 が、状態が変わった＋けがの人 0.85+0.45=1.3 と同点になり、並び順で負けて外れた）: 話しかけた相手は必ず先頭 */ else if(h2===1 && !relevance) relevance=1.0; }   /* ★REL2 r2: 2 = 話しかけ先・行為の相手（「紬に」「紬さん、」）・1 = 名前が出ただけ */
      var changed=(__prevKarada[n]!==undefined && __prevKarada[n]!==k)?0.85:0;
      var bodyEvent=(a.restrained||a.injured||a.freeHands<2)?0.45:0;
      return {n:n, imp:relevance+changed+bodyEvent};
    });
    var maxImp=Math.max.apply(null, scored.map(function(s){return s.imp;}));
    var N=3+Math.min(3,names.length);
    var chosen, lull=(maxImp<0.5 && budget>=2);
    if(lull){
      var pool=fg.__pool||{}; var eligible=names.filter(function(n){ return !pool[n]; });
      if(!eligible.length){ pool={}; eligible=names.slice(); }
      var pw=eligible.map(function(n){ var a=states[n];
        var stale=Math.min(1,(turnNum-lastBeat(fg,n))/3);
        var be=(a.restrained||a.injured||a.freeHands<2)?0.45:0;
        return {n:n, w:(1+be)*(0.3+stale)};
      });
      pw.sort(function(x,y){return y.w-x.w;});
      chosen=pw.slice(0,budget).map(function(s){return s.n;});
      chosen.forEach(function(n){ pool[n]=1; }); fg.__pool=pool;
    } else {
      scored.sort(function(x,y){return y.imp-x.imp;});
      chosen=scored.slice(0,budget).map(function(s){return s.n;});
    }
    var backstopN = dense ? N+2 : N;
    names.forEach(function(n){ if(chosen.indexOf(n)<0 && (turnNum-lastBeat(fg,n))>=backstopN && chosen.length<budget+1) chosen.push(n); });
    var bg=allNames.filter(function(n){ return chosen.indexOf(n)<0; });
    chosen.forEach(function(n){ fg[n]=fg[n]||{}; fg[n].lastBeatTurn=turnNum; }); saveFg(fg);
    names.forEach(function(n){ __prevKarada[n]=states[n].karada||''; });
    logRotation(chosen, names, turnNum);
    return {fg:chosen, bg:bg, budget:budget, lull:lull};
  }
  /* ★CP1-R6 (CONT-02 / GPT #127-KK ①): 前面化の候補を CP1 の「今の場面にいない」で絞る受け口。
     window.__v292DfixCP1Fg333 は CP1 を ON で読み込んだページだけが定義し、CP1 が実効 ON のときだけ ABSENT の NPC を落とした states の写しを返す。
     未定義・null・例外のときは states をそのまま使う＝CP1 OFF/kill（と CP1 の無いページ）では従来と 1 バイトも変わらない。
     前面・背景・強制ローテ・その回の選択と公平カウンタ（lastBeatTurn・__pool・__prevKarada・v292Dfix333Rot）はすべてこの states から作られるので、
     ABSENT の NPC はどれにも入らない。0 人なら selectForeground は null を返し、前面化の行は出ない。 */
  function fgStates333(states, text){ var b=states; try{ var h=window.__v292DfixCP1Fg333; if(typeof h==='function'){ var r=h(states, text); if(r && typeof r==='object') b=r; } }catch(e){ b=states; }
    try{ var N=window.__v292DfixNPRES, r2=(N && typeof N.fgRestrict==='function') ? N.fgRestrict(b, text) : null; if(r2 && typeof r2==='object'){ var o={}; Object.keys(r2).forEach(function(k){ if(Object.prototype.hasOwnProperty.call(b,k)) o[k]=b[k]; }); b=o; } }catch(e2){}
    try{ var Z1=window.__v292DfixSCENE1, r3=(Z1 && typeof Z1.fgFilter==='function') ? Z1.fgFilter(b, text) : null; if(r3 && typeof r3==='object'){ var o3={}; Object.keys(r3).forEach(function(k){ if(Object.prototype.hasOwnProperty.call(b,k)) o3[k]=b[k]; }); b=o3; } }catch(e3){}   /* ★SCENE1 b・c: 退出・不在の人を外す（OFF は null） */   /* ★NPRES-c333（GPT #127-OG 条件付き許可・既定 OFF）: CP1 の結果を先に取り、その中から NPRES の (b)(c) を外す。名前を足さない・CP1 が外した名前を戻さない */
    return b; }
  function foregroundBlock(sel){
    if(!sel||!sel.fg.length) return '';
    var lines=['【この一手で前面に出す人物】'+sel.fg.join('・')+' ＝ それぞれに、人物像と今の身体状態に合った具体的な局所反応か小さな動きを一つだけ(声・行動・視線・沈黙のどれか)。主人公や状況に絡ませ、NPC同士の雑談に逃さない。'];
    if(sel.bg.length) lines.push('【背景の人物】'+sel.bg.join('・')+' ＝ 居ることは示すが前面化しない。前ターンから身体状態に変化がある時だけ一句で示し、変化が無ければ描写しなくてよい。');
    lines.push('全員に順番に反応させる「点呼」をしない。反応の大きさは出来事の大きさに比例させ、毎ターン強度を上げ続けない。トラウマや過去は短い感覚の侵入までで、詳しい回想や新事実は作らない。NPCは局所状態(身じろぎ・発言・移動・かばう・反撃・後ずさり等)を動かしてよいが、場面転換・時間経過・新キャラ/新場所/新事実・物語の結末確定はしない。');
    return lines.join('\n');
  }
  function logRotation(chosen, names, turnNum){
    try{ var r=rotLoad(); if(!r||!Array.isArray(r.win)) r={win:[]};
      r.win.push({t:turnNum, fg:chosen}); if(r.win.length>14) r.win=r.win.slice(-14);
      var streak={}; names.forEach(function(n){ var last=-1; r.win.forEach(function(w,i){ if(w.fg.indexOf(n)>=0) last=i; }); streak[n]=(r.win.length-1)-last; });
      r.streak=streak;
      // ★品質の主軸指標(DeepResearch): 前面化回数のJain公平指数 + 最長沈黙streak。個別full/compressedより信頼できる配分均等性の数学的指標。
      var cnt={}; names.forEach(function(n){ cnt[n]=0; }); r.win.forEach(function(w){ w.fg.forEach(function(n){ if(cnt[n]!=null) cnt[n]++; }); });
      var vals=names.map(function(n){ return cnt[n]||0; }); var sum=0,sq=0; vals.forEach(function(x){ sum+=x; sq+=x*x; });
      r.jain = (sq>0 && names.length>0) ? +((sum*sum)/(names.length*sq)).toFixed(3) : 1;   // 1=完全均等・低い=偏り
      r.maxStreak = Math.max.apply(null, names.map(function(n){ return streak[n]; }).concat([0]));
      r.counts = cnt;
      rotSave(r);
    }catch(e){}
  }
  function rotSnapshot(){ try{ var r=rotLoad()||{}; return {jain:r.jain, maxStreak:r.maxStreak}; }catch(e){ return {}; } }
  var pending=null;
  function getP(){ try{ return window.Planner||(typeof Planner!=='undefined'?Planner:null); }catch(e){ return null; } }
  function getApi(){ try{ return window.Api||(typeof Api!=='undefined'?Api:null); }catch(e){ return null; } }
  function wrapBuild(){
    var P=getP(); if(!P||typeof P.build!=='function') return false; if(P.__fix333build) return true;
    var orig=P.build.bind(P);
    P.build=function(){
      var args=arguments, bmode=args[0], text=args[1], r;
      try{
        if(isOff()){ r=orig.apply(this,args); pending=null; return r; }
        var states=compileActorStates();
        var cc=constrainedChars(states);
        var targets=(mode()==='active')?inputAssertsImpossible(text, states, bmode):null;
        if(targets && mode()==='active'){ r=orig.call(this, bmode, normalizedFrame(text, states, targets)); try{console.log(TAG,'input normalized for',targets.join(','));}catch(_){} }
        else { r=orig.apply(this, args); }
        if(cc.length || npcAutonomyOn()){ pending={states:states, t:Date.now(), text:text, turnNum:turnNow()}; }
        else { pending=null; }
      }catch(e){ try{console.warn(TAG,'build wrap err',e.message);}catch(_){} if(!r){ try{ r=orig.apply(this,args); }catch(_2){} } }
      return r;
    };
    P.__fix333build=true; try{console.log(TAG,'build wrap installed');}catch(e){}
    return true;
  }
  function wrapApi(){
    var A=getApi(); if(!A||typeof A.call!=='function') return false; if(A.__fix333call) return true;
    var orig=A.call.bind(A);
    A.call=async function(sys,user,maxTok,opts){
      var p=pending; pending=null;
      if(p && !isOff() && mode()==='active' && typeof sys==='string'){
        try{
          /* ★fix927 (RR_WIRE_CONNECTIVITY_REPAIR d1 / GPT裁定827・候補・未出荷):
             fix851(姿勢) / fix852(認知) は公開 api.authorityBlock を wrap するが、ここは closure-local を呼んでいたため
             wrap 結果が wire に届いていなかった（RR2/RR3_WIRE_CONNECTIVITY = FAIL / CONFIRMED）。
             → 公開 api 側（wrap 済みなら wrap 済み）を使う。marker・重複 guard・注入位置は不変。
             OFF: localStorage v292Dfix927Off='1' → 従来どおり closure-local。 */
          var _ab927=authorityBlock;
          try{ if(localStorage.getItem('v292Dfix927Off')!=='1' && window.__v292Dfix333api && typeof window.__v292Dfix333api.authorityBlock==='function') _ab927=window.__v292Dfix333api.authorityBlock; }catch(_e927){}
          var authority=_ab927(p.states);
          if(authority && sys.indexOf('【身体状態・正史')<0) sys=sys+'\n\n'+authority;
          if(npcAutonomyOn()){
            var sel=selectForeground(fgStates333(rel4Aug(p.states, p.text), p.text), p.text, p.turnNum);   /* ★CP1-R6 */
            try{ p.__sel=sel; }catch(_ps){}   /* ★fix333n(RC-2): 品質分析で再計算せず再利用する */
            var fb=foregroundBlock(sel);
            if(fb && sys.indexOf('【この一手で前面に出す')<0) sys=sys+'\n\n'+fb;
            /* ★EXP1 r13（既定 OFF・鍵 v292DfixEXP1FgOn）: 前面に出す人物の経験を 1 行（EXP1 が門・字数・文面を持つ。OFF・記録なしは空文字＝1 バイトも変わらない） */
            try{ var _x13=window.__v292DfixEXP1, _l13=(fb && sel && _x13 && typeof _x13.fgLine==='function') ? _x13.fgLine(sel.fg) : ''; if(_l13 && sys.indexOf('【物語内で確認された経験】')<0) sys=sys+'\n'+_l13; }catch(_e13){}
          }
        }catch(_i){ try{console.warn(TAG,'inject err',_i.message);}catch(_){} }
      }
      var res=await orig(sys,user,maxTok,opts);
      try{
        if(p && !isOff() && p.t && (Date.now()-p.t)<600000 && res && typeof res.text==='string'){
          var check=validateAll(p.states, proseOnly(res.text));
          if(!check.ok){
            try{ console.log(TAG, mode()+' VIOLATION', check.violations); }catch(_){}
            logRing({t:Date.now(), mode:mode(), violations:check.violations});
            if(mode()==='active'){
              var res2=await orig(sys, user+'\n\n'+repairInstruction(p.states, check.violations), maxTok, opts);
              if(res2 && typeof res2.text==='string'){ var check2=validateAll(p.states, proseOnly(res2.text)); if(check2.ok) return res2; }
            }
          }
        }
      }catch(e){ try{console.warn(TAG,'api wrap err',e.message);}catch(_){} }
      try{
        if(p && npcAutonomyOn() && res && typeof res.text==='string'){
          /* ★fix333n(RC-2): ここで selectForeground を呼び直すと 1 turn に 2 回走り、
             (a) logRotation が 1 turn 2 件記録して rotation window が実質半分になる
             (b) lull の __pool が倍速で進む
             (c) __prevKarada は 1 回目で更新済みなので 2 回目は changed=0 となり、
                 **実際に注入した fg とは別の選択**を品質分析していた
                 （live 実測: window 14 件が 7 turn 分・全 turn が 2 エントリ）。
             注入時の選択をそのまま使う。OFF: v292Dfix333SelOnceOff='1' で従来どおり呼び直す。 */
          var _sel2=null;
          try{ var _once=(localStorage.getItem('v292Dfix333SelOnceOff')!=='1');
               _sel2=(_once && p.__sel!==undefined && p.__sel!==null) ? p.__sel
                     : selectForeground(fgStates333(rel4Aug(p.states, p.text), p.text), p.text, p.turnNum); }catch(_s){}   /* ★CP1-R6 */
          var _budget=_sel2?_sel2.budget:2;
          var _hero=heroName();
          var _npcs=presentNames().filter(function(n){ return n && n!==_hero; });
          var _qa=analyzeEnsemble(proseOnly(res.text), _npcs, _budget);
          _qa.t=Date.now(); _qa.turn=p.turnNum; _qa.fg=_sel2?_sel2.fg:null; var _rs=rotSnapshot(); _qa.jain=_rs.jain; _qa.maxStreak=_rs.maxStreak; _qa.scene=classifyScene(p.text, p.states, proseOnly(res.text));
          logQuality(_qa);
          if(_qa.rollcall||_qa.melodrama.length||_qa.monopoly){ try{ console.log(TAG,'QUAL flags', JSON.stringify({rollcall:_qa.rollcall, melo:_qa.melodrama.length, mono:_qa.monopoly, turn:_qa.turn})); }catch(_){} }
        }
      }catch(_q){ try{console.warn(TAG,'qual err',_q.message);}catch(_){} }
      return res;
    };
    A.__fix333call=true; try{console.log(TAG,'Api.call wrap installed');}catch(e){}
    return true;
  }
  // ---- Phase2.2 ①: アンサンブル品質検出器 (LOGGING ONLY・resは改変しない・DeepResearch 2026-07-01) ----
  // 文単位で帰属(BookNLP的)=文字数窓の隣接NPC食い込みを回避。台詞別ストリーム構造ゆえ発話動詞を主シグナルに。
  var MELO_CLUSTERS = {
    tremble:['震え','戦慄','わなな','身震い','ぶるっ','ふるえ','慄然'],
    tears:['涙','嗚咽','泣き','しゃくり','目頭','咽び'],
    scream:['悲鳴','絶叫','叫ん','喚'],
    heart:['鼓動','心臓','動悸','脈打']
  };
  var SPEECH_VERB=/(答え|言っ|返し|呟|囁|叫ん|絞り出|漏らし|口を開)/;
  var NEG_ANSWER=/(答える代わり|答えず|答えなかった|答えない|答えられ(ず|ない)|返す代わり|口を開(かず|かない))/;
  // 能動的な身体/知覚反応(静的状態は含めない)=発話が無くても実質的な反応ビートの3つ目シグナル(DeepResearch: Action/Interiority動詞句)
  var ACTIVE_BODY=/(捻っ|よじ|後ずさ|うずくま|崩れ落|震わせ|見開|踏み(出|込)|振り(向|返)|立ち上が|飛び(退|の|かか|込)|身を(引|伏|投|乗)|手を(伸|かけ|突)|かばっ|息を(呑|詰|止)|うめ|呻|喘|爪を(立|かけ)|噤|睨みつけ|振り絞|抱え込|突き(飛|放))/;
  function _splitSents(t){ try{ var str=String(t||''); var out=[], buf='', depth=0;
      for(var i=0;i<str.length;i++){ var c=str[i]; buf+=c; if(c==='「'||c==='『') depth++; else if(c==='」'||c==='』'){ if(depth>0) depth--; } else if((c==='。'||c==='！'||c==='？'||c==='\n') && depth===0){ if(buf.trim()) out.push(buf); buf=''; } }
      if(buf.trim()) out.push(buf); return out.length?out:[str];
    }catch(e){ return [String(t||'')]; } }
  function _stripQuotes(s){ return String(s||'').replace(/[「『][^」』]*[」』]/g,''); }
  function analyzeEnsemble(prose, npcNames, budget){
    var sents=_splitSents(prose);
    var acc={}; npcNames.forEach(function(n){ acc[n]={speech:false,quote:false,actor:false,clauses:0,chars:0,melo:{},seen:false}; });
    var lastOwner=null;
    sents.forEach(function(sen){
      var bare=_stripQuotes(sen);
      var named=npcNames.filter(function(n){ return bare.indexOf(n)>=0; });   // 引用符の外で名指しされたNPC
      var owner = named.length? named[0] : lastOwner;                          // 無名文は直前の主体の継続
      if(owner && acc[owner]){
        acc[owner].seen=true;
        if(SPEECH_VERB.test(bare) && !NEG_ANSWER.test(bare)) acc[owner].speech=true;
        if(/[「『][^」』]{2,}[」』]/.test(sen)) acc[owner].quote=true;
        if(named.length){ var n0=named[0]; var after=bare.slice(bare.indexOf(n0)); if(new RegExp(n0+'(は|が|も|、|——|の)').test(bare) && ACTIVE_BODY.test(after)) acc[owner].actor=true; }
        acc[owner].clauses += (bare.match(/[、](?=.)/g)||[]).length + 1;
        acc[owner].chars += sen.length;
        Object.keys(MELO_CLUSTERS).forEach(function(cat){ if(new RegExp(MELO_CLUSTERS[cat].join('|')).test(bare)) acc[owner].melo[cat]=true; });
      }
      if(named.length) lastOwner=owner;
    });
    var beats={}, fullN=0, seenN=0, fullShare={}, fullTotal=0;
    npcNames.forEach(function(n){
      var a=acc[n]; if(!a.seen){ beats[n]='absent'; return; }
      seenN++;
      var full = a.speech || a.quote || (a.actor && a.clauses>=2);            // full=発話/引用 or 能動的身体反応+複数節。背景一句/静的状態はcompressed
      var cls= full?'full':'compressed'; beats[n]=cls; if(cls==='full'){ fullN++; fullShare[n]=a.chars; fullTotal+=a.chars; }
    });
    var lowSignal = seenN<=1;                                                  // 主人公焦点/希薄ターン=点呼統計から除外(DeepResearch)
    var cats={}; npcNames.forEach(function(n){ Object.keys(acc[n].melo||{}).forEach(function(c){ (cats[c]=cats[c]||[]).push(n); }); });
    var meloFlags=[]; Object.keys(cats).forEach(function(c){ if(cats[c].length>=2) meloFlags.push(c+':'+cats[c].join('/')); });
    // monopoly再定義(DeepResearch3): fullCount>=2で1人がfull反応内容の>65%を占める時のみ。fullCount<=1では発火させない(背景言及の文字数偏りでの誤発火を除去)。
    var maxFull=0; Object.keys(fullShare).forEach(function(n){ if(fullShare[n]>maxFull) maxFull=fullShare[n]; });
    var monopoly= fullN>=2 && fullTotal>0 && (maxFull/fullTotal)>0.65;
    return { beats:beats, fullCount:fullN, budget:budget, rollcall:(fullN>budget && !lowSignal), melodrama:meloFlags, monopoly:monopoly, lowSignal:lowSignal };
  }
  // Phase2.2: シーン層タグ付け(層別データ収集・DeepResearch3の運用ルール)。層内で点呼/独占率を追うため。
  var __combatTTL=0;   // sticky scene: 戦闘は数ターン持続(空入力continueがcalm誤分類→層別統計汚染を防ぐ・DeepResearch)
  function classifyScene(playerText, states, prose){
    try{
      var pt=String(playerText||''); var text=pt+' '+String(prose||'');
      var threat=/襲(い|う|っ|わ)|斬りかか|斬りつけ|斬り(下ろ|上げ)|飛びかか|掴みかか|殴りかか|振り下ろ|突進|咆哮|噛みつ|喰らいつ|牙を|爪を(振|立)|銃(を|口)|爆発|刃を(振|突|向)|迫っ(て|た)くる|刃を交え|応戦|反撃|受け流|叩きつけ|弾き|薙ぐ|殴|蹴/.test(text);
      var deescalate=/立ち去っ|静けさが戻|危機は去|その場を後に|脅威は(去|消)|戦いは終わ|振り返ると誰も|息をつ(く|いた)|安全(を確保|な場所)/.test(text);
      if(threat){ __combatTTL=3; return 'threat'; }
      if(__combatTTL>0 && !deescalate){ __combatTTL--; return 'threat'; }   // 戦闘継続(TTL中の空入力continue等)
      if(deescalate) __combatTTL=0;
      var hero=heroName(); var npcs=Object.keys(states||{}).filter(function(n){return n!==hero;});
      var addressed=npcs.filter(function(n){ return pt.indexOf(n)>=0; });
      if(addressed.length>=2) return 'multi_address';
      if(addressed.length===1) return 'single_address';
      return 'calm';
    }catch(e){ return 'calm'; }
  }
  function logQuality(entry){ try{ var k='v292Dfix333Qual'; var arr=JSON.parse(localStorage.getItem(k)||'[]'); arr.push(entry); if(arr.length>60) arr=arr.slice(-60); localStorage.setItem(k, JSON.stringify(arr)); }catch(e){} }
  function logRing(entry){ try{ var k='v292Dfix333Log'; var arr=JSON.parse(localStorage.getItem(k)||'[]'); arr.push(entry); if(arr.length>50) arr=arr.slice(-50); localStorage.setItem(k, JSON.stringify(arr)); }catch(e){} }
  (function poll(){ poll._n=(poll._n||0)+1; var a=wrapBuild(), b=wrapApi(); if(a&&b) return; if(poll._n>100) return; setTimeout(poll,400); })();
  try{ setInterval(function(){ wrapBuild(); wrapApi(); },3000); }catch(e){}
  function qualStats(){
    try{ var arr=JSON.parse(localStorage.getItem('v292Dfix333Qual')||'[]'); var by={};
      arr.forEach(function(e){ if(e.lowSignal) return; var sc=e.scene||'calm'; var b=by[sc]||(by[sc]={n:0,rollcall:0,monopoly:0,melodrama:0,jainSum:0,streakMax:0,streakSum:0}); b.n++; if(e.rollcall)b.rollcall++; if(e.monopoly)b.monopoly++; if(e.melodrama&&e.melodrama.length)b.melodrama++; b.jainSum+=(e.jain||1); var ms=e.maxStreak||0; b.streakSum+=ms; if(ms>b.streakMax)b.streakMax=ms; });
      Object.keys(by).forEach(function(sc){ var b=by[sc];
        // ★主軸=avgJain(公平度)/streak(可視性)/melodramaRate(頑健). rollcall/monopolyは補助(2値beat分類は過小カウントしうる=DeepResearch)
        b.avgJain=+(b.jainSum/b.n).toFixed(3); b.maxStreak=b.streakMax; b.avgStreak=+(b.streakSum/b.n).toFixed(2);
        b.melodramaRate=+(b.melodrama/b.n).toFixed(2);
        b.aux_rollcallRate=+(b.rollcall/b.n).toFixed(2); b.aux_monopolyRate=+(b.monopoly/b.n).toFixed(2);
        delete b.jainSum; delete b.streakSum; delete b.streakMax; delete b.rollcall; delete b.monopoly; delete b.melodrama; });
      return {total:arr.length, byScene:by};
    }catch(e){ return {err:e.message}; }
  }
  window.__v292Dfix333api={ role1:function(){ return { on: !roleOff(), checked: ROLE1.checked, skipped: ROLE1.skipped }; }, objectOnly:objectOnly, nameHit:nameHit, rel4Aug:rel4Aug, rel4:function(){ return { on: rel4On(), added: REL4.added, last: REL4.last, calls: REL4.calls, noText: REL4.noText, names: REL4.names, notSeen: REL4.notSeen||0 }; }, fgIso:function(){ return { on: fgIsoOn(), sid: fgSid()==='_'?'_':'(id)', hidden: fgHidden(fgSid()) }; }, compileActorStates:compileActorStates, validateAll:validateAll, authorityBlock:authorityBlock, foregroundBlock:foregroundBlock, selectForeground:selectForeground, analyzeEnsemble:analyzeEnsemble, classifyScene:classifyScene, qualStats:qualStats, mode:mode, _pending:function(){return pending;}, cp1Hook:'fg333-r6' };   /* ★bundle43-a r2 (GPT #127-LA §3): 受け口 fgStates333 を持つ版の印（CP1 はこれが無い fix333 と組み合わさると CP1 全体を OFF） */
  try{ console.log(TAG,'loaded (v2/fix333h); mode=',mode()); }catch(e){}
})();
