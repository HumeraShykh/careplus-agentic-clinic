/**
 * MCP tool catalogue — the clinic's capabilities exposed over the Model Context Protocol.
 * The same definitions are served in-process (agents), over stdio (Claude Desktop / Cursor) and over HTTP (/mcp).
 */
import { z } from "zod";
import { clinic, hours, services } from "../../src/data/clinic.ts";
import { prettyDate, prettyTime } from "../../src/shared/time.ts";
import { retrieve } from "../agents/retriever.ts";
import { clinicConfig } from "../config/clinicConfig.ts";
import { db } from "../db.ts";
import * as C from "../lib/clinic.ts";

export interface ToolDef {
  name: string;
  title: string;
  description: string;
  shape: z.ZodRawShape;
  mutates?: boolean;
  run: (args: Record<string, any>) => unknown;
}

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("Date as YYYY-MM-DD (Asia/Karachi)");
const time = z.string().regex(/^\d{2}:\d{2}$/).describe("24h time HH:MM");

const pub = (d: C.DoctorRec) => ({ id: d.id, name: d.name, specialty: d.specialty, serviceId: d.serviceId, languages: d.languages, years: d.years, nextAvailable: C.nextFreeSlot(d.id) });
const appt = (a: C.Appointment) => ({ id: a.id, doctor: a.doctor_name, doctorId: a.doctor_id, specialty: a.specialty, patient: a.patient_name, date: a.date, time: a.time, when: `${prettyDate(a.date)} at ${prettyTime(a.time)}`, status: a.status, reason: a.reason });

