/**
 * CLI: `npm run eval` — runs the eval suite and exits non-zero if the pass rate is below 90%.
 * Uses the clinic database (data/careplus.db or DB_PATH) when it exists so admin-added eval cases,
 * KB entries and the live clinic configuration are included; each case still runs in a sandbox copy of the seed data.
 */
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openDb } from "../db.ts";
import { loadCustomKb } from "../lib/fde.ts";
import { applyClinicSettings } from "../lib/settings.ts";
import { runEvals } from "./evals.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const dbPath = resolve(process.env.DB_PATH ?? join(root, "data", "careplus.db"));
const live = existsSync(dbPath);
openDb(live ? dbPath : ":memory:");
applyClinicSettings();
loadCustomKb();
const s = await runEvals({ save: live, llm: process.argv.includes("--llm") });
for (const r of s.results) console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.id}  [${r.category}]  ${r.input}${r.pass ? "" : `\n      ↳ ${r.failures.join("; ")}\n      ↳ reply: ${r.reply.slice(0, 160)}`}`);
console.log(`\nEval: ${s.passed}/${s.total} passed (${s.passRate}%)${s.custom ? ` · includes ${s.custom} custom case(s)` : ""}${live ? " · saved to eval history" : ""}`);
for (const [k, v] of Object.entries(s.byCategory)) console.log(`  ${k.padEnd(13)} ${v.passed}/${v.total}`);
process.exit(s.passRate >= 90 ? 0 : 1);
