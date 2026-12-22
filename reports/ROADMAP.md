# 台帳

作業の単位を `### C<n>. 題` で置く。規則は agent-hub の `docs/roadmap.md` 冒頭に従う。

## 予定

- [ ] C8

## 項目

### C4. Loader (データ投入ウィザード)
状態: 保留(別リポジトリを始めるとき)

フォーク時の最初の作業であるデータ投入 (バッチ投入・マージ・再ベクトル化) を担う外部ツール。Sphere 本体とは別のリポジトリにする想定。
設計は `WIZARD_DESIGN_MEMO.md` にある (v3 の `payload` は v4 で `content` に改名済み)。今の投入経路は `POST /sphere/contribute` の batch だけ。

### C8. sphere.config.json の session 設定が読まれていない
状態: 提案

`sphere.config.json:340-345` の `periphery.session.ttlSeconds` は 300 (phi-agent の CPU 推論のため、とコメントにある)。しかし `periphery/src/index.ts:65-81` が設定ファイルから `config` へ取り込むのは `packer` だけで、`PeripheryServer` にはその `config` が渡る。そのため `types/config.ts:311` の既定 180 秒で動いているはず。コードを読んだだけで、実機では確かめていない。
決めること: 300 秒を効かせるか、設定の側を消すか。効かせるなら `SKILL.md:185` の「180秒」も直す。`GET /rulebook` の `constraints.session.maxDurationSeconds` で実際の値を確認できる。
2026-12-22 に実機で確認した: `maxDurationSeconds` は 180 で、設定の 300 は効いていない (上の読みどおり)。

## 閉じた項目

- [x] C5 submitCapsule の evaluations を検証する (2026-12-22, ユーザーの依頼。A 案で決めた。レビュアー無しで閉じた)
  - `phi-agent` は `submitCapsule` を呼ばず (`buildCapsuleFromEncounters()` は未使用)、評価は入場時の自動 flush だけで届く。repo 内の送り手は検証用の plan だけ
  - capsule の `evaluations` は `compareCapsules()` で比べたあと捨てる (`ingest` には空配列を渡す)。結果に `evaluationsDiscarded` を載せ、rulebook の `contribution.audit` に書いた
  - 確認: `tsc --noEmit` と `npm run test:capsule-diff` (periphery) 8 件は通った。実機の dive plan (リポジトリ直下の `npm run test:capsule-diff`、`.env.test` の map backend) が PASS。Pipeline のログは `0 evaluations (3 capsule evaluations discarded)`。期待値に `evaluationsDiscarded === 3` と `evaluationCount === 0` を足してある。sense で active が 1 件しか見えない回は提出の段階が飛ばされるので、その場合は再実行する。既存の test:refund / emitbus / walkmode は終了コード 0
- [x] C7 CLAUDE.md のルールとコードの食い違い (2026-12-22, ユーザーの依頼。推奨案で決めた。レビュアー無しで閉じた)
  - 定数は「RenalCore の定数」に限り、periphery のエネルギーコストは `types/config.ts` が正典と書いた。「崩壊の兆候」は「RenalCore で見つけたら」に限った。永続化の禁止は ProjDB の話とし、RefDB の write-through は別と書いた
  - 回帰確認の一覧に `npm run test:capsule-diff` を `REFDB_BACKEND=map` の条件付きで足した。`.env.test` は `.env.test.example` のコピーで用意するので、plan のコメントにその手順を書いた
- [x] C9 公開文書 agent-rulebook.md を現行の rulebook に合わせる (2026-12-22, ユーザーの依頼。レビュアー無しで閉じた)
  - 全体を `rulebook/index.ts` と突き合わせた。sense=3 / scanL1=1、normalNodes 10、flags の表と例を現行に直した。`return()` は Vestibule に入る動作で、capsule は `submitCapsule` で出すと書き直した
  - 数値が変わりうる session の秒数とコスト表の重複は書かず、`GET /rulebook` を正とした。冒頭に rulebook 2.3.0 の補助文書と明記
- [x] C6 指示ファイルの古い記述の修正 (2026-12-22, ユーザーの依頼。レビュアー無しで閉じた)
  - `SKILL.md` の 7 箇所 (explore は GET、dive-run の書き込み注意、経緯の 2 文、submitCapsule の範囲、dormancy は設定値参照、ollama-models の置き場) と `claude.md` の引用符の節を直した。各行の根拠 (`server.ts:653`、`sphere.config.json:188`、`docker-compose.yml` の ollama volumes、`sphere-dive-run.mjs`) を読み直して一致を確認。`docker_compose_sphere_v1/CLAUDE.md` は変えていない
- [x] C1 Capsule 差分評価 (2026-11-12, ユーザーの依頼。レビュアー無しで閉じた)
  - 範囲はユーザーが決めた: セッション内だけ。エージェントの識別も永続化も無く、「信頼度」は持たず、セッション限りの `consistency` 0-1 を返す
  - `types/capsule-diff.ts` の `compareCapsules()` (サーバーの記録と提出 capsule を比べる) と `demoteUnvisitedSeeds()` (focus していない node を `sourceNodeId` に挙げた seed を ghost へ降格) を足し、`SphereContext.submitCapsule()` から呼ぶ。`submitCapsuleResult` に `divergence` / `demoted` / `dropped` を載せ、rulebook の `contribution.audit` に書いた
  - 降格先の ghost にはスキーマの上限 (`ghostNodes.max`) があり、溢れた seed は capsule ごと拒否されないよう落とす (`dropped`)。閾値は持たない
  - 試験: 単体 `npm run test:capsule-diff` (periphery) 8 件、実機の dive plan `npm run test:capsule-diff` (リポジトリ直下) が REFDB_BACKEND=map の periphery で PASS。Pipeline には top=1 normal=0 ghost=1 で渡り ghost が 1 件増えた。既存の test:refund / emitbus / walkmode も通る
  - 評価の迂回は C5 に起票した
- [x] C2 Sanctuary bundle の署名検証 (2026-11-12, ユーザーの依頼。レビュアー無しで閉じた)
  - 署名の対象を version / frozenAt / sourceCore / nodes 全体の正規化 JSON に広げ、`timingSafeEqual` で比べる。旧形式は nodeCount しか覆っておらず、比較を足すだけでは中身の改ざんを検出できなかった
  - 鍵 (`SANCTUARY_BUNDLE_KEY` か引数) があれば HMAC-SHA256、無ければ SHA-256 (破損の検出のみで改ざん耐性は無い)。呼び出し元も既存の bundle ファイルも無く、旧形式との互換は不要だった
  - 試験: `npm run test:bundle` (periphery) 10 件 (内容・ベクトル・指標・frozenAt・sourceCore の改ざん、鍵違い、sha256 での偽造を弾く)
- [x] C3 Repository 抽象化の残り (2026-11-12, ユーザーの依頼。レビュアー無しで閉じた)
  - 方針はユーザーが決めた: Map のまま整理して閉じる。RenalCore は同期の `NodeStore` (`size` と `values()`) を受けており、非同期 Repository にすると同期・純粋関数の tick (Rust 移植性) と衝突する。ProjDB / SpatialField は揮発が前提で、永続化は `ProjectionSnapshot`
  - `getInternalMap()` (`@deprecated`) を `getStore()` に改名し、index.ts の TODO を設計の説明に置き換えた。`DB_DESIGN_PRINCIPLES_MEMO.md` §6 と `PHASE4_AGENT_SPATIAL_DESIGN.md` の古い記述も直した。挙動は変えていない
