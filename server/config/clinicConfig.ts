/**
 * Client-specific configuration (FDE "productize": configure, don't rewrite).
 * A new clinic changes this file + the seed roster — no code changes.
 * All values are fictional demo data.
 */
export const clinicConfig = {
  clinicId: "careplus-clifton",
  name: "CarePlus Family Clinic",
  city: "Karachi",
  timeZone: "Asia/Karachi",
  phone: "021 0000 0000",
  email: "hello@careplus.example",
  address: "Plot 14, Block C, Demo Medical Plaza, Boat Basin, Clifton, Karachi",
  slotMinutes: 20,
  bookingWindowDays: 14,
  cancellationCutoffHours: 2,
  /** Human-in-the-loop response targets in minutes (urgent = P0, callback = handoff, contact = website form). */
  slaMinutes: { urgent: 15, callback: 240, contact: 1440 } as Record<string, number>,
  emergencyNumbers: [
    { label: "Rescue 1122", tel: "1122" },
    { label: "Edhi Ambulance 115", tel: "115" },
  ],
  /** Red-flag tokens that force escalation to a doctor. Incomplete by design → HITL is mandatory. */
  redFlags: [
    "chest pain", "chest tightness", "left arm", "sweating", "can't breathe", "cannot breathe", "breathless",
    "shortness of breath", "difficulty breathing", "unconscious", "fainted", "seizure", "heavy bleeding",
    "bleeding heavily", "stroke", "face drooping", "slurred speech", "paralysis", "suicide", "kill myself",
    "overdose", "poison", "severe burn", "head injury", "blue lips", "not breathing", "severe abdominal pain",
    // multilingual tokens so Urdu / Roman Urdu messages are still caught
    "seene", "seene mein dard", "saans", "behosh", "khoon", "سینے", "سانس", "بے ہوش",
  ],
  /** Feature flags (rollout). Admin can change them at runtime; values persist in the settings table. */
  defaultFlags: {
    onlineBooking: true,
    aiAssistant: true,
    criticAgent: true,
    llmMode: false,
    labReportsPortal: true,
    assistantRolloutPercent: 100,
  },
};

export type Flags = typeof clinicConfig.defaultFlags;
