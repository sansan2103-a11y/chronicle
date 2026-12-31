/* v292DfixLEAN1-lean-sys.js — （SLIM1 試験 2026-11-27 は下の slimOn）★LEAN1 r2（2026-11-26・試験専用・既定 OFF: localStorage v292DfixLEAN1On='1'）
 * GPT #127-YJ「足す前に引く」。system の見出し（行頭の【…】）のうち「表現の制限」に当たるものを、送信のいちばん最後で外す。
 * ほかの仕組みが見出しを足し終えた後に外すため、index.html で送信の仕組みより前に読む（＝fetch の最も内側）。
 * 残すもの: 事実の保護（状態・呼称・話者・居場所）と出力形式の決まり。user・model・ほかの値には触れない。保存データにも触れない。
 * 外す見出し: v292DfixLEAN1Drop（「|」区切り・見出しの先頭の一致）で差し替え可。未設定なら下の既定（r2 では出力の形に関わる「表記」「読ませ方」は外さない）。
 * 追加（任意）: v292DfixLEAN1Add='1' で、短い書き方の約束 5 行を system の末尾に足す（既定 OFF）。
 * 診断: window.__v292DfixLEAN1.stats() / .list() / .fromBody(body) */
(function(){
  'use strict';
  var G = (typeof window !== 'undefined') ? window : (typeof self !== 'undefined' ? self : this);
  if (!G || G.__v292DfixLEAN1) return;
  var TAG = '[LEAN1]';
  /* r5: 「NPCの登場」は外さない（実機 lean4: 外した本で、頼んでいない登録人物が 2 人出てきた。GPT #127-YK「必要部分だけ戻す」） */
  var DEF = ['良い1ターンの形', '展開を前に進める', '書き方の見本', '反応と身体', 'ダッシュ', '文体の基本ルール', '展開の推進ルール', '描写の作り方'];
  var st = { seen: 0, cut: 0, err: 0, last: null };
  function ls(k){ try { return G.localStorage.getItem(k); } catch(e){ return null; } }
  function on(){ return ls('v292DfixLEAN1Off') !== '1'; }   /* 2026-11-27 Owner 判断で既定 ON（kill: v292DfixLEAN1Off='1'） */
  function list(){ var v = ls('v292DfixLEAN1Drop'); if (v) { var a = String(v).split('|').map(function(x){ return x.trim(); }).filter(Boolean); if (a.length) return a; } return DEF; }
  /* ★ADD（v292DfixLEAN1Add='1' のときだけ・LEAN1On と併用）: 外した決まりの代わりに置く、短い書き方の約束 5 行（Owner が良いと判断した見本から取り出した型）。
     演技の指示（苦しそうに 等）は書かない。誰が語るかの役割分担と、文の形だけ。 */
  var ADD = '\n\n【書き方（これだけ）】\n'
    + '・短い文で書く。1 文に動作は 1 つ。見えるもの・聞こえるもの・手に触れるものを、起きた順に書く。比喩は重ねない。\n'
    + '・人物の気持ちや事情を、本人の台詞で説明させない。体の反応と行動で見せ、それが何の反応かは地の文に書く。\n'
    + '・息が上がっている・痛みが強い・動揺が大きいとき、台詞は整った文にならない（息、短い音、一語、途切れ、無言）。口調や丁寧さより、その時に話せる量が先に決まる。\n'
    + '・その場にいる人物は、それぞれ自分の目的で小さく動く。全員が同じ反応をしない。言うだけで終わらせず、何かをしようとする。\n'
    + '・前の場面で起きたこと（物・傷・見られたこと・約束）は消えない。次の場面の出発点にする。場面は、次が気になるところで終える。\n'
    /* r4: 実機 lean3 で、5 行を足した形だけ <state> の無い回が増えた（C 4・2 回／今の形 1 回）。欠けた回は出力が短く、本文だけでタグが 1 つも無かった＝小説として書き切ってやめている。
       そこで、書き方の約束は本文だけのもので、後ろのタグは省かないことを 1 行で言う（v292DfixLEAN1AddTag='0' でこの行だけ外せる）。 */
    + (ls('v292DfixLEAN1AddTag') === '0' ? '' : '・ここまでの約束は本文の書き方だけに当てる。本文が短くても、本文の後ろに置くタグ（下の【出力の形式】と【状態の出力】）は、どのターンでも省かない。');
  /* ★SLIM1（2026-11-27・試験専用・既定 OFF: localStorage v292DfixSLIM1On='1'。Owner「制約になってそうなところ」→ 毎ターンの記録の仕事を AI から減らす）
     <state> の からだ・こころ・本能 を AI に書かせない（からだ・こころは STFILL1 が本文から毎ターン読み取る）。目的・傷・関係・未解決は今までどおり AI が書く。
     【状態の出力（…）】の節（からだ／こころ／本能 の指示）も外す。<react>・<say> は変えない。STFILL1 が切れているときは何もしない。 */
  function slimMode(){ var v = ls('v292DfixSLIM1On'); return (v === '1' || v === '2') && fillOn() ? v : ''; }   /* '2'（2026-11-28）: こころ は AI に残し、からだ・本能 だけ外す（実機 slim1: こころ の更新が抜けやすかった） */
  function slimOn(){ return !!slimMode(); }
  var SLIM_LINE = '・「からだ」は今この瞬間の様子（毎ターン変わる）、傷/関係/未解決は消えない記録。混同しない。';
  var SLIM_NEW = '・<state> は、目的・傷・関係・未解決のどれかに書くことがある人物だけ置く。からだ・こころ・本能は書かない（本文から別に読み取る）。';
  var SLIM_NEW2 = '・<state> の「こころ」は今の気持ち（毎ターン変わる）。からだ・本能は書かない（本文から別に読み取る）。目的・傷・関係・未解決は、書くことがあるときだけ。';
  function slim(t){
    var ops = [], two = slimMode() === '2', m = /<state who="名前" からだ="[^"\n]*" (こころ="[^"\n]*") 本能="[^"\n]*"/.exec(t);
    if (m) { t = t.slice(0, m.index) + '<state who="名前"' + (two ? ' ' + m[1] : '') + t.slice(m.index + m[0].length); ops.push(two ? 'attr2' : 'attr'); }
    var nw = two ? SLIM_NEW2 : SLIM_NEW;
    if (t.split(SLIM_LINE).length === 2) { t = t.replace(SLIM_LINE, function(){ return nw; }); ops.push('line'); }
    else if (m) { var e = t.indexOf('\n', m.index); if (e > 0) { t = t.slice(0, e) + '\n' + nw + t.slice(e); ops.push('line+'); } }
    return { text: t, ops: ops };
  }
  /* ★ADD v2（2026-11-28・試験専用: localStorage v292DfixLEAN1AddV='2'）: Owner の見本（11-27 の 13 枚）から。4 行目に「追い詰められた側にも手がある・同席者が先に気づく」、
     5 行目に「前に出た物や出来事が別の意味で戻る・短い台詞か 1 動作で終える」、6 行目に「入力の数字は体や景色の変化に置き換える」。 */
  var ADD_V2 = [
    ['・その場にいる人物は、それぞれ自分の目的で小さく動く。全員が同じ反応をしない。言うだけで終わらせず、何かをしようとする。\n',
     '・その場にいる人物は、それぞれ自分の目的で小さく動く。全員が同じ反応をしない。言うだけで終わらせず、何かをしようとする。追い詰められた側にも、その人なりの手（取引・言い逃れ・時間かせぎ・逃げ道さがし）がある。異変には、主人公より先に同席者が気づいてよい。\n'],
    ['・前の場面で起きたこと（物・傷・見られたこと・約束）は消えない。次の場面の出発点にする。場面は、次が気になるところで終える。\n',
     '・前の場面で起きたこと（物・傷・見られたこと・約束）は消えない。次の場面の出発点にする。前に出た物や出来事が、あとの場面で別の意味を持って戻ってきてよい。場面は、短い台詞か 1 つの動作で、次が気になるところで終える。\n・入力に数字や割合があれば、数字のまま並べず、体・物・景色の変化に置き換えて書く。\n']
  ];
  /* ★ADD v3（2026-11-28・試験専用: v292DfixLEAN1AddV='3a'｜'3b'｜'3'）: Owner の見本（11-28 の同じ場面の並べ比べ）から。v2 の言い換えの上に足す。
     3a＝人物の厚み（やる側の態度・動作を誰かに向ける・初めて出た人物の目印と狙い）／3b＝主人公の目と耳・間（主人公の状態で見え方が変わる・動きを止めて音を書く・弱った人物に意思を残す）。
     どちらにも「直前の回の言い回しや絵をもう一度使わない」を付ける。 */
  var ADD_V3A = '・害を加える側・命じる側にも、態度を 1 つ書く（無表情、愉しげ、面倒そう など）。動作は、その場の誰かに向けて行う（見せる、聞かせる、遮る）。初めて出てきた人物には、その瞬間に目印を 1 つ（体・服・持ち物）と、狙いが分かる短い台詞か動作を 1 つ与える。\n';
  var ADD_V3B = '・場面は、主人公の目と耳を通して書いてよい（見えた、聞こえた気がした）。主人公の今の状態（怒り・変化・立場）で、見え方と言葉の選び方が変わる。主人公が黙っている回でも、声の調子か体の反応を一言書く。\n'
    + '・山場では、動きを一度止めて、その間に聞こえる音か見えるものを一文書く。弱った人物にも、まだ向けている意思を 1 つ残す（視線、手、一語）。弱い声は、ひらがなや途切れで書く。\n';
  var ADD_V3R = '・直前の回で使った言い回しや絵（同じ体の描写、同じ台詞）を、もう一度使わない。状態は一段進める。\n';
  /* ★CONT1（2026-11-28・試験専用: localStorage v292DfixCONT1On='1'／kill v292DfixCONT1Off='1'・既定 OFF＝送信バイト同一）:
     Owner の実プレイ「ひなたに肩を揉むよう命じる → 次のターンに別の人へ別のことを命じる → ひなたが揉んでいることが無くなっている」「少し前に使った物をまだ手に持っている文が出る」。
     書き方の約束に 2 行足す（続けている動作は、やめる理由が出るまで続く／使い終えた物は 1 句で手放す）。まず文だけで効くかを測る。効かなければ記録（続けていること・手に持つ物）を持つ形へ進む。 */
  var ADD_K1 = '・だれかが続けている動作（揉む・押さえる・支える・縛る・見張る・運ぶ など）は、やめる理由が書かれるまで続いている。別の人に別のことをさせても、前の人の動作は止めない。続けているなら「〜しながら」「手を止めずに」と 1 句入れ、やめるなら、やめた動きを 1 句書く。\n'
             + '・手に持った物は、使い終えたら 置く・しまう・返す のどれかを 1 句書いて手放す。前の回で使い終えた物を、理由なく手に持ったままにしない。\n';
  /* ★DLG1（2026-11-28・試験専用: localStorage v292DfixDLG1On='1'／kill v292DfixDLG1Off='1'・既定 OFF＝送信バイト同一）:
     Owner の実プレイ（iPhone・24 ターン目）「セリフがもうちょっとリアリティでないかな」。見えていた台詞は、丁寧な口調の人物の、整った文の決め台詞
     （何かが「もう鳴っています」「〜すれば、止めます」のような、状況をきれいにまとめた言い回し）。今の約束は、負荷が強いときの崩れ方と「気持ちを台詞で説明しない」だけで、
     落ち着いて話す人物の話し言葉らしさ・その場での狙い・人物ごとの口調には触れていない。3 行足す。 */
  var ADD_D1 = '・台詞は、その人がその場で相手から何かを得るため・かわすための言葉にする。格言や詩のような決め台詞、状況や世界をきれいにまとめて語る台詞は書かない。言いたいことの全部は言わせない（はぐらかす・別の話で返す・答えずに動く）。\n'
             + '・話し言葉で書く。言いかけてやめる、聞き返す、相手の言葉の一部をくり返す、短い受け（「いや」「で？」「……そう」）、言い直しを、ときどき混ぜる。1 人が続けて話すのは 2 文まで。長い台詞と一語の返事を混ぜる。\n'
             + '・口調は人物ごとに変える（語尾・一人称・言葉の硬さ・口ぐせ）。丁寧に話す人物も、整いすぎた文にしない。目の前の物・相手の名前・数・時刻など、具体的な言葉で話す。\n';
  /* DLG1 '2'（v292DfixDLG1On='2'）: 実機 D1 で「続けて話すのは 2 文まで」が守られず、3 文以上の台詞が 2 → 5・本文が 422 → 554 字に伸びた。長さの決まりを具体的にした形。 */
  var ADD_D2 = ADD_D1.replace('1 人が続けて話すのは 2 文まで。長い台詞と一語の返事を混ぜる。', '1 つの台詞は 1〜2 文、長くても 40 字ほど。説明が長くなるときは 1 人に続けて話させず、相手の問い・相づち・動作を挟んで、2〜3 回のやりとりに割る。一語の返事も混ぜる。')
             + '・台詞が増えても、本文全体は今までの長さのままにする（1 回の本文に台詞は多くて 6 つほど）。\n';
  /* DLG1 '3'（2026-11-29・Owner「上の案やってみよう！」＝全端末の既定 ON）: 台詞 1 つの長さだけ抑える（'2' の長さの決まり）。「本文全体は今までの長さのまま」は入れない
     （実機 D2 で '2' は地の文 271 → 238 字／ターン・体の反応の言葉 4.4 → 3.9／ターンと少し減った＝リアクションを削らないため）。
     kill: v292DfixDLG1Off='1'。試験で形を変えるとき: v292DfixDLG1On='1'（長さの決まりが弱い形）／'2'（本文全体も絞る形）。 */
  var ADD_D3 = ADD_D1.replace('1 人が続けて話すのは 2 文まで。長い台詞と一語の返事を混ぜる。', '1 つの台詞は 1〜2 文、長くても 40 字ほど。説明が長くなるときは 1 人に続けて話させず、相手の問い・相づち・動作を挟んで、2〜3 回のやりとりに割る。一語の返事も混ぜる。');
  var DLG1_DEFAULT = '3';
  function dlgMode(){ if (ls('v292DfixDLG1Off') === '1') return ''; var v = ls('v292DfixDLG1On'); return (v === '1' || v === '2' || v === '3') ? v : DLG1_DEFAULT; }
  function dlgOn(){ return !!dlgMode(); }
  function contOn(){ return ls('v292DfixCONT1Off') !== '1' && ls('v292DfixCONT1On') === '1'; }
  /* ★REACT1（2026-11-29・試験専用: v292DfixREACT1On='1'／kill v292DfixREACT1Off='1'・既定 OFF＝送信バイト同一）:
     Owner の 4 つの不満のうち「キャラ反応ない」。11-29「あとは反応やリアクション…」。今の約束は「体の反応で見せる」「息が上がると台詞が崩れる」まではあるが、
     (1) 主人公が何かした回に、された相手の反応を先に書く (2) 強い出来事の後、その人のできることが次の回も変わったまま、の 2 つが無い。
     GPT #127-YN: 言葉の数ではなく、負傷や衝撃で行動・判断・発話が実際に変わるかで評価する。→ 実機 R1（同じ場面の引き直しで ON／OFF を比べる）。 */
  var ADD_R1 = '・主人公が誰かに何かをした・言った回は、まず、された相手がどうなったかを書く（体・顔・声・とっさの動き）。相手の反応を飛ばして話を先へ進めない。反応の大きさは、されたことの大きさに合わせる（小さなことを大げさにしない・大きなことを流さない）。\n'
             + '・強い出来事（痛み・けが・恐怖・驚き・恥ずかしさ・疲れ）の後は、その人のできることが変わる（声が出ない・手が震えて物を落とす・痛む手を使えない・返事が遅れる・聞き返す・立てない・目を合わせない）。次の回に元どおりにしない。数回かけて少しずつ戻る。\n';
  /* ★REACT1 r2（20261129・実機 R1: '1' は頼みを 4/4 で止めた〔鍵束を取らない〕。'2' は 2 行目を「できること」から「動き方」に替え、頼みには応じると明記） */
  var ADD_R2 = ADD_R1.split('\n')[0] + '\n'
             + '・強い出来事（痛み・けが・恐怖・驚き・恥ずかしさ・疲れ）の後は、その人の動き方が変わる（痛む手をかばって反対の手を使う・手が震える・声が掠れる・動きが遅い・返事が一拍遅れる）。次の回に元どおりにしない。数回かけて少しずつ戻る。ただし、頼まれたこと・言われたことには応じる。問い返しやためらいで止めず、変わった動き方のまま、その回のうちにやり遂げる（その人の性格や事情で断るのが自然な場合は別）。\n';
  /* ★REACT1 r3（20261130・Owner「キャラのリアクション薄い」「戦闘でダメージ負った時・恐怖・絶望・絶叫」「平坦だとドラマチックさが無くなる」。実機 R2: '2' は今の形と大差なし。
     原因の見立て: 元の約束の「（息、短い音、一語、途切れ、無言）」が、強い痛みを小声と無言へ寄せている。'3' はその括弧を声の出る形へ差し替え、強さ別の例を 1 行足す。'1'・'2' の行は足さない） */
  var R3_OLD = '（息、短い音、一語、途切れ、無言）';
  var R3_NEW = '（叫び、悲鳴、うめき、泣き声、荒い息、一語、途切れ）';
  var ADD_R3 = '・強い出来事には、強い反応を書く。出来事が強いほど、声と体の反応を大きくする。斬られる・撃たれる・殴られる・骨が折れる＝叫ぶ、うめく、体が折れる、膝をつく、傷を押さえる、息が詰まる、汗や涙が出る。恐怖＝足がすくむ、後ずさる、声が裏返る、歯が鳴る、悲鳴を上げる。絶望＝力が抜けて座り込む、声が震える、泣き崩れる、叫ぶ、物に当たる。瀕死＝言葉が途切れる、目の焦点が合わない、手の力が抜ける。強い出来事なのに、声も表情も動かないままにしない。こらえる性格の人も、強い痛みや恐怖では体が先に反応し、こらえきれない分が声や顔に漏れる。反応の出方は人物ごとに変える（叫ぶ人、歯を食いしばって唸る人、泣く人、怒鳴る人）。小さな出来事には小さな反応のままにする。\n';
  /* ★REACT1 r4（2026-11-30・試験専用・既定 OFF）: v292DfixREACT1On='4'＝system は今の形のまま、今回の指示の文（user の deltaInstruction）の後ろに 1 文だけ足す。'5'＝'3' の system の言い換え＋この 1 文。
     実機 R3: system に置いた強さ別の例（'3'）では、叫び・悲鳴が 15 本中 0 本（今の形も 0）。入力に「絶叫」と書くと出る（Owner 11-30）＝入力のすぐそばの言葉は効く。CONT2 r6/r7 と同じ置き場所。鍵が無ければ user には触れない。 */
  var ADD_R4D = '（今回の本文で、誰かが斬られる・刺される・噛まれる・殴られる・折られる・焼かれるなど強い痛みを受けるとき、または強い恐怖や絶望に落ちるときは、その人物の最初の反応を声で書く。叫び・悲鳴・うめき・泣き声を、かぎかっこの台詞に音のまま書き、すぐ後ろに声の様子を一文で添える。痛みや恐怖が強いほど、声は大きく長くする。骨が折れる・肉を噛み裂かれる・深く斬られるほどなら、ふつうの人物は抑えきれない絶叫にする。こらえる性格の人物だけは、叫ばずに唸りや短い声にするが、それも必ずかぎかっこの中に書く。音と言い回しは人物と痛みの種類で変え、前の回と同じ形をくり返さない。「声にならない」「声を出さなかった」「息が漏れただけ」「声は平坦」で済ませない。周りの人物は、それを見てそれぞれ違う動きをする。強い出来事が無い回には、この注意を当てない。）';
  /* ★REACT1 r8（2026-11-30・試験専用。既定は '4' のまま）: 1 文の置き換え案を比べる。GPT #127-YP「これ以上伸ばさない・広げるときは置き換え・感情ごとの文は作らない」。
     '6'＝GPT の短い案（共通の原則だけ）／'7'＝痛み以外（恐怖・絶望・驚き・怒り・恥ずかしさ）と、そのあとの動き・判断・話し方への残り方を 1 文に入れ、強さの段は残した案。どちらも system は変えない */
  var ADD_R6D = '（強い出来事を受けた人物は、その瞬間の反応を性格・身体状態・状況に応じて具体的に示す。激痛や切迫した恐怖では、発声可能なら悲鳴や唸りも実際の台詞として描く。衝撃の大きさは動作・判断・発話にも反映し、次の回に突然元どおりにしない。軽い出来事を誇張せず、反応の形を画一化しない。）';
  var ADD_R7D = '（今回の本文で誰かが強い出来事を受けたら、その人物の最初の反応を、その瞬間の声でまず書く。痛み・恐怖・絶望・驚き・怒り・恥ずかしさのどれでも、強いほど大きく、その人物の性格に合った形にする。骨が折れる・肉を裂かれるほどの痛みや、命の危険を感じる恐怖なら、ふつうの人物は抑えきれない叫びを、かぎかっこの台詞に音のまま書く。こらえる性格の人物は唸りや短い声にするが、それも必ずかぎかっこの中に書く。「声にならない」「声を出さなかった」で済ませない。受けた衝撃は、そのあとの動き・判断・話し方にも残す。前の回と同じ音や言い回しをくり返さず、軽い出来事を大げさにしない。）';
  /* ★REACT2（2026-12-05・既定 ON＝'8'・全端末。前の形へ戻す鍵 v292DfixREACT1On='4'／全部止める v292DfixREACT1Off='1'）: 悲鳴の指示のぶつかりを 1 つにまとめる置き換え（Owner 12-05 10:38「1 で進めて」）。
     今の '4' は「強いほど大きく長く」「声にならないで済ませない」を恐怖・痛みの全部に掛け、system の「（息、短い音、一語、途切れ、無言）」と正反対だった。
     '8'＝ふだんは息・短い声・沈黙／体を壊されるほどの痛み・逃げ場のない絶望の最初の一瞬だけ叫びを 1 回、そのあとは途切れ／こらえる人物は唸り。台詞の形は <say>（かぎかっこと言わない）。
     system の括弧も同じ決まりに合わせる（R8_NEW）。足すのではなく置き換え: user の 1 文は '4' より短い。 */
  var ADD_R8D = '（今回の本文で誰かが痛み・恐怖・絶望を受けるときの声について。ふだんの痛み・驚き・怖さは、息、短い声、一語、沈黙でよい。骨が折れる・肉を裂かれる・体を潰されるほどの痛みや、逃げ場のない絶望に落ちた最初の一瞬だけ、ふつうの人物は抑えきれない叫びを、台詞（<say>）に音のまま一度だけ書き、すぐ後ろに声の様子を一文で添える。この一瞬を「声にならない」で済ませない。叫びのあとは声が続かず、途切れた単語と息になる。こらえる性格の人物は叫ばないが、唸りや短い声を必ず台詞に書く。音と言い回しは人物と痛みの種類で変え、前の回と同じ形をくり返さない。周りの人物は、それを見てそれぞれ違う動きをする。強い出来事が無い回には、この注意を当てない。）';
  var R8_NEW = '（息、短い音、一語、途切れ、沈黙。体を壊されるほどの痛みや絶望の最初の一瞬だけは叫びになる）';
  function reactText(){ var m = reactMode(); return m === '8' ? ADD_R8D : (m === '6' ? ADD_R6D : (m === '7' ? ADD_R7D : ADD_R4D)); }
  function reactUser(b){
    try { var RT = reactText();
      var ui = -1; for (var i = b.messages.length - 1; i >= 0; i--){ var m = b.messages[i]; if (m && m.role === 'user' && typeof m.content === 'string' && m.content.indexOf('"protagonist"') >= 0){ ui = i; break; } }
      if (ui < 0) return false;
      var u = b.messages[ui].content, ct = u.indexOf('\n\n━'), head = ct < 0 ? u : u.slice(0, ct), tail = ct < 0 ? '' : u.slice(ct);
      var o = JSON.parse(head); if (!o || typeof o !== 'object' || Array.isArray(o) || typeof o.deltaInstruction !== 'string' || o.deltaInstruction.indexOf(RT) >= 0 || JSON.stringify(o, null, 2) !== head) return false;
      o.deltaInstruction += RT;
      b.messages[ui].content = JSON.stringify(o, null, 2) + tail;
      return true;
    } catch(e){ return false; }
  }
  function reactMode(){ if (ls('v292DfixREACT1Off') === '1' || a2sOn()) return ''; var v = ls('v292DfixREACT1On'); return (v === '1' || v === '2' || v === '3' || v === '4' || v === '5' || v === '6' || v === '7' || v === '8') ? v : '8'; }   /* ★REACT2（2026-12-05・Owner 10:38「1 で進めて」）: 既定＝'8'（全端末）。前の形は v292DfixREACT1On='4'。   /* ★r7（2026-11-30・Owner「オンでいいよ」）: 既定 ON＝'4'（全端末）。kill: v292DfixREACT1Off='1' で送信バイトは元どおり。'1'〜'3'・'5' は試験用に残す（片づけ候補） */
  function reactOn(){ return reactMode() !== ''; }
  function addText(){
    var a = ADD, v = ls('v292DfixLEAN1AddV');
    if (v === '2' || v === '3a' || v === '3b' || v === '3') ADD_V2.forEach(function(r){ if (a.split(r[0]).length === 2) a = a.replace(r[0], function(){ return r[1]; }); });
    if (v === '3a' || v === '3b' || v === '3') { var ex = (v !== '3b' ? ADD_V3A : '') + (v !== '3a' ? ADD_V3B : '') + ADD_V3R, k = a.indexOf('・ここまでの約束は本文の書き方だけに当てる'); a = k >= 0 ? a.slice(0, k) + ex + a.slice(k) : a + ex; }
    if (dlgOn()) { var kd = a.indexOf('・ここまでの約束は本文の書き方だけに当てる'); var dM = dlgMode(), dT = dM === '2' ? ADD_D2 : (dM === '1' ? ADD_D1 : ADD_D3); a = kd >= 0 ? a.slice(0, kd) + dT + a.slice(kd) : a + dT; }   /* ★DLG1 */
    if (contOn()) { var kc = a.indexOf('・ここまでの約束は本文の書き方だけに当てる'); a = kc >= 0 ? a.slice(0, kc) + ADD_K1 + a.slice(kc) : a + ADD_K1; }   /* ★CONT1 */
    if (reactMode() === '8' && a.indexOf(R3_OLD) >= 0) a = a.replace(R3_OLD, R8_NEW);   /* ★REACT2 */
    if (reactOn() && reactMode() !== '4' && reactMode() !== '6' && reactMode() !== '7' && reactMode() !== '8') { var rM = reactMode() === '5' ? '3' : reactMode(), rT = rM === '3' ? ADD_R3 : (rM === '2' ? ADD_R2 : ADD_R1); if (rM === '3' && a.indexOf(R3_OLD) >= 0) a = a.replace(R3_OLD, R3_NEW); var kr = a.indexOf('・ここまでの約束は本文の書き方だけに当てる'); a = kr >= 0 ? a.slice(0, kr) + rT + a.slice(kr) : a + rT; }   /* ★REACT1 */
    return a;
  }
  function addOn(){ return ls('v292DfixLEAN1AddOff') !== '1' && !a2sOn(); }   /* ★A2SEND1: 手直し版の物語では書き方の決まりを足さない（試験 A2G の鍵 LEAN1AddOff と同じ） */   /* 既定 ON（kill: v292DfixLEAN1AddOff='1'） */
  /* ★CONT2（2026-11-28・試験専用: localStorage v292DfixCONT2On='1'／kill v292DfixCONT2Off='1'・既定 OFF＝送信バイト同一・記録もしない）:
     Owner「（続けている動作が消える・使った物を持ったまま・脱いだ服を着ている）これは上手く直したい」。変わる出来事が本文に書かれるまで続くはずの状態を、人物ごとの短い控えとして持つ。
       ・読み取り（毎ターンの記録係・追加の呼び出しなし）に、その回の本文から 続き／手／服 を書いてもらう。分からないものは書かない。
       ・控えは、書かれなければそのまま残す（＝その回に触れられなくても続いている）。「終わり」「なし」と書かれたら消す。服は期限なし、続きは 8 ターン、手は 3 ターン触れられなければ消す。
       ・毎ターン、本文を書く AI に【いま続いていること】として渡す（人物の状態の節の直後）。
     前の回までの控えは読み取りの AI に渡さない（fill1 の実測: 渡すと写しを作る）。物語の ID が分からないときは何もしない。取り消しで戻ったターンより先の控えは使わない。
     参考にした作り: 利用者作の状態トラッカー（人物ごとに 位置・していること・着ている物 を持ち、直近の発言の直前に今の状態をまるごと渡す）、SCORE（説明の無い状態の変化は前の状態を保つ）。 */
  /* r5（2026-11-29・置き場所の変更。既定 OFF のまま＝実機の関門の後に ON）: 控えを端末だけの鍵（v292DfixCONT2_<物語>）から、人物の状態（fix77 の store＝v292Dfix77States）へ移す。
       理由: 端末だけの鍵は ①iPhone と PC で食い違う ②物語を消しても残る ③取り消しで戻らない ④Vault で隠した物語の中身が別の鍵に平文で残る。
       人物の状態は、物語と一緒に同期・削除され、取り消しで戻る（fix302）。新しい鍵は作らない。項目は c2c／c2h／c2w（文）と c2ct／c2ht／c2wt（書かれた回）。
     流れ: 読み取りの結果を <state who 続き 手 服> として本文の後ろに足す（fix77 は知らない属性を読み飛ばす）→ 本文の解析のとき（fix77・fix190 の後・同じ admission の内側）に cont2Capture が store に書く。
       本文を書く AI へ渡す節・読み取りへの問いは store を読むだけ（書かない）。服は 30 ターン触れられなければ外す（r4 までは期限なし）。服も「元どおりになったか」を読み取りに聞く。
       節に出すのは、その場にいる人（【各キャラの現在の状態】に名前がある人）・主人公・直近 3 ターンに書かれた控えだけ。 */
  /* r6（2026-11-29・実機 C5 の結果から。既定 OFF のまま）: 置き場所（人物の状態）は実機で動いた。一方で 控えの付き方・消え方・守られ方に穴があった:
       (1) 節があっても、重なる指示で動作をやめた（T2）→ 渡す場所を system の節から、user の JSON の "ongoing" へ移す（「誰に教わった」で user 側に置くと守られた前例＝EXPQ）。
           v292DfixCONT2Pos='sys' で元の節に戻せる。user の形が想定と違うときも元の節。
       (2) 机に戻した鍵束が 3 ターン残った／手を離した後も「揉まれている」が 2 ターン残った → 読み取りに、前の回からの控え 1 つずつについて
           続く／終わり／不明 を必ず答えさせる（<keep who k v/>・state の行より先）。加えて、持ち物は「物の名前のすぐ後ろに 戻す・置く・しまう・返す・渡す・落とす」が
           入力か本文にあれば、読み取りの答えを待たずに外す。入力に やめて・止めて・もういい があれば「続き」を外す（外す側の誤りは、何も言わなくなるだけ）。
       (3) 上着を脱いだのに服の控えが付かなかった → 本文に 服の語＋脱ぐ・着る 等／手に取る 等の言い方があるときだけ、読み取りに「必ず書く」と足す。
       (4) GPT #127-YN: 続いていることを毎回説明し直させない（前提として渡す）。期限切れは「何も言わなくなる」だけ。
       調べる口: v292DfixCONT2Dbg='1' のときだけ、読み取りへの問いと答えを直近 4 回ぶんメモリに持つ（保存しない）＝ __v292DfixLEAN1.cont2.dbg()。 */
  /* r7（2026-11-29・実機 C6 の結果から。既定 OFF のまま）: 控えを渡すだけでは、重なる指示の回に動作は続かなかった（同じ場面の引き直し 8 本中 8 本で手が止まった・置き場所の差なし）。
       本文では「新しい指示に驚いて手を止める」反応として書かれ、読み取りが「終わり」と答えて控えも消えていた。→ 考え方を変える:
       ・プレイヤーが頼んだ動作（入力が頼みの形で、その人の名前が入っている回に付いた「続き」）は「頼み」として持つ（c2co）。プレイヤーが止める（やめて・止めて・もういい）まで続くもの。
       ・頼みの動作が本文で止まっても、消さずに「中断」にする（c2cp）。次の回に「途中で止まっている。今回、再開する」と渡す。2 回続けて止まったままなら外す。
       ・頼みが続いている回は、今回の指示の文（deltaInstruction）の後ろに「今回の入力は、これをやめさせる指示ではない。手が止まるのは一瞬だけ」を足す。
       ・頼みの動作の期限は 12 ターン（ほかは 6）。 */
  /* ★既定 ON（2026-11-29・20261129-cont2on・全端末。kill: v292DfixCONT2Off='1'）: 実機 C5〜C8 を経て ON にした。
       置き場所・安全側（C5・C6・C7・C8）: 本文と会話カードへの印の漏れ 0／保存は毎回 CLEAN・hold と sfx 0／開き直しで残る／kill 鍵で送られない／別の物語に混ざらない／生成し直しで前の回の内容に戻る。
       続いている動作（C7・同じ場面の引き直し）: 頼みの扱いあり 5 本中 3 本で続いた・なしは 12 本中 0 本（C6 の 8 本＋C7 の 4 本）。次の回の再開 3 本中 2 本。
       持ち物（C8）: 拾う → 持ったまま → 置いた回に外れる。服（C8）: 脱いだ回に付き 2 ターン残る。着直した回に「上着を着た」が新しい控えとして残った → r8 で「元どおり」と読む。
       実機で未確認: iPhone と PC の行き来／「取り消す」（confirm が出るため押せない）。どちらも人物の状態と同じ値・同じ仕組み（fix302 は store をまるごと戻す）に乗っている。 */
  var CONT2_DEFAULT = true;
  function cont2On(){ if (ls('v292DfixCONT2Off') === '1') return false; return CONT2_DEFAULT || ls('v292DfixCONT2On') === '1'; }
  var ct2 = { take: 0, set: 0, clear: 0, expire: 0, inject: 0, lines: 0, last: null }, ct2Dbg = [];
  var CONT2_SYS = '\n・同じ行に、本文に書かれているときだけ次も足す（書かれていない・分からないものは書かない。推測で埋めない）。足すときは who のすぐ後ろ（からだ より前）に書く:'
    + '\n　続き="…"：だれかに命じられた・自分で決めて、しばらく続ける動作（揉む・見張る・支える・運ぶ・押さえる・縛られている など）を、その回の終わりの時点でまだ続けているときの動作と相手（例: 続き="律の肩を揉んでいる"）。その回でやめた・終わったと書かれていれば 続き="終わり"。書く・握る・見る・振り向く のような一瞬の動作は書かない。'
    + '\n　手="…"：その回の終わりに手に持っている物（例: 手="鍵束"）。置いた・しまった・渡した・落としたと書かれていれば 手="なし"。'
    + '\n　服="…"：脱いだ・着た・はだけた・濡れた・破れた など、服の状態が変わったと書かれているときの今の状態（例: 服="上着を脱いでシャツ姿"）。元どおりに着直したと書かれていれば 服="元どおり"。';
  function cont2Sid(){ try { var F = G.__v292Dfix697, x = F && typeof F.status === 'function' ? F.status() : null; var id = x && x.storyId; return (typeof id === 'string' && /^[A-Za-z0-9_-]{4,40}$/.test(id)) ? id : null; } catch(e){ return null; } }
  function cont2Turns(){ try { var S = typeof G.__chronicleGetState === 'function' ? G.__chronicleGetState() : null; return (S && Array.isArray(S.turns)) ? S.turns.length : null; } catch(e){ return null; } }
  var CONT2_TTL = { c: 6, h: 3, w: 30 }, CONT2_END = { c: /^(?:終わり|終了|なし|無し|やめた|止めた)$/, h: /^(?:なし|無し|何も持っていない|空)$/, w: /^(?:元どおり|元通り|着直した|着た|なし|無し|普段どおり)$/ };
  function cont2Prune(L, now){   /* 取り消しで戻った先の控え・期限切れを外す */
    Object.keys(L).forEach(function(n){ var e = L[n]; if (!e || typeof e !== 'object') { delete L[n]; return; }
      ['c', 'h', 'w'].forEach(function(k){ var x = e[k]; if (!x) return; if (typeof x.t !== 'number' || x.t > now || now - x.t > CONT2_TTL[k])   /* r2: 読み取りは本文が積まれる前に走る（その回の番号＝本数＋1）。取り消し・生成し直しで捨てた回の控え（番号が今の本数より大きい）は使わない */ { delete e[k]; ct2.expire++; } });
      if (!e.c && !e.h && !e.w) delete L[n]; });
    return L;
  }
  function cont2Take(L, who, tg, turn){   /* 読み取りの 1 行から控えを直す */
    var ch = 0;
    Object.keys(C2N).forEach(function(k){
      var v = cont2Value(tg, k); if (!v || v === '不明') return;
      var e = L[who] || (L[who] = {});
      if (CONT2_END[k].test(v)) { if (e[k]) { delete e[k]; ct2.clear++; ch++; } }
      else { e[k] = { v: v, t: turn }; ct2.set++; ch++; }
      if (!e.c && !e.h && !e.w) delete L[who];
    });
    return ch;
  }
  var C2N = { c: '続き', h: '手', w: '服' }, C2E = { c: '終わり', h: 'なし', w: '元どおり' }, C2F = { c: ['c2c', 'c2ct'], h: ['c2h', 'c2ht'], w: ['c2w', 'c2wt'] };
  function cont2Value(tg, k){
    var m = new RegExp('(?:^|[\\s"])' + C2N[k] + '\\s*=\\s*"([^"<>]{1,40})"').exec(tg);
    var v = m ? m[1].replace(/[\r\n]/g, ' ').trim() : '';
    return /^[…\.。\s—-]*$/.test(v) ? '' : v;
  }
  function cont2Attrs(tg, prior){
    var o = {};
    ['c', 'h', 'w'].forEach(function(k){
      var v = cont2Value(tg, k).replace(/\s+/g, ' ');
      if (!v || (v === '不明' && !(prior && prior[k]))) return;   /* 既存欄の不明は送出枠だけ保ち、反映時は無更新 */
      o[k] = CONT2_END[k].test(v) ? C2E[k] : v;
      if (k === 'w' && o[k] !== C2E.w && /着直|着た|着ている|を着る|羽織り直|袖を通し|元どおり|元通り|身に着け直/.test(v) && !/脱|はだけ|破|裂|濡|裸|下着|半|片|乱/.test(v)) o[k] = C2E.w;   /* r8（実機 C8）: 「上着を着た」は元どおりと読む */
    });
    if (o.c != null && /(?:^|[\s"])頼み\s*=\s*"1"/.test(tg)) o.o = true;   /* r7: プレイヤーの頼みで始まった動作 */
    return o;
  }
  function cont2Ttl(k, s){ return (k === 'c' && s && s.c2co === 1) ? 12 : CONT2_TTL[k]; }
  function cont2Share(a, b){ a = String(a || ''); b = String(b || ''); var n = 0, seen = {}; for (var i = 0; i + 2 <= a.length; i++){ var g = a.slice(i, i + 2); if (!seen[g] && b.indexOf(g) >= 0){ seen[g] = 1; n++; } } return n >= 2; }   /* 同じ動作の言い直しか（2 字の並びが 2 つ以上重なる） */
  function cont2St(){ try { var x = G.__v292Dfix77Store; return (x && typeof x === 'object') ? x : null; } catch(e){ return null; } }
  function cont2Hero(){ try { var S = typeof G.__chronicleGetState === 'function' ? G.__chronicleGetState() : null; var n = S && S.cast && S.cast.hero && S.cast.hero.name; return typeof n === 'string' ? n : ''; } catch(e){ return ''; } }
  function cont2View(now){   /* store を読むだけ。今の本数より先の回（取り消しで捨てた回）・期限切れは出さない */
    var st = cont2St(), L = {}; if (!st || typeof now !== 'number') return L;
    Object.keys(st).forEach(function(n){ var s = st[n]; if (!s || typeof s !== 'object') return; var e = {};
      ['c', 'h', 'w'].forEach(function(k){ var v = s[C2F[k][0]], t = s[C2F[k][1]]; if (typeof v === 'string' && v && typeof t === 'number' && t <= now && now - t <= cont2Ttl(k, s)) e[k] = { v: v, t: t }; });
      if (e.c && s.c2co === 1) e.c.o = true;
      if (e.c && typeof s.c2cp === 'number' && s.c2cp <= now) e.c.p = s.c2cp;
      if (e.c && e.c.p != null && now - e.c.p > 2) delete e.c;   /* 中断のまま 3 ターン → 言わなくなる */
      if (e.c || e.h || e.w) L[n] = e; });
    return L;
  }
  /* 本文の解析のとき（Planner._parseExtensions・fix77／fix190 の後）に、<state> の 続き／手／服 を store へ書く。
     admission の外・物語の切り替わりの途中では何も触らない（fix190 の persist と同じ決まり）。fix77 が受け取らなかった名前（store に無い名前）には書かない。 */
  /* CONT2PAIR1　同じ画面で書込み方式が途中で変わらないよう、起動時に固定する。 */
  var cont2PairOff = ls('v292DfixCONT2PAIR1Off') === '1';
  function cont2Capture(plan, ctx){
    try {
      if (!cont2On()) return plan;
      var raw = (ctx && typeof ctx.raw === 'string') ? ctx.raw : '';
      var st = cont2St(), now = cont2Turns(); if (!st || now == null) return plan;
      var has = !!raw && raw.indexOf('<state') >= 0 && /(?:続き|手|服)\s*=\s*"/.test(raw);
      if (!has && !Object.keys(st).some(function(n){ var e0 = st[n]; return e0 && typeof e0 === 'object' && (e0.c2c != null || e0.c2h != null || e0.c2w != null); })) return plan;
      try { var A = G.__v292DfixDAdm; if (A && typeof A.syncGuard === 'function') { var g = A.syncGuard('lean1.cont2'); if (g && g.hold) { ct2.hold = (ct2.hold || 0) + 1; return plan; } } } catch(_a){ return plan; }
      try { var F5 = G.__v292Dfix532; if (F5 && typeof F5.curSfx === 'function' && !(F5.off && F5.off()) && F5.curSfx() !== F5.loadedSfx()) { ct2.sfx = (ct2.sfx || 0) + 1; return plan; } } catch(_s){}
      /* この回の番号: 読み取りのときに数えた番号（本数＋1）を優先する（解析が本文を積む前か後かに左右されない） */
      var turn = (typeof ct2.fillT === 'number' && Math.abs(ct2.fillT - (now + 1)) <= 1) ? ct2.fillT : now + 1;
      var re = /<state\b[^>]*?\/?>/g, m, ch = 0;
      while ((m = re.exec(raw)) !== null){
        var w = /\bwho\s*=\s*"([^"<>]{1,24})"/.exec(m[0]); if (!w) continue;
        var e = st[w[1]]; if (!e || typeof e !== 'object') continue;
        var a = cont2Attrs(m[0]);
        ['c', 'h', 'w'].forEach(function(k){ if (a[k] == null) return; var f = C2F[k];
          if (k === 'c' && a[k] === '中断') {   /* r7: 頼みの動作が本文で止まった → 1 回目は「中断」として残す。中断のまま 2 回目なら外す */
            if (e.c2c != null) { if (typeof e.c2cp === 'number' && e.c2cp < turn) { delete e.c2c; delete e.c2ct; delete e.c2co; delete e.c2cp; ct2.clear++; } else { e.c2cp = turn; ct2.pause = (ct2.pause || 0) + 1; } ch++; }
            return; }
          if (a[k] === C2E[k]) { if (e[f[0]] != null) { delete e[f[0]]; delete e[f[1]]; if (k === 'c') { delete e.c2co; delete e.c2cp; } ct2.clear++; ch++; } }
          else { var old = e[f[0]]; e[f[0]] = a[k]; e[f[1]] = turn; ct2.set++; ch++;
            if (k === 'c') { delete e.c2cp; if (a.o) e.c2co = 1; else if (!(e.c2co === 1 && old && cont2Share(old, a[k]))) delete e.c2co; } } });
      }
      Object.keys(st).forEach(function(n){ var e2 = st[n]; if (!e2 || typeof e2 !== 'object') return;   /* 期限を過ぎた控えは、保存からも外す（r6: この回に書くものが無くても外す） */
        ['c', 'h', 'w'].forEach(function(k){ var f = C2F[k]; if (e2[f[0]] != null && (typeof e2[f[1]] !== 'number' || turn - e2[f[1]] > cont2Ttl(k, e2) + 1 || (k === 'c' && typeof e2.c2cp === 'number' && turn - e2.c2cp > 3))) { delete e2[f[0]]; delete e2[f[1]]; if (k === 'c') { delete e2.c2co; delete e2.c2cp; } ct2.expire++; ch++; } }); });
      if (!ch) return plan;
      /* 本文解析中は採否を E64 に委ねる。解析外を示す false のときだけ直接保存する。 */
      if (!cont2PairOff && G.__v292DfixE64.stageWrite('v292Dfix77States', st) !== false) return plan;
      try { G.localStorage.setItem('v292Dfix77States', JSON.stringify(st)); ct2.persist = (ct2.persist || 0) + 1; } catch(_p){}   /* fix190 と同じ書き方（物語ごとの鍵へは fix246 が振り分ける） */
    } catch(e){}
    return plan;
  }
  cont2Capture.__v292DfixCONT2 = true;
  /* NOTE1（2026-11-29）: キャラ一覧から、続いていること（動作・手に持つ物・服）を手で入れる・消す。
     Owner 17:23「途中から実装したからまた一回脱がないとダメかな」＝途中から始めた物語では、前に脱いだ服の控えが無い → 手で入れられるようにする。
     書く先は本文の解析のときと同じ人物の状態。admission の外・物語の切り替わりの途中では書かない。状態の記録がまだ無い人物には書かない（NOENTRY）。
     手で入れた動作は「頼み」と同じ扱い（プレイヤーが止めるまで続く）。空で保存すると、その項目を消す。 */
  function cont2Manual(name, vals){
    try {
      if (!cont2On()) return { ok: false, code: 'OFF' };
      var st = cont2St(), now = cont2Turns(); if (!st || now == null) return { ok: false, code: 'NOSTATE' };
      var e = st[String(name || '')]; if (!e || typeof e !== 'object') return { ok: false, code: 'NOENTRY' };
      try { var A = G.__v292DfixDAdm; if (A && typeof A.syncGuard === 'function') { var g = A.syncGuard('lean1.cont2.manual'); if (g && g.hold) return { ok: false, code: 'HOLD' }; } } catch(_a){ return { ok: false, code: 'HOLD' }; }
      try { var F5 = G.__v292Dfix532; if (F5 && typeof F5.curSfx === 'function' && !(F5.off && F5.off()) && F5.curSfx() !== F5.loadedSfx()) return { ok: false, code: 'HOLD' }; } catch(_s){}
      var ch = 0, prior = Object.assign({}, e); vals = vals || {};
      ['c', 'h', 'w'].forEach(function(k){ if (!Object.prototype.hasOwnProperty.call(vals, k)) return; var f = C2F[k];
        var v = String(vals[k] == null ? '' : vals[k]).replace(/[<>"\r\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
        if (!v) { if (e[f[0]] != null) { delete e[f[0]]; delete e[f[1]]; if (k === 'c') { delete e.c2co; delete e.c2cp; } ch++; } return; }
        e[f[0]] = v; e[f[1]] = now; if (k === 'c') { e.c2co = 1; delete e.c2cp; } ch++; });
      if (!ch) return { ok: true, changed: 0 };
      try { G.localStorage.setItem('v292Dfix77States', JSON.stringify(st)); }
      catch(_p){   /* 保存できなければ同じ参照を入力前に戻し、再試行できるようにする */
        Object.keys(e).forEach(function(k){ if (!Object.prototype.hasOwnProperty.call(prior, k)) delete e[k]; });
        Object.assign(e, prior);
        return { ok: false, code: 'SAVE' };
      }
      ct2.manual = (ct2.manual || 0) + 1;
      return { ok: true, changed: ch };
    } catch(e){ return { ok: false, code: 'ERR' }; }
  }
  function cont2For(name){   /* 一覧に見せる用: その人物の、いま有効な控え（無ければ null）。読むだけ */
    try { if (!cont2On()) return null; var now = cont2Turns(); if (now == null) return null; var e = cont2View(now)[String(name || '')]; if (!e) return null;
      return { c: e.c ? e.c.v : '', h: e.h ? e.h.v : '', w: e.w ? e.w.v : '', asked: !!(e.c && e.c.o), paused: !!(e.c && e.c.p != null), has: !!(cont2St() || {})[String(name || '')] };
    } catch(e){ return null; }
  }
  (function cont2Install(){   /* fix77 の後ろに並べる（fix77 がまだ居なければ待つ） */
    var tries = 0;
    function go(){
      try { var P = (0, eval)('typeof Planner!=="undefined"?Planner:null');
        if (P && Array.isArray(P._parseExtensions)) {
          if (P._parseExtensions.some(function(f){ return f && f.__v292DfixCONT2; })) return true;
          if (P._parseExtensions.some(function(f){ return f && f.__v292Dfix77; }) || tries > 40) { P._parseExtensions.push(cont2Capture); return true; }
        } } catch(e){}
      return false;
    }
    function loop(){ tries++; if (!go() && tries < 120) G.setTimeout(loop, 250); }
    try { if (typeof G.setTimeout === 'function') { G.setTimeout(loop, 0); if (typeof G.setInterval === 'function') G.setInterval(function(){ try { if (cont2On()) go(); } catch(e){} }, 3000); } } catch(e){}
  })();
  /* r4（実機 recheck_ym10: 本文に「手が肩から離れた」と書かれた後も、控えの「続き」が 2 ターン残った。読み取りは前の回の控えを知らないので「終わり」と書けない）:
     前の回から続いていること（続き・手）だけを、名前と数語で読み取りに見せ、「この回の本文でやめた・終わった・手放したと書かれているか」だけを答えてもらう（状態の文は渡さない＝写しを作らせない）。 */
  function cont2Ask(batch){
    try { var now = cont2Turns(); if (now == null) return '';
      var L = cont2View(now), ls2 = [];
      Object.keys(L).slice(0, 6).forEach(function(n){
        ['c','h','w'].forEach(function(k){ if (L[n][k]) ls2.push('・'+n+'｜'+C2N[k]+': '+L[n][k].v); });
      });
      if (batch && ls2.length) {
        batch.sig = JSON.stringify([healCtx(),now,L]);
        batch.keys = ls2.map(function(x){ return x.split(': ')[0]; });
      }
      if (!ls2.length) return '';
      return '\n・（前の回から続いていること）下の各行について、この回の本文の終わりの時点でどうなったかを、state の行より先に、必ず 1 行ずつ答える: <keep who="名前" k="続き" v="続く"/>。'
        + 'k は 続き・手・服 のどれか。v は 続く（まだ続けている・まだ持っている・服がそのまま）／終わり（やめた・手が離れた・終わった・続けられなくなった・置いた・しまった・渡した・着直した・着替えた と本文に書かれている）／不明（この回の本文に出てこない）のどれか。下の文を state の行に写さない。\n' + ls2.join('\n');
    } catch(e){ return ''; }
  }
  var CONT2_PICK = /手に取|引き抜|抜き取|取り上げ|つまみ上げ|掴ん[だで]|手にし[たて]|拾い上げ|拾っ[たて]|掴み上げ|握りしめ|握っ[たて]|受け取|持ち上げ|抜き放|構え[たて]|取り出し/;
  var CONT2_WEAR = /(?:上着|ジャケット|コート|シャツ|ブラウス|セーター|カーディガン|服|制服|スーツ|ドレス|着物|浴衣|ズボン|スカート|靴|靴下|手袋|帽子|ネクタイ|マフラー|エプロン|下着|ボタン|帯)[^。\n]{0,12}(?:脱|はだけ|外し|外す|破|裂|濡|着[たてるせ直替込]|羽織|履|まとっ|緩め)/;
  var CONT2_REL = '(?:戻|置[いきくけこ]|しま[いうっ]|仕舞|返[しす]|渡[しす]|落と|手放|放り|投げ|預け)';
  var CONT2_STOP = /やめ(?:て|ろ|よう|なさい|にし)|止め(?:て|ろ|なさい)|もういい|もう十分|手を(?:止|離|放)|そこまで(?:で|に)/;
  var CONT2_REQ = /(?:て|で)(?:くれ|ください|下さい|ほしい|欲しい|やって|やれ|もらえ|ちょうだい|おいて)|しろ|せよ|なさい|頼む|頼んだ|命じ|お願い/;
  function cont2Asked(inp, who){   /* 入力が頼みの形で、その人の名前（または姓・名）が入っているか */
    try { inp = String(inp || ''); if (!inp || !CONT2_REQ.test(inp)) return false; return String(who || '').split(/[ 　]+/).concat([String(who || '').replace(/[ 　]+/g, '')]).some(function(p){ if (!p) return false; if (p.length >= 2) return inp.indexOf(p) >= 0;
        return new RegExp('(?:^|[「『、。，,\\s　])' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=[、，,。！!？?\\s　]|さん|ちゃん|くん|君|様|[にをのはがもと])').test(inp); });   /* 1 字の名（冴・紬 など）は、前後の形で見る */
    } catch(e){ return false; }
  }
  function cont2Trig(txt){   /* 本文に決まった言い方があるときだけ、読み取りに「必ず書く」を足す */
    var t = ''; txt = String(txt || '');
    if (CONT2_PICK.test(txt)) t += '\n・この回の本文には、物を手に取る・受け取る記述がある。その回の終わりにだれが何を手にしているかを、その人の行の 手="…" に必ず書く（その回のうちに手放していれば書かない）。';
    if (CONT2_WEAR.test(txt)) t += '\n・この回の本文には、服を脱ぐ・着る・変える記述がある。だれの服がどうなったかを、その人の行の 服="…" に必ず書く（例: 服="上着を脱いでシャツ姿"）。';
    return t;
  }
  function cont2Released(v, txt, accept){   /* 持ち物の名前のすぐ後ろに、手放す言い方があるか */
    try { v = String(v || ''); var cores = [v], k = v.lastIndexOf('の'); if (k >= 0 && v.length - k - 1 >= 2) cores.push(v.slice(k + 1));
      return cores.some(function(c){
        if (c.length < 2) return false;
        var re = new RegExp(c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[^。\\n「」]{0,14}' + CONT2_REL,'g'), m;
        while ((m = re.exec(txt))) { if (!accept || accept(m.index,m[0])) return true; re.lastIndex = m.index + c.length; }
        return false;
      });
    } catch(e){ return false; }
  }
  /* HOLDITEM1: 照会済みの継続回答を、別人が手放したという本文だけで覆さない。 */
  function cont2OtherHand(who, item, txt, asked, reply){
    try {
      if (ls('v292DfixHoldItem1Off') === '1' || typeof reply !== 'string' || /<end\b/.test(reply)) return false;
      var row = '・'+who+'｜手: '+item;
      if (asked.split('\n').filter(function(x){return x === row;}).length !== 1) return false;
      var N = waNames(cont2Hero()), mine = N.keys.filter(function(n){return N.al[n] === who;});
      if (!mine.length) return false;
      function own(t){return mine.some(function(n){return t.indexOf(n) >= 0;});}
      var lines = txt.replace(/[ 　]/g,'').split(/[。\n「」！？]/).filter(own);
      if (!lines.some(function(t){return t.indexOf(item) >= 0;}) &&
          lines.some(function(t){return /を/.test(t) && new RegExp(CONT2_REL).test(t.slice(t.indexOf('を')+1));})) return false;
      // 品名直前の主題・主格を引く。本人・不詳・共同動作が混じれば保護しない。
      return !cont2Released(item,txt,function(at, hit){
        var pre = txt.slice(0,at).split(/[。\n「」！？、，,]/).pop().replace(/[ 　]/g,'');
        var m = /^(.*)[はがも][^はがも]*$/.exec(pre);
        return !m || own(pre + hit) || !N.keys.some(function(n){return m[1].endsWith(n) && N.al[n] !== who;});
      });
    } catch(_hi){ return false; }
  }
  /* HANDMOVE1: 「視線を戻した」等を物の返却と数えない。既存の手の期限は延ばさない。 */
  function cont2NonRelease(who, L, item, txt, asked, reply){
    try {
      if (ls('v292DfixHandMove1Off') === '1' || typeof reply !== 'string' ||
          !/^[ぁ-んァ-ヶー一-龠々 　]{1,24}$/.test(who) || !/^[ぁ-んァ-ヶー一-龠々]{2,24}$/.test(item) ||
          /[「」『』｢｣＂‘’“”"'＇〝〟«»‹›？?]|(?:なら|たら|かもしれ)/.test(txt) || /<end\b/.test(reply)) return false;
      var row = '・'+who+'｜手: '+item, ks = reply.match(/<keep\b[^>]*>/g) || [];
      if (asked.split('\n').filter(function(x){return x === row;}).length !== 1 ||
          ks.length > 12 || ks.length !== (reply.match(/<keep\b/g) || []).length) return false;
      var hits = ks.filter(function(x){return x.indexOf(who) >= 0 && x.indexOf('手') >= 0;});
      if (hits.length !== 1 || hits[0] !== '<keep who="'+who+'" k="手" v="続く"/>') return false;
      if ((reply.match(/<state\b[^>]*>/g)||[]).some(function(s){return s.indexOf(who)>=0 && /\s手\s*=/.test(s);})) return false;
      var core = item.slice(item.lastIndexOf('の')+1);
      if (core.length < 2 || txt.split(core).length !== 2) return false;
      var names = Object.keys(L);
      if (names.some(function(n){return n !== who && (n.indexOf(who)>=0 || who.indexOf(n)>=0 ||
          (L[n].h && L[n].h.v.indexOf(core)>=0));})) return false;
      var lines = txt.split('。'), i = lines.findIndex(function(x){return x.indexOf(core)>=0;});
      if (i < 0 || i === lines.length-1) return false;
      var line = lines[i].trim();
      if (line.indexOf(who)!==0 || !/^[はが]/.test(line.slice(who.length)) ||
          line.indexOf(item)!==who.length+1) return false;
      var act = line.slice(who.length+1+item.length);
      if (!/^(?:から(?:視線|目|顔)を戻した|を持ったまま、?(?:一歩戻った|言い返した)|を(?:机に)?置くのをやめた|を置く場所を探した|を返すつもりはなかった)$/.test(act)) return false;
      // 他の文に省略された受け渡しがあれば保留。別人が自分の物を置いた文だけ区別する。
      var release = new RegExp(CONT2_REL+'|離し|放し|差し出|受け取|取り上げ|取上げ|引き取|引き渡|受け渡|奪|譲|置か|取られ|しまわ|放した|預か|押し付け|押しつけ|よこし|寄こし|滑り落ち|落ちた|手から離れ');
      return lines.every(function(x,j){
        if (j===i || !release.test(x.replace(/(?:明かり|照明|声|視線|目)を落と/g,''))) return true;
        x = x.trim();
        return names.some(function(n){
          var h = L[n].h;
          return n!==who && h && x.indexOf(n+'は'+h.v+'を')===0 &&
            /^(?:閉じて|閉じ、)?机に置(?:いた|き、[^、。\n]+)$/.test(x.slice(n.length+h.v.length+2)) &&
            !release.test(x.slice(x.indexOf('置',n.length+h.v.length+2)+1));
        });
      });
    } catch(_hm){ return false; }
  }
  function cont2Input(rb){   /* この回の入力の文（user の JSON の currentInput.text） */
    try { for (var i = rb.messages.length - 1; i >= 0; i--){ var m = rb.messages[i]; if (!m || m.role !== 'user' || typeof m.content !== 'string') continue;
        var x = /"currentInput"\s*:\s*\{[^{}]*?"text"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(m.content); if (x) return String(JSON.parse('"' + x[1] + '"')); }
    } catch(e){}
    return '';
  }
  /* ★CONT2 r9（2026-12-06・**試験専用・既定 OFF**: 鍵 v292DfixCONT2r9On='1'／kill v292DfixCONT2r9Off='1'。鍵なしの送信は r8 と 1 バイトも変わらない。GPT #CONT2R9-1: まず W2 の言い換えを比べ、足りなければこれを補助に）: 動作をしている本人が動けなくなったら、その動作を「続けさせる」指示を送らない。
     実測（水守町 132〜135）: 頼んだ動作（美優が志賀の肩を支える）が、美優の足首が挟まれて骨がずれた後も「支えていた右手は離れず」と続き、
       135 で「右手はいまだに…宙にある」という不自然な文になった。r7 の「頼みはプレイヤーがやめさせるまで続く・驚いて手が止まるのは一瞬だけ」が、
       体が続けられなくなった場面にも掛かっていたため（GPT #2769/#2772: 実行不能になった頼みは中断し、可能になれば再開を判断）。
     動けない、の見分け（どちらか）: (a) 今回の入力の同じ文に、その人の名前と「挟まれ・骨が折れ・気絶・倒れ・動けない…」がある
                                     (b) その人の状態（からだ・傷）に同じ語がある
     そのとき: 頼みの行は「いまの体では続けられない」と書き、「続いている頼み…やめさせる指示ではない」の一文には入れない。頼みでない動作の控えは、その回は送らない。
     控えそのもの（保存）は消さない＝動けるようになった回からは前と同じ行に戻る。動けない語が無い回の送信は 1 バイトも変わらない。 */
  var CONT2_INCAP = /挟まれ|挟まっ|下敷き|動けな|身動き|立てな|立ち上がれな|歩けな|気絶|失神|昏倒|意識(?:を失|が(?:な|遠の|朦朧)|不明)|倒れ(?:た|て|込|伏)|骨(?:が|を)?(?:折|ずれ|砕)|骨折|脱臼|拘束され|縛られ|押さえつけられ|組み伏せられ|麻痺|痙攣|瀕死|重傷|虫の息|うずくま|崩れ落ち|のたう/;
  function cont2r9On(){ return ls('v292DfixCONT2r9Off') !== '1' && ls('v292DfixCONT2r9On') === '1'; }
  /* ★CONT2 W2（2026-12-06・**試験専用・既定 OFF**: 鍵 v292DfixCONT2W2On='1'／kill v292DfixCONT2W2Off='1'。鍵なしの送信は r8 と 1 バイトも変わらない。GPT #CONT2R9-1 の代替案）:
     r7 の「頼みは主人公がやめさせるまで続く・驚いて手が止まるのは一瞬だけ」を、「完了・中止・実行不能になるまで続く。体や状況が変わったら物理的に続けられるかを判断する」に言い換える。
     足すのではなく、ongoing の決まり・頼みの行・今回の指示の後ろの一文の 3 か所を置き換える。実 AI で r8 と比べてから既定を決める。 */
  function cont2W2(){ return ls('v292DfixCONT2W2Off') !== '1' && ls('v292DfixCONT2W2On') === '1'; }
  var CONT2_RULE_W2 = 'ongoing は、前の回から続いていること（続けている動作・手に持っている物・服）の控え。やめる・手放す・着替える出来事を今回の本文に書かない限り、今回もそのまま続いている。'
    + '頼まれた動作は、完了・中止・実行不能になるまで続ける。本人の体の状態や周りの状況が変わったら、その動作が物理的に続けられるかを判断する。続けられないなら中断し、続けられるようになった後も、場面に応じて再開するかを判断する。'
    + '別の指示が重なっただけなら、両方を同時に続ける形で書く（例: 揉む手を止めずに、自分も揉まれる）。変わらない動作を毎回書く必要はない（触れるなら 1 句）。触れない回も続いているものとして、食い違う動きを書かない。';
  function cont2Incap(name, inp){
    try {
      if (!cont2r9On()) return false;
      var st = G.__v292Dfix77Store && G.__v292Dfix77Store[name];
      if (st && CONT2_INCAP.test(String(st.karada || '') + '／' + String(st.kizu || ''))) return true;
      inp = String(inp || ''); if (!inp) return false;
      var forms = String(name || '').split(/[ 　]+/).concat([String(name || '').replace(/[ 　]+/g, '')]).filter(Boolean);
      return inp.split(/[。！？!?\n]/).some(function(sn){ return CONT2_INCAP.test(sn) && forms.some(function(f){
        if (f.length >= 2) return sn.indexOf(f) >= 0;
        var at = sn.indexOf(f); while (at >= 0){ if (/^[のはがもをに、]/.test(sn.slice(at + 1))) return true; at = sn.indexOf(f, at + 1); } return false;   /* 1 字の名（冴・澪）は、すぐ後ろが助詞のときだけ */
      }); });
    } catch(e){ return false; }
  }
  function cont2Items(sec, inp){   /* 本文を書く AI に渡す行（その場にいる人・主人公・直近 3 ターンの控えだけ）。inp＝今回の入力の文（r9。無ければ状態だけで見る） */
    try {
      if (!cont2On()) return [];
      var now = cont2Turns(); if (now == null) return [];
      try { var id0 = cont2Sid(); if (id0 && G.localStorage.getItem('v292DfixCONT2_' + id0) != null) G.localStorage.removeItem('v292DfixCONT2_' + id0); } catch(_o){}   /* r4 までの端末だけの控え（この物語の分）は使わないので外す */
      var L = cont2View(now), hero = cont2Hero();
      var names = Object.keys(L).filter(function(n){ if (typeof sec !== 'string' || !sec) return true; if (n === hero || sec.indexOf('・' + n + '｜') >= 0 || sec.indexOf('\n' + n + '｜') >= 0) return true;
        var e = L[n]; ['c', 'h', 'w'].forEach(function(k){ if (e[k] && now - e[k].t > 3) delete e[k]; }); return !!(e.c || e.h || e.w); });
      var hn = hero || '主人公', req = [];
      var out = names.slice(0, 6).map(function(n){ var e = L[n], p = [];
        if (w1On()) e = w1C2(n, e); else
        if (e.c && a3On() && a3C2Stale(n, e.c)) { e = { h: e.h, w: e.w }; }   /* ★A3170 CONT2: 確定した新しい状態と食い違う古い固定具の 続き は送らない（控えは消さない） */
        if (e.c && cont2Incap(n, inp)) {   /* ★r9: 本人が動けない回 */
          ct2.incap = (ct2.incap || 0) + 1;
          if (e.c.o) p.push('頼まれた「' + e.c.v + '」は、いまの体では続けられない（無理に続けさせない。動けるようになってから、続けるかは場面に合わせる）');
        } else
        if (e.c) { if (e.c.o) req.push({ n: n, v: e.c.v, p: e.c.p != null });
          p.push(e.c.o ? (cont2W2()
              ? (e.c.p != null ? '頼まれた「' + e.c.v + '」が途中で止まっている（' + hn + 'はやめろと言っていない。体と状況が許すなら、場面に応じて再開する）' : '続けている: ' + e.c.v + '（' + hn + 'の頼み。完了・中止・実行不能になるまで続く）')
              : (e.c.p != null ? '頼まれた「' + e.c.v + '」が途中で止まっている（' + hn + 'はやめろと言っていない。続けられる状況なら、今回、続きを再開する）' : '続けている: ' + e.c.v + '（' + hn + 'の頼み。' + hn + 'がやめさせるまで続く）')) : '続けている: ' + e.c.v); }
        if (e.h) p.push('手に: ' + e.h.v); if (e.w) p.push('服: ' + e.w.v);
        return p.length ? n + '｜' + p.join('／') : ''; }).filter(Boolean);
      out.req = req;
      return out;
    } catch(e){ return []; }
  }
  var CONT2_RULE = 'ongoing は、前の回から続いていること（続けている動作・手に持っている物・服）の控え。やめる・手放す・着替える出来事を今回の本文に書かない限り、今回もそのまま続いている。'
    + '続けている動作を、書き手の判断で終わらせない。別の指示が重なったら、両方を同時に続ける形で書く（例: 揉む手を止めずに、自分も揉まれる）。驚いて手が止まることがあっても一瞬で、その回のうちにまた続ける。毎回説明し直さない（触れるなら 1 句）。触れない回も続いているものとして、食い違う動きを書かない。';
  function cont2User(b, items){   /* user の JSON に "ongoing" を足す（sceneContract → whereNow → nowScene の直後）。形が想定と違えば触らない */
    try {
      var ui = -1; for (var i = b.messages.length - 1; i >= 0; i--){ var m = b.messages[i]; if (m && m.role === 'user' && typeof m.content === 'string' && m.content.indexOf('"protagonist"') >= 0){ ui = i; break; } }
      if (ui < 0) return false;
      var u = b.messages[ui].content, ct = u.indexOf('\n\n━'), head = ct < 0 ? u : u.slice(0, ct), tail = ct < 0 ? '' : u.slice(ct);
      var o = JSON.parse(head); if (!o || typeof o !== 'object' || Array.isArray(o) || o.ongoing || JSON.stringify(o, null, 2) !== head) return false;
      var n = {}, put = false, anchor = o.sceneContract ? 'sceneContract' : (o.whereNow ? 'whereNow' : (o.nowScene ? 'nowScene' : null)), val = { rule: cont2W2() ? CONT2_RULE_W2 : CONT2_RULE, items: items };
      Object.keys(o).forEach(function(key){
        if (!put && !anchor && key === 'deltaInstruction'){ n.ongoing = val; put = true; }
        n[key] = o[key];
        if (key === anchor){ n.ongoing = val; put = true; }
      });
      if (!put) n.ongoing = val;
      try { var rq = items.req || [], inp = (o.currentInput && typeof o.currentInput.text === 'string') ? o.currentInput.text : '';   /* r7: 頼みが続いている回は、今回の指示の文のすぐ後ろに一文 */
        if (rq.length && typeof n.deltaInstruction === 'string' && !CONT2_STOP.test(inp)) { n.deltaInstruction += '（続いている頼み: ' + rq.map(function(x){ return x.n + '「' + x.v + '」'; }).join('、') + (cont2W2() ? '。今回の入力は、これをやめさせる指示ではない。ただし、本人の体や状況がその動作を物理的に続けられなくしたなら中断する。続けられるなら、続けたまま今回の出来事を書く。）' : '。今回の入力は、これをやめさせる指示ではない。驚いて手が止まるのは一瞬だけにして、続けたまま今回の出来事を書く。）'); ct2.delta = (ct2.delta || 0) + 1; }
      } catch(_r){}
      b.messages[ui].content = JSON.stringify(n, null, 2) + tail;
      return true;
    } catch(e){ return false; }
  }
  function cont2Block(sec, items){   /* system に置く形の節（v292DfixCONT2Pos='sys' のとき・user に置けなかったとき）。無ければ空文字 */
    try {
      var its = items || cont2Items(sec); if (!its.length) return '';
      return '\n\n【いま続いていること（やめる・変える出来事が本文に出るまで、そのまま続いている）】\n' + its.map(function(x){ return '・' + x; }).join('\n')
        + '\n・続けている動作を、書き手の判断で終わらせない。終わるのは、プレイヤーの入力がやめさせたとき・その人が場を離れたとき・体が続けられなくなったときだけ。別の指示が重なったら、両方を同時に続ける形で書く（例: 揉む手を止めずに、自分も揉まれる）。毎回説明し直さない（触れるなら 1 句）。'
        + '\n・服は、着る・脱ぐ動作を書かずに変えない（その暇が無い場面では変えられない）。手に無い物を、理由なく持たせない。使い終えた物は 置く・しまう・返す の 1 句で手放す。';
    } catch(e){ return ''; }
  }
  /* ★SLIM2（2026-12-05・既定 ON・全端末。止める: localStorage v292DfixSLIM2Off='1' ＝前の版と同じ送信）
   * 指示の総点検（evals/runs/2026-12-05_ablation_reduced.md）で、まとめて外しても出力が変わらなかった重複の行のうち、
   * 1 ターンの試験で確かめられる役目しか持たない 6 行と 1 節だけを送信から外す（足さない・言い換えない）。
   * r2（slim2b・同日）: 「ダッシュは原則つかわない…「……」は2回まで」の行は外す対象から戻した。出荷後の水守町 126〜131 で、「……」が 1 回あたり 1.6 → 3.7 回・
   *   「……」で始まる台詞が 22% → 54%・ダッシュ 0.08 → 0.67 回に増えた（直近の本文が次の回の手本になるので、1 ターンの試験では見えなかった）。
   * 残すもの: 【話者タグの徹底】（憑依・不明な声・群衆などの特例を持つ）／【プレイヤーの種】（後の展開で拾う＝長いプレイの役目）／
   *           「直前のターンと同じモチーフ」（ターンをまたぐくり返しを止める行は system でこれだけ）／
   *           「各存在のセリフは…固有の言い回し」（人でない存在の口調）／「激痛の最中は流暢に喋れず…」（負傷後に話せる量・当事者を濃く）＝ GPT 裁定 2026-12-05 の確認 3 点。
   * 外す節【最終判断の優先順位】の中身は、ほかに残る: 写さない・矛盾させない・ルールを本文に出さない＝【守ること】／引き継ぐ＝【書き方】と状態の欄／進める＝【展開】／入力を受け入れる＝役割の欄と user の指示。
   * 行は先頭の文字列が完全に合うときだけ外す。合わない行（文面が変わった・別の版）はそのまま送る。 */
  var SLIM2_DEFAULT = true;
  var SLIM2_HEADS = ['★最終判断の優先順位'];
  var SLIM2_LINES = ['・キャラの発話は必ず <say who="名前"> で囲む。裸の「」だけのセリフを地の文に置かない。', '・同じ語や同じフレーズを機械的に連続で繰り返さない', '・平易で自然な日本語の小説の文体。', '・主語と述語が実際に噛み合う組合せに', '・地の文は1段落1〜3文。', '・セリフは短く生で、その人物固有の機微を出す。'];
  function slim2On(){ if (ls('v292DfixSLIM2Off') === '1') return false; return SLIM2_DEFAULT || ls('v292DfixSLIM2On') === '1'; }
  function slim2Lines(t){
    var a = String(t).split('\n'), o = [], ops = [];
    for (var i = 0; i < a.length; i++){ var hit = -1; for (var j = 0; j < SLIM2_LINES.length; j++){ if (a[i].indexOf(SLIM2_LINES[j]) === 0) { hit = j; break; } } if (hit >= 0) ops.push(hit); else o.push(a[i]); }
    return { text: o.join('\n'), ops: ops };
  }
  /* ★RECUR1（2026-12-05・試験専用・既定 OFF: localStorage v292DfixRECUR1On='1'。鍵なしは送信バイト同一）
   * 長い物語で、前の回とほぼ同じ文（「〜のまま」など変わっていない姿勢の言い直し）が増える（水守町: 7% → 14% → 22%）。
   * 控え・状態の欄・前面の欄を 1 つずつ止めても変わらなかった（evals/runs/2026-12-05_restate_sources.md）＝直近の本文を手本に同じ書き方が続いている見込み。
   * その回の送信に入っている直近の本文（recentScenes の最後の 3 回・地の文だけ）から、2 回以上出た言い回し（8 字以上）を最大 3 つ拾い、
   * 今回の指示の文のすぐ後ろに「続いているので今回は使わない。変化が無いなら書かなくてよい」と 1 文だけ足す。該当が無い回は何も足さない。
   * 入力の文に入っている言い回しは拾わない（プレイヤーの言葉は止めない）。保存・状態・本文には触れない。 */
  var rc1 = { seen: 0, add: 0, phrases: 0, last: null };
  var RECUR_HEAD = '（直近の回で同じ言い回しが続いている: ';
  function recurOn(){ return ls('v292DfixRECUR1On') === '1'; }
  function recurClauses(t){ return String(t || '').replace(/<say\b[^>]*>[\s\S]*?<\/say>/g, '\n').replace(/<[^>]+>/g, '').replace(/「[^」]*」/g, '\n').split(/[。、\n！？!?]/).map(function(x){ return x.replace(/[\s\u3000]/g, ''); }).filter(function(x){ return x.length >= 8; }); }
  function recurLcs(a, b){   /* いちばん長い共通の並び（句は短いので総当たり） */
    var best = 0, at = 0, prev = [], cur, i, j;
    for (i = 0; i < a.length; i++){ cur = []; for (j = 0; j < b.length; j++){ if (a.charCodeAt(i) === b.charCodeAt(j)){ var v = (j > 0 && i > 0 ? (prev[j - 1] || 0) : 0) + 1; cur[j] = v; if (v > best){ best = v; at = i - v + 1; } } } prev = cur; }
    return best ? a.substr(at, best) : '';
  }
  function recurFind(scenes, inputText){   /* scenes: 古い順の本文（最後が直前の回）。返り値: 言い回しの配列（最大 3） */
    try {
      var cl = scenes.slice(-3).map(recurClauses), n = cl.length, found = {}, inp = String(inputText || '').replace(/[\s\u3000]/g, ''); if (n < 2) return [];
      for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) cl[i].forEach(function(a){ cl[j].forEach(function(b){ var p = recurLcs(a, b).replace(/^[はがをにでともへや]+/, ''); if (p.length < 8) return; var f = found[p] || (found[p] = { p: p, m: 0 }); f.m |= (1 << i) | (1 << j); }); });
      var list = Object.keys(found).map(function(k){ var f = found[k], c = 0; for (var b2 = 0; b2 < n; b2++) if (f.m & (1 << b2)) c++; f.c = c; f.latest = !!(f.m & (1 << (n - 1))); return f; })
        .filter(function(f){ return f.latest && !(inp && inp.indexOf(f.p) >= 0); })
        .sort(function(x, y){ return (y.c - x.c) || (y.p.length - x.p.length) || (x.p < y.p ? -1 : 1); });
      var out = [];
      list.forEach(function(f){ if (out.length >= 3) return; if (out.some(function(q){ return q.indexOf(f.p) >= 0 || f.p.indexOf(q) >= 0 || recurLcs(q, f.p).length >= 6; })) return; out.push(f.p.slice(0, 18)); });
      return out;
    } catch(e){ return []; }
  }
  function recurUser(b){
    try {
      var ui = -1; for (var i = b.messages.length - 1; i >= 0; i--){ var m = b.messages[i]; if (m && m.role === 'user' && typeof m.content === 'string' && m.content.indexOf('"protagonist"') >= 0){ ui = i; break; } }
      if (ui < 0) return false;
      var u = b.messages[ui].content, ct = u.indexOf('\n\n━'), head = ct < 0 ? u : u.slice(0, ct), tail = ct < 0 ? '' : u.slice(ct);
      var o = JSON.parse(head); if (!o || typeof o !== 'object' || Array.isArray(o) || typeof o.deltaInstruction !== 'string' || o.deltaInstruction.indexOf(RECUR_HEAD) >= 0 || !Array.isArray(o.recentScenes) || JSON.stringify(o, null, 2) !== head) return false;
      rc1.seen++;
      var sc = o.recentScenes.map(function(x){ return x && typeof x.narrative === 'string' ? x.narrative : ''; }).filter(Boolean);
      var ph = recurFind(sc, o.currentInput && typeof o.currentInput.text === 'string' ? o.currentInput.text : '');
      rc1.last = { n: ph.length, scenes: sc.length }; if (!ph.length) return false;
      o.deltaInstruction += RECUR_HEAD + ph.map(function(p){ return '「' + p + '」'; }).join('') + '。今回の本文ではこの言い回しを使わない。その人物や物に変化が無いなら、今回は書かなくてよい。）';
      b.messages[ui].content = JSON.stringify(o, null, 2) + tail; rc1.add++; rc1.phrases += ph.length; rc1.last.ph = ph;
      return true;
    } catch(e){ return false; }
  }
  function fromBody(body){
    if (typeof body !== 'string' || body.indexOf('"messages"') < 0) return body;
    var b = JSON.parse(body); if (!b || !Array.isArray(b.messages)) return body;
    var si = -1; for (var i = 0; i < b.messages.length; i++){ var m = b.messages[i]; if (m && m.role === 'system' && typeof m.content === 'string' && m.content.indexOf('＜あなたの役割＞') >= 0 && m.content.indexOf('\n【') >= 0){ si = i; break; } }
    if (si < 0) return body;   /* 物語の本送信だけ（外見の提案・要約などの別の送信には触れない） */
    st.seen++;
    var s2 = slim2On(), drop = list(), src = b.messages[si].content, parts = src.split(/(\n+)(?=【[^】\n]{1,90}】)/), out = parts[0], cut = [], kept = [];
    for (var k = 1; k + 1 < parts.length; k += 2){
      var sep = parts[k], p = parts[k + 1], h = /^【([^】\n]{1,90})】/.exec(p), name = h ? h[1] : '';
      if (name && (drop.some(function(d){ return name.indexOf(d) === 0; }) || (slimOn() && name.indexOf('状態の出力') === 0 && name.indexOf('状態の出力・拡張') !== 0) || (s2 && SLIM2_HEADS.some(function(d){ return name.indexOf(d) === 0; })))) cut.push(name.slice(0, 20)); else { out += sep + p; kept.push(name.slice(0, 12)); }
    }
    var s2r = s2 ? slim2Lines(out) : null; if (s2r && s2r.ops.length) out = s2r.text;
    var add = addOn() ? addText() : '';
    var sl = slimOn() ? slim(out) : null; if (sl) { out = sl.text; if (add) add = add.replace('（下の【出力の形式】と【状態の出力】）', '（下の【出力の形式】）'); }
    st.last = { cut: cut, kept: kept, before: src.length, after: out.length + add.length, add: !!add };
    if (sl) st.last.slim = sl.ops;
    if (s2) { st.last.slim2 = s2r ? s2r.ops.length : 0; st.slim2 = (st.slim2 || 0) + 1; }
    var c2i = (function(){ var k0 = out.indexOf('【各キャラの現在の状態'), n0 = k0 >= 0 ? out.slice(k0 + 5).search(/\n+【[^】\n]{1,90}】/) : -1; return cont2Items(k0 >= 0 ? (n0 >= 0 ? out.slice(k0, k0 + 5 + n0) : out.slice(k0)) : '', cont2Input(b)); })();   /* ★CONT2（r5: その場にいる人にしぼる） */
    var c2Where = '', cb2 = '';
    if (c2i.length) {   /* r6: まず user の JSON（"ongoing"）へ。置けないとき・v292DfixCONT2Pos='sys' のときは system の節 */
      if (ls('v292DfixCONT2Pos') !== 'sys' && cont2User(b, c2i)) c2Where = 'user'; else { cb2 = cont2Block('', c2i); c2Where = 'sys'; }
      ct2.inject++; ct2.lines += c2i.length; ct2.last = { n: c2i.length, turn: cont2Turns(), where: c2Where };
    }
    var rU = (reactMode() === '4' || reactMode() === '5' || reactMode() === '6' || reactMode() === '7' || reactMode() === '8') ? reactUser(b) : false; if (rU) { st.last.react = 'user'; st.reactUser = (st.reactUser || 0) + 1; }   /* ★REACT1 r4 */
    var rcU = recurOn() ? recurUser(b) : false; if (rcU) st.last.recur = rc1.last.n;   /* ★RECUR1（試験専用） */
    if (!cut.length && !add && !(sl && sl.ops.length) && !(s2r && s2r.ops.length) && !cb2 && c2Where !== 'user' && !rU && !rcU) return body;
    /* r3: 足す 5 行は末尾ではなく、最初の見出しの前（役割の直後）に置く。実機 lean2: 末尾に置いた C だけ <state> の出力が 3 回欠けた
       （出力の形の決まりより後ろに書き方の約束が来て、最後に読む内容が変わったためと見ている）。v292DfixLEAN1AddPos='end' で元の位置に戻せる。 */
    if (add && ls('v292DfixLEAN1AddPos') !== 'end') { var m1 = /\n+(?=【[^】\n]{1,90}】)/.exec(out); if (m1) out = out.slice(0, m1.index) + add + out.slice(m1.index); else out += add; }
    else out += add;
    st.last.addPos = add ? (ls('v292DfixLEAN1AddPos') === 'end' ? 'end' : 'top') : null;
    if (cb2) { var k2 = out.indexOf('【各キャラの現在の状態'), n2 = k2 >= 0 ? out.slice(k2 + 5).search(/\n+【[^】\n]{1,90}】/) : -1; if (n2 >= 0) { var at2 = k2 + 5 + n2; out = out.slice(0, at2) + cb2 + out.slice(at2); } else out += cb2; }
    if (c2Where) st.last.cont2 = true;
    b.messages[si].content = out; st.cut++;
    return JSON.stringify(b);
  }
  /* ---- ★STFILL1（2026-11-27・試験専用・既定 OFF: localStorage v292DfixSTFILL1On='1'・GPT #127-YK 案 1）----
   * 物語の本送信の返事に <state> が 1 つも無いとき（実機 lean3/lean4: 書き方の約束を足した形で 10 ターン中 0〜4 回）、同じ回の中で 1 回だけ、
   * 「いま書かれた本文」から状態の行だけを取り直し、返事の末尾に足してから呼び出し元へ返す。呼び出し元から見ると、AI が <state> を付けて返したのと同じ形になる。
   *   ・根拠は、確定した本文（その回の AI の出力）と、送信に入っていた直前の状態・名前の表だけ。新しい展開を作らせない。本文から分からない項目は書かせない。
   *   ・同じ送信の中で完結するので、物語・ターン・本文の取り違えは起きない。取り消し・生成し直しで捨てた回は、その回の出力ごと捨てられる。
   *   ・取り直しは 1 回だけ。失敗・空・名前が表に無い行は足さない（＝その回は状態を更新しない。古い行を新しい状態として確定しない）。
   *   ・足すのは からだ／こころ だけ（r2。本能・目的は作文になるので書かせない）。傷・関係・未解決は取り直しでは書かせない（根拠なく増やさない・消さない）。 */
  var fs1 = { seen: 0, ok: 0, miss: 0, filled: 0, fail: 0, err: 0, last: null };
  /* ★RECFAIL1（2026-12-20・GPT #COWORK-3138 Q5 5-B → #COWORK-3139 F1〜F3・既定 ON・kill: localStorage v292DfixRECFAIL1Off='1' → 知らせを出さない。種類ごとの数は kill でも数える＝送信・本文・記録は 1 バイトも変わらない）:
     実測（12-20 14:50 ごろ〜約 20 分）: AI の利用残高が切れ、記録係の送信が全部 HTTP 402 で失敗した。本文は返るので、画面では普通に遊べているように見え、その間 人物の状態・けが・続けている動作が 1 つも記録されなかった。
     直し: 失敗の種類を分けて数え（402／429／5xx／その他の HTTP／通信・解析の失敗／返事が空）、続けて 2 回失敗したとき（402 は 1 回目で）に、既存のトースト（window.showToast＝TOAST1）で 1 行だけ知らせる。
     ・「続けて」の数と知らせた時刻は、いまの物語とアカウントごと（F1）。物語やアカウントが変わったら 0 から。送ったときと違う物語を開いているところへ届いた失敗は、数えるだけで画面には出さない。
     ・kill の間は「続けて」を数えない（解除した直後の 1 回目で知らせない）。返事が空（empty）は確かな失敗ではないので、知らせの数に入れず、「続けて」をいったん切る。
     ・文は断定しない（F2: 記録係が失敗しても、別の手当てで一部が補われる回がある）。保存できていないときの常設の表示（fix545 の「未保存」）が出ている間は出さない（そちらが先）。
     ・同じ物語では 10 分に 1 回まで。通信の失敗を知らせた後に 402 が初めて起きたときは、別の障害として 1 回だけ知らせる。ダイアログは出さない・再送しない・本文は止めない。
     ・window.showToast が無い画面では何もしない（DOM を自分では作らない）。専用の保存はしない（ページを開いている間だけ覚える）。 */
  var RF_MSG = '物語は続けられますが、人物の状態が一部反映されていない可能性があります。', RF_GAP_MS = 10 * 60 * 1000;
  var rf1 = { key: null, run: 0, cls: {}, shown: 0, lastShownAt: 0, last402At: 0, late: 0, last: null };
  function recFailOn(){ return ls('v292DfixRECFAIL1Off') !== '1'; }
  function recFailKey(){ try { var k = healCtx(); return (typeof k === 'string' && k !== '' && k !== '|') ? k : ''; } catch (e) { return ''; } }
  function recFailScope(){ var k = recFailKey(); if (rf1.key !== k) { rf1.key = k; rf1.run = 0; rf1.lastShownAt = 0; rf1.last402At = 0; } return k; }
  function recFailUnsaved(){ try { return !!(G.document && typeof G.document.getElementById === 'function' && G.document.getElementById('v292-fix545-unsaved')); } catch (e) { return false; } }
  function recFailNote(kind, st, sentKey){
    try {
      var c = kind === 'ok' ? 'ok' : kind === 'http' ? (st === 402 ? 'http402' : st === 429 ? 'http429' : (typeof st === 'number' && st >= 500 ? 'http5xx' : 'http')) : (kind === 'empty' ? 'empty' : 'err');
      rf1.cls[c] = (rf1.cls[c] || 0) + 1; if (c !== 'ok') rf1.last = { c: c, at: Date.now() };
      var cur = recFailScope();
      if (typeof sentKey === 'string' && sentKey !== cur) { rf1.late++; return; }      /* 送ったときと違う物語・アカウントを開いている: 数えるだけ */
      if (c === 'ok' || c === 'empty') { rf1.run = 0; return; }
      if (!recFailOn()) { rf1.run = 0; return; }                                         /* kill の間は「続けて」を持ち越さない */
      rf1.run++;
      if (!(c === 'http402' || rf1.run >= 2)) return;
      var now = Date.now(), since = function (t) { return !t || now < t || now - t >= RF_GAP_MS; };
      if (c === 'http402' ? !since(rf1.last402At) : !since(rf1.lastShownAt)) return;
      if (recFailUnsaved()) return;
      if (typeof G.showToast !== 'function') return;
      G.showToast(RF_MSG); rf1.shown++; rf1.lastShownAt = now; if (c === 'http402') rf1.last402At = now;
    } catch (e) {}
  }
  function fillOn(){ return ls('v292DfixSTFILL1Off') !== '1'; }   /* 既定 ON（kill: v292DfixSTFILL1Off='1'） */
  function sect(sys, head){ var i = sys.indexOf('【' + head); if (i < 0) return ''; var m = /\n+(?=【[^】\n]{1,90}】)/.exec(sys.slice(i + 1)); return sys.slice(i, m ? i + 1 + m.index : sys.length).slice(0, 1400); }
  var FILL_SYS = 'あなたは記録係。下の「本文」は物語の 1 ターン分で、すでに確定している。本文に書かれていることだけを根拠に、本文に出てきた人物の今の状態を書き出す。\n'
    + '・出力は次の形の行だけ。前置き・説明・本文の続きは書かない。\n<state who="名前" からだ="…" こころ="…"/>\n'
    + '・who は下の名前の表記どおり。表に無い人は書かない。最大 5 人。本文に出てこない人は書かない。\n'
    + '・本文で話した人・動いた人は全員書く。地の文で姓だけ・役割の呼び名（警備員 等）で書かれていても、台詞の前の名前と同じ人として扱う。\n'
    + '・からだ＝本文に書かれた姿勢・位置・息・けがの様子。こころ＝本文ではっきり示された気持ちだけ（怯え・安堵・苛立ち 等）。台詞や動作をそのまま写さない。はっきりしなければ こころ は書かない。各 30 字まで。本能は書かない。\n'
    + '・本文の言葉をなるべくそのまま使う。本文に無い動作・意図・事情を足さない。\n'
    + '・本文から分からない項目は、その属性ごと省く。推測で埋めない。新しい出来事・台詞・けが・回復を作らない。\n';
  /* ---- ★SAYKEEP1（2026-11-28・試験専用: localStorage v292DfixSAYKEEP1On='1'／kill v292DfixSAYKEEP1Off='1'）----
   * SAY の回に、入力した台詞が返事のどこにも無いとき（実機: 今の形で 3 回中 1 回・8 回中 3 回）、本文の先頭に主人公の台詞として入力のままの文を置く。
   * 「ある」とみなす: 入力の文（記号・空白を除く）の頭 8 字か末尾 8 字が返事にある／主人公の <say> に、入力と半分以上同じ字の台詞がある（言い換え）。主人公の名前が無い物語では何もしない。 */
  var sk1 = { seen: 0, kept: 0, add: 0, err: 0, last: null };
  function skOn(){ return ls('v292DfixSAYKEEP1Off') !== '1' && (SAYKEEP_DEFAULT || ls('v292DfixSAYKEEP1On') === '1'); }
  var SAYKEEP_DEFAULT = true /* rec4（2026-11-28）: 実機 Q2 で A/B/C とも 4/4（二重なし）→ 既定 ON。kill v292DfixSAYKEEP1Off='1' */, SPKFILL_DEFAULT = false;
  function nrm(t){ return String(t || '').replace(/[\s　、。，．,.!！?？…‥・「」『』（）()ー―—\-〜~]/g, ''); }
  function sayKeepText(c, reqBody){
    try {
      var rb = JSON.parse(reqBody), um = null; for (var i = rb.messages.length - 1; i >= 0; i--) if (rb.messages[i] && rb.messages[i].role === 'user' && typeof rb.messages[i].content === 'string') { um = rb.messages[i].content; break; }
      if (!um) return null; var k = um.indexOf('\n\n━'), j = JSON.parse(k < 0 ? um : um.slice(0, k));
      var ci = j && j.currentInput, hero = j && j.cast && j.cast.protagonist && j.cast.protagonist.name;
      if (!ci || String(ci.type || '').toUpperCase() !== 'SAY' || typeof ci.text !== 'string' || typeof hero !== 'string' || !hero.trim()) return null;
      var raw = ci.text.trim(), q = /「([^「」]{1,200})」/.exec(raw), txt = (q ? q[1] : raw).trim();
      if (!txt || txt.length > 200 || /[<>]/.test(txt)) return null;
      sk1.seen++;
      var n = nrm(txt), nc = nrm(c.replace(/<(?:state|react)\b[^>]*>/g, ''));
      if (n.length < 2) return null;
      if (n.length <= 8 ? nc.indexOf(n) >= 0 : (nc.indexOf(n.slice(0, 8)) >= 0 || nc.indexOf(n.slice(-8)) >= 0)) { sk1.kept++; return null; }
      var esc = hero.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), re = new RegExp('<say\\b[^>]*\\bwho\\s*=\\s*"' + esc + '"[^>]*>([\\s\\S]*?)<\\/say>', 'g'), m, para = false;
      while ((m = re.exec(c))) { var h = nrm(m[1]), same = 0; for (var x = 0; x < n.length; x++) if (h.indexOf(n.charAt(x)) >= 0) same++; if (h.length >= 2 && same / n.length >= 0.6 && Math.abs(h.length - n.length) <= Math.max(6, n.length * 0.6)) { para = true; break; } }
      if (para) { sk1.kept++; return null; }
      sk1.add++; sk1.last = { len: txt.length };
      return '<say who="' + hero.trim() + '">' + txt.replace(/^[「『]|[」』]$/g, '') + '</say>\n' + c.replace(/^\s+/, '');
    } catch (e) { sk1.err++; return null; }
  }
  /* ---- ★SPKFILL1（2026-11-28・試験専用: localStorage v292DfixSPKFILL1On='1'／kill v292DfixSPKFILL1Off='1'。STFILL1 の読み取りと同じ 1 回の呼び出しに相乗り）----
   * 新しい書き方で、<say> の印が無い「」の台詞が増え、その札が別人になる取り違えが増えた（実機 fill3: 30 ターンで 7 → 11。名前のある未登録の人の台詞・短い息の声）。
   * 読み取りの AI に、印の無い「」へ番号を付けて渡し、話者が本文からはっきり分かるものだけ <q n="番号" who="名前"/> で返してもらい、その台詞を <say who> で包む。
   * 分からないもの・声に出していない「」（看板・題名・引用）は包まない（今までの話者推定に任せる）。名前は 名前の表・この回の印・本文に出てくる形だけ。 */
  var sp1 = { seen: 0, bare: 0, wrapped: 0, none: 0, bad: 0 };
  function a2sOn(){ try { var A = G.__v292DfixA2SEND1; return !!(A && typeof A.active === 'function' && A.active()); } catch(e){ return false; } }   /* ★A2SEND1: その物語が手直し版（A2）で書く物語か（scene.a2send・Owner・kill を A2SEND1 が判定） */
  function spkOn(){ return ls('v292DfixSPKFILL1Off') !== '1' && (SPKFILL_DEFAULT || ls('v292DfixSPKFILL1On') === '1' || a2sOn()); }
  function bareQuotes(c){   /* [{s,e,q}] : <say>…</say> の外にある「…」 */
    var out = [], re = /<say\b[^>]*>[\s\S]*?<\/say>|<(?:state|react)\b[^>]*>|「([^「」<>]{1,200})」/g, m;
    while ((m = re.exec(c))) { if (m[1] != null) out.push({ s: m.index, e: m.index + m[0].length, q: m[1] }); }
    return out.slice(0, 24);
  }
  function speakerGuide(a2,names){
    if(a2){
      const h=cont2Hero(), hero=h&&names.split('\n').includes('・'+h)?'（'+h+'）':''
      return '\n\n【話者の印】本文の【番号】ごとに、声を出した人を1行 <q n="番号" who="名前"/>。\n'
        +'・地の文の「あなた」は主人公'+hero+'。会話中の「あなた」は呼びかけ先。主人公の台詞にも本人の名前を書く。\n'
        +'・前後の描写と問い・応答から各発言を個別に判断。同じ人が続くこともある。名前は表か本文の表記、無名なら本文の呼び名。\n'
        +'・紙に書いた文、引用、内心は who="なし"。声に出した独り言は話者を記す。声だけ確かで誰か不明なら who="???"。発話かも曖昧なら省く。'
    }
    return '\n\n【話者の印】本文の中で【番号】が付いている「」は、誰の台詞かの印がまだ無い。番号ごとに、その台詞を口に出した人を 1 行ずつ書く: <q n="番号" who="名前"/>\n'
    + '・本文を読んで話者がはっきり分かるものだけ書く。どちらとも取れるものは書かない。' + '\n・声に出した台詞ではない「」（看板や書類の文字・題名・呼び名の引用・心の中の言葉）は who="なし"。\n'
    + '・名前は、名前の表か本文に出てくる形のまま書く（主人公の台詞は主人公の名前）。名前の分からない人は、本文での呼び方（「フードの男」「老人」など）で書く。前に出た別の人の名前を当てない。'; }
  /* ★SPKU1（2026-12-11・A2 の物語だけ・kill v292DfixSPKU1Off='1'）: A2 の 100 ターン試験で、名前の表に無い存在（幽霊・用務員）の台詞 20 枚が
     登録済みの人物に付いた（記録係の印そのものが誤り 17）。A2 では本文に印が無く「この回に話した人」が空になるため、未登録の存在が記録係から見えない。
     既にある準登録（fix298）とロスター（fix307）の呼び名のうち、この回の本文に出てくるものを「名前の表とは別の人」として渡し、1 文足す（GPT #FUN1-27 Q3①: 自動登録・統合はしない）。 */
  function spkuOn(){ return ls('v292DfixSPKU1Off') !== '1'; }
  var SPKU_SYS = '\n・名前の表の人の名前は、本文でその人が話したと分かるときだけ書く。幽霊・見知らぬ人・声だけの存在など、名前の表に無い者の台詞に名前の表の人の名前を当てない。';
  var spku = { on: 0, labels: 0 };
  /* 名前の表の人は「集合」として除く（部分一致にしない・GPT #FUN1-28 Q1）: 姓名・空白なし・姓・名のどれかと完全に同じ呼び名だけ除く。 */
  function regSet(namesStr){ var set = {}; String(namesStr || '').split('\n').forEach(function(l){ var m = /^[・\s]*([^｜（(\n]{1,24})/.exec(l); if (!m || l.indexOf('【') === 0) return; var full = m[1].trim(); if (!full) return; set[full] = 1; set[full.replace(/\s+/g, '')] = 1; full.split(/\s+/).forEach(function(p){ if (p) set[p] = 1; }); }); return set; }
  function unregLabels(text, namesStr){ var out = [], seen = {}, reg = regSet(namesStr); function add(n){ n = String(n || '').trim(); if (!n || n.length > 16 || seen[n]) return; seen[n] = 1; if (reg[n] || reg[n.replace(/\s+/g, '')]) return; if (text.indexOf(n) < 0) return; out.push(n); }
    try { var q = G.__v292Dfix298api && G.__v292Dfix298api.quasiRoster(); Object.keys(q || {}).forEach(add); } catch(e){}
    try { var r = G.__v292Dfix307api && G.__v292Dfix307api.loadRoster(); (r || []).forEach(function(x){ add(x && (x.handle || x.name)); }); } catch(e){}
    return out.slice(0, 8); }
  /* ---- ★WOUNDFILL1（2026-11-28・試験専用: localStorage v292DfixWOUNDFILL1On='1'／kill v292DfixWOUNDFILL1Off='1'）----
   * 実機 Q1（Q）: 足首のけがを AI が <state> に書かず、11 ターンのあいだ記録にも次の送信にも無かった。読み取りに「本文にはっきり書かれたけが」だけ 傷= で書かせ、
   * その人の記録に傷がまだ無く、AI もこの回に傷を書いていないときだけ足す（上書きしない・消さない）。けがの語を含まない値は足さない。 */
  var wf1 = { add: 0, skip: 0 };
  function woundOn(){ return ls('v292DfixWOUNDFILL1Off') !== '1' && (WOUNDFILL_DEFAULT || ls('v292DfixWOUNDFILL1On') === '1' || a2sOn()); }
  var WOUNDFILL_DEFAULT = false;
  /* ---- ★A2REC1（2026-12-10・試験専用・既定 OFF: localStorage v292DfixA2REC1On='1'／kill v292DfixA2REC1Off='1'）----
   * A2 方式（本文の AI はタグを書かず、記録は読み取りだけが作る）で実測した不足への最小の手当て（GPT #FUN1-17〜19）。鍵が無ければ 1 字も変わらない。
   * (1) 読み取りの呼び出しに、本文用の stop を引き継がない。
   * (2) 傷の文面に 1 文（部位＋損傷の種類・推測しない・痛み／接触／音だけでは書かない）。
   * (3) けがの語の規則: 「骨」1 字をやめ（骨折・骨がずれ／外れ／見え／露出／突き出／飛び出・ひび・砕）、明示的な変形の語（ありえない方向・変形・ねじれ・潰れ・千切れ・えぐ・貫・ただれ）を足す。「曲が」単独は足さない。
   * (4) 傷の更新: 記録に傷があるとき、同じ部位（左右まで一致）でより重い種類と分かるときだけ置き換え、はっきり別の部位なら「／」で足す。左右が片方だけ分からない・部位が 2 つ以上書かれている・分からないときは何もしない（消さない）。治癒は扱わない。
   * (5) 話者: 読み取りが who="なし"（不明・？）とはっきり答えた、行全体が「」だけの台詞は <say who="???"> で包む（後段が登録人物を当てない）。答えが無い台詞は今までどおり。 */
  var a2s = { on: 0, stopDrop: 0, kAdd: 0, kSkip: 0, kRep: 0, kApp: 0, kKeep: 0, kAmb: 0, unk: 0, youMap: 0, youDrop: 0, part: 0, partWrap: 0, last: null };
  function a2On(){ return ls('v292DfixA2REC1Off') !== '1' && (ls('v292DfixA2REC1On') === '1' || a2sOn()); }
  var A2_WOUND_SYS = '\n・傷 は、本文から明確に確認できる負傷だけを「部位＋損傷の種類」（骨折・脱臼・打撲・切り傷・刺し傷・出血・腫れ・捻挫・火傷・噛み傷 など）で書く。種類を確定できない場合は推測して書かない。痛み・接触（掴まれた・締められた）・危険な音（軋む・鳴る）だけでは 傷 を書かない。';
  var WRE_OLD = /切|裂|刺|折|打|腫|挫|捻|ひね|出血|血|傷|火傷|やけど|痣|あざ|擦|脱臼|骨|噛|咬|撃/;
  var WRE_A2 = /切|裂|刺|折|打|腫|挫|捻|ひね|出血|血|傷|火傷|やけど|痣|あざ|擦|脱臼|骨折|骨(?:が|を|の)?(?:ずれ|外れ|見え|露出|突き出|飛び出)|ひび|砕|噛|咬|撃|(?:ありえない|あらぬ|不自然な|おかしな|変な|逆の?)方向|変形|ねじ(?:れ|切)|潰れ|千切れ|ちぎれ|えぐ|貫|ただれ/;
  /* 部位（左右つき）。 */
  var A2_PART = /(左|右|両)?(足首|手首|太もも|ふくらはぎ|二の腕|肋骨|鎖骨|背骨|背中|頭|額|顔|頬|顎|首|肩|胸|腹|脇腹|腰|背|腕|肘|手|指|拳|脚|膝|足|目|耳|鼻|唇|口)/g;
  function a2Parts(v){ var out = [], m; A2_PART.lastIndex = 0; while ((m = A2_PART.exec(String(v || '')))) out.push({ side: m[1] || '', part: m[2] }); return out; }
  /* 2 つの部位の関係: 2＝同じ（部位の語が同じで、左右が両方あって一致・または両方とも無い）／1＝同じかどうか分からない（部位の語は同じだが、片方だけ左右が無い）／0＝別 */
  function a2PartRel(x, y){ if (x.part !== y.part) return 0; if (x.side === y.side) return 2; if (!x.side || !y.side) return 1; return 0; }
  /* ★LEAN1PART（試作・GPT #FUN1-91 R5-1・kill v292DfixLEAN1PARTOff='1'＝上の従来の読み方に戻る）
     (1) 部位の表を足す: 前腕・二の腕／上腕・手のひら／掌・手の甲・足の裏・足の甲・脛／すね・腿・踵／かかと。言い換えは 1 つの名前にそろえる（掌→手のひら 等）。
     (2) 左右を「右の」「右前腕」「左側の」の形でも読む。「右足の脛」のように 大きい部位＋の＋中の部位 は、中の部位に左右を引き継ぐ。
     (3) 大きい部位と、その中の部位（腕⊃前腕・二の腕、手⊃手のひら・手の甲、足⊃足の裏・足の甲・踵）が重なっても、それだけでは同じ傷としない（重さでも決めない・GPT #FUN1-92）。左右がはっきり違えば別の部位。
         重なる部位で、新しい傷の種類（骨折・裂傷・打撲 など。出血・腫れ・あざ・「傷」だけは種類に数えない）が、重なる記録の傷の種類に全部含まれるとき・種類が書かれていないときだけ、言い換えとみて何もしない。それ以外は足す（消さない）。
     (4) 記録の傷に、表に無い部位のもの（読めないもの）があっても、その傷は別の部位として扱う＝以後の傷の更新を止めない（R-2 固まり）。
     保存の形・既存の傷の文字・回復の扱い（R5-2 HOLD）は変えない。 */
  function partOn(){ return ls('v292DfixLEAN1PARTOff') !== '1'; }
  var A2_PART2 = /(?:(左|右|両)(?:側)?の?)?(足首|手首|足の裏|足裏|足の甲|手のひら|手の平|てのひら|掌|手の甲|太もも|太腿|ふともも|腿|ふくらはぎ|二の腕|上腕|前腕|肋骨|鎖骨|背骨|背中|脇腹|頭|額|顔|頬|顎|首|肩|胸|腹|腰|背|腕|肘|手|指|拳|脛|すね|脚|膝|踵|かかと|足|目|耳|鼻|唇|口)/g;
  var A2_NORM = { '掌': '手のひら', '手の平': '手のひら', 'てのひら': '手のひら', '足裏': '足の裏', '太腿': '太もも', 'ふともも': '太もも', '腿': '太もも', '上腕': '二の腕', 'すね': '脛', 'かかと': '踵' };
  var A2_PARENT = { '前腕': '腕', '二の腕': '腕', '手のひら': '手', '手の甲': '手', '足の裏': '足', '足の甲': '足', '踵': '足' };
  var A2_WRAP = { '腕': 1, '手': 1, '足': 1, '脚': 1 };
  function a2PartsP(v){ var t = String(v || ''), raw = [], m; A2_PART2.lastIndex = 0;
    while ((m = A2_PART2.exec(t))) raw.push({ side: m[1] || '', part: A2_NORM[m[2]] || m[2], s: m.index, e: m.index + m[0].length });
    var out = [];
    for (var i = 0; i < raw.length; i++) { var x = raw[i], y = raw[i + 1];
      if (y && A2_WRAP[x.part] && !A2_WRAP[y.part] && t.slice(x.e, y.s) === 'の' && (!y.side || !x.side || y.side === x.side)) { out.push({ side: x.side || y.side, part: y.part }); i++; continue; }   /* 右足の脛 → 右・脛 */
      out.push({ side: x.side, part: x.part }); }
    return out; }
  function a2PartRelP(x, y){ var same = x.part === y.part, over = !same && (A2_PARENT[x.part] === y.part || A2_PARENT[y.part] === x.part);
    if (!same && !over) return 0; if (x.side && y.side && x.side !== y.side) return 0; if (over) return 4; return x.side === y.side ? 2 : 1; }   /* 4＝大きい部位と中の部位が重なる */
  var A2_KIND = /(骨折|折れ|ひび|脱臼|捻挫|ねんざ|打撲|打ち身|裂傷|切り傷|切創|刺し傷|刺創|擦り傷|擦過傷|擦りむ|火傷|やけど|熱傷|噛み傷|咬傷|噛まれ|銃創|撃たれ|切断)/g;
  var A2_KNORM = { '折れ': '骨折', 'ねんざ': '捻挫', '打ち身': '打撲', '切創': '切り傷', '刺創': '刺し傷', '擦過傷': '擦り傷', '擦りむ': '擦り傷', 'やけど': '火傷', '熱傷': '火傷', '咬傷': '噛み傷', '噛まれ': '噛み傷', '撃たれ': '銃創' };
  function a2Kinds(v){ var out = [], m; A2_KIND.lastIndex = 0; while ((m = A2_KIND.exec(String(v || '')))) { var k = A2_KNORM[m[1]] || m[1]; if (out.indexOf(k) < 0) out.push(k); } return out; }
  /* 種類の重さ（3＝骨・関節・欠損・貫通／2＝開いた傷・出血・熱傷・靱帯／1＝打ち身・腫れ・擦り傷）。どれにも当たらなければ 0（分からない）。 */
  function a2Tier(v){ v = String(v || '');
    if (/骨折|折れ|骨(?:が|を|の)?(?:ずれ|外れ|見え|露出|突き出|飛び出)|砕|脱臼|切断|千切れ|ちぎれ|潰れ|貫|(?:ありえない|あらぬ|不自然な|おかしな|変な|逆の?)方向|変形|ねじ切/.test(v)) return 3;
    if (/裂|切り傷|刺|出血|火傷|やけど|ただれ|噛|咬|撃たれ|銃創|えぐ|捻挫|ひび/.test(v)) return 2;
    if (/打撲|打ち身|腫|痣|あざ|擦り傷|擦りむ|挫/.test(v)) return 1;
    return 0; }
  /* 記録にある傷 old と、読み取りの新しい傷 nw から、書き込む値を決める。null＝何もしない（old のまま）。 */
  function a2Merge(old, nw){
    var P2 = partOn(), PA = P2 ? a2PartsP : a2Parts, PR = P2 ? a2PartRelP : a2PartRel;   /* ★LEAN1PART */
    var segs = String(old || '').split('／').map(function(x){ return x.trim(); }).filter(Boolean), np = PA(nw), nt = a2Tier(nw);
    if (P2 && np.length > 1 && segs.length && /[、，,]/.test(String(nw))) {   /* ★LEAN1PART: 実 AI の記録係は 1 つの値に「左前腕の骨折、右腕の古い傷からの出血」のように読点で複数の傷を書く（従来は部位が 2 つで丸ごと捨てていた）→ 読点で分けて 1 つずつ取り込む */
      var ps = String(nw).split(/[、，,]/).map(function(x){ return x.trim(); }).filter(Boolean);
      if (ps.length > 1 && ps.length <= 4) { var cur = String(old || ''), how = null; a2s.kSplit = (a2s.kSplit || 0) + 1;
        /* ★LEAN1FIX2（GPT #93 Q1・#95 Q1・kill は同じ v292DfixLEAN1PARTOff）: けがの語の無い区切り（「足を引きずっている」「指が動かない」「添え木で固定」＝補足）は別の傷にしない。
           直前の傷の区切りにつないで 1 つの傷の文として残す（先頭の補足は次の傷へ）。取り込みの判定は傷の区切りだけで行い、足す・置き換える文には補足ごと書く（60 字を超えるなら補足を外す）。 */
        var grp = [], pend = [];
        ps.forEach(function(pc){ if (a2Tier(pc) || a2Kinds(pc).length) { grp.push({ h: pc, t: pend.concat([pc]) }); pend = []; } else if (grp.length) grp[grp.length - 1].t.push(pc); else pend.push(pc); });
        if (pend.length) a2s.kSupp = (a2s.kSupp || 0) + pend.length;
        grp.forEach(function(g){ var r9 = a2Merge(cur, g.h); if (!r9) return; var full = g.t.join('、'), v9 = r9.v;
          if (full !== g.h) { var sg = v9.split('／'), ix = r9.how === 'app' ? sg.length - 1 : sg.lastIndexOf(g.h);
            if (ix >= 0 && sg[ix] === g.h) { sg[ix] = full; var w9 = sg.join('／'); if (w9.length <= 60) { v9 = w9; a2s.kSuppKeep = (a2s.kSuppKeep || 0) + 1; } } }
          cur = v9; how = (how === 'rep' || r9.how === 'rep') ? 'rep' : 'app'; });
        return how ? { v: cur, how: how } : null; } }
    if (!segs.length || np.length !== 1) return null;                  /* 新しい傷の部位が分からない・部位が 2 つ以上書かれている → 何もしない */
    var hit = -1, n2 = 0;
    var ovK = null;   /* ★LEAN1PART: 大きい部位／中の部位で重なる記録の傷の種類（重ならなければ null） */
    for (var i = 0; i < segs.length; i++) { var sp = PA(segs[i]);
      if (!sp.length) { if (P2) { a2s.kUnkPart = (a2s.kUnkPart || 0) + 1; continue; } return null; }   /* 記録の傷に部位の分からないものがある → 従来は何もしない（固まる）。★LEAN1PART: その傷は別の部位として扱い、先へ進む */
      var rel = 0; sp.forEach(function(x){ var r0 = PR(x, np[0]); if (r0 === 4) { ovK = (ovK || []).concat(a2Kinds(segs[i])); r0 = 0; } rel = Math.max(rel, r0); });
      if (rel === 1) { a2s.kAmb++; return null; }                      /* 左右が片方だけ分からない → 同じ部位とも別の部位とも言えないので何もしない（数える） */
      if (rel === 2) { if (sp.length !== 1) return null; hit = i; n2++; }   /* 記録の側に部位が 2 つ以上ある傷は置き換えない */
    }
    if (n2 > 1) return null;
    if (hit >= 0) { var ot = a2Tier(segs[hit]);
      if (nt > 0 && (ot === 0 || nt > ot)) { segs[hit] = nw; var r = segs.join('／'); return r.length <= 60 ? { v: r, how: 'rep' } : null; }   /* 同じ部位で、新しい傷の種類がはっきりしていて、記録の傷より重い・記録の傷の種類が分からない（例「足首のねじれ」→「足首の骨折」）→ その部位だけ置き換え（r3） */
      return null; }                                                    /* 同じ部位・重いと言えない → 何もしない */
    if (ovK) { var nk = a2Kinds(nw); if (!nk.length || nk.every(function(k){ return ovK.indexOf(k) >= 0; })) { a2s.kOvl = (a2s.kOvl || 0) + 1; return null; } }   /* ★LEAN1PART: 重なる部位で、種類が同じ（言い換え）・種類が無い → 何もしない。種類が違えば下で足す */
    if (segs.length >= 3) return null;
    var r2 = segs.concat([nw]).join('／'); return r2.length <= 60 ? { v: r2, how: 'app' } : null;   /* 別の部位 → 足す */
  }
  /* ★WOUNDHEAL1（試験専用・既定 OFF・GPT #COWORK-3126 Q1・#COWORK-3127）: A2 の物語で、治った傷を外す・途中の変化で傷の文を更新する。
     動く条件: localStorage v292DfixWOUNDHEAL1On='1' ＋ Owner（fix893 serverMe）＋ v292DfixWOUNDHEAL1Stories に書いた物語 ID（完全一致）＋ A2。kill: v292DfixWOUNDHEAL1Off='1'。
     v292DfixWOUNDHEAL1Mode: 'a'＝傷の更新だけ／'b'＝fix333 の判定だけ／無し・'ab'＝両方。鍵が無ければ、依頼の文面も <state> の組み立ても 1 バイトも変えない。
     役割: 回復・変化の抽出＝記録係／本文に根拠があるかの確かめ＝ここ（healEvidence）／部位・左右・複数の傷の照合＝ここ（healDecide・LEAN1 の部位の読み方）／書き込み＝fix77X（D1）の guarded commit。
     R118F の D1 の鍵（v292Dfix77XClear）と表（decide）は変えない・使わない。 */
  var hs1 = { ask: 0, pass: 0, partial: 0, why: {} };
  function hsNote(k){ hs1.why[k] = (hs1.why[k] || 0) + 1; }
  function whOwner(){ try { var f = G.__v292Dfix893, me = (f && typeof f.serverMe === 'function') ? f.serverMe() : null; return !!me && me.entitlement === 'owner' && (!me.status || me.status === 'active'); } catch(e){ return false; } }
  function whInQa(){ try { var k = G.__chronicleDocumentStoryKey; if (typeof k !== 'string' || !k) return false; var v = ls('v292DfixWOUNDHEAL1Stories'), L = v ? String(v).split(/[\s,]+/).filter(Boolean) : []; return L.length > 0 && (L.indexOf(k) >= 0 || L.indexOf(k.replace(/^chr6_slot_/, '')) >= 0); } catch(e){ return false; } }
  function healOn(part){ try { if (ls('v292DfixWOUNDHEAL1Off') === '1' || ls('v292DfixWOUNDHEAL1On') !== '1') return false; if (!whOwner() || !whInQa() || !a2sOn()) return false; var m = ls('v292DfixWOUNDHEAL1Mode'); return !part || !m || m === 'ab' || m === part; } catch(e){ return false; } }
  var HEAL_SYS_OLD = '治った・無傷 は書かない。',
      HEAL_SYS_NEW = '治った・無傷 は 傷 には書かない。前からあった傷が完全に治ったことが、地の文の事実としてはっきり書かれているときだけ、同じ行に 傷解消="部位" を足す（例: 傷解消="左手首"）。部位は、下の（記録にある傷の部位）の語をそのまま書く。表に無い部位・その人の言葉・願い・仮定・否定・疑問の文、固定具が外れた・痛みが引いた だけの途中の変化では 傷解消 を書かない。',
      HEAL_SYS_PART = '治りきっていない途中の変化は 傷="部位と前からの傷と今の状態" で書く（例: 傷="左手首の骨折・固定は外れた・握力が弱い"）。';
  function healPartOn(){ return ls('v292DfixWOUNDHEAL1Partial') === '1'; }   /* r2（GPT #COWORK-3128 M4）: 途中の更新は、初回の試用から切り離す（別の鍵・既定 OFF） */
  /* ★A3170（2026-12-21・GPT #COWORK-3169 Q2・#COWORK-3170・隔離の試作・既定 OFF）: WOUNDHEAL1 の鍵（healOn('a')）と Partial（v292DfixWOUNDHEAL1Partial='1'）がそろったときだけ動く。kill: v292DfixA3170Off='1'。
     鍵が無い・対象外の物語・WOUNDHEAL1／Partial の kill では、依頼の文面も <state> の組み立ても送信も 1 バイトも変えない。保存の形・Worker・D1 は変えない。
     P6b: 途中の更新の値（固定が外れた・治りかけ・握力が弱い 等）で、記録の傷（同じ部位・同じ左右）と照合できなかった区切りは、新しい傷として足さない。
     P9 : 完治（根拠・切符・世代・guarded commit は今までどおり）と、同じ傷の途中の更新が同じ回に来たら、その傷について 1 度だけ決める（優先表は報告書）。
     P8 : 再固定（固定が強まる方向の途中の更新）も、本文に「その人のその部位が、いま固定された」事実があれば、途中の更新と同じ置き換え（healPartial）で通す。
     CONT2: 送信を組むとき、確定した新しい状態（固定が外れた／完治）と明らかに食い違う古い 続き（同じ人・同じ部位・同じ固定具）だけを送らない。控え（保存）は変えない。 */
  var a3s = { p6b: 0, p9heal: 0, p9keep: 0, p8: 0, c2skip: 0, why: {} };
  function a3Note(k){ a3s.why[k] = (a3s.why[k] || 0) + 1; }
  function a3On(){ try { return ls('v292DfixA3170Off') !== '1' && healPartOn() && healOn('a'); } catch(e){ return false; } }
  var A3_DEV = '(?:ギプス|固定具|添え木|副木|シーネ|装具|コルセット|三角巾|サポーター|包帯|テーピング)';
  var A3_REL = new RegExp('(?:' + A3_DEV + '|固定)(?:は|が|も)?(?:もう|すでに|既に)?(?:外れ|外さ|外し|取れ|取ら|取っ|解除|不要|要らな|いらな)|治りかけ|回復中|快方|握力(?:が|は)?(?:弱|戻)');   /* 値が「前からの傷の途中の変化」を述べている印 */
  var A3_RELN = new RegExp('(?:' + A3_DEV + '|固定)(?:は|が|も)?(?:もう|すでに|既に|ようやく|やっと|また|再び|ついに)?(?:(?:外れ|取れ|外し|取っ)(?=た|て)|(?:外さ|取ら)(?=れ)|解除(?=さ|し))');   /* 本文: 固定具が外れた（#3175 M4-2 ③: 「外れなかった」等の部分一致では成り立たない） */
  var A3_FIXV = new RegExp(A3_DEV + '|固定');
  var HEAL_REFIX = new RegExp(A3_DEV + '(?:で|を|に)?[^。、]{0,8}?(?:固定(?:され|し)(?:た|直)|巻(?:かれ|き直さ|き直し|い)(?:た|れ)|はめ(?:られ|直さ|直し)?た|着け(?:られ)?た|付け(?:られ)?た|つけ(?:られ)?た)|(?:再び|再度|もう一度|また)[^。、]{0,10}?固定(?:され|し)た|固定(?:し)?直(?:し|され)た');   /* 本文: いま固定された（受け身・過去・肯定） */
  var A3_REFIX_NEG = /予定|勧め|ほうが|方が|必要(?:は|が|も)?な|なくて(?:も)?(?:い|良|よ)|ずに済|眺め|見つめ|手に取|抱え|かもしれ|べき|ように言|ようと/;
  function a3Segs(k){ return String(k || '').split('／').map(function(x){ return x.trim(); }).filter(Boolean); }
  function a3HasTgt(old, sg){ var sp = a2PartsP(sg); if (sp.length !== 1) return false; return a3Segs(old).some(function(o){ var op = a2PartsP(o); return op.length === 1 && a2PartRelP(op[0], sp[0]) === 2; }); }
  /* P6b: 新しく足される区切りのうち、途中の更新の印があり、記録に同じ部位・同じ左右の傷が無いものを外す。外したあとで何も変わらなければ null（書かない） */
  /* #3172 Q2（P6c〜P6h）: 途中の更新の印があっても、本文に独立した新規負傷の根拠（その人・部位・左右・種類が、肯定の地の文で述べられている）か、
     WOUNDHEAL1 と同じ回の WOUNDADD1 の確認済み候補（人・部位・左右・種類が合う）があれば、新しい傷として残す。時間・器具の描写だけでは作らない。 */
  /* #3174 L2: 独立した根拠の読み方を作り直す（新しい否定語の一覧は増やさない）。
     (a) WOUNDADD1 の読み方（waEv＝waCands: 人物・部位・左右・種類の対応・肯定・台詞／疑問／未確定を除く）をそのまま再利用する。WOUNDADD1 本体の判定は広げない。
     (b) (a) で拾えない「〈人物〉…〈左右〉〈部位〉を／も／が〈その種類の動詞〉した」を、同じ文・別の人物が出ない・疑問でない・既存の HEAL_HEDGE に当たらないときだけ。
     (c) 明確な現在の治療状態「〈人物〉の〈左右〉〈部位〉の〈種類〉は、…治療中／回復中／治りかけ／療養中」（同じ条件・「まだ」は許す）。
     値に左右が無いときは使わない（補完を見送る）。 */
  var A3_KV = { '骨折': '骨折し', '捻挫': '捻挫し|ねんざし', '脱臼': '脱臼し', '打撲': '打撲し' };   /* #3175 M4-2 ①: 動作（ひねる・切る 等）から診断名を作らない */
  var A3_TREAT = '(?:治療中|回復中|治りかけ|療養中)', A3_HEDGE_T = null;   /* HEAL_HEDGE は後で定義されるので、使うときに作る */
  function a3Sents(body){ var out = []; String(healNarr(body)).replace(/([^。！？!?\n]+)([。！？!?\n]*)/g, function(_, a, t){ a = a.trim(); if (a) out.push({ s: a, q: /[？?]/.test(t) }); return ''; }); return out; }
  function a3KindIn(body, who, sg){ try { var sp = a2PartsP(sg); if (sp.length !== 1 || !sp[0].side) return false; sp = sp[0]; var ks = a2Kinds(sg); if (!ks.length) return false;
      var hero = cont2Hero() || '';
      try { for (var a = 0; a < ks.length; a++) if (waEv(body, hero, who, sp, ks[a])) { a3Note('p6-waev'); return true; } } catch(_w){}
      if (!who || who === hero) return false;
      var names = [who]; String(who).split(/[ 　]+/).forEach(function(x){ if (x && x.length >= 2 && names.indexOf(x) < 0) names.push(x); });
      var oth = Object.keys(G.__v292Dfix77Store || {}).filter(function(n){ return n && n !== who; }).concat(['あなた']); if (hero && hero !== who) oth.push(hero);
      var has = function(x, L){ return L.some(function(n){ return x.indexOf(n) >= 0; }); };
      var P = healEsc(sp.side) + '(?:側)?の?(?:' + healSyn(sp.part) + ')', NM = names.map(healEsc).join('|');
      var kv = ks.map(function(k){ return A3_KV[k]; }).filter(Boolean).join('|');
      var reB = kv ? new RegExp('(?:' + NM + ')(?:は|が|も)[^。]*?' + P + '(?:を|も|が)(?:' + kv + ')(?:た|て)(?=、|$)') : null,   /* #3175 N1・N2: 人物がその傷の主語で（「美羽の妹は」を除く）、述語で終わる（「骨折した子」を除く） */ reC = new RegExp('(?:' + NM + ')の' + P + 'の(?:' + ks.map(healEsc).join('|') + ')(?:は|が|も)、?[^、。]{0,8}?' + A3_TREAT);
      var ss = a3Sents(body);
      for (var i = 0; i < ss.length; i++){ var x = ss[i].s; if (ss[i].q || !has(x, names) || has(x, oth)) continue;
        if (reB && reB.test(x) && !HEAL_HEDGE.test(x)) { a3Note('p6-verb'); return true; }
        if (!A3_HEDGE_T) A3_HEDGE_T = new RegExp(HEAL_HEDGE.source.replace('まだ|', '')); if (reC.test(x) && !A3_HEDGE_T.test(x)) { a3Note('p6-treat'); return true; } }
      return false; } catch(e){ return false; } }
  function a3NewOk(sg, who, body, cands){ try { if (!who) return false; var sp = a2PartsP(sg), ks = a2Kinds(sg); if (sp.length !== 1 || !ks.length) return false; sp = sp[0];
      var cs = (cands || []).filter(function(x){ return x && x.who === who && x.part === sp.part && ks.indexOf(x.type) >= 0; }), sd = {};
      if (sp.side) cs = cs.filter(function(x){ return x.side === sp.side; }); else { cs.forEach(function(x){ sd[x.side || ''] = 1; }); if (Object.keys(sd).length !== 1) cs = []; }   /* #3174: 値に左右が無いとき、候補の左右が 1 つに決まらなければ補完しない（片方向の許容はここだけ） */
      if (cs.length) { a3Note('p6-cand'); return true; }
      if (a3KindIn(body, who, sg)) { a3Note('p6-body'); return true; } return false; } catch(e){ return false; } }
  function a3P6b(old, v, who, body, cands){ try { var os = a3Segs(old), out = [], drop = 0;
      a3Segs(v).forEach(function(sg){ if (os.indexOf(sg) >= 0 || !A3_REL.test(sg) || a3HasTgt(old, sg) || a3NewOk(sg, who, body, cands)) out.push(sg); else { var sub = /[、，,]/.test(sg) ? a3P6bNew(sg, who, body, cands) : null; if (sub && sub !== sg) { out.push(sub); a3Note('p6b-partial'); } drop++; } });
      if (!drop) return v; a3s.p6b += drop; a3Note('p6b-drop'); var r = out.join('／'); return (r === os.join('／') || !r) ? null : r; } catch(e){ return v; } }
  /* #3174 L1: 傷の欄が空のときも、採用した部分だけを書く。値を「／」で分け、さらに読点で分けて、けがの語の無い補足は直前の傷につなぐ（LEAN1FIX2 と同じまとめ方）。
     外すものが無ければ元の値をそのまま返す（1 字も変えない）。全部外れたら null（書かない）。 */
  function a3P6bNew(v, who, body, cands){ try { var pieces = String(v).split('／'), outP = [], drop = 0;
      pieces.forEach(function(pc){ var ch = pc.split(/[、，,]/), grp = [], pend = [];
        var sameP = function(x, g){ var px = a2PartsP(x); if (!px.length) return true; var pg = a2PartsP(g.join('、')); return pg.length > 0 && px.every(function(z){ return pg.some(function(y){ return a2PartRelP(z, y) === 2; }); }); };   /* #3175 L1 補足 */
        ch.forEach(function(x){ if (a2Tier(x) || a2Kinds(x).length) { if (pend.length && !sameP(pend.join('、'), [x])) { grp.push(pend); pend = []; } grp.push(pend.concat([x])); pend = []; } else if (grp.length && sameP(x, grp[grp.length - 1])) grp[grp.length - 1].push(x); else if (grp.length) grp.push([x]); else if (pend.length && !sameP(x, pend)) { grp.push(pend); pend = [x]; } else pend.push(x); });
        if (pend.length) { if (grp.length) grp[grp.length - 1] = grp[grp.length - 1].concat(pend); else grp.push(pend); }
        var keep = grp.filter(function(g){ var t = g.join('、'); if (!A3_REL.test(t) || a3NewOk(t, who, body, cands)) return true; drop++; return false; });
        if (keep.length) outP.push(keep.map(function(g){ return g.join('、'); }).join('、')); });
      if (!drop) return v; a3s.p6b += drop; a3Note('p6b-drop-new'); return outP.length ? outP.join('／') : null; } catch(e){ return v; } }
  /* #3174 L3: 途中の変化があることと、変化の向きが正しいことを別々に確かめる。
     値が「固定が外れた」系: 記録が固定中なら、本文に固定具が外れた事実（'rel'）が要る。本文に再固定（'refix'）があれば採らない。
     値が「固定」系: 本文に固定具が外れた事実があれば採らない。記録が外れた状態（または途中の根拠が無い）なら、再固定の事実が要る。
     同じ本文に両方あるときは、後の文を採る。同じ文・後の文が回想（先週・以前・〜ていた 等）なら決めない（変えない）。 */
  var A3_PAST = /先週|先月|昨日|以前|前に|かつて|あの頃|当時|ていた$/;
  function a3TgtSeg(old, nv){ var np = a2PartsP(nv); if (!np.length) return null; var t = a3Segs(old).filter(function(o){ var op = a2PartsP(o); return op.length === 1 && a2PartRelP(op[0], np[0]) === 2; }); return t.length === 1 ? t[0] : null; }
  var A3_VREL = new RegExp('(?:' + A3_DEV + '|固定)(?:は|が|も)?(?:もう|すでに|既に)?(?:外れ|外さ|外し|取れ|取ら|取っ|解除)', 'g'), A3_VFIX = new RegExp(A3_DEV + '(?:で|を|に)?(?:固定|装着|巻|はめ)|固定中|再固定');
  function a3Fx(v){ if (v == null) return ''; v = String(v); A3_VREL.lastIndex = 0; var r = A3_VREL.test(v); A3_VREL.lastIndex = 0; var f = A3_VFIX.test(v.replace(A3_VREL, '')); A3_VREL.lastIndex = 0; return r && f ? 'conflict' : (r ? 'rel' : (f ? 'fix' : '')); }
  function a3Dir(body, who, nv, old, pe, story){ try {   /* ★W1: story＝その回の確認済みの STORY 入力（W1 が有効なときだけ渡る） */
      var k = Object.keys(G.__v292Dfix77Store || {}), n = a3Segs(old).length, h = cont2Hero() || '', tg = a3TgtSeg(old, nv);
      var od = a3Fx(tg), nd = a3Fx(nv); if (!nd && A3_FIXV.test(nv) && w1On()){ var fr = fxRead(nv); if (fr) nd = fr.dir; }   /* #3182: 「ギプスで再び固定された」の形も肯定形として読む */   /* #3175 M4-2 ②: 握力・治りかけ 等は固定具の状態に数えない */
      if (nd === 'conflict' || od === 'conflict') { a3Note('dir-conflict'); return { ok: false, why: 'dir-conflict' }; }
      if (!nd && od === 'fix' && story){ var w3 = w3Rel(body, who, h, nv, tg, story, k, n); if (w3) return w3; }   /* ★W3FIX */
      if (!nd){ if (od === 'fix' || od === 'rel'){ a3Note('dir-keep-fx'); return { ok: false, why: 'dir-keep-fx' }; } return pe; }   /* #3177 O1・逆方向: 固定具に触れない更新で、記録の固定の状態を消さない（保てないので見送る） */
      var fv = w1On() ? (fxRead(nv) || {}) : null, dv = fv ? (fv.dev || (fxDevs(tg).length === 1 ? fxDevs(tg)[0] : '')) : '', b0 = body; if (dv) body = fxMask(body, dv);   /* ★W3FIX: 別の固定具だけの文は、外れた・再固定の根拠にしない */
      var rl = healEvidence(body, who, h, nv, k, 'rel', n), rf = healEvidence(body, who, h, nv, k, 'refix', n), ss = healSents(healNarr(body));
      if (rl.ok && !rf.ok && A3_PAST.test(ss[rl.at] || '')) { rl = { ok: false, why: 'past' }; a3Note('rel-past'); }   /* #3175 M4-2 ③: 回想の文は今の状態の根拠にしない */
      if (rf.ok && !rl.ok && A3_PAST.test(ss[rf.at] || '')) { rf = { ok: false, why: 'past' }; a3Note('refix-past'); }
      var no = function(w){ a3Note(w); return { ok: false, why: w }; };
      var w1s = (story && tg) ? w1Story(story, who, h, nv, k, n) : null, w1 = function(d){ if (!w1s) return null; if (w1s.dir !== d){ t12Note(w1s.why || 'w1-other-dir'); return null; } if (fxSee(b0, who, h, a2PartsP(nv)[0], d === 'rel' ? FX_ON : FX_OFF, d === 'rel' ? dv : '')){ t12Note('w1-body'); return null; } if (!fxDevOk(d === 'rel' ? tg : '', w1s.s + nv)){ t12Note('w1-device'); return null; } t12Note('w1-' + d); return { ok: true, why: '', w1: d }; };
      if (fv && nd === 'rel'){ var sp0 = a2PartsP(nv)[0], U0 = fxUnits(b0), a0 = fxLastRel(U0, who, h, sp0, dv, false); if ((a0 >= 0 && fxTail(U0[a0].s, dv)) || (rl.ok && fxAfter(U0, a0, who, h, sp0, dv))) return no('w1-after');
        if (story && fxLaterOn(fxUnits(story), who, h, sp0, dv)) return no('w1-stale'); }   /* #3200 M4: 入力・本文の同じ文の後半も見る */   /* ★W3FIX: 外れた後に、同じ固定具か何か分からない物で固定し直している */
      if (w1s && w1s.stale === nd) return no('w1-stale');   /* ★W1: 入力の中で後から変わった古い状態は採らない */
      if (rl.ok && rf.ok){ if (rl.at === rf.at) return no('j4-same-sentence'); var li = Math.max(rl.at, rf.at), later = rl.at > rf.at ? 'rel' : 'fix'; if (A3_PAST.test(ss[li] || '')) return no('j4-past');
        if (later !== nd) return no(nd === 'rel' ? 'j4-refix-after' : 'j4-rel-after'); if (nd === 'rel') return rl; a3s.p8++; a3Note('p8-refix'); return rf; }
      if (nd === 'rel'){ if (rf.ok) return no('dir-refix'); if (od !== 'rel' && !rl.ok) return w1('rel') || no('dir-no-rel'); return pe; }   /* #3177 O3: 固定が不明・固定中から外れたへ変えるには、外れた根拠が要る */
      if (rl.ok) return no('dir-rel');
      if (od !== 'fix'){ if (rf.ok){ a3s.p8++; a3Note('p8-refix'); return rf; } return w1('fix') || no(od === 'rel' ? 'dir-no-refix' : 'dir-no-fix'); }   /* #3177 O2: 固定が不明・外れたから固定中へ変えるには、固定の根拠が要る */
      return pe;
    } catch(e){ return pe; } }
  /* P9: 同じ回に、完治（根拠あり）と同じ傷の値 V が来たとき。'heal'＝完治で決める（V は書かない）／'keep'＝完治は見送り、途中の更新の経路に任せる／''＝今までどおり */
  function a3P9(old, V, sp){ try { var vp = a2PartsP(V); if (!vp.length || !vp.every(function(x){ return a2PartRelP(x, sp) === 2; })) return '';
      var tg = a3Segs(old).filter(function(o){ var op = a2PartsP(o); return op.length === 1 && a2PartRelP(op[0], sp) === 2; }); if (tg.length !== 1) return '';
      var kt = a2Kinds(tg[0]), kv = a2Kinds(V); if (!kt.length || kv.length !== kt.length || !kv.every(function(k){ return kt.indexOf(k) >= 0; }) || a2Tier(V) > a2Tier(tg[0])) return '';   /* 種類が増えた・重くなった＝再負傷・悪化 → 今までどおり（完治は見送り） */
      var rest = V; A2_KIND.lastIndex = 0; rest = rest.replace(A2_KIND, ''); A2_PART2.lastIndex = 0; rest = rest.replace(A2_PART2, '');
      if (A3_FIXV.test(rest) && !A3_REL.test(rest)) return 'keep';   /* 完治と再固定が同じ回 → 完治は見送り */
      if (HEAL_RESID.test(healPos(rest)) || /まだ|弱|戻らな|不自由/.test(rest)) return 'keep';   /* 残り・未回復 → 途中の更新が勝つ */
      return 'heal'; } catch(e){ return ''; } }
  /* CONT2: 古い 続き（固定具で固定している）が、確定した新しい状態と明らかに食い違うか。決められなければ false（送る） */
  function a3Narr(t){ return healNarr(t && (typeof t.narrative === 'string' ? t.narrative : (Array.isArray(t.narrative) ? t.narrative.join('\n') : ''))); }
  function a3C2Stale(name, c, w1){ try {   /* w1＝★#3182 X3: W1 が有効なとき。その回の STORY 入力も解除・再固定の根拠に読み、解除より後に固定が続いている様子があれば決めない */
      var v = String(c && c.v || ''), dm = new RegExp(A3_DEV).exec(v); if (!dm || !/固定|巻|はめ|着け|つけ|付け/.test(v) || A3_RELN.test(v)) return false;   /* 固定具で固定している、の控えだけ */
      if (/[。．.、，,／・;；\n]|ながら|つつ/.test(v)) { a3Note('c2-compound'); return false; }   /* #3172 CT1: ほかの動作と同居した行は、分けずに見送る（送る） */
      var cp = a2PartsP(v); if (cp.length !== 1 || !cp[0].side) return false; cp = cp[0]; var scope = cp.side + cp.part;
      var st = G.__v292Dfix77Store && G.__v292Dfix77Store[name]; if (!st || typeof st !== 'object') return false;
      var segs = a3Segs(st.kizu), rel = segs.map(function(o){ var op = a2PartsP(o); return op.map(function(z){ return a2PartRelP(z, cp); }); });
      if (rel.some(function(r){ return r.indexOf(1) >= 0 || r.indexOf(4) >= 0; })) return false;   /* 左右が分からない・重なる部位 → 決めない */
      var tg = segs.filter(function(_, i){ return rel[i].indexOf(2) >= 0; }); if (tg.length > 1) return false;
      var S0 = typeof G.__chronicleGetState === 'function' ? G.__chronicleGetState() : null, T = S0 && Array.isArray(S0.turns) ? S0.turns : null; if (!T || typeof c.t !== 'number') return false;
      var hero = cont2Hero() || '', others = Object.keys(G.__v292Dfix77Store || {}), mode = '';
      if (tg.length === 1){ if (!A3_REL.test(tg[0]) || (A3_FIXV.test(tg[0].replace(A3_REL, '')) && !/固定は外れ/.test(tg[0]))) return false; var dw = new RegExp(A3_DEV).exec(tg[0]); if (dw && dw[0] !== dm[0]) return false; mode = 'rel'; }   /* 確定した傷の欄が「（同じ固定具の）固定が外れた」 */
      else mode = 'heal';   /* 傷の欄にその部位が無い＝完治で外れた（下で本文の完治を確かめる） */
      /* #3172 CT2・CT3: 控えより後の回を順に読み、「外れた・完治（off）」と「再固定・再負傷（on）」の最後を今の状態とする。同じ回に両方あれば文の位置で決め、決まらなければ送る */
      var last = '';
      for (var i = Math.max(0, c.t); i < T.length; i++){ var nr = a3Narr(T[i]); if (!nr) continue;   /* 控えを書いた回（c.t 番目＝添字 c.t-1）より後の回だけ */
        var nr0 = nr; if (w1) nr = fxMask(nr, dm[0]);   /* ★W3FIX */
        var e1 = healEvidence(nr, name, hero, scope, others, 'rel', 1), e2 = healFact(nr, name, hero, scope, others, scope, false), offAt = -1;
        if (e1.ok && new RegExp(dm[0] + '|固定').test(nr)) offAt = e1.at; if (e2.ok) offAt = Math.max(offAt, e2.at);
        var f1 = healEvidence(nr, name, hero, scope, others, 'refix', 1), onAt = f1.ok ? f1.at : -1, inj = false;
        try { inj = waCands(waNormT(nr0), hero).some(function(x){ return x.who === name && x.part === cp.part && (!x.side || x.side === cp.side); }); } catch(_w){}
        if (w1){ if (last === 'off' && fxSee(T[i].narrative, name, hero, cp, FX_ON, dm[0])) last = '?';   /* 解除の後の回に、固定が続いている様子（言い方が決まった形でない再固定など） */
          if (T[i].inputType === 'STORY'){ var sy = String(T[i].playerText || ''), s1 = w1Story(sy, name, hero, scope, others, 1); if (s1.dir === 'rel' && w1Dev(v, s1.s) && !fxSee(T[i].narrative, name, hero, cp, FX_ON, dm[0])) last = 'off'; else if (s1.dir === 'fix') last = 'on'; else if (last === 'off' && healSents(healNarr(sy)).some(function(x){ return A3_FIXV.test(x) && !A3_RELN.test(x) && fxMine(x, name, hero, cp); })) last = '?';
            try { if (waCands(sy, hero).some(function(x){ return x.who === name && x.part === cp.part && (!x.side || x.side === cp.side); })) last = 'on'; } catch(_s){} } }   /* 入力は、その回の本文より前の出来事として先に数える */
        if (inj){ if (offAt >= 0) return false; last = 'on'; continue; }   /* 再負傷（位置が取れない）と外れたが同じ回 → 決めない */
        if (offAt >= 0 && onAt >= 0){ if (offAt === onAt) return false; last = offAt > onAt ? 'off' : 'on'; }
        else if (offAt >= 0) last = 'off'; else if (onAt >= 0) last = 'on'; }
      if (last !== 'off') return false;
      a3s.c2skip++; a3Note('c2-' + mode); return true;
    } catch(e){ return false; } }
  /* ★#3182 X3: 送信を組むときだけ、確かめられた解除より古い「固定している」の記述を外す（控えは変えない）。読点などで区切れる行は、その部分だけを外し、ほかの動作は残す */
  function w1C2(n, e){ var o = {}; ['c', 'h', 'w'].forEach(function(k){ var x = e[k]; if (!x) return; var ps = String(x.v).split(/([、，,／・;；])/), out = [], cut = 0; for (var i = 0; i < ps.length; i += 2){ if (a3C2Stale(n, { v: ps[i], t: x.t }, 1)) cut++; else out.push((out.length ? ps[i - 1] : '') + ps[i]); }
      if (!cut) o[k] = x; else if (out.join('').trim()) o[k] = Object.assign({}, x, { v: out.join('') }); }); return o; }
  function healSys(){ return HEAL_SYS_NEW + (healPartOn() ? HEAL_SYS_PART : ''); }
  function healParts(){ try { var st = G.__v292Dfix77Store || {}, out = []; Object.keys(st).forEach(function(nm){ var k = st[nm] && st[nm].kizu; if (!k) return; var ps = []; String(k).split('／').forEach(function(sg){ a2PartsP(sg).slice(0, 1).forEach(function(x){ var l = x.side + x.part; if (ps.indexOf(l) < 0) ps.push(l); }); }); if (ps.length) out.push(nm + ': ' + ps.join('／')); }); return out.length ? '\n（記録にある傷の部位）\n' + out.slice(0, 8).join('\n') : ''; } catch(e){ return ''; } }
  var HEAL_FULL = /完治|全快|治っ(?:た|て)|治り(?:$|、|。|き|ま)|癒え(?:た|て)|すっかり(?:良|よ)くな|元(?:通|どお)りにな/,
      HEAL_PART = /外れ|外し|取れ|引い|治まっ|軽くな|戻っ|動かせ|回復|良くな|よくな|楽にな/,
      HEAL_HEDGE = /まだ|たら|れば|なら(?!な)|つもり|らしい|だろう|かもしれ|はず|よう(?:に(?:見|思|感)|な(?:気|もの)|だ)|と(?:思|考|信|聞|言|告)|ていな|てな(?:い|かっ)|らな(?:い|かっ)|かけ(?:て|た)|ほぼ|ほとんど|もうすぐ|いずれ|昔|かつて|以前|あの頃|思い込/,
      HEAL_RESID = /残っ|残る|障害|後遺|しびれ|痺れ|麻痺|動かな|力が入ら|握力|腫|ひび|再び|ぶり返|折れ|折っ|骨折し|痛/;
  function healNarr(body){ return String(body || '').replace(/<[^>]+>/g, '').replace(/「[^」]*」/g, '。').replace(/『[^』]*』/g, '。'); }   /* 台詞（「」『』の中）は根拠にしない */
  function healSents(t){ return String(t || '').split(/[。！？!?\n]+/).map(function(x){ return x.trim(); }).filter(Boolean); }
  function healPartIn(sent, sp){ var ps = a2PartsP(sent), hit = 0, other = 0, opp = 0; ps.forEach(function(x){ if (x.part === sp.part){ if (x.side && sp.side && x.side !== sp.side) opp++; else hit++; } else if (!(A2_PARENT[x.part] === sp.part || A2_PARENT[sp.part] === x.part)) other++; }); return { hit: hit, other: other, opp: opp, any: ps.length }; }
  /* 本文（か、STORY の入力）に、その人のその部位の「回復」（kind='full'）か「途中の変化」（kind='part'）が、事実として書かれているか */
  function healEvidence(body, who, hero, scopeText, others, kind, segN, asInput){
    try { var sp = a2PartsP(scopeText); if (sp.length !== 1) return { ok: false, why: 'scope' }; sp = sp[0];
      var ss = healSents(asInput ? String(body || '') : healNarr(body)), names = [who], qs3 = [];   /* #3174 L3-1: 文ごとの疑問の印（healSents と同じ分け方） */ String(asInput ? String(body || '') : healNarr(body)).replace(/([^。！？!?\n]+)([。！？!?\n]*)/g, function(_, a, t){ if (a.trim()) qs3.push(/[？?]/.test(t)); return ''; }); String(who).split(/[ 　]+/).forEach(function(x){ if (x && names.indexOf(x) < 0) names.push(x); }); if (who === hero && !asInput) names = ['あなた'];
      var oth = (others || []).filter(function(n){ return n && n !== who; }); if (who !== hero && !asInput) oth.push('あなた');
      var has = function(x, L){ return L.some(function(n){ return x.indexOf(n) >= 0; }); }, RE = kind === 'part' ? HEAL_PART : (kind === 'refix' ? HEAL_REFIX : (kind === 'rel' ? A3_RELN : HEAL_FULL)), isP = (kind === 'part' || kind === 'refix' || kind === 'rel'), found = -1, why = 'no-evidence';
      for (var i = 0; i < ss.length; i++){ var x = ss[i], pi = healPartIn(x, sp);
        var subj = has(x, names) || (i > 0 && has(ss[i - 1], names) && !has(x, oth) && !pi.other && !has(ss[i - 1], oth));   /* 隣の文からの主体の引き継ぎは、別の人・別の部位が出ていないときだけ */
        if (!subj) continue; if (has(x, oth) && !has(x, names)) continue;
        var partOk = false, bare = (!pi.any && segN === 1 && /けが|怪我|ケガ|傷|骨折|脱臼|捻挫/.test(x)) || (kind === 'rel' && !pi.any && i > 0 && healPartIn(ss[i - 1], sp).hit > 0 && !healPartIn(ss[i - 1], sp).opp);   /* #3172: 'rel' だけ、部位の無い「そのギプスも外れた」は、直前の文の部位を引き継ぐ */   /* 部位の無い「けがは治った」は、その人の傷が 1 つだけのとき */
        if (pi.hit > 0 && !pi.opp){ var cl = x.split(/[、，,]/), seen = false;   /* 回復の語は、その部位を述べた節か、その直後の（別の部位・別の人の出ない）節にあること（「左手首は痛むが、右足首は治った」を左手首の回復にしない） */
          for (var q = 0; q < cl.length; q++){ var pc = healPartIn(cl[q], sp); if (pc.hit > 0 && !pc.opp){ seen = true; if (RE.test(cl[q])){ partOk = true; break; } var nx = cl[q + 1]; if (nx != null && RE.test(nx) && !a2PartsP(nx).some(function(z){ return z.part !== sp.part || (z.side && sp.side && z.side !== sp.side); }) && !has(nx, oth)){ partOk = true; break; } } }
          if (!partOk && seen){ why = RE.test(x) ? 'other-clause' : 'not-full'; continue; } }
        if (!partOk && !bare) continue; if (!RE.test(x)){ why = 'not-full'; continue; }
        if (HEAL_HEDGE.test(x)){ why = 'hedged'; continue; }
        if ((kind === 'refix' || kind === 'rel') && A3_REFIX_NEG.test(x)){ why = 'refix-neg'; continue; }
        if (qs3[i] && (kind === 'refix' || kind === 'rel' || (kind === 'part' && a3On()))){ why = 'question'; continue; }   /* #3174 L3-1 */
        if (!isP && HEAL_RESID.test(healPos(x))){ why = 'residual'; continue; }
        found = i; }
      if (found < 0) return { ok: false, why: why };
      if (!isP){ for (var j = found + 1; j < ss.length; j++){ var y = ss[j], pj = healPartIn(y, sp); if (has(y, oth) && !has(y, names)) continue;   /* 後の文に、同じ部位の残り・再負傷があれば外さない */
          if ((pj.hit > 0 || (!pj.any && !has(y, oth))) && (HEAL_RESID.test(healPos(y)) || /まだ/.test(y))) return { ok: false, why: 'contradicted' }; } }
      return { ok: true, why: '', at: found };
    } catch(e){ return { ok: false, why: 'err' }; } }
  /* r3（GPT #COWORK-3128 M1・M2／#COWORK-3129 R1）: 確実に判定できる形だけを狭く採る。
     (1) 文の終わりが「〈その人〉の〈部位〉（の〈傷〉）は／が／も（決まった副詞）完治した・全快した・治った・治っている・癒えた」。
     (2) 読点で続く形（完治し、／治り、／治って、）は、後ろが最後まで肯定の過去（〜た／〜ている）で終わり、否定・願望・未完了・残り・別の人が無いときだけ。
     「〜が」「〜けれど」で続く文・「良くなった」・連体（治ったことを…）・否定・疑問・伝聞・仮定は採らない。
     人物は、部位のすぐ前に「〈その人〉の／は／も」があること（「美羽の妹の左手首」は採らない）。部位が節の先頭なら、同じ文の前の部分か直前の文の人物がその人だけのとき。台詞（「」『』）は本文でも入力でも根拠にしない。 */
  var HEAL_END = '(?:完治した|完治している|全快した|治った|治っている|癒えた)', HEAL_MID = '(?:完治し|完治して|全快し|全快して|治り|治って|癒え|癒えて)',
      HEAL_ADV = '(?:すっかり|完全に|もう|ようやく|やっと|きれいに|無事に|ついに|とうとう|すでに|既に){0,3}',
      HEAL_SOFT = /以前|昔|かつて|あの頃|当時|たぶん|おそらく|きっと|もし|仮に|夢|幻|気がし|よう(?:に(?:見|思|感)|な気)|かもしれ/,
      HEAL_NEGT = /な(?:い|かっ|く)|ず(?:に|、|。|$)|ぬ|まい|まだ|残|痛|腫|しびれ|痺れ|麻痺|障害|後遺|とは|たい|欲し|ほし|はず|らしい|だろう|かも|そうだ|つもり|予定|待ち|願|祈|たら|れば|なら|のか|か$|程遠|ほど遠/,
      HEAL_WOUNDW = /^(?:けが|怪我|ケガ|傷|負傷)$/, HEAL_TAILOK = /(?:ようになった|ようになっている|外れた|取れた)$/;
  /* r7（GPT #COWORK-3133 H6）・r8（#COWORK-3134 H6b）: 「残り」を数える前に外すのは、回復が成り立っている言い方そのものだけ。後ろの文字は 1 字も消さない。
     外すのは、肯定が文の終わりで確定している形（痛みが引いた。／握力も戻った。）か、読点の前の連用の形（痛みが引き、／引いて、）だけ。
     「痛みが引いたが…」「引いたわけではない」「引かない」「消えていない」「戻っていない」「痛くなった」は外さない（残りとして数える）。 */
  /* r9（#COWORK-3135 Q2）: 文末の肯定には終助詞（わ・よ・ね・ぞ・わよ・わね）が付いてもよい（握力も戻ったわ）。疑問文（q）は何も外さない（握力も戻ったの？／戻ったよね？）。「の」「よね」は対象外。 */
  function healPos(x, q){ x = String(x == null ? '' : x); if (q) return x;
    x = x.replace(/握力(?:も|は|が)?(?:すっかり|もう|だいぶ|ちゃんと)?戻(?:(?:った|っている|っていた|ってきた|りました|っています)(?:わよ|わね|わ|よ|ね|ぞ)?(?=$)|(?:り|って)(?=、))/g, '');
    x = x.replace(/痛み?(?:は|も|が)?(?:もう|すっかり)?(?:消え|引い|引き|取れ|治まっ|おさまっ|収まっ)(?:(?:た|ている|ていた|ており|てる|ました|ています)(?:わよ|わね|わ|よ|ね|ぞ)?(?=$)|(?:て)?(?=、)|(?=$))/g, '');
    x = x.replace(/痛み?(?:は|も|が)?(?:もう|すっかり|まったく|全く|全然)?(?:な|無)(?:い|かった|くなった|くなり|くなって|くて|く)(?!わけ|はず|とは|訳|な|こと(?:は|も)な)/g, '');
    x = x.replace(/痛(?:く|ま)な(?:い|かった)(?!わけ|はず|とは|訳|こと(?:は|も)な)/g, '');
    x = x.replace(/松葉杖(?:は|も|を|が)?(?:もう)?、?(?:どこにもな|いらな|要らな|必要な|手放|置い|返し|卒業|使わな|持たな|無し|なし)/g, '');
    return x; }
  function healEsc(x){ return String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function healSyn(part){ var out = [part]; Object.keys(A2_NORM).forEach(function(k){ if (A2_NORM[k] === part) out.push(k); }); return out.map(healEsc).join('|'); }
  function healBad(x, q){ return a2Kinds(x).length > 0 || a2Tier(x) > 0 || HEAL_RESID.test(healPos(x, q)); }
  function healFact(body, who, hero, scopeText, others, kizu, asInput){
    try { var sp = a2PartsP(scopeText); if (sp.length !== 1) return { ok: false, why: 'scope' }; sp = sp[0];
      var segs = String(kizu || '').split('／').map(function(x){ return x.trim(); }).filter(Boolean);
      var tgt = segs.filter(function(sg){ var ps = a2PartsP(sg); return ps.length === 1 && a2PartRelP(ps[0], sp) === 2; }); if (tgt.length !== 1) return { ok: false, why: 'no-target-seg' };
      var sameN = segs.filter(function(sg){ return a2PartsP(sg).some(function(x){ return x.part === sp.part; }); }).length, tk = a2Kinds(tgt[0]);
      var text = String(body || '').replace(/<[^>]+>/g, '').replace(/「[^」]*」/g, '。').replace(/『[^』]*』/g, '。'), ss = [];
      text.replace(/([^。！？!?\n]+)([。！？!?\n]+|$)/g, function(_, a, t){ a = a.trim(); if (a) ss.push({ s: a, q: /[？?]/.test(t) }); return ''; });   /* r10（#COWORK-3136 R9-1）: 続いた終わりの記号をまとめて読み、？ が 1 つでもあれば疑問文（「…わ！？」） */
      var tn = [who]; String(who).split(/[ 　]+/).forEach(function(x){ if (x && tn.indexOf(x) < 0) tn.push(x); }); if (!asInput && who === hero) tn = ['あなた'];
      var on = (others || []).filter(function(n){ return n && n !== who; }); if (!asInput && who !== hero) on.push('あなた');
      var lastP = function(str){ var bi = -1, r = null; tn.forEach(function(n){ var i = str.lastIndexOf(n); if (i > bi){ bi = i; r = 'T'; } }); on.forEach(function(n){ var i = str.lastIndexOf(n); if (i > bi){ bi = i; r = 'O'; } }); return r; };
      var hasO = function(str){ return on.some(function(n){ return str.indexOf(n) >= 0; }); };
      var NM = tn.concat(on).filter(Boolean).sort(function(a, b){ return b.length - a.length; }).map(healEsc).join('|'), POS = '(?:(' + NM + ')(?:の|は、?|も、?))?';
      var core = POS + '(?:(左|右|両)(?:側)?の?)?(?:' + healSyn(sp.part) + ')(?:の([^、。のはがもを]{1,8}))?(?:は|が|も)' + HEAL_ADV,
          coreB = POS + '()(けが|怪我|ケガ|傷|負傷|骨折|脱臼|捻挫|打撲|裂傷|切り傷|刺し傷|火傷|擦り傷)(?:は|が|も)' + HEAL_ADV;
      var found = -1, why = 'no-evidence', fk = '';
      for (var i = 0; i < ss.length && found < 0; i++){ var x = ss[i]; if (x.q || HEAL_SOFT.test(x.s)) continue; var cl = x.s.split(/[、，,]/);
        for (var q = 0; q < cl.length; q++){ var c = cl[q], last = (q === cl.length - 1), bare = false, m = new RegExp(core + (last ? HEAL_END : HEAL_MID) + '$').exec(c);
          if (!m){ if (segs.length !== 1 || a2PartsP(c).length) continue; m = new RegExp(coreB + (last ? HEAL_END : HEAL_MID) + '$').exec(c); if (!m) continue; bare = true; }
          if (!bare){ if (m[2]){ if (!sp.side || m[2] !== sp.side){ why = 'side-mismatch'; continue; } } else if (sameN !== 1){ why = 'side-ambiguous'; continue; }
            if (m[3]){ if (a2Kinds(m[3]).length){ if (tk.length && !a2Kinds(m[3]).some(function(k){ return tk.indexOf(k) >= 0; })){ why = 'kind-mismatch'; continue; } } else if (!HEAL_WOUNDW.test(m[3])){ why = 'not-wound'; continue; } } }
          else if (a2Kinds(m[3]).length && tk.length && tk.indexOf(a2Kinds(m[3])[0]) < 0){ why = 'kind-mismatch'; continue; }
          /* 人物の帰属 */
          if (m[1]){ if (tn.indexOf(m[1]) < 0){ why = 'other-person'; continue; } }
          else { if (m.index !== 0){ why = 'attribution'; continue; }   /* 部位の前に、人物でない語がある（美羽の妹の左手首 など）→ 見送る */
            var pre = cl.slice(0, q).join('、'), lp = lastP(pre); if (lp === 'O' || hasO(pre)){ why = 'other-person'; continue; }
            if (lp === null){ if (i === 0 || lastP(ss[i - 1].s) !== 'T' || hasO(ss[i - 1].s) || ss[i - 1].q){ why = 'no-subject'; continue; } } }
          /* 同じ文の前の部分・後ろの部分 */
          var before = cl.slice(0, q), after = cl.slice(q + 1), bad = false;
          before.forEach(function(b){ var ps2 = a2PartsP(b); if ((!ps2.length || ps2.some(function(z){ return z.part === sp.part; })) && (healBad(b) || /まだ/.test(b))) bad = true; });
          if (after.length){ var tail = after.join('、'); if (!HEAL_TAILOK.test(tail) || HEAL_NEGT.test(tail) || hasO(tail) || healBad(tail)) bad = true; }   /* r4（#COWORK-3130 S1）: 読点で続く形は、後ろが「〜（できる）ようになった／ようになっている」「（固定具が）外れた／取れた」で文が終わるときだけ。「…と思った」「…日を想像した」は形が合わない */
          if (bad){ why = 'tail'; continue; }
          found = i; fk = m[3] || ''; break; } }
      if (found < 0) return { ok: false, why: why };
      for (var j = found + 1; j < ss.length; j++){ var y = ss[j].s; if (lastP(y) === 'O' && !tn.some(function(n){ return y.indexOf(n) >= 0; })) continue; var pj = a2PartsP(y);   /* 後の文に、同じ部位の残り・再負傷があれば外さない */
        if ((!pj.length || pj.some(function(z){ return z.part === sp.part && !(z.side && sp.side && z.side !== sp.side); })) && (healBad(y, ss[j].q) || /まだ|動かせな|使えな|力が入ら/.test(y))) return { ok: false, why: 'contradicted' }; }
      return { ok: true, why: '', at: found, k: fk };
    } catch(e){ return { ok: false, why: 'err' }; } }
  /* r3（M5・#COWORK-3129 R2・R3）: 書き込みの切符。
     ・記録係への依頼を始めた時点の 物語・アカウント・ターン数・世代 を控え（healReq）、返事を処理する時点で同じでなければ解除を出さない。
     ・切符は、人・部位・依頼の時点・「書き込みの時点であるはずの傷の文字」（新しい傷を足した後の値を含む）を持つ。使えるのは 1 度・20 秒以内・同じ物語とアカウント・ターン数がその回のまま・世代が同じ・今の傷の文字が一致するときだけ。
     ・切符が残っている間は 0.2 秒ごとに見張り、kill・対象外・物語やアカウントの変化を見たら、世代を進めて全部捨てる（戻しても復活しない）。新しい依頼・UNDO・再生成でも古い切符は使えない。 */
  var hTickets = {}, hEpoch = 0, hWatch = null, hSeen = '', hUntil = 0, hNow = function(){ return Date.now(); };   /* hNow: 時計（試験で差し替える口） */
  function healCtx(){ try { var f = G.__v292Dfix893, me = (f && typeof f.serverMe === 'function') ? f.serverMe() : null; return String(G.__chronicleDocumentStoryKey || '') + '|' + String((me && me.accountId) || ''); } catch(e){ return ''; } }
  function healVoid(){ if (Object.keys(hTickets).length) hsNote('ticket-void'); hTickets = {}; hEpoch++; }
  /* ★WOUNDHEAL1 r6（GPT #COWORK-3132 H1〜H5）: 解除の根拠に「その回のプレイヤーの STORY 入力」を加える。
     H1: 入力種別は A2 の送信が自分で控えた種別（'STORY' のときだけ）。文は、いま処理している本文 AI への送信の最後の行（A2 が元の入力を加工せずに「> 」の後へ書いた行）。
         送信に fix333 の枠があるとき・拾った指示が後ろに足されているとき・長さやターン数が A2 の控えと合わないとき・300 字超は使わない。Planner.build に新しい包みは足さない。
     H3: 本文に、その人・その部位の残り・未回復・再負傷があれば見送る。台詞は根拠には使わないが、見送る理由には使う。誰のことか分からない痛みの台詞も見送る。 */
  function healStoryOf(rb){
    /* r7（H7）: 種別も文も、いま返事を処理している送信そのもの（rb）から読む。別の依頼の控えは根拠に使わない（A2 の控えは「合わなければ使わない」ための確かめだけ）。
       A2 の送信では、今回の入力は最後の段落に 1 行で入る: DO は「> あなたは…」、SAY は「> あなたは言う。「…」」、STORY は「> 」＋元の入力。
       最後の行が「> 」で始まり「> あなたは」で始まらないときだけ STORY とみなす（「あなたは」で始まる STORY 入力は DO と見分けられないので使わない）。
       r8（#COWORK-3134 H7b）: 入力の始まりを確かめる。最後の行のすぐ前（空行をはさんで）が、直前の回の本文の終わりと一致するときだけ使う（字と数字だけで比べる）。
       一致しなければ、複数行・複数段落の入力の最後の段落かもしれないので使わない。前の回の入力の「> 」の行があっても、この確かめには関係しない。 */
    try { var ms = rb && rb.messages; if (!Array.isArray(ms) || ms.length !== 2 || !ms[0] || !ms[1] || ms[0].role !== 'system' || ms[1].role !== 'user') return '';
      var sy = String(ms[0].content || ''), u = String(ms[1].content || ''); if (sy.lastIndexOf('＜あなたの役割＞', 0) !== 0 || u.indexOf('――――――――\n\n') < 0) return '';
      if ((sy + u).indexOf('【行動裁定】') >= 0 || (sy + u).indexOf('【身体状態・正史') >= 0) return '';
      var at = u.lastIndexOf('\n'); if (at < 2) return ''; var line = u.slice(at + 1); if (u.slice(at - 1, at + 1) !== '\n\n') return '';
      if (line.lastIndexOf('> ', 0) !== 0 || line.lastIndexOf('> あなたは', 0) === 0) return '';
      var before = u.slice(0, at - 1), S0 = typeof G.__chronicleGetState === 'function' ? G.__chronicleGetState() : null, lt = (S0 && Array.isArray(S0.turns) && S0.turns.length) ? S0.turns[S0.turns.length - 1] : null;
      var nz = function(x){ return String(x == null ? '' : x).replace(/<[^>]*>/g, '').replace(/[^0-9A-Za-z\u3040-\u30ff\u3400-\u9fff々ー]/g, ''); }, ln = nz(lt && lt.narrative).slice(-24); if (ln.length < 12 || nz(before.slice(-200)).slice(-ln.length) !== ln) return '';
      line = line.slice(2); if (line !== line.replace(/^\s+|\s+$/g, '') || !line || line.length > 300 || /[>＞]/.test(line)) return '';
      var A = G.__v292DfixA2SEND1, L = (A && typeof A.stats === 'function') ? A.stats().last : null, I = (L && L.ok) ? L.info : null;   /* 確かめ（合わなければ使わない） */
      if (!I || I.kind !== 'STORY' || !(I.turns >= 1) || I.usrLen !== u.length || !Number.isInteger(I.sysLen) || I.sysLen <= 0 || sy.length < I.sysLen || cont2Turns() !== I.turns) return '';   /* r11: system は A2 の後ろの段で足されることがある（本番で 761 → 1047 字を実測。user は変わらない）ので、system は「短くなっていないこと」だけを見る。user の長さは今までどおり一致を求める */ var now = hNow(); if (!(L.t <= now) || now - L.t > 300000) return '';
      return line;
    } catch(e){ return ''; } }
  var HEAL_UN = /治ってな|治っていな|治ってませ|治っていませ|治らな|完治してな|完治していな|完治してませ|治りきっ/, HEAL_FIXT = /動かせな|使えな|力が入ら|ギプス(?:を|が|で|は|に)?(?:し|巻|はめ|嵌め|つけ|付け|固定|装着|包)|松葉杖(?:を|で|に)?(?:つい|突い|つき|突き|つく|突く|頼|使っ|使い|使う|支え|すが|握)|固定(?:され|した)まま/,
      HEAL_MADA = /本調子|万全|完全じゃ|完全では|治りきっ|わかんな|分からな|わからな|無理|走れな|持てな|使えな|動かせな|痛/, HEAL_ACT = /顔をしかめ|庇っ|庇う|庇い|かばっ|かばう|かばい|引きず|よろけ|ふらつ|膝をつ|うずくま|再び|また(?:ひね|捻|折|痛め|打)|ひねっ|捻っ|痛め|押さえ/;
  function healCounter(body, who, hero, scopeText, others){
    /* r7（H6）: 本文の反証。台詞も見る。明示的な未回復・再負傷を優先し、誰のことか確かめられないものは見送る（'unclear'）。
       名前は、呼びかけ（「拓真、」）を外してから数える。別の人のものと数えるのは「〈別の人〉の／は／も…〈部位〉」と書いてあるときだけ。部位も名前も無い文は、直前の文の人物を引き継ぐ。 */
    try { var sp = a2PartsP(scopeText); if (sp.length !== 1) return 'scope'; sp = sp[0];
      var text = String(body || '').replace(/<[^>]+>/g, ''), ss = [];
      text.replace(/「([^」]*)」|『([^』]*)』|([^「『]+)/g, function(_, d1, d2, n){ var isD = (d1 != null || d2 != null); String(isD ? (d1 != null ? d1 : d2) : n).replace(/([^。！？!?\n]+)([。！？!?\n]+|$)/g, function(_m, z, t){ z = z.replace(/^\s+|\s+$/g, ''); if (z) ss.push({ s: z, d: isD, q: /[？?]/.test(t) }); return ''; }); return ''; });   /* r9: 疑問符を、文を分ける前に控える */
      var tn = [who]; String(who).split(/[ 　]+/).forEach(function(x){ if (x && tn.indexOf(x) < 0) tn.push(x); }); if (who === hero) tn.push('あなた');
      var on = (others || []).filter(function(n){ return n && n !== who; }); if (who !== hero) on.push('あなた');
      var has = function(x, L2){ return L2.some(function(n){ return x.indexOf(n) >= 0; }); };
      var all = tn.concat(on).filter(Boolean).sort(function(a, b){ return b.length - a.length; }).map(healEsc).join('|');
      var VOC = new RegExp('(^|[、。！？!?…\\s])(?:' + all + ')(?:さん|くん|君|ちゃん|先輩)?[、,！!？?…]+', 'g'), voc = function(x){ return (x + '、').replace(VOC, '$1').replace(/、$/, ''); };
      var OWN = new RegExp('(?:' + on.map(healEsc).join('|') + ')(?:の|は|も|が)[^、。]{0,8}(?:' + healSyn(sp.part) + ')');
      var bad = function(x){ return a2Kinds(x).length > 0 || a2Tier(x) > 0 || HEAL_RESID.test(x) || HEAL_UN.test(x) || HEAL_FIXT.test(x) || (/まだ/.test(x) && HEAL_MADA.test(x)); };
      var ctx = '';
      for (var i = 0; i < ss.length; i++){ var d = ss[i].d, x = healPos(ss[i].s, ss[i].q), xv = voc(x), pj = a2PartsP(x);
        var same = pj.some(function(z){ return z.part === sp.part && !(z.side && sp.side && z.side !== sp.side); }), hT = has(xv, tn), hO = has(xv, on);
        var nctx = d ? ctx : ((hT && !hO) ? 'T' : ((hO && !hT) ? 'O' : ((hT && hO) ? '?' : ctx)));   /* 台詞は話し手が分からないので、人物の引き継ぎを変えない */
        if (same){ if (on.length && OWN.test(xv) && !hT){ if (!d) ctx = 'O'; continue; }   /* 「美羽の左手首はまだ痛む」: 別の人の同じ部位 */
          if (bad(x) || /まだ/.test(x) || HEAL_ACT.test(x)) return 'contradicted'; ctx = d ? ctx : (nctx === 'O' ? 'O' : 'T'); continue; }
        if (pj.length){ ctx = nctx; continue; }                              /* 別の部位の話 */
        if (!bad(x)){ ctx = nctx; continue; }
        /* 部位の無い、痛み・未回復の文 */
        if (d){ if (hT && !hO) return 'contradicted'; if (hO && !hT) continue; return 'unclear'; }   /* 台詞: その人の名前だけ → 見送り／別の人の名前だけ → 別の人の話／どちらでもない → 誰のことか確かめられないので見送り */
        if (hT && !hO) return 'contradicted'; if (hO && !hT){ ctx = 'O'; continue; } if (hT && hO) return 'unclear';
        if (ctx === 'O'){ continue; } return ctx === 'T' ? 'contradicted' : 'unclear'; }
      return '';
    } catch(e){ return 'err'; } }
  /* r9（#COWORK-3135 Q1a）: 記録係への依頼に、その回の確認済みの STORY 入力を足す。足すのは、healStoryOf を通った同じ回の 1 行の STORY 入力で、
     かつ記録にある傷のどれかについて healFact（今までと同じ決まった形）が成り立つときだけ。関係のない STORY 入力は足さない＝依頼は今までと全文同じ。
     記録係には 傷解消 の判断にだけ使わせる。JS 側の確かめ（healFact・本文の反証・切符・H4）は変えない。AI の呼び出しは増えない。 */
  var HEAL_SYS_FACT = '地の文の事実としてはっきり書かれているときだけ', HEAL_SYS_FACT_S = '地の文の事実としてはっきり書かれているとき、または下の【今回のSTORY入力】の決まりに当てはまるときだけ';
  function healStoryRec(story, hero){
    try { if (!story) return ''; var st = G.__v292Dfix77Store || {}, names = Object.keys(st), hit = false;
      names.forEach(function(nm){ if (hit) return; var k = st[nm] && st[nm].kizu; if (!k) return; String(k).split('／').forEach(function(sg){ if (hit) return; a2PartsP(sg).slice(0, 1).forEach(function(x){ if (!hit && healFact(story, nm, hero, x.side + x.part, names, k, true).ok) hit = true; }); }); });
      return hit ? String(story) : ''; } catch(e){ return ''; } }
  function healStoryAsk(story){ return story ? '\n【今回のSTORY入力・傷解消の判定にのみ使用】\n' + story + '\nこの入力で本人の傷の完治がはっきり述べられ、本文と食い違わないときは、本文が回復を動作や台詞で表していても、その部位の 傷解消 を書いてよい。本文に、治りきっていない様子・痛みや不自由の残り・同じ部位の新しいけががあるとき、人や部位がはっきりしないときは書かない。この入力は 傷解消 の判断にだけ使い、からだ・こころ・傷 などほかの項目を書く根拠にはしない。' : ''; }
  /* ★WOUNDADD1（2026-12-20・GPT #COWORK-3140・Owner の試用専用・既定 OFF＝送信も記録も 1 バイトも変わらない）:
     実測（12-20・台帳 3151）: プレイヤーが STORY 入力で「美羽は左手首の骨折でギプス固定、拓真は右足首の骨折と診断された」と確定させても、本文は「白いギプスに包まれ」「松葉杖」と書き（自然な言い換え）、
       記録係（本文だけを見る）は「左手首のギプス」を返し、種類の語が無いので関門が落とす → 拓真の骨折は最後まで記録に入らなかった。
     直し: その回の確認済みの STORY 入力（WOUNDHEAL1 と同じ healStoryOf）から、**人物｜部位｜種類** がそろって肯定形で述べられた負傷だけを候補にし、記録係に「傷の判定専用」で渡す。
       記録係がその人物の同じ部位に 傷 を返したときだけ、値を候補のことば（部位の種類）で書く（記録係の答えが「左手首のギプス」でも「左手首の骨折」になる）。記録係が黙っていれば足さない。
       人物・部位が 1 つに決まらない節、未遂・否定・疑い・ふり・夢・過去・台詞の中・別の人物の傷、本文がはっきり否定している傷は候補にしない／通さない。既存の傷への追記・置き換えは今までの a2Merge のまま。
     動く条件: localStorage v292DfixWOUNDADD1On='1' ＋ Owner（fix893 serverMe）＋ v292DfixWOUNDADD1Stories に書いた物語 ID（完全一致）＋ A2。kill: v292DfixWOUNDADD1Off='1'。追加の AI 呼び出しなし・保存の形は変えない。 */
  var wa1 = { seen: 0, cand: 0, ask: 0, add: 0, why: {} };
  function waNote(k){ wa1.why[k] = (wa1.why[k] || 0) + 1; }
  function waInQa(){ try { var k = G.__chronicleDocumentStoryKey; if (typeof k !== 'string' || !k) return false; var v = ls('v292DfixWOUNDADD1Stories'), L = v ? String(v).split(/[\s,]+/).filter(Boolean) : []; return L.length > 0 && (L.indexOf(k) >= 0 || L.indexOf(k.replace(/^chr6_slot_/, '')) >= 0); } catch(e){ return false; } }
  function wAddOn(){ try { return ls('v292DfixWOUNDADD1Off') !== '1' && ls('v292DfixWOUNDADD1On') === '1' && whOwner() && waInQa() && a2sOn() && woundOn(); } catch(e){ return false; } }
  var WA_TYPES = ['骨折', '脱臼', '打撲', '捻挫', '肉離れ', '火傷', 'やけど', '切り傷', '刺し傷', '擦り傷', '裂傷', '噛み傷'], WA_TNORM = { 'やけど': '火傷' };
  var WA_FRAME = /夢|想像|空想|もし|仮に|たとえ|昔|以前|かつて|頃|ことがある|噂|らしい|かもしれ|だろう|疑い|恐れ|ふり|嘘|冗談/;
  /* 名前の表: 登録名（主人公と NPC）→ 入力の中での呼び方（空白を除いた全体・姓・名）。2 人に当たる呼び方は使わない。 */
  function waNames(hero){
    var full = [], al = {}, i;
    try { var S = typeof G.__chronicleGetState === 'function' ? G.__chronicleGetState() : null, c = S && S.cast; if (c && c.hero && typeof c.hero.name === 'string' && c.hero.name) full.push(c.hero.name); if (c && isArrL(c.npcs)) c.npcs.forEach(function(n){ if (n && typeof n.name === 'string' && n.name) full.push(n.name); }); } catch(e){}
    try { Object.keys(G.__v292Dfix77Store || {}).forEach(function(k){ if (full.indexOf(k) < 0) full.push(k); }); } catch(e2){}
    if (hero && full.indexOf(hero) < 0) full.push(hero);
    function put(a, n){ if (!a) return; if (al[a] && al[a] !== n) al[a] = '*'; else al[a] = n; }
    for (i = 0; i < full.length; i++) { var n = full[i], t = n.split(/[ 　]+/).filter(Boolean); put(n.replace(/[ 　]+/g, ''), n); if (t.length > 1) t.forEach(function(x){ put(x, n); }); }
    if (hero) { al['あなた'] = hero; al['主人公'] = hero; }
    var keys = Object.keys(al).filter(function(k){ return al[k] !== '*'; }).sort(function(a, b){ return b.length - a.length; });
    return { al: al, keys: keys };
  }
  function isArrL(x){ return Object.prototype.toString.call(x) === '[object Array]'; }
  function waEsc(x){ return String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  /* STORY 入力 → 負傷の候補 [{ who, side, part, type, fix }]。決められないものは入れない。
     r2（GPT #COWORK-3141 M1・ギプス）: 疑問文（終わりの記号に ？ がある文。！？ も）は見ない／名前の無い節に別の主語（〈部位〉以外に は・が・も が付く語）があれば、前の人物を引き継がない／
       後ろの文に訂正・完治の語（誤り・間違い・ではなかった・治った・完治 ほか）があれば、それより前の候補は全部捨てる／「・ギプス固定」は「ギプス固定」「ギプスを装着した」と書かれたときだけ（外した・必要なかった・予定 は付けない。外した・取れた の節は候補にもしない）。 */
  var WA_FIXRE = /^でギプス(?:で)?固定(?:された|となった|になった|している|中)?$|^でギプスを(?:装着した|はめた|巻いた|着けた|つけた)$/,   /* r3（R3）: 固定済みと決まる形で節が終わるときだけ（見送った・しなかった・予定 は当たらない） */ WA_OFFRE = /外し|外れ|取れた|取った|外す/, WA_LATER = /誤り|誤診|間違い|ではなかった|ではない|じゃな|治っ|完治|全快|回復した|取り消|訂正/;
  function waCands(story, hero){
    var out = [];
    try {
      var t = String(story || '').replace(/「[^」]*」|『[^』]*』/g, '');   /* 台詞の中は事実にしない */
      if (!t || !WRE_A2.test(t)) return out;
      var N = waNames(hero || ''); if (!N.keys.length) return out;
      var nameRe = new RegExp('(' + N.keys.map(waEsc).join('|') + ')', 'g');
      var sents = t.match(/[^。！？!?\n]+[。！？!?\n]*/g) || [];
      for (var si = 0; si < sents.length; si++) {
        var mS = /^([^。！？!?\n]+)([。！？!?\n]*)$/.exec(sents[si]); if (!mS) continue;
        var sent = mS[1], term = mS[2];
        if (out.length && WA_LATER.test(sent)) out = [];          /* 後ろの文の訂正・完治: それより前の候補は採らない */
        if (/[？?]/.test(term) || WA_FRAME.test(sent)) continue;   /* 疑問文・夢・仮定・過去・伝聞 */
        var cur = null;
        sent.split(/[、，,]/).forEach(function(cl){
          if (!cl) return;
          if (out.length && WA_LATER.test(cl)) out = [];   /* r3（R3）: 同じ文の後ろの節の訂正・完治（「骨折し、今はもう完治した」「…というのは誤診だった」）でも、それより前の候補は採らない */
          var who = {}, m; nameRe.lastIndex = 0;
          while ((m = nameRe.exec(cl))) { var nm = N.al[m[1]], rest = cl.slice(m.index + m[1].length);
            if (/^(?:は|が|も)/.test(rest) || (/^の/.test(rest) && rest.slice(1).search(A2_PART2_HEAD) === 0)) who[nm] = 1;
            else who['?' + nm] = 1; }   /* 主語でも「〈名前〉の〈部位〉」でもない出方（「拓真を」「美羽の妹」「骨折した拓真」）: その節はだれの話か決められない */
          var ks = Object.keys(who);
          if (ks.length > 1 || (ks.length === 1 && ks[0].charAt(0) === '?')) { cur = null; return; }
          if (ks.length === 1) cur = ks[0];
          else {   /* 名前の無い節: 別の主語らしい語（〈部位〉以外に は・が・も）があれば、前の人物を引き継がない */
            var pm = /^(.*?)(?:は|が|も)/.exec(cl);
            if (pm) { var X = pm[1], xp = a2PartsP(X); if (!(xp.length === 1 && /^(?:その|また|さらに|今度は)?(?:左|右)?(?:側)?の?/.test(X) && X.replace(/^(?:その|また|さらに)/, '').length <= (xp[0].side ? 1 : 0) + String(xp[0].part).length + 2 && new RegExp(waEsc(xp[0].part) + '$').test(X) && X.indexOf('の') < 0)) { cur = null; return; } }   /* r3（R3）: 引き継げるのは「（左右）〈部位〉」だけの単純な形（「先生の右足首が」は別の人の話） */
          }
          if (!cur) return;
          var ps = a2PartsP(cl), ty = WA_TYPES.filter(function(x){ return cl.indexOf(x) >= 0; });
          if (ps.length !== 1 || ty.length !== 1) return;
          var T = ty[0], after = cl.slice(cl.indexOf(T) + T.length);
          if (!/^(?:(?:を)?(?:して(?:いる|いた|しまった)|した|し|負った|負って(?:いる|しまった)|負い|起こした)$|(?:と|だと)(?:診断された|診断され|分かった|わかった|判明した)$|で(?:ギプス|固定|入院|全治|手術|松葉杖)|(?:だった|である|です)$)/.test(after)) return;   /* 肯定形で成立した負傷だけ（しかけた・せずに・されなかった・したふり・した〈名詞〉 は当たらない） */
          if (ps[0].side === '両' || WA_OFFRE.test(after)) return;
          var c = { who: cur, side: ps[0].side || '', part: ps[0].part, type: WA_TNORM[T] || T, fix: WA_FIXRE.test(after) };
          if (!out.some(function(o){ return o.who === c.who && o.part === c.part && o.side === c.side; })) out.push(c);
        });
      }
    } catch (e) { return []; }
    return out.slice(0, 6);
  }
  var A2_PART2_HEAD = new RegExp('^' + A2_PART2.source.replace(/^\^/, ''));
  function waVal(c){ return c.side + c.part + 'の' + c.type + (c.fix ? '・ギプス固定' : ''); }
  function waAsk(list){ return list.length ? '\n【今回のSTORYで明示された負傷候補・傷の判定専用】\n' + list.map(function(c){ return c.who + '｜' + c.side + c.part + '｜' + c.type; }).join('\n') + '\n上の候補は、プレイヤーが地の文として確定させた負傷。本文がその負傷を器具や動作で書いていて種類の語が無くても、その人の行に 傷="部位の種類" を書く（例: 傷="左手首の骨折"）。本文がその負傷をはっきり否定しているときは書かない。候補に無い人物・部位・種類を、候補を理由に足さない。候補は 傷 以外の項目には使わない。' : ''; }
  /* 記録係の答え（その人の 傷 の値）と候補を突き合わせる。r3（GPT #COWORK-3142 R1・R2・R4）— 見るのは 5 つだけ: だれの傷か／どの部位・左右か／どの種類か／後に訂正や解消があるか／補う根拠が残っているか。
       返り値 = 文字列（候補のことばで補う）／{ drop:true }（記録係の値ごと捨てる）／null（何もしない＝記録係の値は今までの処理へ）。
       shown = この依頼で記録係に見せた候補（返事待ちに kill・切り替えがあっても残す）。active = いま使ってよい候補（切り替えがあれば空）。
       A. 記録係の値に、見せた候補の種類の語がある（候補から写した可能性がある値）:
            その人物・部位・左右に合う候補が active にあり、同じ部位の完治も本文の否定も無い → そのまま（記録係の値を保つ。「・出血」などは落とさない）。
            合う候補が無い → 本文に「その人物の名前＋記録係の言う部位・左右＋その種類」の肯定の文（ほかの登録名を含まない・否定なし）があるときだけ そのまま。無ければ捨てる。
       B. 種類の語があるが候補の種類ではない（捻挫 など）→ そのまま（今までの処理）。
       C. 種類の語が無い（器具・「けが」だけ）→ 合う候補があり、完治・本文の否定・無傷の記述・別の種類の診断が無いときだけ、候補のことばで補う。
       本文の否定・無傷・別の診断は「その部位（左右つき）の語がある文と、その次の文」で見る。先に肯定があっても、後に否定があれば否定を採る。 */
  var WA_DEV = /ギプス|固定|松葉杖|包帯|添え木|三角巾|サポーター|湿布|テーピング|負傷|けが|怪我|ケガ|痛め|痛み|痛む|痛い/, WA_NOREC = /異常な|なし|無し|ない|完治|治っ|外れ|外し|取れ|不要|必要な|予定|古傷|痕|跡/, WA_DENY = /ではな|じゃな|ではありま|なかった|違っ|誤診|誤り|異常(?:は|が|も)?な|無傷|問題(?:は|が)?な|なんともな|何ともな/;
  function waNormT(v){ v = String(v || ''); Object.keys(WA_TNORM).forEach(function(k){ v = v.split(k).join(WA_TNORM[k]); }); return v; }   /* r4（S3）: 種類の表記をそろえてから比べる（やけど → 火傷） */
  function waBody(body, key, part, type, names, who){   /* 部位の文とその次の文: { deny, other（別の種類の語）, same（候補の種類の語・否定なし） } */
    var txt = waNormT(String(body || '').replace(/<[^>]+>/g, '')), ss = txt.split(/[。！？!?\n]+/), r = { deny: false, other: false, same: false }, i, j;
    var mineA = [], otherA = []; if (names) names.keys.forEach(function(k){ (names.al[k] === who ? mineA : otherA).push(k); });
    function kindOther(t){ return WA_TYPES.some(function(x){ x = WA_TNORM[x] || x; return x !== type && t.indexOf(x) >= 0; }); }
    for (i = 0; i < ss.length; i++) { if (ss[i].indexOf(key) < 0) continue;
      for (j = i; j <= i + 1 && j < ss.length; j++) { var sn = ss[j];
        if (j > i && sn.indexOf(type) < 0 && !WA_DENY.test(sn) && !kindOther(sn)) continue;   /* r4（S1）: 次の文の別の診断（「検査した。軽い捻挫だった。」）も見る */
        if (j > i && a2PartsP(sn).some(function(x){ return (x.side + x.part) !== key && x.part !== part; })) continue;   /* 次の文が別の部位の話なら見ない */
        if (j > i && otherA.some(function(k){ return sn.indexOf(k) >= 0; }) && !mineA.some(function(k){ return sn.indexOf(k) >= 0; })) continue;   /* 次の文が別の人物の話なら見ない */
        if (WA_DENY.test(sn)) { r.deny = true; continue; }
        var rel = sn.split(/[、，,]/).filter(function(cl){ var ps = a2PartsP(cl); return !ps.length || ps.some(function(x){ return x.part === part && (x.side + x.part === key || !x.side); }); }).join('、');   /* 別の部位の節（「…、右膝の打撲も痛む」）は巻き込まない */
        if (kindOther(rel)) r.other = true;
        if (rel.indexOf(type) >= 0) r.same = true; } }
    return r;
  }
  function waEv(body, hero, who, p, type){   /* r4（S2）: 独立した根拠 = 本文を候補と同じ規則（台詞・疑問文・未確定を除く／肯定形）で読んで、その人物・部位・左右・種類が成立すること */
    try { return waCands(waNormT(String(body || '').replace(/<[^>]+>/g, '')), hero).some(function(x){ return x.who === who && x.part === p.part && (!p.side || x.side === p.side) && x.type === type; }); } catch (e) { return false; }
  }
  function waPick(active, who, recVal, body, healScope, shown, hero){
    try {
      shown = shown || active || []; active = active || [];
      if (!shown.length) return null;
      if (!recVal) { if (active.some(function(c){ return c.who === who; })) waNote('rec-silent'); return null; }
      var rp = a2PartsP(recVal), kinds = a2Kinds(recVal), hasKind = kinds.length > 0 || WA_TYPES.some(function(x){ return recVal.indexOf(x) >= 0; });
      var recN = waNormT(recVal), copied = shown.filter(function(x){ return recN.indexOf(x.type) >= 0; }), N = waNames(hero || '');
      function sideOk(c, p){ return p.side ? p.side === c.side : true; }   /* 記録係が左右を言ったら候補と同じであること（候補に左右が無いのに記録係が付けた → 合わない） */
      var c = null, hit = null, i, j;
      for (i = 0; i < active.length && !c; i++) { if (active[i].who !== who) continue; for (j = 0; j < rp.length; j++) if (rp[j].part === active[i].part && sideOk(active[i], rp[j])) { c = active[i]; hit = rp[j]; break; } }
      var healBad = false; if (c && healScope) { var hp = a2PartsP(healScope); healBad = hp.some(function(x){ return x.part === c.part && (!x.side || !c.side || x.side === c.side); }); }
      if (hasKind) {
        if (!copied.length) { waNote('rec-own-kind'); return null; }                                    /* B */
        var ty = copied[0].type;
        if (c && c.type === ty) { var bd = waBody(body, c.side + c.part, c.part, ty, N, who); if (!healBad && !bd.deny && !(bd.other && !bd.same)) { waNote('rec-has-kind'); return null; } waNote(healBad ? 'heal-conflict' : bd.deny ? 'body-denied' : 'body-other-kind'); return { drop: true }; }   /* r4（S1）: 本文がその部位に別の診断だけを書いているとき、候補から写した種類は通さない（両方書かれていれば決めつけない） */
        for (j = 0; j < rp.length; j++) { var b2 = waBody(body, (rp[j].side || '') + rp[j].part, rp[j].part, ty, N, who); if (!b2.deny && waEv(body, hero || '', who, rp[j], ty)) { waNote('rec-own-evidence'); return null; } }
        waNote('copied-unbacked'); return { drop: true };                                               /* A: 候補から写した種類を、合わない人物・部位・左右に付けた */
      }
      if (!c || rp.length !== 1) { if (active.some(function(x){ return x.who === who; })) waNote(rp.length === 1 ? 'rec-other-part' : 'rec-multi'); return null; }
      if (!WA_DEV.test(recVal) || WA_NOREC.test(recVal)) { waNote('rec-not-injury'); return null; }     /* C */
      if (healBad) { waNote('heal-conflict'); return null; }
      var bc = waBody(body, c.side + c.part, c.part, c.type, N, who);
      if (bc.deny) { waNote('body-denied'); return null; }
      if (bc.other) { waNote('body-other-kind'); return null; }
      wa1.add++; waNote('ok'); return waVal(c);
    } catch (e) { return null; }
  }
  function healReq(){ healVoid(); hSeen = healCtx(); hUntil = hNow() + 30000; healWatchOn(); return { ctx: hSeen, n: cont2Turns(), ep: hEpoch, t0: hNow() }; }   /* 新しい依頼を始めるたびに、前の切符を捨てる。r4（S2）: 依頼の開始から見張りを始める（返事待ちの間の kill・切替も見る）。見張りは長くても 30 秒で終わる */
  function healReqDone(req){ if (!req || req.ep !== hEpoch) return; hUntil = Math.min(hUntil, hNow() + 2000); }   /* r5（#COWORK-3131）: 今の世代の依頼だけが、見張りの期限を縮められる（前の依頼の完了が、新しい依頼の見張りを短くしない） */   /* 返事の処理が済んだら、書き込みのぶんだけ残して終える */
  function healReqOk(req){ return !!req && healCtx() === req.ctx && cont2Turns() === req.n && hEpoch === req.ep && (hNow() - req.t0) <= 30000; }   /* r5（#COWORK-3131）: 依頼から 30 秒を超えた返事では解除を出さない（見張りが終わった後の遅い返事） */
  function healWatchOn(){ try { if (hWatch || typeof G.setInterval !== 'function') return; hWatch = G.setInterval(function(){ try { var now = hNow(), ks = Object.keys(hTickets); trTick();
        ks.forEach(function(k){ if (now - hTickets[k].t > 20000){ delete hTickets[k]; hsNote('ticket-expired'); } });   /* 期限切れの切符は捨てる */
        if (!Object.keys(hTickets).length && now > hUntil){ G.clearInterval(hWatch); hWatch = null; trDone(hTrk); return; }   /* 依頼も切符も無くなれば見張りを止める（中断・失敗・時間切れでも、時間で必ず止まる） */
        if (!healOn('a') || healCtx() !== hSeen){ healVoid(); hSeen = healCtx(); } } catch(e){} }, 200); } catch(e){} }
  /* ★K1 v3（#3175・#3177・#3178 T4）: Owner 限定の試用・既定 OFF。専用の ON 鍵 v292DfixK1On='1'・kill v292DfixK1Off='1'・
     Owner・v292DfixK1Stories の物語 ID と完全一致・WOUNDHEAL1 の解除が有効（healOn('a')）のときだけ動く。欠ければ保留しない＝今の出荷版と同じ。 */
  function k1InQa(){ try { var k = G.__chronicleDocumentStoryKey; if (typeof k !== 'string' || !k) return false; var v = ls('v292DfixK1Stories'), L = v ? String(v).split(/[\s,]+/).filter(Boolean) : []; return L.length > 0 && (L.indexOf(k) >= 0 || L.indexOf(k.replace(/^chr6_slot_/, '')) >= 0); } catch(e){ return false; } }
  function k1Owner(){ try { var f = G.__v292Dfix893, me = (f && typeof f.serverMe === 'function') ? f.serverMe() : null; return !!me && me.entitlement === 'owner' && me.status === 'active'; } catch(e){ return false; } }   /* ★#3179 U1-1: K1 だけは status が active と確かめられたときに限る（whOwner は変えない） */
  function k1On(){ try { if (ls('v292DfixK1Off') === '1' || ls('v292DfixK1On') !== '1') return false; return k1Owner() && k1InQa() && healOn('a'); } catch(e){ return false; } }
  /* ★W2（#3181・Owner 限定の試用・既定 OFF）: 記録係が種類だけを返して固定を落としたとき、WOUNDADD1 の確認済みの候補（fix:true）から「・ギプス固定」を付け足す。
     動く条件: v292DfixW2On='1' ＋ Owner（status active）＋ v292DfixW2Stories に書いた物語 ID（完全一致）＋ その回に WOUNDADD1 が有効。kill: v292DfixW2Off='1'。Partial の有無には依存しない。欠ければ今の出荷版と同じ。
     付け足すのは、人物・部位・左右・種類が候補と完全に同じで、値に固定・解除・別の固定具などが無く、入力の後ろの部分と本文に固定の否定・解除・訂正が無いときだけ。値は削らない。記録にある同じ傷の書き直しはしない。 */
  var t12 = { w1: 0, w2: 0, why: {} };   /* w1・w2＝<state> に書いた回数（記録に入った回数ではない） */
  function t12Note(k){ t12.why[k] = (t12.why[k] || 0) + 1; }
  function trOn(n){ try { if (ls('v292Dfix' + n + 'Off') === '1' || ls('v292Dfix' + n + 'On') !== '1' || !k1Owner()) return false; var k = G.__chronicleDocumentStoryKey; if (typeof k !== 'string' || !k) return false; var L = String(ls('v292Dfix' + n + 'Stories') || '').split(/[\s,]+/).filter(Boolean); return L.indexOf(k) >= 0 || L.indexOf(k.replace(/^chr6_slot_/, '')) >= 0; } catch(e){ return false; } }
  function w2On(){ return trOn('W2') && wAddOn(); }
  var FX_OFF = new RegExp('(?:' + A3_DEV + '|固定)(?:固定)?(?:は|が|も|を|こそ|で(?:は|も)?|に(?:は)?)?(?:もう|まだ|すでに|既に|結局|特に)?(?:(?:外れ|取れ|外し|取っ)(?=た|て)|(?:外さ|取ら)れ(?=た|て)|解除(?:し|され)(?=た|て)|不要|(?:する|の)?必要(?:は|が|も)?(?:な|あり)|使わ(?:な|ず)|要らな|いらな|な(?:し|い|く|かった)|ではな|じゃな|見送|やめ|誤|間違|(?:固定|装着)?(?:し|せ|され|巻か|巻い|巻かれ|はめ|嵌め|着け|つけ|付け)(?:て(?:は)?)?い?(?:な(?:い|か|く)|ず|ませ))|(?:湿布|包帯|サポーター|テーピング)(?:だけ|のみ)|何も(?:巻か|着け|つけ|付け|はめ|し)[^。、]{0,4}(?:な|ず)');   /* 固定が外れた・固定していない・別の物だけ */
  /* #3182 X2-1: 左右のある部位は、左か右がはっきり書かれているときだけ使う（空どうし・「両」は見送る） */
  function fxSide(z){ return z.side === '左' || z.side === '右' || (!z.side && /^(?:頭|額|顔|顎|首|背骨|背中|胸|腹|腰|鼻|口|唇)$/.test(z.part)); }
  function fxLimb(p){ return /足|脚|膝|脛|太もも|ふくらはぎ|踵/.test(p) ? 'L' : (/手|腕|肘|指|拳/.test(p) ? 'A' : p); }
  /* その文が、その人のその部位の話でありうるか（別の登録人物だけの文・反対側だけの文・腕と脚が違う文は除く。決められない文は「ありうる」＝見送る側に倒す） */
  function fxMine(x, who, hero, sp){ var N = waNames(hero || ''), mine = false, oth = false; N.keys.forEach(function(k){ if (x.indexOf(k) >= 0){ if (N.al[k] === who) mine = true; else oth = true; } }); if (oth && !mine) return false;
    var ps = a2PartsP(x); return !ps.length || ps.some(function(z){ return fxLimb(z.part) === fxLimb(sp.part) && !(z.side && sp.side && z.side !== sp.side && z.side !== '両'); }); }
  function fxAgain(x, who, hero, sp){ return ((A3_FIXV.test(x) || WA_OFFRE.test(x) || WA_LATER.test(x)) && fxMine(x, who, hero, sp)) || ((WA_LATER.test(x) || /外さ|取られ|解除|湿布/.test(x)) && !a2PartsP(x).length); }   /* 入力の後ろの文: 固定の話・訂正がまた出るか（部位の無い訂正は、だれの名前があっても数える） */
  function fxSee(text, who, hero, sp, re, dev){ return healSents(String(text || '').replace(/<[^>]+>/g, '').replace(/[「」『』]/g, '。')).some(function(x){ return re.test(x) && fxMine(x, who, hero, sp) && !(dev && fxOther(x, dev)); }); }   /* 台詞も見る（見送る理由にだけ使う） */
  function w2Val(who, val, cands, story, body, hero){ var no = function(k){ t12Note('w2-' + k); return null; };
    try { val = String(val || ''); var c = (cands || []).filter(function(x){ return x && x.who === who && x.fix === true; }); if (!c.length) return null;
      var ps = a2PartsP(val), nv = waNormT(val), ks = a2Kinds(nv); if (ps.length !== 1 || /[／<>"]/.test(val)) return no('multi');
      c = c.filter(function(x){ return x.part === ps[0].part && x.side === ps[0].side && nv.indexOf(x.type) >= 0 && ks.every(function(k){ return k === x.type; }); }); if (c.length !== 1 || !fxSide(ps[0])) return no('not-same'); c = c[0];
      if (A3_FIXV.test(val) || A3_REL.test(val) || WA_NOREC.test(val) || WA_FRAME.test(val) || /松葉杖|湿布/.test(val)) return no('has-state');
      var t = String(story || '').replace(/「[^」]*」|『[^』]*』/g, ''), re = /[、，,。！？!?\n]|$/g, m, cut = -1;   /* 候補が成り立つところまでの入力（最も短いもの）を探し、その後ろを見る */
      if (WA_FRAME.test(t)) return no('frame');
      while (cut < 0 && (m = re.exec(t))){ if (waCands(t.slice(0, m.index), hero).some(function(x){ return x.fix && x.who === c.who && x.part === c.part && x.side === c.side && x.type === c.type; })) cut = m.index; if (m.index >= t.length) break; if (!m[0]) re.lastIndex++; }
      if (cut < 0) return no('no-cut');
      if (healSents(t.slice(cut).replace(/^[、，,]/, '')).some(function(x){ return fxAgain(x, who, hero, c); })) return no('input-later');
      if (fxSee(body, who, hero, c, FX_OFF)) return no('body-off');
      return val + '・ギプス固定';
    } catch(e){ return no('err'); } }
  function w2Merge(old, val, comp){ var m = comp ? a2Merge(old, comp) : null; return m || a2Merge(old, val); }   /* 補った値が上限（60 字・3 つ）で入らないときは、補う前の値で今までどおり取り込む */
  /* ★W1（#3181・Owner 限定の試用・既定 OFF）: 途中の更新で、本文に「外れた／再び固定された」の根拠が無いとき、その回の確認済みの STORY 入力（healStoryOf）を根拠に使う。
     動く条件: v292DfixW1On='1' ＋ Owner（status active）＋ v292DfixW1Stories の物語 ID（完全一致）＋ WOUNDHEAL1 A＋Partial が有効（a3On）。kill: v292DfixW1Off='1'。欠ければ今の出荷版と同じ。
     記録係が同じ変化を書いていること・記録の傷が 1 つに決まること・本文に反対の様子が無いことが要る。書き換えるのは、その傷の固定の状態だけ（種類・出血などの文字は残す）。完治の処理は呼ばない。
     入力の読み方は今までの healEvidence・A3_RELN・HEAL_REFIX・WA_FRAME を使い、さらに「文の終わりが、固定が外れた／固定された で言い切っている」「ほかの登録人物が出ない」「部位の持ち主がその人」を求める。 */
  function w1On(){ return trOn('W1') && a3On(); }
  var FX_ON = new RegExp(A3_DEV + '(?:を|が|で|は|に)?(?:し|巻|はめ|はま|嵌め|つけ|着け|付け|固定|装着|包)(?!てい?た[^、。])|' + A3_DEV + 'の(?:まま|(?:左|右|両)?(?:手|腕|足|脚|指))|固定(?:され|した)まま|' + A3_DEV + 'な(?:ん(?!て|か)|の)|' + A3_DEV + '(?:は|が|も)?(?:まだ|今も|いまも)?(?:ある|残っている|残る|残ったまま)|(?:まだ|今も|いまも|依然)[^。、]{0,6}?' + A3_DEV + '(?!の?(?:跡|痕))|(?:' + A3_DEV + '|固定)[^。]{0,8}?(?:外れ|取れ|外せ|外さ|取ら|外し)(?:て|れて?)?い?(?:な(?:い|か|く)|ず|ませ)');   /* 固定が続いている・外れていない */
  var W1_REL = new RegExp('(?:' + A3_RELN.source + ')(?:た|ている|てもらった|れた|れている|した|された)$'), W1_FIX = new RegExp('(?:' + HEAL_REFIX.source + ')た?$');
  /* 人物の帰属: ほかの登録人物が出ない・名前のすぐ後ろが は／が／も／の〈部位〉・部位の前が別の持ち主（「妹の左手首」「先生は…」）でない */
  function w1Own(ss, at, who, hero, sp){ var N = waNames(hero || ''), nm = function(x){ var my = false, bad = false; N.keys.forEach(function(k){ var i = -1; while ((i = x.indexOf(k, i + 1)) >= 0){ if (N.al[k] !== who){ bad = true; continue; } my = true; var rest = x.slice(i + k.length); if (!(/^(?:は|が|も)/.test(rest) || (/^の/.test(rest) && rest.slice(1).search(A2_PART2_HEAD) === 0))) bad = true; } }); return { my: my, bad: bad }; };
    var x = ss[at], a = nm(x); if (a.bad || !a2PartsP(x).some(function(z){ return z.part === sp.part && z.side === sp.side && fxSide(z); })) return false;   /* 左右も書かれていて同じであること */
    if (!a.my){ var pv = at > 0 ? nm(ss[at - 1]) : null; if (!pv || !pv.my || pv.bad) return false; }
    var cl = x.split(/[、，,]/); for (var q = 0; q < cl.length; q++){ if (healPartIn(cl[q], sp).hit < 1){ if (!a.my && /(?:は|が|も)/.test(cl[q])) return false; continue; }
      A2_PART2.lastIndex = 0; var m = A2_PART2.exec(cl[q]), pre = cl[q].slice(0, m ? m.index : 0); A2_PART2.lastIndex = 0; if (!a.my) return pre === ''; if (/の$/.test(pre) && !N.keys.some(function(k){ return N.al[k] === who && pre.slice(-k.length - 1) === k + 'の'; })) return false; return true; }
    return false; }
  /* 入力から、その傷の固定の最後の状態を読む。dir＝根拠に使える向き（決められなければ空）／stale＝入力の中で後から変わった古い向き */
  function w1Story(story, who, hero, nv, others, segN){ var o = { dir: '', stale: '', why: 'w1-no-story' };
    try { var sp = a2PartsP(nv); if (sp.length !== 1) return o; sp = sp[0]; var t = healNarr(story), ss = healSents(t), at = { rel: -1, fix: -1 }, d; if (WA_FRAME.test(t)) { o.why = 'w1-frame'; return o; }   /* 夢・仮定・伝聞・嘘 などが入力のどこかにある → 根拠にしない */
      [['rel', 'rel', W1_REL], ['fix', 'refix', W1_FIX]].forEach(function(z){ var e = healEvidence(t, who, hero, nv, others, z[1], segN, true); if (!e.ok) return; var x = ss[e.at];
        if (!z[2].test(x) || A3_PAST.test(x) || HEAL_SOFT.test(x) || WA_DENY.test(x) || !w1Own(ss, e.at, who, hero, sp)) { o.why = 'w1-story-weak'; return; } at[z[0]] = e.at; });
      if (at.rel < 0 && at.fix < 0) return o; if (at.rel === at.fix) { o.why = 'w1-same'; return o; }
      d = at.rel > at.fix ? 'rel' : 'fix'; if (at.rel >= 0 && at.fix >= 0) o.stale = d === 'rel' ? 'fix' : 'rel';
      var dq = fxDevs(ss[at[d]]), later = ss.slice(at[d] + 1).filter(function(x){ return d === 'rel' && dq.length === 1 ? (!fxOther(x, dq[0]) && fxAgain(x.replace(/湿布/g, ''), who, hero, sp)) : fxAgain(x, who, hero, sp); });   /* 後ろにも固定の話・訂正がある: 根拠には使わない。向きが反対にはっきり変わっていれば、古い向きの更新も止める */
      if (later.length){ o.why = 'w1-later'; if (later.some(function(x){ return (d === 'rel' ? HEAL_REFIX : A3_RELN).test(x) && !HEAL_HEDGE.test(x) && !A3_REFIX_NEG.test(x) && !A3_PAST.test(x); })) o.stale = d; return o; }
      o.dir = d; o.why = ''; o.s = ss[at[d]]; return o;
    } catch(e){ return { dir: '', stale: '', why: 'w1-err' }; } }
  function w1Dev(){ var d = []; [].slice.call(arguments).forEach(function(t){ (String(t || '').match(new RegExp(A3_DEV, 'g')) || []).forEach(function(x){ if (x !== '固定具' && d.indexOf(x) < 0) d.push(x); }); }); return d.length < 2; }   /* 別の固定具の話（包帯が外れた と 記録のギプス固定）を混ぜない */
  /* #3182 X2-2: 記録係の値から、固定の状態を肯定形だけで読む。{dir, dev, txt}／null＝否定・予定・はっきりしない形が混じる。書く言葉は決まった短い形（ギプスは外れた・ギプス固定）にそろえる */
  var FXR_ADV = '(?:すでに|既に|もう|ようやく|やっと|無事に|再び|また|再度)?', FXR_REL = new RegExp('^' + FXR_ADV + '(' + A3_DEV + '|固定)(?:は|が|も|を)?' + FXR_ADV + '(?:外れた|外れている|外れ|外した|外された|取れた|取れている|取れ|解除|解除された|解除済み)$'),
      FXR_FIX = new RegExp('^' + FXR_ADV + '(?:白い)?(?:(' + A3_DEV + ')(?:で|を|に)?)?' + FXR_ADV + '再?固定(?:中|済み|された|されている|した|している)?$'), FXR_FIX2 = new RegExp('^' + FXR_ADV + '(' + A3_DEV + ')(?:を|が|に)?' + FXR_ADV + '(?:装着|装着中|装着した|装着している|巻かれた|巻かれている|巻いた|巻いている|はめた|はめている)$');
  function fxRead(nv){ var o = null, bad = false, bare = []; String(nv || '').split(/[・、，,]/).forEach(function(t){ t = t.trim(); if (!A3_FIXV.test(t)) return; var m, d; A2_KIND.lastIndex = 0; var q = -1; while ((m = A2_KIND.exec(t))) q = A2_KIND.lastIndex; A2_KIND.lastIndex = 0; if (q > 0) t = t.slice(q).replace(/^(?:で|を|は|が|の)/, ''); if (fxDevs(t)[0] === t) { bare.push(t); return; }   /* 「包帯」だけの語は、固定の変化としては読まない */
      if ((m = FXR_REL.exec(t))) d = { dir: 'rel', dev: m[1] === '固定' ? '' : m[1] }; else if ((m = FXR_FIX.exec(t)) || (m = FXR_FIX2.exec(t))) d = { dir: 'fix', dev: m[1] || '' }; else { bad = true; return; }
      if (o && (o.dir !== d.dir || (o.dev && d.dev && o.dev !== d.dev))) bad = true; if (!o || !o.dev) o = d; });
    if (!o || bad || (o.dir === 'rel' && o.dev && bare.indexOf(o.dev) >= 0)) return null; o.txt = o.dir === 'rel' ? (o.dev || '固定') + 'は外れた' : (!o.dev ? '固定中' : o.dev === 'ギプス' ? 'ギプス固定' : o.dev + 'で固定'); return o; }
  function fxDevs(t){ return (String(t || '').match(new RegExp(A3_DEV, 'g')) || []).filter(function(x, i, L){ return x !== '固定具' && L.indexOf(x) === i; }); }
  function fxDevOk(tg, s){ var D = fxDevs(s), Tg = fxDevs(tg); return D.length < 2 && (!Tg.length || D.every(function(x){ return Tg.indexOf(x) >= 0; })); }   /* 入力と値の固定具が 1 つに決まり、記録に固定具が書かれていればその中にある */
  /* #3182 X4: 固定の変化は、根拠が入力でも本文でも同じ書き方にする。その傷の固定の言葉だけを替え、出血・腫れ・痛み・別の固定具・ほかの傷は 1 字も変えない。切り離せない・上限を超える・はっきりしないときは書かない（区切り全体の置き換えには戻らない） */
  function w1Write(old, nv, v0){ try { var v = v0 || fxRead(nv), np = a2PartsP(nv), tg = a3TgtSeg(old, nv); if (!v || !tg || np.length < 1 || !np.every(function(x){ return a2PartRelP(x, np[0]) === 2; })) { t12Note('w1-value'); return null; }
      if (!healPartial(old, np[0].side + np[0].part + 'の' + a2Kinds(nv).join('・') + '・＃')) return null;   /* 記録の傷が 1 つに決まる・種類が落ちていない（今までの確かめ） */
      var segs = a3Segs(old), i = segs.indexOf(tg), od = a3Fx(tg), tk = tg.split('・'), dv = fxDevs(tg), own = function(t){ return a2Kinds(t).length > 0 || a2PartsP(t).length > 0 || a2Tier(t) > 0; };
      if (od === v.dir){ var hp = healPartial(old, nv); if (!hp) return null; var ns = a3Segs(hp)[i].split(/[・、，,]/); return tk.every(function(t){ return !(a2Tier(t) > 0 || /痛|しびれ|痺れ/.test(t) || fxDevs(t).length) || ns.some(function(z){ return z.indexOf(t) >= 0; }); }) ? hp : (t12Note('w1-keep'), null); }   /* 固定は変わらない言い直し: 今ある症状や固定具を落とすなら書かない */
      if ((v.dev && v.dir === 'rel' && dv.length && dv.indexOf(v.dev) < 0) || (!v.dev && dv.length > 1)) { t12Note('w1-device'); return null; }
      var at = -1, bad = false, out = []; tk.forEach(function(t){ var dt = fxDevs(t), st = !!a3Fx(t) || t === '固定'; if (!st || (v.dev && dt.length && dt.indexOf(v.dev) < 0)) { out.push(t); return; } if (own(t)) { bad = true; return; } if (at < 0) { at = out.length; out.push(v.txt); } });
      if (bad) { t12Note('w1-shape'); return null; } if (at < 0) out.push(v.txt); segs[i] = out.join('・'); if (a3Fx(segs[i]) !== v.dir) { t12Note('w1-shape'); return null; } var r = segs.join('／'); return (r.length <= 60 && r !== String(old)) ? r : null; } catch(e){ return null; } }
  /* #3182 X2-3: 依頼ごとの控え。待っている間に、鍵・物語・アカウント・ターン・直前の本文が変わった、または新しい依頼が始まったら、その依頼の補完は使わない（戻しても復活しない）。見るのは今までの見張り（依頼の間だけ・0.2 秒ごと）の中 */
  var hTrk = null;
  function trSig(){ try { var S = typeof G.__chronicleGetState === 'function' ? G.__chronicleGetState() : null, T = S && S.turns, t = T && T[T.length - 1], cx = healCtx(); if (!Array.isArray(T) || !/^[^|]+\|[^|]+$/.test(cx)) return '';   /* #3183 Y1-1: 物語・アカウント・ターンのどれかが読めなければ空＝補完しない */ return cx + '#' + T.length + '#' + (t ? String(t.inputType || '') + '|' + String(t.playerText || '') + '|' + (typeof t.narrative === 'string' ? t.narrative : JSON.stringify(t.narrative || '')) : ''); } catch(e){ return ''; } }
  function trNew(w1, w2){ hTrk = { w1: w1, w2: w2, sig: trSig(), t: hNow() }; trTick(); if (!hWatch) hSeen = healCtx(); hUntil = Math.max(hUntil, hNow() + 30000); healWatchOn(); return hTrk; }
  function trTick(){ var q = hTrk; if (!q) return; if (q.w1 && (!w1On() || (q.hint && ls('v292DfixW1HintOn') !== '1'))) q.w1 = false;   /* 候補を見せた依頼は、候補の鍵を外しても使わない */ if (q.w2 && !w2On()) q.w2 = false; if (!q.sig || trSig() !== q.sig || hNow() - q.t > 30000) q.w1 = q.w2 = false; if (!q.w1 && !q.w2) trDone(q); }   /* #3183 Y1-1: 直前の本文・入力・ターン数も見る。1 度でも違えば、戻っても使わない */
  function trDone(q){ if (!q) return; q.w1 = q.w2 = false; q.sig = ''; if (hTrk === q) hTrk = null; }   /* 使い終えた控え（直前の本文を含む）はすぐ捨てる */
  function trLive(q, k){ if (!q || q !== hTrk) return false; trTick(); return !!q[k]; }
  /* ★W1Hint（#3182 X1・W1 の内側・既定 OFF: v292DfixW1HintOn='1'。止める: W1 の kill か、この鍵を外す）: 記録が「固定が外れた」の傷について、その回の確認済みの STORY 入力が「再び固定された」と言い切っているときだけ、短い候補を記録係に渡す。
     候補を見せた後の記録係の返事は、独立した裏付けにはならない。だから、その依頼の返事に出た固定の言葉は、下の w1Clean で「W1 の確かめを通る経路」だけに残す。記録係が固定を返さなければ書かない。 */
  function w1Hint(story, body, hero){ var out = []; try { var st = G.__v292Dfix77Store || {}, nm = Object.keys(st); nm.forEach(function(n){ var L = a3Segs(st[n] && st[n].kizu); L.forEach(function(sg){ var p = a2PartsP(sg), k = a2Kinds(sg); if (out.length > 1 || p.length !== 1 || !fxSide(p[0]) || !k.length || a3Fx(sg) !== 'rel' || a3TgtSeg(st[n].kizu, sg) !== sg) return;
        var s = w1Story(story, n, hero, sg, nm, L.length), d = fxDevs(s.s); if (s.dir !== 'fix' || !fxDevOk(sg, s.s)) return; if (fxSee(body, n, hero, p[0], FX_OFF) || healEvidence(body, n, hero, sg, nm, 'rel', L.length).ok) return;
        out.push({ who: n, side: p[0].side, part: p[0].part, kinds: k, dev: d[0] || '', seg: sg }); }); }); } catch(e){ return []; } return out; }
  function w1Ask(H){ return '\n【今回のSTORYで明示された再固定・傷の判定専用】\n' + H.map(function(h){ return h.who + '｜' + h.side + h.part + '｜' + h.kinds.join('・') + '｜' + '再び' + (h.dev ? h.dev + 'で' : '') + '固定された'; }).join('\n') + '\n上は、プレイヤーが地の文として確定させた変化。本文と食い違わなければ、その人の 傷 に、部位・種類・今の固定の状態を「・」でつないで書く。本文が否定しているとき・はっきりしないときは書かない。ほかの人・ほかの部位・傷 以外の項目には使わない。'; }
  function w1Clean(c2, H, body, hero, cands){   /* 候補を見せた依頼の返事だけ: 候補から写した可能性のある言葉を、確かめの無い経路に流さない */
    var keys = Object.keys(G.__v292Dfix77Store || {}), nrmW = function(x){ if (/^(?:あなた|主人公|プレイヤー)$/.test(x)) return hero || x; var L = keys.filter(function(k){ return k !== x && k.split(/[ 　]+/).indexOf(x) >= 0; }); return L.length === 1 ? L[0] : x; };
    var strip = function(v){ var o = []; v.split('・').forEach(function(t){ if (!A3_FIXV.test(t)) { o.push(t); return; } var m, q = -1; A2_KIND.lastIndex = 0; while ((m = A2_KIND.exec(t))) q = A2_KIND.lastIndex; A2_KIND.lastIndex = 0; if (q > 0) o.push(t.slice(0, q)); }); return o.join('・'); };
    var recOf = function(who){ return a3Segs((G.__v292Dfix77Store[who] || {}).kizu); }, all = function(L, M){ return L.every(function(k){ return M.indexOf(k) >= 0; }); };
    var sq = a3Sents(body), sn = sq.map(function(z){ return z.s; }), copied = function(ks){ return H.some(function(h){ return ks.some(function(k){ return h.kinds.indexOf(k) >= 0; }); }); };
    /* #3183: 候補とは別の根拠＝本文の地の文が、その人のその部位（左右まで）のその種類を述べている */
    var proof = function(who, x, k){ return waEv(body, hero, who, x, k) || a3KindIn(body, who, x.side + x.part + 'の' + k) || sq.some(function(z, n){ return !z.q && !WA_DENY.test(z.s) && !WA_FRAME.test(z.s) && w1Own(sn, n, who, hero, x) && z.s.split(/[、，,]/).some(function(cl){ return a2Kinds(cl).indexOf(k) >= 0 && a2PartsP(cl).some(function(y){ return y.part === x.part && y.side === x.side; }); }); }); };
    var piece = function(who, v){ var ps = a2PartsP(v), ks = a2Kinds(v), rec = recOf(who); if (!ps.length || !ks.length) return A3_FIXV.test(v) ? strip(v) : v;
      var tg = ps.every(function(x){ return a2PartRelP(x, ps[0]) === 2; }) ? H.filter(function(h){ return h.who === who && h.part === ps[0].part && h.side === ps[0].side; })[0] : null, live = !!tg && rec.indexOf(tg.seg) >= 0;   /* 候補を見せた後に記録の傷が変わっていれば、候補の傷とは扱わない */
      var had = ps.length === 1 && rec.some(function(o){ var op = a2PartsP(o); return op.length === 1 && a2PartRelP(op[0], ps[0]) === 2 && all(ks, a2Kinds(o)) && a2Tier(v) <= a2Tier(o); });
      if (had) return (tg && tg.dev && fxDevs(v).some(function(d){ return d !== tg.dev; })) ? strip(v) : v;   /* 記録にある傷の言い直し: 今までの取り込みは何もせず、固定は W1 の確かめだけが扱う。候補と違う固定具は採らない */
      if (live && all(ks, tg.kinds)) return strip(v);   /* 同じ傷に症状が足された */
      var cd = (cands || []).filter(function(x){ return x.who === who && ps.length === 1 && x.part === ps[0].part && x.side === ps[0].side && ks.indexOf(x.type) >= 0; })[0];
      if (!cd && (tg || copied(ks)) && !ps.every(function(x){ return ks.every(function(k){ return proof(who, x, k); }); })) { t12Note('hint-copied'); return ''; }   /* 候補の種類を別の人・別の部位に写した／候補の傷の種類が変わった: 本文か今回の入力に別の根拠があるときだけ */
      return (cd && cd.fix) ? v : strip(v); };
    var ss = healSents(String(body || '').replace(/<[^>]+>/g, '').replace(/[「」『』]/g, '。')), N = waNames(hero || '');
    var near = function(x, y){ return fxLimb(x.part) === fxLimb(y.part) && !(x.side && y.side && x.side !== y.side); }, named = function(x, own){ return N.keys.some(function(k){ return (N.al[k] === who9) === own && x.indexOf(k) >= 0; }); }, who9 = '';
    /* #3183 Y1-3: 傷 以外の欄。候補で見せた種類・固定具が、別の人・別の部位の様子として入るのを止める。本人の記録にある傷・ほかの人の名前を挙げた心情・部位の無い言い方には触れない */
    var keep = function(who, v){ who9 = who; var ps = a2PartsP(v), ks = a2Kinds(v), fx = A3_FIXV.test(v), D = fxDevs(v), rec = recOf(who), oth = named(v, false), at = function(o){ var op = a2PartsP(o); return ps.some(function(x){ return op.some(function(y){ return near(x, y); }); }); };
      var own = H.some(function(h){ return h.who === who && (!ps.length || ps.some(function(x){ return near(x, h); })); });
      if (fx && !rec.some(function(o){ return a3Fx(o) === 'fix' && at(o) && all(D, fxDevs(o)); })){ var z0 = ps[0] || H[0]; if (!ss.some(function(x, n){ return A3_FIXV.test(x) && !FX_OFF.test(x) && all(D, fxDevs(x)) && fxMine(x, who, hero, z0) && (own || ((ps.length && !oth) ? ps.some(function(y){ return w1Own(ss, n, who, hero, y); }) : named(x, true))); })) return false; }
      if (copied(ks) && ps.length && !own && !oth && !rec.some(function(o){ return at(o) && all(ks, a2Kinds(o)); }) && !ps.some(function(x){ return ks.every(function(k){ return proof(who, x, k); }); })) return false;
      return true; };
    return String(c2).replace(/<state\b[^>]*\/>/g, function(tg){ var w = /\bwho\s*=\s*"([^"]{1,24})"/.exec(tg); if (!w) return tg; var who = nrmW(w[1]);
      return tg.replace(/([\s"])([^\s"=<>]+)(\s*=\s*)"([^"]*)"/g, function(all0, pre, k, eq, v){ if (k === 'who' || k === '傷解消') return all0;
        if (k !== '傷') { if (!keep(who, v)) { t12Note('hint-other'); return pre === '"' ? pre : ''; } return all0; }
        var one = a2PartsP(v), nv = (one.length > 1 && /[、，,／]/.test(v)) ? v.split(/[、，,／]/).map(function(x){ return piece(who, x.trim()); }).filter(Boolean).join('、') : piece(who, v); return nv === v ? all0 : (nv ? pre + k + eq + '"' + nv + '"' : (pre === '"' ? pre : '')); }); }); }
  /* ★BLEED1（X5・GPT #COWORK-3187 A5・Owner 限定の試用・既定 OFF）: 傷の文を書き換える・外すときに、止まったと確かめられていない「出血」を落とさない。
     動く条件: v292DfixBLEED1On='1' ＋ Owner（status active）＋ v292DfixBLEED1Stories の物語 ID（完全一致）＋ WOUNDHEAL1 A＋Partial（a3On）。kill: v292DfixBLEED1Off='1'。欠ければ今の出荷版と同じ。
     守るのは出血だけ。腫れなどほかの症状・傷の種類ごとの解除は変えない。出血を新しく足す・自分から外す処理は無い（記録係も今までの確かめも書き換えない回は、何もしない）。 */
  function blOn(){ return trOn('BLEED1') && a3On(); }
  var BL_ADV = '(?:もう|すでに|既に|ようやく|やっと|すっかり|完全に|ほどなく|無事に)?', BL_ANY = /出血|流血|血(?!液|圧|管|筋|縁|統|相|行|色)/,
      BL_OFF = new RegExp('(?:出血|流血|鼻血|血)(?:は|が|も|を)?' + BL_ADV + '(?:(?:止ま|おさま|収ま|治ま|なくな)(?:った|って(?!い?(?:な|ませ))|り(?!そう|かけ|き|に))|止め(?:た|られた)|引いた|(?:出|流れ)てい?な(?:い|かった)|な(?:い|し|かった)$)|止血(?:した|された|できた|済み|が(?:済ん(?:だ|で(?!い?な))|済み|終(?:わった|わり(?!そう|かけ)|わって(?!い?な)|了し(?:た|て(?!い?な))|えた)))');
  var BL_BACK = /(?:また|再び|ふたたび|再度)[^、。]{0,6}?(?:滲|にじ|流れ|溢|あふ|噴|垂れ|出てき|出始|出はじ|始ま|開い|ひらい)|再出血/, BL_WEAK = /^(?:か|ものの|のに|はず|と(?:思|見|ばかり)|のも|直後|途端|とたん|矢先|そばから|も(?!う)|よう|らし|みたい)/;   /* #3200 P1: 止まった後にまた出ている／止まったと言い切っていない続き */
  function blActive(t){ return /出血|流血|血が(?:出|流|滲|にじ|止まら)/.test(t) && !BL_OFF.test(t); }
  /* 出血が止まったと地の文（その回の STORY 入力・本文と、前の回まで）に書かれ、その後に血・新しい傷の話が無いか。順に読み、最後の状態で決める */
  function blStopped(who, kizu, sp, story, body){ try { var hero = cont2Hero() || '', N = waNames(hero), S0 = typeof G.__chronicleGetState === 'function' ? G.__chronicleGetState() : null, T = (S0 && Array.isArray(S0.turns)) ? S0.turns.slice(-60) : [], off = false;
      var solo = a3Segs(kizu).filter(blActive).length === 1, txt = []; T.forEach(function(t){ if (t && t.inputType === 'STORY') txt.push(String(t.playerText || '')); txt.push(t && (Array.isArray(t.narrative) ? t.narrative.join('\n') : String(t.narrative || ''))); }); txt.push(String(story || ''), String(body || ''));
      txt.forEach(function(one){ var L = a3Sents(one).map(function(z){ return { s: z.s.replace(/傷口/g, '傷'), q: z.q }; }), ss = L.map(function(z){ return z.s; }), nm = function(x){ var my = false, ot = false; N.keys.forEach(function(k){ if (x.indexOf(k) >= 0){ if (N.al[k] === who) my = true; else ot = true; } }); return { my: my, ot: ot }; };
        L.forEach(function(z, i){ var x = z.s; if (!BL_ANY.test(x) && !(off && /切|裂|刺|噛|咬|撃|傷(?:が|は|も)?(?:また|再び)?(?:開|ひら)/.test(x))) return; var a = nm(x), ps = a2PartsP(x), hit = ps.some(function(y){ return y.part === sp.part && (y.side === sp.side || !y.side || !sp.side); }); if (ps.length && !hit) return; if (a.ot && !a.my) return;
          x.split(/[、，,]/).forEach(function(cl){ var bm = BL_OFF.exec(cl), rest = bm ? cl.slice(bm.index + bm[0].length) : ''; if (bm && (BL_ANY.test(rest) || BL_BACK.test(rest))) off = false;   /* #3200 M1: 止まった直後に再出血した */
            else if (bm){ if (BL_WEAK.test(rest)) return; var pv = i > 0 ? nm(ss[i - 1]) : null, sure = ps.length ? w1Own(ss, i, who, hero, sp) : (solo && !a.ot && (a.my || (pv && pv.my && !pv.ot)));
              if (sure && !z.q && !WA_FRAME.test(cl) && !HEAL_SOFT.test(cl) && !HEAL_HEDGE.test(cl) && !WA_DENY.test(cl.replace(BL_OFF, ''))) off = true; }
            else if (BL_ANY.test(cl) || BL_BACK.test(cl) || (off && (hit || !ps.length) && /切|裂|刺|噛|咬|撃|傷(?:が|は|も)?(?:また|再び)?(?:開|ひら)/.test(cl))) off = false; }); }); });
      return off; } catch(e){ return false; } }
  /* 書こうとしている傷の欄 nw に、記録 old の出血が落ちていれば戻す。null＝戻せない（60 字を超える・相手の区切りが決まらない）ので書かない */
  function blKeep(who, old, nw, story, body){ try { if (nw == null || !blOn()) return nw; var os = a3Segs(old), ns = a3Segs(nw), ch = false;
      for (var i = 0; i < os.length; i++){ if (!blActive(os[i]) || ns.indexOf(os[i]) >= 0) continue; var op = a2PartsP(os[i]); if (!op.length) return null;
        var at = []; ns.forEach(function(n, k){ if (os.indexOf(n) < 0 && a2PartsP(n).some(function(y){ return a2PartRelP(y, op[0]) === 2; })) at.push(k); }); if (at.length !== 1) return null;
        if (/出血|流血|止血|血が/.test(ns[at[0]]) || blStopped(who, old, op[0], story, body)) continue;
        var tk = os[i].split(/[・、，,]/).filter(function(t){ return blActive(t) && !a2PartsP(t).length && !a2Kinds(t).length; })[0] || '出血'; ns[at[0]] += '・' + tk.trim(); ch = true; }
      if (!ch) return nw; hsNote('bleed-kept'); var r = ns.join('／'); return (r.length <= 60 && r !== a3Segs(old).join('／')) ? r : null; } catch(e){ return nw; } }
  /* 完治の宣言が傷の種類を名指ししている（「左膝の打撲は治った」）とき、同じ区切りの出血が止まったと確かめられなければ解除を見送る。「左膝の傷は治った」「左膝は治った」は今までどおり */
  function blHeal(who, kizu, scope, ev, story, body){ try { if (!blOn() || !ev || !ev.k || HEAL_WOUNDW.test(ev.k)) return false; var tg = a3TgtSeg(kizu, scope); return !!tg && blActive(tg) && !blStopped(who, kizu, a2PartsP(scope)[0], story, body); } catch(e){ return false; } }
  /* ★W3FIX（GPT #COWORK-3187 A1）: 固定具の種類を区別する。dev＝記録にある固定具（ギプス など）。その文が別の固定具（包帯 など）だけの話なら、dev の外れた・再固定の根拠にも反証にもしない */
  function fxOther(x, dev){ var D = fxDevs(x); return !!dev && D.length > 0 && D.indexOf(dev) < 0; }
  function fxMask(text, dev){ return dev ? String(text || '').replace(/[^。！？!?\n「」『』]+/g, function(x){ return fxOther(x, dev) ? x.replace(/固定|装着|巻|はめ|着け|付け|つけ|外れ|外し|外さ|取れ|取ら|取っ|解除/g, '〓') : x; }) : text; }
  /* 本文を、台詞も含めて出てくる順に並べる（d＝台詞） */
  function fxUnits(body){ var out = []; String(body || '').replace(/<[^>]+>/g, '').replace(/「([^」]*)」|『([^』]*)』|([^「『]+)/g, function(_, d1, d2, n){ var d = d1 != null || d2 != null; String(d ? (d1 != null ? d1 : d2) : n).replace(/([^。！？!?\n]+)([。！？!?\n]*)/g, function(_m, z, t){ z = z.trim(); if (z) out.push({ s: z, d: d, q: /[？?]/.test(t) }); return ''; }); return ''; }); return out; }
  /* その文が、その人のその部位の話でありうるか（別の登録人物だけの文・反対側・別の部位は除く。「左手首」に対する「左手」「左腕」は同じ場所とみる。部位の無い文は「ありうる」） */
  function fxHere(x, who, hero, sp){ var N = waNames(hero || ''), my = false, ot = false; N.keys.forEach(function(k){ if (x.indexOf(k) >= 0){ if (N.al[k] === who) my = true; else ot = true; } }); if (ot && !my) return false;
    var ps = a2PartsP(x), W = fxLimb(sp.part) === 'A' ? ['手', '腕'] : ['足', '脚']; return !ps.length || ps.some(function(z){ return (z.part === sp.part || (fxLimb(sp.part) === fxLimb(z.part) && W.indexOf(z.part) >= 0)) && !(z.side && sp.side && z.side !== sp.side && z.side !== '両'); }); }
  /* 外れた文（at 番目）より後ろに、同じ固定具か、何かはっきりしない物で固定し直した・外れていない様子があるか */
  var FX_STILL = new RegExp('(?:' + A3_DEV + '|固定)[^。]{0,8}?(?:外れ|取れ|外せ|外さ|取ら|外し)(?:て|れて?)?い?(?:な(?:い|か|く)|ず|ませ)'), FX_AGAIN = /(?:再び|また|再度|もう一度|改めて|新しく)[^。]{0,10}(?:固定|装着|巻|はめ|着け|付け|つけ)/;
  /* #3200 P1（M4）: 外れた文の後半（同じ文の中）に、固定し直した・まだ付いている・外れたと言い切っていない続きがあるか。別の固定具だけの話は数えない */
  var FX_TAIL = /(?:再び|また|再度|もう一度|改めて|すぐ)[^。]{0,10}?(?:固定|装着|巻(?:き|い|か)|はめ)|(?:巻き|つけ|付け|着け|はめ|固定し)直|まだ[^。]{0,6}?(?:付い|ついて|着い|巻かれ|巻い|はま|残っ)|^(?:はず|と思ったら|かと思|かに見え|のも束の間)/;
  function fxTail(x, dev){ var m = A3_RELN.exec(String(x || '')); if (!m) return false; var t = x.slice(m.index + m[0].length).replace(/^(?:れ)?(?:ている|ていた|てもらった|た|て)/, ''); return !!t && !fxOther(t, dev) && (FX_TAIL.test(t) || HEAL_REFIX.test(t) || FX_ON.test(t)); }
  /* 入力の中で、外れた話より後（同じ文の後半を含む）に、同じ固定具か何か分からない物で固定し直しているか。外れた話が無く、固定し直した話だけがあるときも真 */
  function fxLaterOn(U, who, hero, sp, dev){ var on = -1, rel = fxLastRel(U, who, hero, sp, dev, false); U.forEach(function(u, i){ var x = u.s; if (!u.d && !u.q && fxHere(x, who, hero, sp) && !fxOther(x, dev) && (HEAL_REFIX.test(x) || FX_AGAIN.test(x) || /(?:巻き|つけ|付け|着け|はめ|固定し)直/.test(x)) && !A3_REFIX_NEG.test(x) && !HEAL_SOFT.test(x) && !WA_FRAME.test(x)) on = i; }); return (on >= 0 && on > rel) || (rel >= 0 && fxTail(U[rel].s, dev)); }
  function fxAfter(U, at, who, hero, sp, dev){ return U.slice(at + 1).some(function(u){ var x = u.s; return !fxOther(x, dev) && (FX_ON.test(x) || HEAL_REFIX.test(x) || FX_AGAIN.test(x) || FX_TAIL.test(x)) && (HEAL_REFIX.test(x) || FX_STILL.test(x) || !FX_OFF.test(x)) && fxHere(x, who, hero, sp); }); }
  function fxLastRel(U, who, hero, sp, dev, strict){ var ss = U.map(function(u){ return u.d ? '' : u.s; }); for (var i = U.length - 1; i >= 0; i--){ var u = U[i], x = u.s; if (u.d || !A3_RELN.test(x) || fxOther(x, dev) || !fxHere(x, who, hero, sp)) continue; if (!strict) return i;
      if (!u.q && fxDevs(x).length === 1 && W1_REL.test(x) && !A3_PAST.test(x) && !WA_FRAME.test(x) && !HEAL_SOFT.test(x) && !HEAL_HEDGE.test(x) && !A3_REFIX_NEG.test(x) && !WA_DENY.test(x) && w1Own(ss, i, who, hero, sp)) return i; } return -1; }
  /* 記録係が固定に触れなかった回の限定的な例外: 入力と本文の地の文の両方が、その人のその部位の「同じ固定具が外れた」を言い切り、記録係が同じ傷を矛盾なく返しているときだけ、固定具の状態だけを替える */
  function w3Rel(body, who, hero, nv, tg, story, others, segN){ try { var np = a2PartsP(nv), kt = a2Kinds(tg), kn = a2Kinds(nv); if (np.length !== 1 || !fxSide(np[0]) || !kt.length || kt.length !== kn.length || !kt.every(function(k){ return kn.indexOf(k) >= 0; }) || /固定/.test(nv)) return null;
      var s = w1Story(story, who, hero, nv, others, segN), D = fxDevs(s.s); if (s.dir !== 'rel' || D.length !== 1 || fxDevs(tg).indexOf(D[0]) < 0 || nv.indexOf(D[0]) >= 0) { t12Note('w3-story'); return null; }
      var U = fxUnits(body), at = fxLastRel(U, who, hero, np[0], D[0], true); if (at < 0) { t12Note('w3-body'); return null; } if (fxAfter(U, at, who, hero, np[0], D[0])) { t12Note('w3-after'); return null; }
      t12Note('w3-rel'); return { ok: true, why: '', w1: 'rel', fx: { dir: 'rel', dev: D[0], txt: D[0] + 'は外れた' } }; } catch(e){ return null; } }
  function healTicket(who, scope, kizuOk, req, k0){ hTickets[who] = { scope: scope, kz: [].concat(kizuOk).map(String), ctx: req ? req.ctx : healCtx(), n: req ? req.n : cont2Turns(), ep: hEpoch, t: hNow(), k0: (k0 != null && k1On()) ? String(k0) : null }; if (!hWatch){ hSeen = healCtx(); healWatchOn(); } }
  function healClaim(who, scope, curKizu, pid){ var no = function(r){ hsNote('claim-' + r); return { action: 'NOOP', reason: r }; }, tk = hTickets[who];
    if (tk && tk.hold && tk.hold !== pid){ delete hTickets[who]; return no('HELD_ELSEWHERE'); }   /* ★K1 v2: 別の解析で保留した切符は、この解析では確定も解除もしない */
    try { if (pid && tk && tk.k0 != null && !tk.hold && k1On() && healOn('a') && tk.scope === String(scope || '') && tk.ep === hEpoch && tk.ctx === healCtx() && String(curKizu || '') === tk.k0 && tk.kz.indexOf(String(curKizu || '')) < 0 && hNow() - tk.t <= 20000){ var nn0 = cont2Turns(); if (nn0 === tk.n || (tk.n != null && nn0 === tk.n + 1)){ tk.hold = pid; hsNote('claim-HOLD'); return { action: 'HOLD', reason: 'HOLD_WRITE_PENDING' }; } } } catch(_k1){}   /* ★K1: 照合の保留（解除の権限は消費しない・1 度だけ） */
    delete hTickets[who];
    if (!healOn('a')){ healVoid(); return no('OFF'); } if (!tk || tk.scope !== String(scope || '')) return no('NO_TICKET'); if (tk.ep !== hEpoch) return no('VOIDED'); if (tk.ctx !== healCtx()) return no('CONTEXT_CHANGED');
    var nn = cont2Turns(); if (!(nn === tk.n || (tk.n != null && nn === tk.n + 1))) return no('TURN_CHANGED'); if (hNow() - tk.t > 20000) return no('EXPIRED');
    if (tk.kz.indexOf(String(curKizu || '')) < 0) return no('RECORD_CHANGED'); return healDecide(curKizu, scope); }
  function healFinish(who, curKizu, pid){ var no = function(r){ hsNote('finish-' + r); return { action: 'NOOP', reason: r }; }, tk = hTickets[who];   /* ★K1 v2: その解析で保留した切符だけを確定する */
    if (!tk || !tk.hold || !pid || tk.hold !== pid) return no('NO_HOLD'); delete hTickets[who];
    if (!k1On() || !healOn('a')){ healVoid(); return no('OFF'); } if (tk.ep !== hEpoch) return no('VOIDED'); if (tk.ctx !== healCtx()) return no('CONTEXT_CHANGED');
    var nn = cont2Turns(); if (!(nn === tk.n || (tk.n != null && nn === tk.n + 1))) return no('TURN_CHANGED'); if (hNow() - tk.t > 20000) return no('EXPIRED');
    if (tk.kz.indexOf(String(curKizu || '')) < 0) return no('RECORD_CHANGED'); hsNote('finish-OK'); return healDecide(curKizu, tk.scope); }
  function healHeld(){ var o = []; Object.keys(hTickets).forEach(function(k){ if (hTickets[k] && hTickets[k].hold) o.push(k); }); return o; }   /* 試験の確かめ用（確定には使わない） */
  /* r3（M3・R2）: 同じ人（名前をそろえた後）について、記録係の返事ぜんたいから 傷解消 と 傷 を集めて 1 度だけ決める。
     解除は必ず切符と fix77X を通す。同じ回に別の部位の新しい傷があるときは、今までの取り込みが書く値（前の傷＋新しい傷）を「書き込みの時点であるはずの値」として切符に書く
     ＝新しい傷は今までどおり取り込まれ、その後で治った傷だけが外れる。切符が合わなければ解除は行われず、新しい傷だけが残る。 */
  function healPlan(tagsRaw, who, body, hero, norm, req){
    try { var heals = [], wounds = []; (tagsRaw || []).forEach(function(tg){ var w0 = /\bwho\s*=\s*"([^"]{1,24})"/.exec(tg); if (!w0 || norm(w0[1]) !== who) return; var h = /傷解消\s*=\s*"([^"]{1,16})"/.exec(tg); if (h) heals.push(h[1].replace(/[<>"]/g, '')); var k = /(?:^|[\s"])傷\s*=\s*"([^"]{2,40})"/.exec(tg); if (k && !/^(?:不明|なし|無し|特になし|無傷|けがなし|—|-)$/.test(k[1].trim()) && WRE_A2.test(k[1])) wounds.push(k[1].replace(/[<>"／]/g, '')); });
      if (!heals.length) return { mode: 'none' }; hs1.ask++; var no = function(r){ hsNote(r); return { mode: 'none' }; };
      if (heals.length > 1) return no('multi-heal'); var st = G.__v292Dfix77Store && G.__v292Dfix77Store[who]; if (!st || !st.kizu) return no('no-record');
      if (!healReqOk(req)) return no('request-changed');
      var hsrc = 'body', scope = heals[0], oth0 = Object.keys(G.__v292Dfix77Store || {}), ev = healFact(body, who, hero, scope, oth0, st.kizu, false);
      if (!ev.ok){ if (ev.why !== 'no-evidence') return no('ev-' + ev.why);   /* r6: 根拠不足だけを STORY 入力で補う。反証・種類の不一致・別人物・左右の競合は覆さない */
        var sin = (req && typeof req.story === 'string') ? req.story : ''; if (!sin) return no('ev-no-evidence');
        var ev2 = healFact(sin, who, hero, scope, oth0, st.kizu, true); if (!ev2.ok) return no(ev2.why === 'no-evidence' ? 'ev-no-evidence' : 'story-' + ev2.why);
        var cx = healCounter(body, who, hero, scope, oth0); if (cx) return no('story-body-' + cx);
        hsrc = 'story'; ev = ev2; }
      if (blHeal(who, st.kizu, scope, ev, (req && req.story) || '', body)) return no('bleed-keep');   /* ★BLEED1 */
      var d = healDecide(st.kizu, scope); if (d.action === 'NOOP') return no(d.reason); var okK = String(st.kizu);
      if (wounds.length > 1) return no('multi-wound');
      if (wounds.length === 1){ var V = wounds[0], vp = a2PartsP(V), sp = a2PartsP(scope)[0];
        if (a3On()){ var p9 = a3P9(st.kizu, V, sp); if (p9 === 'heal'){ a3s.p9heal++; a3Note('p9-heal'); healTicket(who, scope, okK, req); hsNote('src-' + hsrc); return { mode: 'heal', scope: scope, skipK: 1 }; } if (p9 === 'keep'){ a3s.p9keep++; return no('p9-partial'); } }   /* ★A3170 P9 */
        if (!vp.length || vp.some(function(x){ return a2PartRelP(x, sp) !== 0; })) return no('same-part-new-wound');   /* 同じ部位の新しい負傷 → 解除は見送り、今までの取り込みに任せる */
        var mg = req.w2 ? w2Merge(st.kizu, V, req.w2(who, V)) : a2Merge(st.kizu, V); if (mg){ var bv = blKeep(who, st.kizu, mg.v, (req && req.story) || '', body); mg = bv === null ? null : { v: bv, how: mg.how }; }   /* ★BLEED1: 実際に書く値と同じ値を期待する */ if (mg){ var d2 = healDecide(mg.v, scope); if (d2.action === 'NOOP') return no('combo-' + d2.reason); okK = mg.v; }
        else { var same = 0, amb = 0; if (vp.length === 1) String(st.kizu).split('／').forEach(function(sg){ a2PartsP(sg).forEach(function(z){ var r0 = a2PartRelP(z, vp[0]); if (r0 === 2) same++; else if (r0 === 1 || r0 === 4) amb++; }); });
          if (!(same === 1 && !amb)) return no('new-wound-not-added'); hsNote('restated'); } }   /* r4（S3）: 今までの取り込みが何も書かないとき。記録にある同じ部位の傷の言い直し（右膝の打撲 → 右膝の打撲・腫れ）なら解除だけ行う。新しい部位の傷が上限（3 つ・60 字）などで足せなかったのなら、解除を見送る（空きを作って新しい傷を落とさない） */
      healTicket(who, scope, okK, req, okK !== String(st.kizu) ? String(st.kizu) : null); hsNote('src-' + hsrc); return { mode: 'heal', scope: scope };   /* ★K1: 新しい傷を足した後の値を期待する切符には、依頼の時点の値も控える */
    } catch(e){ return { mode: 'none' }; } }
  /* 記録の傷（LEAN1 の「／」区切り・最大 3）から、scope の傷だけを外す。一意に決まらなければ何もしない。純関数 */
  function healDecide(oldKizu, scopeText){
    try { var segs = String(oldKizu || '').split('／').map(function(x){ return x.trim(); }).filter(Boolean); if (!segs.length) return { action: 'NOOP', reason: 'NO_TARGET' }; if (segs.length > 3) return { action: 'NOOP', reason: 'STRUCTURE' };
      var sp = a2PartsP(scopeText); if (sp.length !== 1) return { action: 'NOOP', reason: 'SCOPE_UNRECOGNIZED' }; sp = sp[0]; var hit = -1, n = 0;
      for (var i = 0; i < segs.length; i++){ var ps = a2PartsP(segs[i]); if (!ps.length) return { action: 'NOOP', reason: 'UNKNOWN_PART' };   /* 部位の読めない傷がある → 構造が曖昧なので見送る */
        var rs = ps.map(function(x){ return a2PartRelP(x, sp); });
        if (rs.indexOf(1) >= 0) return { action: 'NOOP', reason: 'SIDE_UNKNOWN' };   /* 左右が片方だけ不明 */
        if (rs.indexOf(2) >= 0){ if (ps.length !== 1) return { action: 'NOOP', reason: 'MULTI_PART' }; if (a2Kinds(segs[i]).length > 1) return { action: 'NOOP', reason: 'MULTI_KIND' };   /* 同じ部位に独立した損傷が複数 → 片方の回復で全体を消さない */
          hit = i; n++; } }   /* 4（腕と手首のような包含）は対象にしない＝その傷は残す */
      if (n === 0) return { action: 'NOOP', reason: 'NO_TARGET' }; if (n > 1) return { action: 'NOOP', reason: 'AMBIGUOUS_TARGET' };
      var rest = segs.filter(function(_, k){ return k !== hit; });   /* 残す傷の文字はそのまま */
      return rest.length ? { action: 'REPLACE', value: rest.join('／'), reason: 'ONE_HEALED' } : { action: 'CLEAR', reason: 'FULL_RECOVERY' };
    } catch(e){ return { action: 'NOOP', reason: 'ERR' }; } }
  /* 途中の変化: 同じ部位の傷がちょうど 1 つで、新しい文が前からの損傷の種類を残しているときだけ、その区切りを置き換える。null＝何もしない */
  function healPartial(oldKizu, nw){
    try { var segs = String(oldKizu || '').split('／').map(function(x){ return x.trim(); }).filter(Boolean), np = a2PartsP(nw); if (!segs.length || segs.length > 3 || !np.length) return null;
      if (!np.every(function(x){ return a2PartRelP(x, np[0]) === 2; })) return null; var hit = -1, n = 0;
      for (var i = 0; i < segs.length; i++){ var ps = a2PartsP(segs[i]); if (!ps.length) return null; var rs = ps.map(function(x){ return a2PartRelP(x, np[0]); }); if (rs.indexOf(1) >= 0) return null; if (rs.indexOf(2) >= 0){ if (ps.length !== 1) return null; hit = i; n++; } }
      if (n !== 1 || segs[hit] === nw) return null; var ok = a2Kinds(segs[hit]), nk = a2Kinds(nw); if (!ok.length || !ok.every(function(k){ return nk.indexOf(k) >= 0; })) return null;   /* 治ったと確かめていない損傷を消さない */
      segs[hit] = nw; var r = segs.join('／'); return r.length <= 60 ? r : null;
    } catch(e){ return null; } }
  /* fix333 から呼ぶ（b）: STORY の入力が、その人の記録にある傷を全部「治った」と事実として述べているか */
  function healDeclared(text, who, kizu, others){
    try { if (!healOn('b')) return false; var segs = String(kizu || '').split('／').map(function(x){ return x.trim(); }).filter(Boolean); if (!segs.length || segs.length > 3) return false;
      for (var i = 0; i < segs.length; i++){ var ps = a2PartsP(segs[i]); if (ps.length !== 1) return false; if (!healFact(text, who, '', ps[0].side + ps[0].part, others, kizu, true).ok) return false; }
      hsNote('declared'); return true; } catch(e){ return false; } }
  /* ★A2REC1 r4（GPT #FUN1-21 Q4）: A2 の物語で読み取りの返事が不完全（呼び出しの失敗・返事が無い／短い・途中で切れた・state も話者の答えも無い）とき、
     答えの無い「行全体が台詞だけの「」」のうち、前後の文に「名前（または あなた）＋話す動詞」が無いものを <say who="???"> で包む。
     ＝後段の推定（fix464 など）が、根拠の弱いまま登録人物の台詞として確定しないようにする。前後に話す人が書かれている台詞は包まない（後段がそのまま付ける）。 */
  var A2_SPEAK = '(?:言|叫|呟|囁|答え|尋ね|告げ|声|悲鳴|口を開|怒鳴|喚|呼)';
  function a2Names(){ var n = []; try { Object.keys(G.__v292Dfix77Store || {}).forEach(function(k){ n.push(k); }); var h = cont2Hero(); if (h) n.push(h);
      var S = typeof G.__chronicleGetState === 'function' ? G.__chronicleGetState() : null; ((S && S.cast && S.cast.npcs) || []).forEach(function(x){ if (x && x.name) n.push(String(x.name)); }); } catch(_){}
    var out = []; n.forEach(function(x){ x = String(x); if (out.indexOf(x) < 0) out.push(x); x.split(/[ 　]+/).forEach(function(pp){ if (pp.length >= 2 && out.indexOf(pp) < 0) out.push(pp); }); }); out.push('あなた'); return out; }
  /* 台詞のすぐ後ろの文（次の行の最初の文）か、すぐ前の文（前の行の最後の文）に「名前が／は／の口・喉・声 … 話す動詞」がある＝話した人が書かれている */
  function a2Clear(cW, s, e, nm){
    var ls9 = cW.lastIndexOf('\n', s - 1) + 1, le9 = cW.indexOf('\n', e); if (le9 < 0) le9 = cW.length;
    var prevL = ls9 > 0 ? cW.slice(cW.lastIndexOf('\n', ls9 - 2) + 1, ls9 - 1) : '', nextE = cW.indexOf('\n', le9 + 1), nextL = cW.slice(le9 + 1, nextE < 0 ? cW.length : nextE);
    prevL = prevL.replace(/<[^>]+>/g, ''); nextL = nextL.replace(/<[^>]+>/g, '');
    var nextS = (nextL.match(/^[^。！？]*[。！？]?/) || [''])[0], prevS = (prevL.replace(/[。！？]\s*$/, '').match(/[^。！？]*$/) || [''])[0];
    for (var i = 0; i < nm.length; i++) { var esc = nm[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      var re = new RegExp(esc + '(?:が|は|の(?:口|喉|声))[^。「」]{0,16}' + A2_SPEAK);
      if (re.test(nextS) || re.test(prevS)) return true; }
    return false;
  }
  function a2Unsure(cW, bq, done){   /* done[i]=true は包み済み・答えのある台詞 */
    var nm = a2Names(), n = 0;
    for (var i = bq.length - 1; i >= 0; i--) { if (done && done[i]) continue;
      var ls9 = cW.lastIndexOf('\n', bq[i].s - 1) + 1, le9 = cW.indexOf('\n', bq[i].e); if (le9 < 0) le9 = cW.length;
      if (cW.slice(ls9, bq[i].s).trim() || cW.slice(bq[i].e, le9).trim()) continue;   /* 行全体が台詞のものだけ */
      if (a2Clear(cW, bq[i].s, bq[i].e, nm)) continue;
      cW = cW.slice(0, bq[i].s) + '<say who="???">' + bq[i].q + '</say>' + cW.slice(bq[i].e); n++; }
    return { c: cW, n: n };
  }
  var WOUND_SYS = '\n・本文の中で、その人がけがをした・けがを負っていることがはっきり書かれているときだけ、同じ行に 傷="部位と状態" を足す（例: 傷="右足首の打撲・腫れ"）。書かれていなければ 傷 は書かない。治った・無傷 は書かない。からだ に 血・切り傷・腫れ・折れ を書いた人には、必ず 傷 も書く。';
  /* ---- ★CLEAN1（2026-11-28・既定 ON・kill v292DfixCLEAN1Off='1'）: 本文に混ざった表示用の記号だけを外す（実機 slim1・Q1: <ruby>…<rt>…</rt></ruby>、<br>、漢字(よみ)、「(以下本文続き)」）。<say>・<react>・<state> には触れない。 */
  var cl1 = { seen: 0, fixed: 0 };
  /* ★DUP1（2026-11-28・実機 Q2 C T7: 本文に「……痛えな」「それで終わりか」と書いたうえで、末尾の記録の並びに同じ台詞の <say> を重ねて出し、画面で台詞が二重になった）:
     記録の並び（最初の <react>／<state> より後ろ）にある <say> が、本文の印の無い「」と同じ台詞なら、その印を本文の「」へ移す（末尾のほうは消す）。本文で既に印の付いた同じ台詞があるなら、末尾のほうだけ消す。
     同じかどうかは、かぎ括弧・句読点・…・空白を除いて完全に一致するときだけ。既定 ON（CLEAN1 と同じ所で動く）。kill: v292DfixDUP1Off='1' */
  function dupFix(c){
    try {
      var m0 = /<(?:react|state)\b/.exec(c); if (!m0 || m0.index < 40) return c;
      var head = c.slice(0, m0.index), tail = c.slice(m0.index);
      var norm = function(t){ return String(t).replace(/[「」『』。、，,．.…‥！？!?\s　・―—─ー〜~-]/g, ''); };
      var bq = bareQuotes(head), used = {}, changed = false;
      tail = tail.replace(/<say\b[^>]*\bwho\s*=\s*"([^"<>]{1,24})"[^>]*>([^<]{1,200})<\/say>[ \t]*\n?/g, function(all, who, txt, off, whole){
        if (off > 0 && /[="']/.test(whole.charAt(off - 1))) return all;   /* 属性の値の中に入れ子になった印は触らない */
        var n = norm(txt); if (n.length < 2 || /^[?？]+$|不明/.test(who)) return all;
        for (var i = 0; i < bq.length; i++) if (!used[i] && norm(bq[i].q) === n) { used[i] = who; changed = true; return ''; }
        var re = /<say\b[^>]*>([^<]{1,200})<\/say>/g, mm; while ((mm = re.exec(head))) if (norm(mm[1]) === n) { changed = true; return ''; }
        return all;
      });
      if (!changed) return c;
      for (var k = bq.length - 1; k >= 0; k--) if (used[k]) head = head.slice(0, bq[k].s) + '<say who="' + used[k] + '">' + bq[k].q + '</say>' + head.slice(bq[k].e);
      return head + tail;
    } catch (e) { return c; }
  }
  function cleanText(c){
    var t = c;
    t = t.replace(/<rp>[\s\S]*?<\/rp>/g, '').replace(/<rt>[\s\S]*?<\/rt>/g, '').replace(/<\/?(?:ruby|rb)>/g, '');
    t = t.replace(/<br\s*\/?>/g, '\n');
    t = t.replace(/([一-龠々]{1,6})[（(][ぁ-ん]{2,10}[）)]/g, '$1');
    t = t.replace(/^[ \t　]*[（(]\s*(?:以下、?)?本文(?:の)?(?:続き|つづき)[^）)\n]{0,12}[）)][ \t　]*$/gm, '');
    return t;
  }
  /* ★RECPRES1（試作・GPT #FUN1-91 R2 F1・kill v292DfixRECPRES1Off='1'）: 記録係に渡す「この場面にいる人の名前」から、確定した不在の人を外す。
     不在＝状態の行が「別の場所にいる」で始まる／行に「この場にはいない」がある／名前に「（現在の場面にはいない）」が付いている／PLACE1 の absentNames() が返す。
     ただし、この回の本文（印の名前を含む）にその人の名前（フルネームか 2 字以上の姓・名）が出ていれば外さない（再登場・遠くにいる人の描写）。主人公は外さない。所在不明（印の無い人）は外さない。
     名前の表（whoに使う名前）は変えない。不在の人がいなければ、送る文は従来と 1 バイトも変わらない。
     ガード（既定 OFF・鍵 v292DfixRECPRES1GuardOn='1'・GPT #FUN1-92: 正当な再登場・遠くの描写の更新を落としうるため）: 外した人について記録係が書いてきた行（からだ・こころ・傷 など）は取り込まない（本文に名前が出ていない不在の人の更新＝誤り）。 */
  var rp1 = { seen: 0, abs: 0, kept: 0, drop: 0, last: null };
  function recpresOn(){ return ls('v292DfixRECPRES1Off') !== '1'; }
  function recPresent(prev, bodyTxt, sayWho){
    var re = /^・([^｜\n]{1,24})｜([^\n\r\u2028\u2029]*)/gm, items = [], ab = [], out = [], gone = {}, m;
    while ((m = re.exec(prev))) items.push({ nm: m[1], rest: m[2] });
    var base = items.map(function(x){ return '・' + x.nm; });
    if (!recpresOn()) return { list: base, gone: gone };
    try {
      rp1.seen++;
      try { var P = G.__v292DfixPLACE1, S0 = typeof G.__chronicleGetState === 'function' ? G.__chronicleGetState('recpres1') : null; if (P && typeof P.absentNames === 'function' && S0) ab = P.absentNames(S0, null) || []; } catch(_a){ ab = []; }
      var hero = cont2Hero(), body = String(bodyTxt || ''), n0 = 0;
      var named = function(nm){ if ((sayWho && sayWho[nm]) || body.indexOf(nm) >= 0) return true; return nm.split(/[ 　]+/).some(function(pp){ return pp.length >= 2 && pp !== nm && body.indexOf(pp) >= 0; }); };
      items.forEach(function(x){ var mk = /（現在の場面にはいない）/.test(x.nm), nm = x.nm.replace(/（現在の場面にはいない）/g, '').trim();
        var why = mk ? 'cp1' : (/^別の場所にいる/.test(x.rest) ? 'npresC' : (/この場にはいない/.test(x.rest) ? 'npresB' : (ab.indexOf(nm) >= 0 ? 'place1' : '')));
        if (!why || !nm || nm === hero) { out.push('・' + x.nm); return; }
        if (named(nm)) { rp1.kept++; out.push('・' + x.nm); return; }   /* この回の本文に出ている＝外さない */
        gone[nm] = why; n0++; });
      rp1.abs += n0; rp1.last = { abs: n0, why: Object.keys(gone).map(function(k){ return gone[k]; }) };
      return { list: n0 ? out : base, gone: gone };
    } catch(e){ return { list: base, gone: {} }; }
  }
  // READALOUD / 3239 B: proof travels with this response only; never in JSON or persistence.
  var aloudProof=new WeakMap();
  function aloudContext(){
    try{
      if(G.localStorage.getItem('v292DfixREADALOUDOff')==='1')return null;
      var S=G.__chronicleGetState('readaloud'), key=recFailKey();
      return S && S.turns && Number.isSafeInteger(S.reqId) && S.reqId>0 && key && key.split('|')[0] ? {state:S,story:key,turn:S.turns.length,id:S.reqId} : null;
    }catch(_e){return null;}
  }
  function aloudSame(a){
    var b=aloudContext();
    return !!(a && b && a.state===b.state && a.story===b.story && a.id===b.id && a.turn===b.turn);
  }
  // One label per recorder ordinal. A duplicate, incomplete or contradictory label is not positive evidence.
  function quoteRoles(answer,n,strict){
    const roles=new Map()
    let complete=true
    for(const tag of answer.match(/<q\b[^<>]*(?:>|(?=<)|$)/g)||[]){
      const k=+(/\bn\s*=\s*"(\d{1,2})"/.exec(tag)?.[1]||0)
      const who=/\bwho\s*=\s*"([^"<>]{1,24})"/.exec(tag)?.[1]?.trim()
      if(!strict){if(k&&who)roles.set(k,who);continue}
      if(!k||k>n){complete=false;continue}
      if(!who||roles.has(k)||!/^<q\s+n="[1-9]\d?"\s+who="[^"<>]{1,24}"\s*\/>$/.test(tag)){
        complete=false;roles.set(k,null)
      }else roles.set(k,who)
    }
    return {roles,complete:complete&&roles.size===n}
  }
  // Evidence belongs to the accepted answer, never to the answer that was discarded.
  G.__chrAloudTake=function(obj,link,quiet){
    const p=aloudProof.get(obj)
    aloudProof.delete(obj)
    if(!p||!aloudSame(p.ctx))return
    if(link){
      if(link.text===p.exact&&link.fin==='stop')aloudProof.set(link,p)
      return
    }
    if(obj.text!==p.exact||obj.fin!=='stop')return
    for(const at of p.skip)quiet.add(at)
    if(p.direct)return {direct:true}
    if(!p.body)return
    return function(narr,extra){
      const raw=narr.replace(/<say who="[^"<>\n]+">([^<>\n]+)<\/say>/g,'「$1」')
      const rows=t=>t.split('\n').map(r=>r.trim()).filter(Boolean).join('\n')
      return obj.text===p.exact&&obj.fin==='stop'&&rows(raw)===rows(p.body)&&
        rows(narr)===rows(p.tagged)&&rdSame({...p.req,reqId:p.req.reqId+extra})
    }
  };
  /* ★RECDEDUP1（#COWORK-3324・隔離実装・通常A2限定・kill: v292DfixRECDEDUP1Off='1'）:
     記録係の入力および fillOne 内の根拠判定だけに fix71 と同じ重複除去後本文（cRec）を使う。
     元の本文（cOrig）は別変数に保持し、後段 parsePlan へ返す cW / msg.content は cOrig ベースを維持する。
     専用停止・設定読取例外・関数不在・同一要求照合不一致時は従来動作（cRec === cOrig）を維持。 */
  var rd1 = { seen: 0, trimmed: 0, droppedSents: 0, allEmptySkip: 0, capSkip: 0, ctxSkip: 0, lateSkip: 0, mapSkip: 0, err: 0 };
  function recDedupOn(){
    try {
      if (G.localStorage.getItem('v292DfixRECDEDUP1Off') === '1') return false;
      return true;
    } catch (e) { return false; }
  }
  function rdHistSig(turns){
    var h = 2166136261;
    for (var i = 0; i < turns.length; i++){
      var t = turns[i], a = t && t.narrative != null ? String(t.narrative) : '', b = t && t.playerText != null ? String(t.playerText) : '';
      h = Math.imul(h ^ a.length, 16777619);
      for (var j = 0; j < a.length; j++) h = Math.imul(h ^ a.charCodeAt(j), 16777619);
      h = Math.imul(h ^ b.length, 16777619);
      for (var k = 0; k < b.length; k++) h = Math.imul(h ^ b.charCodeAt(k), 16777619);
    }
    return h >>> 0;
  }
  function rdVisibleText(s){
    return String(s == null ? '' : s)
      .replace(/<(?:react|state|summary)\b[^>]*>[\s\S]*?<\/(?:react|state|summary)\s*>/gi, '')
      .replace(/<(?:react|state|summary)\b[^>]*\/?>/gi, '')
      .replace(/<[^>]+>/g, '')
      .replace(/[\s\u3000]+/g, '');
  }
  /* ★R7（#COWORK-3326）: 40段落上限との安全な対応確認。
     非空行が40行以下なら40段落上限に掛からないため元本文をそのまま返す。
     41行以上のとき、先頭40非空行がすべて「index.html の主人公制限・制御タグ除去・言語フィルタで落ちない
     明確な日本語地の文」と安全に判定できる場合のみ40行目で切る。判定不能な行（……／漢字のみ／タグ／引用／主人公名等）が
     含まれる場合は null を返し、その要求は RECDEDUP1 を適用せず従来処理（cOrig）へ戻す。 */
  function rdCap40(text, heroName){
    var lines = text.split('\n'), nonEmpty = 0;
    for (var i0 = 0; i0 < lines.length; i0++){ if (lines[i0].trim()) nonEmpty++; }
    if (nonEmpty <= 40) return text;
    var trimmedAll = text.trim();
    if (!trimmedAll || trimmedAll.charAt(0) === '{' || trimmedAll.indexOf('```') >= 0) return null;
    var count = 0, pos = 0;
    for (var i = 0; i < lines.length; i++){
      var line = lines[i], tr = line.trim();
      if (tr){
        if (count >= 40) return text.slice(0, pos > 0 ? pos - 1 : 0);
        if (tr.length < 2 || /[<>「」『』]/.test(tr) || !/[ぁ-んァ-ヶ]/.test(tr)
            || /[过这现还说让对给从们东几亲爱觉吗么吧呢哪谁怎样围]/.test(tr)
            || /[A-Za-z]{3,}/.test(tr) || /^[A-Za-z_][A-Za-z0-9_]*=/.test(tr)
            || (heroName && tr.indexOf(heroName) >= 0)) return null;
        count++;
      }
      pos += line.length + 1;
    }
    return text;
  }
  function rdContext(){
    try {
      var S = (typeof G.__chronicleGetState === 'function') ? G.__chronicleGetState('lean1-recdedup') : null;
      var key = recFailKey();
      if (!S || !Array.isArray(S.turns) || !Number.isSafeInteger(S.reqId) || S.reqId <= 0 || !key || !key.split('|')[0]) return null;
      var n = S.turns.length;
      return { state: S, story: key, reqId: S.reqId, turnLen: n, turnsRef: S.turns, lastTurn: n ? S.turns[n - 1] : null, histSig: rdHistSig(S.turns) };
    } catch (e) { return null; }
  }
  function rdSame(a){
    var b = rdContext();
    return !!(a && b && a.state === b.state && a.story === b.story && a.reqId === b.reqId && a.turnLen === b.turnLen && a.turnsRef === b.turnsRef && a.lastTurn === b.lastTurn && a.histSig === b.histSig);
  }
  function rdMapQuotes(bqOrig, cOrig, cRec, spans){
    if (!bqOrig.length) return [];
    var out = [];
    for (var i = 0; i < bqOrig.length; i++){
      var q = bqOrig[i], hit = null, partial = false;
      for (var j = 0; j < spans.length; j++){
        var sp = spans[j];
        if (sp.origS <= q.s && q.e <= sp.origE){ hit = sp; break; }
        if (q.s < sp.origE && q.e > sp.origS){ partial = true; break; }
      }
      if (partial) return null;
      if (!hit) continue;
      var ms = hit.recS + (q.s - hit.origS), me = ms + (q.e - q.s);
      if (cRec.slice(ms, me) !== cOrig.slice(q.s, q.e)) return null;
      out.push({ s: ms, e: me, q: q.q, origIdx: i });
    }
    return out;
  }
  function fillOne(self, u, o, reqBody, resp, rdReq){
    var aloudCtx=aloudContext();
    var rfSent = recFailKey();   /* ★RECFAIL1: この送信がどの物語・アカウントのものか */
    var a2Fb = null;   /* ★A2REC1 r4: 読み取りが失敗したときの手当て（A2 の物語で、印の無い台詞があるときだけ入る） */
    return resp.clone().text().then(function(txt){
      var j = JSON.parse(txt), msg = j && j.choices && j.choices[0] && j.choices[0].message, c = msg && msg.content;
      if (typeof c !== 'string' || c.length < 120) { try { if (typeof c === 'string' && G.__v292DfixF0S) G.__v292DfixF0S.noteSkip(c.length, bareQuotes(c).map(function(b0){ return b0.q; })); } catch(_f0){} return resp; }   /* ★F0S（影・記録だけ）: 本文が短く記録係を呼ばない回の「」の行方を数える */
      var cOrig = c, cRec = cOrig, rdActive = false, rdBq = null;
      var bq = spkOn() ? bareQuotes(cOrig) : [];
      if (a2sOn() && recDedupOn()){
        if (!rdReq || !rdSame(rdReq)){ rd1.ctxSkip++; }
        else if (G.__v292Dfix71 && typeof G.__v292Dfix71.dedupRaw === 'function'){
          var rdHero = (rdReq.state && rdReq.state.cast && rdReq.state.cast.hero && rdReq.state.cast.hero.name) ? String(rdReq.state.cast.hero.name) : '';
          var rdIn = rdCap40(cOrig, rdHero);
          if (rdIn === null){ rd1.capSkip++; }
          else {
            var rdRes = G.__v292Dfix71.dedupRaw(rdIn, rdReq.state);
            if (!rdRes){ rd1.err++; }
            else {
              rd1.seen++;
              if (rdRes.dropped > 0){
                var rdVis = rdVisibleText(rdRes.text);
                if (rdVis.length < 2){ rd1.allEmptySkip++; }
                else {
                  var mapped = rdMapQuotes(bq, cOrig, rdRes.text, rdRes.spans || []);
                  if (mapped === null){ rd1.mapSkip++; }
                  else { cRec = rdRes.text; rdBq = mapped; rdActive = true; rd1.trimmed++; rd1.droppedSents += rdRes.dropped; }
                }
              }
            }
          }
        }
      }
      var bqAsk = rdActive ? rdBq : bq;
      fs1.seen++;
      /* r3 ★毎ターン（v292DfixSTFILL1Mode='all'）: 実機 fill2 では、今の形でも「気づけない記録の欠け」が 31/69（人物×ターン）あり、<state> が付いていても人物の行が抜ける・崩れる回が多かった。
         'all' では <state> の有無にかかわらず毎ターン本文から読み取り、AI 自身が書かなかった人物の行だけを足す（AI が書いた行は上書きしない）。 */
      var all = ls('v292DfixSTFILL1Mode') !== 'miss',   /* 既定は毎ターン（'miss' で欠けた回だけ） */ hasSt = /<state\b[^>]*\bwho\s*=/.test(cOrig);
      if (hasSt && !all) { fs1.ok++; return resp; }
      if (hasSt) fs1.ok++; else fs1.miss++;
      var have = {}; (cOrig.match(/<state\b[^>]*>/g) || []).forEach(function(tg){ var w0 = /\bwho\s*=\s*"([^"]{1,24})"/.exec(tg); if (!w0) return; var hv = have[w0[1]] || (have[w0[1]] = {}); if (/(?:^|[\s"])からだ\s*=\s*"[^"…]{2,}/.test(tg)) hv['からだ'] = 1; if (/(?:^|[\s"])こころ\s*=\s*"[^"…]{2,}/.test(tg)) hv['こころ'] = 1; if (/(?:^|[\s"])傷\s*=\s*"[^"…]{2,}/.test(tg)) hv['傷'] = 1; });   /* r4: 属性ごとに見る（実機: AI の行の からだ が崩れていたのに、行があるというだけで読み取りの行が捨てられた） */
      var sayWho = {}; (cRec.match(/<(?:say|react)\b[^>]*>/g) || []).forEach(function(tg){ var w1 = /\bwho\s*=\s*"([^"]{2,24})"/.exec(tg); if (w1 && !/^[?？]+$|不明/.test(w1[1])) sayWho[w1[1]] = 1; });
      if (spkOn()) { sp1.seen++; sp1.bare += bq.length; }
      var rb = JSON.parse(reqBody), sys = '';
      for (var i = 0; i < rb.messages.length; i++) if (rb.messages[i] && rb.messages[i].role === 'system' && typeof rb.messages[i].content === 'string') { sys = rb.messages[i].content; break; }
      var names = sect(sys, 'whoに使う名前') || sect(sys, 'キャラ属性'), prev = sect(sys, '各キャラの現在の状態');
      var hReq = null; try { if (woundOn() && healOn('a')) { hReq = healReq(); try { hReq.story = healStoryOf(rb); } catch(_s){ hReq.story = ''; } try { hReq.storyRec = healStoryRec(hReq.story, cont2Hero() || ''); } catch(_s2){ hReq.storyRec = ''; } if (hReq.storyRec) hsNote('rec-story'); } } catch(_r){ hReq = null; }   /* ★WOUNDHEAL1 r3（R3）: 記録係への依頼を始めた時点の 物語・アカウント・ターン数・世代 */
      var waL = [], waShown = [], waCx = ''; try { if (wAddOn()) { waCx = healCtx() + '#' + cont2Turns(); wa1.seen++; var waS = (hReq && typeof hReq.story === 'string') ? hReq.story : healStoryOf(rb); if (waS) { waL = waCands(waS, cont2Hero() || ''); if (waL.length) { wa1.cand += waL.length; wa1.ask++; waShown = waL.slice(); } } } } catch(_wa){ waL = []; waShown = []; }   /* ★WOUNDADD1 */
      var w1Q = !!(hReq && hReq.story && w1On()), w2Q = !!(waL.length && w2On()), w1H = []; trDone(hTrk); var trQ = (w1Q || w2Q) ? trNew(w1Q, w2Q) : null;   /* ★W1・W2: 依頼を始めた時点でも有効だったときだけ */
      if (w1Q && ls('v292DfixW1HintOn') === '1') w1H = w1Hint(hReq.story, cRec, cont2Hero() || '');   /* ★W1Hint */
      var w2F = null; if (w2Q) { var w2L = waL.slice(); w2F = function(who, v){ return trLive(trQ, 'w2') ? w2Val(who, v, w2L, waS, cRec, cont2Hero() || '') : null; }; if (hReq) hReq.w2 = w2F; }   /* ★W2: 返事を待つ間の kill・切替・ターンの増減・30 秒を超えた返事では補わない */
      var A2 = a2On(); if (A2) a2s.on++; var batch = {}, body2 = {}; Object.keys(rb).forEach(function(k){ if (k === 'messages') return; if (A2 && k === 'stop') { a2s.stopDrop++; return; } body2[k] = rb[k]; });
      if (A2 && bq.length) a2Fb = function(why){ var r9 = a2Unsure(cOrig, bq, null); a2s.part++; a2s.last = { part: why, u: r9.n }; if (!r9.n) return resp; a2s.partWrap += r9.n; msg.content = r9.c; var h9 = {}; try { var ct9 = resp.headers && resp.headers.get && resp.headers.get('content-type'); if (ct9) h9['content-type'] = ct9; } catch(_){} return new G.Response(JSON.stringify(j), { status: resp.status, statusText: resp.statusText, headers: h9 }); };
      body2.max_tokens = bqAsk.length ? 400 + Math.min(300, bqAsk.length * 24) : 400; body2.temperature = 0.2;
      if (cont2On()) body2.max_tokens += 260;   /* ★CONT2 */
      /* r2（実機 fill1: 30 ターンで補完 7 回のうち 4 回が本文に無い内容。うち 2 回は参考に渡した前の状態の写し、2 回は本能の作文）→ 前の状態は渡さない。名前の表だけ渡す。 */
      /* r4: 「名前の表に無い」で判定する（実機 fill3: 宮下 誠は入力の文として system に出ていたため「登録済み」と誤って扱われ、読み取りの対象に入らなかった） */
      var extra = Object.keys(sayWho).filter(function(n){ return names.indexOf(n) < 0; });   /* 登録されていないが、この回に話した人（名前のある新しい人） */
      var noTags;
      function plainText(){ return noTags == null ? (noTags = cRec.replace(/<[^>]+>/g, '')) : noTags; }
      var rpr = prev ? recPresent(prev, plainText(), sayWho) : { list: [], gone: {} };   /* ★RECPRES1 */
      if(body2.qaMain){
        body2.qaBase=G.__v292Dfix697?.related('recorder',body2.qaMain,j)
        if(!body2.qaBase){trDone(trQ);return resp}
        delete body2.qaMain;body2.qaSide=true
      } body2.messages = [ { role: 'system', content: FILL_SYS + (woundOn() ? ((A2 && healOn('a')) ? WOUND_SYS.replace(HEAL_SYS_OLD, (hReq && hReq.storyRec) ? healSys().replace(HEAL_SYS_FACT, HEAL_SYS_FACT_S) : healSys()) : WOUND_SYS) + (A2 ? A2_WOUND_SYS : '') : '') + (cont2On() ? CONT2_SYS + cont2Trig(plainText()) + cont2Ask(batch) : '') + (bqAsk.length ? speakerGuide(A2,names) + ((A2 && spkuOn()) ? SPKU_SYS : '') : '') + '\n' + names + (extra.length ? '\n（この回に話した人）' + extra.join('、') : '') + (function(){ if (!(A2 && bqAsk.length && spkuOn())) return ''; spku.on++; var lb = unregLabels(plainText(), names); spku.labels += lb.length; return lb.length ? '\n（名前の表とは別の、登録されていない人・本文での呼び方）' + lb.join('、') : ''; })() + (prev ? '\n\n（この場面にいる人の名前）\n' + rpr.list.join('\n') : '') + ((A2 && woundOn() && healOn('a')) ? healParts() + ((hReq && hReq.storyRec) ? healStoryAsk(hReq.storyRec) : '') : '') },   /* ★RECPRES1: 従来は prev.match(/^・[^｜\n]{1,24}(?=｜)/gm) の全員 */
                         { role: 'user', content: '本文:\n' + (function(){
                           /* r5: 台詞の印を消すと、誰が話したかが本文から消える（実機 fill3 r4: 宮下 誠は say の印で 2 回話したのに、読み取りに 1 行も出なかった。地の文では姓や役割でしか呼ばれない）。
                              印は「名前「台詞」」の形に直して渡す。<react> と <state> の行は渡さない。 */
                           var c9 = cRec; if (bqAsk.length) { for (var b9 = bqAsk.length - 1; b9 >= 0; b9--) c9 = c9.slice(0, bqAsk[b9].s) + '【' + (b9 + 1) + '】' + c9.slice(bqAsk[b9].s); }   /* ★SPKFILL1: 印の無い「」に番号 */
                           var t = c9.replace(/<state\b[^>]*>/g, '').replace(/<react\b[^>]*>[\s\S]*?<\/react>/g, '').replace(/<react\b[^>]*\/?>/g, '');
                           t = t.replace(/<say\b[^>]*\bwho\s*=\s*"([^"]{1,24})"[^>]*>\s*([\s\S]*?)\s*<\/say>/g, function(_, w, q){ q = String(q).trim(); return w + (/^[「『]/.test(q) ? q : '「' + q + '」'); });
                           return t.replace(/<\/?say\b[^>]*>/g, '').slice(0, 2600); })() } ];
      if (waL.length) { try { body2.messages[0].content += waAsk(waL); } catch(_wq){} }   /* ★WOUNDADD1: 候補があるときだけ記録係の文面に足す */
      if (w1H.length) { try { body2.messages[0].content += w1Ask(w1H); t12Note('hint-ask'); if (trQ) trQ.hint = 1; } catch(_wh){ w1H = []; } }   /* ★W1Hint: 同じ（候補が無い回は 1 字も足さない） */
      try { var __evA = G.__v292DfixEVMEM1; if (__evA && typeof __evA.recAsk === 'function') { var __evX = __evA.recAsk(rb); if (__evX) { body2.messages[0].content += __evX.sys; body2.messages[1].content = __evX.usr + body2.messages[1].content; body2.max_tokens += __evX.max; } } } catch(_evA){}   /* ★EVMEM1 (1/2): 既定 OFF。OFF・未読込なら 1 バイトも変えない */
      return of.apply(self, [u, Object.assign({}, o, { body: JSON.stringify(body2) })]).then(function(r2){
        if(body2.qaBase&&r2?.status===409)return r2.json().then(reason=>{
          G.__v292Dfix697.matches(body2.qaBase,reason);trDone(trQ);return resp
        })
        if (!r2 || !r2.ok) { trDone(trQ); fs1.fail++; fs1.last = { why: 'http' }; recFailNote('http', r2 && r2.status, rfSent);   /* ★RECFAIL1 */ if (a2Fb) { try { return a2Fb('http'); } catch(_f){} } return resp; }
        return r2.text().then(function(t2){
          if (rdActive && (!rdReq || !rdSame(rdReq))) { trDone(trQ); try { if (hReq) healReqDone(hReq); } catch(_dl){} rd1.lateSkip++; return resp; }   /* ★RECDEDUP1: 記録係応答待ちの間に別回・切替・取消が起きたら流用しない */
          var j2 = JSON.parse(t2), c2 = j2 && j2.choices && j2.choices[0] && j2.choices[0].message && j2.choices[0].message.content;
          if(body2.qaBase&&!G.__v292Dfix697.matches(body2.qaBase,j2)){trDone(trQ);return resp}
          try { var __evB = G.__v292DfixEVMEM1; if (__evB && typeof __evB.recGot === 'function') { var __evC = __evB.recGot(c2, cRec, rb); if (typeof __evC === 'string') c2 = __evC; } } catch(_evB){}   /* ★EVMEM1 (2/2): 出来事欄は EVMEM1 の中だけで読み、下の <state> の処理には出来事欄を除いた答えを渡す。OFF・未読込なら c2 は元のまま */
          if (w1H.length && typeof c2 === 'string') { try { c2 = w1Clean(c2, w1H, cRec, cont2Hero() || '', waL); } catch(_wc){ c2 = c2.replace(/([\s"])傷\s*=\s*"[^"]*"/g, '$1'); } }   /* ★W1Hint: 見せた候補は、返事待ちに止めても残っている */
          var c2Now = cont2On() ? cont2Turns() : null, c2L = c2Now != null ? cont2View(c2Now) : null, c2Set = {}, c2In0 = c2L ? cont2Input(rb) : '', c2Stop0 = !!(c2In0 && CONT2_STOP.test(c2In0)); if (c2Now != null) ct2.fillT = c2Now + 1;   /* ★CONT2: この回の番号＝今の本数＋1（本文はまだ積まれていない） */
          var a2L = { len: typeof c2 === 'string' ? c2.length : -1, fin: (j2 && j2.choices && j2.choices[0] && j2.choices[0].finish_reason) || null };
          var hTagsRaw = (typeof c2 === 'string' ? (c2.match(/<state\b[^>]*\/>/g) || []) : []), hPlans = {};
          var hNorm = function(x){ try { var stn0 = Object.keys(G.__v292Dfix77Store || {}).filter(function(k){ return k !== x && k.split(/[ 　]+/).indexOf(x) >= 0; }); if (stn0.length === 1) x = stn0[0]; } catch(_n){} if (A2 && /^(?:あなた|主人公|プレイヤー)$/.test(x)) x = cont2Hero() || ''; return x; };   /* ★WOUNDHEAL1 r3: 下の who の直し方と同じ */
          var tags = [], maxRows = 5;
          var checkEnd = !hasSt && hTagsRaw.length > maxRows && hTagsRaw.length === (c2.match(/<state\b/g) || []).length;
          hTagsRaw.forEach(function(tg){
            var w = /\bwho\s*=\s*"([^"]{1,24})"/.exec(tg); if (!w) return; var w0raw = w[1];
            /* r6: 姓だけ・名だけの who は、記録にあるフルネームがちょうど 1 人なら、その名前に直す（実機 fill3 r5: 「宮下」の行が「宮下 誠」と別の項目になり、宮下 誠 が古いまま残った） */
            try { var stn = Object.keys(G.__v292Dfix77Store || {}).filter(function(k){ return k !== w[1] && k.split(/[ 　]+/).indexOf(w[1]) >= 0; }); if (stn.length === 1) w[1] = stn[0]; } catch(_){}
            if (A2 && /^(?:あなた|主人公|プレイヤー)$/.test(w[1])) { var hn2 = cont2Hero(); if (!hn2) { a2s.youDrop++; return; } w[1] = hn2; a2s.youMap++; }   /* ★A2REC1 r3: A2 の本文は二人称なので、読み取りが主人公を「あなた」と書くことがある（実機 run28）。登録名に直す・名前が分からなければ捨てる＝別の人物として保存しない */
            if (sys.indexOf(w[1]) < 0 && !sayWho[w[1]] && !(G.__v292Dfix77Store && G.__v292Dfix77Store[w[1]])) return; var hv2 = have[w[1]] || {};
            if (rpr.gone[w[1]] && ls('v292DfixRECPRES1GuardOn') === '1') { rp1.drop++; return; }   /* ★RECPRES1 ガード: 外した不在の人の行は取り込まない */
            /* r2: 姓だけ・名だけの短い形は足さない（実機: 「宮下」の行が「宮下 誠」と別の項目に入り、一度も送られなかった） */
            try { var esc = w[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); if (new RegExp(esc + '[ 　][一-龠々ぁ-んァ-ヶー]').test(sys) || new RegExp('[一-龠々ぁ-んァ-ヶー][ 　]' + esc + '(?![一-龠々ぁ-んァ-ヶー])').test(sys)) return; } catch(_){}
            var out = '<state who="' + w[1] + '"', n = 0;
            ['からだ', 'こころ'].forEach(function(a){ if (hv2[a]) return;   /* AI が自分で書いた属性は足さない（上書きしない） */
              var m = new RegExp(a + '\\s*=\\s*"([^"]{1,60})"').exec(tg); if (m && !/^[…\.。\s]*$/.test(m[1]) && !/^(?:不明|なし|無し|特になし|その場にいる|—|-)$/.test(m[1].trim()) && !(a === 'こころ' && /[「」『』]|と(?:言|答|告|呟|聞)/.test(m[1]))) {   /* r7: こころに台詞の写しは入れない（GPT #127-YL） */ out += ' ' + a + '="' + m[1] + '"'; n++; } });
            var hSkip = false;
            if (A2 && woundOn() && healOn('a')) { try { var hp = hPlans[w[1]] || (hPlans[w[1]] = healPlan(hTagsRaw, w[1], cRec, cont2Hero() || '', hNorm, hReq));   /* ★WOUNDHEAL1 r3: 名前をそろえた後の人ごとに 1 度だけ決める。解除は切符と fix77X を通す */
              if (hp.mode === 'heal' && hp.skipK) hSkip = true;   /* ★A3170 P9: 完治で決めた傷の途中の値は書かない（fix77X が切符で外す） */
              if (hp.mode === 'heal' && !hp.done) { out += ' 傷解消="' + hp.scope + '"'; n++; hp.done = 1; hs1.pass++; } } catch(_h){} }
            if (woundOn()) { try { var mk = /傷\s*=\s*"([^"]{2,40})"/.exec(tg), stw = G.__v292Dfix77Store && G.__v292Dfix77Store[w[1]];
              if (waL.length && !(wAddOn() && waCx === healCtx() + '#' + cont2Turns())) { waL = []; waNote('ctx-changed'); }   /* ★WOUNDADD1 r2（M4）: 返事を待つ間に kill・別の物語・別のアカウント・ターンの増減があれば、候補を使わない */
              if (waShown.length) { var waV = waPick(waL, w[1], mk && mk[1], cRec, (typeof hp !== 'undefined' && hp && hp.mode === 'heal') ? hp.scope : '', waShown, cont2Hero() || ''); if (waV && waV.drop) { mk = null; wf1.skip++; } else if (waV) mk = [mk[0], waV]; else if (w2F && mk) var w2c = w2F(w[1], mk[1]); }   /* ★WOUNDADD1・★W2 */
              var kOk = mk && !hSkip && !hv2['傷'] && !/^(?:不明|なし|無し|特になし|無傷|けがなし|—|-)$/.test(mk[1].trim()) && (A2 ? WRE_A2 : WRE_OLD).test(mk[1]);
              if (A2 && mk) { try { (a2L.k || (a2L.k = [])).push([w[1], mk[1], kOk ? 1 : 0]); } catch(_k){} }
              if (kOk && !(stw && stw.kizu)) { var v6n = (w2c || mk[1]).replace(/[<>]/g, ''); if ((a3On())) v6n = a3P6bNew(v6n, w[1], cRec, waL);   /* ★A3170 P6b・#3174 L1: 採用した部分だけを書く（全部外れたら書かない） */
                if (v6n === null) a2s.kKeep++; else { if (w2c && v6n.indexOf(w2c) >= 0) t12.w2++; out += ' 傷="' + v6n + '"'; n++; wf1.add++; if (A2) a2s.kAdd++; } }
              else if (kOk && A2) { var mg = w2c ? w2Merge(stw.kizu, mk[1].replace(/[<>"／]/g, ''), w2c) : a2Merge(stw.kizu, mk[1].replace(/[<>"／]/g, '')); if (mg && (a3On())) { var mg6 = a3P6b(stw.kizu, mg.v, w[1], cRec, waL); if (mg6 === null) { mg = null; a2s.kKeep++; } else if (mg6 !== mg.v) mg = { v: mg6, how: mg.how }; }   /* ★A3170 P6b */ if (mg) { var bk = blKeep(w[1], stw.kizu, mg.v, (hReq && healReqOk(hReq) && hReq.story) || '', cRec); if (bk === null) { mg = null; mg6 = null; a2s.kKeep++; } else if (bk !== mg.v) mg = { v: bk, how: mg.how }; }   /* ★BLEED1 */ if (mg) { if (w2c && mg.v.indexOf(w2c) >= 0) t12.w2++; out += ' 傷="' + mg.v + '"'; n++; if (mg.how === 'rep') a2s.kRep++; else a2s.kApp++; a2L.m = [w[1], mg.how, mg.v]; }
                else if (mg6 !== null) { var hpv = null; if (healOn('a') && healPartOn()) { try { var nv = mk[1].replace(/[<>"／]/g, ''), pe = healEvidence(cRec, w[1], cont2Hero() || '', nv, Object.keys(G.__v292Dfix77Store || {}), 'part', String(stw.kizu).split('／').length); if (a3On()) pe = a3Dir(cRec, w[1], nv, stw.kizu, pe, (w1Q && trLive(trQ, 'w1') && healReqOk(hReq)) ? hReq.story : '');   /* ★A3170 P8・#3172 J4c/J7・#3174 L3: 変化の向きと時系列を確かめる */ if (pe.ok) { hpv = pe.fx ? ((hp && hp.mode === 'heal') ? null : w1Write(stw.kizu, nv, pe.fx)) : (A3_FIXV.test(nv) && w1On()) ? w1Write(stw.kizu, nv) : (pe.w1 ? null : healPartial(stw.kizu, nv)); if (hpv && pe.w1) t12.w1++; }   /* #3182 X4: W1 が有効なら、固定の話の値は根拠の出どころによらず同じ書き方 */ else hsNote('part-' + pe.why); } catch(_p){ hpv = null; } }   /* ★WOUNDHEAL1: 途中の変化（固定が外れた 等） */
                  if (hpv) hpv = blKeep(w[1], stw.kizu, hpv, (hReq && healReqOk(hReq) && hReq.story) || '', cRec);   /* ★BLEED1 */
                  if (hpv) { out += ' 傷="' + hpv + '"'; n++; hs1.partial++; } else a2s.kKeep++; } }
              else if (mk) { wf1.skip++; if (A2) a2s.kSkip++; } } catch(_){} }
            if (c2L) { try { ct2.take++; var e2 = c2L[w[1]] || {}, a2 = cont2Attrs(tg, e2);   /* ★CONT2 r5: 続き／手／服 を同じ行に足す（書くのは解析のときの cont2Capture） */
              ['c', 'h', 'w'].forEach(function(k){ if (a2[k] == null) return; if (a2[k] === C2E[k] && !e2[k]) return; var v2 = a2[k];
                if (k === 'c' && v2 === C2E.c && e2.c && e2.c.o && !c2Stop0) v2 = '中断';   /* r7: 頼みの動作は、プレイヤーが止めていなければ「中断」 */
                out += ' ' + C2N[k] + '="' + v2 + '"'; n++;
                var seen = c2Set[w[1]] || (c2Set[w[1]] = {});
                if (v2 === '不明') { seen[k] = seen[k] > 0 ? 1 : -1; return; }   /* 推測だけを抑制。明示終了・停止は通す */
                // 2＝枠外の終了。本文に状態がなく、照会と全回答が対応する時だけ終了を再確認する。
                seen[k] = checkEnd && !seen[k] && tags.length >= maxRows && v2 === C2E[k] && w0raw === w[1] &&
                  /^<state(?:\s+[^\s=<>"]+\s*=\s*"[^<>"]*")+\s*\/>$/.test(tg) &&
                  (tg.match(/\swho\s*=/g)||[]).length === 1 && (tg.match(new RegExp('\\s'+C2N[k]+'\\s*=','g'))||[]).length === 1 ? 2 : 1;
                if (k === 'c' && v2 !== C2E.c && v2 !== '中断' && cont2Asked(c2In0, w[1])) { out += ' 頼み="1"'; ct2.asked = (ct2.asked || 0) + 1; } }); } catch(_c2){} }
            if (n && tags.length < maxRows) tags.push(out + '/>');
          });
          trDone(trQ);   /* #3183 */
          try { if (hReq) healReqDone(hReq); } catch(_d){}   /* ★WOUNDHEAL1 r4・r5 */
          /* r4〜r6: 前の回からの控えのうち、終わったもの・手放したものに、終わりの行を足す（この回に同じ項目が新しく書かれていれば足さない）。
             (a) 読み取りの答え <keep … v="終わり"/>（r6）・<end …/>（r4） (b) 持ち物の名前のすぐ後ろの 戻す・置く 等（本文） (c) 入力の やめて・止めて・もういい → 続き */
          if (c2L) { try {
            var c2Off = function(who, kk, why){ var e9 = c2L[who]; if (!e9 || !e9[kk] || (c2Set[who] && c2Set[who][kk] > 0)) return; var v9x = (kk === 'c' && e9.c.o && why !== 'stop' && !c2Stop0) ? '中断' : C2E[kk]; tags.push('<state who="' + who + '" ' + C2N[kk] + '="' + v9x + '"/>'); (c2Set[who] || (c2Set[who] = {}))[kk] = 1; ct2[why] = (ct2[why] || 0) + 1; };
            var c2Res = function(who){ var e9 = c2L[who]; if (!e9 || !e9.c || e9.c.p == null || (c2Set[who] && c2Set[who].c)) return; tags.push('<state who="' + who + '" 続き="' + e9.c.v + '"/>'); (c2Set[who] || (c2Set[who] = {})).c = 1; ct2.resume = (ct2.resume || 0) + 1; };   /* 中断していた頼みが、本文でまた続いた */
            var c2K = function(x){ return x === '続き' ? 'c' : (x === '手' ? 'h' : (x === '服' ? 'w' : '')); };
            var c2Hands = Object.create(null);
            if (typeof c2 === 'string') {
              var c2Keeps = c2.match(/<keep\b[^>]*\/?>/g) || [];
              // KEEPBatch: 6人×3欄。12件を超えたら、照会と完全に対応した一組だけを扱う。
              var matched = (c2Keeps.length > 12 || hTagsRaw.length > maxRows) && batch.keys && batch.keys.length === c2Keeps.length && a2L.fin === 'stop' &&
                batch.sig === JSON.stringify([healCtx(),c2Now,c2L]) && rdSame(rdReq) &&
                (c2.match(/<keep\b/g)||[]).length === c2Keeps.length && !/<end\b/.test(c2);
              var keeps = c2Keeps.slice(0,matched ? 18 : 12).map(function(tg){
                var w9 = /\bwho\s*=\s*"([^"<>]{1,24})"/.exec(tg), k9 = /\bk\s*=\s*"([^"<>]{1,4})"/.exec(tg), v9 = /\bv\s*=\s*"([^"<>]{1,8})"/.exec(tg);
                if (!w9 || !k9 || !v9) return null;
                return {n:w9[1], k:c2K(k9[1]), v:v9[1].trim()};
              });
              if (matched) matched = keeps.every(function(r,i){
                if (!r || !r.k || !/^(続く|終わり|不明)$/.test(r.v) || !/^<keep(?:\s+(?:who|k|v)\s*=\s*"[^"<>]+"){3}\s*\/>$/.test(c2Keeps[i])) return false;
                var pos = batch.keys.indexOf('・'+r.n+'｜'+C2N[r.k]);
                if (pos < 0) return false;
                batch.keys[pos] = null; return true;
              });
              keeps.slice(0,matched ? 18 : 12).forEach(function(r){
                if (!r) return;
                ct2.keep = (ct2.keep || 0) + 1;
                if (r.k === 'h' && (matched || c2Keeps.length <= 12)) c2Hands[r.n] = r.n in c2Hands ? null : r.v;
                if (r.k && /^(?:終わり|終了|終わった)$/.test(r.v)) {
                  if (matched && c2Set[r.n] && c2Set[r.n][r.k] === 2) c2Set[r.n][r.k] = -1;
                  c2Off(r.n,r.k,'ended');
                }
                else if (r.k === 'c' && r.v === '続く') c2Res(r.n);
              });
              (c2.match(/<end\b[^>]*\/?>/g) || []).slice(0, 6).forEach(function(tg){ var w9 = /\bwho\s*=\s*"([^"<>]{1,24})"/.exec(tg), k9 = /\bk\s*=\s*"(続き|手|服)"/.exec(tg); if (w9 && k9) c2Off(w9[1], c2K(k9[1]), 'ended'); });
            }
            var c2In = c2In0, c2Txt = plainText();
            var c2DropHand = Object.keys(c2L).filter(function(n9){
              var e9 = c2L[n9];
              if (!e9 || !e9.h || (c2Set[n9] && c2Set[n9].h) || !cont2Released(e9.h.v,c2Txt)) return false;
              return !(a2L.fin === 'stop' &&
                ((c2Hands[n9] === '続く' && ls('v292DfixA2REC1Off') !== '1' && cont2OtherHand(n9,e9.h.v,c2Txt,body2.messages[0].content,c2)) ||
                 (A2 && a2sOn() && !c2In && cont2NonRelease(n9,c2L,e9.h.v,c2Txt,body2.messages[0].content,c2))));
            });
            c2DropHand.forEach(function(n9){ c2Off(n9,'h','rel'); });
            if (c2In && CONT2_STOP.test(c2In)) Object.keys(c2L).forEach(function(n9){ if (c2L[n9] && c2L[n9].c) c2Off(n9, 'c', 'stop'); });
            if (ls('v292DfixCONT2Dbg') === '1') { try { var d9 = ct2Dbg; d9.push({ turn: c2Now + 1, ask: cont2Ask().slice(0, 500), trig: cont2Trig(plainText()).length, reply: String(c2 == null ? '' : c2).slice(0, 900), fin: (j2 && j2.choices && j2.choices[0] && j2.choices[0].finish_reason) || null }); if (d9.length > 4) d9.shift(); } catch(_d9){} }
          } catch(_c4){} }
          /* ★SPKFILL1: <q n who> を読み、印の無い台詞を <say who> で包む（後ろから置き換える・元の本文 cOrig を維持） */
          var cW=cOrig,nW=0,quiet=[],projected=cRec;
          const mark=(a,q,name)=>{
            const tag='<say who="'+name+'">'+q.q+'</say>'
            cW=cW.slice(0,a.s)+tag+cW.slice(a.e)
            if(rdActive)projected=projected.slice(0,q.s)+tag+projected.slice(q.e)
            nW++
          };
          if (bqAsk.length && typeof c2 === 'string') {
            const complete=j2?.choices?.[0]?.finish_reason==='stop'&&j?.choices?.[0]?.finish_reason==='stop'
            var qset=quoteRoles(A2&&!complete?'':c2,bqAsk.length,A2),qs=qset.roles;
            var bodyTxt = plainText();
            for (var q9 = bqAsk.length - 1; q9 >= 0; q9--) {
              var origI = rdActive ? bqAsk[q9].origIdx : q9, bqItem = bq[origI];
              var who9=qs.get(q9+1); if(!who9){if(A2)quiet.push(cW.length-bqItem.s);continue;}
              if (/^(?:なし|無し|不明|[?？]+)$/.test(who9)) { sp1.none++;
                try { if (/^(?:なし|無し)$/.test(who9) && G.__v292DfixF0S) G.__v292DfixF0S.noteNone(bqItem.q); } catch(_f0){}   /* ★F0S（影・記録だけ）: 記録係が「声に出した台詞ではない」と答えた「」の行方を数える */
                if(A2 && who9!=='???')quiet.push(cW.length-bqItem.s);
                else if (A2) { try { var ls9 = cW.lastIndexOf('\n', bqItem.s - 1) + 1, le9 = cW.indexOf('\n', bqItem.e); if (le9 < 0) le9 = cW.length;
                  if (who9 === "???" || !cW.slice(ls9, bqItem.s).trim() && !cW.slice(bqItem.e, le9).trim()) { mark(bqItem,bqAsk[q9],"???"); a2s.unk++; a2L.u = (a2L.u || 0) + 1; } } catch(_u){} }
                continue; }
              try { var if9 = G.__v292DfixINNERFORM1; if (if9 && if9.on() && if9.endsMark(cW.slice(Math.max(0, bqItem.s - 40), bqItem.s))) { if9.note('wrapSkip'); continue; } } catch(_if9){}   /* ★INNERFORM1（fix623・kill v292DfixINNERFORM1Off）: 名前(心)「…」の独白は say で包まない（本文の形のまま・会話ログのカードにしない） */
              try { var st9 = Object.keys(G.__v292Dfix77Store || {}).filter(function(k){ return k !== who9 && k.split(/[ 　]+/).indexOf(who9) >= 0; }); if (st9.length === 1) who9 = st9[0]; } catch(_){}
              /* q2（実機 Q1: 未登録の老人の台詞 5 枚が、この回の本文に出ていない別の未登録の人「宮下 誠」の札になった）: 名前の表（登録）・この回の印・この回の本文に出る名前だけ。前の回の記録にあるだけの名前は使わない */
              if (!(names.indexOf(who9) >= 0 || sayWho[who9] || bodyTxt.indexOf(who9) >= 0 || who9.split(/[ 　]+/).some(function(pp){ return pp.length >= 2 && bodyTxt.indexOf(pp) >= 0; }))) { sp1.bad++;
                if(!A2)continue
                if(!qset.complete){quiet.push(cW.length-bqItem.s);continue}
                who9="???";
               }
              mark(bqItem,bqAsk[q9],who9);
            }
            sp1.wrapped += nW;
            /* ★A2REC1 r4: 返事が不完全なら、答えの無い台詞に手当て（a2Unsure）。完全な返事で答えが無いだけの台詞は今までどおり（後段に任せる） */
            var a2Fin = (j2 && j2.choices && j2.choices[0] && j2.choices[0].finish_reason) || null;
            /* 不完全の判定は形を優先（#FUN1-22）: 返事が無い・空・finish_reason が stop 以外・state も話者の答えも 0。短さは補助（100 字未満で、しかも閉じた state が 0）。 */
            if (A2 && !quiet.length && (typeof c2 !== 'string' || !c2.trim() || (a2Fin && a2Fin !== 'stop') || (!tags.length && !qs.size) || (c2.length < 100 && !hTagsRaw.length))) {
              try { var r8 = a2Unsure(cW, bareQuotes(cW), null); a2s.part++; a2L.part = 'short'; if (r8.n) { quiet=[]; cW = r8.c; nW += r8.n; a2s.partWrap += r8.n; a2L.pw = r8.n; } } catch(_p){} }
          } else if (A2 && bq.length) {
            try { var r7 = a2Unsure(cW, bq, null); a2s.part++; a2L.part = 'nostr'; if (r7.n) { cW = r7.c; nW += r7.n; a2s.partWrap += r7.n; a2L.pw = r7.n; } } catch(_p2){}
          }
          if (A2) a2s.last = a2L;
          if (!tags.length && !nW && !quiet.length) { if (!hasSt) fs1.fail++; fs1.last = { why: 'empty' }; recFailNote('empty', 0, rfSent); return resp; }
          recFailNote('ok', 0, rfSent);   /* ★RECFAIL1 */
          msg.content = cW.replace(/\s+$/, '') + (tags.length ? '\n' + tags.join('\n') : '');
          if (tags.length) fs1.filled++; fs1.last = { why: 'filled', n: tags.length, spk: nW };
          var h = {}; try { var ct = resp.headers && resp.headers.get && resp.headers.get('content-type'); if (ct) h['content-type'] = ct; } catch(_){}
          var aloudResponse=new G.Response(JSON.stringify(j), { status: resp.status, statusText: resp.statusText, headers: h });
          const direct=cOrig===cW&&cOrig.includes('<say ')&&j?.choices?.[0]?.finish_reason==='stop'
          if(A2&&(a2Fin==='stop'||quiet.length||direct)&&aloudSame(aloudCtx)){
            const exact=msg.content.trim()
            let body=rdActive?cRec:cOrig, tagged=rdActive?projected:cW
            if(hasSt){
              const at=body.search(/\n[ \t]*<state\s/),tail=body.slice(at)
              if(at>0&&tagged.endsWith(tail)&&tail.trim().split('\n').every(row=>{
                const v=row.trim()
                return /^<state(?:\s+[^\s=<>"]+\s*=\s*"[^<>"「」]*")+\s*\/>$/.test(v)&&
                  (v.match(/\swho\s*=/g)||[]).length===1&&/\swho\s*=\s*"[^"]{1,24}"/.test(v)
              })){
                body=body.slice(0,at);tagged=tagged.slice(0,-tail.length)
              }
            }
            const source=a2Fin==='stop'&&rdReq&&rdReq.story.split('|')[1]&&bqAsk.length>1&&bqAsk.length<24&&
              !/[<>]/.test(body)&&cW.includes('<say ')&&cW.includes('「')&&
              bqAsk.every(q=>body.slice(q.s,q.e)==='「'+q.q+'」')
            if(quiet.length||source||direct){
              const skip=quiet.map(d=>cW.trimStart().length-d)
              aloudProof.set(aloudResponse,{ctx:aloudCtx,exact,skip,direct,req:rdReq,body:source&&body,tagged})
            }
          }
          return aloudResponse;
        });
      });
    }).catch(function(e){ fs1.err++; fs1.last = { why: 'err', m: String(e && e.message || e).slice(0, 80) }; recFailNote('err', 0, rfSent);   /* ★RECFAIL1 */ if (a2Fb) { try { return a2Fb('err'); } catch(_f){} } return resp; });
  }
  var of = G.fetch;
  if (typeof of === 'function'){
    var w = function(u, o){
      var story = false, orig = o && o.body;
      try { story = !!(o && o.method === 'POST' && typeof o.body === 'string' && /workers\.dev|openrouter/.test(String(u)) && o.body.indexOf('＜あなたの役割＞') >= 0); } catch(_){}
      try { if (on() && story){ var nb = fromBody(o.body); if (nb !== o.body) o = Object.assign({}, o, { body: nb }); } }
      catch(e){ st.err++; try { console.warn(TAG, 'skipped:', e && e.message); } catch(_){} }
      var p = of.apply(this, [u, o]);
      var clOn = ls('v292DfixCLEAN1Off') !== '1';
      if (!story || (!fillOn() && !skOn() && !clOn) || typeof G.Response !== 'function') return p;
      var self = this, sent = o.body, rdReq = rdContext();
      return p.then(function(resp){
        if (!resp || !resp.ok) return resp;
        var qa=typeof sent==='string'&&typeof location!=='undefined'&&location.origin==='https://chronicle-app.pages.dev'&&sent?.includes('"qaMain":')&&JSON.parse(sent).qaMain
        var p2 = (!qa && !skOn() && !clOn) ? Promise.resolve(resp) : resp.clone().text().then(async function(txt){   /* ★CLEAN1 → ★SAYKEEP1 */
          var j = JSON.parse(txt), msg = j && j.choices && j.choices[0] && j.choices[0].message, c = msg && msg.content;
          if(qa&&!await G.__v292Dfix697.acceptRaw(qa,j,c))throw Error('Unverified result')
          if (typeof c !== 'string' || c.length < 20) return resp;
          var c0 = c; if (clOn) { cl1.seen++; c = cleanText(c); if (c !== c0) cl1.fixed++; }
          if (clOn && ls('v292DfixDUP1Off') !== '1') { var cD = dupFix(c); if (cD !== c) { c = cD; cl1.dup = (cl1.dup || 0) + 1; } }   /* ★DUP1 */
          var nc = skOn() ? sayKeepText(c, sent) : null; if (!nc && c === c0) return resp;
          msg.content = nc || c; var h = {}; try { var ct = resp.headers && resp.headers.get && resp.headers.get('content-type'); if (ct) h['content-type'] = ct; } catch(_){}
          return new G.Response(JSON.stringify(j), { status: resp.status, statusText: resp.statusText, headers: h });
        }).catch(function(e){ if(qa)throw e;sk1.err++; return resp; });
        return p2.then(function(r1){ try { return fillOn() ? fillOne(self, u, o, sent, r1, rdReq) : r1; } catch(e){ fs1.err++; return r1; } });
      });
    };
    try { Object.keys(of).forEach(function(k){ w[k] = of[k]; }); } catch(e){}
    w.__fLEAN1 = true; G.fetch = w;
  }
  G.__v292DfixLEAN1 = { VER: 'lean1-20261214-lean1fix2+a3177+k1v3+w2+w1+x3182+y3183+bleed1+w3fix', bleed: { on: blOn, keep: blKeep, stopped: blStopped, active: blActive }, w12: { fxRead: fxRead, w1Hint: w1Hint, w1Ask: w1Ask, w1Clean: w1Clean, w1C2: w1C2, trk: function(){ return hTrk ? { w1: hTrk.w1, w2: hTrk.w2, len: hTrk.sig.length } : null; }, w2On: w2On, w2Val: w2Val, w1On: w1On, w1Story: w1Story, w1Write: w1Write, dir: a3Dir, stats: function(){ return JSON.parse(JSON.stringify(t12)); } }, a3170: { on: a3On, stats: function(){ return JSON.parse(JSON.stringify(a3s)); }, p6b: a3P6b, p9: a3P9, c2stale: a3C2Stale }, heal: { finish: healFinish, held: healHeld, on: healOn, decide: healDecide, fact: healFact, claim: healClaim, ticket: healTicket, req: healReq, reqOk: healReqOk, reqDone: healReqDone, storyOf: healStoryOf, counter: healCounter, storyRec: healStoryRec, storyAsk: healStoryAsk, pos: healPos, _clock: function(f){ hNow = (typeof f === 'function') ? f : function(){ return Date.now(); }; }, plan: healPlan, evidence: healEvidence, partial: healPartial, declared: healDeclared, parts: healParts, partOn: healPartOn, stats: function(){ return JSON.parse(JSON.stringify(hs1)); } }, recur: { on: recurOn, stats: function(){ return rc1; }, find: recurFind }, on: on, addOn: addOn, list: list, stats: function(){ return st; }, fromBody: fromBody, fill: { on: fillOn, fail: function(){ return rf1; }, stats: function(){ return fs1; } }, slimMode: slimMode, addText: addText, react: { mode: reactMode, delta: ADD_R4D, text: reactText },
    sayKeep: { on: skOn, stats: function(){ return sk1; }, text: sayKeepText }, wound: { on: woundOn, stats: function(){ return wf1; } }, wadd: { on: wAddOn, stats: function(){ return wa1; }, cands: waCands, pick: waPick, ask: waAsk }, spku: { on: spkuOn, stats: function(){ return spku; }, labels: unregLabels }, a2rec: { on: a2On, stats: function(){ return a2s; }, merge: a2Merge, tier: a2Tier, parts: function(v){ return partOn() ? a2PartsP(v) : a2Parts(v); }, partOn: partOn, rule: function(v){ return WRE_A2.test(String(v || '')); } }, clean: { stats: function(){ return cl1; }, text: cleanText, dup: dupFix }, cont2: { on: cont2On, stats: function(){ return ct2; }, block: cont2Block, take: cont2Take, prune: cont2Prune, ledger: function(){ var n = cont2Turns(); return n == null ? null : cont2View(n); }, items: cont2Items, user: cont2User, trig: cont2Trig, released: cont2Released, dbg: function(){ return ct2Dbg.slice(); }, manual: cont2Manual, forName: cont2For, hasState: function(n){ try { var x = cont2St(); return !!(x && x[String(n || '')] && typeof x[String(n || '')] === 'object'); } catch(e){ return false; } }, attrs: cont2Attrs, capture: cont2Capture, view: cont2View }, spk: { on: spkOn, stats: function(){ return sp1; }, bare: bareQuotes }, recpres: { on: recpresOn, stats: function(){ return rp1; }, present: recPresent }, recdedup: { on: recDedupOn, stats: function(){ return JSON.parse(JSON.stringify(rd1)); } } };
})();
