/**
 * Mock content for CarePlus Family Clinic, version 2 (FDE upgrade).
 * Every person, phone number, fee, and address is fictional.
 * This module is React-free so a later version can reuse it
 * for agents, booking, and dashboards.
 */
import type {
  BookingStep,
  ContactSubject,
  DayHours,
  Doctor,
  FaqItem,
  NavLink,
  Service,
  SocialLink,
  Stat,
  Testimonial,
} from "../types/clinic.ts";

export const clinic = {
  name: "CarePlus Family Clinic",
  shortName: "CarePlus",
  neighborhood: "Clifton",
  city: "Karachi",
  tagline: "Care for the whole family, under one roof.",
  lede: "Checkups, dental care, children’s health, women’s health, skin, and lab tests. One front desk. One phone number.",
  phoneDisplay: "021 0000 0000",
  phoneTel: "+922100000000",
  whatsappDisplay: "0300 0000000",
  whatsappTel: "+923000000000",
  whatsappPrefill: "Hello CarePlus reception, I would like to ask about an appointment.",
  emergencyDisplay: "021 111 000 111",
  emergencyTel: "+9221111000111",
  email: "hello@careplus.example",
  addressLines: ["Plot 14, Block C", "Demo Medical Plaza", "Boat Basin, Clifton", "Karachi, Pakistan"],
  timeZone: "Asia/Karachi",
};

export const bookingPolicy = {
  // V1 → V2: each V1 limit fixed by the FDE slice.
  channel: "online+ai+phone" as const,
  onlineBooking: true,
  afterHoursCoverage: true, // AI receptionist 24/7
  timings: "live-roster" as const,
  contactForm: "ticket" as const, // lands in the Admin HITL queue
};

export const navLinks: NavLink[] = [
  { id: "home", label: "Home" },
  { id: "agents", label: "Agents" },
  { id: "doctors", label: "Doctors" },
  { id: "book", label: "Book" },
];

export const footerLinks: NavLink[] = [
  ...navLinks,
  { id: "services", label: "Services" },
  { id: "contact", label: "Contact" },
  { id: "stories", label: "Stories" },
  { id: "faq", label: "FAQ" },
];

export const hours: DayHours[] = [
  {
    key: "mon",
    label: "Monday",
    shortLabel: "Mon",
    ranges: [
      { open: "09:00", close: "13:00" },
      { open: "17:00", close: "21:00" },
    ],
  },
  {
    key: "tue",
    label: "Tuesday",
    shortLabel: "Tue",
    ranges: [
      { open: "09:00", close: "13:00" },
      { open: "17:00", close: "21:00" },
    ],
  },
  {
    key: "wed",
    label: "Wednesday",
    shortLabel: "Wed",
    ranges: [
      { open: "09:00", close: "13:00" },
      { open: "17:00", close: "21:00" },
    ],
  },
  {
    key: "thu",
    label: "Thursday",
    shortLabel: "Thu",
    ranges: [
      { open: "09:00", close: "13:00" },
      { open: "17:00", close: "21:00" },
    ],
  },
  {
    key: "fri",
    label: "Friday",
    shortLabel: "Fri",
    ranges: [
      { open: "09:00", close: "12:30" },
      { open: "17:00", close: "21:00" },
    ],
  },
  {
    key: "sat",
    label: "Saturday",
    shortLabel: "Sat",
    ranges: [
      { open: "10:00", close: "14:00" },
      { open: "17:00", close: "20:00" },
    ],
  },
  {
    key: "sun",
    label: "Sunday",
    shortLabel: "Sun",
    ranges: [{ open: "10:00", close: "14:00" }],
  },
];

export const stats: Stat[] = [
  { id: "years", value: 18, label: "Years in Clifton" },
  { id: "visits", value: 42000, label: "Visits a year" },
  { id: "doctors", value: 8, label: "Doctors on the roster" },
];

export const about = {
  eyebrow: "About the clinic",
  title: "A neighbourhood clinic with modern, connected care.",
  paragraphs: [
    "CarePlus has served families in Clifton for nearly two decades. Our doctors see adults, children and expectant mothers, with dental, dermatology and on-site laboratory services under one roof.",
    "Our patient portal lets you book, reschedule and review your visits at any time, and every booking appears instantly on your doctor's schedule.",
  ],
  missionTitle: "Our commitment",
  mission: "Unhurried consultations, transparent fees and clear follow-up — with technology that supports our team, never replaces it.",
};

