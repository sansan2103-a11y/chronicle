// FLW3. The opening turn uses STORY. Restore the next input mode before
// the existing save, not after cloud comparison has started. No extra write.
(function(){
  'use strict';
  if (typeof window === 'undefined' || window.__v292DfixFLW3) return;
  function off(){ try { return localStorage.getItem('v292DfixFLW3Off') === '1'; } catch(e){ return false; } }
  const st = { ver: '20270102-start1', installed: true, starts: 0, restored: 0, bootFixed: 0 };
  const OPEN_RE = /^物語の幕開け。/;
  let taps = 0;
  document.addEventListener('click', e => { if(e.target.closest?.('.mdbtn')) taps++; }, true);

  function capture(s){
    if(off())return;
    st.starts++;
    return { prev:s.mode, n:s.turns.length, taps };
  }
  function stage(g,s,turn,opening){
    const {prev,n} = opening;
    if(off() || taps!==opening.taps || s.mode!=='STORY' || (prev!=='DO' && prev!=='SAY') ||
       s.turns.length!==n+1 || s.turns[n]!==turn || turn.inputType!=='STORY' || !OPEN_RE.test(turn.playerText))return;
    g.setMode(prev);
    st.restored++;
    // A failed save may return the opening prompt to the composer.
    return () => { if(taps===opening.taps && s.mode===prev)g.setMode('STORY'); };
  }
  function getG(){ return typeof G==='undefined' ? null : G; }
  function getS(){ return window.__chronicleGetState?.('flw3'); }
  function bootFix(){
    // A synced story already saved its next mode. Only legacy saves need this default.
    if(window.__v292Dfix697?.checkChanges===true)return;
    try {
      if (off()) { st.bootSkip = 'KILL'; return; }
      var G0 = getG(), S0 = getS();
      if (!G0 || !S0 || !Array.isArray(S0.turns)) { st.bootSkip = 'NOT_READY'; return; }
      if (S0.turns.length !== 1) { st.bootSkip = 'TURNS_' + S0.turns.length; return; }
      if (S0.mode !== 'STORY') { st.bootSkip = 'MODE_' + String(S0.mode); return; }
      var t0 = S0.turns[0] || {};
      if (t0.inputType !== 'STORY' || !OPEN_RE.test(String(t0.playerText || ''))) { st.bootSkip = 'NOT_OPENING'; return; }
      if (typeof G0.setMode !== 'function') { st.bootSkip = 'NO_SETMODE'; return; }
      G0.setMode('DO');                                               /* 表示と入力の種類だけ（保存しない） */
      st.bootFixed++; st.bootSkip = null; st.last = { what: 'bootFixed', t: Date.now() };
    } catch(e){ st.bootSkip = 'ERROR'; }
  }

  window.__v292DfixFLW3 = { capture, stage, status:()=>({...st,off:off()}), off };
  if(window.__chrEngineBoot?.__ran) setTimeout(bootFix,0);
  else window.addEventListener('chr:engine-booted',()=>setTimeout(bootFix,0),{once:true});
})();
