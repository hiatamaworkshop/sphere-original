# 台帳

作業の単位を `### C<n>. 題` で置く。規則は agent-hub の `docs/roadmap.md` 冒頭に従う。

## 予定

- [ ] C6

## 項目

### C4. Loader (データ投入ウィザード)
状態: 保留(別リポジトリを始めるとき)

フォーク時の最初の作業であるデータ投入 (バッチ投入・マージ・再ベクトル化) を担う外部ツール。Sphere 本体とは別のリポジトリにする想定。
設計は `WIZARD_DESIGN_MEMO.md` にある (v3 の `payload` は v4 で `content` に改名済み)。今の投入経路は `POST /sphere/contribute` の batch だけ。

### C5. submitCapsule の evaluations を検証する
状態: 提案

`periphery/src/gateway/sphere-context.ts` の `submitCapsule()` に届く `evaluations` は Gatekeeper が検証しておらず、`evaluate()` の制約 (1 node 1 回、1 セッション 10 件、所持している node だけ) を迂回して ProjDB に届く。
サーバーが自動で適用した評価 (vestibule 入場時の flush) と二重に効くこともある。C1 で `compareCapsules()` が食い違い (matched / altered / unwitnessed) を数えるようになったので、その結果を受け入れの判断に使える。
決めること: 記録のない評価を捨てるか、capsule の `evaluations` 自体を受けないか (自動 flush があるので冗長)。`phi-agent` が `submitCapsule` の `evaluations` に頼っていないかも確かめる。

### C6. Claude Code 向け指示ファイルの古い記述を直す

2026-12-22 の prompt-audit で見つけた 7 件。文書だけの変更で、コードは触らない。`SKILL.md` は `.claude/skills/sphere-launch/SKILL.md`、行番号は `0033bd0` 時点。
`CLAUDE.md` (docker_compose_sphere_v1) のルールと回帰確認の一覧は C7 で決めるので、ここでは変えない。

