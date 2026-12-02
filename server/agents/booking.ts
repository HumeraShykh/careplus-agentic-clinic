/**
 * Booking Agent (with doctor matching) and Scheduler Agent (manage existing appointments).
 * All reads/writes go through MCP tools: search_doctors, get_available_slots, book_appointment,
 * list_appointments, cancel_appointment, reschedule_appointment.
 */
import { clinic } from "../../src/data/clinic.ts";
import { prettyDate, prettyTime, toMin } from "../../src/shared/time.ts";
import { normalise, say } from "./language.ts";
import type { Agent, Ctx } from "./types.ts";
import { detectService, parseDate, parseTime, partOfDay, think, useTool } from "./util.ts";

interface Doc { id: string; name: string; specialty: string; serviceId: string; nextAvailable: { date: string; time: string } | null }

async function matchDoctor(ctx: Ctx, agent: string): Promise<Doc | null> {
  const all = (await useTool<{ doctors: Doc[] }>(ctx, agent, "search_doctors", {})).data?.doctors ?? [];
  const t = ctx.input.toLowerCase();
  const byName = all.find((d) => d.name.toLowerCase().replace("dr. ", "").split(" ").some((n) => n.length > 2 && new RegExp(`\\b${n}\\b`).test(t)));
  if (byName) {
    think(ctx, agent, `Patient named ${byName.name}.`);
    return byName;
  }
  const service = ctx.serviceId ?? detectService(normalise(ctx.input));
  if (!service && ctx.memory.lastDoctorId) {
    const d = all.find((x) => x.id === ctx.memory.lastDoctorId);
    if (d) return (think(ctx, agent, `Using remembered doctor ${d.name}.`), d);
  }
  const pool = all.filter((d) => d.serviceId === (service ?? "general"));
  const pick = (pool.length ? pool : all).filter((d) => d.nextAvailable).sort((a, b) => `${a.nextAvailable!.date}${a.nextAvailable!.time}`.localeCompare(`${b.nextAvailable!.date}${b.nextAvailable!.time}`))[0];
  if (pick) think(ctx, agent, `Doctor matching: service=${service ?? "general"} → ${pick.name} (earliest availability).`);
  return pick ?? null;
}

export const bookingAgent: Agent = {
  name: "Booking Agent",
  role: "Matches the right doctor, finds real free slots and books them for signed-in patients.",
  instructions: "Never book when triage blocked it. Offer real slots from get_available_slots; book only an explicit time for a signed-in patient; confirm with the booking ID.",
  tools: ["search_doctors", "get_available_slots", "book_appointment"],
  handoffs: ["Human Handoff Agent"],
  async run(ctx) {
    if (ctx.blocked) return { text: say(ctx.lang, { en: "I have not booked a routine appointment because your symptoms need urgent attention first." }) };
    if (!ctx.flags.onlineBooking)
      return { text: `Online booking is temporarily paused. Please call reception on ${clinic.phoneDisplay} and the team will book you in.` };

    const offered = ctx.memory.offered;
    const followUp = offered && !parseDate(normalise(ctx.input)) && (parseTime(ctx.input) || /\b(first|earliest|yes|ok|okay|confirm|book it|that one)\b/i.test(ctx.input)) && !/\bdr\.?\s/i.test(ctx.input);
    let doctorId: string;
    let doctorName: string;
    let date: string | undefined;
    if (followUp && offered) {
      doctorId = offered.doctorId;
      date = offered.date;
      doctorName = "";
      think(ctx, this.name, `Follow-up on previously offered slots (${offered.date}).`);
    } else {
      const doc = await matchDoctor(ctx, this.name);
      if (!doc) return { text: "I couldn't find an available doctor in the next two weeks. I'll ask reception to call you.", handoff: "Human Handoff Agent" };
      doctorId = doc.id;
      doctorName = doc.name;
      date = parseDate(normalise(ctx.input));
    }
    ctx.doctorId = doctorId;
    ctx.memory.lastDoctorId = doctorId;

    const s = await useTool<{ doctor: string; date: string | null; prettyDate: string; slots: string[]; requestedDateFull: boolean }>(ctx, this.name, "get_available_slots", { doctor_id: doctorId, date, limit: 40 });
    if (!s.ok || !s.data?.date) return { text: "That doctor has no free slots in the next two weeks. I'll ask reception to call you.", handoff: "Human Handoff Agent" };
    doctorName ||= s.data.doctor;
    let slots = s.data.slots;
    const pod = partOfDay(ctx.input);
    if (pod) {
      const f = slots.filter((x) => (pod === "morning" ? toMin(x) < 720 : pod === "afternoon" ? toMin(x) >= 720 && toMin(x) < 1020 : toMin(x) >= 1020));
      if (f.length) slots = f;
    }
    let wanted = parseTime(ctx.input);
    if (!wanted && followUp && /\b(first|earliest|yes|ok|okay|confirm|book it|that one)\b/i.test(ctx.input)) wanted = slots[0];
    const patient = ctx.user?.role === "patient" ? ctx.user : null;
    const note = s.data.requestedDateFull && date ? `${doctorName} has no free time on ${prettyDate(date)}. ` : "";

    const explicit = /\b(book|reserve|confirm|schedule)\b/i.test(ctx.input) || Boolean(followUp);
    const negated = /\b(don.t|do not|not|never|no need)\b/i.test(ctx.input);
    if (wanted && slots.includes(wanted) && patient && explicit && !negated && !s.data.requestedDateFull) {
      const b = await useTool<{ id: string; when: string; doctor: string }>(ctx, this.name, "book_appointment", {
        patient_id: patient.id, doctor_id: doctorId, date: s.data.date, time: wanted, reason: ctx.input.slice(0, 200), source: "assistant",
      });
      if (b.ok && b.data) {
        ctx.booked = b.data.id;
        ctx.memory.offered = undefined;
        ctx.artifacts.push({ type: "booking", id: b.data.id, doctor: b.data.doctor, when: b.data.when });
        return { text: `${note}Your appointment is confirmed with ${b.data.doctor} on ${b.data.when}. Booking ID: ${b.data.id}. You can view, reschedule or cancel it under My appointments.` };
      }
      ctx.grounded = true;
    }
    const shown = slots.slice(0, 8);
    ctx.memory.offered = { doctorId, date: s.data.date, slots: shown };
    ctx.artifacts.push({ type: "slots", doctorId, doctor: doctorName, date: s.data.date, prettyDate: s.data.prettyDate, slots: shown, canBook: Boolean(patient) });
    const unavailable = wanted && !slots.includes(wanted) ? `${prettyTime(wanted)} is not available. ` : "";
    if (!patient) ctx.artifacts.push({ type: "signin" });
    return {
      text: `${note}${unavailable}${doctorName} has these free times on ${s.data.prettyDate}: ${shown.map(prettyTime).join(", ")}. ${
        patient ? "Choose a time and I'll confirm it." : "Please sign in to the patient portal to confirm a booking."}`,
    };
  },
};

