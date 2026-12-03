# RESTORE1 — 物語を「前の版に戻す」（CLOUDHIST1 の復元）設計メモ

作業用の枝 `wip/restore1-20261203`。状態: IMPLEMENTED / LOCAL_PASS（本番未出荷・REVIEWED 前）。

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
3. 「この版に戻す」: `chronicle:story-open:<id>` を exclusive・ifAvailable で取り（取れない＝別のタブで開いている）、その中で 2 の確認をやり直す → `getstory`（いまの rev・hash・題名）→ `gethistory`（選んだ版）→ `putcanonical` を 1 回（`fix697.putCanonicalOnce`＝通常の保存 canonicalCommit2 と同じ 1 本の実装・strict CAS・決定的な mid）。
   - サーバーは更新の前に、いまの版を `last` に移す（CLOUDHIST1）。だから何も失わない（戻した直後に「ひとつ前の保存」から元に戻せる）。
   - 題名はいまの題名のまま（版の中身だけを戻す）。題名まで戻すと端末の題名と合わず、fix705 が取り込みを止める（TITLE_CONTRACT）。
4. 送れたら、HOME の `openStory`（空きの確認つき）で物語を開く。端末への取り込みは今までの取り込み（fix705 の CLEAN_CROSS_DEVICE_PULL・HYDRB1 の巻き戻しつき）がそのまま行う。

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
| putcanonical の答えが来ない | getstory で 1 回だけ読み直す。変わっていなければ「送れませんでした」、変わっていれば「結果を確かめられませんでした」（自動の再送はしない・開かない） |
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
- `tests/restore1.test.mjs`（run_all に登録・62 checks）: 有効の条件、入口、一覧（重複・順・壊れた行）、戻す＝putcanonical 1 回（CAS・題名・本文）、断る／失敗の 17 通り（送る回数・保存への書き込み 0）、Vault、fix697 の口の白リスト、STORE1b の既存の呼び手は L5 のまま。
- `tests/restore1_browser.mjs`（実ブラウザ・run_all 外）: r1 一覧と復元と取り込み／r2 失敗 5 通り（gethistory 500・壊れた版・409・通信断・取り込みの失敗）／r3 Vault（解錠中・施錠中）／r4 Owner 以外・kill・段階の鍵なし／r5 別タブ（一覧の前・後）と未同期／r6 狭い画面の「…」。偽のサーバーは CLOUDHIST1 の動き（CAS・置き換えた版を last へ）をまねる。
- 結果（2026-12-03・この枝）: key モード Chromium 73/0・WebKit 73/0、owner モード（RS_OWNER_GO=true の配信）r1+r4 Chromium 27/0・WebKit 27/0。`node tests/run_all.mjs` 59 PASS / 2 FAIL（既知の「Vault send gate is the first script」2 件だけ）。`tests/smoke_browser.mjs` Chromium 9/0・WebKit 9/0。回帰: `archive1_browser` a1/a2b Chromium 20/0、`evict1gates_browser` Chromium 98/0。
- 未確認: 本物の Worker v46.58 との結合（偽のサーバーだけ）・Owner の PC / iPhone の実機。

## GPT への確認事項
1. 順序の変更（サーバーを先に CAS で更新 → 開いて今までの取り込み）でよいか。指示の「端末へ先に取り込む」は、fix705 の取り込みを HOME へ出すか、同期の印を手で作る必要があり、危険が大きいと判断した。
2. 題名はいまのまま戻す（版の中身だけ）でよいか。
3. Worker の putcanonical は、古い版に無い「省略できる sidecar」をいまの値で補う（chrMergeOptionalSidecar）・artPreset を保つ・av2 の cast の契約で断ることがある。戻した版がバイト単位で昔の版と同じにならない場合がある。許容してよいか（av2 で断られたときは「何も変わっていません」と出す）。
4. 断る範囲: 保護の物語（PROTECT）・パスコードの物語・☁ の行（端末に本体が無い・iso2 が持ち主を確かめられない）。Owner の大事な物語が保護の対象のときに戻せないが、それでよいか。
5. 同期の印が CLEAN でも、端末の中身が印の指紋と違う（本来は起きない）と、開いたときに fix705 が UNRESOLVED_GUARD_STATE で止める。HOME で中身の hash までは比べていない。比べるべきか（費用: 開くたびではなく押したときだけ・本体を 1 回読む）。
6. 「最近開いた・最後に開いた物語」は止めない（遊んでいてすぐ戻したい場面が主）。別タブは Web Lock で止める。これでよいか。
7. 出荷の段階: この枝は既定 OFF。Owner の PC と iPhone で、本物の Worker で「一覧 → 戻す → 開いて取り込む → `last` から元に戻す」を確かめた後に `RS_OWNER_GO = true`。端末だけの控えを減らす（ARCHIVE1 の再開など）は、その後の別の裁定。