export const bookingSteps: BookingStep[] = [
  { title: "Choose your doctor", body: "Browse our specialists and see each doctor's next available appointment in real time." },
  { title: "Pick a time that suits you", body: "Select a free slot from the live schedule. You receive a booking ID immediately, and the slot is reserved for you." },
  { title: "Visit and follow up", body: "Notes, prescriptions, lab reports and invoices appear in your patient portal after the consultation." },
];

export const services: Service[] = [
  {
    id: "general",
    name: "General Checkup",
    summary: "An adult visit for vitals, a history, and a written plan.",
    feeLabel: "PKR 2,500",
    duration: "20–30 minutes",
    icon: "stethoscope",
    tint: "brand",
    includes: [
      "Blood pressure, pulse, temperature, and weight",
      "History and a focused examination",
      "Written advice you take home",
    ],
    prepare: [
      "Bring earlier reports and a list of medicines",
      "Arrive 10 minutes early so the desk can open a file",
    ],
    fees: [{ item: "Consultation", amount: "PKR 2,500" }],
  },
  {
    id: "dental",
    name: "Dental",
    summary: "An exam, a written plan, and common chair-side care.",
    feeLabel: "From PKR 2,000",
    duration: "20–45 minutes",
    icon: "dental",
    tint: "sea",
    includes: [
      "Dental exam and a treatment plan",
      "Scaling and simple fillings when they are scheduled",
      "The fee is quoted before treatment starts",
    ],
    prepare: [
      "Tell reception if you are in pain so they can look for an earlier call-back",
      "No fasting is required",
    ],
    fees: [
      { item: "Consultation", amount: "PKR 2,000" },
      { item: "Scaling", amount: "PKR 4,500" },
      { item: "Simple filling", amount: "PKR 3,500" },
    ],
  },
  {
    id: "pediatrics",
    name: "Pediatrics",
    summary: "Well-child and illness visits for infants and children.",
    feeLabel: "PKR 2,800",
    duration: "20–30 minutes",
    icon: "pediatrics",
    tint: "accent",
    includes: [
      "Growth check and vaccination advice",
      "Illness visits, including fever and breathing concerns",
      "A plan explained to the parent or guardian",
    ],
    prepare: ["Bring the child’s vaccination card", "Call ahead — the website cannot hold a pediatric slot"],
    fees: [{ item: "Consultation", amount: "PKR 2,800" }],
  },
  {
    id: "gynecology",
    name: "Gynecology",
    summary: "Women’s health consults, including antenatal advice.",
    feeLabel: "PKR 3,200",
    duration: "25–35 minutes",
    icon: "gynecology",
    tint: "accent",
    includes: [
      "History and an examination when one is needed",
      "Antenatal counselling",
      "A clear next step before you leave",
    ],
    prepare: ["Bring prior ultrasound or lab reports", "Book online or by phone"],
    fees: [{ item: "Consultation", amount: "PKR 3,200" }],
  },
  {
    id: "lab",
    name: "Lab Tests",
    summary: "Common blood tests collected on site. Reports are picked up at the desk.",
    feeLabel: "From PKR 800",
    duration: "About 10 minutes",
    icon: "lab",
    tint: "sea",
    includes: [
      "CBC, fasting glucose, and a lipid profile",
      "A printed report collected from reception",
      "A doctor can review the report if you book a checkup",
    ],
    prepare: ["Ask reception which tests need fasting", "Bring a photo ID. Reports appear in your patient portal when ready."],
    fees: [
      { item: "CBC", amount: "PKR 800" },
      { item: "Fasting glucose", amount: "PKR 450" },
      { item: "Lipid profile", amount: "PKR 1,600" },
    ],
  },
  {
    id: "dermatology",
    name: "Dermatology",
    summary: "Skin, hair, and rash consults with a written plan.",
    feeLabel: "PKR 3,000",
    duration: "20 minutes",
    icon: "dermatology",
    tint: "brand",
    includes: [
      "Skin or hair examination",
      "A treatment plan and when to return",
      "Procedures only after they are explained in person",
    ],
    prepare: ["Come with a clean face if the concern is facial", "Call and ask for dermatology"],
    fees: [{ item: "Consultation", amount: "PKR 3,000" }],
  },
];

export const specialties = [
  "General Physician",
  "Dentistry",
  "Pediatrics",
  "Gynecology",
  "Dermatology",
  "Pathology",
] as const;

