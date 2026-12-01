/** Demo seed: doctors, demo logins, sample appointments, lab reports and invoices (all fictional). */
import { doctors as rosterDoctors } from "../src/data/clinic.ts";
import { addDays, dayKeyOf, karachiNow } from "../src/shared/time.ts";
import { clinicConfig } from "./config/clinicConfig.ts";
import { Db, db, openDb, withDb } from "./db.ts";
import { hashPassword } from "./lib/auth.ts";

export const DEMO = {
  patient: { email: "patient@careplus.demo", password: "Patient@123", name: "Sana Ahmed" },
  doctor: { email: "doctor@careplus.demo", password: "Doctor@123", name: "Dr. Ayesha Rahman" },
  admin: { email: "admin@careplus.demo", password: "Admin@123", name: "Clinic Administrator" },
};

const hashCache = new Map<string, string>();
const cachedHash = (pw: string) => hashCache.get(pw) ?? (hashCache.set(pw, hashPassword(pw)), hashCache.get(pw)!);

export function seed(d: Db) {
  withDb(d, () => {
    const now = Date.now();
    for (const doc of rosterDoctors)
      db().run(
        "INSERT OR IGNORE INTO doctors (id, name, specialty, service_id, credentials, years, languages, bio, avatar, active, shifts) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)",
        doc.id, doc.name, doc.specialty, doc.serviceId, doc.credentials.replace(/\s*—\s*demo credentials/i, ""), doc.years, JSON.stringify(doc.languages), doc.bio, doc.avatar, JSON.stringify(doc.shifts),
      );
    const addUser = (id: string, role: string, u: { email: string; password: string; name: string }, phone: string | null, age: number | null, doctorId: string | null) =>
      db().run("INSERT OR IGNORE INTO users (id, role, name, email, password_hash, phone, age, doctor_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        id, role, u.name, u.email, cachedHash(u.password), phone, age, doctorId, now);
    addUser("u-patient", "patient", DEMO.patient, "03001234567", 34, null);
    addUser("u-patient2", "patient", { email: "bilal@careplus.demo", password: "Patient@123", name: "Bilal Khan" }, "03007654321", 52, null);
    addUser("u-patient3", "patient", { email: "maria@careplus.demo", password: "Patient@123", name: "Maria D'Souza" }, "03211112222", 28, null);
    addUser("u-doctor", "doctor", DEMO.doctor, "02100000001", null, "ayesha-rahman");
    for (const doc of rosterDoctors.filter((x) => x.id !== "ayesha-rahman"))
      addUser(`u-${doc.id}`, "doctor", { email: `${doc.id.split("-")[0]}@careplus.demo`, password: "Doctor@123", name: doc.name }, null, null, doc.id);
    addUser("u-admin", "admin", DEMO.admin, "02100000000", null, null);

    // sample appointments relative to "today" in Karachi time, placed on real shift slots
    const today = karachiNow().iso;
    const shiftStart = (doctorId: string, date: string, offset: number) => {
      const doc = rosterDoctors.find((x) => x.id === doctorId)!;
      const s = doc.shifts.find((x) => x.day === dayKeyOf(date));
      if (!s) return null;
      const [h, m] = s.ranges[0].open.split(":").map(Number);
      const t = h * 60 + m + offset * clinicConfig.slotMinutes;
      return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
    };
    const firstDay = (doctorId: string, from: number) => {
      for (let i = from; i < from + 7; i++) if (shiftStart(doctorId, addDays(today, i), 0)) return addDays(today, i);
      return addDays(today, from);
    };
    const sample: [string, string, string, number, number, string, string][] = [
      ["CP-1001", "u-patient", "ayesha-rahman", 1, 2, "Annual checkup and blood pressure review", "booked"],
      ["CP-1002", "u-patient2", "ayesha-rahman", 1, 4, "Diabetes follow-up", "booked"],
      ["CP-1003", "u-patient3", "ayesha-rahman", 2, 1, "Persistent cough for one week", "booked"],
      ["CP-1004", "u-patient", "hassan-qureshi", 3, 0, "Dental cleaning", "booked"],
      ["CP-0990", "u-patient", "ayesha-rahman", -7, 3, "Fever and body aches", "completed"],
    ];
    for (const [id, pid, did, dayOffset, slot, reason, status] of sample) {
      const date = dayOffset < 0 ? addDays(today, dayOffset) : firstDay(did, dayOffset);
      const time = shiftStart(did, date, slot) ?? "10:00";
      db().run(
        "INSERT OR IGNORE INTO appointments (id, patient_id, doctor_id, date, time, reason, status, source, notes, prescription, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'portal', ?, ?, ?, ?)",
        id, pid, did, date, time, reason, status,
        status === "completed" ? "Viral fever, resolving. Advised fluids and rest. Review if fever persists beyond 3 days." : null,
        status === "completed" ? "Paracetamol 500 mg — as advised by the doctor" : null, now - 86400000 * 8, now - 86400000 * 7,
      );
    }
    db().run("INSERT OR IGNORE INTO invoices (id, patient_id, appointment_id, items, total, status, created_at) VALUES ('INV-2001', 'u-patient', 'CP-0990', ?, 3300, 'paid', ?)",
      JSON.stringify([{ item: "General Checkup consultation — Dr. Ayesha Rahman", amount: 2500 }, { item: "Lab: CBC", amount: 800 }]), now - 86400000 * 7);
    db().run("INSERT OR IGNORE INTO invoices (id, patient_id, appointment_id, items, total, status, created_at) VALUES ('INV-2002', 'u-patient', NULL, ?, 1600, 'unpaid', ?)",
      JSON.stringify([{ item: "Lab: Lipid profile", amount: 1600 }]), now - 86400000 * 2);
    db().run("INSERT OR IGNORE INTO lab_reports (id, patient_id, appointment_id, tests, status, summary, created_at) VALUES ('LAB-1001', 'u-patient', 'CP-0990', ?, 'Ready', ?, ?)",
      JSON.stringify(["CBC"]), "All values within the normal reference range. Reviewed by Dr. Ayesha Rahman.", now - 86400000 * 7);
    db().run("INSERT OR IGNORE INTO lab_reports (id, patient_id, appointment_id, tests, status, summary, created_at) VALUES ('LAB-1002', 'u-patient', NULL, ?, 'Processing', NULL, ?)",
      JSON.stringify(["Lipid profile"]), now - 86400000 * 2);
    db().run("INSERT OR IGNORE INTO queries (id, patient_id, doctor_id, service_id, text, reply, agent, intent, risk, status, created_at) VALUES ('Q-1001', 'u-patient3', 'ayesha-rahman', 'general', ?, ?, 'Triage Agent', 'triage', 'medium', 'open', ?)",
      "I have had a dry cough and mild fever for a week. Should I come in?", "Routed to General Medicine. Earliest appointment offered.", now - 3600000 * 5);
    db().run("INSERT OR IGNORE INTO settings (key, value) VALUES ('flags', ?)", JSON.stringify(clinicConfig.defaultFlags));
  });
}

export function isEmpty(d: Db) {
  return withDb(d, () => (db().get<{ n: number }>("SELECT COUNT(*) n FROM users")?.n ?? 0) === 0);
}

// CLI: `npm run seed` → reset and reseed the local database
if (process.argv[1]?.endsWith("seed.ts")) {
  const path = process.env.DB_PATH ?? "./data/careplus.db";
  const d = openDb(path);
  if (process.argv.includes("--reset"))
    for (const t of ["users", "sessions", "doctors", "blocked_slots", "appointments", "queries", "escalations", "lab_reports", "invoices", "traces", "mcp_calls", "memory", "settings", "eval_runs"])
      d.run(`DELETE FROM ${t}`);
  seed(d);
  console.log(`Seeded ${path}`);
}
