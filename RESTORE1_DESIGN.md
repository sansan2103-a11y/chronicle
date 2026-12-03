# RESTORE1 — 物語を「前の版に戻す」（CLOUDHIST1 の復元）設計メモ

作業用の枝 `wip/restore1-20261203`。状態: r2 IMPLEMENTED / LOCAL_PASS（本番未出荷・Worker v46.59-restore1 との結合は未確認）。

## r2（GPT #127-ZJ ＋ 別の目のレビュー）で変えたこと
- **Worker との約束**: `putcanonical` に `restoreFrom = { rev, kind, hash }`（hash ＝履歴の行の中身の hash）を付け、`gethistory` の record を **1 文字も変えずに** 送る。サーバーは hash と record を確かめ（`restore-mismatch`）、省略できる sidecar を補わない。成功の答えは `restored:true` と `prerestoreRev`。
  - `fix697.putCanonicalOnce` は `restoreFrom` を形を確かめて（kind 4 種・rev 整数・hash 64 桁）そのまま通す。崩れていれば送らない（`BAD_RESTORE_FROM`）。渡さない通常の保存の body は変わらない（試験で確認）。`historyReadOnce` は kind `prerestore` も通す。
  - サーバーのエラー `restore-unavailable`・`restore-mismatch`・`restore-incompatible`・`restore-current-not-keepable` は、それぞれ平易な日本語で「…何も変わっていません」と出す。端末は変えない。
- **題名**: 題名は record の中にあり hash にも入る。record を変えずに送るので、**題名は版と一緒に戻る**。確認の画面に「題名: 「…」（題名も版と一緒に戻ります）」と出す。ただし、いまの題名と違う版は断る（`title-differs`）。端末の題名と合わないと fix705 が取り込みを止め（TITLE_CONTRACT_UNRESOLVED）、戻したのに取り込めない物語になるため。→ GPT への確認事項 8。
- **種類 `prerestore`**: 一覧では「戻す前の版」と出す（同じ版が `last` にもあるときは「戻す前の版」の名で 1 行）。確認の文は「いまの版は『戻す前の版』としてクラウドに残ります（最大 2 つ）」。「ひとつ前の保存から戻せる」という言い過ぎの文は消した。
- **送った後の確かめ（3）**: 送れたら `listhistory` を 1 回読み、`prerestore`・rev ＝戻す前の rev の行があるときだけ物語を開く。無い・読めない・`restored:true` が無い（「戻す」に対応していない Worker が普通の保存として受けた可能性）・`prerestoreRev` が違う → 開かずに知らせる。記録は理由コードだけ（id は持たない）。
- **J5（必須）**: 送る直前に、この端末の写しが「最後にクラウドと確かめた版」（同期の印 f781g の `lastConfirmed` の hash）と同じかを `STORE1b.restoreProof` で確かめる（EVICT1 の S5 と同じ導出：fix697.projectionV2 → canonicalString → SHA-256。記憶 memoryV1 を含む形・含まない形のどちらかで一致すればよい）。違う／確かめられない → 送らない。さらに、いまのサーバーの版（getstory）も同じ rev・hash でなければ送らない（`server-moved`：ほかの端末で進んでいる）。
- **J6**: 編集中・送信中・未同期（印 DIRTY・送信中・f911 控え・f697p journal・945 rescue・conflict・fix750・削除の計画・この画面の保存中）は STORE1b の確認（`restoreCheck`＝evLocalTail の L6 以降）で断る。別タブは Web Lock。**SOL1 の kill（`v292DfixSOL1Off='1'`）や Web Lock の無いブラウザは断る**（物語画面が「開いている」印を持たないので、別のタブを確かめられない）。
- **J1**: 送るのは 1 回だけ（Lock・busy・決定的な mid）。答えが来ない（通信断・25 秒の時間切れ）ときは送り直さない。シートに「結果を確かめています…（自動では送り直しません）」と出し、`getstory` と `listhistory` で読み直す。サーバーが選んだ版（hash 一致・rev が進んだ）で「戻す前の版」もあれば成功として開く。変わっていなければ「確かめた時点では、クラウドの版は変わっていませんでした。自動では送り直しません」、それ以外は「結果を確かめられませんでした」。「何も変わっていません」とは確かめる前には言わない。戻した後の取り込みの失敗は、次に開いたときの普通の取り込み（読むだけ）で直り、送り直さない。
- **レビューの低**: 直接 `openSheet` を呼ばれても、確認（Vault ほか）を通るまで題名を読まない・出さない。版を選んだときに `gethistory`（読むだけ）を 1 回して確認の画面に題名を出し、「この版に戻す」ではその record をそのまま使う（Lock の中で確認と J5 をやり直す）。


