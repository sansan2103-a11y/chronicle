// =====================================================================
// Chronicle TRPG - v292Dfix414: 身体・心理制約エンジン(重傷・解離・凍結の現実的コスト)
// ---------------------------------------------------------------------
// 設計書=設計書_fix414_身体心理制約エンジン_2026-07-10.md (Fable5)。案2採用=
//   fix333のcompileActorStates相当の導出をfix414内に流用拡張し、キャラ別の【制約】行を
//   keeper(fix379c __f379reg・prio2)で毎ターン注入する。<state>スキーマ・EMITは不変。
//   毎ターン store から導出し直すステートレス設計(蓄積・重複保存なし・新LSキーなし)。
// 責務: fix77=瞬間状態 / fix190=永続状態 / fix297=反応モード焼込 を維持し、fix414は
//   「導出と注入」のみ。fix333/77/297のファイル・関数は不触。Planner._extensionsは使わない。
// 既定ON(fix428/2026-07-12でON化)。全体OFF=v292Dfix414Off='1'。旧キv292Dfix414Onは不要(残存しても無害)。
// 検証口: window.__v292Dfix414x = { derive(name), preview(), status(), lastText() }。
//
// 2026-07-11 GPT-5.6監査E節根治(Opus4.8):
//   E-1 回復語の文単位「丸ごと除外」廃止→状態×極性判定(isRecoveryClause)。否定形/動作停止/
//       視覚の塞がりは除外しない。傷系名詞+回復語 だけを回復として除外(迷ったら残す=安全側)。
//   E-2 軽傷と機能不能を分離(不能=使用不可 / 裂傷のみ=低下・移動鈍い。浅い/掠りは制約なし)。
//   E-3 ハードキャップ(2名版でも300字超→1名→248字で区切り単位切詰め)。
//   E-4 対象限定(S.cast + 直近8ターン登場者のみ。storeの過去人物を除外)。
//   E-5 注入ヘッダを圧縮(~50字)。全体目標180字前後。
//
// 2026-07-11 GPT-5.6再監査G節根治(Opus4.8・過剰/過少マッチの部位混同を解消):
//   G-1 部位×状態を1マッチ単位で同時導出。matchAll+部位ローカル文脈(、/。/連体接続で境界)で
//       部位ごとに個別判定。「右手は無傷だが左腕は骨折して動かない」→左腕のみ使用不可。
//   G-2 LIGHT(浅い/軽い/擦り)判定を各部位マッチのローカル文脈に限定。文全体に効かせない。
//       「右手に浅い擦り傷、左腕は骨折」→右手は無制約・左腕は重い制約。
//   G-3 回復判定は「が、/しかし/一方/ものの/ただし/だが/けれど」で節分割してから節単位で実施。
//       「右腕の傷は塞がったが、左脚の裂傷は悪化」→左脚の制約は残す(右腕節だけ回復除外)。
//   G-4 「血の気が引いた」は回復扱いしない。回復=傷系主語×回復語の明確対応のみ
//       (出血が止まった/腫れが引いた/痛みが引いた/傷が塞がった 等)。
// =====================================================================
(function(){
  'use strict';
  if (window.__v292Dfix414) return; window.__v292Dfix414 = true;
  var TAG = '[v292Dfix414:constraint-engine]';

  // ★fix428(2026-07-12): 【既定ON化】(おしん承認)。fix426がfix417にしたのと同じ手口。
  //   旧: v292Dfix414On==='1' のときだけ有効(既定OFFプレビュー)。
  //   新: 既定ON。v292Dfix414Off==='1' で従来(注入なし)へ復帰。
  //   ※毎ターン textFn から呼ばれる=live評価(fix425 #5の教訓: 読込時に1回だけ評価しない)。
  //   ※旧キー v292Dfix414On が localStorage に残っていても無害(冗長なだけ)。
  function on(){ return !off(); }   // 既定ON・Off優先・毎回評価
  function off(){ try { return localStorage.getItem('v292Dfix414Off') === '1'; } catch(e){ return false; } }
  // ★NPCQ1-C2 OWNER CANARY: 拡張は「この画面のアカウントが owner かつ active」の時だけ。/auth/me の答え(fix893 serverMe)だけを信じ、毎回評価。
  //   未応答・ログアウト・匿名・beta・none・suspended・API不在・例外 = false(= 従来の挙動と完全に同じ)。v292DfixISO1 ownerNow / v292DfixRC1 ownerGate と同じ読み口。
  function npcqOwner(){ try { var A = window.__v292Dfix893; if(!A || typeof A.serverMe !== 'function') return false; var m = A.serverMe(); if(!(m && m.entitlement === 'owner' && m.status === 'active')) return false; var P = window.__v292Dfix886; if(P && P.api && typeof P.api.active === 'function' && P.api.active()) return false; return true; } catch(e){ return false; } }
  function widenOff(){ try { if(!npcqOwner()) return true; return localStorage.getItem('v292Dfix414WidenOff') === '1'; } catch(e){ return true; } }
  function store(){ try { return window.__v292Dfix77Store || {}; } catch(e){ return {}; } }
  function getS(){ try { return window.S || (0,eval)('typeof S!=="undefined" ? S : null'); } catch(e){ return null; } }

  // ---- 状態語彙(部位ローカル文脈で判定・/g無しで再利用可) --------------
  var DISABLE = /(動かな|使えな|ほぼ動か|上がらな|力が入らな|折れ|骨折|潰れ|貫通|骨.{0,3}露出|切断|失(く|っ|わ))/;
  var WOUND   = /(裂傷|深い傷|刺さ|刺され|えぐ|抉|裂け|えぐれ|大きな傷)/;
  var LIGHT   = /(浅|掠り|かすり|小さな|軽い擦|擦り傷|軽い傷|軽傷|かすり傷)/;
  /* ★FRZ1（laneFLOW2・2026-11-11・kill: localStorage v292DfixFRZ1Off='1' で従来と同じ。v292Dfix414Off='1' は fix414 全体を止める）:
     恐怖で「足が床に縫い付いたように動かない」等を DISABLE(/動かな/)＋足 で脚の負傷と読み、
     「走行不可・移動は支え必要」を出していた（laneFLOW1 実測 A T3・B2 T5。主人公の救出行動まで縛った）。
       ・脚の「走行不可」は、脚の近くにけがの語（骨折・捻挫・ひねった・腫れ・撃たれ 等）があるか、傷の欄に脚の傷があるときだけ。
         捻挫・ひねった・腫れ・脱臼・撃たれ は「動かない」が無くても走行不可（軽く・少し等なら「移動が鈍い」）。
       ・けがの無い「動かない」は、すくみ・硬直・縫い付く等の恐怖の語があれば「即応・機転は出ない」（既存 rank6）へ。無ければ何も付けない。
       ・「立てない・歩けない」も同じ扱い（腰が抜けて立てない＝恐怖）。
       ・人違い: 「ユイはサキの足首を…」のように、部位の直前が別の人物の「Xの」なら、その部位はこの人のものではない → 数えない。 */
  function offFRZ1(){ try { return localStorage.getItem('v292DfixFRZ1Off') === '1'; } catch(e){ return false; } }
  /* ★STATE3（laneSTATE3・2026-11-16・kill: localStorage v292DfixSTATE3Off='1' で従来と同じ。v292Dfix414Off='1' は fix414 全体を止める）:
     実走 SMOKE4 F1 T6: からだ「天井を見上げた姿勢で固まる」→ 規則 F が こころ＋からだ の「固ま」を恐怖の硬直と読み、無傷の権蔵に
     「即応・機転は出ない」（【制約】の見出しは「負傷者の行動には…」）。K6 T7〜T8: こころ「平静を装いきれない恐怖」→ widen の恐怖 1 語で同じ制約。
       1b（規則 F・全員）: 「固ま」「凍りつ」は こころ の値か、からだ の同じ節か こころ に恐怖の語（恐怖・怖・怯え・竦・すく・パニック・震え 等）があるとき、
           または「体が・全身が固ま」のときだけ数える（姿勢・表情の「固まる」は数えない）。ほかの語（解離・頭が真っ白・身がすく 等）は従来どおり。
       1c（widen・Owner だけ）: 恐怖を「押し殺す・こらえる・抑える・振り払う」、程度の軽い言い方（少し・かすか・わずか・平静を装いきれない・にじむ 等）は数えない。
           こころ・からだ が古い（fix192 STATEAGE1 の数え方で 2 ターン以上前＝「N ターン前の様子」）ときは、その値から恐怖の制約を新しく作らない。 */
  function offST3(){ try { return localStorage.getItem('v292DfixSTATE3Off') === '1'; } catch(e){ return false; } }
  /* ★FEAR1（laneFEAR1・2026-11-16・GPT #127-UB の A＋C・kill: localStorage v292DfixFEAR1Off='1' で従来と同じ・毎回評価）:
     A: Owner だけの widen の恐怖の判定は、恐怖の語（恐怖・怯え・パニック 等）があるだけでは「即応・機転」の制約を作らない。
        実際の機能の喪失が明示されたとき（動けない・立てない・声が出ない・頭が真っ白で何も考えられない・足がすくむ・腰が抜ける・
        判断できない・何もできない・体が言うことをきかない・過呼吸 等）だけ作る。表現が違っても機能の喪失なら候補にする（パニックの語の有無では決めない）。
        恐怖感そのものは fix77 の こころ（状態欄）に残る（ここでは触らない）。全員に効く規則（F・FRZ1・立てない）は前から機能の語で判定しているので変えない。
     C: 制約の文言の内部の言い方「即応・機転は出ない(型B/C)」を sys に出さず、平易な「とっさの判断や機転が利きにくい」にする（4 か所とも）。 */
  function offFEAR1(){ try { return localStorage.getItem('v292DfixFEAR1Off') === '1'; } catch(e){ return false; } }
  function t6F1(){ return offFEAR1() ? '即応・機転は出ない(型B/C)' : 'とっさの判断や機転が利きにくい'; }
  var FUNC_F1 = /(動けな|動けず|身動きが?(取れな|できな)|立てな|立ち上がれな|歩けな|足が(すく|竦)|足がもつれ|膝が(笑|崩れ|折れ)|腰が抜け|声が出な|声も出な|声にならな|言葉が出な|口がきけな|息ができな|息が吸えな|過呼吸|頭が真っ白|何も考えられな|考えがまとまらな|思考が止ま|判断(が|も)?(でき|つか)な|何もできな|体が言うことを(きか|聞か)な|手が震えて[^。、]{0,8}(でき|持て|つかめ|掴め|握れ)な|硬直|凍りついて|身がすく|すくんで動|竦んで動|泣きじゃく)/;
  var FUNC_NEG_F1 = /[^。、]{0,12}(わけではな|ことはな|くはな|ずに済|ほどではな)[^。、]*/g;
  var PSY_F1 = /(頭が真っ白|何も考えられな|考えがまとまらな|思考が止ま|判断(が|も)?(でき|つか)な|腰が抜け|足が(すく|竦)|身がすく|すくんで|竦んで|過呼吸|泣きじゃく)/;   /* それ自体が心理による機能の喪失 */
  var CTX_F1 = /(恐怖|怯え|おびえ|怖|パニック|恐慌|竦|すく|震え|戦慄|動揺|混乱|硬直|凍りつ)/;   /* 「動けない・声が出ない」等は、恐怖・動揺の文脈があるときだけ（縛られて動けない・喉のけが等は心理の制約にしない） */
  /* ★FEAR2 束（2026-11-16・SMOKE6 の実測）:
     ARM2: K6-D T11 の圭介に「拳使用不可」。fix850 が本文「拳を胸元まで上げたまま動かなくなった」を圭介の断片として渡し、規則 A が「拳＋動かな」を負傷と読んだ
       （FIX850A の動作の語は「を」の直後だけを見ていて「拳を胸元まで上げ」を外せなかった）。規則 A で、使用不可の根拠が「動かない」だけで、
       その人の からだ（fix850 の断片を含む）に負傷の語が無く、傷の欄も空のときは部位の使用不可を作らない。kill v292DfixARM2Off='1'。
     FEAR2: 「硬直」「固まる」「〜まま動けない」だけでは恐怖による制約を作らない（widen・規則 F の からだ）。「足がすくむ」「声が出ない」「頭が真っ白」等は残す。
       既定は FEAR2_ON の 1 行で切り替える（true＝既定 ON・kill v292DfixFEAR2Off='1'／false＝既定 OFF・v292DfixFEAR2On='1' で有効）。
     CHEAD1: 【制約】の人物の制約がすべて怖さ由来（rank 6）のときは、見出しを「負傷者の行動には…」ではなく怖さ用の文にする。kill v292DfixCHEAD1Off='1'。 */
  var FEAR2_ON = true;   /* ★FEAR2: 既定の切り替え（この 1 行）。r2（GPT #127-UD）で全員既定 ON */
  function fear2On(){ try { if (localStorage.getItem('v292DfixFEAR2Off') === '1') return false; return FEAR2_ON || localStorage.getItem('v292DfixFEAR2On') === '1'; } catch(e){ return false; } }
  function arm2On(){ try { return localStorage.getItem('v292DfixARM2Off') !== '1'; } catch(e){ return false; } }
  function chead1On(){ try { return localStorage.getItem('v292DfixCHEAD1Off') !== '1'; } catch(e){ return false; } }
  var FRZ_F2 = /[^。、]{0,14}(?:硬直|固ま(?:っ|り|る|れ|ろ|った)?)[^。、]*|[^。、]{0,14}まま[^。、]{0,6}(?:動けず|動けな[いく]?|動かな[いく]?)[^。、]*/g;
  /* ★FEAR2 r2（2026-11-16・GPT #127-UD 1・kill v292DfixFEAR2R2Off='1'＝r1 と同じ）: 「硬直」「固まる」「〜まま動けない」だけ（姿勢・一瞬の反応）は作らない、は維持。
     ただし 1 つの文に（固まる・硬直・凍りつく・すくむ・こわばる・縫い付く 等）＋（動けない／動こうとしても…／体が言うことをきかない）がそろい、
     恐怖・動揺の文脈（同じ文か、同じ人物の こころ）があれば、明確な行動不能として残す（FEAR1 と同じ制約）。
     その文に「〜たまま」の姿勢の句（固まったまま 等の固まり自体は除く）や「一瞬・一拍・束の間」があり、「動こうとしても」「言うことをきかない」が無ければ残さない。 */
  function f2r2On(){ try { return localStorage.getItem('v292DfixFEAR2R2Off') !== '1'; } catch(e){ return true; } }
  var FEARW_F2R = /(恐怖|怯え|おびえ|怖|パニック|恐慌|戦慄|動揺)/;
  var FRZW_F2R = /(固ま|硬直|凍りつ|凍り付|すく|竦|こわば|強張|縫い付|縫いつ|根が生え)/;
  var TRY_F2R = /((動こう|動かそう|立とう|逃げよう|走ろう|踏み出そう)と?(しても|するが|したが|にも)[^。]{0,14}(動けな|動けず|動かな|動かせな|言うことを|立てな|逃げられな|走れな|出な)|(体|身体|からだ|全身|手足|足|脚)が[^。]{0,4}言うことを(きか|聞か)な)/;
  var INAB_F2R = /((固ま|硬直|凍りつ|凍り付|すく|竦|こわば|強張)[^。]{0,10}(動けな|動けず|身動きが?(取れな|できな)|一歩も動|微動だにでき)|(縫い付|縫いつ|根が生え)[^。]{0,8}(動かな|動けな|動けず))/;
  var POSE_F2R = /(?<!(固まっ|硬直し|凍りつい|凍り付い|すくん|竦ん|こわばっ|強張っ))(た|だ)まま|姿勢/;
  var MOM_F2R = /(一瞬|一拍|束の間|つかの間|一時的)/;
  function strongF2(t, ctx){ return String(t || '').replace(FUNC_NEG_F1, '').split(/[。\n]/).some(function(s){
    if (!FRZW_F2R.test(s)) return false; var tr = TRY_F2R.test(s); if (!tr && !INAB_F2R.test(s)) return false;
    if (!ctx && !FEARW_F2R.test(s)) return false; if (!tr && (POSE_F2R.test(s) || MOM_F2R.test(s))) return false; return true; }); }
  function fearFunc2(t){ t = String(t || '').replace(FUNC_NEG_F1, ''); if (PSY_F1.test(t)) return true; if (f2r2On() && strongF2(t, FEARW_F2R.test(t))) return true; var f = t.replace(FRZ_F2, ''); return FUNC_F1.test(f) && CTX_F1.test(f); }   /* ★FEAR2（r2: 明確な行動不能は残す） */
  var DIS_NOFREEZE_A2 = /(使えな|上がらな|力が入らな|折れ|骨折|潰れ|貫通|骨.{0,3}露出|切断|失(く|っ|わ))/;
  function fearFunc(t){ t = String(t || '').replace(FUNC_NEG_F1, ''); return PSY_F1.test(t) || (FUNC_F1.test(t) && CTX_F1.test(t)); }
  var MINDW_ST3 = /(解離|現実感が(薄|な)|頭が真っ白|震えが止ま|身がすく)/;
  var POSE_ST3  = /(固ま|凍りつ|凍り付)/;
  var FEARW_ST3 = /(恐怖|怖|怯え|おびえ|竦|すく|パニック|恐慌|戦慄|震え|ぞっと)/;
  var BODYF_ST3 = /(体|身体|からだ|全身|身)(が|は|も|ごと)?[^、。]{0,4}(固ま|凍りつ|凍り付|硬直)/;
  function ruleF_ST3(kokoro, karada){   /* 規則 F の判定（STATE3 のとき）。戻り値: 数えるなら true */
    var ko = keepClauses(kokoro).join('。');
    if (/(解離|現実感が(薄|な)|頭が真っ白|凍りつ|固ま|震えが止ま|身がすく)/.test(ko)) return true;   /* こころ は従来どおり */
    var koFear = FEARW_ST3.test(ko.replace(/(恐怖|怯え|おびえ|パニック|恐慌)(は|が|も|を|て(い)?|で(は)?)?(ない|なく|消え|薄れ|和らい|収ま|克服)/g, ''));   /* こころ に恐怖があれば、からだ の「固まる」も恐怖の硬直と読む */
    return keepClauses(karada).some(function(cl){ return String(cl).split(/[、，]/).some(function(c){
      if (MINDW_ST3.test(c)) return true;
      if (!POSE_ST3.test(c)) return false;
      if (fear2On()) return f2r2On() ? strongF2(String(cl), koFear) : false;   /* ★FEAR2: からだ の「固まる・凍りつく」は数えない（r2: 明確な行動不能の文だけ数える） */
      return koFear || FEARW_ST3.test(c) || BODYF_ST3.test(c); }); });
  }
  function fearText_ST3(t){   /* 抑えた恐怖・程度の軽い恐怖の言い方を外す */
    return String(t || '')
      .replace(/(恐怖|怯え|おびえ|怖さ|恐れ)[^。、]{0,3}(押し殺|噛み殺|抑え|こらえ|堪え|振り払|隠し|隠す|飲み込|呑み込)/g, '')
      .replace(/(押し殺|噛み殺|抑え込|こらえ|堪え|隠し)[^。、]{0,4}(恐怖|怯え|おびえ)/g, '')
      .replace(/(平静|冷静|平気|強がり)[^。、]{0,3}装[^。、]{0,8}(恐怖|怯え|おびえ)/g, '')
      .replace(/(少し|少しの|わずか|わずかな|かすか|かすかな|微か|微かな|ほのか|ほのかな|小さな|軽い|薄い|うっすら|ちょっと|やや|淡い)[^。、]{0,3}(恐怖|怯え|おびえ)/g, '')
      .replace(/(恐怖|怯え|おびえ)[^。、]{0,2}(が|を)?(にじむ|滲む|にじん|滲ん|混じ|まじ|よぎ|過ぎ)/g, '');
  }
  function staleF_ST3(name, entry, f){   /* fix192 STATEAGE1 と同じ数え方で 2 ターン以上前の値か（分からなければ false＝従来どおり） */
    try { if (!entry || typeof entry.turn !== 'number') return false; var A = window.__v292DfixSTATEAGE1; if (!A || typeof A.peek !== 'function') return false;
      var v = f === 'ko' ? entry.kokoro : entry.karada; if (!v) return false; var a = A.peek(name, f, String(v), entry.turn); return typeof a === 'number' && a >= 2; } catch(e){ return false; }
  }
  var INJ_FRZ1    = /(骨折|折れ|潰れ|切断|貫通|捻挫|捻っ|捻り|ひねっ|ひねり|挫い|くじい|くじけ|腫れ|腫ら|脱臼|撃たれ|撃ち抜|刺さ|刺され|裂傷|裂け|えぐ|抉|噛ま|咬ま|噛みつかれ|噛み付かれ|食いちぎ|火傷|打撲|出血|流血|血を流|血が(滲|にじ|流|溢|噴|垂)|負傷|怪我|けが|傷)/;
  var SPRAIN_FRZ1 = /(捻挫|捻っ|捻り|ひねっ|ひねり|挫い|挫き|くじい|くじき|腫れ|腫ら|脱臼|撃たれ|撃ち抜)/;
  var PHYS_FRZ1   = /(朦朧|もうろう|意識が|失血|衰弱|麻痺|痺れ|しびれ|毒)/;
  var MILD_FRZ1   = /(軽く|少し|わずか|ちょっと|かるく)/;
  var FREEZE_FRZ1 = /(縫い付|縫いつ|硬直|こわば|強張|すく|竦|固ま|凍りつ|凍り付|張り付|貼り付|根が生え|震え|がくがく|ガクガク|笑って|力が抜け|腰が抜け|へたり|恐怖|怯え|おびえ)/;
  function otherOwnerFRZ1(clause, idx, self){   /* 部位の直前（10 字以内・助詞を挟まない）が「別の人物の名＋の」か */
    try {
      var head = String(clause).slice(Math.max(0, idx - 12), idx);
      var names = castNames().concat(Object.keys(store())), best = -1, who = null;
      for (var i = 0; i < names.length; i++){
        var x = String(names[i] || ''); if (!x) continue;
        var p = head.lastIndexOf(x + 'の'); if (p < 0 || head.length - (p + x.length + 1) > 10) continue;
        if (/[でにをへ]/.test(head.slice(p + x.length + 1))) continue;   /* 「ユイの隣で右足首を…」の「ユイの」は持ち主ではない */
        if (p > best || (p === best && x === self)){ best = p; who = x; }   /* いちばん近い「Xの」の X */
      }
      return !!who && who !== self;
    } catch(e){}
    return false;
  }

  // ---- G-3: 節分割器(逆接の接続詞で分割・主語のがは割らない) ------------
  //   「だが/が、」等の逆接のみ分割。連体/主語の「が」(左腕が骨折)は割らない。
  function splitSentences(text){ return String(text || '').split(/[。\n]/); }
  function splitClauses(sentence){
    return String(sentence || '').split(/(?:だが、?|が、|しかし、?|一方(?:で)?、?|ものの、?|ただし、?|けれど、?|けど、?)/);
  }

  // ---- G-4: 回復判定(節単位・傷系主語×回復語の明確対応のみ) --------------
  //   血の気が引いた/否定形/動作停止/視覚塞がりは回復扱いしない(制約継続)。
  function isRecoveryClause(s){
    s = String(s || '');
    if (!s) return false;
    // G-4: 「血の気が引いた」は回復でない(恐怖反応)
    if (/血の気/.test(s)) return false;
    // 否定形ガード: 「止まっていない/治りそうにない/回復する気配ない」等 → 回復でない
    if (/(止|治|塞)ま?っ?て(い|)ない|回復(して|する気配)(い|)ない|治り(そうに|)ない/.test(s)) return false;
    if (/(治|塞が|止ま|引い|癒え)[^。]{0,3}(ていない|てない|そうにない|そうもない)/.test(s)) return false;
    // 動作停止「(足|脚|手|腕)が止ま」は回復ではない
    if (/(足|脚|手|腕)が止ま/.test(s)) return false;
    // 視界/目/眼の塞がりは視覚制約側で拾う → 回復扱いしない
    if (/(視界|目|眼)が?.{0,4}塞が/.test(s)) return false;
    // 明確対応: 傷系主語 × 回復語(主語を血の気/一般の血と混同しない)
    if (/(出血)[^。]{0,4}(止ま(っ|り)|止んだ|止んで)/.test(s)) return true;
    if (/(腫れ|腫脹)[^。]{0,4}(引い(た|て)|引く|ひい(た|て))/.test(s)) return true;
    if (/(痛み|痛)[^。]{0,4}(引い(た|て)|治ま(っ|り)|和らい|消え(た|て))/.test(s)) return true;
    if (/(傷|裂傷|切り傷|切創)[^。]{0,4}(塞が(っ|り)|塞がった|癒え|治(っ|り|った|る))/.test(s)) return true;
    // 明確な全快文
    if (/(すっかり|完全に|もう(すっかり|)|だいぶ)[^。]{0,6}(治|回復|良くな|癒え)/.test(s)) return true;
    return false;  // 迷ったら回復にしない = 制約を残す(安全側)
  }

  // 文→逆接節に割り、回復節を除いた「残る節」の配列(G-3)。
  /* ★F414FIX1b（GPT #93 Q3・kill は v292DfixF414BLEEDOff='1'＝従来どおり回復の節を丸ごと外す）:
     回復の節（「右手の傷は治った、腹を深く刺された」）を丸ごと外すと、同じ節の別の部位の重傷まで消えた。
     読点で区切り、回復の区切りがすべて部位を書いていて、それと違う部位を書いた区切りだけを残す（部位の無い回復＝同じ傷かもしれない→従来どおり全部外す）。 */
  function f1bOn(){ try { return localStorage.getItem('v292DfixF414BLEEDOff') !== '1'; } catch(e){ return true; } }
  function partsF1b(sg){ return String(sg).match(/(?:左|右|両)?(?:手のひら|手の平|掌|手首|足首|前腕|脇腹|手|腕|足|脚|膝|腿|脛|指|胸|腹|喉|首|頭|額|顔|目|背中|背|肩|腰)/g) || []; }
  function keepClauses(rawText){
    var kept = [];
    splitSentences(rawText).forEach(function(sent){
      splitClauses(sent).forEach(function(cl){
        cl = String(cl || '').trim();
        if (!cl) return;
        if (isRecoveryClause(cl)){
          if (!f1bOn()) return;
          var sub = cl.split(/[、，]/).map(function(x){ return x.trim(); }).filter(function(x){ return !!x; });
          var isR = sub.map(isRecoveryClause), rp = [];
          for (var q = 0; q < sub.length; q++){ if (!isR[q]) continue; var pq = partsF1b(sub[q]); if (!pq.length) return; rp = rp.concat(pq); }
          sub.forEach(function(sg, q){ if (isR[q]) return; var pi = partsF1b(sg); if (pi.length && !pi.some(function(x){ return rp.indexOf(x) >= 0; })) kept.push(sg); });
          return;
        }
        kept.push(cl);
      });
    });
    return kept;
  }

  // ---- G-1/G-2: 部位ローカル文脈の切り出し(、/。/改行で境界・前後窓) ------
  function localCtxComma(text, idx, mlen){
    var before = text.slice(0, idx);
    var lb = Math.max(before.lastIndexOf('、'), before.lastIndexOf('，'),
                      before.lastIndexOf('。'), before.lastIndexOf('\n'));
    var startC = lb + 1;
    var after = text.slice(idx + mlen);
    var rel = after.search(/[。、，\n]/);
    var endC = (rel < 0) ? text.length : (idx + mlen + rel);
    var s = Math.max(startC, idx - 14);
    var e = Math.min(endC, idx + mlen + 20);
    return text.slice(s, e);
  }
  // 部位語を matchAll し、部位ごとにローカル文脈を渡す(部位混同の根治)。
  function scanPart(clause, reSrc, cb){
    var re = new RegExp(reSrc, 'g'), m;
    while ((m = re.exec(clause))){
      var side = (reSrc === ARM_RE5B) ? String(m[1] || '').replace(/(側の|の)$/, '') : (m[1] || ''), word = m[2], part = side + word;   /* ★F414FIX1 5-B: 「右の」→「右」 */
      var ctx = localCtxComma(clause, m.index, m[0].length);
      cb(part, ctx, m.index);   /* ★FRZ1: 3 番目に位置（従来の cb は無視＝挙動同じ） */
      if (re.lastIndex === m.index) re.lastIndex++;   // ゼロ幅ループ回避
    }
  }
  var ARM_RE = '(左|右|両)?(腕|手首|手|拳|肘)';
  /* ★F414FIX1 5-B（2026-12-14・GPT #FUN1-91 R4・kill: localStorage v292DfixF414SIDEOff='1' で従来と同じ・毎回評価）:
     規則 A の部位の前に「左の・右側の・両の」「前・上・二の」を許し、出力の部位名に左右と「前腕・手のひら」を残す。
     実測（A2-RESTRAIN1 の判定 P2/P5 C1）: 傷「左前腕の骨折」で、左右と「前」が落ちて「腕使用不可」（両腕に読める）。
     出力は「左前腕使用不可」「両手のひらの細かい作業が乱れる」（「の」「側の」は名前から落とす）。左右の無い同じ部位の同じ制約は、左右のある方だけ残す。 */
  function sideOn(){ try { return localStorage.getItem('v292DfixF414SIDEOff') !== '1'; } catch(e){ return true; } }
  var ARM_RE5B = '((?:左|右|両)(?:の|側の)?)?((?:前|上|二の)?腕|手首|手のひら|手の平|掌|手|拳|肘)';
  var LEG_RE = '(左|右|両)?(太もも|ふくらはぎ|足首|脚|足|膝)';
  /* ★CONS2（2026-11-16・SMOKE9 E1・kill: localStorage v292DfixEYE1Off='1'／v292DfixLEG1Off='1' で従来と同じ・毎回評価）:
     EYE1: 規則 D（視覚）の「目」は、語の頭か「の・が・は・も・で・、・両・片・右・左・涙」の後のときだけ数える。E1-OFF T2: fix850 が T1 本文「天井の木目がぼやけて映る」を
       透子の断片として渡し、「木目」の「目」＋「ぼやけ」で無傷の透子に「距離感・精密動作の低下」が付いた。
     LEG1: 脚の部位に「脛・腿」を足す（従来は無く、「右脛の裂傷」でも脚の制約にならなかった）。脚の傷の語に「切り傷・切創・切った・切れた・切り裂・切られ」を足す（部位の語より後ろにあるときだけ・腕は変えない）。
       E1-OFF T8〜T12: 傷「右の脛を切った。血がにじんでいる」で【制約】が付かなかった。浅い・小さな・かすり 等（LIGHT）は従来どおり付けない。 */
  function eye1On(){ try { return localStorage.getItem('v292DfixEYE1Off') !== '1'; } catch(e){ return true; } }
  function leg1On(){ try { return localStorage.getItem('v292DfixLEG1Off') !== '1'; } catch(e){ return true; } }
  var LEG_RE1 = '(左|右|両)?(太もも|ふくらはぎ|足首|脚|足|膝|脛|腿)';
  var CUT_L1 = /(切り傷|切創|切っ(た|て)|切れ(た|て)|切り裂|切られ)/;
  /* ★LEG1 r2（2026-11-16・GPT #127-UJ）: 「切った」等（CUT_L1）だけでは付けない。その人の からだ・傷 に重さの手がかり（SEV_L2）があり、
     部位のまわりに浅い傷の言い方（LIGHT_L2）が無いときだけ「移動が鈍い」。裂傷・深い傷 等（WOUND）と捻挫 等は従来どおり。 */
  var SEV_L2 = /(深(い|く|手|め)|ざっくり|ぱっくり|大きく(切|裂)|骨が見え|出血|血が(止まらな|止まらず|流れ|滴|したた|溢|あふ|噴|吹き|伝)|血を流|血だまり|血まみれ|血に染|体重を(かけ|乗せ)(られな|ることができな|られず)|荷重|踏ん張れな|踏ん張りが(きか|効か)な|引きず|足を引い|足を引き|庇|かば|片足で|跛|びっこ|歩けな|立てな|よろめ|ふらつ)/;
  var LIGHT_L2 = /(浅|掠り|かすり|擦りむ|擦り剥|すりむ|擦り傷|小さな|軽い|軽く|軽傷|少し|ちょっと|わずか|僅か|うっすら|薄く|絆創膏|ばんそうこう|大したことな|たいしたことな|程度)/;
  var EYE_D1 = /(?:^|[のがはもで、・\s　両片右左涙])(目|眼)[^。]{0,8}(失|見えな|潰|塞が|血で|かすん|ぼやけ|霞ん)|視界[^。]{0,8}(失|見えな|潰|塞が|血で|かすん|ぼやけ|霞ん)/;
  function legRE(){ return leg1On() ? LEG_RE1 : LEG_RE; }

  // ---- F-1: 導出器 deriveConstraints(name, stateEntry) ----------------
  //   入力: fix77 store の {karada, kokoro, kizu}。回復節を除いた各節を、部位ローカルで判定。
  // rank(小さいほど重い): 1部位不能 > 1.5部位低下 > 2移動不能 > 2.5移動鈍化 >
  //   3出血 > 4視覚 > 5発話 > 6こころ
  function deriveConstraints(name, entry){
    entry = entry || {};
    var karada = String(entry.karada || '');
    var kizu   = String(entry.kizu   || '');
    var kokoro = String(entry.kokoro || '');
    var bodyClauses = keepClauses(karada + '。' + kizu);          // 物理系(からだ+傷)
    var mindText    = keepClauses(kokoro + '。' + karada).join('。'); // こころ系
    var cons = [], seen = {};
    function add(rank, text){ if (seen[text]) return; seen[text] = 1; cons.push({ rank: rank, text: text }); }
    var f5b = sideOn(), armAdds = [], hitNow = false, partHit = [];   /* ★F414FIX1: 5-B の左右つきの部位／5-A の「部位の規則が当たった節」 */
    function addP(rank, text){ hitNow = true; add(rank, text); }      /* 規則 A・B・D・E の追加（5-A の判定に使う。add と同じ動き） */
    function addArm(rank, part, suffix){ var side = (/^(左|右|両)/.exec(part) || [''])[0]; armAdds.push({ rank: rank, side: side, base: part.slice(side.length), text: part + suffix }); addP(rank, part + suffix); }
    var frz = !offFRZ1();   /* ★FRZ1 */
    var kizuLeg = frz && keepClauses(kizu).some(function(c){ return new RegExp(legRE()).test(c) && !LIGHT.test(c); });   /* ★LEG1 */
    function physFRZ1(t){ return INJ_FRZ1.test(t) || PHYS_FRZ1.test(t); }

    bodyClauses.forEach(function(cl, ci){
      hitNow = false;   /* ★F414FIX1 5-A */
      // ---- A: 腕/手 → 不能=使用不可 / 裂傷=細かい作業が乱れる(G-1/G-2 部位ローカル) ----
      scanPart(cl, f5b ? ARM_RE5B : ARM_RE, function(part, ctx, at){   /* ★F414FIX1 5-B */
        if (frz && otherOwnerFRZ1(cl, at, name)) return;   /* ★FRZ1: 「Xの腕」は X のもの */
        if (DISABLE.test(ctx)){ if (!(arm2On() && !DIS_NOFREEZE_A2.test(ctx) && !INJ_FRZ1.test(bodyClauses.join('。')) && !keepClauses(kizu).join('').trim())) addArm(1, part, '使用不可'); }   /* ★ARM2: 「動かない」だけ・負傷の語なし・傷の欄も空 → 作らない */
        else if (WOUND.test(ctx) && !LIGHT.test(ctx)) addArm(1.5, part, 'の細かい作業が乱れる');
      });
      // ---- B: 脚/足/膝 → 明示不能=走行不可 / 裂傷=移動が鈍い ----
      if (/(立てな|歩けな|荷重(が|に|)(かけ|できな|耐え))/.test(cl)){
        if (!frz || physFRZ1(cl) || kizuLeg || /荷重/.test(cl)) addP(2, '走行不可・移動は支え必要');
        else if (FREEZE_FRZ1.test(cl)) addP(6, t6F1());   /* ★FRZ1: 腰が抜けて立てない＝恐怖 ／ ★FEAR1 C: 平易な文言 */
      }
      scanPart(cl, legRE(), function(part, ctx, at){   /* ★LEG1 */
        if (frz){   /* ★FRZ1: 走行不可はけががあるときだけ */
          if (otherOwnerFRZ1(cl, at, name)) return;
          var hard = /(折れ|骨折|潰れ|切断|貫通)/.test(ctx), spr = SPRAIN_FRZ1.test(ctx);
          if (hard || (spr && !MILD_FRZ1.test(ctx)) || (DISABLE.test(ctx) && (physFRZ1(ctx) || kizuLeg))) addP(2, '走行不可・移動は支え必要');
          else if (((WOUND.test(ctx) || (leg1On() && CUT_L1.test(ctx.slice(Math.max(0, ctx.indexOf(part)))) && SEV_L2.test(bodyClauses.join('。')) && !LIGHT_L2.test(ctx))) && !LIGHT.test(ctx)) || spr) addP(2.5, '移動が鈍い');   /* ★LEG1（r2: 重さの手がかりがあり浅い傷でないときだけ） */
          else if (DISABLE.test(ctx) && FREEZE_FRZ1.test(cl)) addP(6, t6F1());   /* ★FEAR1 C */
          return;
        }
        if (DISABLE.test(ctx) || /(折れ|骨折|潰れ|切断|貫通)/.test(ctx)) addP(2, '走行不可・移動は支え必要');
        else if (WOUND.test(ctx) && !LIGHT.test(ctx)) addP(2.5, '移動が鈍い');
      });
      // ---- C: 出血(継続/重症) → 長い行動で意識が揺らぐ(部位非依存・節内でOK) ----
      if (/(大量|多量|止まらな)[^。]{0,6}出血|出血[^。]{0,8}(止まらな|止まって(い|)ない|続い|続く|ひど|激し)|血だまり|失血|大量出血/.test(cl)){
        add(3, '長い行動で意識が揺らぐ');
      }
      // ---- D: 視覚 → 距離感・精密動作の低下 ----
      if (eye1On() ? EYE_D1.test(cl) : /(目|眼|視界)[^。]{0,8}(失|見えな|潰|塞が|血で|かすん|ぼやけ|霞ん)/.test(cl)){   /* ★EYE1 */
        addP(4, '距離感・精密動作の低下');
      }
      // ---- E: 発話(喉/首/肺/胸の重損) → 長い台詞不可。手首/足首の「首」は除外 ----
      var hasNeck = /(喉|肺|胸)/.test(cl) || /(?:^|[^手足])首/.test(cl);
      if (hasNeck && /(潰|貫|裂傷|絞ま|塞が)/.test(cl) && !/(小さ|浅)/.test(cl)){
        addP(5, '長い台詞不可(短い発話のみ)');
      }
      partHit[ci] = hitNow;   /* ★F414FIX1 5-A: この節は部位の規則（A・B・D・E）が当たった */
    });
    if (f5b && armAdds.length){   /* ★F414FIX1 5-B: 左右のある同じ部位・同じ重さがあれば、左右の無い方を外す（からだ「手のひらの皮が裂け」＋傷「両の手のひらの裂傷」） */
      armAdds.forEach(function(e){
        if (e.side || !armAdds.some(function(f){ return f.side && f.base === e.base && f.rank === e.rank; })) return;
        for (var k = cons.length - 1; k >= 0; k--){ if (cons[k].text === e.text){ cons.splice(k, 1); delete seen[e.text]; } }
      });
    }
    // ---- F: こころ由来 → 即応・機転は出ない(型B/C) ----
    var st3 = !offST3();   /* ★STATE3 */
    if (st3 ? ruleF_ST3(kokoro, karada) : /(解離|現実感が(薄|な)|頭が真っ白|凍りつ|固ま|震えが止ま|身がすく)/.test(mindText)){
      add(6, t6F1());   /* ★FEAR1 C */
    }
    // ---- NPCQ1(fix414 widen・既定ON・v292Dfix414WidenOff='1'で従来): 部位不明の重傷/強い恐怖 ----
    //   重傷(重傷・深手・深い傷・骨折・出血・意識朦朧 等)→ 動作1行+発話1行まで(短い発話のみ・鋭い戦術判断なし)。
    //   強い恐怖(恐怖・怯え・パニック 等)→ 1行。既存の3件/人・ブロック上限は不変。
    if (!widenOff()){
      /* ★F414FIX1 5-A（2026-12-14・GPT #FUN1-91 R4・kill は既存の v292Dfix414WidenOff='1'＝widen 全体を止める）:
           widen は、部位の規則（A・B・D・E）が当たらなかった節にだけ使う（部位の分かる傷は部位の規則が正しく扱う）。
           意識の低下・重体・瀕死の語は全身のことなので、部位の規則が当たった節でも数える。
           「長い台詞不可」は、喉・首・胸・肺のけが（同じ読点の区切りにけがの語）か、意識の語があるときだけ。
           実測（A2-RESTRAIN1 の判定 31 件のうち 24 件）: 掌の切り傷・前腕の骨折に「動きは小さく遅い」「長い台詞不可」。
         ★F414FIX1 5-C（kill: localStorage v292DfixF414BLEEDOff='1' で従来の語）:
           裸の「出血」は重傷の語にしない（重い出血＝大量・止まらない 等は既存の規則 C）。ただし喉・首・胸・肺・腹のけがの出血は残す。
           除外の語に「少し・軽く」を足す。 */
      var bleedOn = (function(){ try { return localStorage.getItem('v292DfixF414BLEEDOff') !== '1'; } catch(e){ return true; } })();
      var SER_W = bleedOn ? /(重傷|重体|致命|瀕死|深手|深い傷|深く(刺|切|斬|えぐ|抉|裂)|骨折|意識[がは]?(朦朧|もうろう|遠の|混濁|薄)|朦朧|もうろう)/
                          : /(重傷|重体|致命|瀕死|深手|深い傷|深く(刺|切|斬|えぐ|抉|裂)|骨折|出血|意識[がは]?(朦朧|もうろう|遠の|混濁|薄)|朦朧|もうろう)/;
      /* ★F414FIX1b（2026-12-14・GPT #FUN1-92・kill は同じ v292DfixF414BLEEDOff='1'＝5-C ごと F414FIX1 の kill 時と同じ）:
           重要部位（喉・首・胸・肺・腹）の判定のけがの語を、貫く・深い傷の語に絞る（刺・撃・貫・切り裂・裂け・裂傷・斬・抉・潰・絞・深）。
           同じ読点の区切りに 軽・浅・小さ・かすり・擦り があれば数えない。打撲・傷・出血の語だけでは数えない。除外の語に「軽い・軽め」。
           実測（node vm）: 「胸から出血」「胸に打撲・出血」「胸に軽い切り傷・出血」で 遅い＋台詞不可、「腹から出血」で 遅い が付いていた。 */
      var EXC_W = bleedOn ? /(少量|わずか|微量|滲|にじ|少し|軽く|軽い|軽め)/ : /(少量|わずか|微量|滲|にじ)/;
      var WHOLE_W = /(重体|瀕死|意識[がは]?(朦朧|もうろう|遠の|混濁|薄)|朦朧|もうろう)/;
      var CONSC_W = /(意識|朦朧|もうろう|気が遠|気を失|失神)/;
      var vitalInj = bleedOn
        ? function(cl, re){ return String(cl).split(/[、，・]/).some(function(sg){ return re.test(sg) && /(刺|撃|貫|切り裂|裂か|裂け|裂傷|斬|抉|えぐ|潰|絞|深)/.test(sg) && !/(軽|浅|小さ|かすり|掠り|擦り)/.test(sg); }); }   /* ★F414FIX1b（区切りは 、，・） */
        : function(cl, re){ return String(cl).split(/[、，]/).some(function(sg){ return re.test(sg) && (INJ_FRZ1.test(sg) || /(切|裂|斬|刺|撃|貫|潰|抉|えぐ|絞)/.test(sg)); }); };   /* F414FIX1（kill 時）: 同じ読点の区切りに部位とけがの語 */
      var TALKP_W = /(喉|肺|胸|(?:^|[^手足])首)/, VITALP_W = /(喉|肺|胸|腹|(?:^|[^手足])首)/;
      var serious = false, talk = false;
      bodyClauses.forEach(function(cl, ci){
        var RECOV_W = /(治|癒|完治|回復|止ま|塞が|(て|で)(い)?ない|なかった|無い)/;
        var trig, recov = RECOV_W.test(cl.replace(/止まらな(い|く)/g, ''));
        if (bleedOn){   /* ★F414FIX1b: 判定は 、，・ の区切りごと。軽い・少し 等の除外はその区切りだけ（「胸に軽い切り傷、腹を深く刺された」の深い刺し傷を消さない）。
                           回復の語は、その区切りと、部位が書かれていないか同じ部位の区切りだけを打ち消す（「右手の傷は治った、腹を深く刺された」の腹は残す）。
                           出血は、その区切り自体が重要部位の深い傷か、部位の書かれていない出血が同じ節の重要部位の深い傷に続くときだけ（「胸に傷、指から出血」は結ばない）。 */
          var segs = String(cl).split(/[、，・]/), segOK = function(sg){ return !LIGHT.test(sg) && !EXC_W.test(sg); };
          var partsOf = partsF1b;
          var rec = segs.map(function(sg){ return RECOV_W.test(sg.replace(/止まらな(い|く)/g, '')); });
          var cancel = function(i){ if (rec[i]) return true; var pi = partsOf(segs[i]);
            return segs.some(function(sg, j){ if (j === i || !rec[j]) return false; var pj = partsOf(sg); return !pj.length || pj.some(function(x){ return pi.indexOf(x) >= 0; }); }); };
          var vSeg = function(sg){ return vitalInj(sg, VITALP_W); };
          trig = segs.some(function(sg, i){ return SER_W.test(sg) && segOK(sg) && !cancel(i); }) ||
                 segs.some(function(sg, i){ return /出血/.test(sg) && segOK(sg) && !cancel(i) && (vSeg(sg) || (!partsOf(sg).length && segs.some(vSeg))); });
          if (!trig) return;
        } else {
          trig = SER_W.test(cl);
          if (!(trig && !LIGHT.test(cl) && !EXC_W.test(cl) && !recov)) return;
        }
        if (partHit[ci] && !WHOLE_W.test(cl)) return;   /* 5-A: 部位の規則が扱った節 */
        serious = true;
        if (vitalInj(cl, TALKP_W) || CONSC_W.test(cl)) talk = true;
      });
      if (serious){
        add(3.5, '動きは小さく遅い(激しい連続行動は不可)');
        if (talk) add(5, '長い台詞不可(短い発話のみ)');
      }
      var fearSrc = mindText;   /* ★STATE3 1c: 古い こころ・からだ は使わない／抑えた・軽い恐怖の言い方は外す */
      if (st3){ var koS = staleF_ST3(name, entry, 'ko') ? '' : kokoro, kaS = staleF_ST3(name, entry, 'ka') ? '' : karada; fearSrc = fearText_ST3(keepClauses(koS + '。' + kaS).join('。')); }
      var fearTxt = fearSrc.replace(/(恐怖|怯え|おびえ|パニック|恐慌)(は|が|も|を|て(い)?|で(は)?)?(ない|なく|消え|薄れ|和らい|収ま|克服)/g, '');
      if (offFEAR1() ? /(恐怖|怯え|おびえ|パニック|恐慌|竦ん|すくん|泣きじゃく)/.test(fearTxt) : (fear2On() ? fearFunc2(fearTxt) : fearFunc(fearTxt))){   /* ★FEAR2 */   /* ★FEAR1 A: 機能の喪失が明示されたときだけ */
        add(6, t6F1());
      }
    }
    // ★R118 Phase2-S: severity consequence lane hook（外部 fix741。未load時 no-op / flag 既定OFF）
    try{ if(window.__v292Dfix414S) window.__v292Dfix414S(bodyClauses, add); }catch(e){}
    // ★R118 Phase3-A: existing physical signal bridge hook（外部 fix742。未load時 no-op / flag 既定OFF）
    try{ if(window.__v292Dfix414P) window.__v292Dfix414P(name, cons, add); }catch(e){}
    cons.sort(function(a, b){ return a.rank - b.rank; });
    return cons.slice(0, 3);   // 3件超は重い順に3件まで
  }

  // ---- E-4: 対象限定 = S.cast(hero+npcs) + 直近8ターン登場者 ------------
  function castNames(){
    var names = [], seen = {};
    function add(n){ n = String(n || '').trim(); if (n && !seen[n]){ seen[n] = true; names.push(n); } }
    try {
      var S = getS();
      if (S && S.cast){
        if (S.cast.hero && S.cast.hero.name) add(S.cast.hero.name);
        var ns = S.cast.npcs || [];
        for (var i = 0; i < ns.length; i++){ if (ns[i] && ns[i].name) add(ns[i].name); }
      }
    } catch(e){}
    return names;
  }
  function turnText(t){
    if (!t) return '';
    var parts = [];
    if (t.narrative)  parts.push(String(t.narrative));
    if (t.playerText) parts.push(String(t.playerText));
    if (t.text)       parts.push(String(t.text));
    if (t.body)       parts.push(String(t.body));
    var cs = t._convSays;
    if (Array.isArray(cs)){ for (var i = 0; i < cs.length; i++){ if (cs[i] && cs[i].say) parts.push(String(cs[i].say)); } }
    return parts.join('\n');
  }
  // 対象名の集合(空なら=Sが無い異常系→制限しない fail-open で制約は維持)。
  function targetSet(){
    var set = {}, any = false;
    castNames().forEach(function(n){ set[n] = true; any = true; });
    try {
      var S = getS();
      if (S && Array.isArray(S.turns) && S.turns.length){
        var turns = S.turns, txt = '';
        for (var i = Math.max(0, turns.length - 8); i < turns.length; i++){ txt += turnText(turns[i]) + '\n'; }
        Object.keys(store()).forEach(function(n){ if (n && txt.indexOf(n) >= 0){ set[n] = true; any = true; } });
      }
    } catch(e){}
    return any ? set : null;   // null = 制限なし(fail-open)
  }

  // ---- F-2: 注入文の合成(E-5 圧縮ヘッダ) -----------------------------
  var HEADER =
    '\n【制約】負傷者の行動には必ずコストを描く(無償の冷静さ・全能力維持は禁止)。現在: ';
  var HEADER_F = '\n【制約】恐怖・動揺による能力の低下を行動に反映して描く(平然と全能力を保たない)。現在: ';   /* ★CHEAD1 */
  function hdrFor(list){ try { if (chead1On() && list.length && list.every(function(a){ return a.cons.every(function(c){ return c.rank >= 6; }); })) return HEADER_F; } catch(e){} return HEADER; }
  var _lastText = '';

  function collectAll(){
    var st = store(), out = [], tset = targetSet();
    Object.keys(st).forEach(function(name){
      if (tset && !tset[name]) return;   // E-4: 対象外(store居残りの過去人物)を除外
      var cons = deriveConstraints(name, st[name]);
      if (cons.length) out.push({ name: name, cons: cons });
    });
    // 重傷度順: 制約数の多い順、同数なら最も重いrank(小)が先。
    out.sort(function(a, b){
      if (b.cons.length !== a.cons.length) return b.cons.length - a.cons.length;
      return a.cons[0].rank - b.cons[0].rank;   // cons は rank 昇順済み
    });
    return out;
  }
  function fmt(list){
    return list.map(function(c){
      return c.name + ': ' + c.cons.map(function(x){ return x.text; }).join('・');
    }).join(' ／ ');
  }
  // E-3: 248字で区切り単位(。/／/・)切詰め。
  function capAt248(block){
    if (block.length <= 248) return block;
    var cut = block.slice(0, 248);
    var idx = -1;
    ['。', '／', '・'].forEach(function(d){ var p = cut.lastIndexOf(d); if (p > idx) idx = p; });
    if (idx > HEADER.length) cut = cut.slice(0, idx);
    return cut;
  }
  function buildBlock(){
    try {
      var all = collectAll();
      if (!all.length){ _lastText = ''; return ''; }
      var block = hdrFor(all) + fmt(all);   /* ★CHEAD1 */
      // E-3 ハードキャップ: 300字超→2名→1名→248字切詰め。
      if (block.length > 300) block = hdrFor(all.slice(0, 2)) + fmt(all.slice(0, 2));
      if (block.length > 300) block = hdrFor(all.slice(0, 1)) + fmt(all.slice(0, 1));
      if (block.length > 248) block = capAt248(block);
      _lastText = block;
      return block;
    } catch(e){ _lastText = ''; return ''; }
  }

  // ---- keeper text 関数(ステートレス・毎回 store から導出) ------------
  //   fix428: 既定ON。v292Dfix414Off==='1' のときだけ '' を返す。
  function textFn(){
    try {
      if (off()) return '';
      if (!on()) return '';   // fix428: 既定ON(on()=!off())。従来の二重ガードはそのまま残す
      return buildBlock();
    } catch(e){ return ''; }
  }

  // ---- keeper 登録(__f379reg・prio2・marker='【制約】') -----------------
  (function register(){
    try {
      window.__f379reg = window.__f379reg || [];
      var reg = window.__f379reg;
      var MARKER = '【制約】';
      for (var i = 0; i < reg.length; i++){ if (reg[i] && reg[i].marker === MARKER) return; }  // 二重登録回避
      reg.push({ off: 'v292Dfix414Off', marker: MARKER, prio: 2, text: textFn });
      try { console.log(TAG, 'registered to __f379reg (prio2)'); } catch(_){}
    } catch(e){}
  })();

  // ---- F-4: 検証口 ----------------------------------------------------
  try { window.__v292DfixSTATE3 = { v: 1, on: function(){ return !offST3(); }, ruleF: ruleF_ST3, fearText: fearText_ST3 }; } catch(_st3){}   /* ★STATE3 検証口 */
  try { window.__v292DfixFEAR1 = { v: 1, on: function(){ return !offFEAR1(); }, func: fearFunc }; } catch(_f1){}   /* ★FEAR1 検証口 */
  try { window.__v292DfixFEAR2 = { v: 2, fear2On: fear2On, arm2On: arm2On, chead1On: chead1On, defaultOn: FEAR2_ON, r2On: f2r2On, strongF2: strongF2 }; } catch(_f2){}
  window.__v292Dfix414x = {
    deriveFor: function(name, entry){ try { return deriveConstraints(name, entry); } catch(e){ return []; } },   // NPCQ1: fix192 が表示エントリで判定する口
    derive: function(name){ try { return deriveConstraints(name, store()[name]); } catch(e){ return []; } },
    preview: function(){ return buildBlock(); },
    status: function(){ return { on: on(), off: off(), names: Object.keys(store()) }; },
    lastText: function(){ return _lastText; },
    _isRecovery: function(s){ try { return isRecoveryClause(s); } catch(e){ return false; } },
    _keepClauses: function(t){ try { return keepClauses(t); } catch(e){ return []; } }
  };
  try { console.log(TAG, 'loaded (on=' + (on() ? '1' : '0') + ', off=' + (off() ? '1' : '0') + ')'); } catch(e){}
})();