export const doctors: Doctor[] = [
  {
    id: "ayesha-rahman",
    name: "Dr. Ayesha Rahman",
    specialty: "General Physician",
    serviceId: "general",
    credentials: "MBBS, FCPS (Medicine) — demo credentials",
    years: 14,
    languages: ["Urdu", "English"],
    bio: "Sees adults for checkups, blood pressure, and diabetes follow-up. Most of her clinics are weekday mornings.",
    focus: ["Checkups", "Blood pressure", "Diabetes"],
    avatar: "ayesha",
    shifts: [
      { day: "mon", ranges: [{ open: "09:00", close: "13:00" }] },
      { day: "tue", ranges: [{ open: "09:00", close: "13:00" }] },
      { day: "thu", ranges: [{ open: "09:00", close: "13:00" }] },
      { day: "sat", ranges: [{ open: "10:00", close: "14:00" }] },
    ],
  },
  {
    id: "hassan-qureshi",
    name: "Dr. Hassan Qureshi",
    specialty: "Dentistry",
    serviceId: "dental",
    credentials: "BDS — demo credentials",
    years: 11,
    languages: ["Urdu", "English"],
    bio: "Handles dental exams, scaling, and straightforward fillings. He writes the plan down before any further visit.",
    focus: ["Dental exams", "Scaling", "Fillings"],
    avatar: "hassan",
    shifts: [
      { day: "mon", ranges: [{ open: "17:00", close: "21:00" }] },
      { day: "wed", ranges: [{ open: "17:00", close: "21:00" }] },
      { day: "fri", ranges: [{ open: "09:00", close: "12:30" }] },
      { day: "sat", ranges: [{ open: "17:00", close: "20:00" }] },
    ],
  },
  {
    id: "sara-malik",
    name: "Dr. Sara Malik",
    specialty: "Pediatrics",
    serviceId: "pediatrics",
    credentials: "MBBS, DCH — demo credentials",
    years: 9,
    languages: ["Urdu", "English"],
    bio: "Sees infants and children for well-child visits and common illness. Parents are asked to call so the desk can space the visits.",
    focus: ["Well-child visits", "Fever", "Asthma plans"],
    avatar: "sara",
    shifts: [
      { day: "tue", ranges: [{ open: "09:00", close: "13:00" }] },
      { day: "thu", ranges: [{ open: "17:00", close: "21:00" }] },
      { day: "sat", ranges: [{ open: "10:00", close: "14:00" }] },
    ],
  },
  {
    id: "fatima-noor",
    name: "Dr. Fatima Noor",
    specialty: "Gynecology",
    serviceId: "gynecology",
    credentials: "MBBS, FCPS (Obstetrics & Gynaecology) — demo credentials",
    years: 16,
    languages: ["Urdu", "English"],
    bio: "Consults on menstrual health, antenatal advice, and routine women’s health. First visits can be booked online or by phone.",
    focus: ["Antenatal advice", "Menstrual health", "Routine exams"],
    avatar: "fatima",
    shifts: [
      { day: "mon", ranges: [{ open: "17:00", close: "21:00" }] },
      { day: "wed", ranges: [{ open: "09:00", close: "13:00" }] },
      { day: "thu", ranges: [{ open: "17:00", close: "21:00" }] },
    ],
  },
  {
    id: "omar-siddiqui",
    name: "Dr. Omar Siddiqui",
    specialty: "Dermatology",
    serviceId: "dermatology",
    credentials: "MBBS, MCPS (Dermatology) — demo credentials",
    years: 8,
    languages: ["Urdu", "English"],
    bio: "Sees acne, rashes, and hair concerns. Any procedure is discussed at the visit. This page cannot take a slot.",
    focus: ["Acne", "Rashes", "Hair"],
    avatar: "omar",
    shifts: [
      { day: "tue", ranges: [{ open: "17:00", close: "21:00" }] },
      { day: "fri", ranges: [{ open: "17:00", close: "21:00" }] },
      { day: "sat", ranges: [{ open: "10:00", close: "14:00" }] },
    ],
  },
  {
    id: "zainab-ali",
    name: "Dr. Zainab Ali",
    specialty: "Pathology",
    serviceId: "lab",
    credentials: "MBBS, MPhil (Pathology) — demo credentials",
    years: 12,
    languages: ["Urdu", "English"],
    bio: "Oversees the on-site lab. Printed reports are collected from reception. There is no results portal on this website.",
    focus: ["CBC", "Glucose", "Lipid profile"],
    avatar: "zainab",
    shifts: [
      { day: "mon", ranges: [{ open: "09:00", close: "13:00" }] },
      { day: "tue", ranges: [{ open: "09:00", close: "13:00" }] },
      { day: "wed", ranges: [{ open: "09:00", close: "13:00" }] },
      { day: "thu", ranges: [{ open: "09:00", close: "13:00" }] },
    ],
  },
  {
    id: "bilal-ahmed",
    name: "Dr. Bilal Ahmed",
    specialty: "General Physician",
    serviceId: "general",
    credentials: "MBBS — demo credentials",
    years: 7,
    languages: ["Urdu", "English"],
    bio: "Covers evening clinics and Sunday morning for adults. Ask reception which general physician is in before you travel.",
    focus: ["Evening clinic", "Follow-up", "Sunday clinic"],
    avatar: "bilal",
    shifts: [
      { day: "wed", ranges: [{ open: "17:00", close: "21:00" }] },
      { day: "fri", ranges: [{ open: "17:00", close: "21:00" }] },
      { day: "sun", ranges: [{ open: "10:00", close: "14:00" }] },
    ],
  },
  {
    id: "hina-farooq",
    name: "Dr. Hina Farooq",
    specialty: "Pediatrics",
    serviceId: "pediatrics",
    credentials: "MBBS, FCPS (Paediatrics) — demo credentials",
    years: 10,
    languages: ["Urdu", "English"],
    bio: "Shares the children’s clinic, including Friday evening and Sunday morning. Call the desk to ask which pediatrician is listed.",
    focus: ["Childhood illness", "Friday evening clinic", "Sunday morning"],
    avatar: "hina",
    shifts: [
      { day: "mon", ranges: [{ open: "09:00", close: "13:00" }] },
      { day: "fri", ranges: [{ open: "17:00", close: "21:00" }] },
      { day: "sun", ranges: [{ open: "10:00", close: "14:00" }] },
    ],
  },
];

