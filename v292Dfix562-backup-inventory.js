/* v292Dfix562-backup-inventory.js (2026-07-26) — 控えとサイドストアの「読み取り専用」棚卸し
 *
 * ■なぜ必要か(実測)
 *   localStorage 3.9MB のうち **控え(chr6_bk_*)が 2054KB = 52%** を占めている。
 *   一方で、物語を復元するのに必要なデータは本体セーブ(chr6_slot_*)だけではない。
 *   状態・準登録カルテ・ロスター・長期記憶・別名台帳・画像manifest などは
 *   **スロットIDを含む別キー(サイドストア)**に入っており、控えにも入っていない。
 *   そのためクラウド復元やスロット複製でこれらが運ばれず、状態0件の物語ができていた(実測2件)。
 *
 * ■このfixがやること = 「見るだけ」
 *   ・スロットごとの**論理スナップショット**(本体＋サイドストア)を定義して可視化する
 *   ・控えを棚卸しし、復元可能性・完全性・重複・孤児を判定する
 *   ・GCの**dryRun**(削除候補・解放量・保護理由)を出す
 *
 * ■このfixが絶対にやらないこと
 *   ・localStorage への書き込み(自分の診断キーも書かない)
 *   ・控えの削除。**復元試験を通す前に、容量だけを理由に自動削除しない**(GPT裁定)
 *   dryRun は「消したらこうなる」を返すだけで、1バイトも消さない。
 *
 * ■削除順(GPT裁定・dryRunはこの順で候補を並べる)
 *   ①存在しないスロットの孤児控え ②壊れていて復元不能な控え ③同一hashの重複控え
 *   ④同一スロットの保護対象ではない古い完全控え ⑤古い部分控え ⑥保護されていない大容量控え
 *   最後まで削除しないもの: **現在存在する各スロットの、最新かつ復元可能な完全スナップショット1件**
 *   「控えの家族(fix469/guard/cloudsync…)ごとに1件」ではなく、**スロットごとに1組**を守る。
 *
 * OFF   = localStorage['v292Dfix562Off'] = '1'
 * 読出  = window.__v292Dfix562.report() / .inventory() / .snapshotOf(slot) / .dryRun({targetKB:1024})
 */