## 何を作ったか
- HOME の物語の詳細欄（PC）と、カードの「…」メニュー（狭い画面・`v292Dvault2-ui.js`）に「前の版に戻す」。
- 押すと、クラウドに残っている過去の版（Worker v46.58-cloudhist1 の `story_history`）を「◯月◯日 ◯:◯◯・◯ターン」で並べる（本文は出さない・読まない）。
- 1 つ選ぶと、アプリのシート（DL2 の確認シートと同じ見た目）で確認 →「この版に戻す」で戻す。`window.confirm / alert / prompt` は使わない。
- 新しいファイル: `v292DfixRESTORE1-restore.js`。変更: `home.html`（入口 3 か所と読み込み 1 行）・`v292Dvault2-ui.js`（メニュー 1 行）・`v292Dfix697-shadow-story-commit.js`（読むだけの狭い口 `historyReadOnce` を追加）・`v292DfixSTORE1b-device-free.js`（確認 `restoreCheck` を追加）。Worker は変えない。

## なぜ
- GPT: 端末だけの控えを減らす前に「戻せる」ことを作って確かめる。「履歴が残っている」と「戻せる」は別の関門。
- CLOUDHIST1 は履歴を残すだけで、戻す画面が無かった。

## 流れ
1. 入口を出す条件（同期・通信なし）: このアカウントで有効（下記）・端末に物語の本体がある・VAULTGATE2 が「隠していない（visible）」と答えている。☁ の行（端末に本体が無い）には出さない。Vault の答えが未確定なら出さず、確定したら HOME に描き直してもらう。
2. 押したときの確認（読むだけ）: STORE1b `restoreCheck`（Vault・判定待ち・持ち主・行が 1 つ・同期の印 CLEAN・送信中や控え／計画が無い。※「最近開いた」は止めない）→ VAULTGATE2 `authorize`（その場の答えが visible のときだけ）→ Web Lock `chronicle:story-open:<id>` を誰も持っていない。全部通ったら `listhistory` を 1 回。
3. 版を選ぶ → 確認をやり直して `gethistory`（読むだけ）→ 確認の画面（日時・題名）。「この版に戻す」: `chronicle:story-open:<id>` を exclusive・ifAvailable で取り（取れない＝別のタブで開いている）、その中で 2 の確認をやり直す → J5（`restoreProof`）→ `getstory`（いまの rev・hash・題名。J5 の版と同じか）→ `putcanonical` を 1 回（`fix697.putCanonicalOnce`・strict CAS・`restoreFrom`・決定的な mid・record は gethistory のまま）。
   - サーバーは更新の前に、いまの版を `prerestore`（新しい 2 つまで・通常の保存では消えない）に残す。だから「戻す前の版」から元に戻せる（試験 r1 の undo）。
4. `listhistory` で「戻す前の版」を確かめてから、HOME の `openStory`（空きの確認つき）で物語を開く。端末への取り込みは今までの取り込み（fix705 の CLEAN_CROSS_DEVICE_PULL・HYDRB1 の巻き戻しつき）がそのまま行う。

### 指示からの変更点（理由つき）
指示は「gethistory → 端末へ取り込む → 通常の保存で最新にする」の順だった。実装は「サーバーを先に（CAS で）最新にする → 開くと今までの取り込みが端末へ入れる」の順にした。
- 取り込みの処理（fix705 の doApplyInner・HYDRB1）は物語画面の document に結びついていて（STORY_ID・書込 HOLD・reload）、HOME には無い。HOME で使うには fix705 の中身を外へ出す必要がある。
- 端末を先に書くと、同期の印（fix781）を手で DIRTY にしないと通常の保存が送らない／別の判定（F910 など）に止められる。印を手で作るのは危ない。
- この順なら、新しい取り込み処理も印の手書きも要らず、HOME は端末に 1 バイトも書かない。「途中で失敗したら端末は何も変わらない」が構造で成り立つ。取り込みが失敗しても HYDRB1 が戻し、端末には元の版が残る（その版はサーバーの `last` にもある）。