export const schedulerAgent: Agent = {
  name: "Scheduler Agent",
  role: "Shows, cancels and reschedules a patient's existing appointments.",
  instructions: "Require a signed-in patient. Destructive actions need the booking ID (explicit confirmation). Offer real slots for rescheduling.",
  tools: ["list_appointments", "cancel_appointment", "reschedule_appointment", "get_available_slots"],
  handoffs: ["Booking Agent"],
  async run(ctx) {
    const patient = ctx.user?.role === "patient" ? ctx.user : null;
    if (!patient) {
      ctx.artifacts.push({ type: "signin" });
      return { text: "Please sign in to the patient portal to view, cancel or reschedule your appointments." };
    }
    const t = ctx.input.toLowerCase();
    const id = ctx.input.match(/\bCP-[A-Z0-9]{4,5}\b/i)?.[0].toUpperCase();
    const list = await useTool<{ appointments: { id: string; doctor: string; doctorId: string; when: string; status: string; date: string }[] }>(ctx, this.name, "list_appointments", { patient_id: patient.id, status: "booked" });
    const upcoming = list.data?.appointments ?? [];
    const show = () => ctx.artifacts.push({ type: "appointments", items: upcoming.map((a) => ({ id: a.id, doctor: a.doctor, when: a.when, status: a.status })) });

    if (/cancel/.test(t) && !/\b(how|policy|don.t|do not|not|never)\b/.test(t)) {
      if (!id) {
        show();
        if (!upcoming.length) return { text: "You have no upcoming appointments to cancel." };
        return { text: `To confirm, reply with the booking ID, for example "cancel ${upcoming[0].id}". You can also cancel from My appointments.` };
      }
      const r = await useTool<{ id: string; when: string; doctor: string }>(ctx, this.name, "cancel_appointment", { appointment_id: id, patient_id: patient.id });
      return { text: r.ok ? `Appointment ${id} with ${r.data.doctor} on ${r.data.when} has been cancelled. The slot is now free for other patients.` : `I couldn't cancel ${id}: ${r.error}` };
    }
    if (/reschedul|postpone|move|change/.test(t) && !/\b(how|policy|don.t|do not|not|never)\b/.test(t)) {
      const appt = upcoming.find((a) => a.id === id) ?? (upcoming.length === 1 ? upcoming[0] : undefined);
      if (!appt) {
        show();
        return { text: upcoming.length ? "Which appointment would you like to move? Reply with its booking ID and the new day, for example \"reschedule CP-1001 to tomorrow 10:00\"." : "You have no upcoming appointments to reschedule." };
      }
      const date = parseDate(normalise(ctx.input));
      const time = parseTime(ctx.input);
      if (date && time) {
        const r = await useTool<{ when: string }>(ctx, this.name, "reschedule_appointment", { appointment_id: appt.id, date, time, patient_id: patient.id });
        if (r.ok) return { text: `Done. ${appt.id} with ${appt.doctor} is now on ${r.data.when}.` };
      }
      const s = await useTool<{ date: string; prettyDate: string; slots: string[]; doctor: string }>(ctx, this.name, "get_available_slots", { doctor_id: appt.doctorId, date: date ?? appt.date });
      if (!s.data?.date) return { text: "There are no free slots to move this appointment to in the next two weeks." };
      ctx.artifacts.push({ type: "slots", doctorId: appt.doctorId, doctor: s.data.doctor, date: s.data.date, prettyDate: s.data.prettyDate, slots: s.data.slots, canBook: false, appointmentId: appt.id });
      return { text: `${s.data.doctor} has free times on ${s.data.prettyDate}: ${s.data.slots.map(prettyTime).join(", ")}. Reply "reschedule ${appt.id} to ${s.data.date} ${s.data.slots[0]}" to confirm, or use My appointments.` };
    }
    show();
    return { text: upcoming.length ? `You have ${upcoming.length} upcoming appointment${upcoming.length > 1 ? "s" : ""}: ${upcoming.map((a) => `${a.id} with ${a.doctor} on ${a.when}`).join("; ")}.` : "You have no upcoming appointments. Would you like me to find a slot?" };
  },
};
