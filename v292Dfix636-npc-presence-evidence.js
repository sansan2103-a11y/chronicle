/* v292Dfix636-npc-presence-evidence.js (2026-07-29)
 * ─ 登録NPCが「会話ログで喋っているのに、モデルには居ないことにされる」のを直す ─
 *
 * ■真因（静的に確定・2026-07-29 の監査）
 *   登場判定が **2経路にあって、証拠の集合が食い違っている**。
 *
 *   (a) モデルへ渡る側 = features.js の fix95（Planner.build ラップ）
 *         「登録NPCは、名前が **プレイヤー入力＋直近8ターンの narrative/playerText** に
 *           出るまで休眠。出たら sticky に appeared=true」
 *         → 参照しているのは `t.playerText` と `t.narrative` **だけ**。
 *   (b) 画面に出る側 = fix145 の findLastTurnForName
 *         fix520 で **`t._convSays`（確定した話者・フルネーム名寄せ済）も証拠に加えた**。
 *
 *   この差が実害になるのが「姓＋名で登録し、本文では下の名前で書かれる」型。
 *   実例（fix573 のコメントに残っている 2026-07-26 の実機）:
 *     登録名「白石澪」／本文は「澪」→ `ctx.indexOf('白石澪')` は永久に外れる。
 *     会話ログの who は fix390/fix514 が「白石澪」へ名寄せするので **証拠はある**のに、
 *     fix95 はそれを見ないので、そのNPCは **登録済みなのにモデルへ渡らない**。
 *   結果＝おしんの症状3「複数キャラが同席すると一部が存在しない扱いになる
 *          （会話に参加しない・描写から消える・後から初登場扱い）」。
 *
 * ■このfixがやること（**証拠を1つ揃えるだけ**。判定ロジックは作らない）
 *   `S.turns[*]._convSays[*].who` が登録NPC名と **完全一致** したら、そのNPCの
 *   `appeared = true`（fix95 が既に持っている sticky フラグ）を立てる。
 *   ・部分一致・短縮名・別名では**絶対に立てない**（おしん指示「類似する別個体を強制統合しない」）
 *   ・向きは常に安全側 = 「居ることにする」だけ。**誰も除外しない**
 *   ・fix95 / features.js は1バイトも触らない
 *   ・`_convSays` も `who` も `say` も DOM も書き換えない
 *
 * ■なぜ `who` の完全一致だけなのか
 *   `who` は「このカードを誰が喋ったか」の**確定値**であり、fix520 が画面側で既に
 *   存在証拠として採用している。同じものを同じ強さで使うので、新しい推測は増えない。
 *
 * 冪等: window.__v292Dfix636
 * OFF : localStorage v292Dfix636Off='1'
 * 読出: window.__v292Dfix636.scan({dryRun:true})  … 何が立つかを見るだけ（書かない）
 *       window.__v292Dfix636.stats() / .selfTest()
 */