## 失敗したとき
| どこで | どうなる |
|---|---|
| 確認で断る（Vault・未同期・別タブ・保護・パスコードなど） | 理由を表示。通信は確認の分だけ。サーバーも端末も変わらない |
| getstory / gethistory の失敗・壊れた版 | 「うまくいきませんでした。何も変わっていません」。putcanonical は送らない |
| putcanonical 409（CAS 負け・ほかの端末で更新） | 「ほかの端末で更新されました」。サーバーは CAS で変わらない |
| J5（端末の写し ≠ 最後に確かめた版）・サーバーが先に進んでいる・題名の違う版 | 理由を表示。putcanonical は送らない |
| restore-unavailable / -mismatch / -incompatible / -current-not-keepable | 平易な文で「何も変わっていません」。端末は変えない（サーバーも変えない約束） |
| putcanonical の答えが来ない（通信断・25 秒） | 送り直さない。「結果を確かめています」→ getstory と listhistory で読み直す。選んだ版＋「戻す前の版」なら成功として開く／変わっていなければ「確かめた時点では変わっていません」／それ以外は「確かめられませんでした」（開かない） |
| 送れたが「戻す前の版」を確かめられない・restored:true が無い | 開かない。理由コードだけ記録 |
| 開いた後の取り込みの失敗 | fix705 が止まる（HYDRB1 は書いた分を戻す）。端末は元の版のまま。次に開けば取り込み直す |
この部品は localStorage / sessionStorage / IndexedDB に何も書かない（記録はメモリの `status()` だけ・id や題名は持たない）。

## Vault・アカウント
- Owner のアカウント（サーバーが答えた entitlement が owner・status active）だけ。試験の鍵があっても Owner 以外は OFF（サーバーは Owner の版しか残さない）。
- 隠した物語: 入口を出さない。`openSheet` / `restore` を直接呼んでも、最初の確認（VAULTGATE2 の state → STORE1b → authorize）で断り、`listhistory` / `gethistory` を 1 回も送らない。Worker も施錠中の隠した物語には not-found を返す（二重）。
- 別アカウントの物語・持ち主の分からない写し（ISO1）は STORE1b の確認で断る。送信の直前は iso2 の関所もそのまま効く。

## 誰に効くか・止め方
- 既定 OFF。ON = Owner のアカウント かつ（試験の鍵 `v292DfixRESTORE1On='1'` または 定数 `RS_OWNER_GO`）。この枝では `RS_OWNER_GO = false`。
- kill: `v292DfixRESTORE1Off='1'`（読み込み時に入口も global も作らない）。STORE1b の kill（`v292DfixSTORE1Off`）でも確認ができず止まる。
- 通常のプレイ: 通信・AI 呼び出しは増えない（入口の判定は同期・通信なし。listhistory 以降は利用者がシートを開いたときだけ）。