export const tools: ToolDef[] = [
  {
    name: "get_clinic_info",
    title: "Clinic information",
    description: "Clinic name, address, phone, opening hours, services and emergency numbers.",
    shape: {},
    run: () => ({
      name: clinic.name, address: clinic.addressLines.join(", "), phone: clinic.phoneDisplay, email: clinic.email,
      hours: hours.map((h) => ({ day: h.label, ranges: h.ranges.map((r) => `${prettyTime(r.open)}–${prettyTime(r.close)}`) })),
      services: services.map((s) => ({ id: s.id, name: s.name, fee: s.feeLabel })), emergency: clinicConfig.emergencyNumbers,
    }),
  },
  {
    name: "search_doctors",
    title: "Search doctors",
    description: "Find active doctors by name, specialty or service id (general, dental, pediatrics, gynecology, dermatology, lab).",
    shape: { query: z.string().optional().describe("Free text, e.g. 'dentist' or 'Ayesha'"), service_id: z.string().optional() },
    run: ({ query, service_id }) => {
      let list = C.listDoctors({ serviceId: service_id });
      if (query) {
        const q = String(query).toLowerCase();
        const hit = list.filter((d) => `${d.name} ${d.specialty} ${d.serviceId}`.toLowerCase().includes(q));
        if (hit.length) list = hit;
      }
      return { doctors: list.map(pub) };
    },
  },
  {
    name: "get_available_slots",
    title: "Available slots",
    description: "Free appointment slots for a doctor. If date is omitted (or fully booked), returns the next date with free slots.",
    shape: { doctor_id: z.string(), date: date.optional(), limit: z.number().int().min(1).max(40).optional() },
    run: ({ doctor_id, date: d, limit }) => {
      const doc = C.getDoctor(doctor_id);
      if (!doc) throw new C.ClinicError(`Unknown doctor ${doctor_id}`, 404);
      const f = C.freeSlots(doctor_id, d, limit ?? 8);
      return { doctor: doc.name, doctorId: doc.id, date: f?.date ?? null, prettyDate: f ? prettyDate(f.date) : null, slots: f?.times ?? [], requestedDateFull: Boolean(d && f && f.date !== d) };
    },
  },
  {
    name: "book_appointment",
    title: "Book appointment",
    description: "Book a free slot for a registered patient. Fails if the slot is taken, in the past or outside the schedule.",
    shape: { patient_id: z.string(), doctor_id: z.string(), date, time, reason: z.string().optional(), source: z.string().optional() },
    mutates: true,
    run: ({ patient_id, doctor_id, date: d, time: t, reason, source }) => appt(C.bookAppointment({ patientId: patient_id, doctorId: doctor_id, date: d, time: t, reason, source: source ?? "assistant" })),
  },
  {
    name: "list_appointments",
    title: "List appointments",
    description: "Appointments for a patient (or a doctor). Status: booked, completed or cancelled.",
    shape: { patient_id: z.string().optional(), doctor_id: z.string().optional(), status: z.enum(["booked", "completed", "cancelled"]).optional() },
    run: ({ patient_id, doctor_id, status }) => ({ appointments: C.listAppointments({ patientId: patient_id, doctorId: doctor_id, status }).map(appt) }),
  },
  {
    name: "cancel_appointment",
    title: "Cancel appointment",
    description: "Cancel an upcoming appointment by its booking id (e.g. CP-1001). The slot becomes free for other patients.",
    shape: { appointment_id: z.string(), patient_id: z.string().optional() },
    mutates: true,
    run: ({ appointment_id, patient_id }) => appt(C.cancelAppointment(String(appointment_id).toUpperCase(), patient_id)),
  },
  {
    name: "reschedule_appointment",
    title: "Reschedule appointment",
    description: "Move an upcoming appointment to another free slot with the same doctor.",
    shape: { appointment_id: z.string(), date, time, patient_id: z.string().optional() },
    mutates: true,
    run: ({ appointment_id, date: d, time: t, patient_id }) => appt(C.rescheduleAppointment(String(appointment_id).toUpperCase(), d, t, patient_id)),
  },
  {
    name: "get_lab_report",
    title: "Lab report status",
    description: "Status and summary of a lab report by id (e.g. LAB-1001), or all reports for a patient.",
    shape: { report_id: z.string().optional(), patient_id: z.string().optional() },
    run: ({ report_id, patient_id }) => {
      if (report_id) {
        const r = C.getLabReport(report_id);
        if (!r || (patient_id && r.patient_id !== patient_id)) return { found: false, report_id };
        return { found: true, id: r.id, tests: r.tests, status: r.status, summary: r.summary };
      }
      return { reports: C.listLabReports(patient_id).map((r: any) => ({ id: r.id, tests: r.tests, status: r.status, summary: r.summary })) };
    },
  },
  {
    name: "get_invoice",
    title: "Invoices",
    description: "Invoices for a patient, or a single invoice by id, with line items, total and paid status.",
    shape: { patient_id: z.string().optional(), invoice_id: z.string().optional() },
    run: ({ patient_id, invoice_id }) => {
      const all = C.listInvoices(patient_id) as any[];
      const list = invoice_id ? all.filter((i) => i.id === String(invoice_id).toUpperCase()) : all;
      return { invoices: list.map((i) => ({ id: i.id, items: i.items, total: i.total, status: i.status })), outstanding: list.filter((i) => i.status === "unpaid").reduce((s, i) => s + i.total, 0) };
    },
  },
  {
    name: "quote_fees",
    title: "Quote fees",
    description: "Consultation, procedure and lab package prices matching a free-text request.",
    shape: { query: z.string() },
    run: ({ query }) => ({ fees: C.quoteFees(String(query)), currency: "PKR", note: "Demo prices. Final fees are confirmed at the clinic." }),
  },
  {
    name: "search_knowledge_base",
    title: "Search knowledge base",
    description: "Retrieve clinic policy and FAQ passages (TF-IDF RAG) relevant to a question.",
    shape: { query: z.string(), k: z.number().int().min(1).max(5).optional() },
    run: ({ query, k }) => ({ hits: retrieve(String(query), k ?? 3).map((h) => ({ id: h.doc.id, title: h.doc.title, text: h.doc.text, score: h.score })) }),
  },
  {
    name: "create_escalation",
    title: "Escalate to a human",
    description: "Open a human-handoff ticket. kind=urgent pages the duty doctor (only a doctor can clear it); kind=callback goes to reception.",
    shape: { kind: z.enum(["urgent", "callback", "contact"]), summary: z.string(), patient_id: z.string().optional(), name: z.string().optional(), phone: z.string().optional(), risk: z.string().optional(), query_id: z.string().optional() },
    mutates: true,
    run: (a) => ({ ticketId: C.createEscalation({ kind: a.kind, summary: a.summary, patientId: a.patient_id, name: a.name, phone: a.phone, risk: a.risk, queryId: a.query_id }), status: "pending" }),
  },
  {
    name: "get_patient_profile",
    title: "Patient profile",
    description: "Basic profile (name, phone, age) and upcoming appointment count for a patient id.",
    shape: { patient_id: z.string() },
    run: ({ patient_id }) => {
      const u = db().get<{ id: string; name: string; phone: string; age: number }>("SELECT id, name, phone, age FROM users WHERE id = ? AND role = 'patient'", patient_id);
      if (!u) return { found: false };
      return { found: true, ...u, upcoming: C.listAppointments({ patientId: patient_id, status: "booked" }).length };
    },
  },
];
