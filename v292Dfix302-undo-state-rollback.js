// =====================================================================
// Chronicle TRPG - v292Dfix302: 取消/やり直し時のキャラ状態巻き戻し
//   問題(おしん実証): 取消(G.undo)はS.turns.pop()でターンは消すが、fix77のキャラ状態
//     (体/心/本能・window.__v292Dfix77Store)は巻き戻らない。取り消した展開の状態
//     (例:右腕で少女を貫いている)が残って毎ターンsys注入され、モデルが続けてしまう。
//   修正: ターン数ごとにfix77ストアのスナップショットを保持(ポーリング)。
//     G.undo/G.retryの直前に、巻き戻る先のターン数のスナップに状態を復元する。
//     これで「ターンも状態も」一緒に戻る。fix77/本体は不触・キルスイッチ付き。
//   注: スナップはメモリ保持(リロードで消える)。1セッション内の取消→続行を想定。
//   fix302b: wrap()の var G が巻き上げで素のグローバルGを隠す不具合を修正(実機でwindow.G未定義のため顕在化)。
//   OFF: localStorage v292Dfix302Off='1'
// =====================================================================
(function(){
  'use strict';
  if(window.__v292Dfix302) return; window.__v292Dfix302=true;
  function getS(){ try{ return window.S||(typeof S!=='undefined'?S:null); }catch(e){ return null; } }
  function getStore(){ return window.__v292Dfix77Store; }
  function clone(o){ try{ return JSON.parse(JSON.stringify(o||{})); }catch(e){ return null; } }
  function off(){ try{ return localStorage.getItem('v292Dfix302Off')==='1'; }catch(e){ return false; } }
  function curLen(){ var s=getS(); return (s&&Array.isArray(s.turns))?s.turns.length:-1; }

  var snaps={}; // turnCount -> fix77ストアのスナップショット(その時点の状態)

  /* ★★fix926 (N11 A2_POST_COMMIT_SNAPSHOT / GPT裁定827・候補・未出荷):
     根因 SNAPSHOT_POISONED_BEFORE_PUSH = 下の 1.2s ポーリングが captureState(parse) と S.turns.push の間に着地し、
     snaps[L] を「turn L+1 の状態」で上書きしていた。→ ポーリングは authority から外す（fix926 ON では何もしない）。
     snaps[L] は TURN_COMMIT transaction の内側、push+save 直後に同期で撮る（= turn L の committed state）。
     base は chr:engine-booted で snaps[len] が無いときだけ撮る。
     RELOAD 後の取消 = UNDO_AFTER_RELOAD_NO_SNAPSHOT は KNOWN_RESIDUAL（A2 では直らない）。
     OFF: localStorage v292Dfix926Off='1' → 旧 fix302（ポーリング）挙動へ完全復帰。 */
  function off926(){ try{ return localStorage.getItem('v292Dfix926Off')==='1'; }catch(e){ return false; } }
  function h32(str){ var h=5381; str=String(str); for(var i=0;i<str.length;i++){ h=((h<<5)+h+str.charCodeAt(i))|0; } return (h>>>0).toString(16); }
  function turnId(t){ try{ return t ? h32(String(t.playerText||'')+'\u0001'+String(t.narrative||'').slice(0,400)) : null; }catch(e){ return null; } }
  var meta={};   // turnCount -> {kind:'commit'|'base'|'seed', hash, tid, t}
  var refs={};   // turnCount -> その時点で最後だった turn object（同一性で照合する。narrative の後処理に影響されない）
  var f926={ commits:0, bases:0, sameLenOverwriteOk:0, sameLenWithoutRollback:0, postCommitDrift:0, log:[], viol:[] };
  var rolledBackSinceCommit=false;
  function pushLog(a,x){ a.push(x); if(a.length>80) a.shift(); }
  function prune(L){ Object.keys(snaps).forEach(function(k){ if(L-(+k)>25 || (+k)>L){ delete snaps[k]; delete meta[k]; delete refs[k]; delete own[k]; } }); }
  /* ★SNAP1（2026-11-26・既定 ON・kill v292DfixSNAP1Off）: 「開き直した後の取り消し・やり直しで、キャラの状態が戻らない」（fix926 の KNOWN_RESIDUAL = UNDO_AFTER_RELOAD_NO_SNAPSHOT）。
     実測（2026-11-26 試験_CMD）: ページを読み直した後のやり直し・取り消しで、捨てた回の状態（からだ・こころ・本能）が次の送信にそのまま入った。
     Owner の実プレイ（iPhone・ホームに戻って開き直す）でも、取り違えた展開の状態が残り続けて、生成し直しても同じ方向へ引っ張られる原因になり得る。
     やること: 確定した snapshot（直近 3 つの長さ分）を、そのタブの sessionStorage に物語ごとに控える。読み直した後、戻り先の長さの snapshot がメモリに無いときだけ、
     控えから戻す。戻すのは「その長さの最後のターン」の目印（入力＋本文の頭のハッシュ）が今の物語と一致するときだけ（別の物語・別の分岐の控えは使わない）。
     書くのは sessionStorage の 1 鍵（'v292DfixSNAP1_'＋物語の鍵）だけ。localStorage・サーバー・S には書かない。中身は fix77 がもう端末に持っている状態の写し。 */
  function snap1On(){ try{ return localStorage.getItem('v292DfixSNAP1Off')!=='1'; }catch(e){ return false; } }   /* 2026-11-26 既定 ON（#127-YF 条件付き GO・実機 試験_SNAP1: 読み直し後のやり直し・取り消し・連続のやり直しで 1 つ前の状態に戻る）。kill v292DfixSNAP1Off='1'。Vault で隠した物語は対象外のまま */
  /* ★SNAP1 r2（GPT #127-YF の条件）: 鍵はアカウント（__chronicleSessionId のハッシュ）と物語の両方で分ける／照合は直近 3 ターンの目印の連なり＋長さ／
     Vault で隠した物語（VAULTGATE2.hidden が false と答えない物語）は控えを書かない・読まない（メモリだけ＝今までどおり）／ほかのアカウントの控えは起動時に消す。 */
  function snap1Acct(){ try{ var f=window.__chronicleSessionId, v=(typeof f==='function')?String(f()||''):''; return v ? h32(v) : ''; }catch(e){ return ''; } }
  function snap1Sid(){ try{ var m=/[?&]story=([A-Za-z0-9_-]+)/.exec(String(location.search||'')); return m ? m[1] : ''; }catch(e){ return ''; } }
  function snap1Hidden(){ try{ var id=snap1Sid(); if(!id) return true; var V=window.__v292DfixVAULTGATE2; if(V && typeof V.hidden==='function') return V.hidden(id)!==false; return false; }catch(e){ return true; } }
  function snap1Key(){ try{ var sk=window.__chronicleDocumentStoryKey, ac=snap1Acct(); if(!sk || !ac || snap1Hidden()) return ''; return 'v292DfixSNAP1_'+ac+'_'+String(sk); }catch(e){ return ''; } }
  function snap1Chain(L){ try{ var s0=getS(); if(!s0 || !Array.isArray(s0.turns) || s0.turns.length<L) return null; var a=[String(L)]; for(var i=L-1;i>=0 && i>=L-3;i--) a.push(String(turnId(s0.turns[i]))); return h32(a.join('|')); }catch(e){ return null; } }
  function snap1Sweep(){ try{ if(!snap1On()) return; var ac=snap1Acct(); if(!ac) return; var pre='v292DfixSNAP1_', mine=pre+ac+'_', del=[]; for(var i=0;i<sessionStorage.length;i++){ var k=sessionStorage.key(i); if(k && k.indexOf(pre)===0 && k.indexOf(mine)!==0) del.push(k); } del.forEach(function(k){ try{ sessionStorage.removeItem(k); snap1.swept=(snap1.swept||0)+1; }catch(e2){} }); }catch(e){} }
  var snap1={ saved:0, loaded:0, miss:0, tidMismatch:0, tooBig:0, err:0 };
  /* ★SNAP1FOLLOW1（2026-12-22・GPT #COWORK-3197 J4・#COWORK-3203 T2・既定 ON・kill v292DfixSNAP1FOLLOW1Off='1' → 前の動き）:
     実測: 過去のターンの本文の頭（400 字まで）や入力を直してからページを読み直すと、控えの目印（その長さの最後のターンの 入力＋本文の頭）が
     直す前のままなので、読み直した後の取り消し・やり直しで控えが使われず、取り消したターンの状態（けが・居場所など）が残った。
     直し: 控えを撮った（または照合して読み込んだ）ときの直近 3 ターンの turn オブジェクトと、そのときの持ち主（アカウント＋物語）を覚えておき（own）、
     同じ持ち主のまま、今の履歴の同じ位置に **同じオブジェクトのまま** あるときだけ（＝同じ履歴の上で中身だけが直された）、控えの目印を今の中身に合わせて書き直す。
     見るのは目印 2 つ（最後のターン tid・直近 3 ターンの連なり cid）の両方（#COWORK-3221 J2: 4 ターン目だけを直すと、6 ターン時点の控えは連なりだけが変わる）。どちらも変わっていなければ何も書かない。
     入力を照合から外すことはしない。別のオブジェクト（生成し直し・別の版の読み込み・別の履歴）には追従しない＝目印は前に書いた値のままにし、今までどおり使われない。
     持ち主が違う・確かめられない・隠した物語（snap1Key が空）では何も書かない（J3）。
     追従するのは、ページを離れる・隠れるとき（pagehide / visibilitychange）と、入力の編集（INPEDIT1）が保存できたとき。状態の控えの中身（snaps）は変えない。 */
  function follow1On(){ try{ return localStorage.getItem('v292DfixSNAP1FOLLOW1Off')!=='1'; }catch(e){ return false; } }
  var own={};    // turnCount -> { a:[その長さの最後のターン, 1 つ前, 2 つ前] の turn object（目印の連なり snap1Chain と同じ範囲）, k:持ち主 }
  /* 持ち主 = このタブのセッションのアカウント ＋ 端末の「今の人」の印（別のタブで人が変わると先に変わる） ＋ 物語。確かめられなければ ''（追従しない） */
  function snap1Owner(){ try{ var ac=snap1Acct(), sk=window.__chronicleDocumentStoryKey, m=JSON.parse(localStorage.getItem('v292Dfix837_sess')||'null'); return (ac && sk) ? ac+'|'+(m&&m.sid==='cookie'?String(m.acct||''):'')+'|'+String(sk) : ''; }catch(e){ return ''; } }
  function ownOf(L){ try{ var s0=getS(), a=[]; if(!s0 || !Array.isArray(s0.turns) || s0.turns.length<L) return null; for(var i=L-1;i>=0 && i>=L-3;i--) a.push(s0.turns[i]); if(meta[L]) meta[L].cid=snap1Chain(L); return { a:a, k:snap1Owner() }; }catch(e){ return null; } }
  function ownMine(L){ return !!(own[L] && own[L].k && own[L].k===snap1Owner()); }
  function ownSame(L){ try{ var a=own[L]&&own[L].a, s0=getS(), n=0; if(!a || !ownMine(L) || !s0 || !Array.isArray(s0.turns) || s0.turns.length<L) return false; for(var i=L-1;i>=0 && i>=L-3;i--){ if(!a[n] || a[n]!==s0.turns[i]) return false; n++; } return n===a.length; }catch(e){ return false; } }
  function snap1Follow(why){
    try{
      if(!follow1On() || !snap1On() || off() || off926() || !snap1Key()) return 0;
      var s0=getS(), L=curLen(), n=0; if(!s0 || L<0 || s0.inFlight) return 0;
      [L, L-1, L-2].forEach(function(x){ if(x>0 && snaps[x] && meta[x] && ownSame(x)){ var t=turnId(s0.turns[x-1]), c=snap1Chain(x); if(c && (meta[x].tid!==t || meta[x].cid!==c)){ meta[x].tid=t; meta[x].cid=c; n++; } } });
      if(n){ snap1.followed=(snap1.followed||0)+n; snap1Save(true); }
      return n;
    }catch(e){ snap1.err++; return 0; }
  }
  try{ window.addEventListener('pagehide', function(){ snap1Follow('pagehide'); }); document.addEventListener('visibilitychange', function(){ try{ if(document.visibilityState==='hidden') snap1Follow('hidden'); }catch(e){} }); }catch(e){}
  /* fol（追従からの書き込み）: 同じ持ち主の控えだけを、前に決めた目印のまま書く（追従しなかった控えの連なりを、今の別の履歴に合わせて付け直さない）。確定のとき（fol なし）は前のまま */
  function snap1Save(fol){
    try{
      if(!snap1On() || off() || off926()) return; var k=snap1Key(); if(!k) return;
      var L=curLen(); if(L<0) return; var o={ v:1, at:Date.now(), snaps:{} };
      [L, L-1, L-2].forEach(function(x){ if(x>=0 && snaps[x] && meta[x] && (!fol || ownMine(x))){ if(!fol) meta[x].cid=snap1Chain(x); o.snaps[x]={ s:snaps[x], tid:meta[x].tid||null, h:meta[x].hash||null, cid:meta[x].cid }; } });
      var js=JSON.stringify(o); if(js.length>300000){ snap1.tooBig++; return; }
      sessionStorage.setItem(k, js); snap1.saved++;
    }catch(e){ snap1.err++; }
  }
  function snap1Load(L){
    try{
      if(!snap1On() || off() || off926() || snaps[L]) return false; var k=snap1Key(); if(!k) return false;
      var raw=sessionStorage.getItem(k); if(!raw){ snap1.miss++; return false; }
      var o=JSON.parse(raw), e=o && o.snaps && o.snaps[L]; if(!e || !e.s){ snap1.miss++; return false; }
      var s0=getS(); if(!s0 || !Array.isArray(s0.turns) || s0.turns.length<L){ snap1.miss++; return false; }
      var cur=L>0 ? turnId(s0.turns[L-1]) : null;
      if((e.tid||null)!==cur || !e.cid || e.cid!==snap1Chain(L)){ snap1.tidMismatch++; return false; }   /* r2: 最後のターンの目印＋直近 3 ターンの連なりの両方が一致するときだけ */
      snaps[L]=e.s; meta[L]={ kind:'persist', hash:e.h||null, tid:e.tid||null, t:Date.now() }; delete refs[L]; own[L]=ownOf(L); snap1.loaded++;   /* ★SNAP1FOLLOW1: いま目印が合った＝この履歴の控え */
      return true;
    }catch(e2){ snap1.err++; return false; }
  }
  function commitSnap(){
    var s=getS(), st=getStore();
    if(!s || !Array.isArray(s.turns) || !st) return;
    var L=s.turns.length, c=clone(st); if(!c) return;
    var h=h32(JSON.stringify(c)), tid=turnId(s.turns[L-1]), prev=meta[L];
    if(prev && prev.kind==='commit'){
      if(rolledBackSinceCommit) f926.sameLenOverwriteOk++;
      else { f926.sameLenWithoutRollback++; pushLog(f926.viol,{ kind:'SAME_LEN_OVERWRITE_WITHOUT_ROLLBACK', len:L, prevHash:prev.hash, hash:h, prevTid:prev.tid, tid:tid }); }
    }
    snaps[L]=c; meta[L]={ kind:'commit', hash:h, tid:tid, t:Date.now() }; refs[L]=L>0?s.turns[L-1]:null; own[L]=ownOf(L);
    prune(L);
    rolledBackSinceCommit=false; f926.commits++;
    snap1Save();
    pushLog(f926.log,{ ev:'commit', len:L, idx:L, hash:h, tid:tid });
  }
  function baseSnap(why){
    if(off() || off926()) return;
    var L=curLen(), st=getStore();
    if(L<0 || !st || snaps[L]) return;
    var c=clone(st); if(!c) return;
    var s0=getS();
    snaps[L]=c; meta[L]={ kind:'base', hash:h32(JSON.stringify(c)), tid:(s0&&L>0)?turnId(s0.turns[L-1]):null, t:Date.now() }; refs[L]=(s0&&L>0)?s0.turns[L-1]:null; own[L]=ownOf(L); f926.bases++;
    pushLog(f926.log,{ ev:'base', why:why, len:L, idx:L, hash:meta[L].hash });
    try{ snap1Sweep(); if(L>0) snap1Load(L-1); snap1Save(); }catch(eS1){}
  }
  /* ★fix926 rev C: 起動済みで読み込まれた document（chr:engine-booted を聞き逃した）でも base を撮る。
     rev B 実測（CA1: 2 台目 device の fresh document）で engine-booted の listener 登録前に boot が完了し、base 0 件だった。 */
  function booted926(){ try{ var b=window.__chrEngineBoot; return (typeof b!=='function') || b.__ran===true; }catch(e){ return true; } }
  try{ window.addEventListener('chr:engine-booted', function(){ setTimeout(function(){ try{ baseSnap('engine-booted'); }catch(e){} }, 0); }); }catch(e){}

  // ポーリング: 現ターン数をキーにfix77スナップを最新化(直近25ターン分だけ保持)  ★fix926 ON では authority ではない（何もしない）
  try{ setInterval(function(){
    if(off()) return;
    if(!off926()) return;
    var L=curLen(), st=getStore();
    if(L>=0 && st){ var c=clone(st); if(c){ snaps[L]=c; Object.keys(snaps).forEach(function(k){ if(L-(+k)>25) delete snaps[k]; }); } }
  }, 1200); }catch(e){}

  /* ★★fix748(Phase C / C16 = Class D): この復元は
     「reload をまたぐと取り消したはずの状態が復活する」= 失うと再構成できない mutation なので Class D。
     ・意味的所有者は G.undo / G.retryRollback（＝ユーザーの取消・やり直し操作）であり、
       そこが GWS Class D admission を取る。
     ・ここは **同期のまま**。admission の外から呼ばれたら 1 バイトも書かず hold を返す
       （silent success 禁止 = メモリ側 store も書き換えない）。 */
  function dadm(){ try{ return window.__v292DfixDAdm || null; }catch(e){ return null; } }
  function admissionHold(){
    var A = dadm();
    if (!A || typeof A.syncGuard !== 'function') return null;   /* fix748 が無い環境は従来どおり */
    return A.syncGuard('fix302.restoreTo');
  }
  function restoreTo(L){
    var st=getStore(); if(st && !snaps[L]) snap1Load(L);   /* ★SNAP1: 読み直した後は控えから */
    var snap=snaps[L];
    if(!st || !snap) return false;
    /* ★fix926 rev B: 復元は snapshot の **複製** を store へ入れる。
       rev A 実測(U77_BRANCH FAIL): 旧実装は snap の entry object をそのまま store へ入れるため、
       次ターンの fix77 captureState（store[who] を in-place 更新）が snaps[L] 自体を書き換えていた
       = SNAPSHOT_ALIASING_AFTER_RESTORE。旧ポーリングは毎回上書きしていたので顕在化しなかった。
       fix926Off なら旧挙動（参照のまま）。 */
    if(!off926()){
      /* ★fix926 rev C: snapshot は「長さ L の時点で最後だった turn」と結び付ける。復元先 L の現 turn と一致しなければ
         復元しない（別物語の in-memory 読込 / 別 branch の残骸を戻さない。rev B 実測 CA2 で別物語の snapshot を復元した）。 */
      try{
        var m926=meta[L], s926=getS();
        if(m926 && s926 && Array.isArray(s926.turns) && L>0 && (L in refs) && refs[L]!==s926.turns[L-1]){
          f926.tidMismatch=(f926.tidMismatch||0)+1; pushLog(f926.viol,{ kind:'RESTORE_TID_MISMATCH', len:L, snapTid:m926.tid, curTid:turnId(s926.turns[L-1]) });
          delete snaps[L]; delete meta[L]; delete refs[L]; delete own[L];   /* 古い snapshot は捨てる（直後の post-rollback seed が現 turn で埋め直す） */
          return false;
        }
      }catch(_t926){}
      snap=clone(snap); if(!snap) return false;
    }
    /* ★fix748: lock の外なら **メモリも localStorage も触らない**。
       メモリだけ巻き戻して persist しないと、次の persist で巻き戻し後の状態が
       別 transaction として書かれてしまうため、両方まとめて止める。 */
    var _h748 = admissionHold();
    if (_h748 && _h748.hold){
      try{ console.warn('[v292Dfix302]', 'class D admission 外からの復元要求のため何もしない'); }catch(e){}
      return _h748;
    }
    try{
      // __v292Dfix77Storeの参照を保ったまま中身を差し替え(buildStatesBlockが読む実体)
      replaceState(st,snap)
      try{ localStorage.setItem('v292Dfix77States', JSON.stringify(st)); }catch(e){} // fix246がスロット接尾辞へ
      try{ console.log('[v292Dfix302] fix77 state rolled back to '+L+' turns'); }catch(e){}
      return true;
    }catch(e){ return false; }
  }

  function replaceState(st,next){
    for(const k of Object.keys(st))delete st[k]
    Object.assign(st,next)
  }
  let replacing=null
  function settledAt(st,len){
    const at=window.__v292DfixSTATEQ1?.confirmedAt
    return Object.keys(st).every(k=>{
      const v=st[k]
      return at&&v&&(v.karada||v.kokoro)&&Object.keys(v).every(f=>{
        if(f==='turn'||f==='_at2')return true
        const field=f==='karada'?'ka':f==='kokoro'?'ko':''
        return field&&at(k,field,v[f],v.turn,len)!=null
      })
    })
  }

  // Reopening can lose the short-lived rollback snapshot. A cloud correction
  // is scoped to the current grant and this single retry, never saved locally.
  function prepareRetry(s){
    const rows=s.turns,n=rows.length,L=n-1,owner=snap1Owner(),st=getStore()
    if(!owner||!st||L<0||off()||off926())return
    const last=rows[L],hidden=snap1Hidden()
    let take
    return {
      previewRetry(){return take?.()},
      async verify(gate,b,patch){
        try{
          if(patch===undefined&&settledAt(st,L))patch=[]
          if(!Array.isArray(patch))return
          const [id,,,,hash]=b,current=gate.projectionV2(id),canon=gate.canonicalString
          if(!await gate.validSnapshot(id,{record:current,serverHash:hash})||current.turnCount!==n)return
          const previous=clone(current.sidecar.states77),actor=window.__v292DfixMEM2.actorMap(current.body)
          const seen=new Set()
          for(const item of patch){
            if(!Array.isArray(item))return
            const [name,key,value]=item
            if(typeof name!=='string'||!name||name==='__proto__'||seen.has(name))return
            seen.add(name)
            if(item.length<=2&&(!key||actor(name)===key)&&Object.hasOwn(previous,name))delete previous[name]
            else if(item.length===3&&key&&actor(name)===key&&value&&typeof value==='object'&&!Array.isArray(value))previous[name]=value
            else return
          }
          take=()=>{
            if(document.hidden||owner!==snap1Owner()||s!==getS()||s.turns!==rows||rows.length!==n||rows[L]!==last||
              getStore()!==st||snap1Sid()!==id||hidden!==snap1Hidden()||JSON.stringify(gate.turnBase())!==JSON.stringify(b)||
              canon(rows)!==canon(current.body.turns)||canon(st)!==canon(current.sidecar.states77??{}))return
            const live=window.__v292DfixMEM2.actorMap(s)
            if(patch.some(([name,key])=>key&&live(name)!==key))return
            return previewRetry(s,previous)
          }
        }catch{}
      }
    }
  }
  function previewRetry(s,previous){
    const rows=s.turns,n=rows.length,last=rows[n-1],prev=rows[n-2],st=getStore(),before=clone(st)
    if(replacing||window.__chrUndoGuard?.blocked()||!last||!st||!before||off()||off926()||s!==getS()||s.inFlight||admissionHold()?.hold)return
    const key=window.__chronicleDocumentStoryKey,owner=snap1Owner()
    if(!key||key!==window.__chr6WriteKey()||!owner)return
    replaceState(st,previous)
    rows.pop()
    replacing={rows,n,changed:JSON.stringify(before)!==JSON.stringify(st)}
    return {last,finish(){
      replacing=null
      if(s.turns!==rows||rows.length!==n-1||rows[n-2]!==prev||key!==window.__chronicleDocumentStoryKey||owner!==snap1Owner()||getStore()!==st)return
      rows.push(last)
      replaceState(st,before)
    }}
  }
  function wrap(){
    // 注意: var G にすると巻き上げで typeof G が未定義のローカルを指す→素のグローバルGを取れない(fix302b)
    var g=window.G||(typeof G!=='undefined'?G:null);
    if(!g) return false;
    if(g.__v292Dfix302) return true;
    /* ★fix748: wrap 先を 'retry' から 'retryRollback' へ移した。
       'retry' は network(submit) を含む async 入口になったため、そこを wrap すると
       復元が Class D admission の外側になってしまう。巻き戻しだけを持つ retryRollback を wrap する。
       retryRollback が無い旧構成では従来どおり 'retry' を wrap する（互換）。 */
    var _targets748 = ['undo', (typeof g.retryRollback === 'function') ? 'retryRollback' : 'retry'];
    _targets748.forEach(function(fn){
      if(typeof g[fn]!=='function') return;
      var orig=g[fn].bind(g);
      g[fn]=function(){
        if(window.__chrUndoGuard?.blocked()) return;
        try{ if(window.__v292DfixSC1) window.__v292DfixSC1.beforeRollback(fn); }catch(_sc1b){}   /* ★v292DfixSC1: 取消前の sidecar 保存値（本文の保存失敗時に戻す） */
        // popされる前に「巻き戻り先=現ターン数-1」の状態へ先に復元(retryの再生成にも効く)
        /* ★fix748: 復元が hold されたら **上位操作も成功させない**（pop も save もしない）。 */
        try{
          if(!off()){
            var s=getS();
            if(s && !s.inFlight && Array.isArray(s.turns) && s.turns.length>0){
              /* ★fix926: 取消直前に「committed snapshot 以降に fix77 が変わっていないか」を記録（assertion のみ・挙動不変） */
              if(!off926()){
                try{
                  var _L926=s.turns.length, _m926=meta[_L926], _st926=getStore();
                  var _h926=_st926 ? h32(JSON.stringify(_st926)) : null;
                  if(_m926 && _m926.kind==='commit' && _h926!==_m926.hash){ f926.postCommitDrift++; pushLog(f926.viol,{ kind:'POST_COMMIT_DRIFT', len:_L926, snapHash:_m926.hash, storeHash:_h926 }); }
                  pushLog(f926.log,{ ev:fn, len:_L926, target:_L926-1, haveTarget:!!snaps[_L926-1], targetHash:meta[_L926-1] ? meta[_L926-1].hash : null, storeHash:_h926 });
                  rolledBackSinceCommit=true;
                }catch(_e926){}
              }
              var _r748 = restoreTo(s.turns.length-1);
              if (_r748 && _r748.hold === true) return _r748;
            }
          }
        }catch(e){}
        var _ret926=orig.apply(this,arguments);
        /* ★v292DfixSC1: pop 直後・下の seed より前に、本文の長さ/目印に合わない sidecar を退避（admission の内側・同期）。SC1 未 load / OFF なら素通り。 */
        try{ if(window.__v292DfixSC1 && !(_ret926 && _ret926.hold===true)) window.__v292DfixSC1.afterRollback(fn); }catch(_sc1){}
        /* ★fix926 rev C: rollback（pop）直後、現在長の snapshot が無ければ今の store で 1 回だけ seed する（既存 key は上書きしない）。
           rev B 実測（CA1_REOPEN）: 復元できなかった取消の後、旧 polling は snaps[len] を埋めていたが A2 では空のままで、
           次の「turn → 取消」で取り消した turn の state が残った（OFF より悪化）。論理境界での seed に置き換える。 */
        try{
          if(!off() && !off926()){
            var s2=getS();
            if(s2 && !s2.inFlight && Array.isArray(s2.turns)){
              var L2=s2.turns.length, st2=getStore();
              if(L2>=0 && st2 && !snaps[L2]){ var c2=clone(st2); if(c2){ snaps[L2]=c2; meta[L2]={ kind:'seed', hash:h32(JSON.stringify(c2)), tid:L2>0?turnId(s2.turns[L2-1]):null, t:Date.now() }; refs[L2]=L2>0?s2.turns[L2-1]:null; own[L2]=ownOf(L2); f926.seeds=(f926.seeds||0)+1; pushLog(f926.log,{ ev:'seed-after-'+fn, len:L2, hash:meta[L2].hash }); } }
            }
          }
        }catch(_s926){}
        return _ret926;
      };
    });
    /* ★fix926: TURN_COMMIT の transaction 内側（push + save の直後・同期）で committed snapshot を撮る。
       fn が走らなかった（admission hold）/ true を返さなかったターンは撮らない。fix926Off / fix302Off なら素通し。 */
    if(typeof g._dadmRun==='function' && !g._dadmRun.__f926){
      var origRun=g._dadmRun;
      var run926=function(label, fn){
        if(label==='TURN_COMMIT' && typeof fn==='function' && !off() && !off926()){
          var inner=fn;
          fn=function(){ var r=inner.apply(this, arguments); try{ if(r===true && window.__v292DfixSC1) window.__v292DfixSC1.onCommitted(); }catch(_sc1){} /* ★v292DfixSC1: snapshot に目印を含める */ try{ if(r===true) commitSnap(); }catch(e){} return r; };
        }
        return origRun.call(this, label, fn);
      };
      run926.__f926=true; g._dadmRun=run926;
    }
    g.__v292Dfix302=true;
    try{ setTimeout(function(){ try{ if(booted926()) baseSnap('wired-after-boot'); }catch(e){} }, 0); }catch(e){}
    try{ console.log('[v292Dfix302] undo/retry state-rollback wired'); }catch(e){}
    return true;
  }
  (function w(){ w._n=(w._n||0)+1; if(wrap()) return; if(w._n>120) return; setTimeout(w,500); })();

  function redoReady(){ return !off() && !off926() && !admissionHold()?.hold; }
  function redoCommit(turn){
    var s=getS(), L=curLen();
    if (!redoReady() || !s || L<1 || s.turns[L-1]!==turn) return false;
    commitSnap();
    return refs[L]===turn && JSON.stringify(snaps[L])===JSON.stringify(getStore());
  }
  window.__v292Dfix302api={ prepareRetry,get drafting(){return !!replacing&&replacing.rows.length<replacing.n},get rewind77(){return this.drafting&&replacing.changed},redoReady:redoReady, redoCommit:redoCommit, snaps:snaps, restoreTo:restoreTo, curLen:curLen, snap1Follow:snap1Follow, snap1:function(){ var o={ on:snap1On(), follow:follow1On(), key:!!snap1Key(), acct:!!snap1Acct(), hidden:snap1Hidden() }; for(var k in snap1) o[k]=snap1[k]; return o; },
    /* ★fix926 assertion 面（read-only 診断） */
    f926:{ meta:meta, stats:f926, off:off926,
      verify:function(){ var L=curLen(), st=getStore(), m=meta[L]; var h=st ? h32(JSON.stringify(st)) : null; return { len:L, storeHash:h, snapHash:m ? m.hash : null, kind:m ? m.kind : null, eq:!!m && m.hash===h }; } } };
})();
