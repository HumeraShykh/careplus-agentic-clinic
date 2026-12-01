/** FDE Workspace features: discovery, live config, agent/language toggles, staged rollout, feedback flywheel, SLA, readiness, handover. */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { startServer } from "./helpers.ts";

let s: Awaited<ReturnType<typeof startServer>>;
let patient = "", doctor = "", admin = "";
before(async () => {
  s = await startServer();
  patient = await s.login("patient@careplus.demo", "Patient@123");
  doctor = await s.login("doctor@careplus.demo", "Doctor@123");
  admin = await s.login("admin@careplus.demo", "Admin@123");
});
after(() => s.close());
const chat = (message: string, sessionId: string, token = patient) => s.api("/api/assistant/chat", { token, body: { message, sessionId } });

describe("FDE workspace", () => {
  it("is admin-only", async () => {
    assert.equal((await s.api("/api/admin/fde/config", { token: doctor })).status, 403);
  });

  it("seeds and persists the discovery board", async () => {
    const list = (await s.api("/api/admin/fde/discovery", { token: admin })).data;
    assert.ok(list.some((d: any) => d.kind === "problem" && d.data.priority === "P0"));
    assert.ok(list.some((d: any) => d.kind === "interview") && list.some((d: any) => d.kind === "workflow"));
    const r = await s.api("/api/admin/fde/discovery", { token: admin, body: { kind: "problem", data: { title: "Long queue at the lab", priority: "P2", status: "open" } } });
    const again = (await s.api("/api/admin/fde/discovery", { token: admin })).data;
    assert.ok(again.find((d: any) => d.id === r.data.id && d.data.title === "Long queue at the lab"));
  });

  it("applies clinic configuration live (name, fees, services)", async () => {
    const r = await s.api("/api/admin/fde/config", { method: "PUT", token: admin, body: { name: "CarePlus North", fees: { general: "PKR 2,900" }, services: { dental: false } } });
    assert.equal(r.status, 200);
    const c = (await s.api("/api/clinic")).data;
    assert.equal(c.clinic.name, "CarePlus North");
    assert.equal(c.services.find((x: any) => x.id === "general").feeLabel, "PKR 2,900");
    assert.ok(!c.services.some((x: any) => x.id === "dental"));
    const docs = (await s.api("/api/doctors")).data;
    assert.ok(!docs.some((d: any) => d.serviceId === "dental"));
    const fee = await chat("How much is a general checkup?", "cfg1");
    assert.match(fee.data.reply, /2,900/);
    assert.equal((await s.api("/api/admin/fde/config", { method: "PUT", token: admin, body: { email: "not-an-email" } })).status, 400);
    await s.api("/api/admin/fde/config/reset", { token: admin, body: {} });
    assert.equal((await s.api("/api/clinic")).data.clinic.name, "CarePlus Family Clinic");
  });

  it("routes to the Handoff agent when an agent is switched off, and honours languages", async () => {
    await s.api("/api/admin/fde/config", { method: "PUT", token: admin, body: { agents: { "Billing Agent": false }, languages: { ur: false } } });
    const r = await chat("How much is the Heart Check Package?", "cfg2");
    assert.ok(r.data.path.includes("Human Handoff Agent"));
    assert.ok(!r.data.path.includes("Billing Agent"));
    const u = await chat("مجھے بخار ہے", "cfg3");
    assert.match(u.data.reply, /English only/);
    await s.api("/api/admin/fde/config/reset", { token: admin, body: {} });
    assert.ok((await chat("How much is the Heart Check Package?", "cfg4")).data.path.includes("Billing Agent"));
  });

  it("stages a rollout: 0% online booking blocks the patient", async () => {
    await s.api("/api/admin/fde/flags", { method: "PUT", token: admin, body: { rollout: { onlineBooking: 0 } } });
    const flags = (await s.api("/api/flags", { token: patient })).data;
    assert.equal(flags.onlineBooking, false);
    const slots = (await s.api("/api/doctors/ayesha-rahman/slots")).data;
    const b = await s.api("/api/patient/appointments", { token: patient, body: { doctorId: "ayesha-rahman", date: slots.date, time: "23:59" } });
    assert.equal(b.status, 423);
    await s.api("/api/admin/fde/flags", { method: "PUT", token: admin, body: { rollout: { onlineBooking: 100 } } });
    assert.equal((await s.api("/api/flags", { token: patient })).data.onlineBooking, true);
  });

  it("turns feedback into a KB update and an eval case (flywheel)", async () => {
    const c = await chat("Do you offer valet parking?", "fb1");
    await s.api("/api/assistant/feedback", { token: patient, body: { traceId: c.data.traceId, value: "down", comment: "Should mention valet" } });
    const inbox = (await s.api("/api/admin/fde/feedback", { token: admin })).data.items;
    const item = inbox.find((x: any) => x.trace_id === c.data.traceId);
    assert.equal(item.status, "new");
    assert.equal(item.role, "patient");
    await s.api("/api/admin/fde/kb", { token: admin, body: { title: "Valet parking", text: "Free valet parking is available at the main entrance from 9 AM to 9 PM.", keywords: "valet parking car", feedbackId: item.id } });
    const again = await chat("Do you offer valet parking?", "fb2");
    assert.match(again.data.reply, /valet/i);
    const ev = await s.api("/api/admin/fde/evals/cases", { token: admin, body: { category: "rag", input: "Do you offer valet parking?", expect: { contains: "valet", agent: "FAQ Agent" } } });
    assert.equal(ev.status, 200);
    const run = (await s.api("/api/admin/fde/evals/run", { token: admin, body: {} })).data;
    const mine = run.results.find((r: any) => r.id === ev.data.id);
    assert.ok(mine?.pass, JSON.stringify(mine));
    assert.ok(run.passRate >= 90);
    const fb = (await s.api("/api/admin/fde/feedback", { token: admin })).data.items.find((x: any) => x.id === item.id);
    assert.equal(fb.status, "kb");
  });

  it("lets a doctor rate a routed query", async () => {
    await chat("My child has had a fever for two days", "fb3");
    const q = (await s.api("/api/doctor/queries", { token: doctor })).data.find((x: any) => x.reply);
    const r = await s.api("/api/feedback", { token: doctor, body: { queryId: q.id, rating: "up" } });
    assert.equal(r.status, 200);
    const items = (await s.api("/api/admin/fde/feedback", { token: admin })).data.items;
    assert.ok(items.some((x: any) => x.role === "doctor" && x.rating === "up"));
  });

  it("puts SLA timers on escalations", async () => {
    await chat("I have severe chest pain and my left arm is numb", "sla1");
    const sla = (await s.api("/api/admin/fde/sla", { token: admin })).data;
    const p0 = sla.pending.find((e: any) => e.kind === "urgent");
    assert.equal(p0.sla_minutes, 15);
    assert.ok(p0.due_at > p0.created_at);
    const esc = (await s.api("/api/doctor/escalations", { token: doctor })).data;
    assert.ok(esc[0].due_at);
  });

  it("reports readiness, success metrics, observability and a handover", async () => {
    const r = (await s.api("/api/admin/fde/readiness", { token: admin })).data;
    assert.ok(r.items.length >= 10 && typeof r.score === "number");
    for (const id of ["noShow", "wait", "automation", "csat"]) assert.ok(r.metrics.find((m: any) => m.id === id));
    assert.equal((await s.api("/api/admin/fde/readiness/evals", { method: "PUT", token: admin, body: { done: true } })).status, 400);
    assert.equal((await s.api("/api/admin/fde/readiness/backup", { method: "PUT", token: admin, body: { done: true } })).status, 200);
    const t = (await s.api("/api/admin/fde/traces?intent=triage", { token: admin })).data;
    assert.ok(t.items.length && t.items.every((x: any) => x.intent === "triage" && x.tokens > 0));
    assert.ok(t.summary.p95 >= t.summary.p50);
    const h = (await s.api("/api/admin/fde/handover", { token: admin })).data;
    assert.match(h.markdown, /# Handover and runbook — CarePlus Family Clinic/);
    assert.match(h.markdown, /Runbook/);
  });
});
