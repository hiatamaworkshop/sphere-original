// ゴールド (gold-v0.json) を現行の phi-agent の判断経路で評価し、正解と比べる。
//
// 経路は agent.ts の evalAndRecord と同じ: PromptBuilder.evaluateNode → OllamaClient.generate → parseAction。
// Sphere には書き込まない。MetricSemantics は起動中の Sphere の /rulebook から取る (無ければ既定)。
//
// 使い方 (phi-agent/ で):
//   OLLAMA_MODEL=gemma2:2b npx tsx eval-set/run-gold.ts --query Q1 --repeats 2 [--h-relevance] [--w-authority] [--w-trust] --out <result.json>
//
// 注意: ノードの heat / weight はゴールドに無いので、全件に同じ値 (active ノードの典型値) を渡す。
//       件ごとの情報を持たない定数なので、順位の相関には効かないはずだが、LLM がこれを根拠に高値を出す癖はそのまま出る。

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { OllamaClient } from "../src/ollama-client.js";
import { PromptBuilder, parseAction } from "../src/prompt-builder.js";
import { DEFAULT_METRIC_SEMANTICS, LOADOUTS } from "../src/fast-gate.js";
import type { MetricSemantics } from "../src/fast-gate.js";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name: string, def?: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const queryId = opt("query", "Q1")!;
const repeats = parseInt(opt("repeats", "2")!, 10);
const outPath = opt("out");
const loadoutName = opt("loadout", "balanced")!;
const sphereUrl = process.env.SPHERE_URL ?? "http://localhost:3001";
const HEAT = 500;
const WEIGHT = 100;

interface GoldItem {
  id: string; query: string; origin: string; summary: string; tags: string[];
  content: string; flags: number; labels: { h: number; w: number; d: number }; why: string;
}
const gold = JSON.parse(readFileSync(join(here, "gold-v0.json"), "utf-8")) as {
  queries: { id: string; text: string }[]; items: GoldItem[];
};
const query = gold.queries.find((q) => q.id === queryId);
if (!query) throw new Error(`unknown query ${queryId}`);
const items = gold.items.filter((i) => i.query === queryId);

async function loadSemantics(): Promise<MetricSemantics> {
  try {
    const r = await fetch(`${sphereUrl}/rulebook`);
    const j = (await r.json()) as { metricSemantics?: MetricSemantics };
    if (j.metricSemantics) return j.metricSemantics;
  } catch { /* fall through */ }
  return DEFAULT_METRIC_SEMANTICS;
}

function rank(v: number[]): number[] {
  const idx = v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
  const r = new Array<number>(v.length);
  for (let k = 0; k < idx.length;) {
    let j = k;
    while (j + 1 < idx.length && idx[j + 1][0] === idx[k][0]) j++;
    const avg = (k + j) / 2 + 1;
    for (let m = k; m <= j; m++) r[idx[m][1]] = avg;
    k = j + 1;
  }
  return r;
}
function pearson(a: number[], b: number[]): number {
  const n = a.length;
  const ma = a.reduce((s, x) => s + x, 0) / n;
  const mb = b.reduce((s, x) => s + x, 0) / n;
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) {
    sab += (a[i] - ma) * (b[i] - mb);
    saa += (a[i] - ma) ** 2;
    sbb += (b[i] - mb) ** 2;
  }
  return saa === 0 || sbb === 0 ? NaN : sab / Math.sqrt(saa * sbb);
}
const spearman = (a: number[], b: number[]) => pearson(rank(a), rank(b));
const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
const std = (v: number[]) => Math.sqrt(mean(v.map((x) => (x - mean(v)) ** 2)));