## 試験（すべて合成データ・外へ通信しない）
- `tests/restore1.test.mjs`（run_all に登録・r2 で 105 checks）: 有効の条件、入口、一覧（重複・順・壊れた行）、戻す＝putcanonical 1 回（CAS・題名・本文）、断る／失敗の 17 通り（送る回数・保存への書き込み 0）、Vault、fix697 の口の白リスト、STORE1b の既存の呼び手は L5 のまま。
- r2 の追加（`restore1_browser.mjs`）: r1 に「戻す前の版」からの元に戻し（undo）、r5 に送信中・SOL1 の kill、r7 に J5（端末の写しが違う）・サーバーのエラー 4 種・「戻す前の版」が無い・古い Worker（restored:true 無し）・答えが失われた（適用済み）・本物の 25 秒の時間切れ。偽のサーバーは restoreFrom の約束（hash と record の一致・sidecar を補わない・prerestore を新しい 2 つ・エラーコード）をまねる。
- `tests/restore1_browser.mjs`（実ブラウザ・run_all 外）: r1 一覧と復元と取り込み／r2 失敗 5 通り（gethistory 500・壊れた版・409・通信断・取り込みの失敗）／r3 Vault（解錠中・施錠中）／r4 Owner 以外・kill・段階の鍵なし／r5 別タブ（一覧の前・後）と未同期／r6 狭い画面の「…」。偽のサーバーは CLOUDHIST1 の動き（CAS・置き換えた版を last へ）をまねる。
- 結果 r2（2026-12-03・この枝）: `restore1.test.mjs` 105 checks OK。key モード Chromium 130/0・WebKit 128/2 → r1 を単独で 2 回やり直して 29/0・29/0（2 件は Chromium と並べて走らせたときの WebKit の「ページ移動で取り消された通信」のページエラー＝試験の時間の揺れ。物語の判定ではない）。owner モード r1+r4 Chromium 38/0・WebKit 38/0。`node tests/run_all.mjs` 59 PASS / 2 FAIL（既知の 2 件だけ。evict1.test の公開口の一覧に restoreProof を除外として追加）。`tests/smoke_browser.mjs` Chromium 9/0・WebKit 9/0。
- 結果 r1（参考）: key モード Chromium 73/0・WebKit 73/0、owner モード（RS_OWNER_GO=true の配信）r1+r4 Chromium 27/0・WebKit 27/0。`node tests/run_all.mjs` 59 PASS / 2 FAIL（既知の「Vault send gate is the first script」2 件だけ）。`tests/smoke_browser.mjs` Chromium 9/0・WebKit 9/0。回帰: `archive1_browser` a1/a2b Chromium 20/0、`evict1gates_browser` Chromium 98/0。
- r3 結合（`tests/restore1_integration.mjs`・run_all 外）: 本物の Worker v46.59-restore1 候補を node で動かし（D1 = node:sqlite のメモリ・Worker の外への通信は遮断）、ブラウザの /api/* をその fetch に渡す。合成の Owner アカウント・合成の物語だけ。
  - i1: putstory → promotestory → putcanonical ×2 で 2 つの版を作り、HOME で一覧 → 20 ターンの版に戻す → 開いて端末＝その版（CANONICAL_SAME_HASH）→ D1 に prerestore 1 行（戻す前の版と同じ blob）→「戻す前の版」から元に戻す → 端末＝元の版・prerestore 2 行 → HOME の削除シート（DL2・deletestory2）で削除 → story_history の行 0・listhistory 404。端末の同期の印に Worker の serverHash を入れて J5 が通る＝クライアントと Worker の hash の作り方が一致。
  - i2: asset v2 の物語で、古い版のあとに登場人物が増えた → Worker が 409 CHARACTER_ID_REMOVED、asset v2 になる前の版 → 409 ASSET_SCHEMA_DOWNGRADE_FORBIDDEN。どちらも平易な文・D1 と端末は変わらない。
  - 照合で見つけた食い違い（クライアント側で直した）: ① av2 の契約コードが生のまま「クラウドとのやり取りがうまくいきませんでした（server:CHARACTER_ID_REMOVED）」と出ていた → 'cast-changed' の平易な文。② listhistory は版の形（schema）を返さないので、昇格前の schema 1 の版も一覧に出る → 選ぶと平易な文で断る。③ restoreFrom.rev は Worker が 1 以上を要求 → クライアントも 1 以上に揃えた。Worker の変更は不要。
  - 偽のサーバーとの違い（クライアントはどちらでも動く）: 本物の listhistory の行に hash は無い（gethistory の serverHash で確かめる）・restore-unavailable は 404 でなく 409・戻すと 'last' も戻す前の版に置き換わる。
  - 結果 r3: Chromium 43/0・WebKit 43/0。WebKit は Playwright で入れた __Host- の cookie を送らないため、試験の中継が同じ cookie を足した（Chromium は送る）。
  - 回帰 r3: `restore1.test.mjs` 105 checks OK・`restore1_browser.mjs`（偽のサーバー）Chromium 130/0・WebKit 129/1 → WebKit r7 を単独でやり直して 44/0（1 件はページ移動で取り消された通信のページエラー・r2 と同じ揺れ）・`run_all` 59/2（既知の 2 件）・smoke Chromium 9/0・WebKit 9/0。
- r4（独立レビュー・RESTORE1 r2 ＋ Worker r4。high なし）:
  - [medium・直した] 古い形（asset v2 でない）の物語では Worker が登場人物を比べない（w_v4659_restore1.js の chrAv2StoryContract は LEG→LEG で何もしない）。裁定 #127-ZK K1「人物が足される前の版は断る・何も書かない」に合わせ、クライアントがどの形でも比べる: いまのクラウドの版（getstory の record）の body.cast（hero・npcs・characters、配列ならその全部）と body.characters / body.npcs の人物が、選んだ版に 1 人でもいなければ送らずに 'cast-changed'（平易な文）。人物の鍵は character_id があればそれ、無ければ名前（name → display_name・NFC・前後の空白なし）。主人公の名前を変えた物語は、変える前の版へは戻せない（同じ規則）。
  - [low・直した] 戻した後の表示から 0.9 秒で物語を開く前に、シートが閉じられていたら開かない。
  - [low・記録のみ・コードは変えない] ① Worker は schema 1 のいまの行への復元を通す（クライアントは schema 1 の版もいまの行も断るので、この口からは起きない）。② 戻している最中に別のタブで物語画面を開くと、その画面は Lock を待たない（サーバーは CAS で守られ、開いた画面は戻した後に普通の取り込みで追いつく）。
  - 結果 r4: `restore1.test.mjs` 116 checks OK・`restore1_browser.mjs` Chromium 137/0・WebKit 137/0・`restore1_integration.mjs` Chromium 54/0・WebKit 54/0・`run_all` 59/2（既知の 2 件）・smoke Chromium 9/0・WebKit 9/0。
  - 試験: `restore1.test.mjs` に人物の照合 11 件（古い形・配列・characters・display_name・id・Worker の av2 の断り）、`restore1_browser.mjs` r8（古い形で人物が増えた→送らない・成功の後すぐ閉じる→開かない。直す前のコードで 3 件 FAIL を確認）、`restore1_integration.mjs` i3（本物の Worker で古い形の物語→クライアントが送らない。対照: Worker だけなら 200 で通る）・i2 はクライアントが先に断る（対照: Worker だけでも 409）。
- 未確認: Owner の PC / iPhone の実機・本番の Worker（v46.59 は未デプロイ）。

## GPT への確認事項
1. 順序の変更（サーバーを先に CAS で更新 → 開いて今までの取り込み）でよいか。指示の「端末へ先に取り込む」は、fix705 の取り込みを HOME へ出すか、同期の印を手で作る必要があり、危険が大きいと判断した。
2. 題名はいまのまま戻す（版の中身だけ）でよいか。
3. Worker の putcanonical は、古い版に無い「省略できる sidecar」をいまの値で補う（chrMergeOptionalSidecar）・artPreset を保つ・av2 の cast の契約で断ることがある。戻した版がバイト単位で昔の版と同じにならない場合がある。許容してよいか（av2 で断られたときは「何も変わっていません」と出す）。
4. 断る範囲: 保護の物語（PROTECT）・パスコードの物語・☁ の行（端末に本体が無い・iso2 が持ち主を確かめられない）。Owner の大事な物語が保護の対象のときに戻せないが、それでよいか。
5. 同期の印が CLEAN でも、端末の中身が印の指紋と違う（本来は起きない）と、開いたときに fix705 が UNRESOLVED_GUARD_STATE で止める。HOME で中身の hash までは比べていない。比べるべきか（費用: 開くたびではなく押したときだけ・本体を 1 回読む）。
6. 「最近開いた・最後に開いた物語」は止めない（遊んでいてすぐ戻したい場面が主）。別タブは Web Lock で止める。これでよいか。
8. （r2）題名の違う版は断る（`title-differs`）でよいか。record を変えずに送る約束では題名も戻るが、端末の題名と合わないと fix705 が取り込みを止める。題名を変えた後に、変える前の版へは戻せない。Worker が題名を別に持つ（record から外す）なら、この制限は外せる。
9. （r2）J5 に加えて「いまのサーバーの版＝同期の印の版」も求めている（ほかの端末で進んでいたら、一度開いて取り込んでから）。厳しすぎないか。
10. （r2）答えが来ないときに、読み直して「選んだ版＋戻す前の版」が見えたら成功として開く。見えなければ開かない・送り直さない。届くのが遅れて後から反映される場合は、次に一覧を開くと分かる（自動では何もしない）。
7. 出荷の段階: この枝は既定 OFF。Owner の PC と iPhone で、本物の Worker で「一覧 → 戻す → 開いて取り込む → `last` から元に戻す」を確かめた後に `RS_OWNER_GO = true`。端末だけの控えを減らす（ARCHIVE1 の再開など）は、その後の別の裁定。
