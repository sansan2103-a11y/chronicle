/*
 * v292DfixBKLESS1-release.js — 端末だけの世代の写し（__gen_）を「サーバーが同じ版を持っていると証明できたときだけ」減らす
 *   （BKLESS1・GPT #127-ZO「release on proof」・2026-12-03・作業用の枝・既定 OFF）
 *
 * 目的: fix228（v292Dfix228-slot-generations.js）の世代 __gen_chr6_slot_<id> = [{t, turns, data: 本体の生 JSON}, …]（新しい順・最大 3）が
 *   iPhone の保存領域を埋める。Worker v46.61-hist3 は Owner のアカウントの保存（putcanonical / putstory）が通ったとき、同じ取引で
 *   履歴の表へ写した「保存する前の版」を histSaved = { rev, hash, kinds:[…] } で返す。サーバーが同じ中身を持っていると分かった世代だけを外す。
 *
 * 仕組み（2 段）:
 *   1. 印を付ける（fix228 から呼ばれる observe / proofFor）: 物語画面の fix228 は 2 秒ごとに本体を見る。値が変わっていない回に、
 *      同期の印 v292Dfix402_f781g_<id> が CLEAN・送信中でない・storyId 一致・lastConfirmed.fingerprint（64 桁）があり、
 *      端末の今の内容の V2 hash（__v292Dfix697.contentHashV2）＝ fingerprint のときだけ、{ 生の値, hash } を覚える（メモリだけ）。
 *      計算の前後で生の値と印が変わったら覚えない。(生の値, 印) が同じなら計算し直さない。確かめが 1 つでも外れたら覚えていた分を捨てる。
 *      fix228 が世代を足すとき、足す値＝覚えた生の値のときだけ h（その hash）を世代に添える。それ以外は今までどおり h なし。
 *      （GEN1 と同じ前提: 端末の contentHashV2 の領域＝サーバーの content_hash〔schema 2〕）
 *   2. 外す（fix697 の保存の答えから呼ばれる onSaved）: histSaved の hash と同じ h を持つ世代だけを、同じ鍵の配列から抜いて書き戻す
 *      （鍵は消さない・fix228 と同じ localStorage.setItem）。h の無い古い世代・fix490 の控え・ARCHIVE1・GEN1 には触らない。
 *      外さない: kinds が空・hash が 64 桁でない・id の形が違う（/^s[0-9a-z]{8,10}$/ でない・旧 id）・Vault／パスコード（GEN1 と同じ判定・
 *      分からない → 外さない）・本体 chr6_slot_<id> が無い／読めない／どれかの世代よりターン数が少ない（＝唯一のローカル復旧元）・
 *      世代の形が読めない・別の物語の指紋の世代がある。
 *
 * 誰に効くか: kill v292DfixBKLESS1Off が '1' でなく、（試験の鍵 v292DfixBKLESS1On='1' または BK_OWNER_GO）、かつサーバーが答えた
 *   entitlement が 'owner'（RESTORE1 の who() と同じ読み方・__v292Dfix893.serverMe()）。BK_OWNER_GO は false で出荷（既定は何もしない）。
 *   効かないときは observe も onSaved も最初の判定だけで戻る（hash の計算をしない・何も読まない）。
 * 口: window.__v292DfixBKLESS1 = { onSaved, status, who, observe, proofFor }。status() は数と理由コードだけ（id・題名・本文・hash は出さない）。
 *
 * 絶対にしないこと: 新しい鍵を書かない（記録はメモリだけ）・鍵を消さない・__gen_ 以外の鍵を書かない・サーバーへ何も送らない
 *   （fetch を持たない）・fix228 の世代の中身（t / turns / data）を変えない・fix228 を止めない・h の無い世代を外さない。
 */
