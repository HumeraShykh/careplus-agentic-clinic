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

describe("auth & roles", () => {
  it("rejects a wrong password", async () => {
    const r = await s.api("/api/auth/login", { body: { email: "patient@careplus.demo", password: "nope" } });
    assert.equal(r.status, 401);
  });
  it("returns the signed-in user", async () => {
    const r = await s.api("/api/auth/me", { token: doctor });
    assert.equal(r.data.user.role, "doctor");
    assert.equal(r.data.user.doctorId, "ayesha-rahman");
  });
  it("blocks a patient from admin routes", async () => {
    assert.equal((await s.api("/api/admin/doctors", { token: patient })).status, 403);
    assert.equal((await s.api("/api/doctor/overview")).status, 401);
  });
  it("registers a new patient", async () => {
    const r = await s.api("/api/auth/register", { body: { name: "Test Patient", email: "new@careplus.demo", password: "Secret123", phone: "03001112233" } });
    assert.equal(r.status, 200);
    assert.equal(r.data.user.role, "patient");
  });
});

describe("patient → doctor booking flow", () => {
  let apptId = "";
  let date = "", time = "";
  it("lists real free slots", async () => {
    const r = await s.api("/api/doctors");
    const ayesha = r.data.find((d: any) => d.id === "ayesha-rahman");
    assert.ok(ayesha.nextAvailable, "doctor has availability");
    date = ayesha.nextAvailable.date;
    time = ayesha.nextAvailable.time;
    const slots = await s.api(`/api/doctors/ayesha-rahman/slots?date=${date}`);
    assert.equal(slots.data.slots.find((x: any) => x.time === time).status, "free");
  });
  it("patient books → appears on the doctor's schedule", async () => {
    const b = await s.api("/api/patient/appointments", { token: patient, body: { doctorId: "ayesha-rahman", date, time, reason: "Test visit" } });
    assert.equal(b.status, 200);
    apptId = b.data.id;
    const d = await s.api(`/api/doctor/appointments?date=${date}`, { token: doctor });
    assert.ok(d.data.some((a: any) => a.id === apptId && a.patient_name === "Sana Ahmed"));
  });
  it("prevents double booking the same slot", async () => {
    const b = await s.api("/api/patient/appointments", { token: patient, body: { doctorId: "ayesha-rahman", date, time } });
    assert.equal(b.status, 409);
  });
  it("doctor blocks a slot → patients can no longer book it", async () => {
    const free = (await s.api(`/api/doctors/ayesha-rahman/slots?date=${date}`)).data.slots.find((x: any) => x.status === "free");
    await s.api("/api/doctor/block", { token: doctor, body: { date, time: free.time, blocked: true } });
    const after = (await s.api(`/api/doctors/ayesha-rahman/slots?date=${date}`)).data.slots.find((x: any) => x.time === free.time);
    assert.equal(after.status, "blocked");
    const b = await s.api("/api/patient/appointments", { token: patient, body: { doctorId: "ayesha-rahman", date, time: free.time } });
    assert.equal(b.status, 409);
  });
  it("patient reschedules then doctor completes with notes → invoice + lab order", async () => {
    const free = (await s.api(`/api/doctors/ayesha-rahman/slots?date=${date}`)).data.slots.find((x: any) => x.status === "free");
    const r = await s.api(`/api/patient/appointments/${apptId}/reschedule`, { token: patient, body: { date, time: free.time } });
    assert.equal(r.data.time, free.time);
    const c = await s.api(`/api/doctor/appointments/${apptId}/complete`, { token: doctor, body: { notes: "Stable", prescription: "Rest", labTests: ["CBC"] } });
    assert.equal(c.data.status, "completed");
    const inv = await s.api("/api/patient/invoices", { token: patient });
    assert.ok(inv.data.some((i: any) => i.appointment_id === apptId && i.total === 3300));
    const labs = await s.api("/api/patient/labs", { token: patient });
    assert.ok(labs.data.some((l: any) => l.appointment_id === apptId));
  });
  it("patient pays an invoice", async () => {
    const r = await s.api("/api/patient/invoices/INV-2002/pay", { token: patient, body: {} });
    assert.equal(r.status, 200);
  });
});

