/* ★RETRYKEEP1（2026-11-30・既定 ON・全端末。kill: localStorage v292DfixRETRYKEEP1Off='1'。retrykeep1b までは既定 OFF＝v292DfixRETRYKEEP1On='1'）
   実測（台帳 2678・2680）: 「生成し直す」は先に前のターンを消して保存してから新しい本文を作りに行く。作る途中で止まる出口が 16 系統あり、
   どれを通っても前のターンは戻らない（実機 R7 で 1 回、前の本文が消えて何も出なかった）。
   ここでは、消したターンを「新しいターンが確定するまで」メモリに持ち、生成が止まったまま動いていないときに
   「前の文章を戻す」ボタンつきの知らせを出す。戻すのは利用者が押したときだけ（自動では戻さない・自動で送り直さない）。
   戻す処理そのもの（同じ turn を push・分岐・人物の状態・保存）は index.html の G.retryRestore が Class D の中で行う。ここは見張りと表示だけ。
   ・持つのはメモリだけ（保存しない・通信しない・物語の中身を別の鍵に残さない）。ページを閉じたら守れない（既知の限界。GPT #127-YR）。
   ・新しいターンが確定した／ターンが減った／別のターンになった／別の物語になった → 何も出さずに手放す。
   ・生成中・事前確認中・保存の止めの間は出さない（送信ボタンが無効・通信中・LAT1 の表示中・fix912 の事前確認／取り込み待ち・fix892 の止め）。 */