(function (root) {
  'use strict';
  if (!root || root.__v292DfixBKLESS1) return;
  var VERSION = 'BKLESS1-r2', ON = 'v292DfixBKLESS1On', OFF = 'v292DfixBKLESS1Off';
  var BK_OWNER_GO = true;    /* 12-03 GPT #127-ZP P1 条件付き GO（P2 を r2 で解決・外す直前に h＝histSaved.hash で一致を確認・RESTORE1 の iPhone 実機済み）→ Owner のアカウントで PC・iPhone 共通に ON（kill v292DfixBKLESS1Off） */
  var ID_RE = /^s[0-9a-z]{8,10}$/, LEGACY = { a: 1, b: 1, c: 1, 'default': 1, chr6: 1 }, HEX64 = /^[0-9a-f]{64}$/;
  var GEN_PRE = '__gen_chr6_slot_', SLOT_PRE = 'chr6_slot_', MK_PRE = 'v292Dfix402_f781g_';
  var st = { observe: 0, hashRuns: 0, proofs: 0, noProof: {}, tagged: 0, untagged: 0, saved: 0, released: 0, releasedChars: 0, skipped: {}, kept: {}, err: 0 };
  function bump(o, k) { k = String(k || 'x').slice(0, 40); o[k] = (o[k] || 0) + 1; }
  function g(k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } }
  function J(s, d) { try { return JSON.parse(s); } catch (e) { return d; } }
  function isArr(a) { return Object.prototype.toString.call(a) === '[object Array]'; }
  function killed() { return g(OFF) === '1'; }

  function me() { try { var A = root.__v292Dfix893; return (A && typeof A.serverMe === 'function') ? A.serverMe() : null; } catch (e) { return null; } }
  /* 効くか: { on, why }（RESTORE1 の who() と同じ形・Owner 以外は鍵があっても OFF＝サーバーは Owner の版しか残さない） */
  function who() {
    if (killed()) return { on: false, why: 'kill' };
    var m = me(); if (!m || m.accountId == null || String(m.accountId) === '' || m.status !== 'active') return { on: false, why: 'no-account' };
    if (m.entitlement !== 'owner') return { on: false, why: 'not-owner' };
    if (g(ON) === '1') return { on: true, why: 'key' };
    if (BK_OWNER_GO === true) return { on: true, why: 'owner' };
    return { on: false, why: 'not-enabled' };
  }
  function idOk(id) { return typeof id === 'string' && LEGACY[id] !== 1 && ID_RE.test(id); }

  /* Vault／パスコード（GEN1 の vaultWhy と同じ判定・分からない → 理由を返す＝何もしない）。null = 隠していないと分かった */
  function vaultWhy(id) {
    try { var U = root.__v292DfixVAULTUNI1; if (U && U.on()) { var uv = U.del(id); if (uv === 'vault') return 'vault'; if (uv === 'hold') return 'vault-v2-pending'; } } catch (eU) { return 'vault-check-threw'; }
    var vh = g('chr6_vault_hidden');
    if (vh != null) { var v = J(vh, null); if (!v || typeof v !== 'object' || isArr(v)) return 'vault-cache-unreadable'; if (v.hidden !== undefined && !isArr(v.hidden)) return 'vault-cache-unreadable'; if (isArr(v.hidden) && v.hidden.map(String).indexOf(id) >= 0) return 'vault'; }
    try { var F = root.__v292Dfix889; if (!F || typeof F.isHidden !== 'function' || typeof F.hiddenIds !== 'function') return 'vault-unavailable';
      if (F.isHidden(id)) return 'vault'; var hs = F.hiddenIds(); if (!isArr(hs)) return 'vault-state-unknown'; if (hs.map(String).indexOf(id) >= 0) return 'vault'; } catch (e) { return 'vault-check-threw'; }
    if (g('chr6_storysess_' + id) != null) return 'passcode';
    try { if (root.sessionStorage && root.sessionStorage.getItem('chr6_storysess_' + id) != null) return 'passcode'; } catch (e2) { return 'vault-check-threw'; }
    return null;
  }
  /* 同期の印が「この内容はサーバーと同じ」と言っているか。{ fp } か { why } */
  function markerProof(id, mkS) {
    if (mkS == null) return { why: 'no-marker' };
    var mo = J(mkS, null); if (!mo || typeof mo !== 'object') return { why: 'marker-unreadable' };
    if (String(mo.state || '') !== 'CLEAN') return { why: 'unsynced' };
    if (mo.inFlightSave) return { why: 'in-flight' };
    if (mo.storyId == null || String(mo.storyId) !== id) return { why: 'marker-id-mismatch' };
    var lc = mo.lastConfirmed; if (!lc || typeof lc.serverRev !== 'number' || !isFinite(lc.serverRev) || typeof lc.fingerprint !== 'string' || !HEX64.test(lc.fingerprint)) return { why: 'ack-unconfirmed' };
    return { fp: lc.fingerprint };
  }

  /* ---- 1. 印を付ける（fix228 の tick から・値が変わっていない回だけ） ---- */
  var lastTry = null;     /* { k, raw, mk } いちばん最近確かめ始めた組 */
  var proof = null;       /* { k, raw, mk, h } 確かめられた組（メモリだけ） */
  function observe(k, raw) {
    try {
      if (!who().on) { lastTry = null; proof = null; return; }
      if (typeof k !== 'string' || k.indexOf(SLOT_PRE) !== 0 || typeof raw !== 'string') return;
      var id = k.slice(SLOT_PRE.length); if (!idOk(id)) return;
      var mkS = g(MK_PRE + id);
      if (lastTry && lastTry.k === k && lastTry.raw === raw && lastTry.mk === mkS) return;   /* 同じ組は計算し直さない */
      st.observe++;
      lastTry = { k: k, raw: raw, mk: mkS };
      if (!(proof && proof.k === k && proof.raw === raw && proof.mk === mkS)) proof = null;  /* 最後に見た組で確かめられたものだけ残す */
      var vw = vaultWhy(id); if (vw) { bump(st.noProof, vw); return; }
      var mp = markerProof(id, mkS); if (mp.why) { bump(st.noProof, mp.why); return; }
      var F = root.__v292Dfix697; if (!F || typeof F.contentHashV2 !== 'function') { bump(st.noProof, 'hash-port-unavailable'); return; }
      var mine = lastTry; st.hashRuns++;
      F.contentHashV2(id, function (h) {
        try {
          if (lastTry !== mine) { bump(st.noProof, 'superseded'); return; }
          /* 計算の前後で本体と印が変わっていない（同期で読み直す） */
          if (g(k) !== raw || g(MK_PRE + id) !== mkS) { lastTry = null; bump(st.noProof, 'changed-during-hash'); return; }
          if (typeof h !== 'string' || !HEX64.test(h)) { bump(st.noProof, 'hash-unavailable'); return; }
          if (h !== mp.fp) { bump(st.noProof, 'fingerprint-mismatch'); return; }
          if (!who().on) return;
          proof = { k: k, raw: raw, mk: mkS, h: h }; st.proofs++;
        } catch (e) { st.err++; }
      });
    } catch (e) { st.err++; }
  }
  /* fix228 が世代を足すとき: 足す値が確かめた組の生の値と同じときだけ hash を返す。それ以外は null（h なし＝今までどおり） */
  function proofFor(k, raw) {
    try {
      if (!who().on) return null;
      if (proof && proof.k === k && proof.raw === raw && HEX64.test(proof.h)) { st.tagged++; return proof.h; }
      st.untagged++; return null;
    } catch (e) { st.err++; return null; }
  }

  /* ---- 2. 外す（fix697 の保存の答え histSaved から） ---- */
  function fpOf(d) { try { if (!d || typeof d !== 'object') return null; var c = [d.slotId, d.storyId, d._slot, d.cfg && d.cfg.slotId, d.cfg && d.cfg.storyId, d.scene && d.scene.slotId, d.scene && d.scene.storyId];
    for (var i = 0; i < c.length; i++) if (typeof c[i] === 'string' && c[i]) return c[i]; return null; } catch (e) { return null; } }
  function turnsN(d) { return (d && typeof d === 'object' && isArr(d.turns)) ? d.turns.length : -1; }
  function skip(why) { bump(st.skipped, why); return { ok: false, why: why }; }
  var REC_TOP = { cfg: 1, cast: 1, scene: 1, turns: 1, mode: 1 };
  var CFG_ALLOW = { authorNote: 1, bannedPhrases: 1, creepyMode: 1, dialogueLevel: 1, dramaLevel: 1, engineMode: 1, genrePresets: 1, outLen: 1, reactionLevel: 1, toneKey: 1, artPreset: 1 };   /* fix743 HY_CFG_ALLOW と同じ 11 本 */
  /* 記録に入らないが本文に関わらない設定の鍵（STORE1b EXTRA1 の EX1_NAMES と同じ 13 個・GPT #127-VL で「本文に関わらない設定」と認めた分類）:
     秘密の鍵（key・naiKey・orKey・pollKey＝クラウドへ送らない）・端末の設定（provider・model・orModel・artStyle・aiAvatar・debug・showInner・simpleMode）・
     _spiceT（fix192 の間隔の数え）。今の本体に今の値があり、古い値は物語の復旧に要らない → 比べない。それ以外の未知の鍵は今の本体と同じ値のときだけ外す */
  var NONSTORY = { provider: 1, model: 1, orModel: 1, artStyle: 1, aiAvatar: 1, debug: 1, showInner: 1, simpleMode: 1, _spiceT: 1, key: 1, naiKey: 1, orKey: 1, pollKey: 1 };
  function nonRecordCfg(c) {   /* 記録に入らず、本文に関わらない設定でもない cfg の鍵と値（並びを固定した文字列）。cfg が無い → '' */
    if (!c || typeof c !== 'object' || isArr(c)) return '';
    var ks = Object.keys(c).filter(function (k) { return !CFG_ALLOW[k] && !NONSTORY[k]; }).sort(), o = {};
    for (var i = 0; i < ks.length; i++) o[ks[i]] = c[ks[i]];
    try { return JSON.stringify(o); } catch (e) { return null; }
  }
  function lossWhy(d, curCfg) {   /* null = 外しても記録の外の情報は失われない */
    if (!d || typeof d !== 'object' || isArr(d)) return 'loss-unreadable';
    for (var k in d) if (Object.prototype.hasOwnProperty.call(d, k) && !REC_TOP[k]) return 'loss-extra-top';
    if (curCfg == null) return null;   /* 本体が無い・読めない → 後の bodyWhy の判定で必ず何もしない（理由はそちらで数える） */
    var gc = nonRecordCfg(d.cfg); if (gc == null) return 'loss-unreadable';
    if (gc !== curCfg) return 'loss-cfg-differs';
    return null;
  }
  function onSaved(id, hs) {
    try {
      st.saved++;
      var w = who(); if (!w.on) return skip('off:' + w.why);
      id = (id == null) ? '' : String(id); if (!idOk(id)) return skip('id-shape');
      if (!hs || typeof hs !== 'object' || typeof hs.hash !== 'string' || !HEX64.test(hs.hash)) return skip('no-hash');
      if (!isArr(hs.kinds) || !hs.kinds.length) return skip('no-kinds');
      var vw = vaultWhy(id); if (vw) return skip(vw);
      var key = GEN_PRE + id, raw = g(key); if (raw == null) return skip('no-gens');
      var gens = J(raw, null); if (!isArr(gens)) return skip('gens-unreadable');
      /* ★r2（GPT #127-ZP P2）: hash は schema2 の記録の hash。記録に入らない項目（cfg の許可外の鍵＝秘密の鍵・端末の表示設定）の
         古い値が、外す世代にしか無いなら外さない＝今の本体と同じ値のときだけ外す。最上位の項目が 5 つ（cfg・cast・scene・turns・mode）の外にあるときも外さない */
      var curD = J(g(SLOT_PRE + id), null), curCfg = (curD && typeof curD === 'object') ? nonRecordCfg(curD.cfg) : null;
      var keep = [], drop = 0, maxT = -1;
      for (var i = 0; i < gens.length; i++) {
        var x = gens[i]; if (!x || typeof x !== 'object' || typeof x.data !== 'string') return skip('gen-shape-unknown');
        var d = J(x.data, null); if (d && typeof d === 'object') { var f = fpOf(d); if (f && f !== id && f !== SLOT_PRE + id) return skip('owner-foreign-gen'); }
        var n = turnsN(d); if (n > maxT) maxT = n;
        if (x.h === hs.hash) { var lw = lossWhy(d, curCfg); if (lw) { keep.push(x); bump(st.kept, lw); } else drop++; } else keep.push(x);
      }
      if (!drop) return skip('no-match');
      /* 唯一のローカル復旧元を守る（GEN1 の bodyWhy と同じ）: 本体が無い・読めない・どれかの世代より短い → 何もしない */
      var body = g(SLOT_PRE + id); if (body == null) return skip('body-missing');
      var bn = turnsN(J(body, null)); if (bn < 0) return skip('body-unreadable');
      if (bn < maxT) return skip('body-behind-gen');
      var nv = JSON.stringify(keep);
      if (g(key) !== raw) return skip('changed');
      try { root.localStorage.setItem(key, nv); } catch (eW) { return skip('write-failed'); }   /* fix228 と同じ書き方（同じ鍵・配列の更新） */
      if (g(key) !== nv) return skip('readback-mismatch');
      st.released += drop; st.releasedChars += raw.length - nv.length;
      return { ok: true, released: drop, freed: raw.length - nv.length };
    } catch (e) { st.err++; return skip('threw'); }
  }

  root.__v292DfixBKLESS1 = { VER: VERSION, onSaved: onSaved, who: who, observe: observe, proofFor: proofFor,
    status: function () { var o = JSON.parse(JSON.stringify(st)); o.ver = VERSION; o.who = who(); o.hasProof = !!proof; return o; } };
})(typeof window !== 'undefined' ? window : globalThis);
