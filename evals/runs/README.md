# runs/ — 実行結果（追記だけ）

## 決まり

- 1 回の評価につき 1 ファイル。名前は `YYYY-MM-DD_<変更の名前>.md`（同じ日に 2 回目なら `_2` を付ける）。
- **上書き・削除はしない**。誤りは、訂正のファイルを新しく足して `corrects:` で前のファイルを指す。
- このフォルダは公開されます。**生成された本文・引用は書かない**。本文と引用つきの判定は Owner PC の `chronicle/evals_private/` に置き、ここからはファイル名で指す。
- 採否の判断はここではなく QUALITY_LEDGER に書く。ここには台帳の番号だけを書く。

## 書式

```markdown
# <変更の名前>（YYYY-MM-DD）

date: YYYY-MM-DD
change: 試した変更（fix の名前・鍵・版。例: REACT1 '4'・20261130-react1d）
corrects: （訂正のときだけ。前のファイル名）
cases: 使った問題の id（dev／holdout を分けて）
arms:
  A: 比べる元（例: 今の本番・鍵なし）
  B: 試す形（例: v292DfixXXXOn='1'）
model: 生成に使ったモデル・判定に使ったモデル
samples: 腕ごとの本数（6 本未満なら「傾向」と書く）
private: chronicle/evals_private/<フォルダ名>（本文と引用の置き場所）

## A プログラム
| case | 項目 | A | B |
|---|---|---|---|
| inj-01-harbor-guard-thigh | 2 ターン後もけがが残る | 4/6 | 6/6 |

## B AI（盲検ペア・左右入れ替え 2 回）
| case | B 勝ち | A 勝ち | 判定不能 | mustNot 該当 |
|---|---|---|---|---|

## C Owner（2〜3 組）
| 組 | Owner の選択 | 一言 |
|---|---|---|

## 費用
生成 $x.xx ／ 判定 $x.xx

## 決め
ledger: QUALITY_LEDGER #<番号>
note: 1〜3 行（holdout を使ったか・使った後に変更を直したか、を必ず書く）
```

## 注意

- holdout の問題を使った回は `cases` に `holdout:` と明記し、その後で変更を直した場合は、その holdout を汚れたものとして問題の `history` に書く（`evals/README.md` の holdout の決まり）。
- 6 本未満の腕は「傾向」とだけ書き、決めの根拠にしない。