describe("assistant → doctor dashboard + HITL", () => {
  it("urgent chat creates a P0 escalation only a doctor can clear", async () => {
    const r = await s.api("/api/assistant/chat", { token: patient, body: { message: "I have chest pain and shortness of breath", sessionId: "t1" } });
    assert.equal(r.data.risk, "escalate");
    const ticket = r.data.ticketId;
    const q = await s.api("/api/doctor/queries", { token: doctor });
    assert.ok(q.data.some((x: any) => x.id === r.data.queryId && x.risk === "escalate"));
    const denied = await s.api(`/api/escalations/${ticket}/decide`, { token: admin, body: { decision: "send_er" } });
    assert.equal(denied.status, 403);
    const ok = await s.api(`/api/escalations/${ticket}/decide`, { token: doctor, body: { decision: "send_er", note: "Called patient" } });
    assert.equal(ok.status, 200);
  });
  it("assistant books via MCP and the doctor sees it", async () => {
    await s.api("/api/assistant/chat", { token: patient, body: { message: "Book an appointment with Dr. Ayesha Rahman", sessionId: "t2" } });
    const r = await s.api("/api/assistant/chat", { token: patient, body: { message: "The first one please", sessionId: "t2" } });
    assert.match(r.data.reply, /Booking ID: CP-/);
    assert.ok(r.data.steps.some((x: any) => x.kind === "action" && x.tool === "book_appointment"));
    const d = await s.api("/api/doctor/appointments", { token: doctor });
    assert.ok(d.data.some((a: any) => a.id === r.data.booked && a.source === "assistant"));
  });
  it("admin sees traces, MCP tools, analytics and can run evals", async () => {
    const t = await s.api("/api/admin/traces", { token: admin });
    assert.ok(t.data.length >= 2);
    const tools = await s.api("/api/admin/mcp/tools", { token: admin });
    assert.ok(tools.data.some((x: any) => x.name === "book_appointment" && x.calls > 0));
    const a = await s.api("/api/admin/analytics", { token: admin });
    assert.ok(a.data.kpis.conversations >= 2);
    const e = await s.api("/api/admin/evals/run", { token: admin, body: {} });
    assert.ok(e.data.passRate >= 90);
  });
  it("feature flag pauses online booking", async () => {
    await s.api("/api/admin/settings", { method: "PUT", token: admin, body: { flags: { onlineBooking: false } } });
    const free = (await s.api("/api/doctors")).data.find((d: any) => d.nextAvailable);
    const b = await s.api("/api/patient/appointments", { token: patient, body: { doctorId: free.id, ...free.nextAvailable } });
    assert.equal(b.status, 423);
    await s.api("/api/admin/settings", { method: "PUT", token: admin, body: { flags: { onlineBooking: true } } });
  });
  it("admin doctor CRUD", async () => {
    const c = await s.api("/api/admin/doctors", { token: admin, body: { name: "Dr. Test Person", specialty: "General Physician", serviceId: "general" } });
    assert.equal(c.status, 200);
    const u = await s.api(`/api/admin/doctors/${c.data.id}`, { method: "PUT", token: admin, body: { years: 5 } });
    assert.equal(u.data.years, 5);
    const del = await s.api(`/api/admin/doctors/${c.data.id}`, { method: "DELETE", token: admin });
    assert.ok(del.data.deleted);
  });
  it("contact form lands in the admin handoff queue", async () => {
    const r = await s.api("/api/contact", { body: { name: "Visitor", phone: "03001231234", message: "Please call me about fees" } });
    const q = await s.api("/api/admin/escalations", { token: admin });
    assert.ok(q.data.some((e: any) => e.id === r.data.ticketId && e.kind === "contact"));
  });
});

describe("MCP over HTTP", () => {
  it("lists tools via Streamable HTTP", async () => {
    const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
    const { StreamableHTTPClientTransport } = await import("@modelcontextprotocol/sdk/client/streamableHttp.js");
    const c = new Client({ name: "test", version: "1.0.0" });
    await c.connect(new StreamableHTTPClientTransport(new URL(`${s.base}/mcp`)));
    const { tools } = await c.listTools();
    assert.equal(tools.length, 5);
    assert.ok(!tools.some(t => t.name === "get_lab_report" || t.name === "cancel_appointment"));
    const r: any = await c.callTool({ name: "search_doctors", arguments: { query: "dent" } });
    assert.match(r.content[0].text, /Hassan Qureshi/);
    await c.close();
  });
});