export const testimonials: Testimonial[] = [
  { id: "hira", quote: "Dr. Sara explained my son's asthma plan clearly. We left knowing exactly what to do at home, and the fee matched what was quoted.", name: "Hira Khan", context: "Parent · Pediatrics", rating: 5 },
  { id: "imran", quote: "Booking online took a minute, and my lab report was in the portal the same evening with the doctor's note.", name: "Imran Shah", context: "Lipid profile · Laboratory", rating: 5 },
  { id: "nadia", quote: "Dr. Ayesha never rushes a checkup. The written plan and the reminder in the portal made follow-up simple.", name: "Nadia Raza", context: "Annual checkup · General medicine", rating: 5 },
  { id: "farhan", quote: "The treatment plan and costs were explained before anything started. Rescheduling online was effortless.", name: "Farhan Mirza", context: "Scaling · Dental", rating: 5 },
];

export const faqs: FaqItem[] = [
  { id: "book", question: "How do I book an appointment?", answer: "Sign in to the patient portal, choose a doctor, date and free time, and confirm. You receive a booking ID instantly. You can also ask our virtual assistant or call reception during clinic hours." },
  { id: "change", question: "Can I reschedule or cancel?", answer: "Yes. Open My appointments in the patient portal to reschedule or cancel. Please give at least two hours' notice so another patient can use the slot." },
  { id: "assistant", question: "What can the virtual assistant help with?", answer: "It can find the right doctor, book and manage appointments, share fees and clinic hours, and check lab report status. It does not give diagnoses; urgent symptoms are escalated to our duty doctor immediately." },
  { id: "reports", question: "How do I receive lab reports?", answer: "Reports appear in the Lab reports section of your portal as soon as they are ready, usually the same evening. You can also collect a printed copy from reception." },
  { id: "fees", question: "How are fees paid?", answer: "Invoices appear in your portal after each visit and can be paid online or at the desk by cash, card or mobile wallet. Prices shown on this website are demo figures." },
  { id: "emergency", question: "What should I do in an emergency?", answer: "CarePlus is an outpatient clinic. For chest pain, breathing difficulty, heavy bleeding, fainting or stroke symptoms, call Rescue 1122 or Edhi 115, or go to the nearest emergency department." },
];

export const contactSubjects: ContactSubject[] = [
  { value: "service", label: "Question about a service" },
  { value: "fees", label: "Fees and timings" },
  { value: "lab", label: "Lab report" },
  { value: "appointment", label: "Appointment question" },
  { value: "other", label: "Something else" },
];

export const socials: SocialLink[] = [
  { id: "facebook", label: "CarePlus on Facebook (demo link)", href: "https://example.com" },
  { id: "instagram", label: "CarePlus on Instagram (demo link)", href: "https://example.com" },
  { id: "linkedin", label: "CarePlus on LinkedIn (demo link)", href: "https://example.com" },
];

export function whatsappHref(): string {
  const digits = clinic.whatsappTel.replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(clinic.whatsappPrefill)}`;
}