(function v292Dfix562(){
  if (window.__v292Dfix562) return;
  var TAG = '[v292Dfix562]';

  function lsg(k){ try { return localStorage.getItem(k); } catch(e){ return null; } }
  function off(){ return lsg('v292Dfix562Off') === '1'; }
  /* ★PERF1（2026-11-26・既定 OFF: localStorage v292DfixPERF1On='1'・kill v292DfixPERF1Off='1'）: 鍵 1 個を分類するたびに Object.keys(localStorage) を取り直していた
     （HOME の容量の計算で 鍵の数 × 鍵の数。Local の CPU の記録で約 1 秒・鍵 1,400 個）。同じ 1 回の同期処理の中で、鍵の数が変わっていなければ前の一覧を使う。
     その同期処理が終われば捨てる（microtask）。返すのは毎回写し（呼び手が並べ替えても影響しない）。 */
  /* ★PERF1 r2（GPT #127-XX: 「鍵の数が同じでも中身が同じとは限らない＝1 個消して 1 個足せば数は変わらない」）:
     鍵の数と microtask で使い回す方式はやめた。使い回すのは batch(fn) の中だけ。batch は「読むだけ」と確かめた繰り返し（fix660 の usage の走査）だけが使う。
     batch の外では毎回取り直す（今までどおり）。既定 OFF: localStorage v292DfixPERF1bOn='1'・kill v292DfixPERF1bOff='1'／v292DfixPERF1Off='1'。 */
  var KC = { depth: 0, list: null, live: null, hit: 0, liveHit: 0, runs: 0 };
  function batchOn(){ return lsg('v292DfixPERF1Off') !== '1' && lsg('v292DfixPERF1bOff') !== '1'; }   /* 20261126-perf1con: 実機で usage 3.13 秒 → 16.7 ms・数字は置いた鍵 1 個ぶん（+17 字）以外すべて同じ → 既定 ON */
  function batch(fn){
    if (!batchOn()) return fn();
    KC.depth++; if (KC.depth === 1) { KC.list = null; KC.live = null; KC.runs++; }
    try { return fn(); } finally { KC.depth--; if (KC.depth <= 0) { KC.depth = 0; KC.list = null; KC.live = null; } }
  }
  function keys(){
    try {
      if (KC.depth > 0) { if (!KC.list) KC.list = Object.keys(localStorage); else KC.hit++; return KC.list.slice(); }
      return Object.keys(localStorage);
    } catch(e){ return []; }
  }
  function bytes(k){ var v = lsg(k); return v == null ? 0 : v.length; }
  /* ★KEY1 (GPT #127-SG Q10): キーの持ち主を完全一致で決める共通判定（v292DfixKEY1-story-key.js）。
     居ない・kill（v292DfixKEY1Off='1'）なら null ＝ 下の各所は今日の部分一致の式をそのまま使う。 */
  function key1(){ try { var K = window.__v292DfixKEY1; return (K && typeof K.enabled === 'function' && K.enabled()) ? K : null; } catch(e){ return null; } }
  var KEY1_LEGACY = { 'a':1, 'b':1, 'c':1, 'default':1, 'chr6':1 };

  /* ---- 指紋 ----------------------------------------------------------- */
  /* 内容が同一の控えを見つけるためだけに使う。暗号用途ではない(FNV-1a 32bit)。
     長さも併記するので、実用上の衝突は無視できる。 */
  function hash(s){
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++){
      h ^= s.charCodeAt(i);
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return h.toString(16) + '-' + s.length;
  }
  function hashOf(k){ var v = lsg(k); return v == null ? null : hash(v); }

  /* ---- スロット ------------------------------------------------------- */
  var SLOT_RE = /^chr6_slot_([A-Za-z0-9]+)$/;
  function liveSlots(){
    if (KC.depth > 0) { try { if (KC.live) { KC.liveHit++; return KC.live.slice(); } var o2 = []; keys().forEach(function(k){ var m = k.match(SLOT_RE); if (m) o2.push(m[1]); }); KC.live = o2; return o2.slice(); } catch(eL){} }
    var ks = keys();
    var out = [];
    ks.forEach(function(k){ var m = k.match(SLOT_RE); if (m) out.push(m[1]); });
    return out;
  }

  /* ---- サイドストアの発見 --------------------------------------------- */
  /* ★キー名をハードコードしない。新しい fix が増えるたびに一覧が腐るため。
     「スロットIDを含む、本体でも控えでもないキー」を機械的にサイドストアとみなす。
     実測(2026-07-26)で12家族が見つかった: fix104_dlg / fix277Quasi / fix77States /
     fix136_wi / fix307Roster / fix137_ev / fix54_genderMap / fix135_sum /
     fix298 / fix374Chosen / fix307Last / fix135_last。
     genderMap のようにキー内でスロットIDが引用符で囲まれる例があるので、部分一致で拾う。 */
  function sideStoreKeys(slot){
    if (!slot) return [];
    var K1 = key1();
    /* ★KEY1: 既知 family で id が丸ごと一致するキーだけ（本体・控え・snapshot は含めない）。形の分からないキーは誰のものでもない。 */
    if (K1) return K1.keysOf(String(slot), keys()).sort();
    var out = [];
    keys().forEach(function(k){
      if (k === 'chr6_slot_' + slot) return;      /* 本体 */
      if (k.indexOf('chr6_bk_') === 0) return;    /* 控え */
      /* ★スナップショット(fix564)自身を除外する。除外しないと、スナップショットを取るたびに
         前回のスナップショットをサイドストアとして数え、容量が雪だるま式に増える。 */
      if (k.indexOf('chr6_snap_') === 0 || k.indexOf('chr6_snapd_') === 0) return;
      if (k.indexOf(slot) < 0) return;
      out.push(k);
    });
    return out.sort();
  }

  /* ---- 論理スナップショット ------------------------------------------- */
  /* ★実データを一つの巨大JSONへまとめるのではなく、manifest によって
     「本体＋サイドストアで一組」であることを**論理的に定義**する(GPT裁定)。
     画像は本体(dataURL)ではなく参照情報だけを持つ。dataURL を複製すると容量を使い切る。 */
  function snapshotOf(slot){
    var storyKey = 'chr6_slot_' + slot;
    var storyRaw = lsg(storyKey);
    var parts = {};
    if (storyRaw != null){
      parts.story = { key: storyKey, hash: hash(storyRaw), bytes: storyRaw.length };
    }
    var side = sideStoreKeys(slot), sideBytes = 0;
    side.forEach(function(k){
      var v = lsg(k); if (v == null) return;
      sideBytes += v.length;
      parts[k] = { key: k, hash: hash(v), bytes: v.length };
    });
    var turns = null;
    try { var o = JSON.parse(storyRaw || 'null');
      var a = (o && o.turns) || (o && o.state && o.state.turns) || null;
      turns = Array.isArray(a) ? a.length : null; } catch(e){}
    return {
      slotId: slot,
      complete: storyRaw != null,
      turns: turns,
      sideStoreCount: side.length,
      totalBytes: (storyRaw ? storyRaw.length : 0) + sideBytes,
      storyBytes: storyRaw ? storyRaw.length : 0,
      sideBytes: sideBytes,
      parts: parts
    };
  }

  /* ---- 控えの棚卸し --------------------------------------------------- */
  /* 作成時刻は**キー名末尾の13桁**から採るのが第一。実測40件中22件がこれを持つ。
     本文に savedAt を持つものは2件しかなかったので、本文は第二候補。
     どちらも無いものは createdAt:null / importedLegacy:true として登録し、
     「最古扱いだが、そのスロットで唯一復元できるなら保護する」に回す。 */
  function tsFromKey(k){ var m = k.match(/[_-](\d{13})$/); return m ? Number(m[1]) : null; }
  function tsFromBody(o){
    if (!o || typeof o !== 'object') return null;
    var c = o.savedAt || o.ts || o.updatedAt || (o.meta && o.meta.savedAt) || null;
    return typeof c === 'number' ? c : null;
  }
  /* 控えのキーからスロットIDを推定する。3段構え:
       ①`chr6_slot_<id>` を含む(fix469 系)
       ②いま生きているスロットIDのどれかを含む ← いちばん確実。孤児以外はここで決まる
       ③`_sm…` の形(孤児=もう存在しないスロットの控えは②で当たらないため、形で拾う)
     ③のパターンだけに頼ると、命名規則が変わった控えを取りこぼす。 */
  function slotFromKey(k, live){
    var K1 = key1();
    if (K1){
      /* ★KEY1: ①既知 family（snapshot・サイドストア）なら丸ごとの id ②控えは chr6_slot_<id> か、生きている id が
         「丸ごと 1 語」で 1 つだけ現れるとき ③孤児の _sm… の形（従来どおり・もともと区切りで囲まれている） */
      var s1 = K1.storyOf(k); if (s1) return s1.id;
      var b1 = K1.backupSlotOf(k, live || liveSlots()); if (b1) return b1;
      var m1 = k.match(/_(sm[A-Za-z0-9]{3,})(?:_\d{13})?$/); if (m1) return m1[1];
      m1 = k.match(/_(sm[A-Za-z0-9]{3,})_/); return m1 ? m1[1] : null;
    }
    return slotFromKeyOld(k, live);
  }
  function slotFromKeyOld(k, live){
    var m = k.match(/chr6_slot_([A-Za-z0-9]+)/);
    if (m) return m[1];
    var ls = live || liveSlots();
    for (var i = 0; i < ls.length; i++){ if (k.indexOf(ls[i]) >= 0) return ls[i]; }
    m = k.match(/_(sm[A-Za-z0-9]{3,})(?:_\d{13})?$/);
    if (m) return m[1];
    m = k.match(/_(sm[A-Za-z0-9]{3,})_/);
    return m ? m[1] : null;
  }
  function familyOf(k){
    var rest = k.replace(/^chr6_bk_/, '');
    var m = rest.match(/^([A-Za-z0-9]+?)_/);
    return m ? m[1] : rest;
  }

  /* ---- 控えの「形」を読む --------------------------------------------- */
  /* ★2026-07-26 実測でわかったこと(最初の実装はここを3通り誤読していた)。
     控えは1つの形式ではなく、少なくとも4つの形がある:
       ①素の本体セーブ            {turns:[…]}                     … fix469 / guard 系
       ②1キーを包んだ控え          {key, blob, ts}                  … fix538 / fix409 系
                                   blob は**文字列**なので、中を開かないとターンが0に見える
       ③localStorage 丸ごとの控え   {activeSlot, ls:{キー: 値}}      … cloudsync 系(442KB)
                                   ★サイドストアも入っているので、事実上の完全スナップショット
       ④部分控え                   配列・素のテキストなど            … roster / 画像プロンプト等
     最初の実装は ②③を「ターン0」、④を「壊れている」と判定していた。
     その結果、**622KB の正当な控えが削除順位2位(壊れている)に並んでいた**。
     読み取り専用のうちに気づけたので実害は無い。以後、形を判定してから中身を数える。 */
  function turnsIn(o){
    try {
      var a = (o && o.turns) || (o && o.state && o.state.turns) || null;
      return Array.isArray(a) ? a.length : 0;
    } catch(e){ return 0; }
  }
  function classify(raw){
    var r = { kind: 'unknown', parseable: false, turns: 0, slotsInside: 0, carriesSideStores: false };
    if (raw == null) return r;
    var o = null;
    try { o = JSON.parse(raw); r.parseable = true; }
    catch(e){
      /* JSONに見えるのに読めないものだけを「壊れている」とする。
         素のテキスト(画像プロンプト等)は壊れていない、ただの部分控え。 */
      var head = raw.replace(/^\s+/, '').charAt(0);
      r.kind = (head === '{' || head === '[') ? 'broken' : 'partial';
      return r;
    }
    if (o && typeof o === 'object' && o.ls && typeof o.ls === 'object'){
      /* ③丸ごと控え */
      r.kind = 'fullDump';
      var ks = Object.keys(o.ls);
      ks.forEach(function(k2){
        if (/^chr6_slot_/.test(k2)){
          r.slotsInside++;
          var t = 0;
          try { t = turnsIn(JSON.parse(String(o.ls[k2]))); } catch(e2){}
          if (t > r.turns) r.turns = t;
        }
      });
      /* 本体以外のキーも含んでいれば、サイドストアを運べる */
      r.carriesSideStores = ks.length > r.slotsInside;
      return r;
    }
    if (o && typeof o === 'object' && typeof o.key === 'string' && 'blob' in o){
      /* ②包まれた控え。blob は文字列なので開いて数える */
      r.kind = 'wrapped';
      r.wrappedKey = o.key;
      var inner = o.blob;
      if (typeof inner === 'string'){ try { inner = JSON.parse(inner); } catch(e3){ inner = null; } }
      r.turns = turnsIn(inner);
      if (r.turns === 0) r.kind = 'partial';
      return r;
    }
    var t2 = turnsIn(o);
    if (t2 > 0){ r.kind = 'story'; r.turns = t2; return r; }
    r.kind = 'partial';
    return r;
  }

  function inventory(){
    var live = liveSlots(), liveSet = {};
    live.forEach(function(s){ liveSet[s] = true; });
    var rows = [];
    keys().forEach(function(k){
      if (k.indexOf('chr6_bk_') !== 0) return;
      var raw = lsg(k);
      var c = classify(raw);
      var o = null; try { o = JSON.parse(raw == null ? 'null' : raw); } catch(e){}
      var slot = slotFromKey(k, live);
      if (!slot && c.wrappedKey) slot = slotFromKey(c.wrappedKey, live);
      var ts = tsFromKey(k);
      var tsSrc = ts ? 'key' : null;
      if (!ts){ ts = tsFromBody(o); if (ts) tsSrc = 'body'; }
      rows.push({
        key: k,
        family: familyOf(k),
        kind: c.kind,                 /* story / wrapped / fullDump / partial / broken */
        slotId: slot,
        slotAlive: slot ? !!liveSet[slot] : null,
        createdAt: ts,
        createdAtSource: tsSrc,
        importedLegacy: !ts,
        bytes: raw == null ? 0 : raw.length,
        hash: raw == null ? null : hash(raw),
        parseable: c.parseable,
        /* 「そのスロットの物語を復元できる」= ターンを1つ以上運べること。
           部分控え(ロスターだけ・画像プロンプトだけ)は、物語の復元には使えない。 */
        restorable: c.turns > 0,
        turns: c.turns,
        slotsInside: c.slotsInside,
        /* 「完全」= 本体だけでなくサイドストアも運べるか。
           ★丸ごと控え(cloudsync)だけが現状これを満たす。他は本体のみで、
           復元すると状態・カルテ・ロスター・長期記憶を失う。 */
        completeSnapshot: c.kind === 'fullDump' ? c.carriesSideStores
                        : !!(o && o.parts && o.parts.story)
      });
    });
    return rows.sort(function(a, b){ return b.bytes - a.bytes; });
  }

  /* ---- 保護対象の判定 ------------------------------------------------- */
  /* スロットごとに1件。優先度は
       ①完全スナップショット ②復元可能 ③ターン数が多い ④作成時刻が新しい ⑤サイズが大きい
     「新しい」を最優先にしない理由: 時刻の無い legacy が22/40あり、時刻順だと
     ターン221の唯一の控えが「最古扱い」で消える可能性があるため。 */
  function score(r){
    return (r.completeSnapshot ? 1e15 : 0) + (r.restorable ? 1e12 : 0)
         + Math.min(r.turns, 999999) * 1e6 + Math.min(r.createdAt || 0, 1e12) / 1e6;
  }
  /* fix564 のスナップショットを読む(読むだけ。fix564 が無くても動く) */
  function snapshotsBySlot(){
    var out = [];
    keys().forEach(function(k){
      if (k.indexOf('chr6_snap_') !== 0) return;
      var m = null; try { m = JSON.parse(lsg(k) || 'null'); } catch(e){}
      if (!m || !m.slotId) return;
      var dataBytes = 0, missing = 0;
      Object.keys(m.parts || {}).forEach(function(lk){
        var v = lsg(m.parts[lk].snapKey);
        if (v == null) missing++; else dataBytes += v.length;
      });
      out.push({ id: k, slotId: m.slotId, createdAt: m.createdAt, turns: m.turns,
                 kind: m.kind || 'user', protectedReason: m.protectedReason || null,
                 parts: m.partCount, bytes: dataBytes + (lsg(k) || '').length,
                 complete: !!m.complete && missing === 0, missing: missing });
    });
    /* スロットごとに最新1件だけを代表にする */
    var best = {};
    out.sort(function(a, b){ return (b.createdAt || 0) - (a.createdAt || 0); })
       .forEach(function(s){ if (!best[s.slotId]) best[s.slotId] = s; });
    return Object.keys(best).map(function(s){ return best[s]; });
  }

  function protectedSet(){
    var live = liveSlots(), best = {}, inv = inventory();
    inv.forEach(function(r){
      if (!r.slotId || live.indexOf(r.slotId) < 0) return;   /* 生きているスロットだけ守る */
      if (!r.restorable) return;
      if (!best[r.slotId] || score(r) > score(best[r.slotId])) best[r.slotId] = r;
    });
    var out = {};
    Object.keys(best).forEach(function(s){
      out[s] = { key: best[s].key, bytes: best[s].bytes, turns: best[s].turns,
                 createdAt: best[s].createdAt, complete: best[s].completeSnapshot,
                 reason: '現在存在するスロットの、復元可能な最良の控え1件' };
    });
    /* ★fix566: 論理スナップショット(fix564)は chr6_bk_ ではないので inventory() に入らない。
       数えないと「控えが1件も無いスロット」と誤って警告し、**旧式の本体だけの控えを
       増やす方向へ人を誘導してしまう**。スナップショットの方が保護として強いので、
       完全なスナップショットがあればそれを保護対象として採用する。 */
    snapshotsBySlot().forEach(function(sn){
      if (live.indexOf(sn.slotId) < 0) return;
      if (!sn.complete) return;
      /* ★fix567(GPT指定): 保護には階層がある。test-fixture(回帰コーパス)は保護するが、
         容量が再び逼迫したら**ユーザデータより先に**消してよい層に置く。
         これを区別しないと、テスト用データがユーザの物語と同じ重みで守られ続ける。 */
      out[sn.slotId] = { key: sn.id, bytes: sn.bytes, turns: sn.turns, createdAt: sn.createdAt,
                         complete: true, kind: 'snapshot', tier: sn.kind === 'test-fixture' ? 'test-fixture' : 'user',
                         protectedReason: sn.protectedReason,
                         reason: sn.kind === 'test-fixture'
                           ? '回帰コーパスの論理スナップショット。保護するが、容量逼迫時はユーザデータより先に解放してよい'
                           : 'サイドストア込みの論理スナップショット(fix564)。控えより強い' };
    });
    /* ★丸ごと控え(localStorage全体)は、どれか1つのスロットに属さないので上のループでは守れない。
       しかし**サイドストアを運べる唯一の控え**なので、最新の1件を別枠で保護する。
       これを容量のために消すと、状態・カルテ・ロスターごと復元する手段が完全に消える。 */
    var dumps = inv.filter(function(r){ return r.kind === 'fullDump' && r.completeSnapshot; })
                   .sort(function(a, b){ return (b.createdAt || 0) - (a.createdAt || 0) || b.bytes - a.bytes; });
    if (dumps.length){
      out['(fullDump)'] = { key: dumps[0].key, bytes: dumps[0].bytes, turns: dumps[0].turns,
                            createdAt: dumps[0].createdAt, complete: true,
                            reason: 'サイドストアごと復元できる唯一の控え(localStorage丸ごと)。最新1件' };
    }
    return out;
  }

  /* ---- GC の dryRun(何も消さない) ------------------------------------- */
  var ORDER = [
    { rank: 1, why: '存在しないスロットの孤児控え' },
    { rank: 2, why: '壊れていて復元不能な控え' },
    { rank: 3, why: '同一hashの重複控え' },
    { rank: 4, why: '同一スロットの、保護対象ではない古い完全控え' },
    { rank: 5, why: '古い部分控え' },
    { rank: 6, why: '保護されていない大容量控え' }
  ];
  function dryRun(opts){
    opts = opts || {};
    var targetKB = typeof opts.targetKB === 'number' ? opts.targetKB : 1024;
    var rows = inventory();
    var prot = protectedSet(), protKeys = {};
    Object.keys(prot).forEach(function(s){ protKeys[prot[s].key] = prot[s].reason; });

    var seenHash = {};
    /* 重複判定は「古い方を候補にする」ため、保護 → 新しい順に先に印を付ける */
    rows.slice().sort(function(a, b){
      if (protKeys[a.key] !== protKeys[b.key]) return protKeys[a.key] ? -1 : 1;
      return (b.createdAt || 0) - (a.createdAt || 0);
    }).forEach(function(r){
      if (r.hash == null) return;
      if (seenHash[r.hash]) r._dupOf = seenHash[r.hash]; else seenHash[r.hash] = r.key;
    });

    var cands = [], kept = [];
    rows.forEach(function(r){
      if (protKeys[r.key]){ kept.push({ key: r.key, bytes: r.bytes, reason: protKeys[r.key] }); return; }
      var rank = null, why = null;
      /* ★順位は kind を見て決める。restorable(=ターンを持つ)だけで「壊れている」を決めると、
         ロスターだけ・画像プロンプトだけの**正当な部分控え**が2位に並ぶ(実測で622KB分やらかした)。 */
      if (r.slotId && r.slotAlive === false){ rank = 1; why = ORDER[0].why; }
      else if (r.kind === 'broken'){ rank = 2; why = ORDER[1].why; }
      else if (r._dupOf){ rank = 3; why = ORDER[2].why + '(同内容: ' + r._dupOf + ')'; }
      else if (r.completeSnapshot){ rank = 4; why = ORDER[3].why; }
      else if (r.kind === 'partial'){ rank = 5; why = ORDER[4].why + (r.createdAt ? '' : '(作成時刻不明)'); }
      else { rank = 6; why = ORDER[5].why + (r.createdAt ? '' : '(作成時刻不明)'); }
      cands.push({ key: r.key, bytes: r.bytes, rank: rank, why: why, kind: r.kind,
                   slotId: r.slotId, turns: r.turns, createdAt: r.createdAt });
    });
    /* 同じ rank の中は「古い順 → 大きい順」。時刻不明は最古扱い。 */
    cands.sort(function(a, b){
      return a.rank - b.rank || (a.createdAt || 0) - (b.createdAt || 0) || b.bytes - a.bytes;
    });

    var totalKB = Math.round(rows.reduce(function(a, b){ return a + b.bytes; }, 0) / 1024);
    var keptKB = Math.round(kept.reduce(function(a, b){ return a + b.bytes; }, 0) / 1024);
    var plan = [], freed = 0, cur = totalKB;
    for (var i = 0; i < cands.length && cur > targetKB; i++){
      plan.push(cands[i]);
      freed += Math.round(cands[i].bytes / 1024);
      cur = totalKB - freed;
    }
    return {
      note: '★dryRun です。1バイトも削除していません。復元試験を通すまで自動削除しません。',
      targetKB: targetKB, totalKB: totalKB, protectedKB: keptKB,
      wouldDelete: plan.length, wouldFreeKB: freed, resultKB: totalKB - freed,
      reachesTarget: (totalKB - freed) <= targetKB,
      /* 保護分だけで上限を超えるなら、上限を上げるか、論理スナップショット化で
         本体とサイドストアの重複を減らすしかない。容量のために保護を外さない。 */
      protectedExceedsTarget: keptKB > targetKB,
      plan: plan, protectedItems: kept,
      remaining: cands.slice(plan.length).map(function(c){
        return { key: c.key, bytes: c.bytes, rank: c.rank, why: c.why }; })
    };
  }

  /* ---- まとめ --------------------------------------------------------- */
  function report(){
    var live = liveSlots();
    var snaps = live.map(function(s){ var x = snapshotOf(s);
      return { slot: s, turns: x.turns, storyKB: Math.round(x.storyBytes/1024),
               sideKB: Math.round(x.sideBytes/1024), sideCount: x.sideStoreCount }; });
    var inv = inventory();
    var prot = protectedSet();
    var totalLS = 0; keys().forEach(function(k){ totalLS += k.length + bytes(k); });
    return {
      lsKB: Math.round(totalLS / 1024),
      slots: live.length,
      slotsWithoutBackup: live.filter(function(s){ return !prot[s]; }),
      backups: inv.length,
      backupKB: Math.round(inv.reduce(function(a, b){ return a + b.bytes; }, 0) / 1024),
      backupWithTimestamp: inv.filter(function(r){ return !!r.createdAt; }).length,
      backupLegacyNoTime: inv.filter(function(r){ return !r.createdAt; }).length,
      backupUnrestorable: inv.filter(function(r){ return !r.restorable; }).length,
      backupCompleteSnapshot: inv.filter(function(r){ return r.completeSnapshot; }).length,
      protectedCount: Object.keys(prot).length,
      /* ★fix566: ライブの構成(snapshots)と保存済みの論理スナップショット(logicalSnapshots)は別物。
         同じ名前にすると後から定義した方に潰される(実際にテストで踏んだ)。 */
      logicalSnapshots: snapshotsBySlot().map(function(s){
        return { slot: s.slotId, turns: s.turns, parts: s.parts, kind: s.kind,
                 kb: Math.round(s.bytes / 1024), complete: s.complete, missing: s.missing };
      }),
      /* 容量が逼迫したとき、ユーザデータに手を付ける前に解放できる量 */
      releasableFirstKB: Math.round(snapshotsBySlot()
        .filter(function(s){ return s.kind === 'test-fixture'; })
        .reduce(function(a, b){ return a + b.bytes; }, 0) / 1024),
      byKind: (function(){
        var m = {}; inv.forEach(function(r){
          m[r.kind] = m[r.kind] || { n: 0, kb: 0 };
          m[r.kind].n++; m[r.kind].kb += Math.round(r.bytes / 1024);
        }); return m;
      })(),
      snapshots: snaps,
      /* ★スロット単位の控え(story/wrapped)は本体セーブしか運ばない。
         サイドストアまで運べるのは丸ごと控え(fullDump)だけで、しかもそれは
         「たまたま残っている cloudsync の副産物」であって、意図した設計ではない。
         各スロットの保存時にサイドストアごとスナップショットを取るのが本丸。 */
      warnings: [
        inv.filter(function(r){ return r.completeSnapshot; }).length === 0
          ? 'サイドストアを含む完全スナップショットが0件。控えから復元すると状態・カルテ・ロスターを失う。' : null,
        inv.filter(function(r){ return r.kind === 'story' || r.kind === 'wrapped'; })
           .every(function(r){ return !r.completeSnapshot; })
          ? 'スロット単位の控えはすべて本体セーブのみ。スロット複製・クラウド復元でサイドストアが運ばれない。' : null,
        live.filter(function(s){ return !prot[s]; }).length
          ? '控えが1件も無いスロットがある(上の slotsWithoutBackup)。' : null
      ].filter(Boolean)
    };
  }

  /* ================= fix578(A3.1): classifyKey() — 読取専用の汎用分類器 ==========
   * ■なぜ protectedSet() を拡張しないのか（GPT裁定）
   *   protectedSet() は「**控えの中から**保護するものを返す」という意味で既存コードに使われている。
   *   ここへ生セーブやサイドストアを混ぜると、控え総量・保護控え容量・GC候補数などの意味が変わる。
   *   したがって **protectedSet() は1バイトも変えず**、別APIとして足す。
   *
   * ■このAPIがやること／やらないこと
   *   やる  : キー1本を見て「これは何で、誰のもので、どれだけ強く守るべきか」を返す。**判断だけ**。
   *   やらない: 物理削除。localStorageへの書込。protectedSet()の意味を変えること。
   *
   * ■保護の段階（GPT指定の保護階層）
   *   'hard'       … 生セーブ本体・生きているスロットのサイドストア。
   *                  単なる reclaim / retention では**絶対に消せない**。
   *                  検証済みのライフサイクル計画(lifecycle-delete)でだけ消せる。
   *   'protected'  … 完全スナップショットの実体、各スロットの最良の控え。
   *                  通常は消さない。より強い保護を優先する。
   *   'releasable' … 余剰控え・キャッシュ・診断ログ・test-fixture。reclaim で消してよい。
   *   'review'     … 形式不明。**判断できないものは消さない**（fail-closed）。
   *
   * ★引用符付きキーへの対応:
   *   chr6_v292Dfix54_genderMap_"smrg85jwsn6" のように、キー名の中でスロットIDが
   *   引用符で囲まれる家族が実在する（fix54 が chr6_active_slot を JSON.parse せずに
   *   連結しているため）。slotFromKey() は部分一致で拾うのでIDは正しく抽出できる。
   *   ★計画に載せるのは**実際のexact key（引用符込み）**であって、正規化した名前ではない。
   */
  var TEST_FIXTURE_RE = /^(ab\d+p\d+[A-Za-z]?|chr6_gc_probe_|__v543|__v292probe)/;
  var DIAG_RE = /^(v292Dfix\d+_log|v292Dfix\d+_bkLog|v292Dfix\d+_dropped|__v346raw|v292Dfix573_log)/;
  /* ★fix579(GPT裁定): 画像・外見系は **review のままにせず shared-asset として分類**する。
     実測(2026-07-26・実データ563キー)で **398件/295KB が review** に落ちており、その大半がこれだった。
     この家族は**スロットIDを持たず、登場人物の「名前」をキーにして全スロットで共有**される。
     つまり「どの物語のものか」が原理的に決まらないので、slotId は null のままにする。
     ★protection は 'protected'。参照カウント（どの物語が使っているか）が無い以上、
       消してよいと判断できないため。**参照カウントと削除は、まだ実装しない**（GPT指定）。 */
  var SHARED_ASSET_RE = /^(chrAiAv\d*:|v292av\d*_|v292avrec_|v292avatar)/;

  function classifyKey(key, value){
    var k = String(key == null ? '' : key);
    var live = liveSlots();
    var r = { key: k, family: 'unknown', slotId: null, protection: 'review',
              owner: null, why: '', completeness: null, policyVersion: 1 };
    if (!k){ r.why = 'キーが空'; return r; }

    /* ①生セーブ本体 ------------------------------------------------------ */
    if (k === 'chr6' || SLOT_RE.test(k)){
      r.family = 'live-story';
      r.slotId = (k === 'chr6') ? 'default' : k.replace('chr6_slot_', '');
      r.protection = 'hard';
      r.owner = 'story-lifecycle';
      /* ★fix579(GPT指定): 中身が壊れたJSONでも、**キーだけで生セーブと分かるなら hard のまま**。
         「壊れているから」を理由に削除可能へ降格させない。
         壊れた本体こそ手作業復元の対象で、勝手に消されると本当に取り返しがつかない。 */
      var rawV = (value !== undefined) ? value : lsg(k);
      if (rawV == null){
        r.completeness = 'missing';
      } else {
        try { JSON.parse(rawV); r.completeness = 'ok'; }
        catch(e){ r.completeness = 'broken'; }
      }
      r.why = (r.completeness === 'broken')
        ? '生セーブ本体（中身は壊れているが、壊れを理由に削除可能へ降格させない）'
        : '生セーブ本体。ライフサイクル計画でのみ削除可';
      return r;
    }
    /* ②スロット台帳・現在地 ---------------------------------------------- */
    if (k === 'chr6_slots_meta' || k === 'chr6_active_slot' || k === 'chr6_epoch'){
      r.family = 'live-index'; r.protection = 'hard'; r.owner = 'story-lifecycle';
      r.why = '物語一覧そのもの。消すと全物語が行方不明になる';
      return r;
    }
    /* ③控え（chr6_bk_*） -------------------------------------------------- */
    if (k.indexOf('chr6_bk_') === 0){
      r.family = 'story-backup';
      r.slotId = slotFromKey(k, live);
      r.owner = 'backup-retention';
      var ps = null; try { ps = protectedSet(); } catch(e){ ps = null; }
      if (ps){
        var isBest = false;
        Object.keys(ps).forEach(function(sid){ if (ps[sid] && ps[sid].key === k) isBest = true; });
        if (isBest){
          r.protection = 'protected';
          r.why = '現在存在するスロットの、復元可能な最良の控え1件';
          return r;
        }
      } else {
        /* ★分類器が判断できない状態で「余剰」と言い切らない（fail-closed） */
        r.protection = 'review';
        r.why = '控えの棚卸しに失敗したため判断保留';
        return r;
      }
      r.protection = 'releasable';
      r.why = '余剰の控え（最良の控えではない）';
      return r;
    }
    /* ④論理スナップショット（fix564） ------------------------------------- */
    if (k.indexOf('chr6_snap_') === 0 || k.indexOf('chr6_snapd_') === 0){
      r.family = 'story-snapshot';
      r.slotId = slotFromKey(k, live);
      r.owner = 'snapshot';
      r.protection = 'protected';
      r.why = '完全スナップショットの一部。復元の単位なので通常は消さない';
      return r;
    }
    /* ⑤画像・外見（スロット横断で共有される資産） -------------------------- */
    if (SHARED_ASSET_RE.test(k)){
      r.family = 'shared-asset';
      r.slotId = null;                 /* ★名前キーなので、どの物語のものかは決まらない */
      r.protection = 'protected';
      r.owner = 'asset-store';
      r.why = '複数の物語で共有されうる画像・外見。参照関係が不明なため削除しない';
      return r;
    }
    /* ⑥test-fixture（ユーザーデータより先に回収してよい） ------------------ */
    if (TEST_FIXTURE_RE.test(k)){
      r.family = 'test-fixture'; r.protection = 'releasable'; r.owner = 'diagnostics';
      r.why = '診断・テスト用の残骸。ユーザーデータより先に回収してよい';
      return r;
    }
    /* ⑦診断ログ・キャッシュ ----------------------------------------------- */
    if (DIAG_RE.test(k)){
      r.family = 'diagnostic-log'; r.protection = 'releasable'; r.owner = 'diagnostics';
      r.why = '診断ログ。失っても物語は復元できる';
      return r;
    }
    /* ⑧サイドストア ------------------------------------------------------- */
    /* ★「生きているスロットのサイドストア」は hard。スロットが既に無いなら孤児で releasable。
       ここで live を先に見るのが要。生セーブと同じ強さで守らないと、
       物語は残っているのに登場人物や記憶だけが消える事故になる。 */
    var sid = null, K1c = key1(), oldO0 = null;
    if (K1c){
      /* ★KEY1: 生きている物語のサイドストア = 既知 family で id が丸ごと一致し、その id が生きている */
      var s8 = K1c.storyOf(k);
      if (s8 && live.indexOf(s8.id) >= 0) sid = s8.id;
    } else {
      for (var i = 0; i < live.length; i++){
        if (k.indexOf(live[i]) >= 0){ sid = live[i]; break; }
      }
    }
    if (sid){
      r.family = 'live-side-store'; r.slotId = sid; r.protection = 'hard'; r.owner = 'story-lifecycle';
      r.why = '生きているスロットのサイドストア。本体と同じ論理単位';
      return r;
    }
    var orphan = slotFromKey(k, live);
    if (K1c){
      /* ★KEY1: 孤児（releasable）は「新しい判定と今日の判定が同じ id を指し、その id が生きておらず、旧 id でない」ときだけ。
         どちらかが違えば review（消さない）。＝ 新しい判定で消せる範囲が今日より広がることはない。 */
      var s8b = K1c.storyOf(k), oldO = slotFromKeyOld(k, live); oldO0 = oldO;
      orphan = (s8b && oldO === s8b.id && !KEY1_LEGACY[s8b.id]) ? s8b.id : null;
    }
    if (orphan && live.indexOf(orphan) < 0){
      r.family = 'orphan-side-store'; r.slotId = orphan; r.protection = 'releasable';
      r.owner = 'story-lifecycle';
      r.why = 'もう存在しないスロットのサイドストア（孤児）';
      return r;
    }
    /* ⑨それ以外は判断しない（消さない） ----------------------------------- */
    if (K1c){
      /* ★KEY1: 形の分からないキーは誰のものでもない（消してよい根拠にならない＝review のまま）。
         ただし送信・取り込みの遮断（fix399/fix402/home の墓標フィルタ・fix602）は slotId を見て「送らない」を決めるので、
         id が「丸ごと 1 語」で現れる場合に限り、遮断用の目印として slotId を残す（protection は review＝削除には使えない）。
         接頭辞の衝突（sabcdefgh と sabcdefgh1）はここで落ちる。 */
      var s9 = K1c.storyOf(k);
      if (s9){ r.family = 'side-store-not-live'; r.slotId = s9.id; r.why = '既知の形だが、持ち主の物語の本体がこの端末に無い（孤児と確定できないので消さない）'; return r; }
      var bs = K1c.backupSlotOf(k, live);
      if (!bs && oldO0 && K1c.mentions(k, oldO0)) bs = oldO0;
      if (bs){ r.family = 'unknown-shape-mentions-story'; r.slotId = bs; }
    }
    r.why = '形式不明。判断できないものは削除対象にしない';
    return r;
  }

  /* ================= fix578(A3.1): deletePolicy() — 判断だけを返す ==============
   * ★物理削除は行わない。allow の真偽と理由コードだけを返す。
   * ★生セーブの lifecycle-delete は、クラウド側の tombstone(A3.3)が未実装のあいだ
   *   **常に allow:false / 'lifecycle-delete-not-ready'** にする（GPT裁定）。
   *   tombstone が無いまま生セーブを消すと、次の bootPull で復活して
   *   「消したのに戻ってくる」を新たに作るため。
   */
  /* ★fix735: LDR server proof の鮮度上限。fix660 の SERVER_PROOF_TTL_MS と同じ意味
     （0 <= now - serverConfirmedAt <= TTL）。理由なく別 semantics へ分岐させない。 */
  var LDR_PROOF_TTL_MS = 120000;

  /* ★★fix735(RULING109 §3): 分類器の入力（localStorage の列挙）が信用できないとき、
     hard を releasable などへ降格させたまま削除許可を出さない。
     ・ここで判定するのは **削除の authorization** だけ。classifyKey 本体は 1 行も変えない
     ・正常な production 相当の列挙では従来どおりの分類・従来どおりの判断を返す
     ・新しい storage 抽象や汎用 enumerator は作らない */
  function enumerationTrustworthy(){
    try {
      var ks = Object.keys(localStorage);
      if (Object.prototype.toString.call(ks) !== '[object Array]') return false;
      var len = localStorage.length;
      if (typeof len !== 'number' || !isFinite(len) || len < 0 || Math.floor(len) !== len) return false;
      if (ks.length !== len) return false;
      var seen = Object.create(null), n = 0;
      for (var i = 0; i < len; i++){
        var k = localStorage.key(i);
        if (typeof k !== 'string' || k === '') return false;     /* invalid key */
        if (seen[k] === 1) return false;                          /* duplicate */
        seen[k] = 1; n++;
      }
      if (n !== len) return false;
      for (var j = 0; j < ks.length; j++){
        var kk = ks[j];
        if (typeof kk !== 'string' || kk === '') return false;
        if (seen[kk] !== 1) return false;                         /* 集合不一致 */
      }
      return true;
    } catch(e){ return false; }                                   /* throw / 判定不能 */
  }

  function tombstoneReady(){
    try { var s = window.__chronicleStoryLifecycle;
          return !!(s && s.tombstoneBarrierReady === true); } catch(e){ return false; }
  }
  function deletePolicy(req){
    req = req || {};
    /* ★★PURGE1 段階 1（Local prototype・既定 OFF）: 完全削除の verified 許可。intent が purge-full / purge-blind のときだけ見る。
       purge-blind（隠した物語）は classifyKey を呼ばない（classifyKey は本体の値を読むため）。ほかの intent の判断は 1 行も変わらない。 */
    if (req.intent === P1_FULL || req.intent === P1_BLIND){
      var pa = purge1Authorization(req);
      if (pa.ok) return { allow: true, code: req.intent === P1_BLIND ? 'purge-verified-blind' : 'purge-verified-full', binding: pa.binding, policyVersion: 1 };
      return { allow: false, code: 'purge-requires-proof', purgeWhy: pa.why, policyVersion: 1 };
    }
    var c = classifyKey(req.key, req.value);
    var intent = String(req.intent || 'reclaim');
    var out = { allow: false, code: 'denied', classification: c, policyVersion: 1 };

    /* ★★fix735: 列挙が信用できない状態では、どの分類であっても削除を許可しない。
       hard → orphan-side-store(releasable) のような降格で authorization を
       迂回されるのを防ぐ（fail closed）。 */
    if (!enumerationTrustworthy()){
      out.code = 'classification-input-unreliable';
      return out;
    }

    /* ★★STORE1b (GPT #127-SG Q4): 「この端末の空き容量を増やす」専用の verified 許可。intent 'device-free' のときだけ見る
       （ほかの intent の判断は 1 行も変わらない。LDR の許可も広げない）。STORE1b が同じ実行の中で作り、ここへ登録（store1Arm）した
       揮発の証拠（アカウント・物語・サーバーの削除済み証明・キーと値の一覧）に載っている exact key と、その計画時の値そのものだけを許す。 */
    if (intent === S1_INTENT){
      var s1 = store1Authorization(req, c);
      if (s1.ok){ out.allow = true; out.code = 'device-free-verified-store1'; out.binding = s1.binding; return out; }
      out.code = 'device-free-requires-store1-proof'; out.store1Why = s1.why; return out;
    }
    /* ★DISCARD1（Owner 承認 2026-11-15 12:29・GPT #127-UB/UD）: 手動専用の「確かめられなかった削除済みの写しを捨てる」。intent 'device-discard' のときだけ見る。
       STORE1b の discard1Run が同じ実行の中で作り discard1Arm で登録した proof（サーバーの削除済み・アカウント・ack・キーと値）の exact key だけ。 */
    /* ★DISCARD2（GPT #127-UL）: 削除済みの物語のスナップショット（chr6_snap_ / chr6_snapd_）だけ。discard2Arm で登録した proof の exact key・計画時の値。 */
    if (intent === D2_INTENT){
      var d2 = discard2Authorization(req);
      if (d2.ok){ out.allow = true; out.code = 'snapshot-discard-verified'; out.binding = d2.binding; return out; }
      out.code = 'snapshot-discard-requires-proof'; out.discardWhy = d2.why; return out;
    }
    if (intent === D1_INTENT){
      var d1 = discard1Authorization(req, c);
      if (d1.ok){ out.allow = true; out.code = 'device-discard-verified'; out.binding = d1.binding; return out; }
      out.code = 'device-discard-requires-proof'; out.discardWhy = d1.why; return out;
    }
    /* ★EVICT1（GPT #127-YV・既定 OFF: v292DfixEVICT1On='1'・kill v292DfixEVICT1Off='1'）: 生きている・同期済みの物語の端末の写しを外す。intent 'device-evict' のときだけ見る。
       STORE1b の evictOne が同じ実行の中で作り evict1Arm で登録した proof（サーバーで生きている canonical・内容と世代の一致・アカウント・キーと値）の exact key だけ。
       proof が無い・鍵が無い・kill のときは必ず断る（ほかの intent の判断は 1 行も変わらない）。 */
    if (intent === A1_INTENT){   /* ★ARCHIVE1 */
      var a1 = archive1Authorization(req);
      if (a1.ok){ out.allow = true; out.code = 'archive-move-verified'; out.binding = a1.binding; return out; }
      out.code = 'archive-move-requires-proof'; out.archiveWhy = a1.why; return out;
    }
    if (intent === B1B_INTENT){   /* ★BKLESS1B */
      var b1b = bkless1bAuthorization(req);
      if (b1b.ok){ out.allow = true; out.code = 'bkless1b-release-verified'; out.binding = b1b.binding; return out; }
      out.code = 'bkless1b-release-requires-proof'; out.bkless1bWhy = b1b.why; return out;
    }
    if (intent === E1_INTENT){
      var e1 = evict1Authorization(req, c);
      if (e1.ok){ out.allow = true; out.code = 'device-evict-verified'; out.binding = e1.binding; return out; }
      out.code = 'device-evict-requires-proof'; out.evictWhy = e1.why; return out;
    }
    if (c.protection === 'review'){ out.code = 'unknown-format-review-only'; return out; }
    if (c.protection === 'releasable'){
      if (intent === 'reclaim' || intent === 'retention' || intent === 'lifecycle-delete'){
        out.allow = true; out.code = 'releasable'; return out;
      }
      out.code = 'unknown-intent'; return out;
    }
    if (c.protection === 'protected'){
      /* 最良の控え・スナップショットは reclaim/retention では消さない */
      out.code = (intent === 'lifecycle-delete') ? 'lifecycle-delete-not-ready' : 'protected';
      return out;
    }
    /* hard = 生セーブ本体・生きているスロットのサイドストア・台帳 */
    if (intent !== 'lifecycle-delete'){
      out.code = 'live-data-requires-lifecycle-authorization';
      return out;
    }
    if (!tombstoneReady()){
      /* ★A3.3(pull側 tombstone barrier)が入るまでは、生セーブの削除を許可しない */
      out.code = 'lifecycle-delete-not-ready';
      return out;
    }
    /* ★★fix735(RULING108 修正1): LDR-terminal に限った狭い verified authorization。
       汎用の verified-plan 機構ではない。LIFECYCLE_DELETE_RECOVERY で server tombstone が
       確定し legacy plan が正式 terminal 化された **その計画に載っている exact key** だけを解禁する。
       通常の（非 terminal）hard story delete は今回も解禁しない。 */
    var ldr = ldrTerminalAuthorization(req, c);
    if (ldr.ok){
      out.allow = true;
      out.code = 'lifecycle-delete-verified-ldr-terminal';
      out.ldr = { slotId: ldr.slotId, resolutionDeleteOpId: ldr.resolutionDeleteOpId,
                  resolvedServerRev: ldr.resolvedServerRev };
      /* ★fix735: TOCTOU 対策。authorization を「exact key + そのときの値 + 計画同一性」へ縛る。
         新しい永続 hash authority は作らない（既存 hash() の値をその場で持つだけ）。 */
      out.binding = ldr.binding;
      return out;
    }
    out.code = 'lifecycle-delete-requires-verified-plan';
    out.ldrWhy = ldr.why;     /* なぜ verified 経路に乗らなかったか（診断のみ） */
    return out;
  }

  /* ★★fix735: LDR-terminal verified authorization の判定だけを行う。
     ここでは **何も削除しない・何も書かない**。判定と理由を返すだけ。 */
  var LDR_RESOLUTION = 'SERVER_TOMBSTONED_BY_LDR';
  function metaTombstoneExists(slotId){
    try {
      var a = JSON.parse(lsg('chr6_slots_meta') || '[]');
      if (!Array.isArray(a)) return false;
      for (var i = 0; i < a.length; i++){
        var e = a[i];
        if (e && e.deleted === true && String(e.id) === String(slotId)) return true;
      }
      return false;
    } catch(e){ return false; }
  }
  /* ★fix735: 時刻異常は必ず fail closed。TTL を伸ばして通す方向にはしない。 */
  function proofTimeOk(sp){
    var at = sp.serverConfirmedAt;
    if (typeof at !== 'number' || !isFinite(at) || at <= 0) return 'proof-timestamp-invalid';
    var now = Date.now();
    var age = now - at;
    if (age < 0) return 'proof-timestamp-future';
    if (age > LDR_PROOF_TTL_MS) return 'proof-stale';
    if (sp.issuedAt !== undefined){
      var ia = sp.issuedAt;
      if (typeof ia !== 'number' || !isFinite(ia) || ia <= 0) return 'proof-issuedat-invalid';
      if (ia - now > 0) return 'proof-issuedat-future';
    }
    if (sp.expiresAt !== undefined){
      var ea = sp.expiresAt;
      if (typeof ea !== 'number' || !isFinite(ea) || ea <= 0) return 'proof-expiresat-invalid';
      if (ea <= now) return 'proof-expired';
      if (ea - now > LDR_PROOF_TTL_MS) return 'proof-expiresat-abnormal';
    }
    return null;
  }
  function ldrTerminalAuthorization(req, c){
    function no(why){ return { ok:false, why:why }; }
    if (!req || typeof req !== 'object') return no('no-req');
    /* ① 対象は hard の live-story / live-side-store のみ */
    if (!c || c.protection !== 'hard') return no('not-hard');
    if (c.family !== 'live-story' && c.family !== 'live-side-store') return no('family-not-story');
    /* ② 計画 */
    var vp = req.verifiedPlan;
    if (!vp || typeof vp !== 'object') return no('no-verified-plan');
    if (vp.sdTerminal !== true) return no('plan-not-terminal');
    if (vp.sdResolution !== LDR_RESOLUTION) return no('plan-resolution-mismatch');
    if (typeof vp.resolutionDeleteOpId !== 'string' || vp.resolutionDeleteOpId === '')
      return no('plan-no-resolution-opid');
    if (typeof vp.planId !== 'string' || vp.planId === '') return no('plan-no-planid');
    if (typeof vp.deleteOpId !== 'string' || vp.deleteOpId === '') return no('plan-no-deleteopid');
    if (typeof vp.snapshotId !== 'string' || vp.snapshotId === '') return no('plan-no-snapshotid');
    /* ★元の停止理由（事故原因の証拠）が残っていること */
    if (!vp.sdHold || vp.sdHold.verdict !== 'DELETE_BASE_HASH_MISSING')
      return no('plan-provenance-missing');
    if (vp.localDeleteBaseHash != null && vp.localDeleteBaseHash !== '')
      return no('plan-basehash-present');
    if (c.slotId == null || String(c.slotId) !== String(vp.slotId)) return no('slot-mismatch');
    /* ③ exact key が計画に載っており、bytes/hash が現在値と一致する */
    var keys = vp.keys;
    if (Object.prototype.toString.call(keys) !== '[object Array]') return no('plan-keys-missing');
    var it = null;
    for (var i = 0; i < keys.length; i++){ if (keys[i] && keys[i].key === req.key){ it = keys[i]; break; } }
    if (!it) return no('key-not-in-plan');
    var raw = (req.value !== undefined) ? req.value : lsg(req.key);
    if (raw == null) return no('value-missing');
    if (it.bytes != null && raw.length !== it.bytes) return no('bytes-mismatch');
    var curHash = hash(raw);
    if (it.hash != null && curHash !== it.hash) return no('hash-mismatch');
    /* ④ server proof（id / deleted / authority / rev / 時刻） */
    var sp = req.serverProof;
    if (!sp || typeof sp !== 'object') return no('no-server-proof');
    if (String(sp.id != null ? sp.id : vp.slotId) !== String(vp.slotId)) return no('proof-id-mismatch');
    if (sp.deleted !== true) return no('proof-not-deleted');
    if (sp.authority !== 'shadow' && sp.authority !== 'canonical') return no('proof-authority-unexpected');
    if (typeof vp.resolvedServerRev !== 'number' || sp.rev !== vp.resolvedServerRev) return no('proof-rev-mismatch');
    var tw = proofTimeOk(sp);
    if (tw) return no(tw);
    /* ⑤ local 側の墓標と barrier */
    if (!metaTombstoneExists(vp.slotId)) return no('no-meta-tombstone');
    if (!tombstoneReady()) return no('tombstone-barrier-not-ready');
    return { ok:true, slotId: String(vp.slotId),
             resolutionDeleteOpId: vp.resolutionDeleteOpId,
             resolvedServerRev: vp.resolvedServerRev,
             /* ★TOCTOU binding。永続化しない。判定した瞬間の同一性そのもの */
             binding: { key: req.key, bytes: raw.length, hash: curHash,
                        slotId: String(vp.slotId), planId: vp.planId,
                        deleteOpId: vp.deleteOpId, snapshotId: vp.snapshotId,
                        sdTerminal: true, sdResolution: vp.sdResolution,
                        resolutionDeleteOpId: vp.resolutionDeleteOpId,
                        resolvedServerRev: vp.resolvedServerRev } };
  }

  /* ================= ★★STORE1b (GPT #127-SG Q2/Q4): device-free の verified 許可 ======================
   * ・証拠（proof）は STORE1b が 1 回の「この端末から消す」の中で作り、store1Arm で登録する。登録はメモリだけ・同時に 1 件だけ。
   *   登録時に凍結した写しを返し、deletePolicy はその写しと同一（===）の proof だけを受け付ける（他のコードが作った proof は通らない）。
   * ・store1Disarm で必ず捨てる（STORE1b は finally で呼ぶ）。TTL 120 秒を過ぎた proof も通らない。
   * ・許すのは: proof の keys に載っている exact key ∧ 今の値が計画時の値と 1 文字も違わない ∧ そのキーが KEY1 の完全一致で
   *   proof の物語のもの ∧ 分類が生セーブ本体・サイドストア（snapshot・控え・共有画像は不可）∧ この端末の meta に墓標がある。
   * ・何も消さない・何も書かない（判断だけ）。kill v292DfixSTORE1Off='1' のときは常に拒否。 */
  var S1_INTENT = 'device-free', S1_TTL_MS = 120000, S1_ID_RE = /^s[0-9a-z]{8,10}$/, s1Armed = null;
  function s1Freeze(o){ if (o && typeof o === 'object'){ Object.keys(o).forEach(function(k){ s1Freeze(o[k]); }); Object.freeze(o); } return o; }
  function store1Arm(proof){
    if (lsg('v292DfixSTORE1Off') === '1') return null;
    if (!proof || typeof proof !== 'object' || proof.kind !== 'STORE1') return null;
    var c = null; try { c = JSON.parse(JSON.stringify(proof)); } catch(e){ return null; }
    s1Armed = s1Freeze(c);
    return s1Armed;
  }
  function store1Disarm(){ s1Armed = null; }
  function store1Authorization(req, c){
    function no(why){ return { ok:false, why:why }; }
    if (lsg('v292DfixSTORE1Off') === '1') return no('store1-off');
    var K1 = key1(); if (!K1) return no('key1-unavailable');
    var p = req.store1Proof;
    if (!p || !s1Armed || p !== s1Armed) return no('proof-not-armed');
    if (p.v !== 2 || p.kind !== 'STORE1' || typeof p.runId !== 'string' || !p.runId) return no('proof-shape');
    var sid = String(p.storyId == null ? '' : p.storyId);
    if (!S1_ID_RE.test(sid) || KEY1_LEGACY[sid]) return no('proof-story-shape');
    if (typeof p.accountId !== 'string' || !p.accountId || p.accountIdAfter !== p.accountId) return no('proof-account');
    if (p.serverDeleted !== true) return no('proof-not-deleted');
    if (p.authority !== 'shadow' && p.authority !== 'canonical') return no('proof-authority');
    if (typeof p.serverRev !== 'number' || !isFinite(p.serverRev) || p.serverRev < 1) return no('proof-rev');
    if (p.serverBodyHeld !== true) return no('proof-server-body-not-held');
    /* ★STORE1c (GPT #127-SI R1②): 端末のターンが全部、同じ内容でサーバーの行にあると STORE1b が同じ実行の中で確かめたこと */
    if (p.contentMatched !== true) return no('proof-content-not-matched');
    /* ★ZT1（laneSAVE1・既定 OFF）: 0 ターンの墓標は、STORE1b がサーバーの墓標 hash と端末の全体（projectionV2）の一致を確かめたときだけ */
    /* ★ALLON-B: ZT1 は全員の既定 ON（kill v292DfixZT1Off が勝つ） */
    var zt1 = (p.zeroTurnProven === true && lsg('v292DfixZT1Off') !== '1' && p.serverTurns === 0 && p.localTurns === 0);
    if (typeof p.localTurns !== 'number' || !(p.localTurns >= 0) || Math.floor(p.localTurns) !== p.localTurns ||
        typeof p.serverTurns !== 'number' || !(p.serverTurns >= 1 || zt1) || p.serverTurns < p.localTurns) return no('proof-content-not-matched');
    var at = p.issuedAt, now = Date.now();
    if (typeof at !== 'number' || !isFinite(at) || at <= 0) return no('proof-timestamp-invalid');
    if (now - at < 0) return no('proof-timestamp-future');
    if (now - at > S1_TTL_MS) return no('proof-stale');
    var k = String(req.key == null ? '' : req.key);
    if (k !== 'chr6_slot_' + sid && !K1.belongs(k, sid)) return no('key-not-story');
    var so = K1.storyOf(k);
    if (!so || so.kind === 'snapshot' || so.kind === 'vault' || so.kind === 'rescue') return no('key-kind-not-allowed');
    if (!c || String(c.slotId) !== sid) return no('class-slot-mismatch');
    /* 本体を消した後のサイドキー・同期の印は「生きていない物語」のキーとして review（side-store-not-live）か、
       旧 id 形（_sm…）なら orphan-side-store（releasable）に分類される。どちらも proof の exact key のときだけ。 */
    if (!((c.protection === 'hard' && (c.family === 'live-story' || c.family === 'live-side-store')) ||
          (c.protection === 'review' && c.family === 'side-store-not-live') ||
          (c.protection === 'releasable' && c.family === 'orphan-side-store'))) return no('class-not-allowed');
    var it = null, ks = p.keys;
    if (Object.prototype.toString.call(ks) !== '[object Array]') return no('proof-keys-missing');
    for (var i = 0; i < ks.length; i++){ if (ks[i] && ks[i].key === k){ it = ks[i]; break; } }
    if (!it) return no('key-not-in-proof');
    var raw = (req.value !== undefined) ? req.value : lsg(k);
    if (raw == null) return no('value-missing');
    if (typeof it.value !== 'string' || raw !== it.value) return no('value-changed');
    var hv = hash(raw);
    if (raw.length !== it.bytes || hv !== it.hash) return no('value-changed');
    if (!metaTombstoneExists(sid)) return no('no-meta-tombstone');
    if (!tombstoneReady()) return no('tombstone-barrier-not-ready');
    return { ok:true, binding: { key: k, bytes: raw.length, hash: hv, storyId: sid, runId: p.runId, serverRev: p.serverRev } };
  }

  /* ================= ★DISCARD1: device-discard の verified 許可（メモリだけ・同時に 1 件・TTL 120 秒） ======================
   * store1Authorization と同じ形の確かめ（exact key・計画時の値・KEY1 でその物語のもの・snapshot / Vault / rescue は不可・分類・meta の墓標・墓標の関所）。
   * 違いは「サーバーが本文を持つ／内容が一致する」を求めないこと（Owner が元に戻せなくてよいと承認した写しだけ）。代わりに ack の文字列が要る。
   * kill: v292DfixDISCARD1Off='1' / v292DfixSTORE1Off='1' → 常に拒否。 */
  var D1_INTENT = 'device-discard', D1_ACK = 'OWNER-ACK-20261115', d1Armed = null;
  function discard1Off(){ return lsg('v292DfixDISCARD1Off') === '1' || lsg('v292DfixSTORE1Off') === '1'; }
  function discard1Arm(proof){
    if (discard1Off()) return null;
    if (!proof || typeof proof !== 'object' || proof.kind !== 'DISCARD1' || proof.ack !== D1_ACK) return null;
    var c = null; try { c = JSON.parse(JSON.stringify(proof)); } catch(e){ return null; }
    d1Armed = s1Freeze(c);
    return d1Armed;
  }
  function discard1Disarm(){ d1Armed = null; }
  function discard1Authorization(req, c){
    function no(why){ return { ok:false, why:why }; }
    if (discard1Off()) return no('discard-off');
    var K1 = key1(); if (!K1) return no('key1-unavailable');
    var p = req.discard1Proof;
    if (!p || !d1Armed || p !== d1Armed) return no('proof-not-armed');
    if (p.v !== 1 || p.kind !== 'DISCARD1' || p.ack !== D1_ACK || typeof p.runId !== 'string' || !p.runId) return no('proof-shape');
    var sid = String(p.storyId == null ? '' : p.storyId);
    if (!S1_ID_RE.test(sid) || KEY1_LEGACY[sid]) return no('proof-story-shape');
    if (typeof p.accountId !== 'string' || !p.accountId || p.accountIdAfter !== p.accountId) return no('proof-account');
    if (p.serverDeleted !== true) return no('proof-not-deleted');
    if (p.authority !== 'shadow' && p.authority !== 'canonical') return no('proof-authority');
    if (typeof p.serverRev !== 'number' || !isFinite(p.serverRev) || p.serverRev < 1) return no('proof-rev');
    var at = p.issuedAt, now = Date.now();
    if (typeof at !== 'number' || !isFinite(at) || at <= 0) return no('proof-timestamp-invalid');
    if (now - at < 0) return no('proof-timestamp-future');
    if (now - at > S1_TTL_MS) return no('proof-stale');
    var k = String(req.key == null ? '' : req.key);
    if (k !== 'chr6_slot_' + sid && !K1.belongs(k, sid)) return no('key-not-story');
    var so = K1.storyOf(k);
    if (!so || so.kind === 'snapshot' || so.kind === 'vault' || so.kind === 'rescue') return no('key-kind-not-allowed');   /* 同期の印 f781g は消す（STORE1b と同じ）。f911 / f697p は計画に入らず、d1Local が先に止める */
    if (!c || String(c.slotId) !== sid) return no('class-slot-mismatch');
    if (!((c.protection === 'hard' && (c.family === 'live-story' || c.family === 'live-side-store')) ||
          (c.protection === 'review' && c.family === 'side-store-not-live') ||
          (c.protection === 'releasable' && c.family === 'orphan-side-store'))) return no('class-not-allowed');
    var it = null, ks = p.keys;
    if (Object.prototype.toString.call(ks) !== '[object Array]') return no('proof-keys-missing');
    for (var i = 0; i < ks.length; i++){ if (ks[i] && ks[i].key === k){ it = ks[i]; break; } }
    if (!it) return no('key-not-in-proof');
    var raw = (req.value !== undefined) ? req.value : lsg(k);
    if (raw == null) return no('value-missing');
    if (typeof it.value !== 'string' || raw !== it.value) return no('value-changed');
    var hv = hash(raw);
    if (raw.length !== it.bytes || hv !== it.hash) return no('value-changed');
    if (!metaTombstoneExists(sid)) return no('no-meta-tombstone');
    if (!tombstoneReady()) return no('tombstone-barrier-not-ready');
    return { ok:true, binding: { key: k, bytes: raw.length, hash: hv, storyId: sid, runId: p.runId, serverRev: p.serverRev } };
  }
  /* ================= ★EVICT1: device-evict の verified 許可（メモリだけ・同時に 1 件・TTL 120 秒） ======================
   * 対象は「生きている物語」（meta にその id の生きた行がちょうど 1 行・墓標なし）。store1Authorization と同じ形の確かめ
   * （exact key・計画時の値・KEY1 でその物語のもの・snapshot / Vault / rescue / 未送信の印は不可・分類）に加えて、proof が次を言っていること:
   *   サーバーの行が生きている（deleted でない）・authority が canonical・locked でない・schema 2（開く時に fix705 が取り直せる形）・
   *   ターン数が同じで全ターンの内容が一致・端末の全体の hash がサーバーの hash と一致・同期の印が CLEAN でその版がサーバーの版と同じ。
   * 何も消さない・何も書かない（判断だけ）。ON: v292DfixEVICT1On='1'（試験用の鍵）か、アカウントで決まる ON（下の evict1Acct）。kill: v292DfixEVICT1Off='1' / v292DfixSTORE1Off='1' → 常に拒否。 */
  var E1_INTENT = 'device-evict', E1_HEX64 = /^[0-9a-f]{64}$/, e1Armed = null;
  /* ★EVICT1 第 2 段（GPT #127-YW）: 端末の鍵が無くても、アカウントで決まる ON。この page の /api/auth/me の答え（fix893.serverMe()・メモリだけ）が
     entitlement 'owner'・status 'active' のアカウント（STORE1b の EV_AUTO_ALL〔__v292DfixSTORE1b.evictAutoAll〕が true のときは、答えのある active のアカウント全部）。
     返り値 = そのアカウント id / null（答えが無い・読めない・owner でない → OFF）。kill（v292DfixEVICT1Off / v292DfixSTORE1Off）は今までどおり先に勝つ。
     鍵も owner も無いアカウントでは今までと同じ（常に拒否）。 */
  function evict1Acct(){
    try {
      var A = window.__v292Dfix893, me = (A && typeof A.serverMe === 'function') ? A.serverMe() : null;
      if (!me || me.accountId == null || String(me.accountId) === '' || me.status !== 'active') return null;
      if (me.entitlement === 'owner') return String(me.accountId);
      var S = window.__v292DfixSTORE1b;
      return (S && S.evictAutoAll === true) ? String(me.accountId) : null;
    } catch(e){ return null; }
  }
  function evict1On(){ if (lsg('v292DfixSTORE1Off') === '1' || lsg('v292DfixEVICT1Off') === '1') return false; return lsg('v292DfixEVICT1On') === '1' || evict1Acct() != null; }
  function evict1Arm(proof){
    if (!evict1On()) return null;
    if (!proof || typeof proof !== 'object' || proof.kind !== 'EVICT1') return null;
    var c = null; try { c = JSON.parse(JSON.stringify(proof)); } catch(e){ return null; }
    e1Armed = s1Freeze(c);
    return e1Armed;
  }
  function evict1Disarm(){ e1Armed = null; }
  /* ★ARCHIVE1（GPT #127-ZE・第 1 段・既定 OFF）: 端末だけの控え（物語の分かる chr6_bk_guard_／chr6_bk_saveto_ と __gen_chr6_slot_）を IndexedDB へ移した後、
     localStorage の原本を消す専用の許可。intent 'archive-move' のときだけ見る（ほかの intent の判断は 1 行も変わらない）。
     ARCHIVE1 が同じ実行の中で「IndexedDB に書く → 読み戻して sha256・長さが原本と一致」を確かめてから archive1Arm で登録した proof の exact key・
     その時の値（長さと fnv）だけを許す。60 秒より古い proof・アカウントの違い・生きた行がちょうど 1 行でない物語は断る。kill: v292DfixARCHIVE1Off='1' / v292DfixSTORE1Off='1'。 */
  var A1_INTENT = 'archive-move', A1_TTL_MS = 60000, A1_HEX64 = /^[0-9a-f]{64}$/, a1Armed = null;
  function a1Fnv(str){ var h = 0x811c9dc5; for (var i = 0; i < str.length; i++){ h ^= str.charCodeAt(i); h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0; } return h.toString(16) + '-' + str.length; }   /* fix569 の fnv と同じ */
  function a1KeyOk(k, sid){
    if (k === '__gen_chr6_slot_' + sid) return 'gen';
    var m = /^chr6_bk_(guard|saveto)_chr6_slot_([0-9a-z]+)_(\d{10,16})$/.exec(k);
    return (m && m[2] === sid) ? 'bk' : null;
  }
  function archive1Acct(){
    try { var A = window.__v292Dfix893, me = (A && typeof A.serverMe === 'function') ? A.serverMe() : null;
      if (!me || me.accountId == null || String(me.accountId) === '' || me.status !== 'active') return null; return String(me.accountId); } catch(e){ return null; }
  }
  function archive1Arm(proof){
    if (lsg('v292DfixSTORE1Off') === '1' || lsg('v292DfixARCHIVE1Off') === '1') return null;
    if (!proof || typeof proof !== 'object' || proof.kind !== 'ARCHIVE1') return null;
    var c = null; try { c = JSON.parse(JSON.stringify(proof)); } catch(e){ return null; }
    a1Armed = s1Freeze(c);
    return a1Armed;
  }
  function archive1Disarm(){ a1Armed = null; }
  /* proof と key の判定（値以外）。null＝よい / 理由。deletePolicy と、fix569 の scopedProtection の両方が使う（どちらか片方だけ呼ばれても同じ条件） */
  function a1Core(p, k){
    if (lsg('v292DfixSTORE1Off') === '1' || lsg('v292DfixARCHIVE1Off') === '1') return 'archive-off';
    if (!p || !a1Armed || p !== a1Armed) return 'proof-not-armed';
    if (p.v !== 1 || p.kind !== 'ARCHIVE1') return 'proof-shape';
    var sid = String(p.storyId == null ? '' : p.storyId);
    if (!S1_ID_RE.test(sid) || KEY1_LEGACY[sid]) return 'proof-story-shape';
    if (k !== p.key || !a1KeyOk(k, sid)) return 'key-not-in-proof';
    if (p.idbVerified !== true || !A1_HEX64.test(String(p.sha256 || '')) || !A1_HEX64.test(String(p.idbSha256 || ''))) return 'proof-not-verified';
    if (typeof p.armedAt !== 'number' || !(Date.now() - p.armedAt >= 0 && Date.now() - p.armedAt <= A1_TTL_MS)) return 'proof-expired';
    var acct = archive1Acct(); if (!acct || p.accountId !== acct) return 'proof-account';
    if (typeof p.bytes !== 'number' || typeof p.fnv !== 'string') return 'proof-shape';
    if (!metaLiveOnly(sid)) return 'not-live-story';
    return null;
  }
  function archive1Authorization(req){
    function no(why){ return { ok:false, why:why }; }
    var p = req.archive1Proof, k = String(req.key == null ? '' : req.key);
    var w = a1Core(p, k); if (w) return no(w);
    if (typeof req.value !== 'string' || req.value.length !== p.bytes || a1Fnv(req.value) !== p.fnv) return no('value-changed');
    return { ok:true, binding: { storyId: String(p.storyId), key: k, kind: 'ARCHIVE1' } };
  }
  /* meta にその id の生きた行がちょうど 1 行・墓標（deleted / deleteOpId / deletedAt / serverTombstone のどれか）の行が 0 */
  function metaLiveOnly(slotId){
    try {
      var a = JSON.parse(lsg('chr6_slots_meta') || '[]');
      if (!Array.isArray(a)) return false;
      var live = 0;
      for (var i = 0; i < a.length; i++){
        var e = a[i];
        if (!e || String(e.id) !== String(slotId)) continue;
        if (e.deleted === true || e.deleted || e.deleteOpId != null || e.deletedAt != null || e.serverTombstone != null) return false;
        live++;
      }
      return live === 1;
    } catch(e){ return false; }
  }
  /* ★BKLESS1B（GPT #127-ZQ: 合成の試験だけ GO・本物の削除は HOLD）: 生きている物語の古い上書き前の控え（fix490 の chr6_bk_guard_ / chr6_bk_saveto_）のうち、
     BKLESS1B が「端末の中で計算した V2 hash ＝ クラウドの版（listhistory の serverHash か、CLEAN の印の fingerprint）」と確かめた 1 本だけを消す専用の許可。
     intent 'bkless1b-release' のときだけ見る（ほかの intent の判断は 1 行も変わらない）。BKLESS1B が同じ実行の中で bkless1bArm で登録した proof の exact key・
     その時の値（長さと fnv）だけを許す。60 秒より古い proof・アカウントの違い・生きた行がちょうど 1 行でない物語・本体 chr6_slot_<id> が無い物語（＝控えが唯一の写し）は断る。
     kill: v292DfixBKLESS1BOff='1' / v292DfixBKLESS1Off='1'。段階 B（BKB_DELETE_GO）は false のまま。★PRUNE1（Owner 裁定 2026-12-03・BKB_PRUNE_GO=true）で本番の HOME の自動の回がここへ来る。
     ★PRUNE1 r3（独立レビュー L3）: b2:true でない proof は、proof.hash が今の同期の印（v292Dfix402_f781g_<id>）の CLEAN・送信中なし・storyId 一致の
     lastConfirmed.fingerprint と同じときだけ許す（違う・読めない → 'proof-not-clean'）。 */
  var B1B_INTENT = 'bkless1b-release', B1B_TTL_MS = 60000, b1bArmed = null;
  var B1B_KEY_RE = /^chr6_bk_(guard|saveto)_(?:chr6_slot_)?([0-9a-z]+)_(\d{10,16})$/;
  /* ★PRUNE1 r4（Owner 決定 B・2026-12-03 21:03）: BKLESS1B の kind 'pull' と同じ形だけ（HOME の置き換え前 chr6_bk_home_pull_ahead_<ts>_chr6_slot_<id>・
     fix469 / fix489 の話者の補正の前 chr6_bk_fix469_chr6_slot_<id> / chr6_bk_fix489_chr6_slot_<id>）。proof.pull === true かつ b2 でない proof のときだけ・同じ物語 id。
     ほかの形のキーは proof.pull があれば断る（取り違えない）。L3（印の fingerprint）はそのまま */
  var B1B_PULL_RE = /^chr6_bk_(?:home_pull_ahead_(\d{10,16})_|fix469_|fix489_)chr6_slot_([0-9a-z]+)$/;
  function b1bOff(){ return lsg('v292DfixBKLESS1BOff') === '1' || lsg('v292DfixBKLESS1Off') === '1'; }
  function b1bKeyOk(k, sid, p){
    var mp = B1B_PULL_RE.exec(String(k));
    if (mp) return !!(mp[2] === sid && p && p.pull === true && p.b2 !== true);
    if (p && p.pull !== undefined) return false;
    var m = B1B_KEY_RE.exec(String(k)); return !!(m && m[2] === sid); }
  function bkless1bArm(proof){
    if (b1bOff()) return null;
    try { var BB = window.__v292DfixBKLESS1B; if (!BB) return null;
      var okB = typeof BB.deleteOn === 'function' && BB.deleteOn() === true;   /* ★独立レビュー 低 2: BKLESS1B の削除の段階（BKB_DELETE_GO）が開いていなければ登録しない */
      /* ★BKLESS1B r2（段階 B2・GPT #127-ZR）: proof に b2:true（クラウドへ預けて読み戻した控え）のときだけ、B2 の関門（BKB2_GO＋試験の鍵＝その物語 id）でも登録できる */
      var okB2 = !okB && !!proof && typeof proof === 'object' && proof.b2 === true && typeof BB.b2On === 'function' && BB.b2On(String(proof.storyId == null ? '' : proof.storyId)) === true;
      if (!okB && !okB2) return null; } catch(eB){ return null; }
    if (!proof || typeof proof !== 'object' || proof.kind !== 'BKLESS1B') return null;
    var c = null; try { c = JSON.parse(JSON.stringify(proof)); } catch(e){ return null; }
    b1bArmed = s1Freeze(c);
    return b1bArmed;
  }
  function bkless1bDisarm(){ b1bArmed = null; }
  function b1bCore(p, k){
    if (b1bOff()) return 'bkless1b-off';
    if (p && p.b2 === true && lsg('v292DfixBKLESS1B2Off') === '1') return 'bkless1b2-off';   /* ★BKLESS1B r2: B2 だけの kill */
    if (!p || !b1bArmed || p !== b1bArmed) return 'proof-not-armed';
    if (p.v !== 1 || p.kind !== 'BKLESS1B') return 'proof-shape';
    var sid = String(p.storyId == null ? '' : p.storyId);
    if (!S1_ID_RE.test(sid) || KEY1_LEGACY[sid]) return 'proof-story-shape';
    if (k !== p.key || !b1bKeyOk(k, sid, p)) return 'key-not-in-proof';
    if (p.covered !== true || !A1_HEX64.test(String(p.hash || ''))) return 'proof-not-covered';
    if (p.b2 !== true){ var mk = null; try { mk = JSON.parse(lsg('v292Dfix402_f781g_' + sid)); } catch(eM){ mk = null; }   /* ★PRUNE1 r3（L3） */
      var lc = mk && typeof mk === 'object' ? mk.lastConfirmed : null;
      if (!mk || String(mk.state || '') !== 'CLEAN' || mk.inFlightSave || String(mk.storyId) !== sid || !lc || lc.fingerprint !== p.hash) return 'proof-not-clean'; }
    if (typeof p.armedAt !== 'number' || !(Date.now() - p.armedAt >= 0 && Date.now() - p.armedAt <= B1B_TTL_MS)) return 'proof-expired';
    var acct = archive1Acct(); if (!acct || p.accountId !== acct) return 'proof-account';
    if (typeof p.bytes !== 'number' || typeof p.fnv !== 'string') return 'proof-shape';
    if (!metaLiveOnly(sid)) return 'not-live-story';
    if (lsg('chr6_slot_' + sid) == null) return 'story-body-missing';
    return null;
  }
  function bkless1bAuthorization(req){
    function no(why){ return { ok:false, why:why }; }
    var p = req.bkless1bProof, k = String(req.key == null ? '' : req.key);
    var w = b1bCore(p, k); if (w) return no(w);
    if (typeof req.value !== 'string' || req.value.length !== p.bytes || a1Fnv(req.value) !== p.fnv) return no('value-changed');
    return { ok:true, binding: { storyId: String(p.storyId), key: k, kind: 'BKLESS1B' } };
  }
  function evict1Authorization(req, c){
    function no(why){ return { ok:false, why:why }; }
    if (!evict1On()) return no('evict-off');
    var K1 = key1(); if (!K1) return no('key1-unavailable');
    var p = req.evict1Proof;
    if (!p || !e1Armed || p !== e1Armed) return no('proof-not-armed');
    if (p.v !== 1 || p.kind !== 'EVICT1' || typeof p.runId !== 'string' || !p.runId) return no('proof-shape');
    var sid = String(p.storyId == null ? '' : p.storyId);
    if (!S1_ID_RE.test(sid) || KEY1_LEGACY[sid]) return no('proof-story-shape');
    if (typeof p.accountId !== 'string' || !p.accountId || p.accountIdAfter !== p.accountId) return no('proof-account');
    if (lsg('v292DfixEVICT1On') !== '1' && p.accountId !== evict1Acct()) return no('proof-account');   /* ★第 2 段: 鍵なし（アカウントで決まる ON）のときは、proof のアカウント＝いまの答えのアカウント */
    if (p.serverDeleted !== false) return no('proof-server-not-live');
    if (p.authority !== 'canonical') return no('proof-authority');
    if (p.serverLocked !== false) return no('proof-locked');
    if (p.recordSchema !== 2) return no('proof-schema');
    if (typeof p.serverRev !== 'number' || !isFinite(p.serverRev) || p.serverRev < 1) return no('proof-rev');
    if (p.serverBodyHeld !== true) return no('proof-server-body-not-held');
    if (typeof p.localTurns !== 'number' || Math.floor(p.localTurns) !== p.localTurns || !(p.localTurns >= 1)) return no('proof-content-not-matched');
    if (typeof p.serverHash !== 'string' || !E1_HEX64.test(p.serverHash)) return no('proof-hash-not-matched');
    if (p.stale === true) {
      /* ★EVICT1 r6e STALE1（kill v292DfixEVSTALE1Off＝この形を断る）: 端末の写しがサーバーより古い。同期の印は CLEAN で版 markerRev を確かめ済み・
         端末の中身の hash＝その版の hash（markerHashMatched）・サーバーはそれより新しく生きている → 端末にしか無いものは無い（開けば新しい版に置き換わる写し）。 */
      if (lsg('v292DfixEVSTALE1Off') === '1') return no('proof-stale-off');
      if (p.markerClean !== true || typeof p.markerRev !== 'number' || !isFinite(p.markerRev) || !(p.markerRev >= 1) || !(p.serverRev > p.markerRev)) return no('proof-marker');
      if (p.markerHashMatched !== true || typeof p.markerHash !== 'string' || !E1_HEX64.test(p.markerHash)) return no('proof-hash-not-matched');
      if (typeof p.serverTurns !== 'number' || !(p.serverTurns >= 1)) return no('proof-server-body-not-held');
    } else {
      if (p.contentMatched !== true || p.serverTurns !== p.localTurns) return no('proof-content-not-matched');
      if (p.hashMatched !== true) return no('proof-hash-not-matched');
      if (p.markerClean !== true || p.markerRev !== p.serverRev || p.markerHash !== p.serverHash) return no('proof-marker');
    }
    var at = p.issuedAt, now = Date.now();
    if (typeof at !== 'number' || !isFinite(at) || at <= 0) return no('proof-timestamp-invalid');
    if (now - at < 0) return no('proof-timestamp-future');
    if (now - at > S1_TTL_MS) return no('proof-stale');
    var k = String(req.key == null ? '' : req.key);
    if (k !== 'chr6_slot_' + sid && !K1.belongs(k, sid)) return no('key-not-story');
    var so = K1.storyOf(k);
    if (!so || so.kind === 'snapshot' || so.kind === 'vault' || so.kind === 'rescue') return no('key-kind-not-allowed');
    if (so.kind === 'sync' && k !== 'v292Dfix402_f781g_' + sid) return no('key-kind-not-allowed');   /* 未送信の印（f911 / f697p）は消さない。消してよい同期の印は CLEAN の f781g だけ */
    if (!c || String(c.slotId) !== sid) return no('class-slot-mismatch');
    if (!((c.protection === 'hard' && (c.family === 'live-story' || c.family === 'live-side-store')) ||
          (c.protection === 'review' && c.family === 'side-store-not-live') ||
          (c.protection === 'releasable' && c.family === 'orphan-side-store'))) return no('class-not-allowed');
    var it = null, ks = p.keys;
    if (Object.prototype.toString.call(ks) !== '[object Array]') return no('proof-keys-missing');
    for (var i = 0; i < ks.length; i++){ if (ks[i] && ks[i].key === k){ it = ks[i]; break; } }
    if (!it) return no('key-not-in-proof');
    var raw = (req.value !== undefined) ? req.value : lsg(k);
    if (raw == null) return no('value-missing');
    if (typeof it.value !== 'string' || raw !== it.value) return no('value-changed');
    var hv = hash(raw);
    if (raw.length !== it.bytes || hv !== it.hash) return no('value-changed');
    if (!metaLiveOnly(sid)) return no('meta-not-live-only');   /* 墓標のある物語・一覧に無い物語はこの許可では消さない（削除済みは device-free の仕事） */
    if (!tombstoneReady()) return no('tombstone-barrier-not-ready');
    return { ok:true, binding: { key: k, bytes: raw.length, hash: hv, storyId: sid, runId: p.runId, serverRev: p.serverRev } };
  }

  /* ================= ★DISCARD2: snapshot-discard の verified 許可（メモリだけ・同時に 1 件・TTL 120 秒） ======================
   * 許すのは: proof の keys に載った exact key ∧ KEY1 で kind 'snapshot' かつ id がその物語に完全一致 ∧ その物語の本体 chr6_slot_<id> が無い
   *   ∧ manifest（chr6_snap_）なら値の slotId と id がその物語・その鍵 ∧ 今の値が計画時の値と同じ ∧ meta の墓標 ∧ 墓標の関所。
   * __gen_・chr6_bk_・本体・サイドストアはどれも kind が snapshot でないので通らない。kill: v292DfixDISCARD2Off='1' / v292DfixSTORE1Off='1'。 */
  var D2_INTENT = 'snapshot-discard', d2Armed = null;
  function discard2Off(){ return lsg('v292DfixDISCARD2Off') === '1' || lsg('v292DfixSTORE1Off') === '1'; }
  function discard2Arm(proof){
    if (discard2Off()) return null;
    if (!proof || typeof proof !== 'object' || proof.kind !== 'DISCARD2' || proof.ack !== D1_ACK) return null;
    var c = null; try { c = JSON.parse(JSON.stringify(proof)); } catch(e){ return null; }
    d2Armed = s1Freeze(c);
    return d2Armed;
  }
  function discard2Disarm(){ d2Armed = null; }
  function d2BodyPresent(sid){ var ks = keys(); for (var i = 0; i < ks.length; i++) if (ks[i] === 'chr6_slot_' + sid) return true; return false; }
  function discard2Authorization(req){
    function no(why){ return { ok:false, why:why }; }
    if (discard2Off()) return no('discard-off');
    var K1 = key1(); if (!K1) return no('key1-unavailable');
    var p = req.discard2Proof;
    if (!p || !d2Armed || p !== d2Armed) return no('proof-not-armed');
    if (p.v !== 1 || p.kind !== 'DISCARD2' || p.ack !== D1_ACK || typeof p.runId !== 'string' || !p.runId) return no('proof-shape');
    var sid = String(p.storyId == null ? '' : p.storyId);
    if (!S1_ID_RE.test(sid) || KEY1_LEGACY[sid]) return no('proof-story-shape');
    if (typeof p.accountId !== 'string' || !p.accountId || p.accountIdAfter !== p.accountId) return no('proof-account');
    if (p.serverDeleted !== true) return no('proof-not-deleted');
    if (p.authority !== 'shadow' && p.authority !== 'canonical') return no('proof-authority');
    if (typeof p.serverRev !== 'number' || !isFinite(p.serverRev) || p.serverRev < 1) return no('proof-rev');
    var at = p.issuedAt, now = Date.now();
    if (typeof at !== 'number' || !isFinite(at) || at <= 0) return no('proof-timestamp-invalid');
    if (now - at < 0) return no('proof-timestamp-future');
    if (now - at > S1_TTL_MS) return no('proof-stale');
    var k = String(req.key == null ? '' : req.key);
    var so = K1.storyOf(k);
    var genOk = !!(so && so.kind === 'gen' && so.id === sid && p.acGen === true && k === '__gen_chr6_slot_' + sid && lsg('v292DfixGEN1cOff') !== '1' && lsg('v292DfixGEN1cOn') === '1');   /* ★GEN1 r4 (c): AUTOCLEAN1 の proof・専用の On 鍵 */
    if (!genOk && (!so || so.kind !== 'snapshot' || so.id !== sid)) return no('key-not-story-snapshot');
    if (d2BodyPresent(sid)) return no('story-body-present');
    var it = null, ks = p.keys;
    if (Object.prototype.toString.call(ks) !== '[object Array]') return no('proof-keys-missing');
    for (var i = 0; i < ks.length; i++){ if (ks[i] && ks[i].key === k){ it = ks[i]; break; } }
    if (!it) return no('key-not-in-proof');
    var raw = (req.value !== undefined) ? req.value : lsg(k);
    if (raw == null) return no('value-missing');
    if (typeof it.value !== 'string' || raw !== it.value) return no('value-changed');
    var hv = hash(raw);
    if (raw.length !== it.bytes || hv !== it.hash) return no('value-changed');
    if (k.indexOf('chr6_snap_') === 0){ var m = null; try { m = JSON.parse(raw); } catch(e){ m = null; }
      if (!m || typeof m !== 'object' || String(m.slotId) !== sid || String(m.id) !== k) return no('manifest-owner-mismatch'); }
    if (!metaTombstoneExists(sid)) return no('no-meta-tombstone');
    if (!tombstoneReady()) return no('tombstone-barrier-not-ready');
    return { ok:true, binding: { key: k, bytes: raw.length, hash: hv, storyId: sid, runId: p.runId, serverRev: p.serverRev } };
  }
  /* ================= ★★PURGE1 段階 1: 完全削除の verified 許可（メモリだけ・同時に 1 件・TTL 120 秒） ======================
   * 許すのは: proof の keys に載った exact key ∧ KEY1 の完全一致でその物語のもの（snapshot・未送信の写し・世代を含む。chr6_storysess_ は不可）
   *   か、キー名に chr6_slot_<id> が丸ごと入った控え（chr6_bk_）∧ meta にその物語の墓標がある ∧ 墓標の関所が準備できている ∧
   *   full: 今の値が計画時の値と同じ（bytes・hash も）／blind: 値を受け取らない（req.value があれば断る）・proof.mode === 'blind'。
   * ・PURGE1 が OFF（v292DfixPURGE1On≠'1'・v292DfixPURGE1Off='1'・STORE1 の kill）のときは常に拒否。 */
  var P1_FULL = 'purge-full', P1_BLIND = 'purge-blind', p1Armed = null;
  function purge1On(){ return lsg('v292DfixPURGE1On') === '1' && lsg('v292DfixPURGE1Off') !== '1' && lsg('v292DfixSTORE1Off') !== '1'; }
  function purge1Arm(proof){
    if (!purge1On()) return null;
    if (!proof || typeof proof !== 'object' || proof.kind !== 'PURGE1') return null;
    var c = null; try { c = JSON.parse(JSON.stringify(proof)); } catch(e){ return null; }
    p1Armed = s1Freeze(c);
    return p1Armed;
  }
  function purge1Disarm(){ p1Armed = null; }
  function p1BkOwned(k, sid){ if (k.indexOf('chr6_bk_') !== 0) return false; var i = k.indexOf('chr6_slot_' + sid); if (i < 0) return false; var nx = k.charAt(i + 10 + sid.length); return !nx || !/[A-Za-z0-9]/.test(nx); }
  function purge1Authorization(req){
    function no(why){ return { ok:false, why:why }; }
    if (!purge1On()) return no('purge-off');
    var K1 = key1(); if (!K1) return no('key1-unavailable');
    var p = req.purge1Proof;
    if (!p || !p1Armed || p !== p1Armed) return no('proof-not-armed');
    if (p.v !== 1 || p.kind !== 'PURGE1' || typeof p.runId !== 'string' || !p.runId) return no('proof-shape');
    var blind = req.intent === P1_BLIND;
    if (p.mode !== (blind ? 'blind' : 'full')) return no('proof-mode');
    var sid = String(p.storyId == null ? '' : p.storyId);
    if (!S1_ID_RE.test(sid) || KEY1_LEGACY[sid]) return no('proof-story-shape');
    if (typeof p.accountId !== 'string' || !p.accountId || p.accountIdAfter !== p.accountId) return no('proof-account');
    if (p.serverDeleted !== true) return no('proof-not-deleted');
    if (p.authority !== 'shadow' && p.authority !== 'canonical') return no('proof-authority');
    if (typeof p.serverRev !== 'number' || !isFinite(p.serverRev) || p.serverRev < 1) return no('proof-rev');
    var at = p.issuedAt, now = Date.now();
    if (typeof at !== 'number' || !isFinite(at) || at <= 0) return no('proof-timestamp-invalid');
    if (now - at < 0) return no('proof-timestamp-future');
    if (now - at > S1_TTL_MS) return no('proof-stale');
    var k = String(req.key == null ? '' : req.key);
    var so = K1.storyOf(k), mine = (so && so.id === sid) || k === 'chr6_slot_' + sid;
    if (mine && so && so.kind === 'vault') return no('key-kind-not-allowed');
    if (!mine && !p1BkOwned(k, sid)) return no('key-not-story');
    var it = null, ks = p.keys;
    if (Object.prototype.toString.call(ks) !== '[object Array]') return no('proof-keys-missing');
    for (var i = 0; i < ks.length; i++){ if (ks[i] && ks[i].key === k){ it = ks[i]; break; } }
    if (!it) return no('key-not-in-proof');
    if (!metaTombstoneExists(sid)) return no('no-meta-tombstone');
    if (!tombstoneReady()) return no('tombstone-barrier-not-ready');
    if (blind){
      if (req.value !== undefined || it.value !== undefined) return no('blind-value-present');   /* 値を持ち込まない */
      return { ok:true, binding: { key: k, storyId: sid, runId: p.runId, serverRev: p.serverRev, blind: true } };
    }
    var raw = (req.value !== undefined) ? req.value : lsg(k);
    if (raw == null) return no('value-missing');
    if (typeof it.value !== 'string' || raw !== it.value) return no('value-changed');
    var hv = hash(raw);
    if (raw.length !== it.bytes || hv !== it.hash) return no('value-changed');
    return { ok:true, binding: { key: k, bytes: raw.length, hash: hv, storyId: sid, runId: p.runId, serverRev: p.serverRev } };
  }

  /* ================= ★★P0-B（GPT #127-SK）: 「この端末から消す」系の削除の保護判定を、名前と凍結した proof だけで決める ===========
   * 問題: fix569 tryDeleteExact は消すたびに protectedSet() を取り直し、その中で端末の**すべての** snapshot の目録・部品と控え（chr6_bk_）の
   *   値を読む（Vault で隠した物語のものも）。device-free（STORE1b r2）・purge-full / purge-blind（PURGE1）の 1 キーごとに起きていた。
   * ここでは、その 3 つの intent に限って、保護の判断を
   *   ①キー名（localStorage の列挙だけ。値は読まない）と ②fix562 に登録済みの凍結した proof（store1Arm / purge1Arm が返したもの）
   *   だけで決める。消す物語以外のキーの値は 1 本も読まない。
   * 同じ答えになる理由: protectedSet() が返す key は、inventory() の行（名前が chr6_bk_ で始まる）か snapshotsBySlot() の目録の id
   *   （名前が chr6_snap_ で始まる）だけ。だから、それ以外の名前のキーは protectedSet() に絶対に入らない ＝ 名前だけで「保護されない」と決まる
   *   （device-free が消す本体・サイドストア・同期の印は全部これ。r2 の答えと 1 件も変わらない）。
   *   chr6_bk_ / chr6_snap_ の名前は:
   *     device-free … store1Authorization がもともと断る形（snapshot・控え）。ここでも「保護」と答える（fail-closed）。
   *     purge-* …… その物語の本体 chr6_slot_<id> がまだある（名前で見る）なら「保護」（protectedSet より広く守る側）。
   *                本体が無ければ protectedSet はその物語の snapshot / 控えを守らない（liveSlots に入らない）。ただし
   *                full: 凍結した proof の値（＝今の値。fix569 が hash で照合する）から、目録の slotId・控えの包んだキー・丸ごと控え（ls）を見て、
   *                      ほかの生きている物語のものなら「保護」。丸ごと控えは常に「保護」（ほかの物語も入っている）。
   *                blind: 控えは常に「保護」（中身を見ないと丸ごと控えか分からない）。目録は名前の持ち主だけで決める。
   * ほかの intent（reclaim / retention / lifecycle-delete ほか）はこの関数を使わない（fix569 は今までどおり protectedSet() を取り直す）。
   * 返り値: { ok:true, protected:bool, why } ／ { ok:false, why }（判断できない＝fix569 は消さない）。何も書かない・何も消さない。
   * kill: fix569 側の localStorage v292DfixP0BOff='1'（今までの protectedSet() の読み方に戻る）。 */
  var P0B_INTENTS = { 'device-free':1, 'purge-full':1, 'purge-blind':1, 'device-discard':1, 'snapshot-discard':1, 'device-evict':1, 'archive-move':1, 'bkless1b-release':1 };   /* ★BKLESS1B */   /* ★ARCHIVE1 */   /* ★EVICT1 */   /* ★DISCARD2 */   /* ★DISCARD1: device-free と同じ名前だけの判断 */
  function p0bKeyNamed(k){ var ks = keys(); for (var i = 0; i < ks.length; i++) if (ks[i] === k) return true; return false; }
  function scopedProtection(req){
    function no(why){ return { ok:false, why:why }; }
    function yes(p, why){ return { ok:true, protected: !!p, why: why }; }
    req = req || {};
    var intent = String(req.intent || '');
    if (P0B_INTENTS[intent] !== 1) return no('intent-not-scoped');
    var K1 = key1(); if (!K1) return no('key1-unavailable');
    if (intent === A1_INTENT){   /* ★ARCHIVE1: proof の exact key（その物語の控え・世代の名前）だけ「保護しない」。ほかは全部「保護」 */
      var pa = a1Armed; if (!pa || typeof pa !== 'object' || pa.kind !== 'ARCHIVE1') return no('proof-not-armed');
      var ka = String(req.key == null ? '' : req.key), wa = a1Core(pa, ka);
      if (wa) return yes(true, 'archive-' + wa);
      var va = lsg(ka); if (typeof va !== 'string' || va.length !== pa.bytes || a1Fnv(va) !== pa.fnv) return yes(true, 'archive-value-changed');   /* proof の key（Vault を通った物語の控え）だけ読む */
      return yes(false, 'archived-verified'); }
    if (intent === B1B_INTENT){   /* ★BKLESS1B: proof の exact key（その物語の古い上書き前の控えの名前）だけ「保護しない」。ほかは全部「保護」 */
      var pb = b1bArmed; if (!pb || typeof pb !== 'object' || pb.kind !== 'BKLESS1B') return no('proof-not-armed');
      var kb = String(req.key == null ? '' : req.key), wb = b1bCore(pb, kb);
      if (wb) return yes(true, 'bkless1b-' + wb);
      var vb = lsg(kb); if (typeof vb !== 'string' || vb.length !== pb.bytes || a1Fnv(vb) !== pb.fnv) return yes(true, 'bkless1b-value-changed');   /* proof の key（Vault の判定を通った物語の控え）だけ読む */
      return yes(false, 'bkless1b-covered'); }
    var p = intent === S1_INTENT ? s1Armed : (intent === D1_INTENT ? d1Armed : (intent === D2_INTENT ? d2Armed : (intent === E1_INTENT ? e1Armed : p1Armed)));   /* ★EVICT1 */
    if (!p || typeof p !== 'object') return no('proof-not-armed');
    if (intent !== S1_INTENT && intent !== D1_INTENT && intent !== D2_INTENT && intent !== E1_INTENT && p.mode !== (intent === P1_BLIND ? 'blind' : 'full')) return no('proof-mode');
    var sid = String(p.storyId == null ? '' : p.storyId);
    if (!S1_ID_RE.test(sid) || KEY1_LEGACY[sid]) return no('proof-story-shape');
    var k = String(req.key == null ? '' : req.key);
    var it = null, ks = p.keys;
    if (Object.prototype.toString.call(ks) !== '[object Array]') return no('proof-keys-missing');
    for (var i = 0; i < ks.length; i++){ if (ks[i] && ks[i].key === k){ it = ks[i]; break; } }
    if (!it) return no('key-not-in-proof');
    var isBk = k.indexOf('chr6_bk_') === 0, isMan = k.indexOf('chr6_snap_') === 0;
    if (intent === D2_INTENT){   /* ★DISCARD2: その物語のスナップショットだけ・本体が無いときだけ「保護しない」。ほかは全部「保護」 */
      var so2 = K1.storyOf(k);
      var gen2 = !!(so2 && so2.kind === 'gen' && so2.id === sid && p.acGen === true && k === '__gen_chr6_slot_' + sid && lsg('v292DfixGEN1cOff') !== '1' && lsg('v292DfixGEN1cOn') === '1');   /* ★GEN1 r4 (c) */
      if (!gen2 && (!so2 || so2.kind !== 'snapshot' || so2.id !== sid)) return yes(true, 'not-this-story-snapshot');
      if (p0bKeyNamed('chr6_slot_' + sid)) return yes(true, 'story-body-present');
      if (isMan){ var m2 = null; try { m2 = JSON.parse(typeof it.value === 'string' ? it.value : 'null'); } catch(e){ m2 = null; } if (!m2 || String(m2.slotId) !== sid) return yes(true, 'manifest-owner-mismatch'); }
      return yes(false, 'snapshot-of-tombstoned-story'); }
    if (!isBk && !isMan) return yes(false, 'name-never-in-protected-set');
    if (intent === S1_INTENT || intent === D1_INTENT || intent === E1_INTENT) return yes(true, 'device-free-backup-or-snapshot');   /* ★EVICT1: 控え・スナップショットの名前は消さない */
    if (p0bKeyNamed('chr6_slot_' + sid)) return yes(true, 'story-body-present');
    var live = liveSlots();
    function liveOther(s){ return s != null && String(s) !== sid && live.indexOf(String(s)) >= 0; }
    if (isMan){
      var so = K1.storyOf(k);
      if (!so || so.id !== sid || so.kind !== 'snapshot') return yes(true, 'snapshot-not-this-story');
      if (intent === P1_BLIND) return yes(false, 'snapshot-of-tombstoned-story');
      var m = null; try { m = JSON.parse(typeof it.value === 'string' ? it.value : 'null'); } catch(e){ m = null; }
      if (m && typeof m === 'object' && m.slotId != null && String(m.slotId) !== sid && liveOther(m.slotId)) return yes(true, 'snapshot-of-live-story');
      return yes(false, 'snapshot-of-tombstoned-story');
    }
    /* chr6_bk_ */
    if (intent === P1_BLIND) return yes(true, 'blind-backup-kept');
    if (typeof it.value !== 'string') return yes(true, 'backup-value-unknown');
    var c = classify(it.value);
    if (c.kind === 'fullDump') return yes(true, 'full-dump');
    if (liveOther(slotFromKey(k, live))) return yes(true, 'backup-of-live-story');
    if (c.wrappedKey && liveOther(slotFromKey(c.wrappedKey, live))) return yes(true, 'backup-of-live-story');
    return yes(false, 'backup-of-tombstoned-story');
  }

  window.__v292Dfix562 = {
    off: off,
    report: report,
    inventory: inventory,
    snapshotOf: snapshotOf,
    sideStoreKeys: sideStoreKeys,
    liveSlots: liveSlots,
    batch: batch, perf: function(){ return { on: batchOn(), depth: KC.depth, runs: KC.runs, hit: KC.hit, liveHit: KC.liveHit }; },
    protectedSet: protectedSet,
    snapshotsBySlot: snapshotsBySlot,
    dryRun: dryRun,
    /* fix578(A3.1): 読取専用の汎用分類器。protectedSet() の意味は据え置き。 */
    classifyKey: classifyKey,
    deletePolicy: deletePolicy,
    /* ★STORE1b: device-free の証拠の登録・破棄（メモリだけ） */
    store1Arm: store1Arm, store1Disarm: store1Disarm,
    /* ★DISCARD1 */ discard1Arm: discard1Arm, discard1Disarm: discard1Disarm,
    /* ★DISCARD2 */ discard2Arm: discard2Arm, discard2Disarm: discard2Disarm,
    /* ★EVICT1（既定 OFF） */ evict1Arm: evict1Arm, evict1Disarm: evict1Disarm,
    /* ★ARCHIVE1（既定 OFF） */ archive1Arm: archive1Arm, archive1Disarm: archive1Disarm, _a1Fnv: a1Fnv,
    /* ★BKLESS1B（BKB_DELETE_GO=false で出荷） */ bkless1bArm: bkless1bArm, bkless1bDisarm: bkless1bDisarm,
    /* ★PURGE1 段階 1（既定 OFF） */
    purge1Arm: purge1Arm, purge1Disarm: purge1Disarm,
    /* ★P0-B: device-free / purge-* の保護判定（名前と凍結した proof だけ・値は読まない）。fix569 tryDeleteExact が使う */
    scopedProtection: scopedProtection,
    _hash: hash, _tsFromKey: tsFromKey, _slotFromKey: slotFromKey, _slotFromKeyOld: slotFromKeyOld, _familyOf: familyOf, _score: score
  };
  try { if (!off()) console.log(TAG, 'ready (read-only)'); } catch(e){}
})();