(function(){
  'use strict';
  var G = window, VER = 'retrykeep1-20261130-c', NOTE_ID = 'v292DfixRETRYKEEP1-note';
  function ls(k){ try { return G.localStorage.getItem(k); } catch(e){ return null; } }
  /* ★既定 ON（2026-11-30・20261130-retrykeep1on・全端末。kill: v292DfixRETRYKEEP1Off='1'）: 実機 G3・G3b（PC）を経て、Owner「両方よい」（11-30 15:54）・GPT #127-YS GO。
     既知の限界: 生成し直しの最中にページを閉じた・落ちた場合は守れない（次の段階）。iPhone は実プレイで確認。 */
  function on(){ return ls('v292DfixRETRYKEEP1Off') !== '1'; }
  var st = { armed: 0, shown: 0, restored: 0, refused: 0, disarmed: {}, last: null }, cur = null, timer = null;
  function sid(){ try { var F = G.__v292Dfix697, x = F && typeof F.status === 'function' ? F.status() : null; return (x && x.storyId) || null; } catch(e){ return null; } }
  /* noLat=true: LAT1 の「押した直後」の印を見ない。retry() から呼ばれる pending() 用（実機 G3: 2 回目の「生成し直す」の押下そのものが LAT1 の印を立てるので、
     それを「途中」と読んで何もしなかった。LAT1 の表示中の二度押しは LAT1 自身が吸収して retry() まで来ないので、retry() の中で見える LAT1 の印は今の押下のもの）。 */
  function busy(noLat){
    try { var b = G.document.getElementById('sendBtn'); if (b && b.disabled) return 'send'; } catch(e){}
    try { if (cur && cur.inFlight()) return 'flight'; } catch(e){}
    if (!noLat) { try { var L = G.__v292DfixLAT1; if (L && L.status().pending) return 'lat1'; } catch(e){} }
    try { var F = G.__v292Dfix912; if (F) { var s = F.status(); if (s.preflightBusy) return 'preflight'; if (s.pending) return 'pending'; } } catch(e){}
    try { var H = G.__v292Dfix892; if (H && H.holdKind()) return 'hold'; } catch(e){}
    return '';
  }
  function changed(){
    try { var len = cur.getLen(); if (len > cur.len) return 'new-turn'; if (len < cur.len) return 'shorter';
          if (cur.len && cur.getPrev() !== cur.prev) return 'other-turn'; if (sid() !== cur.sid) return 'other-story'; return ''; }
    catch(e){ return 'error'; }
  }
  function removeNote(){ try { var n = G.document.getElementById(NOTE_ID); if (n && n.parentNode) n.parentNode.removeChild(n); } catch(e){} }
  function say(msg, isErr){ try { if (typeof G.showToast === 'function') G.showToast(msg, !!isErr); } catch(e){} }
  function disarm(why){
    if (!cur) return; st.disarmed[why] = (st.disarmed[why] || 0) + 1; st.last = { at: Date.now(), disarm: why };
    cur = null; removeNote(); if (timer) { G.clearInterval(timer); timer = null; }
  }
  function showNote(){
    try {
      var d = G.document.createElement('div'); d.id = NOTE_ID; d.setAttribute('role', 'alert');
      d.style.cssText = 'position:fixed;left:50%;bottom:200px;transform:translateX(-50%);z-index:2147483647;max-width:90vw;display:flex;gap:10px;align-items:center;flex-wrap:wrap;'
        + 'padding:10px 14px;border-radius:10px;font-size:13px;line-height:1.5;font-family:system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.5);background:#2b3a4a;color:#e3efff;border:1px solid #4a6078;';
      var s = G.document.createElement('span'); s.textContent = '生成し直しは完了していません。前の文章を戻せます。'; d.appendChild(s);
      var b = G.document.createElement('button'); b.type = 'button'; b.textContent = '前の文章を戻す';
      b.style.cssText = 'background:#4a78b0;color:#fff;border:0;border-radius:8px;padding:6px 12px;cursor:pointer;flex:none;font-size:13px';
      b.onclick = doRestore; d.appendChild(b);
      var x = G.document.createElement('button'); x.type = 'button'; x.textContent = '✕'; x.setAttribute('aria-label', '閉じる（前の文章は戻しません）');
      x.style.cssText = 'background:none;border:0;cursor:pointer;flex:none;font-size:14px;color:inherit;opacity:.75';
      x.onclick = function(){ disarm('dismissed'); }; d.appendChild(x);
      (G.document.body || G.document.documentElement).appendChild(d);
      st.shown++;
    } catch(e){}
  }
  function tick(){
    if (!cur) return;
    var c = changed(); if (c) { disarm(c); return; }
    if (cur.running) return;
    if (busy()) { cur.quiet = 0; removeNote(); return; }
    cur.quiet++;
    if (cur.quiet >= 2 && Date.now() - cur.t0 >= 3000 && !G.document.getElementById(NOTE_ID)) showNote();
  }
  function doRestore(){
    if (!cur || cur.running) return;
    var c = changed(); if (c) { disarm(c); return; }
    if (busy()) { st.refused++; say('いまは戻せません。少し待ってから、もう一度押してください。', true); return; }
    var mine = cur; mine.running = true;
    var fail = function(){ mine.running = false; st.refused++; say('いまは戻せませんでした。少し待ってから、もう一度押してください。', true); };
    try {
      Promise.resolve(mine.restore()).then(function(r){
        mine.running = false;
        if (r && r.ok) { st.restored++;
          try { var ip = G.document.getElementById('inp'); if (ip && mine.playerText && ip.value === mine.playerText) ip.value = ''; } catch(e2){}   /* 戻したターンの入力が入力欄に残ったままだと、そのまま送って二重になる（実機 G3）。同じ文のときだけ空にする */
          if (cur === mine) disarm('restored'); say('前の文章を戻しました。', false); }
        else if (r && r.why === 'changed') { if (cur === mine) disarm('changed-at-restore'); }
        else fail();
      }, fail);
    } catch(e){ fail(); }
  }
  /* index.html の retry() が、巻き戻しの直後に呼ぶ。o = { len, prev, playerText, inputType, getLen, getPrev, inFlight, restore } */
  function arm(o){
    try {
      if (!on() || !o || typeof o.restore !== 'function' || typeof o.getLen !== 'function' || typeof o.getPrev !== 'function' || typeof o.inFlight !== 'function') return false;
      if (cur) disarm('rearm');
      cur = { len: o.len, prev: o.prev, playerText: String(o.playerText || ''), inputType: o.inputType, getLen: o.getLen, getPrev: o.getPrev, inFlight: o.inFlight, restore: o.restore,
              sid: sid(), t0: Date.now(), quiet: 0, running: false };
      st.armed++; st.last = { at: cur.t0, arm: o.len };
      timer = G.setInterval(tick, 1000);
      return true;
    } catch(e){ return false; }
  }
  /* 前の「生成し直す」がまだ確定していないか。retry() が、もう 1 つ前のターンまで消さないために読む。
     → null（持っていない／状況が変わった）｜{ busy:true }（生成・確認の途中）｜{ playerText, inputType }（止まっている＝同じ入力でもう一度送ればよい） */
  function pending(){
    if (!cur || !on()) return null;
    var c = changed(); if (c) { disarm(c); return null; }
    if (cur.running || busy(true)) return { busy: true };
    cur.quiet = 0; cur.t0 = Date.now(); removeNote();   /* 送り直しが始まる: 知らせは一度下げる（また止まれば出る） */
    return { playerText: cur.playerText, inputType: cur.inputType };
  }
  G.__v292DfixRETRYKEEP1 = { VER: VER, on: on, arm: arm, pending: pending, _tick: tick, _restore: doRestore,
    status: function(){ return { on: on(), armed: !!cur, note: !!G.document.getElementById(NOTE_ID), busy: cur ? busy() : '', stats: JSON.parse(JSON.stringify(st)) }; } };
})();
