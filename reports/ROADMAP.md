# 台帳

作業の単位を `### C<n>. 題` で置く。規則は agent-hub の `docs/roadmap.md` 冒頭に従う。

## 予定

- [ ] C10

## 項目

### C10. 判断素子の測定の質をゴールドで比べる
状態: 提案

phi-agent の h/w/d は、小型 LLM に JSON を生成させて得ている。これまでの実験 (`SPECIES_MEMORY_CALIBRATION_EXPERIMENT.md`、`MODEL_COMPARISON_GEN008.md`) は、値のレンジと LLM のコメントを人が読んで「測定かスタンプか」を判断していて、正解との比較が無い。h と w は両モデルともほぼスタンプだった。
`phi-agent/eval-set/gold-v0.json` (42 件、Claude が付けた暫定ラベル) を基準に、判断素子の候補を同じ条件で比べる。
- 候補: (1) 現行プロンプト (2) `format` に JSON スキーマを渡して必須キーと 0-10 を強制 (3) 数字トークンの確率から期待値を取る (4) 小さな分類器または cross-encoder
- 指標: 次元ごとの正解との順位相関、`evaluation_consistency`、パース失敗率
最初の測定 (2026-12-22、`phi-agent/eval-set/run-gold.ts`、Q1 の 14 件×2 回、gemma2:2b、現行プロンプトの経路。Sphere には書かない):
- 現行: h は 28 回中 27 回が 5 の固定 (相関 0.35)。w は 9.4 に張り付き (-0.08)。d は 2〜3 に固まる (0.07)
- h の説明を「クエリとの関連性」に直す (`--h-relevance`): h の相関 0.57〜0.79。無関係な件は 2 に下がる。話題が近い件 (MapReduce など) は 7〜8 と高く出る。0.79 は上振れの可能性があり、条件を変えない回でも 0.2 ほど揺れる
- w: `weight/authority` に戻しても変わらない (0.07)。説明を「信頼性と深さ」に直すと 0.39 (`--w-trust`) だが、誤り・宣伝・古い記事 (ゴールド w 1〜4) は 8〜10 のまま。d は定義を変えても動かない
- 当時 (2026-02-13) との差: 軸の説明文は Loadout の `evalFocus` にあり、02-26 に `metricSemantics` (Sphere の設定) へ移った。文面はほぼ同じで、出力テンプレートだけ `weight/authority` から `weight` になった
- 注意: h を関連性にすると、Sphere の共有の heat (注目の蓄積) とは意味が変わる。本番に入れるなら設計判断が要る
決めること: ゴールドのラベルを人が確認し直すか (推奨: 比べる前に 10 件ほど確認)。h をクエリとの距離 (`distance`) と比べ、h を LLM に聞く必要があるか。
完了条件
- [ ] 候補 (1)(2) を既存モデル (gemma2:2b など) で測り、次元ごとの相関が表になっている
- [ ] 候補 (3)(4) を測るか見送るかが、理由つきで決まっている
- [ ] 結論が `reports/` に残り、`phi-agent` に取り入れる場合は別の項目に起票されている

### C4. Loader (データ投入ウィザード)
状態: 保留(別リポジトリを始めるとき)

フォーク時の最初の作業であるデータ投入 (バッチ投入・マージ・再ベクトル化) を担う外部ツール。Sphere 本体とは別のリポジトリにする想定。
設計は `WIZARD_DESIGN_MEMO.md` にある (v3 の `payload` は v4 で `content` に改名済み)。今の投入経路は `POST /sphere/contribute` の batch だけ。

## 閉じた項目

- [x] C8 sphere.config.json の session 設定を読む (2026-12-22, ユーザーの依頼。300 秒を効かせる案で決めた。レビュアー無しで閉じた)
  - 実機で確かめた: 修正前の `GET /rulebook` は `maxDurationSeconds` 180 で、設定の 300 は効いていなかった。`index.ts` が設定から取り込むのは `packer` だけだった
  - `index.ts` で `periphery.session` の `ttlSeconds` / `warningBeforeEndSeconds` を `config.session` に取り込む (`_layer` / `_comment` は読まない)。修正後は `maxDurationSeconds` 300、`warningBeforeExpiry` 30。`SKILL.md` の「180秒」も直した
  - 試験: `tsc --noEmit` と、再ビルドした periphery への test:refund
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