(function v292Dfix636(){
  'use strict';
  if (window.__v292Dfix636 && window.__v292Dfix636.__armed) return;
  var TAG = '[v292Dfix636:npc-presence]';

  function lsg(k){ try { return localStorage.getItem(k); } catch(e){ return null; } }
  function off(){ return lsg('v292Dfix636Off') === '1'; }

  function note539(reason, err){
    try { if (window.__chronicleState && typeof window.__chronicleState.note === 'function')
            window.__chronicleState.note('fix636', reason, err); } catch(e){}
  }
  function getState(){
    var g = null;
    try { g = window.__chronicleGetState; } catch(e){}
    if (typeof g === 'function'){
      try { var a = g('fix636'); if (a) return a; } catch(e){ note539('getter-threw', e); }
    } else { note539('getter-missing'); }
    try { if (window.S){ note539('rescued-by-window'); return window.S; } } catch(e){}
    try { var u = (0,eval)('typeof S!=="undefined"?S:null');
          if (u){ note539('rescued-by-eval'); return u; }
          note539('legacy-eval-null'); }
    catch(e){ note539('legacy-eval-threw', e); }
    return null;
  }

  var stats = { runs: 0, promoted: 0, lastNames: [], saves: 0 };

  function norm(x){ return String(x == null ? '' : x).trim(); }

  /* 会話ログの確定話者を集める（読み取りのみ） */
  function convWhoSet(turns){
    var set = Object.create(null);
    if (!turns || !turns.length) return set;
    for (var i = 0; i < turns.length; i++){
      var cs = turns[i] && turns[i]._convSays;
      if (!cs || !cs.length) continue;
      for (var j = 0; j < cs.length; j++){
        var w = norm(cs[j] && cs[j].who);
        if (!w) continue;
        var t=turns[i], sid=cs[j]._sid;
        if (sid && Array.isArray(t._sflCorrections)) {
          var rows=t._sflCorrections.filter(r=>r && r.sid===sid);
          if (rows.length>1) continue;
          var r=rows[0];
          if (r && (r.idAmbiguous || !r.eff || norm(r.to)!==w ||
              (r.toId && window.__v292DfixSFL1?.castIdOf(w)!==r.toId))) continue;
        }
        set[w] = true;
      }
    }
    return set;
  }

  function _f732New(t){
    try { return !!window.__v292Dfix732Scope?.isNew(t); }
    catch(e){ return false; }
  }

  // 表示・明示的な確認・本文確定で、登録名と確定した話者の突き合わせを共通化。
  function targets(cast, turns){
    const who=convWhoSet(turns), found=new Map();
    for(const n of cast.npcs){
      const k=norm(n?.name);
      if (k && who[k] && k!==norm(cast.hero?.name)) found.set(k,found.has(k)?null:n);
    }
    return [...found.values()].filter(n=>n && n.appeared!==true);
  }
  // 保存と同じ回の根拠だけを反映。確定できない場合は未設定／falseの差も戻す。
  const slots=new Set();
  function stage(st,t,index){
    if(!Array.isArray(st?.turns) || st.turns[index]!==t || !_f732New(t))return;
    slots.add(index);
    if(off() || !Array.isArray(st?.cast?.npcs)) return;
    const saved=targets(st.cast,[t]).map(n=>[n,Object.hasOwn(n,'appeared'),n.appeared]);
    if(!saved.length) return;
    for(const [n] of saved)n.appeared=true;
    return ()=>{for(const [n,own,v] of saved)if(n.appeared===true){
      if(own)n.appeared=v;else delete n.appeared;
    }};
  }

  function inspect(fresh,opts={},subset){
    const res={ok:false,candidates:[],promoted:[],reason:''};
    if(fresh)res.newTurns=0;else res.dryRun=!!opts.dryRun;
    if(off()&&!opts.force){res.reason='off';return res;}
    const st=getState();
    if(!Array.isArray(st?.cast?.npcs)){res.reason='no-cast';return res;}
    let turns=Array.isArray(st.turns)?st.turns:[];
    if(fresh){turns=subset || turns.filter(_f732New);res.newTurns=turns.length;}
    if(!turns.length){res.reason=fresh?'no-session-new-turns':'no-turns';return res;}
    res.ok=true;
    const list=targets(st.cast,turns);
    res.candidates=list.map(n=>norm(n.name));
    if(opts.dryRun || !list.length)return res;
    for(const n of list)n.appeared=true;
    res.promoted=res.candidates.slice();
    stats.promoted+=list.length;
    stats.lastNames=res.promoted.slice(0,10);
    try{if(st.save){st.saveC?st.saveC('fix636.presenceEvidence'):st.save();stats.saves++;}}catch(_){}
    return res;
  }
  function scan(opts){return inspect(false,opts||{});}
  function scanNewTurns(){return inspect(true);}

  function tick(){
    if (off()) return;
    const st=getState();
    if(!slots.size || !st?.cast?.npcs?.some(n=>n?.name && n.appeared!==true))return;
    const rows=[];
    // 自動処理は確定を試みた位置だけ再点検。取込・取消・別稿は毎回オブジェクト照合。
    for(const k of slots){
      const t=st.turns?.[k];
      if(_f732New(t))rows.push(t);else slots.delete(k);
    }
    stats.runs++;
    try { stats.lastNewTurnScan = inspect(true,{},rows); }
    catch(e){ try { console.warn(TAG, 'scan err:', e && e.message); } catch(_){} }
  }

  /* ---- 取り付け: 毎ターンの render 後（他fixと同じ hook）＋起動時に1回 ---- */
  function arm(){
    var U = null;
    try { U = window.UI || (0,eval)('typeof UI!=="undefined"?UI:null'); } catch(e){ U = null; }
    if (!U || !Array.isArray(U._renderHooks)) return false;
    if (U.__v292Dfix636Hook) return true;
    U._renderHooks.push(function fix636Hook(){ tick(); });
    U.__v292Dfix636Hook = true;
    try { console.log(TAG, 'armed (render hook)'); } catch(e){}
    return true;
  }
  if (!arm()){
    var tries = 0;
    var iv = setInterval(function(){ tries++; if (arm() || tries > 120) clearInterval(iv); }, 250);
  }
  try { setTimeout(tick, 1500); } catch(e){}

  function selfTest(){
    var st = getState();
    return {
      off: off(),
      stateReachable: !!st,
      npcs: (st && st.cast && Array.isArray(st.cast.npcs)) ? st.cast.npcs.length : -1,
      dormant: (st && st.cast && Array.isArray(st.cast.npcs))
        ? st.cast.npcs.filter(function(n){ return n && n.name && n.appeared !== true; })
                      .map(function(n){ return n.name; }) : [],
      wouldPromote: scan({ dryRun: true, force: true }).candidates,
      stats: JSON.parse(JSON.stringify(stats))
    };
  }

  window.__v292Dfix636 = {
    __armed: true,
    stage, scan: scan, scanNewTurns: scanNewTurns, tick: tick, convWhoSet: convWhoSet, getState: getState,
    isSessionNew: _f732New,
    stats: function(){ return JSON.parse(JSON.stringify(stats)); },
    selfTest: selfTest, isOff: off
  };
})();
