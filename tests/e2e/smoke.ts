/**
 * Browser smoke test (Playwright, WebKit = Safari engine by default).
 * Starts the production server on a temp DB, signs in as each role and navigates every route by clicking
 * the sidebar, asserting the content area is visible (not blank / not stuck at opacity 0) and error-free.
 *   npm run build && npm run test:e2e            (E2E_BROWSER=chromium to use Chromium)
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, webkit, type Page } from "playwright";
import { createApp } from "../../server/index.ts";

const ROUTES: Record<string, string[]> = {
  public: ["/", "/how-agents-work", "/fde", "/login"],
  patient: ["/patient", "/patient/book", "/patient/appointments", "/patient/assistant", "/patient/labs", "/patient/invoices", "/patient/profile"],
  doctor: ["/doctor", "/doctor/appointments", "/doctor/queries", "/doctor/availability", "/doctor/labs"],
  admin: ["/admin", "/admin/appointments", "/admin/doctors", "/admin/patients", "/admin/escalations", "/admin/fde", "/admin/fde/discovery", "/admin/fde/config", "/admin/fde/flags", "/admin/fde/evals", "/admin/fde/observability", "/admin/fde/feedback", "/admin/fde/hitl", "/admin/fde/readiness", "/admin/fde/handover", "/admin/how-agents-work", "/admin/agents", "/admin/mcp"],
};
const CREDS: Record<string, [string, string]> = { patient: ["patient@careplus.demo", "Patient@123"], doctor: ["doctor@careplus.demo", "Doctor@123"], admin: ["admin@careplus.demo", "Admin@123"] };

// E2E_BASE=http://localhost:8080 tests an already running deployment (e.g. Docker) instead of a temp server.
const server = process.env.E2E_BASE ? null : await new Promise<import("node:http").Server>((r) => {
  const s = createApp(join(mkdtempSync(join(tmpdir(), "careplus-e2e-")), "e2e.db")).listen(0, () => r(s));
});
const BASE = process.env.E2E_BASE ?? `http://127.0.0.1:${(server!.address() as { port: number }).port}`;
const browserType = process.env.E2E_BROWSER === "chromium" ? chromium : webkit;
const browser = await browserType.launch();
let pass = 0;
const fails: string[] = [];

async function check(page: Page, route: string, errors: string[]) {
  await page.waitForTimeout(700);
  // String expression: tsx/esbuild would inject a __name helper into a serialized function
  const r = (await page.evaluate(`(() => {
    const main = document.querySelector("main") || document.body;
    const first = main.firstElementChild;
    let o = 1;
    for (let e = first ? (first.querySelector("h1, h2") || first) : null; e && e !== document.body; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
    return { text: main.innerText.trim().length, opacity: o, boundary: Boolean(document.querySelector('[role="alert"] h2')) };
  })()`)) as { text: number; opacity: number; boundary: boolean };
  const problems = [r.text < 40 && "blank content", r.opacity < 0.9 && `opacity ${r.opacity}`, r.boundary && "error boundary shown", errors.length && errors.join(" | ")].filter(Boolean);
  if (problems.length) fails.push(`${route}: ${problems.join(", ")}`); else pass++;
  errors.length = 0;
}

for (const [role, routes] of Object.entries(ROUTES)) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errors: string[] = [];
  // WebKit reports the live SSE stream being cut by a full-page navigation/reload; that is expected, not a bug.
  const benign = (t: string) => /api\/events/.test(t) && /access control|cancel|abort/i.test(t);
  page.on("pageerror", (e) => !benign(e.message) && errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !benign(m.text()) && errors.push(m.text()));
  if (role !== "public") {
    const res = await fetch(`${BASE}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: CREDS[role][0], password: CREDS[role][1] }) });
    const { token } = (await res.json()) as { token: string };
    await page.goto(`${BASE}/login`);
    await page.evaluate(`localStorage.setItem("cp-token", ${JSON.stringify(token)})`);
    await page.goto(`${BASE}${routes[0]}`);
    await check(page, `${role} ${routes[0]} (direct)`, errors);
    for (const route of routes) {
      await page.click(`aside nav a[href="${route}"]`); // client-side navigation, as a user does
      await check(page, `${role} ${route}`, errors);
    }
    await page.goto(`${BASE}${routes[1]}`); // deep link / reload
    await check(page, `${role} ${routes[1]} (reload)`, errors);
  } else {
    for (const route of routes) { await page.goto(`${BASE}${route}`); await check(page, `public ${route}`, errors); }
  }
  await ctx.close();
}
await browser.close();
server?.close();
console.log(`${browserType.name()} smoke: ${pass} passed, ${fails.length} failed`);
for (const f of fails) console.log(`  ✖ ${f}`);
process.exit(fails.length ? 1 : 0);