| 場所 | 今の記述 | 直し方 | 根拠 |
|---|---|---|---|
| `SKILL.md:110` | `/sphere/explore` は POST | パスを `/sphere/explore?q=…`、内容を「探索 (GET、`q` 必須。`limit` / `radius` は任意)」にする | `periphery/src/server.ts:653` |
| `SKILL.md:133` の後 | `sphere-dive-run.mjs` を総合確認として案内し、書き込みに触れない | 「Core で active ノードに当たると `evaluate` を1件送る。RefDB が Turso のときは本番に書き込まれるので、実行前に意図を確認すること(「RefDB はクラウド」を参照)。」を足す | `sphere-dive-run.mjs:185-189`、`SKILL.md:404-414` |
| `SKILL.md:203` | 「実際にこれで1セッション溶かした。」 | この文だけ消す (「永久に返らない」は残す) | 過去の経緯で指示ではない |
| `SKILL.md:246` | `submitCapsule` は「新規ノード投稿の唯一の経路」 | 「dive 中に新規ノードを投稿する唯一の経路。dive の外からは `POST /sphere/contribute`」にする | `SKILL.md:109`、`server.ts:253` |
| `SKILL.md:253` | 「修正済みの不具合 (…) の経緯と設計判断は」 | 「課金後失敗の返金、emitBus 課金、コスト表の統一、WalkMode の勾配の設計判断は」にする (設計書への参照は残す) | 過去の経緯で指示ではない |
| `SKILL.md:270` | dormancy は「6回連続」 | 「エージェント不在を `sphere.config.json` の `sanctification.dormancyObservations` 回(現在3)連続で観測すると立つフラグ」にする | `sphere.config.json:188`。6 は `sanctification-neuron.ts:571` の既定値で、設定が上書きする |
| `SKILL.md:333` | モデルは `sphere-ollama-models` ボリュームにある | 「モデルはリポジトリ直下の `ollama-models/` に既存(compose がマウントする)」にする (モデル名・容量・pull 不要は残す) | `docker-compose.yml` の ollama `volumes: ../ollama-models:/root/.ollama` |
| `claude.md:7-20` | 引用符の節。空白の無いパスを「引用符なしは失敗する」例にしている | 節ごと次の 1 行に替え、`## Map` の前に空行を置く: `Quote Windows paths in shell commands: Git Bash drops unquoted backslashes, and both shells split on spaces.` | Git Bash で失敗する原因は `\`。PowerShell では動く |

#### 完了条件
- [ ] 表の 8 行 (監査の 7 件。`SKILL.md:203` と `:253` で 1 件) がすべて反映されている
- [ ] 各行の「根拠」の箇所を読み直し、直した記述が今のコード・設定と一致している
- [ ] 変更したファイルが `SKILL.md` と `claude.md` (と進みを書くこの台帳) だけで、`docker_compose_sphere_v1/CLAUDE.md` は変わっていない

### C7. CLAUDE.md のルールとコードの食い違いを決める
状態: 提案

2026-12-22 の prompt-audit で見つけた。禁止・停止のルールに関わるので、直し方は人が決める。`CLAUDE.md` は `docker_compose_sphere_v1/CLAUDE.md`。

- 定数の置き場所 (`CLAUDE.md:21`, `:27`): 「すべての定数は sphere.config.json から」だが、エネルギーのコストは `periphery/src/types/config.ts:244`、評価の上限 10 は `gateway/sphere-context.ts:112` に直書き。`SKILL.md:255` も `types/config.ts` を正典としている。決めること: ルールを RenalCore に限るか、コードの定数を設定へ移すか。
- 「即座に停止」の範囲 (`CLAUDE.md:24-25`): 「payload への直接アクセス」で停止とあるが、periphery の `bookkeeper.ts` や `packer.ts` は通常の処理で payload を扱う。決めること: RenalCore に限ると明記するか。
- 永続化の禁止 (`CLAUDE.md:15`): 「琥珀化したものだけが永続化」だが、RefDB が Turso のとき投入は write-through で残る (`SKILL.md:404-413`)。決めること: 何についてのルールか (ProjDB だけか)。
- 回帰確認の一覧 (`SKILL.md:257-263`): `npm run test:capsule-diff` が無い。RefDB に書くテストなので、載せるなら `REFDB_BACKEND=map` の条件も要る。テストのコメントにある `.env.test` は `docker_compose_sphere_v1/` に無い。決めること: 載せるか、`.env.test` をどう用意するか。

### C8. sphere.config.json の session 設定が読まれていない
状態: 提案

`sphere.config.json:340-345` の `periphery.session.ttlSeconds` は 300 (phi-agent の CPU 推論のため、とコメントにある)。しかし `periphery/src/index.ts:65-81` が設定ファイルから `config` へ取り込むのは `packer` だけで、`PeripheryServer` にはその `config` が渡る。そのため `types/config.ts:311` の既定 180 秒で動いているはず。コードを読んだだけで、実機では確かめていない。
決めること: 300 秒を効かせるか、設定の側を消すか。効かせるなら `SKILL.md:185` の「180秒」も直す。`GET /rulebook` の `constraints.session.maxDurationSeconds` で実際の値を確認できる。

### C9. 公開文書 agent-rulebook.md を現行の rulebook に合わせる
状態: 提案

`sphere-ui/public/docs/agent-rulebook.md` が古い。コスト (119-120 行と 446 行) は sense=2 / scanL1=2 だが、実際は sense=3 / scanL1=1 (`periphery/src/types/config.ts:244`)。`normalNodes` の上限も文書は 5 (387 行)、`periphery/src/rulebook/index.ts` は 10。flags の表 (265 行から) も値と名前が `rulebook/index.ts` と違う。
決めること: 手で合わせるか、数値を `GET /rulebook` への参照に置き換えるか。全体の突き合わせはまだしていない。

## 閉じた項目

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