const semantics = await loadSemantics();
// --h-relevance: h の説明を「クエリとの関連性」に差し替える (他の次元は Sphere の設定のまま)
if (args.includes("--h-relevance")) {
  semantics.descriptions = [
    "relevance to my query (0=unrelated, 10=directly answers it)",
    semantics.descriptions[1],
    semantics.descriptions[2],
  ];
}
// --w-authority: 出力テンプレートの w の名前を weight/authority にする (2026-02 当時の書式)
if (args.includes("--w-authority")) {
  semantics.names = [semantics.names[0], "weight/authority", semantics.names[2]];
}
// --w-trust: w の説明を「内容の信頼性と深さ」に差し替える
if (args.includes("--w-trust")) {
  semantics.descriptions = [
    semantics.descriptions[0],
    "trustworthiness and depth of the content (0=unreliable or shallow, 10=authoritative and rigorous)",
    semantics.descriptions[2],
  ];
}
const ollama = new OllamaClient();
const prompt = new PromptBuilder(query.text, ollama.modelName, semantics);
const evalFocus = LOADOUTS[loadoutName as keyof typeof LOADOUTS].evalFocus;

type Rec = { id: string; run: number; h?: number; w?: number; d?: number; ok: boolean; reason?: string; ms: number };
const records: Rec[] = [];
for (let run = 1; run <= repeats; run++) {
  for (const it of items) {
    const node = { tags: it.tags, summary: it.summary, content: it.content, heat: HEAT, weight: WEIGHT, kind: "active" };
    const t0 = Date.now();
    let res: Rec;
    try {
      const resp = await ollama.generate(prompt.evaluateNode(node as never, evalFocus), prompt.systemPrompt);
      const a = parseAction(resp);
      const ok = a.action === "evaluate" && [a.h, a.w, a.d].every((x) => typeof x === "number");
      res = { id: it.id, run, h: a.h, w: a.w, d: a.d, ok, reason: a.reason, ms: Date.now() - t0 };
    } catch (e) {
      res = { id: it.id, run, ok: false, reason: String(e), ms: Date.now() - t0 };
    }
    records.push(res);
    console.log(`run${run} ${it.id} gold(h${it.labels.h} w${it.labels.w} d${it.labels.d}) → ${res.ok ? `h${res.h} w${res.w} d${res.d}` : "PARSE-FAIL"} (${res.ms}ms)`);
  }
}

// ----- 集計 -----
const ok = records.filter((r) => r.ok);
console.log(`\nmodel=${ollama.modelName} query=${queryId} loadout=${loadoutName} items=${items.length} runs=${repeats}`);
console.log(`parse ok ${ok.length}/${records.length}`);

const summary: Record<string, unknown> = { model: ollama.modelName, query: queryId, repeats, parseOk: ok.length, total: records.length };
for (const k of ["h", "w", "d"] as const) {
  // 件ごとに繰り返しの平均を取って、ゴールドと順位相関
  const gs: number[] = [], ms: number[] = [], allv: number[] = [];
  const stds: number[] = [];
  for (const it of items) {
    const v = ok.filter((r) => r.id === it.id).map((r) => r[k] as number);
    if (v.length === 0) continue;
    gs.push(it.labels[k]);
    ms.push(mean(v));
    allv.push(...v);
    if (v.length > 1) stds.push(std(v));
  }
  const rho = spearman(gs, ms);
  const mae = mean(gs.map((g, i) => Math.abs(g - ms[i])));
  const distinct = new Set(allv).size;
  console.log(`${k}: spearman=${rho.toFixed(2)} MAE=${mae.toFixed(1)} model range=${Math.min(...allv)}-${Math.max(...allv)} (distinct ${distinct}) mean=${mean(allv).toFixed(1)} sd=${std(allv).toFixed(1)} | repeat-sd=${stds.length ? mean(stds).toFixed(2) : "n/a"} | gold mean=${mean(gs).toFixed(1)} sd=${std(gs).toFixed(1)}`);
  summary[k] = { spearman: rho, mae, range: [Math.min(...allv), Math.max(...allv)], distinct, mean: mean(allv), sd: std(allv), repeatSd: stds.length ? mean(stds) : null, goldMean: mean(gs), goldSd: std(gs) };
}
if (outPath) writeFileSync(outPath, JSON.stringify({ summary, records }, null, 1), "utf-8");
