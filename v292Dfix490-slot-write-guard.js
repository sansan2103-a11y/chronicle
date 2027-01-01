// =====================================================================
// Chronicle TRPG - v292Dfix490: スロット上書き事故の根治(セーブ消失ガード)
// ---------------------------------------------------------------------
// ★経緯(2026-07-19・実データで確定した2事故):
//   ① 2026-07-13 19:53 セーブ管理UIテスト(fix460)中、confirmスタブ下で
//      「現在の状態を保存」が別カード上で発火 → テスト中の離島16Tが
//      デフォルト枠と smr8p8wfr8b(廃墟の物語25T)を上書きし消失。
//   ② 2026-07-16 23:44 おしんの実プレイ中、同ボタンが澪のカードで押され
//      グレイヘイヴン1Tが澪の学園10Tを上書きし消失。
//   共通の構造欠陥(v30コア saveto):
//     - 「activeを一時切替 → S.save() → 戻す」方式のため、押した瞬間に
//       今プレイ中のデータが対象スロットへ流れ込む
//     - 確認文が「何が消えるか」を示さない(全カード名が『新しい物語』で区別不能)
//     - 上書き前のバックアップが無い → 押した時点で即消失
//
// ★修正(2段構え・コア不触・後方互換):
//   [A] saveto差し替え: captureで元ハンドラを止め、
//       - activeカード → 従来どおり S.save()(意味は「今を保存」)
//       - 別カード → activeを切り替えず対象キーへ直接書込。
//         上書き前に (1)消える物語と入る物語を明示する確認
//                    (2)chr6_bk_saveto_<id>_<ts> へ自動控え(2世代)
//   [B] 最後の砦(常設ガード): localStorage.setItem 境界で
//       'chr6' / 'chr6_slot_*' への「確立した物語(3ターン以上)を
//       別物語または大幅縮小データで上書き」する書込を検知したら、
//       書込前に chr6_bk_guard_<key>_<ts> へ自動控え(2世代)。
//       ★ブロックはしない(リセット/JSON取込/強制pull等の正規縮小を壊さない)。
//       書込前の控えは可能な場合だけ追加する。既存の別作品の控えは保持する。
//
// 冪等: window.__v292Dfix490 / OFF: localStorage.v292Dfix490Off='1'
// 検証口: __v292Dfix490.check(oldRaw,newRaw) / .stats() / .lastGuard
// 注意: 確認文に「読込/読み込む」を含めない(fix407の自動承諾に拾われるため)
// =====================================================================
(function(){
  'use strict';
  if (window.__v292Dfix490 && window.__v292Dfix490.__armed) return;
  var TAG = '[v292Dfix490:slot-write-guard]';
  var stats = { guarded: 0, savetoSafe: 0, savetoActive: 0, backups: 0, backupSkipped: 0 };   /* fix576: 控えを諦めた回数 */
  var suppressGuardUntil = 0;   // [A]が自前で控えを取った直後の二重控え抑止(500ms)

  function off(){ try { return localStorage.getItem('v292Dfix490Off') === '1'; } catch(e){ return false; } }
  function lsg(k){ try { return localStorage.getItem(k); } catch(e){ return null; } }

  // ---- 共通: スロットraw文字列の要約(turns数・場所・turn1指紋) ----
  function summarize(raw, requireBody){
    if (typeof raw !== 'string' || !raw) return null;
    try {
      var d = JSON.parse(raw);
      if (!d || typeof d !== 'object' || (requireBody && !Array.isArray(d.turns))) return null;
      var turns = Array.isArray(d.turns) ? d.turns.length : 0;
      var loc = '';
      try { loc = String((d.scene && d.scene.loc) || '').slice(0, 24); } catch(e){}
      var t1 = '';
      try { if (turns > 0) t1 = JSON.stringify(d.turns[0]).slice(0, 400); } catch(e){}
      return { turns: turns, loc: loc, t1: t1 };
    } catch(e){ return null; }
  }

  // ---- [B] 危険判定: 「確立した物語が別物語/大幅縮小で上書きされようとしている」 ----
  //   true = 書込前に自動控えを取るべき(ブロックはしない)
  function check(oldRaw, newRaw){
    if (typeof oldRaw !== 'string' || !oldRaw || oldRaw === newRaw) return false;
    var o = summarize(oldRaw), n = summarize(newRaw);
    if (!o) return true;                          // fix495(C6): 旧値がparse不能=破損でも手作業復元の望みがあるため控えを取る
    if (o.turns < 3) return false;                // 確立した物語(3ターン以上)だけ守る
    if (!n) return true;                          // parse不能なもので潰す=危険
    if (n.turns <= 1) return true;                // ほぼ空で潰す(リセット含む=控えだけ取る)
    if (n.t1 && o.t1 && n.t1 !== o.t1) return true; // 1ターン目が別物=別の物語で潰す
    if (n.turns < o.turns - 5) return true;       // 6ターン以上の巻き戻し
    return false;
  }

  // ---- バックアップ(世代管理つき・Quotaで本体の書込を絶対に妨げない) ----
  function trimBackups(ks, keep){
    try {
      ks.sort(function(a,b){ return Number(a.slice(a.lastIndexOf("_")+1))-Number(b.slice(b.lastIndexOf("_")+1)); });
      while (ks.length > keep){ var old = ks.shift(); try { localStorage.removeItem(old); } catch(e){} }
    } catch(e){}
  }
  // 作れなかった控えの理由はメモリに残す。容量不足時にほかの控えを削除しない。
  var DROPLOG = [], DROPLOG_MAX = 20;
  function dropNote(rec){
    try { rec.at = Date.now(); DROPLOG.push(rec); if (DROPLOG.length > DROPLOG_MAX) DROPLOG.shift(); } catch(e){}
    try { if (rec.result === 'backup-skipped') stats.backupSkipped++; } catch(e){}
  }
  function backup(prefix, ident, raw){
    var group = prefix + ident + '_', keys = [];
    try {
      for (var i = 0; i < localStorage.length; i++){
        var k = localStorage.key(i);
        if (!k || k.indexOf(group) !== 0 || !/^\d{10,16}$/.test(k.slice(group.length))) continue;
        // 既に同じ作品・同じ種類・同じ内容の控えがある。別の上書き前の版もそのまま残す。
        var saved = localStorage.getItem(k);
        if (saved == null) continue;
        if (saved === raw) return 'same';
        keys.push(k);
      }
      var ts = Date.now();
      while (localStorage.getItem(group + ts) != null) ts++;
      localStorage.setItem(group + ts, raw);
      if (localStorage.getItem(group + ts) !== raw) throw new Error();
    } catch(e){
      dropNote({ path:'fix490Quota', result:'backup-skipped', reason:'write-unconfirmed' });
      return false;
    }
    if(prefix==='chr6_bk_guard_')newGuard={ident,key:group+ts}
    trimBackups(keys, 1);
    stats.backups++;
    return true;
  }

  // ---- [B] setItem境界の常設ガード ----
  var newGuard;
  function releaseNew(id){
    try {
      const item=newGuard
      if(item?.ident!==id||off())return
      newGuard=null
      const raw=lsg(item.key),saved=lsg('chr6_slot_'+id)
      if(raw&&saved&&window.__v292Dfix697?.historyCovers?.(id,JSON.parse(raw),JSON.parse(saved),true)&&
          lsg(item.key)===raw)localStorage.removeItem(item.key)
    } catch(_){}
  }
  function wrapSetItem(){
    try {
      var prev = localStorage.setItem;
      if (prev.__f490) return;
      var wrapped = function(k, v){
        try {
          if (!off() && typeof k === 'string' && (k === 'chr6' || k.indexOf('chr6_slot_') === 0)){
            if (Date.now() > suppressGuardUntil){
              var oldRaw = lsg(k);
              if (check(oldRaw, v)){
                var ident = (k === 'chr6') ? 'chr6' : k.slice(10);
                if (backup('chr6_bk_guard_', ident, oldRaw) === true){
                  stats.guarded++;
                  window.__v292Dfix490.lastGuard = { key: k, at: Date.now() };
                  try { console.warn(TAG, '確立した物語への上書きを検知→書込前に自動控え:', k); } catch(e){}
                }
              }
            }
          }
        } catch(e){}
        return prev.apply(localStorage, arguments);   // 本来の書込(先にガード、書込は必ず通す)
      };
      // ★fix419cの教訓: 内側関数のown propsを全継承(他fixのフラグを見えなくしない)
      try { for (var p in prev){ if (Object.prototype.hasOwnProperty.call(prev, p)) { try { wrapped[p] = prev[p]; } catch(e){} } } } catch(e){}
      wrapped.__f490 = true;
      localStorage.setItem = wrapped;
    } catch(e){}
  }

  // ---- [A] saveto(現在の状態を保存)の安全化 ----
  function readMeta(){ try { var m = JSON.parse(lsg('chr6_slots_meta') || '[]'); return Array.isArray(m) ? m : []; } catch(e){ return []; } }
  function writeMetaTouch(id){
    try {
      var meta = readMeta();
      for (var i = 0; i < meta.length; i++){ if (meta[i] && meta[i].id === id){ meta[i].updatedAt = new Date().toISOString(); break; } }
      localStorage.setItem('chr6_slots_meta', JSON.stringify(meta));
    } catch(e){}
  }
  function getActiveId(){ try { return JSON.parse(lsg('chr6_active_slot') || '"default"') || 'default'; } catch(e){ return 'default'; } }
  function slotKeyOf(id){ return (id === 'default' || id === 'chr6') ? 'chr6' : ('chr6_slot_' + id); }
  function reopenManager(){
    try {
      var close = document.querySelector('#v30-overlay [data-act="close"], #v30-close-x');
      if (close) close.click();
      setTimeout(function(){
        var b = document.querySelector('[title^="セーブ管理"]') || document.getElementById('v30-topbar-btn');
        if (b) b.click();
      }, 60);
    } catch(e){}
  }
  function toast(msg, isErr){
    try {
      var t = document.createElement('div');
      t.style.cssText = 'position:fixed;top:20px;left:50%;transform:translateX(-50%);background:' + (isErr ? '#e06060' : '#8b76f0') + ';color:#fff;padding:10px 18px;border-radius:6px;font-size:13px;z-index:10001;box-shadow:0 4px 12px rgba(0,0,0,.4)';
      t.textContent = msg;
      document.body.appendChild(t);
      setTimeout(function(){ if (t.parentNode) t.parentNode.removeChild(t); }, 3200);
    } catch(e){}
  }
  /* ★fix549(2026-07-25): S の取得は index.html の正式API(fix539)を第一経路にする。
     このファイルは localStorage.setItem をラップする(fix543 と同じ層)ので、
     **取得経路だけ**を差し替え、ラッパの構造・順序・__f490 フラグには一切触れていない。
     第二経路は従来の式をそのまま残す。 */
  function getS(){
    try { var a = window.__chronicleGetState ? window.__chronicleGetState('fix490') : null; if (a) return a; } catch(e){}
    try { return window.S || (0,eval)('typeof S!=="undefined"?S:null'); } catch(e){ return null; }
  }
  function buildPayloadRaw(){
    var S = getS();
    if (!S) return null;
    try { return JSON.stringify({ cfg: S.cfg, cast: S.cast, scene: S.scene, turns: S.turns, mode: S.mode }); } catch(e){ return null; }
  }
  function onSavetoClick(e){
    if (off()) return;
    var btn = e.target && e.target.closest ? e.target.closest('[data-act="saveto"]') : null;
    if (!btn) return;
    if (!document.getElementById('v30-overlay')) return;     // セーブ管理が開いている時だけ
    // 元ハンドラ(active一時切替方式)を完全に止め、こちらで安全に実行
    e.stopPropagation();
    try { if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation(); } catch(_){}
    e.preventDefault();

    var id = btn.dataset && btn.dataset.id;
    if (!id) return;
    var activeId = getActiveId();

    // (1) activeカード = 従来どおり「今を保存」
    if (id === activeId){
      stats.savetoActive++;
      try { var Sa = getS(); if (Sa && typeof Sa.save === 'function') Sa.save(); } catch(err){}
      toast('保存しました');
      return;
    }

    // (2) 別カード = activeを切り替えず直接書込(確認+自動控え)
    var raw = buildPayloadRaw();
    if (!raw){ toast('保存できません(ゲーム未初期化)', true); return; }
    var targetKey = slotKeyOf(id);
    var oldRaw = lsg(targetKey);
    var o = summarize(oldRaw, true), n = summarize(raw, true);
    if (!o || !n){ toast('本文を確認できないため、上書きしていません。ホームから開き直してください。', true); return; }
    {
      var msg = '【上書きの確認】\n'
        + 'このスロットの物語: 「' + (o.loc || '?') + '」 ' + o.turns + 'ターン\n'
        + '↓\n'
        + '今プレイ中の物語: 「' + ((n && n.loc) || '?') + '」 ' + ((n && n.turns) || 0) + 'ターン で上書きします。\n\n'
        + '元の物語はこのスロットから消えます(自動控えは2世代まで保持)。実行しますか？';
      if (!window.confirm(msg)) return;
      var ident = (targetKey === 'chr6') ? 'chr6' : targetKey.slice(10);
      var unchanged = function(){
        if (getActiveId() === activeId && buildPayloadRaw() === raw && lsg(targetKey) === oldRaw) return true;
        toast('内容が変わったため、上書きしていません。', true); return false;
      };
      if (!unchanged()) return;
      var copy = backup('chr6_bk_saveto_', ident, oldRaw);
      if (copy === false){ toast('元の控えを作れないため、上書きしていません。', true); return; }
      if (!unchanged()) return;
      suppressGuardUntil = Date.now() + 500;   // [B]の二重控えを抑止
    }
    try {
      localStorage.setItem(targetKey, raw);
      if (lsg(targetKey) !== raw){ toast('書き込みを確認できません。ホームから開き直してください。', true); return; }
      writeMetaTouch(id);
      stats.savetoSafe++;
      // クラウド同期に載せる(fix402はS.save相乗り。activeへの通常保存で全スロット収集pushが走る)
      try { var Sb = getS(); if (Sb && typeof Sb.save === 'function') Sb.save(); } catch(err){}
      toast('このスロットへ保存しました' + (o && o.turns > 0 ? '(元の内容は自動控えあり)' : ''));
      reopenManager();
    } catch(err){
      toast('保存に失敗: ' + (err && err.message), true);
    }
  }

  function install(){
    wrapSetItem();
    document.addEventListener('click', onSavetoClick, true);   // capture: v30コアのbubbleより先
    try { console.log(TAG, 'armed (saveto安全化 + 上書きガード常設)'); } catch(e){}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();
  // setItemガードは即時にも張る(DOM前の書込にも効かせる)
  wrapSetItem();

  window.__v292Dfix490 = {
    __armed: true,
    check: check,
    summarize: summarize,
    stats: function(){ return stats; },
    dropLog: function(){ return DROPLOG.slice(); },
    releaseNew, lastGuard: null,
    isOff: off
  };
})();
